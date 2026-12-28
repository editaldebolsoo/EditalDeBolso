import {imagePreview} from './image-preview.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const cash=cents=>currency.format(cents/100);
function purchaseCover(item,primary=false){
 if(!item.cover_url)return '';
 return `<img class="purchase-cover" src="${esc(imagePreview(item.cover_url,480))}" alt="" width="48" height="60" decoding="async" ${primary?'fetchpriority="high"':'loading="lazy"'}>`;
}
const field=(label,name,type,value,attributes)=>`<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attributes}></label>`;
const availableAddons=(product,owned)=>product.bumps.filter(item=>!owned.has(item.id));
function itemsFor(product,paymentsEnabled,owned,selected){
 const addons=paymentsEnabled&&!owned.has(product.id)?availableAddons(product,owned).filter(item=>selected.has(item.id)):[];
 return [product,...addons];
}
function orderSummary(product,items){
 return {
  rows:items.map((item,index)=>`<li><span class="purchase-summary-item">${index?'':purchaseCover(item)}<span>${esc(index?item.name:product.landing?.commercial_title||product.name)}</span></span><strong>${cash(item.price_cents)}</strong></li>`).join(''),
  total:cash(items.reduce((sum,item)=>sum+item.price_cents,0))
 };
}

export function purchaseMarkup(product,{
 backUrl='/',paymentsEnabled=false,guestCheckout=false,mode,account=null,owned=new Set(),selected=new Set(),authMode='signup',authEmail='',confirmation='',booting=false
}={}){
 const title=product.landing?.commercial_title||product.name;
  const canPay=paymentsEnabled&&!owned.has(product.id);
  const options=availableAddons(product,owned);
  const guest=guestCheckout&&!account&&authMode!=='login';
  const registering=!guestCheckout&&authMode==='signup';
  const passwordAttrs=registering
   ?'required autocomplete="new-password" minlength="8" maxlength="128"'
   :'required autocomplete="current-password" maxlength="128"';
  const accountDetails=`<section class="purchase-card">
    <h2>Seus dados</h2>
    ${account?`
      <p class="purchase-account">${esc(account.email)}</p>
      <p class="sub">Os materiais ficam na biblioteca desta conta.</p>` : guest?`
      ${field('E-mail para receber o acesso','email','email',authEmail,'form="purchase-pay" required autocomplete="email" maxlength="254" aria-describedby="purchase-email-note"')}
      <p id="purchase-email-note" class="purchase-email-note">Após a confirmação do pagamento, enviamos o <strong>link de acesso</strong> para este e-mail.</p>
      <div class="purchase-guest-actions">
        <button type="button" data-act="purchase-auth" class="btn outline small purchase-guest-login">Já tenho conta <span aria-hidden="true">→</span></button>
      </div>`:`
      <p class="sub">Use seu e-mail para acessar os materiais após o pagamento.</p>
      ${confirmation?`<p class="notice" role="status">${esc(confirmation)}</p>`:''}
      <form method="post" data-form="purchase-account" class="purchase-account-form">
        ${field('E-mail','email','email',authEmail,'required autocomplete="username" maxlength="254"')}
        ${field('Senha','password','password','',passwordAttrs)}
        <button class="btn dark" type="submit">${registering?'Criar conta':'Entrar'}</button>
        <p class="error-message" role="alert"></p>
      </form>
      <div class="purchase-account-actions">
        <button type="button" data-act="purchase-auth" class="purchase-text-button">${guestCheckout?'Continuar só com e-mail':registering?'Já tenho conta':'Criar uma conta'}</button>
        ${registering?'':'<button type="button" data-act="auth" data-id="recover" class="purchase-text-button">Esqueci minha senha</button>'}
      </div>`}
  </section>`;
  const summary=orderSummary(product,itemsFor(product,paymentsEnabled,owned,selected));
  return `
    <a class="purchase-back" href="${esc(backUrl)}">← Voltar ao material</a>
    <h1>Finalizar compra</h1>
    <div class="purchase-lead">${purchaseCover(product,true)}<p>${esc(title)}</p></div>
    ${paymentsEnabled?'':'<p class="notice">Pagamento indisponível no momento.</p>'}
    ${canPay&&mode==='test'?'<p class="notice"><strong>Pagamento de teste.</strong> Faça a compra em uma janela anônima, sem entrar no Mercado Pago, e use um cartão de teste. Para simular uma aprovação, preencha o nome do titular com <strong>APRO</strong>.</p>':''}
    ${owned.has(product.id)?'<div class="notice">Este material já está na sua biblioteca. <button class="purchase-text-button" type="button" data-page="library">Abrir biblioteca</button></div>':''}
    <div class="purchase-layout" ${booting?'inert aria-busy="true"':''}>
      <div class="purchase-details">
        ${canPay?accountDetails:''}
        ${canPay&&options.length?`<fieldset class="purchase-card purchase-addons"><legend>Complemente seus estudos</legend><p class="sub">Selecione os materiais que quer incluir na compra.</p>${options.map(item=>`
          <label class="purchase-addon">
            <input type="checkbox" data-purchase-addon value="${esc(item.id)}" ${selected.has(item.id)?'checked':''}>
            <span class="purchase-addon-material">${purchaseCover(item)}<span class="purchase-addon-copy"><strong>${esc(item.name)}</strong><small>${esc(item.description)}</small></span></span>
            <span class="purchase-addon-price">+ ${cash(item.price_cents)}</span>
          </label>`).join('')}</fieldset>`:''}
      </div>
      <section class="purchase-card purchase-summary" aria-labelledby="purchase-summary-title">
        <h2 id="purchase-summary-title">Resumo do pedido</h2>
        <ul data-purchase-items>${summary.rows}</ul>
        <div class="purchase-total"><span>Total</span> <strong data-purchase-total aria-live="polite" aria-atomic="true">${summary.total}</strong></div>
        ${canPay?`
          <form method="post" id="purchase-pay" data-form="purchase-pay">
            <button class="btn primary" type="submit" ${account||guest?'':'disabled'}>Ir para o Mercado Pago</button>
            <p class="error-message" role="alert"></p>
          </form>
          <p class="sub">${account||guest?'Escolha o meio de pagamento no Mercado Pago.':'Entre na sua conta para continuar ao pagamento.'}</p>`:''}
        <p class="sub"><a href="/politica.html" target="_blank" rel="noopener">Política de compra e reembolso</a></p>
      </section>
    </div>`;
}

