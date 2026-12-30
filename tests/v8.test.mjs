import test from 'node:test';
import assert from 'node:assert/strict';
import {createV8,validConsent,attribution,campaignPath,slugId,reportRange,configFromEnv,effectivePixel,makePurchases,normalizeLanding,magicMatches,POLICY} from '../lib/v8.mjs';
import {createBackend} from '../lib/backend.mjs';
import {landingMarkup,salesMarkup,buildCampaign,productPath,marketingPath,contestsWithCounts} from '../public/v8.mjs';
const orderId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',a='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',b='cccccccc-cccc-4ccc-8ccc-cccccccccccc',c='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const now=Date.now(),approved=new Date(now-10000).toISOString(),consent={id:c,marketing:true,analytics:true,version:POLICY,expires_at:new Date(now+86400000).toISOString(),updated_at:new Date(now-60000).toISOString()};
const order={id:orderId,payment_mode:'live',payment_status:'approved',verified:true,total_cents:3990,approved_at:approved};
const items=[{product_id:a,price_cents:1990},{product_id:b,price_cents:2000}],allowed=new Set(['123456','234567']),snapshot={[a]:'123456',[b]:'234567'};
const events=(o={})=>makePurchases({order,items,consent,allowed,snapshot,now,...o});
test('V8 agrupa compras por pixel sem duplicar valor e com event_id estável',()=>{const e=events();assert.equal(e.length,2);assert.equal(e.reduce((s,r)=>s+r.custom_data.value,0),39.9);assert.deepEqual(e.map(r=>r.event_id),events().map(r=>r.event_id));assert.equal(events({snapshot:{[a]:'123456',[b]:'123456'}})[0].custom_data.value,39.9)});
test('V8 exclui testes, pendentes, cortesias, consentimento expirado ou posterior à compra',()=>{for(const patch of [{payment_mode:'test'},{payment_status:'pending'},{payment_status:'rejected'},{payment_status:'refunded'},{verified:false}])assert.deepEqual(events({order:{...order,...patch}}),[]);assert.deepEqual(events({consent:{...consent,marketing:false}}),[]);assert.deepEqual(events({consent:{...consent,expires_at:approved}}),[]);assert.deepEqual(events({consent:{...consent,updated_at:new Date(now).toISOString()}}),[])});
test('V8 não envia valor de item desativado nem de pixel não autorizado',()=>{assert.equal(events({snapshot:{[a]:'123456',[b]:'999999'}})[0].custom_data.value,19.9);assert.deepEqual(events({snapshot:{}}),[]);assert.throws(()=>events({items:[items[0]]}))});
test('V8 configuração default, custom e disabled',()=>{const cf=configFromEnv({META_PIXEL_ID:'123456',META_PIXEL_TOKENS_JSON:'{"123456":"private","234567":"private"}',META_GRAPH_API_VERSION:'v24.0'});assert.equal(cf.enabled,false);assert.equal(effectivePixel(null,cf),'123456');assert.equal(effectivePixel({mode:'custom',pixel_id:'234567'},cf),'234567');assert.equal(effectivePixel({mode:'disabled'},cf),null);assert.equal(effectivePixel({mode:'custom',pixel_id:'999999'},cf),null)});
test('V8 filtros de UTM rejeitam e-mail, telefone e parâmetros desconhecidos',()=>{assert.deepEqual(attribution({utm_source:'meta',utm_campaign:'ibge_2026',utm_content:'a@b.com',utm_term:'79999999999',url:'https://example.org'}),{utm_source:'meta',utm_campaign:'ibge_2026'})});
test('V8 URL compartilhável inclui id e mesmo slug na interface e servidor',()=>{const p={id:a,name:'Simulado IBGE – Recenseador'};assert.equal(campaignPath(p),marketingPath(p));assert.notEqual(campaignPath(p),productPath(p));assert.equal(slugId(productPath(p)),a);assert.equal(slugId('invalid'),null);const u=new URL(buildCampaign('https://edital.example.com',p,{utm_source:'meta',utm_content:'bad@email.com'}));assert.equal(u.pathname,marketingPath(p));assert.equal(u.searchParams.get('utm_source'),'meta');assert.equal(u.searchParams.has('utm_content'),false)});
test('V8 data de relatório inclui dia final no fuso brasileiro e limita intervalo',()=>{assert.deepEqual(reportRange('2026-12-25','2026-12-25'),{p_start:'2026-12-25T03:00:00.000Z',p_end:'2026-12-26T03:00:00.000Z'});assert.throws(()=>reportRange('2026-02-30','2026-03-01'));assert.throws(()=>reportRange('2025-01-01','2026-12-01'))});
test('V8 consentimento versionado e independente',()=>{assert.equal(validConsent(consent,'analytics',now),true);assert.equal(validConsent({...consent,version:'old'},'analytics',now),false);assert.equal(validConsent({...consent,analytics:false},'analytics',now),false);assert.equal(validConsent({...consent,analytics:false},'marketing',now),true)});
test('V8 campos comerciais e questão demonstrativa são validados',()=>{const l=normalizeLanding({page_count:12,syllabus:'A\nB',demo:{question:'Q',options:['A','B'],correct:1,explanation:'Comentário'}});assert.deepEqual(l.syllabus,['A','B']);assert.equal(l.demo.correct,1);assert.throws(()=>normalizeLanding({page_count:-1}));assert.throws(()=>normalizeLanding({demo:{question:'Q',options:['A'],correct:1}}))});
test('V8 valida assinatura dos arquivos de amostra',()=>{assert.equal(magicMatches('application/pdf',Buffer.from('%PDF-1.7')),true);assert.equal(magicMatches('image/jpeg',Buffer.from([255,216,255,0])),true);assert.equal(magicMatches('image/png',Buffer.from('fake')),false);assert.equal(magicMatches('application/pdf',Buffer.from('<html>')),false)});
test('V8 landing escapa dados e prévia não tem compra',()=>{const p={id:a,name:'<script>alert(1)</script>',org:'IBGE',description:'<img onerror=alert(1)>',price_cents:1990,landing:{demo:{question:'Questão',options:['A','B'],correct:0,explanation:'Comentário'}},assets:[{id:b,kind:'cover',name:'Capa',mime:'image/png'}]};const html=landingMarkup(p,{},true);assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('data-act="buy"'));assert.ok(html.includes('&amp;draft=1'));assert.ok(landingMarkup(p,{paymentsEnabled:true}).includes('?view=checkout'));assert.ok(!html.includes('?view=checkout'))});
const req=(route,body,headers={})=>({route,method:body===undefined?'GET':'POST',url:new URL('https://edital.example.com/api/'+route),body:body||{},req:{headers}});
test('landing entrega os detalhes no HTML inicial e preserva a campanha no link de compra',async()=>{
 const product={id:a,name:'Simulado',org:'IBGE',description:'Descrição completa do material.',price_cents:1990,
  includes_text:'Gabarito comentado',landing:{commercial_title:'Simulado $& </template>',benefits:['Questões comentadas']},
  materials:[{id:b}],edb_preview_assets:[]};
 const calls=[];
 const v8=createV8({env:{},db:async route=>{calls.push(route);return [product]},appUrl:()=>new URL('https://edital.example.com'),payReady:()=>true});
 const request=req('landing-page');
 request.url.search=new URLSearchParams({slug:'simulado-'+a,utm_source:'instagram'});
 const {html,status}=await v8.route(request);
 assert.equal(status,200);
 assert.equal(calls.length,1);
 assert.match(html,/<h1>Simulado \$&amp; &lt;\/template&gt;<\/h1>/);
 assert.match(html,/<li>Gabarito comentado<\/li>/);
 assert.match(html,/utm_source=instagram&amp;view=checkout/);
 assert.match(html,/<template id="material-data">/);
 assert.doesNotMatch(html,/Carregando detalhes do material/);
});

