import {displayPreview} from './preview-image.mjs';
// V8 adapter: reuse the V7 authenticated server, DB, checkout and payment verification.
import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {HttpError,isUUID} from './mercado.mjs';
import {landingMarkup,marketingPath,productPath,salesMarkup} from '../public/v8.mjs';
import {optionalSections,sectionLists,sectionTextLimits} from '../public/campanha-editor.mjs';
import {purchaseMarkup} from '../public/checkout.mjs';
export const POLICY='edb-marketing-2';
const PIXEL=/^\d{5,24}$/;
const UTM=['utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_id'];
const clean=(v,n=160)=>typeof v==='string'?v.trim().slice(0,n):'';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc=encodeURIComponent;
const id=v=>{if(!isUUID(v))throw new HttpError(400,'Identificador inválido.');return v};
const first=(v,msg='Registro não encontrado.')=>{if(!Array.isArray(v)||!v.length)throw new HttpError(404,msg);return v[0]};
const cookieId=raw=>{const m=String(raw||'').match(/(?:^|;\s*)edb_mc=([^;]+)/);return isUUID(m?.[1])?m[1]:null};
export function attribution(v){const out={};for(const k of UTM){const x=v?.[k];if(typeof x==='string'&&/^[a-zA-Z0-9_.~-]{1,120}$/.test(x)&&!/\d{8,}/.test(x))out[k]=x}return out}
export function validConsent(c,category,now=Date.now()){return !!(c?.[category]===true&&c.version===POLICY&&Date.parse(c.expires_at)>now)}
export function campaignPath(p){return marketingPath({...p,id:id(p.id)})}
export function slugId(slug){const v=typeof slug==='string'?slug.slice(-36):'';return isUUID(v)?v:null}
export function reportRange(start,end){if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end||''))throw new HttpError(400,'Datas inválidas.');for(const s of [start,end]){const t=new Date(s+'T00:00:00Z');if(!Number.isFinite(+t)||t.toISOString().slice(0,10)!==s)throw new HttpError(400,'Datas inválidas.')}const a=Date.parse(start+'T00:00:00-03:00'),b=Date.parse(end+'T00:00:00-03:00')+86400000;if(b<=a||b-a>93*86400000)throw new HttpError(400,'Intervalo máximo de 93 dias.');return {p_start:new Date(a).toISOString(),p_end:new Date(b).toISOString()}}
export function configFromEnv(env){let tokens={};try{const t=JSON.parse(env.META_PIXEL_TOKENS_JSON||'{}');if(t&&typeof t==='object'&&!Array.isArray(t))tokens=t}catch{}const allowed=new Set(Object.keys(tokens).filter(k=>PIXEL.test(k)&&typeof tokens[k]==='string'&&tokens[k].length>0));const marketing=env.EDB_MARKETING_ENABLED==='true',capiEnabled=marketing&&allowed.size>0&&/^v\d+\.\d+$/.test(env.META_GRAPH_API_VERSION||''),browserEnabled=marketing&&env.EDB_BROWSER_PIXEL_ENABLED==='true';return {enabled:capiEnabled||browserEnabled,capiEnabled,browserEnabled,analytics:env.EDB_ANALYTICS_ENABLED==='true',allowed,tokens,defaultPixel:allowed.has(env.META_PIXEL_ID)?env.META_PIXEL_ID:null,apiVersion:env.META_GRAPH_API_VERSION}}
export function effectivePixel(row,config){if(row?.mode==='disabled')return null;const p=row?.mode==='custom'?row.pixel_id:config.defaultPixel;return config.allowed.has(p)?p:null}
export function makePurchases({order,items,consent,snapshot,allowed,now=Date.now()}){
 if(order?.payment_mode!=='live'||order.payment_status!=='approved'||order.verified!==true||!validConsent(consent,'marketing',now))return [];
 if(!isUUID(order.id)||!Number.isSafeInteger(order.total_cents)||order.total_cents<=0||!Array.isArray(items)||!items.length||items.some(i=>!isUUID(i.product_id)||!Number.isSafeInteger(i.price_cents)||i.price_cents<0)||items.reduce((s,i)=>s+i.price_cents,0)!==order.total_cents)throw Error('Invalid verified order snapshot');
 const t=Date.parse(order.approved_at);if(!Number.isFinite(t)||t>now+60000||now-t>86400000||Date.parse(consent.updated_at)>t)return [];
 const groups=new Map();for(const i of items){const p=snapshot?.[i.product_id];if(!PIXEL.test(p||'')||!allowed.has(p))continue;groups.set(p,[...(groups.get(p)||[]),i])}
 return [...groups].map(([pixel,lines])=>({event_id:'edb-purchase-'+order.id+'-'+pixel,order_id:order.id,pixel_id:pixel,consent_id:consent.id,event_time:Math.floor(t/1000),custom_data:{currency:'BRL',value:lines.reduce((s,i)=>s+i.price_cents,0)/100,content_type:'product',content_ids:lines.map(i=>i.product_id),contents:lines.map(i=>({id:i.product_id,quantity:1,item_price:i.price_cents/100})),num_items:lines.length}}))
}
const MAX_PREVIEWS=60;
function validateLandingSize(data){
 if(Buffer.byteLength(JSON.stringify(data))>39000)throw new HttpError(400,'Dados comerciais muito extensos. Reduza o texto da apresentação.');
}
function normalizeSections(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new HttpError(400,'Seções da página inválidas.');
 const sections={};
 for(const [key,limit] of Object.entries(sectionTextLimits)){
  const value=clean(raw[key],limit);
  if(value)sections[key]=value;
 }
 const list=(key,limit,label)=>{
  if(raw[key]===undefined)return [];
  if(!Array.isArray(raw[key])||raw[key].length>limit)throw new HttpError(400,`Use até ${limit} ${label}.`);
  return raw[key];
 };
 const labels={pains:'dificuldades',offerItems:'itens da oferta',steps:'passos',trust:'destaques de confiança'};
 for(const [key,[max,length]] of Object.entries(sectionLists)){
  const values=list(key,max,labels[key]).map(item=>clean(item,length+1)).filter(Boolean);
  if(values.some(item=>item.length>length))throw new HttpError(400,`Em ${labels[key]}, use até ${length} caracteres por linha.`);
  if(values.length)sections[key]=values;
 }
 const hidden=list('hidden',optionalSections.length,'seções ocultas');
 if(hidden.some(key=>!optionalSections.includes(key)))throw new HttpError(400,'Seção oculta inválida.');
 sections.hidden=[...new Set(hidden)];
 for(const [key,max,label] of [['volumes',21,'capas de volumes'],['scenes',30,'imagens de temas']]){
  const images=list(key,max,label);
  if(!images.every(isUUID))throw new HttpError(400,'Escolha imagens da galeria para as seções.');
  sections[key]=[...new Set(images.map(value=>value.toLowerCase()))];
 }
 if(raw.mobileCover)sections.mobileCover=id(raw.mobileCover).toLowerCase();
 sections.bonuses=list('bonuses',4,'bônus').map(item=>{
  const bonus={title:clean(item?.title,160),description:clean(item?.description,650),value:clean(item?.value,40)};
  if(!bonus.title||!bonus.description)throw new HttpError(400,'Preencha o nome e a descrição de cada bônus.');
  if(item.asset)bonus.asset=id(item.asset).toLowerCase();
  return bonus;
 });
 return sections;
}
export function normalizeLanding(v){
 if(!v||typeof v!=='object'||Array.isArray(v))throw new HttpError(400,'Dados comerciais inválidos.');
 const lines=(x,n=1000,max=40)=>Array.isArray(x)?x.slice(0,max).map(t=>clean(t,n)).filter(Boolean):clean(x,n*max).split('\n').map(t=>clean(t,n)).filter(Boolean).slice(0,max);
 const page_count=v.page_count===null||v.page_count===''||v.page_count===undefined?null:Number(v.page_count);
 if(page_count!==null&&(!Number.isInteger(page_count)||page_count<1||page_count>10000))throw new HttpError(400,'Quantidade de páginas inválida.');
 if(Array.isArray(v.faq)&&v.faq.length>20)throw new HttpError(400,'Use até 20 perguntas no FAQ.');
 const faq=Array.isArray(v.faq)?v.faq.map(x=>({q:clean(x?.q,250),a:clean(x?.a,1000)})).filter(x=>x.q&&x.a):[];
 let demo=null;if(v.demo&&clean(v.demo.question,2000)){const options=Array.isArray(v.demo.options)?v.demo.options.map(x=>clean(x,500)).filter(Boolean):[];const correct=Number(v.demo.correct);const explanation=clean(v.demo.explanation,2500);if(options.length<2||options.length>5||!Number.isInteger(correct)||correct<0||correct>=options.length||!explanation)throw new HttpError(400,'Preencha 2 a 5 alternativas, resposta correta e comentário.');demo={question:clean(v.demo.question,2000),options,correct,explanation}}
 const out={commercial_title:clean(v.commercial_title,180),seo_description:clean(v.seo_description,160),page_count,syllabus:lines(v.syllabus,300,50),benefits:lines(v.benefits,300,20),faq,demo};
 if(v.sections!==undefined)out.sections=normalizeSections(v.sections);
 if(v.sales_headline!==undefined)out.sales_headline=clean(v.sales_headline,180);
 if(v.sales_intro!==undefined)out.sales_intro=clean(v.sales_intro,600);
 if(v.sales_body!==undefined)out.sales_body=clean(v.sales_body,2400);
 if(v.sales_audience!==undefined)out.sales_audience=lines(v.sales_audience,300,8);
 if(v.sales_compare!==undefined){
  const comparison=v.sales_compare;
  const body=clean(comparison?.body,4000);
  out.sales_compare=body&&isUUID(comparison?.asset)?{asset:comparison.asset,body}:null;
 }
 if(v.sales_cards!==undefined){
  if(!Array.isArray(v.sales_cards)||v.sales_cards.length>4)throw new HttpError(400,'Use até quatro destaques no quadro de estudo.');
  out.sales_cards=v.sales_cards.map(card=>({title:clean(card?.title,48),description:clean(card?.description,130)}));
  if(out.sales_cards.some(card=>!card.title||!card.description))throw new HttpError(400,'Informe título e texto de cada destaque.');
 }
 if(v.sales_exam_date!==undefined){
  const date=clean(v.sales_exam_date,12);
  if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw new HttpError(400,'Informe uma data válida para a prova.');
  out.sales_exam_date=date;
 }
 if(v.sales_modules!==undefined){
  if(!Array.isArray(v.sales_modules)||v.sales_modules.length>24)throw new HttpError(400,'Use até 24 blocos de conteúdo na landing.');
  out.sales_modules=v.sales_modules.map(item=>({title:clean(item?.title,160),description:clean(item?.description,650)}));
  if(out.sales_modules.some(item=>!item.title||!item.description))throw new HttpError(400,'Preencha o título e a descrição de cada bloco.');
 }
 if(v.bump_product_ids!==undefined){
  const choices=v.bump_product_ids;
  if(!Array.isArray(choices)||choices.length>3||!choices.every(isUUID)||new Set(choices.map(x=>x.toLowerCase())).size!==choices.length)throw new HttpError(400,'Selecione até três materiais adicionais diferentes.');
  out.bump_product_ids=choices.map(x=>x.toLowerCase());
 }
 validateLandingSize(out);return out
}
const SELECT='id,org,name,description,kind,price_cents,exam_role,exam_board,exam_stage,question_count,includes_text,active,landing,edb_preview_assets(id,kind,name,mime),materials(id,retired_at)';
const previewUrl=(product,asset)=>'/api/preview?product='+enc(product)+'&asset='+enc(asset);
export function coverUrl(product){
 const cover=product.edb_preview_assets?.find(asset=>asset.kind==='cover');
 return cover?previewUrl(product.id,cover.id)+'&display=1':null;
}
const publicProduct=p=>{const {materials,edb_preview_assets,...rest}=p;return {...rest,file_count:Array.isArray(materials)?materials.filter(x=>!x.retired_at).length:0,path:productPath(p),cover_url:coverUrl(p),assets:(edb_preview_assets||[]).map(a=>({id:a.id,kind:a.kind,name:a.name,mime:a.mime,url:previewUrl(p.id,a.id)}))}};
const MIME={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
export function magicMatches(mime,bytes){const b=Buffer.from(bytes);return mime==='application/pdf'?b.subarray(0,5).toString()==='%PDF-':mime==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:mime==='image/png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):mime==='image/webp'?b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP':false}
const safePath=p=>p.split('/').map(enc).join('/');
export function createV8({env,fetcher,db,rpc,storage,appUrl,current,getOrder,getItems,payReady=()=>false,guestEnabled=false,reminders=()=>false,sellerSettings}){
 const config=configFromEnv(env),enabled=()=>!!(env.SUPABASE_URL&&env.SUPABASE_SERVICE_ROLE_KEY&&env.SUPABASE_PUBLISHABLE_KEY);
 const templateUrl=new URL('../public/index.html',import.meta.url);
 let cachedTemplate;
 const loadTemplate=()=>env.VERCEL?(cachedTemplate??=readFile(templateUrl,'utf8')):readFile(templateUrl,'utf8');
 const consent=async c=>isUUID(c)&&enabled()?(await db('edb_marketing_consent?id=eq.'+c+'&select=*'))[0]:null;
 const pixelRow=async p=>(await db('edb_marketing_pixel?product_id=eq.'+id(p)+'&select=mode,pixel_id'))[0];
 const configuredPixels=async()=>{try{const rows=await db('edb_marketing_pixel?mode=eq.custom&products.active=eq.true&products.archived_at=is.null&select=pixel_id,products!inner(id)');return [...new Set(rows.map(r=>r.pixel_id).filter(p=>PIXEL.test(p||'')))]}catch{return []}};
 const pixelStatus=async browserAllowed=>{
  const pixels=config.enabled&&enabled()?await configuredPixels():[];
  const sitePixel=pixels.length===1?pixels[0]:config.defaultPixel;
  return {
   site_pixel_id:browserAllowed&&config.browserEnabled?sitePixel:null,
   capiConfigured:config.capiEnabled&&pixels.length>0&&pixels.every(p=>config.allowed.has(p))
  };
 };
 const publicOne=async p=>publicProduct(first(await db('products?id=eq.'+id(p)+'&active=eq.true&archived_at=is.null&select='+SELECT),'Material indisponível.'));
 async function offeredProducts(product){
  const choices=(Array.isArray(product.landing?.bump_product_ids)?product.landing.bump_product_ids:[])
   .filter(x=>isUUID(x)&&x!==product.id).slice(0,3);
  if(!choices.length)return [];
  const rows=await db('products?id=in.('+choices.join(',')+')&active=eq.true&archived_at=is.null&edb_preview_assets.kind=eq.cover&select=id,name,description,price_cents,landing,materials(id,retired_at),edb_preview_assets(id,kind)');
  const available=new Map(rows.filter(p=>p.materials?.some(m=>!m.retired_at)).map(p=>[p.id,{
   id:p.id,name:p.landing?.commercial_title||p.name,description:p.description,price_cents:p.price_cents,cover_url:coverUrl(p)
  }]));
  return [...new Set(choices)].filter(x=>available.has(x)).map(x=>available.get(x));
 }
 const lookup=async (p,active=false)=>first(await db('products?id=eq.'+id(p)+(active?'&active=eq.true':'')+'&deleted_at=is.null&select=id,active,org,name'),'Material indisponível.');
 const state=async (c,firstVisit)=>{
  const a=await consent(c);
  const pixelBeforeChoice=enabled()&&config.browserEnabled&&firstVisit;
  const marketing=config.enabled&&validConsent(a,'marketing');
  return {decided:!!(a&&a.version===POLICY&&Date.parse(a.expires_at)>Date.now()),analytics:config.analytics&&validConsent(a,'analytics'),marketing,available:{analytics:enabled()&&config.analytics,marketing:enabled()&&config.enabled},
   browserPixelEnabled:config.browserEnabled,pixelBeforeChoice,
   ...await pixelStatus(marketing||pixelBeforeChoice),version:POLICY};
 };
 const result=(data,status=200,cookies)=>({data,status,cookies});
 const warn=()=>console.warn('V8: optional telemetry failed');
 const audit=(u,action,p)=>db('audit_log','POST',{actor:u.id,action,product_id:p,reason:'Configuração administrativa V8'},'return=minimal');
 async function ingest(c,s,p,event,key,utm){if(!config.analytics||![c,s,p].every(isUUID))return false;return rpc('edb_analytics_ingest',{p_consent:c,p_session:s,p_product:p,p_event:event,p_key:key,p_utm:attribution(utm)})}
 async function attachCheckout(order,items,req,body){
  if(order.payment_mode!=='live'||(!config.analytics&&!config.enabled))return;
  try{const c=await consent(cookieId(req.headers.cookie));if(!c||Date.parse(c.updated_at)>Date.parse(order.created_at))return;
   if(config.analytics&&validConsent(c,'analytics')&&isUUID(body.analytics_session)){
    await db('edb_analytics_order','POST',{order_id:order.id,consent_id:c.id,session_id:body.analytics_session,attribution:attribution(body.analytics_utm)},'resolution=ignore-duplicates,return=minimal');
    const a=(await db('edb_analytics_order?order_id=eq.'+id(order.id)+'&select=*'))[0];
    if(a?.consent_id===c.id)for(const i of items)await ingest(c.id,a.session_id,i.product_id,'InitiateCheckout',order.id,a.attribution)
   }
   if(config.capiEnabled&&validConsent(c,'marketing')){
    const snapshot={};for(const i of items)snapshot[i.product_id]=effectivePixel(await pixelRow(i.product_id),config);
    if(Object.values(snapshot).some(Boolean))await db('edb_marketing_order','POST',{order_id:order.id,consent_id:c.id,attribution:attribution(body.marketing_utm),pixel_snapshot:snapshot,client_user_agent:clean(req.headers['user-agent'],512)},'resolution=ignore-duplicates,return=minimal')
   }
  }catch{warn()}
 }
 async function verified(order,status,normalized){
  if(order.payment_mode!=='live'||status!=='approved'||normalized.p_status!=='approved')return;
  try{
   const approved=await rpc('edb_verified_approval',{p_order:order.id,p_payment:normalized.p_payment,p_approved_at:normalized.p_updated});if(!approved)return;
   if(!config.analytics&&!config.enabled)return;
   const fresh=await getOrder(order.id);if(fresh.payment_status!=='approved')return;
   const trusted={...fresh,approved_at:approved,verified:true},items=await getItems(order.id);
   if(items.reduce((n,i)=>n+i.price_cents,0)!==fresh.total_cents)throw Error('Order item mismatch');
   if(config.analytics){const a=(await db('edb_analytics_order?order_id=eq.'+id(order.id)+'&select=*'))[0];if(a&&Date.parse(a.created_at)<=Date.parse(approved)){const c=await consent(a.consent_id);if(validConsent(c,'analytics')&&Date.parse(c.updated_at)<=Date.parse(approved))for(const i of items)await ingest(c.id,a.session_id,i.product_id,'Purchase',order.id,a.attribution)}}
   if(config.capiEnabled){const a=(await db('edb_marketing_order?order_id=eq.'+id(order.id)+'&select=*'))[0];if(a&&Date.parse(a.created_at)<=Date.parse(approved)){const rows=makePurchases({order:trusted,items,consent:await consent(a.consent_id),snapshot:a.pixel_snapshot,allowed:config.allowed});if(rows.length)await db('edb_marketing_outbox','POST',rows,'resolution=ignore-duplicates,return=minimal')}}
  }catch{warn()}
 }
 async function drain(){if(!config.capiEnabled)return {sent:0,failed:0,disabled:true};const rows=await rpc('edb_marketing_claim',{p_limit:2});let sent=0,failed=0;
  for(const row of rows){const match='edb_marketing_outbox?event_id=eq.'+enc(row.event_id)+'&lease_id=eq.'+id(row.lease_id)+'&state=eq.sending';const patch=(x)=>db(match,'PATCH',x,'return=minimal');
   try{
    const o=await getOrder(row.order_id),c=await consent(row.consent_id),a=(await db('edb_marketing_order?order_id=eq.'+id(row.order_id)+'&select=client_user_agent,consent_id'))[0];
    const p=await db('payments?order_id=eq.'+id(o.id)+'&status=eq.approved&amount_cents=eq.'+Number(o.total_cents)+'&select=id&limit=1');
    if(!validConsent(c,'marketing')||o.payment_mode!=='live'||o.payment_status!=='approved'||!o.approved_at||!p.length||!a||a.consent_id!==row.consent_id||!config.allowed.has(row.pixel_id)||Date.now()/1000-row.event_time>86400){await patch({state:'cancelled',lease_id:null});continue}
    const customer=o.guest_email?{email:o.guest_email}:first(await db('customers?id=eq.'+id(o.customer_id)+'&select=email'));const email=clean(customer.email,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!a.client_user_agent)throw Error('Missing matching data');
    if(!validConsent(await consent(row.consent_id),'marketing')||!(await db(match+'&select=event_id')).length){await patch({state:'cancelled',lease_id:null});continue}
    const data={data:[{event_name:'Purchase',event_id:row.event_id,event_time:row.event_time,action_source:'website',event_source_url:appUrl().origin+'/',user_data:{em:[createHash('sha256').update(email).digest('hex')],client_user_agent:a.client_user_agent},custom_data:row.custom_data}]};
    const r=await fetcher('https://graph.facebook.com/'+config.apiVersion+'/'+row.pixel_id+'/events',{method:'POST',headers:{Authorization:'Bearer '+config.tokens[row.pixel_id],'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(8000)});
    const reply=await r.json().catch(()=>null);if(!r.ok||reply?.events_received!==1)throw Error('Meta not accepted');await patch({state:'sent',lease_id:null});sent++
   }catch{failed++;await patch({state:row.attempts>=8?'failed':'queued',lease_id:null,next_at:new Date(Date.now()+Math.min(3600000,60000*2**row.attempts)).toISOString()}).catch(warn)}
  }return {sent,failed}
 }
 async function route({route,method,req,url,body}){
  const c=cookieId(req.headers.cookie),query=url.searchParams;
  const firstVisit=!/(?:^|;\s*)edb_mc=/.test(req.headers.cookie||'');
  if(route==='marketing/consent'&&method==='GET')return result(await state(c,firstVisit));
  if(route==='marketing/consent'&&method==='POST'){
   if(typeof body.analytics!=='boolean'||typeof body.marketing!=='boolean')throw new HttpError(400,'Escolha inválida.');
   if(!enabled())throw new HttpError(503,'Preferências indisponíveis neste ambiente.');
   const next=randomUUID(),analytics=config.analytics&&body.analytics,marketing=config.enabled&&body.marketing;
   if(!await rpc('edb_marketing_choose',{p_old:c,p_new:next,p_analytics:analytics,p_marketing:marketing}))throw new HttpError(429,'Muitas solicitações. As opções anteriores foram desativadas.');
   return result({decided:true,analytics,marketing,available:{analytics:config.analytics,marketing:config.enabled},browserPixelEnabled:config.browserEnabled,...await pixelStatus(marketing),version:POLICY},200,[`edb_mc=${next}; Path=/; HttpOnly; SameSite=Lax; Max-Age=15552000${env.VERCEL||appUrl().protocol==='https:'?'; Secure':''}`])
  }
  if(route==='marketing/pixel'&&method==='GET'){const p=id(query.get('product'));if(!enabled()||!config.browserEnabled||(!firstVisit&&!validConsent(await consent(c),'marketing')))return result({pixel_id:null});await lookup(p,true);const row=await pixelRow(p);return result({pixel_id:row?.mode==='custom'&&PIXEL.test(row.pixel_id||'')?row.pixel_id:effectivePixel(row,config)})}
  if(route==='marketing/analytics/event'&&method==='POST'){
   if(!['ViewContent','ViewSample','AddToCart'].includes(body.event)||!isUUID(body.product)||!isUUID(body.session))throw new HttpError(400,'Evento inválido.');
   if(!config.analytics||!validConsent(await consent(c),'analytics'))return result({recorded:false});
   await lookup(body.product,true);return result({recorded:await ingest(c,body.session,body.product,body.event,'once-per-session',body.utm)})
  }
  if(route==='product'&&method==='GET'){
   const product=await publicOne(query.get('id'));
   if(query.get('offer')!=='1')return result(product);
   if(!product.file_count)throw new HttpError(404,'Material indisponível.');
   return result({...product,bumps:await offeredProducts(product)});
  }
  if(route==='preview'&&method==='GET'){
   const p=id(query.get('product')),a=id(query.get('asset')),draft=query.get('draft')==='1';
   const scope='edb_preview_assets?id=eq.'+a+'&product_id=eq.'+p;
   if(draft){await current(req,true);await lookup(p)}
   const asset=first(await db(scope+(draft
    ?'&select=storage_path,mime'
    :'&select=storage_path,mime,products!inner(id)&products.active=eq.true&products.archived_at=is.null&products.deleted_at=is.null')));
   const path=safePath(asset.storage_path);
   const bucketUrl=env.SUPABASE_URL.replace(/\/$/,'')+'/storage/v1';
   if(!draft&&['image/webp','image/jpeg','image/png'].includes(asset.mime)){
    const key=env.SUPABASE_SERVICE_ROLE_KEY;
    const image=await fetcher(bucketUrl+'/object/authenticated/edb-previews/'+path,{
     headers:{apikey:key,Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(12000)
    }).catch(()=>null);
    if(!image?.ok||!image.body){
     await image?.body?.cancel();
     throw new HttpError(image?.status===404?404:502,'Imagem indisponível.');
    }
    const delivered=query.get('display')==='1'?await displayPreview(image,asset.mime):{stream:image.body,contentType:asset.mime};
    return {status:200,...delivered,cacheControl:'public, max-age=60, s-maxage=120'};
   }
   const s=await storage('object/sign/edb-previews/'+path,'POST',{expiresIn:120});if(!s?.signedURL?.startsWith('/object/sign/edb-previews/'))throw new HttpError(502,'Amostra indisponível.');
   return {status:302,redirect:bucketUrl+s.signedURL}
  }
  if((route==='landing-page'||route==='sales-page')&&method==='GET'){
   const checkout=route==='landing-page'&&query.get('view')==='checkout';
   const p=slugId(query.get('slug'));if(!p)throw new HttpError(404,'Material indisponível.');
   const fallbackSeller={email:env.SUPPORT_EMAIL,policy:env.POLICY_URL};
   let product,template,seller;
   try{[product,template,seller]=await Promise.all([
    publicOne(p),loadTemplate(),!checkout&&sellerSettings?sellerSettings().catch(()=>fallbackSeller):fallbackSeller
   ])}
   catch(e){if(e.status!==404)throw e;return {status:404,html:'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="icon" href="/favicon.png" type="image/png" sizes="64x64"><link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180"><title>Material indisponível</title><h1>Material indisponível</h1><a href="/">Voltar à loja</a></html>'}}
   // Links antigos e o retorno do checkout seguem o modelo escolhido no cadastro.
   const sales=route==='sales-page'||(!checkout&&!!product.landing?.sections);
   const l=product.landing||{},title=(sales&&l.sales_headline)||l.commercial_title||product.name,desc=l.seo_description||((sales&&l.sales_intro)||product.description).slice(0,160),canonical=appUrl().origin+(sales?campaignPath(product):product.path),cover=product.assets.find(x=>x.kind==='cover');
   const meta='<link rel="canonical" href="'+esc(canonical)+'"><meta property="og:type" content="website"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:url" content="'+esc(canonical)+'">'+(cover?'<meta property="og:image" content="'+esc(appUrl().origin+cover.url)+'">':'');
   const paymentsEnabled=payReady();
   if(sales&&paymentsEnabled&&product.landing?.bump_product_ids?.length){
    product.bumps=await offeredProducts(product).catch(()=>[]);
   }
   const state={id:product.id,name:product.name,price_cents:product.price_cents,landing:{commercial_title:l.commercial_title,demo:l.demo}};
   const params=new URLSearchParams(attribution(Object.fromEntries(query)));
   const backUrl=product.path+(params.size?'?'+params:'');
   params.set('view','checkout');
   if(checkout){
    if(!product.file_count)throw new HttpError(404,'Material indisponível.');
    state.cover_url=product.cover_url;
    state.bumps=paymentsEnabled?await offeredProducts(product):[];
    state.paymentsEnabled=paymentsEnabled;
    if(reminders())state.reminders=true;
    state.guestCheckout=paymentsEnabled&&guestEnabled;
    state.mode=env.MP_MODE==='live'?'live':'test';
   }
   const data='<template id="material-data">'+esc(JSON.stringify(state))+'</template>';
   const page=checkout?purchaseMarkup(state,{backUrl,paymentsEnabled,guestCheckout:state.guestCheckout,mode:state.mode,reminders:state.reminders,booting:true}):(sales?salesMarkup:landingMarkup)(product,{paymentsEnabled,guestCheckout:paymentsEnabled&&guestEnabled,seller},false,product.path+'?'+params);
   let html=template.replace(/<title>.*?<\/title>/,()=>'<title>'+esc(checkout?'Finalizar compra':title)+' | Edital de Bolso</title>')
    .replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+esc(desc)+'">')
    .replace('</head>',()=>meta+(checkout?'<link rel="modulepreload" href="/checkout.mjs">':'')+'</head>').replace('<main id="store">','<main id="store" class="hidden">');
   html=checkout?html.replace('class="wrap purchase-page hidden"','class="wrap purchase-page"')
    .replace('<div id="purchase-content"></div>',()=>'<div id="purchase-content">'+page+'</div>'+data)
    :html.replace('<body>','<body class="v92-landing-mode">').replace('<main id="landing" class="hidden">','<main id="landing">')
     .replace('<div id="landing-content"></div>',()=>'<div id="landing-content">'+page+'</div>'+data);
   html=html.replace('id="cookie-notice" hidden','id="cookie-notice"');
   return {status:200,html}
  }
  if(route==='cron/v8'&&method==='GET'){
   const expected='Bearer '+(env.CRON_SECRET||''),actual=String(req.headers.authorization||'');if(!env.CRON_SECRET||actual.length!==expected.length||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))throw new HttpError(401,'Não autorizado.');
   await rpc('edb_marketing_purge',{});return result({purged:true,...await drain()})
  }
  const isAdminRoute=route.startsWith('marketing/admin/')||['admin/landing','admin/preview-upload','admin/preview-finish','admin/preview-remove'].includes(route);
  if(!isAdminRoute)return null;
  const u=await current(req,true);
  if(route==='marketing/admin/pixel'&&method==='GET'){const p=id(query.get('product'));await lookup(p);const r=await pixelRow(p);return result({mode:r?.mode||'default',pixel_id:r?.pixel_id||null,default_pixel:config.defaultPixel,allowed:[...new Set([...config.allowed,...await configuredPixels(),...(PIXEL.test(r?.pixel_id||'')?[r.pixel_id]:[])])],enabled:config.enabled})}
  if(route==='marketing/admin/pixel'&&method==='POST'){
   const p=id(body.product);await lookup(p);const mode=body.mode;if(!['default','disabled','custom'].includes(mode)||(mode==='custom'&&!config.allowed.has(body.pixel)&&!(await configuredPixels()).includes(body.pixel)))throw new HttpError(400,'Selecione um pixel autorizado.');
   await db('edb_marketing_pixel','POST',{product_id:p,mode,pixel_id:mode==='custom'?body.pixel:null},'resolution=merge-duplicates,return=minimal');await audit(u,'marketing_pixel_'+mode,p);return result({ok:true})
  }
  if(route==='marketing/admin/analytics'&&method==='GET'){
   const range=reportRange(query.get('start'),query.get('end')),product=query.get('product'),org=clean(query.get('org'),80);const args={...range,p_product:product?id(product):null,p_org:org||null};
   const [a,f,offers]=await Promise.all([rpc('edb_analytics_report',args),rpc('edb_financial_report',args),rpc('edb_campaign_offer_report',args)]);
   return result({...a,financial:f,offers,analyticsEnabled:config.analytics,marketingEnabled:config.enabled})
  }
  if(route==='admin/landing'&&method==='POST'){
   const p=id(body.product),landing=normalizeLanding(body.landing);
   const current=first(await db('products?id=eq.'+p+'&deleted_at=is.null&select=landing'),'Material indisponível.');
   for(const key of ['sales_headline','sales_intro','sales_body','sales_modules','sales_audience','sales_cards','sales_exam_date','sales_compare','sections']){
    if(landing[key]===undefined&&current.landing?.[key]!==undefined)landing[key]=current.landing[key];
   }
   landing.bump_product_ids??=current.landing?.bump_product_ids??[];
   validateLandingSize(landing);
   if(landing.bump_product_ids.includes(p.toLowerCase()))throw new HttpError(400,'O material principal não pode ser um adicional dele mesmo.');
   await db('products?id=eq.'+p,'PATCH',{landing},'return=minimal');await audit(u,'landing_update',p);return result({ok:true});
  }
  if(route==='admin/preview-upload'&&method==='POST'){
   const p=id(body.product);await lookup(p);const mime=body.mime,kind=body.kind;
   if(!MIME[mime]||!['cover','gallery','sample'].includes(kind)||(mime==='application/pdf'&&kind!=='sample')||!Number.isInteger(body.size)||body.size<12||body.size>10485760)throw new HttpError(400,'Selecione uma imagem ou amostra PDF de até 10 MB.');
   const rows=await db('edb_preview_assets?product_id=eq.'+p+'&select=id,kind&limit='+MAX_PREVIEWS);if(rows.length>=MAX_PREVIEWS||(kind==='cover'&&rows.some(x=>x.kind==='cover')))throw new HttpError(409,'Limite de amostras atingido ou capa já cadastrada.');
   const path=p+'/'+randomUUID()+'.'+MIME[mime];const s=await storage('object/upload/sign/edb-previews/'+safePath(path),'POST',{});const link=s.url||s.signedURL;if(!link?.startsWith('/object/upload/sign/edb-previews/'))throw new HttpError(502,'Upload indisponível.');return result({path,url:env.SUPABASE_URL.replace(/\/$/,'')+'/storage/v1'+link})
  }
  if(route==='admin/preview-finish'&&method==='POST'){
   const p=id(body.product),path=clean(body.path,200),mime=body.mime,kind=body.kind,name=clean(body.name,160);await lookup(p);
   if(!MIME[mime]||!['cover','gallery','sample'].includes(kind)||(mime==='application/pdf'&&kind!=='sample')||!name||!path.startsWith(p+'/')||!path.endsWith('.'+MIME[mime])||!isUUID(path.split('/')[1]?.split('.')[0]))throw new HttpError(400,'Amostra inválida.');
   const filename=path.split('/')[1],rows=await storage('object/list/edb-previews','POST',{prefix:p,search:filename,limit:10}),f=rows.find(x=>x.name===filename);
   if(!f||f.metadata?.mimetype!==mime||Number(f.metadata?.size)<12||Number(f.metadata?.size)>10485760)throw new HttpError(400,'Arquivo não encontrado ou tamanho/formato inválido.');
   const s=await storage('object/sign/edb-previews/'+safePath(path),'POST',{expiresIn:60});if(!s?.signedURL?.startsWith('/object/sign/edb-previews/'))throw new HttpError(502,'Validação indisponível.');
   const r=await fetcher(env.SUPABASE_URL.replace(/\/$/,'')+'/storage/v1'+s.signedURL,{headers:{Range:'bytes=0-15'},signal:AbortSignal.timeout(10000)});if(!r.ok)throw new HttpError(400,'Arquivo indisponível.');const reader=r.body.getReader(),chunk=await reader.read();await reader.cancel();if(!chunk.value||!magicMatches(mime,chunk.value))throw new HttpError(400,'Assinatura do arquivo não confere.');
   const count=await db('edb_preview_assets?product_id=eq.'+p+'&select=id,kind&limit='+MAX_PREVIEWS);if(count.length>=MAX_PREVIEWS||(kind==='cover'&&count.some(x=>x.kind==='cover')))throw new HttpError(409,'Limite de arquivos atingido.');
   const saved=first(await db('edb_preview_assets','POST',{product_id:p,kind,name,mime,storage_path:path},'return=representation'));await audit(u,'preview_attach',p);return result({id:saved.id},201)
  }
  if(route==='admin/preview-remove'&&method==='POST'){
   const p=id(body.product),a=id(body.asset),asset=first(await db('edb_preview_assets?id=eq.'+a+'&product_id=eq.'+p+'&select=storage_path'));
   await db('edb_preview_assets?id=eq.'+a+'&product_id=eq.'+p,'DELETE',undefined,'return=minimal');await storage('object/edb-previews','DELETE',{prefixes:[asset.storage_path]}).catch(warn);await audit(u,'preview_remove',p);return result({ok:true})
  }
  throw new HttpError(404,'Rota não encontrada.')
 }
 return {route,attachCheckout,verified,drain,publicOne,offeredProducts,async catalog(){if(!enabled())return [];return (await db('products?active=eq.true&select='+SELECT+'&order=created_at.desc&limit=200')).map(publicProduct)}}
}