export function createPurchase({root,request,view,getConfig,getAccount,login,redirect,track,context}){
 let product=null,backUrl='/',selected=new Set(),owned=new Set(),authMode='signup',authEmail='',confirmation='';
 const storageKey='edb_purchase';

 function readDraft(){
  try{return JSON.parse(sessionStorage.getItem(storageKey))||{}}catch{return {}}
 }

 function saveDraft(draft){
  try{sessionStorage.setItem(storageKey,JSON.stringify(draft))}catch{}
 }

 function availableBumps(){return availableAddons(product,owned)}

 function chosen(){return itemsFor(product,getConfig().paymentsEnabled,owned,selected)}

 function updateSummary(){
  const summary=orderSummary(product,chosen());
  root.querySelector('[data-purchase-items]').innerHTML=summary.rows;
  root.querySelector('[data-purchase-total]').textContent=summary.total;
 }

 function render(){
  const {paymentsEnabled,guestCheckout,mode}=getConfig();
  root.innerHTML=purchaseMarkup(product,{
   backUrl,paymentsEnabled,guestCheckout,mode,account:getAccount(),owned,selected,authMode,authEmail,confirmation
  });
 }

 async function refreshAccount(){
  const account=getAccount();
  owned=new Set(account?.owned||[]);
  if(product)render();
 }

 async function show(id,url,initialProduct){
  view('purchase');
  if(!initialProduct)root.innerHTML='<p role="status">Carregando pedido…</p>';
  const landing=new URL(url);
  landing.searchParams.delete('view');
  backUrl=landing.pathname+landing.search;
  product=initialProduct||await request('product?id='+encodeURIComponent(id)+'&offer=1',undefined,false);
  document.title='Finalizar compra | Edital de Bolso';
  const draft=readDraft();
  selected=new Set(draft.product===id&&Array.isArray(draft.items)?draft.items.filter(item=>product.bumps.some(option=>option.id===item)):[]);
  const initialLayout=initialProduct&&root.querySelector('.purchase-layout[inert]');
  const {paymentsEnabled,guestCheckout,mode}=getConfig();
  if(initialLayout&&!selected.size&&!getAccount()&&authMode==='signup'&&
     initialProduct.paymentsEnabled===paymentsEnabled&&initialProduct.guestCheckout===guestCheckout&&initialProduct.mode===mode){
   initialLayout.removeAttribute('inert');
   initialLayout.removeAttribute('aria-busy');
  }else await refreshAccount();
  return product;
 }

 root.addEventListener('change',event=>{
  const input=event.target;
  if(!input.matches('[data-purchase-addon]'))return;
  if(input.checked){selected.add(input.value);void track('AddToCart',product.bumps.find(item=>item.id===input.value))}
  else selected.delete(input.value);
  const draft=readDraft();
  saveDraft({...draft,product:product.id,items:[...selected]});
  updateSummary();
 });

 function changeAuthMode(){
  authEmail=root.querySelector('input[name="email"]')?.value||authEmail;
  authMode=authMode==='login'?'signup':'login';
  confirmation='';
  render();
  root.querySelector('input[name="email"]')?.focus();
 }

 async function authenticate(details){
  authEmail=details.email;
  if(authMode==='signup'&&!getConfig().guestCheckout){
   await request('signup',details);
   authMode='login';
   confirmation='Confirme o cadastro pelo link no seu e-mail. Depois, volte para esta página e entre para continuar.';
   render();
   root.querySelector('input[name="password"]')?.focus();
   return;
  }
  await login(details);
  await refreshAccount();
  root.querySelector('[data-form="purchase-pay"] button')?.focus();
 }

 async function pay(address){
  const account=getAccount();
  const guest=!account&&getConfig().guestCheckout;
  if(!account&&!guest)throw Error('Entre na sua conta para continuar.');
  const guestEmail=guest?String(address||'').trim().toLowerCase():null;
  if(guest&&!guestEmail)throw Error('Informe o e-mail para receber o material.');
  const items=chosen(),products=items.map(item=>item.id);
  const offeredProducts=availableBumps().map(item=>item.id);
  const total=items.reduce((sum,item)=>sum+item.price_cents,0);
  const signature=JSON.stringify([account?.id||'guest',total,products,offeredProducts]);
  const draft=readDraft();
  const key=draft.signature===signature&&draft.key?draft.key:crypto.randomUUID();
  saveDraft({product:product.id,items:[...selected],signature,key});
  const options=[...root.querySelectorAll('[data-purchase-addon]')];
  options.forEach(input=>{input.disabled=true});
  try{
   const payment=await request('checkout',{products,primary:product.id,offered_products:offeredProducts,expected_total_cents:total,key,...(guest?{guest_email:guestEmail}:{}),...context()});
   await redirect(products,payment,items);
  }catch(error){
   if(error.status===401&&!getAccount())await refreshAccount();
   throw error;
  }finally{
   options.forEach(input=>{input.disabled=false});
  }
 }

 return {show,refreshAccount,changeAuthMode,authenticate,pay};
}
