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
 assert.equal(result.customers[0].email,before.customers[0].email);
 for(const row of [result.customers[0],result.orders[0],result.audit[0],result.audit[1],result.grants[0],result.downloads[0],result.events[0]]){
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

import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as adminModule from '../public/admin-v9.mjs';
test('painel exibe a identificação nas três telas sem reativar gerência do pedido',async()=>{
 const data={customers:[{id:'old',email:'old@deleted.invalid'}],orders:[{id:'sale',customer_id:'old',customers:{email:'old@deleted.invalid'},order_items:[],payment_status:'refunded'}],audit:['client_finish','client_delete'].map(action=>({action,customer_id:'old'})),names:{customers:{old:closed},orders:{}}};
 const {names,...raw}=data;
 const admin=await withAdminHistory(async(_,args)=>{
  assert.ok(args.p_customers.includes(raw.customers[0].id));
  assert.ok(args.p_orders.includes(raw.orders[0].id));
  return names;
 },'admin',{...raw,grants:[],products:[],webhooks:[]});
 const code=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const render=code.slice(code.indexOf('function renderAdmin()'),code.indexOf('function edit(id)'))+';renderAdmin()';
 for(const tab of ['grants','orders','audit']){
  const nodes={};
  runInNewContext(render,{tab,admin,adminModule,config:{mode:raw.orders[0].payment_mode},me:{},v9:{load(){}},
   $:id=>nodes[id]??={},table:(_,rows)=>rows.flat().join(' '),btn:String,esc:String,field:String,date:String,cash:String,state:String,override:String});
  const html=nodes[tab==='orders'?'admin-orders':'admin-content'].innerHTML;
  assert.ok(html.includes(names.customers[raw.customers[0].id].email),tab);
  assert.doesNotMatch(html,/@deleted.invalid|Gerenciar acesso/);
  if(tab==='audit'){
   assert.ok(html.indexOf('Exclusões recentes')>=0&&html.indexOf('Exclusões recentes')<html.indexOf('Notificações recebidas'));
   assert.match(html,/Exclusão concluída/);assert.match(html,/Exclusão solicitada/);
  }else assert.match(html,/Usuário excluído/);
 }
});
test('clientes recentes sem pedidos, limite de consulta e falha de identificação',async()=>{
 const customers=Array.from({length:1001},(_,i)=>({id:String(i)}));
 const sizes=[];
 const result=await withAdminHistory(async(_,args)=>{
  sizes.push(args.p_customers.length);
  return {orders:{},customers:args.p_customers.includes('1000')?{'1000':closed}:{}};
 },'admin',{customers});
 assert.deepEqual(sizes,[1000,1]);
 assert.equal(result.customers[1000].deleted_customer,closed);
 assert.equal(historyName({},'uuid@deleted.invalid'),'Usuário excluído · E-mail histórico indisponível');
});

test('compra e biblioteca usam o contato fixo para respostas, inclusive em modo de teste',()=>{
 const support='contato@editaldebolso.lbthub.com';
 for(const mode of [false,true]){
  const options={accessUrl,siteUrl,orderUrl:siteUrl,items:[{title:'Outro <outro@example.com>',price_cents:1990}],total:1990,test:mode,reply_to:'outro@example.com'};
  for(const message of [purchaseEmail(options),libraryEmail(options)]){
   assert.equal(message.reply_to,support);
   assert.ok(message.html.includes('href="mailto:'+support+'"'));
   assert.ok(message.text.includes(support));
   assert.equal(Object.hasOwn(message,'from'),false);
   assert.equal(Object.hasOwn(message,'to'),false);
   assert.equal(message.html.split(secret).length,2);
  }
 }
});
