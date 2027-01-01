// Vercel preview has no production backend. Only synthetic products and orders.
import {readFileSync} from 'node:fs';
const products=['Apostila de demonstração','Simulado de demonstração'].map((name,i)=>({
 id:'11111111-2222-4333-8444-55555555555'+i,org:'Homologação',name,kind:i?'simulado':'apostila',price_cents:i?790:1990,
 description:'Ambiente de testes. Use somente dados fictícios. Não há cobrança ou envio de e-mail.',
 exam_stage:'unspecified',landing:{},bumps:[],materials:[],active:true
}));
export function previewBackend(){
 return {async dispatch(req){
  const url=new URL(req.url,'https://example.invalid');
  const route=url.searchParams.get('route')||url.pathname.replace(/^\/api\//,'');
  const json=(data,status=200)=>({status,data});
  if(req.method==='GET'){
   if(['landing-page','sales-page'].includes(route))return {status:200,html:readFileSync('public/index.html','utf8')};
   if(route==='health')return json({sandbox:true,mode:'test',paymentsEnabled:true,databaseConfigured:false,guestCheckout:true,reminders:true,seller:{}});
   if(route==='catalog')return json(products);
   if(route==='product')return json(products.find(x=>x.id===url.searchParams.get('id'))||products[0]);
   if(route==='marketing/consent')return json({analytics:false,marketing:false});
   if(route==='me')return json({code:'SESSION_ABSENT'},401);
  }
  if(route==='checkout'&&req.method==='POST'){
   const ids=req.body?.products;
   if(!Array.isArray(ids)||!ids.length||ids.length>2||new Set(ids).size!==ids.length||ids.some(id=>!products.some(x=>x.id===id)))return json({error:'Material de teste inválido.'},400);
   return json({sandbox:true,total:products.filter(x=>ids.includes(x.id)).reduce((n,x)=>n+x.price_cents,0)},201);
  }
  return json({error:'Operação indisponível na homologação.'},403);
 }};
}
