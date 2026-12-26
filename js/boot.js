/* ============================================================
   SPARSH HQ v3 — boot.js (ES module)
   Loads modern Three.js + its official addons and exposes them
   on window.THREE for the classic scripts that follow.
   ============================================================ */
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { VignetteShader } from "three/addons/shaders/VignetteShader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

/* Calm highlights, for every material at once.
   1. Relief too fine for the pixel (wet stone, marble, brushed metal at a distance) becomes roughness instead of glitter.
   2. Nothing gets brighter than a lamp: highlights roll off, so edges stay smooth and every glow blooms alike. */
const C = T.ShaderChunk, swap = (k, a, b) => { if (!C[k].includes(a)) console.warn("shader patch missed:", k); C[k] = C[k].replace(a, b); };
swap("lights_physical_fragment", "vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );",
  "vec3 dxy = max( max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) ), 0.65 * max( abs( dFdx( normal ) ), abs( dFdy( normal ) ) ) );");
swap("opaque_fragment", "gl_FragColor = vec4( outgoingLight, diffuseColor.a );",
  "float hiL = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) );\nif ( hiL > 1.1 ) outgoingLight *= ( 1.1 + ( hiL - 1.1 ) / ( 1.0 + ( hiL - 1.1 ) / 1.5 ) ) / hiL;\ngl_FragColor = vec4( outgoingLight, diffuseColor.a );");

/* 3. A lamp that doesn't reach a pixel costs that pixel nothing. Every surface is written for every lamp in the pool, and most are out of range. */
swap("lights_fragment_begin", "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );",
  "if ( directLight.visible ) { RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }");

/* 4. The lamps as a loop, not written out one after another: a third less for the browser to build, same light. (None of them casts a
   shadow here; if one ever should, this has to go.) And the light from all round is one look-up, which three does twice */
{ const k = "lights_fragment_begin", s = C[k], a = s.indexOf("#pragma unroll_loop_start"), b = s.indexOf("#pragma unroll_loop_end", a); let q = s.slice(a, b).replace("#pragma unroll_loop_start", "").replace(/#if defined\( USE_SHADOWMAP \)[\s\S]*?#endif/, "");
  if (q.includes("NUM_POINT_LIGHTS") && !q.includes("#")) C[k] = s.slice(0, a) + q + s.slice(b + "#pragma unroll_loop_end".length); else console.warn("shader patch missed: lamps"); }
swap("envmap_physical_pars_fragment", "textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 )", "vec4( bilinearCubeUV( envMap, envMapRotation * worldNormal, cubeUV_m0 ), 1.0 )");

window.THREE = Object.assign({}, T, {
  GLTFLoader, MeshoptDecoder, Reflector, RoomEnvironment, EffectComposer, RenderPass, ShaderPass,
  UnrealBloomPass, OutputPass, GTAOPass, SMAAPass, VignetteShader,
  RoundedBoxGeometry, SkeletonUtils,
});