function moduleFixture({enabled=false}={}){const calls=[];const cfg={APP_URL:'https://edital.example.com',SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'secret',SUPABASE_PUBLISHABLE_KEY:'public',EDB_ANALYTICS_ENABLED:enabled?'true':'false'};const db=async(route,method,body)=>{calls.push({route,method,body});if(route.startsWith('edb_marketing_consent'))return [consent];return []};const v8=createV8({env:cfg,db,rpc:async(name,args)=>{calls.push({name,args});return true},appUrl:()=>new URL(cfg.APP_URL),current:async()=>{throw Object.assign(Error('Entre na sua conta.'),{status:401})}});return {v8,calls}}
test('V8 bloqueia compra forjada pelo navegador',async()=>{const {v8,calls}=moduleFixture({enabled:true});await assert.rejects(()=>v8.route(req('marketing/analytics/event',{event:'Purchase',product:a,session:b})),{status:400});assert.equal(calls.length,0)});
test('V8 flag desativada e ausência de consentimento não persistem eventos',async()=>{for(const enabled of [true,false]){const {v8,calls}=moduleFixture({enabled});const r=await v8.route(req('marketing/analytics/event',{event:'ViewContent',product:a,session:b}));assert.equal(r.data.recorded,false);assert.equal(calls.length,0)}});
test('V8 rotas de marketing, relatórios e landing administrativa exigem autenticação',async()=>{const {v8,calls}=moduleFixture();for(const r of ['marketing/admin/analytics','marketing/admin/pixel','admin/landing','admin/preview-upload','admin/preview-remove'])await assert.rejects(()=>v8.route(req(r,{})),{status:401});assert.equal(calls.length,0)});
test('V8 rotina protegida exige segredo e nenhuma chamada externa é realizada',async()=>{const {v8,calls}=moduleFixture();await assert.rejects(()=>v8.route(req('cron/v8')),{status:401});assert.equal(calls.length,0)});
test('V8 integração mantém validação de origem da V7',async()=>{const backend=createBackend({APP_URL:'https://edital.example.com'},async()=>{throw Error('unexpected')});await assert.rejects(()=>backend.dispatch({url:'/api/marketing/consent',method:'POST',body:{analytics:true,marketing:true},headers:{origin:'https://evil.example.com','content-type':'application/json'}}),{status:403})});

