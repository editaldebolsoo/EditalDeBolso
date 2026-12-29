import {icon} from './campanha-icones.mjs';
import {offerSections} from './campanha-oferta.mjs';

const array = value => Array.isArray(value) ? value : [];
const caption = asset => String(asset.name || 'Página de amostra')
  .replace(/^(Amostra|Cena|Exemplo) · |\.(jpe?g|png|webp)$/gi, '').replaceAll('_', ' ');
const check = `<span class="check">${icon('check')}</span>`;

// Os destaques são trechos literais. Nunca interpretamos HTML enviado pelo painel.
function headline({s, title, rich}) {
  const ranges = [['accent', 'accent'], ['highlight', 'hl']].flatMap(([key, cls]) => {
    const start = s[key] ? title.indexOf(s[key]) : -1;
    return start < 0 ? [] : [{start, end: start + s[key].length, cls}];
  }).sort((a, b) => a.start - b.start);
  let result = '', cursor = 0;
  for (const {start, end, cls} of ranges) {
    if (start < cursor) continue;
    result += rich(title.slice(cursor, start)) + `<span class="${cls}">${rich(title.slice(start, end))}</span>`;
    cursor = end;
  }
  return result + rich(title.slice(cursor));
}

function productArt(ctx, pages = false) {
  const {p, s, cover, gallery, volumes, mobile, esc, img} = ctx;
  const sheets = gallery.length ? gallery : volumes;
  const book = (pages && (sheets[4] || sheets[0])) || cover || sheets[0];
  const left = sheets[pages ? 0 : 1] || sheets[0];
  const right = sheets[pages ? 3 : 2] || sheets.find(a => a !== left) || left;
  const loading = pages ? 'lazy' : 'eager';
  const face = `<span class="cover-type"><b>EDITAL DE BOLSO</b><strong>${esc(p.name)}</strong><small>${esc(p.org || 'Material digital')}</small></span>`;
  const sheet = (asset, side) => asset ? img(asset, 'product-sheet sheet-' + side, loading, false)
    : `<span class="product-sheet sheet-${side} paper-lines"></span>`;
  return `<div class="product-art product-art--${pages ? 'pages' : 'hero'}" role="img" aria-label="${esc(s.badge || p.name)} · ${book ? 'material digital' : 'capa ilustrativa'}">
    ${sheet(left, 'left')}${sheet(right, 'right')}
    <div class="product-book">${book ? img(book, '', loading, !pages) : face}</div>
    <div class="product-phone"><div class="phone-speaker"></div>${mobile || book ? img(mobile || book, '', loading) : face}</div>
  </div>`;
}

function collection(ctx) {
  const {volumes, gallery, cover, bonuses, esc, p, img} = ctx;
  const assets = (volumes.length ? volumes : gallery).slice(0, 21);
  const extras = bonuses.map(item => item.asset).filter(Boolean);
  if (!assets.length && !extras.length) return productArt(ctx, true);
  const tablet = cover || assets[0];
  return `<div class="collection-mockup" role="img" aria-label="Coleção de ${esc(p.name)}">
    ${assets.length ? `<div class="collection-volumes" style="--columns:${assets.length > 12 ? 7 : assets.length > 5 ? 5 : 3}">${assets.map(a => img(a)).join('')}</div>` : ''}
    ${tablet ? `<div class="collection-tablet">${img(tablet)}</div>` : ''}
    ${extras.length ? `<div class="collection-bonuses new-bonuses">${extras.map(a => img(a)).join('')}</div>` : ''}
  </div>`;
}

function hero(ctx) {
  const {p, l, s, scope, facts, esc, rich, cta, hasSamples} = ctx;
  const intro = l.sales_intro || p.description;
  const benefits = array(l.benefits);
  const note = s.note || facts || 'Material digital em PDF';
  const badge = s.badge || l.commercial_title || p.name;
  return `<div class="offerbar">${ctx.brand}<span>${rich(s.bar || scope.toUpperCase())}</span></div>
    <header class="hero"><div class="wrap hero-grid">
      <span class="badge-pill" data-reveal><span class="dot"></span>${esc(badge)}</span>
      <h1>${headline(ctx)}</h1>
      <div class="hero-art" data-reveal>${productArt(ctx)}</div>
      <div class="hero-copy" data-reveal>
        ${intro ? `<p class="lead">${rich(intro)}</p>` : ''}
        ${benefits.length ? `<ul class="bullets">${benefits.map(line => `<li>${check}<span>${rich(line)}</span></li>`).join('')}</ul>` : ''}
        ${cta(s.cta || 'QUERO MEU MATERIAL', hasSamples ? '#previas' : '#oferta', 'btn btn--lg hero-cta')}
        <div class="uso-linha"><span class="uso-icon" aria-hidden="true">${icon('read')}</span><p>${rich(note)}</p></div>
        ${p.org === 'ANPD' && !ctx.draft ? '<p><a href="/anpd.html">Ver todos os cargos da ANPD</a></p>' : ''}
      </div>
    </div></header>`;
}

