/* ============================================================
   SPARSH HQ v9 — lift.js
   A real lift: a clad shaft standing in the room, landing and
   car doors, a mirrored cab with a button panel and display.
   Changing floor means walking in, watching the doors shut,
   riding, and walking out — and the ride hides the loading.
   Local axes: +z is out of the doors; the door line is z = 1.6.
   ============================================================ */
{
  const W = 2.7, OPEN = 1.12, DH = 2.24, Z0 = -0.5, ZD = 1.6, CW = 1.72, CB = -0.32, CF = 1.4, CH = 2.46;
  const label = (i) => (i === "P" ? "G" : String(i));

  Kit.elevator = function (F, x, z, ry) {
    const g = Kit.grp(F, x, z, ry), H = F.ceilH, skin = F.liftSkin || Look.pbr("marbleB", 0x14120f, { rough: 0.16 }), brass = Kit.metal(0x9c7a45, 0.3), steel = Look.pbr("brushed", 0xb9bcc2, { metal: 1, rough: 0.34 }), dark = Kit.M(0x0d0e11, { rough: 0.6 });
    const box = (w, h, d, m, px, py, pz, o = {}) => { const k = new THREE.Mesh(Kit.worldBox(w, h, d, (m.userData && m.userData.tile) || 1), m); k.position.set(px, py, pz); k.castShadow = o.cast !== false; k.receiveShadow = true; (o.parent || g).add(k); return k; };
    // ---- the shaft ----
    const side = (W - OPEN) / 2, D = ZD + 0.12 - Z0;
    for (const s of [-1, 1]) { box(0.1, H, D, skin, s * (W / 2 - 0.05), H / 2, (Z0 + ZD + 0.12) / 2); box(side, H, 0.1, skin, s * (OPEN / 2 + side / 2), H / 2, ZD + 0.07); }
    box(OPEN, H - DH, 0.1, skin, 0, DH + (H - DH) / 2, ZD + 0.07); box(W, H, 0.06, skin, 0, H / 2, Z0);
    // architrave
    for (const s of [-1, 1]) Kit.B(g, 0.07, DH + 0.07, 0.16, brass, s * (OPEN / 2 + 0.035), (DH + 0.07) / 2, ZD + 0.08, { r: 0.006 }); Kit.B(g, OPEN + 0.14, 0.07, 0.16, brass, 0, DH + 0.035, ZD + 0.08, { r: 0.006 }); Kit.B(g, OPEN + 0.1, 0.012, 0.2, steel, 0, 0.008, ZD, { r: 0.002, cast: false });
    // ---- the car ----
    const cab = new THREE.Group(); g.add(cab); const wal = Look.pbr("walnut", null, { rough: 0.38 }), mid = (CB + CF) / 2, dep = CF - CB;
    box(CW, 0.04, dep + 0.2, Look.pbr("marbleG", null, { rough: 0.14 }), 0, 0.0, mid + 0.05, { parent: cab, cast: false }); box(CW, 0.04, dep, dark, 0, CH + 0.04, mid, { parent: cab });
    for (const s of [-1, 1]) { box(0.03, 0.95, dep, steel, s * CW / 2, 0.475, mid, { parent: cab }); box(0.03, CH - 0.95, dep, wal, s * CW / 2, 0.95 + (CH - 0.95) / 2, mid, { parent: cab }); box(0.04, 0.018, dep, brass, s * (CW / 2 - 0.005), 0.95, mid, { parent: cab }); box((CW - OPEN) / 2, CH, 0.03, steel, s * (OPEN / 2 + (CW - OPEN) / 4), CH / 2, CF, { parent: cab }); }
    box(OPEN, CH - DH, 0.03, steel, 0, DH + (CH - DH) / 2, CF, { parent: cab }); box(CW, CH, 0.03, steel, 0, CH / 2, CB - 0.02, { parent: cab });
    for (const s of [-1, 0, 1]) { if (s) { const r = Kit.C(cab, 0.016, 0.016, dep - 0.3, brass, s * (CW / 2 - 0.07), 0.98, mid, { rx: Math.PI / 2, seg: 14 }); r.castShadow = false; } else Kit.C(cab, 0.016, 0.016, CW - 0.3, brass, 0, 0.98, CB + 0.07, { rz: Math.PI / 2, seg: 14 }); }
    // ceiling: a floating light panel with a glowing edge
    const panel = Kit.G(0xfff0dc, 1.7), edge = Kit.G(0xffd9a8, 2.6); Kit.B(cab, CW - 0.5, 0.03, dep - 0.5, panel, 0, CH - 0.07, mid, { cast: false, r: 0.004 }); for (const s of [-1, 1]) Kit.B(cab, 0.02, 0.02, dep - 0.1, edge, s * (CW / 2 - 0.05), CH - 0.03, mid, { cast: false });
    // the mirror: a true reflection while you're near an open door, polished steel otherwise
    const mg = new THREE.PlaneGeometry(CW - 0.12, CH - 1.16), fake = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 1, roughness: 0.05 })); fake.position.set(0, 1.06 + (CH - 1.16) / 2, CB + 0.004); cab.add(fake);
    let real = null; const mirror = () => { if (!real) { F.hideInProbe = F.hideInProbe || []; real = new THREE.Reflector(mg, { textureWidth: 768, textureHeight: 576, color: 0xb8bcc0, multisample: 4 }); real.position.copy(fake.position); real.userData.noAO = true; real.material.transparent = true; cab.add(real); F.hideInProbe.push(real); } return real; };
    // ---- doors ----
    const leaf = (z2) => [-1, 1].map((s) => { const d = new THREE.Group(); g.add(d); box(OPEN / 2 + 0.03, DH, 0.032, steel, 0, DH / 2 + 0.01, z2, { parent: d }); Kit.B(d, 0.006, DH, 0.036, dark, -s * (OPEN / 4 + 0.012), DH / 2 + 0.01, z2, { r: 0.001, cast: false }); d.userData.s = s; return d; });
    const doors = [...leaf(ZD), ...leaf(CF + 0.07)];
    // ---- displays and buttons ----
    const st = { open: 0, v: 0, force: null, n: null, dir: 0, lit: null, hum: 0 };
    const face = (c, w, h) => { c.fillStyle = "#050607"; c.fillRect(0, 0, w, h); const t = label(st.n === null ? Game.floorIndex : st.n); c.fillStyle = "#ffb347"; c.shadowColor = "#ff8a1e"; c.shadowBlur = 14; c.font = `700 ${h * 0.78}px ${Kit.FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, w * (st.dir ? 0.62 : 0.5), h * 0.54); if (st.dir) { const y = h * 0.5, u = st.dir * h * 0.2; c.beginPath(); c.moveTo(w * 0.2, y + u); c.lineTo(w * 0.32, y - u); c.lineTo(w * 0.44, y + u); c.fill(); } c.shadowBlur = 0; };
    Kit.B(g, 0.46, 0.2, 0.03, dark, 0, DH + 0.24, ZD + 0.125, { r: 0.008 }); Kit.screen(F, 0.4, 0.15, face, 0, DH + 0.24, ZD + 0.142, 0, { parent: g, fps: 6, px: 256, glow: 1.4 }); Kit.B(cab, 0.42, 0.18, 0.02, dark, 0, DH + 0.1, CF - 0.02, { r: 0.006 }); Kit.screen(F, 0.36, 0.13, face, 0, DH + 0.1, CF - 0.032, Math.PI, { parent: cab, fps: 10, px: 256, glow: 1.5 });
    Kit.B(g, 0.13, 0.26, 0.018, steel, OPEN / 2 + 0.28, 1.15, ZD + 0.128, { r: 0.006 }); const call = Kit.C(g, 0.024, 0.024, 0.012, Kit.G(0xffc070, 1.2), OPEN / 2 + 0.28, 1.17, ZD + 0.14, { rx: Math.PI / 2, seg: 24, cast: false });
    const keys = ["4", "3", "2", "1", "0", "G"]; Kit.B(cab, 0.2, 0.78, 0.014, dark, CW / 2 - 0.022, 1.32, CF - 0.3, { r: 0.004, ry: Math.PI / 2 });
    Kit.screen(F, 0.18, 0.74, (c, w, h) => { c.fillStyle = "#14161a"; c.fillRect(0, 0, w, h); keys.forEach((k, i) => { const y = h * (0.1 + i * 0.16), on = st.lit === k; c.beginPath(); c.arc(w / 2, y, w * 0.25, 0, 7); c.fillStyle = on ? "#ffb347" : "#2a2d33"; c.fill(); c.lineWidth = 5; c.strokeStyle = on ? "#ffe0a8" : "#8d9198"; c.stroke(); c.fillStyle = on ? "#1a1206" : "#e8eaee"; c.font = `700 ${w * 0.3}px ${Kit.FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(k, w / 2, y + 2); }); }, CW / 2 - 0.031, 1.32, CF - 0.3, -Math.PI / 2, { parent: cab, fps: 6, px: 192, glow: 1.1 });
    // light sweeping past the door gap while the car moves
    const sweep = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4, 3), alphaMap: Kit.canvasTex(8, 128, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#000"); q.addColorStop(0.5, "#fff"); q.addColorStop(1, "#000"); c.fillStyle = q; c.fillRect(0, 0, w, h); }), transparent: true, opacity: 0, depthWrite: false })); sweep.position.set(0, 1, CF + 0.045); sweep.rotation.y = Math.PI; g.add(sweep);

    const out = (d) => [x + Math.sin(ry) * d, z + Math.cos(ry) * d], [fx, fz] = out(ZD + 1.05), L = (lx, lz) => [x + Math.cos(ry) * lx + Math.sin(ry) * lz, z - Math.sin(ry) * lx + Math.cos(ry) * lz], [lx, lz] = L(0, mid);
    Kit.light(F, lx, 2.15, lz, 0xffe3bf, 0.9, 3.4); { const [px, pz] = out(ZD + 0.9); Kit.light(F, px, Math.min(H - 0.3, 3.4), pz, 0xffdcae, 1.5, 6); for (const s of [-0.7, 0.7]) { const [qx, qz] = L(s, ZD + 0.55); Kit.C(F.group, 0.07, 0.07, 0.02, Kit.G(0xffe2b8, 4), qx, H - 0.015, qz, { seg: 20, cast: false }); } }
    Kit.colLocal(F, g, 0, (Z0 + ZD + 0.1) / 2, W, D);
    F.dynamic.push({ update(dt, t) {
      const pl = Game.player, near = pl && Game.F === F ? Math.hypot(pl.root.position.x - fx, pl.root.position.z - fz) : 99, want = st.force !== null ? st.force : near < 1.25 && Game.state === "play" ? 1 : 0;
      const was = st.v; { const q = st.force !== null ? Lift.pace : 1, k = 9 * q * q, c = 2 * 0.98 * Math.sqrt(k); st.v += (k * (want - st.open) - c * st.v) * dt; st.v = U.clamp(st.v, -0.95 * q, 0.95 * q); st.open = U.clamp(st.open + st.v * dt, 0, 1); }
      if (Math.abs(was) < 0.05 && Math.abs(st.v) >= 0.05 && near < 9) AudioSys.sfx("doors");
      for (const d of doors) d.position.x = d.userData.s * (OPEN / 4 + 0.012 + st.open * (OPEN / 2 - 0.02));
      const vis = near < 6 && (st.open > 0.02 || st.inside) && Game.quality >= 2; if (vis) mirror().visible = true; else if (real) real.visible = false; fake.visible = !vis;
      const m = Game.calm ? 0 : st.hum; cab.position.set(m * Math.sin(t * 41) * 0.0012, m * Math.sin(t * 57) * 0.0022, 0); sweep.material.opacity = m * 0.9; sweep.position.y = 1.1 + st.dir * -1 * (((t * 1.9) % 1) * 3 - 1.5);
      call.material = st.force !== null || near < 1.25 ? Lift.on || (Lift.on = Kit.G(0xffa53a, 4)) : Lift.off || (Lift.off = Kit.G(0xffc070, 0.9));
    } });
    Kit.hot(F, { x: fx, z: fz, y: 1.95, r: 1.9, label: "Lift — choose a floor", press: true, focus: null, act: "lift", rig: { x, z, spot: { x: L(OPEN / 2 + 0.16, 0)[0] + Math.sin(ry) * (ZD + 0.66), z: L(OPEN / 2 + 0.16, 0)[1] + Math.cos(ry) * (ZD + 0.66), ry: U.wrap(ry + Math.PI) }, button: new THREE.Vector3(L(OPEN / 2 + 0.28, ZD + 0.146)[0], 1.17, L(OPEN / 2 + 0.28, ZD + 0.146)[1]) }, fn: () => UI.openElevator() });
    F.elevator = { x, z, ry, st, L, front: [fx, fz], spawn: { x: x + Math.sin(ry) * (ZD + 2.6), z: z + Math.cos(ry) * (ZD + 2.6), ry } };
    const cs = [L(-W / 2, Z0), L(W / 2, Z0), L(W / 2, ZD + 0.12), L(-W / 2, ZD + 0.12)]; for (let i = 0; i < 4; i++) Kit.camWall(F, ...cs[i], ...cs[(i + 1) % 4], 0, H);
    return g;
  };

  window.Lift = {
    busy: false, rides: 0, pace: 1.4,          // the first ride is a scene; after that it's transport
    /* scripted steps for the visitor: the legs follow the motion on their own */
    go(p, tl, x, z, dur, at, ease = "sine.inOut") { const q = {}; tl.call(() => { q.x = p.x; q.z = p.z; }, null, at); const k = { u: 0 }; tl.to(k, { u: 1, duration: dur, ease, onUpdate: () => { const ox = p.x, oz = p.z; p.x = q.x + (x - q.x) * k.u; p.z = q.z + (z - q.z) * k.u; p.root.position.set(p.x, 0, p.z); if (Math.hypot(p.x - ox, p.z - oz) > 1e-4) { p.ry = U.angLerp(p.ry, Math.atan2(p.x - ox, p.z - oz), 0.16); p.root.rotation.set(0, p.ry, 0); } } }, at); },
    turn(p, tl, ry, dur, at) { const k = { u: 0 }; let a = 0, d = 0; tl.to(k, { u: 1, duration: dur, ease: "sine.inOut", onStart: () => { a = p.ry; d = ry - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; }, onUpdate: () => { p.ry = a + d * k.u; p.root.rotation.set(0, p.ry, 0); } }, at); },
    fade(v, dur, then) { let el = document.getElementById("fade"); if (!el) { el = document.createElement("div"); el.id = "fade"; el.style.cssText = "position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:24"; document.body.appendChild(el); } gsap.to(el, { opacity: v, duration: dur, ease: "sine.inOut", overwrite: true, onComplete: then }); },
    cam(e, a, b, flow) { if (flow) Game.flow(flow); else Game.cutTo(); Game.rig.fov = 0; const [x1, z1] = e.L(a[0], a[2]), [x2, z2] = e.L(b[0], b[2]); Game.rig.pos.set(x1, a[1], z1); Game.rig.look.set(x2, b[1], z2); },
    IN: [[-0.7, 1.8, -0.2], [0.3, 1.52, 1.5]], STAND: [0.36, 0.42],

    ride(to) {
      if (Lift.busy || Game.state === "transition") return; const from = Game.floorIndex; if (to === from) { UI.say("You're already here."); return; }
      const p = Game.player, F = Game.F, e = F.elevator; Lift.busy = true; const next = Game.floorsBuilt[to]; if (next) Game.greet(next.group).then(() => Game.presend(next)).catch((err) => console.warn("lift:", err)); /* the whole room goes to the graphics card while you walk in and the doors close */ Lift.pace = Game.calm ? 3 : Lift.rides++ ? 2.0 : 1.45; Game.state = "transition"; if (typeof Tutorial !== "undefined") Tutorial.notify("elevator"); UI.prompt(null);
      Acts.quit(); gsap.killTweensOf(p); p.path = p.pending = p.sitting = null; p.vx = p.vz = 0; if (p.layer) p.play("idle", 0.3); if (typeof Guide !== "undefined" && Guide.hide) Guide.hide();
      document.body.classList.add("cinema"); const hurry = (ev) => { if (ev.type === "pointerdown" || ["Escape", " ", "Enter"].includes(ev.key)) gsap.globalTimeline.timeScale(4.5); }; setTimeout(() => { if (Lift.busy) { addEventListener("pointerdown", hurry, true); addEventListener("keydown", hurry, true); } }, 500); Lift.drop = () => { removeEventListener("pointerdown", hurry, true); removeEventListener("keydown", hurry, true); gsap.globalTimeline.timeScale(1); };
      if (!e) { Lift.fade(1, 0.45, () => Lift.swap(to, from, null)); return; }                    // from the street there's no lift to step into
      const near = Math.hypot(p.x - e.front[0], p.z - e.front[1]) < 2.6;
      const board = () => {
        const tl = gsap.timeline().timeScale(Lift.pace), S = e.L(...Lift.STAND), st = e.st, up = (to === "P" ? -1 : to) > (from === "P" ? -1 : from); st.dir = up ? 1 : -1; st.inside = true; st.force = 1; AudioSys.sfx("chime");
        if (Game.guide) Game.guide.away = true; Game.cam.mode = "cine"; Lift.cam(e, [0, 1.62, 5.0], [0, 1.42, 1.0], near ? 1.5 : 0);      // square on, the doors dead centre
        const [bx, bz] = e.L(0, 3.7); tl.to(Game.rig.pos, { x: bx, y: 1.66, z: bz, duration: 3.6, ease: "sine.inOut" }, 0);
        const [mx, mz] = e.L(0.05, 1.7); Lift.go(p, tl, mx, mz, 1.15, 0.75, "sine.in"); Lift.go(p, tl, S[0], S[1], 0.95, 1.9, "sine.out"); Lift.turn(p, tl, e.ry, 0.8, 2.75);
        tl.call(() => { st.lit = label(to); AudioSys.sfx("blip"); p.play("press", 0.3, true); }, null, 3.1); tl.call(() => { st.force = 0; }, null, 3.45);
        tl.call(() => { Lift.cam(e, ...Lift.IN); p.lookOverride = null; }, null, 4.75);                // cut: inside, as the doors meet
        tl.call(() => { st.hum = 1; AudioSys.lift && AudioSys.lift(true); }, null, 5.2); tl.call(() => Lift.swap(to, from, st), null, 5.9);
      };
      if (near) board(); else Lift.fade(1, 0.3, () => { const [ax, az] = e.L(0.1, 3.3); p.place(ax, az, e.ry + Math.PI); p.x = ax; p.z = az; p.ry = e.ry + Math.PI; Lift.fade(0, 0.35); board(); });
    },

    idle(st) { Object.assign(st, { force: null, inside: false, hum: 0, lit: null, n: null, dir: 0 }); },

    /* somewhere between floors: change the world outside the doors */
    swap(to, from, was) {
      const p = Game.player; let F; Game.state = "cinematic";
      try { F = Game.floorsBuilt[to] || Game.build(to); const e = F.elevator; Game.loadFloor(to, e ? { spawn: e.spawn, via: "elevator" } : { via: "elevator" }); } catch (err) {
        console.error(err); AudioSys.lift && AudioSys.lift(false); const B = Game.floorsBuilt[from]; if (Game.F !== B) Game.loadFloor(from, {}); if (was) Lift.idle(was); const s = B.elevator ? B.elevator.spawn : B.spawn; p.x = s.x; p.z = s.z; p.ry = s.ry; p.place(s.x, s.z, s.ry); p.root.position.y = 0; Lift.fade(0, 0.3); Lift.end(); UI.say("That floor is being renovated — try another."); return;
      }
      if (was) Lift.idle(was);
      if (Game.guide) Game.guide.away = true; const e = F.elevator;
      if (!e) { AudioSys.lift && AudioSys.lift(false); Lift.fade(1, 0.3, () => { const s = F.spawn; p.place(s.x, s.z, s.ry); Game.cam.mode = "follow"; Game.snapCamera(); const t1 = Game.time, w = () => { if (!F.settled && Game.time - t1 < 12) { gsap.delayedCall(0.15, w); return; } Lift.fade(0, 0.7, () => { Lift.end(to); Game.announce(to); }); }; w(); }); return; }
      const st = e.st, S = e.L(...Lift.STAND); p.x = S[0]; p.z = S[1]; p.ry = e.ry; p.place(S[0], S[1], e.ry); p.root.position.y = 0;
      Object.assign(st, { open: 0, v: 0, force: 0, inside: true, hum: 1, lit: label(to), dir: was ? was.dir : 1, n: from === "P" ? 0 : from }); Game.cam.mode = "cine"; Lift.cam(e, ...Lift.IN); if (!was) { AudioSys.lift && AudioSys.lift(true); Lift.fade(0, 0.5); }
      // count the floors past, and don't open until the room outside is finished
      const a = from === "P" ? -1 : from, b = to, n = Math.max(1, Math.abs(b - a)), t0 = Game.time, dur = (0.8 + n * 0.45) / Lift.pace;
      const tick = () => { const u = Math.min(1, (Game.time - t0) / dur); st.n = Math.max(0, Math.round(a + (b - a) * u)); if (u < 1 || (!F.settled && Game.time - t0 < 14)) { gsap.delayedCall(0.06, tick); return; } st.n = b; st.dir = 0; Lift.leave(F, e, to); }; tick();
    },

    leave(F, e, to) {
      const p = Game.player, st = e.st, tl = gsap.timeline().timeScale(Math.min(1.7, Lift.pace)); tl.to(st, { hum: 0, duration: 0.45, ease: "power2.out" }, 0); tl.call(() => { AudioSys.lift && AudioSys.lift(false); AudioSys.sfx("chime"); }, null, 0.35); tl.call(() => { st.force = 1; Game.announce(to); }, null, 0.6);
      const [mx, mz] = e.L(0.02, 1.9), sp = e.spawn; Lift.go(p, tl, mx, mz, 1.05, 1.75, "sine.in"); Lift.go(p, tl, sp.x, sp.z, Math.max(1.1, Math.hypot(sp.x - mx, sp.z - mz) / 1.75), 2.8, "sine.out");
      // the lens follows you out through the doors, then settles behind your shoulder
      const out = 2.8 + Math.max(1.1, Math.hypot(sp.x - mx, sp.z - mz) / 1.75), rig = Game.rig, save = { x: p.x, z: p.z, ry: p.ry }; p.x = sp.x; p.z = sp.z; p.ry = sp.ry; const end = Game.followPose(); Object.assign(p, save);
      const from = rig.pos.clone(), [cx, cz] = e.L(-0.1, 0.2), [dx, dz] = e.L(0, 2.2), path = new THREE.CatmullRomCurve3([from, new THREE.Vector3(cx, 1.78, cz), new THREE.Vector3(dx, 1.8, dz), end.pos.clone()], false, "centripetal"), k = { u: 0 }, l0 = rig.look.clone();
      tl.to(k, { u: 1, duration: out - 1.2, ease: "sine.inOut", onUpdate: () => { path.getPoint(k.u, rig.pos); const w = Math.min(1, k.u * 1.6); rig.look.set(U.lerp(l0.x, U.lerp(p.x, end.look.x, k.u), w), U.lerp(l0.y, end.look.y, w), U.lerp(l0.z, U.lerp(p.z, end.look.z, k.u), w)); } }, 1.5);
      tl.call(() => { Lift.idle(st); Lift.end(to); }, null, out + 0.35);
    },

    end() {
      const p = Game.player; if (Lift.drop) Lift.drop(); Lift.drop = null; Lift.busy = false; document.body.classList.remove("cinema"); if (Game.guide) { Game.guide.away = false; Game.guide.pulse = 0.6; } p.vx = p.vz = 0; if (Game.cam.mode === "cine") Game.follow(1.1); Game.state = "play"; Game.perf.hold = performance.now() + 4000;
    },
  };
  Game.changeFloor = (idx) => Lift.ride(idx);
}
