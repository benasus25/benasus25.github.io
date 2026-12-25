/* ============================================================
   SPARSH HQ v10 — camera.js
   One lens for everything. Follow, close-ups and scenes each say
   where they'd like the camera to be; the lens is what gets there.
   · any change of shot is one eased move that keeps the lens's own
     momentum and swings around the subject, never through it
   · the target of a move is live: walk off mid-move and it bends
   · the spring arm sees corners coming and closes up early
   · an open panel shifts the frame, so the subject stays centred in
     the part of the screen you can still see
   ============================================================ */
Object.assign(Game, {
  pivotFor(p) {
    const sp = Math.hypot(p.vx || 0, p.vz || 0), lead = Math.min(1, sp / 3) * 0.9;
    // aim a little above the head: the character sits in the lower third, the room fills the frame
    return new THREE.Vector3(p.x + Math.sin(p.ry) * lead, 1.5 - 0.42 * (p.low || 0), p.z + Math.cos(p.ry) * lead);
  },
  orbit(pivot, yaw, pitch, dist) {
    const cp = Math.cos(pitch);
    return new THREE.Vector3(pivot.x - Math.sin(yaw) * cp * dist, Math.max(1.4, pivot.y + Math.sin(pitch) * dist), pivot.z - Math.cos(yaw) * cp * dist);
  },
  /* ---- spring arm ----
     The camera lives INSIDE the building: under the ceiling, inside the outer walls,
     and on the visitor's side of every partition. Walls never have to vanish. */
  camCeil(F) { return F && F.idx !== "P" ? (F.camCeil || F.ceilH) - 0.35 : 60; },
  armSolve(pivot, yaw, pitch, dist) {
    const F = Game.F, ceil = Game.camCeil(F);
    // zoom sets how far back we stand, pitch how high we'd like to be; the ceiling caps the height
    // (so indoors a steeper pitch walks the lens in closer instead of punching through the roof)
    let y = Math.max(1.3, Math.min(ceil, pivot.y + Math.sin(pitch) * dist));
    const hd = Math.max(0.6, Math.cos(pitch) * dist);
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    const y0 = y;
    if (F && !Game._strictDoors) y = Game.threadDoors(pivot, dx, dz, hd, y);
    return { y, hd, dx, dz, free: Game.armFree(pivot, dx, dz, hd, y), threaded: y < y0 - 0.01 };
  },
  nearDoor(pv, w) {
    const ex = w.x2 - w.x1, ez = w.z2 - w.z1, l2 = ex * ex + ez * ez || 1;
    const u = U.clamp(((pv.x - w.x1) * ex + (pv.z - w.z1) * ez) / l2, 0, 1);
    return Math.hypot(pv.x - (w.x1 + ex * u), pv.z - (w.z1 + ez * u)) < 2.4;
  },
  /* an arm that passes through a doorway dips to pass under the lintel (like a crew threading a door) */
  threadDoors(pv, dx, dz, hd, cy) {
    for (const w of Game.F.camWalls) {
      if (!w.door || !Game.nearDoor(pv, w)) continue;
      const ex = w.x2 - w.x1, ez = w.z2 - w.z1, len = Math.hypot(ex, ez); if (len < 1e-4) continue;
      const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue;
      const ax = w.x1 - pv.x, az = w.z1 - pv.z;
      const t = (ax * ez - az * ex) / den; if (t <= 0.05 || t >= hd) continue;
      const u = (ax * dz - az * dx) / den; if (u < 0.25 || u > 0.75) continue;
      const lim = w.lintel - 0.3, yy = pv.y + (cy - pv.y) * (t / hd);
      if (yy > lim) cy = Math.max(pv.y + 0.15, pv.y + (lim - pv.y) * hd / t);
    }
    return cy;
  },
  /* where the pivot will be `t` seconds from now, along the route if there is one */
  routeAt(t, out) {
    const p = Game.player; let m = Math.hypot(p.vx || 0, p.vz || 0) * t, x = p.x, z = p.z; out.copy(Game.cam.target);
    if (p.path && p.path.length) { for (const w of p.path) { const d = Math.hypot(w.x - x, w.z - z); if (d >= m) { x += (w.x - x) / d * m; z += (w.z - z) / d * m; break; } m -= d; x = w.x; z = w.z; } } else { const k = Math.min(t, 0.9); x += (p.vx || 0) * k; z += (p.vz || 0) * k; }
    out.x += x - p.x; out.z += z - p.z; return out;
  },
  /* the yaw that keeps the lens clear all the way along the next stretch of your route: through an archway it swings round
     behind you in good time, instead of being pinned on your back by the edge of the wall */
  routeYaw(want, pitch, dist, prev) {
    const P = Game._rp || (Game._rp = [0, 1, 2, 3, 4].map(() => new THREE.Vector3())), T = Game.ROUTE; T.forEach((t, i) => Game.routeAt(t, P[i]));
    const clear = (y) => { let lo = 1, sum = 0; for (let i = 0; i < T.length; i++) { const a = Game.armSolve(P[i], y, pitch, dist), k = Math.min(1, a.free / a.hd); lo = Math.min(lo, k); sum += k; } return [lo, sum / T.length]; };
    const now = clear(want)[0]; if (now > 0.72) return null; let best = want, bs = -9;
    for (let i = -9; i <= 9; i++) { const off = i * 0.2, [lo, av] = clear(want + off), sc = lo * 0.65 + av * 0.35 - Math.abs(off) * 0.13 - (prev == null ? 0 : Math.abs(U.wrap(want + off - prev)) * 0.05); if (sc > bs) { bs = sc; best = want + off; } }
    return best;
  },
  ROUTE: [0, 0.4, 0.8, 1.25, 1.7],
  /* how far (horizontally) the arm can reach from the pivot before something solid gets in the way */
  armFree(pv, dx, dz, hd, cy) {
    const F = Game.F; if (!F) return hd;
    const M = 0.42;                          // clearance so the near plane never kisses a wall
    let best = hd;
    const b = F.bounds;
    if (b) {
      // outdoors the lens may drift past the walkable plaza (but never into the tower face)
      const g = F.idx === "P" ? 12 : 0;
      const x1 = b.x1 + M - g, x2 = b.x2 - M + g, z1 = b.z1 + M, z2 = b.z2 - M + g;
      if (dx > 1e-6) best = Math.min(best, (x2 - pv.x) / dx); else if (dx < -1e-6) best = Math.min(best, (x1 - pv.x) / dx);
      if (dz > 1e-6) best = Math.min(best, (z2 - pv.z) / dz); else if (dz < -1e-6) best = Math.min(best, (z1 - pv.z) / dz);
    }
    for (const w of F.camWalls) {
      const ex = w.x2 - w.x1, ez = w.z2 - w.z1, len = Math.hypot(ex, ez); if (len < 1e-4) continue;
      // an arm running nearly along a wall: from the moment it comes within a hand of the wall's end, the rest of that wall counts
      // as in the way. Waiting for a true crossing would mean a hit that lasts two frames, at full reach
      const al = (dx * ex + dz * ez) / len;
      if (!w.door && Math.abs(al) > 0.8) {
        const nx = (al > 0 ? w.x1 : w.x2) - pv.x, nz = (al > 0 ? w.z1 : w.z2) - pv.z, te = nx * dx + nz * dz, yy = pv.y + (cy - pv.y) * (te / Math.max(0.01, hd));
        if (te > 0.5 && te < best + M && Math.abs(nx * dz - nz * dx) < 0.36 && yy > w.y0 - 0.15 && yy < w.y1 + 0.15) best = Math.min(best, te - M);
      }
      const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue;
      const ax = w.x1 - pv.x, az = w.z1 - pv.z;
      const t = (ax * ez - az * ex) / den;                // distance along the arm
      if (t <= 0 || t > best + M * 3) continue;
      const u = (ax * dz - az * dx) / den;                // position along the wall (0..1)
      const pad = 0.25 / len;
      if (u < -pad || u > 1 + pad) continue;
      const yy = pv.y + (cy - pv.y) * (t / Math.max(0.01, hd));   // height where the arm crosses
      let y0 = w.y0;
      // a doorway is open air under its lintel: the lens trails you through it while you're
      // passing (framing choices never aim through one); a few steps on, it re-frames in your room
      if (w.door && !Game._strictDoors && Game.nearDoor(pv, w)) y0 = w.lintel - 0.1;
      if (yy < y0 - 0.15 || yy > w.y1 + 0.15) continue;
      const sin = Math.abs(den) / len;                     // grazing walls need more backing-off
      // …but no further than the end of the wall nearest you: past that there is nothing to back away from
      const near = Math.max(0, (dx * ex + dz * ez > 0 ? u : 1 - u) * len);
      best = Math.min(best, t - Math.min(M / Math.max(0.3, sin), near + M));
    }
    return Math.max(0.25, Math.min(hd, best));
  },
  /* the yaw near `want` with the most breathing room behind the visitor */
  bestYaw(pivot, want, pitch, dist, range = 1.6, steps = 16) {
    let best = want, bs = -1e9;
    Game._strictDoors = true;              // framing choices never aim through a doorway
    for (let i = 0; i <= steps; i++) {
      const off = -range + (2 * range * i) / steps;
      const a = Game.armSolve(pivot, want + off, pitch, dist);
      const sc = Math.min(a.free, a.hd) / a.hd - Math.abs(off) * 0.16;
      if (sc > bs) { bs = sc; best = want + off; }
    }
    Game._strictDoors = false;
    return best;
  },
  /* never let the lens sit inside a wall's clearance (slides along instead) */
  armPush(pos) {
    const F = Game.F; if (!F) return pos;
    const M = 0.36;
    for (let k = 0; k < 2; k++) for (const w of F.camWalls) {
      if (w.door || pos.y < w.y0 - 0.1 || pos.y > w.y1 + 0.1) continue;
      const ex = w.x2 - w.x1, ez = w.z2 - w.z1, l2 = ex * ex + ez * ez; if (l2 < 1e-8) continue;
      const u = U.clamp(((pos.x - w.x1) * ex + (pos.z - w.z1) * ez) / l2, 0, 1);
      const qx = w.x1 + ex * u, qz = w.z1 + ez * u, ddx = pos.x - qx, ddz = pos.z - qz, d = Math.hypot(ddx, ddz);
      if (d < M && d > 1e-5) { pos.x = qx + ddx / d * M; pos.z = qz + ddz / d * M; }
    }
    return pos;
  },
  /* a camera pose that respects the arm (used by cinematics that land on the follow view) */
  safePose(pivot, yaw, pitch, dist) {
    const a = Game.armSolve(pivot, yaw, pitch, dist);
    return Game.armPush(new THREE.Vector3(pivot.x + a.dx * a.free, a.y, pivot.z + a.dz * a.free));
  },
  /* clamp an arbitrary cinematic camera position into the room the subject is in */
  safeShot(subject, pos) {
    const F = Game.F; if (!F || F.idx === "P") return pos;
    const dx = pos.x - subject.x, dz = pos.z - subject.z, hd = Math.hypot(dx, dz) || 0.001;
    const y = Math.min(Game.camCeil(F), pos.y);
    const free = Game.armFree(subject, dx / hd, dz / hd, hd, y);
    return Game.armPush(new THREE.Vector3(subject.x + dx / hd * free, y, subject.z + dz / hd * free));
  },
  followPose() {
    const c = Game.cam, look = Game.pivotFor(Game.player);
    return { pos: Game.safePose(look, c.tYaw, c.tPitch, c.tDist), look };
  },

  /* ---- the lens ---- */
  lens: { L: null, yaw: 0, pitch: 0, r: 5, fov: 54, v: null, off: null, t: 0, T: 0, cut: true, sx: 0, sy: 0, vx: 0, vy: 0, tx: 0, ty: 0 },
  /* the next frame is an edit, not a move */
  cutTo() { Game.lens.cut = true; },
  /* take `T` seconds to flow from wherever the lens is to whatever is asked for next */
  flow(T) { Game.lens.flow = T || 0; },

  /* go back to following the visitor */
  follow(T) {
    const c = Game.cam; if (c.mode === "follow") return;
    Game.settleFollow(); c.mode = "follow"; Game.flow(T || 0);
  },
  /* put the follow rig where it would be had it been following all along */
  settleFollow() {
    const c = Game.cam; c.yaw = c.tYaw; c.pitch = c.tPitch; c.dist = c.tDist; c.sq = 0; c.still = 0; c.pace = 0;
    c.target.copy(Game.pivotFor(Game.player)); if (c.tv) c.tv.set(0, 0, 0);
    const a = Game.armSolve(c.target, c.yaw, c.pitch, c.dist); c.arm = a.free; c.av = c.yv = 0; c.whiskV = 0; c.soft = a.free; c._yaw = c.yaw; c.yawV = 0; c.sq = Game.squeeze(c.arm); c.armY = U.lerp(a.y, Math.min(a.y, c.target.y + 0.55 + c.arm * 0.3), c.sq); if (c.push) { c.push.set(0, 0, 0); c.pushV.set(0, 0, 0); }
  },
  squeeze(arm) { const s = U.clamp((2.4 - arm) / 1.8, 0, 1); return s * s * (3 - 2 * s); },
  snapCamera() { Game.settleFollow(); Game.cutTo(); if (Game.cam.mode !== "cine") { const D = Game.followShot(0); Game.camera.position.copy(D.pos); Game.camera.lookAt(D.look); } },

  setView(yaw, pitch, dist) {
    const c = Game.cam;
    if (yaw !== undefined) c.tYaw = yaw;
    if (pitch !== undefined) c.tPitch = pitch;
    if (dist !== undefined) c.tDist = dist;
    Game.snapCamera();
  },

  /* where the follow camera wants to be this frame */
  followShot(dt) {
    const c = Game.cam, p = Game.player, D = c._D || (c._D = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 54 });
    // smooth the orbit (not the position): turns swing around you, never cut across. A flick keeps gliding for a moment
    if ((c.drag || Game.touch.lookId >= 0) && c.spin && performance.now() - (c.swT || 0) > 90) c.spin = 0;      // held still before letting go
    if (!c.drag && Game.touch.lookId < 0 && c.spin) { c.tYaw += c.spin * dt; c.spin *= Math.exp(-dt * 6); if (Math.abs(c.spin) < 0.02) c.spin = 0; }
    let dy = c.tYaw - c.yaw; while (dy > Math.PI) { dy -= Math.PI * 2; c.yaw += Math.PI * 2; } while (dy < -Math.PI) { dy += Math.PI * 2; c.yaw -= Math.PI * 2; }
    c.yaw = U.damp(c.yaw, c.tYaw, 13, dt); c.pitch = U.damp(c.pitch, c.tPitch, 13, dt);
    // the lens gives you room as you pick up speed
    const go = p.sitting || p.act ? 0 : p.spd || 0; c.pace = U.damp(c.pace || 0, go, 2.4, dt); c.dist = U.damp(c.dist, c.tDist + c.pace * 0.13, 6, dt);
    D.fov = Game.fovFor(Game.floorIndex === "P" ? 48 : 54) + (Game.calm ? 0 : c.pace * 0.9);
    // a second-order spring eases the lens into motion and out of it; small fixed steps feel the same at any frame rate
    const piv = Game.pivotFor(p), tv = c.tv || (c.tv = new THREE.Vector3()), sk = 58, sc = 2 * Math.sqrt(sk), n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    if (piv.distanceTo(c.target) > 4) { c.target.copy(piv); tv.set(0, 0, 0); Game.cutTo(); }      // you were put somewhere else
    for (let i = 0; i < n; i++) for (const k of ["x", "y", "z"]) { tv[k] += (sk * (piv[k] - c.target[k]) - sc * tv[k]) * h; c.target[k] += tv[k] * h; }
    // whiskers: when the arm is squeezed and you're not steering, swing toward open space
    if (!c.drag && Game.touch.lookId < 0 && Game.time - c.manualT > 1.2 && Game.time - (c.whiskT || 0) > 0.25) {
      c.whiskT = Game.time; const now = Game.armSolve(c.target, c.tYaw, c.pitch, c.dist), k = Math.min(now.free, c.soft === undefined ? 99 : c.soft + 0.4) / now.hd;
      c.whiskYaw = k < 0.68 ? Game.bestYaw(c.target, c.tYaw, c.pitch, c.dist, k < 0.4 ? 1.7 : 1.1, k < 0.4 ? 14 : 10) : null; c.whiskK = k < 0.4 ? 2.4 : 1.6;
      if (go > 0.5 && p.path && p.path.length) { const y = Game.routeYaw(c.tYaw, c.pitch, c.dist, c.whiskR); c.whiskR = y; if (y !== null) { c.whiskYaw = y; c.whiskK = 2.2; } } else c.whiskR = null;
    }
    if (c.drag || Game.touch.lookId >= 0 || Game.time - c.manualT <= 1.2) c.whiskYaw = null;
    c.whiskV = U.damp(c.whiskV || 0, c.whiskYaw != null ? U.clamp(U.wrap(c.whiskYaw - c.tYaw) * c.whiskK, -c.whiskK * 0.75, c.whiskK * 0.75) : 0, 4, dt); c.tYaw += c.whiskV * dt;
    // standing still for a moment? a slow drift, never static
    const still = !go && !c.drag && Game.time - c.manualT > 3 && !Game.calm; c.still = still ? Math.min(1, (c.still || 0) + dt * 0.2) : Math.max(0, (c.still || 0) - dt * 1.2);
    const bt = Game.time, br = c.still * c.still * (3 - 2 * c.still), yawB = c.yaw + br * Math.sin(bt * 0.13) * 0.035, distB = c.dist * (1 - br * (0.035 + Math.sin(bt * 0.19) * 0.015));
    const a = Game.armSolve(c.target, yawB, c.pitch, distB);
    // look ahead: where you'll be, and how the lens will be turned, over the next second (along your route if there is one).
    // If a wall is coming, start closing now at just the pace that gets there in time
    if (c.arm === undefined) c.arm = a.free; c.av = c.av || 0;
    const yv = dt > 0 && c._yaw !== undefined ? U.clamp(U.wrap(c.yaw - c._yaw) / dt, -3, 3) : 0; c._yaw = c.yaw; c.yawV = U.damp(c.yawV || 0, yv, 12, dt);
    const known = p.path && p.path.length, early = known ? 0.22 : 0, lead = known ? 0.65 : 1.1, v = Math.hypot(p.vx || 0, p.vz || 0);      // a clicked route is certain: be in place early. Keys are a guess: don't hurry
    let low = a.y, soft = a.free, need = Math.max(0, (c.arm - a.free) / 0.09);
    if (v > 0.4 || Math.abs(c.yawV) > 0.15) for (const t of [0.07, 0.15, 0.24, 0.35, 0.48, 0.65, 0.85, 1.1]) {
      const q = Game._pv || (Game._pv = new THREE.Vector3()); let m = v * t, x = p.x, z = p.z; q.copy(c.target);
      if (p.path && p.path.length) { for (const w of p.path) { const d = Math.hypot(w.x - x, w.z - z); if (d >= m) { x += (w.x - x) / d * m; z += (w.z - z) / d * m; break; } m -= d; x = w.x; z = w.z; } } else { x += (p.vx || 0) * t; z += (p.vz || 0) * t; if (t > 0.1 && !Acts.clear(x, z, 0.2)) break; }      // you'll stop at that wall, not walk through it
      q.x += x - p.x; q.z += z - p.z; const f = Game.armSolve(q, yawB + c.yawV * Math.min(t, 0.5), c.pitch, distB); soft = Math.min(soft, f.free); need = Math.max(need, (c.arm - Math.max(0.35, f.free - early)) / (t * lead + 0.03)); low = Math.min(low, f.y + t * 1.2);
    }
    c.soft = soft;
    // a thin post can cross the look-ahead for a single frame: believe a wall when it's there twice. And speed changes by at most
    // 55 m/s per second, so the lens leans into a turn instead of lunging
    const sure = Math.min(need, c.need || 0); c.need = need;
    if (sure > 0.15) c.av += U.clamp(-sure - c.av, -55 * dt, 55 * dt); else { const k = 7, d = 2 * Math.sqrt(k); c.av += (k * (soft - c.arm) - d * c.av) * dt; }
    c.arm = Math.max(0.2, c.arm + c.av * dt);
    const over = c.arm - a.free; if (over > 1.6) { c.jump = (c.jump || 0) + 1; c.arm = a.free + 0.34; } else if (over > 0.26) c.arm = U.damp(c.arm, a.free + 0.26, Math.min(34, (over - 0.26) * 200), dt);      // the closer to the wall, the firmer: no step in speed                 // the lens stands 0.42 off every wall: it may use most of that to slow down, no more
    // squeezed (a wall close behind you): over the shoulder, looking past you into the room. Never a bird's-eye of your scalp
    c.sq = U.damp(c.sq || 0, Game.squeeze(c.arm), 5, dt);
    const wantY = Math.min(Game.camCeil(Game.F), U.lerp(low, Math.min(low, c.target.y + 0.55 + c.arm * 0.3), c.sq)); if (c.armY === undefined) c.armY = wantY; c.yv = c.yv || 0;
    { const k = wantY < c.armY ? 110 : 26, d = 2 * Math.sqrt(k), m = Math.max(1, Math.ceil(dt * 120)), s = dt / m; for (let i = 0; i < m; i++) { c.yv += (k * (wantY - c.armY) - d * c.yv) * s; c.armY += c.yv * s; } }
    if (a.threaded) c.armY = Math.min(c.armY, a.y + 0.2);          // under a lintel there's a hand's width to spare, no more
    const sh = 0.5 * c.sq, ahead = 1.7 * c.sq;
    D.pos.set(c.target.x + a.dx * c.arm + a.dz * sh, c.armY, c.target.z + a.dz * c.arm - a.dx * sh);
    // walls nudge the lens aside: a nudge that eases in, not a shove
    { const q = Game._pu || (Game._pu = new THREE.Vector3()), e = c.push || (c.push = new THREE.Vector3()), ev = c.pushV || (c.pushV = new THREE.Vector3()); Game.armPush(q.copy(D.pos)).sub(D.pos); const k = 150, d = 2 * Math.sqrt(k), m = Math.max(1, Math.ceil(dt * 120)), s = dt / m;
      for (let i = 0; i < m; i++) for (const x of ["x", "z"]) { ev[x] += (k * (q[x] - e[x]) - d * ev[x]) * s; e[x] += ev[x] * s; } D.pos.x += e.x; D.pos.z += e.z; }
    D.look.set(c.target.x - a.dx * ahead, c.target.y - 0.12 * c.sq, c.target.z - a.dz * ahead); D.v = tv; return D;
  },

  updateCamera(dt) {
    const cam = Game.camera, c = Game.cam, l = Game.lens, rig = Game.rig; let D;
    if (c.mode === "cine") D = { pos: rig.pos, look: rig.look, fov: rig.fov || Game.fovFor(54) };
    else if (c.mode === "shot" && c.shot) D = c.shot(dt); else { c.mode = "follow"; D = Game.followShot(dt); }
    // as an orbit around what it's looking at
    const dx = D.pos.x - D.look.x, dy = D.pos.y - D.look.y, dz = D.pos.z - D.look.z, r = Math.max(0.05, Math.hypot(dx, dy, dz)), want = { x: D.look.x, y: D.look.y, z: D.look.z, yaw: Math.atan2(dx, dz), pitch: Math.asin(U.clamp(dy / r, -1, 1)), r: Math.log(r), fov: D.fov };
    const K = ["x", "y", "z", "yaw", "pitch", "r", "fov"], src = c.mode + (c.mode === "shot" ? c.shotId : ""), now = l.now || (l.now = Object.assign({}, want)), v = l.v || (l.v = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, r: 0, fov: 0 });
    if (l.cut || !l.src) { l.off = null; l.T = 0; for (const k of K) v[k] = 0; }
    else if (src !== l.src || l.flow) {
      l.off = {}; l.ov = {}; for (const k of K) { l.off[k] = k === "yaw" ? U.wrap(now[k] - want[k]) : now[k] - want[k]; l.ov[k] = v[k] - (D.v && (k === "x" || k === "y" || k === "z") ? D.v[k] : 0); }
      const far = Math.hypot(l.off.x, l.off.y, l.off.z); l.T = l.flow || U.clamp(0.75 + Math.abs(l.off.yaw) * 0.3 + far * 0.07 + Math.abs(l.off.r) * 0.25, 0.8, 1.7); if (Game.calm) l.T = Math.min(l.T, 0.5); l.t = 0;
      const lim = { x: 6, y: 3, z: 6, yaw: 2.5, pitch: 1.5, r: 2, fov: 40 }; for (const k of K) l.ov[k] = U.clamp(l.ov[k], -lim[k], lim[k]);
    }
    l.src = src; l.cut = false; l.flow = 0;
    const o = Object.assign({}, want);
    if (l.off) {
      l.t += dt; const u = Math.min(1, l.t / l.T), u2 = u * u, u3 = u2 * u, A = 1 - 10 * u3 + 15 * u3 * u - 6 * u3 * u2, B = (u - 6 * u3 + 8 * u3 * u - 3 * u3 * u2) * l.T;      // the smoothest path there is from "here, moving like this" to "there, at rest"
      for (const k of K) o[k] += l.off[k] * A + l.ov[k] * B; if (u >= 1) l.off = null;
    }
    if (dt > 0) for (const k of K) v[k] = (k === "yaw" ? U.wrap(o[k] - now[k]) : o[k] - now[k]) / dt; for (const k of K) now[k] = o[k];
    const R = Math.exp(o.r), cp = Math.cos(o.pitch); cam.position.set(o.x + Math.sin(o.yaw) * cp * R, o.y + Math.sin(o.pitch) * R, o.z + Math.cos(o.yaw) * cp * R);
    if (l.off && c.mode !== "cine" && Game.F) {      // on the way, stay on your side of the walls
      const P = Game.pivotFor(Game.player), qx = cam.position.x - P.x, qz = cam.position.z - P.z, hd = Math.hypot(qx, qz); if (hd > 0.6) { const f = Game.armFree(P, qx / hd, qz / hd, hd, cam.position.y); if (f < hd) { cam.position.x = P.x + qx / hd * f; cam.position.z = P.z + qz / hd * f; } } Game.armPush(cam.position); if (Game.floorIndex !== "P") cam.position.y = Math.min(cam.position.y, Game.camCeil(Game.F));
    }
    const at = Game._look || (Game._look = new THREE.Vector3()); cam.lookAt(at.set(o.x, o.y, o.z));
    // keep the subject in the middle of what's left when a panel is open
    Game.reframe(dt); cam.fov = o.fov; const as = cam.aspect; if (Math.abs(l.sx) > 1e-4 || Math.abs(l.sy) > 1e-4) cam.setViewOffset(as, 1, l.sx * as, l.sy, as, 1); else { if (cam.view) cam.view.enabled = false; cam.updateProjectionMatrix(); }
    Game.eye.position.set(cam.position.x, cam.position.y + 0.55, cam.position.z); Game.eye.intensity = U.damp(Game.eye.intensity, c.mode === "cine" ? 2.6 : 0, c.mode === "cine" ? 30 : 4, dt);
    Game.updateView(dt);
  },

  /* how far to slide the frame for an open panel (a share of the screen), eased with a spring */
  reframe(dt) {
    const l = Game.lens, el = UI.els.panel, open = el && !el.classList.contains("hidden") && Game.state === "play";
    if (open && Game.time - (l.mt || 0) > 0.2) { l.mt = Game.time; const b = el.getBoundingClientRect(), W = innerWidth, H = innerHeight; if (b.width > W * 0.8) { l.tx = 0; l.ty = U.clamp(b.height / H / 2, 0, 0.32); } else { l.tx = U.clamp((W - b.left) / W / 2, 0, 0.26); l.ty = 0; } }
    if (!open) l.tx = l.ty = 0;
    const k = 22, d = 2 * Math.sqrt(k), n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { l.vx += (k * (l.tx - l.sx) - d * l.vx) * h; l.sx += l.vx * h; l.vy += (k * (l.ty - l.sy) - d * l.vy) * h; l.sy += l.vy * h; }
    if (!open && Math.abs(l.sx) < 5e-4 && Math.abs(l.sy) < 5e-4 && Math.abs(l.vx) + Math.abs(l.vy) < 1e-3) l.sx = l.sy = l.vx = l.vy = 0;
  },

  /* ---- shots ----
     frame(fn): hand the lens to fn() → { pos, look, fov } until release() */
  frame(fn, T) { const c = Game.cam; c.shot = fn; c.shotId = (c.shotId || 0) + 1; c.mode = "shot"; Game.flow(T || 0); },
  release(T) { if (Game.cam.mode === "shot") Game.follow(T); },

  /* square on to something on a wall or a stand: `pt` is what to look at, `ry` the way it faces (if it has a front), `w` how wide it is */
  focusOn(pt) {
    const p = Game.player, at = new THREE.Vector3(pt.x, pt.y || 1.5, pt.z), a = Math.atan2(p.x - pt.x, p.z - pt.z); let ry = pt.ry === undefined ? a : pt.ry;
    if (innerWidth <= 760 && (pt.w || 0) > 3) { const c = Math.cos(ry), s = Math.sin(ry), m = pt.w / 2 - 1.2, u = U.clamp((p.x - pt.x) * c - (p.z - pt.z) * s, -m, m); at.x += c * u; at.z -= s * u; }      // a phone can't hold a wide board: look at the part you're standing at
    if (pt.ry !== undefined && Math.abs(U.wrap(a - ry)) > Math.PI / 2 && pt.back) ry = U.wrap(ry + Math.PI);      // it has two faces: the one you're at
    // far enough back to hold all of it, in the part of the screen the open page leaves free
    const W = innerWidth, wide = W > 760, room = wide ? U.clamp(1 - (Math.min(452, W - 24) + 36) / W, 0.42, 0.72) : 1, base = Game.fovFor(44), T = Math.tan(base * Math.PI / 360) * 2, need = wide ? Math.max((pt.w || 2.2) * 1.08 / (Game.camera.aspect * room), (pt.h || 1.4) * 1.16) : Math.max(Math.min(pt.w || 2.2, 2.6) * 1.08 / Game.camera.aspect, Math.min(pt.h || 1.4, 2.4) * 1.16 / 0.5), d = pt.d || U.clamp(need / T, 2.1, Math.max(5.2, Math.min(8.5, need / 1.2))), y = Math.max(at.y + 0.12, (pt.h || 0) > 0.9 ? 2.2 : 0), best = Game.clearSide(at, ry, d, y);
    const pos = Game.safeShot(new THREE.Vector3(at.x + Math.sin(best) * 0.45, at.y, at.z + Math.cos(best) * 0.45), new THREE.Vector3(at.x + Math.sin(best) * d, y, at.z + Math.cos(best) * d)), t0 = Game.time, fov = pt.d ? base : U.clamp(Math.atan(need / Math.max(1, pos.distanceTo(at)) / 2) * 360 / Math.PI, base, Math.max(base, 62));      // no room to step back? then a wider lens
    Game.frame(() => { const s = Game.calm ? 0 : Math.sin((Game.time - t0) * 0.22) * 0.05; return { pos: Game._sp ? Game._sp.copy(pos).addScaledVector(Game._sr.set(Math.cos(best), 0, -Math.sin(best)), s) : (Game._sr = new THREE.Vector3(), Game._sp = new THREE.Vector3().copy(pos)), look: at, fov }; });
  },
  /* somebody sitting: a three-quarter view from in front, a little above the eyes, with room to look into */
  portrait(f, o = {}) {
    const at = new THREE.Vector3(f.x + Math.sin(f.ry) * 0.22, o.y || 0.98, f.z + Math.cos(f.ry) * 0.22), d = o.d || 3, h = o.h || 1.42, now = Math.atan2(Game.camera.position.x - at.x, Game.camera.position.z - at.z); let best = f.ry + 0.6, bs = -1e9; Game._strictDoors = true;
    for (const k of o.k ? [o.k] : [0.6, -0.6, 0.95, -0.95, 0.3, -0.3]) { const a = f.ry + k, free = Game.armFree(at, Math.sin(a), Math.cos(a), d, h), s = Math.min(1, free / d) * 2 - Math.abs(U.wrap(a - now)) * 0.2 - Math.abs(Math.abs(k) - 0.65) * 0.5; if (s > bs) { bs = s; best = a; } }
    Game._strictDoors = false; const pos = Game.safeShot(at.clone().setY(h), new THREE.Vector3(at.x + Math.sin(best) * d, h, at.z + Math.cos(best) * d)), fov = Game.fovFor(42), side = new THREE.Vector3(Math.cos(best), 0, -Math.sin(best)), t0 = Game.time, p = new THREE.Vector3();
    Game.frame(() => ({ pos: p.copy(pos).addScaledVector(side, Game.calm ? 0 : Math.sin((Game.time - t0) * 0.16) * 0.22), look: at, fov }));
  },
  /* the angle nearest `ry` from which nothing (and nobody) stands in front of the lens */
  clearSide(at, ry, d, y) {
    const p = Game.player; let best = ry, bs = -1e9; Game._strictDoors = true;
    for (const o of [0, 0.22, -0.22, 0.42, -0.42, 0.65, -0.65]) {
      const a = ry + o, sx = Math.sin(a), sz = Math.cos(a), free = Game.armFree(at, sx, sz, d + 0.45, y), px = p.x - at.x, pz = p.z - at.z, al = px * sx + pz * sz, off = Math.abs(px * sz - pz * sx);
      const s = Math.min(1, free / d) * 2 - Math.abs(o) * 0.9 - (al > 0.2 && al < d ? Math.max(0, 0.75 - off) * 1.6 : 0); if (s > bs) { bs = s; best = a; }
    }
    Game._strictDoors = false; return best;
  },
  /* you and the thing you're using, both in frame: side on, from whichever side has the room */
  beside(target, o = {}) {
    const p = o.at || Game.player, T = new THREE.Vector3(target.x, target.y === undefined ? 1.2 : target.y, target.z), mid = new THREE.Vector3((p.x + T.x) / 2, U.lerp(T.y, 1.3, 0.55) + (o.up || 0), (p.z + T.z) / 2), axis = Math.atan2(T.x - p.x, T.z - p.z), now = Math.atan2(Game.camera.position.x - mid.x, Game.camera.position.z - mid.z);
    const span = Math.hypot(p.x - T.x, p.z - T.z), d = o.d || U.clamp(2.05 + span * 0.7, 2.2, 4), h = mid.y + (o.h === undefined ? 0.28 : o.h); let best = 0, bs = -1e9; Game._strictDoors = true;
    for (const side of [1, -1]) for (const k of o.k > 2.4 ? [2.2, 2.5, 2.8] : [1.15, 1.5, 1.85, 2.2]) {
      const a = axis + side * k, dx = Math.sin(a), dz = Math.cos(a), free = Game.armFree(mid, dx, dz, d, h); let block = 0;
      for (const c of Game.F.colliders) { for (const t of [0.35, 0.55, 0.75, 0.95]) { const x = mid.x + dx * d * t, z = mid.z + dz * d * t; if (x > c.x1 && x < c.x2 && z > c.z1 && z < c.z2) { block += (c.h || 1) > 1.1 ? 0.35 : 0.08; break; } } }
      const s = Math.min(1, free / d) * 2.2 - Math.min(1.5, block) - Math.abs(U.wrap(a - now)) * (o.k ? 0.18 : 0.34) - Math.abs(k - (o.k || 1.6)) * (o.k ? 0.9 : 0.25); if (s > bs) { bs = s; best = a; }
    }
    Game._strictDoors = false; const pos = Game.safeShot(mid, new THREE.Vector3(mid.x + Math.sin(best) * d, h, mid.z + Math.cos(best) * d)), fov = Game.fovFor(o.fov || 40), t0 = Game.time, out = { pos: pos.clone(), look: mid, fov };
    Game.frame(() => { const u = Math.min(1, (Game.time - t0) / 7), e = Game.calm ? 0 : u * u * (3 - 2 * u) * 0.07; out.pos.copy(pos).lerp(mid, e); return out; }, o.T);      // a slow push in while it happens
  },
});
