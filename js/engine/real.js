/* ============================================================
   SPARSH HQ v9 — real.js
   Scanned materials and scanned furniture.
   · Look.pbr      a photographed surface (colour + relief + gloss),
                   tinted so its average matches the colour asked for
   · Look.mat      the old call, now answered with real materials
   · Furn          real furniture at real size, loaded when needed
   ============================================================ */
Object.assign(Look, {
  _tex: {},
  /* what a surface shows until its photograph arrives (or if it never does): its own average colour, flat, at its average gloss.
     Without this a missing gloss map reads as zero, and the floor is a perfect mirror until the download ends */
  blank(name) {
    const c = document.createElement("canvas"); c.width = c.height = 2; const x = c.getContext("2d"), [, set, kind] = /^(.*)_(\w)$/.exec(name) || [0, name, "c"], s = TEXSETS[set], g = s ? Math.round(U.clamp(s[2], 0, 1) * 255) : 176;
    x.fillStyle = kind === "n" ? "#8080ff" : kind === "r" ? `rgb(255,${g},0)` : kind === "l" || kind === "s" ? "#000" : s ? new THREE.Color(...s[1]).getStyle() : set === "earth" ? "#0b1a33" : "#8a8680"; x.fillRect(0, 0, 2, 2); return c;
  },
  night(css = "#0a0e18") { const c = document.createElement("canvas"); c.width = c.height = 2; const x = c.getContext("2d"); x.fillStyle = css; x.fillRect(0, 0, 2, 2); return c; },
  /* the biggest surfaces a visitor meets first go ahead of the people and furniture that share the line */
  FIRST: /^(slab|cobble|concrete|marbleW|marbleB|walnut)_/,
  photo(url, first, ok) { Assets.ask(() => (Look.BITMAPS ? Look.unpack(url, first) : Look.picture(url, first)).then(ok).catch((e) => console.warn("no picture:", url, e)), first && Assets.now); },
  /* unpacked by the browser's own workers, ready to hand to the graphics card (three can't flip one of these later, so it's flipped here).
     Older Safari and Firefox get their options wrong; they take the long way round, as three's own loader does */
  BITMAPS: typeof createImageBitmap === "function" && !(/^((?!chrome|android).)*safari/i.test(navigator.userAgent) && +(/Version\/(\d+)/.exec(navigator.userAgent) || [0, 0])[1] < 17) && !(+(/Firefox\/(\d+)/.exec(navigator.userAgent) || [0, 999])[1] < 98),
  async unpack(url, first) {
    const get = () => fetch(url, { priority: first ? "high" : "low" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); });
    return createImageBitmap(await get().catch(get), { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
  },
  picture: (url, first) => new Promise((ok, no) => {
    const i = new Image(); i.decoding = "async"; if (first) i.fetchPriority = "high"; i.onerror = no;
    i.onload = () => { const go = () => ok(i); if (i.decode) i.decode().then(go, go); else go(); setTimeout(go, 1500); }; i.src = url;      // a hidden tab may never answer
  }),
  /* load a picture into a texture, and into any copies made of it meanwhile. Once you're walking about, it's on the graphics card
     before anything shows it (Game.feed), and then changes over from the plain colour at once. Rooms nobody is near wait their turn */
  fill(t, url, first) {
    const all = [t], clone = t.clone; t.clone = function () { const k = clone.call(this); all.push(k); return k; };
    Look.photo(url, first, (i) => Look.show(t, i, all).then(() => { delete t.clone; })); return t;
  },
  async show(t, i, all = [t]) {
    const s = new THREE.Source(i); s.needsUpdate = true;
    let k = null; const on = Assets.opened ? all.filter((x) => Game.renderer.properties.get(x).__webglTexture) : [];
    if (on.length) { k = THREE.Texture.prototype.clone.call(t); k.source = s; k.flipY = !Look.BITMAPS; k.version = 1; await Game.feed(k); }
    for (const x of all) { x.dispose(); x.flipY = !Look.BITMAPS; x.source = s; x.version++; }
    if (k) { for (const x of on) Game.renderer.initTexture(x); Game._home.set(s, on[0]); k.dispose(); }      // handed over; the stand-in lets go
  },
  tex(name, srgb) {
    const k = name; if (Look._tex[k]) return Look._tex[k];
    const t = new THREE.Texture(Look.blank(name)); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 6; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return (Look._tex[k] = Look.fill(t, `assets/tex/${name}.webp?v=1`, Look.FIRST.test(name)));
  },
  /* set: a name in TEXSETS; color: what it should average to (null = as photographed) */
  pbr(set, color = null, o = {}) {
    const key = "P" + set + color + JSON.stringify(o); if (Look._mat[key]) return Look._mat[key];
    const [size, avg, ro] = TEXSETS[set], m = new THREE.MeshStandardMaterial({ map: Look.tex(set + "_c", true), normalMap: Look.tex(set + "_n"), roughnessMap: Look.tex(set + "_r"), metalness: 0 });
    if (color !== null) { const c = new THREE.Color(color); m.color.setRGB(Math.min(4, c.r / avg[0]), Math.min(4, c.g / avg[1]), Math.min(4, c.b / avg[2])); }
    m.roughness = Math.min(1.6, o.rough !== undefined ? o.rough / ro : 1); m.normalScale.setScalar(o.bump !== undefined ? o.bump : 1); m.envMapIntensity = o.env !== undefined ? o.env : 1;
    if (o.metal !== undefined) { m.metalness = o.metal; }
    m.userData.tile = size * (o.scale || 1); m.userData.set = set; Look._mat[key] = m; return m;
  },
  /* rain on stone: darker where it soaks in, mirror-flat where it pools (needs no textures of its own) */
  wet(m, amount = 1) {
    const w = m.clone(); w.userData = Object.assign({}, m.userData, { wetFloor: true, polished: null });
    w.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPud;").replace("#include <project_vertex>", "#include <project_vertex>\nvPud = (modelMatrix * vec4(transformed, 1.)).xz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec2 vPud; float ph(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float pn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y);}
float pool(vec2 p){float n=pn(p*.32)*.55+pn(p*.9)*.3+pn(p*2.7)*.15;return smoothstep(.5,.62,n)*${amount.toFixed(2)};}`)
        .replace("#include <map_fragment>", "#include <map_fragment>\nfloat pud = pool(vPud); diffuseColor.rgb *= mix(.62,.34,pud);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor*.55,.035,pud);")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, pud*.94));");
    }; w.customProgramCacheKey = () => "wet" + amount; return w;
  },
  KIND(kind, color, o) {
    const c = new THREE.Color(color), l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    switch (kind) {
      case "wood": return (o.tile || 2) >= 1.6 ? (l < 0.045 ? "deck" : "plank") : l < 0.09 ? "walnut" : "oak";
      case "herring": return "herring"; case "marble": return l < 0.03 ? "marbleB" : l < 0.2 ? "marbleG" : "marbleW"; case "terrazzo": return "terrazzoM"; case "tiles": return "slab"; case "checker": return "tile";
      case "flagstone": return "slab"; case "stonewall": return "castle"; case "brick": return "brick"; case "concrete": return "concrete"; case "carpet": return "carpet"; case "damask": case "panel": return "walnut";
      case "plaster": return "plaster"; case "fabric": return "wool"; case "leather": return "leather"; case "metal": return "brushed"; case "acoustic": return "felt"; default: return null;
    }
  },
});
{ const flat = Look.mat, surf = Look.surf;
  Look.mat = (kind, color, o = {}) => { const s = Look.KIND(kind, color, o); if (!s) return flat.call(Look, kind, color, o); const q = {}; if (o.rough !== undefined && !["plaster", "wool", "felt", "carpet", "castle"].includes(s)) q.rough = o.rough; if (o.env !== undefined) q.env = o.env; return Look.pbr(s, color, q); };
  /* a one-off surface whose UVs run 0..1 across w × h metres */
  Look.surf = (kind, color, w, h, o = {}) => { const s = Look.KIND(kind, color, o); if (!s) return surf.call(Look, kind, color, w, h, o); const b = Look.mat(kind, color, o), m = b.clone(), t = b.userData.tile; for (const k of ["map", "normalMap", "roughnessMap"]) { m[k] = b[k].clone(); m[k].repeat.set(w / t, h / t); if (o.rot) m[k].rotation = o.rot; } return m; };
}

const Furn = {
  gltf: {}, _wait: {},
  /* six downloads at a time, first come first served: the room you're in, then the next */
  _q: [], _n: 0,
  turn(job) { return new Promise((ok, no) => { const go = () => { Furn._n++; job().then(ok, no).finally(() => { Furn._n--; if (Furn._q.length) Furn._q.shift()(); }); }; if (Furn._n < 6) go(); else Furn._q.push(go); }); },
  /* see-through glass the cheap way: a "transmission" material makes the engine draw the whole room a second time, every frame */
  glass(s) { return new THREE.MeshStandardMaterial({ name: s.name, color: s.color.clone().multiplyScalar(1.25), map: s.map, normalMap: s.normalMap, roughness: Math.min(s.roughness, 0.14), metalness: 0, transparent: true, opacity: 0.34, envMapIntensity: 2.1, side: THREE.DoubleSide, depthWrite: false }); },
  load(name) { return Furn._wait[name] || (Furn._wait[name] = new Promise((ok, no) => { const now = Assets.now; Assets.ask(() => Furn.turn(() => Assets.gl().loadAsync(`assets/props/${name}.glb?v=3`)).then(ok, no), now); }).then((g) => { Assets.slim(g.scene); Assets.plain(g.scene); g.scene.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (m.material.transmission > 0) { m.material = Furn.glass(m.material); m.castShadow = false; } for (const k of ["map", "normalMap", "roughnessMap"]) if (m.material[k]) m.material[k].anisotropy = 2; if (m.material.alphaMode === "BLEND" || (m.material.transparent && /plant|pachira|anthurium|calathea|leaf/i.test(name + m.material.name))) { m.material.transparent = false; m.material.alphaTest = 0.5; m.material.depthWrite = true; m.material.side = THREE.DoubleSide; } } }); return (Furn.gltf[name] = g.scene); }, (e) => { delete Furn._wait[name]; throw e; })); },
  /* put(F, name, x, z, ry, { y, s, sx, collide, pad, parent, dye }) → group; its size is known at once, the model arrives when it's loaded */
  put(F, name, x, z, ry = 0, o = {}) {
    const p = PROPS[name], g = new THREE.Group(); if (!p) { console.warn("no such prop:", name); return g; }
    const s = (o.s || 1), k = s * (p[3] || 1), w = p[0] * s, h = p[1] * s, d = p[2] * s; g.position.set(x, o.y || 0, z); g.rotation.y = ry; g.userData.size = { w, h, d }; g.userData.prop = name;
    (o.parent || F.group).add(g);
    let box = null; if (o.collide !== false && !o.parent) box = Kit.collide(F, x, z, w * (o.pad || 0.92), d * (o.pad || 0.92), ry, { aoK: 0.55 });
    const job = Furn.load(name).then(async (src) => { const c = src.clone(); c.scale.multiplyScalar(k); if (o.dye !== undefined) c.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.set(o.dye); } }); if (o.noShadow) c.traverse((m) => { m.castShadow = false; }); if (Game.F === F) await Game.greet(c); g.add(c); if (o.then) o.then(c, g); }).catch((e) => { console.warn("prop failed:", name, e); if (box) box.x1 = box.x2 = 1e6; });      // nothing there: don't bump into it
    (F.pending || (F.pending = [])).push(job); return g;
  },
};
