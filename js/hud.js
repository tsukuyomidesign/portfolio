/**
 * TSU.Hud — интерфейсный слой поверх сцены:
 *  • техническая сетка с параллаксом
 *  • индикатор положения (раздел, прогресс, координаты камеры) в верхней панели
 *  • прицел у курсора, подписи у кристаллов проектов и узлов процесса
 *  • линия от наведённой карточки к её 3D-объекту
 *  • индикатор активного раздела в док-панели
 */
(() => {
  'use strict';
  const TSU = (window.TSU = window.TSU || {});

  const SECTION_LABELS = ['HERO', 'WORKS', 'SERVICES', 'PROCESS', 'CONTACT'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const pad2 = (n) => String(n).padStart(2, '0');
  const signed = (v) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(1);
  const clamp01 = (x) => Math.min(Math.max(x, 0), 1);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function init(ctx) {
    const { THREE, camera, input, quality, world } = ctx;
    if (!world) return null;
    const data = window.TSUKUYOMI_DATA || { works: [], process: [] };
    const fine = !quality.isMobile;
    const lastStation = ctx.stations.length - 1;

    // ---------- сетка ----------
    const grid = el('div', 'hud__grid');
    grid.setAttribute('aria-hidden', 'true');
    document.body.appendChild(grid);

    // ---------- оверлей ----------
    const hud = el('div', 'hud');
    hud.setAttribute('aria-hidden', 'true');
    document.body.appendChild(hud);

    const readout = el('div', 'hud__readout');
    const secText = el('span');
    const coordText = el('span', 'hud__coords');
    const progress = el('span', 'hud__progress');
    const progressFill = el('i');
    progress.appendChild(progressFill);
    readout.append(secText, coordText, progress);
    hud.appendChild(readout);

    let reticle = null;
    if (fine) {
      reticle = el('div', 'hud__reticle');
      hud.appendChild(reticle);
    }

    // ---------- подписи 3D-объектов ----------
    const labels = [];
    const addLabel = (entry, text) => {
      const node = el('div', 'hud__label');
      node.append(el('i'), el('span', undefined, text));
      hud.appendChild(node);
      labels.push({ entry, node, o: 0, sx: 0, sy: 0, z: 2, w: 160, kind: entry.kind, index: entry.index });
    };
    world.projects.forEach((entry, i) => {
      const w = data.works[i];
      addLabel(entry, pad2(i + 1) + ' — ' + (w ? w.title : 'Проект'));
    });
    world.process.forEach((entry, i) => {
      const s = data.process[i];
      addLabel(entry, pad2(i + 1) + ' ' + (s ? s.title : ''));
    });

    // ---------- линия «карточка → объект» ----------
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'hud__lead');
    const leadLine = document.createElementNS(SVG_NS, 'line');
    const leadDot = document.createElementNS(SVG_NS, 'circle');
    leadDot.setAttribute('r', '3');
    svg.append(leadLine, leadDot);
    hud.appendChild(svg);
    const leader = { active: false, kind: '', index: 0, el: null, o: 0 };

    function setLeader(kind, index, element) {
      leader.active = true; leader.kind = kind; leader.index = index; leader.el = element;
    }
    function clearLeader() { leader.active = false; }

    // ---------- док-панель ----------
    const dock = document.querySelector('.dock');
    const dockLinks = dock ? Array.prototype.slice.call(dock.querySelectorAll('a')) : [];
    const indicator = dock ? dock.querySelector('.dock__indicator') : null;
    let dockMetrics = [];
    let dockActive = -1;

    function measureDock() {
      dockMetrics = dockLinks.map((a) => ({ x: a.offsetLeft, w: a.offsetWidth }));
      const keep = dockActive;
      dockActive = -2;
      setDockActive(keep);
    }
    function setDockActive(i) {
      if (!indicator || i === dockActive) return;
      dockActive = i;
      dockLinks.forEach((a, j) => a.classList.toggle('is-active', j === i - 1));
      const m = dockMetrics[i - 1];
      if (i <= 0 || !m) {
        indicator.style.opacity = '0';
      } else {
        indicator.style.width = m.w + 'px';
        indicator.style.transform = 'translateX(' + m.x + 'px)';
        indicator.style.opacity = '1';
      }
    }

    // ---------- размер ----------
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    svg.setAttribute('viewBox', '0 0 ' + viewW + ' ' + viewH);
    function measureLabels() {
      labels.forEach((l) => { l.w = l.node.offsetWidth || l.w; });
    }
    function resize(w, h) {
      viewW = w; viewH = h;
      measureLabels();
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      measureDock();
    }
    window.addEventListener('load', measureDock);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureDock(); measureLabels(); });
    measureDock();
    measureLabels();

    // ---------- обновление ----------
    const v = new THREE.Vector3();
    const tickers = [];
    let textAcc = 0;
    let tickAcc = 0;
    let lastGx = 1e9;
    let lastGy = 1e9;

    function project(position, out) {
      v.copy(position).project(camera);
      out.sx = (v.x * 0.5 + 0.5) * viewW;
      out.sy = (0.5 - v.y * 0.5) * viewH;
      out.z = v.z;
      out.dist = position.distanceTo(camera.position);
    }

    const tmp = { sx: 0, sy: 0, z: 2, dist: 0 };

    function update(c) {
      const dt = c.dt;
      const p = input.pointer;
      const k = p.influence;
      const inter = TSU.Interaction && TSU.Interaction.current;
      camera.updateMatrixWorld();

      // сетка: лёгкий параллакс от курсора и прокрутки (повтор каждые 64px — шов не виден)
      const gx = -p.x * k * 14;
      const gy = -((input.scroll.ySmooth * 0.12) % 64) + p.y * k * 10;
      if (Math.abs(gx - lastGx) > 0.1 || Math.abs(gy - lastGy) > 0.1) {
        grid.style.transform = 'translate3d(' + gx.toFixed(1) + 'px,' + gy.toFixed(1) + 'px,0)';
        lastGx = gx; lastGy = gy;
      }

      // прицел
      if (reticle) {
        const x = (p.x * 0.5 + 0.5) * viewW;
        const y = (0.5 - p.y * 0.5) * viewH;
        const s = 1 + (inter ? inter.topAwake : 0) * 0.9;
        reticle.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + s.toFixed(2) + ')';
        reticle.style.opacity = (k * 0.9).toFixed(2);
      }

      // подписи
      const e = 1 - Math.exp(-dt * 8);
      for (let i = 0; i < labels.length; i++) {
        const l = labels[i];
        project(l.entry.object.position, tmp);
        l.sx = tmp.sx; l.sy = tmp.sy; l.z = tmp.z;
        const st = inter ? inter.state(l.kind, l.index) : null;
        const awake = st ? Math.max(st.awake, st.forced) : 0;
        const near = clamp01((28 - tmp.dist) / 12);
        let target = clamp01(near * 0.4 + awake * 0.6);
        if (tmp.z >= 1 || tmp.sx < -40 || tmp.sx > viewW + 40 || tmp.sy < -40 || tmp.sy > viewH + 40) target = 0;
        l.o += (target - l.o) * e;
        if (l.o > 0.01) {
          l.node.style.opacity = l.o.toFixed(2);
          const lx = l.sx + 16 + l.w > viewW - 8 ? l.sx - 16 - l.w : l.sx + 16;
          l.node.style.transform = 'translate3d(' + lx.toFixed(1) + 'px,' + (l.sy - 9).toFixed(1) + 'px,0)';
        } else if (l.node.style.opacity !== '0') {
          l.node.style.opacity = '0';
        }
      }

      // линия от карточки к объекту
      let leaderTarget = 0;
      if (leader.active && leader.el) {
        const group = leader.kind === 'project' ? world.projects : leader.kind === 'service' ? world.services : world.process;
        const entry = group[leader.index];
        if (entry) {
          project(entry.object.position, tmp);
          if (tmp.z < 1) {
            const r = leader.el.getBoundingClientRect();
            let ax; let ay;
            if (tmp.sx < r.left) { ax = r.left; ay = r.top + r.height / 2; }
            else if (tmp.sx > r.right) { ax = r.right; ay = r.top + r.height / 2; }
            else if (tmp.sy < r.top) { ax = r.left + r.width / 2; ay = r.top; }
            else { ax = r.left + r.width / 2; ay = r.bottom; }
            leadLine.setAttribute('x1', ax.toFixed(1));
            leadLine.setAttribute('y1', ay.toFixed(1));
            leadLine.setAttribute('x2', tmp.sx.toFixed(1));
            leadLine.setAttribute('y2', tmp.sy.toFixed(1));
            leadDot.setAttribute('cx', tmp.sx.toFixed(1));
            leadDot.setAttribute('cy', tmp.sy.toFixed(1));
            leaderTarget = 1;
          }
        }
      }
      leader.o += (leaderTarget - leader.o) * (1 - Math.exp(-dt * 10));
      svg.style.opacity = leader.o > 0.01 ? leader.o.toFixed(2) : '0';

      // док
      setDockActive(input.scroll.section);

      // индикатор положения (≈12 Гц)
      textAcc += dt;
      if (textAcc > 0.08) {
        textAcc = 0;
        const sec = Math.min(Math.max(input.scroll.section, 0), lastStation);
        secText.textContent = pad2(sec + 1) + ' / ' + pad2(lastStation + 1) + ' · ' + SECTION_LABELS[sec];
        coordText.textContent = 'X ' + signed(camera.position.x) + '  Y ' + signed(camera.position.y) + '  Z ' + signed(camera.position.z);
        progressFill.style.transform = 'scaleX(' + clamp01(input.scroll.sSmooth / lastStation).toFixed(3) + ')';
      }

      // подписчики (карточки) ≈10 Гц
      tickAcc += dt;
      if (tickAcc > 0.1) {
        tickAcc = 0;
        for (let i = 0; i < tickers.length; i++) tickers[i](c);
      }
    }

    const api = {
      update,
      resize,
      setLeader,
      clearLeader,
      addTicker(fn) { tickers.push(fn); },
      dispose() {
        window.removeEventListener('load', measureDock);
        grid.remove();
        hud.remove();
        if (TSU.Hud && TSU.Hud.current === api) TSU.Hud.current = null;
      },
    };
    TSU.Hud.current = api;
    return api;
  }

  TSU.Hud = { init, current: null };
})();
