/**
 * TSU.Scene — ядро 3D-сцены (Three.js r128).
 * Рендерер, цикл, камера, едущая по кривой через «станции» (секции сайта).
 * Объекты живут в js/objects.js и подключаются через TSU.Objects.init(ctx).
 */
(() => {
  'use strict';
  const TSU = (window.TSU = window.TSU || {});

  // Станции вдоль оси Z: по одной на секцию (hero, works, services, process, contact)
  const STATIONS = [
    { id: 'hero',     pos: [0, 0, 0] },
    { id: 'works',    pos: [4, 1.2, -42] },
    { id: 'services', pos: [-4, -1, -84] },
    { id: 'process',  pos: [3, 1.5, -126] },
    { id: 'contact',  pos: [0, 0, -168] },
  ];

  function init(container) {
    const THREE = window.THREE;
    const { Input, Quality } = TSU;
    if (!container || !THREE || !Input || !Quality) {
      if (container) container.classList.add('is-static');
      return null;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: (window.devicePixelRatio || 1) < 2,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      container.classList.add('is-static');
      return null;
    }
    renderer.setClearColor(0x000000, 1);

    // программный рендер (нет GPU) → сразу минимальное качество
    if (!Quality.locked) {
      try {
        const gl = renderer.getContext();
        const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
        const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
        if (/swiftshader|llvmpipe|software|basic render/i.test(name)) Quality.set(0);
      } catch (err) { /* не критично */ }
    }
    renderer.setPixelRatio(Quality.dpr);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.015);

    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
    scene.add(camera);

    const stationVectors = STATIONS.map((s) => new THREE.Vector3(...s.pos));
    const path = new THREE.CatmullRomCurve3(stationVectors, false, 'catmullrom', 0.5);

    const ctx = {
      THREE, scene, camera, renderer, path,
      stations: STATIONS.map((s, i) => ({ id: s.id, position: stationVectors[i] })),
      input: Input,
      quality: Quality,
      reduced,
      time: 0,
      dt: 0,
    };

    // ---- отладочная панель: добавь #debug или ?debug к адресу ----
    let debugEl = null;
    if (/debug/.test(window.location.hash + window.location.search)) {
      debugEl = document.createElement('div');
      debugEl.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;padding:4px 8px;font:11px/1.4 monospace;color:#9b9b98;background:rgba(0,0,0,.6);pointer-events:none';
      document.body.appendChild(debugEl);
    }
    let debugAcc = 0;
    let debugFrames = 0;

    // ---- объекты (модуль подключается отдельным файлом) ----
    const objects = TSU.Objects ? TSU.Objects.init(ctx) : null;
    const interaction = TSU.Interaction ? TSU.Interaction.init(ctx) : null;
    const eclipse = TSU.Eclipse ? TSU.Eclipse.init(ctx) : null;
    const hud = TSU.Hud ? TSU.Hud.init(ctx) : null;

    // ---- камера ----
    const tmpPos = new THREE.Vector3();
    const tmpTan = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    const lastIndex = STATIONS.length - 1;

    function updateCamera() {
      const t = Math.min(Math.max(Input.scroll.sSmooth / lastIndex, 0), 1);
      path.getPoint(t, tmpPos);
      path.getTangent(t, tmpTan);

      const p = Input.pointer;
      const k = p.influence;
      camera.position.set(tmpPos.x + p.x * k * 0.8, tmpPos.y + p.y * k * 0.5, tmpPos.z);

      tmpLook.copy(tmpPos).addScaledVector(tmpTan, 14);
      tmpLook.x += p.x * k * 2.2;
      tmpLook.y += p.y * k * 1.4;
      camera.lookAt(tmpLook);
      camera.rotateZ(-p.x * k * 0.03);
    }

    // ---- размер ----
    let sizeW = 0;
    let sizeH = 0;
    function resize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      // на телефонах адресная строка меняет высоту при скролле — не дёргаем рендерер
      if (Quality.isMobile && w === sizeW && Math.abs(h - sizeH) < 160) return;
      sizeW = w;
      sizeH = h;
      renderer.setPixelRatio(Quality.dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (eclipse) eclipse.resize(w, h);
      if (hud) hud.resize(w, h);
      if (reduced) queueRender();
    }

    // ---- цикл ----
    let raf = 0;
    let last = performance.now();
    let renderQueued = false;

    function tick(dt, rawDt) {
      ctx.dt = dt;
      if (!reduced) ctx.time += dt;
      Input.update(dt, reduced);
      updateCamera();
      if (interaction) interaction.update(ctx);
      if (eclipse) eclipse.update(ctx);
      if (hud) hud.update(ctx);
      if (objects && objects.update) objects.update(ctx);
      renderer.render(scene, camera);
      Quality.sample(rawDt);

      if (debugEl) {
        debugAcc += rawDt;
        debugFrames++;
        if (debugAcc > 0.5) {
          debugEl.textContent =
            Math.round(debugFrames / debugAcc) + ' fps · tier ' + Quality.info.name +
            ' · dpr ' + Quality.dpr.toFixed(2) + ' · s ' + Input.scroll.sSmooth.toFixed(2) +
            ' · links ' + (interaction ? interaction.links : 0) +
            ' · calls ' + renderer.info.render.calls + ' · tris ' + renderer.info.render.triangles;
          debugAcc = 0;
          debugFrames = 0;
        }
      }
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      // на телефоне в простое (нет касаний и прокрутки) рисуем ~30 кадров/с
      if (Quality.isMobile && Input.idleSeconds() > 2.5 && now - last < 33) return;
      const rawDt = (now - last) / 1000;
      last = now;
      tick(Math.min(rawDt, 0.05), rawDt);
    }

    // для prefers-reduced-motion: перерисовка только при скролле/ресайзе
    function queueRender() {
      if (renderQueued) return;
      renderQueued = true;
      requestAnimationFrame(() => {
        renderQueued = false;
        tick(0.016, 0.016);
      });
    }

    function start() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    }

    function onVisibility() {
      if (reduced) return;
      if (document.hidden) stop(); else start();
    }
    function onContextLost(e) { e.preventDefault(); stop(); }
    function onContextRestored() {
      if (objects && objects.restore) objects.restore();
      if (reduced) queueRender(); else start();
    }
    function onQuality() { resize(); }

    Input.init();
    Quality.onChange(onQuality);
    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    if (reduced) {
      window.addEventListener('scroll', queueRender, { passive: true });
      queueRender();
    } else {
      start();
    }

    return {
      ctx,
      destroy() {
        stop();
        window.removeEventListener('resize', resize);
        window.removeEventListener('scroll', queueRender);
        document.removeEventListener('visibilitychange', onVisibility);
        if (interaction && interaction.dispose) interaction.dispose();
        if (eclipse && eclipse.dispose) eclipse.dispose();
        if (hud && hud.dispose) hud.dispose();
        if (objects && objects.dispose) objects.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        if (debugEl) debugEl.remove();
      },
    };
  }

  TSU.Scene = { init, STATIONS };
})();
