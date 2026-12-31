import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialInput,coupon} from '../lib/commercial.mjs';
import {purchaseMarkup} from '../public/checkout.mjs';
import {createBackend} from '../lib/backend.mjs';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',code='EDB3333333333';
test('gera código no servidor e limita percentual, valor, quantidade e escopo',()=>{
 const base={op:'create',kind:'fixed',amount:150,limit:1,product:id,code:'MANUAL'};
 assert.match(commercialInput(base).code,/^EDB[A-Z2-9]{10}$/);
 assert.equal(commercialInput({...base,kind:'percent',amount:99}).limit,1);
 for(const change of [{amount:0},{amount:1.5},{kind:'percent',amount:100},{limit:0},{limit:1.2},{limit:100001},{product:'abc'},{kind:'free'}])assert.throws(()=>commercialInput({...base,...change}));
});
test('apenas o preço do servidor vale, código normalizado, sem reserva ao consultar',async()=>{
 const body={coupon:code.toLowerCase(),products:[id],discount:9999};
 const q=await coupon(async(name,args)=>{assert.equal(name,'edb_coupon');assert.deepEqual(args,{p_mode:'test',p_code:code,p_products:[id],p_args:null});return {ok:true,net:1791}},'test',body);
 assert.equal(q.net,1791);
 await assert.rejects(coupon(async()=>({ok:false}),'test',body,{}),e=>e.status===409);
 await assert.rejects(coupon(async()=>assert.fail(),'test',{...body,products:[id,id]}));
});
test('cupom no resumo antes do pagamento, sem campo quando vendas estão bloqueadas',()=>{
 const p={id,price_cents:1990,name:'PDF',bumps:[]};
 const html=purchaseMarkup(p,{paymentsEnabled:true,guestCheckout:true});
 assert.ok(html.includes('data-apply')&&html.indexOf('data-apply')<html.indexOf('Ir para o Mercado Pago'));
 assert.doesNotMatch(purchaseMarkup(p,{}),/data-apply/);
});
test('painel comercial exige autenticação',async()=>{
 const service=createBackend({APP_URL:'https://example.org'});
 await assert.rejects(service.dispatch({url:'/api/admin/commercial',method:'POST',headers:{origin:'https://example.org','content-type':'application/json'},body:{op:'list'}}),e=>e.status===401);
});
