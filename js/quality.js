/**
 * TSU.Quality — адаптивное качество.
 * Следит за временем кадра и сам снижает/повышает уровень (разрешение, число объектов и связей).
 */
(() => {
  'use strict';
  const TSU = (window.TSU = window.TSU || {});

  const isMobile = window.matchMedia('(max-width: 720px), (pointer: coarse)').matches;

  const TIERS = [
    { name: 'low',  dpr: 1,    objects: 0.5,  links: 64  },
    { name: 'mid',  dpr: 1.25, objects: 0.75, links: 112 },
    { name: 'high', dpr: 1.75, objects: 1,    links: 160 },
  ];

  // слабое устройство или экономия трафика → стартуем с минимального уровня
  const nav = window.navigator || {};
  const weak = (nav.deviceMemory && nav.deviceMemory <= 2) ||
               (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) ||
               (nav.connection && nav.connection.saveData);

  // ручной режим для проверки: добавь ?q=low | mid | high (или #q=low) к адресу
  const forced = /[?#&]q=(low|mid|high)/.exec((window.location.search || '') + (window.location.hash || ''));
  const locked = !!forced;

  let tier = locked ? ['low', 'mid', 'high'].indexOf(forced[1]) : weak ? 0 : isMobile ? 1 : 2;
  let ceiling = TIERS.length - 1;   // после просадки выше этого уровня не поднимаемся
  let frames = 0;
  let samples = 0;
  let acc = 0;
  let good = 0;
  const listeners = [];

  function mark() {
    const root = document.documentElement;
    TIERS.forEach((t) => root.classList.remove('q-' + t.name));
    root.classList.add('q-' + TIERS[tier].name);
  }
  mark();

  function set(next) {
    if (next === tier) return;
    tier = next;
    mark();
    frames = 0; samples = 0; acc = 0; good = 0;
    listeners.forEach((fn) => fn(TIERS[tier], tier));
  }

  // dt — реальное время кадра, секунды
  function sample(dt) {
    if (locked) return;               // уровень задан вручную
    if (dt > 0.25) return;            // пауза/переключение вкладки
    if (++frames < 45) return;        // прогрев
    acc += dt;
    if (++samples < 60) return;

    const avg = acc / samples;
    acc = 0; samples = 0;

    if (avg > 0.026 && tier > 0) {
      ceiling = tier - 1;
      set(tier - 1);
    } else if (avg < 0.019) {
      if (++good >= 5 && tier < ceiling) set(tier + 1);
    } else {
      good = 0;
    }
  }

  TSU.Quality = {
    isMobile,
    locked,
    TIERS,
    get tier() { return tier; },
    get info() { return TIERS[tier]; },
    get dpr() { return Math.min(window.devicePixelRatio || 1, TIERS[tier].dpr); },
    sample,
    set,
    onChange(fn) { listeners.push(fn); },
  };
})();
