// Blocos de venda compartilhados pela prévia do painel e pelas páginas públicas.
const rows = value => Array.isArray(value) ? value : [];
const twoDigits = i => String(i + 1).padStart(2, '0');

function cardText(line, rich) {
  const [title, ...rest] = String(line).split('|');
  const description = rest.join('|').trim();
  return `<h3>${rich(title.trim())}</h3>${description ? `<p>${rich(description)}</p>` : ''}`;
}

function emphasis({l, s, rich, cta, pagesArt}) {
  if (!s.emphasisTitle && !l.sales_body) return '';
  const pages = pagesArt();
  const paragraphs = String(l.sales_body || '').split(/\n\s*\n/).filter(Boolean);
  return `<section class="urgency">
    <div class="wrap" data-reveal>
      ${pages ? `<div class="urgency-art">${pages}</div>` : ''}
      <h2>${rich(s.emphasisTitle || 'Como aproveitar o material nos seus estudos')}</h2>
      ${paragraphs.map(text => `<p>${rich(text)}</p>`).join('')}
      ${cta(s.emphasisCta || s.offerCta || s.cta || 'QUERO O MATERIAL COMPLETO')}
    </div>
  </section>`;
}

function audience({l, s, rich, check}) {
  const items = rows(l.sales_audience);
  if (!items.length) return '';
  return `<section class="sec sec--cream2"><div class="wrap">
    <div class="sec-head" data-reveal><h2>${rich(s.audienceTitle || 'Esse material é para você que…')}</h2></div>
    <div class="whom-grid">${items.map(line =>
      `<article class="whom-card" data-reveal>${check}${cardText(line, rich)}</article>`
    ).join('')}</div>
  </div></section>`;
}

function groupedSyllabus(syllabus, rich) {
  const groups = [];
  for (const line of syllabus) {
    const heading = /^\*\*(.+)\*\*$/u.exec(line);
    if (heading) {
      groups.push({title:heading[1], topics:[]});
      continue;
    }
    const topic = /^(.+?)\s*·\s*pág\.\s*(\d+)$/u.exec(line);
    if (!topic || !groups.length) return '';
    groups.at(-1).topics.push({title:topic[1], page:topic[2]});
  }
  if (!groups.length || groups.some(group => !group.topics.length)) return '';
  return `<details class="sales-syllabus sales-syllabus--grouped">
    <summary>Ver sumário das apostilas</summary>
    <div class="sales-syllabus-books">
      ${groups.map(({title, topics}) => `<section class="sales-syllabus-book">
        <h3>${rich(title)}</h3>
        <ul>${topics.map(({title, page}) => `<li><span>${rich(title)}</span><span class="sales-syllabus-page">pág. ${page}</span></li>`).join('')}</ul>
      </section>`).join('')}
    </div>
  </details>`;
}

function contentsBlock({p, l, s, facts, modules, rich, check}, artwork) {
  const syllabus = rows(l.syllabus);
  if (!modules.length && !syllabus.length && !s.contentsIntro && !s.contentsTitle && !s.contentsBadge) return '';
  const intro = s.contentsIntro || p.description;
  const items = modules.length ? modules : syllabus.map(title => ({title}));
  const grouped = p.org === 'ANPD' && modules.length ? groupedSyllabus(syllabus, rich) : '';
  return `<section class="sec" id="conteudo"><div class="wrap">
    <div class="sec-head" data-reveal><h2>${rich(s.contentsTitle || 'O que você recebe')}</h2></div>
    <div class="receive-card" data-reveal>
      ${artwork}
      <div class="recv-copy">
        <span class="flash-badge">✦ ${rich(s.contentsBadge || facts || 'Material digital em PDF')}</span>
        <p class="sub">${rich(l.commercial_title || p.name)}</p>
        ${intro ? `<p class="txt">${rich(intro)}</p>` : ''}
        ${items.length ? `<ul class="recv-list">${items.map(({title, description}) =>
          `<li>${check}<span>${rich(title)}${description ? ` — ${rich(description)}` : ''}</span></li>`
        ).join('')}</ul>` : ''}
        ${!grouped && modules.length && syllabus.length ? `<details class="sales-syllabus">
          <summary>${syllabus.some(item => /· pág\. \d+$/u.test(item)) ? 'Ver sumário das apostilas' : 'Ver conteúdo programático'}</summary>
          <ul class="recv-list">${syllabus.map(item => `<li>${check}<span>${rich(item)}</span></li>`).join('')}</ul>
        </details>` : ''}
      </div>
    </div>
    ${grouped}
  </div></section>`;
}

