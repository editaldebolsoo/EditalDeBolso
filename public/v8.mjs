import {createBrowserMarketing} from './pixel.mjs';
// UI V8 — no dependency, no trackers on administrative screens.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cash=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(n||0)/100);
const keys=['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
const campaignFields={utm_source:'Origem',utm_medium:'Meio',utm_campaign:'Campanha',utm_content:'Criativo',utm_term:'Público ou posicionamento'};
export const materialKinds={resumo:'Resumo visual',simulado:'Simulado',apostila:'Apostila visual',kit:'Kit reta final'};
export function contestsWithCounts(products){
 const counts=new Map();
 for(const product of products)counts.set(product.org,(counts.get(product.org)||0)+1);
 return [...counts].sort(([a],[b])=>a.localeCompare(b,'pt-BR'));
}
const cleanUTM=v=>Object.fromEntries(keys.flatMap(k=>typeof v?.[k]==='string'&&/^[a-zA-Z0-9_.~-]{1,120}$/.test(v[k])&&!/\d{8,}/.test(v[k])?[[k,v[k]]]:[]));
const uid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function productPath(p){const slug=String(p.name||'material').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,75)||'material';return '/material/'+slug+'-'+p.id}
export function marketingPath(p){return productPath(p).replace('/material/','/landpages/')}
export function buildCampaign(origin,p,values){const url=new URL(marketingPath(p),origin);for(const [k,v] of Object.entries(cleanUTM(values)))url.searchParams.set(k,v);return url.href}
const button=(label,act,id='',style='outline')=>'<button class="btn '+style+' small" type="button" data-act="'+esc(act)+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
const input=(label,name,value='',type='text',extra='')=>'<label class="field">'+esc(label)+'<input name="'+esc(name)+'" value="'+esc(value)+'" type="'+type+'" '+extra+'></label>';
const area=(label,name,value='')=>'<label class="field wide">'+esc(label)+'<textarea name="'+esc(name)+'" rows="3">'+esc(value)+'</textarea></label>';
const error='<div class="error-message" role="alert"></div>';
const select=(label,name,opts,value)=>'<label class="field">'+esc(label)+'<select name="'+esc(name)+'">'+opts.map(([v,t])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
function rows(head,items){return '<div class="v8-table"><table><thead><tr>'+head.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+items.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(items.length?'':'<p class="sub">Sem dados no período.</p>')+'</div>'}
const percent=(part,total)=>total>0?new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1}).format(part/total):'—';
function offerReport({principal=[],bumps=[],campaigns=[]}={}){
 return '<h3>Vendas como produto principal</h3>'+
  rows(['Material','Formato','Pedidos aprovados','Receita do principal','Receita com adicionais'],principal.map(p=>[
   p.name,materialKinds[p.kind]||p.kind,p.approved_orders,cash(p.principal_cents),cash(p.order_cents)
  ]))+
  '<h3>Adicionais por produto principal</h3><p class="sub">O aceite é calculado sobre os pedidos aprovados em que o adicional foi exibido.</p>'+
  rows(['Principal','Adicional','Pedidos com oferta','Adicionais vendidos','Taxa de aceite','Receita do adicional'],bumps.map(b=>[
   b.primary_name,b.bump_name,b.offered_orders,b.accepted_orders,percent(b.accepted_orders,b.offered_orders),cash(b.approved_cents)
  ]))+
  '<h3>Campanhas e criativos</h3><p class="sub">A conversão usa sessões consentidas com visita ao material principal e compra aprovada no período selecionado.</p>'+
  rows(['Principal','Origem / meio','Campanha','Criativo','Público','Sessões','Pedidos aprovados','Conversão','Receita por sessão'],campaigns.map(c=>[
   c.name,[c.source,c.medium].filter(Boolean).join(' / '),c.campaign,c.creative,c.term,c.view_sessions,c.approved_orders,
   percent(c.converted_sessions,c.view_sessions),cash(c.view_sessions?c.approved_cents/c.view_sessions:0)
  ]));
}
const section=(title,content)=>content?'<section class="v8-section"><h2>'+esc(title)+'</h2>'+content+'</section>':'';
const list=a=>Array.isArray(a)&&a.length?'<ul class="v8-list">'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'';
async function preparePreview(file,kind){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||typeof createImageBitmap!=='function')return file;
 const bitmap=await createImageBitmap(file);
 try{
  const maxEdge=kind==='cover'?1100:1800;
  const scale=Math.min(1,maxEdge/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext('2d');
  if(!context)return file;
  context.imageSmoothingQuality='high';
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const webp=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',kind==='cover'?.82:.88));
  if(webp?.type!=='image/webp'||webp.size>=file.size)return file;
  return new File([webp],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp'});
 }finally{
  bitmap.close();
 }
}
export function landingMarkup(p,config={},draft=false,purchaseUrl=productPath(p)+'?view=checkout'){
 const l=p.landing||{},assets=p.assets||[],cover=assets.find(a=>a.kind==='cover'),gallery=assets.filter(a=>a.kind==='gallery'),samples=assets.filter(a=>a.kind==='sample'),title=l.commercial_title||p.name;
 const href=a=>'/api/preview?product='+encodeURIComponent(p.id)+'&asset='+encodeURIComponent(a.id)+(draft?'&draft=1':'');
 const buy=draft?'<p class="notice">Prévia de rascunho — compra indisponível.</p>':(config.paymentsEnabled?'<a class="btn primary" href="'+esc(purchaseUrl)+'">Comprar material <span aria-hidden="true">→</span></a>':'<a class="btn outline" data-landing-contact href="mailto:'+esc(config.seller?.email||'contato@zonadev.com.br')+'">Consultar disponibilidade</a>');
 const stats=[[p.question_count,'questões'],[l.page_count,'páginas'],[p.file_count??p.materials?.length,'arquivos']].filter(([v])=>Number(v)>0);
 const demo=l.demo,faq=Array.isArray(l.faq)?l.faq:[];
 return `<div class="wrap v8-landing">
 <div class="v8-crumb"><a href="/">Materiais</a> / ${esc(p.org)}</div>
 <div class="v8-hero">
   <div class="v8-heading">
     <p class="section-kicker">${esc(p.org)}</p>
     <h1>${esc(title)}</h1>
     <p class="sub">${[p.exam_role,p.exam_board].filter(Boolean).map(esc).join(' · ')}</p>
   </div>
   <div class="v8-copy">
     ${stats.length?`<div class="v8-stats">${stats.map(([value,label])=>`<div><strong>${esc(value)}</strong><span>${label}</span></div>`).join('')}</div>`:''}
     <p class="v8-desc">${esc(p.description)}</p>
     <div class="v8-buy">
       <small>Pagamento único</small>
       <strong>${cash(p.price_cents)}</strong>
       ${buy}
       ${samples.length?`<a class="v8-sample-link" data-v8-sample="${esc(p.id)}" href="${esc(href(samples[0]))}" target="_blank" rel="noopener">Abrir amostra grátis</a>`:''}
       <p class="sub v8-delivery">${config.paymentsEnabled?'Baixe o PDF na sua biblioteca após a aprovação.':'Pagamento indisponível no momento.'}</p>
     </div>
   </div>
   <div class="v8-visual">
     ${cover?`<img class="v8-cover" src="${esc(href(cover))}" alt="Capa de ${esc(title)}" fetchpriority="high" decoding="async">`:`<div class="v8-placeholder"><small>EDITAL DE BOLSO</small><h2>${esc(title)}</h2><small>Material digital em PDF</small></div>`}
   </div>
 </div>`+
 section('Veja por dentro',gallery.length?'<div class="v8-gallery">'+gallery.map(a=>'<a href="'+esc(href(a))+'" target="_blank" rel="noopener"><img src="'+esc(href(a))+'" alt="'+esc(a.name)+'" loading="lazy" decoding="async"><span>'+esc(a.name)+'</span></a>').join('')+'</div>':'')+
 section('Amostras gratuitas',samples.length?samples.map(a=>'<a class="btn outline v8-sample" data-v8-sample="'+esc(p.id)+'" href="'+esc(href(a))+'" target="_blank" rel="noopener">'+esc(a.name)+' · abrir amostra</a>').join(''):'')+
 section('O que está incluso',list(String(p.includes_text||'').split('\n').filter(Boolean)))+
 section('Conteúdo programático',list(l.syllabus))+section('Por que estudar com este material?',list(l.benefits))+
 section('Experimente uma questão',demo?'<form class="v8-question" data-v8-question><p>'+esc(demo.question)+'</p><fieldset><legend>Marque uma alternativa</legend>'+demo.options.map((x,i)=>'<label><input type="radio" name="answer" value="'+i+'" required> <span>'+String.fromCharCode(65+i)+'. '+esc(x)+'</span></label>').join('')+'</fieldset><button class="btn dark" type="submit">Conferir resposta</button><div class="v8-answer" role="status"></div></form>':'')+
 section('Pagamento e entrega','<p>Material digital em PDF. Quando o checkout estiver habilitado, o Mercado Pago processará o pagamento e a biblioteca liberará os arquivos após a confirmação. Nenhum produto físico será enviado.</p>')+
 section('Perguntas frequentes',faq.map(x=>'<details><summary>'+esc(x.q)+'</summary><p>'+esc(x.a)+'</p></details>').join('')+'<details><summary>Como recebo o material?</summary><p>Entre na conta usada na compra e abra Minha biblioteca após a confirmação do pagamento.</p></details><details><summary>Como falar com a equipe?</summary><p data-landing-support-email>'+esc(config.seller?.email||'contato@zonadev.com.br')+'</p></details>')+
 (!draft?'<section class="v8-final-offer"><div><h2>'+esc(title)+'</h2><p>Entrega digital em PDF</p></div><div><strong>'+cash(p.price_cents)+'</strong>'+buy+'</div></section><div class="v8-mobile-buy"><div><small>Pagamento único</small><strong>'+cash(p.price_cents)+'</strong></div>'+buy+'</div>':'')+'</div>'
}
export function salesMarkup(p,config={},draft=false,purchaseUrl=productPath(p)+'?view=checkout'){
 const l=p.landing||{},title=l.sales_headline||l.commercial_title||p.name,assets=p.assets||[];
 const cover=assets.find(asset=>asset.kind==='cover');
 const samples=assets.filter(asset=>asset.kind==='sample');
 const gallery=assets.filter(asset=>asset.kind==='gallery');
 const contents=String(p.includes_text||'').split('\n').map(line=>line.trim()).filter(Boolean);
 const modules=Array.isArray(l.sales_modules)&&l.sales_modules.length?l.sales_modules:contents.map(title=>({title}));
 const story=typeof l.sales_body==='string'?l.sales_body.split(/\n\s*\n/).filter(Boolean):[];
 const benefits=Array.isArray(l.benefits)?l.benefits:[];
 const faq=Array.isArray(l.faq)?l.faq:[];
 const count=p.file_count??p.materials?.filter(file=>!file.retired_at).length;
 const facts=[[count,'PDF','PDFs'],[l.page_count,'página','páginas'],[p.question_count,'questão','questões']].filter(([n])=>Number(n)>0);
 const assetUrl=asset=>'/api/preview?product='+encodeURIComponent(p.id)+'&asset='+encodeURIComponent(asset.id)+(draft?'&draft=1':'');
 const canBuy=!draft&&config.paymentsEnabled&&count>0;
 const buy=canBuy?'<a class="edb-sales-buy" href="'+esc(purchaseUrl)+'">Quero acessar o material <span aria-hidden="true">→</span></a>':'';
 const status=draft?'Prévia do anúncio':canBuy?'Pagamento único · Entrega digital':'Pagamento indisponível no momento';
 const sampleLink=asset=>'<a class="edb-sales-sample" data-v8-sample="'+esc(p.id)+'" target="_blank" rel="noopener" href="'+esc(assetUrl(asset))+'">Abrir amostra grátis <span aria-hidden="true">↗</span></a>';
 const contentsBlock=modules.length?`<section id="conteudo" class="edb-sales-block"><h2>O que você recebe</h2><ul class="edb-sales-content">${modules.map(item=>`<li><strong>${esc(item.title)}</strong>${item.description?`<p>${esc(item.description)}</p>`:''}</li>`).join('')}</ul></section>`:'';
 const sampleBlock=gallery.length||samples.length?`<section class="edb-sales-block"><h2>Veja por dentro</h2>
   ${gallery.length?`<div class="v8-gallery">${gallery.map(asset=>`<a href="${esc(assetUrl(asset))}" target="_blank" rel="noopener"><img src="${esc(assetUrl(asset))}" alt="${esc(asset.name)}" loading="lazy" decoding="async"></a>`).join('')}</div>`:''}
   ${samples.map(sampleLink).join('')}
  </section>`:'';
 return `<article class="edb-sales">
 <section class="edb-sales-hero">
  <div class="wrap edb-sales-grid">
   <div class="edb-sales-copy">
    <p class="edb-sales-label">${esc([p.org,materialKinds[p.kind],p.exam_role].filter(Boolean).join(' · '))}</p>
    <h1>${esc(title)}</h1>
    <p class="edb-sales-lead">${esc(l.sales_intro||p.description)}</p>
    ${facts.length?`<dl class="edb-sales-facts">${facts.map(([n,one,many])=>`<div><dt>${esc(n)}</dt><dd>${Number(n)===1?one:many}</dd></div>`).join('')}</dl>`:''}
    <div class="edb-sales-hero-actions">${buy}${samples[0]?sampleLink(samples[0]):modules.length?'<a class="edb-sales-sample" href="#conteudo">Veja o conteúdo ↓</a>':''}</div>
    <p class="edb-sales-note">${canBuy?cash(p.price_cents)+' · ':''}${esc(status)}</p>
   </div>
   <div class="edb-sales-art">
    ${cover?`<img src="${esc(assetUrl(cover))}" alt="Capa de ${esc(title)}" fetchpriority="high" decoding="async">`:`<div class="edb-sales-book"><span>Edital de Bolso</span><strong>${esc(title)}</strong><span>Material digital em PDF</span></div>`}
   </div>
  </div>
 </section>
 <div class="wrap edb-sales-body">
  ${story.length?`<section class="edb-sales-block edb-sales-story"><h2>Sobre o material</h2>${story.map(paragraph=>`<p>${esc(paragraph)}</p>`).join('')}</section>`:''}
  ${contentsBlock}${sampleBlock}
  ${benefits.length?`<section class="edb-sales-block"><h2>Como o material ajuda nos estudos</h2>${list(benefits)}</section>`:''}
  ${l.syllabus?.length?`<section class="edb-sales-block"><h2>Conteúdo programático</h2>${list(l.syllabus)}</section>`:''}
  <section class="edb-sales-block"><h2>Como funciona a compra</h2><ol class="edb-sales-content">
    <li><strong>${config.guestCheckout?'Informe seu e-mail':'Entre na sua conta'}</strong><p>${config.guestCheckout?'Use o endereço onde quer receber o acesso ao material.':'Use o e-mail da conta que vai receber os arquivos.'}</p></li>
    <li><strong>Pague pelo Mercado Pago</strong><p>Revise o total e escolha a forma de pagamento no checkout.</p></li>
    <li><strong>Acesse os PDFs</strong><p>${config.guestCheckout?'Depois da confirmação, você recebe por e-mail o link da biblioteca.':'Os PDFs aparecem na sua biblioteca após a confirmação do pagamento.'}</p></li>
   </ol></section>
  <section id="oferta" class="edb-sales-offer" aria-labelledby="oferta-titulo">
   <div><h2 id="oferta-titulo">${esc(p.name)}</h2>${facts.length?`<p class="edb-sales-offer-facts">${facts.map(([n,one,many])=>esc(n)+' '+(Number(n)===1?one:many)).join(' · ')}</p>`:''}<p>Os PDFs ficam na sua biblioteca após a confirmação do pagamento.</p></div>
   <div class="edb-sales-offer-price"><small>Pagamento único</small><strong>${cash(p.price_cents)}</strong>${buy||`<p class="edb-sales-note">${esc(status)}</p>`}</div>
  </section>
  <section class="edb-sales-block edb-sales-faq"><h2>Perguntas frequentes</h2>
   ${faq.map(item=>`<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('')}
   <details><summary>Onde acesso os arquivos?</summary><p>Entre na conta usada na compra e abra Minha biblioteca.</p></details>
   <details><summary>Como falar com a equipe?</summary><p data-landing-support-email>${esc(config.seller?.email||'contato@zonadev.com.br')}</p></details>
  </section>
 </div>
 ${canBuy?`<div class="edb-sales-sticky"><strong>${cash(p.price_cents)}</strong>${buy}</div>`:''}
</article>`;
}

export function createUI({request,modal,close,toast,view,getConfig,getAdmin,getProducts,reloadAdmin}){
 let prefs={decided:false,analytics:false,marketing:false,available:{analytics:false,marketing:false}},active=null,draft=false;
 const marketing=createBrowserMarketing({request});
 const root=()=>document.getElementById('landing-content');
 const storageKey='edb_analytics_session_v2';
 const cookieChoiceKey='edb_cookie_choice';
 function rememberCookieChoice(){try{localStorage.setItem(cookieChoiceKey,'saved')}catch{}}
 function hasCookieChoice(){try{return localStorage.getItem(cookieChoiceKey)==='saved'}catch{return false}}
 function drop(){try{sessionStorage.removeItem(storageKey)}catch{}}
 function context(){
  if(!prefs.analytics||draft||location.pathname==='/admin')return {};
  let s;try{s=JSON.parse(sessionStorage.getItem(storageKey)||'null')}catch{}
  const incoming=cleanUTM(Object.fromEntries(new URLSearchParams(location.search)));
  const previous=cleanUTM(s?.utm),now=Date.now();
  const newCampaign=Object.keys(incoming).length>0&&keys.some(k=>incoming[k]!==previous[k]);
  if(!uid(s?.id)||!Number.isFinite(s?.until)||s.until<now||newCampaign){
   s={id:crypto.randomUUID(),until:now+1800000,utm:incoming};
   try{sessionStorage.setItem(storageKey,JSON.stringify(s))}catch{}
  }
  return {analytics_session:s.id,analytics_utm:cleanUTM(s.utm)}
 }
 async function event(name,product,suppliedItem){if(draft||!uid(product)||location.pathname==='/admin')return;const item=suppliedItem||(active?.id===product?active:getProducts().find(x=>x.id===product));const tasks=[];if(prefs.analytics)tasks.push((async()=>{const c=context();if(c.analytics_session)await request('marketing/analytics/event',{event:name,product,session:c.analytics_session,utm:c.analytics_utm},false)})());if(item&&prefs.marketing){if(name==='ViewContent')tasks.push((async()=>{await marketing.action('PageView',[item],location.pathname);await marketing.action(name,[item],location.pathname)})());else tasks.push(marketing.action(name,[item]))}await Promise.allSettled(tasks)}
 async function init(){
  try{prefs=await request('marketing/consent',undefined,false)}catch{}
  if(!prefs.analytics)drop();
  marketing.configure(prefs);
  if(prefs.decided)rememberCookieChoice();
  document.getElementById('cookie-notice').hidden=prefs.decided||hasCookieChoice()||location.pathname==='/admin';
  if(prefs.analytics&&location.pathname!=='/admin')context();
 }
 function settings(){modal('<h2>Preferências de privacidade</h2><p class="sub">Escolha separadamente. Recusar não altera o acesso aos materiais.</p><form data-form="v8-consent"><div class="cookie-category"><strong>Essenciais</strong><small>Sessão, carrinho e segurança. Sempre disponíveis.</small></div><label class="cookie-category"><strong><input type="checkbox" name="analytics" '+(prefs.analytics?'checked ':'')+(!prefs.available.analytics?'disabled':'')+'> Análise interna</strong><small>Medição por sessão, material e campanha. '+(!prefs.available.analytics?'Ainda desativada.':'Opcional.')+'</small></label><label class="cookie-category"><strong><input type="checkbox" name="marketing" '+(prefs.marketing?'checked ':'')+(!prefs.available.marketing?'disabled':'')+'> Marketing</strong><small>Atribuição de anúncios e conversões Meta. '+(!prefs.available.marketing?'Ainda desativado.':'Opcional.')+'</small></label><p class="sub">Alterar as opções revoga o consentimento anterior e elimina os eventos internos ligados a ele. Dados já enviados à Meta não são apagados automaticamente.</p><div class="row">'+button('Rejeitar opcionais','v8-reject')+'<button class="btn dark" type="submit">Salvar preferências</button></div>'+error+'</form><a href="/cookies.html">Política de cookies</a>')}
 async function choose(analytics,marketingAllowed){
  const hadSDK=marketing.loaded();
  const {available,decided}=prefs;
  marketing.stop();
  drop();
  prefs={...prefs,analytics:false,marketing:false};
  if(available.analytics||available.marketing||decided){
   prefs=await request('marketing/consent',{analytics,marketing:marketingAllowed},false);
  }
  rememberCookieChoice();
  marketing.configure(prefs);
  if(hadSDK){location.reload();return}
  document.getElementById('cookie-notice').hidden=true;
  close();
  toast('Preferências atualizadas.');
  if(prefs.analytics)context();
  if(active&&!draft)await event('ViewContent',active.id);
 }
 async function show(id,sales=false){
  if(!uid(id))throw Error('Material indisponível.');
  const p=await request('product?id='+encodeURIComponent(id),undefined,false);
  const url=new URL(productPath(p),location.origin);
  for(const [key,value] of Object.entries(cleanUTM(Object.fromEntries(new URLSearchParams(location.search)))))url.searchParams.set(key,value);
  url.searchParams.set('view','checkout');
  active=p;draft=false;view('landing');root().innerHTML=(sales?salesMarkup:landingMarkup)(p,getConfig(),false,url.pathname+url.search);
  document.title=((sales&&p.landing?.sales_headline)||p.landing?.commercial_title||p.name)+' | Edital de Bolso';
  await event('ViewContent',p.id);
 }
 function adminProduct(id){const p=getAdmin()?.products.find(x=>x.id===id);if(!p)throw Error('Material não encontrado.');return p}
 function bumpFields(p){
  const selected=Array.isArray(p.landing?.bump_product_ids)?p.landing.bump_product_ids:[];
  const choices=(getAdmin()?.products||[]).filter(item=>item.id!==p.id&&(item.active||selected.includes(item.id)));
  const options=[['','Sem adicional'],...choices.map(item=>[item.id,item.name+(item.active?'':' (fora da vitrine)')])];
  for(const id of selected)if(!choices.some(item=>item.id===id))options.push([id,'Material indisponível']);
  return '<fieldset class="wide purchase-admin-options"><legend>Adicionais da compra</legend><p class="sub">Até três materiais da loja, oferecidos pelo preço do catálogo.</p>'+[0,1,2].map(index=>select('Adicional '+(index+1),'bump_product',options,selected[index]||'')).join('')+'</fieldset>';
 }
 function editLanding(id){const p=adminProduct(id),l=p.landing||{},d=l.demo||{};modal('<h2>Apresentação comercial</h2><p class="sub">'+esc(p.name)+' · configure o conteúdo da landing de vendas e a apresentação do material.</p><form data-form="v8-landing" data-id="'+esc(id)+'"><div class="form-grid">'+input('Título da landing','sales_headline',l.sales_headline,'text','maxlength="180"')+area('Texto de abertura da landing','sales_intro',l.sales_intro)+area('Mais sobre o material (separe os parágrafos com uma linha em branco)','sales_body',l.sales_body)+area('O que você recebe (título | descrição por linha)','sales_modules',(l.sales_modules||[]).map(item=>item.title+' | '+item.description).join('\n'))+input('Título comercial','commercial_title',l.commercial_title,'text','maxlength="180"')+input('Quantidade de páginas','page_count',l.page_count,'number','min="1" max="10000"')+input('Descrição SEO','seo_description',l.seo_description,'text','maxlength="160"')+area('Conteúdo programático (um item por linha)','syllabus',(l.syllabus||[]).join('\n'))+area('Diferenciais (um item por linha)','benefits',(l.benefits||[]).join('\n'))+area('FAQ (pergunta | resposta por linha)','faq',(l.faq||[]).map(x=>x.q+' | '+x.a).join('\n'))+area('Questão demonstrativa','question',d.question)+area('Alternativas (uma por linha, de 2 a 5)','options',(d.options||[]).join('\n'))+input('Alternativa correta (1 a 5)','correct',Number.isInteger(d.correct)?d.correct+1:'','number','min="1" max="5"')+area('Resolução comentada','explanation',d.explanation)+bumpFields(p)+'<button type="submit" class="btn primary wide">Salvar apresentação</button></div>'+error+'</form>')}
 function assets(id){const p=adminProduct(id),a=p.edb_preview_assets||[];modal('<h2>Capa e amostras gratuitas</h2><p class="notice">Não envie o PDF vendido aqui. Estes arquivos ficam acessíveis na landing publicada.</p>'+a.map(x=>'<div class="row spread v8-asset"><a href="/api/preview?product='+esc(id)+'&asset='+esc(x.id)+'&draft=1" target="_blank" rel="noopener">'+esc(x.kind+' · '+x.name)+'</a>'+button('Remover','v8-remove-asset',id+'|'+x.id)+'</div>').join('')+'<form data-form="v8-asset" data-id="'+esc(id)+'"><div class="form-grid">'+select('Tipo de arquivo','kind',[['cover','Capa'],['gallery','Página da galeria'],['sample','Amostra gratuita']],'gallery')+'<label class="field wide">Arquivo JPG, PNG, WebP ou amostra PDF (até 10 MB)<input type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" required></label><button type="submit" class="btn primary wide">Anexar</button></div>'+error+'</form>')}
 async function campaign(id){const p=adminProduct(id),d=await request('marketing/admin/pixel?product='+encodeURIComponent(id));modal('<h2>Marketing e campanhas</h2><p class="sub">'+esc(p.name)+' · '+(d.enabled?'Marketing habilitado no servidor':'Rastreamento publicitário desativado no servidor')+'</p><form data-form="v8-pixel" data-id="'+esc(id)+'"><div class="form-grid">'+select('Configuração do pixel','mode',[['default','Pixel padrão'],['custom','Pixel autorizado'],['disabled','Desativar rastreamento']],d.mode)+select('Pixel personalizado','pixel',[['','Nenhum'],...d.allowed.map(x=>[x,x])],d.pixel_id||'')+'<button type="submit" class="btn dark wide">Salvar pixel</button></div>'+error+'</form><hr><h3>Link do criativo para este material</h3><p class="sub">Use um identificador por criativo. O material desta página será o principal da oferta. Use letras, números, hífen, ponto e sublinhado.</p><form data-form="v8-campaign" data-id="'+esc(id)+'"><div class="form-grid">'+keys.map(k=>input(campaignFields[k],k,'','text','maxlength="120" '+(['utm_campaign','utm_content'].includes(k)?'required':''))).join('')+'<button type="submit" class="btn primary wide">Gerar link</button></div>'+error+'</form><label class="field">Link para divulgação<input id="v8-campaign-link" readonly value="'+esc(buildCampaign(location.origin,p,{}))+'"></label>'+button('Copiar link','v8-copy-campaign'))}
 function preview(id){const p=adminProduct(id);active={...p,assets:p.edb_preview_assets||[]};draft=true;close();view('landing');root().innerHTML='<div class="wrap row">'+button('Voltar ao painel','refresh-admin')+'<span class="notice">Prévia administrativa</span></div>'+salesMarkup(active,getConfig(),true)}
 function dashboardHtml(){const ps=getAdmin()?.products||[],now=new Date(),start=new Date(Date.now()-6*86400000);const iso=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Maceio',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);return '<div class="panel v8-report"><h3>Inteligência comercial</h3><p class="sub">Análise consentida e números financeiros independentes. Sessões observadas não são pessoas únicas nem um funil sequencial.</p><form data-form="v8-report"><div class="form-grid">'+input('De','start',iso(start),'date','required')+input('Até','end',iso(now),'date','required')+select('Concurso','org',[['','Todos'],...[...new Set(ps.map(p=>p.org))].map(x=>[x,x])],'')+select('Material','product',[['','Todos'],...ps.map(x=>[x.id,x.name])],'')+'<button class="btn dark wide" type="submit">Consultar desempenho</button></div>'+error+'</form><div id="v8-report-result" aria-live="polite"><p class="sub">Selecione um período de até 93 dias.</p></div></div>'}
 async function report(filters){
  const el=document.getElementById('v8-report-result');
  el.textContent='Consultando dados…';
  try{
   const data=await request('marketing/admin/analytics?'+new URLSearchParams(filters));
   const navigation=data.totals||{},financial=data.financial?.totals||{};
   const names=new Map((getAdmin()?.products||[]).map(p=>[p.id,p.name]));
   const name=id=>names.get(id)||id;
   const metric=(label,value)=>'<div class="metric">'+esc(label)+'<strong>'+esc(value)+'</strong></div>';
   el.innerHTML='<h3>Financeiro real · BRL</h3><p class="sub">Pedidos aprovados em produção, por data de aprovação e status atual.</p>'+
    '<div class="metrics">'+metric('Pedidos aprovados',financial.approved_orders||0)+metric('Receita bruta',cash(financial.approved_cents))+
     metric('Ticket médio',cash(financial.approved_orders?financial.approved_cents/financial.approved_orders:0))+metric('Pendentes',financial.pending_orders||0)+'</div>'+
    (financial.approved_without_date?'<p class="notice">Há pedidos sem data de aprovação que precisam de conciliação.</p>':'')+
    rows(['Material','Pedidos aprovados','Receita bruta'],(data.financial?.products||[]).map(p=>[name(p.product_id),p.approved_orders,cash(p.approved_cents)]))+
    offerReport(data.offers)+
    '<h3>Navegação consentida</h3><p class="sub">'+(data.analyticsEnabled?'Análise interna disponível.':'Análise interna desativada.')+'</p>'+
    '<div class="metrics">'+metric('Sessões com visualização',navigation.view_sessions||0)+metric('Amostras',navigation.sample_sessions||0)+
     metric('Checkout',navigation.checkout_sessions||0)+'</div>'+
    rows(['Material','Visualizações','Sessões','Amostras','Checkout'],(data.products||[]).map(p=>[name(p.product_id),p.views,p.view_sessions,p.sample_sessions,p.checkout_sessions]))+
    '<h3>Evolução diária</h3>'+
    rows(['Data','Visualizações','Sessões','Eventos de compra por material'],(data.days||[]).map(day=>[day.day,day.views,day.view_sessions,day.purchase_product_events]));
  }catch(error){el.textContent=error.message;throw error}
 }
 async function act(a,id){
  if(a==='v8-reject'){await choose(false,false);return true}if(a==='v8-landing'){editLanding(id);return true}if(a==='v8-assets'){assets(id);return true}if(a==='v8-preview'){preview(id);return true}if(a==='v8-campaign'){await campaign(id);return true}if(a==='v8-copy-campaign'){const el=document.getElementById('v8-campaign-link');el.select();try{await navigator.clipboard.writeText(el.value);toast('Link copiado.')}catch{toast('Selecione e copie o link.')}return true}
  if(a==='v8-remove-asset'){const [product,asset]=id.split('|');if(confirm('Remover esta amostra da página?')){await request('admin/preview-remove',{product,asset});await reloadAdmin();assets(product)}return true}return false
 }
 async function submit(kind,id,d,form){
  if(kind==='v8-consent'){await choose(d.analytics==='on',d.marketing==='on');return true}
  if(kind==='v8-landing'){const faq=String(d.faq||'').split('\n').filter(x=>x.trim()).map(x=>{const i=x.indexOf('|');if(i<1)throw Error('Use pergunta | resposta em cada linha do FAQ.');return {q:x.slice(0,i).trim(),a:x.slice(i+1).trim()}});const modules=String(d.sales_modules||'').split('\n').filter(x=>x.trim()).map(x=>{const i=x.indexOf('|');if(i<1)throw Error('Use título | descrição em cada bloco da landing.');return {title:x.slice(0,i).trim(),description:x.slice(i+1).trim()}});await request('admin/landing',{product:id,landing:{sales_headline:d.sales_headline,sales_intro:d.sales_intro,sales_body:d.sales_body,sales_modules:modules,commercial_title:d.commercial_title,seo_description:d.seo_description,page_count:d.page_count,syllabus:d.syllabus,benefits:d.benefits,faq,bump_product_ids:form.getAll('bump_product').filter(Boolean),demo:d.question?.trim()?{question:d.question,options:d.options.split('\n').filter(x=>x.trim()),correct:d.correct?Number(d.correct)-1:-1,explanation:d.explanation}:null}});close();await reloadAdmin();toast('Apresentação salva.');return true}
  if(kind==='v8-asset'){
   const original=form.get('file');
   if(!original?.size||original.size>10485760)throw Error('Selecione arquivo de até 10 MB.');
   const file=await preparePreview(original,d.kind);
   const payload={product:id,kind:d.kind,mime:file.type,name:original.name,size:file.size};
   const signed=await request('admin/preview-upload',payload);
   const u=new URL(signed.url);
   if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co'))throw Error('URL de upload inválida.');
   const r=await fetch(u.href,{method:'PUT',headers:{'Content-Type':file.type,'x-upsert':'false'},body:file});
   if(!r.ok)throw Error('Falha no envio.');
   await request('admin/preview-finish',{...payload,path:signed.path});
   await reloadAdmin();
   assets(id);
   toast('Arquivo anexado.');
   return true;
  }
  if(kind==='v8-pixel'){await request('marketing/admin/pixel',{product:id,mode:d.mode,pixel:d.pixel});toast('Configuração salva.');return true}
  if(kind==='v8-campaign'){const p=adminProduct(id);for(const k of keys)if(d[k]&&!cleanUTM(d)[k])throw Error('UTM inválida. Use códigos sem dados pessoais.');document.getElementById('v8-campaign-link').value=buildCampaign(location.origin,p,d);return true}
  if(kind==='v8-report'){await report(d);return true}return false
 }
 document.addEventListener('submit',e=>{if(!e.target.matches('[data-v8-question]'))return;e.preventDefault();const f=e.target,n=new FormData(f).get('answer'),d=active?.landing?.demo;if(n===null||!d)return;f.querySelector('.v8-answer').textContent=(Number(n)===d.correct?'Resposta correta! ':'Alternativa correta: '+String.fromCharCode(65+d.correct)+'. ')+d.explanation});
 document.addEventListener('click',e=>{const a=e.target.closest('[data-v8-sample]');if(a)void event('ViewSample',a.dataset.v8Sample)});
 return {init,settings,choose,show,event,hydrate(product){active=product;draft=false;view('landing')},context:()=>({...context(),...marketing.context()}),pixelLoaded:marketing.loaded,async checkoutEvent(ids,key,items=getProducts().filter(x=>ids.includes(x.id))){if(!prefs.marketing||draft)return;await Promise.race([marketing.action('InitiateCheckout',items,key).catch(()=>{}),new Promise(r=>setTimeout(r,1400))])},act,submit,dashboardHtml,leave(){active=null;draft=false},productPath}
}
