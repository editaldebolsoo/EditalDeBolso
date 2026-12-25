import {createHmac,timingSafeEqual} from 'node:crypto';
export class HttpError extends Error {constructor(status,message){super(message);this.status=status}}
export const isUUID=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function signatureValid({id,requestId,signature,secret,now=Date.now()}){
 if(!secret||!/^\d{1,24}$/.test(id||'')||!requestId||!signature)return false;
 const parts=Object.fromEntries(signature.split(',').map(x=>x.trim().split('=')));
 if(!/^\d{10,13}$/.test(parts.ts||''))return false;
 if(!/^[0-9a-f]{64}$/i.test(parts.v1||''))return false;
 // MP currently uses seconds or milliseconds. Reject future timestamps; allow delayed retries, always refetch authoritative state.
 const ts=Number(parts.ts)*(parts.ts.length===10?1000:1);if(ts>now+15*60*1000)return false;
 const expected=createHmac('sha256',secret).update(`id:${id};request-id:${requestId};ts:${parts.ts};`).digest();return timingSafeEqual(expected,Buffer.from(parts.v1,'hex'));
}
export function normalizePayment(p,order,env){
 if(!p||!order||String(p.external_reference)!==order.id||!isUUID(order.id))throw new HttpError(422,'Referência do pagamento não confere.');
 if(String(p.collector_id)!==String(env.MP_COLLECTOR_ID)||!env.MP_COLLECTOR_ID)throw new HttpError(422,'Recebedor não confere.');
 if(typeof p.live_mode!=='boolean'||p.live_mode!==(order.payment_mode==='live')||order.payment_mode!==env.MP_MODE)throw new HttpError(422,'Ambiente do pagamento não confere.');
 const n=p.transaction_amount;const amount=Math.round(n*100);if(typeof n!=='number'||!Number.isFinite(n)||n<=0||Math.abs(n*100-amount)>1e-5||p.currency_id!=='BRL'||!Number.isSafeInteger(amount)||amount!==order.total_cents)throw new HttpError(422,'Valor ou moeda do pagamento não confere.');
 const updated=Date.parse(p.date_last_updated||p.date_created);if(!Number.isFinite(updated)||!/^\d{1,24}$/.test(String(p.id)))throw new HttpError(422,'Pagamento inválido.');
 const statuses={approved:'approved',pending:'pending',in_process:'pending',authorized:'pending',in_mediation:'in_mediation',rejected:'rejected',refunded:'refunded',charged_back:'charged_back',cancelled:'cancelled'};
 let status=statuses[p.status];if(!status)throw new HttpError(422,'Status de pagamento desconhecido.');
 if(status==='approved'&&Number(p.transaction_amount_refunded||0)>0)status='refunded';
 return {p_order:order.id,p_payment:String(p.id),p_status:status,p_amount:amount,p_updated:new Date(updated).toISOString()};
}
export function checkoutPreference(order,items,user,env){
 const base=new URL(env.APP_URL).origin;if(!base.startsWith('https://'))throw new HttpError(503,'Configure uma URL HTTPS antes de testar o gateway.');
 return {items:items.map(x=>({id:x.product_id,title:x.title,quantity:1,currency_id:'BRL',unit_price:x.price_cents/100})),external_reference:order.id,payer:{email:user.email},notification_url:base+'/api/webhook?source_news=webhooks',back_urls:{success:base+'/?return=success',pending:base+'/?return=pending',failure:base+'/?return=failure'},auto_return:'approved',binary_mode:false};
}
export function checkoutUrl(pref,mode){const raw=mode==='live'?pref.init_point:pref.sandbox_init_point;if(!raw)throw new HttpError(502,'Gateway não retornou URL de checkout.');let url;try{url=new URL(raw)}catch{throw new HttpError(502,'URL de checkout inválida.');}if(url.protocol!=='https:'||url.username||url.password||!(url.hostname==='mercadopago.com.br'||url.hostname.endsWith('.mercadopago.com.br')||url.hostname==='mercadopago.com'||url.hostname.endsWith('.mercadopago.com')))throw new HttpError(502,'URL do pagamento inválida.');return url.href;}