function pain({p, s, rich}) {
  const icons = ['calendar','book','writing','memory','cost','plant'];
  const pains = array(s.pains).length ? s.pains : [
    'Falta de tempo', 'Apostilas extensas', 'Resumos à mão', 'Esquecimento', 'Cursos caros', 'Jornada de trabalho'
  ];
  return `<section class="sec dor-sec"><div class="wrap">
    <div class="sec-head" data-reveal>
      <h2 class="dor-titulo">${rich(s.painTitle || (p.org ? 'Estudar para ' + p.org : 'Estudar para um concurso'))}<br>${rich(s.painAccent || 'pode caber na sua rotina.')}</h2>
      <span class="orn" aria-hidden="true"></span>
    </div>
    <div class="dor-chips" data-reveal>${pains.map((text, i) =>
      `<span class="dor-chip">${icon(icons[i])}${rich(text)}</span>`
    ).join('')}</div>
    <p class="dor-fecho" data-reveal>${rich(s.painNote || 'Escolha um tema, reserve alguns minutos e **comece pelo que precisa revisar.**')}</p>
  </div></section>`;
}

function carousel(ctx, assets, scenes = false) {
  if (!assets.length) return '';
  const {p, s, assetUrl, displayUrl, esc} = ctx;
  const single = assets.length === 1;
  // Cada metade da faixa cobre a largura inteira até em catálogos com duas páginas.
  const repeat = single ? 1 : Math.ceil(4 / assets.length);
  const seconds = (scenes ? 4 : 5) * assets.length * repeat;
  const group = clone => `<div class="auto-group"${clone ? ' aria-hidden="true"' : ''}>${
    Array.from({length:repeat}, (_, n) => assets.map(asset => {
      const name = esc(caption(asset));
      const duplicate = clone || n > 0;
      const image = `<img alt="${duplicate ? '' : name}" width="1055" height="1492" loading="lazy" decoding="async" src="${esc(displayUrl(asset))}">`;
      if (scenes) return `<article class="auto-scene"${duplicate ? ' aria-hidden="true"' : ''}><div class="study-scene scene-0">
        <div class="scene-topline">${esc(s.scenesLabel || p.org || 'Edital de Bolso')}<span>${esc(s.scenesBadge || 'REVISÃO VISUAL')}</span></div>
        <div class="scene-device">${image}</div><div class="scene-caption">${name}<small>Composição ilustrativa · material digital</small></div>
      </div></article>`;
      return `<article class="auto-map"${duplicate ? ' aria-hidden="true"' : ''}><a class="map-preview" data-v8-sample="${esc(p.id)}" href="${esc(assetUrl(asset))}" target="_blank" rel="noopener" aria-label="Ampliar ${name}"${duplicate ? ' tabindex="-1"' : ''}>${image}</a></article>`;
    }).join('')).join('')
  }</div>`;
  return `<div class="auto-gallery${single ? ' is-single' : ''}" role="region" aria-label="${scenes ? 'Material em uso' : 'Páginas do material'}" data-playing="${!single}">
    <div class="auto-track" style="--flow-duration:${seconds}s">${group(false)}${single ? '' : group(true)}</div>
  </div>${single ? '' : `<div class="auto-controls">
    <button type="button" class="navbtn" data-sales-slide="-1" aria-label="Mover carrossel para a direita">←</button>
    <button type="button" class="auto-pause" data-sales-play aria-pressed="false">Pausar</button>
    <button type="button" class="navbtn" data-sales-slide="1" aria-label="Mover carrossel para a esquerda">→</button>
  </div>`}`;
}

function previews(ctx) {
  const {p, s, samples, gallery, esc, rich, assetUrl} = ctx;
  return `<section class="sec sec--cream2 edb-sales-gallery" id="previas"><div class="wrap">
    <div class="sec-head" data-reveal><h2>${rich(s.galleryTitle || 'Veja o material por dentro.')}</h2></div>
    ${carousel(ctx, gallery)}
    ${samples.length ? `<div class="sample-links">${samples.map(a =>
      `<a class="btn" data-v8-sample="${esc(p.id)}" href="${esc(assetUrl(a))}" target="_blank" rel="noopener">Abrir amostra grátis${samples.length > 1 ? ' · ' + esc(a.name) : ''} ↗</a>`
    ).join('')}</div>` : ''}
  </div></section>`;
}

