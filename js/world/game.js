/* ============================================================
   SPARSH HQ v3 — game.js
   Renderer (three.js r170 + official post-processing: GTAO,
   Unreal bloom, output/tonemap, colour grade), the diorama
   camera with cut-away walls, point-and-click movement,
   floating interaction markers, and floor management.
   ============================================================ */

const U = {
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  rand: (a, b) => a + Math.random() * (b - a),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  angLerp(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  },
  wrap: (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)),      // an angle, the short way round
  damp: (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt)),
};

/* the last step, all in one go: enlarge the picture to the screen's own pixels and sharpen it, add the glow, develop it (ACES, sRGB), grade it */
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null }, tGlow: { value: null }, uGlow: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) }, uGrow: { value: 0 }, uSharp: { value: 0.5 }, toneMappingExposure: { value: 1 }, uTime: { value: 0 },
    uTint: { value: new THREE.Vector3(1, 1, 1) }, uShadow: { value: new THREE.Vector3(0, 0, 0) },
    uHigh: { value: new THREE.Vector3(0, 0, 0) }, uVig: { value: 0.35 }, uSat: { value: 1.06 }, uLift: { value: 0.0 },
  },
  vertexShader: `precision highp float; uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; attribute vec3 position; attribute vec2 uv; varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    precision highp float;
    uniform sampler2D tDiffuse; uniform sampler2D tGlow; uniform vec2 uSize; uniform float uGlow; uniform float uGrow; uniform float uSharp; uniform float uTime; uniform vec3 uTint; uniform vec3 uShadow; uniform vec3 uHigh;
    uniform float uVig; uniform float uSat; uniform float uLift; varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    // lamps are many times brighter than walls: weigh them down while mixing neighbours, or every bright edge grows a dark fringe
    vec3 tap(vec2 p){ vec3 c = max(texture2D(tDiffuse, p).rgb, 0.0); return c / (1.0 + max(c.r, max(c.g, c.b))); }
    void main(){
      vec2 px = 1.0 / uSize; vec3 c;
      if (uGrow > 0.5) {      // Catmull-Rom in five reads: keeps edges the plain stretch would smear
        vec2 at = vUv * uSize, o = floor(at - 0.5) + 0.5, f = at - o;
        vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), wm = w1 + w2;
        vec2 m = (o + w2 / wm) * px, lo = (o - 1.0) * px, hi = (o + 2.0) * px; float a = wm.x * w0.y, b = w0.x * wm.y, d = wm.x * wm.y, e = w3.x * wm.y, g = wm.x * w3.y;
        c = (tap(vec2(m.x, lo.y)) * a + tap(vec2(lo.x, m.y)) * b + tap(m) * d + tap(vec2(hi.x, m.y)) * e + tap(vec2(m.x, hi.y)) * g) / (a + b + d + e + g);
      } else c = tap(vUv);
      // sharpen by as much as the contrast already there leaves room for (after AMD's CAS)
      vec3 n = tap(vUv + vec2(0.0, px.y)), s = tap(vUv - vec2(0.0, px.y)), e = tap(vUv + vec2(px.x, 0.0)), w = tap(vUv - vec2(px.x, 0.0));
      vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w))), k = -sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-4), 0.0, 1.0)) * uSharp * 0.2;
      c = clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0, 0.995); c /= 1.0 - max(c.r, max(c.g, c.b));
      if (uGlow > 0.5) c += texture2D(tGlow, vUv).rgb;
      c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0)).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat);
      c += uShadow * pow(1.0 - l, 2.0) * 0.12 + uHigh * pow(l, 2.0) * 0.08;
      c = c * uTint + uLift;
      vec2 q = (vUv - 0.5) * vec2(1.0, 0.82);
      c *= mix(1.0 - uVig, 1.0, smoothstep(0.78, 0.22, length(q)));
      // interleaved-gradient noise: stable film grain without sine banding
      vec2 fc = gl_FragCoord.xy + fract(uTime * 7.31) * 64.0;
      c += (fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.014;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const Game = {
  state: "loading", time: 0,
  floorIndex: "P", floorsBuilt: {}, F: null,
  keys: new Set(), particles: [], events: { bell: 0 },
  nearInteract: null, hover: null, retro: false,
  calm: matchMedia("(prefers-reduced-motion: reduce)").matches, quality: 2, renderScale: 1, perf: { t0: 0, frames: 0, good: 0 },
  cam: { yaw: Math.PI, pitch: 0.42, dist: 9.5, tYaw: Math.PI, tPitch: 0.42, tDist: 9.5, mode: "follow", target: null, drag: false, dragD: 0, lx: 0, ly: 0, manualT: 0 },
  rig: null,
  touch: { moveId: -1, lookId: -1, ox: 0, oy: 0, dx: 0, dy: 0 },

  /* ================= boot ================= */
  init(canvas) {
    Game.canvas = canvas;
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    r.setPixelRatio(Game.pixelRatio());
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.debug.checkShaderErrors = location.hash.includes("dev");      // asking for the compiler's log stops the page until the graphics chip answers, once for every shader
    // nearest first, so walls behind furniture are never painted; the big shells (floors, walls, ceilings) after what stands in front of them
    const far = (o) => o.z + Math.min(12, (o.geometry.boundingSphere || { radius: 0 }).radius * 0.5);
    r.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || far(a) - far(b) || a.id - b.id);
    Game.renderer = r;

    Game.scene = new THREE.Scene();
    Game.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 900);
    Game.camera.position.set(0, 20, 30);
    Game.cam.target = new THREE.Vector3();
    Game.rig = { pos: new THREE.Vector3(), look: new THREE.Vector3() };

    // studio environment → soft reflections & fill on every PBR surface
    Game.pmrem = new THREE.PMREMGenerator(r); Game.pmrem.compileCubemapShader();
    Game.studio = Game.scene.environment = Game.pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    Game.scene.environmentIntensity = 0.55;

    Game.buildComposer();
    window.addEventListener("resize", Game.onResize);
    // a fixed pool of real point lights, handed to whichever fixtures matter right now
    Game.lightPool = [];
    for (let i = 0; i < 8; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 8, 2);
      Game.scene.add(l); Game.lightPool.push({ l, a: null });
    }

    // lights shared by all floors (mood re-tunes them)
    Game.hemi = new THREE.HemisphereLight(0xdbe6ff, 0x3a2a20, 1.0);
    Game.scene.add(Game.hemi);
    const key = new THREE.DirectionalLight(0xffe2bf, 2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera;
    sc.left = -15; sc.right = 15; sc.top = 15; sc.bottom = -15; sc.near = 1; sc.far = 80;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.045; key.shadow.radius = 3;
    sc.updateProjectionMatrix();
    Game.key = key; Game.scene.add(key); Game.scene.add(key.target);
    Game.fill = new THREE.DirectionalLight(0x9fb8ff, 0.5);
    Game.scene.add(Game.fill); Game.scene.add(Game.fill.target);
    Game.eye = new THREE.PointLight(0xfff1e2, 0, 7, 1.6); Game.scene.add(Game.eye);      // a soft light by the lens for faces, as on a set
    Game.flashLight = new THREE.AmbientLight(0xdfe8ff, 0);
    Game.scene.add(Game.flashLight);

    Game.buildSky();
    Game.buildRain();
    Game.initInput();
    Game.clock = new THREE.Clock();
    Game.loop();
  },

  buildComposer() {
    const r = Game.renderer, w = window.innerWidth, h = window.innerHeight;
    const rt = new THREE.WebGLRenderTarget(w * r.getPixelRatio(), h * r.getPixelRatio(), { type: THREE.HalfFloatType, samples: 2 });
    const comp = new THREE.EffectComposer(r, rt);
    comp.addPass(new THREE.RenderPass(Game.scene, Game.camera));
    const gtao = new THREE.GTAOPass(Game.scene, Game.camera, w, h);
    gtao.output = THREE.GTAOPass.OUTPUT.Default;
    gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.6, thickness: 1.5, scale: 1.1, samples: 8 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 8 });
    // ambient occlusion is soft by nature — compute it at half resolution (4x fewer pixels)
    const gtaoSize = gtao.setSize.bind(gtao);
    gtao.setSize = (sw, sh) => gtaoSize(Math.max(1, Math.round(sw * 0.5)), Math.max(1, Math.round(sh * 0.5)));
    gtao.blendIntensity = 0.9;
    // keep sprites, glass and other see-through things out of the AO depth/normal pass
    gtao.overrideVisibility = function () {
      const cache = this._visibilityCache;
      this.scene.traverse((o) => {
        cache.set(o, o.visible);
        const m = o.material;
        if (o.isPoints || o.isLine || o.isSprite || (m && !Array.isArray(m) && (m.transparent || m.alphaTest > 0))) o.visible = false;
      });
    };
    comp.addPass(gtao);
    const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.2, 0.62, 1.0);
    const bloomSize = bloom.setSize.bind(bloom);
    bloom.setSize = (sw, sh) => bloomSize(Math.max(1, Math.round(sw * 0.5)), Math.max(1, Math.round(sh * 0.5)));
    // three's own version ends by painting the glow over the full-size picture; ours leaves it for the last pass to pick up
    bloom.render = function (R, write, read) {
      const q = this.fsQuad, draw = (m, to) => { q.material = m; R.setRenderTarget(to); R.clear(); q.render(R); }, auto = R.autoClear, old = R.getClearColor(this._oldClearColor), al = R.getClearAlpha(), H = this.renderTargetsHorizontal, V = this.renderTargetsVertical, C = this.compositeMaterial.uniforms, B = THREE.UnrealBloomPass;
      R.autoClear = false; R.setClearColor(this.clearColor, 0); this.highPassUniforms.tDiffuse.value = read.texture; this.highPassUniforms.luminosityThreshold.value = this.threshold; draw(this.materialHighPassFilter, this.renderTargetBright);
      for (let i = 0, from = this.renderTargetBright; i < this.nMips; i++) { const u = this.separableBlurMaterials[i].uniforms; for (const [dir, to] of [[B.BlurDirectionX, H[i]], [B.BlurDirectionY, V[i]]]) { u.colorTexture.value = from.texture; u.direction.value = dir; draw(this.separableBlurMaterials[i], to); from = to; } }
      C.bloomStrength.value = this.strength; C.bloomRadius.value = this.radius; draw(this.compositeMaterial, H[0]); R.setClearColor(old, al); R.autoClear = auto;
    };
    comp.addPass(bloom);
    const grade = new THREE.ShaderPass(new THREE.RawShaderMaterial(Object.assign({ depthTest: false, depthWrite: false }, FinishShader))), finish = grade.render;
    grade.render = function (R, write, read) {
      const u = this.uniforms, w = read.width, h = read.height, full = R.getDrawingBufferSize(Game._full || (Game._full = new THREE.Vector2())), grow = full.x / w;
      u.uGlow.value = bloom.enabled ? 1 : 0; u.tGlow.value = bloom.renderTargetsHorizontal[0].texture; u.uSize.value.set(w, h); u.uGrow.value = Math.abs(grow - 1) > 0.004 ? 1 : 0; u.uSharp.value = Math.min(1, 0.45 + Math.max(0, grow - 1) * 1.2); u.toneMappingExposure.value = R.toneMappingExposure;
      finish.call(this, R, write, read);
    };
    comp.addPass(grade);
    Game.composer = comp; Game.gtao = gtao; Game.bloom = bloom; Game.grade = grade;
  },

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    Game.camera.aspect = w / h;
    Game.camera.updateProjectionMatrix();
    const pr = Game.retro ? 0.2 : Game.pixelRatio();
    Game.renderer.setPixelRatio(Game.retro ? pr : Game.screenRatio());      // the canvas matches the screen; only the scene behind it is drawn smaller when it must be
    Game.renderer.setSize(w, h);
    Game.composer.setPixelRatio(pr);
    Game.composer.setSize(w, h);
  },

  /* a phone held upright sees far less across: open the lens up so the room still reads */
  fovFor(base) {
    const a = Game.camera.aspect || 1;
    return a < 1 ? Math.min(78, base / Math.pow(a, 0.45)) : base;
  },

  /* the canvas: the screen's own pixels, within reason (one cheap pass covers it) */
  screenRatio() { return Math.min(window.devicePixelRatio || 1, Math.max(0.5, Math.sqrt([1.8e6, 2.8e6, 4.2e6][Game.quality] / Math.max(1, window.innerWidth * window.innerHeight)))); },
  /* the scene: how many pixels we can afford, a budget per quality level, scaled live by the frame-rate governor in loop() */
  pixelRatio() {
    return Math.max(0.5, Math.min(Game.screenRatio(), Math.sqrt([0.8e6, 1.85e6, 2.6e6][Game.quality] / Math.max(1, window.innerWidth * window.innerHeight))) * (Game.renderScale || 1));
  },

  /* 2 — everything (AO, floor reflections, mirror, 8 lights) · 1 — integrated graphics · 0 — phones */
  setQuality(q, live) {
    Game.quality = q; Game.renderScale = 1;
    Game.gtao.enabled = q >= 2; Game.bloom.enabled = q >= 1 || !UI.touch;
    if (!live) Game.lightPool.forEach((p, i) => { p.l.visible = i < [4, 6, 8][q]; });      // the number of lamps is written into every shader: never change it mid-visit
    const m = q >= 2 ? 2048 : 1024; if (Game.key.shadow.mapSize.x !== m) { Game.key.shadow.mapSize.set(m, m); if (Game.key.shadow.map) { Game.key.shadow.map.dispose(); Game.key.shadow.map = null; } }
    Game._lightSnap = true; Game.onResize();
  },
  /* a first guess from the graphics chip; the governor takes it from there */
  guessQuality() {
    if (UI.touch) return 0; let n = ""; try { const gl = Game.renderer.getContext(), e = gl.getExtension("WEBGL_debug_renderer_info"); n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ""; } catch (e) { /* private browsing */ }
    if (/swiftshader|llvmpipe|basic render/i.test(n)) return 0; if (/nvidia|geforce|rtx|gtx|quadro|radeon (rx|pro)|arc\(tm\) a|apple m\d/i.test(n)) return 2; return 1;
  },

  /* ================= sky, city, weather =================
     two night panoramas: the wet square around the tower at street level, and — from upstairs — a ray-traced
     city under a photographed skyline (see SparshHQ-assets/scripts) */
  buildSky() {
    // a small copy at once, the full panorama when the line is free
    const tex = (n) => { const t = new THREE.Texture(Look.night()); let sharp = false; t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;      // always seen enlarged: smaller copies would never be used
      const show = (big) => (i) => { if (sharp) return; sharp = big; return Look.show(t, i); };
      Look.photo(`assets/sky/${n}_s.webp?v=1`, n === "plaza", show(false)); Look.photo(`assets/sky/${n}.webp?v=2`, false, show(true)); return t; };
    Game.skies = { street: tex("plaza"), city: tex("skyline") };
    Game.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 64, 40), new THREE.MeshBasicMaterial({ map: Game.skies.street, side: THREE.BackSide, fog: false, depthWrite: false }));
    Game.sky.renderOrder = -10; Game.sky.frustumCulled = false; Game.scene.add(Game.sky);
  },
  skyOf: (F) => Game.skies[F.idx === "P" || F.idx === 0 ? "street" : "city"],
  setSky(F) {
    const street = F.idx === "P" || F.idx === 0, m = Game.sky.material; m.map = Game.skyOf(F);
    m.color.setScalar((street ? 0.62 : 1.15) * (F.mood.sky || 1)); Game.sky.rotation.y = F.skyTurn !== undefined ? F.skyTurn : street ? 0.95 : 0.4; Game.sky.position.y = street ? 0 : 6;
  },

  /* ================= bounced light =================
     photograph the finished room from its middle and light everything with that picture: marble mirrors the real
     lobby, shirts pick up the red of the carpet. Taken twice, so the second shot includes the first one's bounce. */
  async probe(F) {
    const R = Game.renderer, S = Game.scene, U0 = Shine.U.kRef;
    const rt = Game._cube || (Game._cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType })), cc = Game._cubeCam || (Game._cubeCam = new THREE.CubeCamera(0.15, 700, rt));
    const at = F.probeAt || [0, 1.8, 0]; cc.position.set(at[0], at[1], at[2]);
    if (cc.coordinateSystem !== R.coordinateSystem) { cc.coordinateSystem = R.coordinateSystem; cc.updateCoordinateSystem(); } cc.updateMatrixWorld();
    // one face per tick, so nobody feels it; the scene is put back between ticks
    const tick = () => document.hidden ? null : new Promise((r) => setTimeout(r, 24)); let env = null;
    const face = (f) => {
      const hide = [Game.player && Game.player.root, Game.guide && Game.guide.root, F.markers, Game.rain, ...(F.hideInProbe || []), ...F.npcs.map((n) => n.root)].filter((o) => o && o.visible);
      const fog = S.fog, n = fog && fog.near, z = fog && fog.far, ref = U0.value, was = R.getRenderTarget(), auto = R.shadowMap.autoUpdate, amb = S.environment, amt = S.environmentIntensity;
      for (const o of hide) o.visible = false; if (fog) { fog.near = 1e6; fog.far = 2e6; } U0.value = 0; R.shadowMap.autoUpdate = false;      // fog pushed away, not removed: removing it would rebuild every shader
      if (env) { S.environment = env.texture; S.environmentIntensity = (F.mood || {}).gi || 1.15; }
      try { R.setRenderTarget(rt, f); R.render(S, cc.children[f]); }
      finally { R.setRenderTarget(was); R.shadowMap.autoUpdate = auto; U0.value = ref; if (fog) { fog.near = n; fog.far = z; } S.environment = amb; S.environmentIntensity = amt; for (const o of hide) o.visible = true; }
    };
    try {
      for (let k = 0; k < 2; k++) {
        for (let f = 0; f < 6; f++) { if (Game.F !== F) { if (env) env.dispose(); return; } face(f); await tick(); }
        const e = Game.pmrem.fromCubemap(rt.texture); if (env) env.dispose(); env = e; await tick();
      }
      if (F.env) F.env.dispose(); F.env = env; if (Game.F === F) { S.environment = env.texture; Game.gi(F, true); }
    } catch (e) { console.warn("probe:", e); if (env && F.env !== env) env.dispose(); if (Game.F === F) S.environment = Game.studio; }
  },
  /* get a floor's shaders ready off the main thread, for the buffer we draw into — compiled for the screen
     (the default) they'd be a second set that is never used, and the real ones would stall the first frame */
  async warm(F, slice = 5) {
    const R = Game.renderer, here = Game.F === F && Game.player, list = (here ? [F.group, Game.player.root, Game.guide.root] : [F.group]).flatMap(Game.kinds), all = [], programs = R.info.programs;
    const some = (ms) => {      // write shaders until time is up; during play, never more than one object's at a time
      const n = programs.length, t = performance.now(), was = R.getRenderTarget(); R.setRenderTarget(Game.composer.renderTarget1);
      try { while (list.length && performance.now() - t < ms && (slice > 5 || programs.length === n)) { const o = list.shift(); R.compile({ traverseVisible() {}, traverse(f) { f(o); } }, Game.camera, Game.scene); if (o.isMesh && o.castShadow) Game.shade(o); } }
      catch (e) { console.warn("warm:", e); } finally { R.setRenderTarget(was); } return programs.slice(n);
    };
    const built = async (set) => { const t = performance.now(); const gone = () => R.getContext().isContextLost(); while (!gone() && !set.every((p) => p.isReady()) && performance.now() - t < 6000) await new Promise((r) => setTimeout(r, 12)); if (!gone()) for (const p of set) { p.getUniforms(); p.getAttributes(); } };      // asked for now, not at the first draw
    if (slice > 5) { while (list.length) { all.push(...some(slice)); await new Promise((r) => setTimeout(r, 0)); } return built(all); }
    while (list.length) {
      const free = Game._smith; let done; Game._smith = new Promise((r) => (done = r)); await free;
      try { const fresh = await Game.turn(() => some(2.5)); if (fresh.length) await built(fresh); } finally { done(); }
    }      // building one keeps a processor core busy for a fifth of a second. Eight at once is a stutter; one at a time nobody notices
  },
  morphs(o) { const m = o.geometry && o.geometry.morphAttributes, p = m && (m.position || m.normal || m.color); return p ? [p.length, !!m.normal, !!m.color].join(":") : 0; },
  /* one object for each shader there may be: same material on the same sort of object, same shader */
  kinds(root) {
    const seen = new Set(), out = [];
    root.traverse((o) => { if (!o.material || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return; const g = o.geometry ? o.geometry.attributes : {}, k = [[].concat(o.material).map((m) => m.uuid), o.type, o.isInstancedMesh, !!o.instanceColor, o.castShadow, g.color && g.color.itemSize, !!g.tangent, !!g.uv1, Game.morphs(o)].join(); if (!seen.has(k)) { seen.add(k); out.push(o); } }); return out;
  },
  /* backstage: everything that has to be made ready while someone is walking about queues here, one short job after each frame,
     never two at once — except small pieces of pictures (px says how large), of which two fit when frames are on time. turn(job) resolves when the job has had its go */
  _jobs: [], _job: false, _beatAt: 0,
  turn(fn, px = 0) {
    if (!Game._stage) Game._stage = setInterval(() => { if (performance.now() - Game._beatAt > 150) Game.backstage(); }, 40);      // a hidden tab draws no frames: carry on without them
    return new Promise((ok, no) => Game._jobs.push([fn, ok, no, px]));
  },
  backstage(gap = 40) {
    for (let room = gap < 12 ? 2.7e5 : gap < 21 ? 5.5e5 : 0, n = 0; !Game._job && Game._jobs.length && (!n || (Game._jobs[0][3] && Game._jobs[0][3] <= room)); n++) { room -= Game._jobs[0][3] || 1e9; Game.act(...Game._jobs.shift()); }
  },
  act(fn, ok, no) {
    let give = 0; const done = () => { clearTimeout(give); Game._job = false; }; Game._job = true;
    let r; try { r = fn(); } catch (e) { done(); no(e); return; } if (r && r.then) { give = setTimeout(done, 5000); r.then((v) => { done(); ok(v); }, (e) => { done(); no(e); }); } else { done(); ok(r); }      // one that never answers doesn't hold up the rest
  },
  /* shadows are drawn with shaders of their own, which three only makes when it first needs them. This is a double: same settings,
     same program, made in advance. Call with the scene's buffer bound */
  shade(o) {
    const kept = Game._shades || (Game._shades = new Map()), S = Game.scene, fog = S.fog, own = o.material, m = [].concat(own)[0], k = [m.alphaTest > 0, m.map ? m.map.channel : "-", m.alphaMap ? 1 : 0, m.side].join(), kk = [k, o.isSkinnedMesh, o.isInstancedMesh, Game.morphs(o)].join();
    if (kept.has(kk)) return; kept.set(kk, 1);
    if (!kept.has(k)) kept.set(k, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][m.side], map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest }));
    o.material = kept.get(k); S.fog = null; try { Game.renderer.compile({ traverseVisible() {}, traverse(f) { f(o); } }, Game.camera, S); } finally { S.fog = fog; o.material = own; }      // no frame is drawn in between, so nothing else notices the fog lift
  },
  /* something new in the room you're in: shaders ready and pictures handed over first, so it doesn't stall the frame it appears in */
  async greet(root) { await Game.warm({ group: root }); await Game.upload({ group: root }); },
  /* the next room, handed to the graphics card a few pieces per frame while you're still in this one: drawn into a stamp nobody
     sees, by a camera that only sees the pieces whose turn it is */
  async presend(F) {
    await Game.send([Game.skyOf(F)]);      // what's outside its windows, too
    const S = Game.scene, R = Game.renderer, L = 7, cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100), own = Game.composer.renderTarget1, rt = new THREE.WebGLRenderTarget(16, 16, { type: own.texture.type, samples: own.samples }), all = [];      // the same sort of buffer as the real one: graphics drivers finish a shader for the buffer it draws into
     cam.layers.set(L); cam.position.set(0, 2, 0);
    for (const o of S.children) if (o.isLight) o.layers.enable(L);      // the count of lamps is part of every shader
    F.group.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) all.push(o); });
    for (let i = 0, n = 8, stop = false; i < all.length && Game.F !== F && !stop;) await Game.turn(() => {
      if (Game.F === F) return;
      const some = all.slice(i, i + n), cull = some.map((o) => o.frustumCulled), seen = F.group.visible, was = R.getRenderTarget(), M = R.shadowMap, sh = [M.autoUpdate, M.needsUpdate], t0 = performance.now(); i += n;
      for (const o of some) { o.layers.enable(L); o.frustumCulled = false; } F.group.visible = true; M.autoUpdate = M.needsUpdate = false;
      try { R.setRenderTarget(rt); R.render(S, cam); } catch (e) { console.warn("presend:", e); stop = true; }
      finally { R.setRenderTarget(was); [M.autoUpdate, M.needsUpdate] = sh; F.group.visible = seen; some.forEach((o, k) => { o.layers.disable(L); o.frustumCulled = cull[k]; }); }
      const ms = performance.now() - t0; n = Math.max(2, Math.min(60, Math.round(n * (ms > 4 ? 0.6 : ms < 2 ? 1.5 : 1))));
    });
    rt.dispose();
  },
  /* the lens has shaders of its own (glow, grading): start them early too, for the buffers they draw into */
  prime() {
    const R = Game.renderer, quad = new THREE.PlaneGeometry(2, 2), was = R.getRenderTarget(), passes = Game.composer.passes.filter((p) => p.enabled), last = passes[passes.length - 1];
    for (const p of passes) for (const v of Object.values(p).flat()) if (v && v.isShaderMaterial) { R.setRenderTarget(p === last ? null : Game.composer.renderTarget1); try { R.compile(new THREE.Mesh(quad, v), Game.camera); } catch (e) { console.warn("prime:", e); } }
    const P = Game.pmrem; if (P._cubemapMaterial && P._compileMaterial) { R.setRenderTarget(Game.composer.renderTarget1); P._compileMaterial(P._cubemapMaterial); }      // made at the start for the screen; the room probes draw into a buffer
    R.setRenderTarget(was);
  },
  /* one whole frame behind the splash, with nothing left out: everything the first shots need reaches the graphics card now, not mid-shot */
  rehearse(F) {
    const S = Game.scene, all = [], cast = [F.group, Game.player.root, Game.guide.root], seen = cast.map((o) => o.visible); for (const o of cast) o.visible = true; S.traverse((o) => { if (o.frustumCulled) { all.push(o); o.frustumCulled = false; } });
    try { Game.setSky(F); Game.camera.position.set(4.4, 1.6, 11.7); Game.camera.lookAt(0, 3, 0); Shine.render(); Game.composer.render(); } catch (e) { console.warn("rehearsal:", e); }
    for (const o of all) o.frustumCulled = true; cast.forEach((o, i) => { o.visible = seen[i]; });
  },
  /* hand a floor's textures to the graphics card a few at a time instead of all in its first frame (slice: how long to hold the page each time) */
  pics(o) { const out = []; for (const m of o.material ? [].concat(o.material) : []) for (const k in m) { const t = m[k]; if (t && t.isTexture && !t.isRenderTargetTexture && t.image && (t.image.width || t.isDataTexture || t.isCompressedTexture)) out.push(t); } return out; },
  sent(t) { const q = Game.renderer.properties.get(t); return !!q.__webglTexture && q.__version === t.version && !Game._feeding.has(t.source); },
  async upload(F, slice = 5) {
    const seen = new Set(), later = new Set(), R = Game.renderer, walk = (o, prop) => { prop = prop || !!o.userData.prop; for (const t of Game.pics(o)) (prop ? later : seen).add(t); for (const c of o.children) walk(c, prop); }; walk(F.group); for (const t of later) seen.add(t);      // the room itself, then what stands in it
    if (slice > 5) { let t0 = performance.now(); for (const t of seen) { R.initTexture(t); if (performance.now() - t0 > slice) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); } } return; }
    const lane = F.idx !== undefined ? "_hall" : "_cast", free = Game[lane]; let done; Game[lane] = new Promise((r) => (done = r)); await free;      // the next room and the people in it share the line, one of each at a time
    try { await Game.send([...seen]); } finally { done(); }
  },
  async send(list) {
    const R = Game.renderer, todo = list.filter((t) => !Game.sent(t));      // most are there already
    const big = (t) => t.image.width * t.image.height > 3e5, small = todo.filter((t) => !big(t));
    while (small.length) await Game.turn(() => { for (let px = 0; small.length && px < 2e5;) { const t = small.shift(); R.initTexture(t); px += t.image.width * t.image.height || 0; } }, 2.6e5);
    const rest = todo.filter(big), one = async () => { while (rest.length) await Game.feed(rest.shift()); }; await Promise.all([one(), one(), one()]);      // three under way at a time, so a strip is always waiting for the next frame
  },
  /* someone quick can be in a room before all of it is on the graphics card. Whatever is still missing steps in as soon as it is,
     nearest first, instead of everything at once in one long frame */
  async late(F) {
    const half = (o) => { if (o.userData.prop) return; for (const t of Game.pics(o)) if (Game._feeding.has(t.source)) t.needsUpdate = true; o.children.forEach(half); }; half(F.group);      // a wall can't wait: one that's half way goes up whole
    const wait = [], v = new THREE.Vector3(); F.group.traverse((g) => { if (!g.userData.prop) return; const own = []; g.traverse((o) => { if (o.isMesh && o.layers.isEnabled(0) && Game.pics(o).some((t) => !Game.sent(t))) own.push(o); }); if (own.length) wait.push([g, own]); });
    if (!wait.length) return; for (const [, own] of wait) for (const o of own) o.layers.disable(0);
    const p = Game.player, far = ([g]) => { g.getWorldPosition(v); return Math.hypot(v.x - p.x, v.z - p.z); }, show = (own) => { for (const o of own) o.layers.enable(0); };
    await Promise.resolve();      // you're standing at the door by now
    try { for (const w of wait) w.push(far(w)); wait.sort((a, b) => a[2] - b[2]); for (const [g, own] of wait) { if (Game.F === F) { await Game.warm({ group: g }); await Game.send(own.flatMap(Game.pics)); } show(own); } }
    catch (e) { console.warn("late:", e); } finally { for (const [, own] of wait) show(own); }
  },
  _feeding: new Map(), _home: new WeakMap(),
  feed(t) {
    const F = Game._feeding, s = t.source, on = F.get(s), h = Game._home.get(s), join = () => Game.turn(() => Game.renderer.initTexture(t)); if (on) return on.then(join);
    if (h && h.source === s && Game.renderer.properties.get(h).__webglTexture) return join();      // the same picture is there already, under another name
    Game._home.set(s, t); const p = Game.strips(t).finally(() => { if (F.get(s) === p) F.delete(s); }); F.set(s, p); return p;
  },
  /* one large picture, handed to the graphics card in strips, one a frame: a whole one at once is a dropped frame */
  async strips(t) {
    const R = Game.renderer, gl = R.getContext(), i = t.image, w = i.width, h = i.height, bit = typeof ImageBitmap === "function" && i instanceof ImageBitmap, flip = t.flipY && !bit, mips = t.generateMipmaps, n = Math.ceil(h / Math.ceil((w * h) / 2.7e5));
    if (!Look.BITMAPS || !(bit || i instanceof HTMLCanvasElement) || w * h <= 3e5 || !t.version || t.format !== THREE.RGBAFormat || t.type !== THREE.UnsignedByteType) return Game.turn(() => R.initTexture(t));
    try {
      await Game.turn(() => { t.source.dataReady = false; try { R.initTexture(t); } finally { t.source.dataReady = true; } }, 1e5);      // room for it, nothing in it yet
      const cut = (y) => createImageBitmap(i, 0, y, w, Math.min(n, h - y), { imageOrientation: flip ? "flipY" : "none", premultiplyAlpha: "none", colorSpaceConversion: "none" }).then((b) => [y, b]);
      const some = (y) => { const out = []; for (let k = 0; k < 4 && y + k * n < h; k++) out.push(cut(y + k * n)); return Promise.all(out); };      // cut four ahead, so there's always one waiting for a frame
      for (let y = 0, next = some(0); y < h; y += 4 * n) { const now = await next; next = some(y + 4 * n); await Promise.all(now.map(([y, b]) => Game.turn(() => {
        // by hand: three's own copy asks the graphics chip four questions first, and waits for the answers
        const k = b.height, to = R.properties.get(t).__webglTexture; if (!to) { b.close(); t.needsUpdate = true; return; }      // the room was left and its pictures let go
        R.state.bindTexture(gl.TEXTURE_2D, to); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, flip ? h - y - k : y, w, k, gl.RGBA, gl.UNSIGNED_BYTE, b); if (mips && y + k >= h) gl.generateMipmap(gl.TEXTURE_2D); R.state.unbindTexture(); b.close();
      }, w * b.height))); }
    } catch (e) { console.warn("feed:", e); t.needsUpdate = true; }
  },
  /* with real bounce in place the stand-in ambient lights step back */
  gi(F, on) {
    const m = F.mood || {}, h = m.hemi || [0, 0, 1], f = m.fill || [0, 0.5];
    Game.scene.environment = on && F.env ? F.env.texture : Game.scene.environment; Game.scene.environmentIntensity = on ? (m.gi || 1.15) : (m.env === undefined ? 0.55 : m.env);
    Game.hemi.intensity = h[2] * (on ? 0.32 : 1); Game.fill.intensity = f[1] * (on ? 0.45 : 1);
  },
  rest(old, now) {
    const T = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "alphaMap", "clearcoatMap"], each = (g, fn) => g.traverse((o) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of T) if (m[k]) fn(m[k]); });
    const keep = new Set(); each(now.group, (t) => keep.add(t)); if (Game.player) each(Game.player.root, (t) => keep.add(t));
    const street = (F) => F.idx === "P" || F.idx === 0; if (!UI.touch && street(old) && street(now)) { Game._door = old; return; }      // one step apart: both stay ready
    for (const F of new Set([old, Game._door])) if (F && F !== now) each(F.group, (t) => { if (!keep.has(t)) t.dispose(); }); Game._door = null;
  },
  settle(F) {
    if (F.settling) return; F.settling = true;
    Promise.all(F.pending || []).then(() => new Promise((r) => setTimeout(r, 120))).then(() => Game.warm(F)).then(() => Game.upload(F)).then(() => F.lating)      // the light is measured with all the furniture in
      .then(() => { if (Game.F === F) { Game._lightSnap = true; Game.updateLights(0.016); return Game.probe(F); } })
      .catch((e) => console.warn("settle:", e)).then(() => { F.settled = Game.F === F; F.settling = false; });      // left early: finish the job next time
  },

  buildRain() {
    const N = 2400;
    const pos = new Float32Array(N * 6);
    Game.rainSpeed = new Float32Array(N);
    for (let i = 0; i < N; i++) { Game.resetDrop(pos, i, true); Game.rainSpeed[i] = U.rand(13, 20); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    Game.rainGeo = g;
    Game.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa9c8ee, transparent: true, opacity: 0.35, depthWrite: false }));
    Game.rain.frustumCulled = false;
    Game.scene.add(Game.rain);
    Game.rainLevel = 1;
  },

  // rain lives in a tall column centred on the lens: it always starts well above the frame
  // (so there's never a visible "top" to it), and indoors it only falls outside the walls
  rainTop() { const cy = Game.camera ? Game.camera.position.y : 10; return Math.max(26, cy + 24); },
  rainFloor() { return Game.floorIndex === "P" ? -0.2 : -14; },
  resetDrop(pos, i, randomY) {
    const b = Game.F ? Game.F.bounds : { x1: -1, x2: 1, z1: -1, z2: 1 };
    const indoor = Game.F && Game.floorIndex !== "P";
    let x, z, tries = 0;
    const cam = Game.camera ? Game.camera.position : { x: 0, z: 0 };
    do { x = cam.x + U.rand(-34, 34); z = cam.z + U.rand(-34, 34); tries++; }
    while (indoor && tries < 12 && x > b.x1 - 0.5 && x < b.x2 + 0.5 && z > b.z1 - 0.5 && z < b.z2 + 0.5);
    const top = Game.rainTop();
    const y = randomY ? U.rand(Game.rainFloor(), top) : top + U.rand(0, 8);
    pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
    pos[i * 6 + 3] = x - 0.05; pos[i * 6 + 4] = y - 0.55; pos[i * 6 + 5] = z;
  },

  updateEnvironment(dt) {
    // rain
    const want = Game.floorIndex === "P" ? 0.9 : U.clamp(0.4 + Math.sin(Game.time * 0.02) * 0.5, 0, 1);
    Game.rainLevel = U.damp(Game.rainLevel, want, 0.3, dt);
    const pos = Game.rainGeo.attributes.position.array;
    const active = Math.floor(2400 * Game.rainLevel);
    Game.rainGeo.setDrawRange(0, active * 2);
    const floorY = Game.rainFloor();
    for (let i = 0; i < active; i++) {
      const dy = Game.rainSpeed[i] * dt;
      pos[i * 6 + 1] -= dy; pos[i * 6 + 4] -= dy;
      if (pos[i * 6 + 1] < floorY) Game.resetDrop(pos, i, false);
    }
    Game.rainGeo.attributes.position.needsUpdate = true;
    Game.rain.visible = Game.rainLevel > 0.05;
    AudioSys.setRain(Game.rainLevel * (Game.floorIndex === "P" ? 1 : 0.35));
    if (Game.F) for (const rg of Game.F.rainGlass) { rg.material.map.offset.y += dt * 0.08 * Game.rainLevel; rg.visible = Game.rainLevel > 0.15; }
    // thunder
    if (Game.rainLevel > 0.6 && Math.random() < dt * 0.04) {
      Game.flash = 1;
      setTimeout(() => AudioSys.thunder(), 500 + Math.random() * 800);
    }
    Game.flash = Math.max(0, (Game.flash || 0) - dt * 2.5);
    Game.flashLight.intensity = Game.flash * 0.5;
  },

  /* ================= floors ================= */
  makeF(idx) {
    return {
      idx, group: new THREE.Group(), colliders: [], ao: [], interact: [], dynamic: [], npcSpecs: [], npcs: [],
      cut: [], camWalls: [], decor: [], ceilings: [], rainGlass: [], markers: null,
      bounds: { x1: -14, z1: -10, x2: 14, z2: 10 }, spawn: { x: 0, z: 6, ry: Math.PI },
      ceilH: 3.3, wallMat: Kit.M(0x3a3f4a), theme: null, mood: null, elevation: 0, elevator: null,
    };
  },

  build(idx) {
    const F = Game.makeF(idx);
    Game.buildingF = F;
    Floors[typeof idx === "number" ? CONTENT.floors[idx].key : idx](F);
    // people arrive as their models do; nobody holds up the room
    for (const s of F.npcSpecs) {
      s.model = People.resolve(s.model);
      if (People.gltf[s.model]) F.npcs.push(People.npc(F, s));
      else People.when(s.model).then((g) => (Game.F === F || idx === 0 ? Game.upload({ group: g.scene }) : 0)).then(() => F.npcs.push(People.npc(F, s))).catch((e) => console.warn("no-show:", s.model, e));
    }
    Game.bakeAO(F);
    Game.attachDecor(F);
    Game.buildMarkers(F);
    Game.buildNav(F);
    Things.dress(F);
    Game.scene.add(F.group);
    // a floor nobody is on costs nothing: without this every object in the building is worked through on every draw
    F.group.updateMatrixWorld = function (force) { if (this.visible) THREE.Group.prototype.updateMatrixWorld.call(this, force); };
    Game.floorsBuilt[idx] = F;
    return F;
  },

  loadFloor(idx, opts = {}) {
    Game.perf.cap = 0; Game.perf.trial = null;      // a new room is a new measurement
    const left = Game.F; if (left) left.group.visible = false;
    Game.floorIndex = idx;
    const F = Game.floorsBuilt[idx] || Game.build(idx);
    F.group.visible = true;
    Game.F = F;
    Game.applyMood(F.mood || {});
    if (left && left !== F) { Game.rest(left, F); if (Assets.opened) F.lating = Game.late(F); }
    Game.setSky(F); Game.scene.environment = F.env ? F.env.texture : Game.studio; Game.gi(F, !!F.env);
    if (!F.env) Game.settle(F);
    const sp = opts.spawn || F.spawn;
    const p = Game.player;
    p.x = sp.x; p.z = sp.z; p.ry = sp.ry; p.vx = p.vz = 0; p.path = null; p.sitting = null; p.pending = null; if (p.place) p.place(sp.x, sp.z, sp.ry);
    Acts.quit(); gsap.killTweensOf(p); p.y = 0;
    p._lx = p.x; p._lz = p.z; p._lry = p.ry; p.mspeed = 0;
    p.root.position.set(p.x, 0, p.z); p.root.rotation.y = p.ry;
    p.play("idle", 0);
    F.group.add(p.root);
    // the guide waits a step ahead and to the side — in the shot, never between you and the lens
    Game.guide.root.position.set(sp.x + Math.sin(sp.ry + 0.55) * 1.2, 2.0, sp.z + Math.cos(sp.ry + 0.55) * 1.2);
    Game.guide.vel.set(0, 0, 0); Game.guide.hist.length = 0;
    F.group.add(Game.guide.root);
    // frame arrivals from a diagonal (over the shoulder), not dead-behind
    Game.cam.tYaw = sp.ry + (opts.yawOffset !== undefined ? opts.yawOffset : F.yawOffset !== undefined ? F.yawOffset : -0.6);
    Game.cam.tDist = idx === "P" ? 5.6 : 4.9; Game.cam.tPitch = idx === "P" ? 0.14 : 0.2;
    if (idx !== "P") Game.cam.tYaw = Game.bestYaw(Game.pivotFor(p), Game.cam.tYaw, Game.cam.tPitch, Game.cam.tDist);
    Game.snapCamera();
    for (const c of F.cut) { c.k = 1; c.g.scale.y = 1; }
    for (const s of Game.lightPool || []) { if (s.a) s.a.slot = null; s.a = null; }
    for (const a of F.lightAnchors || []) { a.w = 0; a.slot = null; }
    Game._lightSnap = true;
    const pos = Game.rainGeo.attributes.position.array;
    for (let i = 0; i < 2400; i++) Game.resetDrop(pos, i, true);
    AudioSys.setFloor(typeof idx === "number" ? CONTENT.floors[idx].audio : idx);
    if (Game.state !== "cinematic") Game.announce(idx);
  },

  applyMood(m) {
    const d = (v, def) => (v === undefined ? def : v);
    Game.renderer.toneMappingExposure = d(m.exposure, 1.0) * (Game.quality ? 1 : m.phone || 1);      // phones light a room with half the lamps
    const h = m.hemi || [0xdbe6ff, 0x3a2a20, 1.0];
    Game.hemi.color.setHex(h[0]); Game.hemi.groundColor.setHex(h[1]); Game.hemi.intensity = h[2];
    const k = m.key || [0xffe2bf, 2.2, [0.5, 1, 0.35]];
    Game.key.color.setHex(k[0]); Game.key.intensity = k[1]; Game.keyDir = new THREE.Vector3(...k[2]).normalize();
    const f = m.fill || [0x9fb8ff, 0.5];
    Game.fill.color.setHex(f[0]); Game.fill.intensity = f[1];
    Game.scene.environmentIntensity = d(m.env, 0.55);
    const fog = m.fog || [0x0b0e16, 40, 160];
    Game.scene.fog = new THREE.Fog(fog[0], fog[1], fog[2]);
    const b = m.bloom || [0.3, 0.5, 1.0];
    Game.bloom.strength = b[0]; Game.bloom.radius = b[1]; Game.bloom.threshold = b[2];
    const gr = m.grade || {};
    const u = Game.grade.uniforms;
    u.uTint.value.set(...(gr.tint || [1, 1, 1]));
    u.uShadow.value.set(...(gr.shadow || [0.1, 0.05, 0.2]));
    u.uHigh.value.set(...(gr.high || [0.25, 0.15, 0.0]));
    u.uVig.value = d(gr.vig, 0.34); u.uSat.value = d(gr.sat, 1.08); u.uLift.value = d(gr.lift, 0.0);
    Game.gtao.blendIntensity = d(m.ao, 0.9);
  },

  /* what the building says when you arrive somewhere */
  announce(idx) {
    const meta = idx === "P" ? { name: "The Plaza", theme: "outside, in the rain", track: CONTENT.plazaTrack } : CONTENT.floors[idx]; if (!meta) return;
    UI.floorIntro(idx, meta);
    const gl = idx !== 0 || Game.guide.met ? CONTENT.guideLines[idx === "P" ? "plaza" : "f" + idx] : null;
    if (gl && !Game["_guided" + idx]) { Game["_guided" + idx] = true; setTimeout(() => Game.guideSay(gl), 2600); }
  },

  /* ================= baked contact shadows ================= */
  bakeAO(F) {
    const b = F.bounds, PPM = 20;
    const W = Math.ceil((b.x2 - b.x1) * PPM), H = Math.ceil((b.z2 - b.z1) * PPM);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const sheet = document.createElement("canvas"); sheet.width = W; sheet.height = H;
    const c = Look.pen(sheet), out = Look.pen(cv);      // blurred once, all together
    for (const a of F.ao) {
      c.save();
      c.translate((a.x - b.x1) * PPM, (a.z - b.z1) * PPM);
      c.rotate(-(a.ry || 0));
      c.fillStyle = `rgba(255,255,255,${0.5 * (a.k || 1)})`;
      const pad = 0.12 * PPM;
      c.fillRect(-(a.w * PPM) / 2 - pad, -(a.d * PPM) / 2 - pad, a.w * PPM + pad * 2, a.d * PPM + pad * 2);
      c.restore();
    }
    out.fillStyle = "#000"; out.fillRect(0, 0, W, H); out.filter = "blur(9px)"; out.drawImage(sheet, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b.x2 - b.x1, b.z2 - b.z1), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: tex, transparent: true, opacity: F.aoStrength || 0.45, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((b.x1 + b.x2) / 2, 0.022, (b.z1 + b.z2) / 2);
    m.renderOrder = 1;
    F.group.add(m);
  },

  /* decor on walls hides when its wall is lowered */
  attachDecor(F) {
    const wp = new THREE.Vector3();
    for (const d of F.decor) {
      d.getWorldPosition(wp);
      let best = null, bd = 0.45;
      for (const c of F.cut) {
        const dd = Game.segDist(wp.x, wp.z, c.x1, c.z1, c.x2, c.z2);
        if (dd < bd) { bd = dd; best = c; }
      }
      if (best) best.decor.push(d);
    }
  },

  segDist(px, pz, x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const t = U.clamp(((px - x1) * dx + (pz - z1) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
  },

  /* ================= interaction markers ================= */
  buildMarkers(F) {
    const g = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.034, 16, 12);
    const pick = new THREE.SphereGeometry(0.62, 8, 6);
    const pickMat = new THREE.MeshBasicMaterial({ visible: false });
    const ringGeo = new THREE.RingGeometry(0.075, 0.084, 48);
    for (const it of F.interact) {
      const m = new THREE.Group();
      const gem = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe6b8).multiplyScalar(1.5) }));
      m.add(gem);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc861).multiplyScalar(1.5), transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
      m.add(ring);
      const hit = new THREE.Mesh(pick, pickMat);
      hit.userData.interact = it;
      m.add(hit);
      m.position.set(it.x, it.y, it.z);
      m.userData = { it, gem, ring, seed: Math.random() * 6 };
      it.marker = m;
      g.add(m);
    }
    F.markers = g;
    F.group.add(g);
  },

  updateMarkers(dt, t) {
    const F = Game.F; if (!F || !F.markers) return;
    const p = Game.player;
    for (const m of F.markers.children) {
      const { it, gem, ring, seed } = m.userData;
      if (it.dynamicPos) { const q = it.dynamicPos(); it.x = q.x; it.z = q.z; }
      m.position.set(it.x, it.y + Math.sin(t * 2 + seed) * 0.06, it.z);
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      const vis = d < 13 && Game.state === "play";
      m.visible = vis;
      if (!vis) continue;
      const cp = Game.camera.position;
      gem.visible = Math.hypot(cp.x - it.x, cp.y - m.position.y, cp.z - it.z) > 3.4;
      const hot = !Game.player.act && (it === Game.nearInteract || it === Game.hover);
      const s = U.damp(gem.scale.x, hot ? 1.8 : 1, 10, dt);
      gem.scale.setScalar(s);
      gem.rotation.y += dt * (hot ? 3 : 1.2);
      ring.quaternion.copy(Game.camera.quaternion); ring.material.opacity = (hot ? 0.95 : 0.5) * U.clamp((9 - d) / 3, 0, 1); gem.visible = gem.visible && d < 9 && !(p.act && d < 3.4); ring.visible = gem.visible;
      ring.scale.setScalar(hot ? 1.5 + Math.sin(t * 4) * 0.12 : 1 + Math.sin(t * 1.6 + seed) * 0.06);
    }
  },

  /* ================= navigation grid + A* ================= */
  buildNav(F) {
    const b = F.bounds, res = 0.25, R = 0.32;
    const cols = Math.ceil((b.x2 - b.x1) / res), rows = Math.ceil((b.z2 - b.z1) / res);
    const grid = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = b.x1 + (i + 0.5) * res, z = b.z1 + (j + 0.5) * res;
      if (x < b.x1 + R || x > b.x2 - R || z < b.z1 + R || z > b.z2 - R) { grid[j * cols + i] = 1; continue; }
      if (F.ring && Math.hypot(x - F.ring.x, z - F.ring.z) > F.ring.r - R) { grid[j * cols + i] = 1; continue; }
      for (const c of F.colliders) if (x > c.x1 - R && x < c.x2 + R && z > c.z1 - R && z < c.z2 + R) { grid[j * cols + i] = 1; break; }
    }
    F.nav = { grid, cols, rows, res, x1: b.x1, z1: b.z1 };
  },

  navCell(F, x, z) { const n = F.nav; return [Math.floor((x - n.x1) / n.res), Math.floor((z - n.z1) / n.res)]; },
  navFree(F, i, j) { const n = F.nav; return i >= 0 && j >= 0 && i < n.cols && j < n.rows && !n.grid[j * n.cols + i]; },

  findPath(F, sx, sz, tx, tz) {
    const n = F.nav;
    let [si, sj] = Game.navCell(F, sx, sz), [ti, tj] = Game.navCell(F, tx, tz);
    // nudge target to nearest free cell
    if (!Game.navFree(F, ti, tj)) {
      let best = null, bd = 1e9;
      for (let r = 1; r < 10 && !best; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Game.navFree(F, ti + di, tj + dj)) { const dd = di * di + dj * dj; if (dd < bd) { bd = dd; best = [ti + di, tj + dj]; } }
      }
      if (!best) return null;
      [ti, tj] = best;
    }
    if (!Game.navFree(F, si, sj)) {
      for (let r = 1; r < 4; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Game.navFree(F, si + di, sj + dj)) { si += di; sj += dj; r = 9; dj = 99; break; }
    }
    const N = n.cols * n.rows, start = sj * n.cols + si, goal = tj * n.cols + ti;
    const gS = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = []; // [f, idx]
    const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const h = (i) => { const x = i % n.cols, y = (i / n.cols) | 0, dx = Math.abs(x - ti), dy = Math.abs(y - tj); return dx + dy + (1.414 - 2) * Math.min(dx, dy); };
    gS[start] = 0; push(h(start), start);
    let iter = 0;
    while (heap.length && iter++ < 60000) {
      const [, cur] = pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % n.cols, cy = (cur / n.cols) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (!Game.navFree(F, nx, ny)) continue;
        if (dx && dy && (!Game.navFree(F, cx + dx, cy) || !Game.navFree(F, cx, cy + dy))) continue;
        const ni = ny * n.cols + nx, ng = gS[cur] + (dx && dy ? 1.414 : 1);
        if (ng < gS[ni]) { gS[ni] = ng; from[ni] = cur; push(ng + h(ni), ni); }
      }
    }
    if (from[goal] === -1 && goal !== start) return null;
    const cells = [];
    for (let c = goal; c !== -1 && c !== start; c = from[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map((c) => ({ x: n.x1 + ((c % n.cols) + 0.5) * n.res, z: n.z1 + (((c / n.cols) | 0) + 0.5) * n.res }));
    // string-pull smoothing
    const out = []; let anchor = { x: sx, z: sz }, i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !Game.los(F, anchor, pts[j])) j--;
      out.push(pts[j]); anchor = pts[j]; i = j + 1;
    }
    return out;
  },

  los(F, a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(d / 0.12);
    for (let s = 1; s <= steps; s++) {
      const x = a.x + (b.x - a.x) * s / steps, z = a.z + (b.z - a.z) * s / steps;
      const [i, j] = Game.navCell(F, x, z);
      if (!Game.navFree(F, i, j)) return false;
    }
    return true;
  },

  /* ================= player & guide ================= */
  createActors() {
    const P = People.make("visitor", { x: 0, z: 6, stride: true });
    Object.assign(P, { x: 0, z: 6, ry: Math.PI, vx: 0, vz: 0, path: null, sitting: null, held: 0, onStep: () => { if (Game.state === "play" || Game.state === "cinematic") AudioSys.sfx("step"); } });
    Game.player = P;

    Guide.create();
  },

  guideSay(text) { Guide.say(text); },

  updatePlayer(dt) {
    const p = Game.player;
    Game.movePlayer(dt);
    // where the eyes go: the exhibit you're at, else whoever is talking nearby, else where you're headed
    const cur = typeof Guide !== "undefined" ? Guide.cur : null;
    Acts.update(dt);
    if (p.lookOverride) p.lookTarget = p.lookOverride;
    else if (p.act && p.act.look !== undefined) p.lookTarget = p.act.look;
    else if (cur) { const f = cur.focus || cur; p.lookTarget = { x: f.x, y: f.y === undefined ? 1.4 : f.y, z: f.z }; }
    else {
      let tgt = null, bd = 3.4;
      for (const n of (Game.F ? Game.F.npcs : [])) {
        if (n.bubbleT <= 0) continue;
        const d = Math.hypot(n.root.position.x - p.x, n.root.position.z - p.z);
        if (d < bd) { bd = d; tgt = { x: n.root.position.x, y: 1.5, z: n.root.position.z }; }
      }
      p.lookTarget = tgt;
    }
    if (Game.state === "play" && !p.act) {
      const g = p.gaze || (p.gaze = { yaw: 0, pitch: 0 }), moving = p.spd > 0.3, view = U.wrap(Game.cam.yaw - p.ry);
      const to = moving ? U.clamp((p.heading || 0) * 0.8, -0.8, 0.8) : Math.abs(view) < 1.7 ? U.clamp(view * 0.55, -0.6, 0.6) : 0;      // standing: a glance the way you're looking
      g.yaw = U.damp(g.yaw, to, 5, dt);
    } else p.gaze = null;
    p.animate(dt);
    p.tickBubble(dt);
  },

  /* what your hands on the controls ask for → what the body does */
  movePlayer(dt) {
    const p = Game.player, S = p.stride, F = Game.F;
    if (Game.state !== "play" && !p.act) {      // a scene is moving you: the legs follow whatever speed you're really going
      if (S.on) { S.rest(0.2); S.on = false; } p.spd = p.acc = p.tv = p.heading = 0; return;
    }
    if (!S.on) { S.on = true; S.mode = "rest"; S.clip = null; p.join(0.2); p.spd = p.acc = p.tv = 0; }
    let ix = 0, iz = 0, turn = 0;
    if (!UI.isTyping()) {
      if (Game.keys.has("w") || Game.keys.has("ArrowUp")) iz += 1;
      if (Game.keys.has("s") || Game.keys.has("ArrowDown")) iz -= 1;
      if (Game.keys.has("a")) ix -= 1;
      if (Game.keys.has("d")) ix += 1;
      if (Game.keys.has("ArrowLeft") || Game.keys.has("q")) turn += 1;
      if (Game.keys.has("ArrowRight") || Game.keys.has("e_turn")) turn -= 1;
    }
    ix += Game.touch.dx; iz -= Game.touch.dy;
    if (turn) {
      Game.cam.tYaw += turn * dt * 1.9; Game.cam.manualT = Game.time;
      if (typeof Tutorial !== "undefined" && Tutorial.active) { Tutorial.lookAcc += dt * 2; if (Tutorial.lookAcc > 0.8) Tutorial.notify("look"); }
    }
    const manual = Math.hypot(ix, iz) > 0.05;
    // hands full? moving off puts things down first
    if (p.act) {
      if (manual) Acts.leave(); else if (p.path && !p.act.walking) { Acts.defer(); Acts.leave(); }
      Acts.tick(dt);
      if (p.act && !p.act.walking) { const [mx, mz] = S.step(dt, false, p.ry, 0, {}); p.x += mx; p.z += mz; p.vx = p.vz = p.heading = 0; p.root.position.set(p.x, p.y || 0, p.z); p.root.rotation.set(0, p.ry, 0); return; }
    }
    let dx = 0, dz = 0, left, land = null, tiny = false;
    if (manual && !p.act) {
      p.path = null; p.pending = null;
      const y = Game.cam.yaw, fx = Math.sin(y), fz = Math.cos(y), rx = -Math.cos(y), rz = Math.sin(y);
      const m = Math.max(1, Math.hypot(ix, iz));
      dx = (fx * iz + rx * ix) / m; dz = (fz * iz + rz * ix) / m;      // shorter than 1 on a half-pushed thumbstick
      if (typeof Tutorial !== "undefined" && Tutorial.active) { Tutorial.moveAcc += dt * 3; if (Tutorial.moveAcc > 2.5) Tutorial.notify("move"); }
    } else if (p.path && p.path.length) {
      // corner-cutting path follow: aim past intermediate waypoints, plan the stop into the last one
      while (p.path.length > 1 && Math.hypot(p.path[0].x - p.x, p.path[0].z - p.z) < 0.45) p.path.shift();      // round a corner without breaking step
      const last = p.path.length === 1, wp = p.path[0];
      const ddx = wp.x - p.x, ddz = wp.z - p.z, d = Math.hypot(ddx, ddz); tiny = p.pathLen < 1.15;
      if (d < (last ? (tiny ? 0.05 : 0.09) : 0.45) || last && S.mode === "rest" && p.moved && d < 0.35) { p.path.shift(); if (!p.path.length) { p.path = null; Game.arrive(); } }
      else {
        dx = ddx / d; dz = ddz / d;
        if (last) { left = d; land = wp; }
        // give up gracefully if something (an NPC, a chair) pins us in place
        p.stuckT = (p.stuckT || 0) + dt;
        if (p.stuckT > 0.9) { if (Math.hypot(p.x - (p.stuckX || 0), p.z - (p.stuckZ || 0)) < 0.1) { p.path = null; Game.arrive(); } p.stuckT = 0; p.stuckX = p.x; p.stuckZ = p.z; }
      }
    } else if (p.pending) Game.arrive();
    // stroll for a short hop, jog for a long one, sprint on Shift: speeds the captured gaits were made for
    p.held = manual ? p.held + dt : 0;
    const onPath = !!(p.path && p.path.length), hk = U.clamp((p.held - 0.5) / 1.1, 0, 1);
    let sp = Game.keys.has("Shift") ? 5.3 : onPath ? (p.pathLen > 18 ? 4.6 : p.pathLen > 6 ? 3.2 : 1.5) : U.lerp(1.6, 3.3, hk * hk * (3 - 2 * hk));
    if (onPath && tiny) sp = Math.min(sp, Math.max(0.3, Math.sqrt(1.7 * (left === undefined ? 1 : left)), 0));
    if (onPath && p.pathLen > 6 && left !== undefined && left < 3.2) sp = Math.min(sp, 1.6 + Math.max(0, left - 1.6) * 0.9);      // slow to a walk before you arrive
    // something solid straight ahead? ease off before it, rather than into it
    if ((dx || dz) && (manual || !onPath)) { const m = Math.hypot(dx, dz), room = Game.roomAhead(p, dx / m, dz / m, 1.5); if (room < 1.5) sp = Math.min(sp, Math.max(room < 0.04 ? 0 : 0.35, Math.sqrt(5.5 * room))); }
    const mag = Math.min(1, Math.hypot(dx, dz)), want = mag > 0 && !(manual && sp < 0.02), aim = want ? Math.atan2(dx, dz) : p.ry;
    p.heading = want ? U.wrap(aim - p.ry) : 0;
    const [sx, sz] = S.step(dt, want, aim, Math.max(sp * mag, want ? 0.5 : 0), { path: onPath, left, land, tiny, fresh: manual });
    p.moved = want ? p.moved || p.spd > 0.4 : onPath && p.moved;
    p.vx = dt > 0 ? sx / dt : 0; p.vz = dt > 0 ? sz / dt : 0;
    const R = 0.3, ox = p.x, oz = p.z;
    let x = p.x + sx, z = p.z + sz;
    if (S.mode !== "script" && !p.noclip) {
      const fx = x, fz = z;
      // circle-vs-box resolution: slides along walls and rolls around corners instead of snagging
      for (let it = 0; it < 3; it++) {
        for (const c of F.colliders) {
          if (x < c.x1 - R || x > c.x2 + R || z < c.z1 - R || z > c.z2 + R) continue;
          const qx = U.clamp(x, c.x1, c.x2), qz = U.clamp(z, c.z1, c.z2);
          const ex = x - qx, ez = z - qz, d2 = ex * ex + ez * ez;
          if (d2 >= R * R) continue;
          if (d2 < 1e-9) {
            const l = x - c.x1, r = c.x2 - x, b = z - c.z1, t = c.z2 - z, mn = Math.min(l, r, b, t);
            if (mn === l) x = c.x1 - R; else if (mn === r) x = c.x2 + R; else if (mn === b) z = c.z1 - R; else z = c.z2 + R;
          } else { const d = Math.sqrt(d2); x = qx + ex / d * R; z = qz + ez / d * R; }
        }
      }
      x = U.clamp(x, F.bounds.x1 + R, F.bounds.x2 - R); z = U.clamp(z, F.bounds.z1 + R, F.bounds.z2 - R);
      if (F.ring) {   // round rooms keep you inside the circle
        const rx = x - F.ring.x, rz = z - F.ring.z, rd = Math.hypot(rx, rz), rm = F.ring.r - R;
        if (rd > rm) { x = F.ring.x + rx / rd * rm; z = F.ring.z + rz / rd * rm; }
      }
      // stepping back from a desk or a sofa you were tucked in against: ease out of it rather than pop
      if (p.soft) { const l = Math.hypot(x - fx, z - fz), m = 1.9 * dt; if (l > m) { x = fx + (x - fx) / l * m; z = fz + (z - fz) / l * m; } else p.soft = false; }
      // what actually happened becomes the speed (no marching on the spot against a wall)
      const real = Math.hypot(x - ox, z - oz), asked = Math.hypot(sx, sz); if (asked > 0.002 && real < asked * 0.93) S.blocked(real, asked, dt); else S.jam = 0;
    }
    p.x = x; p.z = z;
    if (p.spd > 0.25) {
      if (p.layer && !p.layerOnce && p.layerName !== "sit" && !p.carry) p.play("walk");
      // the camera drifts gently in behind you — only when you're heading away from it,
      // never while you steer it, never when strafing (that's what made walks spiral)
      if (!Game.cam.drag && Game.touch.lookId < 0 && Game.time - Game.cam.manualT > 1.6 && (!manual || iz > 0.3)) {
        const d = U.wrap(p.ry - Game.cam.tYaw);
        if (Math.abs(d) < 1.3) Game.cam.tYaw += d * Math.min(1, dt * (manual ? 1.1 : 0.9) * Math.min(1, p.spd / 3) * Math.min(1, (Game.time - Game.cam.manualT - 1.6) / 1.5));
      }
      if (Game.cam.mode === "shot" && !p.act) Game.release();
    }
    p.root.position.set(p.x, p.y || 0, p.z);
    p.root.rotation.set(0, p.ry, 0);
  },

  /* metres of free floor in a direction before something you'd walk square into (a glancing wall you slide along doesn't count) */
  roomAhead(p, dx, dz, far) {
    const F = Game.F, R = 0.3; let best = far;
    for (const c of F.colliders) {
      const x1 = c.x1 - R, x2 = c.x2 + R, z1 = c.z1 - R, z2 = c.z2 + R;
      const tx1 = dx ? (x1 - p.x) / dx : (p.x > x1 && p.x < x2 ? -9 : 99), tx2 = dx ? (x2 - p.x) / dx : (p.x > x1 && p.x < x2 ? 99 : -9), tz1 = dz ? (z1 - p.z) / dz : (p.z > z1 && p.z < z2 ? -9 : 99), tz2 = dz ? (z2 - p.z) / dz : (p.z > z1 && p.z < z2 ? 99 : -9);
      const ex = Math.min(tx1, tx2), ez = Math.min(tz1, tz2), t = Math.max(ex, ez), u = Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2));
      if (t > u || u < 0 || t >= best || t < -0.05) continue;
      if (Math.abs(ex > ez ? dx : dz) > 0.75) best = Math.max(0, t);
    }
    const b = F.bounds, bx = dx > 0.75 ? (b.x2 - R - p.x) / dx : dx < -0.75 ? (b.x1 + R - p.x) / dx : far, bz = dz > 0.75 ? (b.z2 - R - p.z) / dz : dz < -0.75 ? (b.z1 + R - p.z) / dz : far;
    return Math.max(0, Math.min(best, bx, bz));
  },

  walkTo(x, z, pending) {
    const F = Game.F, p = Game.player;
    gsap.killTweensOf(p, "ry");
    const path = Game.findPath(F, p.x, p.z, x, z);
    if (!path) { p.pending = pending && Math.hypot(p.x - pending.x, p.z - pending.z) < pending.r ? pending : null; if (p.pending) Game.arrive(); return; }
    p.path = path; p.pending = pending || null; p.stuckT = 0; p.stuckX = p.x; p.stuckZ = p.z;
    p.pathLen = path.reduce((acc, w, i) => acc + (i ? Math.hypot(w.x - path[i - 1].x, w.z - path[i - 1].z) : Math.hypot(w.x - p.x, w.z - p.z)), 0);
    Game.showClick(x, z);
  },

  arrive() {
    const p = Game.player, it = p.pending;
    p.pending = null;
    if (!it) return;
    if (Math.hypot(p.x - it.x, p.z - it.z) <= it.r + 0.4) Game.useInteract(it);
  },

  /* using something: your body does it (acts.js), and the thing answers */
  useInteract(it) {
    if (typeof Tutorial !== "undefined") Tutorial.notify("interact");
    Acts.start(it, it.act && Acts.DO[it.act] ? it.act : "touch");
  },

  updateGuide(dt, t) {
    Look.tick(t);
    Guide.update(dt, t);
  },

  /* what follows the lens around: cutaways, ghosts, lamps, and the sun's shadow box */
  updateView(dt) {
    Game.updateCutaway(dt);
    Game.updateOccluders(dt);
    Game.updateLights(dt);
    // shadow frustum follows the action, snapped to texels to avoid shimmer
    const tx = Game.player.x, tz = Game.player.z;
    const texel = 30 / Game.key.shadow.mapSize.x;
    const sx = Math.round(tx / texel) * texel, sz = Math.round(tz / texel) * texel;
    const kd = Game.keyDir || new THREE.Vector3(0.5, 1, 0.35);
    Game.key.target.position.set(sx, 0, sz);
    Game.key.position.set(sx + kd.x * 30, kd.y * 30, sz + kd.z * 30);
    Game.fill.target.position.set(sx, 0, sz);
    Game.fill.position.set(sx - kd.x * 20, 14, sz - kd.z * 20);
  },

  /* light pool: the 8 fixtures nearest to what you're looking at get real lights; the rest fade out
     (their bulbs and lampshades still glow — that's emissive + bloom, not a light) */
  updateLights(dt) {
    const F = Game.F, pool = Game.lightPool && Game.lightPool.filter((s) => s.l.visible);
    if (!F || !pool) return;
    const A = F.lightAnchors || [];
    const cam = Game.camera.position, tg = Game.cam.mode !== "cine" ? Game.cam.target : (Game.rig ? Game.rig.look : Game.cam.target);
    // rank by where you stand, not where you look: turning the camera must not re-light the room
    const pl = Game.player, own = Game.cam.mode !== "cine" && pl, fx = own ? pl.x : tg.x + (tg.x - cam.x) * 0.25, fz = own ? pl.z : tg.z + (tg.z - cam.z) * 0.25;
    const far = (a) => Math.hypot(a.position.x - fx, a.position.z - fz) / Math.max(4, a.distance);
    const ranked = A.slice().sort((p, q) => far(p) - far(q)), cut = ranked[pool.length] ? far(ranked[pool.length]) : 0;
    const want = new Set(ranked.slice(0, pool.length));
    // a lamp has already faded to nothing by the time it hands its light to the next one
    const due = (a) => { if (!want.has(a)) return 0; if (!cut) return 1; const k = U.clamp((cut + 0.01 - far(a)) / (cut * 0.3 + 0.01), 0, 1); return k * k * (3 - 2 * k); };
    const snap = Game._lightSnap; Game._lightSnap = false;
    for (const a of A) a.w = snap ? due(a) : U.damp(a.w, a.slot || pool.some((s) => !s.a) ? due(a) : 0, 2.6, dt);
    for (const s of pool) if (s.a && (s.a.w < 0.02 && !want.has(s.a))) { s.a.slot = null; s.a = null; }
    for (const a of ranked.slice(0, pool.length)) {
      if (a.slot) continue;
      const free = pool.find((s) => !s.a);
      if (free) { free.a = a; a.slot = free; }
    }
    for (const s of pool) {
      const l = s.l, a = s.a;
      if (!a) { l.intensity = 0; continue; }
      l.position.copy(a.position); l.color.copy(a.color); l.distance = a.distance; l.decay = a.decay;
      l.intensity = a.intensity * a.w;
    }
  },

  /* furniture and props that get between the lens and the visitor fade to a ghost (walls never do —
     the spring arm keeps them out of the way) */
  updateOccluders(dt) {
    const F = Game.F; if (!F) return;
    const occ = Game.occ || (Game.occ = new Map());
    const now = Game.time;
    if (Game.cam.mode !== "cine" && now - (Game._occT || 0) > 0.07) {
      Game._occT = now;
      const want = new Set();
      const cam = Game.camera.position, p = Game.player;
      const ray = Game._occRay || (Game._occRay = new THREE.Raycaster());
      for (const hy of [0.7, 1.5]) {
        const to = new THREE.Vector3(p.x, hy, p.z), dir = to.clone().sub(cam), len = dir.length();
        ray.set(cam, dir.normalize()); ray.far = Math.max(0.1, len - 0.45); ray.camera = Game.camera;
        for (const h of ray.intersectObject(F.group, true)) {
          const o = h.object;
          if (!o.isMesh || o.isInstancedMesh || !o.visible || Game.isActor(o)) continue;
          const g = Game.occGroup(o);
          if (g) want.add(g);
        }
      }
      // hanging lamps: a ray slips between the arms of a chandelier, so ask how close it is to the line of sight
      const veil = new Set(), hx = p.x - cam.x, hy = 1.45 - cam.y, hz = p.z - cam.z, hh = hx * hx + hy * hy + hz * hz || 1;
      for (const h of F.hang || []) {
        if (!h.g.children.length) continue;      // still on its way
        const ax = h.x - cam.x, ay = h.y - cam.y, az = h.z - cam.z, t = U.clamp((ax * hx + ay * hy + az * hz) / hh, 0, 1);
        const more = h.on ? 0.7 : 0;      // once out of the way it stays out until you're well clear
        h.on = Math.hypot(ax - hx * t, ay - hy * t, az - hz * t) < h.r + 0.55 + more || Math.hypot(ax, ay, az) < h.r + 1.7 + more; if (h.on) { want.add(h.g); veil.add(h.g); }
      }
      for (const g of want) if (!occ.has(g)) occ.set(g, { k: 1, mats: null });
      for (const [g, st] of occ) st.want = veil.has(g) ? 0.05 : want.has(g) ? 0.22 : 1;
    }
    for (const [g, st] of occ) {
      st.k = U.damp(st.k, st.want === undefined ? 1 : st.want, 10, dt);
      if (st.k < 0.985 && !st.mats) {
        st.mats = [];
        g.traverse((m) => {
          if (!m.isMesh || !m.material) return;
          const orig = m.material, list = Array.isArray(orig) ? orig : [orig];
          const faded = list.map((mt) => {
            const c = mt.clone(); c.transparent = true; c.depthWrite = false; c.userData.baseOpacity = mt.opacity;
            if (mt.onBeforeCompile) { c.onBeforeCompile = mt.onBeforeCompile; c.customProgramCacheKey = mt.customProgramCacheKey; }
            return c;
          });
          st.mats.push({ m, orig, faded: Array.isArray(orig) ? faded : faded[0], list: faded });
          m.material = Array.isArray(orig) ? faded : faded[0];
        });
      }
      if (st.mats) for (const e of st.mats) for (const mt of e.list) mt.opacity = mt.userData.baseOpacity * st.k;
      if (st.k > 0.985 && st.mats && st.want === 1) {
        for (const e of st.mats) { e.m.material = e.orig; for (const mt of e.list) mt.dispose(); }
        st.mats = null; occ.delete(g);
      }
    }
  },
  /* the thing to fade when `o` blocks the view: its prop group, if that's a modest-sized prop */
  occGroup(o) {
    const F = Game.F;
    let n = o;
    while (n.parent && n.parent !== F.group) n = n.parent;
    if (!n.parent) return null;
    for (const c of F.cut) if (c.g === n && c.solid) return null;      // walls, glass, elevator: never
    if (n.userData.noFade) return null;
    if (!n.userData.occSize) {
      const b = new THREE.Box3().setFromObject(n), sz = b.getSize(new THREE.Vector3());
      n.userData.occSize = Math.max(sz.x, sz.z); n.userData.occTop = b.max.y;
    }
    if (n.userData.occSize > 7 || n.userData.occTop < 0.9) {
      // big container (or something low you can see over): fade just the mesh, unless it's floor-level
      if (o.geometry && !o.geometry.boundingBox) o.geometry.computeBoundingBox();
      return n.userData.occTop < 0.9 ? null : o;
    }
    return n;
  },

  updateCutaway(dt) {
    const F = Game.F; if (!F) return;
    const cam = Game.camera.position, p = Game.player;
    const side = (c, x, z) => Math.sign((c.x2 - c.x1) * (z - c.z1) - (c.z2 - c.z1) * (x - c.x1));
    for (const c of F.cut) {
      if (c.solid) { if (c.k !== 1) { c.k = 1; c.g.scale.y = 1; for (const d of c.decor) d.visible = true; } continue; }
      // dollhouse rule: a wall drops when the camera and the visitor are on opposite sides of it
      // and it's close enough to matter
      let block = false;
      const sc = side(c, cam.x, cam.z), sp = side(c, p.x, p.z);
      if (sc !== 0 && sp !== 0 && sc !== sp) {
        const d = Game.segDist(p.x, p.z, c.x1, c.z1, c.x2, c.z2);
        if (d < 10) {
          // only if the wall actually sits in front of the camera's view cone
          const mx = U.clamp(p.x, Math.min(c.x1, c.x2), Math.max(c.x1, c.x2)), mz = U.clamp(p.z, Math.min(c.z1, c.z2), Math.max(c.z1, c.z2));
          const vx = p.x - cam.x, vz = p.z - cam.z, wx = mx - cam.x, wz = mz - cam.z;
          const cos = (vx * wx + vz * wz) / (Math.hypot(vx, vz) * Math.hypot(wx, wz) || 1);
          if (cos > 0.2) block = true;
        }
      }
      const target = block ? 0.12 : 1;
      c.k = U.damp(c.k, target, 8, dt);
      c.g.scale.y = c.k;
      const show = c.k > 0.8;
      for (const d of c.decor) d.visible = show;
    }
  },

  initInput() {
    window.addEventListener("keydown", (e) => {
      if (UI.isTyping()) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      Game.keys.add(k);
      if (Game.state !== "play") return;
      if (k === "e" || k === "Enter") Game.tryInteract();
      if (k === "v") { const P = Game.floorIndex === "P", close = Game.cam.tDist > 3.6; Game.cam.tDist = close ? 2.9 : P ? 5.6 : 4.9; Game.cam.tPitch = close ? 0.32 : P ? 0.36 : 0.6; Game.cam.manualT = Game.time; }
      if (k === "m") UI.muteToggle();
      if (k === "f") UI.openElevator();
      if (k === "c") { if (Game.floorIndex === 0) ChatBot.toggle(); else Game.guideSay("NOVA's at the front desk on Floor 0 — or press F for the elevator."); }
      if (k === "Escape") { UI.closeAll(); if (Game.player && Game.player.act) Acts.leave(); Game.release(); }
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => Game.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    window.addEventListener("blur", () => Game.keys.clear());

    const cv = Game.canvas;
    Game.ray = new THREE.Raycaster();
    Game.mouse = new THREE.Vector2();
    cv.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      Game.cam.drag = true; Game.cam.dragD = 0; Game.cam.spin = 0; Game.cam.lx = e.clientX; Game.cam.ly = e.clientY;
    });
    window.addEventListener("pointerup", (e) => {
      if (e.pointerType === "touch") return;
      const wasDrag = Game.cam.dragD > 6;
      Game.cam.drag = false;
      if (!wasDrag && e.target === cv && Game.state === "play") Game.click(e.clientX, e.clientY);
    });
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      if (Game.cam.drag) {
        const dx = e.clientX - Game.cam.lx, dy = e.clientY - Game.cam.ly;
        Game.cam.lx = e.clientX; Game.cam.ly = e.clientY;
        Game.cam.dragD += Math.abs(dx) + Math.abs(dy);
        if (Game.cam.dragD > 6) {
          Game.cam.tYaw -= dx * 0.0055; Game.swing(-dx * 0.0055);
          Game.cam.tPitch = U.clamp(Game.cam.tPitch + dy * 0.004, 0.08, 1.2);
          Game.cam.manualT = Game.time;
          if (Game.cam.mode === "shot") Game.release();
          if (typeof Tutorial !== "undefined" && Tutorial.active) { Tutorial.lookAcc += Math.abs(dx) * 0.006; if (Tutorial.lookAcc > 0.8) Tutorial.notify("look"); }
        }
      } else if (e.target === cv) Game.hoverAt(e.clientX, e.clientY);
    });
    cv.addEventListener("wheel", (e) => {
      Game.cam.tDist = U.clamp(Game.cam.tDist * (1 + e.deltaY * 0.0012), 2.2, Game.floorIndex === "P" ? 16 : 11);
      Game.cam.manualT = Game.time;
    }, { passive: true });

    // touch: the left half is a thumbstick that appears where your thumb lands, the right half
    // looks around, two fingers on the right pinch to zoom, and a quick tap anywhere is a click
    const T = Game.touch, joy = document.getElementById("joy"), knob = joy && joy.querySelector("i");
    T.pinchId = -1;
    const showJoy = (x, y) => { if (!joy) return; joy.style.left = x + "px"; joy.style.top = y + "px"; knob.style.transform = "translate(-50%, -50%)"; joy.classList.remove("hidden"); };
    const tap = (t, moved, t0) => { if (moved < 10 && performance.now() - t0 < 320 && Game.state === "play") Game.click(t.clientX, t.clientY); };
    cv.addEventListener("touchstart", (e) => {
      for (const t of e.changedTouches) {
        const nearLook = T.lookId >= 0 && T.pinchId < 0 && Math.hypot(t.clientX - T.lx, t.clientY - T.ly) < 220;
        if (!nearLook && t.clientX < window.innerWidth * 0.5 && T.moveId < 0 && Game.state === "play") {
          T.moveId = t.identifier; T.ox = t.clientX; T.oy = t.clientY; T.mmoved = 0; T.mt0 = performance.now(); T.dx = T.dy = 0;
          showJoy(t.clientX, t.clientY);
        } else if (T.lookId < 0) {
          T.lookId = t.identifier; T.lx = t.clientX; T.ly = t.clientY; T.moved = 0; T.lt0 = performance.now();
        } else if (T.pinchId < 0) {
          T.pinchId = t.identifier; T.px = t.clientX; T.py = t.clientY; T.moved = 99;
          T.pd = Math.hypot(T.px - T.lx, T.py - T.ly);
          if (Game.cam.mode === "shot") Game.release();
        }
      }
    }, { passive: true });
    cv.addEventListener("touchmove", (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === T.moveId) {
          const ddx = t.clientX - T.ox, ddy = t.clientY - T.oy, r = Math.hypot(ddx, ddy), R = 46;
          T.mmoved = Math.max(T.mmoved, r);
          // a small dead zone, then full speed at the ring's edge
          const k = r < 6 ? 0 : Math.min(1, (r - 6) / (R - 6)) / Math.max(r, 1e-3);
          T.dx = ddx * k; T.dy = ddy * k;
          if (knob) { const c = Math.min(r, R) / Math.max(r, 1e-3); knob.style.transform = `translate(calc(-50% + ${ddx * c}px), calc(-50% + ${ddy * c}px))`; }
        } else if (t.identifier === T.lookId || t.identifier === T.pinchId) {
          let dx, dy;
          if (t.identifier === T.lookId) { dx = t.clientX - T.lx; dy = t.clientY - T.ly; T.lx = t.clientX; T.ly = t.clientY; }
          else { T.px = t.clientX; T.py = t.clientY; }
          if (T.pinchId >= 0) {
            const d = Math.hypot(T.px - T.lx, T.py - T.ly);
            if (T.pd > 10 && d > 10) {
              Game.cam.tDist = U.clamp(Game.cam.tDist * (T.pd / d), 2.2, Game.floorIndex === "P" ? 16 : 11);
              Game.cam.manualT = Game.time;
              if (typeof Tutorial !== "undefined" && Tutorial.active) { Tutorial.lookAcc += 0.05; if (Tutorial.lookAcc > 0.8) Tutorial.notify("look"); }
            }
            T.pd = d;
          } else if (dx !== undefined) {
            T.moved += Math.abs(dx) + Math.abs(dy);
            if (T.moved > 10 && Game.cam.mode === "shot") Game.release();
            Game.cam.tYaw -= dx * 0.006; Game.swing(-dx * 0.006);
            Game.cam.tPitch = U.clamp(Game.cam.tPitch + dy * 0.004, 0.08, 1.2);
            Game.cam.manualT = Game.time;
            if (typeof Tutorial !== "undefined" && Tutorial.active) { Tutorial.lookAcc += (Math.abs(dx) + Math.abs(dy)) * 0.004; if (Tutorial.lookAcc > 0.8) Tutorial.notify("look"); }
          }
        }
      }
    }, { passive: true });
    const end = (e, cancelled) => {
      for (const t of e.changedTouches) {
        if (t.identifier === T.moveId) {
          T.moveId = -1; T.dx = T.dy = 0; if (joy) joy.classList.add("hidden");
          if (!cancelled) tap(t, T.mmoved, T.mt0);
        }
        if (t.identifier === T.pinchId) T.pinchId = -1;
        if (t.identifier === T.lookId) {
          T.lookId = -1;
          if (T.pinchId >= 0) {          // the other finger carries on as the look finger
            T.lookId = T.pinchId; T.lx = T.px; T.ly = T.py; T.pinchId = -1; T.moved = 99;
          } else if (!cancelled) tap(t, T.moved, T.lt0);
        }
      }
    };
    cv.addEventListener("touchend", (e) => end(e, false), { passive: true });
    cv.addEventListener("touchcancel", (e) => end(e, true), { passive: true });
  },

  pickAt(cx, cy) {
    Game.mouse.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    Game.ray.setFromCamera(Game.mouse, Game.camera);
    const F = Game.F;
    if (F && F.markers) {
      const hits = Game.ray.intersectObjects(F.markers.children.filter((m) => m.visible), true);
      for (const h of hits) if (h.object.userData.interact) return { it: h.object.userData.interact };
    }
    // touch the thing itself: whatever solid object is under the cursor, if it sits next to
    // something interactive, that's what you meant
    if (F) {
      const hits = Game.ray.intersectObject(F.group, true);
      for (const h of hits) {
        const o = h.object, m = o.material;
        if (!o.visible || o.isSprite || o.isPoints || o.isLine || o.userData.interact) continue;
        // glass, frosting bands and other see-through layers don't count as "the thing you clicked"
        if (m && !Array.isArray(m) && ((m.transparent && (m.opacity < 0.95 || m.depthWrite === false)) || m.visible === false || o.renderOrder >= 2)) continue;
        if (Game.isActor(o)) continue;
        if (h.point.y < 0.15) return { floor: h.point };      // the floor means "walk here", always
        let best = null, bd = 1.35;
        for (const it of F.interact) {
          if (it.marker && !it.marker.visible) continue;
          const f = it.focus || it;
          const d = Math.min(h.point.distanceTo(new THREE.Vector3(f.x, f.y === undefined ? 1.2 : f.y, f.z)),
            h.point.y > 0.5 ? Math.hypot(h.point.x - it.x, h.point.z - it.z) + Math.max(0, h.point.y - 2.6) : 99);
          if (d < bd) { bd = d; best = it; }
        }
        if (best) return { it: best, point: h.point };
        break;
      }
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    if (Game.ray.ray.intersectPlane(plane, pt)) return { floor: pt };
    return null;
  },
  isActor(o) {
    for (let n = o; n; n = n.parent) {
      if (n === Game.player.root || (Game.guide && n === Game.guide.root) || n === Game.F.markers) return true;
      if (n === Game.F.group) return false;
    }
    return false;
  },

  hoverAt(cx, cy) {
    const now = performance.now();
    if (now - (Game._hoverT || 0) < 70) { if (Game.hover) UI.tooltip(Game.hover.label, cx, cy); return; }
    Game._hoverT = now;
    const h = Game.pickAt(cx, cy);
    const it = h && h.it ? h.it : null;
    if (it !== Game.hover) {
      Game.hover = it;
      Game.canvas.style.cursor = it ? "pointer" : "default";
      UI.tooltip(it ? it.label : null, cx, cy);
    } else if (it) UI.tooltip(it.label, cx, cy);
  },

  click(cx, cy) {
    const h = Game.pickAt(cx, cy);
    if (!h) return;
    const p = Game.player;
    if (h.it) {
      const it = h.it;
      if (Math.hypot(p.x - it.x, p.z - it.z) <= it.r) { Game.useInteract(it); return; }
      const ang = Math.atan2(p.x - it.x, p.z - it.z);
      Game.walkTo(it.x + Math.sin(ang) * Math.min(1.1, it.r * 0.6), it.z + Math.cos(ang) * Math.min(1.1, it.r * 0.6), it);
    } else if (h.floor) Game.walkTo(h.floor.x, h.floor.z, null);
  },

  showClick(x, z) {
    if (!Game.clickRing) {
      Game.clickRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.26, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fe6ff).multiplyScalar(1.6), transparent: true, depthWrite: false }));
      Game.clickRing.rotation.x = -Math.PI / 2;
      Game.scene.add(Game.clickRing);
    }
    const r = Game.clickRing;
    r.position.set(x, 0.04, z); r.scale.setScalar(0.4); r.material.opacity = 1; r.visible = true;
    gsap.killTweensOf(r.scale); gsap.killTweensOf(r.material);
    gsap.to(r.scale, { x: 1.6, y: 1.6, z: 1.6, duration: 0.7, ease: "power2.out" });
    gsap.to(r.material, { opacity: 0, duration: 0.7, ease: "power1.in", onComplete: () => { r.visible = false; } });
  },

  scanInteract() {
    const p = Game.player;
    let best = null, bd = 1e9;
    if (Game.F && Game.state === "play") for (const it of Game.F.interact) {
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      if (d < it.r && d < bd) { bd = d; best = it; }
    }
    // while you're busy the same button gets you out of it; quick actions need no button at all
    const a = p.act; if (a && a.t0 === undefined) a.t0 = Game.time;
    const say = a ? (p.sitting ? "Stand up" : Game.time - a.t0 > 7 ? "Step away" : null) : best ? best.label : null;
    if (best !== Game.nearInteract || say !== Game._said) { Game.nearInteract = best; Game._said = say; UI.prompt(say); }
    Guide.scan();
  },

  /* how fast the view is being swung, so letting go can carry it on a little */
  swing(d) { const c = Game.cam, t = performance.now(), dt = Math.max(4, t - (c.swT || 0)) / 1000; c.swT = t; if (dt > 0.12) { c.spin = 0; return; } c.spin = U.clamp(U.lerp(c.spin || 0, d / dt, 0.35), -2.6, 2.6); },
  tryInteract() { if (Game.state !== "play") return; if (Game.player.act) { Acts.leave(); return; } if (Game.nearInteract) Game.useInteract(Game.nearInteract); },

  /* ================= effects ================= */
  sparkle(x, y, z, color = 0xffd166, n = 14) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5), transparent: true }));
      s.position.set(x, y, z);
      Game.scene.add(s);
      Game.particles.push({ s, life: U.rand(0.6, 1.2), vx: U.rand(-1.2, 1.2), vy: U.rand(0.8, 2.6), vz: U.rand(-1.2, 1.2) });
    }
  },

  updateParticles(dt) {
    for (let i = Game.particles.length - 1; i >= 0; i--) {
      const p = Game.particles[i];
      p.life -= dt;
      if (p.life <= 0) { Game.scene.remove(p.s); Game.particles.splice(i, 1); continue; }
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      p.vy -= dt * 3.5; p.s.rotation.y += dt * 6;
      p.s.material.opacity = Math.min(1, p.life * 2);
    }
  },

  event(name) {
    if (name === "bell" && ++Game.events.bell === 10) {
      UI.say(CONTENT.texts.hr); AudioSys.sfx("secret");
      Game.sparkle(Game.player.x, 1.6, Game.player.z, 0xff5f45, 24);
    }
  },

  setRetro(on) {
    Game.retro = on; Shine.U.kRef.value = 0;
    AudioSys.retro = on;
    Game.renderer.setPixelRatio(on ? 0.2 : Game.pixelRatio());
    Game.onResize();
    document.body.classList.toggle("retro", on);
    UI.say(on ? CONTENT.texts.konami : "Back to the future. Retro off.");
    AudioSys.sfx("secret");
  },

  /* ================= intro cinematic ================= */
  intro(done) {
    Game.perf.hold = performance.now() + 14000;
    Game.state = "cinematic";
    Game.loadFloor("P", { yawOffset: 0 });
    Game.cam.mode = "cine"; Game.cutTo();
    UI.letterbox(true);
    const rig = Game.rig;
    // one continuous crane move (sky → street → over your shoulder): a single eased curve, so the
    // lens never stops dead halfway and starts again
    const end = Game.followPose();
    // low over the wet stone with the sign shining in it, up the face of the tower, and down behind your shoulder
    const V = (x, y, z) => new THREE.Vector3(x, y, z), path = new THREE.CatmullRomCurve3([V(4.4, 0.34, 11.7), V(3.0, 0.55, 12.0), V(0.9, 1.5, 12.7), V(-0.7, 2.1, 13.6), end.pos.clone()], false, "centripetal");
    const aim = new THREE.CatmullRomCurve3([V(1.5, 0.1, -3), V(0.6, 6.5, -11), V(0.8, 14, -12), V(0.3, 6, -11), end.look.clone()], false, "centripetal");
    rig.pos.copy(path.getPoint(0)); rig.look.copy(aim.getPoint(0));
    const k = { u: 0 };
    const tl = gsap.timeline({ onComplete: () => { Game.follow(1.2); Game.state = "play"; UI.letterbox(false); done && done(); } });
    tl.to(k, { u: 1, duration: 8.2, ease: "sine.inOut", onUpdate: () => { path.getPoint(k.u, rig.pos); aim.getPoint(k.u, rig.look); } }, 0);
    tl.call(() => UI.title("SPARSH HQ", "a building you can walk through"), null, 0.8);
    // a click or a key hurries it along; reduced motion goes straight to the square
    const hurry = (e) => { if (e.type === "pointerdown" || ["Escape", " ", "Enter"].includes(e.key)) tl.timeScale(6); }; setTimeout(() => { if (tl.isActive()) { addEventListener("pointerdown", hurry, true); addEventListener("keydown", hurry, true); } }, 600);
    tl.eventCallback("onComplete", ((f) => () => { removeEventListener("pointerdown", hurry, true); removeEventListener("keydown", hurry, true); f(); })(tl.eventCallback("onComplete"))); if (Game.calm) tl.progress(0.98);
  },

  /* the ending: you walk out into the rain, the lens lets go of you and rises up the tower */
  outroShot() {
    const p = Game.player, rig = Game.rig;
    Game.cam.mode = "cine"; Game.cutTo();
    UI.letterbox(true);
    gsap.killTweensOf(rig.pos); gsap.killTweensOf(rig.look);
    p.x = 0; p.z = 9.2; p.ry = 0; p.path = null;
    p._lx = p.x; p._lz = p.z; p._lry = p.ry; p.mspeed = 0;
    p.root.position.set(p.x, 0, p.z); p.root.rotation.set(0, 0, 0);
    p.play("walk", 0.2);
    const walk = { z: 9.2 };
    // ease into the walk and out of it: the legs follow the measured speed, so the stride does too
    gsap.to(walk, { z: 15.5, duration: 5.5, ease: "sine.inOut", onUpdate: () => { p.z = walk.z; p.root.position.z = walk.z; }, onComplete: () => p.play("idle", 0.4) });
    // stay low: the photographed square only lines up with the plaza near eye level
    rig.pos.set(1.5, 1.6, 13.4); rig.look.set(0, 1.45, 9.4);
    const tl = gsap.timeline();
    tl.to(rig.pos, { x: 1.9, y: 1.5, z: 19.6, duration: 5.2, ease: "sine.inOut" }, 0);
    tl.to(rig.look, { x: 0, y: 1.6, z: 14, duration: 5.2, ease: "sine.inOut" }, 0);
    tl.to(rig.pos, { x: -1.6, y: 1.25, z: 24.5, duration: 9, ease: "sine.inOut" }, 4.8);
    tl.to(rig.look, { x: 0, y: 5.4, z: 4, duration: 9, ease: "sine.inOut" }, 4.8);
  },

  /* ================= main loop ================= */
  loop(ts) {
    requestAnimationFrame(Game.loop);
    // the screen's own clock, averaged over four frames: motion stays even when a frame is a little early or late
    const now = ts || performance.now(), raw = Math.min(0.05, Math.max(0, (now - (Game._ts || now)) / 1000)), q = Game._dts || (Game._dts = []); Game._ts = now;
    if (raw >= 0.05) q.length = 0; else { q.push(raw); if (q.length > 4) q.shift(); }      // back from a pause: start the average afresh
    const dt = q.length ? q.reduce((a, b) => a + b, 0) / q.length : raw;
    Game.time += dt;
    const t = Game.time;
    if (Game.state === "loading") return;      // the splash covers everything: leave the graphics chip to the shaders
    Game.updateEnvironment(dt);
    Kit.tickScreens(dt, t);
    if (Game.F) {
      for (const d of Game.F.dynamic) d.update(dt, t);
      for (const n of Game.F.npcs) n.update(dt, t);
    }
    Game.updatePlayer(dt);
    Game.updateGuide(dt, t);
    Game.updateCamera(dt);
    Game.scanInteract();
    Game.updateMarkers(dt, t);
    Game.updateParticles(dt);
    Game.grade.uniforms.uTime.value = t;
    if (Game.retro) { Game.renderer.shadowMap.autoUpdate = true; Game.renderer.render(Game.scene, Game.camera); }
    else {
      // shadows every other frame: half the drawing they cost, and nobody can tell
      const S = Game.renderer.shadowMap; S.autoUpdate = false; S.needsUpdate = (Game._beat = !Game._beat) || Game._lightSnap; Shine.render(); Game.composer.render();
    }
    { const n = performance.now(), gap = n - Game._beatAt; Game._beatAt = n; Game.backstage(gap); }
    Game.governor();
  },

  /* keep the frame rate up: trim resolution first, then effects; give it back when there's headroom */
  governor() {
    const pf = Game.perf, now = performance.now(), gap = now - (pf.last || now); pf.last = now;
    if (Game.state !== "play" || document.hidden || now < (pf.hold || 0) || Game.warming || (Game.F && Game.F.settling)) { pf.t0 = 0; return; }        // not while a floor is still arriving
    if (!pf.t0) { pf.t0 = now; pf.frames = pf.ms = pf.stall = 0; return; }
    if (gap < 120) { pf.frames++; pf.ms += gap; } else pf.stall++;      // a one-off stall says nothing about picture quality
    if (now - pf.t0 < 2000) return;
    const fps = pf.stall > pf.frames ? (pf.stall + pf.frames) * 1000 / (now - pf.t0) : pf.frames * 1000 / pf.ms;
    pf.t0 = now; pf.frames = pf.ms = pf.stall = 0;
    if (fps > 200) return;                                   // a tab coming back from the background
    let changed = false;
    // if two steps down bought nothing, the picture isn't the problem (battery saver, a 30 Hz screen): give it back
    if (pf.trial && fps < pf.trial.fps * 1.08) {
      if (++pf.trial.n >= 2) { if (Game.quality !== pf.trial.q) Game.setQuality(pf.trial.q, true); Game.renderScale = pf.trial.s; pf.cap = fps; pf.trial = null; Game.onResize(); return; }
    } else pf.trial = null;
    if (pf.cap) { if (fps > pf.cap * 1.3) pf.cap = 0; else if (fps > pf.cap * 0.85) return; }
    if (fps < 52 && !pf.trial) pf.trial = { fps, q: Game.quality, s: Game.renderScale, n: 0 };
    if (fps < 42) {
      pf.good = 0;
      if (Game.quality > 0 && (Game.quality === 2 || Game.renderScale <= 0.8)) { Game.setQuality(Game.quality - 1, true); changed = true; }
      else if (Game.renderScale > 0.6) { Game.renderScale = Math.max(0.58, Game.renderScale - 0.14); changed = true; }
    } else if (fps < 52 && Game.renderScale > 0.8) { pf.good = 0; Game.renderScale -= 0.08; changed = true; }
    else if (fps > 58) {
      if (++pf.good >= 3 && Game.renderScale < 1) { Game.renderScale = Math.min(1, Game.renderScale + 0.08); pf.good = 0; changed = true; }
    } else pf.good = 0;
    if (!changed) pf.trial = null;
    if (changed) {
      Game.onResize();
      if (typeof Analytics !== "undefined" && !Game._qReported && (Game.quality < 2 || Game.renderScale < 0.75)) {
        Game._qReported = true;
        Analytics.event("quality_auto", { fps: Math.round(fps), level: Game.quality, scale: Math.round(Game.renderScale * 100) });
      }
    }
  },
};