function bonusBlock({esc, rich, displayUrl, check, s}, bonuses) {
  if (!bonuses.length) return '';
  const single = bonuses.length === 1;
  return `<section class="sec sec--cream2"><div class="wrap">
    <div class="bonus-tease" data-reveal>
      <div class="t1">${rich(s.bonusesIntro || 'E VOCÊ AINDA LEVA')}</div>
      <h2 class="t2">${rich(s.bonusesTitle || (single ? 'ESTE BÔNUS' : 'TODOS ESTES BÔNUS'))}</h2>
      <div class="bonus-flag">🎁 ${bonuses.length} BÔNUS ${single ? 'INCLUÍDO' : 'INCLUÍDOS'}</div>
    </div>
    <div class="bonus-grid">${bonuses.map((bonus, i) => {
      const [description, ...highlights] = String(bonus.description || '').split(/\n+/).filter(Boolean);
      return `<article class="bonus-card" data-reveal>
        <div class="top">
          <span class="bonus-num">BÔNUS ${twoDigits(i)}</span>
          ${bonus.asset ? `<img alt="${esc(bonus.title)}" loading="lazy" decoding="async" src="${esc(displayUrl(bonus.asset))}">` : ''}
        </div>
        <div class="body">
          <h3>${rich(bonus.title)}</h3>
          ${description ? `<p class="desc">${rich(description)}</p>` : ''}
          ${highlights.length ? `<ul>${highlights.map(line => `<li>${check}<span>${rich(line)}</span></li>`).join('')}</ul>` : ''}
          <div class="value-tag">
            ${bonus.value ? `<span class="strike">${esc(bonus.value)}</span>` : ''}
            <span class="free">${esc(s.bonusTag || 'INCLUÍDO')}</span>
          </div>
        </div>
      </article>`;
    }).join('')}</div>
  </div></section>`;
}

function extrasBlock({p, canBuy, cash, esc}) {
  const extras = rows(p.bumps);
  if (!canBuy || !extras.length) return '';
  return `<div class="edb-sales-extras">
    <h3>Adicionais opcionais no checkout</h3>
    <ul>${extras.map(item => `<li>
      ${item.cover_url ? `<img src="${esc(item.cover_url)}" alt="" width="58" height="76" loading="lazy" decoding="async">` : ''}
      <div><h4>${esc(item.name)}</h4>${item.description ? `<p>${esc(item.description)}</p>` : ''}</div>
      <strong>+ ${cash(item.price_cents)}</strong>
    </li>`).join('')}</ul>
  </div>`;
}

