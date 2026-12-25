/* ============================================================
   SPARSH HQ v9 — furnish.js
   The builders the floors call, answered with scanned furniture
   (and careful modelling where no scan exists).
   ============================================================ */
{
  const kit = Object.assign({}, Kit), PI = Math.PI;
  /* make the parts of a lamp that should glow, glow */
  const lit = (col = 0xffc98a, k = 3) => (c) => c.traverse((m) => { if (m.isMesh && /bulb|lamps_|_lamp$|_light$|globe|flame|glass$/i.test(m.material.name)) { m.material = m.material.clone(); m.material.emissive = new THREE.Color(col); m.material.emissiveIntensity = /glass$/i.test(m.material.name) ? 0.25 : k; m.castShadow = false; } });
  const rod = (F, x, y0, y1, z, mat) => { if (y1 - y0 > 0.02) Kit.C(F.group, 0.012, 0.012, y1 - y0, mat || Kit.metal(0x4a3a20, 0.4), x, (y0 + y1) / 2, z, { seg: 8, cast: false }); };

  Object.assign(Kit, {
    /* ---------- light ---------- */
    chandelier(F, x, z, o = {}) {
      const h = Math.max(o.h || F.ceilH, F.ceilH), s = (o.r || 0.7) / 0.36, H = PROPS.Chandelier_03[1] * s, top = Math.min(h, h - (o.drop || 1.1) - (h - (o.h || F.ceilH)) + H * 0.62);
      const g = Furn.put(F, "Chandelier_03", x, z, 0, { y: top, s, collide: false, noShadow: true, then: lit(0xffb765, 2.6) }); rod(F, x, top, h, z); (F.hang || (F.hang = [])).push({ g, x, z, y: top - H * 0.5, r: (o.r || 0.7) * 1.15 });
      Kit.light(F, x, top - H * 0.75, z, o.color || 0xffc98a, o.intensity || 2.4, o.dist || 12); return g;
    },
    pendant(F, x, z, o = {}) {
      const h = Math.max(o.h || F.ceilH, F.ceilH), drop = (o.drop || 1.2) + (h - (o.h || F.ceilH)), dome = (o.style || "dome") === "dome", name = dome ? "hanging_industrial_lamp" : "modern_ceiling_lamp_01", s = dome ? 0.62 : 0.85, H = PROPS[name][1] * s, top = Math.min(h, h - drop + H * 0.7);
      const g = Furn.put(F, name, x, z, 0, { y: top, s, collide: false, noShadow: true, then: lit(o.color || 0xffd2a0, 2.2) }); rod(F, x, top, h, z, Kit.M(0x15161a, { rough: 0.5 })); (F.hang || (F.hang = [])).push({ g, x, z, y: top - H * 0.5, r: 0.35 });
      if (o.light) Kit.light(F, x, top - H - 0.15, z, o.color || 0xffd9a0, o.intensity || 1.1, o.dist || 6); return g;
    },
    floorLamp(F, x, z, o = {}) {
      const g = Kit.grp(F, x, z, 0), brass = Kit.metal(0xa9834a, 0.28), col = o.color || 0xffd2a0;
      Kit.L(g, [[0, 0], [0.17, 0], [0.172, 0.012], [0.05, 0.035], [0.014, 0.06], [0.0125, 1.42], [0, 1.42]], brass, 0, 0, 0, { seg: 40 });
      const shade = Look.pbr("linen", 0xf4e6cc, { scale: 1 }).clone(); shade.side = THREE.DoubleSide; shade.emissive = new THREE.Color(col); shade.emissiveIntensity = 0.62; shade.emissiveMap = shade.map;
      Kit.L(g, [[0.235, 0], [0.155, 0.32]], shade, 0, 1.34, 0, { seg: 48, cast: false }); Kit.S(g, 0.045, Kit.G(col, 5), 0, 1.47, 0, { cast: false });
      Kit.collide(F, x, z, 0.34, 0.34); if (o.light !== false) Kit.light(F, x, 1.5, z, col, (o.intensity || 1) * 0.9, 5); return g;
    },
    tableLamp(F, x, y, z, col = 0xffcf98) {
      const g = Kit.grp(F, x, z, 0, y), shade = Look.pbr("linen", 0xf4e6cc).clone(); shade.side = THREE.DoubleSide; shade.emissive = new THREE.Color(col); shade.emissiveIntensity = 0.7; shade.emissiveMap = shade.map;
      Kit.L(g, [[0, 0], [0.09, 0], [0.092, 0.012], [0.035, 0.04], [0.06, 0.12], [0.052, 0.2], [0.014, 0.25], [0.012, 0.34], [0, 0.34]], Kit.metal(0xa9834a, 0.25), 0, 0, 0, { seg: 36 }); Kit.L(g, [[0.17, 0], [0.11, 0.2]], shade, 0, 0.29, 0, { seg: 40, cast: false }); return g;
    },
    sconce(F, x, y, z, ry, col = 0xffc078) {
      const g = Kit.grp(F, x + Math.sin(ry) * 0.01, z + Math.cos(ry) * 0.01, ry, y), brass = Kit.metal(0xa9834a, 0.25), sh = Look.pbr("linen", 0xf0e0c4).clone(); sh.side = THREE.DoubleSide; sh.emissive = new THREE.Color(col); sh.emissiveIntensity = 1.1; sh.emissiveMap = sh.map;
      Kit.B(g, 0.075, 0.26, 0.018, brass, 0, 0, 0.009, { r: 0.006 }); Kit.C(g, 0.008, 0.008, 0.1, brass, 0, -0.03, 0.06, { rx: PI / 2, seg: 10 }); Kit.L(g, [[0.062, 0], [0.045, 0.15]], sh, 0, -0.02, 0.11, { seg: 32, cast: false });
      F.decor.push(g); return g;
    },

    /* ---------- green things ---------- */
    pot(p, x, y, z, s, style) {
      const pm = { terra: Look.pbr("plaster", 0x9c5b3c), white: Kit.M(0xe6e2da, { rough: 0.28, env: 1.2 }), black: Kit.M(0x17181b, { rough: 0.42, env: 1.2 }), brass: Kit.metal(0xa07c46, 0.32), concrete: Look.pbr("concrete", 0x8b8a86), green: Kit.M(0x24382f, { rough: 0.22, env: 1.4 }) }[style || "terra"];
      Kit.L(p, [[0, 0], [0.15 * s, 0], [0.165 * s, 0.012 * s], [0.215 * s, 0.36 * s], [0.222 * s, 0.38 * s], [0.205 * s, 0.38 * s], [0.198 * s, 0.33 * s], [0, 0.33 * s]], pm, x, y, z, { seg: 48 });
      Kit.C(p, 0.197 * s, 0.197 * s, 0.01, Look.pbr("carpet", 0x2a1c12), x, y + 0.332 * s, z, { seg: 32, cast: false }); return 0.33 * s;
    },
    plant(F, x, z, o = {}) {
      const g = Kit.grp(F, x, z, o.ry || Kit.seeded(x, z)() * 6, o.y || 0), s = o.s || 1, kind = o.kind || "monstera"; let top = 0, leaves;
      const on = (n, k, y) => { leaves = Furn.put(F, n, 0, 0, 0, { parent: g, y, s: k }); };
      if (kind === "fern") on("potted_plant_02", 1.05 * s, 0);
      else { top = Kit.pot(g, 0, 0, 0, s * (kind === "palm" || kind === "fiddle" ? 1.15 : 1), o.pot); if (kind === "palm") on("pachira_aquatica_01_a", 0.95 * s, top - 0.02); else if (kind === "fiddle") on("pachira_aquatica_01_d", 1.15 * s, top - 0.02); else if (kind === "snake") on("anthurium_botany_01_b", 1.0 * s, top - 0.02); else on("calathea_orbifolia_01_a", 1.25 * s, top - 0.02); }
      Kit.collide(F, x, z, 0.5 * s, 0.5 * s, 0, { aoK: 0.7 });
      if (o.interact !== false) Kit.hot(F, { x, z, y: 1.5 * s + 0.4, r: 1.5, label: "Water the plant", act: "water", rig: { s, soil: top || 0.3 * s,
        // a drink: the leaves shiver under the drops, then stand a little taller
        *perk() { let v = 0, a = 0, u = 0; while (u < 3.2) { const dt = 1 / 60; u += dt; v += (-70 * a - 5 * v + (u < 1.9 ? Math.sin(u * 23) * 4.2 + Math.sin(u * 37) * 2.6 : 0)) * dt; a += v * dt; leaves.rotation.set(a * 0.5, 0, a * 0.42); const h = 1 + 0.045 * (1 - Math.exp(-u * 1.6)) * (1 + 0.6 * Math.exp(-u) * Math.sin(u * 5)); leaves.scale.y = leaves.scale.x * h; yield; } leaves.rotation.set(0, 0, 0); } }, fn: () => UI.say(U.pick(CONTENT.texts.plant || ["It looks happier already."])) }); return g;
    },
    tree(F, x, z, o = {}) {
      const s = o.s || 1, w = 1.5 * s; const stone = Look.pbr("concrete", 0x5d5f64);
      for (const [dx, dz, a, b] of [[0, w / 2, w, 0.12], [0, -w / 2, w, 0.12], [w / 2, 0, 0.12, w], [-w / 2, 0, 0.12, w]]) Kit.B(F.group, a, 0.42, b, stone, x + dx, 0.21, z + dz, { r: 0.015 });
      Kit.B(F.group, w - 0.1, 0.02, w - 0.1, Look.pbr("carpet", 0x20160e), x, 0.33, z, { cast: false }); Kit.collide(F, x, z, w, w, 0, { aoK: 0.8 });
      const g = Furn.put(F, "tree_small_02", x, z, Kit.seeded(x, z)() * 6, { s: 0.92 * s, y: 0.32, collide: false });
      for (const q of [0, 1, 2]) Furn.put(F, ["shrub_02_b", "fern_02_a", "fern_02_c"][q], x + Math.cos(q * 2.1 + x) * 0.45, z + Math.sin(q * 2.1 + x) * 0.45, q * 2 + z, { s: q ? 0.8 : 0.42, y: 0.33, collide: false }); return g;
    },

    /* ---------- seats, tables, shelves ---------- */
    sofa(F, x, z, ry = 0, o = {}) { return Furn.put(F, "sofa_02", x, z, ry, { s: (o.w || 2.1) / 1.807 }); },
    chair(F, x, z, ry = 0, o = {}) { const exec = o.style === "exec"; return Furn.put(F, exec ? "mid_century_lounge_chair" : "dining_chair_02", x, z, ry, { s: exec ? 0.92 : 0.95, collide: !o.noCollide }); },
    table(F, x, z, ry = 0, o = {}) {
      const w = o.w || 1.2, h = o.h || 0.75; if (o.style === "round") return Furn.put(F, "side_table_tall_01", x, z, ry, { s: h / PROPS.side_table_tall_01[1] * 1.02, collide: true, pad: 1.4 });
      const g = Kit.grp(F, x, z, ry), d = o.d || 0.8, top = Look.pbr("walnut", null, { rough: 0.42 }), leg = Kit.metal(0x1b1c20, 0.4), T = Look.surf("wood", 0x3a2416, w, d, { tile: 1, rough: 0.4 });
      Kit.B(g, w, 0.05, d, T, 0, h - 0.025, 0, { r: 0.012 }); Kit.B(g, w - 0.24, 0.07, 0.03, top, 0, h - 0.085, d / 2 - 0.1, { r: 0.004 }); Kit.B(g, w - 0.24, 0.07, 0.03, top, 0, h - 0.085, -d / 2 + 0.1, { r: 0.004 });
      const n = Math.max(2, Math.round(w / 2.4) + 1); for (let i = 0; i < n; i++) for (const q of [-1, 1]) Kit.B(g, 0.055, h - 0.05, 0.055, leg, -w / 2 + 0.14 + (w - 0.28) * i / (n - 1), (h - 0.05) / 2, q * (d / 2 - 0.12), { r: 0.008 });
      Kit.colLocal(F, g, 0, 0, w, d); return g;
    },
    bench(F, x, z, ry = 0, s = 1) {       // slatted street bench, assembled from scanned parts
      const g = Kit.grp(F, x, z, ry), put = (n, px, py, pz, r = 0) => Furn.put(F, n, px * s, pz * s, r, { parent: g, y: py * s, s });
      put("modular_street_seating_a", -0.74, 0, 0); put("modular_street_seating_a", 0.74, 0, 0); put("modular_street_seating_j", 0, 0.44, 0); put("modular_street_seating_k", 0, 0.52, -0.3); Kit.colLocal(F, g, 0, 0, 1.9 * s, 0.65 * s); return g;
    },
    bookcase(F, x, z, ry, o = {}) {
      const g = Kit.grp(F, x, z, ry), w = o.w || 2, H = o.h || 2.3, D = 0.34, rows = o.rows || 5, wood = Look.pbr("walnut", null, { rough: 0.5 }), R = Kit.seeded(x, z), B = (a, b, c, px, py, pz) => { const m = new THREE.Mesh(Kit.worldBox(a, b, c, 1.1), wood); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); };
      B(w, H, 0.02, 0, H / 2, -D / 2 + 0.01); for (const s of [-1, 1]) B(0.032, H, D, s * (w / 2 - 0.016), H / 2, 0); B(w + 0.05, 0.035, D + 0.03, 0, H, 0.01); B(w, 0.08, D - 0.03, 0, 0.04, 0); const mids = Math.max(0, Math.round(w / 1.1) - 1); for (let i = 1; i <= mids; i++) B(0.022, H - 0.1, D - 0.02, -w / 2 + w * i / (mids + 1), H / 2, 0);
      for (let r = 0; r <= rows; r++) B(w - 0.05, 0.022, D - 0.02, 0, 0.08 + (H - 0.16) * (r / rows), 0);
      const pal = [0x5a1f1c, 0x1f3044, 0x21402f, 0x7a5a20, 0x3f2440, 0x6b3f22, 0x26262b, 0xb9ad94, 0x1c3f40, 0x4a1420, 0x8a7a58], count = Math.floor((w - 0.12) / 0.026) * rows, inst = new THREE.InstancedMesh(Kit.geo("bk", () => new THREE.BoxGeometry(1, 1, 1)), Kit.bookMats(), count), dm = new THREE.Object3D(), col = new THREE.Color(), skip = o.skipRows || []; let k = 0;
      for (let r = 0; r < rows; r++) {
        if (skip.includes(r)) continue; const sy = 0.08 + (H - 0.16) * (r / rows) + 0.011, rowH = (H - 0.16) / rows; let cx = -w / 2 + 0.05; const endAt = w / 2 - 0.05 - (R() < 0.4 ? 0.28 : 0); let set = null;
        while (cx < endAt && k < count) {
          if (!set || set.n-- <= 0) set = { n: Math.floor(R() * 7), c: pal[Math.floor(R() * pal.length)], h: Math.min(rowH - 0.045, 0.19 + R() * 0.13), t: 0.02 + R() * 0.028, d: 0.17 + R() * 0.07 };
          const lean = R() < 0.03 ? 0.2 : 0, bh = set.h * (0.985 + R() * 0.03), bw = set.t * (0.9 + R() * 0.25); dm.position.set(cx + bw / 2 + (lean ? 0.03 : 0), sy + bh / 2, D / 2 - 0.05 - set.d / 2 + R() * 0.012); dm.rotation.set(0, 0, -lean); dm.scale.set(bw, bh, set.d); dm.updateMatrix(); inst.setMatrixAt(k, dm.matrix); inst.setColorAt(k, col.setHex(set.c).multiplyScalar(0.8 + R() * 0.5)); k++; cx += bw + 0.0015 + (lean ? 0.05 : 0); if (R() < 0.025) cx += 0.1;
        }
        if (endAt < w / 2 - 0.2 && !o.noDecor) Furn.put(F, U.pick(["ceramic_vase_01", "marble_bust_01", "potted_plant_04", "horse_statue_01", "mantel_clock_01"]), w / 2 - 0.2, 0, 0, { parent: g, y: sy, s: 0.7 });
      }
      inst.count = k; inst.castShadow = inst.receiveShadow = true; g.add(inst); Kit.colLocal(F, g, 0, 0, w + 0.06, D + 0.06); return g;
    },
    bookMats() {
      if (Kit._bookMats) return Kit._bookMats; const t = Kit.canvasTex(64, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, "#777"); g.addColorStop(0.25, "#fff"); g.addColorStop(0.75, "#fff"); g.addColorStop(1, "#777"); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = "#d9b468"; for (const y of [0.1, 0.13, 0.86, 0.89]) c.fillRect(0, h * y, w, 2.5); c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(6, h * 0.24, w - 12, h * 0.2); c.fillStyle = "#e6c989"; for (let i = 0; i < 4; i++) c.fillRect(14 + (i % 2) * 4, h * (0.27 + i * 0.04), w - 28 - (i % 3) * 7, 3); });
      const cloth = Look.pbr("leather", 0xffffff), spine = cloth.clone(); spine.map = t; spine.color.set(0xffffff); const plain = cloth.clone(); plain.color.setScalar(1); plain.map = null; const paper = Kit.M(0xe9dfc8, { rough: 0.95 }); return (Kit._bookMats = [plain, plain, paper, plain, spine, plain]);
    },

    /* a stretched canvas in a slim oak frame: soft colour fields on a real weave */
    art(F, x, y, z, ry, seed = 1, w = 1.1, h = 1.4, o = {}) {
      const R = Look.rng(seed * 13 + 1), g = Kit.grp(F, x, z, ry, y), P = [["#22303a", "#7d5233", "#a8916c"], ["#2c1d19", "#6e2f22", "#94673a"], ["#8d8371", "#2c423f", "#77492f"], ["#18222b", "#2d4a5e", "#8f8265"], ["#9b8f7c", "#5e2c22", "#27343b"]][Math.floor(R() * 5)];
      const t = Kit.canvasTex(512, Math.round(512 * h / w), (out, W, H) => {
        // painted sharp on a spare sheet and softened once on the way over: a thousand strokes blurred one by one took a second a picture
        const sheet = document.createElement("canvas"); sheet.width = W; sheet.height = H; let c = Look.pen(sheet);
        c.fillStyle = P[0]; c.fillRect(0, 0, W, H); const field = (y0, y1, col, a) => { for (let i = 0; i < 260; i++) { c.globalAlpha = a * (0.03 + R() * 0.07); c.fillStyle = col; const m = W * (0.06 + R() * 0.03); c.fillRect(m + (R() - 0.5) * 14, H * y0 + (R() - 0.5) * 22, W - m * 2 + (R() - 0.5) * 18, H * (y1 - y0) + (R() - 0.5) * 22); } c.globalAlpha = 1; };
        const s = 0.34 + R() * 0.16; field(0.06, s, P[1], 1.1); field(s + 0.03, s + 0.2, P[0], 0.9); field(s + 0.12, 0.8, P[2], 0.55); field(0.72, 0.95, P[1], 0.6); c = out; c.fillStyle = P[0]; c.fillRect(0, 0, W, H); c.filter = `blur(${W * 0.012}px)`; c.drawImage(sheet, 0, 0); c.filter = "none"; for (let i = 0; i < 900; i++) { c.globalAlpha = 0.05; c.strokeStyle = R() < 0.5 ? "#fff" : "#000"; c.lineWidth = 1 + R() * 3; const yy = R() * H, xx = R() * W; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + 40 + R() * 120, yy + (R() - 0.5) * 6); c.stroke(); } c.globalAlpha = 1;
      });
      const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, normalMap: Look.tex("linen_n").clone() }); m.normalMap.repeat.set(w * 2, h * 2); m.normalScale.setScalar(0.9); const f = Look.pbr("oak", null, { rough: 0.5 }), k = 0.028;
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); pic.position.z = 0.03; pic.receiveShadow = true; g.add(pic); Kit.B(g, w + k * 2, h + k * 2, 0.02, f, 0, 0, 0.01); for (const q of [-1, 1]) { Kit.B(g, w + k * 2, k, 0.05, f, 0, q * (h / 2 + k / 2), 0.025); Kit.B(g, k, h, 0.05, f, q * (w / 2 + k / 2), 0, 0.025); }
      F.decor.push(g); return g;
    },
    rug(F, x, z, w, d, ry = 0, o = {}) { const calm = (c) => { const k = new THREE.Color(c), h = {}; k.getHSL(h); return new THREE.Color().setHSL(h.h, h.s * (h.l > 0.4 ? 0.42 : 0.62), h.l * (h.l > 0.4 ? 0.8 : 1)).getHex(); }, m = kit.rug(F, x, z, w, d, ry, Object.assign({}, o, { colors: (o.colors || [0x3a2a22, 0xa88a5a, 0x5a2a2a]).map(calm) })), t = Look.tex("carpet_n").clone(); t.repeat.set(w / 0.8, d / 0.8); for (const q of m.material) if (q.map) { q.normalMap = t; q.normalScale.setScalar(1.3); q.roughness = 1; q.envMapIntensity = 0.5; } return m; },
  });

  /* ---------- old catalogue names → real pieces ---------- */
  const put = Furn.put, MAP = {
    desk: (F, x, z, ry, o) => put(F, "metal_office_desk", x, z, ry, { s: 0.88 }), chairDesk: (F, x, z, ry) => put(F, "dining_chair_02", x, z, ry, { collide: false }),
    loungeSofa: "sofa_02", loungeSofaLong: "sofa_02", loungeDesignSofa: "sofa_02", loungeChair: "modern_arm_chair_01", loungeDesignChair: "mid_century_lounge_chair", loungeChairRelax: "mid_century_lounge_chair",
    tableCoffee: "modern_coffee_table_01|1.5708", tableCoffeeGlass: "coffee_table_round_01", tableCoffeeSquare: "coffee_table_round_01", stoolBar: "metal_stool_01", chairModernCushion: "dining_chair_02", bookcaseOpenLow: "modern_wooden_cabinet", benchCushion: (F, x, z, ry) => Kit.bench(F, x, z, ry, 1.15), benchCushionLow: "painted_wooden_bench",
    books: (F, x, z, ry, o) => { const g = Kit.grp(F, x, z, ry, o.y || 0); for (let i = 0; i < 3; i++) Kit.B(g, 0.24 - i * 0.02, 0.035, 0.17, Look.pbr("leather", [0x5a1f1c, 0x1f3044, 0x7a5a20][i]), i * 0.008, 0.0175 + i * 0.036, 0, { r: 0.004, ry: i * 0.16 }); return g; },
    lampRoundTable: (F, x, z, ry, o) => Kit.tableLamp(F, x, o.y || 0, z), lampSquareFloor: (F, x, z) => Kit.floorLamp(F, x, z, {}), lampRoundFloor: (F, x, z) => Kit.floorLamp(F, x, z, { light: false }), pottedPlant: (F, x, z) => Kit.plant(F, x, z, { kind: "fern", interact: false }),
  };
  Assets.place = (F, name, x, z, ry = 0, o = {}) => {
    const m = MAP[name]; if (!m) { const g = new THREE.Group(); g.position.set(x, o.y || 0, z); (o.parent || F.group).add(g); return g; }   // toys we no longer stock
    if (typeof m === "function") return m(F, x, z, ry, o); const [n, turn] = m.split("|"); return put(F, n, x, z, ry + (+turn || 0), { collide: o.collide, y: o.y });
  };
}
