import test from 'node:test';
import assert from 'node:assert/strict';
import {landingMarkup, salesMarkup} from '../public/v8.mjs';
import {normalizeLanding} from '../lib/v8.mjs';
import {optionalSections} from '../public/campanha-editor.mjs';

const uuid = n => '15a00000-e87b-4fba-a013-' + String(n).padStart(12,'0');
function product() {
  const assets = ['Capa','Página 2','Página 1','Celular','Volume','Bônus','Tema A','Tema B','PDF']
    .map((name,i) => ({id:uuid(i+1), name, kind:i === 0 ? 'cover' : i === 8 ? 'sample' : 'gallery'}));
  return {
    id:uuid(0), org:'Concurso', name:'Coleção', price_cents:3290, file_count:2, assets,
    landing:normalizeLanding({
      sales_headline:'Aprenda o conteúdo e revise', benefits:['Exemplos e comentários'],
      sales_body:'Destaque do concurso', sales_audience:['Tem pouco tempo | Revise por tema'],
      sales_compare:{body:'Texto para comparação.', asset:uuid(3)},
      sales_modules:[{title:'Unidade 1',description:'Prática'}],
      faq:[{q:'Como estudar?',a:'Faça **uma questão** de cada vez.'}],
      sections:{
        accent:'o conteúdo', highlight:'revise', bar:'Concurso de teste',
        mobileCover:uuid(4), volumes:[uuid(5)], scenes:[uuid(7),uuid(8)],
        bonuses:[{title:'Caderno extra',description:'Exercícios',asset:uuid(6)}],
        offerCta:'GARANTIR MINHA COLEÇÃO', guaranteeTitle:'Garantia incondicional de 7 dias'
      }
    })
  };
}

test('componentes seguem a ordem da campanha e usam o preço do produto', () => {
  const html=salesMarkup(product(),{paymentsEnabled:true});
  let pos = -1;
  for (const key of ['offerbar','badge-pill','product-phone','dor-chips','id="previas"','feat-grid',
    'data-sales-compare','auto-scene','class="urgency"','whom-grid','receive-card','bonus-grid',
    'id="oferta"','garantia-card','steps-grid','faq-item','class="fecho"','class="rodape"']) {
    const next=html.indexOf(key,pos+1);
    assert.ok(next>pos,key);
    pos=next;
  }
  assert.match(html,/<span class="accent">o conteúdo<\/span> e <span class="hl">revise<\/span>/);
  assert.match(html,/selo-garantia.webp/);
  assert.match(html,/Faça <strong>uma questão<\/strong>/);
  assert.match(html,/32,90/);
  assert.match(html,/GARANTIR MINHA COLEÇÃO/);
  assert.equal(html.match(/view=checkout/g).length,1);
  assert.equal(html.match(/data-sales-play/g).length,2);
  assert.doesNotMatch(html,/editoraamaral|fbevents|<script|utm_campaign|undefined|NaN/);
});

test('marca e itens incluídos se mantêm separados dos adicionais e de outros cadastros', () => {
  const p = product();
  p.landing = normalizeLanding({...p.landing,sections:{...p.landing.sections,
    bonusesIntro:'DENTRO DA COLEÇÃO', bonusesTitle:'Conheça o kit', bonusTag:'NO COMBO'
  }});
  const html = salesMarkup(p);
  assert.equal(html.match(/src="\/campanha\/edital-de-bolso.png" alt="Edital de Bolso"/g).length,2);
  assert.match(html,/DENTRO DA COLEÇÃO/);
  assert.match(html,/Conheça o kit/);
  assert.match(html,/NO COMBO/);
  assert.doesNotMatch(html,/avatar-|GRÁTIS/);
  assert.doesNotMatch(salesMarkup(product()),/NO COMBO/);
});

test('sumário da ANPD separa apostilas e apresenta a página ao lado do tema', () => {
  const p = product();
  p.org = 'ANPD';
  p.landing.syllabus = [
    '**Núcleo comum**', 'Língua Portuguesa · pág. 4',
    '**Específicos • Direito**', 'Direito Constitucional · pág. 4',
    '**LGPD · Volume 1**', 'Bases legais · pág. 11'
  ];
  const html = salesMarkup(p);
  const syllabus = html.match(/<details class="sales-syllabus sales-syllabus--grouped">[\s\S]+?<\/details>/u)?.[0];
  assert.ok(syllabus);
  assert.deepEqual([...syllabus.matchAll(/<h3>(.*?)<\/h3>/gu)].map(match => match[1]),
    ['Núcleo comum', 'Específicos • Direito', 'LGPD · Volume 1']);
  assert.match(syllabus, /<span>Bases legais<\/span><span class="sales-syllabus-page">pág\. 11<\/span>/u);
  assert.doesNotMatch(syllabus, /recv-list/u);

  p.landing.syllabus = ['Língua Portuguesa'];
  assert.match(salesMarkup(p), /<summary>Ver conteúdo programático<\/summary>/u);
});

test('capas, cenas e bônus ficam separados das amostras e dos PDFs', () => {
  const p=product(), html=salesMarkup(p);
  const preview=html.slice(html.indexOf('id="previas"'),html.indexOf('class="feat-grid"'));
  assert.ok(preview.indexOf('Página 1')<preview.indexOf('Página 2'));
  assert.match(preview,/Abrir amostra grátis/);
  assert.match(html,/Tema A/);
  assert.match(html,/Caderno extra/);
  for (const i of [4,5,6,7,8]) {
    assert.ok(!preview.includes(uuid(i)));
    assert.ok(!landingMarkup(p).includes(uuid(i)));
    assert.ok(html.includes(uuid(i)));
  }
  assert.ok(!html.includes('src="/api/preview?product='+p.id+'&amp;asset='+uuid(9)));
  assert.doesNotMatch(html,/view=checkout/);
  assert.match(salesMarkup(p,{paymentsEnabled:true},true),/draft=1/);
});

test('seções ocultas não deixam atalhos quebrados nem alteram outro material', () => {
  const p=product();
  p.landing.sections.hidden=optionalSections;
  const html=salesMarkup(p,{paymentsEnabled:true});
  assert.doesNotMatch(html,/#previas|Caderno extra|auto-gallery|faq-item|selo-garantia|class="fecho"|data-sales-compare/);
  assert.match(html,/href="#oferta"/);
  assert.match(html,/view=checkout/);
  const other=salesMarkup({id:uuid(10), name:'Prova B',price_cents:1900,landing:{}});
  assert.match(other,/capa ilustrativa/);
  assert.doesNotMatch(other,/Concurso de teste|selo-garantia|Caderno extra|auto-gallery|view=checkout/);
  assert.match(other,/faq-item/);
});

test('textos são escapados e imagens só podem vir dos anexos do próprio material', () => {
  const p=product();
  p.landing.sections.bonuses[0].asset=uuid(99);
  p.landing.sections.guaranteeTitle='Condições da loja';
  p.landing.sections.offerCta='<script>teste</script>';
  p.landing.sections.pains=['<img onerror="x">'];
  p.assets[1].name='"><script>teste</script>';
  const html=salesMarkup(p,{paymentsEnabled:true});
  assert.doesNotMatch(html,/<script>|<img onerror|selo-garantia.webp/);
  assert.ok(!html.includes(uuid(99)));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('&lt;img onerror='));
});
