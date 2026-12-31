import test from 'node:test';
import assert from 'node:assert/strict';
import {clientServices} from '../lib/clients.mjs';
import {clientsPanel} from '../public/clients.mjs';
const id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',addr='comprador@example.com',why='Atendimento autorizado';
function fixture(info,mail=true){
 const sent=[],authCalls=[],actions=[],rates=[];
 const services=clientServices({env:{SUPABASE_SERVICE_ROLE_KEY:'test',RESEND_API_KEY:mail?'test':'',EDB_PURCHASE_EMAIL_FROM:'example@example.com'},
  appUrl:()=>new URL('https://example.com'),sb:()=> 'https://test.supabase.co',currentMode:()=>'test',email:x=>x,uuid:x=>x,reason:x=>x,
  rpc:async (name,d)=>{if(name==='edb_library_identity')return info;actions.push(d.p_action);return {email:addr}},
  http:async (url,opts)=>{const b=JSON.parse(opts.body);sent.push([url,b]);if(opts.method==='DELETE'&&b.should_soft_delete)info.id=null;return {hashed_token:'a'.repeat(46),id}},
  auth:async (...args)=>authCalls.push(args),v9:{take:async (...args)=>rates.push(args)}});
 return {services,sent,actions,authCalls,rates};
}
test('mesma resposta pública para cadastro, compra avulsa, desconhecido, admin e bloqueio',async()=>{
 const results=[];
 for(const [info,send] of [[{paid:true},true],[{registered:true},true],[{},false],[{admin:true,registered:true},false],[{blocked:true,paid:true},false]]){
  const {services,sent,rates}=fixture(info);
  results.push(JSON.stringify(await services.requestLink({headers:{}},{email:addr})));
  assert.equal(rates.length,2);assert.equal(sent.length,send?2:0);
  if(send){assert.equal(sent[1][1].to[0],addr);assert.match(sent[1][1].text,/purchase_access=1#token_hash=/)}
 }
 assert.equal(new Set(results).size,1);assert.doesNotMatch(results[0],/token_hash/);
});
test('envio alternativo usa desafio PKCE e chave sem e-mail',async()=>{
 const {services,authCalls}=fixture({paid:true},false);
 await services.requestLink({headers:{}},{email:addr});
 const url=new URL(decodeURIComponent(authCalls[0][0].split('redirect_to=')[1]));
 assert.ok(url.searchParams.get('library_key'));assert.equal(url.href.includes(addr),false);
 assert.equal(authCalls[0][2].code_challenge_method,'s256');
});
test('cadastro não dispara e-mail até o convite, nem grava senha',async()=>{
 const {services,sent,actions}=fixture({});
 await services.manage('admin',{action:'register',email:addr,reason:why});
 assert.deepEqual(actions,['register']);assert.equal(sent.length,1);assert.deepEqual(sent[0][1],{email:addr,email_confirm:false});
});
test('exclusão requer confirmação e só conclui após o provedor',async()=>{
 const {services,actions,sent}=fixture({id,registered:true});
 const data={action:'delete',id,reason:why,confirm:addr};
 await assert.rejects(services.manage('admin',data));assert.equal(actions.length,0);
 await services.manage('admin',{...data,ack:'EXCLUIR'});
 assert.equal(sent[0][1].should_soft_delete,true);assert.deepEqual(actions,['delete','finish']);
});
test('cortesia com prazo passado é rejeitada sem alterar o acesso',async()=>{
 const {services,actions}=fixture({});
 await assert.rejects(services.manage('admin',{action:'grant',id,product:id,expires:'2020-01-01',reason:why}));
 assert.equal(actions.length,0);
});
test('ações do painel, histórico e confirmação de exclusão',async()=>{
 const root={isConnected:true};globalThis.document={getElementById:()=>root};
 try{
  let html='';
  const ui=clientsPanel({getAdmin:()=>({products:[]}),modal:x=>html=x,request:async(_,d)=>d.action==='list'?[{id,email:addr}]:{orders:[],downloads:[],grants:[]},esc:String,table:(_,rows)=>rows.flat().join(' '),btn:(_,a)=>a,date:String,cash:String,placeholder:()=>''});
  await ui.load();assert.match(root.innerHTML,/client-view/);
  await ui.act('view',id);assert.match(html,/client-grant/);assert.match(html,/client-sessions/);
  await ui.act('delete',id);assert.match(html,/EXCLUIR/);
  await assert.rejects(ui.submit('delete',{confirm:'outro@example.com'},id));
 }finally{delete globalThis.document}
});
test('novos formulários têm botão explícito para o controlador de envio',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const [name,form] of [['app.js','library-link'],['app.js','recover'],['clients.mjs','client-find']]){
  const source=await readFile(new URL('../public/'+name,import.meta.url),'utf8');
  const markup=source.split('data-form="'+form+'"')[1].split('</form>')[0];
  assert.match(markup,/<button [^>]*type="submit"/);
  assert.doesNotMatch(markup,/name="password"/);
 }
});
