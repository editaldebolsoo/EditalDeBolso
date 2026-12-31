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
export function envelope(m){
 if(!intended(m))return null;
 const sender=address(m.from);
 const headers=Object.fromEntries(Object.entries(m.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
 if(!sender||[target,inbox,'compras@editaldebolso.lbthub.com'].includes(sender.toLowerCase())||
    headers['x-edb-forwarded']||/^(auto-replied|auto-generated)/i.test(headers['auto-submitted']||''))return null;
 const body=m.text?.trim()||String(m.html||'').slice(0,500000).replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]{0,2048}>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').trim();
 const redact=s=>s.replace(/token_hash=[\w-]+/gi,'token_hash=[oculto]');
 const files=(m.attachments||[]).map(a=>clean(a.filename).slice(0,120)||'arquivo');
 return {from:'Edital de Bolso <'+inbox+'>',to:[target],reply_to:sender,
  subject:'[Edital de Bolso] '+redact(clean(m.subject)).slice(0,180),
  headers:{'Auto-Submitted':'auto-generated','X-EDB-Forwarded':'1'},
  text:['Contato recebido de '+sender,'Confira o endereço antes de responder.',
   ...(files.length?['Anexos disponíveis na Resend em Emails → Receiving: '+files.join(', ').slice(0,1000)]:[]),
   '',redact(body).slice(0,200000),...(body.length>200000?['Mensagem longa. Consulte a íntegra na Resend.']:[])].join('\n')};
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
  if(!res.ok)throw Error('Resend '+res.status);
  return res.json();
 }
 let sent=0,failed=0,after='';
 for(let page=0;page<10&&sent+failed<6;page++){
  const qs=new URLSearchParams({to:inbox,start_date:new Date(since).toISOString(),limit:'100'});
  if(after)qs.set('after',after);
  const list=await call('/receiving?'+qs);
  const ids=list.data.filter(m=>uuid(m.id)&&intended(m)&&Date.parse(m.created_at)>=Date.parse(since)).map(m=>m.id);
  const done=new Set(ids.length?await rpc('edb_support_done',{p_ids:ids}):[]);
  for(const id of ids){
   if(done.has(id))continue;
   if(sent+failed>=6)break;
   try{
    const m=await call('/receiving/'+id);
    if(m.id!==id)throw Error('id');
    const message=envelope(m);
    if(!message){await rpc('edb_support_save',{p_id:id,p_sent:id});continue}
    const out=await call('',message,id);
    if(!uuid(out.id))throw Error('send');
    await rpc('edb_support_save',{p_id:id,p_sent:out.id});
    sent++;
   }catch{failed++}
  }
  after=list.data.at(-1)?.id;
  if(!list.has_more||!uuid(after))break;
 }
 return {status:failed?502:200,sent,failed};
}
