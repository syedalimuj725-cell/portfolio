/* ==========================================================================
   Layered MeshPhysicalMaterial Factory
   Every layer's mask comes from the EXACT SAME procedural noise (maskMap)
   as its normalMap and roughnessMap:
   - Oak / Parquet floor: base wood + clearcoat varnish + worn-through matte
     patches + subtle dust in room corners
   - Brass: anisotropic metal + darker tarnish layer + polished touch spots
   - Linen & Velvet: fabric sheen catching warm grazing light
   - Leather: pebble grain + clearcoat + darker creases & worn highlights
   - Plaster: calm Venetian trowel (normalScale ~0.20) + subtle floor grime
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";

function patchWorldPosVertex(shader) {
  if (!shader.vertexShader.includes("#include <common>") || !shader.vertexShader.includes("#include <project_vertex>")) {
    return;
  }
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vM3dWorldPos;")
    .replace(
      "#include <project_vertex>",
      "vM3dWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>"
    );
}

// 1) Layered Oak / Parquet Floor: base wood + clearcoat varnish + worn patches + corner dust
export function createLayeredWoodFloor(texLib, name, repX, repY, roomW, roomD, highTier, useVertexColors = true) {
  const t = texLib.get(name, repX, repY);
  const mat = new THREE.MeshPhysicalMaterial({
    map: t.map,
    normalMap: t.normalMap,
    normalScale: new THREE.Vector2(0.34, 0.34),
    roughnessMap: t.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: highTier ? 0.68 : 0.25,
    clearcoatRoughness: 0.22,
    clearcoatMap: t.maskMap, // green/red channels modulate intact varnish vs worn-through patches
    vertexColors: Boolean(useVertexColors),
  });

  if (highTier) {
    mat.customProgramCacheKey = () => "m3d-layered-wood-floor-v1";
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uLayerMask = { value: t.maskMap };
      shader.uniforms.uRoomHalf = { value: new THREE.Vector2(roomW * 0.5, roomD * 0.5) };
      patchWorldPosVertex(shader);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vM3dWorldPos;\nuniform sampler2D uLayerMask;\nuniform vec2 uRoomHalf;"
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
           #ifdef USE_MAP
             vec3 m3dMask = texture2D(uLayerMask, vMapUv).rgb;
             float m3dWorn = m3dMask.g;
             // Worn-through traffic patches warm slightly & lose deep lacquer saturation
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.02, 0.96), m3dWorn * 0.34);
             // Subtle dust accumulation near room corners driven by the same noise field
             vec2 edgeP = abs(vM3dWorldPos.xz) / max(uRoomHalf, vec2(0.5));
             float cornerMask = smoothstep(0.62, 1.0, edgeP.x) * smoothstep(0.62, 1.0, edgeP.y);
             float wallEdge = smoothstep(0.84, 1.0, max(edgeP.x, edgeP.y)) * 0.45;
             float dust = clamp((cornerMask + wallEdge) * (0.45 + 0.55 * m3dMask.g), 0.0, 0.55);
             diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.39, 0.35), dust * 0.36);
           #endif`
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
           #ifdef USE_MAP
             vec2 m3dEdgeR = abs(vM3dWorldPos.xz) / max(uRoomHalf, vec2(0.5));
             float m3dDustR = clamp(smoothstep(0.70, 1.0, max(m3dEdgeR.x, m3dEdgeR.y)), 0.0, 1.0);
             roughnessFactor = clamp(roughnessFactor + m3dDustR * 0.24, 0.12, 0.98);
           #endif`
        );
    };
  }
  return mat;
}

// 2) Layered Plaster Wall: calm Venetian trowel (normalScale ~0.20) + subtle floor-level grime
export function createLayeredPlaster(texLib, repX, repY, tintHex, highTier, useVertexColors = true) {
  const t = texLib.get("plaster", repX, repY);
  const mat = new THREE.MeshPhysicalMaterial({
    map: t.map,
    normalMap: t.normalMap,
    normalScale: new THREE.Vector2(0.20, 0.20),
    roughnessMap: t.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    color: tintHex !== undefined ? tintHex : 0xffffff,
    vertexColors: Boolean(useVertexColors),
  });

  if (highTier) {
    mat.customProgramCacheKey = () => "m3d-layered-plaster-v1";
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uLayerMask = { value: t.maskMap };
      patchWorldPosVertex(shader);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vM3dWorldPos;\nuniform sampler2D uLayerMask;"
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
           #ifdef USE_MAP
             vec3 m3dPm = texture2D(uLayerMask, vMapUv).rgb;
             // Subtle grime / warm patina near the floor baseboard using plaster noise
             float floorGrime = smoothstep(0.78, 0.08, vM3dWorldPos.y) * (0.45 + 0.55 * m3dPm.r);
             diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.81, 0.77), floorGrime * 0.58);
           #endif`
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
           #ifdef USE_MAP
             float floorGrimeR = smoothstep(0.78, 0.08, vM3dWorldPos.y);
             roughnessFactor = clamp(roughnessFactor + floorGrimeR * 0.08, 0.65, 0.98);
           #endif`
        );
    };
  }
  return mat;
}

// 3) Layered Brass: anisotropic metal + darker tarnish layer + polished touch spots
export function createLayeredBrass(texLib, repX = 1, repY = 1, highTier = true, tintHex = 0xffffff) {
  const t = texLib.get("brass", repX, repY);
  const mat = new THREE.MeshPhysicalMaterial({
    map: t.map,
    normalMap: t.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: t.roughnessMap,
    roughness: 0.95,
    metalness: 0.90,
    color: tintHex,
    anisotropy: highTier ? 0.72 : 0.0,
    anisotropyRotation: 0.35,
  });

  if (highTier) {
    mat.customProgramCacheKey = () => "m3d-layered-brass-v1";
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uLayerMask = { value: t.maskMap };
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D uLayerMask;")
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
           #ifdef USE_MAP
             vec3 m3dBm = texture2D(uLayerMask, vMapUv).rgb;
             float polishSpot = m3dBm.r;
             float tarnishMask = m3dBm.g;
             // Darker oxidized bronze tarnish in crevices vs warm specular-bright touch spots
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.56, 0.50, 0.40), tarnishMask * 0.65);
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.12, 1.04), polishSpot * 0.48);
           #endif`
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
           #ifdef USE_MAP
             vec3 m3dBr = texture2D(uLayerMask, vMapUv).rgb;
             roughnessFactor = clamp(roughnessFactor + m3dBr.g * 0.24 - m3dBr.r * 0.18, 0.10, 0.85);
           #endif`
        );
    };
  }
  return mat;
}

// 4) Layered Linen & Velvet: MeshPhysicalMaterial with soft directional sheen
export function createLayeredFabric(texLib, kind = "linen", repX = 3, repY = 3, highTier = true, tintHex = 0xeee6d9) {
  const isVelvet = kind === "velvet";
  const t = texLib.get(isVelvet ? "velvet" : "linen", repX, repY);
  return new THREE.MeshPhysicalMaterial({
    map: t.map,
    normalMap: t.normalMap,
    normalScale: new THREE.Vector2(isVelvet ? 0.35 : 0.45, isVelvet ? 0.35 : 0.45),
    roughnessMap: t.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    color: tintHex,
    sheen: highTier ? (isVelvet ? 1.0 : 0.78) : 0.35,
    sheenRoughness: isVelvet ? 0.42 : 0.68,
    sheenColor: new THREE.Color(isVelvet ? 0x9ab3a2 : 0xfaf2e4),
  });
}

// 5) Layered Leather: base pebble grain + clearcoat + darker creases & worn highlights
export function createLayeredLeather(texLib, repX = 2, repY = 2, highTier = true, tintHex = 0xffffff) {
  const t = texLib.get("leather", repX, repY);
  const mat = new THREE.MeshPhysicalMaterial({
    map: t.map,
    normalMap: t.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: t.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    color: tintHex,
    clearcoat: highTier ? 0.48 : 0.18,
    clearcoatRoughness: 0.36,
  });

  if (highTier) {
    mat.customProgramCacheKey = () => "m3d-layered-leather-v1";
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uLayerMask = { value: t.maskMap };
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D uLayerMask;")
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
           #ifdef USE_MAP
             vec3 m3dLm = texture2D(uLayerMask, vMapUv).rgb;
             float crease = m3dLm.r;
             float wornHi = m3dLm.g;
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.62, crease * 0.58);
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.14, 1.08, 1.02), wornHi * 0.32);
           #endif`
        );
    };
  }
  return mat;
}

// 6) General architectural PBR (stone, concrete, brick, teak, walnut, steel) with calm normals
export function createArchitecturalPBR(texLib, name, repX, repY, extra = {}) {
  const t = texLib.get(name, repX, repY);
  const defaultNrm = (name === "concrete" || name === "teak" || name === "walnut" || name === "steel") ? 0.42 : 0.68;
  const ns = extra.normalScale !== undefined ? extra.normalScale : defaultNrm;

  return new THREE.MeshPhysicalMaterial({
    map: t.map,
    normalMap: t.normalMap,
    normalScale: new THREE.Vector2(ns, ns),
    roughnessMap: t.roughnessMap,
    roughness: extra.roughness !== undefined ? extra.roughness : 1.0,
    metalness: extra.metalness !== undefined ? extra.metalness : (name === "steel" ? 0.72 : 0.03),
    color: extra.color !== undefined ? extra.color : 0xffffff,
    clearcoat: extra.clearcoat !== undefined ? extra.clearcoat : ((name === "teak" || name === "walnut") ? 0.32 : 0.0),
    clearcoatRoughness: 0.34,
    vertexColors: Boolean(extra.vertexColors),
    side: extra.side || THREE.FrontSide,
  });
}

// 7) Procedural Garage Showroom PMREM Environment (car paint, glass & rims ONLY; zero external HDRI)
export function createCarEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x636c77);

  const geos = [];
  const mats = [];

  // Balanced garage studio environment: shoulders & bonnet show a crisp dark-grey metallic sheen
  // while lower doors stay rich dark graphite (never black, never silver washout)
  const domeGeo = new THREE.SphereGeometry(14, 24, 14);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        vec3 floorCol = vec3(0.24, 0.26, 0.28);
        vec3 wallCol  = vec3(0.50, 0.53, 0.57);
        vec3 ceilCol  = vec3(0.66, 0.70, 0.75);
        vec3 col = mix(floorCol, wallCol, smoothstep(-0.24, 0.08, vDir.y));
        col = mix(col, ceilCol, smoothstep(0.10, 0.72, vDir.y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
  geos.push(domeGeo);
  mats.push(domeMat);

  function addPanel(w, h, colorHex, px, py, pz, rx, ry) {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(px, py, pz);
    mesh.rotation.set(rx, ry, 0);
    envScene.add(mesh);
    geos.push(g);
    mats.push(m);
  }

  // Crisp overhead shop light strips giving clean graphite shoulder highlights
  addPanel(0.95, 9.5, 0xeef3f8, -2.5, 5.5, 0, Math.PI / 2, 0);
  addPanel(0.95, 9.5, 0xeef3f8,  2.5, 5.5, 0, Math.PI / 2, 0);
  // Balanced garage wall & window bounce cards
  addPanel(9.0, 3.6, 0xa8bfd4,  7.4, 1.4, 0, 0, -Math.PI / 2);
  addPanel(9.0, 3.6, 0xa6a29a, -7.4, 1.4, 0, 0,  Math.PI / 2);
  addPanel(9.0, 3.8, 0xd0e2f2,  0, 1.5,  7.4, 0, Math.PI);
  addPanel(9.0, 3.6, 0x989690,  0, 1.4, -7.4, 0, 0);

  const rt = pmrem.fromScene(envScene, 0.04);
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  pmrem.dispose();

  return {
    texture: rt.texture,
    dispose() {
      rt.dispose();
    },
  };
}
