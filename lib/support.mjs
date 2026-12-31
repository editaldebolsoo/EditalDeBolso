import {setTimeout as sleep} from 'node:timers/promises';
const inbox='contato@editaldebolso.lbthub.com',target='contato@lbthub.com';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x);
const clean=s=>String(s||'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
function address(input){
 if(typeof input!=='string'||/[\r\n\x00]/.test(input))return '';
 const addr=(input.match(/^[^<>]*<([^<>]+)>\s*$/)?.[1]||input).trim();
 return addr.length<=254&&/^[\w.%+'-]+@[\w-]+(?:\.[\w-]+)+$/.test(addr)?addr:'';
}
function intended(m){
 return [...(m.to||[]),...(m.cc||[]),...(m.bcc||[])].some(x=>address(x).toLowerCase()===inbox);
}
const escapeHtml=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function replyCard(sender,subject,content){
 const recipient=encodeURIComponent(sender).replace('%40','@');
 const uri='mailto:'+recipient+'?cc='+inbox+'&subject='+encodeURIComponent('Re: '+subject);
 return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f6f8">
 <div style="max-width:580px;margin:0 auto;font:16px/1.55 Arial,sans-serif;color:#14253a;background:#fff">
 <div style="padding:18px 24px;background:#14253a;color:white;border-top:4px solid #ff784b"><strong>Edital de Bolso</strong> · Atendimento</div>
 <div style="padding:24px;overflow-wrap:anywhere">
 <strong>Mensagem de ${escapeHtml(sender)}</strong>
 <div style="margin:14px 0 24px;white-space:normal">${escapeHtml(content).replace(/\r?\n/g,'<br>')}</div>
 <a href="${escapeHtml(uri)}" style="display:inline-block;padding:12px 18px;background:#ff784b;border-radius:8px;color:#14253a;font-weight:bold;text-decoration:none">Responder com cópia ao Edital</a>
 <p style="font-size:14px;color:#465a6b">Antes de enviar, confira os campos do novo e-mail.<br>De · ${target}<br>Para · ${escapeHtml(sender)}<br>Cc · ${inbox}</p>
 </div></div></body></html>`;
}
export function envelope(m){
 if(!intended(m))return null;
 const sender=address(m.from);
 const headers=Object.fromEntries(Object.entries(m.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
 if(!sender||[target,inbox,'compras@editaldebolso.lbthub.com'].includes(sender.toLowerCase())||
    headers['x-edb-forwarded']||/^(auto-replied|auto-generated)/i.test(headers['auto-submitted']||''))return null;
 const body=m.text?.trim()||String(m.html||'').slice(0,500000).replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]{0,2048}>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').trim();
 const redact=s=>s.replace(/token_hash=[\w-]+/gi,'token_hash=[oculto]');
 const files=(m.attachments||[]).map(a=>clean(a.filename).slice(0,120)||'arquivo');
 const subject='[Edital de Bolso] '+redact(clean(m.subject)).slice(0,180).toWellFormed();
 const content=[...(files.length?['Anexos disponíveis na Resend em Emails → Receiving: '+redact(files.join(', ')).slice(0,1000)]:[]),
  redact(body).slice(0,200000),...(body.length>200000?['Mensagem longa. Consulte a íntegra na Resend.']:[])].join('\n');
 return {from:'Edital de Bolso <'+inbox+'>',to:[target],reply_to:sender,subject,
  headers:{'Auto-Submitted':'auto-generated','X-EDB-Forwarded':'1'},
  html:replyCard(sender,subject,content),
  text:['Contato recebido de '+sender,'Para responder com cópia ao Edital, adicione em Cc '+inbox,'',content].join('\n')};
}
export async function forwardSupport({auth,rpc,key,fetcher,wait=sleep}){
 const ticket=/^Bearer ([a-f0-9]{64})$/.exec(auth||'')?.[1];
 if(!ticket)return {status:401};
 const since=await rpc('edb_support_claim',{p_ticket:ticket});
 if(!since)return {status:401};
 if(!key)throw Error('config');
 let last=0;
 async function call(path,body,id){
  if(last)await wait(Math.max(0,550-(Date.now()-last)));
  last=Date.now();
  const res=await fetcher('https://api.resend.com/emails'+path,{
   redirect:'error',signal:AbortSignal.timeout(7000),method:body?'POST':'GET',
   headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json','Idempotency-Key':'edb-contact/'+id}:{})},
   ...(body?{body:JSON.stringify(body)}:{})});
  if(!res.ok)throw Object.assign(Error('Resend '+res.status),{status:res.status});
  return res.json();
 }
 const jobs=(op,ids=[],cursor_id=null)=>rpc('edb_support_jobs',{op,ids,cursor_id});
 const health=()=>rpc('edb_support_health',{});
 const before=await health();
 let sent=0,failed=0,confirmed=0,review=0;
 // A failed scan must not prevent jobs already discovered from running.
 try{
  const cursor=await jobs('cursor');
  let after=cursor.after;
  for(let page=0;page<3;page++){
   const qs=new URLSearchParams({to:inbox,start_date:new Date(cursor.since).toISOString(),limit:'100'});
   if(after)qs.set('after',after);
   let list;
   try{list=await call('/receiving?'+qs)}
   catch(e){if(after&&[400,404,422].includes(e.status))await jobs('restart');throw e}
   const ids=list.data.filter(m=>uuid(m.id)&&intended(m)&&Date.parse(m.created_at)>=Date.parse(since)).map(m=>m.id);
   const next=list.has_more?list.data.at(-1)?.id:null;
   if(list.has_more&&(!uuid(next)||next===after))throw Error('cursor');
   await jobs('page',ids,next);
   if(!next)break;
   after=next;
  }
 }catch{failed++}
 const batch=await jobs('work');
 for(const {id,out,uncertain} of batch){
  if(!uuid(id))throw Error('job');
  try{
   if(out){
    if(!uuid(out))throw Error('out');
    const receipt=await call('/'+out);
    if(receipt.id!==out||!receipt.to?.includes(target))throw Error('receipt');
    if(['delivered','opened','clicked'].includes(receipt.last_event)){
     await jobs('delivered',[id]);confirmed++;
    }else if(['bounced','failed','suppressed','complained','canceled','cancelled'].includes(receipt.last_event)){
     await jobs('review',[id]);review++;
    }else await jobs('retry',[id]);
    continue;
   }
   // Avoid another POST once the provider's 24h idempotency window may expire.
   if(uncertain){await jobs('review',[id]);review++;continue}
   const m=await call('/receiving/'+id);
   if(m.id!==id)throw Error('id');
   const message=envelope(m);
   if(!message){await jobs('ignored',[id]);continue}
   await jobs('posting',[id]);
   const result=await call('',message,id);
   if(!uuid(result.id))throw Error('send');
   await jobs('sent',[id,result.id]);
   sent++;
  }catch{
   failed++;
   await jobs('retry',[id]);
  }
 }
 const after=await health();
 if(after.alert_due&&(before.stale||after.stale||after.late)){
  const reason=after.stale?'A consulta das mensagens está atrasada.':before.stale?'A consulta voltou a funcionar após uma interrupção.':'Há encaminhamentos sem confirmação de entrega.';
  try{
   const alert=await call('',{
    from:'Edital de Bolso <compras@editaldebolso.lbthub.com>',
    to:['adson@lbthub.com','kauan@lbthub.com','editaldebolso@gmail.com'],
    subject:'[Edital de Bolso] Confira o atendimento na Resend',
    text:reason+' Verifiquem a aba Receiving na Resend e as entregas para a equipe antes de reenviar. Se alguém aguarda atendimento, respondam à mensagem original.',
    headers:{'Auto-Submitted':'auto-generated'}
   },'alert-'+Math.floor(Date.now()/3600000));
   if(!uuid(alert.id))throw Error('alert');
   await jobs('alerted');
  }catch{failed++}
 }
 return {status:failed?502:200,sent,failed,confirmed,review};
}
