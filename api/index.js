import {createBackend} from '../lib/backend.mjs';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {previewBackend} from '../lib/staging.mjs';
const backend=process.env.VERCEL_ENV==='preview'?previewBackend():createBackend();
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, private, max-age=0');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('X-Content-Type-Options','nosniff');
 try{
  let body=req.body;
  if(typeof body==='string'){
   try{body=JSON.parse(body)}catch{res.statusCode=400;return res.end(JSON.stringify({error:'JSON inválido.'}))}
  }
  const result=await backend.dispatch({url:req.url,method:req.method,headers:req.headers,remoteAddress:req.socket?.remoteAddress,body:body||{}});
  res.statusCode=result.status;
  if(result.cookies)res.setHeader('Set-Cookie',result.cookies);
  if(result.redirect){res.setHeader('Location',result.redirect);return res.end()}
  if(result.stream){
   res.setHeader('Content-Type',result.contentType);
   res.setHeader('Cache-Control',result.cacheControl);
   if(Number.isSafeInteger(result.contentLength)&&result.contentLength>=0)res.setHeader('Content-Length',result.contentLength);
   await pipeline(Readable.fromWeb(result.stream),res);
   return;
  }
  if(result.html!==undefined){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(result.html)}
  res.end(JSON.stringify(result.data));
 }catch(e){
  if(res.destroyed)return;
  if(res.headersSent){res.destroy();return}
  if(!e.status||e.status>=500)console.error('API error',e.status||500);
  res.statusCode=e.status||500;
  if(res.statusCode===429)res.setHeader('Retry-After','60');
  res.setHeader('Cache-Control','no-store, private, max-age=0');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.end(JSON.stringify({error:e.status?e.message:'Falha interna. Tente novamente.',...(typeof e.code==='string'?{code:e.code}:{})}));
 }
}
