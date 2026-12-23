/* ============================================================
   SPARSH HQ — uses.js : the longer actions, written the same way as things.js: play the piano,
   take the shot, finish the chess game, look at the Moon. The objects come from usables.js.
   ============================================================ */
"use strict";
{
  const A = Acts, { V, HP, PI, run, wait, all, till, after, loose, rel, pose, at, quat, hand, reach, free, move, home, back, face, go, crouch, rise, look, cur, GRIP, POINT, PINCH, FLAT, SOFT } = Acts;
  const sfx = (n) => AudioSys.sfx(n), P = () => Game.player, smile = (k) => { P().mood = k; }, right = (ry) => [-Math.cos(ry), Math.sin(ry)], click = (v = 1) => { AudioSys.tone(210, 0.05, "triangle", 0.07 * v, 0, -90); AudioSys.noise(0.03, 0.05 * v, 1900); };
  /* a flat thing on a wall: u runs to the reader's right, v up, both in metres from its middle */
  const wall = (r) => (u, v, out = 0) => V(r.x + Math.cos(r.ry) * u + Math.sin(r.ry) * out, r.y + v, r.z - Math.sin(r.ry) * u + Math.cos(r.ry) * out);
  const before = (r, d, side = 0) => ({ x: r.x + Math.sin(r.ry) * d + Math.cos(r.ry) * side, z: r.z + Math.cos(r.ry) * d - Math.sin(r.ry) * side, ry: U.wrap(r.ry + PI) });

  Object.assign(Things.ready, {
    book(F, it, r) { const ry = Math.atan2(r.fwd.x, r.fwd.z), o = { x: r.at.x, z: r.at.z, ry }, S = rel(o, 0.72, 0.12, 0); r.spot = { x: S.x, z: S.z, ry: U.wrap(ry + PI) }; A.keep(r.g); },
    trophy(F, it, r) { const s = r.s, S = r.spot = Things.stand(F, it.x, it.z, 0.3 * s + 0.36, { x: 0, z: it.z }) || { x: it.x + 0.7, z: it.z, ry: -HP }; delete r.cup.userData.home; r.cup.rotation.y = S.ry + PI - r.cup.parent.rotation.y; A.keep(r.cup); },
    kick(F, it, r) { const G = F.goal.g.position, B = r.ball.position, ry = Math.atan2(G.x - B.x, G.z - B.z), b = { x: B.x, z: B.z, ry }, S = rel(b, -0.55, -0.12, 0), S0 = rel(b, -1.35, -0.3, 0); r.dir = ry; r.spot = { x: S.x, z: S.z, ry }; r.from = { x: S0.x, z: S0.z, ry }; r.home = B.clone(); },
    cart(F, it, r) { r.box = F.colliders.find((c) => Math.abs((c.x1 + c.x2) / 2 - it.x) < 0.02 && Math.abs((c.z1 + c.z2) / 2 - it.z) < 0.02); const g = r.g, ax = [Math.cos(g.rotation.y), -Math.sin(g.rotation.y)]; let best = null; if (r.box) F.colliders.splice(F.colliders.indexOf(r.box), 1); for (const s of [1, -1]) { const d = [ax[0] * s, ax[1] * s]; let n = 0; for (let k = 0.75; k < 1.9; k += 0.15) if (A.clear(it.x + d[0] * k, it.z + d[1] * k, 0.36)) n++; else break; const sx = it.x - d[0] * 1.0, sz = it.z - d[1] * 1.0; if (A.clear(sx, sz, 0.22) && (!best || n > best.n)) best = { n, s, d, sx, sz }; } if (r.box) F.colliders.push(r.box); if (!best) best = { n: 0, s: 1, d: ax, sx: it.x - ax[0], sz: it.z - ax[1] }; r.s = best.s; r.d = best.d; r.run = U.clamp((best.n - 1) * 0.15, 0, 0.85); r.spot = { x: best.sx, z: best.sz, ry: Math.atan2(best.d[0], best.d[1]) }; r.home = g.position.clone(); },
  });

  /* ---------- a leg that can swing ---------- */
  /* `keys`: [time, forward, up, toe-down, twist] of the right ankle, measured from where you stand */
  function kickLeg(f, keys, hitAt, onHit) {
    const p = P(), N = p.nodes, T = keys[keys.length - 1][0], q = new THREE.Quaternion(), X = V(Math.cos(f.ry), 0, -Math.sin(f.ry)), pole = V(Math.sin(f.ry), 0.1, Math.cos(f.ry)), foot = V(); let t = 0, done = false;
    const get = (u, c) => { let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], s = U.clamp((u - a[0]) / h, 0, 1), m = (j) => { const l = keys[Math.max(0, j - 1)], r = keys[Math.min(keys.length - 1, j + 1)]; return j === 0 || j === keys.length - 1 ? 0 : (r[c] - l[c]) / (r[0] - l[0]); }, s2 = s * s, s3 = s2 * s; return a[c] * (2 * s3 - 3 * s2 + 1) + m(i) * h * (s3 - 2 * s2 + s) + b[c] * (3 * s2 - 2 * s3) + m(i + 1) * h * (s3 - s2); };
    p.after = (dt) => {
      t = Math.min(T, t + dt); const w = Math.min(1, t / 0.14) * Math.min(1, (T - t) / 0.24), twist = get(t, 4); Body.turnBy(N.Spine, q.setFromAxisAngle(A.UP, twist * w)); Body.turnBy(N.Spine1, q.setFromAxisAngle(X, -get(t, 2) * 0.22 * w));
      foot.copy(rel(f, get(t, 1), 0.1, get(t, 2))); Body.limb(N.R_Thigh, N.R_Calf, N.R_Foot, foot, pole, w); Body.turnBy(N.R_Foot, q.setFromAxisAngle(X, get(t, 3) * w)); if (!done && t >= hitAt) { done = true; onHit(); } if (t >= T) p.after = null;
    };
    return till(() => !p.after || t >= T, T + 1);
  }

  /* ---------- the piece: eight bars in D. [midi, eighths, finger] for the right hand; roots for the left ---------- */
  const TUNE = (() => {
    const RH = [[78, 3], [76, 1], [74, 2], [69, 2], [76, 3], [74, 1], [73, 4], [74, 3], [73, 1], [71, 2], [66, 2], [71, 3], [69, 1], [67, 4], [78, 2], [81, 2], [79, 1], [78, 1], [76, 2], [76, 2], [73, 2], [69, 4], [71, 2], [74, 2], [79, 3], [78, 1], [76, 4], [73, 2], [69, 2]];
    const LH = [[50, 4], [45, 4], [47, 3], [43, 4], [50, 4], [45, 4], [43, 4], [45, 4]], ev = []; let t = 0; for (const [m, n] of RH) { ev.push({ s: "R", m, t, n }); t += n; }
    LH.forEach(([r, th], b) => [[0, 4], [7, 1], [12, 0], [7, 1], [12 + th, 0], [7, 1], [12, 0], [7, 1]].forEach(([k, f], i) => ev.push({ s: "L", m: r + k, t: b * 8 + i, n: i ? 1 : 2, f }))); return { ev: ev.sort((a, b) => a.t - b.t), len: 64, beat: 0.33 };
  })();

  const MOVES = [
    { m: "wN", to: "h6", say: "Nh6, double check. The king can run, but only into the corner.", reply: ["bK", "h8"] },
    { m: "wQ", to: "g8", say: "Qg8, check. Yes, the queen. The rook has to take her.", reply: ["bR", "g8"], lost: "wQ" },
    { m: "wN", to: "f7", say: "Nf7. Smothered mate: the king boxed in by its own defenders. White gives up the biggest piece on the board to win.", mate: true },
  ];

  Object.assign(A.DO, {
    /* slide it off the shelf, read it, slide it back */
    *book(it, r) {
      const S = r.spot, b = r.g, p = P(), low = r.at.y < 0.85, busy = () => ["bookview", "panel", "modal-wrap"].some((k) => !UI.els[k].classList.contains("hidden")), spine = () => at(b, 0, 0.16, 0.135), q = () => { const m = new THREE.Matrix4().makeRotationFromQuaternion(quat(b)), X = V(0, 0.1, -1).transformDirection(m), Y = V(1, 0, 0).transformDirection(m); return A.Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, V().crossVectors(X, Y))); };
      const M = (() => { const f = V(Math.sin(S.ry), 0.42, Math.cos(S.ry)).normalize(), z = V(-Math.cos(S.ry), 0, Math.sin(S.ry)), y = V().crossVectors(z, f); return A.Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, y, z)); })(), rest = () => rel(S, 0.36, -0.06, 1.06);
      try {
        look(r.at.x, r.at.y + 0.15, r.at.z); A.film(() => Game.beside({ x: r.at.x, y: low ? 1.0 : 1.35, z: r.at.z }, { at: S, d: 2.6, k: 2.2, h: 0.2 })); yield* go(S.x, S.z, S.ry); if (low) { crouch(1.5); yield* wait(0.2); } yield* reach("R", spine, { T: 0.55, q, curl: SOFT }); hand("R", spine, { T: 0.12, q, curl: [0.3, 0.42, 0.45, 0.5, 0.52] }); yield* wait(0.14);
        const h0 = b.getWorldPosition(V()), out = h0.clone().addScaledVector(r.fwd, 0.27); sfx("page"); yield* move(b, 0.42, out, null, 0); look(rest());
        if (low) { yield* wait(0.3); rise(1.5); const a = at(b), qa = quat(b), sh = p.nodes.R_UpperArm, R = rest(); let y = a.y; b.userData.busy = true; const lift = (e) => { y = U.damp(y, Math.min(R.y, at(sh).y - 0.36), 16, A.dt()); A.setWorld(b, a.clone().lerp(R, e).setY(y), qa.clone().slerp(M, e)); }; yield* run(1, lift); yield* till(() => { lift(1); return y > R.y - 0.015; }, 1.2); }      // the book comes up with you
        else yield* move(b, 0.7, rest, M, 0.02); hand("L", () => at(b, 0.015, 0.1, -0.04), { T: 0.4, q: () => pose(S.ry, [0.45, 0.75, 0.35], [-0.2, 0.55, 0.8]), curl: SOFT }); yield* wait(0.3); it.fn(); smile(0.4);
        yield* wait(0.4); while (busy()) yield; yield* wait(0.25); free("L"); look(r.at.x, r.at.y + 0.15, r.at.z); if (low) crouch(1.5); yield* move(b, 0.7, out, quat(b.parent), 0.02); yield* home(b, 0.35, 0); click(0.6); free(); if (low) rise(1.4); yield* wait(low ? 0.8 : 0.45);
      } finally { back(b); }
    },

    /* pull out the bench, sit down, and play until you'd rather not */
    *piano(it, r) {
      const f = { x: r.x, z: r.z, ry: r.ry }, side = (s) => (s === "R" ? 1 : -1), kw = 0.0236;
      const then = function* () {
        const p = P(), H = {}, X = (m) => r.key(m).x, q = () => pose(r.ry, [1, 0, -0.2], [0, 0, -1]); let T = -1.1, next = 0, said = 0, sung = 0; look(at(r.g, 0, 0.8, 0.1));
        for (const s of ["L", "R"]) { const o = H[s] = { x: X(s === "L" ? 55 : 74), y: 0.03, curl: [0.12, 0.3, 0.3, 0.32, 0.36], dip: 0, lift: [0, 0, 0, 0, 0] }; hand(s, () => at(r.g, o.x, r.keyY + 0.052 + o.y, r.zk + 0.118), { q, curl: o.curl, T: 0.8, arc: 0.04, pole: V(right(r.ry)[0] * side(s) * 0.9, -0.8, right(r.ry)[1] * side(s) * 0.9) }); }
        try {
          while (true) {
            const dt = 1 / 60, step = A.dt(); T += step; const b = TUNE.beat, loop = TUNE.len * b;
            while (true) { const e = TUNE.ev[sung % TUNE.ev.length], when = (Math.floor(sung / TUNE.ev.length) * TUNE.len + e.t) * b - T; if (when > 0.12) break; if (when > -0.1) AudioSys.piano(e.m, e.s === "R" ? 0.95 : 0.5, Math.max(0, when), e.n * b); sung++; }
            while (true) {
              const e = TUNE.ev[next % TUNE.ev.length], when = (Math.floor(next / TUNE.ev.length) * TUNE.len + e.t) * b - T; if (when > 0) break; next++;
              const o = H[e.s], kx = X(e.m); let i = e.f; if (i === undefined) { i = Math.round((kx - o.gx) / kw) + 2; i = U.clamp(Number.isFinite(i) ? i : 2, 0, 4); } o.lift[i] = Math.min(0.5, e.n * b * 0.8); o.dip = 1; r.press(e.m, Math.max(0.12, e.n * b * 0.82));
              if (next % 9 === 0) look(at(r.g, kx, 0.75, 0.15)); else if (next % 23 === 0) look(at(r.g, 0, 1.1, 0));
            }
            for (const s of ["L", "R"]) {      // the hand drifts to where the next notes lie
              const o = H[s]; let k = next, n = 0, sum = 0, lo = 1e9, hi = -1e9; while (n < (s === "R" ? 3 : 4) && k < next + 14) { const e = TUNE.ev[k++ % TUNE.ev.length]; if (e.s !== s) continue; const x = X(e.m); lo = Math.min(lo, x); hi = Math.max(hi, x); sum += x; n++; if (hi - lo > kw * 5 && s === "R") break; }
              if (n) o.gx = o.goal = s === "R" ? U.clamp(o.goal === undefined ? sum / n : o.goal, hi - 2.4 * kw, lo + 2.4 * kw) || sum / n : sum / n; o.x = U.damp(o.x, o.goal, 9, step); o.dip = U.damp(o.dip, 0, 9, step); o.y = U.damp(o.y, T < -0.2 ? 0.03 : 0.004 - o.dip * 0.006, 14, step);
              for (let i = 0; i < 5; i++) { o.lift[i] = Math.max(0, o.lift[i] - step); o.curl[i] = [0.12, 0.3, 0.3, 0.32, 0.36][i] + (o.lift[i] > 0 ? (i ? 0.2 : 0.22) : -0.05); }
            }
            smile(0.3 + 0.2 * Math.sin(T * 0.5)); if (!said && T > 1.5) { said = 1; UI.say("Eight bars in D, on a loop. Move when you're done; the piano doesn't mind."); }
            if (T > loop * 6) return; yield;
          }
        } finally { free(); }
      };
      yield* A.DO.sit({ x: it.x, z: it.z, fn() {} }, { x: r.x, z: r.z, ry: r.ry, y: r.y, chair: r.bench, pull: 0.42, via: [[0.1, 0.95]], shot: { k: 1.25, d: 2.7, y: 0.95, h: 1.55 }, then });
    },

    /* sit at the founder's desk and type something important */
    *type(it, r) {
      const K = r.keys, then = function* () {
        const o = { L: { c: [0.15, 0.3, 0.3, 0.32, 0.36] }, R: { c: [0.15, 0.3, 0.3, 0.32, 0.36] } }, q = () => pose(r.ry, [1, 0, -0.12], [0, 0, -1]); look(V(K.x + Math.sin(r.ry) * 0.3, 1.05, K.z + Math.cos(r.ry) * 0.3)); it.say();
        for (const s of ["L", "R"]) { const k = s === "R" ? 1 : -1, h = o[s]; h.x = 0; hand(s, () => { const d = right(r.ry); return V(K.x + d[0] * (0.105 * k + h.x) - Math.sin(r.ry) * 0.045, K.y + 0.052 + (h.y || 0), K.z + d[1] * (0.105 * k + h.x) - Math.cos(r.ry) * 0.045); }, { q, curl: h.c, T: 0.7 }); }
        try { yield* wait(0.8); let t = 0, n = 0, pause = 0; while (t < 60) { const dt = A.dt(); t += dt; pause -= dt; if (pause < 0) { const s = n % 2 ? "L" : "R", h = o[s], i = n % 7 === 6 ? 0 : 1 + Math.floor(Math.random() * 4); h.c[i] += 0.32; h.x = U.clamp((h.x || 0) + (Math.random() - 0.5) * 0.02, -0.02, 0.02); h.y = -0.004; sfx("type"); n++; pause = n % 34 === 0 ? 1.3 : n % 11 === 0 ? 0.32 : 0.085 + Math.random() * 0.06; } for (const s of ["L", "R"]) { const h = o[s]; h.y = U.damp(h.y || 0, 0, 18, dt); for (let i = 0; i < 5; i++) h.c[i] = U.damp(h.c[i], i ? 0.31 : 0.15, 15, dt); } yield; } } finally { free(); }
      };
      yield* A.DO.sit({ x: it.x, z: it.z, fn() {} }, Object.assign({}, r, { then }));
    },

    /* one move at a time: yours by hand, the reply by itself */
    *chess(it, r) {
      const S = r.spot, g = r.g, M = r.men, L = (v, y = 0) => at(g, v.x, v.y + y, v.z), q = () => pose(S.ry, [0.5, -0.12, -0.86], [-0.8, -0.2, -0.5]), put = (m, to) => { m.position.copy(to); m.userData.busy = false; };
      look(L(r.sq("e5"))); A.film(() => Game.beside({ x: it.x, y: 0.98, z: it.z }, { at: S, d: 1.85, h: 0.7, k: 1.7 })); if (r.step >= 3) r.reset(); yield* go(S.x, S.z, S.ry); if (r.resetting) yield* till(() => !r.resetting, 2);
      const mv = MOVES[r.step], m = M[mv.m], to = r.sq(mv.to), top = (y = 0) => () => at(m, 0, m.userData.h - 0.012 + y, 0), OUT = V(0.3, 0.86, 0.02); let held = false, owed = false; hand("L", () => rel(S, 0.2, -0.2, 1.02), { T: 0.7, curl: SOFT });
      try {
        look(top()()); yield* wait(0.5); yield* reach("R", top(0.06), { T: 0.55, tip: 1.9, q, curl: SOFT }); hand("R", top(), { T: 0.16, tip: 1.9, q, curl: PINCH, arc: 0 }); yield* wait(0.2);
        held = true; owed = !!mv.reply; r.step++; look(L(to)); yield* move(m, 0.75, () => L(to), null, 0.1); click(); put(m, to); held = false; hand("R", () => L(to, m.userData.h + 0.08), { T: 0.2, tip: 1.9, q, curl: SOFT, arc: 0 }); yield* wait(0.2); free(); UI.say(mv.say, 5200); smile(0.5);
        if (mv.reply) { yield* wait(0.7); const b = M[mv.reply[0]], a = b.position.clone(), e1 = r.sq(mv.reply[1]); look(L(e1)); if (mv.lost) { const l = M[mv.lost], l0 = l.position.clone(); loose(run(0.55, (e) => { l.position.lerpVectors(l0, OUT, e); l.position.y += Math.sin(e * PI) * 0.1; })); } yield* run(0.6, (e) => { b.position.lerpVectors(a, e1, e); b.position.y = e1.y + Math.sin(e * PI) * 0.012; }); owed = false; click(0.8); yield* wait(0.6); }
        if (mv.mate) { yield* wait(0.45); const k = M.bK; loose(run(0.5, (e, u) => { k.rotation.z = -1.42 * u * u; k.position.y = r.sq("h8").y + 0.012 * u; })); yield* wait(0.42); click(1.4); smile(0.9); P().play("cheer_01", 0.3, true); yield* wait(1.8); }
      } finally { if (held) put(m, to); if (owed) { M[mv.reply[0]].position.copy(r.sq(mv.reply[1])); if (mv.lost) M[mv.lost].position.copy(OUT); } if (r.step >= 3) loose((function* () { yield* till(() => Math.hypot(P().x - it.x, P().z - it.z) > 2.6 || r.step < 3, 600); if (r.step >= 3) r.reset(); })()); }
    },

    /* two steps and a clean strike */
    *kick(it, r) {
      const p = P(), S = r.spot, F0 = r.from, B = r.ball, G = r.F.goal; A.film(() => Game.beside({ x: G.g.position.x, y: 0.7, z: G.g.position.z }, innerWidth < innerHeight ? { at: F0, d: 5.4, k: 2.75, h: 0.7, fov: 50 } : { at: F0, d: 5.0, k: 2.3, h: 0.55, fov: 50 }));
      look(B.position); if (r.loose) yield* till(() => !r.loose, 4); yield* go(S.x, S.z, r.dir, [F0]); look(at(G.g, 0, 0.7, 0)); yield* wait(0.12); look(B.position);
      hand("L", () => rel(S, 0.3, -0.42, 1.2), { T: 0.34, curl: SOFT }); hand("R", () => rel(S, -0.22, 0.42, 1.02), { T: 0.34, curl: SOFT });
      const hit = () => {
        r.loose = true; sfx("thud"); look(at(G.g, 0, 0.8, -0.4)); r.n = (r.n || 0) + 1; const lx = [0.72, -0.66, 0.1, -0.8, 0.5][r.n % 5], ly = [0.86, 0.72, 0.95, 0.4, 0.55][r.n % 5], a = B.position.clone(), b = at(G.g, lx, ly, ly > 0.8 ? -0.42 : -0.62), T = 0.46, vy = (b.y - a.y + 4.9 * T * T) / T, ax = V(b.z - a.z, 0, a.x - b.x).normalize();
        loose((function* () {
          let t = 0; const spin = (w) => B.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, w)); while (t < T) { const d = A.dt(); t = Math.min(T, t + d); B.position.set(U.lerp(a.x, b.x, t / T), a.y + vy * t - 4.9 * t * t, U.lerp(a.z, b.z, t / T)); spin(-14 * d); yield; }
          G.hit(lx, ly); AudioSys.noise(0.22, 0.07, 2600); r.scored = true; let v = V(), y = 0; const out = at(G.g, lx * 0.8, 0, 0.25).sub(b).setY(0).multiplyScalar(0.75); t = 0;
          while (t < 1.7) { const d = A.dt(); t += d; y -= 9.8 * d; v.copy(out).multiplyScalar(Math.exp(-t * 0.9)); B.position.x += v.x * d; B.position.z += v.z * d; B.position.y += y * d; if (B.position.y < r.r) { B.position.y = r.r; y = Math.abs(y) > 0.7 ? -y * 0.52 : 0; if (y) AudioSys.tone(120, 0.07, "sine", 0.05 * y / 3); } spin(v.length() * d / r.r); yield; }
          const s = B.position.clone(), h = r.home, L = s.distanceTo(h), D = L / 1.5, back = V(h.z - s.z, 0, s.x - h.x).normalize(); let last = 0; yield* run(D, (e) => { B.position.lerpVectors(s, h, e); B.position.y = r.r; B.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(back, (e - last) * L / r.r)); last = e; }); r.loose = false; r.scored = false;
        })());
      };
      yield* kickLeg(S, [[0, 0, 0.09, 0, 0], [0.34, -0.42, 0.4, 0.75, -0.22], [0.5, 0.38, 0.11, 0.55, 0.05], [0.72, 0.62, 0.52, 0.15, 0.26], [1.0, 0.3, 0.3, 0.1, 0.12], [1.3, 0.02, 0.09, 0, 0]], 0.49, hit); free(); yield* till(() => r.scored, 0.6);
      it.fn(); smile(1); AudioSys.crowd(); p.play("cheer_03", 0.3, true); yield* wait(2.3);
    },

    /* take it by the bowl, turn to the room, up it goes */
    *trophy(it, r) {
      const S = r.spot, c = r.cup, s = r.s, S2 = { x: S.x, z: S.z, ry: S.ry }, ax = (k) => () => at(c, k * 0.098 * s, 0.258 * s, 0.01), q = (k) => () => pose(P().ry, [0.7, -0.12 * k, 0.35], [0, -k * 0.75, 0.66]);
      try {
        look(it.x, 1.35 * s, it.z); A.film(() => Game.beside({ x: it.x, y: 1.35, z: it.z }, { at: S, d: 2.9, h: 0.05, k: 1.5, up: 0.12 })); yield* go(S.x, S.z, S.ry);
        for (const [h, k] of [["R", 1], ["L", -1]]) hand(h, ax(k), { T: 0.6, q: q(k), curl: SOFT }); yield* wait(0.62); for (const [h, k] of [["R", 1], ["L", -1]]) hand(h, ax(k), { T: 0.12, q: q(k), curl: [0.3, 0.42, 0.45, 0.5, 0.55] }); yield* wait(0.14);
        const y0 = c.getWorldPosition(V()).y, off = Math.hypot(it.x - S.x, it.z - S.z), body = () => ({ x: P().x, z: P().z, ry: P().ry }); c.userData.busy = true; const spin = () => new THREE.Quaternion().setFromAxisAngle(A.UP, P().ry + PI); let y = y0, d = off; const ride = () => A.setWorld(c, rel(body(), d, 0, y), spin());
        yield* run(0.55, (e) => { d = U.lerp(off, 0.37, e); y = U.lerp(y0, 0.9, e) + Math.sin(e * PI) * 0.09; ride(); }); const turn = U.wrap(S.ry + (Math.sin(Math.atan2(Game.camera.position.x - S.x, Game.camera.position.z - S.z) - S.ry) >= 0 ? 1.35 : -1.35)); smile(0.7);
        const y1 = y; yield* all(face(turn, 1.3), run(0.9, ride)); it.fn(); sfx("chime"); AudioSys.crowd(0.6); smile(1); look(rel({ x: S.x, z: S.z, ry: turn }, 2, 0, 2.1)); const up = 2.035 - 0.258 * s; yield* run(0.7, (e) => { d = U.lerp(0.37, 0.19, e) + Math.sin(e * PI) * 0.1; y = U.lerp(y1, up, e); ride(); });
        yield* run(1.5, (e, u) => { y = up + Math.sin(u * PI * 4) * 0.035; ride(); }); look(null); yield* run(0.7, (e) => { d = U.lerp(0.19, 0.37, e) + Math.sin(e * PI) * 0.1; y = U.lerp(up, y1, e); ride(); }); look(it.x, 1.2, it.z); yield* all(face(S.ry, 1.4), run(1.0, ride)); { const x0 = P(); yield* run(0.3, (e) => { x0.x += (S2.x - x0.x) * e; x0.z += (S2.z - x0.z) * e; ride(); }); }
        const a = c.position.clone(), qa = c.quaternion.clone(), H = c.userData.home; yield* run(0.6, (e) => { c.position.lerpVectors(a, H.p, e); c.quaternion.slerpQuaternions(qa, H.q, e); }); c.userData.busy = false; click(1.2); free(); yield* wait(0.4);
      } finally { back(c); }
    },

    /* a hand on the glass and the lights come up */
    *cabinet(it, r) {
      const S = r.spot; try {
        look(at(r.g, 0, 1.3, 0)); A.film(() => Game.beside({ x: at(r.g).x, y: 1.35, z: at(r.g).z }, { at: S, d: 2.4, k: 2.15 })); yield* go(S.x, S.z, S.ry); yield* reach("R", () => at(r.g, 0.2, 1.36, 0.262), { T: 0.55, q: () => pose(S.ry, [0.42, 0.05, 0.9], [1, 0, -0.35]), curl: FLAT }); sfx("open"); r.glow(1); it.fn(); smile(0.5); for (const x of [-0.5, 0, 0.5, 0]) { look(at(r.g, x, x ? 1.0 : 1.6, 0)); yield* wait(1.1); } free(); yield* wait(0.9);
      } finally { r.glow(0); }
    },

    /* lean in, find the focus, and there's the Moon */
    *telescope(it, r) {
      const S = r.spot, t = r.tube; let turn = 0; try {
        Things.scope.ready(); look(at(t, 0, 0, 0.4)); A.film(() => Game.beside({ x: at(t).x, y: 1.55, z: at(t).z }, { at: S, d: 2.1, h: 0.12, k: 1.3 })); yield* go(S.x, S.z, S.ry);
        hand("L", () => at(t, -0.055, 0.03, 0.14), { T: 0.6, q: () => pose(S.ry, [0.75, 0.3, 0.45], [0.1, 0.95, -0.1]), curl: [0.2, 0.4, 0.4, 0.42, 0.45] }); yield* wait(0.15); hand("R", () => at(t, 0.05, -0.004, 0.385), { T: 0.6, tip: 1.8, q: () => pose(S.ry, [0.8, -0.5, 0.35], [0.1, -0.8, -0.5]), curl: PINCH }); yield* wait(0.75);
        look(at(t, 0, 0.02, -0.6)); cur().stoop = 0.16; yield* wait(0.5); Things.scope.open(); it.fn(); while (Things.scope.on) { turn += A.dt(); yield; }
      } finally { Things.scope.close(); }
    },

    /* put your back into it; it finds its own way home */
    *cart(it, r) {
      const p = P(), S = r.spot, g = r.g, D = r.d, hold = (h, y, k) => hand(h, () => at(g, -0.54 * r.s, y, 0.012 * k), { T: 0.5, q: () => pose(S.ry, [0.35, -0.9 * k, 0.12], [0.94, 0.1, 0]), curl: SOFT }); const lead = Math.hypot(r.home.x - S.x, r.home.z - S.z);
      look(it.x, 1.1, it.z); A.film(() => Game.beside({ x: it.x + D[0] * 0.3, y: 1.0, z: it.z + D[1] * 0.3 }, { at: S, d: 3.3, k: 1.35 })); if (r.away) { UI.say("It's still on its way back. Give it a second."); return; } yield* go(S.x, S.z, S.ry); hold("R", 1.12, 1); hold("L", 0.98, -1); yield* wait(0.55); for (const h of ["R", "L"]) hand(h, () => at(g, -0.54 * r.s, h === "R" ? 1.12 : 0.98, h === "R" ? 0.012 : -0.012), { T: 0.1, q: () => pose(S.ry, [0.35, h === "R" ? -0.9 : 0.9, 0.12], [0.94, 0.1, 0]), curl: GRIP }); yield* wait(0.12);
      if (r.run < 0.2) try { sfx("roll"); yield* run(1.6, (e, u) => { const k = Math.sin(u * PI * 2) * 0.09; g.position.set(r.home.x + D[0] * k, r.home.y, r.home.z + D[1] * k); r.cases.userData.roll = k * r.s; }); it.fn(); free(); yield* wait(0.4); return; } finally { g.position.copy(r.home); r.cases.userData.roll = 0; }
      let k = 0; const put = (u) => { g.position.set(r.home.x + D[0] * u, r.home.y, r.home.z + D[1] * u); r.cases.userData.roll = u * r.s; };
      try {
        r.away = true; sfx("roll"); const w = go(S.x + D[0] * r.run, S.z + D[1] * r.run, S.ry); while (!w.next().done) { k = Math.max(k, U.clamp((p.x - S.x) * D[0] + (p.z - S.z) * D[1], 0, r.run)); put(k); yield; } it.fn(); smile(0.5); yield* wait(0.45); free(); yield* wait(0.5);
      } finally {      // once you're out of its way it rolls home by itself
        loose((function* () { yield* wait(0.9); yield* till(() => { const x = p.x - r.home.x, z = p.z - r.home.z, al = x * D[0] + z * D[1], of = Math.abs(x * D[1] - z * D[0]); return !p.act && (of > 0.75 || al < -1.05 || al > 1.75); }, 900); const k0 = k; sfx("roll"); yield* run(0.8 + k0 * 1.5, (e) => put(k0 * (1 - e))); r.away = false; })());
      }
    },

    /* set the replay going and lose your mind at 3–1 */
    *tv(it, r) {
      const S = r.seat, T = V(r.at.x, r.at.y, r.at.z), then = function* () {
        look(T); yield* wait(0.4); r.st.t = 0; yield* till(() => r.st.t > 1.5 || r.st.t < 0, 3); cur().stoop = 0.2; yield* till(() => r.st.t > 2.58 || r.st.t < 0, 3); let t = 0; const up = (k) => () => rel(S, 0.36, 0.36 * k, 1.6 + Math.abs(Math.sin(t * 7)) * 0.07); AudioSys.crowd(); smile(1);
        try { cur().stoop = -0.08; for (const [h, k] of [["R", 1], ["L", -1]]) hand(h, up(k), { T: 0.24, q: () => pose(S.ry, [0.1, -0.1 * k, 1], [0, -k, 0]), curl: [0.7, 1, 1, 1, 1], arc: 0 }); yield* run(0.9, () => { t += A.dt(); }); it.fn(); yield* run(1.1, () => { t += A.dt(); }); } finally { free(); if (cur()) cur().stoop = 0; }
        smile(0.6); while (true) { look(T); yield* wait(5); }
      };
      yield* A.DO.sit({ x: it.x, z: it.z, fn() {} }, { x: S.x, z: S.z, ry: S.ry, y: S.y, film: () => Game.beside(r.at, innerWidth < innerHeight ? { at: S, d: 4.6, k: 2.8, h: 0.75, fov: 48 } : { at: S, d: 4.7, k: 2.2, h: 0.4, fov: 48 }), then });
    },

    /* run a finger along something flat on a wall */
    *trace(it, r) {
      const W = wall(r), S = before(r, r.d || 0.54, r.side || 0), q = () => pose(S.ry, [0.95, -0.12, 0.3], [0.25, 0.1, -0.95]), tip = V(), pt = (u) => { const n = r.pts.length - 1, i = Math.min(n - 1, Math.floor(u * n)), f = u * n - i, a = r.pts[i], b = r.pts[i + 1]; return W(U.lerp(a[0], b[0], f), U.lerp(a[1], b[1], f), 0.012); };
      try {
        look(W(0, 0)); A.film(() => Game.beside({ x: r.x, y: r.y, z: r.z }, { at: S, d: r.dist || 2.3, k: 2.05 })); yield* go(S.x, S.z, S.ry); tip.copy(pt(0)); look(tip.clone()); yield* reach("R", () => tip, { T: 0.55, tip: 1.85, q, curl: POINT }); if (r.on) r.on(0); sfx("blip");
        yield* run(r.T || 1.8, (e) => { tip.copy(pt(e)); if (r.on) r.on(e); if (cur()) cur().look = tip.clone(); }); it.fn(); smile(0.6); yield* wait(0.3); free("R"); look(W(0, 0.1)); if (r.heart) { yield* wait(0.25); hand("R", () => { const c = at(P().nodes.Spine2, 0, 0, 0), d = right(S.ry); return V(c.x + Math.sin(S.ry) * 0.15 - d[0] * 0.07, c.y + 0.1, c.z + Math.cos(S.ry) * 0.15 - d[1] * 0.07); }, { T: 0.6, q: () => pose(S.ry, [0.1, -0.95, 0.25], [-1, 0, 0]), curl: FLAT }); yield* wait(1.7); free("R"); } yield* wait(r.hold || 1.2);
      } finally { if (r.end) r.end(); }
    },

    /* a flick of the wrist and the card spins */
    *card(it, r) {
      const W = wall(r), S = before(r, 0.72), q = () => pose(S.ry, [0.9, -0.3, 0.2], [0.35, -0.8, 0]); look(W(0, 0.2)); A.film(() => Game.beside({ x: r.x, y: r.y, z: r.z }, { at: S, d: 3.4, k: 2.15 })); yield* go(S.x, S.z, S.ry); yield* reach("R", W(0.4, -0.36, 0.05), { T: 0.5, q, curl: SOFT }); hand("R", W(0.1, -0.32, 0.18), { T: 0.2, q, curl: SOFT, arc: 0 }); yield* wait(0.06); r.flick(); sfx("open"); yield* wait(0.2); free("R"); smile(0.6); yield* wait(1.5); it.fn(); yield* wait(1.3);
    },

    /* it is always slightly crooked. always. */
    *straighten(it, r) {
      const W = wall(r), S = before(r, 0.56), g = r.g, e0 = g.rotation.z, hs = [["R", 1], ["L", -1]], spot = (k) => () => at(g, k * (r.w / 2 + 0.05), -0.02, 0.03); try {
        look(W(0, 0)); A.film(() => Game.beside({ x: r.x, y: r.y, z: r.z }, { at: S, d: 2.0, k: 2.05 })); yield* go(S.x, S.z, S.ry); yield* wait(0.25); for (const [h, k] of hs) hand(h, spot(k), { T: 0.55, q: () => pose(S.ry, [0.92, 0, 0.35], [0, -k, 0.1]), curl: SOFT }); yield* wait(0.62); g.userData.held = true; yield* run(0.75, (e) => { g.rotation.z = e0 * (1 - e) - Math.sin(e * PI) * 0.02 * Math.sign(e0); }); click(0.5); yield* wait(0.3); free(); smile(0.6); it.fn(); yield* wait(1.6);
      } finally { g.userData.held = false; g.userData.t = 0; }
    },

    /* stand back, chin in hand, like you know about paintings */
    *admire(it, r) {
      const W = wall(r), S = before(r, r.d || 1.7, r.side || 0); look(W(0, 0.1)); A.film(() => Game.beside({ x: r.x, y: r.y, z: r.z }, { at: S, d: 4.1, k: 2.5, h: 0, up: 0.15 })); yield* go(S.x, S.z, S.ry); yield* wait(0.3);
      const chin = () => { const h = at(P().nodes.Head, 0, 0, 0), d = right(S.ry); return V(h.x + Math.sin(S.ry) * 0.105 + d[0] * 0.03, h.y - 0.052, h.z + Math.cos(S.ry) * 0.105 + d[1] * 0.03); };
      hand("L", () => rel(S, 0.2, 0.1, 1.13), { T: 0.8, q: () => pose(S.ry, [0.15, 1, 0], [-0.2, 0, 1]), curl: SOFT }); yield* wait(0.2); hand("R", chin, { T: 0.8, tip: 1.5, q: () => pose(S.ry, [-0.35, -0.55, 0.75], [-0.9, 0.1, -0.3]), curl: [0.3, 0.35, 0.8, 0.85, 0.85], pole: V(Math.sin(S.ry) * 0.2, -1, Math.cos(S.ry) * 0.2) }); yield* wait(1.0); it.fn(); for (const [u, v] of [[-0.3, 0.25], [0.3, 0.1], [0, -0.4], [0, 0.2]]) { look(W(u, v)); yield* wait(1.25); } smile(0.6); free(); yield* wait(0.6);
    },

    /* both hands on the rail and the whole city in front of you, for as long as you like */
    *rail(it, r) {
      const S = r.spot, q = () => pose(S.ry, [0.95, 0, -0.1], [0, 0, -1]); look(S.x, 1.4, S.z + 20); A.film(() => { const pos = V(S.x + r.cam[0], r.cam[1], S.z + r.cam[2]), L = V(S.x - 1.2, 1.55, S.z + 9), t0 = Game.time, o = { pos: pos.clone(), look: L, fov: Game.fovFor(50) }; Game.frame(() => { o.pos.copy(pos); if (!Game.calm) { o.pos.x += Math.sin((Game.time - t0) * 0.12) * 0.25; o.pos.y += Math.sin((Game.time - t0) * 0.17) * 0.05; } return o; }, 2.2); }); yield* go(S.x, S.z, S.ry);
      for (const [h, k] of [["R", 1], ["L", -1]]) { hand(h, () => rel(S, r.reach, 0.27 * k, r.h + 0.035), { T: 0.7, q, curl: [0.25, 0.62, 0.65, 0.68, 0.72] }); yield* wait(0.14); } yield* wait(0.9); it.fn(); smile(0.35); let t = 0; const pts = [[-8, 1.2, 20], [7, 2.4, 20], [0, 0.6, 14], [3, 3.2, 20]]; let i = 0; while (true) { if (t <= 0) { const p = pts[i++ % 4]; look(S.x + p[0], p[1], S.z + p[2]); t = 4 + Math.random() * 3; } t -= A.dt(); yield; }
    },

    /* pick up the pen and sign */
    *guestbook(it, r) {
      const S = r.spot, g = r.g, pen = r.pen, open = () => !UI.els["modal-wrap"].classList.contains("hidden"), t = V(-0.02, 0, 0), tip = () => at(r.page, t.x, 0.004 + t.y, t.z), pq = quat(pen); let up = false; try {
        look(at(r.page)); A.film(() => Game.beside({ x: at(g).x, y: 1.1, z: at(g).z }, { at: S, d: 2.1, h: 0.4, k: 1.7 })); yield* go(S.x, S.z, S.ry); hand("L", () => at(r.page, -0.2, 0.02, 0.05), { T: 0.6, q: () => pose(S.ry, [0.85, 0.35, -0.2], [0, 0, -1]), curl: FLAT });
        const grip = () => at(pen, 0, 0.045, 0), gq = () => pose(S.ry, [0.62, -0.42, -0.6], [-0.25, -0.75, -0.35]); yield* reach("R", grip, { T: 0.5, tip: 1.75, q: gq, curl: SOFT }); hand("R", grip, { T: 0.12, tip: 1.75, q: gq, curl: PINCH }); yield* wait(0.14); const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, -0.45)).premultiply(quat(r.page));
        up = true; yield* move(pen, 0.5, tip, lean, 0.05); it.fn(); look(tip()); let n = 0;
        while (true) { r.line(n % 5); const y0 = (n % 5) * 0.03; for (let u = 0; u < 1;) { const d = A.dt(); u = Math.min(1, u + d / 1.5); const w = u * 60; t.set(-0.02 + u * 0.15 + Math.sin(w * 0.9) * 0.003, 0, -0.06 + y0 + Math.sin(w) * 0.006 * (0.5 + 0.5 * Math.sin(u * 23))); r.ink(t.x, t.z, u); A.setWorld(pen, tip(), lean); yield; } n++; const from = t.clone(), to = V(-0.02, 0, -0.06 + (n % 5) * 0.03); yield* run(0.35, (e) => { t.lerpVectors(from, to, e); t.y = Math.sin(e * PI) * 0.03; A.setWorld(pen, tip(), lean); }); t.y = 0; if (n > 1 && !open()) break; if (n > 3) { while (open()) yield; break; } }
        yield* home(pen, 0.5, 0.04); up = false; free(); smile(0.7); yield* wait(0.4);
      } finally { if (up) back(pen); r.dry(); }
    },

    /* a wave to the front desk, and one back */
    *hello(it, r) {
      const p = P(), n = Game.F.npcs.find((q) => q.id === r.who || q.model === r.who || (q.spec && q.spec.model === r.who)), T = n ? n.root.position : V(it.x, 0, it.z - 3), ry = Math.atan2(T.x - p.x, T.z - p.z); look(T.x, 1.58, T.z); sfx("blip"); smile(0.9); A.film(() => Game.beside({ x: T.x, y: 1.35, z: T.z }, { at: p, d: 4.5, k: 2.5, fov: 46 })); yield* face(ry, 1.0);
      let t = 0; const S = { x: p.x, z: p.z, ry }, sw = () => Math.sin(t * 11) * Math.min(1, t * 2); hand("R", () => rel(S, 0.22, 0.36 + sw() * 0.035, 1.52), { T: 0.42, q: () => pose(ry, [0.05, sw() * 0.32, 1], [1, 0, 0]), curl: FLAT }); if (n) { n.waved = true; loose(after(0.45, () => { n.play("wave", 0.3, true); n.mood = 0.7; })); } yield* run(0.75, () => { t += A.dt(); }); it.fn(); yield* run(0.7, () => { t += A.dt(); }); free("R"); yield* wait(0.5);
      while (r.busy && r.busy()) yield;
    },

    /* call the lift with a fingertip; the menu is already open */
    *lift(it, r) {
      const S = r.spot, b = r.button; it.fn(); look(b); yield* go(S.x, S.z, S.ry); const q = () => pose(S.ry, [1, -0.1, 0.1], [0, 0.2, -1]), o = (k) => V(b.x - Math.sin(S.ry) * k, b.y, b.z - Math.cos(S.ry) * k); yield* reach("R", o(0.05), { T: 0.4, tip: 1.85, q, curl: POINT }); hand("R", o(0), { T: 0.09, tip: 1.85, q, curl: POINT, arc: 0 }); yield* wait(0.1); sfx("blip"); yield* wait(0.12); free("R"); look(r.x, 1.7, r.z); yield* wait(0.5);
    },

    /* palms to the fire */
    *warm(it, r) {
      const S = r.spot, q = (k) => () => pose(S.ry, [0.3, 0.12 * k, 0.92], [1, 0, -0.3]); let t = 0; look(r.x, 0.6, r.z); A.film(() => Game.beside({ x: r.x, y: 0.95, z: r.z }, { at: S, d: 3.1, k: 2.2, h: 0.2 })); yield* go(S.x, S.z, S.ry); for (const [h, k] of [["R", 1], ["L", -1]]) hand(h, () => rel(S, 0.44 + Math.sin(t * 1.3 + k) * 0.015, k * 0.15, 1.02 + Math.sin(t * 1.1 + k * 2) * 0.015), { T: 0.7, q: q(k), curl: FLAT }); yield* wait(0.8); it.fn(); smile(0.6); yield* run(2.6, () => { t += A.dt(); });
      let u = 0; for (const [h, k] of [["R", 1], ["L", -1]]) hand(h, () => rel(S, 0.33 + Math.sin(u * 13) * 0.032 * k, k * 0.022, 1.08), { T: 0.4, q: () => pose(S.ry, [0.85, 0, 0.5], [0, -k, 0]), curl: FLAT }); yield* wait(0.42); yield* run(1.5, () => { u += A.dt(); }); for (const [h, k] of [["R", 1], ["L", -1]]) hand(h, () => rel(S, 0.44 + Math.sin(t * 1.3 + k) * 0.015, k * 0.15, 1.02), { T: 0.5, q: q(k), curl: FLAT }); yield* run(2.4, () => { t += A.dt(); }); free(); yield* wait(0.4);
    },
  });

  /* ---------- what you see with your eye to the glass ---------- */
  Things.scope = {
    on: false,
    /* the Moon as a ball, lit from the side, from NASA's flat map of it */
    ready() {
      const s = Things.scope; if (s.moon || s.asked) return; s.asked = true; const img = new Image();
      img.onload = () => {
        const W = img.width, H = img.height, a = document.createElement("canvas"); a.width = W; a.height = H; const ac = a.getContext("2d", { willReadFrequently: true }); ac.drawImage(img, 0, 0); const src = ac.getImageData(0, 0, W, H).data, N = 640, c = document.createElement("canvas"); c.width = c.height = N; const cx = c.getContext("2d"), out = cx.createImageData(N, N), d = out.data, sun = [0.74, 0.16, 0.65], tilt = 0.2, ct = Math.cos(tilt), st = Math.sin(tilt);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const X = (i + 0.5) / N * 2 - 1, Y = 1 - (j + 0.5) / N * 2, r2 = X * X + Y * Y; if (r2 > 1) continue; const Z = Math.sqrt(1 - r2), x = X * ct + Y * st, y = -X * st + Y * ct, u = (Math.atan2(x, Z) / (2 * Math.PI) + 0.5) * W, v = (0.5 - Math.asin(y) / Math.PI) * H, u0 = Math.floor(u) % W, v0 = Math.min(H - 2, Math.floor(v)), fu = u - Math.floor(u), fv = v - v0, u1 = (u0 + 1) % W, k = (p, q) => src[(q * W + p) * 4], g = (k(u0, v0) * (1 - fu) + k(u1, v0) * fu) * (1 - fv) + (k(u0, v0 + 1) * (1 - fu) + k(u1, v0 + 1) * fu) * fv;
          const l = Math.max(0, X * sun[0] + Y * sun[1] + Z * sun[2]), lit = Math.pow(l, 0.62) * 1.5 + 0.012, e = Math.min(1, (1 - Math.sqrt(r2)) * N * 0.4), b = Math.min(255, Math.pow(g / 255, 1.18) * 300 * lit), o = (j * N + i) * 4; d[o] = Math.min(255, b * 1.02); d[o + 1] = b * 0.99; d[o + 2] = b * 0.93; d[o + 3] = 255 * e;
        }
        cx.putImageData(out, 0, 0); s.moon = c;
      }; img.src = "assets/tex/moon_c.webp";
      const puff = s.puff = document.createElement("canvas"); puff.width = 512; puff.height = 256; const pc = puff.getContext("2d"); for (let i = 0; i < 70; i++) { const x = 60 + Math.random() * 390, y = 70 + Math.random() * 115, r = 24 + Math.random() * 60, q = pc.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "rgba(74,78,92,.13)"); q.addColorStop(1, "rgba(74,78,92,0)"); pc.fillStyle = q; pc.fillRect(0, 0, 512, 256); }
    },
    open() {
      const s = Things.scope; if (s.on) return; s.ready(); s.on = true; clearTimeout(s.gone); if (!s.el) { const e = s.el = document.createElement("div"); e.id = "scope"; e.innerHTML = `<canvas width="900" height="900" aria-label="The Moon through a telescope"></canvas><p>The Moon · 384,400 km<span>click or move to step back</span></p>`; document.body.appendChild(e); e.addEventListener("pointerdown", (v) => { v.preventDefault(); v.stopPropagation(); Acts.leave(); }); }
      const cv = s.el.firstChild, c = cv.getContext("2d"), t0 = performance.now(); s.el.classList.add("up"); void s.el.offsetWidth; s.el.classList.add("on"); sfx("open");
      const draw = () => {
        if (!s.el.classList.contains("up")) return; const t = (performance.now() - t0) / 1000, W = 900, sharp = Math.min(1, t / 2.2), calm = Game.calm ? 0 : 1, blur = Math.pow(1 - sharp, 2) * 26 + Math.max(0, Math.sin(Math.max(0, t - 2.2) * 2.4)) * Math.exp(-Math.max(0, t - 2.2) * 1.8) * 3; const g = c.createRadialGradient(W * 0.5, W * 0.5, 60, W * 0.5, W * 0.5, 460); g.addColorStop(0, "#0d1119"); g.addColorStop(1, "#05070c"); c.filter = "none"; c.fillStyle = g; c.fillRect(0, 0, W, W);
        if (s.moon) { const z = 700, x = W / 2 - z / 2 + Math.sin(t * 0.13) * 16 * calm + Math.sin(t * 7.1) * 0.6 * calm, y = W / 2 - z / 2 + Math.cos(t * 0.1) * 12 * calm + Math.sin(t * 8.3) * 0.6 * calm; c.filter = blur > 0.4 ? `blur(${blur.toFixed(1)}px)` : "none"; c.drawImage(s.moon, x, y, z, z); c.filter = "none"; }
        for (let i = 0; i < 4; i++) { const sp = 11 + i * 5, x = ((t * sp * calm + i * 520) % 2000) - 1000; c.globalAlpha = 0.9; c.drawImage(s.puff, x, 60 + i * 190 + Math.sin(i * 5) * 60, 1100, 340 + i * 30); } c.globalAlpha = 1;
        const v = c.createRadialGradient(W / 2, W / 2, 330, W / 2, W / 2, 452); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(0.75, "rgba(0,0,0,.35)"); v.addColorStop(1, "rgba(0,0,0,1)"); c.fillStyle = v; c.fillRect(0, 0, W, W); requestAnimationFrame(draw);
      }; draw();
    },
    close() { const s = Things.scope; if (!s.on) return; s.on = false; s.el.classList.remove("on"); s.gone = setTimeout(() => s.el.classList.remove("up"), 500); },
  };
}
