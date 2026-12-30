import {createBrowserMarketing} from './pixel.mjs';
async function request(route,body){const response=await fetch('/api/'+route,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store'});if(!response.ok)throw Error('Preferências indisponíveis');return response.json()}
const marketing=createBrowserMarketing({request});
async function init(){const prefs=await request('marketing/consent');marketing.configure(prefs);await marketing.pageView();
 if(prefs.decided||!prefs.available?.marketing)return;
 const aside=document.createElement('aside');aside.className='cookie-notice';aside.setAttribute('aria-label','Privacidade e cookies');const title=document.createElement('strong');title.textContent='Publicidade opcional';const description=document.createElement('p');description.textContent='O Pixel Meta só é carregado se você aceitar marketing. Você pode alterar sua escolha nas preferências de cookies da loja.';const accept=document.createElement('button'),reject=document.createElement('button');accept.type=reject.type='button';accept.textContent='Aceitar marketing';reject.textContent='Rejeitar opcionais';accept.className=reject.className='btn outline small';aside.append(title,description,accept,reject);document.body.append(aside);
 async function choose(value){accept.disabled=reject.disabled=true;try{marketing.configure(await request('marketing/consent',{analytics:false,marketing:value}));await marketing.pageView();aside.remove()}catch{accept.disabled=reject.disabled=false;description.textContent='Não foi possível salvar a preferência. Tente novamente.'}}
 accept.addEventListener('click',()=>choose(true));reject.addEventListener('click',()=>choose(false))
}
init().catch(()=>{});
