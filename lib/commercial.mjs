import {randomInt} from 'node:crypto';
import {isUUID,HttpError} from './mercado.mjs';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const invalid=()=>new HttpError(409,'Cupom inválido, indisponível ou sem vagas para esta seleção. Verifique o código ou remova o cupom.');
export function code(input){
 const s=typeof input==='string'?input.trim().toUpperCase():'';
 if(!/^EDB[A-Z0-9]{10}$/.test(s))throw invalid();
 return s;
}
export function commercialInput(b){
 switch(b.op){
 case 'list':return {op:b.op};
 case 'create':{
  const {kind,amount,limit,product=null}=b;
  if(!['percent','fixed'].includes(kind)||!Number.isInteger(amount)||amount<1||amount>(kind==='percent'?99:1000000)||!Number.isInteger(limit)||limit<1||limit>100000||product!==null&&!isUUID(product))throw new HttpError(400,'Confira o desconto, o material e o limite de compras.');
  return {op:b.op,kind,amount,limit,product,code:'EDB'+Array.from({length:10},()=>alphabet[randomInt(alphabet.length)]).join('')};
 }
 case 'pause':case 'activate':return {op:b.op,code:code(b.code)};
 case 'internal':case 'external':if(isUUID(b.order))return {op:b.op,order:b.order};break;
 }
 throw new HttpError(400,'Operação inválida.');
}
export async function coupon(rpc,mode,body,args=null){
 if(!Array.isArray(body.products)||body.products.length<1||body.products.length>12||!body.products.every(isUUID)||new Set(body.products).size!==body.products.length)throw invalid();
 const result=await rpc('edb_coupon',{p_mode:mode,p_code:code(body.coupon),p_products:body.products,p_args:args});
 if(!result?.ok|| (args?!isUUID(result.id):!Number.isSafeInteger(result.net)))throw invalid();
 return result;
}
