import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackend} from '../lib/backend.mjs';
import {purchaseMarkup} from '../public/checkout.mjs';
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
 if(url.includes('/rest/v1/orders?'))return res([{id,preference_id:mp,payment_mode:'live',payment_status:'pending',access_override:'default',total_cents:1990,checkout_url:'https://www.mercadopago.com.br/checkout/'}]);
 if(url.includes('/v1/orders/'))return res({id:mp,external_reference:id,type:'online',processing_mode:'manual',currency:'BRL',user_id:123,total_amount:'19.90',last_updated_date:new Date().toISOString(),status,status_detail:status==='processed'?'accredited':''});
 if(url==='https://api.resend.com/emails'){mail.push(init);return res({id:'accepted'})}
 throw Error('unexpected');
 });
 const r=await b.dispatch({url:'/api/cron/reminders',method:'GET',headers:{authorization:'Bearer '+id}});
 return {mail,ops,r:r.data};
};
test('lembrete opcional para convidado ou conta, desmarcado por padrão',()=>{
 for(const account of [null,{email:'test@example.org'}]){
 const html=purchaseMarkup({name:'Teste',price_cents:1990,id,bumps:[]},{paymentsEnabled:true,guestCheckout:true,account,reminders:true});
 assert.match(html,/data-reminder>/);assert.match(html,/24 horas/);assert.doesNotMatch(html,/checked[^>]*data-reminder|data-reminder[^>]*checked/);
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
