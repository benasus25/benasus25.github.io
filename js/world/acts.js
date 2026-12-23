/* ============================================================
   SPARSH HQ — acts.js : using things. Every action is a small script (a generator) that walks you
   to the right spot, takes hold of the object, moves it, and lets go. The object leads and the
   hands follow it, so fingers stay on handles. Walk off at any moment: it puts itself back.
   ============================================================ */
"use strict";
const Acts = (() => {
  const PI = Math.PI, HP = PI / 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0);
  let dt = 1 / 60; const bg = [], P = () => Game.player, cur = () => Game.player.act, val = (f) => (typeof f === "function" ? f() : f);
  const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);      // minimum jerk: how a hand really moves
  const GRIP = [0.6, 0.95, 0.95, 0.95, 0.95], POINT = [0.6, 0.04, 0.9, 0.95, 0.95], PINCH = [0.45, 0.5, 0.5, 0.65, 0.75], FLAT = [0.05, 0.08, 0.06, 0.08, 0.12], SOFT = [0.2, 0.32, 0.34, 0.38, 0.42];

  /* ---------- time ---------- */
  function* run(d, fn) { let t = 0; do { t = Math.min(d, t + dt); if (fn) fn(ease(t / d), t / d, t); yield; } while (t < d); }
  const wait = (d) => run(d);
  function* till(f, max = 4) { let t = 0; while (!f() && (t += dt) < max) yield; }
  function* all(...g) { try { let on = true; while (on) { on = false; for (const q of g) if (!q.done_) { if (q.next().done) q.done_ = true; else on = true; } if (on) yield; } } finally { for (const q of g) if (!q.done_) q.return(); } }
  function* after(d, g) { yield* wait(d); if (typeof g === "function") g(); else yield* g; }
  const loose = (g) => { bg.push(g); return g; };

  /* ---------- where things are, as seen by whoever is standing at `ry` ---------- */
  const rel = (o, f, r, y) => V(o.x + Math.sin(o.ry) * f - Math.cos(o.ry) * r, y, o.z + Math.cos(o.ry) * f + Math.sin(o.ry) * r);
  const M4 = new THREE.Matrix4();
  /* a hand's attitude: which way the fingers point and which way the palm looks, each as [forward, right, up] */
  function pose(ry, f, p) {
    const w = (d) => V(Math.sin(ry) * d[0] - Math.cos(ry) * d[1], d[2], Math.cos(ry) * d[0] + Math.sin(ry) * d[1]); const X = w(f).normalize(), Y = w(p); Y.addScaledVector(X, -Y.dot(X)).normalize();
    return Q().setFromRotationMatrix(M4.makeBasis(X, Y, V().crossVectors(X, Y)));
  }
  const setWorld = (o, pos, q) => { const u = o.parent; u.updateWorldMatrix(true, false); o.position.copy(u.worldToLocal(pos.clone())); if (q) o.quaternion.copy(u.getWorldQuaternion(Q()).invert().multiply(q)); o.updateWorldMatrix(false, true); };
  const at = (o, x = 0, y = 0, z = 0) => { o.updateWorldMatrix(true, false); return o.localToWorld(V(x, y, z)); };
  const quat = (o) => o.getWorldQuaternion(Q());

  /* ---------- hands ---------- */
  const claims = { L: null, R: null };
  /* put a hand somewhere and keep it there: `to` and `q` may be functions, so the hand rides along with what it holds */
  function hand(s, to, o = {}) { const h = P().hand(s); claims[s] = { to, q: o.q || null, curl: o.curl || SOFT, tip: o.tip || 1, T: o.T || 0.42, arc: o.arc === undefined ? 0.12 : o.arc, pole: o.pole || null, t: 0, w0: h.w, from: h.w > 0.02 ? h.to.clone() : null, q0: h.w > 0.02 && h.q ? h.q.clone() : null }; }
  function* reach(s, to, o = {}) { hand(s, to, o); yield* wait(claims[s].T); }
  const free = (s) => { if (s) claims[s] = null; else claims.L = claims.R = null; };
  function hands() {
    const p = P(); if (!p || !p.hand) return;
    for (const s of ["L", "R"]) {
      const h = p.hand(s), c = claims[s];
      if (!c) { h.w = Math.max(0, h.w - dt / 0.42); h.cw = U.damp(h.cw, 0, 9, dt); if (!h.w) h.pole = null; continue; }
      c.t = Math.min(1, c.t + dt / c.T); const e = ease(c.t), g = val(c.to), q = val(c.q);
      if (c.from) { h.to.lerpVectors(c.from, g, e); h.to.y += Math.sin(e * PI) * c.arc * Math.min(1, c.from.distanceTo(g) * 1.6); } else h.to.copy(g);
      h.w = Math.max(h.w, c.w0 + (1 - c.w0) * c.t); h.pole = c.pole;
      if (q) { h.q = c.q0 ? c.q0.clone().slerp(q, e) : q.clone(); h.qw = c.q0 || !c.from ? 1 : Math.max(h.qw || 0, e); } else h.qw = U.damp(h.qw === undefined ? 1 : h.qw, 0, 10, dt);
      h.reach = U.damp(h.reach === undefined ? 1 : h.reach, c.tip, 12, dt); h.cw = U.damp(h.cw, 1, 10, dt); for (let i = 0; i < 5; i++) h.curl[i] = U.damp(h.curl[i], c.curl[i], 13, dt);
    }
  }

  /* ---------- things ---------- */
  const keep = (o) => { if (!o.userData.home) o.userData.home = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }; return o; };
  /* move an object to a place in the world, along a natural arc */
  function* move(o, T, to, q, arc = 0) { keep(o); const a = o.getWorldPosition(V()), b = quat(o), v = V(); o.userData.busy = true; yield* run(T, (e) => { v.lerpVectors(a, val(to), e); v.y += Math.sin(e * PI) * arc; setWorld(o, v, q ? b.clone().slerp(val(q), e) : null); }); }
  function* home(o, T = 0.5, arc = 0.05) { const h = o.userData.home; if (!h) return; const a = o.position.clone(), b = o.quaternion.clone(); yield* run(T, (e) => { o.position.lerpVectors(a, h.p, e); o.position.y += Math.sin(e * PI) * arc; o.quaternion.slerpQuaternions(b, h.q, e); }); o.userData.busy = false; }
  const back = (o) => { const h = o.userData.home; if (h && o.userData.busy) loose(home(o, 0.45, 0.02)); };

  /* ---------- the body ---------- */
  function* face(ry, max = 1.7) { const p = P(), S = p.stride; if (Math.abs(U.wrap(ry - p.ry)) < 0.02) return; S.face(ry); yield* till(() => Math.abs(U.wrap(ry - p.ry)) < 0.16, max); }      // (the last few degrees finish while the hands start)
  const clear = (x, z, R = 0.24) => { const F = Game.F, b = F.bounds; if (x < b.x1 + R || x > b.x2 - R || z < b.z1 + R || z > b.z2 - R) return false; for (const c of F.colliders) if (x > c.x1 - R && x < c.x2 + R && z > c.z1 - R && z < c.z2 + R) return false; return true; };
  /* walk to an exact spot (round the furniture, then the last steps straight in) and turn to `ry` */
  function* go(x, z, ry, via) {
    const p = P(), a = p.act, S = p.stride, pts = (via || []).concat([{ x, z }]).map((q) => ({ x: q.x, z: q.z })), first = pts[0], d0 = Math.hypot(first.x - p.x, first.z - p.z);
    if (Math.hypot(x - p.x, z - p.z) > 0.06) {
      const walk = function* (path, clip) { let l = 0, q = p; for (const w of path) { l += Math.hypot(w.x - q.x, w.z - q.z); q = w; } a.walking = true; p.noclip = !clip; p.path = path; p.pathLen = l; p.pending = null; p.stuckT = 0; p.stuckX = p.x; p.stuckZ = p.z; p.moved = false; while (p.path) { if (p.path !== path) { A.defer(); a.away = true; return; } yield; } };
      if (d0 > 1.4) { const path = Game.findPath(Game.F, p.x, p.z, first.x, first.z); if (path && path.length) { if (Math.hypot(path[path.length - 1].x - first.x, path[path.length - 1].z - first.z) < 0.35) path.pop(); if (path.length) { path.push(...pts); yield* walk(path, false); } else yield* walk(pts, false); } else yield* walk(pts, false); } else yield* walk(pts, false);
      a.walking = false; if (a.away) { a.kill = true; yield; return; }
      if (ry !== undefined) S.face(ry); const rx = x - p.x, rz = z - p.z; yield* all(till(() => { if (S.mode === "stop" && p.spd < 0.25 && S.since > 0.12) S.rest(0.22); return S.mode !== "stop" && S.mode !== "loop"; }, 0.8), run(0.26, ((w) => (e) => { p.x += rx * (e - w); p.z += rz * (e - w); w = e; })(0)));
    }
    p.noclip = true; if (ry !== undefined) yield* face(ry);
  }
  const hips = () => at(P().nodes.Hips).y;
  /* hold or play a captured clip by hand */
  function* clip(name, o = {}) { const p = P(), a = p.play(name, o.fade || 0.3); if (!a) return; a.hold = true; const from = o.from || 0, to = o.to === undefined ? a.clip.dur : o.to, r = o.rate || 1; a.t = from; let t = 0; const L = Math.abs(to - from) / r; while (t < L) { t += dt; a.t = from + Math.sign(to - from) * Math.min(L, t) * r - dt; yield; } }
  function* still(t = 99) { const p = P(), a = p.layer, k = a ? a.t : 0; let u = 0; while (u < t) { u += dt; if (p.layer === a && a) a.t = k - dt; yield; } }
  /* down on your haunches and up again */
  const crouch = (rate = 1.35, from = 0.62) => loose((function* () { const p = P(), a = p.act; low(1); yield* clip("crouch_in", { rate, fade: 0.32, from }); const L = p.layer; while (p.act === a && p.layer === L && p.layerName === "crouch_in") { L.t = L.clip.dur - 0.002 - dt; yield; } })());
  const rise = (rate = 1.35) => loose((function* () { const p = P(); low(0); yield* clip("crouch_out", { rate, fade: 0.2, from: 0.22 }); if (p.layerName === "crouch_out") p.play("idle", 0.3); })());
  const low = (k) => { if (cur()) cur().low = k; };
  const look = (x, y, z) => { const a = cur(); if (a) a.look = x === null ? null : x.isVector3 ? x : { x, y, z }; };

  /* ---------- starting, stopping ---------- */
  const A = {
    bg, GRIP, POINT, PINCH, FLAT, SOFT, DO: {},
    start(it, name) {
      const p = P(); if (p.act) { if (p.act.it !== it) A.next = it; A.leave(); return; }
      gsap.killTweensOf(p); p.path = null; p.pending = null; p.noFidget = true;
      const a = p.act = { it, name, shot: 0, mood: p.mood, low: 0 }; a.gen = A.DO[name](it, it.rig || {}); A.tick(0);
    },
    /* you've moved off: stop what you're doing, let go, stand up if you must */
    leave() { const a = cur(); if (!a || a.leaving) return; if (a.busy) { a.kill = true; return; } a.leaving = true; a.walking = false; P().path = null; const g = a.gen; a.gen = null; if (g) g.return(); if (a.exit) a.gen = a.exit(); else A.end(); },
    /* you clicked somewhere else: finish letting go, then set off */
    defer() { const p = P(); p.act.resume = { path: p.path, pending: p.pending, len: p.pathLen }; p.path = p.pending = null; },
    /* no goodbyes: a lift ride or a scene needs the body now */
    quit() { const p = P(), a = p && p.act; if (!a) return; if (a.busy) { a.kill = a.now = true; return; } a.leaving = true; const g = a.gen; a.gen = null; if (g) g.return(); A.end(); },
    end() {
      const p = P(), a = p.act; if (!a) return; p.act = null; p.noFidget = false; if (a.tidy) a.tidy(); if (p.y) { const y = p.y; loose(run(0.35, (e) => { if (!p.act) p.y = y * (1 - e); })); } p.noclip = false; p.soft = true; p.mood = a.mood; p.airborne = false; p.after = null; p.sitting = null; free(); if (p.stride.mode === "script") p.stride.rest(0.25);
      if (p.layer && !p.layerOnce && !p.carry) p.play("idle", 0.35); if (a.shot && Game.cam.shotId === a.shot && Game.cam.mode === "shot") Game.release(1.3);
      const r = a.resume; if (r && Game.state === "play") { p.path = r.path; p.pending = r.pending; p.pathLen = r.len; p.stuckT = 0; p.stuckX = p.x; p.stuckZ = p.z; }
      const n = A.next; A.next = null; if (n && Game.state === "play" && Math.hypot(p.x - n.x, p.z - n.z) < n.r + 0.6) Game.useInteract(n);
    },
    /* the lens for this action */
    film(fn) { const a = cur(); fn(); a.shot = Game.cam.shotId; },
    tick(d) {
      const p = P(), a = p.act; if (!a) return; dt = d || 1e-4; const g = a.gen; if (!g) { A.end(); return; }
      a.busy = true; let r; try { r = g.next(); } catch (e) { console.error("act " + a.name + ":", e); r = { done: true }; } a.busy = false;
      if (a.kill) { a.kill = false; if (a.now) A.quit(); else A.leave(); } else if (r.done && p.act === a && a.gen === g) A.end();
    },
    /* every frame, whatever is going on: things settling back, hands letting go */
    update(d) { dt = d; for (let i = bg.length - 1; i >= 0; i--) if (bg[i].next().done) bg.splice(i, 1); hands(); const p = P(); if (p) { p.low = U.damp(p.low || 0, p.act ? p.act.low : 0, 4, d); const b = p.act && !p.act.leaving && p.act.stoop || 0; p.stoop = U.damp(p.stoop || 0, b, 7, d); if (!b && Math.abs(p.stoop) < 1e-3) p.stoop = 0; } },      // a bent back belongs to the action: it always straightens afterwards
  };
  return Object.assign(A, { dt: () => dt, V, Q, UP, HP, PI, run, wait, till, all, after, loose, rel, pose, setWorld, at, quat, hand, reach, free, keep, move, home, back, face, go, clear, clip, still, hips, crouch, rise, low, look, ease, cur, P });
})();
