import {chromium} from '/tmp/mobile/node_modules/playwright-core/index.mjs';
import {createRequire} from 'node:module';const chromiumBin=createRequire('/tmp/mobile/package.json')('@sparticuz/chromium');
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:await chromiumBin.executablePath(),args:chromiumBin.args,headless:true});
const id='00000000-0000-4000-8000-000000000001',product={id,name:'IBGE Recenseador • Apostilas visuais do Edital de Bolso',org:'IBGE',description:'Revisão e simulados',price_cents:1990,active:true,landing:{},bumps:[],materials:[{id,name:'Caderno_de_exercicios_com_questoes_comentadas_de_matematica.pdf'}]};
const order={id,payment_mode:'live',payment_status:'approved',access_override:'default',total_cents:1990,customers:{email:'pessoa.com.nome.muito.longo@example.test'},created_at:'2026-12-31T01:00:00Z',order_items:[{product_id:id,title:product.name,price_cents:1990}]};let errors=0;const page=await browser.newPage();
for(const [name,path] of Object.entries({cookies:'/cookies.html',politica:'/politica.html',loja:'/',acesso:'/?view=library',biblioteca:'/?view=library',checkout:'/material/'+id+'?view=checkout',produto:'/material/'+id,campanha:'/landpages/'+id,admin:'/admin'})){
 await page.unrouteAll();page.removeAllListeners("pageerror");
 page.on('pageerror',e=>console.log('QA error',name,e.message.slice(0,90)));
 await page.route('**/*',async r=>{
 const u=new URL(r.request().url()),p=u.pathname;
 if(u.hostname!=='example.test')return r.abort();
 if(p.startsWith('/api/')){
 const data={health:{mode:'live',databaseConfigured:true,paymentsEnabled:true,guestCheckout:true,seller:{name:'Teste',document:'Teste',address:'Rua de teste'}},catalog:[product],product,library:{products:[product],orders:[order]},me:['admin','biblioteca'].includes(name)?{id,email:'usuario@example.test',admin:name==='admin'}:null,'admin/dashboard':{orders:[order],products:[product],grants:[],customers:[{id,email:'pessoa.com.nome.muito.longo@example.test',created_at:order.created_at}],webhooks:[],audit:[]},'marketing/consent':{choiceMade:true,analytics:false,marketing:false}};
 return r.fulfill({json:data[p.slice(5)]===undefined?{}:data[p.slice(5)]??false})}
 const file=r.request().resourceType()==='document'&&!p.endsWith('.html')?'/index.html':p;
 try{return await r.fulfill({path:'public'+file})}catch{return r.abort()}
 });
 await page.goto('https://example.test'+path);await page.waitForTimeout(240);
 async function check(label){
 const bad=[];await page.addStyleTag({content:"*,*::after,*::before{transition:none!important;animation:none!important}"});
 for(const width of [320,360,390,402,430,540,680,720,768,820,912,1024,1280,1440,1920,844]){
 await page.setViewportSize({width,height:width===844?390:850});
 const issue=await page.evaluate(()=>{
 const d=document.documentElement,h=document.querySelector('#inventario h3,caption'),b=h?.getBoundingClientRect();
 if(b&&innerWidth===402)console.info('heading',b.width,b.height);
 if(b&&b.height>90)return 'titulo '+Math.round(b.width)+'x'+Math.round(b.height);
 if(document.body.innerText.includes("Material indisponível")||document.body.innerText.includes("Falha ao carregar"))return 'fixture';
 const overflow=[...document.querySelectorAll('.record-table,.library-files li,.purchase-card,.library-switch,dialog[open],.nav,.policies .data-table,.cookie-actions,.purchase-summary,.v9-work .panel,.library-order,.edb-sales .btn')].find(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+3);
 if(overflow)return overflow.className+' '+(overflow.scrollWidth-overflow.clientWidth);
 if(d.scrollWidth>innerWidth+1){let x=[...document.querySelectorAll('body *')].find(el=>el.getBoundingClientRect().right>innerWidth+1&&!el.closest('.table-scroll,.v8-table'));return 'overflow '+(d.scrollWidth-innerWidth)+' '+(x?.className||x?.tagName)}
 return '';
 });if(issue)bad.push(width+' '+issue)
 }
 console.log('QA '+label,await page.locator('h1:visible,h2:visible').allTextContents().then(x=>x.join(' ').slice(0,45)),bad.length,bad.slice(0,5).join(', '));errors+=bad.length;
 }
 await check(name);
 if(name==='biblioteca'){await page.locator('.library-switch button').last().click({timeout:1200,force:true});await page.locator('.library-order summary').first().evaluate(e=>e.click());await check('historico')}
 if(name==='admin')console.log('QA shell',await page.locator('.v9-work').count());
 if(name==='admin')for(const item of ['grants','orders','products','audit','clients']){
 const a=page.locator('.v9-sidebar [data-id="'+item+'"]').first();if(await a.count()){await a.evaluate(e=>e.click());await page.waitForTimeout(60);await check(item)}}
 await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()})
}
await browser.close();console.log('QA issues',errors);