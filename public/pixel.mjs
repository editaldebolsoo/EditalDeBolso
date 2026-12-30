// Adapted from the supplied V8 marketing module. No Purchase in the browser.
const PIXEL=/^\d{5,24}$/;
const events=new Set(['PageView','ViewContent','ViewSample','AddToCart','InitiateCheckout']);
const UTM=['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
const KEY='edb_marketing_session_v2';
const clean=v=>Object.fromEntries(UTM.filter(k=>typeof v?.[k]==='string'&&/^[A-Za-z0-9_.~-]{1,120}$/.test(v[k])&&!/\d{8,}/.test(v[k])).map(k=>[k,v[k]]));
export function groupedParams(items){return {content_type:'product',content_ids:items.map(x=>x.id),contents:items.map(x=>({id:x.id,quantity:1,item_price:x.price_cents/100})),currency:'BRL',value:items.reduce((n,x)=>n+x.price_cents,0)/100,num_items:items.length}}
export function createBrowserMarketing({request,w=window,d=document}){
 let consent=false,browser=false,loaded=false,revision=0,globalPixel=null;const initialized=new Set(),seen=new Set();
 const allowed=()=>{const q=new URLSearchParams(w.location.search||'');return consent&&browser&&!w.location.pathname.startsWith('/admin')&&!['token_hash','code','purchase_access','access_token','order','return','email','password','type'].some(k=>q.has(k))&&!/access_token|token_hash|refresh_token/i.test(w.location.hash||'')};
 function forget(){try{w.sessionStorage.removeItem(KEY);for(const name of ['_fbp','_fbc'])d.cookie=name+'=; Max-Age=0; Path=/; SameSite=Lax; Secure'}catch{}}
 function remember(){if(!consent||w.location.pathname.startsWith('/admin'))return {};try{let s=JSON.parse(w.sessionStorage.getItem(KEY)||'null');if(!s||s.until<Date.now()){s={until:Date.now()+1800000,utm:clean(Object.fromEntries(new URLSearchParams(w.location.search)))};w.sessionStorage.setItem(KEY,JSON.stringify(s))}return clean(s.utm)}catch{return {}}}
 function stop(){revision++;consent=false;browser=false;globalPixel=null;seen.clear();if(loaded){try{w.fbq?.('consent','revoke')}catch{}}forget()}
 function configure(p){if(!p?.marketing){stop();return}consent=true;browser=p.browserPixelEnabled===true;globalPixel=PIXEL.test(p.pixel_id||'')?p.pixel_id:null;remember()}
 function ensure(pixel){
  if(!allowed()||!PIXEL.test(pixel||''))return false;
  if(!w.fbq){const q=function(){q.callMethod?q.callMethod.apply(q,arguments):q.queue.push(arguments)};q.push=q;q.loaded=true;q.version='2.0';q.queue=[];w.fbq=q;w._fbq=q;const s=d.createElement('script');s.async=true;s.src='https://connect.facebook.net/en_US/fbevents.js';s.referrerPolicy='strict-origin';d.head.append(s);loaded=true}
  if(!initialized.has(pixel)){w.fbq('set','autoConfig',false,pixel);w.fbq('init',pixel);initialized.add(pixel)}return true
 }
 async function action(name,items,key){
  if(!allowed()||!events.has(name)||(!items.length&&!(name==='PageView'&&globalPixel))||items.some(i=>!i?.id||!Number.isSafeInteger(i.price_cents)||i.price_cents<0))return false;
  const version=revision,groups=new Map();if(globalPixel){groups.set(globalPixel,items)}else for(const i of items){const r=await request('marketing/pixel?product='+encodeURIComponent(i.id),undefined,false);if(version!==revision||!allowed())return false;const p=r.pixel_id;if(PIXEL.test(p||''))groups.set(p,[...(groups.get(p)||[]),i])}
  for(const [p,lines] of groups){const k=key?p+':'+name+':'+key:null;if(k&&seen.has(k))continue;const persistent=name==='InitiateCheckout'&&k?'edb_meta_checkout_'+k:null;if(persistent){try{if(w.localStorage?.getItem(persistent))continue}catch{}}if(!ensure(p))continue;const params=name==='PageView'?{}:{...groupedParams(lines),...(name==='ViewContent'?{content_name:lines[0].name||lines[0].id}:{})};const eventId=name==='InitiateCheckout'&&key?'edb-checkout-'+key+'-'+p:null;if(k)seen.add(k);if(persistent){try{w.localStorage?.setItem(persistent,'1')}catch{}}if(eventId)w.fbq(name==='ViewSample'?'trackSingleCustom':'trackSingle',p,name,params,{eventID:eventId});else w.fbq(name==='ViewSample'?'trackSingleCustom':'trackSingle',p,name,params)}return groups.size>0
 }
 return {configure,stop,action,pageView:()=>action('PageView',[],'document'),global:()=>!!globalPixel,loaded:()=>loaded,context:()=>consent?{marketing_utm:remember()}:{}}
}