import {createBrowserMarketing,groupedParams} from '../public/pixel.mjs';
test('Pixel antes da escolha libera só o navegador e respeita recusa, expiração e bloqueio por produto',async()=>{
 const env={
  SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test',SUPABASE_PUBLISHABLE_KEY:'test',
  EDB_MARKETING_ENABLED:'true',EDB_BROWSER_PIXEL_ENABLED:'true',META_GRAPH_API_VERSION:'v24.0',
  META_PIXEL_ID:'123456',META_PIXEL_TOKENS_JSON:'{"123456":"test","234567":"test"}'
 };
 let choice=null,mode='custom';
 const db=async path=>{
  if(path.startsWith('edb_marketing_consent'))return choice?[choice]:[];
  if(path.startsWith('edb_marketing_pixel?mode='))return [];
  if(path.startsWith('edb_marketing_pixel'))return [{mode,pixel_id:'234567'}];
  if(path.startsWith('products?'))return [{id:a,active:true}];
  throw Error(path);
 };
 const api=createV8({env,db});
 const get=async(path,headers={})=>{
  const input=req(path,undefined,headers);
  input.route=path.split('?')[0];
  return (await api.route(input)).data;
 };
 const product='marketing/pixel?product='+a;
 const fresh=await get('marketing/consent');
 assert.equal(fresh.pixelBeforeChoice,true);
 assert.equal(fresh.decided,false);
 assert.equal(fresh.site_pixel_id,'123456');
 assert.equal(fresh.marketing,false);
 assert.equal((await get('marketing/consent',{cookie:'edb_mc=invalid'})).pixelBeforeChoice,false);
 assert.equal(fresh.analytics,false);
 assert.equal((await get(product)).pixel_id,'234567');
 mode='disabled';
 assert.equal((await get(product)).pixel_id,null);
 mode='default';
 const headers={cookie:'edb_mc='+c};
 for(choice of [null,{...consent,marketing:false},{...consent,expires_at:approved}, {...consent,version:'old'}]){
  const state=await get('marketing/consent',headers);
  assert.equal(state.pixelBeforeChoice,false);
  assert.equal(state.site_pixel_id,null);
  assert.equal((await get(product,headers)).pixel_id,null);
 }
 choice=consent;
 assert.equal((await get('marketing/consent',headers)).site_pixel_id,'123456');
 assert.equal((await get(product,headers)).pixel_id,'123456');
});
test('PageView da home dispara uma vez antes da escolha, sem UTMs de pedido ou reenvio no aceite',async()=>{
 const scripts=[],w={location:{pathname:'/',search:'?utm_source=meta'}};
 const d={createElement:()=>({}),head:{append:s=>scripts.push(s)}};
 const t=createBrowserMarketing({w,d,request:()=>assert.fail('Home não depende de um produto')});
 const prefs={marketing:false,browserPixelEnabled:true,decided:false,pixelBeforeChoice:true,site_pixel_id:'123456'};
 t.configure(prefs);
 assert.equal(await t.pageView(),true);
 assert.deepEqual(t.context(),{});
 t.configure({...prefs,decided:true,marketing:true,pixelBeforeChoice:false});
 await t.pageView();
 assert.equal(scripts.length,1);
 assert.deepEqual(w.fbq.queue.filter(x=>x[0]==='trackSingle').map(x=>[...x]),[['trackSingle','123456','PageView',{}]]);
});
test('Home sem pixel padrão, sessão privada, recusa e GPC não carregam o SDK',async()=>{
 const w={location:{pathname:'/',search:''},navigator:{}},d={head:{append:()=>assert.fail()},createElement:()=>({})};
 const t=createBrowserMarketing({w,d});
 const fresh={marketing:false,browserPixelEnabled:true,decided:false,pixelBeforeChoice:true,site_pixel_id:'123456'};
 for(const patch of [{site_pixel_id:null},{browserPixelEnabled:false},{decided:true},{pixelBeforeChoice:false}]){
  t.configure({...fresh,...patch});assert.equal(await t.pageView(),false);
 }
 t.configure(fresh);
 for(const query of ['?view=account','?purchase_access=1','?return=success','?type=recovery&token_hash=private','?produto='+a]){
  w.location.search=query;assert.equal(await t.pageView(),false);
 }
 w.location.search='';w.navigator.globalPrivacyControl=true;t.configure(fresh);
 assert.equal(await t.pageView(),false);
});
test('Recusa descarta a fila do SDK e invalida requisições de produto em andamento',async()=>{
 let finish;
 const w={location:{pathname:'/material/x',search:''}},d={cookie:'',createElement:()=>({}),head:{append:()=>{}}};
 const t=createBrowserMarketing({w,d,request:()=>new Promise(resolve=>{finish=resolve})});
 const p={id:a,price_cents:1990};
 t.configure({marketing:false,browserPixelEnabled:true,pixelBeforeChoice:true,decided:false});
 const view=t.action('PageView',[p]);
 finish({pixel_id:'123456'});
 assert.equal(await view,true);
 const pending=t.action('ViewContent',[p]);
 t.stop();
 finish({pixel_id:'123456'});
 assert.equal(await pending,false);
 assert.deepEqual(w.fbq.queue.map(q=>[...q]),[['consent','revoke']]);
 assert.equal(await t.action('AddToCart',[p]),false);
});
test('V8 SDK bloqueado sem configuração, com flag desligada ou no admin',async()=>{
 const calls=[],scripts=[],storage=new Map(),w={location:{pathname:'/material/x',search:'?utm_source=meta'},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}},d={cookie:'',createElement:()=>({}),head:{append:s=>scripts.push(s)}};
 const t=createBrowserMarketing({w,d,request:async(path)=>{calls.push(path);return {pixel_id:'123456'}}}),p={id:a,price_cents:1990};
 await t.action('ViewContent',[p]);t.configure({marketing:true,browserPixelEnabled:false});await t.action('ViewContent',[p]);assert.equal(calls.length,0);assert.equal(scripts.length,0);
 t.configure({marketing:true,browserPixelEnabled:true});w.location.pathname='/admin';await t.action('ViewContent',[p]);assert.equal(calls.length,0);assert.equal(scripts.length,0);
 w.location.pathname='/material/x';await t.action('ViewContent',[p]);assert.equal(scripts.length,1);assert.ok(w.fbq.queue.some(q=>q[0]==='trackSingle'&&q[2]==='ViewContent'));
 assert.equal(await t.action('Purchase',[p]),false);t.stop();await t.action('AddToCart',[p]);assert.equal(calls.length,1);assert.ok(w.fbq.queue.some(q=>q[0]==='consent'&&q[1]==='revoke'));
});
test('V8 navegador distribui valores por pixel sem total duplicado',async()=>{
 const storage=new Map(),w={location:{pathname:'/material/x',search:''},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}},d={cookie:'',createElement:()=>({}),head:{append:()=>{}}};
 const t=createBrowserMarketing({w,d,request:async(path)=>({pixel_id:path.endsWith(a)?'123456':'234567'})});
 t.configure({marketing:true,browserPixelEnabled:true});await t.action('InitiateCheckout',[{id:a,price_cents:1990},{id:b,price_cents:2000}],'order');
 const q=w.fbq.queue.filter(x=>x[0]==='trackSingle'&&x[2]==='InitiateCheckout');assert.equal(q.length,2);assert.equal(q.reduce((n,x)=>n+x[3].value,0),39.9);await t.action('InitiateCheckout',[{id:a,price_cents:1990},{id:b,price_cents:2000}],'order');assert.equal(w.fbq.queue.filter(x=>x[2]==='InitiateCheckout').length,2);assert.equal(groupedParams([{id:a,price_cents:1990}]).value,19.9);
});


