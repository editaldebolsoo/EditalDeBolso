import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {optimizePreview,PUBLIC_PREVIEW_CACHE} from '../lib/preview-image.mjs';
import {imagePreview} from '../public/image-preview.mjs';
import {createV8} from '../lib/v8.mjs';
const p='11111111-1111-4111-8111-111111111111',a='22222222-2222-4222-8222-222222222222';
const url='/api/preview?product='+p+'&asset='+a;
test('WebP reduces a real PNG, preserves proportions and original cache deadline',async()=>{
 const raw=Buffer.alloc(1000*1500*3);
 for(let i=0;i<raw.length;i++)raw[i]=(i*7+Math.floor(i/3000))%256;
 const png=await sharp(raw,{raw:{width:1000,height:1500,channels:3}}).png({compressionLevel:0}).toBuffer();
 const out=await optimizePreview(new Response(png),'image/png',480);
 const bytes=Buffer.from(await new Response(out.stream).arrayBuffer());
 const meta=await sharp(bytes).metadata();
 assert.equal(out.contentType,'image/webp');assert.equal(meta.width,480);assert.equal(meta.height,720);
 assert.ok(bytes.length<png.length);assert.equal(out.contentLength,bytes.length);assert.equal(out.cacheControl,PUBLIC_PREVIEW_CACHE);
});
test('malformed source is served unchanged and no arbitrary size or draft URL is rewritten',async()=>{
 const b=Buffer.from('legacy invalid image');
 const r=await optimizePreview(new Response(b),'image/png',960);
 assert.deepEqual(Buffer.from(await new Response(r.stream).arrayBuffer()),b);
 assert.equal(r.contentType,'image/png');
 assert.equal(imagePreview(url,480),url+'&size=480');
 assert.equal(imagePreview(url+'&draft=1',480),url+'&draft=1');
 assert.equal(imagePreview(url,99999),url);
 assert.equal(imagePreview('https://example.org'+url), 'https://example.org'+url);
});
test('thumbnail uses the existing public product authorization and rejects invalid size before storage',async()=>{
 let published=false,fetches=0,queries=0;
 const v8=createV8({env:{SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service-secret'},
  db:async q=>{queries++;assert.match(q,/products\.active=eq\.true&products\.archived_at=is\.null&products\.deleted_at=is\.null/);return published?[{mime:'image/png',storage_path:p+'/'+a+'.png'}]:[]},
  current:async()=>{throw Object.assign(Error('Acesso restrito'),{status:401})},
  fetcher:async()=>{fetches++;return new Response(Buffer.from('original'))}});
 const route=(extra='')=>v8.route({route:'preview',method:'GET',req:{headers:{}},url:new URL('https://example.org'+url+extra),body:{}});
 await assert.rejects(()=>route('&size=99999'),{status:400});assert.equal(queries,0);
 await assert.rejects(()=>route('&size=480'),{status:404});assert.equal(fetches,0);
 await assert.rejects(()=>route('&size=480&draft=1'),{status:401});assert.equal(fetches,0);
 published=true;const out=await route('&size=480');assert.equal(out.status,200);assert.equal(fetches,1);
});