function features({l, s, rich, cta}) {
  const icons = ['idea', 'read', 'review', 'phone'];
  const cards = array(l.sales_cards).length ? l.sales_cards : [
    {title:'Estudo no seu ritmo', description:'Divida o estudo em sessões curtas. Marque onde parou e retome na próxima pausa.'},
    {title:'Leitura ativa', description:'Anote as dúvidas que encontrar e consulte o material novamente para conferir as respostas.'},
    {title:'Revisão', description:'Volte aos trechos que exigiram mais atenção antes de avançar para o próximo assunto.'},
    {title:'PDF no celular', description:'Baixe o arquivo na sua biblioteca e abra no celular, tablet ou computador.'}
  ];
  return `<section class="sec"><div class="wrap">
    <div class="sec-head" data-reveal><h2>${rich(s.featuresTitle || 'Como usar o material no dia a dia')}</h2></div>
    <div class="feat-grid">${cards.map((card, i) => `<article class="feat-card" data-reveal>
      <div class="feat-ico">${icon(icons[i])}</div><h3>${rich(card.title)}</h3><p>${rich(card.description)}</p>
    </article>`).join('')}</div>
    <div class="feat-close" data-reveal>
      ${s.featuresNote ? `<p class="big">${rich(s.featuresNote)}</p>` : ''}
      ${cta(s.featuresCta || s.cta || 'QUERO MEU MATERIAL')}
    </div>
  </div></section>`;
}

function comparison({p, l, s, gallery, images, displayUrl, rich, esc, cta}) {
  const text = l.sales_compare?.body && images.get(l.sales_compare.asset);
  if (!text && gallery.length < 2) return '';
  const right = text || gallery[1];
  const labelLeft = text ? 'Texto corrido' : caption(gallery[0]);
  const labelRight = s.compareLabel || (text ? 'Material em PDF' : caption(right));
  const anpd = p.org === 'ANPD';
  const left = text ? `<div class="comp-img comparison-text${anpd ? ' comparison-text--anpd' : ''}">
    ${s.compareHeading ? (anpd ? `<h3>${rich(s.compareHeading)}</h3>` : `<small>${rich(s.compareHeading)}</small>`) : ''}
    ${l.sales_compare.body.split(/\n+/).filter(Boolean).map(line => `<p>${rich(line)}</p>`).join('')}
    ${s.compareFooter ? `<footer>${rich(s.compareFooter)}</footer>` : ''}
  </div>` : `<img class="comp-img" loading="lazy" alt="${esc(labelLeft)}" src="${esc(displayUrl(gallery[0]))}">`;
  return `<section class="sec sec--cream2" id="comparacao"><div class="wrap">
    <div class="sec-head" data-reveal>
      <h2>${rich(s.compareTitle || (text ? 'O mesmo assunto em dois formatos.' : 'Compare duas páginas do material.'))}</h2>
      <p>${rich(s.compareIntro || 'Arraste a linha para os lados para ver cada página.')}</p>
    </div>
    <div class="comp" data-reveal style="--p:42%">
      <img class="comp-img" src="${esc(displayUrl(right))}" alt="${esc(caption(right))}" loading="lazy" decoding="async">
      <div class="comp-corte">${left}</div>
      <span class="comp-rot comp-rot--esq" aria-hidden="true">${esc(labelLeft)}</span>
      <span class="comp-rot comp-rot--dir" aria-hidden="true">${esc(labelRight)}</span>
      <div class="comp-linha" aria-hidden="true"><span class="comp-alca">${icon('compare')}</span></div>
      <input class="comp-range" type="range" min="0" max="100" value="42" data-sales-compare aria-label="Comparar ${esc(labelLeft)} com ${esc(labelRight)}">
    </div>
    ${s.compareCaption ? `<p class="comp-nota" data-reveal>${rich(s.compareCaption)}</p>` : ''}
    ${s.compareSource ? `<p class="comp-credito">${rich(s.compareSource)}</p>` : ''}
    <div class="compare-action" data-reveal>${cta(s.compareCta || s.cta || 'QUERO MEU MATERIAL')}</div>
  </div></section>`;
}

function exercise({l, esc}) {
  const demo = l.demo;
  if (!demo?.question || !array(demo.options).length) return '';
  return `<section class="sec"><div class="wrap">
    <div class="sec-head"><h2>Experimente uma questão</h2></div>
    <form class="v8-question" data-v8-question>
      <p>${esc(demo.question)}</p><fieldset><legend>Marque uma alternativa</legend>
        ${demo.options.map((option, i) => `<label><input type="radio" name="answer" value="${i}" required><span>${String.fromCharCode(65+i)}. ${esc(option)}</span></label>`).join('')}
      </fieldset>
      <button class="btn" type="submit">Conferir resposta</button>
      <div class="v8-answer" role="status"></div>
    </form>
  </div></section>`;
}

