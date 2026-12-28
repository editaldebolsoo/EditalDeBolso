// Only called after the existing publication, rate-limit and Storage checks.
const MAX_BYTES=10*1024*1024, MAX_PIXELS=16_000_000, MIN_BYTES=100_000;
let active=0;
function imageType(bytes){
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return 'image/webp';
 return null;
}
async function bounded(stream){
 const reader=stream.getReader(),chunks=[];let n=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done){reader.releaseLock();return {bytes:Buffer.concat(chunks,n)}}
   chunks.push(Buffer.from(value));n+=value.byteLength;
   if(n>MAX_BYTES){
    // Preserve the original without reading the remainder into memory.
    let index=0;
    return {stream:new ReadableStream({
     async pull(controller){try{if(index<chunks.length){controller.enqueue(chunks[index++]);return}const part=await reader.read();if(part.done){reader.releaseLock();controller.close()}else controller.enqueue(part.value)}catch(error){controller.error(error)}},
     async cancel(reason){try{await reader.cancel(reason)}finally{reader.releaseLock()}}
    })};
   }
  }
 }catch(error){await reader.cancel().catch(()=>{});reader.releaseLock();throw error}
}
const response=(bytes,mime)=>({stream:new Response(bytes).body,contentType:mime,contentLength:bytes.length});
export async function displayPreview(image,mime){
 const original={stream:image.body,contentType:mime};
 const length=Number(image.headers.get('content-length'));
 if(active>=2||(length>0&&(length<MIN_BYTES||length>MAX_BYTES)))return original;
 active++;
 try{
  const buffered=await bounded(image.body);
  if(buffered.stream)return {...original,stream:buffered.stream};
  const bytes=buffered.bytes, fallback=response(bytes,mime);
  if(bytes.length<MIN_BYTES||imageType(bytes)!==mime)return fallback;
  try{
   const {default:sharp}=await import('sharp');
   const input=sharp(bytes,{limitInputPixels:MAX_PIXELS,failOn:'error',pages:1});
   const info=await input.metadata();
   // Preserve animated images and avoid processing formats outside the allowed list.
   if((info.pages||1)>1||!['jpeg','png','webp'].includes(info.format))return fallback;
   const converted=await input.autoOrient().resize({width:1400,height:1400,fit:'inside',withoutEnlargement:true})
    .webp({quality:88,effort:3}).timeout({seconds:3}).toBuffer();
   return converted.length<bytes.length*.85?response(converted,'image/webp'):fallback;
  }catch{return fallback}
 }finally{active--}
}
