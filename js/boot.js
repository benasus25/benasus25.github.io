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

window.THREE = Object.assign({}, T, {
  GLTFLoader, MeshoptDecoder, Reflector, RoomEnvironment, EffectComposer, RenderPass, ShaderPass,
  UnrealBloomPass, OutputPass, GTAOPass, SMAAPass, VignetteShader,
  RoundedBoxGeometry, SkeletonUtils,
});
