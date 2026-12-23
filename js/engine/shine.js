/* ============================================================
   SPARSH HQ v9 — shine.js
   · floors that reflect: the room is drawn once more, upside
     down, and polished or wet floors sample it — blurred by how
     rough they are, stronger at a glancing angle (Fresnel)
   · fire that burns: layered noise instead of cones
   · ceilings washed by hidden cove light
   ============================================================ */
const Shine = {
  U: { tRef: { value: null }, mRef: { value: new THREE.Matrix4() }, kRef: { value: 0 } }, on: false,

  init() {
    const m = new THREE.Reflector(new THREE.PlaneGeometry(400, 400), { textureWidth: 640, textureHeight: 360, multisample: 0, clipBias: 0.002 }); m.rotation.x = -Math.PI / 2; m.updateMatrixWorld(true);
    const t = m.getRenderTarget(); t.texture.generateMipmaps = true; t.texture.minFilter = THREE.LinearMipmapLinearFilter; Shine.mesh = m; Shine.U.tRef.value = t.texture; Shine.U.mRef.value = m.material.uniforms.textureMatrix.value;
  },
  /* call before the frame is drawn */
  render(cam) {
    const F = Game.F, want = Game.quality >= 2 && F && F.shiny && F.shiny.length && !Game.retro; Shine.U.kRef.value = want ? 1 : 0; if (!want) return;
    if (!Shine.mesh) Shine.init(); const t = Shine.mesh.getRenderTarget(), w = Math.round(Game.renderer.domElement.width * 0.5), h = Math.round(Game.renderer.domElement.height * 0.5); if (t.width !== w || t.height !== h) t.setSize(Math.max(2, w), Math.max(2, h));
    const hide = [...F.shiny, F.markers, Game.guide && Game.guide.halo].filter((o) => o && o.visible); for (const o of hide) o.visible = false; Shine.mesh.position.y = 0; Shine.mesh.updateMatrixWorld(true);
    Shine.U.kRef.value = 0; Shine.mesh.onBeforeRender(Game.renderer, Game.scene, cam || Game.camera); Shine.U.kRef.value = 1; for (const o of hide) o.visible = true;
  },
  /* give a floor material the reflection (keeps whatever it already does) */
  polish(m) {
    if (m.userData.polished) return m.userData.polished; const c = m.clone(), prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : ""; c.userData = Object.assign({}, m.userData);
    c.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r); Object.assign(sh.uniforms, Shine.U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 mRef; varying vec4 vRef;").replace("#include <project_vertex>", "#include <project_vertex>\nvRef = mRef * vec4((modelMatrix * vec4(transformed, 1.)).xz, 0., 1.).xzyw;");
      sh.vertexShader = sh.vertexShader.replace("vRef = mRef * vec4((modelMatrix * vec4(transformed, 1.)).xz, 0., 1.).xzyw;", "{ vec4 wp = modelMatrix * vec4(transformed, 1.); vRef = mRef * vec4(wp.x, -wp.z, 0., 1.); }");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tRef; uniform float kRef; varying vec4 vRef;")
        .replace("vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;", `
float gloss = (1. - smoothstep(.12, .62, roughnessFactor)) * kRef; vec3 refl = vec3(0.);
if (gloss > .001) { vec4 q = vRef; q.xy += (normal - nonPerturbedNormal).xy * .16 * q.w / (1. + length(vViewPosition) * .35); float fr = .045 + .955 * pow(1. - saturate(dot(nonPerturbedNormal, normalize(vViewPosition))), 5.); refl = min(textureProj(tRef, q, roughnessFactor * 7.5 + length(vViewPosition) * .05).rgb, vec3(6.)) * fr * gloss; reflectedLight.indirectSpecular *= 1. - gloss * .85; }
vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;`)
        .replace("#include <opaque_fragment>", "outgoingLight += refl;\n#include <opaque_fragment>");
    };
    c.customProgramCacheKey = () => key + "|polish"; m.userData.polished = c; return c;
  },

  FIRE: `varying vec2 vUv; uniform float t, seed; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
void main(){ vec2 u=vUv; float y=u.y; vec2 p=vec2((u.x-.5)*WIDE,y*2.2); float w=fb(vec2(p.x*2.2+seed,p.y*1.4-t*1.9)); p.x+=(w-.5)*.75*y; float body=fb(vec2(p.x*3.+seed*3.,p.y*2.-t*2.6)); float edge=1.-pow(abs(p.x)/(WIDE*.46),2.2); float fl=body*1.25+edge*.75-y*1.75-.12; fl=clamp(fl,0.,1.); float core=smoothstep(.12,.75,fl);
vec3 c=mix(vec3(1.,.13,.01),vec3(1.,.5,.08),smoothstep(.05,.4,fl)); c=mix(c,vec3(1.,.86,.5),smoothstep(.4,.85,fl)); float a=smoothstep(.03,.28,fl)*smoothstep(0.,.05,y); gl_FragColor=vec4(c*(1.+core*3.2)*a,a*.9); }`,
  fire(F, parent, x, y, z, w, hgt) {
    const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, seed: { value: Math.random() * 40 } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: Shine.FIRE.replace(/WIDE/g, Math.max(0.7, w / hgt * 1.4).toFixed(2)), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); for (const [r, s] of w > 0.4 ? [[0, 1], [0.5, 0.8], [-0.5, 0.8]] : [[0, 1], [Math.PI / 2, 1]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w * s, hgt), mat); m.position.y = hgt / 2; m.rotation.y = r; g.add(m); }
    F.dynamic.push({ update(dt, t) { mat.uniforms.t.value = t; } }); return g;
  },
};
{
  const kitFloor = Kit.floorPlane, kitCeil = Kit.ceiling, kitTorch = Kit.torch;
  Kit.floorPlane = (F, x, z, w, d, mat, y = 0) => { const shiny = (mat.userData.set && ["marbleB", "marbleG", "marbleW", "terrazzoS", "terrazzoM", "terrazzoL", "herring", "plank", "deck", "laminate"].includes(mat.userData.set)) || mat.userData.wetFloor, m = kitFloor.call(Kit, F, x, z, w, d, shiny ? Shine.polish(mat) : mat, y); if (shiny && m) (F.shiny || (F.shiny = [])).push(m); return m; };
  /* cove light: hidden strips behind a cornice, washing the ceiling from its edges */
  Kit.ceiling = (F, x, z, w, d, h, mat) => {
    const c = (mat && mat.color) || new THREE.Color(0xf2eee6), warm = F.cove === undefined ? 0xffcf9a : F.cove; if (!warm) return kitCeil.call(Kit, F, x, z, w, d, h, mat);
    const k = Math.max(w, d), t = Kit.canvasTex(Math.round(512 * w / k), Math.round(512 * d / k), (g, W, H) => { g.fillStyle = "#0c0c0c"; g.fillRect(0, 0, W, H); const e = 2.6 / k * 512, side = (x0, y0, x1, y1, rx, ry, rw, rh) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i <= 8; i++) { const u = i / 8, v = Math.pow(1 - u, 2.4); q.addColorStop(u, `rgba(255,255,255,${v})`); } g.fillStyle = q; g.fillRect(rx, ry, rw, rh); }; g.globalCompositeOperation = "lighter"; side(0, 0, e, 0, 0, 0, e, H); side(W, 0, W - e, 0, W - e, 0, e, H); side(0, 0, 0, e, 0, 0, W, e); side(0, H, 0, H - e, 0, H - e, W, e); });
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, emissive: new THREE.Color(warm), emissiveMap: t, emissiveIntensity: F.coveK || 0.85 }); const r = kitCeil.call(Kit, F, x, z, w, d, h, m), crown = Kit.M(c.clone().multiplyScalar(0.8).getHex(), { rough: 0.7 });
    for (const [bx, bz, bw, bd] of [[x, z - d / 2 + 0.2, w, 0.06], [x, z + d / 2 - 0.2, w, 0.06], [x - w / 2 + 0.2, z, 0.06, d], [x + w / 2 - 0.2, z, 0.06, d]]) Kit.B(F.group, bw, 0.13, bd, crown, bx, h - 0.17, bz, { cast: false, r: 0.004 }); return r;
  };
  Kit.torch = (F, x, z, ry, o = {}) => {
    const y = o.y || 2.2, g = Kit.grp(F, x + Math.sin(ry) * 0.02, z + Math.cos(ry) * 0.02, ry, y), iron = Kit.M(0x15130f, { rough: 0.55, metal: 0.7 });
    Kit.B(g, 0.09, 0.3, 0.025, iron, 0, -0.1, 0.012, { r: 0.006 }); Kit.C(g, 0.012, 0.012, 0.22, iron, 0, -0.12, 0.11, { rx: 1.2, seg: 8 }); Kit.L(g, [[0.018, -0.2], [0.03, -0.04], [0.085, 0.06], [0.09, 0.08], [0.07, 0.06], [0, 0.02]], iron, 0, 0, 0.2, { seg: 20 }); Shine.fire(F, g, 0, 0.04, 0.2, 0.24, 0.42);
    if (o.light !== false) { const a = Kit.light(F, x + Math.sin(ry) * 0.4, y + 0.3, z + Math.cos(ry) * 0.4, 0xff9440, 1.5, 7), k = a.intensity, s = x * 3 + z; F.dynamic.push({ update(dt, t) { a.intensity = k * (0.86 + Math.sin(t * 11 + s) * 0.06 + Math.sin(t * 23.7 + s * 2) * 0.05 + Math.sin(t * 5.1 + s) * 0.05); } }); } F.decor.push(g); return g;
  };
  Kit.fireplace = (F, x, z, ry, o = {}) => {
    const g = Kit.grp(F, x, z, ry), st = Look.pbr("marbleB", null, { rough: 0.16 }), soot = Look.pbr("brick", 0x1c1613), iron = Kit.M(0x0c0b0a, { rough: 0.5, metal: 0.7 }), B = (w, h, d, m, a, b, c) => { const q = new THREE.Mesh(Kit.worldBox(w, h, d, m.userData.tile), m); q.position.set(a, b, c); q.castShadow = q.receiveShadow = true; g.add(q); };
    for (const s of [-1, 1]) B(0.48, 1.3, 0.46, st, s * 0.98, 0.65, 0); B(2.44, 0.42, 0.46, st, 0, 1.31, 0); B(2.74, 0.08, 0.62, st, 0, 1.56, 0.04); B(2.6, 0.06, 0.9, st, 0, 0.03, 0.26); B(1.48, 1.1, 0.04, soot, 0, 0.6, -0.16); for (const s of [-1, 1]) B(0.04, 1.1, 0.36, soot, s * 0.73, 0.6, 0);
    const bark = Look.pbr("deck", 0x2a1c12), ember = Kit.G(0xff4a10, 2.2); for (const [lx, ly, lz, r, l] of [[0, 0.17, 0.02, 0.06, 0.95], [-0.08, 0.17, 0.16, 0.05, 0.85], [0.12, 0.28, 0.09, 0.05, 0.8]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, l, 10), bark); m.position.set(lx, ly, lz); m.rotation.set(0.1, lx * 2, Math.PI / 2 + lx); m.castShadow = true; g.add(m); } Kit.B(g, 0.9, 0.03, 0.28, ember, 0, 0.08, 0.08, { cast: false, r: 0.01 }); for (let i = -2; i <= 2; i++) Kit.B(g, 0.02, 0.09, 0.4, iron, i * 0.2, 0.1, 0.09, { r: 0.004 });
    Shine.fire(F, g, 0, 0.14, 0.07, 1.05, 0.82); const [lx, lz] = [x + Math.sin(ry) * 0.75, z + Math.cos(ry) * 0.75], a = Kit.light(F, lx, 0.75, lz, 0xff8a3c, 2.6, 8), k = a.intensity; F.dynamic.push({ update(dt, t) { a.intensity = k * (0.84 + Math.sin(t * 9) * 0.07 + Math.sin(t * 21.3) * 0.05 + Math.sin(t * 4.3) * 0.06); } });
    Kit.colLocal(F, g, 0, 0.05, 2.7, 0.7);
    const S = { x: x + Math.sin(ry) * 1.2, z: z + Math.cos(ry) * 1.2, ry: U.wrap(ry + Math.PI) }; Kit.hot(F, { x: S.x, z: S.z, y: 1.95, r: 1.6, label: o.label || "Warm your hands", act: "warm", rig: { x, z, spot: S }, fn: () => UI.say(o.line || "The fire crackles. Somewhere, a log rotates. (Log rotation: important.)") });
    return g;
  };
}
