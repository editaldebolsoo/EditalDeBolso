// Os mesmos limites orientam o formulário e a validação no servidor.
export const sectionTextLimits = {
  bar: 240, badge: 160, accent: 180, highlight: 180, cta: 90, note: 240,
  painTitle: 180, painAccent: 180, painNote: 360, galleryTitle: 240,
  featuresTitle: 200, featuresNote: 360, featuresCta: 90,
  compareTitle: 200, compareIntro: 600, compareHeading: 240, compareCaption: 600, compareSource: 400, compareLabel: 70,
  compareCta: 90, compareFooter: 400, emphasisCta: 90, stepsCta: 90, closingCta: 90,
  scenesLabel: 50, scenesBadge: 50, emphasisTitle: 200, audienceTitle: 200,
  contentsTitle: 200, contentsBadge: 160, contentsIntro: 600,
  bonusesIntro: 60, bonusesTitle: 90, bonusTag: 40,
  offerLabel: 120, offerValue: 80, offerTitle: 200, offerBadge: 160, planTitle: 100,
  oldPrice: 40, paymentNote: 300, offerCta: 90, guaranteeTitle: 180, guaranteeBody: 1000,
  stepsTitle: 200, closingLabel: 180, closingTitle: 180, closingAccent: 180, closingNote: 300, disclaimer: 1000
};
export const sectionLists = {
  pains: [6, 90], offerItems: [30, 300], steps: [3, 320], trust: [2, 400]
};
export const optionalSections = [
  'pain','gallery','features','compare','scenes','emphasis','audience','contents',
  'bonuses','guarantee','steps','faq','closing'
];

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => (
  {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]
));
const lines = values => Array.isArray(values) ? values.join('\n') : '';
const pairs = values => lines(values?.map(item => item.title + ' | ' + item.description));
const field = (label, name, value, limit, wide = false) =>
  `<label class="field${wide ? ' wide' : ''}">${label}<input type="text" name="${name}" maxlength="${limit}" value="${escape(value)}"></label>`;
const area = (label, name, value, limit, rows = 3) =>
  `<label class="field wide">${label}<textarea name="${name}" rows="${rows}"${limit ? ' maxlength="' + limit + '"' : ''}>${escape(value)}</textarea></label>`;
const help = text => `<p class="wide editor-help">${text}</p>`;

