import {commercialInput,coupon} from './commercial.mjs';
import {forwardSupport} from './support.mjs';
import {withAdminHistory} from './admin-history.mjs';
import {clientServices} from './clients.mjs';
import {deliveryStream} from './pdf-copy.mjs';
import {randomUUID,createHash,createHmac} from 'node:crypto';
import {createV9,authorizedBearer,trustedIP} from './v9.mjs';
import {coverUrl,createV8} from './v8.mjs';
import {HttpError,isUUID,mercadoOrderId,signatureValid,validateMercadoOrder,normalizeMercadoOrder,checkoutOrder,checkoutUrl} from './mercado.mjs';
import {purchaseEmail} from './purchase-email.mjs';
const text=(v,max=160)=>typeof v==='string'?v.trim().slice(0,max):'';
const uuid=v=>{if(!isUUID(v))throw new HttpError(400,'Identificador inválido.');return v};
const email=v=>{const e=text(v,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))throw new HttpError(400,'E-mail inválido.');return e};
const one=(arr, msg='Registro não encontrado.')=>{if(!Array.isArray(arr)||!arr.length)throw new HttpError(404,msg);return arr[0]};
const q=v=>encodeURIComponent(v);
const reason=v=>{if(typeof v!=='string'||v.trim().length<8||v.length>1000)throw new HttpError(400,'Informe um motivo de 8 a 1000 caracteres.');return v.trim()};
function cookieMap(raw){return Object.fromEntries((raw||'').split(';').filter(x=>x.includes('=')).map(x=>{const i=x.indexOf('=');return [x.slice(0,i).trim(),x.slice(i+1).trim()]}))}
function safePath(path){return path.split('/').map(encodeURIComponent).join('/')}
export function createBackend(env=process.env,fetcher=fetch){
 const appUrl=()=>new URL(env.APP_URL||'http://localhost:3000');
 const currentMode=()=>env.MP_MODE==='live'?'live':'test';
 const guestEnabled=env.EDB_GUEST_CHECKOUT_ENABLED===undefined
  ?['test','live'].includes(env.MP_MODE)
  :env.EDB_GUEST_CHECKOUT_ENABLED==='true';
 const sb=()=>{if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY||!env.SUPABASE_PUBLISHABLE_KEY)throw new HttpError(503,'Banco de dados ainda não configurado.');return env.SUPABASE_URL.replace(/\/$/,'')};
 const reminders=()=>env.EDB_REMINDERS!=='false'&&env.VERCEL_ENV==='production'&&appUrl().hostname==='editaldebolso.lbthub.com'&&currentMode()==='live'&&payReady()&&!!env.RESEND_API_KEY&&!!env.EDB_PURCHASE_EMAIL_FROM;
 const reminderOp=(p_op,p_id=null)=>rpc('edb_reminder',{p_op,p_id});
 async function reminderBatch(){
  const tasks=await reminderOp('due');
  let sent=0,failed=0;
  for(const id of tasks){
   try{
    const order=await getOrder(uuid(id));
    if(order.payment_mode!=='live'||order.payment_status!=='pending'||order.access_override!=='default')continue;
    const remote=await getMercadoOrder(mercadoOrderId(order.preference_id));
    const payment=normalizeMercadoOrder(remote,order,env);
    if(payment.p_status!=='pending'||remote.status!=='created'||remote.transactions?.payments?.length){
     await reminderOp('skip',id);continue;
    }
    const link=checkoutUrl(order.checkout_url);
    const who=await reminderOp('claim',id);
    if(!who?.email)continue;
    const recipient=email(who.email);
    if(/[<>,;"]/.test(recipient))continue;
    const result=await http('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'checkout-reminder/'+id},body:JSON.stringify({
     from:env.EDB_PURCHASE_EMAIL_FROM,to:[recipient],reply_to:'contato@editaldebolso.lbthub.com',
     subject:'Quer retomar sua compra? | Edital de Bolso',
     text:'Você pediu um lembrete no Edital de Bolso. Se ainda quiser, retome seu pedido no Mercado Pago: '+link+' Se já pagou ou não reconhece o pedido, ignore esta mensagem. Este é o único lembrete.',
     html:'<div style="font:16px/1.6 Arial,sans-serif;max-width:540px;margin:auto;color:#14253a;border-top:5px solid #ff7948"><div style="background:#14253a;color:white;padding:18px;font-size:20px"><b>Edital de Bolso</b></div><div style="padding:22px"><h2>Quer retomar sua compra?</h2><p>Você pediu um lembrete há cerca de 24 horas. Se ainda quiser concluir a compra, abra o mesmo pedido no Mercado Pago.</p><p><a style="display:inline-block;background:#ff7948;color:#14253a;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold" href="'+link.replaceAll('&','&amp;')+'">Retomar meu pedido</a></p><p>Se já pagou, não pague novamente. Se mudou de ideia ou não reconhece o pedido, ignore este e-mail.</p><p>Este é o único lembrete. Se precisar de ajuda, basta responder.</p><p>Bons estudos,<br>Equipe Edital de Bolso</p></div></div>'
    })});
    if(!result?.id)throw Error('Envio sem confirmação');
    await reminderOp('sent',id);sent++;
   }catch{failed++}
  }
  return {sent,failed};
 }
 const payReady=()=>!!(env.SUPABASE_URL&&env.SUPABASE_SERVICE_ROLE_KEY&&env.SUPABASE_PUBLISHABLE_KEY)&&env.PAYMENTS_ENABLED==='true'&&['test','live'].includes(env.MP_MODE)&&!!env.MP_ACCESS_TOKEN&&!!env.MP_WEBHOOK_SECRET&&!!env.MP_COLLECTOR_ID&&appUrl().protocol==='https:'&&(env.MP_MODE==='test'||(!!env.SELLER_NAME&&!!env.SELLER_DOCUMENT&&!!env.SELLER_ADDRESS&&!!env.SUPPORT_EMAIL&&!!env.POLICY_URL));
 async function http(url,opts={},fallback='Serviço externo indisponível.'){
  let r;try{r=await fetcher(url,{...opts,signal:AbortSignal.timeout(12000)})}catch{throw new HttpError(502,fallback)}
  const data=await r.json().catch(()=>null);if(!r.ok){const err=new HttpError(r.status===401?401:r.status===403?403:r.status===404?404:r.status===429?429:r.status===400?400:502,fallback);err.remoteStatus=r.status;throw err}return data;
 }
 async function db(route,method='GET',body,prefer){return http(`${sb()}/rest/v1/${route}`,{method,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})},'Não foi possível concluir a operação no banco.')}
 async function rpc(name,args){return db('rpc/'+name,'POST',args)}
 async function auth(route,method='GET',body,token){return http(`${sb()}/auth/v1/${route}`,{method,headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})},'Não foi possível autenticar. Confira suas credenciais ou confirme o e-mail.')}
 async function storage(route,method='POST',body){return http(`${sb()}/storage/v1/${route}`,{method,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})},'Não foi possível acessar o arquivo privado.')}
 async function mp(route,method='GET',body,idem){if(!env.MP_ACCESS_TOKEN||!env.MP_COLLECTOR_ID||!['live','test'].includes(env.MP_MODE))throw new HttpError(503,'Mercado Pago não configurado.');return http('https://api.mercadopago.com'+route,{method,headers:{Authorization:`Bearer ${env.MP_ACCESS_TOKEN}`,'Content-Type':'application/json',...(idem?{'X-Idempotency-Key':idem}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})},'Mercado Pago não respondeu como esperado. Tente conciliar o pedido.')}
 function sessionCookies(session){const secure=(env.VERCEL||appUrl().protocol==='https:')?'; Secure':'';return [`edb_at=${session.access_token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.min(Number(session.expires_in)||3600,3600)}${secure}`,`edb_rt=${session.refresh_token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=2592000${secure}`]}
 function clearCookies(){const secure=(env.VERCEL||appUrl().protocol==='https:')?'; Secure':'';return ['edb_at=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'+secure,'edb_rt=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0'+secure]}
 async function current(req,admin=false){const token=cookieMap(req.headers.cookie).edb_at;if(!token)throw new HttpError(401,'Entre na sua conta.');const u=await auth('user','GET',undefined,token);if(!u.id||!u.email||!u.email_confirmed_at)throw new HttpError(403,'Confirme seu e-mail.');const security=await v9.guard(u,token,req,admin);return {...u,security}}
 async function profile(u){await db('customers?on_conflict=id','POST',{id:uuid(u.id),email:email(u.email)},'resolution=merge-duplicates,return=minimal')}
 async function getOrder(id){return one(await db(`orders?id=eq.${uuid(id)}&select=*`),'Pedido não encontrado.')}
 async function getItems(id){return db(`order_items?order_id=eq.${uuid(id)}&select=product_id,title,price_cents`)}
 async function allowed(uid){return (await rpc('accessible_products',{p_customer:uuid(uid),p_mode:currentMode()})).map(x=>x.product_id)}
 const v9=createV9({env,db,rpc,auth,current,sessionCookies,clearCookies,payReady});
 const clients=clientServices({env,appUrl,sb,currentMode,email,uuid,reason,auth,http,rpc,v9});
 const v8=createV8({env,fetcher,db,rpc,storage,appUrl,current,getOrder,getItems,payReady,guestEnabled,reminders,sellerSettings:v9.sellerSettings});
 async function getMercadoOrder(id){
  const remote=await mp('/v1/orders/'+id);
  if(mercadoOrderId(remote?.id)!==id)throw new HttpError(422,'ID do pedido do Mercado Pago divergente.');
  return remote;
 }
 function purchaseCodeVerifier(order){
  return createHmac('sha256',env.SUPABASE_SERVICE_ROLE_KEY)
   .update('edb-purchase-pkce:'+order.id+':'+order.guest_checkout_key).digest('base64url');
 }
 const purchaseEmailConfigured=!!(env.RESEND_API_KEY&&env.EDB_PURCHASE_EMAIL_FROM);
 async function deliverGuestAccess(order,recipient,attempt){
  const link=new URL('/?purchase_access=1',appUrl());
  link.searchParams.set('order',order.id);
  if(!purchaseEmailConfigured){
   // The server holds the verifier so the buyer can open the message on another device.
   const challenge=createHash('sha256').update(purchaseCodeVerifier(order)).digest('base64url');
   await auth('otp?redirect_to='+q(link.href),'POST',{
    email:recipient,create_user:true,code_challenge:challenge,code_challenge_method:'s256'
   });
   return;
  }
  const items=await getItems(order.id);
  if(!items.length||items.reduce((sum,item)=>sum+item.price_cents,0)!==order.total_cents)throw Error('Inconsistent receipt');
  const serviceKey=env.SUPABASE_SERVICE_ROLE_KEY;
  const magic=await http(sb()+'/auth/v1/admin/generate_link',{
   method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},
   body:JSON.stringify({email:recipient,type:'magiclink'})
  });
  if(typeof magic?.hashed_token!=='string'||!/^[A-Za-z0-9_-]{32,160}$/.test(magic.hashed_token))throw Error('Invalid purchase access link');
  link.hash=new URLSearchParams({token_hash:magic.hashed_token});
  const orderUrl=new URL('/?return=success&guest=1',appUrl());
  orderUrl.searchParams.set('order',order.id);
  const message=purchaseEmail({items,total:order.total_cents,accessUrl:link.href,orderUrl:orderUrl.href,test:order.payment_mode==='test'});
  const sent=await http('https://api.resend.com/emails',{
   method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'purchase/'+order.id+'/'+attempt},
   body:JSON.stringify({from:env.EDB_PURCHASE_EMAIL_FROM,to:[recipient],...message})
  });
  if(!sent?.id)throw Error('Purchase email was not accepted');
 }
 async function sendGuestAccess(order,resend=false){
  if(!order.guest_email||order.payment_status!=='approved'||order.access_override!=='default'||(!resend&&order.guest_email_sent_at))return;
  const attempt=new Date().toISOString();
  const cutoff=q(new Date(Date.now()-120000).toISOString());
  const scope=`orders?id=eq.${uuid(order.id)}&payment_status=eq.approved&access_override=eq.default`;
  const delivery=await db(scope+`&or=(guest_email_attempted_at.is.null,guest_email_attempted_at.lt.${cutoff})`+
   (resend?'':'&guest_email_sent_at=is.null')+'&select=guest_email','PATCH',{guest_email_attempted_at:attempt},'return=representation');
  if(!delivery.length){
   if(resend||(await getOrder(order.id)).guest_email_sent_at)return;
   throw new HttpError(503,'Pagamento confirmado. Envio do acesso pendente.');
  }
  try{
   await deliverGuestAccess(order,delivery[0].guest_email,attempt);
  }catch{
   throw new HttpError(502,'Pagamento confirmado. O envio do acesso será tentado novamente.');
  }
  await db(scope+'&guest_email_attempted_at=eq.'+q(attempt),'PATCH',{guest_email_sent_at:new Date().toISOString()},'return=minimal');
 }
 async function record(remote,order){
  if(!order){
   if(!isUUID(remote.external_reference))return {ignored:true};
   try{order=await getOrder(remote.external_reference)}catch(e){if(e.status===404)return {ignored:true};throw e}
   if(!order.preference_id)return {ignored:true};
  }
  const normalized=normalizeMercadoOrder(remote,order,env);
  const status=await rpc('record_payment',normalized);
  await Promise.all([
   v8.verified(order,status,normalized).then(()=>{if(status==='approved'&&normalized.p_status==='approved')return v8.drain().catch(()=>console.warn('V8: optional conversion dispatch failed'))}),
   normalized.p_status==='approved'?sendGuestAccess({...order,payment_status:status}):null
  ]);
  return {status,order:order.id};
 }
 async function reconcile(id){
  const order=await getOrder(id);
  if(order.payment_mode!==currentMode())throw new HttpError(409,'Pedido de outro ambiente.');
  const remoteId=mercadoOrderId(order.preference_id);
  if(!remoteId)return {order,checked:0};
  await record(await getMercadoOrder(remoteId),order);
  return {order:await getOrder(id),checked:1};
 }
 async function writeLog(id,outcome){await db('webhook_log','POST',{payment_id:id,outcome},'return=minimal')}
 async function dispatch(req){const url=new URL(req.url,'http://local');const route=(url.searchParams.get('route')||url.pathname.replace(/^\/api\/?/, '')).replace(/^\/|\/$/g,'');const method=req.method||'GET';const body=req.body||{};const json=(data,status=200,cookies)=>({data,status,cookies});
  if(method!=='GET'&&route!=='webhook'){if(req.headers.origin!==appUrl().origin)throw new HttpError(403,'Origem da solicitação inválida.');if(!String(req.headers['content-type']||'').startsWith('application/json'))throw new HttpError(415,'Use JSON.');}
  if(!['GET','POST'].includes(method))throw new HttpError(405,'Método não permitido.');if(!body||typeof body!=='object'||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body))>131072)throw new HttpError(413,'Solicitação inválida ou muito grande.');await v9.preflight(route,req,body);
  const protectedRoute=await v9.route({route,method,req,url,body});if(protectedRoute)return protectedRoute;
  const extended=await v8.route({route,method,req,url,body});if(extended)return extended;
  if(route==='atendimento'&&method==='POST'){
   const result=await forwardSupport({auth:req.headers.authorization,rpc,key:env.RESEND_API_KEY,fetcher});
   return json(result,result.status);
  }
  if(route==='cron/reminders'&&method==='GET'){
   const token=/^Bearer ([a-f0-9-]{36})$/.exec(req.headers.authorization||'')?.[1];
   if(!isUUID(token)||await reminderOp('tick',token)!==true)throw new HttpError(401,'Não autorizado.');
   if(!reminders())return json({enabled:false});
   return json({enabled:true,...await reminderBatch()});
  }
  if(route==='health'&&method==='GET'){
   const paymentsEnabled=payReady();
   const paymentsStatus=paymentsEnabled?'ready':env.PAYMENTS_ENABLED==='true'?'configuration_required':'disabled';
   return json({ok:true,...(reminders()?{reminders:true}:{}),databaseConfigured:!!(env.SUPABASE_URL&&env.SUPABASE_SERVICE_ROLE_KEY&&env.SUPABASE_PUBLISHABLE_KEY),paymentsEnabled,paymentsStatus,guestCheckout:paymentsEnabled&&guestEnabled,mode:currentMode(),seller:await v9.sellerSettings()});
  }
  if(route==='cron/reconcile'&&method==='GET'){if(!authorizedBearer(req.headers.authorization,env.CRON_SECRET))throw new HttpError(401,'Não autorizado.');const rows=await db('orders?payment_mode=eq.'+currentMode()+'&created_at=gte.'+q(new Date(Date.now()-90*86400000).toISOString())+'&order=last_reconciled_at.asc.nullsfirst&limit=8&select=id');let checked=0,failed=0;for(const row of rows){try{await reconcile(row.id);checked++}catch{failed++;await writeLog(null,'cron_reconcile_error:'+row.id).catch(()=>{})}await db('orders?id=eq.'+row.id,'PATCH',{last_reconciled_at:new Date().toISOString()},'return=minimal');}return json({checked,failed});}
  if(route==='catalog'&&method==='GET'){
   if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY||!env.SUPABASE_PUBLISHABLE_KEY)return json([]);
   const products=await db('products?active=eq.true&archived_at=is.null&select=id,org,name,description,kind,price_cents,exam_role,exam_board,exam_stage,question_count,includes_text,edb_preview_assets(id,kind)&edb_preview_assets.kind=eq.cover&order=created_at.desc&limit=200');
   return json(products.map(({edb_preview_assets,...product})=>{
    return {...product,cover_url:coverUrl({...product,edb_preview_assets})};
   }));
  }
  if(route==='library/link'&&method==='POST')return json(await clients.requestLink(req,body));
  if(route==='signup'&&method==='POST')throw new HttpError(410,'Use o e-mail da compra para acessar seus materiais.');
  if(route==='recover'&&method==='POST'){
   const addr=email(body.email);
   if((await clients.identity(addr))?.admin)await auth('recover?redirect_to='+q(appUrl().origin),'POST',{email:addr});
   return json({message:'Se o e-mail for de um administrador, enviaremos as instruções.'});
  }
  if(route==='reset'&&method==='POST'){if(typeof body.password!=='string'||body.password.length<8||body.password.length>128||typeof body.token_hash!=='string'||body.token_hash.length>512)throw new HttpError(400,'Senha ou token inválido.');const s=await auth('verify','POST',{token_hash:body.token_hash,type:'recovery'});if(!s.access_token||!s.user?.email||!(await clients.identity(email(s.user.email)))?.admin)throw new HttpError(400,'Link de recuperação inválido.');await auth('user','PUT',{password:body.password},s.access_token);await auth('logout','POST',{},s.access_token).catch(()=>{});return json({ok:true},200,clearCookies());}
  if(route==='login'&&method==='POST'){const e=email(body.email);if(typeof body.password!=='string'||body.password.length>128)throw new HttpError(400,'Senha inválida.');let s;try{s=await auth('token?grant_type=password','POST',{email:e,password:body.password});if(!s.user?.email_confirmed_at||!s.access_token||!s.refresh_token)throw new HttpError(403,'Confirme seu e-mail antes de entrar.');const security=await v9.guard(s.user,s.access_token,req,false);if(!security.admin){await auth('logout?scope=local','POST',{},s.access_token).catch(()=>{});throw new HttpError(403,'Conta sem permissão administrativa.')}await profile(s.user);await v9.log('login','ok',s.user.id,{admin:security.admin});return json({email:s.user.email,admin:security.admin,mfaRequired:security.required&&!security.aal2},200,sessionCookies(s))}catch(e){await v9.log('login','denied',null,{},trustedIP(req,env)+':'+e.status);throw e}}
  if(route==='refresh'&&method==='POST'){const rt=cookieMap(req.headers.cookie).edb_rt;if(!rt)throw new HttpError(401,'Sessão encerrada.');const s=await auth('token?grant_type=refresh_token','POST',{refresh_token:rt});if(!s.user?.id||!s.user.email_confirmed_at||!s.access_token||!s.refresh_token)throw new HttpError(401,'Sessão encerrada.');await v9.guard(s.user,s.access_token,req,false);return json({ok:true},200,sessionCookies(s))}
  if(route==='logout'&&method==='POST'){
   const cookies=cookieMap(req.headers.cookie);let at=cookies.edb_at,u=null,revoked=false,provider=false;
   if(at){try{u=await auth('user','GET',undefined,at)}catch(e){if(![401,403].includes(e.status))throw e}}
   if(!u&&cookies.edb_rt){try{const session=await auth('token?grant_type=refresh_token','POST',{refresh_token:cookies.edb_rt});u=session.user;at=session.access_token}catch(e){if(![400,401,403].includes(e.status))throw e}}
   if(u?.id&&at){
    revoked=await v9.logoutSession(u,at);
    try{await auth('logout?scope=local','POST',{},at);provider=true}catch(e){if(!revoked&&![401,403].includes(e.status))throw e}
    await v9.log('logout',revoked||provider?'ok':'denied',u.id);
   }
   return json({ok:true,revoked:revoked||provider},200,clearCookies())
  }
  if(route==='me'&&method==='GET'){
   const cookies=cookieMap(req.headers.cookie);
   if(!cookies.edb_at&&!cookies.edb_rt)throw Object.assign(new HttpError(401,'Entre na sua conta.'),{code:'SESSION_ABSENT'});
   const u=await current(req);
   const checkout=url.searchParams.get('ownership')==='1';
   if(checkout&&guestEnabled)await rpc('edb_claim_guest_orders',{p_customer:u.id,p_mode:currentMode()});
   const owned=checkout?await allowed(u.id):undefined;
   return json({id:u.id,email:u.email,admin:u.security.admin,mfaRequired:u.security.required&&!u.security.aal2,mfaVerified:u.security.aal2,...(owned?{owned}:{})});
  }
  if(route==='purchase-access/verify'&&method==='POST'){
   let order,session;
   const invalid=()=>new HttpError(400,'Este link de acesso está inválido ou expirou. Peça um novo link no acompanhamento do pedido.');
   const libraryCode=body.code!==undefined&&body.library_key!==undefined;
   if(libraryCode){
    if(!isUUID(body.code)||!isUUID(body.library_key)||body.order)throw invalid();
   }else if(body.code!==undefined){
    if(!isUUID(body.code)||!isUUID(body.order))throw invalid();
    order=await getOrder(body.order);
    if(!order.guest_email||order.payment_mode!==currentMode()||order.payment_status!=='approved'||order.access_override!=='default')throw invalid();
   }else if(typeof body.token_hash!=='string'||!/^[A-Za-z0-9_-]{32,160}$/.test(body.token_hash))throw invalid();
   try{
    session=order||libraryCode
     ?await auth('token?grant_type=pkce','POST',{auth_code:body.code,code_verifier:libraryCode?clients.verifier(body.library_key):purchaseCodeVerifier(order)})
     :await auth('verify','POST',{token_hash:body.token_hash,type:'email'});
   }catch(error){
    if([400,401,403,404,410,422].includes(error.remoteStatus))throw invalid();
    throw error;
   }
   if(!session?.user?.id||!session.user.email_confirmed_at||!session.access_token||!session.refresh_token)throw new HttpError(403,'Não foi possível confirmar o acesso.');
   if(order&&session.user.email?.toLowerCase()!==order.guest_email)throw invalid();
   await v9.guard(session.user,session.access_token,req,false);
   await profile(session.user);
   await rpc('edb_claim_guest_orders',{p_customer:uuid(session.user.id),p_mode:currentMode()});
   return json({ok:true},200,sessionCookies(session));
  }
  if(route==='purchase-access/resend'&&method==='POST'){
   const address=email(body.email);
   await v9.take('guest_access_email',address,4,600);
   let order;
   try{order=await getOrder(body.order)}catch(e){if(e.status!==404)throw e}
   if(order?.guest_email===address&&order.payment_mode===currentMode()&&order.access_override==='default'){
    try{
     if(order.payment_status==='approved')await sendGuestAccess(order,true);
     else if(payReady()&&['pending','rejected'].includes(order.payment_status))await reconcile(order.id);
    }catch(error){
     console.warn('Não foi possível recuperar o acesso à compra.',error.status||500);
    }
   }
   return json({ok:true,message:'Se a compra estiver aprovada para este e-mail, enviaremos um link de acesso.'});
  }
  if(route==='coupon/quote'&&method==='POST'){
   if(!payReady())throw new HttpError(503,'Pagamento indisponível.');
   await v9.take('coupon_quote',trustedIP(req,env),24,600);
   return json(await coupon(rpc,currentMode(),body));
  }
  if(route==='checkout'&&method==='POST'){
   if(!payReady())throw new HttpError(503,'O checkout está desativado até a homologação.');
   const ids=body.products,isOffer=body.primary!==undefined;
   if(!Array.isArray(ids)||ids.length<1||ids.length>(isOffer?4:12)||new Set(ids).size!==ids.length)throw new HttpError(400,'Seleção de materiais inválida.');
   ids.forEach(uuid);
   const offerSnapshot=isOffer&&body.offered_products!==undefined;
   const guest=body.guest_email!==undefined;
   if(guest&&(!guestEnabled||!offerSnapshot))throw new HttpError(403,'Entre na sua conta para continuar.');
   const buyer=guest?{email:email(body.guest_email)}:await current(req);
   if(guest)await v9.take('guest_checkout_email',buyer.email,12,600);
   else{
    await v9.take('checkout_user',buyer.id,12,600);
    await profile(buyer);
   }
   const owned=guest?[]:await allowed(buyer.id);
   if(ids.some(x=>owned.includes(x)))throw new HttpError(409,'Você já possui um dos materiais deste pedido.');
   const changed='O preço ou os materiais da oferta mudaram. Atualize a página para revisar o pedido.';
   let offeredIds;
   if(isOffer){
    if(uuid(body.primary)!==ids[0]||!Number.isSafeInteger(body.expected_total_cents)||body.expected_total_cents<=0)throw new HttpError(400,'Oferta inválida.');
    if(offerSnapshot&&(!Array.isArray(body.offered_products)||body.offered_products.length>3||new Set(body.offered_products).size!==body.offered_products.length||!body.offered_products.every(isUUID)))throw new HttpError(400,'Adicionais da oferta inválidos.');
    const product=await v8.publicOne(body.primary);
    const options=(offerSnapshot||ids.length>1?await v8.offeredProducts(product):[]).filter(option=>!owned.includes(option.id));
    offeredIds=options.map(option=>option.id);
    if(offerSnapshot&&(offeredIds.length!==body.offered_products.length||!offeredIds.every(option=>body.offered_products.includes(option))))throw new HttpError(409,changed);
    const selected=options.filter(option=>ids.slice(1).includes(option.id));
    if(!product.file_count||selected.length!==ids.length-1||product.price_cents+selected.reduce((total,item)=>total+item.price_cents,0)!==body.expected_total_cents)throw new HttpError(409,changed);
   }
   const checkoutArgs={...(guest?{p_email:buyer.email}:{p_customer:buyer.id}),p_key:uuid(body.key),p_products:ids,p_mode:currentMode()};
   const args=offerSnapshot?{...checkoutArgs,p_primary:body.primary,p_offers:offeredIds,p_expected_cents:body.expected_total_cents}:checkoutArgs;
   const original=()=>rpc(offerSnapshot?(guest?'edb_create_guest_checkout':'edb_create_offer_checkout'):'create_checkout',args);
   // Only a single IP validated from the platform header. Never use buyer-supplied fields.
   const ip=env.VERCEL?trustedIP(req,env):'unavailable';
   let id;
   const discounted=body.coupon!==undefined;
   if(discounted){
    if(isOffer&&!offerSnapshot||!Number.isSafeInteger(body.expected_total_cents)||!Number.isSafeInteger(body.net_cents)||body.net_cents<100||body.net_cents>=body.expected_total_cents)throw new HttpError(409,changed);
    await v9.take('coupon_redeem',trustedIP(req,env),18,600);
    const result=await coupon(rpc,currentMode(),body,{...args,p_ip:ip==='unavailable'?null:ip,p_expected_cents:body.expected_total_cents,net:body.net_cents});
    id=result.id;
   }else if(ip==='unavailable')id=await original();
   else{
    try{id=await rpc('edb_checkout_origin',{...args,p_ip:ip})}
    catch(e){
     if(e.remoteStatus!==404)throw e;
     console.warn('Registro de origem indisponível.');
     id=await original();
    }
   }
   if(offerSnapshot&&!id)throw new HttpError(409,changed);
   const order=await getOrder(id);
   if(order.payment_mode!==currentMode())throw new HttpError(409,'Pedido de outro ambiente.');
   if(guest&&order.guest_email!==buyer.email)throw new HttpError(403,'Pedido não pertence a este e-mail.');
   if(order.payment_status==='approved')throw new HttpError(409,'Pedido já pago.');
   const items=await getItems(id);
   if(items.length!==ids.length||items.some(i=>!ids.includes(i.product_id)))throw new HttpError(409,'Seleção alterada. Inicie outro pedido.');
   if(discounted&&(order.payment_status!=='pending'||order.total_cents!==body.net_cents||items.reduce((n,i)=>n+i.price_cents,0)!==order.total_cents))throw new HttpError(409,changed);
   if(isOffer&&!discounted&&order.total_cents!==body.expected_total_cents)throw new HttpError(409,changed);
   if(order.preference_id&&!mercadoOrderId(order.preference_id))throw new HttpError(409,'Inicie um novo pedido para usar o checkout atualizado.');
   if(order.checkout_url){
    if(!mercadoOrderId(order.preference_id))throw new HttpError(409,'Este pedido não pode ser retomado.');
    await v8.attachCheckout(order,items,req,body);
    return json({id,url:checkoutUrl(order.checkout_url)});
   }
   const remote=await mp('/v1/orders','POST',checkoutOrder(order,items,buyer,env),id);
   const remoteId=validateMercadoOrder(remote,order,env);
   const link=checkoutUrl(remote.checkout_url);
   await db(`orders?id=eq.${id}`,'PATCH',{preference_id:remoteId,checkout_url:link},'return=minimal');
   if(body.reminder===true&&reminders())await rpc('edb_reminder',{p_id:id,p_op:'opt'}).catch(()=>console.warn('EDB: lembrete indisponível'));
   await v8.attachCheckout(order,items,req,body);
   return json({id,url:link},201);
  }
  if(route==='resume-checkout'&&method==='POST'){if(!payReady())throw new HttpError(503,'Checkout desativado.');const u=await current(req);await v9.take('order_action_user',u.id,30,600);const o=await getOrder(body.order);if(o.customer_id!==u.id)throw new HttpError(403,'Pedido não pertence à conta.');if(o.payment_mode!==currentMode()||!['pending','rejected'].includes(o.payment_status)||o.access_override==='block'||!mercadoOrderId(o.preference_id)||!o.checkout_url)throw new HttpError(409,'Este pedido não pode ser retomado.');return json({id:o.id,url:checkoutUrl(o.checkout_url)})}
  if(route==='webhook'&&method==='POST'){
   const id=mercadoOrderId(url.searchParams.get('data.id'));
   if(!signatureValid({id,requestId:req.headers['x-request-id'],signature:req.headers['x-signature'],secret:env.MP_WEBHOOK_SECRET}))throw new HttpError(401,'Assinatura de notificação inválida.');
   if(!['order','orders_v2'].includes(url.searchParams.get('type')||body.type))return json({ignored:true});
   if(body.data?.id!==undefined&&mercadoOrderId(body.data.id)!==id)throw new HttpError(400,'Notificação inválida.');
   try{
    const result=await record(await getMercadoOrder(id));
    await writeLog(id,result.ignored?'ignored':'processed:'+result.status);
    return json({ok:true});
   }catch(e){
    await writeLog(id,'error:'+String(e.status||500)).catch(()=>{});
    throw e;
   }
  }
  if(route==='study/summary'&&method==='GET'){
   await v9.take('study_public',trustedIP(req,env),90,60);
   const result=await rpc('edb_study',{p_customer:null,p_mode:'live',p_product:uuid(url.searchParams.get('product')),p_action:'summary',p_material:null,p_value:null});
   return json(result?.count>=3?result:{count:0});
  }
  if(route==='library/study'&&method==='POST'){
   const u=await current(req);
   await v9.take('study_user',u.id,120,600);
   const {action,value}=body;
   if(!['list','star','done','rate'].includes(action)||action!=='list'&&(!Number.isInteger(value)||value<0||value>(action==='rate'?5:1)))throw new HttpError(400,'Confira a seleção.');
   const result=await rpc('edb_study',{p_customer:uuid(u.id),p_mode:currentMode(),p_product:action==='list'?null:uuid(body.product),p_action:action,p_material:action==='done'?uuid(body.material):null,p_value:action==='list'?null:value});
   if(!result)throw new HttpError(403,'Confira se sua compra está ativa.');
   return json(result);
  }
  if(route==='library'&&method==='GET'){
   const u=await current(req);
   const ownership=url.searchParams.get('ownership')==='1';
   if(guestEnabled&&!ownership)await rpc('edb_claim_guest_orders',{p_customer:u.id,p_mode:currentMode()});
   const ids=await allowed(u.id);
   if(ownership)return json({owned:ids});
   const [orders,products]=await Promise.all([
    db(`orders?customer_id=eq.${uuid(u.id)}&select=id,total_cents,payment_status,payment_mode,access_override,created_at,order_items(product_id,title,price_cents)&order=created_at.desc&limit=200`),
    ids.length?db(`products?id=in.(${ids.join(',')})&materials.retired_at=is.null&edb_preview_assets.kind=eq.cover&select=id,name,org,kind,materials(id,name,version_no),edb_preview_assets(id,kind)&order=name.asc`):[]
   ]);
   return json({orders,products:products.map(p=>{const {edb_preview_assets,...product}=p;return {...product,cover_url:coverUrl(p)}})});
  }
  if(route==='library/downloads'&&method==='POST'){
   const u=await current(req);
   await v9.take('download_user',u.id,60,3600);
   const product=body.all===true&&body.product===undefined?null:uuid(body.product);
   const owned=await allowed(u.id);
   if(product&&!owned.includes(product))throw new HttpError(403,'Você não possui acesso a este material.');
   const ids=product?[product]:owned;
   if(!ids.length)throw new HttpError(404,'Nenhum PDF disponível para baixar.');
   const products=await db(`products?id=in.(${ids.join(',')})&materials.retired_at=is.null&select=id,name,materials!inner(id,name,storage_path)&order=name.asc`);
   const files=products.flatMap(p=>p.materials.map(m=>({...m,product_id:p.id,product_name:p.name})));
   if(!files.length)throw new HttpError(404,'Nenhum PDF disponível para baixar.');
   // A manifest is not a grant. Each PDF is authorized at the time it is read.
   const downloads=files.map(({id,name,product_id,product_name})=>({id,name,product_id,product_name}));
   return json({name:product?products[0].name:'Biblioteca Edital de Bolso',files:downloads});
  }
  if(route==='download'&&method==='POST'){
   const u=await current(req);
   await v9.take('download_user',u.id,60,3600);
   const material=one(await db(`materials?id=eq.${uuid(body.material)}&retired_at=is.null&select=id,product_id,name,storage_path`));
   if(!(await allowed(u.id)).includes(material.product_id)){
    throw new HttpError(403,'O acesso a este material não está mais ativo. Consulte seus pedidos.');
   }
   const key=env.SUPABASE_SERVICE_ROLE_KEY;
   const path=safePath(material.storage_path);
   const pdf=await fetcher(sb()+'/storage/v1/object/authenticated/materials/'+path,{
    headers:{apikey:key,Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(60000)
   }).catch(()=>null);
   if(!pdf?.ok||!pdf.body){
    await pdf?.body?.cancel();
    throw new HttpError(pdf?.status===404?404:502,'PDF indisponível. Tente novamente.');
   }
   const receiptId=randomUUID();
   try{
    await profile(u);
    await db('edb_download_log','POST',{id:receiptId,customer_id:u.id,material_id:material.id,product_id:material.product_id,payment_mode:currentMode()},'return=minimal');
   }catch(error){await pdf.body.cancel().catch(()=>{});throw error}
   return {status:200,stream:env.EDB_PDF_LABELS==='false'?pdf.body:await deliveryStream(pdf,receiptId),contentType:'application/pdf',cacheControl:'private, no-store, max-age=0'};
  }
  if(route==='reconcile'&&method==='POST'){const u=await current(req);await v9.take('order_action_user',u.id,30,600);const o=await getOrder(body.order);if(o.customer_id!==u.id)throw new HttpError(403,'Pedido não pertence à conta.');const r=await reconcile(o.id);return json({status:r.order.payment_status,checked:r.checked})}
  if(route.startsWith('admin/')){const u=await current(req,true);
   if(route==='admin/radar'&&method==='POST'){
    await v9.take('radar_admin',u.id,80,600);
    let data={op:body.op};
    if(body.op==='add'){
     if(!/^\d{4}-\d{2}-\d{2}$/.test(body.date)||!Number.isFinite(Date.parse(body.date))||new Date(body.date).toISOString().slice(0,10)!==body.date)throw new HttpError(400,'Confira a data da prova.');
     data={...data,title:text(body.title,100),date:body.date,level:text(body.level,70)};
     if(body.source){let source;try{source=new URL(body.source)}catch{}if(source?.protocol!=='https:'||source.username||source.password||source.href.length>500)throw new HttpError(400,'Use um endereço HTTPS do edital.');data.source=source.href}
     for(const name of ['salary','places','candidates','interest','competition']){
      if(body[name]==null)continue;
      if(!Number.isSafeInteger(body[name])||body[name]<0||body[name]>(['interest','competition'].includes(name)?5:100000000))throw new HttpError(400,'Revise os campos numéricos.');
      data[name]=body[name];
     }
    }else if(body.op==='archive')data.id=uuid(body.id);
    else if(body.op!=='list')throw new HttpError(400,'Operação inválida.');
    return json(await rpc('edb_opportunities',{p_actor:u.id,p_mode:currentMode(),p_data:data}));
   }
   if(route==='admin/commercial'&&method==='POST'){
    const data= commercialInput(body);
    await v9.take('commercial_admin',u.id,80,600);
    const report=await rpc('edb_commercial',{p_actor:u.id,p_mode:currentMode(),p_data:data});
    if(data.op==='list'&&report&&reminders())report.reminders=await reminderOp('stats').catch(()=>null);
    return json(report);
   }
   if(route==='admin/order-origin'&&method==='POST'){
    const order=uuid(body.order);
    await v9.take('admin_order_origin',u.id,40,600);
    const origin=await rpc('edb_admin_order_origin',{p_actor:u.id,p_order:order});
    return json({origin:origin?{ip:origin.ip,recorded_at:origin.recorded_at}:null});
   }
   if(route==='admin/clients'&&method==='POST')return json(await clients.manage(u.id,body));
   if(route==='admin/product-visibility'&&method==='POST'){
    const {products,active}=body;
    if(!Array.isArray(products)||products.length<1||products.length>200||!products.every(isUUID)||typeof active!=='boolean'){
     throw new HttpError(400,'Selecione os materiais e informe a ação de publicação.');
    }
    const ids=[...new Set(products.map(id=>id.toLowerCase()))];
    const available=await db(`products?id=in.(${ids.join(',')})&archived_at=is.null&deleted_at=is.null&select=id,active,materials(id)&materials.retired_at=is.null`);
    const eligible=available.filter(product=>!active||product.active||product.materials?.length);
    const unchanged=eligible.filter(product=>product.active===active).map(product=>({id:product.id,active}));
    const changing=eligible.filter(product=>product.active!==active).map(product=>product.id);
    let updated=[];
    if(changing.length){
     const filter=`products?id=in.(${changing.join(',')})&archived_at=is.null&deleted_at=is.null&select=id,active`;
     updated=await db(filter+'&active=eq.'+!active,'PATCH',{active},'return=representation');
     if(updated.length){
      await db('audit_log','POST',updated.map(product=>({
       actor:u.id,action:active?'product_publish':'product_unpublish',product_id:product.id,
       reason:active?'Material publicado na vitrine':'Material retirado da vitrine'
      })),'return=minimal').catch(()=>console.warn('Falha ao registrar ação de publicação no audit_log.'));
     }
     if(updated.length<changing.length){
      const current=await db(filter+'&active=eq.'+active);
      updated=[...new Map([...updated,...current].map(product=>[product.id,product])).values()];
     }
    }
    const done=[...unchanged,...updated];
    const completed=new Set(done.map(product=>product.id));
    return json({products:done,skipped:ids.filter(id=>!completed.has(id))});
   }
   if(route==='admin/material-preview'&&method==='GET'){
    const product=uuid(url.searchParams.get('product'));
    const material=uuid(url.searchParams.get('material'));
    const file=one(await db(`materials?id=eq.${material}&product_id=eq.${product}&select=name,storage_path`),'Arquivo não encontrado neste material.');
    const signed=await storage('object/sign/materials/'+safePath(file.storage_path),'POST',{expiresIn:120});
    if(!signed?.signedURL?.startsWith('/object/sign/materials/'))throw new HttpError(502,'Prévia do PDF indisponível.');
    return json({name:file.name,url:sb()+'/storage/v1'+signed.signedURL});
   }
   if(method==='POST')await profile(u);
   if(route==='admin/dashboard'&&method==='GET'){
    const data=await withAdminHistory(rpc,u.id,await rpc('edb_admin_snapshot',{p_actor:u.id}));
    const support=await rpc('edb_support_health',{}).catch(()=>({unavailable:true}));
    return json({...data,support});
   }
   if(route==='admin/order-access'&&method==='POST'){const o=await getOrder(body.order);if(o.payment_mode!==currentMode())throw new HttpError(409,'Pedido de outro ambiente.');if(!['grant','block','default'].includes(body.override))throw new HttpError(400,'Ação inválida.');await rpc('set_order_access',{p_actor:u.id,p_order:uuid(body.order),p_override:body.override,p_reason:reason(body.reason)});return json({ok:true})}
   if(route==='admin/direct-grant'&&method==='POST'){const c=one(await db(`customers?email=eq.${q(email(body.email))}&select=id`),'Cliente precisa ter entrado na conta ao menos uma vez.');if(typeof body.active!=='boolean')throw new HttpError(400,'Ação inválida.');await rpc('set_direct_grant',{p_actor:u.id,p_customer:c.id,p_product:uuid(body.product),p_active:body.active,p_reason:reason(body.reason),p_mode:currentMode()});return json({ok:true})}
   if(route==='admin/reconcile'&&method==='POST'){const r=await reconcile(uuid(body.order));return json({status:r.order.payment_status,checked:r.checked})}
   if(route==='admin/payment-lookup'&&method==='POST'){const id=mercadoOrderId(text(body.payment,48));if(!id)throw new HttpError(400,'ID de pedido do Mercado Pago inválido.');const result=await record(await getMercadoOrder(id));await writeLog(id,'manual_lookup:'+String(result.status||'ignored'));return json(result)}
   if(route==='admin/product'&&method==='POST'){const p={org:text(body.org,80),name:text(body.name),description:text(body.description,5000),kind:body.kind,exam_role:text(body.exam_role,120),exam_board:text(body.exam_board,100),exam_stage:body.exam_stage??'unspecified',question_count:body.question_count??null,includes_text:text(body.includes_text,2000),price_cents:body.price_cents,active:body.active===true};if(!p.org||!p.name||!p.description||!['resumo','simulado','apostila','kit'].includes(p.kind)||!['unspecified','pre','post'].includes(p.exam_stage)||!Number.isInteger(p.price_cents)||p.price_cents<100||p.price_cents>1000000||(p.question_count!==null&&(!Number.isInteger(p.question_count)||p.question_count<1||p.question_count>10000)))throw new HttpError(400,'Preencha os dados do material e um preço válido.');if(p.active){if(!body.id)throw new HttpError(400,'Cadastre o produto e envie os PDFs antes de ativar.');const existing=one(await db(`products?id=eq.${uuid(body.id)}&select=id,archived_at`));if(existing.archived_at)throw new HttpError(409,'Restaure o material arquivado antes de publicar.');const m=await db(`materials?product_id=eq.${uuid(body.id)}&retired_at=is.null&select=id&limit=1`);if(!m.length)throw new HttpError(400,'Adicione ao menos um PDF antes de ativar.');}if(body.id){const old=one(await db(`products?id=eq.${uuid(body.id)}&select=id,deleted_at`));if(old.deleted_at)throw new HttpError(409,'Recupere o material da lixeira antes de editar.');}const rows=body.id?await db(`products?id=eq.${uuid(body.id)}&deleted_at=is.null`,'PATCH',p,'return=representation'):await db('products','POST',p,'return=representation');const saved=one(rows);await db('audit_log','POST',{actor:u.id,action:body.id?'product_update':'product_create',product_id:saved.id,reason:p.active?'Material publicado ou atualizado':'Material salvo como rascunho'},'return=minimal');return json(saved,201)}
   if(route==='admin/upload-url'&&method==='POST'){const id=uuid(body.product);one(await db(`products?id=eq.${id}&select=id`));const name=text(body.name);if(!name||!name.toLowerCase().endsWith('.pdf')||!Number.isInteger(body.size)||body.size<5||body.size>50*1024*1024)throw new HttpError(400,'Envie um PDF de até 50 MB.');const path=`${id}/${crypto.randomUUID()}.pdf`;const result=await storage('object/upload/sign/materials/'+safePath(path),'POST',{});const link=result.url||result.signedURL;if(!link?.startsWith('/object/upload/sign/'))throw new HttpError(502,'URL de upload inválida.');return json({path,url:sb()+'/storage/v1'+link})}
   if(route==='admin/upload-finish'&&method==='POST'){const id=uuid(body.product),path=text(body.path,200),name=text(body.name);if(!path.startsWith(id+'/')||!isUUID(path.slice(id.length+1,-4))||!path.endsWith('.pdf')||!name.toLowerCase().endsWith('.pdf'))throw new HttpError(400,'Arquivo inválido.');const filename=path.split('/')[1];const files=await storage('object/list/materials','POST',{prefix:id,search:filename,limit:10});const f=files.find(x=>x.name===filename);if(!f||f.metadata?.mimetype!=='application/pdf'||Number(f.metadata?.size)<5||Number(f.metadata?.size)>50*1024*1024)throw new HttpError(400,'PDF não encontrado ou formato/tamanho inválido.');const signed=await storage('object/sign/materials/'+safePath(path),'POST',{expiresIn:60});if(!signed?.signedURL?.startsWith('/object/sign/'))throw new HttpError(502,'Link de validação inválido.');const rr=await fetcher(sb()+'/storage/v1'+signed.signedURL,{headers:{Range:'bytes=0-4'},signal:AbortSignal.timeout(12000)});if(!rr.ok)throw new HttpError(400,'PDF não encontrado.');const reader=rr.body.getReader();let header=Buffer.alloc(0);try{while(header.length<5){const chunk=await reader.read();if(chunk.done)break;header=Buffer.concat([header,Buffer.from(chunk.value).subarray(0,5-header.length)])}}finally{await reader.cancel().catch(()=>{})}if(header.toString()!=='%PDF-')throw new HttpError(400,'Arquivo não contém assinatura PDF.');if(body.replaces){const old=one(await db(`materials?id=eq.${uuid(body.replaces)}&product_id=eq.${id}&retired_at=is.null&select=id`));const next=crypto.randomUUID();await rpc('edb_replace_material',{p_actor:u.id,p_old:old.id,p_new:next,p_name:name,p_path:path});return json({id:next},201)}const row=one(await db('materials','POST',{product_id:id,name,storage_path:path},'return=representation'));await db('audit_log','POST',{actor:u.id,action:'material_attach',product_id:id,reason:'PDF privado anexado'},'return=minimal');return json(row,201)}
  }
  throw new HttpError(404,'Rota não encontrada.');
 }
 return {dispatch};
}
