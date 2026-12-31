const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const cash=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const dates=new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium',timeZone:'America/Sao_Paulo'});
const sortNames=new Intl.Collator('pt-BR',{numeric:true});
const countLabel=(quantity,singular,plural)=>quantity+' '+(quantity===1?singular:plural);
const downloadIcon='<svg class="library-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/></svg>';
const bookIcon='<svg class="library-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14"/></svg>';
const displayName=name=>String(name).replace(/\.pdf$/i,'');

function materialCard(product){
 const files=[...product.materials].sort((a,b)=>sortNames.compare(a.name,b.name));
 return `<article class="library-material" data-study-item="${esc(product.id)}">
  <div class="library-material-head">
   <div class="library-cover">${product.cover_url?`<img src="${esc(product.cover_url)}" alt="" width="66" height="84" loading="lazy" decoding="async">`:bookIcon}</div>
   <div class="library-material-info">
    ${product.org?`<p class="library-org">${esc(product.org)}</p>`:''}
    <h3>${esc(product.name)}</h3>
    <p class="library-muted">${countLabel(files.length,'arquivo PDF','arquivos PDF')}</p>
   </div>
   ${files.length>1?`<button class="btn outline library-bundle" type="button" data-library-archive="${esc(product.id)}" aria-label="Baixar todos os PDFs de ${esc(product.name)}">${downloadIcon} Baixar todos <span class="library-format">ZIP</span></button>`:''}
  </div>
  ${files.length?`<ul class="library-files">${files.map(file=>`<li>
   <span class="library-format" aria-hidden="true">PDF</span>
   <span class="library-file-name">${esc(displayName(file.name))}</span>
   <button class="btn outline small library-file-button" type="button" data-library-file="${esc(file.id)}" data-filename="${esc(file.name)}" aria-label="Baixar PDF ${esc(displayName(file.name))}">${downloadIcon}<span>Baixar PDF</span></button>
   <div class="study-tools"><button type="button" class="btn outline small" data-read="${esc(file.id)}">Abrir PDF</button><label hidden><input type="checkbox" data-finished="${esc(file.id)}"> Concluído</label></div>
  </li>`).join('')}</ul>`:'<p class="library-no-files">Nenhum PDF disponível neste material.</p>'}
  <div class="study-tools" data-study-controls hidden>
    <button type="button" class="btn outline small" data-favorite aria-pressed="false">☆ Favoritar</button>
    <span data-study-count></span>
    <label hidden>Minha nota <select data-score><option value="0">Sem nota</option>${[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+' / 5</option>').join('')}</select></label>
  </div>
 </article>`;
}

function orderCard(order,config,statusBadge,accessLabel){
 const [first,...others]=order.order_items;
 const current=order.payment_mode===config.mode;
 const resumable=current&&config.paymentsEnabled&&order.access_override!=='block'&&['pending','rejected'].includes(order.payment_status);
 return `<details class="library-order">
  <summary>
   <span class="library-order-heading"><strong class="library-order-title">${esc(first?.title||'Pedido')}${others.length?` <span class="library-muted">+ ${countLabel(others.length,'item','itens')}</span>`:''}</strong>
    <span class="library-muted"><time datetime="${esc(order.created_at)}">${dates.format(new Date(order.created_at))}</time>${order.payment_mode==='test'?' · Teste':''}</span>
   </span>
   <span class="library-order-total">${statusBadge(order.payment_status)}<strong>${cash.format(order.total_cents/100)}</strong></span>
  </summary>
  <div class="library-order-details">
   <ul>${order.order_items.map(item=>`<li><span>${esc(item.title)}</span><span>${cash.format(item.price_cents/100)}</span></li>`).join('')}</ul>
   <p class="library-muted">${order.access_override==='default'&&['refunded','charged_back','in_mediation'].includes(order.payment_status)?'Acesso suspenso neste pedido.':'Acesso '+esc(String(accessLabel(order.access_override)??'').toLowerCase())}</p>
   <p class="library-order-id"><span>Número do pedido</span> <code>${esc(order.id)}</code></p>
   ${current?`<div class="library-order-actions">
    <button class="btn outline small" type="button" data-act="reconcile" data-id="${esc(order.id)}">Consultar pagamento</button>
    ${resumable?`<button class="btn primary small" type="button" data-act="resume" data-id="${esc(order.id)}">Continuar pagamento</button>`:''}
   </div>`:''}
  </div>
 </details>`;
}