export function landingEditor(p, bumpHTML = '') {
  const l = p.landing || {}, s = l.sections || {}, demo = l.demo || {};
  const gallery = (p.edb_preview_assets || []).filter(a => a.kind === 'gallery')
    .sort((a, b) => String(a.name).localeCompare(b.name, 'pt-BR', {numeric: true}));
  const text = (key, label, wide = false) => field(label, key, s[key], sectionTextLimits[key], wide);
  const copy = (key, label) => area(label, key, s[key], sectionTextLimits[key]);
  const list = (key, label) => area(label, key, lines(s[key]));
  const imageSelect = (label, name, value, empty = 'Sem imagem') => `
    <label class="field">${label}<select name="${name}">
      <option value="">${empty}</option>
      ${gallery.map(a => `<option value="${escape(a.id)}"${a.id === value ? ' selected' : ''}>${escape(a.name)}</option>`).join('')}
    </select></label>`;
  let number = 0;
  const panel = (key, title, content) => `
    <details class="editor-section"${number === 0 ? ' open' : ''}>
      <summary><span class="editor-number">${String(++number).padStart(2, '0')}</span>${title}</summary>
      <div class="form-grid">
        ${optionalSections.includes(key) ? `<label class="editor-hide wide">
          <input type="checkbox" name="hidden" value="${key}"${s.hidden?.includes(key) ? ' checked' : ''}>
          Ocultar esta seção na página de vendas
        </label>` : ''}
        ${content}
      </div>
    </details>`;

  const imageList = (name, title, caption) => gallery.length ? `
    <fieldset class="wide editor-volumes">
      <legend>${title}</legend>
      ${help(caption)}
      <div>${gallery.map(a => `<label>
        <input type="checkbox" name="${name}" value="${escape(a.id)}"${s[name]?.includes(a.id) ? ' checked' : ''}>
        ${escape(a.name)}
      </label>`).join('')}</div>
    </fieldset>` : '';

  const bonuses = [1, 2, 3, 4].map(n => {
    const item = s.bonuses?.[n - 1] || {}, prefix = 'bonus' + n + '_';
    return `<fieldset class="wide form-grid editor-bonus">
      <legend>Bônus ${n}</legend>
      ${field('Nome', prefix + 'title', item.title, 160)}
      ${imageSelect('Imagem da galeria', prefix + 'asset', item.asset)}
      ${area('Descrição (cada linha adicional vira um destaque)', prefix + 'description', item.description, 650)}
      ${field('Valor avulso com R$ (opcional)', prefix + 'value', item.value, 40)}
    </fieldset>`;
  }).join('');

  return `<h2>Apresentação comercial</h2>
    <p class="editor-material">${escape(p.name)}</p>
    <p class="editor-help">Abra uma seção para editar. Use **dois asteriscos** para dar ênfase nos textos. Envie as imagens em Mais ações → Capa e amostras.</p>
    <form data-form="v8-landing" data-id="${escape(p.id)}" class="campaign-editor">
      ${panel('opening', 'Abertura e capa', `
        ${text('bar', 'Faixa do topo', true)}
        ${text('badge', 'Identificação acima do título', true)}
        ${field('Título principal', 'sales_headline', l.sales_headline, 180, true)}
        ${text('accent', 'Trecho do título em dourado')}
        ${text('highlight', 'Trecho do título em ocre')}
        ${area('Texto de abertura', 'sales_intro', l.sales_intro, 600, 4)}
        ${area('Até 20 diferenciais abaixo da capa (um por linha)', 'benefits', lines(l.benefits))}
        ${text('cta', 'Texto dos botões principais')}
        ${imageSelect('Capa na tela do celular ilustrado', 'mobileCover', s.mobileCover, 'Usar a capa principal')}
        ${text('note', 'Frase abaixo do botão', true)}
      `)}
      ${panel('pain', 'Dificuldades de estudo', `
        ${text('painTitle', 'Primeira linha do título')}
        ${text('painAccent', 'Segunda linha em destaque')}
        ${list('pains', 'Dificuldades (até 6, uma por linha)')}
        ${copy('painNote', 'Frase de conclusão')}
      `)}
      ${panel('gallery', 'Galeria de amostras', `
        ${text('galleryTitle', 'Título da galeria', true)}
        ${help('Envie imagens públicas em Capa e amostras → Página da galeria. A capa do celular e as imagens escolhidas para temas, volumes e bônus saem desta galeria.')}
      `)}
      ${panel('features', 'Como o material funciona', `
        ${text('featuresTitle', 'Título do quadro', true)}
        ${area('Até 4 destaques, um por linha no formato título | texto', 'sales_cards', pairs(l.sales_cards), null, 5)}
        ${help('Use até 48 caracteres no título e 130 no texto de cada destaque.')}
        ${copy('featuresNote', 'Frase abaixo dos destaques')}
        ${text('featuresCta', 'Texto do botão desta seção', true)}
      `)}
      ${panel('compare', 'Comparação de formatos', `
        ${text('compareTitle', 'Título da comparação', true)}
        ${copy('compareIntro', 'Introdução')}
        ${text('compareHeading', 'Cabeçalho da folha de texto', true)}
        ${area('Texto original do assunto', 'sales_compare_body', l.sales_compare?.body, 4000, 6)}
        ${text('compareFooter', 'Rodapé da folha de texto', true)}
        ${imageSelect('Imagem do mesmo assunto', 'sales_compare_asset', l.sales_compare?.asset, 'Escolha uma amostra')}
        ${text('compareLabel', 'Legenda da imagem à direita')}
        ${copy('compareCaption', 'Nota abaixo da comparação')}
        ${text('compareSource', 'Crédito da fonte do texto', true)}
        ${text('compareCta', 'Texto do botão desta seção', true)}
      `)}
      ${panel('scenes', 'Carrossel de temas', `
        ${text('scenesLabel', 'Identificação do material')}
        ${text('scenesBadge', 'Selo dos cartões')}
        ${imageList('scenes', 'Imagens dos temas', 'Selecione até 30 imagens para este carrossel. As marcadas saem da primeira galeria. Se deixar tudo desmarcado, os dois carrosséis usam as mesmas imagens.')}
      `)}
      ${panel('emphasis', 'Destaque do concurso', `
        ${text('emphasisTitle', 'Título da faixa em destaque', true)}
        ${area('Texto da faixa (separe os parágrafos com uma linha em branco)', 'sales_body', l.sales_body, 2400, 5)}
        ${text('emphasisCta', 'Texto do botão desta seção', true)}
      `)}
      ${panel('audience', 'Para quem é o material', `
        ${text('audienceTitle', 'Título da seção', true)}
        ${area('Até 8 perfis, um por linha. Use título ou título | descrição', 'sales_audience', lines(l.sales_audience), null, 6)}
      `)}
      ${panel('contents', 'Conteúdo e volumes', `
        ${text('contentsTitle', 'Título da seção', true)}
        ${text('contentsBadge', 'Selo da coleção', true)}
        ${copy('contentsIntro', 'Apresentação do conteúdo')}
        ${area('Até 24 módulos, um por linha no formato título | descrição', 'sales_modules', pairs(l.sales_modules), null, 6)}
        ${area('Conteúdo programático (até 50 itens, um por linha)', 'syllabus', lines(l.syllabus))}
        ${imageList('volumes', 'Capas dos volumes', 'Selecione até 21 imagens para a coleção. Elas saem da sequência de amostras. Numere os arquivos para definir a ordem.')}
      `)}
      ${panel('bonuses', 'Bônus incluídos', `
        ${help('Use a primeira linha para a descrição e as demais para os destaques de cada bônus. Os adicionais pagos têm uma seção própria.')}
        ${text('bonusesIntro', 'Chamada dos bônus')}
        ${text('bonusesTitle', 'Título dos bônus')}
        ${text('bonusTag', 'Selo de cada bônus (ex. INCLUÍDO)')}
        ${bonuses}
      `)}
      ${panel('offer', 'Oferta e pagamento', `
        ${help('O preço cobrado vem do cadastro do material. Informe somente condições de compra disponíveis.')}
        <label class="field wide">Data da prova (opcional)<input type="date" name="sales_exam_date" value="${escape(l.sales_exam_date)}"></label>
        ${text('offerLabel', 'Chamada acima da oferta')}
        ${text('offerValue', 'Valor em destaque nessa chamada')}
        ${text('offerTitle', 'Título da oferta', true)}
        ${text('offerBadge', 'Selo da oferta')}
        ${text('planTitle', 'Nome do pacote')}
        ${list('offerItems', 'Itens incluídos no preço (até 30, um por linha)')}
        ${text('oldPrice', 'Preço anterior com R$ (opcional)')}
        ${text('offerCta', 'Texto do botão de compra')}
        ${copy('paymentNote', 'Condições de pagamento')}
      `)}
      ${panel('guarantee', 'Garantia e confiança', `
        ${text('guaranteeTitle', 'Título da garantia', true)}
        ${copy('guaranteeBody', 'Condições de garantia e reembolso')}
        ${list('trust', 'Até 2 destaques de confiança, um por linha no formato título | descrição')}
      `)}
      ${panel('steps', 'Após o pagamento', `
        ${text('stepsTitle', 'Título do passo a passo', true)}
        ${list('steps', 'Até 3 passos, um por linha no formato título | descrição')}
        ${text('stepsCta', 'Texto do botão desta seção', true)}
      `)}
      ${panel('faq', 'Perguntas frequentes', `
        ${area('Até 20 perguntas, uma por linha no formato pergunta | resposta', 'faq', lines(l.faq?.map(x => x.q + ' | ' + x.a)), null, 6)}
      `)}
      ${panel('closing', 'Chamada final', `
        ${text('closingLabel', 'Identificação acima do título', true)}
        ${text('closingTitle', 'Primeira linha do título')}
        ${text('closingAccent', 'Segunda linha em destaque')}
        ${text('closingCta', 'Texto do botão desta seção', true)}
        ${text('closingNote', 'Frase abaixo do botão', true)}
      `)}
      ${panel('store', 'Rodapé, vitrine e busca', `
        ${copy('disclaimer', 'Aviso no rodapé')}
        ${field('Título comercial', 'commercial_title', l.commercial_title, 180, true)}
        <label class="field">Quantidade de páginas<input name="page_count" type="number" min="1" max="10000" value="${escape(l.page_count)}"></label>
        ${area('Descrição para os mecanismos de busca', 'seo_description', l.seo_description, 160)}
        ${area('Questão demonstrativa da vitrine e da página de vendas', 'question', demo.question, 2000)}
        ${area('De 2 a 5 alternativas (uma por linha)', 'options', lines(demo.options))}
        <label class="field">Alternativa correta<input name="correct" type="number" min="1" max="5" value="${Number.isInteger(demo.correct) ? demo.correct + 1 : ''}"></label>
        ${area('Resolução comentada', 'explanation', demo.explanation, 2500)}
      `)}
      ${panel('extras', 'Adicionais da compra', bumpHTML)}
      <div class="editor-actions">
        <div class="error-message" role="alert"></div>
        <button type="button" data-act="v8-try" data-id="${escape(p.id)}" class="btn outline">Prévia sem salvar</button>
        <button type="submit" class="btn primary">Salvar apresentação</button>
      </div>
    </form>`;
}

