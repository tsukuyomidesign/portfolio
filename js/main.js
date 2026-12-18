(() => {
  'use strict';

  const data = window.TSUKUYOMI_DATA || { works: [], services: [], process: [], telegram: 'https://t.me/tsukuyomidesign' };

  // ---------- helpers ----------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const pad2 = (n) => String(n).padStart(2, '0');

  // image/video: 'project-01.jpg' → assets/works/project-01.jpg (полные пути и ссылки остаются как есть)
  const resolveImage = (src) => (/^(https?:|data:|\/|assets\/|\.\.?\/)/.test(src) ? src : 'assets/works/' + src);

  // ---------- Hero: имя двумя слоями (тусклый + подсвеченный светом) ----------
  const title = document.getElementById('heroTitle');
  if (title) {
    const text = title.textContent.trim();
    title.textContent = '';
    ['hero__title-base', 'hero__title-lit'].forEach((className) => {
      const layer = document.createElement('span');
      layer.className = className;
      layer.setAttribute('aria-hidden', 'true');
      [...text].forEach((char, i) => {
        const span = document.createElement('span');
        span.className = 'ch';
        span.style.setProperty('--i', i);
        span.textContent = char;
        layer.appendChild(span);
      });
      title.appendChild(layer);
    });
  }

  // ---------- Работы ----------
  const workVideos = [];

  function renderWorks(root, works) {
    works.forEach((work, i) => {
      const item = el('li', 'work');
      item.dataset.reveal = '';
      item.style.setProperty('--d', i);

      const media = el('div', 'work__media');
      if (work.video) {
        const video = el('video');
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
        video.setAttribute('aria-label', work.title);
        if (work.image) video.poster = resolveImage(work.image);
        const src = resolveImage(work.video);
        // без постера показываем кадр на 0.1 с, чтобы карточка не была пустой
        video.src = /^data:/.test(src) || work.image ? src : src + '#t=0.1';
        media.appendChild(video);
        workVideos.push(video);
      } else if (work.image) {
        const img = el('img');
        img.src = resolveImage(work.image);
        img.alt = work.title;
        img.loading = 'lazy';
        media.appendChild(img);
      } else {
        media.appendChild(el('span', 'work__index', pad2(i + 1)));
      }
      if (work.demo) media.appendChild(el('span', 'work__tag', 'Демо'));

      const body = el('div', 'work__body');
      body.appendChild(el('p', 'work__cat', work.category || ''));
      body.appendChild(el('h3', 'work__title', work.title));
      body.appendChild(el('p', 'work__desc', work.description || ''));

      if (work.url) {
        const link = el('a', 'work__link', 'Смотреть проект');
        link.href = work.url;
        link.target = '_blank';
        link.rel = 'noopener';
        body.appendChild(link);
      } else {
        body.appendChild(el('span', 'work__link is-off', 'Ссылка появится позже'));
      }

      item.append(media, body);
      root.appendChild(item);
    });
  }

  // ---------- Услуги ----------
  function renderServices(root, services) {
    services.forEach((service, i) => {
      const row = el('li', 'service');
      row.dataset.reveal = '';
      row.style.setProperty('--d', Math.min(i, 4));

      const order = el('a', 'btn btn--ghost', 'Заказать');
      order.href = data.telegram;
      order.target = '_blank';
      order.rel = 'noopener';
      order.setAttribute('aria-label', 'Заказать: ' + service.title);

      row.append(
        el('h3', 'service__title', service.title),
        el('p', 'service__desc', service.description || ''),
        el('span', 'service__price', service.price || 'По запросу'),
        order
      );
      root.appendChild(row);
    });
  }

  // ---------- Процесс ----------
  function renderProcess(root, steps) {
    steps.forEach((step, i) => {
      const item = el('li', 'step');
      item.dataset.reveal = '';
      item.style.setProperty('--d', i);
      item.append(
        el('span', 'step__num', pad2(i + 1)),
        el('h3', 'step__title', step.title),
        el('p', 'step__text', step.text)
      );
      root.appendChild(item);
    });
  }

  const worksGrid = document.getElementById('worksGrid');
  const servicesList = document.getElementById('servicesList');
  const processList = document.getElementById('processList');
  if (worksGrid) renderWorks(worksGrid, data.works);
  if (servicesList) renderServices(servicesList, data.services);
  if (processList) renderProcess(processList, data.process);

  // ---------- Видео-превью работ: играют, пока карточка на экране ----------
  if (workVideos.length) {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canPlay = () => !reduceMotion && !document.documentElement.classList.contains('q-low');
    if ('IntersectionObserver' in window) {
      const videoObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const video = entry.target;
          if (entry.isIntersecting && canPlay()) {
            const played = video.play();
            if (played && played.catch) played.catch(() => {});
          } else {
            video.pause();
          }
        });
      }, { threshold: 0.35 });
      workVideos.forEach((video) => videoObserver.observe(video));
    }
  }

  // ---------- Появление при прокрутке ----------
  const revealItems = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const target = entry.target;
        target.classList.add('is-in');
        setTimeout(() => target.classList.add('is-settled'), 1600);
        observer.unobserve(target);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
    revealItems.forEach((node) => observer.observe(node));
  } else {
    revealItems.forEach((node) => node.classList.add('is-in', 'is-settled'));
  }

  // ---------- Мобильное меню ----------
  const nav = document.querySelector('.nav');
  const toggle = document.querySelector('.nav__toggle');
  const root = document.documentElement;

  function setMenu(open) {
    if (!nav || !toggle) return;
    nav.classList.toggle('is-open', open);
    root.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Меню');
  }

  if (nav && toggle) {
    toggle.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
    nav.querySelectorAll('.nav__links a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        setMenu(false);
        toggle.focus();
      }
    });
    const desktop = window.matchMedia('(min-width: 721px)');
    const onChange = (e) => { if (e.matches) setMenu(false); };
    if (desktop.addEventListener) desktop.addEventListener('change', onChange);
    else if (desktop.addListener) desktop.addListener(onChange);
  }

  // ---------- Год в подвале ----------
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // ---------- 3D-сцена (js/scene.js) ----------
  const sceneInstance = window.TSU && window.TSU.Scene
    ? window.TSU.Scene.init(document.getElementById('space'))
    : null;

  // ---------- Запасной режим (нет WebGL / не загрузился Three.js) ----------
  if (!sceneInstance) {
    document.documentElement.classList.add('no-3d');

    // активный раздел в доке
    const dockLinks = document.querySelectorAll('.dock a');
    if ('IntersectionObserver' in window && dockLinks.length) {
      const activeObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          dockLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id));
        });
      }, { threshold: 0.5 });
      ['works', 'services', 'process', 'contact'].forEach((id) => {
        const section = document.getElementById(id);
        if (section) activeObserver.observe(section);
      });
    }

    // свет на имени следует за курсором
    const heroTitle = document.getElementById('heroTitle');
    if (heroTitle && window.matchMedia('(hover: hover)').matches) {
      window.addEventListener('pointermove', (e) => {
        const r = heroTitle.getBoundingClientRect();
        heroTitle.style.setProperty('--lx', (e.clientX - r.left).toFixed(1) + 'px');
        heroTitle.style.setProperty('--ly', (e.clientY - r.top).toFixed(1) + 'px');
        heroTitle.style.setProperty('--lr', (window.innerHeight * 0.4).toFixed(0) + 'px');
      }, { passive: true });
    }
  }

  // ---------- связь карточек с 3D-объектами (js/cards.js) ----------
  if (window.TSU && window.TSU.Cards) {
    window.TSU.Cards.init();
  }
})();
