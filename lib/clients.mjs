import {createHash,createHmac,randomUUID} from 'node:crypto';
import {HttpError} from './mercado.mjs';
import {trustedIP} from './v9.mjs';

export function clientServices({env,appUrl,sb,currentMode,email,uuid,reason,auth,http,rpc,v9}){
 const identity=addr=>rpc('edb_library_identity',{addr,pm:currentMode()});
 const verifier=nonce=>createHmac('sha256',env.SUPABASE_SERVICE_ROLE_KEY).update('library:'+uuid(nonce)).digest('base64url');
 const adminAuth=(route,body,method='POST')=>http(sb()+'/auth/v1/admin/'+route,{
  method,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},
  body:JSON.stringify(body)
 },'Não foi possível atualizar o cadastro. Confira o e-mail e tente novamente.');
 async function send(address){
  const link=new URL('/?purchase_access=1',appUrl());
  if(!env.RESEND_API_KEY||!env.EDB_PURCHASE_EMAIL_FROM){
   const nonce=randomUUID();
   link.searchParams.set('library_key',nonce);
   await auth('otp?redirect_to='+encodeURIComponent(link.href),'POST',{
    email:address,create_user:true,code_challenge_method:'s256',
    code_challenge:createHash('sha256').update(verifier(nonce)).digest('base64url')
   });
   return;
  }
  const magic=await adminAuth('generate_link',{type:'magiclink',email:address});
  if(!/^[a-zA-Z0-9_-]{32,160}$/.test(magic?.hashed_token||''))throw new HttpError(502,'Não foi possível gerar o link.');
  link.hash=new URLSearchParams({token_hash:magic.hashed_token});
  const sent=await http('https://api.resend.com/emails',{method:'POST',
   headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({from:env.EDB_PURCHASE_EMAIL_FROM,to:[address],subject:'Acesse sua biblioteca • Edital de Bolso',
    text:'Abra sua biblioteca pelo link de uso único abaixo e confirme o acesso.\n\n'+link.href+'\n\nNão compartilhe este link. Se você não solicitou o acesso, ignore este e-mail.',
    html:'<h2>Edital de Bolso</h2><p>Seus materiais e pedidos ficam na sua biblioteca. Use o botão abaixo e confirme o acesso.</p><p><a style="display:inline-block;padding:14px 20px;background:#102744;color:white;border-radius:10px" href="'+link.href+'">Abrir minha biblioteca</a></p><p>Este link é pessoal e de uso único. Se você não solicitou o acesso, ignore este e-mail.</p>'})
  });
  if(!sent?.id)throw new HttpError(502,'Envio não confirmado.');
 }
 async function requestLink(req,body){
  const addr=email(body.email);
  await v9.take('library_link_ip',trustedIP(req,env),12,600);
  await v9.take('library_link_email',addr,3,600);
  const info=await identity(addr);
  if(info&&!info.blocked&&!info.admin&&(info.registered||info.paid)){
   try{await send(addr)}catch(e){console.warn('Falha no envio do link da biblioteca',e.status||500)}
  }
  return {message:'Se houver uma compra aprovada ou cadastro disponível, você receberá um link de uso único. Confira também o spam.'};
 }
 async function manage(actor,body){
  const action=body.action;
  const run=(p_action,p_data)=>rpc('edb_client_admin',{p_actor:actor,p_mode:currentMode(),p_action,p_data});
  if(action==='list')return run('list',{email:String(body.search||'').slice(0,254),offset:Number.isSafeInteger(body.offset)&&body.offset>0?Math.min(body.offset,1000000):0});
  if(action==='history')return run('history',{id:uuid(body.id)});
  const why=reason(body.reason);
  if(action==='register'){
   const addr=email(body.email),info=await identity(addr);
   if(info.admin||info.registered||info.blocked)throw new HttpError(409,'Este e-mail já possui cadastro. Consulte a lista de clientes.');
   const id=info.id||uuid((await adminAuth('users',{email:addr,email_confirm:false})).id);
   await run('register',{id,email:addr,reason:why});
   return {ok:true,id};
  }
  if(!['guest_invite','invite','block','unblock','sessions','delete','grant','revoke'].includes(action))throw new HttpError(400,'Ação inválida.');
  const id=uuid(body.id),data={id,reason:why};
  if(action==='grant'||action==='revoke'){
   data.product=uuid(body.product);
   if(action==='grant'&&body.expires){
    const end=Date.parse(body.expires);
    if(!Number.isFinite(end)||end<=Date.now())throw new HttpError(400,'Escolha uma data futura.');
    data.expires=new Date(end).toISOString();
   }
  }
  if(action==='delete'){
   data.confirm=email(body.confirm);
   if(body.ack!=='EXCLUIR')throw new HttpError(400,'Digite EXCLUIR para confirmar.');
  }
  const target=await run(action,data);
  if(action==='invite'||action==='guest_invite'){
   const recipient=await identity(target.email);
   if(recipient.admin||recipient.blocked||(!recipient.registered&&!recipient.paid))throw new HttpError(409,'Atualize a lista de clientes.');

   await v9.take('admin_invite_email',target.email,4,600);
   await send(target.email);
  }
  if(action==='delete'){
   // Keep the customer blocked until Auth confirms irreversible soft deletion.
   try{
    const info=await identity(target.email);
    if(info.admin||info.id&&info.id!==id)throw Error();
    if(info.id)await adminAuth('users/'+id,{should_soft_delete:true},'DELETE');
    if((await identity(target.email)).id===id)throw Error();
    await run('finish',data);
   }catch{throw new HttpError(409,'Conta bloqueada. Exclusão pendente de confirmação. Tente concluir novamente.')}
  }
  return {ok:true};
 }
 return {identity,verifier,requestLink,manage};
}
