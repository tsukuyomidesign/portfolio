/**
 * TSU.Interaction — отклик сцены на курсор и касание.
 *  • луч из камеры через курсор «будит» объекты рядом (energy, отталкивание, рост звёзд)
 *  • между проснувшимися объектами и «зондом» на луче появляются динамические связи
 *  • тап/клик выбирает объект (событие 'tsu:select'); highlight() — подсветка снаружи (карточки)
 * Работает одинаково для мыши и пальца: Input даёт координаты в обоих случаях.
 */
(() => {
  'use strict';
  const TSU = (window.TSU = window.TSU || {});

  const LINK_VERT = `
    attribute float aAlpha;
    attribute float aT;
    attribute float aPhase;
    uniform float uFogDensity;
    varying float vA;
    varying float vT;
    varying float vPh;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float d = -mv.z;
      vA = aAlpha * exp(-uFogDensity * uFogDensity * d * d);
      vT = aT;
      vPh = aPhase;
    }
  `;

  const LINK_FRAG = `
    uniform float uTime;
    varying float vA;
    varying float vT;
    varying float vPh;
    void main() {
      float x = (fract(uTime * 0.5 + vPh) - vT) * 6.0;
      float pulse = exp(-x * x);
      float a = vA * (0.35 + 0.9 * pulse);
      gl_FragColor = vec4(vec3(0.9, 0.95, 1.0), clamp(a, 0.0, 1.0));
    }
  `;

  const smooth = (x) => x * x * (3 - 2 * x);

  function init(ctx) {
    const { THREE, scene, camera, quality, input, world } = ctx;
    if (!world || ctx.reduced) return null;

    const pointer = input.pointer;
    const raycaster = new THREE.Raycaster();
    const ray = raycaster.ray;
    const ndc = new THREE.Vector2();
    const tmp = new THREE.Vector3();
    const closest = new THREE.Vector3();
    const perp = new THREE.Vector3();

    // ---------- кандидаты ----------
    const nodes = [];
    world.interactives.forEach((e) => {
      nodes.push({
        kind: e.kind, index: e.index, pos: e.object.position, body: e.body,
        radius: e.radius, push: e.kind === 'project' ? 0.8 : 0,
        awake: 0, forced: 0, t: 0, applied: 0, visible: () => true,
      });
    });
    (world.decor || []).forEach((d, i) => {
      nodes.push({
        kind: 'decor', index: i, pos: d.group.position, body: d.body,
        radius: 1.4 * d.group.scale.x, push: 1,
        awake: 0, forced: 0, t: 0, applied: 0, visible: () => d.group.visible,
      });
    });
    const starCount = world.stars ? world.stars.positions.length : 0;
    for (let i = 0; i < starCount; i++) {
      nodes.push({
        kind: 'star', index: i, pos: world.stars.positions[i], body: null,
        radius: 0.5, push: 0, awake: 0, forced: 0, t: 0, applied: 0,
        visible: () => i < world.stars.visible,
      });
    }
    nodes.forEach((n, i) => { n.id = i; });
    const lookup = {};
    nodes.forEach((n) => { lookup[n.kind + ':' + n.index] = n; });

    // ---------- линии-связи ----------
    const MAX_SEG = 160;
    const positions = new Float32Array(MAX_SEG * 2 * 3);
    const alphas = new Float32Array(MAX_SEG * 2);
    const ts = new Float32Array(MAX_SEG * 2);
    const phases = new Float32Array(MAX_SEG * 2);
    const linkGeometry = new THREE.BufferGeometry();
    linkGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    linkGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    linkGeometry.setAttribute('aT', new THREE.BufferAttribute(ts, 1));
    linkGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    linkGeometry.setDrawRange(0, 0);
    const linkMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFogDensity: { value: scene.fog ? scene.fog.density : 0.015 },
      },
      vertexShader: LINK_VERT,
      fragmentShader: LINK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const links = new THREE.LineSegments(linkGeometry, linkMaterial);
    links.frustumCulled = false;
    links.renderOrder = 5;
    scene.add(links);

    const probe = { pos: new THREE.Vector3(), awake: 1, id: -1 };
    const records = new Map();
    const desired = new Set();
    const awakeList = [];

    function linkKey(a, b) {
      const lo = Math.min(a.id, b.id);
      const hi = Math.max(a.id, b.id);
      return lo === -1 || hi === -1 ? 'p' + (a.id === -1 ? b.id : a.id) : lo * 4096 + hi;
    }
    function want(a, b) {
      const key = linkKey(a, b);
      desired.add(key);
      if (!records.has(key)) records.set(key, { a, b, s: 0, phase: Math.random() });
    }

    // ---------- луч и близость ----------
    function setRay(x, y) {
      ndc.set(x, y);
      raycaster.setFromCamera(ndc, camera);
    }

    // 0..1: насколько узел близок к лучу; в perp пишет вектор от луча к узлу
    function proximity(node) {
      tmp.subVectors(node.pos, ray.origin);
      const t = tmp.dot(ray.direction);
      node.t = t;
      if (t < 1.5 || t > 95) return 0;
      ray.at(t, closest);
      perp.subVectors(node.pos, closest);
      const reach = node.radius * 0.6 + t * 0.14 + 1.2;
      const x = Math.min(perp.length() / reach, 1);
      return 1 - smooth(x);
    }

    // ---------- обновление ----------
    let starsDirty = false;
    let chainDirty = false;

    function update(c) {
      const dt = c.dt;
      const active = pointer.active;
      linkMaterial.uniforms.uTime.value = c.time;

      if (active) {
        camera.updateMatrixWorld();
        setRay(pointer.x, pointer.y);
      }

      const speedBoost = 6 + Math.min(pointer.speed, 3) * 6;

      awakeList.length = 0;
      let top = 0;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const vis = n.visible();
        let target = 0;
        let hasPerp = false;
        if (active && vis) {
          target = proximity(n);
          hasPerp = target > 0.02;
        }
        if (n.forced > target) target = n.forced;
        if (!vis) target = 0;

        n.awake += (target - n.awake) * (1 - Math.exp(-dt * (target > n.awake ? 10 : 2.5)));
        if (n.awake < 0.001) n.awake = 0;
        if (n.kind !== 'star' && n.awake > top) top = n.awake;

        if (n.body) {
          n.body.target = n.awake;
          if (hasPerp && n.push) {
            const d = perp.length();
            if (d > 1e-3) {
              const f = (n.push * target * speedBoost * dt) / d;
              n.body.impulse(perp.x * f, perp.y * f, perp.z * f);
            }
          }
        }

        if (n.awake > 0.12 && vis) awakeList.push(n);

        // звёзды растут, когда рядом курсор
        if (n.kind === 'star' && Math.abs(n.awake - n.applied) > 0.01) {
          world.stars.geometry.attributes.aSize.array[n.index] = world.stars.base[n.index] * (1 + n.awake * 1.6);
          n.applied = n.awake;
          starsDirty = true;
        } else if (n.kind === 'process' && Math.abs(n.awake - n.applied) > 0.01 && world.chain) {
          world.chain.geometry.attributes.aSize.array[n.index] = world.chain.base[n.index] * (1 + n.awake * 1.2);
          n.applied = n.awake;
          chainDirty = true;
        }
      }
      api.topAwake = top;
      if (starsDirty) { world.stars.geometry.attributes.aSize.needsUpdate = true; starsDirty = false; }
      if (chainDirty) { world.chain.geometry.attributes.aSize.needsUpdate = true; chainDirty = false; }

      updateLinks(dt, active);
    }

    function updateLinks(dt, active) {
      desired.clear();
      awakeList.sort((a, b) => b.awake - a.awake);
      const limit = [10, 14, 18][quality.tier] || 18;
      const count = Math.min(awakeList.length, limit);

      if (count > 0 && active) {
        const top = awakeList[0];
        ray.at(Math.max(top.t, 2), probe.pos);
        for (let i = 0; i < Math.min(count, 4); i++) want(probe, awakeList[i]);
      }
      for (let i = 0; i < count; i++) {
        const a = awakeList[i];
        let n1 = null; let n2 = null; let n3 = null;
        let d1 = 38; let d2 = 38; let d3 = 38;
        for (let j = 0; j < count; j++) {
          if (j === i) continue;
          const b = awakeList[j];
          const d = a.pos.distanceTo(b.pos);
          if (d < d1) { n3 = n2; d3 = d2; n2 = n1; d2 = d1; n1 = b; d1 = d; }
          else if (d < d2) { n3 = n2; d3 = d2; n2 = b; d2 = d; }
          else if (d < d3) { n3 = b; d3 = d; }
        }
        if (n1) want(a, n1);
        if (n2) want(a, n2);
        if (n3) want(a, n3);
      }

      const budget = Math.min(quality.info.links, MAX_SEG);
      let seg = 0;
      records.forEach((rec, key) => {
        const target = desired.has(key) ? 1 : 0;
        rec.s += (target - rec.s) * (1 - Math.exp(-dt * (target ? 8 : 4)));
        if (target === 0 && rec.s < 0.01) { records.delete(key); return; }
        if (seg >= budget) return;

        const strength = rec.s * Math.min(rec.a.awake, rec.b.awake) * 0.9;
        const o = seg * 6;
        positions[o] = rec.a.pos.x; positions[o + 1] = rec.a.pos.y; positions[o + 2] = rec.a.pos.z;
        positions[o + 3] = rec.b.pos.x; positions[o + 4] = rec.b.pos.y; positions[o + 5] = rec.b.pos.z;
        const v = seg * 2;
        alphas[v] = strength; alphas[v + 1] = strength;
        ts[v] = 0; ts[v + 1] = 1;
        phases[v] = rec.phase; phases[v + 1] = rec.phase;
        seg++;
      });

      linkGeometry.setDrawRange(0, seg * 2);
      api.links = seg;
      linkGeometry.attributes.position.needsUpdate = true;
      linkGeometry.attributes.aAlpha.needsUpdate = true;
      linkGeometry.attributes.aT.needsUpdate = true;
      linkGeometry.attributes.aPhase.needsUpdate = true;
    }

    // ---------- выбор тапом/кликом ----------
    let down = null;
    const interactive = 'a,button,input,textarea,select,[role="button"]';

    function onDown(e) {
      if (e.target && e.target.closest && e.target.closest(interactive)) { down = null; return; }
      down = { x: e.clientX, y: e.clientY, time: performance.now() };
    }
    function onUp(e) {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const elapsed = performance.now() - down.time;
      down = null;
      if (moved < 10 && elapsed < 350) pick(e.clientX, e.clientY);
    }

    function pick(clientX, clientY) {
      camera.updateMatrixWorld();
      setRay((clientX / window.innerWidth) * 2 - 1, -((clientY / window.innerHeight) * 2 - 1));
      let best = null;
      let bestScore = 0.25;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.kind === 'star' || !n.visible()) continue;
        const s = proximity(n);
        if (s > bestScore) { best = n; bestScore = s; }
      }
      if (best) select(best.kind, best.index, best);
    }

    function find(kind, index) {
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i].kind === kind && nodes[i].index === index) return nodes[i];
      }
      return null;
    }

    function select(kind, index, node) {
      const n = node || find(kind, index);
      if (!n) return;
      if (n.body) {
        n.body.energy = 1.6;
        n.body.impulse(ray.direction.x * 8, ray.direction.y * 8, ray.direction.z * 8);
      }
      api.selected = { kind, index };
      window.dispatchEvent(new CustomEvent('tsu:select', { detail: { kind, index } }));
    }

    // подсветка снаружи (например, при наведении на карточку проекта)
    function highlight(kind, index, on) {
      const n = find(kind, index);
      if (n) n.forced = on ? 1 : 0;
    }

    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });

    const api = {
      selected: null,
      links: 0,
      topAwake: 0,
      state(kind, index) { return lookup[kind + ':' + index] || null; },
      highlight,
      select,
      update,
      dispose() {
        window.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointerup', onUp);
        scene.remove(links);
        linkGeometry.dispose();
        linkMaterial.dispose();
        if (TSU.Interaction && TSU.Interaction.current === api) TSU.Interaction.current = null;
      },
    };
    TSU.Interaction.current = api;
    return api;
  }

  TSU.Interaction = { init, current: null };
})();