function plan(ctx, artwork, bonuses, delivery) {
  const {p, l, s, canBuy, draft, purchaseUrl, contents, modules, facts, cash, esc, rich, cta, check, icon} = ctx;
  const items = rows(s.offerItems).length ? s.offerItems : contents.length ? contents : modules.map(item => item.title);
  const labels = items.length ? items : [l.commercial_title || p.name];
  const status = draft ? 'Prévia do anúncio' : 'Pagamento indisponível no momento';
  const label = s.offerLabel || '';
  const shortLabel = label.replace(/^.+\s+no\s+(último edital)$/i, '$1');
  return `<section class="sec sec--plans-cream" id="oferta" aria-labelledby="oferta-titulo"><div class="wrap">
    <div class="sec-head" data-reveal>
      ${ctx.visible('emphasis') && l.sales_exam_date ? `<p class="urg-badge" data-exam-date="${esc(l.sales_exam_date)}" hidden></p>` : ''}
      ${label || s.offerValue ? `<span class="urg-badge">
        <span aria-hidden="true">⏰</span>
        ${label ? `<span class="urg-txt">${rich(label)}</span><span class="urg-txt-curto">${rich(shortLabel)}</span>` : ''}
        ${s.offerValue ? `<b class="urg-time">${rich(s.offerValue)}</b>` : ''}
      </span>` : ''}
      <h2 id="oferta-titulo">${rich(s.offerTitle || 'Tudo o que você recebe com a compra')}</h2>
    </div>
    <div class="plans-grid plans-grid--unico">
      <article class="plan plan--feature" data-reveal>
        <span class="mini-urg">⚡ ${rich(s.offerBadge || facts || 'MATERIAL DIGITAL EM PDF')}</span>
        <h3>${rich(s.planTitle || l.commercial_title || p.name)}</h3>
        ${artwork}
        <ul>
          ${labels.map(item => `<li>${check}<span>${rich(item)}</span></li>`).join('')}
          ${bonuses.map((bonus, i) => `<li class="bonus-line"><span class="bonus-icon" aria-hidden="true">${icon('gift')}</span>
            <span><strong>Bônus ${twoDigits(i)}</strong> - ${rich(bonus.title)}</span>
          </li>`).join('')}
        </ul>
        ${s.oldPrice ? `<p class="price-old">De <s>${esc(s.oldPrice)}</s> por</p>` : ''}
        <p class="price-now">${cash(p.price_cents)}</p>
        <p class="price-inst">${rich(s.paymentNote || 'Pagamento único pelo Mercado Pago')}</p>
        ${canBuy ? cta(s.offerCta || s.cta || 'QUERO O MATERIAL COMPLETO', purchaseUrl, 'btn btn--block btn-pulse')
          : `<button type="button" class="btn btn--block" disabled>${status}</button>`}
        <div class="selos-pgto"><span>⚡ Acesso digital</span><span>💳 Mercado Pago</span></div>
        <ul class="trilho">
          <li>${icon('checkCircle')}<span><i>Pagamento</i><b>ÚNICO</b></span></li>
          <li>${icon('seal')}<span><i>Material</i><b>EM PDF</b></span></li>
          <li>${icon('lock')}<span><i>Acesso</i><b>PESSOAL</b></span></li>
        </ul>
      </article>
    </div>
    ${extrasBlock(ctx)}
    <div class="plans-close" data-reveal><p>Pagamento único, sem mensalidade ou assinatura.</p><p>${delivery}</p></div>
  </div></section>`;
}

function guarantee({s, rich, icon}) {
  const cards = rows(s.trust).length ? s.trust : [
    'Pagamento pelo Mercado Pago | Confira os itens e o valor da compra antes de concluir o pagamento.',
    'Material independente | O Edital de Bolso produz materiais de estudo sem vínculo com a banca organizadora.'
  ];
  const sevenDays = /\bincondicional\b/i.test(s.guaranteeTitle)
    && /\b(?:7|sete)\s+dias\b/i.test(s.guaranteeTitle);
  return `<section class="sec"><div class="wrap">
    ${s.guaranteeTitle || s.guaranteeBody ? `<div class="garantia-card" data-reveal>
      ${sevenDays
        ? '<img class="selo-7" alt="" loading="lazy" decoding="async" src="/campanha/selo-garantia.webp">'
        : `<span class="selo-7" aria-hidden="true">${icon('seal')}</span>`}
      <div class="garantia-copy">
        <h2>${rich(s.guaranteeTitle || 'Garantia')}</h2>
        ${s.guaranteeBody ? `<p>${rich(s.guaranteeBody)}</p>` : ''}
      </div>
    </div>` : ''}
    <div class="seg-grid">${cards.map((line, i) => `<div class="seg-card" data-reveal>
      <span class="ico" aria-hidden="true">${icon(i ? 'certificate' : 'shield')}</span>
      <div>${cardText(line, rich)}</div>
    </div>`).join('')}</div>
  </div></section>`;
}

function stepsBlock({s, config, rich, cta}, delivery) {
  const steps = rows(s.steps).length ? s.steps : [
    config.guestCheckout ? 'Informe seu e-mail | Use o endereço em que deseja receber o acesso.' : 'Entre na sua conta | Use a conta em que deseja acessar o material.',
    'Conclua a compra | Confira os itens e pague pelo Mercado Pago.',
    'Abra a biblioteca | ' + delivery
  ];
  return `<section class="sec sec--cream2"><div class="wrap">
    <div class="sec-head" data-reveal><h2>${rich(s.stepsTitle || 'Como comprar e acessar o material')}</h2></div>
    <div class="steps-grid">${steps.map((line, i) => `<article class="step-card" data-reveal>
      <span class="step-num">${i + 1}</span>${cardText(line, rich)}
    </article>`).join('')}</div>
    <div class="steps-action" data-reveal>${cta(s.stepsCta || s.cta || 'QUERO MEU MATERIAL')}</div>
  </div></section>`;
}

