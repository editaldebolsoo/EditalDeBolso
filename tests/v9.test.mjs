import test from 'node:test';
import assert from 'node:assert/strict';
import {createV9,claims,authorizedBearer,freshMFA} from '../lib/v9.mjs';
import {shell,productCards,adminMFA} from '../public/admin-v9.mjs';
const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',session='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const token=(c={})=>'e30.'+Buffer.from(JSON.stringify({sub:user,amr:[{method:'password'}],session_id:session,exp:Math.floor(Date.now()/1000)+600,aal:'aal1',...c})).toString('base64url')+'.test';
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-only',SUPABASE_PUBLISHABLE_KEY:'test-public'};
function fixture({mfa,state={active:true,admin:true,aal:'aal1',factors:[]},rate=true}={}){const calls=[];const config={...env};if(mfa!==undefined)config.EDB_ADMIN_MFA_REQUIRED=String(mfa);const v=createV9({env:config,rpc:async(n,a)=>{calls.push({n,a});return n==='edb_session_status'?state:rate},db:async()=>[],current:async()=>{throw Object.assign(Error('Sem sessão'),{status:401})}});return {v,calls}}
test('V9 rejects mismatched, expired and malformed session claims',()=>{for(const t of [token({sub:session}),token({exp:1}),'invalid',token({session_id:'x'})])assert.throws(()=>claims(t,user),{status:401})});
test('V9 deferred MFA allows only active admin session',async()=>{const {v}=fixture();assert.equal((await v.guard({id:user},token(),{method:'POST'},true)).admin,true);for(const state of [{active:false},{active:true,admin:false}])await assert.rejects(()=>fixture({state}).v.guard({id:user},token(),{method:'GET'},true),{status:state.active?403:401})});
test('MFA desativado permite que o admin acesse o painel com senha mesmo com fator cadastrado',async()=>{
 const state={active:true,admin:true,aal:'aal1',factors:[{id:session}]};
 for(const mfa of [undefined,false]){
  const status=await fixture({mfa,state}).v.guard({id:user},token(),{method:'POST'},true);
  assert.equal(status.required,false);
 }
 await assert.rejects(()=>fixture({mfa:true,state}).v.guard({id:user},token(),{method:'POST'},true),{code:'MFA_REQUIRED'});
});
test('V9 MFA configured fails closed and cannot rely on JWT alone',async()=>{const {v}=fixture({mfa:true,state:{active:true,admin:true,aal:'aal2',factors:[{id:session}],app_mfa:false}});await assert.rejects(()=>v.guard({id:user},token({aal:'aal2'}),{method:'GET'},true),{code:'MFA_REQUIRED'})});
test('V9 persistent rate limit denies abusive calls',async()=>{const {v,calls}=fixture({rate:false});await assert.rejects(()=>v.preflight('login',{headers:{},remoteAddress:'127.0.0.1'},{email:'example@example.com'}),{status:429});assert.match(calls[0].a.p_subject,/^[0-9a-f]{64}$/);assert.equal(calls.length,1)});
test('V9 admin routes fail closed for missing session',async()=>{const {v}=fixture();for(const route of ['security/sessions','security/revoke','admin/expenses','admin/archive-product','admin/download-log','admin/ops'])await assert.rejects(()=>v.route({route,method:'GET',req:{headers:{}},url:new URL('https://example.test'),body:{}}),{status:401})});
test('V9 cron bearer comparison handles unequal unicode byte lengths',()=>{assert.equal(authorizedBearer('Bearer secret','secret'),true);assert.equal(authorizedBearer('Bearer ééé','secret'),false);assert.equal(authorizedBearer('Bearer ','') ,false)});
test('V9 UI escapes product and identity data and suppresses archived publish',()=>{const html=productCards([{id:session,name:'<script>alert(1)</script>',org:'IBGE',price_cents:1990,archived_at:'2026-12-26',materials:[{id:user}]}]);assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('data-act="publish-product"'));assert.ok(shell('products','',{},'<img>').includes('&lt;img&gt;'))});
test('primeiro acesso administrativo mostra instalação apenas quando há código no servidor',()=>{
 const unavailable=adminMFA({setup_configured:false,factors:[]});
 assert.match(unavailable,/EDB_ADMIN_SETUP_CODE/);
 assert.doesNotMatch(unavailable,/name="setup_code"/);
 const configured=adminMFA({setup_configured:true,factors:[]});
 assert.match(configured,/data-form="admin-mfa-enroll"/);
 assert.match(configured,/name="setup_code" type="password"/);
});
test('formulário confirma o primeiro fator e volta a usar fatores verificados no próximo acesso',()=>{
 const enrollment=adminMFA({},{factor_id:session,secret:'ABCDEF123456'});
 assert.match(enrollment,/data-form="admin-mfa-verify"/);
 assert.ok(enrollment.includes('name="factor_id" value="'+session+'"'));
 assert.match(enrollment,/ABCDEF123456/);
 const returning=adminMFA({factors:[{id:session,name:'<Meu autenticador>'}]});
 assert.match(returning,/name="code"/);
 assert.match(returning,/&lt;Meu autenticador&gt;/);
 assert.doesNotMatch(returning,/name="setup_code"|ABCDEF123456/);
});

