/**
 * TSU.Logo — анимация логотипа: звезда → штрих → серп → финальный знак.
 * Играет один раз за сессию (sessionStorage), потом знак просто стоит в шапке.
 * Принудительный повтор: добавь ?logo к адресу.
 * Нужен GSAP. Без него, при prefers-reduced-motion или в режиме q-low анимация пропускается.
 */
(() => {
  'use strict';
  const root = document.documentElement;
  const overlay = document.getElementById('logoIntro');
  const hdr = document.querySelector('.nav__logo');
  const KEY = 'tsuLogo';

  const finish = (played) => {
    root.classList.remove('logo-intro', 'logo-flight');
    if (overlay) overlay.remove();
    if (played) { try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* не критично */ } }
  };

  if (!root.classList.contains('logo-intro') || !overlay || !hdr || !window.gsap || root.classList.contains('q-low')) {
    finish(false);
    return;
  }

  const crescent = document.getElementById('tsuCrescent').getAttribute('d');
  const star = document.getElementById('tsuStar').getAttribute('d');
  const ARC = 'M572 455C520 480 430 495 405 470C390 440 450 370 550 295C650 225 780 185 860 172C925 165 925 205 880 255L830 298';
  const CX = 690, CY = 372;

  overlay.innerHTML = `<svg viewBox="317 105 740 520" aria-hidden="true" focusable="false">
<defs>
<linearGradient id="ti-silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#dfe2e7"/><stop offset="1" stop-color="#aeb3bb"/></linearGradient>
<filter id="ti-glowR" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="ti-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="ti-big" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="ti-fb" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur id="ti-fbBlur" stdDeviation="0"/></filter>
<radialGradient id="ti-flareG"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".25" stop-color="#ff5a4a" stop-opacity=".55"/><stop offset="1" stop-color="#ff2b2b" stop-opacity="0"/></radialGradient>
<mask id="ti-reveal" maskUnits="userSpaceOnUse" x="300" y="90" width="780" height="560"><path id="ti-mReveal" pathLength="1" fill="none" stroke="#fff" stroke-width="80" stroke-linecap="round" d="${ARC}"/></mask>
</defs>
<use id="ti-halo" href="#ti-logo" filter="url(#ti-big)" opacity="0"/>
<g id="ti-logo">
<g mask="url(#ti-reveal)"><path fill="url(#ti-silver)" d="${crescent}"/></g>
<g id="ti-fin" opacity="0"><path id="ti-finR" fill="#ff2b2b" filter="url(#ti-glowR)" opacity="0" d="${star}"/><path fill="url(#ti-silver)" d="${star}"/></g>
</g>
<circle id="ti-flare" cx="800" cy="385" r="130" fill="url(#ti-flareG)" opacity="0"/>
<g id="ti-starG" filter="url(#ti-fb)">
<path id="ti-sFill" fill="#efe6dc"/>
<path id="ti-sLine" fill="none" stroke="#f4f4f2" stroke-width="1.6" stroke-linejoin="round"/>
<path id="ti-sRunR" fill="none" stroke="#ff3b30" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="20 80" filter="url(#ti-glowR)"/>
<path id="ti-sRunW" fill="none" stroke="#fff4ee" stroke-width="2.2" stroke-linecap="round" pathLength="100" stroke-dasharray="14 86"/>
</g>
<g id="ti-comet" opacity="0">
<path id="ti-cTrail" pathLength="1" fill="none" stroke="#ff3b30" stroke-width="12" stroke-linecap="round" stroke-dasharray="0.32 3" filter="url(#ti-glowR)" d="${ARC}"/>
<path id="ti-cHead" pathLength="1" fill="none" stroke="#fff6f0" stroke-width="9" stroke-linecap="round" stroke-dasharray="0.07 3" filter="url(#ti-soft)" d="${ARC}"/>
</g>
</svg>`;

  const $ = (id) => document.getElementById('ti-' + id);
  const gsap = window.gsap;
  const S = { r: 88, k: 0.42 };
  const P = { s: 0 };
  const starEls = [$('sFill'), $('sLine'), $('sRunR'), $('sRunW')];

  function starD(r, k) {
    const c = r * k, f = (n) => n.toFixed(1);
    const T = [[0, -r], [r, 0], [0, r], [-r, 0]];
    const C = [[c, -c], [c, c], [-c, c], [-c, -c]];
    let d = 'M' + f(CX + T[0][0]) + ' ' + f(CY + T[0][1]);
    for (let i = 0; i < 4; i++) {
      const t = T[(i + 1) % 4];
      d += 'Q' + f(CX + C[i][0]) + ' ' + f(CY + C[i][1]) + ' ' + f(CX + t[0]) + ' ' + f(CY + t[1]);
    }
    return d + 'Z';
  }
  const setStar = () => { const d = starD(S.r, S.k); starEls.forEach((p) => p.setAttribute('d', d)); };
  const setComet = () => {
    const s = P.s;
    $('mReveal').style.strokeDasharray = '1 3';
    $('mReveal').style.strokeDashoffset = Math.max(1 - s, 0);
    $('cHead').style.strokeDashoffset = 0.07 - s;
    $('cTrail').style.strokeDashoffset = 0.32 - s;
  };
  setStar();
  setComet();

  let fast = false;
  let flight = null;

  // перелёт: большой знак уменьшается и садится на место знака в шапке
  function fly() {
    const svg = overlay.firstElementChild;
    const r = svg.getBoundingClientRect();
    const h = hdr.getBoundingClientRect();
    const sc = r.width / 740;
    const k = h.height / (415 * sc);
    const tx = h.left - r.left - 73 * sc * k;
    const ty = h.top - r.top - 50 * sc * k;
    root.classList.replace('logo-intro', 'logo-flight');   // страница оживает, знак в шапке пока скрыт
    svg.style.transformOrigin = '0 0';
    flight = gsap.timeline({ onComplete: land }).timeScale(fast ? 4 : 1);
    flight.to($('halo'), { opacity: 0, duration: 0.5 }, 0)
      .to(svg, { x: tx, y: ty, scale: k, duration: 0.95, ease: 'power3.inOut' }, 0)
      .to(overlay, { backgroundColor: 'rgba(0,0,0,0)', duration: 0.7, ease: 'sine.inOut' }, 0.2);
  }

  // знак в шапке проявляется ровно под летящим, затем оверлей уходит
  function land() {
    root.classList.remove('logo-flight');
    gsap.to(overlay, { opacity: 0, duration: 0.25, onComplete: () => finish(true) });
  }

  const tl = gsap.timeline({ onComplete: fly });
  tl.set(S, { r: 88, k: 0.42 }, 0)
    .set($('starG'), { svgOrigin: CX + ' ' + CY }, 0)
    .set($('fin'), { scale: 0, rotation: -140, svgOrigin: '800 385' }, 0)
    .set($('flare'), { scale: 0.2, svgOrigin: '800 385' }, 0);

  // 1. контур едва заметен
  tl.to($('sLine'), { opacity: 0.28, duration: 0.8, ease: 'sine.out' }, 0.1);
  tl.set($('sLine'), { opacity: 0 }, 0).set($('sFill'), { opacity: 0 }, 0)
    .set([$('sRunR'), $('sRunW')], { opacity: 0 }, 0);

  // 2. стороны изгибаются внутрь
  tl.to(S, { k: 0.1, r: 94, duration: 1.2, ease: 'power3.inOut', onUpdate: setStar }, 0.7)
    .to($('sLine'), { opacity: 1, strokeWidth: 2, duration: 0.9, ease: 'sine.inOut' }, 1.0);

  // 3. по контуру бежит красновато-белое свечение
  tl.set([$('sRunR'), $('sRunW')], { opacity: 1 }, 1.3)
    .to([$('sRunR'), $('sRunW')], { strokeDashoffset: -100, duration: 1.1, ease: 'power1.inOut' }, 1.3)
    .to($('sLine'), { stroke: '#ff6a5c', duration: 0.5 }, 1.6)
    .to([$('sRunR'), $('sRunW')], { opacity: 0, duration: 0.25 }, 2.2);

  // звезда наполняется и «дышит»
  tl.to($('sFill'), { opacity: 1, duration: 0.45, ease: 'sine.out' }, 2.05)
    .to(S, { k: 0.3, r: 100, duration: 0.55, ease: 'back.out(2)', onUpdate: setStar }, 2.15);

  // 4. звезда вытягивается в штрих и летит к началу дуги
  tl.to($('fbBlur'), { attr: { stdDeviation: 3.2 }, duration: 0.7, ease: 'power2.in' }, 2.75)
    .to($('starG'), { rotation: -26, scaleX: 4.4, scaleY: 0.11, x: -118, y: 83, duration: 0.72, ease: 'power3.in' }, 2.75)
    .to($('starG'), { opacity: 0, duration: 0.2, ease: 'none' }, 3.3)
    .set($('comet'), { opacity: 1 }, 3.25);

  // 5. штрих рисует дугу одним движением, оставляя след
  tl.to(P, { s: 1.3, duration: 1.45, ease: 'power2.inOut', onUpdate: setComet }, 3.2)
    .to($('comet'), { opacity: 0, duration: 0.45, ease: 'sine.in' }, 4.35);

  // 6. звезда вспыхивает в знаке
  tl.to($('fin'), { opacity: 1, scale: 1, rotation: 0, duration: 0.75, ease: 'back.out(1.7)' }, 4.1)
    .to($('finR'), { opacity: 0.9, scale: 1.12, duration: 0.2, ease: 'sine.out' }, 4.1)
    .to($('finR'), { opacity: 0, scale: 1.3, duration: 0.55, ease: 'sine.in' }, 4.3)
    .to($('flare'), { opacity: 1, scale: 1, duration: 0.25, ease: 'sine.out' }, 4.1)
    .to($('flare'), { opacity: 0, scale: 1.5, duration: 0.6, ease: 'sine.in' }, 4.35);

  // 7. свечение затухает, остаётся чистый бело-серебристый знак
  tl.to($('halo'), { opacity: 0.55, duration: 0.4, ease: 'sine.out' }, 4.2)
    .to($('halo'), { opacity: 0.18, duration: 1.0, ease: 'sine.inOut' }, 4.7)
    .to({}, { duration: 0.35 }, 5.7);

  // пропуск: клик, касание или клавиша; прокрутка под оверлеем заблокирована
  const skip = () => { fast = true; tl.timeScale(6); if (flight) flight.timeScale(4); };
  const stop = (e) => e.preventDefault();
  const onKey = (e) => { if (/^(Escape|Enter| |Spacebar)$/.test(e.key)) { skip(); e.preventDefault(); } else if (/^(Arrow|Page|Home|End)/.test(e.key)) e.preventDefault(); };
  overlay.addEventListener('pointerdown', skip);
  overlay.addEventListener('wheel', stop, { passive: false });
  overlay.addEventListener('touchmove', stop, { passive: false });
  document.addEventListener('keydown', onKey);
  new MutationObserver((_, obs) => {
    if (!document.body.contains(overlay)) { document.removeEventListener('keydown', onKey); obs.disconnect(); }
  }).observe(document.body, { childList: true });
})();
