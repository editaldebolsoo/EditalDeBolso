// O original fica no Storage. Preserve páginas assinadas, fora do padrão e arquivos grandes.
export async function labelCopy(bytes,id){
 if(bytes.byteLength>6*1024*1024||!bytes.subarray(0,5).equals(Buffer.from('%PDF-'))||
    bytes.includes(Buffer.from('/ByteRange'))||bytes.includes(Buffer.from('/Sig'))||bytes.includes(Buffer.from('/Encrypt')))return bytes;
 const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib');
 const doc=await PDFDocument.load(bytes,{updateMetadata:false,throwOnInvalidObject:true});
 if(doc.getPageCount()>120||!doc.getPageCount())return bytes;
 const pages=doc.getPages();
 if(pages.some(p=>{
  const m=p.getMediaBox(),c=p.getCropBox();
  return p.getRotation().angle!==0||m.width<280||m.width>1600||m.height>2200||
   ['x','y','width','height'].some(k=>m[k]!==c[k]);
 }))return bytes;
 const font=await doc.embedFont(StandardFonts.Helvetica);
 const note='Edital de Bolso  |  Uso pessoal  |  '+id;
 for(const p of pages){
  const {x,y,width,height}=p.getMediaBox();
  p.setMediaBox(x,y-14,width,height+14);
  p.setCropBox(x,y-14,width,height+14);
  p.drawRectangle({x,y:y-14,width,height:14,color:rgb(1,1,1)});
  p.drawText(note,{x:x+8,y:y-10,size:Math.min(7,(width-16)/font.widthOfTextAtSize(note,1)),font,color:rgb(.32,.38,.44)});
 }
 return Buffer.from(await doc.save({useObjectStreams:true,updateFieldAppearances:false}));
}
export async function deliveryStream(pdf,id){
 const length=Number(pdf.headers?.get('content-length'));
 if(!length||length>6*1024*1024||pdf.headers.get('content-encoding'))return pdf.body;
 const source=Buffer.from(await pdf.arrayBuffer());
 let bytes=source;
 try{bytes=await labelCopy(source,id)}catch{console.warn('EDB: cópia original preservada.')}
 return new Response(bytes).body;
}