// As imagens editoriais ficam fora da lista de páginas da vitrine e da campanha.
export function campaignImages(p) {
  const s = p.landing?.sections || {};
  const assets = array(p.assets);
  const cover = assets.find(a => a.kind === 'cover');
  const samples = assets.filter(a => a.kind === 'sample');
  const all = assets.filter(a => a.kind === 'gallery').sort((a,b) =>
    String(a.name).localeCompare(String(b.name), 'pt-BR', {numeric:true}));
  const images = new Map(all.map(a => [a.id,a]));
  const volumes = all.filter(a => array(s.volumes).includes(a.id));
  const mobile = images.get(s.mobileCover);
  const reserved = new Set([mobile, ...volumes, ...array(s.bonuses).map(b => images.get(b.asset))]);
  const sceneImages = all.filter(a => array(s.scenes).includes(a.id) && !reserved.has(a));
  const gallery = all.filter(a => !reserved.has(a) && !sceneImages.includes(a))
    .sort((a,b) => Number(/^Amostra · /.test(b.name)) - Number(/^Amostra · /.test(a.name)));
  return {cover, samples, images, volumes, mobile, gallery, sceneImages};
}

export function campaignPage({p, config, draft, purchaseUrl, esc, cash, kind}) {
  const l = p.landing || {}, s = l.sections || {};
  const visible = key => !array(s.hidden).includes(key);
  const {cover, samples, images, volumes, mobile, gallery, sceneImages} = campaignImages(p);
  const bonuses = visible('bonuses') ? array(s.bonuses).map(b => ({...b, asset:images.get(b.asset)})) : [];
  const count = p.file_count ?? array(p.materials).filter(a => !a.retired_at).length;
  const facts = [[count,'PDF','PDFs'],[l.page_count,'página','páginas'],[p.question_count,'questão','questões']]
    .filter(([n]) => n > 0).map(([n,one,many]) => n + ' ' + (Number(n) === 1 ? one : many)).join(' · ');
  const scope = [p.org,p.exam_role,kind].filter(Boolean).join(' · ');
  const contents = String(p.includes_text || '').split('\n').map(line => line.trim()).filter(Boolean);
  const modules = array(l.sales_modules).length ? l.sales_modules : contents.map(title => ({title}));
  const assetUrl = a => '/api/preview?product=' + encodeURIComponent(p.id) + '&asset=' + encodeURIComponent(a.id) + (draft ? '&draft=1' : '');
  const displayUrl = a => assetUrl(a) + (draft ? '' : '&display=1');
  const img = (a, cls = '', loading = 'lazy', priority = false) =>
    `<img${cls ? ` class="${cls}"` : ''} src="${esc(displayUrl(a))}" alt="" loading="${loading}"${priority ? ' fetchpriority="high"' : ' fetchpriority="low"'} decoding="async">`;
  const rich = text => esc(text).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  const cta = (label, target = '#oferta', classes = 'btn') =>
    `<a href="${esc(target)}" class="${classes}">${esc(label)} <span class="arr" aria-hidden="true">→</span></a>`;
  const logo = '<img class="edb-logo" src="/campanha/edital-de-bolso.png" alt="Edital de Bolso" width="1600" height="440">';
  const ctx = {
    brand:draft ? logo : `<a class="edb-brand" href="/">${logo}</a>`,
    p, l, s, config, draft, purchaseUrl, scope, facts, contents, modules, images, gallery, volumes, cover, mobile,
    title:l.sales_headline || l.commercial_title || p.name || 'Material digital',
    samples, bonuses, esc, rich, cash, assetUrl, displayUrl, cta, visible, img, check, icon,
    canBuy:!draft && config.paymentsEnabled && count > 0,
    hasSamples:visible('gallery') && (gallery.length || samples.length),
    art:() => collection(ctx), pagesArt:() => productArt(ctx, true)
  };
  const scenes = sceneImages.length ? sceneImages : gallery;
  return `<div class="edb-sales">
    ${hero(ctx)}
    ${visible('pain') ? pain(ctx) : ''}
    ${ctx.hasSamples ? previews(ctx) : ''}
    ${visible('features') ? features(ctx) : ''}
    ${visible('compare') ? comparison(ctx) : ''}
    ${visible('scenes') && scenes.length ? `<section class="sec"><div class="wrap">${carousel(ctx, scenes, true)}</div></section>` : ''}
    ${exercise(ctx)}
    ${offerSections(ctx)}
  </div>`;
}
