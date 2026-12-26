/* ============================================================
   SPARSH HQ v9 — assets.js
   One loader for every model (people.js, furnish.js). The first
   cast loads behind the splash; each floor's furniture loads
   when that floor is first needed.
   ============================================================ */
const Assets = {
  /* able to read meshopt-compressed files */
  gl() { if (!Assets._gl) { Assets._gl = new THREE.GLTFLoader(); Assets._gl.setMeshoptDecoder(THREE.MeshoptDecoder); try { THREE.MeshoptDecoder.useWorkers(2); } catch (e) { /* unpacked here, then */ } } return Assets._gl; },

  /* the line belongs to the square until the doors open: whatever another floor asks for (or the square can do without)
     waits here and is let go, in order, at open() */
  now: true, opened: false, _held: [],
  ask(go, urgent) { if (Assets.opened || urgent) go(); else Assets._held.push(go); },
  open() { Assets.opened = true; for (const go of Assets._held.splice(0)) go(); },

  /* phones and small machines: halve texture sizes before they reach the GPU (a quarter of the memory) */
  /* packed models keep positions and bone numbers as whole numbers. Windows graphics drivers can't read those as they are: each
     shader is quietly built a second time, at the first draw, with everything waiting. Plain numbers cost a little memory instead */
  plain(root) {
    root.traverse((o) => { if (!o.isMesh) return; const A = o.geometry.attributes; for (const k in A) { const a = A[k], from = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (from instanceof Float32Array || a.normalized || a.isInstancedBufferAttribute) continue;
      const n = a.itemSize, c = a.count, out = new Float32Array(n * c), step = a.isInterleavedBufferAttribute ? a.data.stride : n, off = a.isInterleavedBufferAttribute ? a.offset : 0; for (let i = 0; i < c; i++) for (let j = 0; j < n; j++) out[i * n + j] = from[i * step + off + j]; o.geometry.setAttribute(k, new THREE.BufferAttribute(out, n)); } });
  },
  slim(root) {
    if (!(UI.touch || (navigator.deviceMemory && navigator.deviceMemory <= 4))) return; const seen = Assets._slim || (Assets._slim = new Set());
    root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap"]) { const t = m[k], i = t && t.image; if (!i || seen.has(t.source.uuid) || i.width <= 512) continue; seen.add(t.source.uuid); const c = document.createElement("canvas"); c.width = i.width >> 1; c.height = i.height >> 1; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); t.source.data = c; t.needsUpdate = true; } });
  },

  /* wait for a floor's furniture; a slow connection doesn't hold the door for ever */
  async furnish(F, onStep, max = 25000) {
    const jobs = F.pending || []; for (const j of jobs) j.then(() => onStep && onStep()); await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, max))]);
  },
};
