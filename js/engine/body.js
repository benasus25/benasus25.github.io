/* ============================================================
   SPARSH HQ v10 — body.js
   What makes the visitor move like a person rather than a pawn.
   · Stride: captured starts, stops and turns. The body goes where
     the actor went, so feet and floor always agree
   · Join: every change of clip carries the limbs' own momentum
     into the next one (inertialisation), so nothing cross-fades
   · Plant: a foot on the floor stays where it was put
   · Reach: hands go to things, and the back bends to help
   ============================================================ */
const Body = (() => {
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const a0 = V(), a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), q0 = Q(), q1 = Q(), q2 = Q(), q3 = Q(), sc = V();
  /* rotation <-> axis times angle, the short way round */
  const log = (q, o) => { const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z); if (l < 1e-7) return o.set(0, 0, 0); return o.set(q.x, q.y, q.z).multiplyScalar(s * 2 * Math.atan2(l, s * q.w) / l); };
  const exp = (v, o) => { const a = v.length(); if (a < 1e-7) return o.set(0, 0, 0, 1); return o.setFromAxisAngle(a3.copy(v).divideScalar(a), a); };
  const world = (b, p, q) => { b.updateWorldMatrix(true, false); b.matrixWorld.decompose(p || a5, q || q3, sc); };
  /* rotate a joint by a world-space rotation */
  const turnBy = (b, r) => { b.parent.getWorldQuaternion(q2); b.quaternion.premultiply(q2.clone().invert().multiply(r).multiply(q2)); };

  /* bend a two-bone limb so its end lands on `to` (world); `pole` says which way the joint in the middle points */
  function limb(A, B, C, to, pole, w = 1) {
    world(A, a0, q0); const pa = a0.clone(); world(B, a1, q0); const pb = a1.clone(); world(C, a2, q0); const pc = a2.clone(), keep = q0.clone();
    const l1 = pa.distanceTo(pb), l2 = pb.distanceTo(pc), t = pc.clone().lerp(to, w), at = t.clone().sub(pa); let d = U.clamp(at.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9985); at.normalize();
    // 1: open or close the middle joint to the right length
    const want = Math.acos(U.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)), ba = pa.clone().sub(pb).normalize(), bc = pc.clone().sub(pb).normalize(), now = Math.acos(U.clamp(ba.dot(bc), -1, 1));
    let ax = new THREE.Vector3().crossVectors(bc, ba); if (ax.lengthSq() < 1e-5) ax.crossVectors(bc, pole || UP); ax.normalize();
    turnBy(B, q1.setFromAxisAngle(ax, now - want));
    // 2: aim the whole limb
    world(C, a2); q1.setFromUnitVectors(a2.clone().sub(pa).normalize(), at); turnBy(A, q1.clone());
    // 3: swing the middle joint towards the pole
    if (pole) {
      world(B, a1); const e = a1.clone().sub(pa); e.addScaledVector(at, -e.dot(at)); const p = pole.clone().addScaledVector(at, -pole.dot(at));
      if (e.lengthSq() > 1e-5 && p.lengthSq() > 1e-5) { e.normalize(); p.normalize(); let an = Math.acos(U.clamp(e.dot(p), -1, 1)); if (a4.crossVectors(e, p).dot(at) < 0) an = -an; turnBy(A, q1.setFromAxisAngle(at, an * w).clone()); }
    }
    return keep;      // how the end was turned before, for whoever wants it kept
  }
  /* turn a joint to a world orientation */
  const orient = (b, q, w = 1) => { b.parent.getWorldQuaternion(q2); const l = q2.clone().invert().multiply(q); if (w >= 1) b.quaternion.copy(l); else b.quaternion.slerp(l, w); };

  /* ---------------- tracks ---------------- */
  const track = (n, t) => {
    const m = MOVES[n].t, N = MOVES[n].n, u = U.clamp(t * 30, 0, N - 1), i = Math.min(N - 2, Math.floor(u)), f = u - i, g = (k) => (m[i * 3 + k] + (m[i * 3 + 3 + k] - m[i * 3 + k]) * f) / 1000;
    return [g(0), g(1), g(2)];
  };
  const dur = (n) => (MOVES[n].n - 1) / 30;
  const pace = (n, t) => { const a = track(n, t - 0.04), b = track(n, t + 0.04); return Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(0.01, Math.min(dur(n), t + 0.04) - Math.max(0, t - 0.04)); };
  /* both toes at frame i, and where they're heading */
  const toes = (n, i, loop) => { const f = MOVES[n].f, N = MOVES[n].n, w = (j) => loop ? ((j % (N - 1)) + N - 1) % (N - 1) : U.clamp(j, 0, N - 1), a = w(i), b = w(i + 2), o = []; for (let k = 0; k < 6; k++) o.push(f[a * 6 + k] / 1000); for (let k = 0; k < 6; k++) o.push((f[b * 6 + k] - f[a * 6 + k]) / 1000 * 1.6); return o; };
  const gap = (x, y) => { let s = 0; for (let k = 0; k < 12; k++) s += (x[k] - y[k]) ** 2; return s; };
  /* the moment in a walk cycle whose legs look most like this */
  const phaseLike = (loop, t) => { let b = 0, bd = 1e9; const N = MOVES[loop].n - 1; for (let i = 0; i < N; i++) { const d = gap(toes(loop, i, true), t); if (d < bd) { bd = d; b = i; } } return b / N; };

  /* ---------------- where the visitor goes ---------------- */
  const top = (sp) => 9 - Math.min(3.4, sp * 0.8);
  function stride(P) {
    const s = P.stride = { mode: "rest", clip: null, t: 0, rate: 1, k: 1, since: 9, carry: V(), land: null, turnTo: null, jam: 0 };
    const G = People.GAIT[P.sex], loopOf = () => { let g = G[0][0], b = 9; for (const q of G) if (Math.abs(q[1] - P.spd) < b) { b = Math.abs(q[1] - P.spd); g = q[0]; } return g; };
    const enter = (mode, clip, t = 0, rate = 1, join = 0.11) => { s.mode = mode; s.clip = clip; s.t = t; s.rate = rate; s.k = 1; s.since = 0; s.jam = 0; s.land = null; P.join(join); };
    /* legs as they are right now, on the shared step clock */
    const legs = () => { const g = loopOf(), N = MOVES[g].n - 1, off = People.clips[P.sex][g].off; return toes(g, Math.round(((P.phase + off) % 1) * N), true); };
    const toLoop = (feet, join = 0.12) => { const g = loopOf(); if (feet) P.phase = ((phaseLike(g, feet) - People.clips[P.sex][g].off) % 1 + 1) % 1; enter("loop", null, 0, 1, join); P.acc = 0; };
    const nowToes = () => s.clip && MOVES[s.clip].f ? toes(s.clip, Math.round(s.t * 30)) : null;
    const turnClip = (off, walk) => { const A = Math.abs(off) * 57.3; let D = A < 90 ? 60 : A < 152 ? 120 : 180; const side = D === 180 && walk ? "left" : off > 0 ? "left" : "right"; return [`turn_${side}_${D}${walk ? "_to_walk" : ""}`, side === "left" ? 1 : -1]; };
    const bestStop = () => {
      const L = legs(), list = P.spd > 2.3 ? ["run_stop", "run_stop_m"] : ["walk_stop", "walk_stop_m"]; let b = null;
      for (const c of list) for (let i = 0; i < 19; i++) { const v = pace(c, i / 30); if (v < 0.95) break; const d = gap(toes(c, i), L) + i * 0.0006 + Math.max(0, 0.7 - v / P.spd) * 0.1; if (!b || d < b.d) b = { d, clip: c, t: i / 30, v, left: track(c, 9)[1] - track(c, i / 30)[1] }; }
      return b;
    };
    s.stopIn = () => { const b = bestStop(), r = U.clamp(P.spd / b.v, 1, 1.4); return { b, r, dist: b.left * U.clamp(P.spd / (b.v * r), 0.6, 1.3) }; };
    s.rest = (join = 0.16) => { s.land = null; if (s.mode !== "rest") enter("rest", null, 0, 1, join); P.spd = P.acc = P.tv = 0; s.carry.set(0, 0, 0); s.turnTo = null; };
    /* turn on the spot to face `ry` */
    s.face = (ry) => { s.turnTo = ry; };
    /* a scripted clip that moves the body too (sitting down, standing up) */
    s.script = (clip, o = {}) => { enter("script", clip, o.t || 0, o.rate || 1, o.join || 0.13); s.end = o.end; };

    /* one step: which way you want to go and how fast → how far the body really moves */
    s.step = (dt, want, aim, speed, o = {}) => {
      s.since += dt; let off = U.wrap(aim - P.ry), mx = 0, mz = 0, wasT = s.t;
      if (want) s.turnTo = null;
      if (s.mode === "rest") {
        P.spd = 0; P.tv = 0;
        if (want) {
          if (o.tiny) toLoop(null, 0.14);                                                 // half a step: no need to make an entrance
          else if (Math.abs(off) < 0.62) enter("start", speed > 4 ? "run_start" : "walk_start", speed > 4 ? 0.1 : 0.16, speed > 4 ? 1.1 : speed > 2.2 ? 1.5 : 1.3);
          else { const [c, sg] = turnClip(off, true); enter("turngo", c, 0.1, speed > 2.2 ? 1.6 : 1.4); s.sg = sg; }
        } else if (s.turnTo !== null) {
          const d = U.wrap(s.turnTo - P.ry);
          if (Math.abs(d) < 0.62) { const r = d * Math.min(1, dt * 7); P.ry += r; if (Math.abs(d) < 0.01) { P.ry = s.turnTo; s.turnTo = null; } }
          else { const [c, sg] = turnClip(d, false); enter("turn", c, 0.13, 1.5); s.sg = sg; }
        }
      }
      if (s.since === 0) wasT = s.t;      // just begun: nothing travelled yet
      if (s.mode === "turn" || s.mode === "turngo") {
        const goal = s.mode === "turn" ? s.turnTo : aim, end = dur(s.clip); s.t = Math.min(end, s.t + dt * s.rate);
        if (goal === null) { s.rest(); return [0, 0]; }
        const A = track(s.clip, wasT), B = track(s.clip, s.t), T = track(s.clip, 99)[2], left = T - A[2]; let d = U.wrap(goal - P.ry); if (d * s.sg < -0.6 && Math.abs(d) > 2.2) d += s.sg * Math.PI * 2;      // keep turning the way we started
        if (s.mode === "turngo" && d * s.sg < -0.12 && want) { P.spd = Math.max(P.spd, 0.6); toLoop(nowToes(), 0.13); return [Math.sin(P.ry) * P.spd * dt, Math.cos(P.ry) * P.spd * dt]; }      // changed your mind: walk out of it
        P.tv = U.damp(P.tv || 0, U.clamp(Math.abs(left) > 0.02 ? d * (B[2] - A[2]) / left / dt : d * 8, -9, 9), 30, dt); P.ry += P.tv * dt; off = U.wrap(goal - P.ry);
        const c = Math.cos(-B[2]), n = Math.sin(-B[2]), lx = B[0] - A[0], lz = B[1] - A[1], x = lx * c + lz * n, z = -lx * n + lz * c, cy = Math.cos(P.ry), sy = Math.sin(P.ry); mx = x * cy + z * sy; mz = -x * sy + z * cy;
        P.spd = Math.max(0, z / dt);
        if (s.mode === "turn") { if (s.t >= end - 0.12 || want) { if (!want && Math.abs(off) < 0.05) { P.ry = goal; } s.rest(0.13); if (Math.abs(off) > 0.01 && !want) s.turnTo = goal; } }
        else if (!want) { if (P.spd > 0.8) toLoop(nowToes()); else s.rest(0.18); }
        else if (Math.abs(off) < 0.3 && (P.spd > 1 || s.t >= end - 0.02) || s.t >= end - 0.02) { P.spd = Math.max(P.spd, 1); toLoop(nowToes(), 0.13); }
        else if (s.since > 0.25 && Math.abs(off) > Math.abs(left) + 1.1) { const [c2, sg] = turnClip(off, true); if (c2 !== s.clip) { enter("turngo", c2, 0.15, s.rate); s.sg = sg; } }
      } else if (s.mode === "start") {
        const end = dur(s.clip); s.t = Math.min(end, s.t + dt * s.rate); const d = track(s.clip, s.t)[1] - track(s.clip, wasT)[1];
        P.tv = U.damp(P.tv || 0, U.clamp(off * 7, -5, 5), 18, dt); P.ry += P.tv * dt; mx = Math.sin(P.ry) * d; mz = Math.cos(P.ry) * d; P.spd = d / dt;
        if (!want) { if (P.spd > 0.75) toLoop(nowToes()); else s.rest(0.18); } else if (s.t >= end - 0.02 || Math.abs(off) > 1.4 && s.since > 0.12) { P.spd = Math.max(P.spd, 0.6); toLoop(nowToes()); }
      } else if (s.mode === "stop") {
        const end = dur(s.clip); s.t = Math.min(end, s.t + dt * s.rate); const A = track(s.clip, wasT)[1], B = track(s.clip, s.t)[1], E = track(s.clip, 99)[1]; let d = (B - A) * s.k;
        if (s.land) { const lx = s.land.x - P.x, lz = s.land.z - P.z, L = Math.hypot(lx, lz), f = E - A > 1e-4 ? U.clamp((B - A) / (E - A), 0, 1) : 1; mx = lx * f; mz = lz * f; d = L * f; if (L > 0.25) { const h = U.wrap(Math.atan2(lx, lz) - P.ry); P.ry += h * Math.min(1, dt * 6); } }
        else { mx = Math.sin(P.ry) * d; mz = Math.cos(P.ry) * d; }
        P.spd = d / dt; P.tv = 0;
        if (want && !s.land || want && o.fresh) { s.land = null; if (P.spd > 0.9 && Math.abs(off) < 1.2) toLoop(nowToes()); else if (P.spd < 0.9) { s.mode = "rest"; return s.step(dt, want, aim, speed, o); } }
        else if (s.t >= end - 0.05 || B >= E - 0.004 && s.since > 0.5) { s.land = null; s.rest(0.2); }
      } else if (s.mode === "script") {
        const end = Math.min(dur(s.clip), s.end || 99), A = track(s.clip, wasT); s.t = Math.min(end, s.t + dt * s.rate); const B = track(s.clip, s.t), x = B[0] - A[0], z = B[1] - A[1], cy = Math.cos(P.ry), sy = Math.sin(P.ry); mx = x * cy + z * sy; mz = -x * sy + z * cy; s.done = s.t >= end - 1e-4;
      }
      if (s.mode === "loop") {
        // walking and running: a heading and a pace that lean into each other. A change of direction is an arc
        if (want && Math.abs(off) > 2.05 && P.spd > 0.7 && !o.path && s.since > 0.2) {         // straight back the way you came: plant, pivot, go
          const [c, sg] = turnClip(off, true); s.carry.set(Math.sin(P.ry) * P.spd, 0, Math.cos(P.ry) * P.spd); enter("turngo", c, 0.22, 1.55, 0.1); s.sg = sg;
        } else {
          const tp = top(P.spd); P.tv = U.damp(P.tv || 0, want ? U.clamp(off * 7, -tp, tp) : 0, 22, dt); P.ry = U.wrap(P.ry + P.tv * dt); off = U.wrap(aim - P.ry);
          const tk = 1 - U.clamp((Math.abs(off) - 0.5) / 1.5, 0, 0.9), goal = want ? speed * tk : 0; let done = false;
          if (want && o.left !== undefined && !o.tiny && P.spd > 0.95 && Math.abs(off) < 0.5) { const st = s.stopIn(); if (o.left <= st.dist * 1.04) { enter("stop", st.b.clip, st.b.t, st.r); s.land = o.land; done = true; } }
          else if (!want && P.spd > 0.95) { const st = s.stopIn(); enter("stop", st.b.clip, st.b.t, st.r); s.k = U.clamp(P.spd / (st.b.v * st.r), 0.6, 1.3); done = true; }
          if (!done) {
            P.acc = U.damp(P.acc || 0, U.clamp((goal - P.spd) * 6, -9, 4.2), 14, dt); P.spd = Math.max(0, P.spd + P.acc * dt);
            if (!want && P.spd < 0.08) s.rest(0.2);
          }
          const dir = P.ry + off * (o.path ? 0.65 : 0.2) * (want ? 1 : 0); mx = Math.sin(dir) * P.spd * dt; mz = Math.cos(dir) * P.spd * dt;
        }
      }
      if (s.carry.lengthSq() > 1e-4) { mx += s.carry.x * dt; mz += s.carry.z * dt; s.carry.multiplyScalar(Math.exp(-dt * 6.5)); }
      P.ry = U.wrap(P.ry); return [mx, mz];
    };
    /* the floor said no: something solid is in the way */
    s.blocked = (real, asked, dt) => {
      if (s.mode === "loop") { P.spd = U.lerp(P.spd, real / dt, 0.35); return; }
      if (s.mode === "stop") { if (real < asked * 0.4) s.k *= 0.6; return; }
      if (s.mode === "start" || s.mode === "turngo") { s.jam += dt; if (s.jam > 0.18) { P.spd = real / dt; toLoop(nowToes(), 0.16); } }
    };
    /* what to show: [clip, weight, seconds] */
    s.pose = (add) => { if (s.clip && s.mode !== "loop" && s.mode !== "rest") { add(s.clip, 1, s.t); return true; } return false; };
    return s;
  }

  /* ---------------- joining clips without a cross-fade ---------------- */
  function joiner(P) {
    const B = Object.values(P.nodes).filter((n) => n.isBone || /^Bip01/.test(n.name)).filter((n) => !/Eye|Nub/.test(n.name)).map((n) => ({ n, raw: n.quaternion.clone(), out: n.quaternion.clone(), prev: n.quaternion.clone(), x: V(), v: V() }));
    const H = P.nodes.Hips, h = { raw: H.position.clone(), out: H.position.clone(), prev: H.position.clone(), x: V(), v: V() }, st = { half: 0, B, h, last: 1 / 60 };
    P.join = (half = 0.12) => { st.want = half; };
    st.before = () => { for (const b of B) b.n.quaternion.copy(b.raw); H.position.copy(h.raw); };                       // the mixer only writes what changed: hand it back its own numbers
    st.after = (dt, again) => {
      if (st.want) {
        // how fast is the new motion already going? look a moment earlier in it
        const e = 1 / 60; again(-e); const was = B.map((b) => b.n.quaternion.clone()), hw = H.position.clone(); again(0);
        for (let i = 0; i < B.length; i++) { const b = B[i], cur = b.n.quaternion; log(q0.copy(b.out).multiply(q1.copy(cur).invert()), b.x); log(q0.copy(b.out).multiply(q1.copy(b.prev).invert()), b.v).divideScalar(st.last); b.v.sub(log(q0.copy(cur).multiply(q1.copy(was[i]).invert()), a0).divideScalar(e)); if (b.v.length() > 14) b.v.setLength(14); }
        h.x.copy(h.out).sub(H.position); h.v.copy(h.out).sub(h.prev).divideScalar(st.last).sub(a0.copy(H.position).sub(hw).divideScalar(e)); if (h.v.length() > 1.5) h.v.setLength(1.5);
        st.half = st.want; st.want = 0;
      }
      const y = 4 * 0.69314718 / Math.max(0.01, st.half) / 2, ey = Math.exp(-y * dt), decay = (x, v) => { a1.copy(x).multiplyScalar(y).add(v); x.addScaledVector(a1, dt).multiplyScalar(ey); v.addScaledVector(a1, -y * dt).multiplyScalar(ey); };
      for (const b of B) { b.raw.copy(b.n.quaternion); b.prev.copy(b.out); if (b.x.lengthSq() > 1e-8 || b.v.lengthSq() > 1e-6) { decay(b.x, b.v); b.n.quaternion.premultiply(exp(b.x, q0)); } b.out.copy(b.n.quaternion); }
      h.raw.copy(H.position); h.prev.copy(h.out); decay(h.x, h.v); H.position.add(h.x); h.out.copy(H.position); st.last = dt;
    };
    return st;
  }

  /* ---------------- feet that stay where they're put ---------------- */
  function planter(P) {
    const N = P.nodes, F = ["L", "R"].map((s) => ({ A: N[s + "_Thigh"], B: N[s + "_Calf"], C: N[s + "_Foot"], T: N[s + "_Toe0"], at: V(), last: V(), off: V(), v: V(), on: false, up: 0, fresh: true })), toe = V(), ank = V(), pole = V();
    return { F, reset() { for (const f of F) { f.on = false; f.off.set(0, 0, 0); f.fresh = true; } }, solve(dt, off) {
      for (const f of F) {
        world(f.T, toe); if (f.fresh || toe.distanceTo(f.last) > 0.5) { f.last.copy(toe); f.fresh = false; f.on = false; f.off.set(0, 0, 0); f.v.set(0, 0, 0); }
        const sp = Math.hypot(toe.x - f.last.x, toe.z - f.last.z) / dt, low = toe.y < 0.045 + (P.root.position.y || 0); f.last.copy(toe);
        const down = low && sp < (f.on ? 1.15 : 0.55) && !off;
        if (down && !f.on) { f.on = true; f.at.copy(toe).add(f.off); } else if (f.on && (!down || Math.hypot(f.at.x - toe.x, f.at.z - toe.z) > 0.17)) { f.on = false; f.v.set(0, 0, 0); }
        if (f.on) { f.off.set(f.at.x - toe.x, 0, f.at.z - toe.z); } else { const y = 13; a1.copy(f.off).multiplyScalar(y).add(f.v); f.off.addScaledVector(a1, dt).multiplyScalar(Math.exp(-y * dt)); f.v.addScaledVector(a1, -y * dt).multiplyScalar(Math.exp(-y * dt)); }
        const sink = Math.max(0, 0.004 + (off ? 0 : P.root.position.y || 0) - toe.y); f.dy = U.damp(f.dy || 0, sink, 30, dt);      // nor through the floor
        if (f.off.lengthSq() < 4e-6 && f.dy < 0.002) continue;
        world(f.C, ank); ank.y += f.dy; pole.set(Math.sin(P.root.rotation.y), 0.15, Math.cos(P.root.rotation.y)); const q = limb(f.A, f.B, f.C, ank.clone().add(f.off), null); orient(f.C, q);
      }
    } };
  }

  /* ---------------- hands that go to things ---------------- */
  function reacher(P) {
    const N = P.nodes, H = {}; const S = [N.Spine, N.Spine1, N.Spine2];
    for (const s of ["L", "R"]) {
      const f1 = N[s + "_Finger1"], f2 = N[s + "_Finger2"], f4 = N[s + "_Finger4"], X = f2.position.clone().normalize(), Z = f1.position.clone().sub(f4.position).normalize(), Y = V().crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); if (s === "L") { Y.negate(); Z.crossVectors(X, Y); }
      H[s] = { A: N[s + "_UpperArm"], B: N[s + "_Forearm"], C: N[s + "_Hand"], grip: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)), palm: f2.position.clone().multiplyScalar(0.95), tip: f2.position.length(), w: 0, to: V(), q: null, qw: 1, curl: [0, 0, 0, 0, 0], cw: 0, F: [0, 1, 2, 3, 4].map((i) => [N[`${s}_Finger${i}`], N[`${s}_Finger${i}1`], N[`${s}_Finger${i}2`]].filter(Boolean)), pole: null };
    }
    const lean = { p: 0 }, sh = V(), tgt = V(), qh = Q();
    /* ask for a hand: `to` is where the palm (or fingertips) should be, `q` which way the hand is turned (fingers x, out of the palm y, thumb z) */
    P.hand = (s) => H[s];
    return { H, lean, solve(dt) {
      let need = 0; const face = P.root.rotation.y;
      for (const s of ["L", "R"]) { const h = H[s]; if (h.w < 0.003) continue; world(h.A, sh); world(h.B, a1); const l1 = sh.distanceTo(a1); world(h.C, a2); const L = l1 + a1.distanceTo(a2), over = sh.distanceTo(h.to) - L * 0.93; need = Math.max(need, U.clamp(over * 1.9, 0, 0.75) * h.w); }
      lean.p = U.damp(lean.p, need, 9, dt);
      if (lean.p > 0.004) { a4.set(Math.cos(face), 0, -Math.sin(face)); for (const b of S) turnBy(b, q1.setFromAxisAngle(a4, lean.p / 3).clone()); turnBy(N.Neck, q1.setFromAxisAngle(a4, -lean.p * 0.45).clone()); }
      for (const s of ["L", "R"]) {
        const h = H[s]; if (h.w < 0.003) continue; const e = h.w * h.w * (3 - 2 * h.w);
        world(h.C, a0, qh); if (h.q) { qh.slerp(q0.copy(h.q).multiply(q1.copy(h.grip).invert()), e * h.qw); }
        world(h.C, a0); tgt.copy(h.palm).multiply(sc).multiplyScalar(h.reach === undefined ? 1 : h.reach).applyQuaternion(qh); const wrist = h.to.clone().sub(tgt), hand = qh.clone();
        const side = s === "R" ? -1 : 1, pole = h.pole || a4.set(Math.cos(face) * side * 0.75 - Math.sin(face) * 0.35, -1, -Math.sin(face) * side * 0.75 - Math.cos(face) * 0.35).clone();
        const q = limb(h.A, h.B, h.C, wrist, pole, e); orient(h.C, h.q ? hand : q, 1);
      }
    }, fingers() {
      for (const s of ["L", "R"]) { const h = H[s]; if (h.cw < 0.01) continue; h.F.forEach((f, i) => f.forEach((b, j) => b.quaternion.multiply(q1.setFromAxisAngle(People.CURL, (i ? 1.25 : 0.55) * h.curl[i] * (j ? 1 : 0.85) * h.cw)))); }
    } };
  }

  return { stride, joiner, planter, reacher, limb, orient, track, dur, pace, toes, world, turnBy };
})();
