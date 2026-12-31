const esc=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const cash=cents=>currency.format(cents/100);
function purchaseCover(item,primary=false){
 if(!item.cover_url)return '';
 return `<img class="purchase-cover" src="${esc(item.cover_url)}" alt="" width="48" height="60" decoding="async" ${primary?'fetchpriority="high"':'loading="lazy"'}>`;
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

const refusalKey='edb_no_reminder_v1';
let refusalUntil=0;
function refused(){
 try{
  const until=Number(globalThis.localStorage?.getItem(refusalKey));
  if(until>Date.now())return true;
  if(until)globalThis.localStorage.removeItem(refusalKey);
 }catch{}
 return refusalUntil>Date.now();
}
const notice='Se a compra ficar em aberto, podemos enviar um único lembrete por e-mail após 24 horas.';
const declined='Você não receberá o lembrete deste pedido.';
export const reminderMarkup=()=>'<div class="edb-reminder" data-reminder="notice-v1"><span role="status">'+notice+'</span> <button type="button" data-refuse>Prefiro não receber</button></div>';
export function syncReminder(root){
 const box=root.querySelector('[data-reminder="notice-v1"]');
 if(!box)return;
 const off=refused();
 box.dataset.off=String(off);
 box.querySelector('span').textContent=off?declined:notice;
 box.querySelector('button').textContent=off?'Desfazer':'Prefiro não receber';
}
export function toggleReminder(root){
 const box=root.querySelector('[data-reminder="notice-v1"]');
 if(!box)return;
 refusalUntil=box.dataset.off==='true'?0:Date.now()+30*86400000;
 try{
  if(refusalUntil)localStorage.setItem(refusalKey,String(refusalUntil));
  else localStorage.removeItem(refusalKey);
 }catch{}
 syncReminder(root);
}
export function reminderChoice(root){
 const box=root.querySelector('[data-reminder="notice-v1"]');
 if(!box)return {};
 return {reminder_notice:'v1',reminder_declined:box.dataset.off!=='false'||refused()};
}
export function purchaseMarkup(product,{
 backUrl='/',paymentsEnabled=false,guestCheckout=false,mode,account=null,owned=new Set(),selected=new Set(),authEmail='',booting=false,reminders=false
}={}){
 const title=product.landing?.commercial_title||product.name;
  const canPay=paymentsEnabled&&!owned.has(product.id);
  const options=availableAddons(product,owned);
  const guest=guestCheckout&&!account;
  const accountDetails=`<section class="purchase-card">
    <h2>Seus dados</h2>
    ${account?`
      <p class="purchase-account">${esc(account.email)}</p>
      <p class="sub">Os materiais ficam na biblioteca desta conta.</p>` : guest?`
      ${field('E-mail para receber o acesso','email','email',authEmail,'form="purchase-pay" required autocomplete="email" maxlength="254" aria-describedby="purchase-email-note"')}
      <p id="purchase-email-note" class="purchase-email-note">Após a confirmação do pagamento, enviamos o <strong>link de acesso</strong> para este e-mail.</p>
      <div class="purchase-guest-actions">
        <button type="button" data-act="purchase-auth" class="btn outline small purchase-guest-login">Já comprei · Acessar biblioteca</button>
      </div>`:`
      <p class="sub">Use o e-mail da compra para acessar a biblioteca.</p>
      <button type="button" class="btn outline" data-act="purchase-auth">Receber link por e-mail</button>`}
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
        ${canPay?couponMarkup():''}
        <div class="purchase-total"><span>Total</span> <strong data-purchase-total aria-live="polite" aria-atomic="true">${summary.total}</strong></div>
        ${canPay?`
          <form method="post" id="purchase-pay" data-form="purchase-pay">
            ${(account||guest)&&reminders?reminderMarkup():''}
            <button class="btn primary" type="submit" ${account||guest?'':'disabled'}>Ir para o Mercado Pago</button>
            <p class="error-message" role="alert"></p>
          </form>
          <p class="sub">${account||guest?'Escolha o meio de pagamento no Mercado Pago.':'Confirme o acesso pelo e-mail para continuar.'}</p>`:''}
        <p class="sub"><a href="/politica.html" target="_blank" rel="noopener">Política de compra e reembolso</a></p>
      </section>
    </div>`;
}

export function createPurchase({root,request,view,getConfig,getAccount,redirect,track,context}){
 let product=null,backUrl='/',selected=new Set(),owned=new Set(),authEmail='';
 const storageKey='edb_purchase';

 function readDraft(){
  try{return JSON.parse(sessionStorage.getItem(storageKey))||{}}catch{return {}}
 }

 function saveDraft(draft){
  try{sessionStorage.setItem(storageKey,JSON.stringify(draft))}catch{}
 }

 function availableBumps(){return availableAddons(product,owned)}

 function chosen(){return itemsFor(product,getConfig().paymentsEnabled,owned,selected)}

 const promo=couponControl(root,request,chosen);
 function updateSummary(){
  const summary=orderSummary(product,chosen());
  root.querySelector('[data-purchase-items]').innerHTML=summary.rows;
  root.querySelector('[data-purchase-total]').textContent=summary.total;
 }

 function render(){
  const {paymentsEnabled,guestCheckout,mode}=getConfig();
  root.innerHTML=purchaseMarkup(product,{
   backUrl,paymentsEnabled,guestCheckout,mode,account:getAccount(),owned,selected,authEmail,reminders:getConfig().reminders
  });
  syncReminder(root);
 }

 async function refreshAccount(){
  const account=getAccount();
  owned=new Set(account?.owned||[]);
  if(product){render();promo.reset()}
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
  if(initialLayout&&!selected.size&&!getAccount()&&
     initialProduct.paymentsEnabled===paymentsEnabled&&initialProduct.guestCheckout===guestCheckout&&initialProduct.mode===mode){
   syncReminder(root);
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
  updateSummary();promo.reset(root.querySelector('[data-code]')?.value?'Seleção alterada. Aplique o cupom novamente.':'');
 });

 async function pay(address){
  const account=getAccount();
  const guest=!account&&getConfig().guestCheckout;
  if(!account&&!guest)throw Error('Confirme o e-mail para continuar.');
  const guestEmail=guest?String(address||'').trim().toLowerCase():null;
  if(guest&&!guestEmail)throw Error('Informe o e-mail para receber o material.');
  const items=chosen(),products=items.map(item=>item.id);
  const offeredProducts=availableBumps().map(item=>item.id);
  const total=items.reduce((sum,item)=>sum+item.price_cents,0);
  const promotion=promo.params();
  const signature=JSON.stringify([account?.id||'guest',total,products,offeredProducts,promotion.coupon,promotion.net_cents]);
  const draft=readDraft();
  const key=draft.signature===signature&&draft.key?draft.key:crypto.randomUUID();
  saveDraft({product:product.id,items:[...selected],signature,key});
  const options=[...root.querySelectorAll('[data-purchase-addon],[data-refuse]')];
  const apply=root.querySelector('[data-apply]');if(apply)apply.disabled=true;
  options.forEach(input=>{input.disabled=true});
  try{
   const payment=await request('checkout',{products,primary:product.id,offered_products:offeredProducts,expected_total_cents:total,key,...promotion,...reminderChoice(root),...(guest?{guest_email:guestEmail}:{}),...context()});
   await redirect(products,payment,items);
  }catch(error){
   if(error.status===401&&!getAccount())await refreshAccount();
   throw error;
  }finally{
   if(apply)apply.disabled=false;
   options.forEach(input=>{input.disabled=false});
  }
 }

 return {show,refreshAccount,pay};
}

export function couponMarkup(){
 return `<div class="edb-coupon">
  <label class="field">Cupom de desconto
   <input data-code type="text" placeholder="Digite seu código" maxlength="24" autocapitalize="characters" autocomplete="off" spellcheck="false">
  </label>
  <button class="btn outline small" type="button" data-apply>Aplicar</button>
  <p data-result role="status" aria-live="polite"></p>
 </div>`;
}
export function couponControl(root,request,items){
 let applied=null,revision=0,pending=false;
 const field=()=>root.querySelector('[data-code]');
 function reset(message=''){
  revision++;pending=false;applied=null;
  const input=field();if(!input)return;
  input.readOnly=false;
  const button=root.querySelector('[data-apply]');
  button.disabled=false;button.textContent='Aplicar';
  root.querySelector('[data-result]').textContent=message;
  root.querySelector('[data-purchase-total]').textContent=cash(items().reduce((sum,p)=>sum+p.price_cents,0));
 }
 async function apply(){
  const input=field();if(!input||pending)return;
  if(applied){input.value='';reset();return}
  const code=input.value.trim().toUpperCase();
  if(!code)return reset('Digite o código do cupom.');
  const rev=++revision,button=root.querySelector('[data-apply]'),msg=root.querySelector('[data-result]');
  pending=true;input.readOnly=true;button.disabled=true;msg.textContent='Conferindo cupom…';
  try{
   const q=await request('coupon/quote',{coupon:code,products:items().map(p=>p.id)});
   if(rev!==revision||input!==field())return;
   if(q.subtotal!==items().reduce((sum,p)=>sum+p.price_cents,0)||q.net!==q.subtotal-q.discount||q.net<100||q.discount<=0)throw Error('Atualize a página e confira os valores.');
   applied={coupon:code,net_cents:q.net,expected_total_cents:q.subtotal};
   input.value=code;button.textContent='Remover';
   msg.textContent='Desconto de '+cash(q.discount)+' aplicado. A vaga será confirmada ao iniciar o pagamento.';
   root.querySelector('[data-purchase-total]').textContent=cash(q.net);
  }catch(e){if(rev===revision)reset(e.message)}
  finally{if(rev===revision){pending=false;button.disabled=false}}
 }
 root.addEventListener('click',e=>{if(e.target.matches('[data-apply]'))void apply()});
 root.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-code]')){e.preventDefault();if(!applied)void apply()}});
 return {reset,params(){
  if(pending||(!applied&&field()?.value?.trim()))throw Error('Aplique o cupom ou limpe o campo antes de pagar.');
  return applied||{};
 }};
}