export function libraryMarkup(data,config,statusBadge,accessLabel,section='materials'){
 const {products}=data;
 const orders=data.orders.filter(order=>order.payment_mode===config.mode);
 const totalFiles=products.reduce((total,product)=>total+product.materials.length,0);
 const materialsOpen=section==='materials';
 return `<div class="library-toolbar">
   <div class="library-switch" role="group" aria-label="Seções da biblioteca">
    <button type="button" data-library-section="materials" aria-controls="library-materials" aria-pressed="${materialsOpen}">Materiais <span>${products.length}</span></button>
    <button type="button" data-library-section="orders" aria-controls="library-orders" aria-pressed="${!materialsOpen}">Pedidos <span>${orders.length}</span></button>
   </div>
   ${totalFiles>1?`<button class="btn primary library-all" type="button" data-library-archive="" ${materialsOpen?'':'hidden'}>${downloadIcon} Baixar biblioteca <span class="library-format">ZIP</span></button>`:''}
  </div>
  <p class="library-progress" data-library-progress role="status" aria-atomic="true"></p>
  <section id="library-materials" aria-labelledby="library-materials-title" ${materialsOpen?'':'hidden'}>
   <div class="library-panel-head"><h2 id="library-materials-title">Seus materiais</h2><p class="library-muted">${countLabel(totalFiles,'PDF disponível','PDFs disponíveis')}</p></div>
   ${products.length?`<div class="library-stack">${products.map(materialCard).join('')}</div>`:'<div class="library-empty"><p>Os PDFs aparecem aqui após a confirmação do pagamento ou a liberação do acesso.</p><button class="btn outline small" type="button" data-act="catalog">Ver materiais disponíveis</button></div>'}
  </section>
  <section id="library-orders" aria-labelledby="library-orders-title" ${materialsOpen?'hidden':''}>
   <div class="library-panel-head"><h2 id="library-orders-title">Histórico de pedidos</h2></div>
   ${orders.length?`<div class="library-stack">${orders.map(order=>orderCard(order,config,statusBadge,accessLabel)).join('')}</div>`:'<div class="library-empty"><p>Você ainda não tem pedidos.</p></div>'}
  </section>`;
}

