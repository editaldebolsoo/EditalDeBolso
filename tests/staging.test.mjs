import test from 'node:test';
import assert from 'node:assert/strict';
import {previewBackend} from '../lib/staging.mjs';
test('homologação usa somente dados fictícios, sem gerar URL ou expor pedidos',async()=>{
 const {dispatch}=previewBackend();
 const call=(path,body)=>dispatch({url:'/api/'+path,method:body?'POST':'GET',body});
 assert.equal((await call('health')).data.sandbox,true);
 const items=(await call('catalog')).data;
 const r=await call('checkout',{products:items.map(x=>x.id)});
 assert.deepEqual(r.data,{sandbox:true,total:2780});
 for(const path of ['admin/dashboard','library','cron/reconcile','webhook','login','atendimento'])assert.equal((await call(path)).status,403);
 assert.equal((await call('checkout',{products:['other']})).status,400);
 assert.match((await call('landing-page')).html,/purchase-content/);
});
