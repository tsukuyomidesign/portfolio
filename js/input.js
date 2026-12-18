/**
 * TSU.Input — ввод: курсор/палец и прокрутка.
 * pointer: сглаженные NDC-координаты (-1..1) и influence (0..1, плавно гаснет, когда курсор ушёл).
 * scroll:  s — «номер станции» (0..4, дробный) по позиции в документе, sSmooth — сглаженный.
 */
(() => {
  'use strict';
  const TSU = (window.TSU = window.TSU || {});

  const SECTION_IDS = ['hero', 'works', 'services', 'process', 'contact'];
  const root = document.documentElement;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0, influence: 0, active: false, touch: false, speed: 0 };
  const scroll = { y: 0, ySmooth: window.scrollY, s: 0, sSmooth: 0, velocity: 0, section: 0, local: 0, bump: 0 };

  const breaks = [];
  const tops = [];
  let measureQueued = false;
  let lastY = 0;
  let lastActivity = performance.now();

  const smooth = (f) => f * f * (3 - 2 * f);

  function measure() {
    measureQueued = false;
    const maxScroll = Math.max(1, root.scrollHeight - window.innerHeight);
    let prev = 0;
    breaks.length = 0;
    tops.length = 0;
    SECTION_IDS.forEach((id, i) => {
      const el = document.getElementById(id);
      let y = el ? el.getBoundingClientRect().top + window.scrollY : prev;
      tops.push(y);
      if (i === 0) y = 0;
      else if (i === SECTION_IDS.length - 1) y = maxScroll;
      else y = Math.min(y, maxScroll);
      y = Math.max(y, prev + (i ? 1 : 0));
      breaks.push(y);
      prev = y;
    });
  }

  function queueMeasure() {
    if (measureQueued) return;
    measureQueued = true;
    requestAnimationFrame(measure);
  }

  function computeStation(y) {
    const last = breaks.length - 1;
    if (y <= breaks[0]) return 0;
    if (y >= breaks[last]) return last;
    let i = 0;
    while (i < last - 1 && y >= breaks[i + 1]) i++;
    const f = (y - breaks[i]) / (breaks[i + 1] - breaks[i]);
    return i + f * 0.4 + smooth(f) * 0.6;   // лёгкая «задержка» у станций
  }

  function setPointer(clientX, clientY, isTouch) {
    pointer.tx = (clientX / window.innerWidth) * 2 - 1;
    pointer.ty = -((clientY / window.innerHeight) * 2 - 1);
    pointer.active = true;
    pointer.touch = isTouch;
    lastActivity = performance.now();
  }

  function init() {
    measure();
    window.addEventListener('resize', queueMeasure);
    window.addEventListener('load', queueMeasure);
    if ('ResizeObserver' in window) new ResizeObserver(queueMeasure).observe(document.body);

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;      // касания обрабатываем ниже
      setPointer(e.clientX, e.clientY, false);
    }, { passive: true });
    root.addEventListener('pointerleave', () => { pointer.active = false; });

    const onTouch = (e) => {
      const t = e.touches[0];
      if (t) setPointer(t.clientX, t.clientY, true);
    };
    window.addEventListener('touchstart', onTouch, { passive: true });
    window.addEventListener('touchmove', onTouch, { passive: true });
    const onTouchEnd = () => { pointer.active = false; };
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
  }

  // instant = без сглаживания (prefers-reduced-motion)
  function update(dt, instant) {
    const y = window.scrollY;
    const s = computeStation(y);
    const kScroll = instant ? 1 : 1 - Math.exp(-dt * 5);

    scroll.y = y;
    scroll.s = s;
    scroll.sSmooth += (s - scroll.sSmooth) * kScroll;
    scroll.velocity = dt > 0 ? (y - lastY) / dt / Math.max(window.innerHeight, 1) : 0;
    if (Math.abs(y - lastY) > 0.5) lastActivity = performance.now();
    lastY = y;
    scroll.section = Math.round(scroll.sSmooth);
    scroll.local = scroll.sSmooth - Math.floor(scroll.sSmooth);

    // импульс перехода: максимум, когда верх секции проходит середину экрана
    scroll.ySmooth += (y - scroll.ySmooth) * (instant ? 1 : 1 - Math.exp(-dt * 7));
    const vh = window.innerHeight;
    let bump = 0;
    for (let i = 1; i < tops.length; i++) {
      const v = 1 - Math.min(Math.abs(tops[i] - scroll.ySmooth - vh * 0.5) / (vh * 0.32), 1);
      if (v > bump) bump = v;
    }
    scroll.bump = smooth(bump);

    const kPointer = instant ? 1 : 1 - Math.exp(-dt * 8);
    if (pointer.active) {
      const px = pointer.x;
      const py = pointer.y;
      pointer.x += (pointer.tx - pointer.x) * kPointer;
      pointer.y += (pointer.ty - pointer.y) * kPointer;
      pointer.speed = dt > 0 ? Math.hypot(pointer.x - px, pointer.y - py) / dt : 0;
    } else {
      pointer.speed = 0;
    }
    const target = pointer.active ? 1 : 0;
    pointer.influence += (target - pointer.influence) * (instant ? 1 : 1 - Math.exp(-dt * 3));
  }

  const idleSeconds = () => (performance.now() - lastActivity) / 1000;

  TSU.Input = { init, update, idleSeconds, measure: queueMeasure, pointer, scroll, SECTION_IDS, _breaks: breaks };
})();
