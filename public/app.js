import {createUI,productPath,marketingPath,contestsWithCounts,materialKinds as kinds} from './v8.mjs';
import {createPurchase,reminderMarkup,syncReminder,toggleReminder,reminderChoice,couponControl,couponMarkup} from './checkout.mjs';
import {createLibrary} from './library.mjs';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cash=c=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(c/100),date=v=>new Date(v).toLocaleString('pt-BR');
const labels={approved:'Aprovado',pending:'Pendente',rejected:'Recusado',refunded:'Estornado',charged_back:'Chargeback',in_mediation:'Em análise',cancelled:'Cancelado'},state=s=>`<span class="state ${esc(s)}">${esc(labels[s]||s)}</span>`,override=s=>({default:'Automático',grant:'Liberado manualmente',block:'Bloqueado'}[s]||s);
const icons={cart:'<path d="M3 3h2l2 12h12l2-9H6M9 20h.01M18 20h.01"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',check:'<path d="m5 12 4 4L19 6"/>',shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11zM9 12l2 2 4-4"/>',book:'<path d="M4 4h7l1 2 1-2h7v15h-7l-1 2-1-2H4z"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>'};document.querySelectorAll('[data-icon]').forEach(e=>{e.innerHTML=`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[e.dataset.icon]||''}</svg>`});
let config={databaseConfigured:false,paymentsEnabled:false,guestCheckout:false,mode:'test',seller:{}},products=[],me=null,page='store',category='Todos',authNext='',cart=[],key=null,admin=null,tab='overview',busy=false,refreshPromise=null,timer,catalogReady=false,catalogRequest=null;
try{const c=JSON.parse(localStorage.getItem('edb_cart')||'[]');if(Array.isArray(c))cart=c.filter(v=>typeof v==='string');key=sessionStorage.getItem('edb_key')}catch{}
async function request(route,body,retry=true){const r=await fetch('/api/'+route,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});if(route==='download'&&r.ok&&r.headers.get('content-type')?.startsWith('application/pdf'))return r;
 const d=await r.json().catch(()=>({error:'Servidor indisponível.'}));if(r.status===401&&d?.code!=='SESSION_ABSENT'&&retry&&!['login','signup','recover','reset','refresh','logout'].includes(route)){try{refreshPromise??=request('refresh',{},false).finally(()=>refreshPromise=null);await refreshPromise;return request(route,body,false)}catch{me=null;admin=null;library.reset();renderUser();if(page==='admin'||page==='admin-entry'){close();$('admin-content').replaceChildren();adminEntry()}}}if(!r.ok){
 if(page==='admin'&&me?.admin&&route.startsWith('admin/')&&['MFA_REQUIRED','STEP_UP_REQUIRED'].includes(d.code))await showAdminMFA();
 throw Object.assign(Error(d.error||'Não foi possível concluir.'),{code:d.code,status:r.status});
}return d;}
const btn=(label,act,id='',style='outline')=>`<button type="button" class="btn ${style} small" data-act="${esc(act)}" data-id="${esc(id)}">${esc(label)}</button>`;
const empty=(title,desc,action='')=>`<div class="empty-state"><h3>${esc(title)}</h3><p>${esc(desc)}</p>${action}</div>`;
const field=(label,name,type='text',value='',extra='')=>`<label class="field">${esc(label)}<input name="${esc(name)}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const select=(label,name,opts,value='')=>`<label class="field">${esc(label)}<select name="${name}" required>${opts.map(([v,t])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
function toast(t){$('toast').textContent=t;$('toast').classList.remove('hidden');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.add('hidden'),5500)}
function modal(html){$('dialog-content').innerHTML=`<div class="dialog-inner"><div class="row spread"><span class="section-kicker">Edital de Bolso</span>${btn('Fechar','close')}</div>${html}</div>`;if(!$('dialog').open)$('dialog').showModal()}
function close(){if($('dialog').open)$('dialog').close()}
$('dialog').addEventListener('close',()=>{if(!$('dialog').open&&$('dialog-content').querySelector('.v93-pdf-preview'))$('dialog-content').replaceChildren()});
function safeCart(){if(catalogReady)cart=cart.filter(id=>products.some(p=>p.id===id));try{localStorage.setItem('edb_cart',JSON.stringify(cart));if(key)sessionStorage.setItem('edb_key',key);else sessionStorage.removeItem('edb_key')}catch{}showLegacyCart()}
function showLegacyCart(){$('cartcount').textContent=cart.length;$('legacy-cart').classList.toggle('hidden',cart.length===0)}
async function changeCart(id,add){if(add&&!cart.includes(id)){cart.push(id);await Promise.race([v8.event('AddToCart',id),new Promise(r=>setTimeout(r,800))])}if(!add)cart=cart.filter(x=>x!==id);key=null;safeCart();if(page==='cart')renderCart();if(add){close();toast('Material adicionado ao carrinho.')}}
function renderContests(){
 const contests=contestsWithCounts(products);
 const current=$('org-filter');
 if(current.value&&!contests.some(([name])=>name===current.value))current.value='';
 const fold=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const search=fold($('org-filter-search').value.trim());
 const options=contests.filter(([name])=>fold(name).includes(search));
 $('org-filter-label').textContent=current.value||'Todos os concursos';
 $('org-filter-count').textContent=contests.find(([name])=>name===current.value)?.[1]??products.length;
 const option=(name,id,count)=>`<button type="button" data-act="org-option" data-id="${esc(id)}" aria-pressed="${id===current.value}"><span>${esc(name)}</span><small aria-label="${count} materiais">${count}</small></button>`;
 $('org-filter-options').innerHTML=option('Todos os concursos','',products.length)+options.map(([name,count])=>option(name,name,count)).join('')+(options.length?'':'<p class="sub">Nenhum concurso encontrado.</p>');
}
function chooseContest(id){
 $('org-filter').value=id;
 $('org-filter-search').value='';
 $('org-filter-picker').open=false;
 $('org-filter-picker').querySelector('summary').focus();
 renderCatalog();
}
function renderCatalog(){
 const cats=['Todos',...new Set(products.map(p=>p.kind))];if(!cats.includes(category))category='Todos';
 $('filters').innerHTML=cats.map(c=>`<button class="chip ${c===category?'active':''}" aria-pressed="${c===category}" data-act="filter" data-id="${esc(c)}">${esc(kinds[c]||c)}</button>`).join('');
 renderContests();
 const org=$('org-filter');
 const q=$('search').value.toLowerCase().trim(),list=products.filter(p=>(category==='Todos'||p.kind===category)&&(!org.value||p.org===org.value)&&[p.name,p.org,p.description,p.exam_role,p.exam_board].join(' ').toLowerCase().includes(q));
 $('catalog-count').textContent=list.length?list.length+' '+(list.length===1?'material encontrado':'materiais encontrados'):'';
 $('planned').classList.toggle('hidden',products.length>0||!!q||!!org.value||category!=='Todos');
 $('catalog-tools')?.classList.toggle('hidden',products.length===0);$('products').innerHTML=list.length?list.map(p=>`<article class="product"><div class="art ${esc(p.kind)}${p.cover_url?' has-cover':''}">${p.cover_url?`<img class="catalog-cover" src="${esc(p.cover_url)}" alt="Capa de ${esc(p.name)}" loading="lazy" decoding="async">`:`<div class="book"><small>EDITAL DE BOLSO</small><strong>${esc(p.org)}</strong><span>${esc(kinds[p.kind]||p.kind)}</span><i>✓</i></div>`}<span class="format-tag">PDF DIGITAL</span></div><div class="product-body"><small class="meta">${esc(kinds[p.kind]||p.kind)}</small><h3>${esc(p.name)}</h3><p class="product-meta">${[p.exam_role,p.exam_board,p.question_count?p.question_count+' questões':null].filter(Boolean).map(esc).join(' · ')||'Material de estudo digital'}</p><p class="sub">${esc(p.description.slice(0,130))}${p.description.length>130?'…':''}</p><div class="price-line"><div><small>Pagamento único</small><div class="price">${cash(p.price_cents)}</div></div><small>PDF</small></div>${btn('Ver material','product',p.id,'primary')}</div></article>`).join(''):products.length?empty('Nenhum material encontrado','Experimente outra busca ou limpe os filtros.',btn('Limpar filtros','clear-filters')):'';
}
function renderUser(){$('account').textContent=me?'Meu acesso':'Meus pedidos';$('admin-link').hidden=me?.admin!==true}
function applyStoreConfig(next){
 config=next;
 const test=config.paymentsEnabled&&config.mode==='test';
 $('notice').textContent=test?'Homologação · pagamentos de teste':'Materiais digitais para concursos';
 $('catalog-label').textContent=test?'Ambiente de teste':'Materiais digitais';
 $('payment-title').textContent=config.paymentsEnabled?'Compra protegida':'Atendimento direto';
 $('payment-trust').textContent=config.paymentsEnabled?(test?'Ambiente de homologação':'Pagamento via Mercado Pago'):'Equipe Edital de Bolso';
 const seller=config.seller||{};
 if(seller.name)$('seller').textContent=seller.name;
 if(seller.email){
  $('support-faq').textContent='Atendimento: '+seller.email+'. Informe o número do pedido, se houver.';
  $('support-email').textContent=seller.email;
  $('support-email').href='mailto:'+seller.email;
  document.querySelectorAll('[data-landing-contact]').forEach(link=>{link.href='mailto:'+seller.email});
  document.querySelectorAll('[data-landing-support-email]').forEach(text=>{text.textContent=seller.email});
 }
}

function purchaseAccessForm({token,code,order,libraryKey}){
 renderReceipt(`<h1>Acesse sua biblioteca</h1>
  ${token||code?`<p>Abra sua biblioteca para baixar os PDFs da compra.</p>
    <form data-form="purchase-access-verify" method="post" class="receipt-form">
     ${code?`<input type="hidden" name="code" value="${esc(code)}"><input type="hidden" name="${libraryKey?'library_key':'order'}" value="${esc(libraryKey||order)}">`:`<input type="hidden" name="token_hash" value="${esc(token)}">`}
     <button class="btn primary" type="submit">Abrir minha biblioteca</button>
     <p class="error-message" role="alert"></p>
    </form>`:'<p>Este link venceu ou está incompleto. Solicite um novo link de acesso para abrir seus materiais.</p>'}
  ${order?`<a class="receipt-back" href="/?return=success&amp;guest=1&amp;order=${encodeURIComponent(order)}">Acompanhar meu pedido</a>`:''}`);
}

function guestReceipt(params){
 const failed=params.get('return')==='failure';
 const order=params.get('order');
 renderReceipt(`<h1>${failed?'Pagamento não finalizado':'Acompanhe seu pedido'}</h1>
  <p>${failed?'Volte aos materiais para tentar pagar novamente.':'O link para baixar seus PDFs chega por e-mail assim que o Mercado Pago confirmar o pagamento.'}</p>
  ${!failed&&order?`<section class="receipt-resend">
   <h2>Precisa de outro link?</h2>
   <p>Informe o e-mail da compra para consultar o pagamento e receber o link de acesso.</p>
   <form data-form="purchase-access-resend" method="post" class="receipt-form">
    <input type="hidden" name="order" value="${esc(order)}">
    <div class="receipt-controls">
     ${field('E-mail usado na compra','email','email','','required autocomplete="email" maxlength="254"')}
     <button class="btn outline" type="submit">Reenviar link</button>
    </div>
    <p class="receipt-feedback" role="status"></p>
    <p class="error-message" role="alert"></p>
   </form>
  </section>`:''}
  <a class="receipt-back" href="/">Voltar aos materiais</a>`);
}

function renderReceipt(content){
 view('purchase');
 $('purchase-content').innerHTML=`<div class="purchase-receipt">${content}</div>`;
 document.title=$('purchase-content').querySelector('h1').textContent+' | Edital de Bolso';
}

async function init(){
 const consent=v8.init().catch(()=>{});
 const params=new URLSearchParams(location.search);
 const purchaseAccess=params.get('purchase_access')==='1';
 const guestReturn=params.has('return')&&params.get('guest')==='1';
 if(purchaseAccess){
  const token=new URLSearchParams(location.hash.slice(1)).get('token_hash');
  const code=params.get('code');
  const order=params.get('order');
  history.replaceState({},'',order?'/?purchase_access=1&order='+encodeURIComponent(order):'/?purchase_access=1');
  purchaseAccessForm({token,code,order,libraryKey:params.get('library_key')});
 }else if(location.hash.includes('access_token='))history.replaceState({},'',location.pathname+location.search);
 if(guestReturn&&!purchaseAccess)guestReceipt(params);
 const salesRoute=location.pathname.startsWith('/landpages/');
 const productRoute=salesRoute||location.pathname.startsWith('/material/');
 const checkout=productRoute&&!salesRoute&&params.get('view')==='checkout';
 const recovering=params.get('type')==='recovery'&&params.has('token_hash');
 const id=productRoute?location.pathname.replace(/\/$/,'').slice(-36):null;
 const embedded=JSON.parse($('material-data')?.content.textContent||'null');
 const initial=embedded?.id===id&&Array.isArray(embedded.bumps)===checkout?embedded:null;
 showLegacyCart();
 if(initial&&!checkout)v8.hydrate(initial);

 const earlyCheckout=checkout&&!recovering&&typeof initial?.paymentsEnabled==='boolean';
 if(earlyCheckout)applyStoreConfig({...config,databaseConfigured:true,paymentsEnabled:initial.paymentsEnabled,guestCheckout:initial.guestCheckout===true,reminders:initial.reminders===true,mode:initial.mode});
 const health=request('health').then(applyStoreConfig);
 if(checkout&&!recovering){
  const accountRequest=request('me?ownership=1').catch(()=>null);
  try{
   if(!earlyCheckout)await health;
   const {paymentsEnabled,guestCheckout,mode}=config;
   const item=await purchase.show(id,location.href,initial);
   if(config.sandbox===true){
    const input=$('purchase-content').querySelector('input[name=email]');
    if(input){input.value='teste@example.invalid';input.readOnly=true}
   }
   if(paymentsEnabled)void consent.then(()=>page==='purchase'&&v8.event('AddToCart',id,item));
   void health.then(()=>{if(page==='purchase'&&(paymentsEnabled!==config.paymentsEnabled||guestCheckout!==config.guestCheckout||mode!==config.mode))void purchase.refreshAccount()}).catch(()=>{});
   const account=await accountRequest;
   if(page==='purchase'&&account&&!me){
    me=account;
    renderUser();
    await purchase.refreshAccount();
   }
  }catch(error){
   view('purchase');
   $('purchase-content').innerHTML=empty('Material indisponível',error.message,'<a href="/">Voltar à loja</a>');
  }
  return;
 }

 if(purchaseAccess){
  await Promise.allSettled([health,consent]);
  return;
 }
 const session=health.then(async()=>{
  me=config.databaseConfigured?await request('me').catch(()=>null):null;
  renderUser();
 });
 if(guestReturn){
  await Promise.allSettled([health,session,consent]);
  return;
 }
 if(initial&&!checkout){
  void consent.then(()=>v8.event('ViewContent',id));
  await Promise.allSettled([health,session]);
  return;
 }

 const adminRoute=location.pathname.replace(/\/$/,'')==='/admin';
 await Promise.all([health,session,consent,productRoute||adminRoute?null:refreshCatalog()]);
 if(recovering){
  modal(`<h2>Nova senha</h2><form data-form="reset"><div class="form-grid">${field('Nova senha','password','password','','required minlength="8" autocomplete="new-password"')}<button type="submit" class="btn primary wide">Alterar senha</button></div><div class="error-message"></div></form>`);
 }else if(location.pathname.replace(/\/$/,'')==='/admin'){
  await go('admin');
 }else if(productRoute){
  try{
   await v8.show(id,salesRoute);
  }catch(error){
   view('landing');
   $('landing-content').innerHTML=empty('Material indisponível',error.message,'<a href="/">Voltar à loja</a>');
  }
 }else if(params.get('view')==='account'){
  await act('account');
 }else if(['cart','library'].includes(params.get('view'))){
  await go(params.get('view'));
 }else if(params.has('return')){
  await go('library');toast('Confira o status real do pagamento nos seus pedidos.');
 }else if(params.has('produto')){
  const product=products.find(item=>item.id===params.get('produto'));
  if(product){
   history.replaceState({},'',marketingPath(product)+location.search);
   await v8.show(product.id,true);
  }else toast('Este material não está disponível no momento.');
 }
}
function view(p){if(page==='admin-entry'&&p!=='admin-entry')$('admin-login-content').replaceChildren();page=p;document.body.classList.toggle('v92-landing-mode',p==='landing');document.body.classList.toggle('v9-admin-mode',p==='admin');for(const v of ['store','cart','library','admin','admin-entry','landing','purchase'])$(v).classList.toggle('hidden',p!==v);scrollTo(0,0)}
function adminEntry(){view('admin-entry');const root=$('admin-login-content');if(!config.databaseConfigured){root.innerHTML='<div class="notice">A administração está temporariamente indisponível. A configuração segura do servidor ainda precisa ser concluída.</div><button class="btn outline" data-act="retry-admin">Tentar novamente</button>';return}if(me&&!me.admin){root.innerHTML='<p class="notice">Esta conta não tem permissão administrativa.</p>'+btn('Sair e usar outra conta','logout');return}root.innerHTML=`<form data-form="admin-login"><div class="form-grid">${field('E-mail','email','email','','required autocomplete="username"')}${field('Senha','password','password','','required autocomplete="current-password"')}<button type="submit" class="btn primary wide">Entrar na administração</button></div><div class="error-message" role="alert"></div></form>${btn('Esqueci minha senha','admin-recover')}`}
async function showAdminMFA(){
 close();
 view('admin-entry');
 const root=$('admin-login-content');
 root.textContent='Verificando seu autenticador…';
 try{
  const [module,status]=await Promise.all([ensureAdmin(),request('security/status')]);
  if(page==='admin-entry'&&me?.admin)root.innerHTML=module.adminMFA(status);
 }catch(e){
  if(page==='admin-entry'&&me?.admin)root.innerHTML='<p class="notice">'+esc(e.message)+'</p>'+btn('Tentar novamente','retry-admin')+btn('Sair','logout');
 }
}
async function go(p){close();if(p==='store'&&page==='store'){if(!catalogReady)await refreshCatalog();return}if(v8.pixelLoaded()&&p!=='landing'){location.assign(p==='admin'?'/admin':p==='store'?'/':'/?view='+encodeURIComponent(p));return}v8.leave();if(p==='admin'){if(location.pathname!=='/admin')history.replaceState({},'','/admin');if(!me?.admin){adminEntry();return}if(me.mfaRequired){await showAdminMFA();return}view('admin');await loadAdmin();return}if(p==='library'&&!me){auth('login',p);return}if((p==='store'||p==='cart')&&!catalogReady)await refreshCatalog();if(location.pathname==='/admin'||location.pathname.startsWith('/material/')||location.pathname.startsWith('/landpages/'))history.replaceState({},'','/');view(p);if(p==='cart')renderCart();if(p==='library')await loadLibrary()}
function auth(kind='library',next=''){
 if(kind==='recover'&&next==='admin'){
  modal(`<h2>Recuperar senha administrativa</h2><form data-form="recover"><div class="form-grid">${field('E-mail','email','email','','required autocomplete="email"')}<button type="submit" class="btn primary wide">Enviar instruções</button></div><p class="error-message"></p></form>`);
  return;
 }
 const addr=page==='purchase'?$('purchase-content').querySelector('input[name="email"]')?.value:'';
 modal(`<h2>Acesse seus materiais</h2><p class="sub">Informe o e-mail da compra. Enviaremos um link para abrir sua biblioteca e consultar seus pedidos, sem senha.</p>
 <form data-form="library-link" method="post"><div class="form-grid">${field('E-mail da compra','email','email',addr||'','required autocomplete="email" maxlength="254"')}
 <button type="submit" class="btn primary wide">Receber link de acesso</button></div><p class="error-message" role="alert"></p></form>`);
}
function showProduct(id){const p=products.find(x=>x.id===id);if(p)location.assign(marketingPath(p))}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-refuse]');
 if(button)toggleReminder(button.closest('#purchase-pay,#cart-content'));
});
function refreshReminderNotices(){
 for(const root of document.querySelectorAll('#purchase-pay,#cart-content'))syncReminder(root);
}
window.addEventListener('pageshow',refreshReminderNotices);
window.addEventListener('storage',refreshReminderNotices);
let cartPromo;
function renderCart(){const rows=products.filter(p=>cart.includes(p.id));$('cart-content').innerHTML=rows.length?`<div class="panel">${rows.map(p=>`<div class="panel cart-line"><div><h3>${esc(p.name)}</h3><p class="sub">${esc(p.org)} · ${esc(kinds[p.kind])}</p></div><b>${cash(p.price_cents)}</b>${btn('Remover','remove',p.id)}</div>`).join('')}<div class="cart-summary">${config.paymentsEnabled?couponMarkup():''}${config.reminders&&me?reminderMarkup():''}<div class="row spread"><strong>Total <span data-purchase-total>${cash(rows.reduce((a,p)=>a+p.price_cents,0))}</span></strong><button class="btn primary" data-act="checkout" ${config.paymentsEnabled?'':'disabled'}>${config.paymentsEnabled?'Pagar com Mercado Pago':'Pagamento indisponível no momento'}</button></div><p class="sub">${config.paymentsEnabled?'O preço e a disponibilidade serão validados pelo servidor.':'Precisa de ajuda? Fale com a equipe pelo e-mail de atendimento.'}</p>${!config.paymentsEnabled?`<a class="support-link" href="mailto:${esc(config.seller?.email||'contato@editaldebolso.lbthub.com')}">${esc(config.seller?.email||'contato@editaldebolso.lbthub.com')}</a>`:''}</div></div>`:empty('Carrinho vazio','Escolha os materiais que deseja estudar.',btn('Ver materiais','catalog','','primary'));syncReminder($('cart-content'));const summary=$('cart-content').querySelector('.cart-summary');cartPromo=summary?couponControl(summary,request,()=>rows):null}
async function checkout(){if(!me){auth('login','cart');return}if(!config.paymentsEnabled)throw Error('Vendas desativadas.');if(!cart.length)throw Error('Carrinho vazio.');key??=crypto.randomUUID();safeCart();const promo=cartPromo?.params()||{};if(promo.coupon){const sig=JSON.stringify([cart,promo.coupon,promo.net_cents]);if(cartPromo.sig!==sig){cartPromo.sig=sig;cartPromo.key=crypto.randomUUID()}}const choice=$('cart-content').querySelector('[data-refuse]');if(choice)choice.disabled=true;try{const d=await request('checkout',{products:cart,...reminderChoice($('cart-content')),key:promo.coupon?cartPromo.key:key,...promo,...v8.context()});await openPayment(cart,d)}finally{if(choice)choice.disabled=false}}
async function openPayment(ids,payment,items){
 if(config.sandbox===true&&config.mode==='test'&&payment.sandbox===true){
  modal('<h2>Pedido simulado</h2><p>'+esc(cash(payment.total))+' · Nenhum pagamento ou e-mail foi gerado.</p>'+btn('Fechar','close'));return;
 }
 const url=new URL(payment.url);
 if(url.protocol!=='https:'||url.username||url.password||!/(^|\.)mercadopago\.(com|com\.br)$/.test(url.hostname))throw Error('Link de pagamento inválido.');
 await v8.checkoutEvent(ids,payment.id,items);
 location.assign(url.href);
}
let libraryVersion=0,ownedKey=null,checkingAccess=false;
const ownershipKey=ids=>[...ids].sort().join(',');
async function checkAccess(){
 if(checkingAccess||page!=='library'||!me||document.hidden||ownedKey===null)return;
 const version=libraryVersion,account=me.id;
 checkingAccess=true;
 try{
  const {owned}=await request('library?ownership=1');
  if(version!==libraryVersion||page!=='library'||me?.id!==account)return;
  if(ownershipKey(owned)!==ownedKey){
   toast('O acesso aos seus materiais mudou. Confira seus pedidos.');
   await loadLibrary();
  }
 }catch{/* The next check will retry. Downloads always require server authorization. */}
 finally{checkingAccess=false}
}
document.addEventListener('visibilitychange',checkAccess);
window.addEventListener('pageshow',checkAccess);
window.addEventListener('focus',checkAccess);
setInterval(checkAccess,20000);
async function loadLibrary(){
 const version=++libraryVersion;
 ownedKey=null;
 const root=$('library-content'),account=me?.id;
 root.setAttribute('aria-busy','true');
 root.innerHTML='<p class="library-empty" role="status">Carregando sua biblioteca…</p>';
 try{
  const data=await request('library');
  if(version!==libraryVersion||page!=='library'||me?.id!==account)return;
  ownedKey=ownershipKey(data.products.map(p=>p.id));
  library.render(data);
  const ownedProducts=new Set(data.products.map(p=>p.id)),orgs=new Set(data.products.map(p=>p.org));
  const suggestions=products.filter(p=>!ownedProducts.has(p.id)&&orgs.has(p.org)).slice(0,3);
  if(suggestions.length)$('library-materials')?.insertAdjacentHTML('beforeend','<section class="panel"><h3>Mais materiais para seu concurso</h3><div class="study-tools">'+suggestions.map(p=>'<a class="btn outline small" href="'+esc(marketingPath(p))+'">'+esc(p.name)+' · '+cash(p.price_cents)+'</a>').join('')+'</div></section>');
  if(data.orders.some(order=>order.payment_status==='approved'&&order.payment_mode===config.mode&&order.order_items.some(item=>cart.includes(item.product_id)))){
   const owned=new Set(data.products.map(product=>product.id));
   cart=cart.filter(id=>!owned.has(id));
   key=null;
   safeCart();
  }
 }catch(error){
  if(version===libraryVersion&&page==='library'&&me?.id===account)root.innerHTML=empty('Falha ao carregar',error.message,btn('Tentar novamente','library'));
 }finally{if(version===libraryVersion)root.removeAttribute('aria-busy')}
}
function table(h,rows){return `<div class="table-scroll" tabindex="0" role="region" aria-label="Registros"><table class="data-table record-table"><thead><tr>${h.map(x=>`<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((x,i)=>`<td data-label="${esc(h[i])}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
let adminPending=null;
function adminSkeleton(){return '<div class="v93-skeleton" role="status" aria-label="Carregando painel"><div class="v93-sk-grid">'+Array.from({length:4},()=>'<div class="panel"><i></i><b></b><i></i></div>').join('')+'</div><div class="panel v93-sk-body"><i></i>'+Array.from({length:4},()=>'<b></b>').join('')+'</div><span class="sr-only">Carregando informações do painel…</span></div>'}
async function loadAdmin(){
 if(adminPending)return adminPending;
 if(page!=='admin'||!me?.admin)return;
 const root=$('admin-content'),account=me.id;
 if(!admin)root.innerHTML=adminModule?adminModule.shell(tab,adminSkeleton(),config,me.email):adminSkeleton();
 root.setAttribute('aria-busy','true');
 adminPending=(async()=>{
  try{
   const [module,data]=await Promise.all([ensureAdmin(),request('admin/dashboard')]);
   if(page!=='admin'||!me?.admin||me.id!==account)return;
   admin=data;renderAdmin();
  }catch(e){
   if(page==='admin'&&me?.id===account){
    if(!admin){const fallback=empty('Falha ao carregar',e.message,btn('Tentar novamente','refresh-admin'));root.innerHTML=adminModule?adminModule.shell(tab,fallback,config,me?.email):fallback;}
    else toast('Não foi possível atualizar o painel: '+e.message);
   }
   throw e;
  }finally{root.removeAttribute('aria-busy');adminPending=null}
 })();
 return adminPending;
}
function renderAdmin(){const d=admin;let html=tab==='overview'?adminModule.overview(d,config):adminModule.extra(tab,d);if(tab==='products')html=v9.cards(d.products);
if(tab==='orders')html+=`<div class="panel"><div class="row spread"><h3>Pedidos</h3>${btn('Exportar CSV','export')}</div><label class="search">⌕ <input id="order-search" placeholder="E-mail, produto, ID ou pagamento"></label><div id="admin-orders"></div></div><div class="panel"><h3>Localizar pedido pelo ID do Mercado Pago</h3><p class="sub">O servidor confere valor, recebedor, referência e ambiente.</p><form data-form="payment-lookup"><div class="form-grid">${field('ID do pedido no Mercado Pago','payment','text','','required autocapitalize="characters" autocomplete="off" placeholder="ORD…"')}<button class="btn dark" type="submit">Consultar</button></div><div class="error-message"></div></form></div>`;
if(tab==='grants')html+=`<div class="panel"><div class="row spread"><h3>Liberação direta por e-mail</h3>${btn('Nova liberação','direct','','primary')}</div><p class="sub">Use um cliente cadastrado. Para definir prazo, abra Clientes. A liberação não altera o pagamento.</p>${table(['Cliente','Produto','Ambiente','Acesso','Data'],d.grants.map(g=>[adminModule.historyName(g,d.customers.find(c=>c.id===g.customer_id)?.email||g.customer_id),esc(d.products.find(p=>p.id===g.product_id)?.name||g.product_id),esc(g.payment_mode),!g.active?'Revogado':!g.expires_at?'Ativo':Date.parse(g.expires_at)<=Date.now()?'Expirado':'Até '+date(g.expires_at),date(g.updated_at)]))}</div><div class="panel"><h3>Clientes recentes</h3>${table(['E-mail','ID','Cadastro'],d.customers.map(c=>[adminModule.historyName(c,c.email),`<small>${esc(c.id)}</small>`,date(c.created_at)]))}</div>`;
if(tab==='analytics')html+=v8.dashboardHtml();
if(tab==='audit')html+=adminModule.deletionPanel(d)+`<div class="panel"><h3>Notificações recebidas</h3>${table(['Data','Pagamento','Resultado'],d.webhooks.map(l=>[date(l.created_at),esc(l.payment_id),esc(l.outcome)]))}</div><div class="panel"><h3>Histórico de ações administrativas</h3>${table(['Data','Responsável','Ação','Pedido / cliente','Motivo'],d.audit.map(a=>[date(a.created_at),adminModule.historyName(d.customers.find(c=>c.id===a.actor)||{},d.customers.find(c=>c.id===a.actor)?.email||a.actor),esc(adminModule.actionLabel(a.action)),`${a.deleted_customer?adminModule.historyName(a):''}<small>${esc(a.order_id||a.customer_id||'')}</small>`,esc(a.reason)]))}</div>`;
if(d.support?.stale||d.support?.late||d.support?.unavailable){
 const note=d.support.unavailable?'Não foi possível verificar o encaminhamento.':(d.support.stale?'A consulta dos e-mails está atrasada. ':'')+(d.support.late?'Mensagens sem entrega confirmada há 10 minutos ou com falha definitiva — '+Number(d.support.late)+'.':'');
 html='<div class="panel" role="alert"><strong>Atendimento · Verifique a Resend</strong><p>'+esc(note)+'</p><a href="https://resend.com/emails" target="_blank" rel="noopener noreferrer">Conferir recebimentos e entregas</a></div>'+html;
}
$('admin-content').innerHTML=adminModule.shell(tab,html,config,me?.email);if(tab==='orders')renderOrders();if(tab==='products')v9?.filter();void v9.load(tab)}
function renderOrders(){const q=($('order-search')?.value||'').toLowerCase(),rows=admin.orders.filter(o=>JSON.stringify(o).toLowerCase().includes(q));$('admin-orders').innerHTML=rows.length?table(['Cliente / pedido','Materiais','Valor / ambiente','Pagamento','Acesso','Ações'],rows.map(o=>[adminModule.historyName(o,o.customers?.email)+'<small>'+esc(o.id)+'</small><small>'+date(o.created_at)+'</small>',esc(o.order_items.map(i=>i.title).join(' + ')),cash(o.total_cents)+'<small>'+esc(o.payment_mode)+'</small>',state(o.payment_status)+'<small>'+esc((o.payments||[]).map(p=>p.id).join(', '))+'</small>',esc(override(o.access_override)),o.payment_mode===config.mode?btn('Origem do pedido','order-origin',o.id)+' '+btn('Conciliar','admin-reconcile',o.id)+(o.deleted_customer||adminModule.isDeletedAddress(o.customers?.email)?'':' '+btn('Gerenciar acesso','access',o.id)):'Outro ambiente'])):empty('Nenhum pedido','Os pedidos aparecerão aqui.')}
function edit(id){const p=admin.products.find(x=>x.id===id)||{};modal(`<h2>${id?'Editar produto':'Novo produto'}</h2><form data-form="product" data-id="${esc(id)}"><div class="form-grid">${field('Título','name','text',p.name,'required maxlength="160"')}${field('Concurso','org','text',p.org,'required maxlength="80"')}${select('Tipo','kind',Object.entries(kinds),p.kind)}${field('Preço (R$)','price','number',p.price_cents?p.price_cents/100:'19.90','required min="1" max="10000" step="0.01"')}${field('Cargo (opcional)','exam_role','text',p.exam_role,'maxlength="120"')}${field('Banca (opcional)','exam_board','text',p.exam_board,'maxlength="100"')}${select('Fase do edital','exam_stage',[['unspecified','Não definida'],['pre','Pré-edital'],['post','Pós-edital']],p.exam_stage||'unspecified')}${field('Quantidade de questões','question_count','number',p.question_count??'','min="1" max="10000" step="1"')}<label class="field wide">O que está incluso (um item por linha)<textarea name="includes_text" maxlength="2000">${esc(p.includes_text)}</textarea></label><label class="field wide">Descrição<textarea name="description" required maxlength="5000">${esc(p.description)}</textarea></label><label class="wide"><input type="checkbox" name="active" ${p.active?'checked':''} ${!id||!p.materials?.length?'disabled':''}> Manter publicado na vitrine</label><button class="btn primary wide" type="submit">${id?'Salvar alterações':'Salvar rascunho e anexar PDF'}</button></div><div class="error-message"></div></form>`)}
function access(id){const o=admin.orders.find(x=>x.id===id);if(!o||o.deleted_customer||adminModule.isDeletedAddress(o.customers?.email))return;modal(`<h2>Gerenciar acesso do pedido</h2><p>${esc(o.customers?.email)} · ${cash(o.total_cents)} · ${state(o.payment_status)}</p><p class="notice">Liberar manualmente não confirma pagamento. Bloquear afeta apenas este pedido; outra compra ou concessão válida permanece ativa.</p><form data-form="access" data-id="${esc(id)}"><div class="form-grid">${select('Acesso','override',[['default','Restaurar regra automática'],['grant','Liberar manualmente'],['block','Bloquear acesso deste pedido']],o.access_override)}<label class="field wide">Motivo<textarea name="reason" required minlength="8" maxlength="1000"></textarea></label><button class="btn primary wide" type="submit">Confirmar alteração</button></div><div class="error-message"></div></form>`)}
function direct(){modal(`<h2>Liberação direta</h2><p class="notice">Concessão independente do pagamento. Informe o motivo e selecione o ambiente de operação correto.</p><form data-form="direct"><div class="form-grid">${field('E-mail do cliente','email','email','','required')}${select('Produto','product',admin.products.map(p=>[p.id,p.name]))}${select('Ação','active',[['true','Liberar'],['false','Revogar liberação']])}<label class="field wide">Motivo<textarea name="reason" required minlength="8" maxlength="1000"></textarea></label><button class="btn primary wide" type="submit">Confirmar</button></div><div class="error-message"></div></form>`)}
function exportCSV(){const rows=[['pedido','cliente','materiais','valor_centavos','status','acesso','ambiente','data'],...admin.orders.map(o=>[o.id,o.deleted_customer?o.deleted_customer.email+' (Usuário excluído)':adminModule.isDeletedAddress(o.customers?.email)?'Usuário excluído':o.customers?.email,o.order_items.map(x=>x.title).join(' + '),o.total_cents,o.payment_status,o.access_override,o.payment_mode,o.created_at])];const csv=rows.map(r=>r.map(v=>{let s=String(v??'');if(/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(';')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='pedidos-edital-de-bolso.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function act(a,id){if(v9&&await v9.act(a,id))return;if(await v8.act(a,id))return;switch(a){case'close':close();break;case'retry-admin':location.reload();break;case'admin-recover':auth('recover','admin');break;case'new-material':if(!admin)throw Error('Aguarde o carregamento do painel.');tab='products';renderAdmin();edit('');break;case'cookie-accept':await v8.choose(true,true);break;case'cookie-dismiss':await v8.choose(false,false);break;case'cookie-settings':cookieSettings();break;case'cookie-clear':{try{localStorage.removeItem('edb_cart');sessionStorage.removeItem('edb_key')}catch{}cart=[];key=null;safeCart();if(page==='cart')renderCart();await v8.choose(false,false);close();toast('Carrinho e referência local removidos. Nenhum cookie opcional está ativo.');break}case'catalog':await go('store');$('catalog').scrollIntoView({behavior:'smooth'});break;case'sample':case'download-sample':location.assign('/amostra-gratis.html');break;case'filter':category=id;renderCatalog();break;case'org-option':chooseContest(id);break;case'clear-filters':category='Todos';$('search').value='';$('org-filter').value='';renderCatalog();break;case'purchase-auth':auth();break;case'copy-marketing-link':case'copy-product-link':{
 const p=products.find(item=>item.id===id)||admin?.products.find(item=>item.id===id);
 if(!p)throw Error('Material não encontrado.');
 const link=new URL((a==='copy-marketing-link'?marketingPath:productPath)(p),location.origin).href;
 try{
  await navigator.clipboard.writeText(link);
  toast('Link do material copiado.');
 }catch{
  modal('<h2>Link do material</h2><label class="field">Endereço público<input id="material-copy-link" readonly value="'+esc(link)+'"></label>');
  $('material-copy-link').select();
  toast('Selecione e copie o link.');
 }
 break;
}case'product':showProduct(id);break;case'add':await changeCart(id,true);break;case'remove':await changeCart(id,false);break;case'checkout':await checkout();break;case'auth':auth(id);break;case'account':if(v8.pixelLoaded()){location.assign('/?view=account');break}if(!me)auth();else modal(`<h2>Minha conta</h2><p>${esc(me.email)}</p><div class="row">${btn('Meus materiais','library')}${me.admin?btn('Administração','refresh-admin'):''}${btn('Sair','logout')}</div>`);break;case'logout':{const wasAdmin=location.pathname==='/admin';if(refreshPromise)await refreshPromise.catch(()=>{});await request('logout',{},false);me=null;admin=null;library.reset();close();$('admin-content').replaceChildren();renderUser();if(wasAdmin){tab='overview';adminEntry()}else await go('store');toast('Sessão encerrada.');break}case'library':await go('library');break;case'resume':{const d=await request('resume-checkout',{order:id});const u=new URL(d.url);if(u.protocol!=='https:'||u.username||u.password||!/(^|\.)mercadopago\.(com|com\.br)$/.test(u.hostname))throw Error('Link de pagamento inválido.');location.assign(u.href);break}case'reconcile':await request('reconcile',{order:id});toast('Pedido consultado.');await loadLibrary();break;case'refresh-admin':await go('admin');break;case'tab':tab=id;if(!admin){await loadAdmin();break}renderAdmin();if(matchMedia('(max-width: 900px)').matches){scrollTo(0,0);document.querySelector('.v9-head h1')?.setAttribute('tabindex','-1');document.querySelector('.v9-head h1')?.focus({preventScroll:true})}break;case'order-origin':{
 if(!me?.admin||page!=='admin'||tab!=='orders')break;
 const account=me.id;
 const {origin}=await request('admin/order-origin',{order:id});
 if(!me?.admin||me.id!==account||page!=='admin'||tab!=='orders')break;
 modal(`<h2>Origem do pedido</h2><p style="overflow-wrap:anywhere">${esc(id)}</p>${origin?
 '<p>IP na criação do pedido</p><strong style="overflow-wrap:anywhere">'+esc(origin.ip)+'</strong><p>'+esc(new Date(origin.recorded_at).toISOString())+' (UTC)</p><p class="sub">A consulta foi registrada na auditoria. O IP pode pertencer a uma rede compartilhada ou a um intermediário e não comprova quem pagou.</p>':
 '<p>IP indisponível. O registro pode ter expirado ou não ter sido coletado na criação do pedido.</p>'}`);
 const panel=$('dialog-content').firstElementChild;
 $('dialog').addEventListener('close',()=>panel?.remove(),{once:true});
 break;
}case'admin-reconcile':{const r=await request('admin/reconcile',{order:id});toast(r.checked?'Mercado Pago · '+(labels[r.status]||r.status):'Pedido sem identificação do Mercado Pago.');await loadAdmin();break}case'edit':edit(id);break;case'access':access(id);break;case'direct':direct();break;case'upload':uploadForm(id);break;case'export':exportCSV();break;case'edb-help':modal(`<div class="edb-help"><h2>Central de ajuda</h2>
<details open><summary>Como acessar meus PDFs?</summary><p>Abra Minha biblioteca e informe o e-mail usado na compra. Procure o link de uso único na caixa de entrada e no spam. Nunca compartilhe o link.</p><button data-page="library" class="btn outline small">Minha biblioteca</button></details>
<details><summary>Onde uso o cupom?</summary><p>Em Finalizar compra, digite o código, toque em Aplicar e confira o total. Se alterar os materiais, aplique o código novamente.</p></details>
<details><summary>Paguei e o material não apareceu</summary><p>A aprovação pode demorar. Abra Pedidos e consulte o pagamento antes de comprar novamente. Se precisar de ajuda, informe o número do pedido ao suporte.</p></details>
<details><summary>Como instalar no celular?</summary><p>No Safari do iPhone, toque em Compartilhar e em Adicionar à Tela de Início. No Chrome do Android, abra o menu e procure Instalar aplicativo ou Adicionar à tela inicial. O acesso à biblioteca requer internet.</p></details>
<details><summary>Como pedir reembolso?</summary><p>Veja a <a href="/politica.html#reembolso">política de reembolso</a> e fale com o atendimento pelo e-mail da compra.</p></details>
<p class="sub">Atendimento</p><a class="support-link" href="mailto:contato@editaldebolso.lbthub.com">contato@editaldebolso.lbthub.com</a></div>`);break;case'info':{let s=config.seller||{},url='';try{const u=new URL(s.policy);if(u.protocol==='https:')url=u.href}catch{}modal(`<h2>Privacidade e atendimento</h2><p>Os dados de cadastro e pedidos são usados para acesso, entrega e atendimento. O Mercado Pago processa os pagamentos.</p><p class="notice">${s.email?'Atendimento: '+esc(s.email):'Canal oficial ainda não configurado. Vendas desativadas.'}</p>${url?`<a class="btn outline" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Políticas comerciais e de privacidade</a>`:''}`);break}}}
function uploadForm(id,replaces=''){modal(`<h2>${replaces?'Substituir versão do PDF':'Anexar PDF privado'}</h2><p class="sub">Até 50 MB. Envie apenas PDFs verificados por você. As versões anteriores permanecem no armazenamento privado.</p><form data-form="upload" data-id="${esc(id)}"><div class="form-grid"><input type="hidden" name="replaces" value="${esc(replaces)}"><label class="field wide">PDF<input name="file" type="file" accept="application/pdf,.pdf" required></label><button class="btn primary wide" type="submit">Enviar PDF</button></div><div class="error-message" role="alert"></div></form>`)}
async function submit(f){const form=new FormData(f),d=Object.fromEntries(form),kind=f.dataset.form,id=f.dataset.id,next=f.dataset.next;if(kind==='admin-mfa-enroll'){
  const enrollment=await request('security/mfa-enroll',{setup_code:d.setup_code});
  if(page==='admin-entry'&&me?.admin)$('admin-login-content').innerHTML=adminModule.adminMFA({},enrollment);
  return;
 }
 if(kind==='admin-mfa-verify'){
  await request('security/mfa-verify',{factor_id:d.factor_id,code:d.code});
  me=await request('me');
  renderUser();
  await go('admin');
  return;
 }
 if(v9&&await v9.submit(kind,d,id))return;if(await v8.submit(kind,id,d,form))return;switch(kind){case'admin-login':await request('login',{...d,adminOnly:true});me=await request('me');renderUser();await go('admin');break;case'purchase-pay':await purchase.pay(d.email);break;
case'purchase-access-verify':await request('purchase-access/verify',d.code?{code:d.code,order:d.order,library_key:d.library_key}:{token_hash:d.token_hash});me=await request('me');renderUser();history.replaceState({},'','/');$('purchase-content').replaceChildren();await go('library');break;
case'purchase-access-resend':{const feedback=f.querySelector('.receipt-feedback');feedback.textContent='';const result=await request('purchase-access/resend',{order:d.order,email:d.email});feedback.textContent=result.message;break}
case'library-link':{
 const result=await request('library/link',{email:d.email});
 modal(`<h2>Confira seu e-mail</h2><p role="status">${esc(result.message)}</p>${btn('Tentar outro e-mail','auth')}`);
 break;
}case'recover':{const r=await request('recover',d);modal(`<h2>Recuperação de senha</h2><p>${esc(r.message)}</p>`);break}case'reset':await request('reset',{password:d.password,token_hash:new URLSearchParams(location.search).get('token_hash')});history.replaceState({},'','/admin');close();await go('admin');toast('Senha alterada.');break;case'product':{const saved=await request('admin/product',{id:id||undefined,name:d.name,org:d.org,kind:d.kind,description:d.description,exam_role:d.exam_role,exam_board:d.exam_board,exam_stage:d.exam_stage,question_count:d.question_count?Number(d.question_count):null,includes_text:d.includes_text,price_cents:Math.round(Number(d.price)*100),active:d.active==='on'});close();await Promise.all([refreshCatalog(),loadAdmin()]);toast('Produto salvo.');if(!id&&saved?.id)await act('upload',saved.id);break}case'upload':{const file=form.get('file');if(!file||!file.size||file.size>52428800||!file.name.toLowerCase().endsWith('.pdf'))throw Error('Selecione um PDF de até 50 MB.');if(new TextDecoder().decode(await file.slice(0,5).arrayBuffer())!=='%PDF-')throw Error('Arquivo PDF inválido.');const signed=await request('admin/upload-url',{product:id,name:file.name,size:file.size});const u=new URL(signed.url);if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co'))throw Error('Link de upload inválido.');const r=await fetch(u.href,{method:'PUT',headers:{'Content-Type':'application/pdf','x-upsert':'false'},body:file});if(!r.ok)throw Error('Falha no upload. Tente novamente.');await request('admin/upload-finish',{product:id,name:file.name,path:signed.path,replaces:d.replaces||undefined});close();await loadAdmin();toast('PDF anexado. Você já pode publicar o material ou anexar outro arquivo.');break}case'access':await request('admin/order-access',{order:id,override:d.override,reason:d.reason});close();await loadAdmin();toast('Acesso atualizado.');break;case'direct':await request('admin/direct-grant',{email:d.email,product:d.product,active:d.active==='true',reason:d.reason});close();await loadAdmin();toast('Acesso atualizado.');break;case'payment-lookup':{const r=await request('admin/payment-lookup',d);await loadAdmin();toast(r.ignored?'Pedido não vinculado à loja.':'Pagamento conciliado.');break}}}
document.addEventListener('click',e=>{const f=e.target.closest('[data-v93-state]');if(f){v9?.filter(f.dataset.v93State);return}const b=e.target.closest('[data-mobile-menu]');if(!b)return;const shell=b.closest('.v9-shell');if(!shell)return;const open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(open));shell.classList.toggle('v92-menu-open',open)});document.addEventListener('keydown',e=>{if(e.key==='Escape'){const b=document.querySelector('[data-mobile-menu][aria-expanded="true"]');if(b){b.setAttribute('aria-expanded','false');b.closest('.v9-shell').classList.remove('v92-menu-open');b.focus()}}});document.addEventListener('click',async e=>{const t=e.target.closest('[data-act],[data-page]');if(!t||t.disabled||busy)return;busy=true;t.disabled=true;try{if(t.dataset.page)await go(t.dataset.page);else await act(t.dataset.act,t.dataset.id||'')}catch(e){toast(e.message)}finally{t.disabled=false;busy=false}});document.addEventListener('submit',async e=>{const f=e.target;if(!f.matches('form[data-form]'))return;e.preventDefault();if(busy)return;busy=true;const b=f.querySelector('[type=submit]'),m=f.querySelector('.error-message');b.disabled=true;if(m)m.textContent='';try{await submit(f)}catch(e){if(m)m.textContent=e.message;toast(e.message)}finally{b.disabled=false;busy=false}});document.addEventListener('input',e=>{if(e.target.id==='search')renderCatalog();if(e.target.id==='org-filter-search')renderContests();if(e.target.id==='order-search')renderOrders();if(e.target.id==='v9-product-search')v9?.filter()});document.addEventListener('change',e=>{if(e.target.id==='v9-product-status')v9?.filter();if(e.target.matches('[data-v9-publish-select]'))v9?.selectPublication(e.target);if(e.target.id==='v93-publish-all')v9?.selectAllPublication(e.target.checked)});const orgPicker=$('org-filter-picker');
orgPicker.addEventListener('toggle',()=>{if(orgPicker.open)$('org-filter-search').focus()});
orgPicker.addEventListener('keydown',event=>{if(event.key==='Escape'&&orgPicker.open){orgPicker.open=false;orgPicker.querySelector('summary').focus()}});
document.addEventListener('click',event=>{if(orgPicker.open&&!orgPicker.contains(event.target))orgPicker.open=false});
const v8=createUI({request,modal,close,toast,view,getConfig:()=>config,getAdmin:()=>admin,getProducts:()=>products,reloadAdmin:loadAdmin});
let v9=null,adminModule=null,adminModulePending=null;
function ensureAdmin(){
 if(adminModule)return Promise.resolve(adminModule);
 adminModulePending??=import('./admin-v9.mjs?v=12.7').then(module=>{
  v9=module.createAdmin({request,modal,close,toast,getAdmin:()=>admin,reloadAdmin:loadAdmin,refreshCatalog,go,upload:uploadForm});
  adminModule=module;return module;
 }).finally(()=>{adminModulePending=null});
 return adminModulePending;
}
const purchase=createPurchase({
 root:$('purchase-content'),request,view,getConfig:()=>config,getAccount:()=>me,redirect:openPayment,

 track:(name,item)=>item&&v8.event(name,item.id,item),context:v8.context
});
const library=createLibrary({
 root:$('library-content'),request,getConfig:()=>config,notify:toast,statusBadge:state,accessLabel:override,refresh:checkAccess
});
init().catch(e=>{$('products').innerHTML=empty('Catálogo indisponível','Atualize a página para tentar novamente.');toast(e.message)});

function cookieSettings(){v8.settings()}
async function refreshCatalog(){
 catalogRequest??=request('catalog').then(items=>{products=items;catalogReady=true;safeCart();renderCatalog()}).finally(()=>{catalogRequest=null});
 return catalogRequest;
}