function faqBlock({l, rich, icon, esc}, delivery, email) {
  const questions = rows(l.faq).map(item => [rich(item.q), rich(item.a)]);
  if (!questions.length) {
    questions.push(
      ['O material é físico ou digital?', 'Os arquivos são digitais, em formato PDF.'],
      ['Onde encontro meus PDFs?', delivery],
      ['Como peço ajuda com meu pedido?', `Escreva para <span data-landing-support-email>${esc(email)}</span> e informe o número do pedido.`]
    );
  }
  return `<section class="sec"><div class="wrap">
    <div class="sec-head" data-reveal><h2>Perguntas frequentes</h2></div>
    <div class="faq" data-reveal>${questions.map(([question, answer], i) => `<div class="faq-item">
      <button class="faq-q" type="button" aria-expanded="false" aria-controls="campanha-faq-${i}">
        <span>${question}</span><span class="tog" aria-hidden="true">${icon('plus')}</span>
      </button>
      <div class="faq-a" id="campanha-faq-${i}" aria-hidden="true"><p>${answer}</p></div>
    </div>`).join('')}</div>
  </div></section>`;
}

function closing({s, scope, rich, cta}) {
  return `<section class="fecho"><div class="fecho-in">
    <span class="fecho-olho">${rich(s.closingLabel || scope || 'Edital de Bolso')}</span>
    <h2>${rich(s.closingTitle || 'Comece a estudar hoje.')} ${s.closingAccent ? `<em>${rich(s.closingAccent)}</em>` : ''}</h2>
    ${cta(s.closingCta || s.cta || 'QUERO MEU MATERIAL')}
    <p class="fecho-micro">${rich(s.closingNote || 'Acesso digital · Pagamento único')}</p>
  </div></section>`;
}

function footer({s, rich, esc, brand}, email) {
  return `<footer class="rodape"><div class="rodape-in">
    ${brand}
    <p class="rodape-contato"><a data-landing-contact data-landing-support-email href="mailto:${esc(email)}">${esc(email)}</a></p>
    <p class="rodape-legal">${rich(s.disclaimer || 'Material de estudo independente, sem vínculo com o órgão ou com a banca organizadora. Consulte sempre o edital oficial do concurso.')}</p>
    <p class="rodape-topo">© ${new Date().getFullYear()} · <a href="/">EDITAL DE BOLSO</a> · Todos os direitos reservados.</p>
    <p class="rodape-links">
      <a href="/politica.html">Compra, reembolso e privacidade</a> ·
      <a href="/cookies.html">Política de cookies</a> ·
      <button type="button" data-act="cookie-settings">Preferências de cookies</button>
    </p>
  </div></footer>`;
}

export function offerSections(ctx) {
  const {config, visible, art} = ctx;
  const delivery = config.guestCheckout
    ? 'Após a aprovação, enviamos o link da biblioteca ao e-mail da compra.'
    : 'Após a aprovação, abra Minha biblioteca usando a conta da compra.';
  const email = config.seller?.email || 'contato@editaldebolso.lbthub.com';
  const bonuses = visible('bonuses') ? ctx.bonuses : [];
  const collection = art();
  const artwork = collection ? `<div class="art">${collection}</div>` : '';
  return [
    visible('emphasis') && emphasis(ctx),
    visible('audience') && audience(ctx),
    visible('contents') && contentsBlock(ctx, artwork),
    bonusBlock(ctx, bonuses),
    plan(ctx, artwork, bonuses, delivery),
    visible('guarantee') && guarantee(ctx),
    visible('steps') && stepsBlock(ctx, delivery),
    visible('faq') && faqBlock(ctx, delivery, email),
    visible('closing') && closing(ctx),
    footer(ctx, email)
  ].filter(Boolean).join('');
}
