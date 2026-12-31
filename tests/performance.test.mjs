import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const read=p=>readFileSync(resolve(root,p),'utf8');
test('public storefront startup excludes administrative and campaign editor modules',()=>{
 const seen=new Set();
 function visit(file){
  if(seen.has(file))return;seen.add(file);
  const source=read(file);
  for(const m of source.matchAll(/^\s*import\s+(?:[^'"\n]+?\s+from\s+)?['"](\.[^'"]+)['"]/gm)){
   visit(resolve(root,dirname(file),m[1]));
  }
 }
 visit(resolve(root,'app.js'));
 for(const f of ['admin-v9.mjs','campanha-editor.mjs'])assert.equal(seen.has(resolve(root,f)),false,f);
 assert.match(read('app.js'),/import\('\.\/admin-v9\.mjs\?v=12\.7'\)/);
 assert.match(read('v8.mjs'),/import\('\.\/campanha-editor\.mjs'\)/);
});
test('admin initialization skips public catalog and keeps server authorization',()=>{
 const app=read('app.js');
 assert.match(app,/productRoute\|\|adminRoute\?null:refreshCatalog\(\)/);
 assert.match(app,/Promise\.all\(\[ensureAdmin\(\),request\('admin\/dashboard'\)\]\)/);
 assert.match(app,/Promise\.all\(\[ensureAdmin\(\),request\('security\/status'\)\]\)/);
 assert.match(app,/if\(page!=='admin'\|\|!me\?\.admin\|\|me\.id!==account\)return/);
});

test('cart is not pruned before the authoritative catalog loads',()=>{
 assert.match(read('app.js'),/function safeCart\(\)\{if\(catalogReady\)cart=cart\.filter/);
});
