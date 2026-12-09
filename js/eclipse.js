/**
 * TSU.Eclipse — затмение.
 *  • небесное тело: тёмная объёмная Луна перед Солнцем — светящийся серп, хромосфера,
 *    корона со стримерами, мягкое атмосферное свечение. Привязано к камере (как небо).
 *  • переходы между секциями: на границе Луна на мгновение встаёт точно перед Солнцем —
 *    краткая «totality» с вспышкой короны и бриллиантовым кольцом.
 *  • свет в hero: имя TSUKUYOMI проявляется там, где его касается свет диска или курсора.
 */
(() => {
  'use strict';
  const TSU = (window.TSU = window.TSU || {});

  const EXTENT = 4.6;   // половина стороны квада в радиусах Солнца (должна совпадать с шейдером)

  const SKY_VERT = `
    varying vec2 vUv;
    void main() {
      vUv = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const SKY_FRAG = `
    uniform float uTime;
    uniform float uIntensity;
    uniform float uTotality;
    uniform float uFlash;
    uniform float uDetail;
    uniform vec2 uMoon;
    varying vec2 vUv;

    const float EXTENT = 4.6;
    const float RM = 1.035;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 3; i++) {
        v += a * vnoise(p);
        p = p * 2.03 + vec2(17.0, 9.0);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 q = vUv * EXTENT;                 // координаты в радиусах Солнца
      float rs = length(q);
      vec2 pm = q - uMoon;                   // от центра Луны
      float rm = length(pm);
      float aa = 0.012;

      float inMoon = 1.0 - smoothstep(RM - aa, RM + aa, rm);
      float outside = 1.0 - inMoon;

      float moonLen = length(uMoon);
      vec2 mdir = moonLen > 0.0005 ? uMoon / moonLen : vec2(1.0, 0.0);
      float glare = 1.0 - uTotality;         // 1 — частное затмение, 0 — полное

      vec3 sunLayer = vec3(0.0);
      vec3 moonLayer = vec3(0.0);

      // ---------- Солнце: серп, хромосфера, корона ----------
      if (outside > 0.001) {
        float ang = atan(q.y, q.x);
        vec2 dir = rs > 0.0001 ? q / rs : vec2(1.0, 0.0);
        float dl = rs - 1.0;
        float d = max(dl, 0.0);

        float sunDisc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rs);
        float mu = sqrt(max(1.0 - rs * rs, 0.0));
        float photo = sunDisc * (0.45 + 0.55 * mu) * 3.2;       // потемнение к краю

        float chromo = exp(-d * 42.0) * smoothstep(-0.03, 0.0, dl) * 1.3;

        float s1 = fbm(dir * 1.8 + vec2(2.0, uTime * 0.012));
        float s2 = fbm(dir * 4.5 + vec2(7.0, -uTime * 0.02));
        float stream = 0.55 + 1.1 * s1 + 0.4 * s2;               // длина стримеров по углу
        float eq = 0.78 + 0.22 * cos(2.0 * ang - 0.6);           // вытянутость вдоль экватора
        float len = stream * eq;
        float kCorona = exp(-d * 3.6 / len);
        float fCorona = exp(-d * 1.1) * 0.34;

        float side = dot(dir, -mdir);                            // сторона, где виден серп
        float biased = mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * side), glare);
        float cStr = mix(0.3, 1.0, uTotality) + uFlash * 0.6;
        float corona = (kCorona * 1.05 + fCorona) * smoothstep(0.0, 0.04, dl) * biased * cStr;

        // «бриллиантовое кольцо» перед полной фазой
        vec2 odir = -mdir;
        float angOpp = atan(odir.y, odir.x);
        float da = abs(mod(ang - angOpp + 3.14159265, 6.2831853) - 3.14159265);
        float br = dl * 26.0;
        float ba = da * 2.6;
        float bead = exp(-br * br) * exp(-ba * ba)
                   * smoothstep(0.35, 0.95, uTotality) * (1.0 - smoothstep(0.995, 1.0, uTotality))
                   * (0.3 + uFlash * 1.4);

        float halo = exp(-max(rs - 0.9, 0.0) * 1.35) * 0.10 * (1.0 + glare * 0.8);

        sunLayer += vec3(1.0, 0.96, 0.90) * photo;
        sunLayer += vec3(0.95, 0.93, 0.92) * chromo;
        sunLayer += vec3(0.80, 0.88, 1.0) * corona * 0.95;
        sunLayer += vec3(1.0) * bead;
        sunLayer += vec3(0.78, 0.86, 1.0) * halo;
      }

      // ---------- Луна: объём, пепельный свет, ободок ----------
      if (inMoon > 0.001) {
        vec2 mp = pm / RM;
        float mz = sqrt(max(1.0 - dot(mp, mp), 0.0));
        vec3 mn = vec3(mp, mz);

        float surf = fbm(mp * 2.6 + vec2(11.0, 5.0));
        float surf2 = fbm(mp * 9.0 + vec2(3.0, 19.0)) * uDetail;

        vec3 L = normalize(vec3(-mdir * 0.9, 0.35));
        float diff = max(dot(mn, L), 0.0);
        float edge = 1.0 - mz;
        vec2 mpn = mp / max(length(mp), 0.0001);
        float toSun = max(dot(mpn, -mdir), 0.0);

        vec3 earth = vec3(0.020, 0.025, 0.036) * (0.55 + 0.9 * surf + 0.5 * surf2) * (0.5 + 0.5 * mz);
        float lit = diff * diff * 0.05 * (0.4 + 0.6 * glare);
        float rimStr = 0.10 + 0.65 * glare * toSun + 0.12 * uTotality;
        float rim = edge * edge * edge;

        moonLayer = earth + vec3(0.55, 0.62, 0.78) * lit + vec3(0.82, 0.88, 1.0) * rim * rimStr;
      }

      vec3 col = (sunLayer * outside + moonLayer * inMoon) * uIntensity;
      col = 1.0 - exp(-col * 1.25);

      float fade = 1.0 - smoothstep(0.72, 1.0, length(vUv));      // край квада не виден
      col = col * fade + (hash(gl_FragCoord.xy + uTime) - 0.5) / 255.0 * fade;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `;

  // ключевые кадры по станциям: hero, works, services, process, contact
  const KEYS = [
    { x: 0.34,  y: 0.10,  scale: 1.12, intensity: 1.0,  moon: 0.42 },
    { x: -0.62, y: 0.50,  scale: 0.46, intensity: 0.38, moon: 0.75 },
    { x: 0.72,  y: 0.55,  scale: 0.46, intensity: 0.34, moon: 0.62 },
    { x: -0.66, y: -0.50, scale: 0.46, intensity: 0.36, moon: 0.50 },
    { x: 0.0,   y: 0.02,  scale: 1.10, intensity: 1.0,  moon: 0.0 },
  ];

  const smooth = (x) => x * x * (3 - 2 * x);
  const clamp01 = (x) => Math.min(Math.max(x, 0), 1);

  function init(ctx) {
    const { THREE, scene, camera, input, quality } = ctx;
    const reduced = ctx.reduced;
    const D = 80;
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);

    // ---------- небесное тело (ребёнок камеры) ----------
    const skyGeometry = new THREE.PlaneGeometry(2, 2);
    const skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1 },
        uTotality: { value: 0 },
        uFlash: { value: 0 },
        uDetail: { value: 1 },
        uMoon: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(skyGeometry, skyMaterial);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    camera.add(sky);

    // ---------- свет на имени ----------
    const title = document.getElementById('heroTitle');
    const titleRect = { left: 0, top: 0, ok: false };
    function measureTitle() {
      if (!title) return;
      const r = title.getBoundingClientRect();
      titleRect.left = r.left + window.scrollX;
      titleRect.top = r.top + window.scrollY;
      titleRect.ok = r.width > 0;
    }
    window.addEventListener('resize', measureTitle);
    window.addEventListener('load', measureTitle);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureTitle);
    measureTitle();

    const light = { x: 0, y: 0, ready: false, lx: -1, ly: -1, lr: -1 };

    // ---------- состояние ----------
    const target = { x: 0, y: 0, scale: 1, intensity: 1, moon: 0 };
    const cur = { x: KEYS[0].x, y: KEYS[0].y, scale: KEYS[0].scale, intensity: KEYS[0].intensity, moon: KEYS[0].moon };
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;

    function resize(w, h) {
      viewW = w;
      viewH = h;
      measureTitle();
    }

    function sample(s) {
      const last = KEYS.length - 1;
      const i = Math.min(Math.floor(s), last - 1);
      const f = smooth(clamp01(s - i));
      const a = KEYS[Math.max(i, 0)];
      const b = KEYS[Math.max(i, 0) + 1];
      target.x = a.x + (b.x - a.x) * f;
      target.y = a.y + (b.y - a.y) * f;
      target.scale = a.scale + (b.scale - a.scale) * f;
      target.intensity = a.intensity + (b.intensity - a.intensity) * f;
      target.moon = a.moon + (b.moon - a.moon) * f;
    }

    function update(c) {
      const dt = c.dt;
      const s = Math.min(Math.max(input.scroll.sSmooth, 0), KEYS.length - 1);
      sample(s);

      // плавное следование (инерция), чтобы движение не «дёргалось» вслед за прокруткой
      const e = reduced ? 1 : 1 - Math.exp(-dt * 2.4);
      cur.x += (target.x - cur.x) * e;
      cur.y += (target.y - cur.y) * e;
      cur.scale += (target.scale - cur.scale) * e;
      cur.intensity += (target.intensity - cur.intensity) * e;
      cur.moon += (target.moon - cur.moon) * e;

      // момент перехода между секциями: Луна встаёт перед Солнцем
      const pulse = reduced ? 0 : input.scroll.bump;
      const moonLen = Math.max(0, (cur.moon + Math.sin(c.time * 0.17) * 0.025) * (1 - pulse));
      const intensity = cur.intensity + pulse * 0.5;
      const scale = cur.scale * (1 + pulse * 0.14);

      // положение и размер на «небе»
      const aspect = viewW / viewH;
      const halfH = D * tanHalf;
      const halfW = halfH * aspect;
      const portrait = viewW < viewH;
      const rsPx = viewH * (portrait ? 0.16 : 0.19);
      const rsWorld = (rsPx / (viewH / 2)) * halfH;
      sky.scale.setScalar(EXTENT * rsWorld * scale);
      sky.position.set(cur.x * halfW, cur.y * halfH, -D);

      const theta = 2.5 + c.time * 0.010 - s * 0.5;
      const u = skyMaterial.uniforms;
      u.uTime.value = c.time;
      u.uIntensity.value = intensity;
      u.uMoon.value.set(Math.cos(theta) * moonLen, Math.sin(theta) * moonLen);
      u.uTotality.value = 1 - smooth(clamp01(moonLen));
      u.uFlash.value = pulse;
      u.uDetail.value = quality.tier >= 1 ? 1 : 0;

      updateLight(dt, aspect);
    }

    function updateLight(dt, aspect) {
      if (!title || !titleRect.ok || input.scroll.y > viewH * 1.3) return;
      const p = input.pointer;

      const discX = (cur.x * 0.5 + 0.5) * viewW;
      const discY = (0.5 - cur.y * 0.5) * viewH;
      const k = p.influence * 0.85;
      const tx = discX * (1 - k) + (p.x * 0.5 + 0.5) * viewW * k;
      const ty = discY * (1 - k) + (0.5 - p.y * 0.5) * viewH * k;

      if (!light.ready) { light.x = tx; light.y = ty; light.ready = true; }
      const e = reduced ? 1 : 1 - Math.exp(-dt * 6);
      light.x += (tx - light.x) * e;
      light.y += (ty - light.y) * e;

      const lr = (0.62 - 0.24 * k) * viewH * (aspect < 1 ? 1.1 : 1);
      const lx = light.x - (titleRect.left - window.scrollX);
      const ly = light.y - (titleRect.top - input.scroll.y);

      if (Math.abs(lx - light.lx) > 0.4 || Math.abs(ly - light.ly) > 0.4 || Math.abs(lr - light.lr) > 0.4) {
        light.lx = lx; light.ly = ly; light.lr = lr;
        title.style.setProperty('--lx', lx.toFixed(1) + 'px');
        title.style.setProperty('--ly', ly.toFixed(1) + 'px');
        title.style.setProperty('--lr', lr.toFixed(1) + 'px');
      }
    }

    return {
      update,
      resize,
      dispose() {
        window.removeEventListener('resize', measureTitle);
        window.removeEventListener('load', measureTitle);
        camera.remove(sky);
        skyGeometry.dispose();
        skyMaterial.dispose();
      },
    };
  }

  TSU.Eclipse = { init };
})();
