import {HttpError,isUUID} from './mercado.mjs';
export async function runReconciliation({token,rpc,reconcile}){
 if(!isUUID(token))throw new HttpError(401,'Não autorizado.');
 const call=(p_op,args={})=>rpc('edb_ops_batch',{p_token:token,p_op,...args});
 const orders=await call('begin');
 if(!Array.isArray(orders))throw new HttpError(401,'Autorização inválida ou expirada.');
 if(orders.length>4||!orders.every(isUUID))throw new HttpError(503,'Lote inválido.');
 let checked=0,failed=0;
 await Promise.all([...new Set(orders)].map(async id=>{
  let ok=false;
  try{ok=(await reconcile(id)).checked===1}catch{ok=false}
  if(ok)checked++;else failed++;
  if(await call('result',{p_order:id,p_ok:ok})!==true)throw new HttpError(503,'Resultado não registrado.');
 }));
 await call('done');
 return {checked,failed};
}
export async function restoreCatalogVersion({actor,body,rpc}){
 const {product,version,expected,confirmation}=body;
 if(![actor,product,version,expected].every(isUUID)||version===expected||confirmation!=='REVERTER')
  throw new HttpError(400,'Confira a versão e digite REVERTER.');
 const ok=await rpc('edb_revert_product',{p_actor:actor,p_product:product,p_history:version,p_expected:expected});
 if(ok!==true)throw new HttpError(409,'Versão indisponível ou alterada. Atualize o histórico antes de continuar.');
 return {ok:true};
}
