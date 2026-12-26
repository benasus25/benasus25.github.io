/* ============================================================
   SPARSH HQ v9 — people.js
   Real people: Microsoft Rocketbox avatars (MIT) and their
   motion-captured clips, converted with Blender.
   · walk / jog / run are one speed-driven blend, phase-locked, and
     played at exactly the stride the actor covered: feet don't slide
   · upper and lower body blend separately, so someone can walk
     while they talk on the phone or carry a coffee
   · eyes, then head, then shoulders turn to what matters
   · faces blink, smile, and shape the words they're saying
   ============================================================ */
const People = {
  H: 1.8,
  BASE: "assets/human/",
  CURL: null,                       // the axis fingers bend about, in their own frame (set in make)
  SEAT: 0.47,                       // seat height the seated clips were captured on
  gltf: {}, clips: { m: {}, f: {} }, _wait: {},

  /* who plays whom */
  CAST: {
    visitor: "Male_Adult_08", sparsh: "Male_Adult_07", nova: "Business_Female_01", guard: "Security_Male_01",
    exec: "Business_Male_02", exec2: "Business_Male_05", lead: "Business_Female_04", dev1: "Male_Adult_04", dev2: "Male_Adult_12",
    student: "Male_Adult_17", student2: "Female_Adult_12", dev3: "Female_Adult_08", pm: "Female_Adult_14", barista: "Female_Adult_09",
  },
  EXTRAS: ["dev1", "dev2", "dev3", "pm", "exec2", "lead"],
  EAGER: ["visitor"],                                                    // the doors wait for you, nobody else
  FIRST: ["guard", "sparsh", "lead", "dev1", "student2", "nova"],        // then whoever you meet first

  /* gaits: clip, and the speed (m/s) the actor was really moving */
  GAIT: {
    m: [["walk_neutral", 1.402], ["run_slow_01", 2.411], ["run_neutral", 3.075], ["run_fast_01", 5.839]],
    f: [["walk_neutral", 1.295], ["run_slow_01", 2.269], ["run_neutral", 3.157], ["run_fast_01", 5.379]],
  },
  IDLE: ["idle_neutral_01", "idle_neutral_02", "idle_neutral_03", "idle_neutral_05", "idle_neutral_07"],
  FIDGET: ["idle_look_around_01", "idle_look_around_02", "idle_touch_hair_01", "idle_scratch_head_01"],
  TALK: ["gestic_talk_neutral_01", "gestic_talk_neutral_02", "gestic_talk_neutral_03", "gestic_talk_relaxed_01", "gestic_talk_relaxed_02", "gestic_talk_excited_01"],
  LISTEN: ["gestic_listen_neutral_01", "gestic_listen_relaxed_01"],
  /* what the rest of the building asks for → the clips that do it (carry: stays in the arms while walking) */
  VERBS: {
    sit: { clips: ["sit_chair_idle_neutral_01", "sit_chair_idle_relaxed_01", "sit_chair_breathe_01"] },
    type: { clips: ["sit_table_idle_neutral_01"] },
    "emote-yes": { clips: ["gestic_listen_accept_01", "gestic_listen_accept_02"] },
    talk: { clips: null }, listen: { clips: null },
    wave: { clips: ["wave_01"] },
    present: { clips: ["gestic_presentation_left_01", "gestic_presentation_right_01"] },
    welcome: { clips: ["invite_sit"] },
    press: { clips: ["try_door_inwards"], trim: [0.35, 1.9] },
    think: { clips: ["gestic_thoughtful_01"] },
    work: { clips: ["work_mid"] },
    coffee: { clips: ["drink_idle"], carry: true }, sip: { clips: ["drink_drinking"], carry: true, trim: [0, 7] },
    call: { clips: ["cell_phone_talk_01", "cell_phone_listen_01"], carry: true },
    text: { clips: ["cell_phone_textmessage"], carry: true },
    files: { clips: ["documentfile_idle"], carry: true }, read: { clips: ["documents_check"], carry: true },
  },
  LOWER: /^Bip01(\.|_Pelvis|_Spine\.|_[LR]_(Thigh|Calf|Foot|Toe0))/,

  resolve(n) { return People.CAST[n] || (People.gltf[n] || /_(Male|Female|Adult)_|_\d\d$/.test(n || "") ? n : People.CAST[U.pick(People.EXTRAS)]); },
  sexOf(file) { return /Female/.test(file) ? "f" : "m"; },
  loaded(n) { return !!People.gltf[People.resolve(n)]; },

  /* one person's model; resolves once, however many ask */
  load(n) {
    const file = People.resolve(n);
    return People._wait[file] || (People._wait[file] = Assets.gl().loadAsync(People.BASE + file + ".glb?v=2").then(async (g) => { People.prep(g); if (People.sexOf(file) === "f") await People.women(); else if (file !== People.CAST.visitor) await People.more(); await Game.warm({ group: g.scene }); People.gltf[file] = g; for (const f of People._due[file] || []) f(g); delete People._due[file]; return g; })
      .catch((e) => { delete People._wait[file]; throw e; }));
  },
  _due: {},
  /* someone who may walk in later: resolves when the queue (loadRest) gets to them, without jumping it */
  when(n) {
    const file = People.resolve(n); if (People.gltf[file]) return Promise.resolve(People.gltf[file]);
    return Object.values(People.CAST).includes(file) ? new Promise((r) => (People._due[file] || (People._due[file] = [])).push(r)) : People.load(n);
  },
  /* the men's clips come in two parcels (tools/split_moves.py): standing and getting about, which the doors wait for, and all the rest */
  more() { const get = () => People.loadClips("anims_more", "m"); return People._more || (People._more = get().catch(get).catch((e) => { console.warn("clips:", e); People._more = null; })); },      // not kept if it failed: the next to ask tries again
  /* the women's own clips; if they never arrive, borrow the men's */
  women() {
    const fill = () => { for (const k in People.clips.m) if (!People.clips.f[k]) People.clips.f[k] = People.clips.m[k]; };
    return People._women || (People._women = Promise.all([People.loadClips("anims_f", "f").catch((e) => console.warn("clips:", e)), People.more()]).then(fill));
  },
  async loadClips(file, sex) {
    // the file is opened without its clips; they're unpacked one per frame, or a hundred of them hold everything up
    const loader = new THREE.GLTFLoader(), lib = People.clips[sex], raw = {}, go = (fn) => (Assets.opened ? Game.turn(fn) : fn()); loader.setMeshoptDecoder(THREE.MeshoptDecoder); Assets.gl();
    loader.register((parser) => ({ name: "HQ_ONE_BY_ONE", beforeRoot() { const all = parser.getDependencies; parser.getDependencies = function (t) { return t === "animation" ? Promise.resolve([]) : all.call(this, t); }; return null; } }));
    const g = await loader.loadAsync(People.BASE + file + ".glb?v=1");
    for (let i = 0; i < (g.parser.json.animations || []).length; i++) await go(async () => {
      const c = raw[(await g.parser.getDependency("animation", i)).name] = await g.parser.getDependency("animation", i);
      const half = (lo) => new THREE.AnimationClip(c.name + (lo ? "|lo" : "|up"), c.duration, c.tracks.filter((t) => People.LOWER.test(t.name) === lo));
      lib[c.name] = { name: c.name, dur: c.duration, lo: half(true), up: half(false), off: 0 };
    });
    // where in each gait the left heel lands, so blends between gaits stay in step
    const mx = new THREE.AnimationMixer(g.scene), a = new THREE.Vector3(), b = new THREE.Vector3(), L = g.scene.getObjectByName("Bip01_L_Foot"), R = g.scene.getObjectByName("Bip01_R_Foot");
    for (const [name] of People.GAIT[sex]) {
      const c = raw[name]; if (!c) continue; const act = mx.clipAction(c); act.play(); let best = -9;
      for (let i = 0; i < 40; i++) {
        act.time = (i / 40) * lib[name].dur; mx.update(0); g.scene.updateMatrixWorld(true);
        const d = L.getWorldPosition(a).z - R.getWorldPosition(b).z; if (d > best) { best = d; lib[name].off = i / 40; }
      }
      act.stop();
    }
  },
  async loadEager(onStep) {
    const jobs = [People.loadClips("anims_go", "m"), ...People.EAGER.map(People.load)];
    for (const j of jobs) j.then(() => onStep && onStep(), (e) => { console.warn("person failed to load", e); onStep && onStep(); });
    await Promise.allSettled(jobs); if (!People.clips.m.idle_neutral_01) await People.loadClips("anims_go", "m"); if (!People.gltf[People.CAST.visitor]) await People.load("visitor");      // the two we can't open without get a second try
  },
  /* everyone else, two at a time, in the order you're likely to meet them */
  loadRest() {
    const q = [...People.FIRST, ...Object.keys(People.CAST)], one = async () => { while (q.length) await People.load(q.shift()).catch((e) => console.warn("no-show:", e)); };
    return Promise.all([one(), one()]);
  },

  /* hair is a few hundred flat strips at all angles, and the odd one caught the ceiling lamps like a mirror. Light it as one
     round head of hair instead: every strip faces out, and shines the way the skull beneath it would */
  comb(g) {
    const P = g.attributes.position, N = g.attributes.normal, I = g.index, out = new Float32Array(P.count * 3), v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mid = new THREE.Box3().setFromBufferAttribute(P).getCenter(new THREE.Vector3());
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).sub(mid).normalize(); n.fromBufferAttribute(N, i); if (n.dot(v) < 0) n.negate(); v.multiplyScalar(3).add(n).normalize().toArray(out, i * 3); }
    for (let i = 0; I && i < I.count; i += 3) { const [p, q, r] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; a.fromBufferAttribute(P, p); b.fromBufferAttribute(P, q).sub(a); c.fromBufferAttribute(P, r).sub(a); if (b.cross(c).dot(a.sub(mid)) < 0) { I.setX(i + 1, r); I.setX(i + 2, q); } }
    g.setAttribute("normal", new THREE.BufferAttribute(out, 3));
  },
  /* skin, hair and cloth respond to light differently */
  prep(g) {
    Assets.slim(g.scene); Assets.plain(g.scene); g.scene.updateMatrixWorld(true);
    g.scene.traverse((m) => {
      if (!m.isMesh) return;
      if (m.isSkinnedMesh) { const to = m.matrixWorld.clone().invert(); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0).applyMatrix4(to), 1.3 * to.getMaxScaleOnAxis()); }      // or three walks through every vertex to find it
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      const s = m.material;
      if (s.name === "head" || s.name === "body") {
        const p = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(p, s); p.name = s.name;
        // a faint warm bloom at grazing angles: light scattering in skin, nap on cloth
        p.sheen = s.name === "head" ? 0.12 : 0.25; p.sheenRoughness = 0.5; p.sheenColor = new THREE.Color(s.name === "head" ? 0xffb9a0 : 0x8f98a8).multiplyScalar(0.35);
        p.envMapIntensity = s.name === "head" ? 0.75 : 0.85; p.normalScale.setScalar(s.name === "head" ? 0.8 : 1);
        m.material = p;
      } else { s.roughness = 0.72; s.metalness = 0; s.alphaTest = 0.4; s.side = THREE.DoubleSide; s.envMapIntensity = 0.4; if (s.name === "hair") People.comb(m.geometry); }
      for (const k of ["map", "normalMap"]) if (m.material[k]) m.material[k].anisotropy = 8;
    });
  },

  /* ================= one person ================= */
  make(name, o = {}) {
    const file = People.resolve(name), sex = People.sexOf(file), g = People.gltf[file], lib = People.clips[sex], gait = People.GAIT[sex];
    const model = THREE.SkeletonUtils.clone(g.scene); model.scale.setScalar(o.s || 1);
    const root = new THREE.Group(), pivot = new THREE.Group();
    root.add(pivot); pivot.add(model); root.position.set(o.x || 0, 0, o.z || 0); root.rotation.y = o.ry || 0;
    if (o.holo) model.traverse((m) => { if (m.isMesh) { m.material = Look.holo(0x57d8ff, 1); m.castShadow = false; } });
    const nodes = {}, faces = []; model.traverse((n) => { if (n.isSkinnedMesh) n.raycast = () => {};      /* nobody is clicked by their outline, and testing 30,000 triangles takes a whole frame */ if (n.name) nodes[n.name.replace(/^Bip01_?/, "") || "Hips"] = n; if (n.isMesh && n.morphTargetDictionary) faces.push(n); });
    const blob = new THREE.Mesh(People.blobGeo(), People.blobMat()); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; blob.renderOrder = 1; root.add(blob);
    const mixer = new THREE.AnimationMixer(model);
    const eyeRest = ["LEye", "REye"].filter((k) => nodes[k]).map((k) => [nodes[k], nodes[k].quaternion.clone()]);

    // speech bubble
    const bubbleTex = Kit.canvasTex(512, 192, (c) => c.clearRect(0, 0, 512, 192));
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }));
    bubble.scale.set(1.25, 0.47, 1); bubble.position.y = People.H + 0.34; bubble.renderOrder = 10; root.add(bubble);

    // half-body actions, created when first needed: { lo, up } per clip, each with its own weight
    const acts = new Map();
    const act = (clip) => {
      let a = acts.get(clip);
      if (!a) {
        const c = lib[clip]; if (!c) return act("idle_neutral_01");      // still on its way: stand easy until it's here
        a = { clip: c, t: 0, w: { lo: 0, up: 0 }, lo: mixer.clipAction(c.lo), up: mixer.clipAction(c.up) };
        for (const h of ["lo", "up"]) { a[h].timeScale = 0; a[h].setEffectiveWeight(0); }
        acts.set(clip, a);
      }
      return a;
    };
    const rnd = Math.random() * 100, tmpQ = new THREE.Quaternion(), tmpP = new THREE.Quaternion(), tmpV = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3();
    /* turn a joint in WORLD space (yaw about vertical, pitch about the body's own left-right axis), whatever its local axes are */
    const worldTurn = (bone, yaw, pitch, face) => {
      if (!bone || (Math.abs(yaw) < 1e-4 && Math.abs(pitch) < 1e-4)) return;
      bone.parent.updateWorldMatrix(true, false); bone.parent.matrixWorld.decompose(tmpV, tmpP, RIGHT);
      RIGHT.set(Math.cos(face), 0, -Math.sin(face));
      tmpQ.setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT, pitch));
      bone.quaternion.premultiply(tmpP.clone().invert().multiply(tmpQ).multiply(tmpP));
    };

    const P = {
      name, file, sex, root, pivot, model, mixer, nodes, blob, bubble, bubbleTex, bubbleT: 0, actions: {},
      speed: 0, mspeed: 0, phase: Math.random(), gaitK: 0, onStep: null,
      layer: null, layerName: null, layerOnce: false, fade: 0.3, _t: 0, _end: 0,
      idle: U.pick(People.IDLE), idleT: 6 + Math.random() * 8,
      look: { yaw: 0, pitch: 0, vy: 0, vp: 0 }, eye: { yaw: 0, pitch: 0, sx: 0, sy: 0, t: 0 }, lookTarget: null, turnStep: 0,
      mood: 0.12, blinkT: 1 + Math.random() * 4, blinkK: 0, words: null, wordT: 0, babble: false, faceW: {},
      lean: { pitch: 0, roll: 0, vp: 0 }, _lx: root.position.x, _lz: root.position.z, _lry: root.rotation.y, _ls: 0,

      /* idle / walk / sprint give the body back to locomotion; anything else is a gesture or pose on top */
      play(anim, fade = 0.3, once = false) {
        if (anim === "idle" || anim === "walk" || anim === "sprint") {
          if (P.layer && !P.layerOnce) { P.layer = null; P.layerName = null; P.fade = Math.max(0.12, fade); P.join(U.clamp(fade * 0.5, 0.08, 0.3)); }
          return null;
        }
        if (P.layerName === anim && !once) return P.layer;
        const v = People.VERBS[anim] || {}, list = anim === "talk" ? People.TALK : anim === "listen" ? People.LISTEN : v.clips || (lib[anim] ? [anim] : null);
        if (!list) return null;
        const a = act(U.pick(list)); a.t = v.trim ? v.trim[0] : once ? 0 : a.t || Math.random() * a.clip.dur;
        a.hold = once; P.layer = a; P.layerName = anim; P.layerOnce = once; P.carry = !!v.carry; P.fade = Math.max(0.12, fade); P._end = v.trim ? v.trim[1] : a.clip.dur; P.join(U.clamp(fade * 0.5, 0.08, 0.3));
        return a;
      },

      animate(dt) {
        if (dt <= 0) return;
        // ---- how fast are we really going? (paths, routes, scripts and tweens all count) ----
        const px = root.position.x, pz = root.position.z, inst = Math.hypot(px - P._lx, pz - P._lz) / dt; P._lx = px; P._lz = pz;
        P.mspeed = U.damp(P.mspeed, Math.min(inst, 7), 11, dt); let sp = P.mspeed;
        let dry = root.rotation.y - P._lry; while (dry > Math.PI) dry -= Math.PI * 2; while (dry < -Math.PI) dry += Math.PI * 2; P._lry = root.rotation.y;
        const turning = Math.abs(dry) / dt > 0.7 && sp < 0.4 || P.turnStep > 0;
        P.shuffle = U.damp(P.shuffle || 0, turning ? 1 : 0, 7, dt); sp = Math.max(sp, P.shuffle * 0.5);
        // ---- locomotion: which two gaits are we between, and one shared step phase ----
        const wt = new Map(), add = (name, w) => { if (w > 0.001) wt.set(name, (wt.get(name) || 0) + w); };
        const sm = (a, b, x) => { const t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
        const S = P.stride && P.stride.on ? P.stride : null, at = new Map(), clipOn = S && S.pose((n, w, t) => { add(n, w); at.set(n, t); });
        let go = sm(0.06, gait[0][1] * 0.6, S ? (S.mode === "loop" ? P.spd : 0) : sp), cyc = 0;      // metres covered per full stride
        if (S && S.mode === "loop") sp = P.spd;
        if (clipOn) go = 0; else if (go > 0) {
          let i = 0; while (i < gait.length - 2 && sp > gait[i + 1][1]) i++;
          const k = sm(0, 1, (sp - gait[i][1]) / (gait[i + 1][1] - gait[i][1])), A = gait[i], B = gait[i + 1];
          add(A[0], go * (1 - k)); add(B[0], go * k);
          cyc = A[1] * lib[A[0]].dur * (1 - k) + B[1] * lib[B[0]].dur * k; cyc *= 0.45 + 0.55 * go;
          const was = P.phase; P.phase = (P.phase + (sp / cyc) * dt) % 1;
          if (go > 0.5 && P.onStep && (Math.floor(was * 2) !== Math.floor(P.phase * 2))) P.onStep(sp);
        }
        if (!clipOn) add(P.idle, 1 - go);
        if (S) { if (P.idle !== P._idle) { if (P._idle && go < 0.5 && !P.layer) P.join(0.28); P._idle = P.idle; } go = P.goK = U.damp(P.goK || 0, S.mode === "rest" || S.mode === "turn" || S.mode === "script" && !S.end ? 0 : 1, 10, dt); }
        // standing about: shift weight now and then, and do something human with your hands
        P.idleT -= dt;
        if (P.idleT <= 0) {
          P.idleT = 9 + Math.random() * 12;
          if (!P.layer && go < 0.05 && !P.noFidget && Math.random() < 0.55) { const f = U.pick(People.FIDGET); const a = act(f); a.t = 0; a.hold = true; P.layer = a; P.layerName = f; P.layerOnce = true; P.carry = false; P.fade = 0.5; P._end = a.clip.dur; P.join(0.26); }
          else P.idle = U.pick(People.IDLE);
        }
        // ---- the layer on top (gesture, pose, seat) ----
        if (P.layer) {
          const a = P.layer; a.t += dt;
          if (P.layerOnce && a.t >= P._end - 0.35) { P.layer = null; P.layerName = null; P.fade = 0.4; P.join(0.2); if (P.restPose) P.play(P.restPose, 0.4); }
          else if (P.layerOnce && !P.carry && go > 0.6) { P.layer = null; P.layerName = null; P.fade = 0.2; P.join(0.12); }
        }
        const seated = P.layerName === "sit" || P.layerName === "type", L = P.layer;
        const kLo = L ? (seated ? 1 : 1 - go) : 0, kUp = L ? (P.carry || seated ? 1 : 1 - go * 0.85) : 0;
        // ---- ease every clip's weight, per half, and set its clock ----
        for (const n of wt.keys()) act(n); if (L) act(L.clip.name);
        const rate = 1 - Math.exp(-dt * 3.2 / P.fade), rLoco = 1 - Math.exp(-dt * 9); let sLo = 0, sUp = 0;
        for (const [n, a] of acts) {
          const base = wt.get(n) || 0, isL = a === L, moving = gait.some((q) => q[0] === n), r = P.stride ? 1 : moving && !L ? rLoco : rate;
          a.w.lo += ((isL ? kLo : base * (1 - kLo)) - a.w.lo) * r; a.w.up += ((isL ? kUp : base * (1 - kUp)) - a.w.up) * r;
          if (a.w.lo < 0.002) a.w.lo = 0; if (a.w.up < 0.002) a.w.up = 0; sLo += a.w.lo; sUp += a.w.up;
        }
        if (sLo < 0.001) { act(P.idle).w.lo = sLo = 1; } if (sUp < 0.001) { act(P.idle).w.up = sUp = 1; }
        for (const [n, a] of acts) { if (!at.has(n) && !gait.some((q) => q[0] === n) && a !== L && (a.w.lo || a.w.up)) a.t += dt; }      // idles and fading gestures keep running
        const show = (ahead) => { for (const [n, a] of acts) {
          const d = a.clip.dur, moving = gait.some((q) => q[0] === n);
          if (at.has(n)) a.t = at.get(n);
          const t = moving ? ((P.phase + a.clip.off + (cyc ? sp / cyc * ahead : 0) + 1) % 1) * d : at.has(n) || a.hold ? U.clamp(a.t + ahead, 0, d - 0.001) : (a.t + ahead + d) % d;
          for (const h of ["lo", "up"]) { const q = a[h], w = a.w[h] / (h === "lo" ? sLo : sUp); if (w > 0) { if (!q.isRunning()) q.play(); q.enabled = true; q.paused = false; q.time = t; q.setEffectiveWeight(w); } else if (q.enabled) { q.setEffectiveWeight(0); q.enabled = false; } }
        }
        mixer.update(0); };
        for (const [e, q] of eyeRest) e.quaternion.copy(q);
        if (P.joinery) { P.joinery.before(); show(0); P.joinery.after(dt, show); } else show(0);
        // ---- where to look: eyes lead, the head follows, the shoulders help ----
        let ty = 0, tp = 0; const T = P.lookTarget, eyeY = (seated ? 1.18 : 1.62) + root.position.y;
        if (T) {
          const dx = T.x - px, dz = T.z - pz; ty = Math.atan2(dx, dz) - root.rotation.y; while (ty > Math.PI) ty -= Math.PI * 2; while (ty < -Math.PI) ty += Math.PI * 2;
          tp = -Math.atan2((T.y === undefined ? 1.6 : T.y) - eyeY, Math.max(0.4, Math.hypot(dx, dz)));
          if (Math.abs(ty) > 2.0) { ty = 0; tp = 0; }                                                 // behind me: don't owl
        }
        else if (P.gaze) { ty = P.gaze.yaw; tp = P.gaze.pitch; }
        if (P.tiltBack) tp -= P.tiltBack;
        ty = U.clamp(ty, -1.25, 1.25); tp = U.clamp(tp, -0.55, 0.6);
        const lk = P.look, k = 38, c = 2 * 0.95 * Math.sqrt(k);
        lk.vy += (k * (ty - lk.yaw) - c * lk.vy) * dt; lk.yaw += lk.vy * dt; lk.vp += (k * (tp - lk.pitch) - c * lk.vp) * dt; lk.pitch += lk.vp * dt;
        const face = root.rotation.y, quiet = 1 - 0.45 * go;
        worldTurn(nodes.Spine2, lk.yaw * 0.16 * quiet, 0, face); worldTurn(nodes.Neck, lk.yaw * 0.3 * quiet, lk.pitch * 0.35, face); worldTurn(nodes.Head, lk.yaw * 0.42 * quiet, lk.pitch * 0.5, face);
        const E = P.eye; E.t -= dt; if (E.t <= 0) { E.t = 0.4 + Math.random() * 1.8; E.sx = (Math.random() - 0.5) * 0.1; E.sy = (Math.random() - 0.5) * 0.05; if (Math.random() < 0.12) P.blinkT = 0; }
        const ey = U.clamp(ty - lk.yaw * 0.88 * quiet, -0.42, 0.42) + E.sx, ep = U.clamp(tp - lk.pitch * 0.85, -0.25, 0.25) + E.sy; E.yaw += (ey - E.yaw) * Math.min(1, dt * 22); E.pitch += (ep - E.pitch) * Math.min(1, dt * 22);
        for (const [e] of eyeRest) worldTurn(e, E.yaw, E.pitch, face + lk.yaw * 0.88 * quiet);
        // ---- the face ----
        P.animateFace(dt);
        // ---- a little weight on top of the capture: lean into starts, stops and turns ----
        const acc = (P.mspeed - P._ls) / dt; P._ls = P.mspeed; const kk = 90, cc = 2 * 0.75 * Math.sqrt(kk), aim = S ? U.clamp(acc * 0.0025, -0.025, 0.03) : U.clamp(acc * 0.006, -0.05, 0.06);
        P.lean.vp += (kk * (aim - P.lean.pitch) - cc * P.lean.vp) * dt; P.lean.pitch += P.lean.vp * dt; P.lean.roll = U.damp(P.lean.roll, U.clamp(-dry / dt * P.mspeed * 0.008, -0.07, 0.07), 6, dt);
        pivot.rotation.x = P.lean.pitch; pivot.rotation.z = P.lean.roll;
        if (P.stoop) { worldTurn(nodes.Spine, 0, P.stoop, face); worldTurn(nodes.Spine2, 0, P.stoop * 0.7, face); worldTurn(nodes.Neck, 0, -P.stoop * 0.9, face); }
        if (P.feet) P.feet.solve(dt, seated || P.airborne);
        if (P.arms) { P.arms.solve(dt); P.arms.fingers(); }
        if (P.after) P.after(dt);
      },

      /* blink, smile, and shape words */
      animateFace(dt) {
        if (!faces.length) return;
        P.blinkT -= dt; if (P.blinkT <= 0) { P.blinkT = Math.random() < 0.15 ? 0.22 : 2 + Math.random() * 4; P.blinkK = 1; }
        P.blinkK = Math.max(0, P.blinkK - dt / 0.17); const bl = Math.sin(Math.min(1, P.blinkK) * Math.PI);
        const F = { blinkL: bl, blinkR: bl, smileL: P.mood, smileR: P.mood * 0.92, browUp: 0, jaw: 0, vAA: 0, vE: 0, vO: 0, vU: 0, vPP: 0, vFF: 0, vSS: 0 };
        let speaking = false;
        if (P.words) {
          P.wordT += dt * 14.5; const ch = P.words[Math.floor(P.wordT)];
          if (ch === undefined) P.words = null;
          else { speaking = true; const v = People.VIS[ch]; if (v) { F[v[0]] = v[1]; F.jaw = v[2] || 0; } }
        } else if (P.babble) { speaking = true; const s = Math.sin((P.wordT += dt) * 11 + rnd) * Math.sin(P.wordT * 4.3 + rnd * 2); F.vAA = Math.max(0, s) * 0.6; F.vO = Math.max(0, -s) * 0.45; F.vSS = Math.max(0, Math.sin(P.wordT * 17)) * 0.25; }
        if (speaking) { F.browUp = 0.12 + 0.18 * Math.max(0, Math.sin(P.wordT * 0.23 + rnd)); F.smileL *= 0.7; F.smileR *= 0.7; }
        for (const k in F) { const cur = P.faceW[k] || 0, r = k[0] === "b" && k[1] === "l" ? 60 : k[0] === "v" || k === "jaw" ? 17 : 5; P.faceW[k] = cur + (F[k] - cur) * Math.min(1, dt * r); }
        for (const m of faces) for (const k in F) { const i = m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = P.faceW[k]; }
      },

      /* put something in a hand: `grip` sits in the palm, x along the fingers, y out of the palm, z towards the thumb (metres) */
      hold(obj, hand = "R") {
        const H = nodes[hand + "_Hand"], f1 = nodes[hand + "_Finger1"], f2 = nodes[hand + "_Finger2"], f4 = nodes[hand + "_Finger4"]; if (!H || !f2) return obj;
        const X = f2.position.clone().normalize(), Z = f1.position.clone().sub(f4.position).normalize(), Y = new THREE.Vector3().crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
        if (hand === "L") Y.negate(), Z.crossVectors(X, Y);
        const grip = new THREE.Group(); grip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); grip.position.copy(f2.position).multiplyScalar(0.95);
        const s = new THREE.Vector3(); H.updateWorldMatrix(true, false); H.getWorldScale(s); grip.scale.setScalar(1 / s.x); grip.add(obj); H.add(grip); return obj;
      },
      attach(n, obj) { return P.hold(obj, /left/i.test(n) ? "L" : "R"); },

      say(text, dur = 3.8) {
        const c = bubbleTex.image.getContext("2d"); c.clearRect(0, 0, 512, 192);
        c.font = `600 36px ${Kit.FONT}`; const lines = Kit.wrap(c, text, 430), bh = Math.min(3, lines.length) * 43 + 34, y0 = 192 - bh - 20;
        c.fillStyle = "rgba(255,255,255,0.97)"; c.beginPath(); c.roundRect(20, y0, 472, bh, 26); c.moveTo(236, y0 + bh); c.lineTo(256, 188); c.lineTo(276, y0 + bh); c.fill();
        c.fillStyle = "#1c1f26"; c.textAlign = "center"; c.textBaseline = "top"; lines.slice(0, 3).forEach((l, i) => c.fillText(l, 256, y0 + 18 + i * 43)); bubbleTex.needsUpdate = true;
        P.bubbleT = dur; P.bubblePop = 0; P.speak(text);
      },
      speak(text) { P.words = text.toLowerCase().replace(/[^a-z ,.?!—-]/g, ""); P.wordT = 0; },
      tickBubble(dt) {
        if (P.bubbleT > 0) P.bubbleT -= dt;
        const fade = U.clamp((Game.camera.position.distanceTo(root.position) - 1.6) / 1.2, 0, 1);
        bubble.material.opacity += ((P.bubbleT > 0 && !P.noBubble ? fade : 0) - bubble.material.opacity) * Math.min(1, dt * 8); bubble.visible = bubble.material.opacity > 0.01;
        if (P.bubblePop !== undefined && P.bubblePop < 1) { P.bubblePop = Math.min(1, P.bubblePop + dt * 4); const u = P.bubblePop, s = (0.85 + 0.15 * u) * (1 + Math.sin(u * Math.PI) * 0.05); bubble.scale.set(1.25 * s, 0.47 * s, 1); }
      },
      /* a teleport isn't a step */
      place(x, z, ry) { if (P.stride) { P.stride.land = null; if (P.stride.mode !== "script") P.stride.rest(0.12); } root.position.x = x; root.position.z = z; if (ry !== undefined) root.rotation.y = ry; P._lx = x; P._lz = z; P._lry = root.rotation.y; P.mspeed = 0; if (P.feet) P.feet.reset(); },
    };
    P.join = () => {}; People.CURL = People.CURL || new THREE.Vector3(0, 0, 1);
    if (o.stride) { P.stride = Body.stride(P); P.joinery = Body.joiner(P); P.feet = Body.planter(P); P.arms = Body.reacher(P); P.stride.on = true; }
    act(P.idle).w.lo = act(P.idle).w.up = 1; act(P.idle).t = Math.random() * 10; P.animate(1 / 60);
    if (o.anim && o.anim !== "idle") P.play(o.anim, 0.12);
    return P;
  },

  /* letter → mouth shape, strength, jaw */
  VIS: (() => {
    const t = {}; const s = (l, v) => { for (const c of l) t[c] = v; };
    s("a", ["vAA", 0.75, 0.12]); s("e", ["vE", 0.6]); s("i", ["vE", 0.7]); s("o", ["vO", 0.8, 0.08]); s("uwq", ["vU", 0.7]); s("mbp", ["vPP", 0.95]); s("fv", ["vFF", 0.85]); s("szcxj", ["vSS", 0.6]); s("tdnlkgr", ["vSS", 0.35, 0.04]); s("yh", ["vE", 0.3]); return t;
  })(),

  _blobGeo: null, _blobMat: null,
  blobGeo() { return People._blobGeo || (People._blobGeo = new THREE.PlaneGeometry(0.85, 0.85)); },
  blobMat() {
    if (People._blobMat) return People._blobMat;
    const t = Kit.canvasTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, "rgba(0,0,0,0.5)"); g.addColorStop(0.45, "rgba(0,0,0,0.24)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    return (People._blobMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  },

  /* things to hold, modelled at real size in the grip frame (see hold) */
  prop(kind) {
    const g = new THREE.Group(), mesh = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
    if (kind === "cup") {
      const paper = Kit.M(0xf2eee6, { rough: 0.75 }), lid = Kit.M(0x2a211c, { rough: 0.45 }), sleeve = Kit.M(0x9a6b43, { rough: 0.95 });
      const c = new THREE.Group(); g.add(c); c.rotation.x = Math.PI / 2; c.position.set(0.02, 0.045, 0);
      const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; c.add(m); };
      add(new THREE.CylinderGeometry(0.041, 0.03, 0.11, 24), paper, 0); add(new THREE.CylinderGeometry(0.0395, 0.0345, 0.05, 24), sleeve, 0); add(new THREE.CylinderGeometry(0.04, 0.043, 0.012, 24), lid, 0.06);
    } else if (kind === "phone") {
      mesh(new THREE.RoundedBoxGeometry(0.148, 0.008, 0.072, 3, 0.004), Kit.M(0x101216, { rough: 0.25, metal: 0.6 }), 0.03, 0.022, 0);
      const s = mesh(new THREE.PlaneGeometry(0.138, 0.066), new THREE.MeshBasicMaterial({ color: 0x9cc4ff }), 0.03, 0.0264, 0, -Math.PI / 2); s.castShadow = false;
    } else if (kind === "files" || kind === "laptop") {
      mesh(new THREE.BoxGeometry(0.3, 0.014, 0.22), Kit.M(0x24364d, { rough: 0.6 }), 0.06, 0.02, 0.02); mesh(new THREE.BoxGeometry(0.285, 0.01, 0.21), Kit.M(0xf3efe6, { rough: 0.95 }), 0.066, 0.02, 0.02);
    }
    return g;
  },

  /* ================= somebody who works here ================= */
  npc(F, spec) {
    const P = People.make(spec.model, { x: spec.x, z: spec.z, ry: spec.ry || 0 });
    F.group.add(P.root); P.spec = spec; P.behavior = spec.behavior || "idle";
    Object.assign(P, { quoteT: 5 + Math.random() * 12, wp: 0, pause: 0, waved: false, talkT: 1 + Math.random() * 3, heading: P.root.rotation.y, v: 0, glanceT: Math.random() * 3, glance: null, paceDir: 1, paceWait: Math.random() * 2, mood: 0.1 + Math.random() * 0.2 });
    const holdK = spec.hold || (P.behavior === "phone" ? "phone" : null);
    const carry = { phone: P.behavior === "phone" ? "call" : "text", cup: "coffee", files: "files", laptop: "files" }[holdK];
    if (holdK) P.hold(People.prop(holdK), "R");
    P.restPose = { sit: "sit", type: "type", read: "sit" }[P.behavior] || carry || (P.behavior === "coffee" ? "work" : null);
    if (P.restPose) P.play(P.restPose, 0.12);
    const seated = P.behavior === "sit" || P.behavior === "type" || P.behavior === "read";
    if (seated) P.root.position.y = (spec.seat || People.SEAT) - People.SEAT;

    /* steer toward a point: turn-rate limited, eases in and out, gives way to the visitor */
    const steer = (tx, tz, maxSp, dt, arrive = true) => {
      const r = P.root.position, mx = tx - r.x, mz = tz - r.z, d = Math.hypot(mx, mz); if (d < 0.05) { P.v = U.damp(P.v, 0, 8, dt); return d; }
      let want = Math.atan2(mx, mz), slow = 1; const pl = Game.player, ax = pl.x - r.x, az = pl.z - r.z, ad = Math.hypot(ax, az);
      if (Math.hypot(tx - pl.x, tz - pl.z) < 0.9 && d < 1.4) { P.v = U.damp(P.v, 0, 8, dt); return 0; }            // someone's on my mark: stop short, call it arrived
      if (ad < 1.7 && Math.sin(P.heading) * ax + Math.cos(P.heading) * az > 0) { const side = Math.sin(P.heading) * az - Math.cos(P.heading) * ax; want += (side > 0 ? -1 : 1) * (1.7 - ad) * 0.9; slow = U.clamp(ad / 1.7, 0.35, 1); }
      let dh = want - P.heading; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2; P.heading += U.clamp(dh, -2.8 * dt, 2.8 * dt);
      const target = maxSp * Math.min(U.clamp(1 - Math.abs(dh) / 2.2, 0.2, 1), arrive ? U.clamp(d / 1.0, 0.2, 1) : 1) * slow; P.v += U.clamp(target - P.v, -2.6 * dt, 1.7 * dt);
      r.x += Math.sin(P.heading) * P.v * dt; r.z += Math.cos(P.heading) * P.v * dt;
      const sx = r.x - pl.x, sz = r.z - pl.z, sd = Math.hypot(sx, sz); if (sd < 0.6 && sd > 1e-4) { r.x = pl.x + sx / sd * 0.6; r.z = pl.z + sz / sd * 0.6; }   // never inside the visitor
      P.root.rotation.y = P.heading; return d;
    };
    const near = (n) => Math.hypot(n.root.position.x - P.root.position.x, n.root.position.z - P.root.position.z);

    P.update = (dt) => {
      const pl = Game.player, dx = pl.x - P.root.position.x, dz = pl.z - P.root.position.z, dist = Math.hypot(dx, dz);
      if (!P.root.visible) return;
      P.tickBubble(dt);
      if (spec.quotes && dist < 6) { P.quoteT -= dt; if (P.quoteT <= 0 && P.bubbleT <= 0) { P.quoteT = 14 + Math.random() * 16; P.say(U.pick(CONTENT.npcQuotes[spec.quotes])); if (!seated && !P.carry && P.behavior !== "route") P.play("talk", 0.4, true), P._end = P.layer.t + 3; } }
      if (!P.waved && dist < 2.8 && P.behavior !== "route") {
        P.waved = true; P.mood = 0.55; if (spec.greeting) P.say(spec.greeting, 3.4);
        if (!seated && !P.carry && P.behavior !== "phone") P.play(spec.greet || (Math.random() < 0.5 ? "wave" : "emote-yes"), 0.3, true);
      }
      P.glanceT -= dt;
      if (P.glanceT <= 0) { P.glanceT = 2.5 + Math.random() * 4; const a = P.root.rotation.y + (Math.random() - 0.5) * 1.9; P.glance = Math.random() < 0.35 ? null : { x: P.root.position.x + Math.sin(a) * 4, y: 1.2 + Math.random() * 0.9, z: P.root.position.z + Math.cos(a) * 4 }; }
      P.lookTarget = dist < 3.6 ? { x: pl.x, y: 1.62, z: pl.z } : P.bubbleT > 0 ? null : P.glance;
      if (seated && dist >= 3.6 && P.behavior !== "sit") P.lookTarget = { x: P.root.position.x + Math.sin(P.root.rotation.y) * 0.8, y: 1.05, z: P.root.position.z + Math.cos(P.root.rotation.y) * 0.8 };
      const busy = P.behavior === "route" || P.behavior === "phone";

      if (P.behavior === "route") {
        if (P.pause > 0) { P.pause -= dt; P.v = U.damp(P.v, 0, 8, dt); }
        else {
          const w = spec.waypoints[P.wp], stop = !!w[2], d = steer(w[0], w[1], (spec.speed || 1.1) * 1.18, dt, stop);
          if (d < (stop ? 0.18 : 0.6)) { P.wp = (P.wp + 1) % spec.waypoints.length; if (stop) P.pause = w[2]; }
        }
      } else if (P.behavior === "phone") {                                   // on a call: walk a line, stop, turn, talk, walk back
        P.babble = Math.sin(performance.now() / 2600 + P.quoteT) > -0.2;
        if (P.paceWait > 0) { P.paceWait -= dt; P.v = U.damp(P.v, 0, 8, dt); if (P.paceWait <= 0) P.paceDir *= -1; }
        else if (steer(spec.x + P.paceDir * (spec.pace || 1.3), spec.z, 0.9, dt, true) < 0.12) P.paceWait = 2 + Math.random() * 3.5;
        if (dist >= 3.6) P.lookTarget = P.glance;
      } else if (P.behavior === "chat") {                                    // a real conversation: one speaks with their hands, the other listens and nods
        if (P.partner === undefined) { const o = F.npcs.filter((n) => n !== P && n.behavior === "chat" && near(n) < 3.5).sort((a, b) => near(a) - near(b))[0]; if (o) { P.partner = o; if (o.partner === undefined) o.partner = P; P.lead = F.npcs.indexOf(P) < F.npcs.indexOf(o); P.turn = P.lead; } }
        if (P.partner && dist >= 2.2) {
          const o = P.partner; P.lookTarget = { x: o.root.position.x, y: 1.6, z: o.root.position.z };
          let a = Math.atan2(o.root.position.x - P.root.position.x, o.root.position.z - P.root.position.z) - P.root.rotation.y; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; if (Math.abs(a) > 0.35) P.root.rotation.y += U.clamp(a, -1.4 * dt, 1.4 * dt);
          if (P.lead) { P.talkT -= dt; if (P.talkT <= 0) { P.talkT = 4 + Math.random() * 6; const me = (P.turn = !P.turn); P.babble = me; o.babble = !me; P.play(me ? "talk" : "listen", 0.6); o.play(me ? "listen" : "talk", 0.6); } }
        } else { P.babble = false; if (P.layerName === "talk" || P.layerName === "listen") P.play("idle", 0.5); }
      }
      if (!busy && !seated && P.behavior !== "chat" && dist < 2.8 && dist > 0.5 || (P.behavior === "chat" && dist < 2.2)) {
        let a = Math.atan2(dx, dz) - P.root.rotation.y; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2;
        if (Math.abs(a) > 0.85 || P.turnStep > 0) { P.turnStep = Math.abs(a) > 0.2 ? 1 : 0; P.root.rotation.y += U.clamp(a, -1.9 * dt, 1.9 * dt); P.heading = P.root.rotation.y; }
      } else P.turnStep = 0;
      P.animate(dt);
    };
    return P;
  },
};
