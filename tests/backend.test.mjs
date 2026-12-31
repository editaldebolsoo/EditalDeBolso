import test from 'node:test';import assert from 'node:assert/strict';import {createHash,createHmac} from 'node:crypto';import {createBackend} from '../lib/backend.mjs';
const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',product='cccccccc-cccc-4ccc-8ccc-cccccccccccc',order='dddddddd-dddd-4ddd-8ddd-dddddddddddd',material='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',key='ffffffff-ffff-4fff-8fff-ffffffffffff';
const mpOrder='ORDTST01KS5AJ6HTK2HRQ3XJ3C2JCKP9';
const mpLink='https://www.mercadopago.com.br/checkout/v1/redirect?order_id='+mpOrder;
const token='e30.'+Buffer.from(JSON.stringify({sub:user,amr:[{method:'password'}],session_id:key,exp:Math.floor(Date.now()/1000)+3600,aal:'aal1'})).toString('base64url')+'.test';
const env={EDB_ADMIN_MFA_REQUIRED:'false',APP_URL:'https://edital.example.com',SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'secret-service',SUPABASE_PUBLISHABLE_KEY:'public-key',MP_ACCESS_TOKEN:'mp-token',MP_WEBHOOK_SECRET:'webhook-secret',MP_COLLECTOR_ID:'123',PAYMENTS_ENABLED:'true',MP_MODE:'test'};
const response=(data,status=200)=>new Response(data===null?null:JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
function fixture({liveReminder=false,edge=false,missingOrigin=false,isAdmin=false,owned=false,payStatus='processed',amount='19.90',offer=null,linked=false,catalogProducts=[],guestCheckout=false,mail=false}={}){const calls=[],state={access:owned,order:{id:order,customer_id:user,payment_mode:'test',total_cents:1990,payment_status:'pending',access_override:'default',preference_id:linked?mpOrder:null,checkout_url:linked?mpLink:null},audit:[],revoked:false,settings:null,products:structuredClone(catalogProducts)};const fake=async(raw,opts={})=>{const u=new URL(raw),p=u.pathname,b=opts.body?JSON.parse(opts.body):null;calls.push({url:u,body:b,opts});const method=opts.method||'GET';if(p==='/auth/v1/user'&&method==='GET'){if(opts.headers.Authorization!=='Bearer '+token)return response({},401);return response({id:user,email:'aluno@example.com',email_confirmed_at:'2026-12-01'})}if(p==='/auth/v1/signup')return response({},201);if(p==='/auth/v1/otp')return response({});if(p==='/auth/v1/admin/generate_link')return response({hashed_token:'example_token_hash_length_over_32_characters'});if(u.hostname==='api.resend.com'&&p==='/emails')return response({id:other});if(p==='/auth/v1/verify'||p==='/auth/v1/token')return response({access_token:token,refresh_token:'refresh-token',expires_in:3600,user:{id:user,email:'aluno@example.com',email_confirmed_at:'yes'}});if(p.endsWith('/rpc/edb_admin_snapshot'))return response({orders:[],products:[],customers:[],audit:[],webhooks:[],grants:[],admins:[]});if(p.endsWith('/rpc/edb_catalog_action'))return response({ok:true,changed:true});if(p.endsWith('/rpc/edb_rate_take'))return response(true);if(p.endsWith('/rpc/edb_session_status'))return response({active:!state.revoked,admin:isAdmin,aal:'aal1',factors:[]});if(p==='/rest/v1/edb_security_log'||p==='/rest/v1/edb_download_log')return response(null,201);if(p.endsWith('/rpc/edb_logout_session')){state.revoked=isAdmin;return response(isAdmin)}if(p==='/auth/v1/logout')return response(null,204);if(p==='/rest/v1/edb_store_settings'){if(method==='POST'){state.settings=b;return response(null,201)}return response(state.settings?[state.settings]:[])}if(p==='/rest/v1/admins')return response(isAdmin?[{user_id:user}]:[]);if(p==='/rest/v1/customers')return response(method==='GET'?[{id:user}]:null,method==='GET'?200:201);if(p.endsWith('/rpc/accessible_products'))return response(state.access?[{product_id:product}]:[]);if(p.endsWith('/rpc/edb_admin_order_origin'))return response({ip:'2001:db8::7',recorded_at:'2026-12-31T10:00:00Z'});
 if(p.endsWith('/rpc/edb_reminder'))return response({});
 if(p.endsWith('/rpc/edb_coupon')){
  if(b.p_code!=='EDB2222222222')return response({ok:false});
  if(!b.p_args)return response({ok:true,subtotal:1990,discount:199,net:1791});
  if(b.p_args.net!==1791)return response({ok:false});
  Object.assign(state.order,{total_cents:1791,guest_email:b.p_args.p_email,customer_id:b.p_args.p_email?null:user});
  return response({id:order,ok:true});
 }
 if(p.endsWith('/rpc/edb_checkout_origin')&&missingOrigin)return response({},404);
 if(p.endsWith('/rpc/edb_checkout_origin')||p.endsWith('/rpc/create_checkout')||p.endsWith('/rpc/edb_create_offer_checkout')||p.endsWith('/rpc/edb_create_guest_checkout')){
 if(p.endsWith('/rpc/edb_create_guest_checkout')||(p.endsWith('/rpc/edb_checkout_origin')&&b.p_email))Object.assign(state.order,{guest_email:b.p_email,guest_checkout_key:b.p_key,customer_id:null});
 if(offer)state.order.total_cents=b.p_products.includes(offer.id)?1990+offer.price_cents:1990;
 return response(order)
}if(p==='/rest/v1/orders'&&method==='PATCH'){
 if(u.searchParams.get('select')==='guest_email'){
  if(state.order.payment_status!=='approved'||!state.order.guest_email)return response([]);
  Object.assign(state.order,b);return response([{guest_email:state.order.guest_email}]);
 }
 Object.assign(state.order,b);return response(null,204)
}if(p==='/rest/v1/orders')return response([state.order]);if(p==='/rest/v1/order_items'){
 const lines=[{product_id:product,title:'Resumo',price_cents:state.order.total_cents===1791?1791:1990}];
 if(offer&&state.order.total_cents>1990)lines.push({product_id:offer.id,title:offer.name,price_cents:offer.price_cents});
 return response(lines)
}
 if(p==='/storage/v1/object/authenticated/materials/'+product+'/file.pdf'&&method==='GET')return new Response('%PDF-test');
 if(p==='/storage/v1/object/sign/materials'&&method==='POST'){
  return response(b.paths.map(path=>({path,signedURL:'/object/sign/materials/'+path+'?token=short'})).reverse());
 }
 if(p==='/v1/orders'&&method==='POST'){
  return response({id:liveReminder?mpOrder.replace('TST',''):mpOrder,type:b.type,processing_mode:b.processing_mode,external_reference:b.external_reference,user_id:'123',currency:'BRL',total_amount:b.total_amount,checkout_url:mpLink},201);
 }
 if(p==='/v1/orders/'+mpOrder){
  return response({id:mpOrder,type:'online',processing_mode:'manual',external_reference:order,user_id:'123',currency:'BRL',total_amount:amount,total_paid_amount:amount,status:payStatus,status_detail:payStatus==='processed'?'accredited':payStatus,last_updated_date:'2026-12-23T10:00:00Z'});
 }
 if(p.endsWith('/rpc/edb_claim_guest_orders'))return response(1);if(p.endsWith('/rpc/record_payment')){state.order.payment_status=b.p_status;state.access=b.p_status==='approved';return response(b.p_status)}if(p==='/rest/v1/audit_log'){state.audit.push(...(Array.isArray(b)?b:[b]));return response(null,201)}if(p==='/rest/v1/webhook_log'){state.audit.push(b);return response(null,201)}if(p==='/rest/v1/materials')return response(u.searchParams.has('product_id')&&u.searchParams.get('product_id')!=='eq.'+product?[]:[{id:material,product_id:product,name:'Resumo.pdf',storage_path:product+'/file.pdf'}]);if(p.startsWith('/storage/v1/object/sign/'))return response({signedURL:'/object/sign/materials/test.pdf?token=short'});if(p.endsWith('/rpc/set_order_access')){state.order.access_override=b.p_override;state.audit.push(b);return response(null)}if(p.endsWith('/rpc/set_direct_grant')){state.audit.push(b);return response(null)}if(p==='/rest/v1/products'){
 if(u.searchParams.has('materials.retired_at')&&u.searchParams.get('id')==='in.('+product+')')return response(state.products.filter(p=>p.id===product));
 if(u.searchParams.get('order')==='created_at.desc'&&u.searchParams.get('edb_preview_assets.kind')==='eq.cover')return response(state.products);
 if(u.searchParams.get('id')?.startsWith('in.(')&&u.searchParams.get('select')?.startsWith('id,active')){
  const selected=u.searchParams.get('id').slice(4,-1).split(',');
  const results=state.products.filter(row=>selected.includes(row.id)&&!row.archived_at&&!row.deleted_at&&(!u.searchParams.has('active')||u.searchParams.get('active')==='eq.'+row.active));
  if(method==='PATCH')return response(results.map(row=>({id:row.id,active:(row.active=b.active)})));
  return response(results);
 }
 if(!offer)return response([]);
 if(u.searchParams.get('id')==='eq.'+product)return response([{id:product,name:'Resumo',price_cents:1990,landing:{bump_product_ids:[offer.id]},materials:[{id:material}]}]);
 if(u.searchParams.get('id')==='in.('+offer.id+')')return response([offer]);
 return response([])
}throw Error('Unexpected route: '+raw)};if(liveReminder)state.order.payment_mode='live';const backend=createBackend({...env,...(liveReminder?{MP_MODE:'live',APP_URL:'https://editaldebolso.lbthub.com',VERCEL_ENV:'production',SELLER_NAME:'Demo',SELLER_DOCUMENT:'demo',SELLER_ADDRESS:'demo',SUPPORT_EMAIL:'shop@example.org',POLICY_URL:'https://example.org'}:{}),VERCEL:edge?'1':undefined,EDB_GUEST_CHECKOUT_ENABLED:guestCheckout===null?undefined:String(guestCheckout),...(mail?{RESEND_API_KEY:'test-resend',EDB_PURCHASE_EMAIL_FROM:'Edital de Bolso <compras@example.com>'}:{})},fake);return {state,calls,backend};}
const req=(route,body,headers={})=>({url:'/api/'+route,method:body===undefined?'GET':'POST',body,headers:{origin:env.APP_URL,'content-type':'application/json',cookie:'edb_at='+token,...headers}});
function webhook(body={type:'order',data:{id:mpOrder}},queryId=mpOrder){
 const ts=String(Math.floor(Date.now()/1000)),rid='request';
 const hash=createHmac('sha256',env.MP_WEBHOOK_SECRET).update(`id:${queryId.toLowerCase()};request-id:${rid};ts:${ts};`).digest('hex');
 return req('webhook?data.id='+queryId+'&type=order',body,{'x-request-id':rid,'x-signature':`ts=${ts},v1=${hash}`});
}
test('sem credenciais: loja não recebe pedidos, catálogo vazio e health informa bloqueio',async()=>{const b=createBackend({APP_URL:'http://localhost:3000'},async()=>{throw Error('never')});const h=await b.dispatch(req('health'));assert.equal(h.data.databaseConfigured,false);assert.equal(h.data.paymentsEnabled,false);assert.deepEqual((await b.dispatch(req('catalog'))).data,[]);await assert.rejects(()=>b.dispatch({...req('checkout',{products:[product],key}),headers:{origin:'http://localhost:3000','content-type':'application/json'}}),{status:503})});
test('CSRF bloqueado antes de consultar serviços',async()=>{const f=fixture();await assert.rejects(()=>f.backend.dispatch(req('checkout',{products:[product],key},{origin:'https://attacker.example'})),{status:403});assert.equal(f.calls.length,0)});
test('login devolve cookies HttpOnly, Secure e não devolve tokens no JSON',async()=>{const f=fixture({isAdmin:true});const r=await f.backend.dispatch(req('login',{email:'aluno@example.com',password:'valid-password'}));assert.equal(r.data.email,'aluno@example.com');assert.equal(r.data.access_token,undefined);assert.equal(r.cookies.length,2);r.cookies.forEach(c=>{assert.match(c,/HttpOnly/);assert.match(c,/Secure/)})});
test('checkout ignora preço enviado pelo navegador e usa pedido/itens persistidos',async()=>{const f=fixture();const r=await f.backend.dispatch(req('checkout',{products:[product],key,total_cents:1}));assert.equal(r.status,201);assert.equal(r.data.url,mpLink);assert.equal(f.state.order.preference_id,mpOrder);const c=f.calls.find(x=>x.url.pathname==='/v1/orders');assert.equal(c.body.items[0].unit_price,'19.90');assert.equal(c.body.total_amount,'19.90');assert.equal(c.opts.headers['X-Idempotency-Key'],order);assert.equal(c.body.external_reference,order);assert.equal(f.calls.find(x=>x.url.pathname.endsWith('create_checkout')).body.p_mode,'test');assert.equal(f.state.order.payment_status,'pending');assert.equal(f.state.access,false)});
test('compra individual envia o material e o adicional selecionado no mesmo pedido do Mercado Pago',async()=>{
 const offer={id:other,name:'Simulado complementar',price_cents:1000,materials:[{id:material}]};
 const f=fixture({offer});
 const result=await f.backend.dispatch(req('checkout',{products:[product,offer.id],primary:product,expected_total_cents:2990,key}));
 assert.equal(result.status,201);
 const remoteOrder=f.calls.find(call=>call.url.pathname==='/v1/orders');
 assert.deepEqual(remoteOrder.body.items.map(item=>[item.title,item.unit_price]),[['Resumo','19.90'],[offer.name,'10.00']]);
 assert.equal(remoteOrder.body.total_amount,'29.90');
});

test('compra individual recusa adicional indisponível ou preço desatualizado antes de cobrar',async()=>{
 const offer={id:other,name:'Simulado complementar',price_cents:1000,materials:[{id:material}]};
 for(const [extra,total] of [[material,2990],[offer.id,1990]]){
  const f=fixture({offer});
  await assert.rejects(()=>f.backend.dispatch(req('checkout',{products:[product,extra],primary:product,expected_total_cents:total,key})),{status:409});
  assert.ok(!f.calls.some(call=>call.url.pathname.endsWith('/create_checkout')||call.url.pathname==='/v1/orders'));
 }
});

test('registra o principal e os adicionais exibidos mesmo quando o pedido leva só o principal',async()=>{
 const offer={id:other,name:'Simulado complementar',price_cents:1000,materials:[{id:material}]};
 const f=fixture({offer});
 const result=await f.backend.dispatch(req('checkout',{
  products:[product],primary:product,offered_products:[offer.id],expected_total_cents:1990,key
 }));
 assert.equal(result.status,201);
 const snapshot=f.calls.find(call=>call.url.pathname.endsWith('/edb_create_offer_checkout'));
 assert.equal(snapshot.body.p_primary,product);
 assert.deepEqual(snapshot.body.p_offers,[offer.id]);
 assert.deepEqual(snapshot.body.p_products,[product]);
 const remoteOrder=f.calls.find(call=>call.url.pathname==='/v1/orders');
 assert.deepEqual(remoteOrder.body.items.map(item=>item.title),['Resumo']);
});

test('uma oferta alterada não registra exposição incorreta nem cria pedido no Mercado Pago',async()=>{
 const offer={id:other,name:'Simulado complementar',price_cents:1000,materials:[{id:material}]};
 const f=fixture({offer});
 await assert.rejects(()=>f.backend.dispatch(req('checkout',{
  products:[product],primary:product,offered_products:[material],expected_total_cents:1990,key
 })),{status:409});
 assert.ok(!f.calls.some(call=>call.url.pathname.endsWith('/edb_create_offer_checkout')||call.url.pathname==='/v1/orders'));
});

test('retry reutiliza o pedido salvo no Mercado Pago',async()=>{const f=fixture();for(let i=0;i<2;i++)await f.backend.dispatch(req('checkout',{products:[product],key}));assert.equal(f.calls.filter(x=>x.url.pathname==='/v1/orders').length,1)});
test('webhook assinado consulta MP e grava aprovação; download só depois da aprovação',async()=>{const f=fixture({linked:true});await assert.rejects(()=>f.backend.dispatch(req('download',{material})),{status:403});await f.backend.dispatch(webhook(undefined,mpOrder.toLowerCase()));assert.equal(f.state.order.payment_status,'approved');const d=await f.backend.dispatch(req('download',{material}));assert.equal(d.contentType,'application/pdf');assert.match(d.cacheControl,/no-store/);assert.equal(await new Response(d.stream).text(),'%PDF-test');assert.ok(!f.calls.some(c=>c.url.pathname.includes('/object/sign/')));assert.equal(f.calls.find(c=>c.url.pathname==='/rest/v1/edb_download_log').body.material_id,material)});
test('assinatura falsificada e valor divergente não liberam material',async()=>{const f=fixture({amount:'1.00',linked:true});const r=webhook();r.headers['x-signature']='bad';await assert.rejects(()=>f.backend.dispatch(r),{status:401});assert.equal(f.calls.length,0);await assert.rejects(()=>f.backend.dispatch(webhook()),{status:422});assert.equal(f.state.access,false);assert.ok(f.state.audit.some(x=>x.outcome==='error:422'))});
test('estorno não gera acesso (mock de estado persistido)',async()=>{const f=fixture({payStatus:'refunded',owned:true,linked:true});await f.backend.dispatch(webhook());assert.equal(f.state.order.payment_status,'refunded');await assert.rejects(()=>f.backend.dispatch(req('download',{material})),{status:403})});
test('webhook só grava a order vinculada ao pedido local',async()=>{
 const f=fixture();
 await f.backend.dispatch(webhook());
 assert.equal(f.state.access,false);
 f.state.order.preference_id=mpOrder.slice(0,-1)+'8';
 await assert.rejects(()=>f.backend.dispatch(webhook()),{status:422});
 assert.ok(!f.calls.some(call=>call.url.pathname.endsWith('/record_payment')));
});
test('consulta administrativa aceita o ID da Orders API',async()=>{
 const f=fixture({isAdmin:true,linked:true});
 await assert.rejects(()=>f.backend.dispatch(req('admin/payment-lookup',{payment:'100'})),{status:400});
 const result=await f.backend.dispatch(req('admin/payment-lookup',{payment:mpOrder.toLowerCase()}));
 assert.deepEqual(result.data,{status:'approved',order});
 assert.equal(f.state.audit.at(-1).payment_id,mpOrder);
});
test('sem login, sem downloads e sem admin',async()=>{const f=fixture();for(const [route,body] of [['download',{material}],['admin/dashboard',undefined]])await assert.rejects(()=>f.backend.dispatch(req(route,body,{cookie:''})),{status:401})});
test('aluno comum não pode liberar manualmente nem consultar admin',async()=>{const f=fixture();for(const [route,body] of [['admin/order-access',{order,override:'grant',reason:'Falha na entrega'}],['admin/direct-grant',{email:'aluno@example.com',product,active:true,reason:'Falha na entrega'}],['admin/dashboard',undefined]])await assert.rejects(()=>f.backend.dispatch(req(route,body)),{status:403});assert.equal(f.state.audit.length,0)});
test('admin libera, bloqueia e restaura pedido, registrando motivo sem alterar financeiro',async()=>{const f=fixture({isAdmin:true});for(const override of ['grant','block','default']){await f.backend.dispatch(req('admin/order-access',{order,override,reason:'Atendimento conferido'}));assert.equal(f.state.order.access_override,override);assert.equal(f.state.order.payment_status,'pending')}assert.equal(f.state.audit.length,3);await assert.rejects(()=>f.backend.dispatch(req('admin/order-access',{order,override:'grant',reason:'x'})),{status:400})});
test('concessão direta isola ambiente e envia responsável e justificativa',async()=>{const f=fixture({isAdmin:true});await f.backend.dispatch(req('admin/direct-grant',{email:'aluno@example.com',product,active:true,reason:'Atendimento autorizado'}));assert.deepEqual(f.state.audit[0],{p_actor:user,p_customer:user,p_product:product,p_active:true,p_reason:'Atendimento autorizado',p_mode:'test'})});
test('cliente não consulta pedido alheio; conciliador autorizado recupera pagamento',async()=>{const f=fixture({linked:true});f.state.order.customer_id=other;await assert.rejects(()=>f.backend.dispatch(req('reconcile',{order})),{status:403});f.state.order.customer_id=user;const r=await f.backend.dispatch(req('reconcile',{order}));assert.equal(r.data.status,'approved');assert.equal(r.data.checked,1)});
test('lote lista apenas PDFs autorizados sem emitir links ou registrar leitura antecipada',async()=>{
 const files=[{id:material,name:'Volume 1.pdf',storage_path:'privado/primeiro.pdf'},{id:other,name:'Volume 2.pdf',storage_path:'privado/segundo.pdf'}];
 const f=fixture({owned:true,catalogProducts:[{id:product,name:'Coleção',materials:files}]});
 await assert.rejects(()=>f.backend.dispatch(req('library/downloads',{all:true},{cookie:''})),{status:401});
 await assert.rejects(()=>f.backend.dispatch(req('library/downloads',{product:other})),{status:403});
 assert.equal(f.calls.filter(c=>c.url.pathname==='/storage/v1/object/sign/materials').length,0);
 const {data}=await f.backend.dispatch(req('library/downloads',{product}));
 assert.equal(data.name,'Coleção');
 assert.deepEqual(data.files.map(file=>[file.name,file.id]),[['Volume 1.pdf',material],['Volume 2.pdf',other]]);
 assert.ok(data.files.every(file=>!('storage_path' in file)&&!('url' in file)));
 assert.ok(!f.calls.some(c=>c.url.pathname.includes('/object/sign/')||c.url.pathname.endsWith('/edb_download_log')));
 const all=await f.backend.dispatch(req('library/downloads',{all:true}));
 assert.deepEqual(all.data.files,data.files);
});
test('cron protegido por segredo',async()=>{const f=fixture();await assert.rejects(()=>f.backend.dispatch(req('cron/reconcile')),{status:401})});

test('retomada de pedido exige titularidade, ambiente e pagamento não concluído',async()=>{const f=fixture({linked:true});const r=await f.backend.dispatch(req('resume-checkout',{order}));assert.equal(r.data.url,f.state.order.checkout_url);f.state.order.customer_id=other;await assert.rejects(()=>f.backend.dispatch(req('resume-checkout',{order})),{status:403});f.state.order.customer_id=user;f.state.order.payment_status='approved';await assert.rejects(()=>f.backend.dispatch(req('resume-checkout',{order})),{status:409});f.state.order.payment_status='pending';f.state.order.payment_mode='live';await assert.rejects(()=>f.backend.dispatch(req('resume-checkout',{order})),{status:409})});

test('login administrativo exige permissão antes de emitir cookies',async()=>{const f=fixture();await assert.rejects(()=>f.backend.dispatch(req('login',{email:'aluno@example.com',password:'valid-password',adminOnly:true})),{status:403});const a=fixture({isAdmin:true});const r=await a.backend.dispatch(req('login',{email:'aluno@example.com',password:'valid-password',adminOnly:true}));assert.equal(r.status,200);assert.equal(r.cookies.length,2)});

test('V9.1 logout persists revocation and old admin token can no longer be used',async()=>{const f=fixture({isAdmin:true});const r=await f.backend.dispatch(req('logout',{}));assert.equal(r.data.revoked,true);assert.ok(r.cookies.every(c=>c.includes('Max-Age=0')));assert.equal(f.state.revoked,true);assert.ok(f.calls.some(x=>x.url.pathname.endsWith('/rpc/edb_logout_session')));await assert.rejects(()=>f.backend.dispatch(req('me')),{status:401})});
test('V9.1 settings save with admin authorization and reach public health',async()=>{const f=fixture({isAdmin:true});const data={name:'Editora Teste',document:'',email:'support@example.com',address:'',policy:'https://example.com/privacy'};await f.backend.dispatch(req('admin/store-settings',data));const r=await f.backend.dispatch(req('admin/store-settings'));assert.equal(r.data.name,data.name);assert.equal((await f.backend.dispatch(req('health'))).data.seller.email,data.email);await assert.rejects(()=>f.backend.dispatch(req('admin/store-settings',{...data,policy:'javascript:alert(1)'})),{status:400});await assert.rejects(()=>fixture().backend.dispatch(req('admin/store-settings',data)),{status:403})});

test('V9.3 dashboard uses one snapshot and no profile write',async()=>{const f=fixture({isAdmin:true});const r=await f.backend.dispatch(req('admin/dashboard'));assert.deepEqual(r.data.products,[]);assert.equal(f.calls.filter(x=>x.url.pathname.endsWith('/rpc/edb_admin_snapshot')).length,1);assert.equal(f.calls.filter(x=>x.url.pathname.endsWith('/customers')).length,0)});
test('V9.3 archive and trash require admin and exact confirmation',async()=>{const f=fixture({isAdmin:true});await assert.rejects(()=>f.backend.dispatch(req('admin/catalog-action',{product,action:'trash',confirmation:'CONFIRMAR'})),{status:400});await assert.rejects(()=>fixture().backend.dispatch(req('admin/catalog-action',{product,action:'archive',confirmation:'CONFIRMAR'})),{status:403});const r=await f.backend.dispatch(req('admin/catalog-action',{product,action:'archive',confirmation:'CONFIRMAR'}));assert.equal(r.data.ok,true);const call=f.calls.find(x=>x.url.pathname.endsWith('/rpc/edb_catalog_action'));assert.equal(call.body.p_actor,user);assert.equal(call.body.p_action,'archive');assert.equal(call.body.p_product,product);});


test('publicação em massa atualiza só os rascunhos elegíveis com PDF',async()=>{
 const f=fixture({isAdmin:true,catalogProducts:[
  {id:product,active:false,materials:[{id:material}]},
  {id:other,active:false,materials:[]},
  {id:order,active:false,archived_at:'2026-12-26',materials:[{id:material}]}
 ]});
 const result=await f.backend.dispatch(req('admin/product-visibility',{products:[product,other,order],active:true}));
 assert.deepEqual(result.data,{products:[{id:product,active:true}],skipped:[other,order]});
 assert.equal(f.calls.filter(call=>call.url.pathname==='/rest/v1/products'&&call.opts.method==='PATCH').length,1);
 assert.ok(!f.calls.some(call=>call.url.pathname==='/rest/v1/customers'));
 const retry=await f.backend.dispatch(req('admin/product-visibility',{products:[product],active:true}));
 assert.deepEqual(retry.data,{products:[{id:product,active:true}],skipped:[]});
 assert.equal(f.calls.filter(call=>call.url.pathname==='/rest/v1/products'&&call.opts.method==='PATCH').length,1);
});
test('prévia privada exige administrador e anexo do material selecionado',async()=>{
 const route='admin/material-preview?product='+product+'&material='+material;
 const regular=fixture();
 await assert.rejects(()=>regular.backend.dispatch(req(route)),{status:403});
 const f=fixture({isAdmin:true});
 await assert.rejects(()=>f.backend.dispatch(req('admin/material-preview?product='+other+'&material='+material)),{status:404});
 assert.ok(!f.calls.some(call=>call.url.pathname.startsWith('/storage/v1/object/sign/')));
 const preview=await f.backend.dispatch(req(route));
 assert.equal(preview.data.name,'Resumo.pdf');
 assert.match(preview.data.url,/^https:\/\/project\.supabase\.co\/storage\/v1\/object\/sign\/materials\//);
 assert.equal(f.calls.find(call=>call.url.pathname.startsWith('/storage/v1/object/sign/')).body.expiresIn,120);
});


test('catálogo retorna a capa cadastrada e mantém materiais sem capa',async()=>{
 const f=fixture({catalogProducts:[
  {id:product,name:'Resumo visual',edb_preview_assets:[{id:material,kind:'cover'}]},
  {id:other,name:'Simulado',edb_preview_assets:[]}
 ]});
 const result=await f.backend.dispatch(req('catalog'));
 assert.deepEqual(result.data,[
  {id:product,name:'Resumo visual',cover_url:'/api/preview?product='+product+'&asset='+material+'&display=1'},
  {id:other,name:'Simulado',cover_url:null}
 ]);
});
test('health identifica a chave de habilitação em vez de confundir com o modo',async()=>{
 const b=createBackend({...env,PAYMENTS_ENABLED:'false'},async()=>response([]));
 const off=await b.dispatch(req('health'));
 assert.equal(off.data.mode,'test');
 assert.equal(off.data.paymentsStatus,'disabled');
 assert.equal(off.data.paymentsEnabled,false);
 const incomplete=createBackend({...env,MP_WEBHOOK_SECRET:''},async()=>response([]));
 assert.equal((await incomplete.dispatch(req('health'))).data.paymentsStatus,'configuration_required');
 assert.equal((await fixture().backend.dispatch(req('health'))).data.paymentsStatus,'ready');
});


test('clientes não podem criar senha ou entrar por senha',async()=>{
 const f=fixture();
 const data={email:'cliente@example.com',password:'valid-password'};
 await assert.rejects(f.backend.dispatch(req('signup',data)),{status:410});
 await assert.rejects(f.backend.dispatch(req('login',data)),{status:403});
 assert.ok(!f.calls.some(c=>c.url.pathname==='/auth/v1/signup'));
});



test('visitante cria pedido com e-mail e adicional sem autenticação ou envio prévio',async()=>{
 const offer={id:other,name:'Combo',price_cents:1000,materials:[{id:material}]};
 const f=fixture({guestCheckout:null,offer,amount:'29.90'});
 const payload={primary:product,products:[product,other],offered_products:[other],expected_total_cents:2990,key,guest_email:' ALUNO@example.com '};
 const started=await f.backend.dispatch(req('checkout',payload,{cookie:''}));
 assert.equal(started.status,201);
 const created=f.calls.find(c=>c.url.pathname.endsWith('/edb_create_guest_checkout'));
 assert.equal(created.body.p_email,'aluno@example.com');
 assert.equal(f.state.order.customer_id,null);
 assert.ok(!f.calls.some(c=>c.url.pathname.startsWith('/auth/v1/')));
 const payment=f.calls.find(c=>c.url.pathname==='/v1/orders');
 assert.equal(payment.body.payer.email,'aluno@example.com');
 assert.equal(payment.body.total_amount,'29.90');
 assert.match(payment.body.config.online.success_url,/guest=1&order=/);
 assert.match(payment.body.config.online.pending_url,/guest=1&order=/);
 await f.backend.dispatch(webhook());
 await f.backend.dispatch(webhook());
 const sent=f.calls.filter(c=>c.url.pathname==='/auth/v1/otp');
 assert.equal(sent.length,1);
 assert.equal(sent[0].body.email,'aluno@example.com');
 assert.equal(sent[0].url.searchParams.get('redirect_to'),env.APP_URL+'/?purchase_access=1&order='+order);
 assert.equal(sent[0].body.code_challenge_method,'s256');
 const access=await f.backend.dispatch(req('purchase-access/verify',{code:key,order},{cookie:''}));
 const exchange=f.calls.find(c=>c.url.searchParams.get('grant_type')==='pkce');
 assert.equal(createHash('sha256').update(exchange.body.code_verifier).digest('base64url'),sent[0].body.code_challenge);
 assert.equal(access.cookies.length,2);
 assert.ok(f.state.order.guest_email_sent_at);
 await assert.rejects(()=>f.backend.dispatch(req('library',undefined,{cookie:''})),{status:401});
});
test('confirmação personalizada lista os materiais pagos e contém link de uso único da loja',async()=>{
 const f=fixture({guestCheckout:true,mail:true,linked:true,amount:'29.90',offer:{id:other,name:'Combo <4 bônus>',price_cents:1000}});
 Object.assign(f.state.order,{guest_email:'aluno@example.com',customer_id:null,total_cents:2990});
 await f.backend.dispatch(webhook());
 const authLink=f.calls.find(c=>c.url.pathname==='/auth/v1/admin/generate_link');
 assert.deepEqual(authLink.body,{email:'aluno@example.com',type:'magiclink'});
 const [sent]=f.calls.filter(c=>c.url.hostname==='api.resend.com');
 assert.deepEqual(sent.body.to,['aluno@example.com']);
 assert.equal(sent.body.subject,'[Teste] Compra confirmada | Edital de Bolso');
 assert.ok(sent.body.html.includes(`<img src="${env.APP_URL}/campanha/edital-de-bolso.png" alt="Edital de Bolso"`));
 assert.match(sent.body.html,/<h1[^>]*>Compra confirmada<\/h1>/);
 assert.match(sent.body.html,/Obrigado pela compra\./);
 assert.match(sent.body.text,/Obrigado pela compra\./);
 assert.match(sent.body.html,/>Abrir minha biblioteca<\/a>/);
 assert.match(sent.body.html,/Resumo do pedido/);
 assert.match(sent.body.html,/>Resumo<\/th>/);
 assert.match(sent.body.html,/>Combo &lt;4 bônus&gt;<\/th>/);
 assert.match(sent.body.html,/<strong>R\$\s29,90<\/strong>/);
 assert.match(sent.body.text,/Total pago: R\$\s29,90/);
 const accessUrl=env.APP_URL+'/?purchase_access=1&order='+order+'#token_hash=example_token_hash_length_over_32_characters';
 const orderUrl=env.APP_URL+'/?return=success&guest=1&order='+order;
 for(const url of [accessUrl,orderUrl]){
  assert.ok(sent.body.html.includes(`href="${url.replaceAll('&','&amp;')}"`));
  assert.ok(sent.body.text.includes(url));
 }
 assert.ok(!f.calls.some(c=>c.url.pathname==='/auth/v1/otp'));
 assert.ok(f.state.order.guest_email_sent_at);
});

test('código da compra exige o e-mail correspondente ao pedido aprovado',async()=>{
 const f=fixture({guestCheckout:true,linked:true});
 Object.assign(f.state.order,{guest_email:'outro@example.com',guest_checkout_key:key,customer_id:null,payment_status:'approved'});
 await assert.rejects(()=>f.backend.dispatch(req('purchase-access/verify',{code:key,order},{cookie:''})),{status:400});
 assert.ok(!f.calls.some(c=>c.url.pathname.endsWith('/edb_claim_guest_orders')));
});
test('produção mantém checkout de visitante ativo por padrão e respeita desativação explícita',async()=>{
 const production={...env,MP_MODE:'live',SELLER_NAME:'Edital de Bolso',SELLER_DOCUMENT:'documento',SELLER_ADDRESS:'endereço',SUPPORT_EMAIL:'suporte@example.com',POLICY_URL:'https://edital.example.com/politica.html'};
 const fetcher=async()=>response([]);
 const active=await createBackend(production,fetcher).dispatch(req('health'));
 assert.equal(active.data.guestCheckout,true);
 const inactive=await createBackend({...production,EDB_GUEST_CHECKOUT_ENABLED:'false'},fetcher).dispatch(req('health'));
 assert.equal(inactive.data.guestCheckout,false);
});
test('visitante bloqueado enquanto a compra sem conta está desativada',async()=>{
 const f=fixture();
 await assert.rejects(()=>f.backend.dispatch(req('checkout',{
  products:[product],primary:product,offered_products:[],expected_total_cents:1990,key,guest_email:'cliente@example.com'
 },{cookie:''})),{status:403});
 assert.ok(!f.calls.some(c=>c.url.pathname.endsWith('/edb_create_guest_checkout')));
});
test('pedido de visitante pendente não dispara mensagem de acesso',async()=>{
 const f=fixture({guestCheckout:true,linked:true,payStatus:'created'});
 Object.assign(f.state.order,{guest_email:'aluno@example.com',customer_id:null});
 await f.backend.dispatch(webhook());
 await f.backend.dispatch(req('purchase-access/resend',{email:'aluno@example.com',order},{cookie:''}));
 assert.equal(f.state.order.payment_status,'pending');
 assert.ok(!f.calls.some(c=>c.url.pathname==='/auth/v1/otp'));
});
test('reenvio recupera a aprovação do visitante quando o webhook não foi processado',async()=>{
 const f=fixture({guestCheckout:true,linked:true,mail:true});
 Object.assign(f.state.order,{guest_email:'aluno@example.com',customer_id:null});
 const unmatched=await f.backend.dispatch(req('purchase-access/resend',{email:'outro@example.com',order},{cookie:''}));
 assert.ok(!f.calls.some(c=>c.url.hostname==='api.mercadopago.com'));
 const recovered=await f.backend.dispatch(req('purchase-access/resend',{email:'aluno@example.com',order},{cookie:''}));
 assert.deepEqual(recovered.data,unmatched.data);
 assert.equal(f.state.order.payment_status,'approved');
 assert.ok(f.state.order.guest_email_sent_at);
 assert.equal(f.calls.filter(c=>c.url.hostname==='api.resend.com').length,1);
});
test('link de compra verifica o e-mail antes de associar pedidos ao usuário',async()=>{
 const f=fixture({guestCheckout:true});
 const result=await f.backend.dispatch(req('purchase-access/verify',{token_hash:'example_token_hash_length_over_32_characters'},{cookie:''}));
 const links=f.calls.filter(c=>c.url.pathname==='/auth/v1/verify'||c.url.pathname.endsWith('/edb_claim_guest_orders'));
 assert.deepEqual(links.map(x=>x.url.pathname),['/auth/v1/verify','/rest/v1/rpc/edb_claim_guest_orders']);
 assert.deepEqual(links[1].body,{p_customer:user,p_mode:'test'});
 assert.equal(result.cookies.length,2);
 assert.ok(result.cookies.every(cookie=>cookie.includes('HttpOnly')));
 assert.deepEqual(result.data,{ok:true});
});

test('estorno via webhook invalida inclusive lote preparado antes da notificação',async()=>{
 const f=fixture({linked:true,payStatus:'refunded',owned:true,catalogProducts:[{id:product,name:'Combo',materials:[{id:material,name:'Volume.pdf'}]}]});
 const batch=await f.backend.dispatch(req('library/downloads',{product}));
 await f.backend.dispatch(webhook());
 await f.backend.dispatch(webhook());
 assert.equal(f.state.order.payment_status,'refunded');
 assert.deepEqual((await f.backend.dispatch(req('library?ownership=1'))).data.owned,[]);
 await assert.rejects(f.backend.dispatch(req('download',{material:batch.data.files[0].id})),{status:403});
 await assert.rejects(f.backend.dispatch(req('library/downloads',{product})),{status:403});
 await assert.rejects(f.backend.dispatch(req('library/downloads',{all:true})),{status:404});
 assert.ok(!f.calls.some(c=>c.url.pathname.startsWith('/storage/')));
});
test('ações de clientes exigem permissão administrativa',async()=>{
 const f=fixture();
 for(const action of ['list','history','register','block','invite','delete','sessions','grant']){
  await assert.rejects(f.backend.dispatch(req('admin/clients',{action,id:user})),{status:403});
 }
 assert.ok(!f.calls.some(c=>c.url.pathname.endsWith('edb_client_admin')));
});
test('registros históricos não são consultados por clientes nem por visitantes',async()=>{
 const f=fixture();
 for(const route of ['admin/download-log','admin/security-log','admin/dashboard']){
  await assert.rejects(f.backend.dispatch(req(route,undefined,{cookie:''})),{status:401});
  await assert.rejects(f.backend.dispatch(req(route)),{status:403});
 }
 assert.ok(!f.calls.some(c=>c.url.pathname.endsWith('/edb_admin_history_names')));
});
test('IP de origem vem só da borda e nunca integra a resposta do checkout',async()=>{
 for(const ip of ['203.0.113.7','2001:db8::7','192.0.2.1, 203.0.113.9','invalid']){
  const f=fixture({edge:true,guestCheckout:true,offer:{id:other,name:'Extra',price_cents:1000,materials:[{id:material}]}});
  const data={products:[product,other],key,primary:product,offered_products:[other],expected_total_cents:2990,guest_email:'aluno@example.com',p_ip:'192.0.2.99'};
  const res=await f.backend.dispatch(req('checkout',data,{cookie:'','x-forwarded-for':ip,'cf-connecting-ip':'192.0.2.55'}));
  assert.equal(res.status,201);
  const captured=f.calls.find(c=>c.url.pathname.endsWith('/edb_checkout_origin'));
  assert.equal(captured?.body.p_ip,ip.includes(',')||ip==='invalid'?undefined:ip);
  assert.ok(!JSON.stringify(res.data).includes(ip));
  assert.ok(!JSON.stringify(f.calls.find(c=>c.url.pathname==='/v1/orders').body).includes(ip));
 }
});
test('checkout continua quando a função de origem ainda não existe',async()=>{
 const f=fixture({edge:true,missingOrigin:true});
 assert.equal((await f.backend.dispatch(req('checkout',{products:[product],key},{'x-forwarded-for':'192.0.2.7'}))).status,201);
 assert.equal(f.calls.filter(c=>c.url.pathname==='/v1/orders').length,1);
});
test('consulta do IP exige administrador e usa o ator autenticado',async()=>{
 for(const headers of [{cookie:''},{}]){
  const f=fixture();
  await assert.rejects(f.backend.dispatch(req('admin/order-origin',{order},headers)),e=>[401,403].includes(e.status));
  assert.ok(!f.calls.some(c=>c.url.pathname.endsWith('/edb_admin_order_origin')));
 }
 const f=fixture({isAdmin:true});
 const res=await f.backend.dispatch(req('admin/order-origin',{order,p_actor:other}));
 assert.equal(res.data.origin.ip,'2001:db8::7');
 assert.equal(f.calls.find(c=>c.url.pathname.endsWith('/edb_admin_order_origin')).body.p_actor,user);
 await assert.rejects(f.backend.dispatch(req('admin/order-origin',{order:'invalid'})),e=>e.status===400);
});

test('cupom de visitante ou cliente usa centavos líquidos no pedido e nos itens do Mercado Pago',async()=>{
 for(const guest of [true,false]){
  const f=fixture({guestCheckout:true,offer:{id:other,name:'Extra',price_cents:1000,materials:[{id:material}]}});
  const headers=guest?{cookie:''}:{};
  const data={products:[product],primary:product,offered_products:[other],expected_total_cents:1990,coupon:'EDB2222222222',net_cents:1791,key,...(guest?{guest_email:'aluno@example.com'}:{})};
  const preview=await f.backend.dispatch(req('coupon/quote',data,headers));
  assert.equal(preview.data.discount,199);
  for(const change of [{net_cents:1},{net_cents:1800},{coupon:'EDB9999999999'}]){
   await assert.rejects(f.backend.dispatch(req('checkout',{...data,...change},headers)),e=>e.status===409);
  }
  assert.equal(f.calls.filter(x=>x.url.pathname==='/v1/orders').length,0);
  const result=await f.backend.dispatch(req('checkout',data,headers));
  assert.equal(result.status,201);
  const mp=f.calls.find(x=>x.url.pathname==='/v1/orders').body;
  assert.equal(mp.total_amount,'17.91');assert.equal(mp.items[0].unit_price,'17.91');
  assert.equal(JSON.stringify(mp).includes(data.coupon),false);
 }
});
test('cliente comum não pode cadastrar cupom ou alterar indicadores',async()=>{
 const f=fixture();
 for(const op of ['create','internal','list'])await assert.rejects(f.backend.dispatch(req('admin/commercial',{op})),e=>e.status===403);
 assert.equal(f.calls.some(c=>c.url.pathname.endsWith('/edb_commercial')),false);
});
test('checkout automático respeita recusa, não inclui versões antigas nem reinscreve na retomada',async()=>{
 for(const [choice,eligible] of [[{},false],[{reminder:true},false],[{reminder_notice:'v1'},false],[{reminder_notice:'v1',reminder_declined:true},false],[{reminder_notice:'v1',reminder_declined:false},true]]){
  const f=fixture({liveReminder:true,mail:true});
  const pay=opts=>f.backend.dispatch(req('checkout',{products:[product],key,...opts},{origin:'https://editaldebolso.lbthub.com'}));
  const ops=()=>f.calls.filter(c=>c.url.pathname.endsWith('/rpc/edb_reminder')).map(c=>c.body.p_op);
  assert.equal((await pay(choice)).status,201);
  assert.deepEqual(ops(),eligible?['opt']:[]);
  f.state.order.preference_id=mpOrder.replace('TST','');
  await pay({reminder_notice:'v1',reminder_declined:true});
  await pay({reminder_notice:'v1',reminder_declined:false});
  assert.deepEqual(ops(),eligible?['opt','skip']:['skip']);
 }
});
test('visitante segue ao pagamento com ou sem recusa, sem receber mensagem imediata',async()=>{
 for(const declined of [true,false]){
  const f=fixture({liveReminder:true,guestCheckout:true,mail:true,offer:{id:other,name:'Combo',price_cents:1000,materials:[{id:material}]}});
  const payload={primary:product,products:[product],offered_products:[other],expected_total_cents:1990,key,guest_email:'aluno@example.org',reminder_notice:'v1',reminder_declined:declined};
  const started=await f.backend.dispatch(req('checkout',payload,{cookie:'',origin:'https://editaldebolso.lbthub.com'}));
  assert.equal(started.status,201);
  assert.deepEqual(f.calls.filter(c=>c.url.pathname.endsWith('/rpc/edb_reminder')).map(c=>c.body.p_op),declined?[]:['opt']);
  assert.ok(!f.calls.some(c=>c.url.host==='api.resend.com'));
 }
});
