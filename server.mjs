import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {resolve,extname,relative,isAbsolute,sep} from 'node:path';import handler from './api/index.js';
const root=resolve('public');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.pdf':'application/pdf','.svg':'image/svg+xml','.woff2':'font/woff2'};
createServer(async(req,res)=>{
 const url=new URL(req.url,'http://local');
 const salesPage=url.pathname.startsWith('/landpages/');
 if(url.pathname.startsWith('/material/')||salesPage){
  const params=new URLSearchParams(url.search);
  params.delete('route');
  params.set('slug',url.pathname.replace(/\/$/,'').split('/').pop());
  req.url='/api/'+(salesPage?'sales-page':'landing-page')+'?'+params;
  return handler(req,res);
 }
 if(url.pathname.startsWith('/api/')){try{let chunks=[],n=0;for await(const c of req){n+=c.length;if(n>1024*1024){res.statusCode=413;return res.end('Payload too large')}chunks.push(c)}if(n)req.body=JSON.parse(Buffer.concat(chunks).toString());await handler(req,res)}catch{res.statusCode=400;res.end('Bad request')}return}
 if(req.method!=='GET'&&req.method!=='HEAD'){res.statusCode=405;return res.end()}
 const filename=resolve(root,'.'+(['/','/admin'].includes(url.pathname)?'/index.html':url.pathname));
 const staticPath=relative(root,filename);
 if(!staticPath||staticPath==='..'||staticPath.startsWith('..'+sep)||isAbsolute(staticPath)){res.statusCode=403;return res.end()}
 try{
  const data=await readFile(filename);
  res.setHeader('Content-Type',types[extname(filename)]||'application/octet-stream');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.end(req.method==='HEAD'?undefined:data);
 }catch{res.statusCode=404;res.end('Not found')}
}).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('Edital de Bolso: http://localhost:'+ (process.env.PORT||3000)));
