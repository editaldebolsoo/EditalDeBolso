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
function studyBoard(p,modules,facts){
 const custom=p.landing?.sales_cards;
 const cards=custom?.length?custom:modules.length>=4&&modules.slice(0,4).every(item=>item.description&&item.description.length<=130)?modules.slice(0,4):[
  {title:'Material',description:materialKinds[p.kind]||'Material de estudo'},
  {title:'Formato',description:'Arquivos digitais em PDF'},
  {title:'Conteúdo',description:modules[0]?.title||p.name},
  {title:'Acesso',description:'Na sua biblioteca digital'}
 ];
 return `<div class="edb-sales-art" aria-label="Resumo do material">
   <div class="edb-sales-bar">${esc(p.org||'Edital de Bolso')}</div>
   <h2>${esc(p.name)}</h2>
   <div class="edb-sales-highlight">${facts.join(' · ')||'Material digital em PDF'}</div>
   <div class="edb-sales-cards">${cards.map(card=>`<div><strong>${esc(card.title)}</strong>${card.description?esc(card.description):''}</div>`).join('')}</div>
  </div>`;
}
export function salesMarkup(p,config={},draft=false,purchaseUrl=productPath(p)+'?view=checkout'){
 const l=p.landing||{},title=l.sales_headline||l.commercial_title||p.name,assets=p.assets||[];
 const cover=assets.find(asset=>asset.kind==='cover');
 const samples=assets.filter(asset=>asset.kind==='sample');
 const gallery=assets.filter(asset=>asset.kind==='gallery').sort((a,b)=>String(a.name).localeCompare(String(b.name),'pt-BR',{numeric:true}));
 const samplePages=gallery.filter(asset=>asset.name.startsWith('Amostra · '));
 const comparisonAsset=l.sales_compare?.body?gallery.find(asset=>asset.id===l.sales_compare.asset):null;
 const contents=String(p.includes_text||'').split('\n').map(line=>line.trim()).filter(Boolean);
 const modules=Array.isArray(l.sales_modules)&&l.sales_modules.length?l.sales_modules:contents.map(title=>({title}));
 const story=typeof l.sales_body==='string'?l.sales_body.split(/\n\s*\n/).filter(Boolean):[];
 const benefits=Array.isArray(l.benefits)?l.benefits:[];
 const audience=Array.isArray(l.sales_audience)?l.sales_audience:[];
 const faq=Array.isArray(l.faq)?l.faq:[];
 const scope=[p.org,materialKinds[p.kind],p.exam_role].filter(Boolean).join(' · ');
 const count=p.file_count??p.materials?.filter(file=>!file.retired_at).length;
 const facts=[[count,'PDF','PDFs'],[l.page_count,'página','páginas'],[p.question_count,'questão','questões']].filter(([n])=>Number(n)>0);
 const factLabels=facts.map(([n,one,many])=>esc(n)+' '+(Number(n)===1?one:many));
 const assetUrl=asset=>'/api/preview?product='+encodeURIComponent(p.id)+'&asset='+encodeURIComponent(asset.id)+(draft?'&draft=1':'');
 const canBuy=!draft&&config.paymentsEnabled&&count>0;
 const buy=(label='Comprar material')=>canBuy?`<a class="edb-sales-buy" href="${esc(purchaseUrl)}">${label}<span aria-hidden="true">→</span></a>`:'';
 const status=draft?'Prévia do anúncio':canBuy?'Pagamento único · Entrega digital':'Pagamento indisponível no momento';
 const sampleLink=asset=>`<a class="edb-sales-sample" data-v8-sample="${esc(p.id)}" target="_blank" rel="noopener" href="${esc(assetUrl(asset))}">Abrir amostra grátis <span aria-hidden="true">↗</span></a>`;
 const hasSamples=gallery.length>0||samples.length>0;
 const extras=canBuy?(p.bumps||[]):[];
 const sections=[
  ['context',story.length||benefits.length,'Como usar no seu estudo'],
  ['samples',hasSamples,'Veja o material por dentro'],
  ['compare',comparisonAsset||gallery.length>1,comparisonAsset?'O mesmo assunto em dois formatos':'Compare duas amostras'],
  ['demo',l.demo,'Experimente uma questão'],
  ['contents',modules.length||l.syllabus?.length,'O que está no material'],
  ['audience',audience.length,'Para quem é este material?'],
  ['extras',extras.length,'Adicionais opcionais no checkout'],
  ['offer',true,p.name],
  ['delivery',true,'Da compra ao primeiro PDF'],
  ['support',true,'Compra e atendimento'],
  ['faq',true,'Perguntas frequentes']
 ].filter(([,enabled])=>enabled);
 function sectionTitle(key){
  const index=sections.findIndex(([name])=>name===key);
  return `<h2${key==='offer'?' id="oferta-titulo"':''}>${String(index+1).padStart(2,'0')}. ${esc(sections[index][2])}</h2>`;
 }
 const contentsBlock=modules.length?`<section id="conteudo" class="edb-sales-band edb-sales-contents"><div class="wrap edb-sales-block">
   ${sectionTitle('contents')}
   <ul class="edb-sales-content">${modules.map(item=>`<li><h3>${esc(item.title)}</h3>${item.description?`<p>${esc(item.description)}</p>`:''}</li>`).join('')}</ul>
   ${l.syllabus?.length?`<details class="edb-sales-syllabus"><summary>Ver conteúdo programático</summary>${list(l.syllabus)}</details>`:''}
  </div></section>`:'';
 const sampleBlock=hasSamples?`<section id="amostras" class="edb-sales-band edb-sales-samples"><div class="wrap edb-sales-block">
   <div class="edb-sales-section-head">
    <div>${sectionTitle('samples')}${gallery.length?'<p>Abra uma das imagens para ampliar.</p>':''}</div>
    ${gallery.length>1?`<div class="edb-sales-gallery-controls">
     <button type="button" data-sales-slide="-1" aria-controls="edb-sales-gallery" aria-label="Amostras anteriores">←</button>
     <button type="button" data-sales-play aria-controls="edb-sales-gallery">Reproduzir</button>
     <button type="button" data-sales-slide="1" aria-controls="edb-sales-gallery" aria-label="Próximas amostras">→</button>
    </div>`:''}
   </div>
   ${gallery.length?`<ul id="edb-sales-gallery" class="edb-sales-gallery" tabindex="0" aria-label="Amostras do material">${gallery.map(asset=>`<li><a data-v8-sample="${esc(p.id)}" href="${esc(assetUrl(asset))}" target="_blank" rel="noopener"><img src="${esc(assetUrl(asset))}" alt="" loading="lazy" decoding="async"><span>${esc(asset.name.replace(/\.(?:jpe?g|png|webp)$/i,''))} <span aria-hidden="true">↗</span></span></a></li>`).join('')}</ul>`:''}
   ${samples.length?`<div class="edb-sales-sample-links">${samples.map(sampleLink).join('')}</div>`:''}
  </div></section>`:'';
 const delivery=config.guestCheckout?'Após a aprovação, enviamos o link da biblioteca ao e-mail da compra.':'Após a aprovação, abra Minha biblioteca usando a conta da compra.';
 const comparePages=samplePages.length>=2?samplePages.slice(0,2):gallery.slice(0,2);
 const comparison=comparisonAsset||comparePages.length>1?`<section class="edb-sales-band">
   ${sectionTitle('compare')}
   <div class="edb-sales-compare edb-sales-panel">
    <div class="edb-sales-compare-labels">${comparisonAsset?'<span>Texto</span><span>Resumo visual</span>':comparePages.map(item=>`<span>${esc(item.name.replace(/^Amostra · |\.(?:jpe?g|png|webp)$/gi,''))}</span>`).join('')}</div>
    <div class="edb-sales-compare-stage">
     ${comparisonAsset?`<div class="edb-sales-compare-text"><p>${esc(l.sales_compare.body)}</p></div><img src="${esc(assetUrl(comparisonAsset))}" alt="${esc(comparisonAsset.name)}" loading="lazy" decoding="async">`:comparePages.map(asset=>`<img src="${esc(assetUrl(asset))}" alt="${esc(asset.name)}" loading="lazy" decoding="async">`).join('')}
     <input type="range" min="0" max="100" value="50" data-sales-compare aria-label="Ajustar a divisão entre as amostras">
    </div>
    <p>Arraste a linha para ver cada página completa.</p>
   </div>
  </section>`:'';
 const demo=l.demo;
 const exercise=demo?`<section class="edb-sales-band">${sectionTitle('demo')}
  <form class="v8-question edb-sales-panel" data-v8-question>
   <p>${esc(demo.question)}</p><fieldset><legend>Marque uma alternativa</legend>
    ${demo.options.map((option,i)=>`<label><input type="radio" name="answer" value="${i}" required> <span>${String.fromCharCode(65+i)}. ${esc(option)}</span></label>`).join('')}
   </fieldset>
   <button class="btn dark" type="submit">Conferir resposta</button>
   <div class="v8-answer" role="status"></div>
  </form>
 </section>`:'';
 return `<article class="edb-sales">
 <div class="edb-sales-top">
  <a class="edb-sales-logo" href="/"><span aria-hidden="true">EB</span><span>Edital de Bolso<small>Materiais digitais para concursos</small></span></a>
  <nav aria-label="Navegação do material"><a href="#material">Material</a><a href="#oferta">Oferta</a></nav>
 </div>
 <div class="edb-sales-body">
 <section id="material" class="edb-sales-hero">
  <div class="wrap edb-sales-grid">
   <div class="edb-sales-heading">
    ${scope?`<p class="edb-sales-label">${esc(scope)}</p>`:''}
    <h1>${esc(title)}</h1>
   </div>
   ${cover?`<figure class="edb-sales-folio">
    ${samplePages.slice(0,2).map(asset=>`<img class="edb-sales-folio-page" src="${esc(assetUrl(asset))}" alt="" decoding="async" fetchpriority="low">`).join('')}
    <img class="edb-sales-folio-cover" src="${esc(assetUrl(cover))}" alt="Capa de ${esc(p.name)}" width="330" height="440" decoding="async" fetchpriority="high">
   </figure>`:`<div class="edb-sales-folio-placeholder">${studyBoard(p,modules,factLabels)}</div>`}
   <div class="edb-sales-copy">
    <p class="edb-sales-lead">${esc(l.sales_intro||p.description)}</p>
    <div class="edb-sales-hero-actions">${buy()}${hasSamples?'<a class="edb-sales-sample" href="#amostras">Ver amostras ↓</a>':modules.length?'<a class="edb-sales-sample" href="#conteudo">Ver conteúdo ↓</a>':''}</div>
    <p class="edb-sales-note">${canBuy?cash(p.price_cents)+' · ':''}${esc(status)}</p>
   </div>
  </div>
 </section>
 ${story.length||benefits.length?`<section class="edb-sales-band"><div class="wrap edb-sales-block edb-sales-context">
   ${sectionTitle('context')}
   <div class="edb-sales-columns">
    ${story.length?`<div class="edb-sales-panel">${story.map(paragraph=>`<p>${esc(paragraph)}</p>`).join('')}</div>`:''}
    ${benefits.length?`<ul class="edb-sales-checks edb-sales-panel">${benefits.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`:''}
   </div>
  </div></section>`:''}
 ${sampleBlock}
 ${cover?`<section class="edb-sales-band edb-sales-study" aria-label="Destaques dos estudos">
   ${studyBoard(p,modules,factLabels)}
   <div><h2>Conteúdo por assunto</h2><p>${esc(p.description||l.sales_intro||p.name)}</p>
    ${modules.length||l.syllabus?.length?'<a class="edb-sales-sample" href="#conteudo">Ver o conteúdo completo ↓</a>':''}
   </div>
  </section>`:''}
 ${comparison}${exercise}${contentsBlock}
 ${!modules.length&&l.syllabus?.length?`<section id="conteudo" class="edb-sales-band"><div class="wrap edb-sales-block">${sectionTitle('contents')}${list(l.syllabus)}</div></section>`:''}
 ${audience.length?`<section class="edb-sales-band edb-sales-audience"><div class="wrap edb-sales-block edb-sales-context">
   ${sectionTitle('audience')}<ul class="edb-sales-audience-list">${audience.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>
  </div></section>`:''}
 ${extras.length?`<section class="edb-sales-band edb-sales-extras">
   ${sectionTitle('extras')}
   <p>Se quiser, acrescente ao pedido na próxima etapa. Cada adicional tem preço separado.</p>
   <ul>${extras.map(item=>`<li class="edb-sales-panel">
    ${item.cover_url?`<img src="${esc(item.cover_url)}" alt="" width="88" height="110" loading="lazy" decoding="async">`:''}
    <div><h3>${esc(item.name)}</h3><p>${esc(item.description)}</p></div><strong>+ ${cash(item.price_cents)}</strong>
   </li>`).join('')}</ul>
  </section>`:''}
 ${l.sales_exam_date?`<div class="edb-sales-countdown" data-exam-date="${esc(l.sales_exam_date)}" hidden></div>`:''}
 <section id="oferta" class="edb-sales-band edb-sales-offer-band" aria-labelledby="oferta-titulo">
  <div class="wrap">
   ${sectionTitle('offer')}
   <div class="edb-sales-offer edb-sales-panel">
    ${cover?`<img class="edb-sales-offer-cover" src="${esc(assetUrl(cover))}" alt="Capa de ${esc(p.name)}" loading="lazy" decoding="async">`:''}
    <div class="edb-sales-offer-copy">
     <p>Material digital disponível na sua biblioteca após o pagamento.</p>
     ${modules.length?`<ul class="edb-sales-order-items">${modules.map(item=>`<li>${esc(item.title)}</li>`).join('')}</ul>`:''}
    </div>
    <div class="edb-sales-offer-price">
     <small>Pagamento único</small><strong>${cash(p.price_cents)}</strong>
     ${factLabels.length?`<p>${factLabels.join(' · ')}</p>`:''}
     ${buy('Ir para o checkout')||`<p class="edb-sales-note">${esc(status)}</p>`}
    </div>
   </div>
  </div>
 </section>
 <section class="edb-sales-band edb-sales-delivery"><div class="wrap edb-sales-block">
   ${sectionTitle('delivery')}
   <ol class="edb-sales-steps">
    <li><h3>${config.guestCheckout?'Informe seu e-mail':'Entre na sua conta'}</h3><p>${config.guestCheckout?'Use o endereço em que deseja receber o acesso.':'Use a conta em que deseja acessar o material.'}</p></li>
    <li><h3>Pague pelo Mercado Pago</h3><p>Revise os itens e o total no checkout antes de pagar.</p></li>
    <li><h3>Abra a biblioteca</h3><p>${delivery}</p></li>
   </ol>
  </div></section>
 <section class="edb-sales-band edb-sales-support">
   ${sectionTitle('support')}
   <div class="edb-sales-panel">
    <h3>Precisa de ajuda com seu pedido?</h3>
    <p>Se tiver dificuldade com o acesso ou precisar solicitar um reembolso, escreva para <span data-landing-support-email>${esc(config.seller?.email||'contato@zonadev.com.br')}</span>. Informe o número do pedido para facilitar o atendimento.</p>
    ${config.seller?.policy&&/^https:\/\//i.test(config.seller.policy)?`<a class="edb-sales-sample" href="${esc(config.seller.policy)}">Consultar a política da loja</a>`:''}
   </div>
 </section>
 <section class="edb-sales-band edb-sales-faq"><div class="wrap edb-sales-block edb-sales-faq-grid">
   ${sectionTitle('faq')}
   <div>
    ${faq.map(item=>`<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('')}
    <details><summary>Onde encontro meus PDFs?</summary><p>${delivery}</p></details>
   </div>
  </div></section>
 ${canBuy?`<div class="edb-sales-closeout"><div class="wrap"><div><h2>${esc(p.name)}</h2><p>${cash(p.price_cents)} · Pagamento único</p></div>${buy()}</div></div>`:''}
 <a class="edb-sales-back" href="#material">Voltar ao topo ↑</a>
 </div>
 ${canBuy?`<div class="edb-sales-sticky"><strong>${cash(p.price_cents)}</strong>${buy()}</div>`:''}
</article>`;
}

function setupSales(root){
 const deadline=root.querySelector('[data-exam-date]');
 if(deadline){
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
  const days=Math.round((Date.parse(deadline.dataset.examDate)-Date.parse(today))/86400000);
  if(days>=0){
   deadline.textContent=days===0?'A prova é hoje.':days===1?'A prova é amanhã.':'Faltam '+days+' dias para a prova de '+deadline.dataset.examDate.split('-').reverse().join('/')+'.';
   deadline.hidden=false;
  }
 }
 const gallery=root.querySelector('#edb-sales-gallery');
 const play=root.querySelector('[data-sales-play]');
 if(!gallery||!play)return ()=>{};
 let timer;
 function advance(direction){
  const max=gallery.scrollWidth-gallery.clientWidth;
  const step=gallery.children[1].offsetLeft-gallery.children[0].offsetLeft;
  const atEnd=gallery.scrollLeft>=max-2;
  const next=direction>0&&atEnd?0:direction<0&&gallery.scrollLeft<=2?max:gallery.scrollLeft+direction*step;
  gallery.scrollTo({left:next});
 }
 function pause(){
  clearInterval(timer);
  timer=undefined;
  play.textContent='Reproduzir';
 }
 function start(){
  if(timer)return;
  play.textContent='Pausar';
  timer=setInterval(()=>{if(!document.hidden)advance(1)},5000);
 }
 const controls=play.parentElement;
 const resize=new ResizeObserver(()=>{
  controls.hidden=gallery.scrollWidth<=gallery.clientWidth+1;
  if(controls.hidden)pause();
 });
 resize.observe(gallery);
 const visibility=new IntersectionObserver(([entry])=>{
  if(!entry.isIntersecting){pause();return}
  if(!controls.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)start();
 });
 visibility.observe(gallery);
 play.onclick=()=>timer?pause():start();
 for(const arrow of controls.querySelectorAll('[data-sales-slide]')){
  arrow.onclick=()=>{pause();advance(Number(arrow.dataset.salesSlide))};
 }
 gallery.addEventListener('focusin',pause);
 gallery.addEventListener('pointerdown',pause);
 return ()=>{pause();resize.disconnect();visibility.disconnect()};
}

export function createUI({request,modal,close,toast,view,getConfig,getAdmin,getProducts,reloadAdmin}){
 let releaseSales=()=>{};
 function bindSales(){releaseSales();releaseSales=setupSales(root())}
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
  const p=await request('product?id='+encodeURIComponent(id)+(sales?'&offer=1':''),undefined,false);
  const url=new URL(productPath(p),location.origin);
  for(const [key,value] of Object.entries(cleanUTM(Object.fromEntries(new URLSearchParams(location.search)))))url.searchParams.set(key,value);
  url.searchParams.set('view','checkout');
  active=p;draft=false;view('landing');root().innerHTML=(sales?salesMarkup:landingMarkup)(p,getConfig(),false,url.pathname+url.search);
  bindSales();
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
 function editLanding(id){const p=adminProduct(id),l=p.landing||{},d=l.demo||{};modal('<h2>Apresentação comercial</h2><p class="sub">'+esc(p.name)+' · configure o conteúdo da landing de vendas e a apresentação do material.</p><form data-form="v8-landing" data-id="'+esc(id)+'"><div class="form-grid">'+input('Título da landing','sales_headline',l.sales_headline,'text','maxlength="180"')+area('Texto de abertura da landing','sales_intro',l.sales_intro)+area('Mais sobre o material (separe os parágrafos com uma linha em branco)','sales_body',l.sales_body)+area('Para quem é o material (um item por linha)','sales_audience',(l.sales_audience||[]).join('\n'))+area('O que você recebe (título | descrição por linha)','sales_modules',(l.sales_modules||[]).map(item=>item.title+' | '+item.description).join('\n'))+area('Quadro de estudo (até 4 linhas, título | texto). Vazio usa os dados do material.','sales_cards',(l.sales_cards||[]).map(item=>item.title+' | '+item.description).join('\n'))+input('Data da prova (opcional)','sales_exam_date',l.sales_exam_date,'date')+select('Imagem para comparar com o texto','sales_compare_asset',[['','Escolha uma amostra'],...(p.edb_preview_assets||[]).filter(asset=>asset.kind==='gallery').map(asset=>[asset.id,asset.name])],l.sales_compare?.asset)+area('Texto do mesmo assunto para o comparador','sales_compare_body',l.sales_compare?.body)+input('Título comercial','commercial_title',l.commercial_title,'text','maxlength="180"')+input('Quantidade de páginas','page_count',l.page_count,'number','min="1" max="10000"')+input('Descrição SEO','seo_description',l.seo_description,'text','maxlength="160"')+area('Conteúdo programático (um item por linha)','syllabus',(l.syllabus||[]).join('\n'))+area('Diferenciais (um item por linha)','benefits',(l.benefits||[]).join('\n'))+area('FAQ (pergunta | resposta por linha)','faq',(l.faq||[]).map(x=>x.q+' | '+x.a).join('\n'))+area('Questão demonstrativa','question',d.question)+area('Alternativas (uma por linha, de 2 a 5)','options',(d.options||[]).join('\n'))+input('Alternativa correta (1 a 5)','correct',Number.isInteger(d.correct)?d.correct+1:'','number','min="1" max="5"')+area('Resolução comentada','explanation',d.explanation)+bumpFields(p)+'<button type="submit" class="btn primary wide">Salvar apresentação</button></div>'+error+'</form>')}
 function assets(id){const p=adminProduct(id),a=p.edb_preview_assets||[];modal('<h2>Capa e amostras gratuitas</h2><p class="notice">Não envie o PDF vendido aqui. Estes arquivos ficam acessíveis na landing publicada.</p>'+a.map(x=>'<div class="row spread v8-asset"><a href="/api/preview?product='+esc(id)+'&asset='+esc(x.id)+'&draft=1" target="_blank" rel="noopener">'+esc(x.kind+' · '+x.name)+'</a>'+button('Remover','v8-remove-asset',id+'|'+x.id)+'</div>').join('')+'<form data-form="v8-asset" data-id="'+esc(id)+'"><div class="form-grid">'+select('Tipo de arquivo','kind',[['cover','Capa'],['gallery','Página da galeria'],['sample','Amostra gratuita']],'gallery')+'<label class="field wide">Arquivo JPG, PNG, WebP ou amostra PDF (até 10 MB)<input type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf" required></label><button type="submit" class="btn primary wide">Anexar</button></div>'+error+'</form>')}
 async function campaign(id){const p=adminProduct(id),d=await request('marketing/admin/pixel?product='+encodeURIComponent(id));modal('<h2>Marketing e campanhas</h2><p class="sub">'+esc(p.name)+' · '+(d.enabled?'Marketing habilitado no servidor':'Rastreamento publicitário desativado no servidor')+'</p><form data-form="v8-pixel" data-id="'+esc(id)+'"><div class="form-grid">'+select('Configuração do pixel','mode',[['default','Pixel padrão'],['custom','Pixel autorizado'],['disabled','Desativar rastreamento']],d.mode)+select('Pixel personalizado','pixel',[['','Nenhum'],...d.allowed.map(x=>[x,x])],d.pixel_id||'')+'<button type="submit" class="btn dark wide">Salvar pixel</button></div>'+error+'</form><hr><h3>Link do criativo para este material</h3><p class="sub">Use um identificador por criativo. O material desta página será o principal da oferta. Use letras, números, hífen, ponto e sublinhado.</p><form data-form="v8-campaign" data-id="'+esc(id)+'"><div class="form-grid">'+keys.map(k=>input(campaignFields[k],k,'','text','maxlength="120" '+(['utm_campaign','utm_content'].includes(k)?'required':''))).join('')+'<button type="submit" class="btn primary wide">Gerar link</button></div>'+error+'</form><label class="field">Link para divulgação<input id="v8-campaign-link" readonly value="'+esc(buildCampaign(location.origin,p,{}))+'"></label>'+button('Copiar link','v8-copy-campaign'))}
 function preview(id){const p=adminProduct(id);active={...p,assets:p.edb_preview_assets||[]};draft=true;close();view('landing');root().innerHTML='<div class="wrap row">'+button('Voltar ao painel','refresh-admin')+'<span class="notice">Prévia administrativa</span></div>'+salesMarkup(active,getConfig(),true);bindSales()}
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
  if(kind==='v8-landing'){const faq=String(d.faq||'').split('\n').filter(x=>x.trim()).map(x=>{const i=x.indexOf('|');if(i<1)throw Error('Use pergunta | resposta em cada linha do FAQ.');return {q:x.slice(0,i).trim(),a:x.slice(i+1).trim()}});const cards=String(d.sales_cards||'').split('\n').filter(line=>line.trim()).map(line=>{
    const divider=line.indexOf('|');
    if(divider<1)throw Error('Use título | texto em cada destaque do quadro de estudo.');
    return {title:line.slice(0,divider).trim(),description:line.slice(divider+1).trim()};
   });
   const modules=String(d.sales_modules||'').split('\n').filter(x=>x.trim()).map(x=>{const i=x.indexOf('|');if(i<1)throw Error('Use título | descrição em cada bloco da landing.');return {title:x.slice(0,i).trim(),description:x.slice(i+1).trim()}});await request('admin/landing',{product:id,landing:{sales_headline:d.sales_headline,sales_intro:d.sales_intro,sales_body:d.sales_body,sales_audience:d.sales_audience,sales_cards:cards,sales_exam_date:d.sales_exam_date,sales_compare:d.sales_compare_body?.trim()&&d.sales_compare_asset?{asset:d.sales_compare_asset,body:d.sales_compare_body}:null,sales_modules:modules,commercial_title:d.commercial_title,seo_description:d.seo_description,page_count:d.page_count,syllabus:d.syllabus,benefits:d.benefits,faq,bump_product_ids:form.getAll('bump_product').filter(Boolean),demo:d.question?.trim()?{question:d.question,options:d.options.split('\n').filter(x=>x.trim()),correct:d.correct?Number(d.correct)-1:-1,explanation:d.explanation}:null}});close();await reloadAdmin();toast('Apresentação salva.');return true}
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
 document.addEventListener('click',eventTarget=>{
  const sample=eventTarget.target.closest('[data-v8-sample]');
  if(!sample)return;
  void event('ViewSample',sample.dataset.v8Sample);
  if(sample.closest('.edb-sales-gallery')&&!eventTarget.ctrlKey&&!eventTarget.metaKey&&!eventTarget.shiftKey){
   eventTarget.preventDefault();
   const title=sample.textContent.replace('↗','').trim();
   modal(`<div class="edb-sales-lightbox"><h2>${esc(title)}</h2><a href="${esc(sample.href)}" target="_blank" rel="noopener"><img src="${esc(sample.href)}" alt="${esc(title)}"></a><p>Abra a imagem em outra aba para ampliar.</p></div>`);
  }
 });
 document.addEventListener('input',e=>{
  if(e.target.matches('[data-sales-compare]'))e.target.parentElement.style.setProperty('--split',e.target.value+'%');
 });
 return {init,settings,choose,show,event,hydrate(product){active=product;draft=false;view('landing');bindSales()},context:()=>({...context(),...marketing.context()}),pixelLoaded:marketing.loaded,async checkoutEvent(ids,key,items=getProducts().filter(x=>ids.includes(x.id))){if(!prefs.marketing||draft)return;await Promise.race([marketing.action('InitiateCheckout',items,key).catch(()=>{}),new Promise(r=>setTimeout(r,1400))])},act,submit,dashboardHtml,leave(){releaseSales();active=null;draft=false},productPath}
}
