import test from 'node:test';
import assert from 'node:assert/strict';
import {createV8, normalizeLanding} from '../lib/v8.mjs';
import {landingEditor, parseLanding, sectionTextLimits, optionalSections} from '../public/campanha-editor.mjs';

const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
function form(values) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const entry of [].concat(value)) data.append(name, entry);
  }
  return data;
}

test('painéis da apresentação usam os dados do material e escapam os textos do editor', () => {
  const sections = {
    ...Object.fromEntries(Object.keys(sectionTextLimits).map(key => [key, `Texto <${key}>`])),
    volumes: [uuid(1)], scenes: [uuid(2)], hidden: ['steps'],
    bonuses: [{title:'Bônus "A"', description:'Resumo', asset:uuid(1)}]
  };
  const html = landingEditor({
    name:'Título </textarea><script>', id:uuid(0), landing:{sections},
    edb_preview_assets:[
      {id:uuid(1), name:'Capa <1>', kind:'gallery'},
      {id:uuid(2), name:'Amostra <2>', kind:'gallery'},
      {id:uuid(3), name:'Não oferecer PDF como imagem', kind:'sample'}
    ]
  });
  assert.doesNotMatch(html, /<script>|Não oferecer PDF como imagem/);
  assert.match(html, /Capa &lt;1&gt;/);
  assert.match(html, /Bônus &quot;A&quot;/);
  for (const key of Object.keys(sectionTextLimits)) {
    assert.ok(html.includes(`name="${key}"`),key);
    assert.ok(html.includes(`Texto &lt;${key}&gt;`),key);
  }
  for (const key of optionalSections) assert.ok(html.includes(`name="hidden" value="${key}"`),key);
  assert.match(html, /name="hidden" value="steps" checked/);
  assert.ok(html.includes(`name="volumes" value="${uuid(1)}" checked`));
  assert.ok(html.includes(`name="scenes" value="${uuid(2)}" checked`));
});

test('formulário e servidor preservam galerias, bônus, módulos, FAQ, questão e adicionais', () => {
  const gallery = Array.from({length:51}, (_,i) => uuid(i+1));
  const data = form({
    bar:'  Concurso A  ', hidden:['faq','steps'], pains:'Falta de tempo\r\n\nRevisão',
    mobileCover:gallery[0], volumes:gallery.slice(1,22), scenes:gallery.slice(22,40),
    sales_modules:Array(24).fill('Volume | Tema').join('\n'),
    faq:Array(20).fill('Pergunta? | Resposta').join('\n'),
    sales_compare_body:'A'.repeat(3980), sales_compare_asset:gallery[40],
    bonus1_title:'Revisão', bonus1_description:'Parte 1\nParte 2', bonus1_value:'R$ 15', bonus1_asset:gallery[41],
    question:'Quanto?', options:'2\n3', correct:'2', explanation:'Soma',
    bump_product:[uuid(100),'',uuid(101)]
  });
  const saved = normalizeLanding(parseLanding(data));
  assert.equal(saved.sections.bar,'Concurso A');
  assert.deepEqual(saved.sections.hidden,['faq','steps']);
  assert.deepEqual(saved.sections.pains,['Falta de tempo','Revisão']);
  assert.equal(saved.sections.mobileCover,gallery[0]);
  assert.deepEqual(saved.sections.volumes,gallery.slice(1,22));
  assert.deepEqual(saved.sections.scenes,gallery.slice(22,40));
  assert.deepEqual(saved.sections.bonuses,[{title:'Revisão',description:'Parte 1\nParte 2',value:'R$ 15',asset:gallery[41]}]);
  assert.equal(saved.sales_modules.length,24);
  assert.equal(saved.faq.length,20);
  assert.equal(saved.sales_compare.body.length,3980);
  assert.equal(saved.demo.correct,1);
  assert.deepEqual(saved.bump_product_ids,[uuid(100),uuid(101)]);
});

test('editor informa campos incompletos e o servidor restringe seções, imagens e tamanho total', () => {
  assert.throws(() => parseLanding(form({bonus1_title:'Teste'})), /bônus 1/);
  assert.throws(() => parseLanding(form({sales_compare_body:'Só texto'})), /comparação/);
  assert.throws(() => parseLanding(form({sales_cards:'Incompleto'})), /destaques/);
  for (const sections of [
    {hidden:['inventada']}, {mobileCover:'arquivo.png'}, {volumes:['https://example.org/']}, {volumes:Array(22).fill(uuid(1))},
    {scenes:Array(31).fill(uuid(1))}, {pains:Array(7).fill('Teste')}, {steps:Array(4).fill('Etapa')},
    {bonuses:[{title:'Sem descrição'}]}, {bonuses:Array(5).fill({title:'Teste',description:'Resumo'})}
  ]) assert.throws(() => normalizeLanding({sections}), {status:400});
  assert.throws(() => normalizeLanding({
    faq:Array(20).fill({q:'x'.repeat(250),a:'x'.repeat(1000)}),
    sales_modules:Array(24).fill({title:'x'.repeat(160),description:'x'.repeat(650)})
  }), /muito extensos/);
});

test('salvar pelo formulário anterior mantém as seções existentes do produto', async () => {
  const stored = {landing:{sections:{cta:'Comprar',hidden:['faq']},sales_headline:'Material A'}};
  const v8 = createV8({env:{}, current:async () => ({id:uuid(3)}), db:async (path,method='GET',body) => {
    if (method === 'GET') return [stored];
    if (method === 'PATCH') Object.assign(stored,body);
    return [];
  }});
  const save = landing => v8.route({
    route:'admin/landing',method:'POST',req:{headers:{}},url:new URL('https://example.org/api/admin/landing'),
    body:{product:uuid(0),landing}
  });
  await save({commercial_title:'Título'});
  assert.equal(stored.landing.sections.cta,'Comprar');
  assert.deepEqual(stored.landing.sections.hidden,['faq']);
  await save({sections:{cta:'Ver o pacote',hidden:[]}});
  assert.equal(stored.landing.sections.cta,'Ver o pacote');
  assert.deepEqual(stored.landing.sections.hidden,[]);
  assert.equal(stored.landing.sales_headline,'Material A');
});
