import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {displayPreview} from '../lib/preview-image.mjs';
import {createV8} from '../lib/v8.mjs';
import {landingMarkup,salesMarkup} from '../public/v8.mjs';
const p='11111111-1111-4111-8111-111111111111',a='22222222-2222-4222-8222-222222222222';
const read=async result=>Buffer.from(await new Response(result.stream).arrayBuffer());
async function photo(){
 const width=1500,height=1900,raw=Buffer.alloc(width*height*3);
 let seed=1;
 for(let i=0;i<raw.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;raw[i]=Math.floor(i/(width*3))%180+(seed>>>26)}
 return sharp(raw,{raw:{width,height,channels:3}}).png().toBuffer();
}
test('image variant reduces a heavy PNG, fits bounds, preserves aspect and uses WebP',async()=>{
 const png=await photo();
 const result=await displayPreview(new Response(png,{headers:{'Content-Length':String(png.length)}}),'image/png');
 const output=await read(result),meta=await sharp(output).metadata();
 assert.equal(result.contentType,'image/webp');
 assert.equal(result.contentLength,output.length);
 assert.ok(output.length<png.length*.85);
 assert.equal(meta.height,1400);
 assert.equal(meta.width,Math.round(1500*1400/1900));
 assert.equal((await sharp(png).metadata()).height,1900);
});
test('small and corrupt images are passed through unchanged',async()=>{
 const small=await sharp({create:{width:100,height:100,channels:3,background:'#abcdef'}}).png().toBuffer();
 for(const input of [small,Buffer.alloc(101000,1)]){
  const result=await displayPreview(new Response(input),'image/png');
  assert.equal(result.contentType,'image/png');
  assert.deepEqual(await read(result),input);
 }
});
test('large source with unknown content length is streamed intact',async()=>{
 const bytes=Buffer.alloc(11*1024*1024,7);
 const stream=new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=1024*1024)c.enqueue(bytes.subarray(i,i+1024*1024));c.close()}});
 const result=await displayPreview(new Response(stream),'image/png');
 assert.equal(result.contentType,'image/png');
 assert.deepEqual(await read(result),bytes);
});
test('display variant keeps the exact publication authorization, private bucket and cache period',async()=>{
 let published=true,storageReads=0;
 const png=await sharp({create:{width:100,height:100,channels:3,background:'#fff'}}).png().toBuffer();
 const v8=createV8({env:{SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service-secret'},
  db:async query=>{assert.match(query,/products.active=eq.true&products.archived_at=is.null&products.deleted_at=is.null/);return published?[{mime:'image/png',storage_path:p+'/'+a+'.png'}]:[]},
  current:async()=>{throw Object.assign(Error('Acesso restrito'),{status:401})},
  fetcher:async(url,options)=>{storageReads++;assert.match(url,/\/object\/authenticated\/edb-previews\//);assert.equal(options.redirect,'error');return new Response(png)}
 });
 const req={route:'preview',method:'GET',url:new URL('https://local/api/preview?product='+p+'&asset='+a+'&display=1'),req:{headers:{}},body:{}};
 const result=await v8.route(req);
 assert.equal(result.cacheControl,'public, max-age=60, s-maxage=120');
 assert.deepEqual(await read(result),png);
 published=false;
 await assert.rejects(()=>v8.route(req),{status:404});
 req.url.searchParams.set('draft','1');
 await assert.rejects(()=>v8.route(req),{status:401});
 assert.equal(storageReads,1);
});
test('public presentations use display variants, while original sample links and drafts stay intact',()=>{
 const product={id:p,name:'Material',org:'IBGE',description:'Descrição',price_cents:1990,landing:{sections:{}},assets:[{id:a,kind:'gallery',name:'Amostra',mime:'image/png'}]};
 const original='/api/preview?product='+p+'&amp;asset='+a;
 for(const render of [landingMarkup,salesMarkup]){
  const html=render(product,{paymentsEnabled:true});
  assert.ok(html.includes('src="'+original+'&amp;display=1"'));
  assert.ok(html.includes('href="'+original+'"'));
  const draft=render(product,{},true);
  assert.ok(draft.includes('&amp;draft=1'));
  assert.ok(!draft.includes('display=1'));
 }
});
