export function createPurchase({root,request,view,getConfig,getAccount,login,redirect,track,context,esc,cash,field}){
 let product=null,backUrl='/',selected=new Set(),owned=new Set(),authMode='signup',authEmail='',confirmation='';
 const storageKey='edb_purchase';

 function readDraft(){
  try{return JSON.parse(sessionStorage.getItem(storageKey))||{}}catch{return {}}
 }

 function saveDraft(draft){
  try{sessionStorage.setItem(storageKey,JSON.stringify(draft))}catch{}
 }

 function availableBumps(){return product.bumps.filter(item=>!owned.has(item.id))}

 function chosen(){
  const addons=getConfig().paymentsEnabled&&!owned.has(product.id)?availableBumps().filter(item=>selected.has(item.id)):[];
  return [product,...addons];
 }

 function updateSummary(){
  const items=chosen();
  root.querySelector('[data-purchase-items]').innerHTML=items.map((item,index)=>`<li><span>${esc(index?item.name:product.landing?.commercial_title||product.name)}</span><strong>${cash(item.price_cents)}</strong></li>`).join('');
  root.querySelector('[data-purchase-total]').textContent=cash(items.reduce((sum,item)=>sum+item.price_cents,0));
 }

 function render(){
  const account=getAccount(),config=getConfig(),title=product.landing?.commercial_title||product.name;
  const canPay=config.paymentsEnabled&&!owned.has(product.id);
  const options=availableBumps();
  const registering=authMode==='signup';
  const passwordAttrs=registering
   ?'required autocomplete="new-password" minlength="10" maxlength="128"'
   :'required autocomplete="current-password" maxlength="128"';
  const accountDetails=`<section class="purchase-card">
    <h2>Seus dados</h2>
    ${account?`
      <p class="purchase-account">${esc(account.email)}</p>
      <p class="sub">Os materiais ficam na biblioteca desta conta.</p>`:`
      <p class="sub">Use seu e-mail para acessar os materiais após o pagamento.</p>
      ${confirmation?`<p class="notice" role="status">${esc(confirmation)}</p>`:''}
      <form data-form="purchase-account" class="purchase-account-form">
        ${field('E-mail','email','email',authEmail,'required autocomplete="username" maxlength="254"')}
        ${field('Senha','password','password','',passwordAttrs)}
        <button class="btn dark" type="submit">${registering?'Criar conta':'Entrar'}</button>
        <p class="error-message" role="alert"></p>
      </form>
      <div class="purchase-account-actions">
        <button type="button" data-act="purchase-auth" class="purchase-text-button">${registering?'Já tenho conta':'Criar uma conta'}</button>
        ${registering?'':'<button type="button" data-act="auth" data-id="recover" class="purchase-text-button">Esqueci minha senha</button>'}
      </div>`}
  </section>`;
  root.innerHTML=`
    <a class="purchase-back" href="${esc(backUrl)}">← Voltar ao material</a>
    <h1>Finalizar compra</h1>
    <p class="purchase-lead">${esc(title)}</p>
    ${config.paymentsEnabled?'':'<p class="notice">Pagamento indisponível no momento.</p>'}
    ${owned.has(product.id)?'<div class="notice">Este material já está na sua biblioteca. <button class="purchase-text-button" type="button" data-page="library">Abrir biblioteca</button></div>':''}
    <div class="purchase-layout">
      <div class="purchase-details">
        ${canPay?accountDetails:''}
        ${canPay&&options.length?`<fieldset class="purchase-card purchase-addons"><legend>Complemente seus estudos</legend><p class="sub">Selecione os materiais que quer incluir na compra.</p>${options.map(item=>`
          <label class="purchase-addon">
            <input type="checkbox" data-purchase-addon value="${esc(item.id)}" ${selected.has(item.id)?'checked':''}>
            <span class="purchase-addon-copy"><strong>${esc(item.name)}</strong><small>${esc(item.description)}</small></span>
            <span class="purchase-addon-price">+ ${cash(item.price_cents)}</span>
          </label>`).join('')}</fieldset>`:''}
      </div>
      <section class="purchase-card purchase-summary" aria-labelledby="purchase-summary-title">
        <h2 id="purchase-summary-title">Resumo do pedido</h2>
        <ul data-purchase-items></ul>
        <div class="purchase-total"><span>Total</span> <strong data-purchase-total aria-live="polite" aria-atomic="true"></strong></div>
        ${canPay?`
          <form data-form="purchase-pay">
            <button class="btn primary" type="submit" ${account?'':'disabled'}>Ir para o Mercado Pago</button>
            <p class="error-message" role="alert"></p>
          </form>
          <p class="sub">${account?'Escolha o meio de pagamento no Mercado Pago.':'Entre na sua conta para continuar ao pagamento.'}</p>`:''}
      </section>
    </div>`;
  updateSummary();
 }

 async function refreshAccount(){
  const account=getAccount();
  const library=account&&getConfig().paymentsEnabled?await request('library?ownership=1',undefined,false).catch(()=>null):null;
  owned=new Set(library?.owned||[]);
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
  if(getConfig().paymentsEnabled)void track('AddToCart',product);
  await refreshAccount();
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
  authMode=authMode==='signup'?'login':'signup';
  confirmation='';
  render();
  root.querySelector('input[name="email"]')?.focus();
 }

 async function authenticate(details){
  authEmail=details.email;
  if(authMode==='signup'){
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

 async function pay(){
  const account=getAccount();
  if(!account)throw Error('Entre na sua conta para continuar.');
  const items=chosen(),products=items.map(item=>item.id);
  const offeredProducts=availableBumps().map(item=>item.id);
  const total=items.reduce((sum,item)=>sum+item.price_cents,0);
  const signature=JSON.stringify([account.id,total,products,offeredProducts]);
  const draft=readDraft();
  const key=draft.signature===signature&&draft.key?draft.key:crypto.randomUUID();
  saveDraft({product:product.id,items:[...selected],signature,key});
  const options=[...root.querySelectorAll('[data-purchase-addon]')];
  options.forEach(input=>{input.disabled=true});
  try{
   const payment=await request('checkout',{products,primary:product.id,offered_products:offeredProducts,expected_total_cents:total,key,...context()});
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