export function parseLanding(form) {
  const value = name => String(form.get(name) ?? '').trim();
  const items = name => value(name).split(/\r?\n/).map(row => row.trim()).filter(Boolean);
  const shortList = (name, label, max, length) => {
    const values = items(name);
    if (values.length > max || values.some(row => row.length > length))
      throw Error(`Em ${label}, use até ${max} linhas de ${length} caracteres cada.`);
    return values;
  };
  const split = (name, hint, titleLimit, descriptionLimit) => items(name).map((row, index) => {
    const i = row.indexOf('|');
    if (i < 1 || !row.slice(i + 1).trim()) throw Error(`${hint} Confira a linha ${index + 1}.`);
    const title = row.slice(0, i).trim(), description = row.slice(i + 1).trim();
    if (title.length > titleLimit || description.length > descriptionLimit)
      throw Error(`${hint} Na linha ${index + 1}, use até ${titleLimit} caracteres antes da barra e ${descriptionLimit} depois.`);
    return {title, description};
  });
  const sections = {};
  for (const key of Object.keys(sectionTextLimits)) if (value(key)) sections[key] = value(key);
  for (const key of Object.keys(sectionLists)) if (value(key)) sections[key] = items(key);
  sections.hidden = form.getAll('hidden');
  sections.volumes = form.getAll('volumes');
  sections.scenes = form.getAll('scenes');
  if (value('mobileCover')) sections.mobileCover = value('mobileCover');
  sections.bonuses = [1, 2, 3, 4].map(n => {
    const get = key => value('bonus' + n + '_' + key);
    const bonus = {title: get('title'), description: get('description'), value: get('value')};
    if (get('asset')) bonus.asset = get('asset');
    if (!Object.values(bonus).some(Boolean)) return null;
    if (!bonus.title || !bonus.description) throw Error(`Preencha nome e descrição do bônus ${n}.`);
    return bonus;
  }).filter(Boolean);
  const body = value('sales_compare_body'), asset = value('sales_compare_asset');
  if (Boolean(body) !== Boolean(asset)) throw Error('Preencha o texto e escolha a imagem da comparação ou deixe ambos vazios.');
  return {
    sections, sales_headline: value('sales_headline'), sales_intro: value('sales_intro'),
    sales_body: value('sales_body'), sales_audience: shortList('sales_audience', 'perfis', 8, 300),
    sales_cards: split('sales_cards', 'Use título | texto nos destaques.', 48, 130),
    sales_exam_date: value('sales_exam_date'), sales_compare: body ? {asset, body} : null,
    sales_modules: split('sales_modules', 'Use título | descrição nos módulos.', 160, 650),
    commercial_title: value('commercial_title'), seo_description: value('seo_description'),
    page_count: value('page_count'), syllabus: shortList('syllabus', 'conteúdo programático', 50, 300),
    benefits: shortList('benefits', 'diferenciais', 20, 300),
    faq: split('faq', 'Use pergunta | resposta no FAQ.', 250, 1000).map(({title, description}) => ({q: title, a: description})),
    bump_product_ids: form.getAll('bump_product').filter(Boolean),
    demo: value('question') ? {
      question: value('question'), options: shortList('options', 'alternativas', 5, 500), correct: Number(value('correct')) - 1,
      explanation: value('explanation')
    } : null
  };
}
