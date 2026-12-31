import {test} from 'node:test';
import assert from 'node:assert/strict';
import {envelope,forwardSupport} from '../lib/support.mjs';
const msg={from:'Ana <ana@example.com>',id:'11111111-1111-4111-a111-111111111111',to:['contato@editaldebolso.lbthub.com'],text:'Teste',subject:'Dúvida',created_at:'2026-12-31T11:00:00Z'};
test('destino fixo e resposta ao remetente, sem encaminhar HTML ativo ou token',()=>{
 const m=envelope({...msg,text:null,html:'<b>Oi</b> token_hash=abcdefghijklmnopqrstuvwxyz',subject:'oi\nBcc: outra',reply_to:['terceiro@example.com']});
 assert.deepEqual(m.to,['contato@lbthub.com']);assert.equal(m.reply_to,'ana@example.com');
 assert.doesNotMatch(m.html,/abcde|<b>/);assert.doesNotMatch(m.text,/abcde|<b>/);assert.doesNotMatch(m.subject,/\n/);
});
test('não encaminha compras, estúdio, loops ou cabeçalhos inválidos',()=>{
 for(const x of [{to:['compras@editaldebolso.lbthub.com']},{to:['contato@studio.lbthub.com']},{from:'contato@lbthub.com'},{from:'a@example.com\r\nBcc:b@invalid.com'},{headers:{'Auto-Submitted':'auto-replied'}}])assert.equal(envelope({...msg,...x}),null);
});
test('chamada sem autorização ou ticket vencido não lê a caixa',async()=>{
 for(const auth of ['', 'Bearer '+'f'.repeat(64)])assert.equal((await forwardSupport({auth,rpc:async()=>null})).status,401);
});
test('rascunho leva cliente em Para e somente atendimento em Cc',()=>{
 const m=envelope({...msg,from:'ana+edb@example.com',subject:'Pedido &bcc=teste@example.com',text:'<img src=x> & "oi"'});
 const link=new URL(m.html.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&'));
 assert.equal(link.protocol,'mailto:');
 assert.equal(decodeURIComponent(link.pathname),'ana+edb@example.com');
 assert.deepEqual([...link.searchParams.keys()],['cc','subject']);
 assert.equal(link.searchParams.get('cc'),msg.to[0]);
 assert.equal(link.searchParams.get('subject'),'Re: '+m.subject);
 assert.doesNotMatch(m.html,/<img/);
 assert.match(m.html,/&lt;img/);
 assert.equal(m.cc,undefined);
 assert.equal(m.reply_to,'ana+edb@example.com');
 assert.equal(envelope({...msg,from:'Suporte - LBTHUB <contato@lbthub.com>',cc:msg.to}),null);
});
const outbound='22222222-2222-4222-b222-222222222222';
function fixture(){
 const f={state:null,posts:[],events:[],alerts:[],health:{},scan:true,event:'delivered'};
 const since='2026-12-30T00:00:00Z';
 f.run=()=>forwardSupport({key:'dummy',auth:'Bearer '+'f'.repeat(64),wait:async()=>{},rpc:async(n,{op,ids})=>{
  if(n.endsWith('claim'))return since;
  if(n.endsWith('health'))return f.health;
  f.events.push(op);
  if(op==='cursor')return {since};
  if(op==='page'&&ids.length&&!f.state)f.state={id:msg.id};
  if(op==='work')return f.state&&!f.closed?[f.state]:[];
  if(op==='sent')f.state.out=ids[1];
  if(['delivered','review','ignored'].includes(op))f.closed=true;
  if(op==='alerted')f.health.alert_due=false;
 },fetcher:async(url,options)=>{
  if(url.includes('?')){
   if(!f.scan)throw Error('HTTP2');
   return Response.json({data:[msg]});
  }
  if(url.endsWith('/'+msg.id))return Response.json(msg);
  if(url.endsWith('/'+outbound))return Response.json({id:outbound,to:['contato@lbthub.com'],last_event:f.event});
  const body=JSON.parse(options.body);
  if(body.to.length===3){f.alerts.push(body);return Response.json({id:outbound})}
  f.posts.push(options.headers['Idempotency-Key']);
  if(f.failPost)return new Response('',{status:429});
  return Response.json({id:outbound});
 }});
 return f;
}
test('falha de transporte, erro temporário e nova tentativa sem duplicidade',async()=>{
 const f=fixture();f.scan=false;assert.equal((await f.run()).failed,1);
 f.scan=true;f.failPost=true;assert.equal((await f.run()).failed,1);
 f.failPost=false;f.scan=false;assert.equal((await f.run()).sent,1);
 f.scan=true;f.event='sent';assert.equal((await f.run()).confirmed,0);
 f.event='delivered';assert.equal((await f.run()).confirmed,1);
 assert.equal((await f.run()).sent,0);
 assert.deepEqual(f.posts,Array(2).fill('edb-contact/'+msg.id));
});
test('devolução exige atenção e alerta sem dados pessoais, sem repetir o envio',async()=>{
 const f=fixture();await f.run();f.health={late:1,alert_due:true};f.event='bounced';
 assert.equal((await f.run()).review,1);await f.run();
 assert.equal(f.alerts.length,1);assert.equal(f.posts.length,1);
 assert.deepEqual(f.alerts[0].to,['adson@lbthub.com','kauan@lbthub.com','editaldebolso@gmail.com']);
 assert.doesNotMatch(JSON.stringify(f.alerts[0]),/ana@|Dúvida|Teste/);
});
test('envio antigo com resultado incerto não é reenviado automaticamente',async()=>{
 const f=fixture();f.state={id:msg.id,uncertain:true};assert.equal((await f.run()).review,1);
 assert.equal(f.posts.length,0);
});
test('alerta quando a consulta está atrasada mesmo sem novos envios',async()=>{
 const f=fixture();f.health={stale:true,alert_due:true};f.scan=false;
 await f.run();assert.equal(f.alerts.length,1);
});
