function setupCarousel(controls, reduced) {
  const frame = controls.previousElementSibling;
  const track = frame.querySelector('.auto-track');
  const button = controls.querySelector('[data-sales-play]');
  function pause(paused) {
    frame.dataset.playing = String(!paused);
    button.textContent = paused ? 'Continuar' : 'Pausar';
    button.setAttribute('aria-pressed', String(paused));
    track.style.animationPlayState = paused ? 'paused' : 'running';
  }
  if (reduced) {
    button.hidden = true;
    frame.classList.add('manual');
  } else {
    button.onclick = () => pause(frame.dataset.playing === 'true');
    frame.onfocusin = e => {
      if (!e.target.matches(':focus-visible')) return;
      pause(true);
      e.target.scrollIntoView({block:'nearest',inline:'center'});
    };
  }
  for (const arrow of controls.querySelectorAll('[data-sales-slide]')) {
    arrow.onclick = () => {
      const direction = Number(arrow.dataset.salesSlide);
      if (reduced) {
        const max = frame.scrollWidth - frame.clientWidth;
        const [first, second] = track.firstElementChild.children;
        const step = second.offsetLeft - first.offsetLeft;
        frame.scrollLeft = direction < 0 && frame.scrollLeft <= 1 ? max
          : direction > 0 && frame.scrollLeft >= max - 1 ? 0 : frame.scrollLeft + step * direction;
        return;
      }
      const next = direction === -1 ? 'reverse' : 'normal';
      if ((track.style.animationDirection || 'normal') !== next) {
        // Espelhe o progresso ao inverter. Assim a faixa não salta nem para no instante zero.
        const animation = track.getAnimations?.()[0];
        const duration = animation?.effect.getTiming().duration;
        if (duration > 0) animation.currentTime = duration - animation.currentTime % duration;
        track.style.animationDirection = next;
      }
      pause(false);
    };
  }
}

function setupExamDate(node) {
  if (!node) return;
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
  const days = Math.round((Date.parse(node.dataset.examDate)-Date.parse(today))/86400000);
  if (days >= 0) {
    node.textContent = days === 0 ? 'A prova é hoje.' : days === 1 ? 'A prova é amanhã.'
      : 'Faltam ' + days + ' dias para a prova de ' + node.dataset.examDate.split('-').reverse().join('/') + '.';
    node.hidden = false;
  }
}

export function setupSales(root) {
  const page = root.querySelector('.edb-sales');
  if (!page) return () => {};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setupExamDate(page.querySelector('[data-exam-date]'));
  page.querySelectorAll('.auto-controls').forEach(controls => setupCarousel(controls, reduced));
  const slider = page.querySelector('[data-sales-compare]');
  if (slider) {
    const stage = slider.parentElement;
    slider.oninput = () => {
      stage.style.setProperty('--p', slider.value + '%');
      stage.querySelector('.comp-rot--esq').style.opacity = slider.value < 16 ? 0 : 1;
      stage.querySelector('.comp-rot--dir').style.opacity = slider.value > 84 ? 0 : 1;
    };
    slider.oninput();
  }
  function toggleAnswer(button, open) {
    const answer = button.nextElementSibling;
    button.parentElement.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
    answer.setAttribute('aria-hidden', String(!open));
    answer.style.maxHeight = open ? answer.scrollHeight + 'px' : '';
  }
  for (const button of page.querySelectorAll('.faq-q')) {
    button.onclick = () => {
      const previous = page.querySelector('.faq-item.open .faq-q');
      if (previous) toggleAnswer(previous, false);
      if (previous !== button) toggleAnswer(button, true);
    };
  }
  const resize = new ResizeObserver(() => {
    for (const answer of page.querySelectorAll('.faq-item.open .faq-a')) {
      answer.style.maxHeight = answer.scrollHeight + 'px';
    }
    const text = page.querySelector('.comparison-text');
    if (text?.clientHeight) {
      text.style.removeProperty('--text-size');
      for (let size = 2.3; size >= 1.2 && text.scrollHeight > text.clientHeight; size -= 0.1) {
        text.style.setProperty('--text-size', size.toFixed(1) + 'cqw');
      }
    }
  });
  resize.observe(page);
  let observer;
  if (!reduced && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) if (isIntersecting) {
        target.classList.add('in');
        observer.unobserve(target);
      }
    }, {rootMargin:'0px 0px 24px'});
    for (const block of page.querySelectorAll('[data-reveal]')) {
      if (block.getBoundingClientRect().top <= window.innerHeight) block.classList.add('in');
      else observer.observe(block);
    }
    page.classList.add('is-ready');
  }
  return () => {
    observer?.disconnect();
    resize.disconnect();
    page.classList.remove('is-ready');
  };
}
