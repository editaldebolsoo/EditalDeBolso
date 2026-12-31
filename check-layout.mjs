import {chromium} from '/tmp/mobile/node_modules/playwright-core/index.mjs';
import {createRequire} from 'node:module';const chromiumBin=createRequire('/tmp/mobile/package.json')('@sparticuz/chromium');
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:await chromiumBin.executablePath(),args:chromiumBin.args,headless:true});
const id='00000000-0000-4000-8000-000000000001',product={id,name:'IBGE Recenseador • Apostilas visuais do Edital de Bolso',org:'IBGE',description:'Revisão e simulados',price_cents:1990,active:true,landing:{},bumps:[{id:'00000000-0000-4000-8000-000000000002',name:'Simulados extras para a prova de Matemática e Língua Portuguesa',price_cents:1190}],materials:[{id,name:'Caderno_de_exercicios_com_questoes_comentadas_de_matematica.pdf'}]};
const order={id,payment_mode:'live',payment_status:'approved',access_override:'default',total_cents:1990,customers:{email:'pessoa.com.nome.muito.longo@example.test'},created_at:'2026-12-31T01:00:00Z',order_items:[{product_id:id,title:product.name,price_cents:1990}]};let errors=0;const page=await browser.newPage();
page.setDefaultTimeout(3500);for(const [name,path] of Object.entries({banner:'/',login:'/admin',carrinho:'/?view=cart',cookies:'/cookies.html',politica:'/politica.html',loja:'/',acesso:'/?view=library',biblioteca:'/?view=library',checkout:'/material/'+id+'?view=checkout',produto:'/material/'+id,campanha:'/landpages/'+id,admin:'/admin'})){
 await page.unrouteAll();page.removeAllListeners("pageerror");
 page.on('pageerror',e=>console.log('QA error',name,e.message.slice(0,90)));
 await page.route('**/*',async r=>{
 const u=new URL(r.request().url()),p=u.pathname;
 if(u.hostname!=='example.test')return r.abort();
 if(p.startsWith('/api/')){
 if(p==='/api/admin/commercial'&&r.request().postDataJSON().op==='create'){console.log('QA gerar',r.request().postData());return r.fulfill({json:{ok:true,code:'EDB2323232323'}})}
 const data={'admin/radar':[],'library/study':[],'study/summary':{count:3,average:4},'coupon/quote':{ok:true,subtotal:1990,net:1791,discount:199},'admin/commercial':{coupons:[{code:'EDB2323232323',amount:10,kind:'percent',used:1,reserved:1,max_uses:10,active:true}],internal:[],stats:{orders:1,paid:1,expenses:0,revenue:1990},ranking:[],days:[],campaigns:[],radar:[]},health:{mode:'live',databaseConfigured:true,paymentsEnabled:true,guestCheckout:true,seller:{name:'Teste',document:'Teste',address:'Rua de teste'}},catalog:[product],product,library:{products:[product],orders:[order]},me:['admin','biblioteca'].includes(name)?{id,email:'usuario@example.test',admin:name==='admin'}:null,'admin/dashboard':{orders:[order],products:[product],grants:[],customers:[{id,email:'pessoa.com.nome.muito.longo@example.test',created_at:order.created_at}],webhooks:[],audit:[]},'marketing/consent':{decided:name!=="banner",available:{analytics:true,marketing:true},analytics:false,marketing:false}};
 return r.fulfill({json:data[p.slice(5)]===undefined?{}:data[p.slice(5)]??false})}
 const file=r.request().resourceType()==='document'&&!p.endsWith('.html')?'/index.html':p;
 try{return await r.fulfill({path:'public'+file})}catch{return r.abort()}
 });
 await page.setViewportSize({width:390,height:844});if(name==='carrinho')await page.evaluate(id=>localStorage.setItem('edb_cart',JSON.stringify([id])),id);await page.goto('https://example.test'+path);await page.waitForTimeout(240);
 async function check(label){
 const bad=[];await page.addStyleTag({content:"*,*::after,*::before{transition:none!important;animation:none!important}"});
 for(const [i,width] of [320,360,390,402,430,568,768,844,912,1280,1440,1920].entries()){
 await page.setViewportSize({width,height:({280:653,320:568,360:640,390:844,568:320,640:360,768:1024,844:390,901:450,1280:720,1366:768,2560:1440})[width]||856});
 await page.evaluate(big=>{document.documentElement.style.fontSize=big?'150%':''},i>=32);
 const issue=await page.evaluate(()=>{
 const d=document.documentElement,h=document.querySelector('#inventario h3,caption'),b=h?.getBoundingClientRect();
 if(b&&innerWidth===402)console.info('heading',b.width,b.height);
 if(b&&b.height>130)return 'titulo '+Math.round(b.width)+'x'+Math.round(b.height);
 if(document.body.innerText.includes("Material indisponível")||document.body.innerText.includes("Falha ao carregar"))return 'fixture';
 const overflow=[...document.querySelectorAll('.record-table,.library-files li,.purchase-card,.library-switch,dialog[open],.nav,.policies .data-table,.cookie-actions,.purchase-summary,.v9-work .panel,.library-order,.edb-sales .btn')].find(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+3);
 if(overflow)return overflow.className+' '+(overflow.scrollWidth-overflow.clientWidth);
 if(d.scrollWidth>innerWidth+1){let x=[...document.querySelectorAll('body *')].find(el=>el.getBoundingClientRect().right>innerWidth+1&&!el.closest('.table-scroll,.v8-table'));return 'overflow '+(d.scrollWidth-innerWidth)+' '+(x?.className||x?.tagName)}
 const el=[...document.querySelectorAll('button,.btn,dialog[open] input,.library-switch,.library-panel-head,.v9-head,.v9-actions,.v9-filter,.v9-sidebar nav,.purchase-addon,.purchase-guest-actions,.product-body,.hero-inner,.foot,.cookie-notice,.v91-metrics,.v91-task')].find(a=>a.clientWidth>0&&a.scrollWidth>a.clientWidth+4&&getComputedStyle(a).textOverflow!=='ellipsis'&&a.tagName!=='INPUT');
 if(el)return 'wide '+(el.className||el.tagName)+' '+(el.scrollWidth-el.clientWidth);
 const bar=document.querySelector('body>header,.v92-mobile-nav');
 if(bar&&getComputedStyle(bar).position==='sticky'&&bar.offsetHeight>innerHeight*.38)return 'header';
 return '';
 });if(issue)bad.push(width+(i>=32?'big':'')+' '+issue)
 }
 console.log('QA '+label,await page.locator('h1:visible,h2:visible').allTextContents().then(x=>x.join(' ').slice(0,45)),bad.length,bad.slice(0,5).join(', '));errors+=bad.length;
 }
 await check(name);
 if(['carrinho','checkout'].includes(name)){
 await page.locator('[data-code]:visible').fill('edb2323232323',{timeout:2000});await page.locator('[data-apply]:visible').click({timeout:2000});
 await page.getByText('Remover',{exact:true}).and(page.locator('[data-apply]')).waitFor({timeout:2000});console.log('QA total',name,await page.locator('[data-purchase-total]:visible').innerText());await check(name+'Cupom')
 }
 if(name==='banner'){await page.setViewportSize({width:320,height:568});await page.locator('#cookie-notice [data-act="cookie-settings"]').click({timeout:3000});await check('preferencias');await page.keyboard.press('Escape')}
 if(name==='banner'||name==='acesso'||name==='login')console.log('QA state',name,await page.locator('#cookie-notice:visible,dialog:visible,#admin-login-content:visible').count());
 if(name==='admin'){await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{window.scrollTo({top:document.body.scrollHeight,behavior:'instant'})});await page.locator('[data-mobile-menu]').first().click({timeout:2200});console.log('QA menu',await page.locator('.v9-sidebar:visible').count(),await page.locator('.v9-sidebar').evaluate(n=>n.getBoundingClientRect().top));await check('menu');}
 if(name==='biblioteca'){console.log('QA estudo',await page.locator('[data-favorite]:visible').count());await page.locator('.library-switch button').last().click({timeout:1200,force:true});await page.locator('.library-order summary').first().evaluate(e=>e.click());await check('historico')}
 if(name==='admin')console.log('QA shell',await page.locator('.v9-work').count());
 if(name==='admin')for(const item of ['coupons','commercial','radar','orders']){
 const a=page.locator('.v9-sidebar [data-id="'+item+'"]').first();if(await a.count()){await a.evaluate(e=>e.click());await page.waitForTimeout(90);await check(item);if(item==="coupons"){await page.locator("#edb-generate [name=amount]").fill("10",{timeout:2500});await page.locator("#edb-generate [name=limit]").fill("25");await page.locator("#edb-generate button").click()}}}
 await page.evaluate(()=>{document.documentElement.style.fontSize="";localStorage.clear();sessionStorage.clear()})
}
await browser.close();console.log('QA issues',errors);