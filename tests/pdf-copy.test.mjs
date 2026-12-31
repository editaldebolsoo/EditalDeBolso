import {test} from 'node:test';
import assert from 'node:assert/strict';
import {labelCopy} from '../lib/pdf-copy.mjs';
import {PDFDocument,degrees} from 'pdf-lib';
test('cópia identificada acrescenta somente o rodapé e preserva o original',async()=>{
 const pdf=await PDFDocument.create();
 pdf.addPage([600,800]);
 const source=Buffer.from(await pdf.save());
 const copy=await labelCopy(source,'00000000-0000-4000-a000-000000000001');
 assert.equal((await PDFDocument.load(copy)).getPages()[0].getHeight(),814);
 assert.equal((await PDFDocument.load(source)).getPages()[0].getHeight(),800);
 pdf.getPages()[0].setRotation(degrees(90));
 const rotated=Buffer.from(await pdf.save());
 assert.equal(await labelCopy(rotated,'test'),rotated);
});