test('landing de anúncios usa o layout padrão e leva UTMs para o checkout',async()=>{
 const product={id:a,name:'Resumos Visuais',org:'IBGE',kind:'resumo',description:'Material em PDF.',price_cents:1990,
  includes_text:'Censo Agro I',landing:{sales_template:'practice',sales_headline:'Estude <IBGE>',sales_intro:'Uma coleção em cinco volumes.'},
  materials:[{id:b}],edb_preview_assets:[{id:c,kind:'cover',name:'Capa',mime:'image/png'}]};
 const v8=createV8({env:{SUPPORT_EMAIL:'old@example.com'},db:async()=>[product],
  appUrl:()=>new URL('https://edital.example.com'),payReady:()=>true,
  sellerSettings:async()=>({email:'suporte@example.com'})});
 const request=req('sales-page');
 request.url.search=new URLSearchParams({slug:'resumos-visuais-'+a,utm_source:'meta',utm_campaign:'resumos_2026',view:'checkout'});
 const {html,status}=await v8.route(request);
 assert.equal(status,200);
 assert.match(html,/class="edb-sales"/);
 assert.match(html,/<h1>Estude &lt;IBGE&gt;<\/h1>/);
 assert.match(html,/Uma coleção em cinco volumes/);
 assert.ok(html.includes('<link rel="canonical" href="https://edital.example.com'+marketingPath(product)+'">'));
 assert.ok(html.includes(productPath(product)+'?utm_source=meta&amp;utm_campaign=resumos_2026&amp;view=checkout'));
 assert.match(html,/href="mailto:suporte@example.com"/);
 assert.doesNotMatch(html,/old@example.com/);
 assert.doesNotMatch(html,/<h1>Finalizar compra/);
 assert.match(salesMarkup(product,{},true),/Prévia do anúncio/);
 assert.doesNotMatch(salesMarkup(product,{},true),/view=checkout/);
});
test('template de campanha usa destaques, amostras, módulos e preço do material',()=>{
 const entry={id:a,name:'Coleção de mapas',org:'IBGE',file_count:2,price_cents:2490,
  landing:{page_count:75,sales_cards:[{title:'Leitura <ativa>',description:'Tabelas & mapas'}],
   sales_exam_date:'2030-04-03',sales_audience:['Estuda <sozinho>'],sales_modules:[{title:'Mapas',description:'Leia a legenda.'}],
   faq:[{q:'É impresso?',a:'Material em PDF.'}]},
  assets:[{id:b,kind:'gallery',name:'Volume 2.webp'},{id:c,kind:'gallery',name:'Volume 1.webp'}],
  bumps:[{name:'Caderno de questões',price_cents:590,description:'Exercícios.'}]};
 const markup=salesMarkup(entry,{paymentsEnabled:true,guestCheckout:true});
 assert.match(markup,/Leitura &lt;ativa&gt;/);
 assert.match(markup,/Tabelas &amp; mapas/);
 assert.match(markup,/2 PDFs · 75 páginas/);
 assert.match(markup,/Estuda &lt;sozinho&gt;/);
 assert.match(markup,/data-exam-date="2030-04-03"/);
 assert.match(markup,/data-sales-compare/);
 assert.match(markup,/data-sales-play/);
 assert.match(markup,/Adicionais opcionais no checkout/);
 assert.match(markup,/Caderno de questões/);
 assert.match(markup,/24,90/);
 assert.match(markup,/5,90/);
 assert.doesNotMatch(markup,/30,80/);
 assert.ok(markup.indexOf('Volume 1')<markup.indexOf('Volume 2'));
 assert.equal((markup.match(/<h1>/g)||[]).length,1);
 const minimal=salesMarkup({id:a,name:'Outro material',landing:{},file_count:0});
 assert.doesNotMatch(minimal,/data-sales-compare|data-sales-play|edb-sales-sticky|data-exam-date|undefined|IBGE|NaN/);
});
test('quadro e data ficam limitados aos campos do template',()=>{
 const card={title:'Revisão',description:'Tabelas e gráficos.'};
 const data=normalizeLanding({sales_cards:[card],sales_audience:'Um\nDois',sales_exam_date:'2030-03-14'});
 assert.deepEqual(data.sales_cards,[card]);
 assert.deepEqual(data.sales_audience,['Um','Dois']);
 assert.equal(data.sales_exam_date,'2030-03-14');
 assert.throws(()=>normalizeLanding({sales_cards:Array(5).fill(card)}),{status:400});
 assert.throws(()=>normalizeLanding({sales_exam_date:'2027-02-29'}),{status:400});
 assert.throws(()=>normalizeLanding({sales_cards:[{title:'Vazio'}]}),{status:400});
});
test('blocos de conteúdo personalizados são validados no layout padrão',()=>{
 const values=normalizeLanding({sales_headline:' Revisão IBGE ',sales_intro:' Cinco volumes. ',sales_body:'Texto da oferta.',sales_modules:[{title:'Volume 1',description:'Censo Agro'}]});
 assert.equal(values.sales_headline,'Revisão IBGE');
 assert.equal(values.sales_intro,'Cinco volumes.');
 assert.equal(values.sales_body,'Texto da oferta.');
 assert.deepEqual(values.sales_modules,[{title:'Volume 1',description:'Censo Agro'}]);
 assert.throws(()=>normalizeLanding({sales_modules:[{title:'Sem descrição'}]}),{status:400});
});
test('link antigo e retorno da compra exibem as seções do produto e preservam o checkout',async()=>{
 const product={id:a,name:'Resumos',org:'IBGE',description:'Material em PDF.',price_cents:1990,
  landing:{sections:{badge:'Cinco volumes'},benefits:['Estude **Censo Agro**.']},materials:[{id:b}],edb_preview_assets:[]};
 const v8=createV8({env:{},db:async()=>[product],appUrl:()=>new URL('https://edital.example.com'),payReady:()=>true});
 const request=req('landing-page');
 request.url.search=new URLSearchParams({slug:'resumos-'+a,utm_source:'vitrine'});
 const {html}=await v8.route(request);
 assert.match(html,/class="edb-sales"/);
 assert.match(html,/Cinco volumes/);
 assert.match(html,/Estude <strong>Censo Agro<\/strong>/);
 assert.ok(html.includes(productPath(product)+'?utm_source=vitrine&amp;view=checkout'));
 assert.ok(html.includes('rel="canonical" href="https://edital.example.com'+marketingPath(product)+'"'));
 request.url.searchParams.set('view','checkout');
 const purchase=await v8.route(request);
 assert.match(purchase.html,/Resumo do pedido/);
 assert.ok(purchase.html.includes('class="purchase-back" href="'+productPath(product)+'?utm_source=vitrine"'));
 assert.doesNotMatch(purchase.html,/class="edb-sales"/);
});

