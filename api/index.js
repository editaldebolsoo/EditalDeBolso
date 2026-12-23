import {createBackend} from '../lib/backend.mjs';
const backend=createBackend();
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try{let body=req.body;if(typeof body==='string'){try{body=JSON.parse(body)}catch{res.statusCode=400;return res.end(JSON.stringify({error:'JSON inválido.'}))}}if(!body)body={};const result=await backend.dispatch({url:req.url,method:req.method,headers:req.headers,body});res.statusCode=result.status;if(result.cookies)res.setHeader('Set-Cookie',result.cookies);res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(result.data));}
 catch(e){if(!e.status||e.status>=500)console.error('API error',e.status||500,e.message);res.statusCode=e.status||500;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify({error:e.status?e.message:'Falha interna. Tente novamente.'}));}
}
