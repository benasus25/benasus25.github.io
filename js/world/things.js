/* ============================================================
   SPARSH HQ — things.js : what each thing does when you use it. The movements are Acts scripts
   (acts.js); the props they need are built with the floor, so nothing is made mid-visit.
   ============================================================ */
"use strict";
const Things = {
  /* a long-spouted brass can: x runs towards the spout, the hoop handle arches over the top */
  can(F) {
    const g = new THREE.Group(), b = Kit.metal(0xb98a45, 0.3), PI = Math.PI; F.group.add(g);
    Kit.L(g, [[0, 0], [0.088, 0], [0.094, 0.01], [0.09, 0.15], [0.072, 0.19], [0.05, 0.2], [0.05, 0.212], [0.044, 0.212], [0.044, 0.196], [0, 0.17]], b, 0, 0, 0, { seg: 40 });
    const tube = (pts, r, n = 28) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 10, false), b); m.castShadow = true; g.add(m); };
    tube([[0.075, 0.035, 0], [0.16, 0.07, 0], [0.24, 0.19, 0], [0.31, 0.262, 0], [0.345, 0.272, 0]], 0.0095); tube([[0.06, 0.18, 0], [0.055, 0.27, 0], [0.0, 0.335, 0], [-0.07, 0.29, 0], [-0.092, 0.16, 0], [-0.088, 0.06, 0]], 0.0075, 40);
    return g;
  },
  /* one pool of water per floor, ready before it's needed */
  drops(F) {
    if (F.drops) return F.drops; const N = 90, m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0095, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd8efff, roughness: 0.04, metalness: 0, envMapIntensity: 2.2, transparent: true, opacity: 0.72 }), N), o = new THREE.Object3D(), ds = []; m.frustumCulled = false; m.castShadow = false;
    o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < N; i++) m.setMatrixAt(i, o.matrix); F.group.add(m); let live = 0;
    const D = F.drops = { emit(p, v, floor) { if (ds.length < N) ds.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, floor }); }, m };
    F.dynamic.push({ update(dt) { if (!ds.length && !live) return; for (let i = ds.length - 1; i >= 0; i--) { const d = ds[i]; d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < d.floor) ds.splice(i, 1); }
      ds.forEach((d, i) => { o.position.set(d.x, d.y, d.z); o.quaternion.setFromUnitVectors(Acts.UP, Things._v.set(d.vx, d.vy, d.vz).normalize()); o.scale.set(1, 1 + Math.hypot(d.vx, d.vy, d.vz) * 1.5, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); o.scale.setScalar(0); o.updateMatrix(); for (let i = ds.length; i < live; i++) m.setMatrixAt(i, o.matrix); live = ds.length; m.instanceMatrix.needsUpdate = true; } });
    return D;
  },
  _v: new THREE.Vector3(),
  /* once a floor's furniture is down: find each action the place you'd stand to do it */
  dress(F) {
    const was = Game.F; Game.F = F;      // (the helpers ask the floor they're on)
    try { for (const it of F.interact) { if (Things.ready[it.act]) Things.ready[it.act](F, it, it.rig); if (it.focus && !it.focus.w && !it.focus.d) Things.measure(F, it.focus); } } finally { Game.F = was; }
  },
  /* how big is the board you look at when you open this? (so the lens can stand back far enough) */
  measure(F, f) {
    if (!F._boards) { F._boards = []; F.group.updateMatrixWorld(true); F.group.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.material || !o.material.map) return; const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), w = Math.hypot(s.x, s.z); if (w > 0.4 && w < 11 && s.y > 0.3 && s.y < 5) F._boards.push({ b, w, h: s.y, c: b.getCenter(new THREE.Vector3()) }); }); }
    const q = new THREE.Vector3(f.x, f.y === undefined ? 1.5 : f.y, f.z); let best = null; for (const k of F._boards) if (k.b.distanceToPoint(q) < 0.35 && k.c.distanceTo(q) < 0.5 && (!best || k.w * k.h > best.w * best.h)) best = k; if (best) { f.w = best.w; f.h = best.h; }
  },
  /* the clearest place to stand `d` metres from something, facing it; `near` pulls it one way, `also` can veto */
  stand(F, x, z, d, near, also) { let best = null, bs = -1e9; for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (!Acts.clear(X, Z, 0.26)) continue; const [ci, cj] = Game.navCell(F, X, Z); if (!Game.navFree(F, ci, cj)) continue; const o = { x: X, z: Z, ry: U.wrap(a + Math.PI) }; if (also && !also(o)) continue; const s = -Math.hypot(X - near.x, Z - near.z); if (s > bs) { bs = s; best = o; } } return best; },
  ready: {
    water(F, it, r) {
      const d = 0.5 + 0.22 * r.s, put = (o) => Acts.rel(o, 0.3, 0.36, 0); let S = Things.stand(F, it.x, it.z, d, { x: 0, z: 0 }, (o) => { const c = put(o); return Acts.clear(c.x, c.z, 0.12); }) || Things.stand(F, it.x, it.z, d + 0.1, { x: 0, z: 0 }); if (!S) S = { x: it.x, z: it.z + d, ry: Math.PI };
      const can = Things.can(F), c = put(S); can.position.copy(c); can.rotation.y = S.ry - Math.PI / 2 - 0.5; r.can = Acts.keep(can); r.spot = S; r.drops = Things.drops(F);
    },
  },
};

