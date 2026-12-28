// Only same-origin public preview URLs can request a resized copy.
export function imagePreview(url,size=960){
 if(typeof url!=='string'||!url.startsWith('/api/preview?')||![480,960].includes(size))return url;
 const p=new URLSearchParams(url.slice('/api/preview?'.length));
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(p.has('draft')||p.getAll('product').length!==1||p.getAll('asset').length!==1||!uuid.test(p.get('product'))||!uuid.test(p.get('asset'))||[...p.keys()].some(k=>!['product','asset'].includes(k)))return url;
 return '/api/preview?'+new URLSearchParams({product:p.get('product'),asset:p.get('asset'),size:String(size)});
}
