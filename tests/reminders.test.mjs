import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackend} from '../lib/backend.mjs';
import {purchaseMarkup,reminderChoice,syncReminder,toggleReminder} from '../public/checkout.mjs';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', mp='ORD01KS5AJ6HTK2HRQ3XJ3C2JCKP9';
const env={APP_URL:'https://editaldebolso.lbthub.com',VERCEL_ENV:'production',MP_MODE:'live',PAYMENTS_ENABLED:'true',MP_ACCESS_TOKEN:'fake',MP_WEBHOOK_SECRET:'mock',MP_COLLECTOR_ID:'123',SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'mock',SUPABASE_PUBLISHABLE_KEY:'mock',SELLER_NAME:'mock',SELLER_DOCUMENT:'mock',SELLER_ADDRESS:'mock',SUPPORT_EMAIL:'example@example.org',POLICY_URL:'https://example.org',RESEND_API_KEY:'mock',EDB_PURCHASE_EMAIL_FROM:'shop@example.org'};
const run=async(status,claim=true,options={})=>{
 const mail=[],ops=[];
 const b=createBackend({...env,...options},async(url,init)=>{
 const res=x=>Response.json(x);
 if(url.endsWith('/rpc/edb_reminder')){
  const {p_op}=JSON.parse(init.body); ops.push(p_op);
  return res(({tick:true,due:[id],claim:claim?{email:'test@example.org'}:{},sent:{},skip:{}})[p_op]);
 }
 if(url.includes('/rest/v1/order_items?order_id=eq.'+id+'&select='))return res([{title:'Simulado com gabarito',price_cents:1990}]);
 if(url.includes('/rest/v1/orders?'))return res([{id,preference_id:mp,payment_mode:'live',payment_status:'pending',access_override:'default',total_cents:1990,checkout_url:'https://www.mercadopago.com.br/checkout/'}]);
 if(url.includes('/v1/orders/'))return res({id:mp,external_reference:id,type:'online',processing_mode:'manual',currency:'BRL',user_id:123,total_amount:'19.90',last_updated_date:new Date().toISOString(),status,status_detail:status==='processed'?'accredited':''});
 if(url==='https://api.resend.com/emails'){mail.push(init);return res({id:'accepted'})}
 throw Error('unexpected');
 });
 const r=await b.dispatch({url:'/api/cron/reminders',method:'GET',headers:{authorization:'Bearer '+id}});
 return {mail,ops,r:r.data};
};
test('aviso com recusa sem autorização prévia para convidado ou conta',()=>{
 for(const account of [null,{email:'test@example.org'}]){
 const html=purchaseMarkup({name:'Teste',price_cents:1990,id,bumps:[]},{paymentsEnabled:true,guestCheckout:true,account,reminders:true});
 assert.match(html,/data-reminder="notice-v1"/);assert.match(html,/24 horas/);assert.match(html,/Prefiro não receber/);assert.doesNotMatch(html,/Quero receber|type="checkbox" data-reminder/);
 }
});
test('apenas pedido em aberto e elegível gera mensagem com chave estável',async()=>{
 const {r,mail,ops}=await run('created');assert.deepEqual(ops,['tick','due','claim','sent']);assert.equal(r.sent,1);assert.equal(mail.length,1);assert.equal(mail[0].headers['Idempotency-Key'],'checkout-reminder/'+id);
 assert.equal((await run('created',false)).mail.length,0);
});
for(const s of ['processing','action_required','processed','canceled','expired','refunded','failed','unknown'])test('sem envio para '+s,async()=>assert.equal((await run(s)).mail.length,0));
test('sem disparo em preview ou com chave de desligamento',async()=>{
 for(const o of [{VERCEL_ENV:'preview'},{EDB_REMINDERS:'false'}])assert.equal((await run('created',true,o)).r.enabled,false);
});
test('agendador não aceita chamada pública',async()=>await assert.rejects(createBackend(env).dispatch({url:'/api/cron/reminders',headers:{},method:'GET'}),e=>e.status===401));
import {reminderEmail} from '../lib/purchase-email.mjs';
test('lembrete usa os itens do mesmo pedido e o checkout original',async()=>{
 const {mail}=await run('created');
 const m=JSON.parse(mail[0].body);
 assert.match(m.html,/Simulado com gabarito/);assert.match(m.html,/href="https:\/\/www.mercadopago.com.br\/checkout\/"/);
 assert.match(m.subject,/sobre o simulado/);assert.doesNotMatch(m.html,/apostilas/i);
});
test('itens com desconto e título escapado, sem recalcular preço pelo catálogo',()=>{
 const args={items:[{title:'Apostilas <IBGE>',price_cents:1791},{title:'Flashcards',price_cents:711}],total:2502,link:'https://www.mercadopago.com.br/?x=1&y=2'};
 const m=reminderEmail(args);
 assert.match(m.html,/Apostilas &lt;IBGE&gt;/);assert.match(m.html,/Flashcards/);assert.match(m.text,/25,02/);assert.match(m.html,/17,91/);assert.match(m.html,/7,11/);assert.match(m.html,/x=1&amp;y=2/);
 assert.throws(()=>reminderEmail({...args,total:2780}));assert.throws(()=>reminderEmail({...args,items:[]}));
});
test('sem aviso não agenda; a recusa acompanha a nova renderização e pode ser desfeita',()=>{
 const button={},span={},box={dataset:{},querySelector:q=>q==='span'?span:button};
 const root={querySelector:()=>box};
 assert.deepEqual(reminderChoice({querySelector:()=>null}),{});
 syncReminder(root);
 assert.deepEqual(reminderChoice(root),{reminder_notice:'v1',reminder_declined:false});
 toggleReminder(root);syncReminder(root);
 assert.equal(reminderChoice(root).reminder_declined,true);
 assert.equal(button.textContent,'Desfazer');
 toggleReminder(root);assert.equal(reminderChoice(root).reminder_declined,false);
});