{
  const A = Acts, { V, HP, PI, run, wait, all, after, loose, rel, pose, at, quat, hand, reach, free, move, home, back, face, go, clip, crouch, rise, low, look, cur, GRIP, POINT, PINCH, FLAT, SOFT } = Acts, sfx = (n) => AudioSys.sfx(n), P = () => Game.player;
  const yaw = (ry) => new THREE.Quaternion().setFromAxisAngle(A.UP, ry), tilt = (q, x, y, z, a) => q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(x, y, z), a));
  const smile = (k) => { P().mood = k; };

  Object.assign(A.DO, {
    /* anything with something to read: turn to it, touch it, and it opens */
    *touch(it) {
      const p = P(), f = it.focus || { x: it.x, z: it.z }, d = Math.hypot(f.x - p.x, f.z - p.z), ry = d > 0.15 ? Math.atan2(f.x - p.x, f.z - p.z) : p.ry, y = U.clamp(it.touchY || (f.y === undefined ? it.y - 0.7 : f.y), 0.95, 1.55); look(f.x, f.y === undefined ? y : f.y, f.z); sfx("blip");
      if (it.focus) A.film(() => Game.focusOn(Object.assign({ ry: Math.atan2(it.x - it.focus.x, it.z - it.focus.z) }, it.focus)));
      yield* all(face(ry, 0.9), (function* () {
        yield* wait(Math.min(0.4, Math.abs(U.wrap(ry - p.ry)) * 0.22)); const o = { x: p.x, z: p.z, ry }, out = U.clamp(d - 0.02, 0.42, 0.6), tap = V(), tgt = (k) => () => tap.copy(rel(o, out + k, 0.13, y));
        yield* reach("R", tgt(-0.05), { T: 0.34, tip: 1.85, curl: POINT, q: () => pose(ry, [1, -0.12, 0.12], [0, 0.15, -1]) }); hand("R", tgt(0.015), { T: 0.1, tip: 1.85, curl: POINT, q: () => pose(ry, [1, -0.12, 0.12], [0, 0.15, -1]), arc: 0 }); yield* wait(0.07); it.fn(); yield* wait(0.12); free("R"); yield* wait(0.35);
      })());
      const back = cur(); if (back.shot) { while (Game.cam.mode === "shot" && Game.cam.shotId === back.shot && !UI.els.panel.classList.contains("hidden")) yield; }      // stand and read until you close it
    },

    /* crouch for the can, carry it over, pour, watch the plant lift, put it back */
    *water(it, r) {
      const S = r.spot, can = r.can, q0 = yaw(S.ry - HP), soil = r.soil, top = V(it.x, soil + 0.5, it.z);
      const grip = (k) => at(can, -0.012 - 0.075 * k, 0.327 - 0.04 * k, 0).addScaledVector(V(0, -1, 0).applyQuaternion(quat(can)), 0.016 * (1 - k)).addScaledVector(V(0.7, -0.7, 0).applyQuaternion(quat(can)), 0.018 * k), hold = (k) => { const m = new THREE.Matrix4().makeRotationFromQuaternion(quat(can)), b = 0.95 * k, X = V(Math.sin(b), -Math.cos(b), 0).transformDirection(m), Y = V(0, 0, -1).transformDirection(m); return A.Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, V().crossVectors(X, Y))); };
      let k = 0; const H = () => grip(k), HQ = () => hold(k);
      try {
        look(it.x, soil + 0.3, it.z); A.film(() => Game.beside({ x: it.x, y: 0.95, z: it.z }, { at: S, d: 3.2, h: 0.4, up: -0.12 })); yield* go(S.x, S.z, S.ry);
        look(at(can, 0, 0.2, 0)); crouch(1.6); yield* wait(0.16); yield* reach("R", H, { T: 0.5, q: HQ, curl: SOFT }); hand("R", H, { T: 0.12, q: HQ, curl: GRIP }); yield* wait(0.14);
        // up it comes: the legs do the lifting
        look(top); rise(1.5); { const a = at(can), qa = quat(can), sh = P().nodes.R_UpperArm, y0 = at(sh).y; let y = a.y; can.userData.busy = true; yield* run(0.95, (e) => { const up = U.clamp((at(sh).y - y0 - 0.04) / 0.42, 0, 1); y = U.damp(y, 0.66 * up, 16, 1 / 60); A.setWorld(can, a.clone().lerp(rel(S, 0.3, 0.27, 0), e).setY(y), qa.clone().slerp(q0, e)); }); }
        const tq = tilt(q0, 0, 0, 1, -0.62), tip = V(0.35, 0.272, 0), sy = U.clamp(soil + 0.42, 0.8, 0.98), spout = V(it.x, sy, it.z).lerp(V(S.x, sy, S.z), 0.16), want = (q) => spout.clone().sub(tip.clone().applyQuaternion(q)); hand("L", () => rel(S, 0.2, -0.24, 0.98), { T: 0.8, curl: SOFT });
        yield* all(move(can, 0.62, want(q0), q0, 0.05), run(0.62, (e) => { k = e; })); free("L");
        r.wet = 0; let pour = 0, acc = 0; const o0 = quat(can); sfx("water");
        const drip = () => { acc += pour * 1.6; const a = at(can, 0.352, 0.272, 0), b = at(can, 0.3, 0.262, 0), v = a.clone().sub(b).normalize().multiplyScalar(0.55 + 0.25 * pour); while (acc > 0.5) { acc -= 0.5; r.drops.emit(a, v.clone().add(V((Math.random() - 0.5) * 0.07, 0, (Math.random() - 0.5) * 0.07)), soil + 0.02); } };
        const pivot = () => { A.setWorld(can, want(quat(can)), null); };
        smile(0.5); yield* run(0.4, (e) => { A.setWorld(can, can.getWorldPosition(V()), o0.clone().slerp(tq, e)); pivot(); pour = Math.max(0, e - 0.4) * 1.6; drip(); });
        loose(r.perk()); yield* run(1.7, (e, u) => { pour = 1; const sw = Math.sin(u * PI * 2) * 0.05; spout.x += Math.cos(S.ry) * sw * 0.014; spout.z -= Math.sin(S.ry) * sw * 0.014; pivot(); drip(); });
        it.fn(); yield* run(0.34, (e) => { A.setWorld(can, can.getWorldPosition(V()), tq.clone().slerp(q0, e)); pivot(); pour = Math.max(0, 0.7 - e) * 1.2; drip(); });
        // and back where it lives
        yield* all(move(can, 0.5, () => rel(S, 0.3, 0.3, 0.58), q0), run(0.5, (e) => { k = 1 - e; })); look(at(can, 0, 0, 0)); crouch(1.5); yield* wait(0.1); yield* home(can, 0.62, 0); free("R"); yield* wait(0.12); look(top); rise(1.45); yield* wait(0.8);
      } finally { back(can); }
    },

    *bell(it, r) {
      const b = r.g, S = r.spot, q = () => pose(S.ry, [1, 0.12, -0.18], [0.1, 0, -1]), over = (y) => () => at(b, 0, 0, 0).setY(b.position.y + y); look(it.x, 1.2, it.z); A.film(() => Game.beside({ x: it.x, y: 1.25, z: it.z }, { at: S, d: 2.5 }));
      yield* go(S.x, S.z, S.ry); yield* reach("R", over(0.2), { T: 0.42, q, curl: FLAT }); for (let i = 0; i < 2; i++) { hand("R", over(0.105), { T: 0.09, q, curl: FLAT, arc: 0 }); yield* wait(0.08); if (i) sfx("chime"); else it.fn(); r.ding(); hand("R", over(0.21), { T: 0.2, q, curl: FLAT, arc: 0 }); yield* wait(0.2); } free(); smile(0.6); look(0.2, 1.55, -5.4); yield* wait(0.9);
    },

    /* press the button, let it pour, take the cup, drink, put it down */
    *coffee(it, r) {
      const g = r.g, S = r.spot, cup = r.cup, L = (x, y, z) => at(g, x, y, z), face_ = pose(S.ry, [1, -0.1, 0.05], [0, 0.2, -1]), mouth = () => { const h = P().nodes.Head, m = at(h, 0, 0, 0); return V(m.x + Math.sin(S.ry) * 0.115, m.y + 0.045, m.z + Math.cos(S.ry) * 0.115); };
      const cq0 = quat(cup), cq = yaw(S.ry - HP - 0.35), grip = () => at(cup, 0.052, 0.055, 0), gq = (up) => () => pose(S.ry, [0.72, 0.66, up || 0], [-0.62, 0.78, 0.05]); let tip = 0;
      try {
        look(L(r.x, 1.15, 0)); A.film(() => Game.beside({ x: L(r.x, 0, 0).x, y: 1.2, z: L(r.x, 0, 0).z }, { at: S, d: 2.3, k: 1.4 })); yield* go(S.x, S.z, S.ry);
        yield* reach("R", () => at(r.em, 0.23, 0.33, 0.26), { T: 0.42, tip: 1.85, curl: POINT, q: face_ }); hand("R", () => at(r.em, 0.23, 0.33, 0.235), { T: 0.09, tip: 1.85, curl: POINT, q: face_, arc: 0 }); yield* wait(0.1); sfx("coffee"); r.pour(1.7); yield* wait(0.12); hand("R", () => rel(S, 0.24, 0.24, 1.0), { T: 0.5, curl: SOFT }); yield* wait(0.5); free("R"); yield* wait(1.05);
        yield* reach("R", grip, { T: 0.42, q: gq(0), curl: SOFT }); hand("R", grip, { T: 0.1, q: gq(0), curl: GRIP }); yield* wait(0.1); look(null);
        yield* move(cup, 0.7, () => rel(S, 0.26, 0.08, 1.2), cq, 0.03); smile(0.45); yield* wait(0.35); it.fn();
        for (let i = 0; i < 2; i++) {
          yield* move(cup, 0.55, () => mouth().add(V(Math.sin(S.ry) * 0.035, -0.105, Math.cos(S.ry) * 0.035)), cq); const a = quat(cup), ax = V(Math.cos(S.ry), 0, -Math.sin(S.ry)); yield* run(0.95, (e, u) => { tip = Math.sin(u * PI) * 0.5; const q = new THREE.Quaternion().setFromAxisAngle(ax, -tip).multiply(a); A.setWorld(cup, mouth().add(V(Math.sin(S.ry) * (0.035 + tip * 0.02), -0.105 + tip * 0.03, Math.cos(S.ry) * (0.035 + tip * 0.02))), q); P().tiltBack = tip * 0.34; }); r.fill(1 - (i + 1) * 0.3);
          yield* move(cup, 0.5, () => rel(S, 0.26, 0.08, 1.2), cq); smile(0.8); yield* wait(i ? 0.2 : 0.8);
        }
        look(at(r.em, 0, 0, 0.2)); yield* move(cup, 0.6, () => at(r.em, cup.userData.home.p.x, cup.userData.home.p.y, cup.userData.home.p.z), cq0, 0.05); cup.userData.busy = false; free(); yield* wait(0.3);
      } finally { back(cup); P().tiltBack = 0; loose(after(1.2, () => r.fill(1))); }
    },

    /* lower yourself into it, look about, and get up when you feel like walking */
    *sit(it, r) {
      const p = P(), a = cur(), f = { x: r.x, z: r.z, ry: r.ry }, out = 0.453, y0 = (r.y || People.SEAT) - People.SEAT, ch = r.chair, pull = r.pull || 0, S = rel(f, out + (ch ? -pull : 0), 0, 0), dx = Math.sin(r.ry), dz = Math.cos(r.ry), c0 = ch && A.keep(ch).userData.home.p;
      const cd = ch && V(-dx, 0, -dz).applyQuaternion(quat(ch.parent).invert()), shift = (k) => { if (ch) ch.position.set(c0.x + cd.x * pull * k, c0.y, c0.z + cd.z * pull * k); }; let kk = 0;
      look(null); if (!r.free) A.film(r.film || (() => Game.portrait(f, r.shot))); if (ch && pull) { loose(run(0.8, (e) => { if (p.act === a) { kk = e; shift(e); } })); sfx("roll"); a.tidy = () => { const k0 = kk; if (k0) loose(run(0.7 * k0, (e) => { kk = k0 * (1 - e); shift(kk); })); }; }
      yield* go(S.x, S.z, r.ry, r.via && r.via.map(([fo, ri]) => rel(f, fo, ri, 0)));
      a.exit = function* () {
        if (a.shot && Game.cam.shotId === a.shot && Game.cam.mode === "shot") { Game.cam.yaw = Game.cam.tYaw = r.ry; Game.release(1.5); }
        a.seated = false; p.airborne = false; if (ch && pull) { const px = p.x, pz = p.z, k0 = kk; yield* run(0.45, (e) => { kk = k0 + (1 - k0) * e; shift(kk); p.x = px - dx * pull * (1 - k0) * e; p.z = pz - dz * pull * (1 - k0) * e; }); }
        p.play("idle", 0.2); p.stride.script("sit_stand_up_chair_01", { rate: 1.75, join: 0.2, t: 0.25 }); low(0); const y = p.y || 0; yield* all(A.till(() => p.stride.t > 1.72, 2), run(0.8, (e) => { p.y = y * (1 - e); })); p.y = 0; p.stride.rest(0.2); p.sitting = null;
      };
      p.stride.script("sit_down_chair_01", { rate: 1.25, join: 0.2, t: 0.1 }); low(1); p.sitting = true; yield* all(A.till(() => p.stride.done, 3), after(0.5, run(1, (e) => { p.y = y0 * e; }))); p.airborne = true; sfx("sit");
      p.play("sit", 0.5); p.stride.rest(0.25); it.fn(); smile(0.35);
      if (ch && pull) { const px = p.x, pz = p.z; yield* wait(0.15); sfx("roll"); yield* run(0.7, (e) => { kk = 1 - e; shift(kk); p.x = px + dx * pull * e; p.z = pz + dz * pull * e; }); }
      a.seated = true; if (r.then) yield* r.then(a, f); while (true) yield;
    },
  });
}
