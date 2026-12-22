/* ============================================================
   SPARSH HQ v9 — assets.js
   One loader for every model (people.js, furnish.js). The first
   cast loads behind the splash; each floor's furniture loads
   when that floor is first needed.
   ============================================================ */
const Assets = {
  /* able to read meshopt-compressed files */
  gl() { if (!Assets._gl) { Assets._gl = new THREE.GLTFLoader(); Assets._gl.setMeshoptDecoder(THREE.MeshoptDecoder); } return Assets._gl; },

  /* phones and small machines: halve texture sizes before they reach the GPU (a quarter of the memory) */
  slim(root) {
    if (!(UI.touch || (navigator.deviceMemory && navigator.deviceMemory <= 4))) return; const seen = Assets._slim || (Assets._slim = new Set());
    root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap"]) { const t = m[k], i = t && t.image; if (!i || seen.has(t.source.uuid) || i.width <= 512) continue; seen.add(t.source.uuid); const c = document.createElement("canvas"); c.width = i.width >> 1; c.height = i.height >> 1; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); t.source.data = c; t.needsUpdate = true; } });
  },

  /* wait for a floor's furniture, reporting progress from `from` to 1; a slow connection doesn't hold the door for ever */
  async furnish(F, onProgress, from = 0.62, max = 25000) {
    const jobs = F.pending || []; let n = 0; for (const j of jobs) j.then(() => onProgress && onProgress(from + (1 - from) * (++n / jobs.length))); await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, max))]);
  },
  async loadAll(onProgress) {
    let done = 0; const total = (People.EAGER.length + 2) * 1.6; await People.loadEager(() => onProgress && onProgress(++done / total));
  },
};
