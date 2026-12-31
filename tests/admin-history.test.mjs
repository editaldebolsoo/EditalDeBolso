import test from 'node:test';
import assert from 'node:assert/strict';
import {libraryEmail,purchaseEmail} from '../lib/purchase-email.mjs';
import {historyName} from '../public/admin-v9.mjs';
import {withAdminHistory} from '../lib/admin-history.mjs';
const siteUrl='https://edital.example.com',secret='t'.repeat(50);
const accessUrl=siteUrl+'/?purchase_access=1#token_hash='+secret;
test('link avulso usa a mesma marca da compra sem simular pagamento',()=>{
 const access=libraryEmail({siteUrl,accessUrl}),sale=purchaseEmail({items:[],total:10,orderUrl:siteUrl,accessUrl});
 for(const email of [sale,access]){
  assert.ok(email.html.includes(siteUrl+'/campanha/edital-de-bolso.png'));
  assert.match(email.html,/bgcolor="#14253a"/);
  assert.match(email.html,/bgcolor="#ff784b"/);
  assert.match(email.html,/>Abrir minha biblioteca<\/a>/);
  assert.match(email.html,/name="viewport"/);
  for(const part of [email.text,email.html])assert.equal(part.split(secret).length,2);
  assert.ok(!email.subject.includes(secret));
 }
 for(const part of [access.text,access.html]){
  assert.match(part,/uso único/);assert.match(part,/ignore este e-mail/);
  assert.ok(part.includes(siteUrl+'/?view=library'));
  assert.doesNotMatch(part,/Total pago|Compra confirmada|Resumo do pedido/);
 }
});
test('mensagem rejeita origem, protocolo ou formato de link inesperado',()=>{
 for(const invalid of [accessUrl.replace('edital.','external.'),accessUrl.replace('https:','http:'),accessUrl+'?extra',siteUrl,accessUrl.replace(secret,'')]){
  assert.throws(()=>libraryEmail({siteUrl,accessUrl:invalid}));
 }
});
const closed={email:'comprador@example.com',deleted_at:'2026-12-30T15:00:00Z'};
test('preserva o cadastro anonimizado e separa pedidos por identificador, inclusive na recompra',async()=>{
 const data={customers:[{id:'old',email:'old@deleted.invalid'}],orders:[{id:'old-order',customer_id:'old'},{id:'new-order',customer_id:'new',customers:{email:closed.email}}],
  audit:[{customer_id:'old'},{order_id:'old-order'},{customer_id:'new'}],events:[{actor:'old'},{actor:null}],downloads:[{customer_id:'old'}],grants:[{customer_id:'old',active:false}]};
 const before=structuredClone(data);
 const result=await withAdminHistory(async(name,args)=>{
  assert.equal(name,'edb_admin_history_names');assert.equal(args.p_actor,'admin');
  assert.deepEqual(args.p_customers,['old','new']);assert.deepEqual(args.p_orders,['old-order','new-order']);
  return {customers:{old:closed},orders:{'old-order':closed}};
 },'admin',data);
 assert.deepEqual(data,before);
 assert.deepEqual(result.customers,before.customers);
 for(const row of [result.orders[0],result.audit[0],result.audit[1],result.grants[0],result.downloads[0],result.events[0]]){
  assert.match(historyName(row),/Usuário excluído/);
  assert.equal(row.deleted_customer.email,closed.email);
 }
 for(const row of [result.orders[1],result.audit[2],result.events[1]])assert.equal(row.deleted_customer,undefined);
 assert.equal(result.grants[0].active,false);
});
test('dados de histórico são escapados e não viram HTML',()=>{
 const html=historyName({deleted_customer:{...closed,email:'<nome>&teste@example.com'}});
 assert.ok(html.includes('&lt;nome&gt;&amp;teste'));assert.ok(!html.includes('<nome>'));
});
test('indisponibilidade da identificação histórica não derruba pedidos nem libera acesso',async()=>{
 const data={orders:[{id:'a',payment_status:'refunded'}]};
 assert.equal(await withAdminHistory(async()=>{throw Error()},'admin',data),data);
});
