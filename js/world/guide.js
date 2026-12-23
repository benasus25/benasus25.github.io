/* ============================================================
   SPARSH HQ v4 — guide.js
   The guide is me. You meet me in the lobby as a whole person;
   I fold myself into a small glowing orb and float at your
   shoulder for the rest of the visit, narrating whatever you
   walk up to — no key presses needed.
   ============================================================ */

const Guide = {
  /* radial glow texture shared by the orb sprites */
  glowTex() {
    if (Guide._tex) return Guide._tex;
    Guide._tex = Kit.canvasTex(128, 128, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.18, "rgba(200,240,255,0.85)");
      g.addColorStop(0.45, "rgba(90,190,255,0.28)"); g.addColorStop(1, "rgba(40,120,255,0)");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    return Guide._tex;
  },

  create() {
    const root = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.04, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd8f4ff).multiplyScalar(3.2) }));
    root.add(core);
    const sm = (op, sc) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: Guide.glowTex(), color: 0x8fdcff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.scale.setScalar(sc); root.add(s); return s;
    };
    const glow = sm(0.55, 0.3), halo = sm(0.07, 0.8);
    // a short comet tail
    const trail = [];
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: Guide.glowTex(), color: 0x7fd0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.scale.setScalar(0.1 * (1 - i / 10)); trail.push(s);
    }
    const G = { root, core, glow, halo, trail, hist: [], histT: 0, vel: new THREE.Vector3(), pulse: 0, met: false, cine: false, focus: null, quipT: 40 };
    root.visible = false;
    Game.guide = G;
    return G;
  },

  /* follow the visitor: float at the shoulder on the camera's side, lean toward whatever they're looking at */
  update(dt, t) {
    const g = Game.guide, p = Game.player;
    if (!g) return;
    if (g.trailParent !== Game.F && Game.F) { for (const s of g.trail) Game.F.group.add(s); g.trailParent = Game.F; }
    g.root.visible = (g.met || g.cine) && !g.away;
    for (const s of g.trail) s.visible = g.root.visible;
    if (!g.root.visible) return;
    const r = g.root.position;
    if (!g.cine) {
      const yaw = Game.cam.yaw, rx = -Math.cos(yaw), rz = Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
      let tx = p.x + rx * 0.62 + fx * 0.25, tz = p.z + rz * 0.62 + fz * 0.25, ty = 1.78 + Math.sin(t * 2.1) * 0.05;
      if (g.focus) { tx = U.lerp(tx, g.focus.x, 0.28); tz = U.lerp(tz, g.focus.z, 0.28); ty = U.lerp(ty, Math.min(2.6, g.focus.y || 2), 0.3); }
      // while you use something it hangs back behind your shoulder, turned down low
      g.shy = U.damp(g.shy || 0, Game.cam.mode === "shot" || p.act ? 1 : 0, 3, dt);
      if (g.shy > 0.01) { const c = Game.camera.position, l = Math.hypot(p.x - c.x, p.z - c.z) || 1, ux = (p.x - c.x) / l, uz = (p.z - c.z) / l; tx = U.lerp(tx, p.x + ux * 0.9 - uz * 0.62, g.shy); tz = U.lerp(tz, p.z + uz * 0.9 + ux * 0.62, g.shy); ty = U.lerp(ty, 1.62 + Math.sin(t * 1.3) * 0.03 - 0.5 * (p.low || 0), g.shy); }
      if (Math.hypot(tx - r.x, tz - r.z) > 9) { r.set(tx, ty, tz); g.vel.set(0, 0, 0); }
      // critically-damped spring: swoops after you, never jitters
      const k = 34, c = 2 * Math.sqrt(k);
      g.vel.x += (k * (tx - r.x) - c * g.vel.x) * dt;
      g.vel.y += (k * (ty - r.y) - c * g.vel.y) * dt;
      g.vel.z += (k * (tz - r.z) - c * g.vel.z) * dt;
      r.addScaledVector(g.vel, dt);
      g.quipT -= dt;
      if (g.quipT <= 0 && Game.state === "play") { g.quipT = 70 + Math.random() * 50; Game.guideSay(U.pick(CONTENT.guideQuips)); }
    }
    g.pulse = Math.max(0, g.pulse - dt * 1.2);
    const s = 1 + g.pulse * 0.45 + Math.sin(t * 6.3) * 0.04;
    // squash & stretch along the direction of travel (a ball of light still obeys the principles)
    const spd = g.vel.length(), st2 = U.clamp(spd * 0.11, 0, 0.75);
    g.stretch = U.damp(g.stretch || 0, st2, 10, dt);
    if (spd > 0.05) g.core.lookAt(r.x + g.vel.x, r.y + g.vel.y, r.z + g.vel.z);
    g.core.scale.set(s / (1 + g.stretch * 0.45), s / (1 + g.stretch * 0.45), s * (1 + g.stretch));
    // the glow sprite stretches the same way on screen
    const a2 = r.clone().project(Game.camera), b2 = r.clone().sub(g.vel.clone().multiplyScalar(0.1)).project(Game.camera);
    g.glow.material.rotation = Math.atan2((a2.y - b2.y) / Game.camera.aspect * 1, a2.x - b2.x);
    g.glow.scale.set(0.34 * s * (1 + g.pulse * 0.6) * (1 + g.stretch * 0.9), 0.34 * s * (1 + g.pulse * 0.6) / (1 + g.stretch * 0.4), 1);
    g.halo.scale.setScalar(0.9 + Math.sin(t * 1.7) * 0.07 + g.pulse * 0.5);
    g.halo.material.opacity = (0.09 + g.pulse * 0.16) * (1 - 0.9 * (g.shy || 0)); g.glow.material.opacity = (g.glow0 || (g.glow0 = g.glow.material.opacity)) * (1 - 0.8 * (g.shy || 0));
    // tail
    g.histT += dt;
    if (g.histT > 0.028) { g.histT = 0; g.hist.unshift(r.clone()); if (g.hist.length > 10) g.hist.pop(); }
    const speed = g.vel.length();
    g.trail.forEach((sp, i) => {
      const h = g.hist[i + 1]; if (!h) return;
      sp.position.copy(h);
      sp.material.opacity = U.clamp(speed / 3, 0, 1) * 0.55 * (1 - i / 9);
    });
  },

  say(text) {
    UI.say("Sparsh — " + text, Math.max(3800, 1600 + text.length * 55));
    if (Game.guide) Game.guide.pulse = 1;
    AudioSys.sfx("pop");
  },

  /* ---------- walk up to an exhibit: a caption appears and I say a line (once) ---------- */
  cur: null, told: new Set(), lastTold: -99,
  scan() {
    const F = Game.F, p = Game.player, g = Game.guide;
    const el = document.getElementById("caption");
    if (!el) return;
    if (!F || Game.state !== "play") { if (Guide.cur) { Guide.show(null); Guide.cur = null; if (g) g.focus = null; } return; }
    let best = null, bd = 1e9;
    for (const it of F.interact) {
      if (!it.ref) continue;
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      if (d < Math.max(2.4, it.r + 1.1) && d < bd) { bd = d; best = it; }
    }
    const c = Guide.cur;                                       // a little stickiness so it doesn't flicker
    if (c && c !== best) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < Math.max(2.4, c.r + 1.1) + 0.6 && (!best || bd > d - 0.35)) best = c; }
    if (best !== Guide.cur) {
      Guide.cur = best;
      Guide.show(best);
      if (g) g.focus = best ? (best.focus || { x: best.x, y: best.y, z: best.z }) : null;
      if (best && g && g.met) {
        const id = Cards.idOf(Cards.kindOf(best.ref), best.ref), line = Guide.lineFor(best.ref);
        if (line && !Guide.told.has(id) && Game.time - Guide.lastTold > 4.5) { Guide.told.add(id); Guide.lastTold = Game.time; Guide.say(line); }
      }
    }
    el.classList.toggle("muted", !UI.els.panel.classList.contains("hidden") || !document.getElementById("modal-wrap").classList.contains("hidden"));
  },
  show(it) {
    const el = document.getElementById("caption");
    document.body.classList.toggle("has-cap", !!it);
    if (!it) { el.classList.remove("on"); return; }
    el.innerHTML = Cards.caption(it.ref);
    el.style.setProperty("--acc", Cards.hex(it.ref.accent));
    el.classList.add("on");
    if (Game.time > 1) Cards.markSeen(Cards.kindOf(it.ref), it.ref);
  },
  lineFor(o) {
    const k = Cards.kindOf(o);
    if (o.say) return o.say;
    if (k === "lab" || k === "project" || k === "oss") return o.tagline;
    if (k === "trophy") return Cards.first(o.story);
    if (k === "repo") return o.desc;
    if (k === "edu" || k === "year" || k === "role" || k === "school") return o.say || null;
    if (k === "exec") return "What I'm building next — and the fastest ways to reach me.";
    return null;
  },

  /* a lower-third name card, the way film does introductions */
  lower(name, sub) {
    let el = document.getElementById("lower3"); if (!el) { el = document.createElement("div"); el.id = "lower3"; document.getElementById("ui").appendChild(el); }
    if (!name) { el.classList.remove("on"); return; } el.innerHTML = `<b>${UI.esc(name)}</b><span>${UI.esc(sub)}</span>`; void el.offsetWidth; el.classList.add("on"); clearTimeout(Guide._l3); Guide._l3 = setTimeout(() => el.classList.remove("on"), 4600);
  },

  /* a person turning into light: burns away from the feet up, and the sparks gather at one point */
  dissolve(F, P, to, dur, tl, at) {
    const U1 = { uD: { value: -0.2 } }, N = 900, grp = [], swap = []; const done = Guide._undissolve = () => { if (grp[0]) { F.group.remove(grp[0]); grp[0].geometry.dispose(); grp[1].dispose(); grp.length = 0; } swap.forEach(([, k]) => k.dispose()); swap.length = 0; };
    // the shaders for this take a second to build: do that quietly now, not in the middle of the moment
    P.model.traverse((m) => {
        if (!m.isMesh) return; const k = m.material.clone(); swap.push([m, k]); k.customProgramCacheKey = () => "dissolve" + m.material.type; k.transparent = false;
        k.onBeforeCompile = (sh) => {
          sh.uniforms.uD = U1.uD; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vDw;").replace("#include <project_vertex>", "#include <project_vertex>\nvDw = (modelMatrix * vec4(transformed, 1.)).xyz;");
          sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uD; varying vec3 vDw; float dh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);} float dn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z);}")
            .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat dk = vDw.y / 1.85 + (dn(vDw * 9.) * .65 + dn(vDw * 31.) * .35 - .5) * mix(.34, .05, smoothstep(1.38, 1.52, vDw.y)) - uD; if (dk < 0.) discard; totalEmissiveRadiance += vec3(.45, .85, 1.) * (smoothstep(.07, 0., dk) * 4. + smoothstep(.34, 0., dk) * .22);");
        }; k.needsUpdate = true;
    });
    const mt = new THREE.ShaderMaterial({ uniforms: { u: { value: 0 }, o: { value: to.clone() }, px: { value: Game.renderer.domElement.height / 720 } }, vertexShader: `attribute float del, rnd; uniform float u, px; uniform vec3 o; varying float a; void main(){ float k = clamp((u - del * .62 - rnd * .06) / .32, 0., 1.); float e = k * k * (3. - 2. * k); vec3 d = position - o; float s = rnd * 6.2832 + e * 7.; vec3 w = vec3(cos(s), sin(s * 1.3) * .6 + .4, sin(s)) * .34 * sin(e * 3.1416) * (.4 + rnd); vec3 p = o + d * (1. - e) + w; a = smoothstep(0., .12, k) * (1. - smoothstep(.9, 1., k)); vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = (2.2 + rnd * 4.5) * px * 2.2 / -q.z; }`, fragmentShader: "varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; float f = pow(max(0., 1. - r), 2.); gl_FragColor = vec4(vec3(.55, .88, 1.) * 5. * f * a, f * a); }", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const ready = () => {
      const R = Game.renderer, was = R.getRenderTarget(), own = swap.map(([m]) => m.material); swap.forEach(([m, k]) => { m.material = k; });
      R.setRenderTarget(Game.composer.renderTarget1); try { R.compile(P.model, Game.camera, Game.scene); R.compile(new THREE.Points(new THREE.BufferGeometry(), mt), Game.camera, Game.scene); } catch (e) { console.warn("dissolve:", e); } finally { R.setRenderTarget(was); swap.forEach(([m], i) => { m.material = own[i]; }); }
    }; tl.call(ready, null, Math.min(1.2, at));
    tl.call(() => {
      swap.forEach(([m, k]) => { m.material = k; m.castShadow = false; });
      // one spark for every few points on the body, exactly where the body is now
      const src = []; P.model.updateMatrixWorld(true); P.model.traverse((m) => { if (m.isSkinnedMesh) src.push(m); }); const pos = new Float32Array(N * 3), del = new Float32Array(N), rnd = new Float32Array(N), v = new THREE.Vector3();
      for (let q = 0; q < N; q++) { const m = src[q % src.length], n = Math.floor(Math.random() * m.geometry.attributes.position.count); m.getVertexPosition(n, v); m.localToWorld(v); v.toArray(pos, q * 3); del[q] = Math.min(1, Math.max(0, v.y / 1.85)); rnd[q] = Math.random(); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("del", new THREE.BufferAttribute(del, 1)); g.setAttribute("rnd", new THREE.BufferAttribute(rnd, 1));
      mt.uniforms.px.value = Game.renderer.domElement.height / 720;
      const pts = new THREE.Points(g, mt); pts.frustumCulled = false; F.group.add(pts); grp.push(pts, mt);
    }, null, at);
    tl.to(U1.uD, { value: 1.3, duration: dur * 0.72, ease: "sine.inOut" }, at + 0.05); const k = { u: 0 }; tl.to(k, { u: 1, duration: dur, ease: "none", onUpdate: () => { if (grp[1]) grp[1].uniforms.u.value = k.u; } }, at + 0.05); tl.call(done, null, at + dur + 0.1);
  },

  /* ---------- the lobby: meet me, then I become the orb ---------- */
  meet(done) {
    const g = Game.guide, p = Game.player, F = Game.F, C = CONTENT.profile;
    if (!g || g.met) { if (done) done(); return; }
    // I'm still getting here (slow connection): start the scene when I arrive, unless you've moved on
    if (!People.loaded("sparsh") || !People.gltf[People.CAST.sparsh]) { const f = Game.F; People.load("sparsh").then(() => { if (Game.F === f && Game.state === "play") Guide.meet(done); }); return; }
    Acts.quit(); p.y = 0; Game.state = "cinematic"; Game.cam.mode = "cine"; UI.letterbox(true); p.path = null; p.vx = p.vz = 0; p.play("idle", 0.2); p.noFidget = true; p.mood = 0.3;
    const me = People.make("sparsh", {}), sx = p.x - 0.1, sz = p.z - 1.2, rig = Game.rig, cam = Game.camera; me.noBubble = true; me.noFidget = true; me.mood = 0.35; me.idle = "idle_neutral_01"; p.idle = "idle_neutral_02"; p.idleT = 60;
    // a real handshake: two right hands meet halfway and go up and down together
    me.arms = Body.reacher(me); const shake = { w: 0, s: 0 }, CLASP = [0.32, 0.42, 0.5, 0.52, 0.5], meetAt = (k) => new THREE.Vector3((p.x + me.root.position.x) / 2 + 0.014 * k, 1.07 + Math.sin(shake.s * Math.PI * 5) * 0.032 * Math.sin(shake.s * Math.PI), (p.z + me.root.position.z) / 2);
    const clasp = (ry) => Acts.pose(ry, [1, -0.12, -0.05], [0, -1, 0.06]), myHand = (dt) => { const h = me.hand("R"); h.w = shake.w; if (!h.w) { h.cw = U.damp(h.cw, 0, 9, dt); return; } h.to.copy(meetAt(-1)); h.q = clasp(me.root.rotation.y); h.qw = 1; h.reach = 1; h.cw = U.damp(h.cw, 1, 10, dt); for (let i = 0; i < 5; i++) h.curl[i] = U.damp(h.curl[i], CLASP[i], 12, dt); };
    // a closed set: anyone near the shot steps out of it until we're done
    const hidden = []; const clear = () => { for (const n of F.npcs) if (n.root.visible && Math.hypot(n.root.position.x - sx, n.root.position.z - sz) < 6.5 && n.spec.model !== People.CAST.nova) { n.root.visible = false; hidden.push(n); } }; clear();
    p.ry = Math.PI; p.root.rotation.set(0, Math.PI, 0); const z0 = sz - 4.9; me.place(sx + 0.35, z0, 0); F.group.add(me.root);
    const eyes = { x: sx, y: 1.6, z: z0 }; let watch = null; me.lookTarget = { x: p.x, y: 1.63, z: p.z }; p.lookOverride = eyes;
    const animate = { update(dt) { if (me.root.parent) { myHand(dt); me.animate(dt); me.tickBubble(dt); } clear(); const w = watch || me.root.position; eyes.x = w.x; eyes.z = w.z; eyes.y = watch ? w.y : 1.63; } }; F.dynamic.push(animate);
    const line = (t, d) => { me.speak(t); UI.say(t, d * 1000); }, shot = (a, b, fov, flow) => { rig.pos.set(...a); rig.look.set(...b); rig.fov = Game.fovFor(fov); if (flow) Game.flow(flow); else Game.cutTo(); }, push = (a, d, at) => tl.to(rig.pos, { x: a[0], y: a[1], z: a[2], duration: d, ease: "sine.inOut" }, at);
    const tl = gsap.timeline(); Guide._meetTl = tl;
    // 1 — over your shoulder: he comes down the carpet
    shot([p.x + 0.72, 1.7, p.z + 1.75], [sx + 0.05, 1.32, sz - 1.4], 42, 1.5); push([p.x + 0.62, 1.66, p.z + 1.35], 3.6, 0);
    const w = { u: 0 }; tl.to(w, { u: 1, duration: 3.5, ease: "power1.out", onUpdate: () => { const u = w.u; me.root.position.x = sx + 0.35 * (1 - u) * (1 - u); me.root.position.z = z0 + (sz - z0) * u; } }, 0.1); tl.call(() => { me.play("wave", 0.35, true); me.mood = 0.75; }, null, 2.2);
    // 2 — close on him
    tl.call(() => { shot([p.x + 0.42, 1.62, sz + 1.32], [sx + 0.02, 1.55, sz], 33); Guide.lower(C.name, `${C.role} · ${C.company}`); }, null, 3.7); push([p.x + 0.34, 1.62, sz + 1.12], 3.6, 3.7); tl.call(() => line("Hi, I'm Sparsh. Welcome to my HQ.", 2.8), null, 4.0);
    // 3 — your reaction
    tl.call(() => { shot([sx - 0.5, 1.66, sz - 0.62], [p.x + 0.04, 1.54, p.z], 36); p.play("emote-yes", 0.3, true); p.mood = 0.7; }, null, 7.0); push([sx - 0.42, 1.65, sz - 0.5], 2.2, 7.0); tl.call(() => { me.play("talk", 0.4); line("Everything I've built is somewhere in this building.", 2.9); }, null, 7.35);
    // 4 — side on, wider: he opens it up to you
    tl.call(() => { shot([sx - 2.35, 1.5, sz + 1.35], [sx + 0.1, 1.24, sz + 0.52], 38); me.play("idle", 0.4); me.mood = 0.85; }, null, 9.2); push([sx - 2.05, 1.48, sz + 1.2], 5.4, 9.2);
    tl.to(shake, { w: 1, duration: 0.6, ease: "sine.inOut" }, 9.3); tl.call(() => { Acts.hand("R", () => meetAt(1), { T: 0.62, q: () => clasp(p.ry), curl: CLASP, arc: 0.03 }); p.mood = 0.8; }, null, 9.42); tl.to(shake, { s: 1, duration: 1.05, ease: "none" }, 10.02); tl.to(shake, { w: 0, duration: 0.5, ease: "sine.inOut" }, 11.1); tl.call(() => { Acts.free("R"); me.play("welcome", 0.4, true); }, null, 11.12); tl.call(() => line("I'll come along with you — in a slightly more portable form.", 3.0), null, 10.9); tl.call(() => { me.play("idle", 0.5); me.mood = 0.9; }, null, 13.4);
    // 5 — and becomes light
    const T0 = 13.9, orb = new THREE.Vector3(sx, 1.5, sz + 0.12); tl.call(() => { AudioSys.sfx("whoosh"); me.mood = 0.6; }, null, T0); Guide.dissolve(F, me, orb, 2.3, tl, T0);
    tl.call(() => { g.cine = true; g.away = false; g.root.visible = true; g.root.position.copy(orb); g.vel.set(0, 0, 0); g.hist.length = 0; watch = g.root.position; }, null, T0 + 0.7); tl.fromTo(g.root.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 1.7, ease: "power2.in" }, T0 + 0.7); tl.call(() => { F.group.remove(me.root); g.pulse = 1; AudioSys.sfx("secret"); }, null, T0 + 2.35);
    // 6 — over to your shoulder
    const arc = { u: 0 }; tl.to(arc, { u: 1, duration: 1.3, ease: "sine.inOut", onUpdate: () => { const u = arc.u, q = 1 - u, ex = p.x + 0.62, ez = p.z - 0.25, mx = sx + 1.0, mz = (sz + ez) / 2; g.root.position.set(q * q * orb.x + 2 * q * u * mx + u * u * ex, q * q * orb.y + 2 * q * u * 2.05 + u * u * 1.78, q * q * orb.z + 2 * q * u * mz + u * u * ez); } }, T0 + 2.7); tl.call(() => Guide.say("Start with my experience on Floor 1, or my education on Floor 2 — the two signposts take you there."), null, T0 + 3.4);
    const finish = () => {
      if (Guide._met) return; Guide._met = true; Acts.free(); if (Guide._undissolve) Guide._undissolve(); document.removeEventListener("pointerdown", skip, true); window.removeEventListener("keydown", skipKey, true); if (me.root.parent) F.group.remove(me.root); { const k = F.dynamic.indexOf(animate); if (k >= 0) F.dynamic.splice(k, 1); }
      g.cine = false; g.met = true; g.away = false; g.root.scale.setScalar(1); g.root.visible = true; p.lookOverride = null; p.noFidget = false; p.mood = 0.15; p.idleT = 8; if (!p.layerOnce) p.play("idle", 0.3); rig.fov = 0; for (const n of hidden) n.root.visible = true; Guide.lower(null);
      gsap.killTweensOf(rig.pos); gsap.killTweensOf(rig.look); Game.follow(1.5); Game.state = "play"; UI.letterbox(false);
      {
        if (typeof Analytics !== "undefined") Analytics.event("met_sparsh", { skipped: Guide._skipped ? "yes" : "no" });
        if (done) done();
      }
    };
    tl.call(finish, null, T0 + 4.2);
    // impatient visitors can skip (click / Esc / Space / Enter)
    const skip = () => {
      if (Guide._met || Guide.noSkip || tl.time() < 1.2) return;
      Guide._skipped = true; tl.kill();
      g.root.position.set(p.x + 0.62, 1.78, p.z - 0.25);
      Guide.say("Start with my experience on Floor 1, or my education on Floor 2 — the two signposts take you there.");
      finish();
    };
    if (Game.calm) tl.call(skip, null, 6.9);          // reduced motion: hello, then straight to it
    const skipKey = (e) => { if (["Escape", " ", "Enter"].includes(e.key)) skip(); };
    document.addEventListener("pointerdown", skip, true); window.addEventListener("keydown", skipKey, true);
  },
};
