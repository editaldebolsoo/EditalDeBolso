import test from 'node:test';
import assert from 'node:assert/strict';
import {libraryMarkup,libraryZip} from '../public/library.mjs';
import {BlobReader,TextWriter,ZipReader} from '../public/vendor/zip-js-2.29.0.mjs';

const file={id:'one',name:'Volume 1.pdf',product_id:'resumos',product_name:'Resumos'};

test('biblioteca oferece downloads individuais, por material e da biblioteca',()=>{
 const products=[{id:'resumos',name:'Resumos',org:'IBGE',materials:[file,{...file,id:'two',name:'Volume 2.pdf'}]}];
 const orders=[{id:'order',created_at:'2026-12-28T00:26:02Z',payment_mode:'test',payment_status:'pending',access_override:'default',total_cents:1990,order_items:[{title:'Resumos',price_cents:1990}]}];
 const markup=libraryMarkup({products,orders},{mode:'test',paymentsEnabled:true},()=>'<span>Pendente</span>',()=>'Automático');
 assert.match(markup,/data-library-file="one"/);
 assert.match(markup,/data-library-file="two"/);
 assert.match(markup,/data-library-archive="resumos"/);
 assert.match(markup,/data-library-archive=""/);
 assert.match(markup,/Continuar pagamento/);
 const live=libraryMarkup({products,orders},{mode:'live',paymentsEnabled:true},()=>'<span>Pendente</span>',()=>'Automático','orders');
 assert.match(live,/Você ainda não tem pedidos/);
 assert.doesNotMatch(live,/Teste|Continuar pagamento/);
});

test('ZIP guarda PDFs de mesmo nome sem sobrescrever e cria pastas por material',async()=>{
 const files=[file,{...file,id:'two'},{...file,id:'three',product_id:'combo',product_name:'Combo'}];
 const blob=await libraryZip({files},{all:true,loadPdf:async id=>new Response('%PDF-'+({one:1,two:2,three:3})[id])});
 const reader=new ZipReader(new BlobReader(blob),{useWebWorkers:false});
 const entries=(await reader.getEntries()).filter(entry=>!entry.directory);
 assert.deepEqual(entries.map(entry=>entry.filename),['Combo/Volume 1.pdf','Resumos/Volume 1.pdf','Resumos/Volume 1 (2).pdf']);
 assert.deepEqual(await Promise.all(entries.map(entry=>entry.getData(new TextWriter()))),['%PDF-3','%PDF-1','%PDF-2']);
 await reader.close();
});

test('interrompe o ZIP quando um PDF perde acesso durante o lote',async()=>{
 const read=[];
 await assert.rejects(libraryZip({files:[file,{...file,id:'two'},{...file,id:'three'}]},
  {loadPdf:async id=>{read.push(id);if(id==='two')throw Error('Estornado');return new Response('PDF')}}),/Estornado/);
 assert.deepEqual(read,['one','two']);
});
