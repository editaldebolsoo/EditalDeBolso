// Adapted from the supplied V8 marketing module. No Purchase in the browser.
const PIXEL=/^\d{5,24}$/;
const events=new Set(['PageView','ViewContent','ViewSample','AddToCart','InitiateCheckout']);
const UTM=['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
const KEY='edb_marketing_session_v2';
const clean=v=>Object.fromEntries(UTM.filter(k=>typeof v?.[k]==='string'&&/^[A-Za-z0-9_.~-]{1,120}$/.test(v[k])&&!/\d{8,}/.test(v[k])).map(k=>[k,v[k]]));
export function groupedParams(items){return {content_type:'product',content_ids:items.map(x=>x.id),contents:items.map(x=>({id:x.id,quantity:1,item_price:x.price_cents/100})),currency:'BRL',value:items.reduce((n,x)=>n+x.price_cents,0)/100,num_items:items.length}}
export function createBrowserMarketing({request,w=window,d=document}){
 let consent=false,browser=false,loaded=false,revision=0,sitePixel=null,sdkReady=null;const initialized=new Set(),seen=new Set();
 function allowed(){
  const {pathname,search,hash}=w.location;
  if(!browser||pathname.startsWith('/admin'))return false;
  const q=new URLSearchParams(search||'');
  if(['token_hash','code','purchase_access','access_token','order','return','email','password','type','payment_id','collection_id','merchant_order_id','preference_id','external_reference'].some(k=>q.has(k)))return false;
  if(['account','library','admin'].includes(q.get('view')))return false;
  if((pathname==='/'||pathname==='/index.html')&&q.has('produto'))return false;
  return !/access_token|token_hash|refresh_token/i.test(w.location.hash||'');
 }
 function forget(){
  try{
   w.sessionStorage?.removeItem(KEY);
   w.localStorage?.removeItem('edb_meta_checkout_v1');
   const domains=[''];
   const host=w.location.hostname;
   if(host){
    domains.push(host);
    if(host.split('.').length>2)domains.push(host.slice(host.indexOf('.')+1));
   }
   for(const name of ['_fbp','_fbc'])for(const domain of domains){
    d.cookie=name+'=; Max-Age=0; Path=/; SameSite=Lax; Secure'+(domain?'; Domain='+domain:'');
   }
  }catch{}
 }
 function remember(){if(!consent||w.location.pathname.startsWith('/admin'))return {};try{let s=JSON.parse(w.sessionStorage.getItem(KEY)||'null');if(!s||s.until<Date.now()){s={until:Date.now()+1800000,utm:clean(Object.fromEntries(new URLSearchParams(w.location.search)))};w.sessionStorage.setItem(KEY,JSON.stringify(s))}return clean(s.utm)}catch{return {}}}
 function stop(){
  revision++;consent=false;browser=false;sitePixel=null;seen.clear();
  if(loaded&&w.fbq){
   try{
    // A recusa também invalida eventos à espera do download do SDK.
    if(!w.fbq.callMethod&&Array.isArray(w.fbq.queue))w.fbq.queue.length=0;
    w.fbq('consent','revoke');
   }catch{}
  }
  forget();
 }
 function configure(p){
  const pending=p?.pixelBeforeChoice===true&&p.decided===false;
  if(w.navigator?.globalPrivacyControl===true||(!p?.marketing&&!pending)){stop();return}
  // Atribuição de pedidos e compras pelo servidor dependem da autorização explícita.
  consent=p.marketing===true;
  browser=p.browserPixelEnabled===true;
  sitePixel=PIXEL.test(p.site_pixel_id||'')?p.site_pixel_id:null;
  if(consent&&allowed())remember();
 }
 function ensure(pixel){
  if(!allowed()||!PIXEL.test(pixel||''))return false;
  if(!w.fbq){const q=function(){q.callMethod?q.callMethod.apply(q,arguments):q.queue.push(arguments)};q.push=q;q.loaded=true;q.version='2.0';q.queue=[];w.fbq=q;w._fbq=q;const s=d.createElement('script');s.async=true;s.src='https://connect.facebook.net/en_US/fbevents.js';s.referrerPolicy='strict-origin';sdkReady=new Promise(resolve=>{s.onload=resolve;s.onerror=resolve});d.head.append(s);loaded=true}
  if(!initialized.has(pixel)){w.fbq('set','autoConfig',false,pixel);w.fbq('init',pixel);initialized.add(pixel)}return true
 }
 async function action(name,items,key){
  if(!allowed()||!events.has(name)||(!items.length&&!(name==='PageView'&&sitePixel))||items.some(i=>!i?.id||!Number.isSafeInteger(i.price_cents)||i.price_cents<0))return false;
  const version=revision,groups=new Map();if(name==='PageView'&&!items.length&&sitePixel){groups.set(sitePixel,[])}else{const resolved=await Promise.all(items.map(async i=>({i,p:(await request('marketing/pixel?product='+encodeURIComponent(i.id),undefined,false)).pixel_id})));if(version!==revision||!allowed())return false;for(const {i,p} of resolved){if(PIXEL.test(p||''))groups.set(p,[...(groups.get(p)||[]),i])}}
  for(const [p,lines] of groups){const k=key?p+':'+name+':'+(name==='PageView'?'document':key):null;if(k&&seen.has(k))continue;const persistent=consent&&name==='InitiateCheckout'&&k?k:null;let stored={};if(persistent){try{stored=JSON.parse(w.localStorage?.getItem('edb_meta_checkout_v1')||'{}');stored=Object.fromEntries(Object.entries(stored||{}).filter(([,v])=>Number.isFinite(v)&&v>Date.now()-90*86400000).slice(-499));if(stored[persistent])continue}catch{stored={}}}if(!ensure(p))continue;const params=name==='PageView'?{}:{...groupedParams(lines),...(name==='ViewContent'?{content_name:lines[0].name||lines[0].id}:{})};const eventId=name==='InitiateCheckout'&&key?'edb-checkout-'+key+'-'+p:null;if(k)seen.add(k);if(persistent){try{stored[persistent]=Date.now();w.localStorage?.setItem('edb_meta_checkout_v1',JSON.stringify(stored))}catch{}}if(eventId)w.fbq(name==='ViewSample'?'trackSingleCustom':'trackSingle',p,name,params,{eventID:eventId});else w.fbq(name==='ViewSample'?'trackSingleCustom':'trackSingle',p,name,params)}return groups.size>0
 }
 return {configure,stop,action,waitForSdk:()=>w.fbq?.callMethod||!sdkReady?Promise.resolve():Promise.race([sdkReady,new Promise(r=>setTimeout(r,600))]),pageView:()=>action('PageView',[],'document'),sitePixel:()=>sitePixel,loaded:()=>loaded,context:()=>consent&&allowed()?{marketing_utm:remember()}:{}}
}
