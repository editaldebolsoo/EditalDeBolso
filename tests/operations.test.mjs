import test from 'node:test';
import assert from 'node:assert/strict';
import {runReconciliation,restoreCatalogVersion} from '../lib/operations.mjs';
import {createBackend} from '../lib/backend.mjs';
import {randomUUID} from 'node:crypto';
const token=randomUUID(), actor=randomUUID(), ids=[randomUUID(),randomUUID(),randomUUID()];
test('agendador rejeita tíquete ausente e reutilizado antes do provedor',async()=>{
 for(const t of [undefined,token]){
  let called=false;
  await assert.rejects(runReconciliation({token:t,rpc:async()=>null,reconcile:async()=>{called=true}}),{status:401});
  assert.equal(called,false);
 }
});
test('lote deduplica e registra falhas e pedidos sem confirmação separadamente',async()=>{
 const ops=[];
 const rpc=async(n,p)=>{assert.equal(n,'edb_ops_batch');assert.equal(p.p_token,token);ops.push(p);return p.p_op==='begin'?[...ids,ids[0]]:true};
 const reconcile=async id=>{if(id===ids[1])throw Error('provedor indisponível');return {checked:id===ids[0]?1:0}};
 assert.deepEqual(await runReconciliation({token,rpc,reconcile}),{checked:1,failed:2});
 assert.equal(ops.filter(p=>p.p_ok).length,1);assert.equal(ops.at(-1).p_op,'done');
});
test('reversão exige confirmação, versão diferente e trava de concorrência',async()=>{
 const body={product:ids[0],version:ids[1],expected:ids[2],confirmation:'REVERTER',actor:token};
 const rpc=async(name,args)=>{assert.equal(name,'edb_revert_product');assert.equal(args.p_actor,actor);assert.equal(args.p_expected,ids[2]);return true};
 for(const change of [{confirmation:''},{version:ids[2]},{product:'inválido'}]){
  await assert.rejects(restoreCatalogVersion({actor,body:{...body,...change},rpc}),{status:400});
 }
 await assert.rejects(restoreCatalogVersion({actor,body,rpc:async()=>false}),{status:409});
 assert.deepEqual(await restoreCatalogVersion({actor,body,rpc}),{ok:true});
});
test('área operacional e reversão não funcionam sem sessão',async()=>{
 const origin='https://example.org';
 const api=createBackend({APP_URL:origin});
 for(const path of ['operations','revert-product']){
  await assert.rejects(api.dispatch({url:'/api/admin/'+path,method:path==='operations'?'GET':'POST',headers:{origin,'content-type':'application/json'}}),{status:401});
 }
});
