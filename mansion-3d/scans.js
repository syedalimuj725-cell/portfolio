/* ==========================================================================
   Photo-scanned surfaces (Poly Haven, CC0) for floors, brick, wood, leather and cloth.
   Projected in real-world metres on three axes, so any shape works without UVs.
   Each scan is divided by its own average: the designer's colour stays, the scan adds
   the real grain. The scan fades in by replacing 1x1 stand-ins, no shader rebuild.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";

const DIR = "assets/tex/";
// size = metres per repeat, mean = average colour of the file, k = how much of its colour contrast to keep,
// base = surface colour (none: keep the material's own), rough = average roughness
const FLOORS = {
  oak:      { file: "wood_floor",          size: 1.9,  mean: 0x806042, k: 1.0,  bump: 1.4, base: 0xb98d60, rough: 0.46, rMean: 120 },
  parquet:  { file: "herringbone_parquet", size: 3.4,  mean: 0x93704d, k: 0.95, bump: 1.6, base: 0xb68b5f, rough: 0.42, rMean: 25 },
  concrete: { file: "concrete_floor_02",   size: 3.2,  mean: 0x786e5b, k: 0.28, bump: 0.7, base: 0x92908a, rough: 0.55, rMean: 132 },
  brick:    { file: "brick_floor_003",     size: 2.0,  mean: 0x5e4f43, k: 0.9,  bump: 1.0, base: 0xab7c62, rough: 0.80, rMean: 205 },
  grass:    { file: "leafy_grass",         size: 2.6,  mean: 0x978359, k: 0.75, bump: 0.7, base: 0x66703f, rough: 0.92, rMean: 175 },
};
const SOLIDS = {
  housebrick: { file: "brick_4",       size: 1.05,  mean: 0x966f50, k: 0.8,  bump: 1.0, base: 0x86493a, rough: 0.84, rMean: 198 },
  oak:        { file: "walnut_veneer", size: 1.3,   mean: 0x8a6951, k: 1.0,  bump: 1.2, rough: 0.42, rMean: 147, along: true },
  walnut:     { file: "walnut_veneer", size: 1.3,   mean: 0x8a6951, k: 1.25, bump: 1.2, rough: 0.36, rMean: 147, along: true },
  leather:    { file: "brown_leather", size: 0.4,   mean: 0x512d10, k: 0.8,  bump: 1.0, rough: 0.48, rMean: 169 },
  velvet:     { file: "velour_velvet", size: 0.285, mean: 0xae2d47, k: 0.6,  bump: 1.6, rough: 0.85, rMean: 185 },
  linen:      { file: "wool_boucle",   size: 0.35,  noColor: true,  k: 0,    bump: 1.0, rough: 0.88, rMean: 168 },
};
SOLIDS.teak = SOLIDS.doorwood = SOLIDS.walnut;

export function scanFor(m, meshName) {
  const name = m.isMeshStandardMaterial && m.map && m.map.name;
  if (!name || m.transparent || m.userData.sss || m.userData.noRealism) return null;
  return (meshName === "walkable-floor" ? FLOORS : SOLIDS)[name] || null;
}

const loaded = new Map();
function maps(file, high, noColor) {
  const key = `${file}:${high}`;
  if (loaded.has(key)) return loaded.get(key);
  const dot = (r, g, b) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  };
  const u = { c: { value: null }, n: { value: dot(128, 128, 255) }, r: { value: null }, on: { value: 0 } };
  u.c.value = u.r.value = u.n.value;
  loaded.set(key, u);
  const wanted = (noColor ? [] : ["c"]).concat(high ? ["n", "r"] : []);
  const loader = new THREE.TextureLoader();
  const get = (s) => loader.loadAsync(`${DIR}${file}-${s}.webp`);
  const retry = (s) => new Promise((r) => setTimeout(r, 800)).then(() => get(s)); // one dropped connection must not leave a bare floor
  Promise.all(wanted.map((s) => get(s).catch(() => retry(s)))).then((texs) => {
    texs.forEach((t, i) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = wanted[i] === "c" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = high ? 8 : 4;
      u[wanted[i]].value = t;
    });
    u.on.value = 1;
  }).catch(() => { loaded.delete(key); });                                  // offline: the plain colour stays, next room tries again
  return u;
}

export function disposeScans() {
  for (const u of loaded.values()) for (const k of ["c", "n", "r"]) u[k].value.dispose();
  loaded.clear();
}

// Average colour of the drawn texture the scan replaces, so tinted materials keep their look
function canvasMean(tex) {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(tex.image, 0, 0, 16, 16);
  const d = x.getImageData(0, 0, 16, 16).data;
  const s = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j] / 65280;
  return new THREE.Color().setRGB(s[0], s[1], s[2], THREE.SRGBColorSpace);
}

export function patchScan(m, scan, noise, high, flat) {
  if (m.userData.realism) return;
  m.userData.realism = true;
  const u = maps(scan.file, high, scan.noColor);
  if (scan.base !== undefined) m.color.setHex(scan.base);
  else m.color.multiply(canvasMean(m.map));
  m.map = m.normalMap = m.roughnessMap = m.clearcoatMap = null;
  m.roughness = scan.rough;
  if (m.clearcoat > 0.4) m.clearcoat = 0.4;

  const mean = new THREE.Color(scan.mean === undefined ? 0xffffff : scan.mean);
  const uniforms = {
    tScC: u.c, tScN: u.n, tScR: u.r, uScOn: u.on, tRz: { value: noise },
    uScMean: { value: new THREE.Vector3(1 / mean.r, 1 / mean.g, 1 / mean.b) },
    uSc: { value: new THREE.Vector4(1 / scan.size, scan.k, scan.bump, scan.rMean / 255) },
  };
  const axes = (tex, out) => flat
    ? `vec4 ${out}y = texture2D(${tex}, scUv.xz);`
    : `vec4 ${out}x = texture2D(${tex}, scUv.zy), ${out}y = texture2D(${tex}, ${scan.along ? "scUv.zx" : "scUv.xz"}), ${out}z = texture2D(${tex}, scUv.xy);`;
  const mix3 = (out) => flat ? `${out}y` : `(${out}x * scW.x + ${out}y * scW.y + ${out}z * scW.z)`;
  const top = scan.along && !flat ? "vec3(ny.y - 0.5, 0.0, ny.x - 0.5)" : "vec3(ny.x - 0.5, 0.0, ny.y - 0.5)";
  const prev = m.onBeforeCompile;
  const prevKey = Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey") ? m.customProgramCacheKey() : "";
  m.customProgramCacheKey = () => `${prevKey}|sc${high ? "h" : "l"}${flat ? "f" : ""}${scan.along ? "a" : ""}${scan.noColor ? "n" : ""}`;
  m.onBeforeCompile = function (shader, renderer) {
    if (prev) prev.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vScP;\nvarying vec3 vScN;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        {
          vec4 scP = vec4(position, 1.0);
          vec3 scN = normal;
          #ifdef USE_INSTANCING
            scP = instanceMatrix * scP;
            scN = mat3(instanceMatrix) * scN;
          #endif
          ${flat
            ? "vScP = (modelMatrix * scP).xyz; vScN = vec3(0.0, 1.0, 0.0);"
            : "vScP = scP.xyz * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vScN = scN;"}
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vScP; varying vec3 vScN;
        uniform sampler2D tScC, tScN, tScR, tRz;
        uniform float uScOn; uniform vec3 uScMean; uniform vec4 uSc;
        ${high ? "uniform mat3 normalMatrix;" : ""}
        vec3 scUv; vec3 scW; float scMacro;`)
      .replace("#include <map_fragment>", `
        scUv = vScP * uSc.x;
        scW = pow(abs(normalize(vScN)), vec3(6.0));
        scW /= max(scW.x + scW.y + scW.z, 1e-4);
        scMacro = ${high ? `texture2D(tRz, vScP.xz * 0.21 + vScP.y * 0.17).b - 0.5` : "0.0"};
        ${scan.noColor ? "" : `{
          ${axes("tScC", "c")}
          vec3 scC = ${mix3("c")}.rgb * uScMean;
          diffuseColor.rgb *= max(mix(vec3(1.0), scC, uSc.y * uScOn), 0.0);
        }`}
        diffuseColor.rgb *= 1.0 + scMacro * 0.22;
        #include <map_fragment>`);
    if (!high) return;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        {
          ${axes("tScR", "r")}
          roughnessFactor = clamp(roughnessFactor + (${mix3("r")}.r - uSc.w) * uScOn + scMacro * 0.18, 0.06, 1.0);
        }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          ${axes("tScN", "n")}
          vec3 scG = ${flat ? top : `vec3(0.0, nx.y - 0.5, nx.x - 0.5) * scW.x + ${top} * scW.y + vec3(nz.xy - 0.5, 0.0) * scW.z`};
          normal = normalize(normal + ${flat ? "mat3(viewMatrix)" : "normalMatrix"} * scG * 2.0 * uSc.z * faceDirection);
        }`);
  };
  m.needsUpdate = true;
}
