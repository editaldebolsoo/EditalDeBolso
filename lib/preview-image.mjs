// Only public, authorized raster previews reach this module; originals stay in private Storage.
const MAX_BYTES=10*1024*1024;
const MAX_PIXELS=16000000;
export const PREVIEW_SIZES=Object.freeze([480,960]);
export const PUBLIC_PREVIEW_CACHE='public, max-age=60, s-maxage=120';
const raster=new Set(['image/png','image/jpeg','image/webp']);
const formats={'image/png':'png','image/jpeg':'jpeg','image/webp':'webp'};
function response(bytes,mime){
 return {status:200,stream:new Response(bytes).body,contentType:mime,contentLength:bytes.length,cacheControl:PUBLIC_PREVIEW_CACHE};
}
export async function optimizePreview(image,mime,size){
 const original={status:200,stream:image.body,contentType:mime,cacheControl:PUBLIC_PREVIEW_CACHE};
 if(!PREVIEW_SIZES.includes(size)||!raster.has(mime))return original;
 const declared=Number(image.headers.get('content-length'));
 if(declared>MAX_BYTES)return original;
 const reader=image.body.getReader(),chunks=[];let n=0;
 while(true){
  const {done,value}=await reader.read();
  if(done){reader.releaseLock();break}
  chunks.push(value);n+=value.byteLength;
  if(n>MAX_BYTES){
   // Preserve the exact source when too large, without buffering the rest.
   let i=0;
   return {...original,stream:new ReadableStream({
    async pull(controller){
     if(i<chunks.length){controller.enqueue(chunks[i++]);return}
     try{const part=await reader.read();if(part.done){reader.releaseLock();controller.close()}else controller.enqueue(part.value)}
     catch(e){controller.error(e)}
    },
    cancel(reason){return reader.cancel(reason).finally(()=>reader.releaseLock())}
   })};
  }
 }
 const bytes=Buffer.concat(chunks,n);
 try{
  const {default:sharp}=await import('sharp');
  const processor=sharp(bytes,{limitInputPixels:MAX_PIXELS,failOn:'error',animated:false});
  const meta=await processor.metadata();
  if(meta.format!==formats[mime]||!meta.width||!meta.height||meta.width*meta.height>MAX_PIXELS||(meta.pages||1)>1)return response(bytes,mime);
  const optimized=await processor.autoOrient().resize({width:size,height:Math.round(size*1.5),fit:'inside',withoutEnlargement:true})
   .webp({quality:84,effort:3}).timeout({seconds:3}).toBuffer();
  return optimized.length<bytes.length?response(optimized,'image/webp'):response(bytes,mime);
 }catch{
  // No broken cover if a legacy image cannot be converted.
  return response(bytes,mime);
 }
}
