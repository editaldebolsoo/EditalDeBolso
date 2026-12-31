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
test('repetição de leitura não repete a entrega e falhas permitem nova tentativa',async()=>{
 const done=[];let calls=0;
 const opt={key:'dummy',auth:'Bearer '+'f'.repeat(64),wait:async()=>{},rpc:async(n,p)=>{
 if(n.endsWith('claim'))return '2026-12-30T00:00:00Z';
 if(n.endsWith('done'))return done;
 done.push(p.p_id);
 },fetcher:async(url,options)=>{
 if(url.includes('?'))return Response.json({data:[msg]});
 if(url.endsWith(msg.id))return Response.json(msg);
 assert.equal(options.headers['Idempotency-Key'],'edb-contact/'+msg.id);
 calls++;return calls===1?new Response('',{status:429}):Response.json({id:'22222222-2222-4222-b222-222222222222'});
 }};
 assert.equal((await forwardSupport(opt)).failed,1);
 assert.equal((await forwardSupport(opt)).sent,1);
 assert.equal((await forwardSupport(opt)).sent,0);
 assert.equal(calls,2);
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
