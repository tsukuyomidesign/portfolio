/**
 * TSU.Cards — связь DOM-карточек (проекты, услуги, этапы) с 3D-объектами.
 *  наведение на карточку → подсветка объекта и линия к нему
 *  объект рядом с курсором → карточка подсвечивается (.is-awake)
 *  тап/клик по объекту → прокрутка к карточке и пульс (.is-selected)
 *  наведение на карточку проекта → лёгкий наклон превью
 */
(() => {
  'use strict';
  const TSU = (window.TSU = window.TSU || {});

  const GROUPS = [
    { kind: 'project', selector: '#worksGrid > li' },
    { kind: 'service', selector: '#servicesList > li' },
    { kind: 'process', selector: '#processList > li' },
  ];

  function init() {
    const hoverCapable = window.matchMedia('(hover: hover)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const interaction = () => TSU.Interaction && TSU.Interaction.current;
    const hud = () => TSU.Hud && TSU.Hud.current;

    GROUPS.forEach((group) => {
      group.items = Array.prototype.slice.call(document.querySelectorAll(group.selector));

      group.items.forEach((li, i) => {
        const on = () => {
          const inter = interaction();
          if (inter) inter.highlight(group.kind, i, true);
          const h = hud();
          if (h) h.setLeader(group.kind, i, li);
        };
        const off = () => {
          const inter = interaction();
          if (inter) inter.highlight(group.kind, i, false);
          const h = hud();
          if (h) h.clearLeader();
        };
        li.addEventListener('mouseenter', on);
        li.addEventListener('mouseleave', off);
        li.addEventListener('focusin', on);
        li.addEventListener('focusout', off);

        if (group.kind === 'project' && hoverCapable && !reduced) {
          const media = li.querySelector('.work__media');
          li.addEventListener('pointermove', (e) => {
            if (!media) return;
            const r = li.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - 0.5;
            const y = (e.clientY - r.top) / r.height - 0.5;
            media.style.setProperty('--ry', (x * 10).toFixed(2) + 'deg');
            media.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg');
          });
          li.addEventListener('pointerleave', () => {
            if (!media) return;
            media.style.setProperty('--ry', '0deg');
            media.style.setProperty('--rx', '0deg');
          });
        }
      });
    });

    // выбор объекта в сцене → показать карточку
    window.addEventListener('tsu:select', (e) => {
      const detail = e.detail || {};
      const group = GROUPS.filter((g) => g.kind === detail.kind)[0];
      const li = group && group.items[detail.index];
      if (!li) return;
      li.classList.add('is-selected');
      clearTimeout(li._selectTimer);
      li._selectTimer = setTimeout(() => li.classList.remove('is-selected'), 2200);
      const r = li.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) {
        li.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      }
    });

    // объект рядом с курсором → карточка «просыпается»
    const h = hud();
    if (h) {
      h.addTicker(() => {
        const inter = interaction();
        if (!inter) return;
        GROUPS.forEach((group) => {
          group.items.forEach((li, i) => {
            const st = inter.state(group.kind, i);
            const awake = !!st && st.awake > 0.5;
            if (awake !== !!li._awake) {
              li._awake = awake;
              li.classList.toggle('is-awake', awake);
            }
          });
        });
      });
    }
  }

  TSU.Cards = { init };
})();