import {chart,overview,createAdmin} from '../public/admin-v9.mjs';
import {validateSeller} from '../lib/v9.mjs';
test('V9.1 chart uses zero values and no fictional sales',()=>{const html=chart([{day:'2026-12-26',approved_cents:0}]);assert.ok(html.includes('Nenhuma receita live aprovada'));assert.ok(overview({orders:[],products:[]},{}).includes('Central de operações'))});
test('V9.1 validates commercial fields and rejects credential-bearing URLs',()=>{assert.throws(()=>validateSeller({email:'bad'}),{status:400});assert.throws(()=>validateSeller({policy:'https://user:pass@example.com'}),{status:400});assert.equal(validateSeller({name:'  Edital  '}).name,'Edital')});
test('V9.1 settings form invokes persistence and reports success',async()=>{const calls=[],notices=[];globalThis.document={getElementById:()=>null};try{const ui=createAdmin({request:async(r,b)=>{calls.push({r,b});return {ok:true}},toast:x=>notices.push(x)});assert.equal(await ui.submit('v91-store-settings',{name:'Edital'}),true);assert.equal(calls[0].r,'admin/store-settings');assert.equal(notices[0],'Configurações salvas.')}finally{delete globalThis.document}});
test('V9.1 revoke other sessions calls backend and distinguishes zero revoked',async()=>{const calls=[],notices=[];globalThis.document={getElementById:()=>null};globalThis.confirm=()=>true;try{const ui=createAdmin({request:async(r,b)=>{calls.push({r,b});return {revoked:0}},toast:x=>notices.push(x)});assert.equal(await ui.act('v9-revoke-all',''),true);assert.deepEqual(calls[0],{r:'security/revoke',b:{all:true}});assert.match(notices[0],/Nenhuma outra sessão/)}finally{delete globalThis.document;delete globalThis.confirm}});
test('publicação em massa deixa a navegação livre durante o pedido', {timeout:1500}, async()=>{
 const selection={id:session,active:false,materials:[{id:user}]};
 const calls=[];
 let finish,notify;
 const response=new Promise(resolve=>{finish=resolve});
 const notice=new Promise(resolve=>{notify=resolve});
 globalThis.document={querySelector:()=>null,getElementById:()=>null};
 globalThis.confirm=()=>true;
 try{
  const ui=createAdmin({
   request:(route,body)=>{calls.push({route,body});return response},
   toast:notify,getAdmin:()=>({products:[selection]}),refreshCatalog:async()=>{}
  });
  ui.selectPublication({value:session,checked:true});
  assert.equal(await ui.act('v9-publish-selected',''),true);
  assert.equal(selection.active,false);
  assert.deepEqual(calls,[{route:'admin/product-visibility',body:{products:[session],active:true}}]);
  finish({products:[{id:session,active:true}],skipped:[]});
  await notice;
  assert.equal(selection.active,true);
 }finally{
  delete globalThis.document;
  delete globalThis.confirm;
 }
});
test('selecionar todos marca os rascunhos visíveis e acompanha seleção parcial',()=>{
 const all={};
 const publish={};
 const drafts=[{value:user,checked:false},{value:session,checked:false}];
 globalThis.document={
  getElementById:id=>({'v93-publish-all':all,'v93-publish-selected':publish})[id],
  querySelectorAll:selector=>{
   assert.equal(selector,'.v93-product:not([hidden]) [data-v9-publish-select]');
   return drafts;
  }
 };
 try{
  const ui=createAdmin({});
  drafts[0].checked=true;
  ui.selectPublication(drafts[0]);
  assert.equal(all.indeterminate,true);
  assert.equal(all.checked,false);
  ui.selectAllPublication(true);
  assert.deepEqual(drafts.map(item=>item.checked),[true,true]);
  assert.equal(all.indeterminate,false);
  assert.equal(all.checked,true);
  assert.equal(publish.textContent,'Publicar selecionados (2)');
  ui.selectAllPublication(false);
  assert.deepEqual(drafts.map(item=>item.checked),[false,false]);
  assert.equal(publish.disabled,true);
 }finally{
  delete globalThis.document;
 }
});
test('link de biblioteca nunca autoriza o painel mesmo para e-mail de administrador',async()=>{
 const {v}=fixture();
 await assert.rejects(v.guard({id:user},token({amr:[{method:'otp'}]}),{method:'POST'},true),{status:403});
});