function fileName(value,fallback){
 const clean=String(value??'').normalize('NFC').replace(/[\\/<>:"|?*\p{Cc}\p{Cf}]/gu,'-').trim().slice(0,140).replace(/[. ]+$/g,'');
 if(!clean)return fallback;
 return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean)?'_'+clean:clean;
}

export async function libraryZip({files}, {all=false,onProgress=()=>{},signal,loadPdf}={}){
 const {ZipWriter,BlobWriter}=await import('./vendor/zip-js-2.29.0.mjs');
 const writer=new ZipWriter(new BlobWriter('application/zip'),{useWebWorkers:false,level:0});
 const usedPaths=new Set(),folders=new Map(),usedFolders=new Set();
 const unique=(used,prefix,stem,extension='')=>{
  let candidate=prefix+stem+extension;
  for(let index=2;used.has(candidate.toLowerCase());index++)candidate=prefix+stem+' ('+index+')'+extension;
  used.add(candidate.toLowerCase());
  return candidate;
 };
 const sorted=[...files].sort((a,b)=>sortNames.compare(a.product_name,b.product_name)||sortNames.compare(a.name,b.name));
 for(const [index,file] of sorted.entries()){
  signal?.throwIfAborted();
  onProgress(index+1,sorted.length);
  if(all&&!folders.has(file.product_id))folders.set(file.product_id,unique(usedFolders,'',fileName(file.product_name,'Material'))+'/');
  const entry=unique(usedPaths,folders.get(file.product_id)||'',fileName(displayName(file.name),'Material'),'.pdf');
  const response=await loadPdf(file.id);
  signal?.throwIfAborted();
  await writer.add(entry,response.body,{signal});
 }
 return writer.close();
}

export function createLibrary({root,request,getConfig,notify,statusBadge,accessLabel,refresh}){
 let section='materials',archive=null,revision=0;
 const study=(action,params={})=>request('library/study',{action,...params});
 function count(article){
  article.querySelector('[data-study-count]').textContent=article.querySelectorAll('[data-finished]:checked').length+' de '+article.querySelectorAll('[data-finished]').length+' PDFs concluídos';
 }
 async function hydrate(data,rev){
  const states=await study('list');if(rev!==revision||!Array.isArray(states))return;
  const articles=[...root.querySelectorAll('[data-study-item]')];
  for(const article of articles){
   const product=article.dataset.studyItem;
   const state=states.find(x=>x.id===product);
   article.querySelector('[data-study-controls]').hidden=false;
   const star=article.querySelector('[data-favorite]');
   function mark(on){star.textContent=on?'★ Favorito':'☆ Favoritar';star.setAttribute('aria-pressed',String(on))}
   mark(!!state?.favorite);
   if(state?.favorite)article.parentElement.prepend(article);
   star.onclick=async()=>{
    const value=Number(star.getAttribute('aria-pressed')!=='true');
    star.disabled=true;
    try{await study('star',{product,value});mark(value===1);if(value)notify('Favorito salvo. Aparecerá primeiro na próxima visita.')}
    catch(e){notify(e.message)}finally{star.disabled=false}
   };
   for(const box of article.querySelectorAll('[data-finished]')){
    const material=box.dataset.finished;
    box.parentElement.hidden=false;box.checked=!!state?.completed?.includes(material);
    box.onchange=async()=>{box.disabled=true;try{await study('done',{product,material,value:Number(box.checked)});count(article)}catch(e){box.checked=!box.checked;notify(e.message)}finally{box.disabled=false}};
   }
   count(article);
   if(data.orders.some(o=>o.payment_mode===getConfig().mode&&o.payment_status==='approved'&&o.access_override!=='block'&&o.order_items.some(i=>i.product_id===product))){
    const score=article.querySelector('[data-score]');let saved=state?.rating||0;
    score.parentElement.hidden=false;score.value=String(saved);
    score.onchange=async()=>{score.disabled=true;try{await study('rate',{product,value:Number(score.value)});saved=Number(score.value);notify(saved?'Nota salva':'Nota removida')}catch(e){score.value=String(saved);notify(e.message)}finally{score.disabled=false}};
   }
  }
 }
 
 const loadPdf=async material=>{
  try{
   const response=await request('download',{material});
   if(!response?.body)throw Error('Atualize a página para baixar o material.');
   return response;
  }catch(error){
   if([403,404].includes(error.status))refresh?.();
   throw error;
  }
 };
 root.addEventListener('click',async event=>{
  const reader=event.target.closest('[data-read]');
  if(reader&&!reader.disabled){
   const tab=window.open('about:blank','_blank');
   if(!tab){notify('Permita abrir uma nova aba ou use Baixar PDF.');return}
   tab.opener=null;tab.document.body.textContent='Carregando PDF…';reader.disabled=true;
   const rev=revision;
   try{
    const pdf=await loadPdf(reader.dataset.read);
    const blob=await pdf.blob();
    if(tab.closed||rev!==revision){tab.close();return}
    const url=URL.createObjectURL(new Blob([blob],{type:'application/pdf'}));
    tab.location.replace(url);setTimeout(()=>URL.revokeObjectURL(url),120000);
   }catch(e){tab.close();notify(e.message)}finally{reader.disabled=false}
   return;
  }
  const button=event.target.closest('[data-library-section],[data-library-file],[data-library-archive]');
  if(!button||button.disabled)return;
  if(button.dataset.librarySection){
   section=button.dataset.librarySection;
   for(const tab of root.querySelectorAll('[data-library-section]')){
    const active=tab.dataset.librarySection===section;
    tab.setAttribute('aria-pressed',String(active));
    root.querySelector('#'+tab.getAttribute('aria-controls')).hidden=!active;
   }
   const all=root.querySelector('.library-all');
   if(all)all.hidden=section!=='materials';
   return;
  }
  if(button.dataset.libraryFile){
   button.disabled=true;
   try{
    const pdf=await loadPdf(button.dataset.libraryFile);
    const url=URL.createObjectURL(await pdf.blob());
    const link=document.createElement('a');
    link.href=url;
    link.download=fileName(displayName(button.dataset.filename),'Material')+'.pdf';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
   }catch(error){notify(error.message)}
   finally{button.disabled=false}
   return;
  }
  if(archive)return;
  const operation=new AbortController();
  archive=operation;
  const archiveButtons=root.querySelectorAll('[data-library-archive]');
  const progress=root.querySelector('[data-library-progress]');
  for(const control of archiveButtons)control.disabled=true;
  progress.textContent='Preparando o download…';
  try{
   const product=button.dataset.libraryArchive;
   const batch=await request('library/downloads',product?{product}:{all:true});
   const blob=await libraryZip(batch,{loadPdf,all:!product,signal:operation.signal,onProgress:(index,total)=>{
    progress.textContent=`Preparando PDF ${index} de ${total}…`;
   }});
   operation.signal.throwIfAborted();
   const url=URL.createObjectURL(blob),link=document.createElement('a');
   link.href=url;
   link.download=fileName(batch.name,'Biblioteca')+'.zip';
   document.body.append(link);
   link.click();
   link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
   progress.textContent='Download do ZIP iniciado.';
  }catch(error){
   if(!operation.signal.aborted){
    progress.textContent=error.message;
    notify(error.message);
    if([403,404].includes(error.status))refresh?.();
   }
  }finally{
   if(archive===operation)archive=null;
   for(const control of archiveButtons)control.disabled=false;
  }
 });
 return {
  render(data){root.innerHTML=libraryMarkup(data,getConfig(),statusBadge,accessLabel,section);void hydrate(data,++revision).catch(()=>{});},
  reset(){revision++;archive?.abort();archive=null;section='materials';root.replaceChildren();}
 };
}