test('checkout inclui o formulário de oito caracteres e os adicionais no HTML inicial',async()=>{
 const cover={id:c,kind:'cover',mime:'image/webp'};
 const product={id:a,name:'Resumos',org:'IBGE',description:'Material de teste.',price_cents:1990,landing:{bump_product_ids:[b]},materials:[{id:c}],edb_preview_assets:[cover]};
 const v8=createV8({env:{MP_MODE:'test'},db:async route=>route.includes('id=in.')
  ?[{id:b,name:'Combo extra',price_cents:2490,materials:[{id:c}],edb_preview_assets:[cover]}]:[product],
  appUrl:()=>new URL('https://edital.example.com'),payReady:()=>true});
 const request=req('landing-page');
 request.url.search=new URLSearchParams({slug:'resumos-'+a,view:'checkout'});
 const {html,status}=await v8.route(request);
 assert.equal(status,200);
 assert.match(html,/data-form="purchase-account"/);
 assert.match(html,/minlength="8"/);
 assert.match(html,/Combo extra/);
 assert.match(html,/janela anônima, sem entrar no Mercado Pago/);
 assert.match(html,/Resumo do pedido/);
 assert.match(html,/inert aria-busy="true"/);
 assert.ok(html.includes('src="/api/preview?product='+a+'&amp;asset='+c+'&amp;display=1" alt="" width="48" height="60" decoding="async" fetchpriority="high"'));
 assert.ok(html.includes('src="/api/preview?product='+b+'&amp;asset='+c+'&amp;display=1" alt="" width="48" height="60" decoding="async" loading="lazy"'));
});

