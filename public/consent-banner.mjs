import {createBrowserMarketing} from './pixel.mjs';
const defaults=()=>({decided:false,analytics:false,marketing:false,available:{analytics:false,marketing:false},browserPixelEnabled:false});
export function createConsentController({request,w,d,marketing=createBrowserMarketing({request,w,d})}){
 const banner=d.getElementById('cookie-notice'),buttons=Array.from(banner?.querySelectorAll('[data-consent-choice]')||[]),error=banner?.querySelector('[data-consent-error]');
 let prefs=defaults(),initial=null,saving=null;
 const listeners=new Set();
 const allowed=()=>!w.location.pathname.startsWith('/admin')&&!['token_hash','code','purchase_access','return','order'].some(k=>new URLSearchParams(w.location.search||'').has(k));
 function show(visible){if(banner)banner.hidden=!visible}
 function busy(value){for(const b of buttons)b.disabled=value}
 function message(value){if(error){error.textContent=value;error.hidden=!value}}
 function notify(){for(const fn of listeners){try{fn(prefs)}catch{}}}
 function embedded(){try{const path=w.location.pathname;if(!/^\/(?:material|landpages)\//.test(path))return null;const item=JSON.parse(d.getElementById('material-data')?.content.textContent||'null');return item?.id===path.replace(/\/$/,'').slice(-36)&&typeof item.name==='string'&&Number.isSafeInteger(item.price_cents)?item:null}catch{return null}}
 async function track(){if(!prefs.marketing||!allowed())return;const item=embedded();try{await marketing.pageView();if(item){if(!marketing.sitePixel())await marketing.action('PageView',[item],w.location.pathname);await marketing.action('ViewContent',[item],w.location.pathname)}}catch{}}
 function apply(next){prefs={...defaults(),...next};marketing.configure(prefs);notify();show(allowed()&&!prefs.decided&&(prefs.available.analytics||prefs.available.marketing));message('');busy(false)}
 function start(){if(initial)return initial;if(!allowed()){show(false);return initial=Promise.resolve(prefs)}show(true);busy(true);initial=(async()=>{try{apply(await request('marketing/consent'));void track()}catch{prefs=defaults();marketing.configure(prefs);notify();show(true);message('Não foi possível consultar suas preferências. Você pode tentar salvar sua escolha.');busy(false)}return prefs})();return initial}
 function choose(analytics,marketingAllowed){if(saving)return saving;if(!allowed())return Promise.resolve(prefs);saving=(async()=>{await start();busy(true);message('');const hadSDK=marketing.loaded();marketing.stop();prefs={...prefs,analytics:false,marketing:false};notify();try{const next=await request('marketing/consent',{analytics,marketing:marketingAllowed});apply(next);if(hadSDK){w.location.reload();return prefs}await track();return prefs}catch(e){show(true);message('Não foi possível salvar sua escolha. Tente novamente.');busy(false);throw e}})().finally(()=>saving=null);return saving}
 for(const b of buttons)b.addEventListener('click',()=>{const accept=b.dataset.consentChoice==='accept';void choose(accept,accept).catch(()=>{})});
 return {start,choose,marketing,state:()=>prefs,subscribe(fn){listeners.add(fn);fn(prefs);return()=>listeners.delete(fn)}};
}
let singleton;
export function getBrowserConsent(){
 if(!singleton){const request=async(route,body)=>{const response=await fetch('/api/'+route,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store'});if(!response.ok)throw Error('Preferências de marketing indisponíveis.');return response.json()};singleton=createConsentController({request,w:window,d:document})}
 return singleton;
}
if(typeof window!=='undefined'&&typeof document!=='undefined'&&document.getElementById('cookie-notice'))void getBrowserConsent().start();
