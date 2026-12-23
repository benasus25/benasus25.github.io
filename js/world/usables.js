/* ============================================================
   SPARSH HQ — usables.js : furniture with moving parts. Each builder hands its hotspot a `rig`
   (the bits that move and where to hold them) for the scripts in things.js.
   ============================================================ */
"use strict";
{
  const PI = Math.PI, HP = PI / 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), grp = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const wood = () => Look.pbr("walnut", null, { rough: 0.4 }), brass = () => Kit.metal(0xb98a45, 0.28), scale = (a, s) => a.map((q) => [q[0] * s, q[1] * s]);

  Object.assign(Kit, {
    /* a real endgame: white to move, mate in three. Pieces stand on their own feet so they can be moved */
    chessTable(F, x, z) {
      const g = Kit.grp(F, x, z, 0.3), top = 0.86, w = wood(), s = 0.0575;
      Kit.L(g, [[0, 0], [0.36, 0], [0.38, 0.012], [0.38, 0.03], [0.36, 0.042], [0, 0.042]], w, 0, top - 0.042, 0, { seg: 64 });
      Kit.L(g, [[0.23, 0], [0.235, 0.015], [0.12, 0.04], [0.045, 0.09], [0.035, 0.4], [0.05, 0.62], [0.03, 0.7], [0.12, top - 0.05]], w, 0, 0, 0, { seg: 40 });
      Kit.B(g, 0.52, 0.018, 0.52, Kit.M(0x2a1a10, { rough: 0.3 }), 0, top + 0.009, 0, { r: 0.004 });
      const board = Kit.poster(F, 0.46, 0.46, (c, W, H) => {
        for (let r = 0; r < 8; r++) for (let i = 0; i < 8; i++) { c.fillStyle = (r + i) % 2 ? "#4a2e1c" : "#dcc49a"; c.fillRect(i * W / 8, r * H / 8, W / 8, H / 8); for (let k = 0; k < 14; k++) { c.globalAlpha = 0.06; c.fillStyle = k % 2 ? "#000" : "#fff"; c.fillRect(i * W / 8, r * H / 8 + Math.random() * H / 8, W / 8, 1.5); } c.globalAlpha = 1; }
      }, 0, top + 0.0185, 0, 0, { parent: g, px: 512, lit: true, decor: false });
      board.rotation.x = -HP; board.material.roughness = 0.35;
      const mats = [Kit.M(0xeadcbc, { rough: 0.32 }), Kit.M(0x231713, { rough: 0.28 })], foot = [[0, 0], [0.019, 0], [0.02, 0.004], [0.014, 0.01], [0.011, 0.016]], tall = { P: 0.049, R: 0.053, N: 0.062, Q: 0.089, K: 0.1 };
      const kinds = {
        P: [[0.007, 0.026], [0.011, 0.029], [0.006, 0.031], [0.0098, 0.038], [0.0072, 0.046], [0, 0.049]],
        R: [[0.009, 0.036], [0.0135, 0.04], [0.0135, 0.053], [0.0095, 0.053], [0.0095, 0.048], [0, 0.048]],
        Q: [[0.008, 0.055], [0.013, 0.06], [0.008, 0.063], [0.0145, 0.079], [0.0095, 0.08], [0.0045, 0.086], [0, 0.089]],
        K: [[0.009, 0.058], [0.014, 0.064], [0.009, 0.068], [0.0135, 0.081], [0.009, 0.085], [0, 0.085]],
        N: [[0.01, 0.022], [0, 0.022]],
      };
      const y0 = top + 0.019, sq = (q) => V((q.charCodeAt(0) - 97 - 3.5) * s, y0, (3.5 - (+q[1] - 1)) * s), men = {};
      const man = (k, q, b, id) => {
        const o = grp(g, 0, 0, 0), m = mats[b ? 1 : 0], f = b ? 1 : -1; o.position.copy(sq(q)); Kit.L(o, foot.concat(kinds[k]), m, 0, 0, 0, { seg: 24 });
        if (k === "K") { Kit.B(o, 0.004, 0.017, 0.004, m, 0, 0.092, 0, { r: 0.001 }); Kit.B(o, 0.012, 0.004, 0.004, m, 0, 0.0925, 0, { r: 0.001 }); }
        if (k === "N") { Kit.B(o, 0.013, 0.034, 0.02, m, 0, 0.036, -f * 0.001, { r: 0.004, rx: f * 0.28 }); Kit.B(o, 0.012, 0.014, 0.031, m, 0, 0.054, f * 0.008, { r: 0.004, rx: f * 0.35 }); for (const e of [-1, 1]) Kit.B(o, 0.003, 0.009, 0.004, m, e * 0.0035, 0.064, -f * 0.003, { r: 0.001 }); }
        o.userData.h = tall[k]; men[id || k + q] = Acts.keep(o); return o;
      };
      for (const q of ["a2", "f2", "g2", "h2"]) man("P", q, 0); for (const q of ["a7", "b7", "g7", "h7"]) man("P", q, 1);
      man("K", "g1", 0, "wK"); man("Q", "c4", 0, "wQ"); man("N", "f7", 0, "wN"); man("K", "g8", 1, "bK"); man("R", "e8", 1, "bR"); man("Q", "a5", 1, "bQ");
      Kit.collide(F, x, z, 0.72, 0.72, 0);
      Kit.hot(F, { x, z, y: 1.55, r: 1.5, label: "White to move — mate in three", node: g, act: "chess", rig: { g, sq, men, step: 0, spot: { x: x + Math.sin(0.3) * 0.58, z: z + Math.cos(0.3) * 0.58, ry: U.wrap(0.3 + PI) },
        /* every piece slides back to where the puzzle starts */
        reset() { const R = this; if (R.resetting || !R.step) return; R.resetting = true; const from = Object.values(men).map((o) => [o, o.position.clone(), o.quaternion.clone(), o.userData.home]).filter((q) => q[1].distanceTo(q[3].p) > 0.002 || q[2].angleTo(q[3].q) > 0.01); Acts.loose((function* () { yield* Acts.run(1, (e) => { for (const [o, p, q, h] of from) { o.position.lerpVectors(p, h.p, e); o.position.y += Math.sin(e * PI) * 0.05; o.quaternion.slerpQuaternions(q, h.q, e); } }); R.step = 0; R.resetting = false; })()); } }, fn: () => {} });
    },

    /* a cup you can lift off its plinth */
    trophy(F, x, z, o = {}) {
      const s = o.scale || 1, g = Kit.grp(F, x, z, 0), gold = Kit.metal(0xd2a03e, 0.2);
      Kit.B(g, 0.52 * s, 0.95 * s, 0.52 * s, o.ped || Look.mat("marble", 0x1a1714, { v: "rgba(217,164,65,A)", rough: 0.2, tile: 1, env: 1.4 }), 0, 0.475 * s, 0, { r: 0.02 });
      const cup = grp(g, 0, 0.95 * s, 0); Kit.B(cup, 0.2 * s, 0.09 * s, 0.2 * s, Kit.M(0x1a1612, { rough: 0.3 }), 0, 0.045 * s, 0, { r: 0.008 }); Kit.B(cup, 0.11 * s, 0.035 * s, 0.004, gold, 0, 0.045 * s, 0.101 * s, { r: 0.001, cast: false });
      Kit.L(cup, scale([[0, 0], [0.075, 0], [0.078, 0.008], [0.04, 0.03], [0.022, 0.06], [0.034, 0.085], [0.022, 0.11], [0.03, 0.14], [0.085, 0.17], [0.135, 0.23], [0.158, 0.32], [0.166, 0.39], [0.172, 0.395], [0.164, 0.4], [0.15, 0.33], [0.12, 0.25], [0, 0.2]], s), gold, 0, 0.09 * s, 0, { seg: 48 });
      for (const q of [-1, 1]) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.158, 0.44], [0.235, 0.45], [0.25, 0.37], [0.2, 0.28], [0.125, 0.29]].map((a) => V(q * a[0] * s, a[1] * s, 0))), 26, 0.0115 * s, 10, false), gold); m.castShadow = true; cup.add(m); }
      Kit.light(F, x, 2.3, z + 0.3, 0xffe6b0, 0.7, 3.5); Kit.collide(F, x, z, 0.6 * s, 0.6 * s, 0);
      if (o.story) Kit.hot(F, { x, z, y: 1.9 * s, r: 1.8, label: o.label || "Trophy", node: g, ref: o.ref, act: "trophy", rig: { cup, s }, fn: () => { AudioSys.sfx("open"); if (o.ref) UI.panel(o.ref); else UI.story(o.label, o.story); } });
      return g;
    },

    football(F, x, z) {
      const tex = Kit.canvasTex(512, 256, (c, w, h) => {
        c.fillStyle = "#f2f1ec"; c.fillRect(0, 0, w, h);
        for (const [u, v] of [[0, 0.5], [0.2, 0.32], [0.4, 0.32], [0.6, 0.32], [0.8, 0.32], [1, 0.32], [0.1, 0.68], [0.3, 0.68], [0.5, 0.68], [0.7, 0.68], [0.9, 0.68], [0, 0.32]]) {
          const X = u * w, Y = v * h, k = 1 / Math.max(0.35, Math.sin(v * PI)), at = (i, r) => { const a = i * 1.2566 - 1.57; return [X + Math.cos(a) * r * k, Y + Math.sin(a) * r]; };
          c.fillStyle = "#15171c"; c.beginPath(); for (let i = 0; i < 5; i++) c.lineTo(...at(i, 25)); c.closePath(); c.fill(); c.strokeStyle = "rgba(30,30,34,.55)"; c.lineWidth = 2; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(...at(i, 25)); c.lineTo(...at(i, 48)); c.stroke(); }
        }
        c.fillStyle = "#15171c"; c.fillRect(0, 0, w, 20); c.fillRect(0, h - 20, w, 20);
      });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 24), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 })); ball.position.set(x, 0.11, z); ball.castShadow = true; F.group.add(ball); Acts.keep(ball);
      Kit.hot(F, { x, z, y: 0.8, r: 1.6, label: "⚽ Take the shot", node: ball, act: "kick", rig: { ball, F, r: 0.11 }, fn: () => UI.say(CONTENT.texts.football) });
    },
  });

  Object.assign(Dress, {
    /* the goal: a net that takes the ball. Faces along `ry` */
    goal(F, x, z, ry) {
      const g = Kit.grp(F, x, z, ry), W = 2.2, H = 1.25, X = W / 2, white = Kit.M(0xf2f2ee, { rough: 0.3 }), grey = Kit.M(0xb9bcc2, { rough: 0.4 });
      const pole = (a, b, r, m) => { const d = V(...b).sub(V(...a)), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 14), m); o.position.copy(V(...a)).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); };
      for (const s of [-X, X]) { pole([s, 0, 0], [s, H, 0], 0.035, white); pole([s, H, 0], [s, H - 0.05, -0.34], 0.014, grey); pole([s, H - 0.05, -0.34], [s, 0.015, -0.9], 0.014, grey); pole([s, 0.015, 0], [s, 0.015, -0.9], 0.014, grey); }
      pole([-X - 0.035, H, 0], [X + 0.035, H, 0], 0.035, white); pole([-X, 0.015, -0.9], [X, 0.015, -0.9], 0.014, grey);
      const tex = Kit.canvasTex(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.strokeStyle = "rgba(255,255,255,.92)"; c.lineWidth = 5; c.strokeRect(0, 0, 64, 64); }); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9 });
      const sheet = (nu, nv, f, ru, rv) => { const geo = new THREE.PlaneGeometry(1, 1, nu, nv), P = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < P.count; i++) { const u = uv.getX(i), v = uv.getY(i), p = f(u, v); P.setXYZ(i, p[0], p[1], p[2]); uv.setXY(i, u * ru, v * rv); } geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; m.frustumCulled = false; g.add(m); return m; };
      const prof = (v) => (v < 0.24 ? [H - 0.05 * v / 0.24, -0.34 * v / 0.24] : [(H - 0.05) * (1 - (v - 0.24) / 0.76) + 0.01, -0.34 - 0.56 * (v - 0.24) / 0.76]);
      const net = sheet(26, 20, (u, v) => { const [y, d] = prof(v), sag = Math.sin(u * PI) * Math.sin(v * PI); return [(u - 0.5) * W, y - sag * 0.03, d - sag * 0.05]; }, 20, 15); for (const s of [-X, X]) sheet(6, 8, (u, v) => { const [y, d] = prof(v); return [s, y, d * u]; }, 7, 12);
      const P = net.geometry.attributes.position, base = P.array.slice(), hit = { t: 9, x: 0, y: 0, k: 0 };
      F.dynamic.push({ update(dt) { if (hit.t > 2.2) return; hit.t += dt; const a = hit.k * Math.exp(-hit.t * 2.6) * Math.cos(hit.t * 9) * Math.min(1, hit.t * 14); for (let i = 0; i < P.count; i++) P.setZ(i, base[i * 3 + 2] - Math.exp(-((base[i * 3] - hit.x) ** 2 + (base[i * 3 + 1] - hit.y) ** 2) * 5) * a); P.needsUpdate = true; } });
      Kit.colLocal(F, g, 0, -0.45, W + 0.1, 0.95); F.goal = { g, W, H, hit: (lx, ly, k = 0.34) => Object.assign(hit, { t: 0, x: lx, y: ly, k }) }; return g;
    },

    /* a brass refractor on a wooden tripod; the eyepiece is at the back of `rig.tube` */
    telescope(F, x, z, ry) {
      const g = Kit.grp(F, x, z, ry), w = wood(), b = brass(), black = Kit.M(0x17181c, { rough: 0.35, metal: 0.4 }), hub = 1.5;
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52, d = V(Math.sin(a) * 0.5, -hub, Math.cos(a) * 0.5), m = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.012, d.length(), 14), w); m.position.set(d.x / 2, hub + d.y / 2, d.z / 2); m.quaternion.setFromUnitVectors(V(0, -1, 0), d.clone().normalize()); m.castShadow = true; g.add(m); Kit.S(g, 0.017, b, d.x, 0.012, d.z); }
      Kit.L(g, [[0, 0], [0.05, 0], [0.055, 0.02], [0.04, 0.05], [0.024, 0.07], [0.024, 0.15], [0, 0.15]], b, 0, hub - 0.03, 0, { seg: 30 });
      const tube = grp(g, 0, 1.7, 0), T = grp(tube, 0, 0, 0); tube.rotation.x = 0.17; T.rotation.x = -HP;      // built pointing up, then laid along −z
      Kit.L(T, [[0.05, -0.3], [0.053, -0.29], [0.053, 0.5], [0.05, 0.5]], black, 0, 0, 0, { seg: 40 }); Kit.L(T, [[0.054, 0.47], [0.066, 0.48], [0.066, 0.66], [0.07, 0.665], [0.07, 0.68], [0.06, 0.68], [0.06, 0.5]], b, 0, 0, 0, { seg: 40 }); Kit.L(T, [[0, 0.62], [0.06, 0.62]], Kit.M(0x223044, { rough: 0.05, env: 2.5 }), 0, 0, 0, { seg: 30 });
      for (const y of [-0.3, -0.02, 0.2]) Kit.L(T, [[0.053, 0], [0.058, 0.003], [0.058, 0.02], [0.053, 0.023]], b, 0, y, 0, { seg: 40 });
      Kit.L(T, [[0, -0.52], [0.012, -0.52], [0.021, -0.515], [0.021, -0.47], [0.016, -0.465], [0.016, -0.44], [0.026, -0.435], [0.026, -0.33], [0.05, -0.3]], b, 0, 0, 0, { seg: 34 });
      for (const s of [-1, 1]) Kit.C(T, 0.018, 0.018, 0.014, b, s * 0.038, -0.38, 0, { rz: HP, seg: 22 });
      const fs = grp(T, 0, 0, 0.085); Kit.L(fs, [[0.011, -0.18], [0.014, -0.17], [0.012, -0.1], [0.012, 0.08], [0.017, 0.1], [0.017, 0.16]], b, 0, 0, 0, { seg: 20 }); for (const y of [-0.06, 0.06]) Kit.B(fs, 0.008, 0.01, 0.05, b, 0, y, -0.025, { r: 0.002 });
      Kit.collide(F, x, z, 0.62, 0.62); const S = { x: x + Math.sin(ry) * 0.66, z: z + Math.cos(ry) * 0.66, ry: U.wrap(ry + PI) };
      Kit.hot(F, { x: S.x, z: S.z, y: 2.15, r: 1.6, label: "Look through the telescope", act: "telescope", rig: { g, tube, spot: S }, fn: () => UI.say("A gap in the rain clouds, and there it is: 384,400 km away. Round-trip latency, 2.56 seconds. He'd still put a cache in front of it.") });
    },

    /* a lit glass case: three cups on plinths, a signed ball on the shelf */
    trophyCabinet(F, x, z, ry) {
      const g = Kit.grp(F, x, z, ry), w = wood(), b = brass(), glass = Kit.glassM(0xdfeeff, 0.1), W = 1.6, D = 0.5, y0 = 0.72, y1 = 2.1, ym = (y0 + y1) / 2;
      Kit.B(g, W, y0, D, w, 0, y0 / 2, 0, { r: 0.012 }); Kit.B(g, W + 0.05, 0.035, D + 0.05, w, 0, y0 + 0.012, 0, { r: 0.008 }); Kit.B(g, W + 0.05, 0.06, D + 0.05, w, 0, y1 + 0.03, 0, { r: 0.01 }); for (const s of [-0.06, 0.06]) Kit.S(g, 0.014, b, s, 0.42, D / 2 + 0.012);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) Kit.B(g, 0.022, y1 - y0, 0.022, b, sx * (W / 2 - 0.011), ym, sz * (D / 2 - 0.011), { r: 0.003 });
      Kit.B(g, W - 0.05, y1 - y0 - 0.04, 0.008, glass, 0, ym + 0.01, D / 2 - 0.012, { cast: false }); for (const s of [-1, 1]) Kit.B(g, 0.008, y1 - y0 - 0.04, D - 0.05, glass, s * (W / 2 - 0.012), ym + 0.01, 0, { cast: false }); Kit.B(g, W - 0.05, 0.012, D - 0.06, Kit.glassM(0xdfeeff, 0.2), 0, 1.5, 0, { cast: false });
      const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.95, 0.7), toneMapped: false }); Kit.B(g, W - 0.12, 0.008, 0.02, led, 0, y1 - 0.004, D / 2 - 0.05, { r: 0.002, cast: false }); const cups = [], gold = Kit.metal(0xd2a03e, 0.18), silver = Kit.metal(0xd6dade, 0.16);
      for (const [cx, s, m] of [[-0.5, 1, gold], [0, 1.25, silver], [0.5, 1, gold]]) {
        Kit.L(g, [[0, 0], [0.11, 0], [0.11, 0.05], [0, 0.05]], Kit.M(0x3a0d14, { rough: 0.95 }), cx, y0 + 0.03, 0, { seg: 32 }); const c = grp(g, cx, y0 + 0.08, 0);
        Kit.L(c, scale([[0, 0], [0.06, 0], [0.062, 0.008], [0.03, 0.03], [0.018, 0.08], [0.028, 0.1], [0.018, 0.12], [0.06, 0.16], [0.095, 0.24], [0.105, 0.33], [0.11, 0.335], [0.1, 0.335], [0.08, 0.24], [0, 0.18]], s), m, 0, 0, 0, { seg: 40 }); for (const q of [-1, 1]) Kit.T(c, 0.045 * s, 0.006 * s, m, q * 0.115 * s, 0.26 * s, 0, { cast: false }); cups.push(c);
      }
      const ball = grp(g, 0, 1.63, 0), skin = Kit.canvasTex(256, 128, (c, W2, H2) => { c.fillStyle = "#efeee8"; c.fillRect(0, 0, W2, H2); c.fillStyle = "#1a2c5a"; for (let i = 0; i < 10; i++) { c.beginPath(); c.arc((i * 53) % W2, 30 + (i * 37) % 70, 11, 0, 7); c.fill(); } c.strokeStyle = "#111"; c.lineWidth = 1.6; for (let i = 0; i < 7; i++) { const X = 20 + i * 34, Y = 60 + (i % 3) * 16; c.beginPath(); c.moveTo(X, Y); c.bezierCurveTo(X + 6, Y - 12, X + 10, Y + 8, X + 24, Y - 4); c.stroke(); } });
      { const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 20), new THREE.MeshStandardMaterial({ map: skin, roughness: 0.4 })); m.castShadow = true; ball.add(m); } Kit.T(g, 0.06, 0.006, b, 0, 1.525, 0, { rx: HP, cast: false });
      const lamp = Kit.light(F, x + Math.sin(ry) * 0.5, 1.9, z + Math.cos(ry) * 0.5, 0xffe6b0, 0.9, 3), l0 = lamp.intensity; let on = 0, want = 0;
      F.dynamic.push({ update(dt) { on = U.damp(on, want, 5, dt); if (on < 0.002 && !want) return; led.color.setRGB(1.1 + 0.9 * on, 0.95 + 0.75 * on, 0.7 + 0.5 * on); lamp.intensity = l0 * (1 + 0.55 * on); cups.forEach((c, i) => { c.rotation.y += dt * on * (i % 2 ? -0.9 : 0.9); }); ball.rotation.y += dt * on * 0.7; } });
      Kit.colLocal(F, g, 0, 0, W + 0.1, D + 0.1); const S = { x: x + Math.sin(ry) * 0.72, z: z + Math.cos(ry) * 0.72, ry: U.wrap(ry + PI) };
      Kit.hot(F, { x: S.x, z: S.z, y: 2.45, r: 1.8, label: "The trophy cabinet", act: "cabinet", rig: { g, spot: S, glow: (k) => { want = k; } }, fn: () => UI.say("Three small cups and a ball signed by the whole squad. The cabinet is locked. The key is ‘ship it’.") });
    },

    /* a bellhop's cart: brass hoop, carpet deck, cases that settle when it moves */
    luggageCart(F, x, z, ry) {
      const g = Kit.grp(F, x, z, ry), b = brass(), rub = Kit.M(0x1a1a1e, { rough: 0.8 }), wheels = [], cases = grp(g, 0, 0.255, 0), hide = (c) => Look.pbr("leather", c);
      Kit.B(g, 1.16, 0.05, 0.62, b, 0, 0.2, 0, { r: 0.02 }); Kit.B(g, 1.1, 0.035, 0.56, Look.pbr("carpet", 0x6a1c28), 0, 0.236, 0, { r: 0.012 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const q = grp(g, sx * 0.48, 0.075, sz * 0.24); Kit.C(q, 0.075, 0.075, 0.03, rub, 0, 0, 0, { rx: HP, seg: 26 }); Kit.C(q, 0.035, 0.035, 0.034, b, 0, 0, 0, { rx: HP, seg: 18, cast: false }); wheels.push(q); Kit.C(g, 0.01, 0.01, 0.1, b, sx * 0.48, 0.14, sz * 0.24, { seg: 8, cast: false }); }
      { const pts = [V(-0.54, 0.2, 0), V(-0.54, 0.9, 0), V(-0.54, 1.42, 0)]; for (let i = 1; i < 12; i++) { const a = PI - i / 12 * PI; pts.push(V(Math.cos(a) * 0.54, 1.42 + Math.sin(a) * 0.46, 0)); } pts.push(V(0.54, 1.42, 0), V(0.54, 0.9, 0), V(0.54, 0.2, 0)); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), 70, 0.021, 12, false), b); m.castShadow = true; g.add(m); Kit.S(g, 0.032, b, 0, 1.9, 0); }
      const bag = (w, h, d, col, px, py, pz, r, flat) => {
        const o = grp(cases, px, py + h / 2, pz); o.rotation.y = r; Kit.B(o, w, h, d, hide(col), 0, 0, 0, { r: 0.028 }); for (const s of [-0.28, 0.28]) Kit.B(o, 0.028, h + 0.006, d + 0.006, hide(0x2a1a10), s * w, 0, 0, { r: 0.006, cast: false });
        if (flat) Kit.B(o, 0.1, 0.018, 0.03, b, 0, 0, d / 2 + 0.012, { r: 0.004, cast: false }); else { Kit.T(o, 0.05, 0.009, hide(0x2a1a10), 0, h / 2 + 0.005, 0, { cast: false }); for (const s of [-1, 1]) Kit.B(o, 0.022, 0.03, 0.01, b, s * w * 0.36, h * 0.28, d / 2 + 0.005, { r: 0.002, cast: false }); } return o;
      };
      const cs = [bag(0.7, 0.22, 0.46, 0x7a4a26, -0.1, 0, 0, 0.03, 1), bag(0.56, 0.19, 0.38, 0x2b3f52, -0.14, 0.222, 0.01, -0.08, 1), bag(0.36, 0.26, 0.22, 0x5a1f1c, -0.12, 0.414, 0, 0.14, 0), bag(0.17, 0.44, 0.4, 0x23262b, 0.38, 0, 0, -0.04, 0)], tag = grp(cs[2], 0.13, 0.08, 0.125);
      Kit.B(tag, 0.045, 0.075, 0.003, Kit.M(0xf0e6cc, { rough: 0.8 }), 0, -0.05, 0, { r: 0.002, cast: false });
      let v = 0, last = 0, sw = 0, sv = 0;      // `cases.userData.roll` is how far it has been pushed along its length
      F.dynamic.push({ update(dt) {
        const p = cases.userData.roll || 0, h = Math.max(dt, 1e-3), vel = (p - last) / h, acc = (vel - v) / h; v = vel; if (p !== last) for (const q of wheels) q.rotation.z -= (p - last) / 0.075; last = p;
        sv += (-90 * sw - 7 * sv - U.clamp(acc, -8, 8) * 0.32) * dt; sw += sv * dt; if (Math.abs(sw) + Math.abs(sv) < 1e-4) return;
        cs[1].rotation.z = sw * 0.35; cs[2].rotation.z = sw * 0.8; cs[2].position.x = -0.12 - sw * 0.05; cs[3].rotation.z = sw * 0.5; tag.rotation.z = sw * 4;
      } });
      Acts.keep(g); Kit.colLocal(F, g, 0, 0, 1.25, 0.7);
      Kit.hot(F, { x, z, y: 2.15, r: 1.7, label: "A luggage cart", act: "cart", rig: { g, cases, ry }, fn: () => UI.say("Someone checked in for a very long stay. The tag says: ‘Senior Engineer — indefinite.’") });
    },

    /* an upright with all eighty-eight keys, and a bench that slides out */
    piano(F, x, z, ry) {
      const g = Kit.grp(F, x, z, ry), blk = Kit.M(0x0d0b0b, { rough: 0.12, env: 1.7 }), b = brass(), Kw = 0.0236, N = 52, y = 0.715, zk = 0.2;
      Kit.B(g, 1.5, 1.2, 0.34, blk, 0, 0.62, -0.18, { r: 0.015 }); Kit.B(g, 1.54, 0.03, 0.4, blk, 0, 1.23, -0.17, { r: 0.01 }); Kit.B(g, 1.5, 0.08, 0.38, blk, 0, 0.655, 0.12, { r: 0.012 });
      for (const s of [-1, 1]) { Kit.B(g, 0.11, 0.11, 0.36, blk, s * 0.69, 0.74, 0.12, { r: 0.02 }); Kit.L(g, [[0.03, 0], [0.032, 0.03], [0.022, 0.08], [0.034, 0.5], [0.04, 0.62]], blk, s * 0.68, 0, 0.24, { seg: 26 }); }
      Kit.B(g, 1.26, 0.15, 0.018, blk, 0, 0.815, 0.045, { r: 0.004, rx: -0.22 }); Kit.B(g, 1.24, 0.012, 0.03, Look.pbr("felt", 0x5a1118), 0, y + 0.022, 0.108, { cast: false }); Kit.B(g, 0.62, 0.02, 0.05, blk, 0, 0.93, 0.03, { r: 0.004 }); for (const s of [-1, 0, 1]) Kit.B(g, 0.035, 0.012, 0.11, b, s * 0.09, 0.06, 0.03, { r: 0.005 });
      const sheet = Kit.poster(F, 0.42, 0.3, (c, w, h) => {
        c.fillStyle = "#f4eedd"; c.fillRect(0, 0, w, h); c.strokeStyle = "#cbbf9f"; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke(); c.fillStyle = c.strokeStyle = "#2a2018";
        for (let p = 0; p < 2; p++) for (let r = 0; r < 5; r++) { const X = w * (0.05 + p * 0.5), Y = h * (0.14 + r * 0.17); c.lineWidth = 1; for (let l = 0; l < 5; l++) { c.beginPath(); c.moveTo(X, Y + l * 6); c.lineTo(X + w * 0.4, Y + l * 6); c.stroke(); } for (let n = 0; n < 11; n++) { const nx = X + 14 + n * w * 0.034, ny = Y + 24 - ((n * 7 + r * 5 + p * 3) % 9) * 3; c.beginPath(); c.ellipse(nx, ny, 4, 3, -0.3, 0, 7); c.fill(); c.beginPath(); c.moveTo(nx + 3.6, ny); c.lineTo(nx + 3.6, ny - 19); c.stroke(); } }
      }, 0, 1.08, 0.045, 0, { parent: g, px: 768, lit: true, decor: false }); sheet.rotation.x = -0.16;
      const wm = new THREE.InstancedMesh(new THREE.BoxGeometry(Kw - 0.0012, 0.018, 0.145), Kit.M(0xf6f3ea, { rough: 0.22 }), N), bm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0115, 0.014, 0.092), Kit.M(0x0b0a0a, { rough: 0.25 }), 36), o = new THREE.Object3D(), keys = {}; for (const m of [wm, bm]) { m.receiveShadow = true; m.frustumCulled = false; g.add(m); }
      let wi = 0, bi = 0; for (let m = 21; m <= 108; m++) { const black = [1, 3, 6, 8, 10].includes(m % 12), kx = (wi - N / 2 + (black ? 0 : 0.5)) * Kw; keys[m] = { black, i: black ? bi++ : wi++, x: kx, d: 0, w: 0 }; }
      const put = (k) => { o.position.set(k.x, k.black ? y + 0.021 - k.d * 0.6 : y + 0.009 - k.d, k.black ? zk - 0.027 : zk); o.rotation.set(k.d * 5, 0, 0); o.updateMatrix(); (k.black ? bm : wm).setMatrixAt(k.i, o.matrix); }; for (const m in keys) put(keys[m]);
      let busy = 0; F.dynamic.push({ update(dt) { if (busy <= 0) return; busy -= dt; for (const m in keys) { const k = keys[m]; if (!k.d && !k.w) continue; k.w = Math.max(0, k.w - dt); k.d = U.damp(k.d, k.w > 0 ? 0.009 : 0, k.w > 0 ? 45 : 22, dt); if (!k.w && k.d < 1e-4) k.d = 0; put(k); } wm.instanceMatrix.needsUpdate = bm.instanceMatrix.needsUpdate = true; } });
      const bench = grp(g, 0, 0, 0.74); Kit.B(bench, 0.76, 0.07, 0.33, blk, 0, 0.425, 0, { r: 0.01 }); Kit.B(bench, 0.72, 0.05, 0.3, hideOf(0x1b1514), 0, 0.475, 0, { r: 0.022 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) Kit.C(bench, 0.02, 0.014, 0.4, blk, sx * 0.33, 0.2, sz * 0.12, { seg: 14 });
      Kit.colLocal(F, g, 0, -0.04, 1.56, 0.72); Kit.colLocal(F, g, 0, 0.74, 0.76, 0.3); const S = { x: x + Math.sin(ry) * 0.74, z: z + Math.cos(ry) * 0.74 };
      Kit.hot(F, { x: S.x, z: S.z, y: 1.75, r: 1.7, label: "Play the piano", act: "piano", rig: { g, F, bench, x: S.x, z: S.z, ry: U.wrap(ry + PI), y: 0.5, keyY: y + 0.02, zk, key: (m) => keys[m], press: (m, s) => { keys[m].w = s; busy = Math.max(busy, s + 1.5); } }, fn: () => {} }); return g;
    },

    /* the match on the big screen: it plays the goal when you stop to watch */
    tvMatch(F, x, y, z, ry, o) {
      const nx = Math.sin(ry), nz = Math.cos(ry), st = { t: -1 }, k = (a, b, t) => U.clamp((t - a) / (b - a), 0, 1), S = (t) => t * t * (3 - 2 * t); Kit.B(F.group, 1.95, 1.15, 0.06, Kit.M(0x0c0d10, { rough: 0.25, metal: 0.4 }), x, y, z, { ry, r: 0.03 });
      const run = [[0.42, 0.55, 0], [0.55, 0.3, 0.7], [0.74, 0.16, 1.4], [0.86, 0.24, 1.9], [0.9, 0.58, 2.35], [1.012, 0.47, 2.62]];      // won in midfield, wide, squared, finished
      Kit.screen(F, 1.85, 1.05, (c, w, h, t) => {
        t = t || 0; const g = st.t, on = g >= 0, done = on && g > 2.62, px = (u) => w * (0.04 + 0.92 * u), py = (v) => h * (0.08 + 0.84 * v); for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? "#1d6432" : "#227439"; c.fillRect(i * w / 10, 0, w / 10 + 1, h); }
        c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 3; c.strokeRect(px(0), py(0), w * 0.92, h * 0.84); c.beginPath(); c.moveTo(w / 2, py(0)); c.lineTo(w / 2, py(1)); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, h * 0.14, 0, 7); c.stroke(); for (const u of [0, 0.85]) c.strokeRect(px(u), py(0.24), w * 0.138, h * 0.437); for (const u of [0, 0.94]) c.strokeRect(px(u), py(0.38), w * 0.055, h * 0.2);
        c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(px(1), py(0.42), 7, h * 0.134); c.fillRect(px(0) - 7, py(0.42), 7, h * 0.134);
        let bx = 0.5 + Math.sin(t * 0.7) * 0.22, by = 0.5 + Math.sin(t * 1.1) * 0.25; if (on) { let i = 0; while (i < run.length - 2 && g > run[i + 1][2]) i++; const A = run[i], B = run[i + 1], q = S(k(A[2], B[2], g)); bx = U.lerp(A[0], B[0], q); by = U.lerp(A[1], B[1], q); }
        for (let i = 0; i < 20; i++) {
          const home = i < 10, hx = home ? 0.3 + (i % 5) * 0.11 : 0.52 + (i % 5) * 0.1, hy = 0.12 + ((i * 37) % 80) / 100, pull = on ? 0.45 * k(0, 2, g) : 0.16, u = U.lerp(hx, bx + (home ? -0.05 : 0.03) + Math.sin(i * 2.4) * 0.12, pull) + Math.sin(t * 0.9 + i) * 0.012, v = U.lerp(hy, by + Math.cos(i * 1.7) * 0.22, pull) + Math.cos(t * 0.8 + i * 2) * 0.015;
          c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(px(u) + 3, py(v) + 6, 8, 4, 0, 0, 7); c.fill(); c.fillStyle = home ? "#f7f7f4" : "#23306e"; c.beginPath(); c.arc(px(u), py(v), 7.5, 0, 7); c.fill(); c.strokeStyle = home ? "#c9a227" : "#a8283c"; c.lineWidth = 2.5; c.stroke();
        }
        c.fillStyle = "#fff"; c.beginPath(); c.arc(px(bx), py(by) - (on ? Math.abs(Math.sin(g * 5)) * 4 : 0), 4.6, 0, 7); c.fill();
        c.fillStyle = "rgba(6,8,14,.82)"; c.fillRect(10, 10, 226, 32); c.fillStyle = "#fff"; c.font = `700 19px ${Kit.FONT}`; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(`RMA ${done ? 3 : 2} – 1 FCB   87'`, 20, 27);
        if (done) { const e = S(k(2.62, 3, g)); c.fillStyle = `rgba(201,162,39,${0.88 * e})`; c.fillRect(0, h * 0.36, w * e, h * 0.28); c.fillStyle = "#10131c"; c.font = `800 ${h * 0.2}px ${Kit.FONT}`; c.textAlign = "center"; if (e > 0.6) c.fillText("GOAL!", w / 2, h * 0.51); }
      }, x + nx * 0.035, y, z + nz * 0.035, ry, { fps: 24, px: 640, glow: 1.1 });
      F.dynamic.push({ update(dt) { if (st.t >= 0) { st.t += dt; if (st.t > 8) st.t = -1; } } }); Kit.light(F, x + nx * 1.2, y, z + nz * 1.2, 0x7ae582, 1.0, 4);
      Kit.hot(F, { x: x + nx * 1.9, z: z + nz * 1.9, y: y + 0.95, r: 2.0, label: "El Clásico replay", act: "tv", rig: { st, at: { x, y, z }, seat: o.seat }, fn: () => UI.say("87th minute. 3–1. He's watched this replay forty-one times. It gets better every time.") });
    },

    /* « The Founder's First Debugger »: a rubber duck in a ruff, painted stroke by stroke from a lit model of itself */
    duckPortrait(F, x, y, z, ry, w = 1.6, h = 2.0) {
      const g = Kit.grp(F, x, z, ry, y), R = Kit.seeded(3, 7), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), sun = V(-0.62, -0.62, 0.52).normalize();
      const ball = (px, py, cx, cy, rx, r2) => { const u = (px - cx) / rx, v = (py - cy) / r2, d = u * u + v * v; if (d > 1) return null; const n = Math.sqrt(1 - d), l = Math.max(0, u * sun.x + v * sun.y + n * sun.z); return { l, a: Math.atan2(v / r2, u / rx) + HP }; };
      const shade = (px, py) => {      // px 0..1, py 0..1.25 → colour, and the way the brush runs
        let q = ball(px, py, 0.415, 0.395, 0.021, 0.025); if (q) return { c: q.l > 0.86 ? [255, 250, 235] : [16, 12, 10], a: 0, s: 0.4 };
        q = ball(px, py, 0.3, 0.475, 0.1, 0.034); if (q) return { c: mix([110, 38, 12], [242, 140, 44], q.l), a: q.a * 0.2, s: 0.6 };
        q = ball(px, py, 0.31, 0.5, 0.075, 0.024); if (q) return { c: mix([90, 28, 10], [205, 98, 30], q.l), a: 0, s: 0.6 };
        q = ball(px, py, 0.47, 0.43, 0.17, 0.165); if (q) return { c: mix([96, 58, 10], mix([228, 168, 32], [255, 236, 150], Math.max(0, q.l - 0.6) * 2.4), Math.pow(q.l, 0.8)), a: q.a, s: 1 };
        q = ball(px, py, 0.53, 0.615, 0.25, 0.062); if (q) { const a = Math.atan2((py - 0.6) * 3, px - 0.53), f = 0.5 + 0.5 * Math.sin(a * 26); return { c: mix([92, 84, 78], [246, 240, 226], (0.35 + 0.65 * q.l) * (0.55 + 0.45 * f)), a, s: 0.7 }; }
        q = ball(px, py, 0.86, 0.72, 0.085, 0.075); if (q) return { c: mix([84, 48, 10], [222, 160, 34], q.l), a: q.a, s: 0.9 };
        q = ball(px, py, 0.66, 0.79, 0.12, 0.085); if (q) return { c: mix([110, 66, 12], [240, 184, 48], q.l), a: q.a, s: 0.9 };
        q = ball(px, py, 0.57, 0.83, 0.33, 0.2); if (q) return { c: mix([74, 42, 10], [232, 172, 36], Math.pow(q.l, 0.85)), a: q.a, s: 1.1 };
        if (py > 0.98) { const r = Math.exp(-(((px - 0.55) / 0.3) ** 2)) * Math.max(0, 1 - (py - 0.98) * 6); return { c: mix([44, 20, 14], [120, 74, 22], r * 0.7 + (py - 0.98) * 0.1), a: 0, s: 1.4 }; }
        const l = Math.max(0, 1 - Math.hypot(px - 0.18, py - 0.25) * 1.05), t = Math.max(0, 1 - Math.hypot((px - 0.93) * 2.2, py - 0.42) * 2.2); return { c: mix(mix([22, 15, 12], [92, 62, 36], l), [30, 92, 58], t * 0.55), a: 0.7 + Math.sin(px * 9 + py * 5) * 0.7, s: 1.9 };
      };
      const t = Kit.canvasTex(640, 800, (c, W, H) => {
        c.fillStyle = "#1c130e"; c.fillRect(0, 0, W, H); c.lineCap = "round";
        for (const [n, len, wd] of [[1500, 46, 17], [3800, 22, 8], [3800, 11, 3.6]]) for (let i = 0; i < n; i++) { const px = R(), py = R() * 1.25, q = shade(px, py); if (wd > 10 && q.s < 0.9) continue; const j = 1 + (R() - 0.5) * 0.24, L = len * q.s * (0.6 + R() * 0.7) / 2; c.strokeStyle = `rgba(${q.c.map((v) => Math.round(U.clamp(v * j, 0, 255))).join(",")},.86)`; c.lineWidth = wd * Math.min(1.2, q.s) * (0.7 + R() * 0.6); const a = q.a + (R() - 0.5) * 0.35, X = px * W, Y = py * W; c.beginPath(); c.moveTo(X - Math.cos(a) * L, Y - Math.sin(a) * L); c.quadraticCurveTo(X, Y + (R() - 0.5) * 4, X + Math.cos(a) * L, Y + Math.sin(a) * L); c.stroke(); }
      });
      const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, normalMap: Look.tex("linen_n").clone() }); m.normalMap.repeat.set(3, 3.6); m.normalScale.setScalar(0.7); const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), f = Kit.metal(0x9a7436, 0.42), e = 0.085; pic.position.z = 0.03; pic.receiveShadow = true; g.add(pic);
      for (const q of [-1, 1]) { Kit.B(g, w + e * 2, e, 0.07, f, 0, q * (h / 2 + e / 2), 0.03, { r: 0.02 }); Kit.B(g, e, h, 0.07, f, q * (w / 2 + e / 2), 0, 0.03, { r: 0.02 }); } Kit.B(g, w + 0.05, h + 0.05, 0.02, Kit.M(0x120c08), 0, 0, 0.008); Kit.B(g, 0.3, 0.05, 0.012, brass(), 0, -h / 2 - e - 0.09, 0.012, { r: 0.004 }); F.decor.push(g); return g;
    },

    /* a tall leather chair on castors */
    deskChair(F, x, z, ry) {
      const g = Kit.grp(F, x, z, ry), L = hideOf(0x2a1912), dk = Kit.metal(0x1c1d21, 0.35), b = brass(); Kit.B(g, 0.52, 0.09, 0.5, L, 0, 0.405, 0, { r: 0.04 }); Kit.B(g, 0.46, 0.035, 0.44, L, 0, 0.45, 0.01, { r: 0.017 }); Kit.B(g, 0.44, 0.03, 0.4, dk, 0, 0.35, 0, { r: 0.01 });
      const bk = grp(g, 0, 0.5, -0.27); bk.rotation.x = -0.13; Kit.B(bk, 0.5, 0.72, 0.075, L, 0, 0.35, 0, { r: 0.036 }); for (let i = 0; i < 4; i++) Kit.B(bk, 0.43, 0.145, 0.03, L, 0, 0.1 + i * 0.158, 0.036, { r: 0.015 }); Kit.B(bk, 0.3, 0.13, 0.05, L, 0, 0.745, 0.02, { r: 0.024 }); Kit.B(g, 0.07, 0.2, 0.03, dk, 0, 0.42, -0.28, { r: 0.008 });
      for (const s of [-1, 1]) { Kit.B(g, 0.055, 0.03, 0.3, L, s * 0.295, 0.655, -0.02, { r: 0.014 }); Kit.B(g, 0.03, 0.22, 0.035, dk, s * 0.295, 0.54, -0.06, { r: 0.01 }); Kit.B(g, 0.06, 0.025, 0.035, dk, s * 0.265, 0.435, -0.06, { r: 0.008 }); }
      Kit.C(g, 0.028, 0.028, 0.24, b, 0, 0.23, 0, { seg: 18 }); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; Kit.B(g, 0.29, 0.03, 0.045, dk, Math.cos(a) * 0.15, 0.095, Math.sin(a) * 0.15, { ry: -a, r: 0.012 }); Kit.S(g, 0.029, Kit.M(0x101114, { rough: 0.5 }), Math.cos(a) * 0.285, 0.032, Math.sin(a) * 0.285); }
      Kit.collide(F, x, z, 0.5, 0.5); return A_keep(g);
    },

    /* a lectern with an open book, a page to sign and a pen that writes */
    guestBook(F, x, z, ry) {
      const g = Kit.grp(F, x, z, ry), w = wood(), b = brass(), slope = 0.3; Kit.L(g, [[0.21, 0], [0.215, 0.02], [0.15, 0.05], [0.05, 0.09], [0.036, 0.3], [0.05, 0.62], [0.034, 0.7], [0.06, 0.95], [0, 0.97]], w, 0, 0, 0, { seg: 44 });
      const top = grp(g, 0, 1.0, 0.01); top.rotation.x = slope; Kit.B(top, 0.66, 0.03, 0.46, w, 0, 0, 0, { r: 0.008 }); Kit.B(top, 0.66, 0.03, 0.02, w, 0, 0.022, 0.226, { r: 0.006 }); const bookL = hideOf(0x3a1016); Kit.B(top, 0.54, 0.012, 0.36, bookL, 0, 0.021, -0.01, { r: 0.004 });
      const leaf = (s) => { const geo = new THREE.PlaneGeometry(0.25, 0.33, 16, 1); geo.rotateX(-HP); const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const u = (P.getX(i) * s + 0.125) / 0.25; P.setY(i, 0.014 * Math.sin(Math.min(1, u * 1.9) * HP) * (1 - 0.55 * u) + 0.002); } geo.computeVertexNormals(); return geo; };
      const paper = (draw) => { const t = Kit.canvasTex(384, 507, (c, W, H) => { c.fillStyle = "#f3ead4"; c.fillRect(0, 0, W, H); c.strokeStyle = "rgba(120,96,60,.35)"; c.lineWidth = 1.5; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(30, 95 + i * 46); c.lineTo(W - 26, 95 + i * 46); c.stroke(); } draw(c, W, H); }); return t; };
      const hand_ = (c, X, Y, w2, seed) => { const R = Kit.seeded(seed, 4); c.strokeStyle = "#20315e"; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60; c.lineTo(X + u * w2 + Math.sin(i * 0.9 + seed) * 5, Y - 9 + Math.sin(i * (1.0 + 0.15 * R())) * (5 + 6 * Math.abs(Math.sin(i * 0.23 + seed)))); } c.stroke(); };
      const tl = paper((c, W) => { c.fillStyle = "#6b4a1e"; c.font = `600 30px ${Kit.FONT}`; c.textAlign = "center"; c.fillText("Visitors", W / 2, 58); for (let i = 0; i < 9; i++) hand_(c, 40, 92 + i * 46, 130 + ((i * 67) % 150), i + 2); }), tr = paper(() => {}), blank = document.createElement("canvas"); blank.width = 384; blank.height = 507; blank.getContext("2d").drawImage(tr._cv, 0, 0);
      const pages = [[-1, tl], [1, tr]].map(([s, t]) => { const m = new THREE.Mesh(leaf(s), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })); m.position.set(s * 0.127, 0.03, -0.01); m.receiveShadow = m.castShadow = true; top.add(m); return m; }); Kit.B(top, 0.012, 0.002, 0.42, Kit.M(0x8a1420, { rough: 0.8 }), 0.02, 0.046, 0.02, { r: 0.001, cast: false });
      const pen = grp(top, 0.285, 0.035, 0.0); pen.rotation.set(-HP, 0, 0.08); Kit.L(pen, [[0, 0], [0.0009, 0.002], [0.003, 0.016], [0.0042, 0.03], [0.0052, 0.034], [0.0055, 0.1], [0.0045, 0.145], [0, 0.148]], Kit.M(0x15161b, { rough: 0.2 }), 0, 0, 0, { seg: 16 }); Kit.C(pen, 0.0058, 0.0058, 0.006, b, 0, 0.085, 0, { seg: 14 }); Kit.L(pen, [[0, 0], [0.0011, 0.002], [0.0032, 0.016]], b, 0, 0, 0, { seg: 10 }); A_keep(pen);
      const page = pages[1], px = (X, Z) => [(X + 0.125) / 0.25 * 384, (Z + 0.165) / 0.33 * 507]; let lastP = null, dirty = 0, wipe = -1; F.dynamic.push({ update(dt) { if (dirty > 0) { dirty += dt; if (dirty > 0.07) { tr.needsUpdate = true; dirty = 0; } } if (wipe > 0) { wipe -= dt; if (wipe <= 0) { tr._ctx.drawImage(blank, 0, 0); tr.needsUpdate = true; } } } });
      Kit.collide(F, x, z, 0.46, 0.46); const S = { x: x + Math.sin(ry) * 0.5, z: z + Math.cos(ry) * 0.5, ry: U.wrap(ry + PI) };
      Kit.hot(F, { x: S.x, z: S.z, y: 1.75, r: 1.7, label: "Sign the guest book", act: "guestbook", rig: { g, page, pen, spot: S, line() { lastP = null; if (wipe > 0) { wipe = -1; tr._ctx.drawImage(blank, 0, 0); } }, ink(X, Z) { const q = px(X, Z), c = tr._ctx; if (lastP) { c.strokeStyle = "#20315e"; c.lineWidth = 2.2; c.lineCap = "round"; c.beginPath(); c.moveTo(...lastP); c.lineTo(...q); c.stroke(); dirty = dirty || 0.001; } lastP = q; }, dry() { lastP = null; wipe = 25; } }, fn: () => UI.openGuestbook(false) }); return g;
    },

    /* the player card, on a spindle */
    futCard(F, x, y, z, ry) {
      const d = CONTENT.exec.card, nx = Math.sin(ry), nz = Math.cos(ry), g = Kit.grp(F, x, z, ry, y), w = 1.0, h = 1.52, b = brass(); { const f = Kit.grp(F, x, z, ry); Kit.L(f, [[0, 0], [0.3, 0], [0.31, 0.015], [0.3, 0.05], [0.1, 0.07], [0.035, 0.1], [0.028, 0.13]], Kit.M(0x15120f, { rough: 0.25, env: 1.3 }), 0, 0, 0, { seg: 48 }); Kit.L(f, [[0.024, 0.1], [0.024, y - h / 2 - 0.05], [0.04, y - h / 2 - 0.04], [0.04, y - h / 2 - 0.02], [0, y - h / 2 - 0.02]], b, 0, 0, 0, { seg: 24 }); Kit.collide(F, x, z, 0.5, 0.5); }
      Kit.B(g, w + 0.05, h + 0.05, 0.026, Kit.metal(0xc99b3f, 0.3), 0, 0, 0, { r: 0.012 }); const gold = (c, W, H) => { const q = c.createLinearGradient(0, 0, W * 0.4, H); q.addColorStop(0, "#f3d27a"); q.addColorStop(0.45, "#cfa045"); q.addColorStop(1, "#8a6a26"); c.fillStyle = q; c.fillRect(0, 0, W, H); c.strokeStyle = "rgba(255,240,200,.22)"; c.lineWidth = 1.5; for (let i = -10; i < 30; i++) { c.beginPath(); c.moveTo(i * W * 0.07, 0); c.lineTo(i * W * 0.07 + W * 0.5, H); c.stroke(); } c.strokeStyle = "rgba(36,28,8,.5)"; c.lineWidth = 3; c.strokeRect(W * 0.04, H * 0.026, W * 0.92, H * 0.948); };
      const fit = (c, t, px, max, wt = 800) => { let s = px; do { c.font = `${wt} ${s}px ${Kit.FONT}`; s -= 1; } while (c.measureText(t).width > max && s > 8); };
      Kit.poster(F, w, h, (c, W, H) => { gold(c, W, H); c.fillStyle = "#241c08"; c.textBaseline = "alphabetic"; c.textAlign = "left"; fit(c, String(d.rating), H * 0.14, W * 0.34); c.fillText(String(d.rating), W * 0.1, H * 0.18); fit(c, d.pos, H * 0.05, W * 0.28, 700); c.fillText(d.pos, W * 0.105, H * 0.24); c.beginPath(); c.arc(W * 0.65, H * 0.21, H * 0.085, 0, 7); c.fill(); c.beginPath(); c.moveTo(W * 0.42, H * 0.47); c.bezierCurveTo(W * 0.43, H * 0.33, W * 0.55, H * 0.32, W * 0.65, H * 0.32); c.bezierCurveTo(W * 0.75, H * 0.32, W * 0.87, H * 0.33, W * 0.88, H * 0.47); c.closePath(); c.fill(); c.textAlign = "center"; fit(c, d.name, H * 0.066, W * 0.82); c.fillText(d.name, W / 2, H * 0.56); c.fillRect(W * 0.2, H * 0.578, W * 0.6, 2); fit(c, d.sub, H * 0.036, W * 0.8, 600); c.fillText(d.sub, W / 2, H * 0.62); d.stats.forEach((s, i) => { const Y = H * (0.69 + i * 0.048); c.textAlign = "left"; c.font = `700 ${H * 0.031}px ${Kit.FONT}`; c.fillText(s[0], W * 0.12, Y); c.textAlign = "right"; c.font = `800 ${H * 0.036}px ${Kit.FONT}`; c.fillText(String(s[1]), W * 0.88, Y); }); }, 0, 0, 0.0145, 0, { parent: g, px: 512, lit: true, decor: false });
      Kit.poster(F, w, h, (c, W, H) => { gold(c, W, H); c.fillStyle = "#241c08"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `800 ${H * 0.3}px ${Kit.FONT}`; c.fillText("S", W / 2, H * 0.42); fit(c, "SPARSH HQ", H * 0.05, W * 0.8, 700); c.fillText("SPARSH HQ", W / 2, H * 0.66); fit(c, "Season 2019 – present", H * 0.03, W * 0.8, 600); c.fillText("Season 2019 – present", W / 2, H * 0.71); }, 0, 0, -0.0145, PI, { parent: g, px: 384, lit: true, decor: false });
      let v = 0, a = 0; F.dynamic.push({ update(dt) { if (!v && !a) return; const rest = Math.round(a / (2 * PI)) * 2 * PI; if (Math.abs(v) > 2.6) v *= Math.exp(-dt * 0.75); else v += (22 * (rest - a) - 3.4 * v) * dt; a += v * dt; if (Math.abs(v) < 0.004 && Math.abs(rest - a) < 0.002) v = a = 0; g.rotation.y = ry + a; } });
      Kit.light(F, x + nx * 0.9, y + 0.9, z + nz * 0.9, 0xffe2b0, 0.75, 3); Kit.hot(F, { x: x + nx * 0.9, z: z + nz * 0.9, y: y + 1.0, r: 1.8, label: "Player card — 99 VISION", act: "card", rig: { x, y, z, ry, flick: () => { v = -11; } }, fn: () => UI.say("99 overall. The scouts said the work-ethic stat is undervalued.") });
    },

    /* a framed business card that never hangs quite straight */
    ceoCard(F, x, y, z, ry) {
      const nx = Math.sin(ry), nz = Math.cos(ry), g = Kit.grp(F, x + nx * 0.02, z + nz * 0.02, 0, y), w = 0.8, h = 0.55, crook = 0.075; g.rotation.order = "YXZ"; g.rotation.y = ry; g.rotation.z = crook; Kit.B(g, w + 0.1, h + 0.1, 0.045, Kit.gold(), 0, 0, 0, { r: 0.012 });
      Kit.poster(F, w, h, (c, W, H) => { c.fillStyle = "#f4f0e6"; c.fillRect(0, 0, W, H); c.fillStyle = "#241c10"; c.textAlign = "center"; c.font = `700 ${H * 0.15}px ${Kit.FONT}`; c.fillText("SPARSH SINHA", W / 2, H * 0.42); c.font = `500 ${H * 0.1}px ${Kit.FONT}`; c.fillStyle = "#8a6a26"; c.fillText("CEO OF MY LIFE", W / 2, H * 0.6); c.font = `400 ${H * 0.07}px ${Kit.FONT}`; c.fillStyle = "#6a665a"; c.fillText("(HR approved this reluctantly)", W / 2, H * 0.8); }, 0, 0, 0.0245, 0, { parent: g, px: 640, lit: true, decor: false });
      F.dynamic.push({ update(dt) { const u = g.userData; if (u.held || Math.abs(g.rotation.z - crook) < 1e-4) return; u.t = (u.t || 0) + dt; if (u.t > 14) g.rotation.z = U.damp(g.rotation.z, crook, 2.2, dt); } });
      Kit.hot(F, { x: x + nx * 0.9, z: z + nz * 0.9, y: y + 0.7, r: 1.6, label: "A framed business card", act: "straighten", rig: { g, w, x, y, z, ry }, fn: () => UI.say(CONTENT.texts.ceoCard) });
    },
  });
  function hideOf(c) { return Look.pbr("leather", c); }
  function A_keep(o) { return Acts.keep(o); }
}