test('imagens publicadas são entregues diretamente e rascunhos exigem sessão administrativa',async()=>{
 const calls=[],bytes=Buffer.from('RIFF....WEBP');
 let published=true;
 const v8=createV8({env:{SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service-secret'},
  db:async query=>{calls.push(query);return published?[{mime:'image/webp',storage_path:a+'/'+b+'.webp'}]:[]},
  current:async()=>{throw Object.assign(Error('Acesso restrito'),{status:401})},
  fetcher:async(url,options)=>{
   assert.equal(url,'https://project.supabase.co/storage/v1/object/authenticated/edb-previews/'+a+'/'+b+'.webp');
   assert.equal(options.redirect,'error');
   return new Response(bytes);
  }});
 const request=req('preview');
 request.url.search=new URLSearchParams({product:a,asset:b});
 const image=await v8.route(request);
 assert.equal(image.status,200);
 assert.equal(image.contentType,'image/webp');
 assert.match(image.cacheControl,/^public/);
 assert.deepEqual(Buffer.from(await new Response(image.stream).arrayBuffer()),bytes);
 assert.equal(calls.length,1);
 assert.match(calls[0],/products!inner\(id\)&products.active=eq.true&products.archived_at=is.null&products.deleted_at=is.null/);
 published=false;
 await assert.rejects(()=>v8.route(request),{status:404});
 request.url.searchParams.set('draft','1');
 await assert.rejects(()=>v8.route(request),{status:401});
});
test('o filtro de concursos agrupa materiais e ordena as opções',()=>{
 assert.deepEqual(contestsWithCounts([{org:'TJ-PB'},{org:'IBGE'},{org:'IBGE'}]),[['IBGE',2],['TJ-PB',1]]);
});

test('checkout de visitante mostra apenas o e-mail e habilita o botão de pagamento',async()=>{
 const {purchaseMarkup}=await import('../public/checkout.mjs');
 const product={id:a,name:'Resumos',price_cents:1990,bumps:[{id:b,name:'Combo',price_cents:2490}]};
 const html=purchaseMarkup(product,{paymentsEnabled:true,guestCheckout:true,mode:'live'});
 assert.match(html,/E-mail para receber o acesso/);
 assert.match(html,/form="purchase-pay" required/);
 assert.doesNotMatch(html,/name="password"/);
 assert.match(html,/<button class="btn primary" type="submit" *>Ir para o Mercado Pago/);
 assert.match(html,/data-purchase-addon/);
 assert.doesNotMatch(html,/Pagamento de teste|janela anônima/);
 const returning=purchaseMarkup(product,{paymentsEnabled:true,guestCheckout:true,authMode:'login'});
 assert.match(returning,/name="password"/);
 assert.match(returning,/Continuar só com e-mail/);
});


test('Pixel por produto separa navegador da disponibilidade de CAPI sem ID geral',()=>{const pixel='2219175412326450',env={EDB_MARKETING_ENABLED:'true',EDB_BROWSER_PIXEL_ENABLED:'true',META_GRAPH_API_VERSION:'v25.0'};const cf=configFromEnv(env);assert.equal(cf.defaultPixel,null);assert.equal(cf.browserEnabled,true);assert.equal(cf.capiEnabled,false);const full=configFromEnv({...env,META_PIXEL_TOKENS_JSON:JSON.stringify({[pixel]:'token'})});assert.equal(full.capiEnabled,true);assert.equal(effectivePixel({mode:'custom',pixel_id:pixel},full),pixel);const rows=events({allowed:full.allowed,snapshot:{[a]:pixel,[b]:pixel}});assert.equal(rows.length,1);assert.deepEqual(rows[0].custom_data.content_ids,[a,b]);assert.equal(rows[0].custom_data.value,39.9);assert.equal(rows[0].event_id,'edb-purchase-'+orderId+'-'+pixel)});
test('PageView geral derivado dos produtos preserva resolução individual e deduplica checkout após recarga',async()=>{const pixel='2219175412326450',storage=new Map(),store={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},w={location:{pathname:'/',search:''},sessionStorage:store,localStorage:store},d={cookie:'',createElement:()=>({}),head:{append:()=>{}}},calls=[];const setup=()=>createBrowserMarketing({w,d,request:async(path)=>{calls.push(path);return {pixel_id:pixel}}}),prefs={marketing:true,browserPixelEnabled:true,site_pixel_id:pixel};const t=setup();t.configure(prefs);await t.pageView();await t.pageView();await t.action('ViewContent',[{id:a,name:'Apostila',price_cents:1990}],'product');const basket=[{id:a,price_cents:1990},{id:b,price_cents:790},{id:c,price_cents:790}];await t.action('InitiateCheckout',basket,orderId);const reload=setup();reload.configure(prefs);await reload.action('InitiateCheckout',basket,orderId);const q=w.fbq.queue.filter(x=>x[0]==='trackSingle');assert.equal(q.filter(x=>x[2]==='PageView').length,1);assert.ok(calls.includes('marketing/pixel?product='+a));assert.equal(q.find(x=>x[2]==='ViewContent')[3].content_name,'Apostila');const ic=q.filter(x=>x[2]==='InitiateCheckout');assert.equal(ic.length,1);assert.equal(ic[0][3].value,35.7);assert.deepEqual(ic[0][3].content_ids,[a,b,c]);assert.equal(ic[0][4].eventID,'edb-checkout-'+orderId+'-'+pixel);assert.equal(await t.action('Purchase',basket,orderId),false);w.location.search='?token_hash=secret';assert.equal(await t.pageView(),false)});
