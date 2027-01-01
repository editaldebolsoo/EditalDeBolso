import {withAdminHistory} from './admin-history.mjs';
// V9: the provider authenticates the JWT before its claims are used.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';
import {HttpError,isUUID} from './mercado.mjs';
const cookie=(h,name)=>String(h||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1);
const fail=(status,message,code)=>Object.assign(new HttpError(status,message),{code});
const clean=(v,max=180)=>typeof v==='string'?v.trim().slice(0,max):'';
export function claims(token,user){try{
 const parts=String(token).split('.');if(parts.length!==3||parts[1].length>12000)throw Error();
 const c=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
 if(c.sub!==user||!isUUID(c.session_id)||!Number.isFinite(c.exp)||c.exp<=Date.now()/1000)throw Error();return c
 }catch{throw fail(401,'Sessão encerrada. Entre novamente.','SESSION_EXPIRED')}}
export function freshMFA(c,now=Date.now()){return c?.aal==='aal2'&&Array.isArray(c.amr)&&c.amr.some(x=>x?.method==='totp'&&Number.isFinite(x.timestamp)&&x.timestamp*1000<=now+30000&&now-x.timestamp*1000<=15*60000)}
export function trustedIP(req,env){const raw=env.VERCEL?req.headers['x-forwarded-for']:req.remoteAddress;const ip=typeof raw==='string'?raw.trim():'';return isIP(ip)?ip:'unavailable'}
export function authorizedBearer(actual,secret){const expected='Bearer '+String(secret||'');return !!secret&&typeof actual==='string'&&Buffer.byteLength(actual)===Buffer.byteLength(expected)&&timingSafeEqual(Buffer.from(actual),Buffer.from(expected))}
export function validateSeller(body){
 const field=(k,n)=>{const v=body[k]??'';if(typeof v!=='string'||v.trim().length>n)throw new HttpError(400,'Campo comercial inválido.');return v.trim()};
 const out={name:field('name',160),document:field('document',40),email:field('email',254),address:field('address',300),policy:field('policy',500)};
 if(out.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email))throw new HttpError(400,'E-mail de atendimento inválido.');
 if(out.policy){let u;try{u=new URL(out.policy)}catch{throw new HttpError(400,'URL de política inválida.')}if(u.protocol!=='https:'||u.username||u.password)throw new HttpError(400,'A política precisa de URL HTTPS válida.')}
 return out
}
export function createV9({env,db,rpc,auth,current,sessionCookies,clearCookies,payReady}){
 const enabled=()=>!!(env.SUPABASE_URL&&env.SUPABASE_SERVICE_ROLE_KEY&&env.SUPABASE_PUBLISHABLE_KEY);
 const required=env.EDB_ADMIN_MFA_REQUIRED==='true';
 async function sellerSettings(){const fallback={name:env.SELLER_NAME||'',document:env.SELLER_DOCUMENT||'',email:env.SUPPORT_EMAIL||'',address:env.SELLER_ADDRESS||'',policy:env.POLICY_URL||''};if(!enabled())return fallback;const rows=await db('edb_store_settings?id=eq.true&select=name,document,email,address,policy');return rows?.[0]||fallback}
 async function logoutSession(u,token){const c=claims(token,u.id);return rpc('edb_logout_session',{p_user:u.id,p_session:c.session_id})}
 const hash=(v)=>createHmac('sha256',env.SUPABASE_SERVICE_ROLE_KEY).update('edb-v9-rate:'+v).digest('hex');
 const json=(data,status=200,cookies)=>({data,status,cookies});
 async function take(scope,key,limit,seconds){if(!enabled())throw new HttpError(503,'Serviço ainda não configurado.');const ok=await rpc('edb_rate_take',{p_scope:scope,p_subject:hash(key),p_limit:limit,p_seconds:seconds});if(ok!==true)throw fail(429,'Muitas solicitações. Tente novamente mais tarde.','RATE_LIMIT')}
 async function log(event,outcome,actor,detail={},subject){if(!enabled())return;try{await db('edb_security_log','POST',{actor:actor||null,event,outcome,subject_hash:subject?hash(subject):null,detail},'return=minimal')}catch{console.warn('V9 security log unavailable')}}
 async function preflight(route,req,body){
  if(!enabled())return;const rules={login:[20,300],checkout:body.guest_email!==undefined?[24,600]:null,'purchase-access/verify':[18,300],'purchase-access/resend':[8,600],signup:[8,600],recover:[5,900],reset:[8,900],refresh:[90,300],'security/mfa-enroll':[5,600],'security/mfa-verify':[12,300],'security/mfa-remove':[5,600],'security/revoke':[6,300],'marketing/consent':[30,300],'marketing/analytics/event':[150,300],preview:[180,300],product:[120,300],'landing-page':[120,300],'sales-page':[120,300]};
  const rule=rules[route];if(!rule)return;const ip=trustedIP(req,env);
  // Global limit first bounds creation of new rate keys; per-IP limit does not depend on an attacker-supplied email.
  await take('global_'+route.replaceAll('/','_').replaceAll('-','_'),'all',route==='marketing/analytics/event'?5000:route==='preview'?5000:route==='login'?500:2000,60);
  await take('ip_'+route.replaceAll('/','_').replaceAll('-','_'),ip,rule[0],rule[1]);
  if(route==='login'&&typeof body.email==='string')await take('login_pair',ip+':'+body.email.trim().toLowerCase().slice(0,254),10,300);
  if(route==='recover'&&typeof body.email==='string')await take('recovery_email',body.email.trim().toLowerCase().slice(0,254),4,3600);
 }
 async function guard(u,token,req,admin=false){
  const c=claims(token,u.id),s=await rpc('edb_session_status',{p_user:u.id,p_session:c.session_id});
  if(!s?.active)throw fail(401,'Sessão expirada ou revogada. Entre novamente.','SESSION_EXPIRED');
  // Email links can open the library, never the administrative panel.
  const passwordAdmin=s.admin===true&&Array.isArray(c.amr)&&c.amr.some(x=>x.method==='password');
  const factors=Array.isArray(s.factors)?s.factors:[],aal2=c.aal==='aal2'&&s.aal==='aal2'&&s.app_mfa===true&&factors.length>0;
  const status={admin:passwordAdmin,session:c.session_id,aal2,factors,required:passwordAdmin&&required,recent:aal2&&freshMFA(c)&&Number.isFinite(Date.parse(s.mfa_at))&&Date.now()-Date.parse(s.mfa_at)<=15*60000&&Date.parse(s.mfa_at)<=Date.now()+30000};
  if(admin){if(!status.admin)throw new HttpError(403,'Acesso reservado aos administradores.');
   if(status.required&&!status.aal2)throw fail(403,'Confirme o código do autenticador para acessar a administração.','MFA_REQUIRED');
   if(status.required&&req.method==='POST'&&!status.recent)throw fail(403,'Confirme novamente o autenticador para realizar esta operação.','STEP_UP_REQUIRED');
   await take('admin_session',status.session,180,60);
  }return status
 }
 function token(req){const t=cookie(req.headers.cookie,'edb_at');if(!t)throw new HttpError(401,'Entre na sua conta.');return t}
 async function account(req){const u=await current(req,false);if(!u.security.admin)throw new HttpError(403,'Acesso reservado à administração.');return u}
 function mustMFA(u,recent=false){if(!u.security.aal2||recent&&!u.security.recent)throw fail(403,'Confirme o autenticador antes de continuar.',recent?'STEP_UP_REQUIRED':'MFA_REQUIRED')}
 const factorId=x=>{if(!isUUID(x))throw new HttpError(400,'Identificador inválido.');return x};
 async function route({route,method,req,url,body}){
  if(!route.startsWith('security/')&&!['admin/security-log','admin/product-history','admin/download-log','admin/expenses','admin/expense','admin/expense-void','admin/archive-product','admin/catalog-action','admin/duplicate-product','admin/ops','admin/store-settings','admin/overview-series'].includes(route))return null;
  if(route.startsWith('security/')){
   const u=await account(req),s=u.security,at=token(req);
   if(route==='security/status'&&method==='GET')return json({required:s.required,aal2:s.aal2,recent:s.recent,factors:s.factors,current_session:s.session,setup_configured:typeof env.EDB_ADMIN_SETUP_CODE==='string'&&env.EDB_ADMIN_SETUP_CODE.length>=24,idle_minutes:30,absolute_hours:12});
   if(route==='security/mfa-enroll'&&method==='POST'){
    if(s.factors.length)mustMFA(u,true);else{const setup=env.EDB_ADMIN_SETUP_CODE;if(typeof setup!=='string'||setup.length<24)throw fail(503,'Configure o código de instalação privado na Vercel.','MFA_SETUP_PENDING');if(!authorizedBearer('Bearer '+String(body.setup_code||''),setup)){await log('mfa_setup','denied',u.id);throw new HttpError(403,'Código de instalação inválido.')}}
    await take('mfa_enroll_user',u.id,5,3600);
    const f=await auth('factors','POST',{factor_type:'totp',friendly_name:clean(body.name,48)||'Edital de Bolso',issuer:'Edital de Bolso'},at);
    if(!isUUID(f?.id)||typeof f.totp?.secret!=='string'||!/^[A-Z2-7]{16,128}$/i.test(f.totp.secret))throw new HttpError(502,'Não foi possível iniciar o autenticador.');
    await db('edb_admin_factors','POST',{factor_id:f.id,user_id:u.id,enrollment_session:s.session},'return=minimal');await log('mfa_enrollment_started','ok',u.id);return json({factor_id:f.id,secret:f.totp.secret})
   }
   if(route==='security/mfa-verify'&&method==='POST'){
    const id=factorId(body.factor_id);if(typeof body.code!=='string'||!/^\d{6}$/.test(body.code))throw new HttpError(400,'Informe o código de seis dígitos.');
    await take('mfa_verify_user',u.id,12,300);
    const record=(await db('edb_admin_factors?factor_id=eq.'+id+'&user_id=eq.'+u.id+'&select=state,enrollment_session,created_at'))[0];if(!record||record.state==='revoked'||(record.state==='pending'&&(record.enrollment_session!==s.session||Date.now()-Date.parse(record.created_at)>15*60000)))throw new HttpError(403,'Autenticador não autorizado ou configuração expirada.');
    try{const ch=await auth('factors/'+id+'/challenge','POST',{},at);if(!isUUID(ch?.id))throw new HttpError(502,'Desafio inválido.');
     const session=await auth('factors/'+id+'/verify','POST',{challenge_id:ch.id,code:body.code},at);
     if(!session?.access_token||!session?.refresh_token)throw new HttpError(502,'Sessão de autenticação inválida.');
     const verified=await auth('user','GET',undefined,session.access_token);
     if(verified?.id!==u.id)throw new HttpError(403,'Sessão inválida.');
     const nextClaims=claims(session.access_token,u.id);if(nextClaims.aal!=='aal2'||!await rpc('edb_trust_factor',{p_user:u.id,p_session:nextClaims.session_id,p_previous:s.session,p_factor:id}))throw new HttpError(403,'Autenticador não autorizado.');const next=await guard(verified,session.access_token,req,false);if(!next.aal2)throw new HttpError(403,'Autenticação adicional não confirmada.');
     await log('mfa_verified','ok',u.id);return json({ok:true,aal2:true},200,sessionCookies(session))
    }catch(e){await log('mfa_verified','denied',u.id);throw e}
   }
   if(route==='security/mfa-remove'&&method==='POST'){
    mustMFA(u,true);const id=factorId(body.factor_id);
    if(s.factors.length<2||!s.factors.some(f=>f.id===id))throw new HttpError(409,'Mantenha pelo menos um autenticador verificado.');
    if(!await rpc('edb_revoke_factor',{p_user:u.id,p_factor:id}))throw new HttpError(409,'Mantenha um autenticador autorizado.');await auth('factors/'+id,'DELETE',undefined,at);await log('mfa_factor_removed','ok',u.id);return json({ok:true})
   }
   if(route==='security/sessions'&&method==='GET'){if(s.required)mustMFA(u);return json({current:s.session,sessions:await rpc('edb_admin_sessions_list',{p_user:u.id})})}
   if(route==='security/revoke'&&method==='POST'){
    if(s.required)mustMFA(u,true);const target=body.all===true?null:factorId(body.session);
    if(target===s.session)throw new HttpError(400,'Use Sair para encerrar a sessão atual.');
    const n=await rpc('edb_admin_sessions_revoke',{p_user:u.id,p_current:s.session,p_target:target});await log('admin_session_revoked','ok',u.id,{count:n});return json({revoked:n})
   }
   throw new HttpError(404,'Rota não encontrada.')
  }
  const u=await current(req,true),q=url.searchParams;
  const limit=Math.min(100,Math.max(1,Math.floor(Number(q.get('limit'))||50))),offset=Math.min(100000,Math.max(0,Math.floor(Number(q.get('offset'))||0)));
  if(route==='admin/security-log'&&method==='GET')return json((await withAdminHistory(rpc,u.id,{events:await db('edb_security_log?select=id,event,outcome,actor,detail,created_at&order=created_at.desc&limit='+limit+'&offset='+offset)})).events);
  if(route==='admin/download-log'&&method==='GET')return json((await withAdminHistory(rpc,u.id,{downloads:await db('edb_download_log?select=id,customer_id,material_id,product_id,payment_mode,created_at,products(name),materials(name),customers(email)&order=created_at.desc&limit='+limit+'&offset='+offset)})).downloads);
  if(route==='admin/product-history'&&method==='GET'){const p=factorId(q.get('product'));return json(await db('edb_product_history?product_id=eq.'+p+'&select=*&order=created_at.desc,id.desc&limit='+limit+'&offset='+offset))}
  if(['admin/archive-product','admin/catalog-action'].includes(route)&&method==='POST'){
   const p=factorId(body.product),action=route==='admin/archive-product'?(body.restore===true?'restore':'archive'):body.action;
   if(!['archive','restore','trash','untrash'].includes(action))throw new HttpError(400,'Ação inválida.');
   const confirmation=body.confirmation;if(confirmation!==(action==='trash'?'EXCLUIR':'CONFIRMAR'))throw new HttpError(400,'Confirme a operação.');
   const result=await rpc('edb_catalog_action',{p_actor:u.id,p_product:p,p_action:action,p_confirmation:confirmation});
   if(!result?.ok)throw new HttpError(result?.status||500,result?.error||'Não foi possível atualizar o material.');
   return json(result)
  }
  if(route==='admin/duplicate-product'&&method==='POST'){
   if(body.confirmation!=='CONFIRMAR')throw new HttpError(400,'Confirme a duplicação.');
   const p=factorId(body.product),r=(await db('products?id=eq.'+p+'&select=org,name,description,kind,exam_role,exam_board,exam_stage,question_count,includes_text,price_cents,landing'))[0];if(!r)throw new HttpError(404,'Material não encontrado.');
   const rows=await db('products','POST',{...r,name:clean(r.name,148)+' (cópia)',active:false},'return=representation');await db('audit_log','POST',{actor:u.id,action:'product_duplicate',product_id:rows[0].id,reason:'Cópia de conteúdo sem arquivos ou pixels'},'return=minimal');return json(rows[0],201)
  }
  if(route==='admin/expenses'&&method==='GET')return json(await db('edb_expenses?select=id,product_id,occurred_on,category,amount_cents,note,voided_at,products(name)&order=occurred_on.desc,created_at.desc&limit='+limit+'&offset='+offset));
  if(route==='admin/expense'&&method==='POST'){
   if(!['ads','gateway','editorial','tax','other'].includes(body.category)||!Number.isInteger(body.amount_cents)||body.amount_cents<1||body.amount_cents>100000000||typeof body.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.date))throw new HttpError(400,'Preencha data, categoria e valor válidos.');
   const p=body.product?factorId(body.product):null;const r=await db('edb_expenses','POST',{product_id:p,occurred_on:body.date,category:body.category,amount_cents:body.amount_cents,note:clean(body.note,300)},'return=representation');await log('expense_created','ok',u.id,{id:r[0].id,product_id:p,category:body.category});return json({ok:true},201)
  }
  if(route==='admin/expense-void'&&method==='POST'){
   const id=factorId(body.id);await db('edb_expenses?id=eq.'+id+'&voided_at=is.null','PATCH',{voided_at:new Date().toISOString()},'return=minimal');await log('expense_voided','ok',u.id,{id});return json({ok:true})
  }
  if(route==='admin/overview-series'&&method==='GET'){
   const start=q.get('start'),end=q.get('end');if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end||''))throw new HttpError(400,'Datas inválidas.');
   const a=new Date(start+'T00:00:00-03:00'),b=new Date(end+'T00:00:00-03:00');if(!Number.isFinite(+a)||!Number.isFinite(+b)||+b<+a||+b-+a>30*86400000)throw new HttpError(400,'Período inválido.');
   const days=await rpc('edb_overview_days',{p_start:start,p_end:end});return json({days});
  }
  if(route==='admin/store-settings'&&method==='GET')return json(await sellerSettings());
  if(route==='admin/store-settings'&&method==='POST'){
   const value=validateSeller(body);
   await db('edb_store_settings?on_conflict=id','POST',{id:true,...value,updated_at:new Date().toISOString()},'resolution=merge-duplicates,return=minimal');
   await log('store_settings_updated','ok',u.id);return json({ok:true});
  }
  if(route==='admin/ops'&&method==='GET'){
   const [queue,webhooks]=await Promise.all([db('edb_marketing_outbox?state=in.(queued,sending,failed)&select=state,attempts,created_at,next_at&order=created_at.desc&limit=100'),db('webhook_log?select=outcome,created_at&order=created_at.desc&limit=30')]);
   return json({database:true,payments:payReady(),mode:env.MP_MODE==='live'?'live':'test',analytics:env.EDB_ANALYTICS_ENABLED==='true',marketing:env.EDB_MARKETING_ENABLED==='true',browserPixel:env.EDB_BROWSER_PIXEL_ENABLED==='true',cronConfigured:!!env.CRON_SECRET,adminMfaRequired:required,queue,webhooks})
  }
  throw new HttpError(404,'Rota não encontrada.')
 }
 return {guard,preflight,take,log,route,required,sellerSettings,logoutSession};
}
