/**
 * TSU.Objects — объекты сцены OBSERVATORY × ECLIPSE.
 *  • кристаллы  — прозрачные грани (шейдер), контурные рёбра; проекты = крупные кристаллы
 *  • кольца     — металл с процедурным окружением и шкалой делений; услуги = гироскоп из колец
 *  • сферы      — InstancedMesh, мягкое свечение, дрейф считается в шейдере
 *  • узлы       — звёзды-точки, соединённые тонкими линиями (созвездия); процесс = цепочка 01–04
 * У каждого объекта своя форма, позиция, вращение и дрейф; кристаллы и кольца — пружинные тела
 * (energy / impulse — точки входа для интерактива следующего этапа).
 */
(() => {
  'use strict';
  const TSU = (window.TSU = window.TSU || {});

  // ============ шейдеры ============
  const CRYSTAL_VERT = `
    uniform float uFogDensity;
    varying vec3 vN;
    varying vec3 vV;
    varying float vFog;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vV = normalize(-mv.xyz);
      float d = -mv.z;
      vFog = exp(-uFogDensity * uFogDensity * d * d);
      gl_Position = projectionMatrix * mv;
    }
  `;

  const CRYSTAL_FRAG = `
    uniform float uEnergy;
    uniform float uOpacity;
    varying vec3 vN;
    varying vec3 vV;
    varying float vFog;
    void main() {
      vec3 N = normalize(vN);
      if (!gl_FrontFacing) N = -N;
      vec3 V = normalize(vV);
      float fres = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.5);
      vec3 L = normalize(vec3(0.4, 0.8, 0.6));
      float diff = max(dot(N, L), 0.0);
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 48.0);
      float facet = 0.05 + 0.2 * diff;
      float glint = spec * (0.8 + uEnergy * 1.4);
      float a = facet * 0.5 + fres * 0.55 + glint + uEnergy * 0.12;
      vec3 col = vec3(0.82, 0.88, 1.0) * (facet + fres * 0.9) + vec3(1.0) * glint * 1.4;
      col += vec3(0.9, 0.95, 1.0) * uEnergy * 0.25;
      gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uOpacity * vFog);
    }
  `;

  const ORB_VERT = `
    attribute float aPhase;
    uniform float uTime;
    uniform float uFogDensity;
    varying vec3 vN;
    varying vec3 vV;
    varying float vFog;
    varying float vPulse;
    void main() {
      vec4 wp = instanceMatrix * vec4(position, 1.0);
      vec3 drift = vec3(
        sin(uTime * 0.45 + aPhase * 6.28),
        sin(uTime * 0.35 + aPhase * 11.0),
        sin(uTime * 0.40 + aPhase * 17.0)
      ) * 0.9;
      wp.xyz += drift;
      vec4 mv = modelViewMatrix * wp;
      vN = normalize(normalMatrix * normalize(position));
      vV = normalize(-mv.xyz);
      vPulse = 0.75 + 0.25 * sin(uTime * 1.3 + aPhase * 20.0);
      float d = -mv.z;
      vFog = exp(-uFogDensity * uFogDensity * d * d);
      gl_Position = projectionMatrix * mv;
    }
  `;

  const ORB_FRAG = `
    varying vec3 vN;
    varying vec3 vV;
    varying float vFog;
    varying float vPulse;
    void main() {
      float nv = max(dot(normalize(vN), normalize(vV)), 0.0);
      float core = pow(nv, 3.0);
      float rim = pow(max(1.0 - nv, 0.0), 1.6);
      float a = clamp((core * 0.9 + rim * 0.6) * vPulse, 0.0, 1.0) * vFog;
      gl_FragColor = vec4(vec3(0.92, 0.95, 1.0), a);
    }
  `;

  const STAR_VERT = `
    attribute float aSize;
    attribute float aSeed;
    uniform float uTime;
    uniform float uPR;
    uniform float uSize;
    uniform float uFogDensity;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float d = max(-mv.z, 0.1);
      gl_PointSize = clamp(uSize * aSize * uPR / d, 2.0 * uPR, 64.0 * uPR);
      float tw = 0.65 + 0.35 * sin(uTime * (0.8 + aSeed * 1.7) + aSeed * 40.0);
      vAlpha = tw * exp(-uFogDensity * uFogDensity * d * d);
    }
  `;

  const STAR_FRAG = `
    varying float vAlpha;
    void main() {
      vec2 p = gl_PointCoord * 2.0 - 1.0;
      float r = length(p);
      float core = 1.0 - smoothstep(0.0, 0.35, r);
      float halo = (1.0 - smoothstep(0.0, 1.0, r)) * 0.25;
      float spikes = (exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 2.2)
                    + exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 2.2)) * 0.7;
      float a = clamp(core + halo + spikes, 0.0, 1.0) * vAlpha;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vec3(1.0), a);
    }
  `;

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function init(ctx) {
    const { THREE, scene, path, quality, renderer } = ctx;
    const data = window.TSUKUYOMI_DATA || { works: [], services: [], process: [] };
    const mobile = quality.isMobile;
    const rnd = mulberry32(20261207);
    const range = (a, b) => a + rnd() * (b - a);
    const lastStation = ctx.stations.length - 1;

    const root = new THREE.Group();
    scene.add(root);

    const disposables = [];
    const track = (o) => { disposables.push(o); return o; };

    const shared = {
      uTime: { value: 0 },
      uFogDensity: { value: scene.fog ? scene.fog.density : 0.015 },
      uPR: { value: quality.dpr },
    };

    // точка рядом с путём камеры: s — «номер станции» (дробный), dx/dy — смещение
    const at = (s, dx, dy) => {
      const p = path.getPoint(Math.min(Math.max(s / lastStation, 0), 1));
      return new THREE.Vector3(p.x + dx, p.y + dy, p.z);
    };

    // публичные точки входа для интерактива (этап 3)
    const world = { interactives: [], projects: [], services: [], process: [] };
    ctx.world = world;

    // ============ физические тела ============
    const bodies = [];
    const crystalMaterials = [];
    function addBody(group, o = {}) {
      const b = {
        obj: group,
        base: group.position.clone(),
        ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0,
        sx: o.sx !== undefined ? o.sx : range(-0.25, 0.25),
        sy: o.sy !== undefined ? o.sy : range(-0.3, 0.3),
        sz: o.sz !== undefined ? o.sz : range(-0.2, 0.2),
        amp: o.amp !== undefined ? o.amp : 0.5,
        speed: range(0.15, 0.35),
        phase: rnd() * 6.28,
        energy: 0,
        target: 0,
        mat: o.mat || null,
        inner: o.inner || null,
        tick: o.tick || null,
        tickSpeed: o.tickSpeed || 0,
        impulse(x, y, z) { this.vx += x; this.vy += y; this.vz += z; },
      };
      bodies.push(b);
      return b;
    }

    function updateBodies(dt, t) {
      const k = 14;
      const c = 5.5;
      const e = 1 - Math.exp(-dt * 6);
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        b.vx += (-k * b.ox - c * b.vx) * dt;
        b.vy += (-k * b.oy - c * b.vy) * dt;
        b.vz += (-k * b.oz - c * b.vz) * dt;
        b.ox += b.vx * dt;
        b.oy += b.vy * dt;
        b.oz += b.vz * dt;

        const s = t * b.speed + b.phase;
        b.obj.position.set(
          b.base.x + b.ox + Math.sin(s) * b.amp,
          b.base.y + b.oy + Math.sin(s * 0.83 + 1.3) * b.amp * 0.7,
          b.base.z + b.oz + Math.sin(s * 0.61 + 2.1) * b.amp * 0.5
        );

        b.energy += (b.target - b.energy) * e;
        const boost = 1 + b.energy * 3;
        b.obj.rotation.x += b.sx * dt * boost;
        b.obj.rotation.y += b.sy * dt * boost;
        b.obj.rotation.z += b.sz * dt * boost;
        if (b.inner) {
          b.inner.rotation.y -= b.sy * 1.6 * dt * boost;
          b.inner.rotation.x += b.sx * 1.2 * dt * boost;
        }
        if (b.tick) b.tick.rotation.z += b.tickSpeed * dt * boost;
        if (b.mat) b.mat.uniforms.uEnergy.value = b.energy + 0.06 * (0.5 + 0.5 * Math.sin(t * 0.9 + b.phase));
      }
    }

    // ============ кристаллы ============
    function crystalSet(kind) {
      let g;
      switch (kind) {
        case 0: g = new THREE.OctahedronGeometry(1, 0); g.scale(0.7, 1.5, 0.7); break;
        case 1: g = new THREE.IcosahedronGeometry(1, 0); break;
        case 2: g = new THREE.DodecahedronGeometry(1, 0); g.scale(0.8, 1.2, 0.8); break;
        case 3: g = new THREE.TetrahedronGeometry(1, 0); g.scale(0.8, 1.4, 0.8); break;
        default: {
          const pts = [
            new THREE.Vector2(0, -1.5), new THREE.Vector2(0.6, -0.5),
            new THREE.Vector2(0.6, 0.5), new THREE.Vector2(0, 1.5),
          ];
          g = new THREE.LatheGeometry(pts, 6);
        }
      }
      g = g.toNonIndexed();
      g.computeVertexNormals();                 // плоские грани
      const edges = new THREE.EdgesGeometry(g, 20);
      track(g); track(edges);
      return { fill: g, edges };
    }
    const crystalSets = [0, 1, 2, 3, 4].map(crystalSet);

    const edgeMatSoft = track(new THREE.LineBasicMaterial({ color: 0xcfd8e6, transparent: true, opacity: 0.45, fog: true, depthWrite: false }));
    const edgeMatStrong = track(new THREE.LineBasicMaterial({ color: 0xe6edf7, transparent: true, opacity: 0.8, fog: true, depthWrite: false }));

    function makeCrystal(kind, size, pos, project) {
      const set = crystalSets[kind % crystalSets.length];
      const mat = track(new THREE.ShaderMaterial({
        uniforms: {
          uFogDensity: shared.uFogDensity,
          uEnergy: { value: 0 },
          uOpacity: { value: project ? 1 : 0.85 },
        },
        vertexShader: CRYSTAL_VERT,
        fragmentShader: CRYSTAL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }));

      crystalMaterials.push(mat);
      const group = new THREE.Group();
      group.position.copy(pos);
      group.scale.setScalar(size);
      group.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      group.add(new THREE.Mesh(set.fill, mat));
      group.add(new THREE.LineSegments(set.edges, project ? edgeMatStrong : edgeMatSoft));

      let inner = null;
      if (project) {
        inner = new THREE.Group();
        inner.scale.setScalar(0.45);
        inner.add(new THREE.Mesh(set.fill, mat));
        inner.add(new THREE.LineSegments(set.edges, edgeMatSoft));
        group.add(inner);
      }
      root.add(group);

      const body = addBody(group, { mat, inner, amp: project ? 0.35 : 0.6 });
      return { group, body };
    }

    // кристаллы-проекты: по одному на запись works
    const workCount = Math.max(1, data.works.length);
    for (let i = 0; i < workCount; i++) {
      const s = 0.95 + (workCount > 1 ? i / (workCount - 1) : 0.5) * 0.75;
      const dx = (i % 2 ? -6.5 : 7) * range(0.9, 1.2);
      const dy = [1.2, 3.2, -3][i % 3];
      const kind = [4, 0, 2][i % 3];
      const c = makeCrystal(kind, 1.7, at(s, dx, dy), true);
      const entry = { kind: 'project', index: i, object: c.group, body: c.body, radius: 3 };
      world.projects.push(entry);
      world.interactives.push(entry);
    }

    // декоративные кристаллы: порядок = приоритет (при падении качества скрываем с конца)
    const decorSpecs = [
      [0.15, 8, 3.5, 1.3, 4], [0.35, -9, -3, 1.1, 3], [1.1, -12, -4, 0.8, 1], [1.4, 11, 4.5, 0.7, 3],
      [2.3, 10, 4, 0.9, 0], [2.75, -10, -3.5, 0.6, 2], [0.7, 12, -4, 0.6, 0], [1.75, -11, 3, 0.9, 4],
      [3.3, 9, -4.5, 0.7, 1], [3.6, -9, 4, 0.8, 3], [2.0, -8, -5, 0.5, 2], [0.55, -13, 2, 0.5, 1],
    ];
    const decor = decorSpecs.map(([s, dx, dy, size, kind]) => makeCrystal(kind, size, at(s, dx, dy), false));
    world.decor = decor;

    // ============ кольца ============
    let envTexture = null;
    let envTarget = null;
    function buildEnvironment() {
      const envScene = new THREE.Scene();
      const strip = (w, h, x, y, z, v) => {
        const geo = new THREE.PlaneGeometry(w, h);
        const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(geo, m);
        mesh.position.set(x, y, z);
        mesh.lookAt(0, 0, 0);
        envScene.add(mesh);
      };
      strip(14, 1.6, 0, 9, -3, 3.0);
      strip(1.4, 12, -9, 0, 2, 2.2);
      strip(1.4, 12, 9, 1, -2, 1.8);
      strip(10, 0.8, 0, -8, 4, 1.2);
      strip(8, 5, 0, 2, -12, 0.5);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const target = pmrem.fromScene(envScene, 0.03);
      pmrem.dispose();
      envScene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      return target;
    }
    try {
      const target = buildEnvironment();
      envTarget = target;
      envTexture = target.texture;
    } catch (err) {
      envTexture = null;
    }

    const metal = (color, rough, intensity) => track(envTexture
      ? new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: rough, envMap: envTexture, envMapIntensity: intensity })
      : new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, fog: true }));
    const ringMaterials = [metal(0xffffff, 0.16, 1.7), metal(0xb9bec6, 0.38, 1.5), metal(0x6c717a, 0.26, 1.8)];

    // шкала делений (единичная окружность, масштабируется под радиус кольца)
    const tickGeometry = track((() => {
      const pos = [];
      const count = 120;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const len = i % 10 === 0 ? 0.14 : i % 5 === 0 ? 0.09 : 0.045;
        const r0 = 1.08;
        const r1 = r0 + len;
        pos.push(Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      return g;
    })());
    const tickMaterial = track(new THREE.LineBasicMaterial({ color: 0xdfe6f0, transparent: true, opacity: 0.45, fog: true, depthWrite: false }));

    const radial = mobile ? 10 : 14;
    const tubular = mobile ? 96 : 160;

    function makeRing(radius, tube, matIndex, withTicks, pos, orient) {
      const geo = track(new THREE.TorusGeometry(radius, Math.max(tube, 0.02), radial, tubular));
      const group = new THREE.Group();
      group.position.copy(pos);
      if (orient) group.rotation.set(orient[0], orient[1], orient[2]);
      group.add(new THREE.Mesh(geo, ringMaterials[matIndex % ringMaterials.length]));
      let tick = null;
      if (withTicks) {
        tick = new THREE.LineSegments(tickGeometry, tickMaterial);
        tick.scale.setScalar(radius);
        group.add(tick);
      }
      root.add(group);
      return { group, tick };
    }

    // кольца в hero
    [
      { s: 0.28, dx: 7, dy: -4.5, r: 2.4, tilt: [0.9, 0.3, 0], ticks: true },
      { s: 0.5, dx: -7, dy: 4.5, r: 1.6, tilt: [0.4, 1.1, 0.2], ticks: false },
    ].forEach((d, i) => {
      const ring = makeRing(d.r, d.r * 0.012, i, d.ticks, at(d.s, d.dx, d.dy), d.tilt);
      addBody(ring.group, { amp: 0.4, tick: ring.tick, tickSpeed: -0.25, sx: 0.05, sy: 0.12, sz: 0.1 });
    });

    // услуги: гироскоп из колец, по одному кольцу на услугу
    const serviceCount = Math.max(1, data.services.length);
    const gyroCenter = at(2.05, 8.5, 0);
    for (let i = 0; i < serviceCount; i++) {
      const r = 1.6 + i * 0.62;
      const ring = makeRing(r, r * 0.014, i, i % 2 === 0, gyroCenter, [rnd() * 3, rnd() * 3, rnd() * 3]);
      const dir = i % 2 ? -1 : 1;
      const body = addBody(ring.group, {
        amp: 0, tick: ring.tick, tickSpeed: dir * range(0.1, 0.3),
        sx: dir * range(0.08, 0.3), sy: -dir * range(0.08, 0.3), sz: range(-0.1, 0.1),
      });
      const entry = { kind: 'service', index: i, object: ring.group, body, radius: r + 0.6 };
      world.services.push(entry);
      world.interactives.push(entry);
    }
    const sideRing = makeRing(1.8, 0.03, 1, true, at(1.85, -7, 3), [1.1, 0.4, 0]);
    addBody(sideRing.group, { amp: 0.4, tick: sideRing.tick, tickSpeed: 0.2, sx: 0.1, sy: 0.15, sz: 0.05 });

    // контакты: коаксиальные кольца — «портал» перед финальным кадром
    const portalCenter = path.getPoint(1).clone();
    portalCenter.z -= 12;
    [2.8, 4.4, 6.2].forEach((r, i) => {
      const ring = makeRing(r, r * 0.012, i, i !== 1, portalCenter, [0, 0, 0]);
      addBody(ring.group, { amp: 0, tick: ring.tick, tickSpeed: (i % 2 ? -1 : 1) * 0.18, sx: 0, sy: 0, sz: (i % 2 ? -1 : 1) * (0.08 + i * 0.04) });
    });

    // ============ светящиеся сферы ============
    const orbTotal = mobile ? 22 : 40;
    const orbGeometry = track(new THREE.SphereGeometry(1, 12, 9));
    const orbPhase = new Float32Array(orbTotal);
    const orbs = new THREE.InstancedMesh(
      orbGeometry,
      track(new THREE.ShaderMaterial({
        uniforms: { uTime: shared.uTime, uFogDensity: shared.uFogDensity },
        vertexShader: ORB_VERT,
        fragmentShader: ORB_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })),
      orbTotal
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < orbTotal; i++) {
      const p = at(range(0, lastStation), 0, 0);
      const angle = rnd() * Math.PI * 2;
      const radius = range(4.5, 16);
      dummy.position.set(p.x + Math.cos(angle) * radius, p.y + Math.sin(angle) * radius * 0.75, p.z + range(-6, 6));
      dummy.scale.setScalar(range(0.07, 0.24));
      dummy.updateMatrix();
      orbs.setMatrixAt(i, dummy.matrix);
      orbPhase[i] = rnd();
    }
    orbGeometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(orbPhase, 1));
    orbs.frustumCulled = false;
    root.add(orbs);

    // ============ звёздные узлы и созвездия ============
    const starMaterial = track(new THREE.ShaderMaterial({
      uniforms: {
        uTime: shared.uTime, uFogDensity: shared.uFogDensity, uPR: shared.uPR,
        uSize: { value: 300 },
      },
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));

    const clusterStations = [0.55, 1.3, 1.85, 2.4, 3.15, 3.7];
    const nodePos = [];
    const nodeSize = [];
    const nodeSeed = [];
    const linePos = [];
    const cumNodes = [0];
    const cumLineVerts = [0];

    clusterStations.forEach((cs) => {
      const angle = rnd() * Math.PI * 2;
      const dist = range(10, 18);
      const center = at(cs, Math.cos(angle) * dist, Math.sin(angle) * dist * 0.7);
      const nodes = [];
      const count = 7;
      for (let i = 0; i < count; i++) {
        const v = new THREE.Vector3(range(-1, 1), range(-1, 1), range(-1, 1)).multiplyScalar(range(2.5, 6)).add(center);
        nodes.push(v);
        nodePos.push(v.x, v.y, v.z);
        nodeSize.push(range(0.6, 1.5));
        nodeSeed.push(rnd());
      }
      for (let i = 1; i < count; i++) {
        const order = nodes.slice(0, i).map((n, j) => ({ j, d: n.distanceTo(nodes[i]) })).sort((a, b) => a.d - b.d);
        const links = order.length > 1 && rnd() < 0.35 ? 2 : 1;
        for (let l = 0; l < links; l++) {
          const a = nodes[i];
          const b = nodes[order[l].j];
          linePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
      cumNodes.push(nodePos.length / 3);
      cumLineVerts.push(linePos.length / 3);
    });

    const starGeometry = track(new THREE.BufferGeometry());
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(nodePos, 3));
    starGeometry.setAttribute('aSize', new THREE.Float32BufferAttribute(nodeSize, 1));
    starGeometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(nodeSeed, 1));
    world.stars = {
      geometry: starGeometry,
      base: Float32Array.from(nodeSize),
      positions: nodeSeed.map((_, i) => new THREE.Vector3(nodePos[i * 3], nodePos[i * 3 + 1], nodePos[i * 3 + 2])),
      visible: nodeSeed.length,
    };
    const stars = new THREE.Points(starGeometry, starMaterial);
    stars.frustumCulled = false;
    root.add(stars);

    const constellationGeometry = track(new THREE.BufferGeometry());
    constellationGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    const constellationMaterial = track(new THREE.LineBasicMaterial({ color: 0x9aa3b2, transparent: true, opacity: 0.28, fog: true, depthWrite: false }));
    const constellation = new THREE.LineSegments(constellationGeometry, constellationMaterial);
    constellation.frustumCulled = false;
    root.add(constellation);

    // процесс: цепочка крупных узлов 01–04
    const processCount = Math.max(2, data.process.length);
    const chainPos = [];
    const chainSize = [];
    const chainSeed = [];
    const chainLines = [];
    const chainPoints = [];
    for (let i = 0; i < processCount; i++) {
      const side = i % 2 ? 1 : -1;
      const p = at(2.8 + (i / (processCount - 1)) * 0.75, side * range(3, 5.5), -side * range(2.5, 4));
      chainPoints.push(p);
      chainPos.push(p.x, p.y, p.z);
      chainSize.push(2.6);
      chainSeed.push(rnd());
      if (i > 0) {
        const q = chainPoints[i - 1];
        chainLines.push(q.x, q.y, q.z, p.x, p.y, p.z);
      }
      const proxy = new THREE.Object3D();
      proxy.position.copy(p);
      const entry = { kind: 'process', index: i, object: proxy, body: null, radius: 2 };
      world.process.push(entry);
      world.interactives.push(entry);
    }
    const chainGeometry = track(new THREE.BufferGeometry());
    chainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(chainPos, 3));
    chainGeometry.setAttribute('aSize', new THREE.Float32BufferAttribute(chainSize, 1));
    chainGeometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(chainSeed, 1));
    world.chain = { geometry: chainGeometry, base: Float32Array.from(chainSize) };
    const chainStars = new THREE.Points(chainGeometry, starMaterial);
    chainStars.frustumCulled = false;
    root.add(chainStars);

    const chainLineGeometry = track(new THREE.BufferGeometry());
    chainLineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(chainLines, 3));
    const chainLineMaterial = track(new THREE.LineBasicMaterial({ color: 0xe6edf7, transparent: true, opacity: 0.55, fog: true, depthWrite: false }));
    const chain = new THREE.LineSegments(chainLineGeometry, chainLineMaterial);
    chain.frustumCulled = false;
    root.add(chain);

    // ============ уровни качества ============
    function applyTier() {
      const f = quality.info.objects;
      const decorVisible = Math.ceil(decor.length * f);
      decor.forEach((d, i) => { d.group.visible = i < decorVisible; });
      orbs.count = Math.max(4, Math.round(orbTotal * f));
      const clusters = Math.max(1, Math.ceil(clusterStations.length * f));
      starGeometry.setDrawRange(0, cumNodes[clusters]);
      world.stars.visible = cumNodes[clusters];
      constellationGeometry.setDrawRange(0, cumLineVerts[clusters]);
      shared.uPR.value = quality.dpr;

      // на минимальном уровне: без шкал делений и с односторонними гранями
      tickMaterial.visible = quality.tier >= 1;
      const side = quality.tier === 0 ? THREE.FrontSide : THREE.DoubleSide;
      crystalMaterials.forEach((m) => {
        if (m.side !== side) { m.side = side; m.needsUpdate = true; }
      });
    }
    applyTier();
    quality.onChange(applyTier);

    return {
      update(c) {
        if (c.reduced) return;
        shared.uTime.value = c.time;
        updateBodies(c.dt, c.time);
      },
      // после потери WebGL-контекста окружение для металла нужно собрать заново
      restore() {
        if (!envTexture) return;
        try {
          const target = buildEnvironment();
          if (envTarget) envTarget.dispose();
          envTarget = target;
          envTexture = target.texture;
          ringMaterials.forEach((m) => { m.envMap = envTexture; m.needsUpdate = true; });
        } catch (err) { /* кольца останутся тёмными, остальное работает */ }
      },
      dispose() {
        scene.remove(root);
        if (envTarget) envTarget.dispose();
        disposables.forEach((d) => d.dispose && d.dispose());
        ringMaterials.forEach((m) => m.dispose());
        orbs.dispose();
      },
    };
  }

  TSU.Objects = { init };
})();
