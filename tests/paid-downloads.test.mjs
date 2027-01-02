import test from 'node:test';
import assert from 'node:assert/strict';
import {paidDownloadSummary} from '../public/clients.mjs';

test('Histórico sem compras ou sem a métrica continua sem indicador',()=>{
 for(const data of [undefined,{started:0,total:0},{started:2,total:1},{started:'1',total:2}])
  assert.equal(paidDownloadSummary(data),'');
});
test('A porcentagem só chega a 100 quando todos os PDFs têm registro',()=>{
 for(const [started,total,percent] of [[0,5,0],[1,5,20],[2,3,67],[5,5,100],[200,201,99]])
  assert.ok(paidDownloadSummary({started,total}).includes(`${percent}% · ${started} de ${total} PDFs`));
});
