/* ==========================================================================
   Realism layer, applied to a finished room by engine.js:
   1. Image-based light: the room is captured into an HDR cube and becomes its own environment map
   2. Sun that only enters through the windows, soft contact shadows (shell built from the window rects)
   3. Surface detail from one tileable noise texture, triplanar, so flat-coloured parts get
      micro normals, roughness variation, wear and dust without UVs or visible tiling
   4. Translucency (thin-surface light) for shades, wax, curtains and leaves
   Photos, screens, plaques and the car paint are never touched.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { scanFor, patchScan, disposeScans } from "./scans.js";

export const EXPOSURE = 1.15;                                               // the photo correction below relies on it

// ---- Soft shadows: 20 (phone 6) dithered taps instead of 5 --------------------------
const shadowChunk = THREE.ShaderChunk.shadowmap_pars_fragment;
export function patchSoftShadows(taps) {
  THREE.ShaderChunk.shadowmap_pars_fragment = shadowChunk.replace(
    /shadow = \(\s*texture\( shadowMap, vec3\([\s\S]*?\) \* 0\.2;/,
    `shadow = 0.0;
     for (int i = 0; i < ${taps}; i++) shadow += texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, ${taps}, phi) * radius, shadowCoord.z));
     shadow /= float(${taps});`
  );
}

// ---- Tileable noise: RG = fine normal, B = mid-scale fbm, A = scratches ----
function makeNoiseTexture(size) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const layer = (n) => {
    const g = Float32Array.from({ length: n * n }, rnd);
    return (x, y) => {
      const fx = (x / size) * n, fy = (y / size) * n;
      const x0 = Math.floor(fx) % n, y0 = Math.floor(fy) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      let u = fx - Math.floor(fx), v = fy - Math.floor(fy);
      u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = g[y0 * n + x0], b = g[y0 * n + x1], c = g[y1 * n + x0], d = g[y1 * n + x1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
  };
  const mid = [layer(4), layer(8), layer(16), layer(32)];
  const fine = [layer(32), layer(64), layer(128)];
  const H = new Float32Array(size * size), B = new Float32Array(size * size), A = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    H[i] = fine[0](x, y) * 0.45 + fine[1](x, y) * 0.35 + fine[2](x, y) * 0.2;
    B[i] = mid[0](x, y) * 0.45 + mid[1](x, y) * 0.28 + mid[2](x, y) * 0.17 + mid[3](x, y) * 0.1;
  }
  for (let s = 0; s < 70; s++) {
    let x = rnd() * size, y = rnd() * size;
    const a = rnd() * Math.PI * 2, len = 12 + rnd() * size * 0.3, str = 0.25 + rnd() * 0.75;
    for (let k = 0; k < len; k++, x += Math.cos(a), y += Math.sin(a)) {
      const i = ((Math.floor(y) % size + size) % size) * size + ((Math.floor(x) % size + size) % size);
      A[i] = Math.max(A[i], str * Math.sin((k / len) * Math.PI));
    }
  }
  const px = new Uint8Array(size * size * 4);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const q = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    px[i * 4] = q(0.5 + (at(x - 1, y) - at(x + 1, y)) * 1.6);
    px[i * 4 + 1] = q(0.5 + (at(x, y - 1) - at(x, y + 1)) * 1.6);
    px[i * 4 + 2] = q(B[i]);
    px[i * 4 + 3] = q(A[i]);
  }
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// scale = repeats per metre, bump = micro normal, vary = colour and roughness variation, wear = scratches and dust
const SURFACES = {
  fabric: { scale: 5.5, bump: 0.55, vary: 0.16, wear: 0.10 },
  metal:  { scale: 2.2, bump: 0.03, vary: 0.22, wear: 0.30 },
  gloss:  { scale: 2.0, bump: 0.035, vary: 0.12, wear: 0.16 },
  matte:  { scale: 3.2, bump: 0.22, vary: 0.16, wear: 0.14 },
  mapped: { scale: 1.6, bump: 0.0, vary: 0.13, wear: 0.05 }, // already has its own normal map: only break up the tiling
};

function classify(m) {
  if (m.normalMap) return "mapped";
  if (m.sheen > 0) return "fabric";
  if (m.metalness > 0.5) return "metal";
  return m.roughness < 0.45 || m.clearcoat > 0.2 ? "gloss" : "matte";
}

// The film look (ACES) would tint and grey the photos, so they are pushed through its inverse first:
// on screen a lit print has the colours of the file, only dimmed by the light in the room
function patchPhoto(m) {
  if (m.userData.realism) return;
  m.userData.realism = true;
  m.customProgramCacheKey = () => "rz-photo";
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        const mat3 RZ_IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 RZ_OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        vec3 rzInvAces(vec3 c) {
          vec3 y = clamp(inverse(RZ_OUT) * c, 0.0, 0.985);
          vec3 A = 1.0 - 0.983729 * y, B = 0.0245786 - 0.4329510 * y, C = -0.000090537 - 0.238081 * y;
          return max(inverse(RZ_IN) * ((-B + sqrt(B * B - 4.0 * A * C)) / (2.0 * A)), 0.0) * 0.6 / ${EXPOSURE.toFixed(2)};
        }`)
      .replace("#include <opaque_fragment>", `
        #ifdef USE_MAP
          {
            vec3 rzD = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
            float rzK = dot(rzD, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 0.004);
            outgoingLight = rzInvAces(diffuseColor.rgb * clamp(rzK * 1.7, 0.3, 0.97)) + (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * 0.35;
          }
        #endif
        #include <opaque_fragment>`);
  };
  m.needsUpdate = true;
}

function patchMaterial(m, noise, highTier) {
  if (!m.isMeshStandardMaterial || m.userData.realism || m.userData.photo || m.userData.noRealism) return;
  if (m.envMap || (m.map && !m.normalMap)) return;                         // car parts; photos, plaques and screens
  if ((m.transparent && m.opacity < 0.9) || m.transmission > 0) return;
  const sss = m.userData.sss || null;
  if (!highTier && !sss) return;
  m.userData.realism = true;
  const s = SURFACES[classify(m)];
  const uniforms = {
    tRz: { value: noise },
    uRz: { value: new THREE.Vector4(s.scale, s.bump, s.vary, s.wear) },
    uSss: { value: sss ? new THREE.Color(sss.color).multiplyScalar(sss.strength) : new THREE.Color(0) },
  };
  const prev = m.onBeforeCompile;
  const prevKey = Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey") ? m.customProgramCacheKey() : "";
  m.customProgramCacheKey = () => `${prevKey}|rz1${sss ? "s" : ""}${highTier ? "h" : "l"}`;
  m.onBeforeCompile = function (shader, renderer) {
    if (prev) prev.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    if (highTier) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRzP;\nvarying vec3 vRzN;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          {
            // Object space scaled to metres, so sliding doors keep their grain
            vec4 rzP = vec4(position, 1.0);
            vec3 rzN = normal;
            #ifdef USE_INSTANCING
              rzP = instanceMatrix * rzP;
              rzN = mat3(instanceMatrix) * rzN;
            #endif
            vRzP = rzP.xyz * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
            vRzN = rzN;
          }`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec3 vRzP;
          varying vec3 vRzN;
          uniform sampler2D tRz;
          uniform vec4 uRz;
          uniform mat3 normalMatrix;
          vec4 rzA; vec4 rzB; vec3 rzGrad;`)
        .replace("#include <map_fragment>", `#include <map_fragment>
          {
            vec3 rzNn = normalize(vRzN);
            vec3 rzW = pow(abs(rzNn), vec3(5.0));
            rzW /= max(rzW.x + rzW.y + rzW.z, 1e-4);
            vec3 q = vRzP * uRz.x;
            vec4 sx = texture2D(tRz, q.zy), sy = texture2D(tRz, q.xz), sz = texture2D(tRz, q.xy);
            rzA = sx * rzW.x + sy * rzW.y + sz * rzW.z;
            rzGrad = vec3(0.0, sx.g - 0.5, sx.r - 0.5) * rzW.x + vec3(sy.r - 0.5, 0.0, sy.g - 0.5) * rzW.y + vec3(sz.rg - 0.5, 0.0) * rzW.z;
            q = vRzP * uRz.x * 0.137 + 0.37;                                // macro, never lines up with the micro scale
            rzB = texture2D(tRz, q.zy) * rzW.x + texture2D(tRz, q.xz) * rzW.y + texture2D(tRz, q.xy) * rzW.z;
            float rzDust = smoothstep(0.75, 1.0, rzNn.y) * smoothstep(0.42, 0.66, rzB.b);
            diffuseColor.rgb *= 1.0 + (rzB.b - 0.5) * uRz.z * 1.5 + (rzA.b - 0.5) * uRz.z * 0.5;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.59, 0.54), rzDust * uRz.w * 0.22);
          }`)
        .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + (rzB.b - 0.5) * uRz.z * 1.3 + (rzA.b - 0.5) * uRz.z * 0.6 + rzA.a * uRz.w * 0.5, 0.05, 1.0);`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          if (uRz.y > 0.0) normal = normalize(normal + normalMatrix * rzGrad * uRz.y * faceDirection);`);
    }
    if (sss) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uSss;")
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
          {
            // Light arriving on the far side shows through the thin surface
            vec3 rzT = vec3(0.0);
            #if NUM_DIR_LIGHTS > 0
              #pragma unroll_loop_start
              for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
                rzT += directionalLights[i].color * saturate(dot(-normal, directionalLights[i].direction) * 0.8 + 0.2) * 0.3;
              }
              #pragma unroll_loop_end
            #endif
            #if NUM_POINT_LIGHTS > 0
              vec3 rzL;
              #pragma unroll_loop_start
              for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
                rzL = pointLights[i].position + vViewPosition;
                rzT += pointLights[i].color * getDistanceAttenuation(length(rzL), pointLights[i].distance, pointLights[i].decay) * saturate(dot(-normal, normalize(rzL)) * 0.7 + 0.3) * 0.3;
              }
              #pragma unroll_loop_end
            #endif
            reflectedLight.directDiffuse += rzT * uSss * diffuseColor.rgb;
          }`);
    }
  };
  m.needsUpdate = true;
}

// ---- Shadow shell: walls and ceiling with real window openings -------------
function buildShell(group, spec) {
  const { w, d, h } = spec;
  const panes = { n: [], s: [], e: [], w: [] };
  const box = new THREE.Box3();
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.userData.isWindowGlass) return;
    box.setFromObject(o);
    const c = box.getCenter(new THREE.Vector3());
    const near = { n: Math.abs(c.z + d / 2), s: Math.abs(c.z - d / 2), w: Math.abs(c.x + w / 2), e: Math.abs(c.x - w / 2) };
    const side = Object.keys(near).sort((a, b) => near[a] - near[b])[0];
    const along = side === "n" || side === "s" ? "x" : "z";
    panes[side].push({ a: box.min[along], b: box.max[along], y0: box.min.y, y1: box.max.y });
  });
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  const shell = new THREE.Group();
  shell.name = "shadow-shell";
  const T = 0.12;
  const add = (side, a, b, y0, y1) => {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    const ns = side === "n" || side === "s";
    const m = new THREE.Mesh(new THREE.BoxGeometry(ns ? b - a : T, y1 - y0, ns ? T : b - a), mat);
    const off = ((ns ? d : w) / 2 + T / 2 + 0.02) * (side === "n" || side === "w" ? -1 : 1);
    m.position.set(ns ? (a + b) / 2 : off, (y0 + y1) / 2, ns ? off : (a + b) / 2);
    m.castShadow = true;
    m.userData.noAO = true;
    shell.add(m);
  };
  for (const side of ["n", "s", "e", "w"]) {
    const half = (side === "n" || side === "s" ? w : d) / 2 + T;
    let x = -half;
    for (const p of panes[side].sort((p, q) => p.a - q.a)) {
      add(side, x, p.a, 0, h);
      add(side, p.a, p.b, 0, p.y0);
      add(side, p.a, p.b, p.y1, h);
      x = p.b;
    }
    add(side, x, half, 0, h);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1, T, d + 1), mat);
  roof.position.y = h + T / 2 + 0.02;
  roof.castShadow = true;
  roof.userData.noAO = true;
  shell.add(roof);
  const area = (s) => panes[s].reduce((t, p) => t + (p.b - p.a) * (p.y1 - p.y0), 0);
  const side = ["s", "w", "e", "n"].sort((a, b) => area(b) - area(a))[0];
  return { shell, mat, side: area(side) > 0 ? side : null };
}

export class RoomRealism {
  constructor(renderer, scene, highTier) {
    patchSoftShadows(highTier ? 20 : 6);
    this.renderer = renderer;
    this.scene = scene;
    this.highTier = highTier;
    this.noise = highTier ? makeNoiseTexture(256) : new THREE.DataTexture(new Uint8Array(4), 1, 1);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.cubeRT = new THREE.WebGLCubeRenderTarget(highTier ? 128 : 64, { type: THREE.HalfFloatType });
    this.cubeCam = new THREE.CubeCamera(0.1, 80, this.cubeRT);
    // Photos and window skies are low dynamic range: lift what is already near white back to light-source brightness
    this.expandMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { tCube: { value: this.cubeRT.texture }, uBoost: { value: 3 } },
      vertexShader: "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform samplerCube tCube; uniform float uBoost; varying vec3 vD;
        void main() {
          vec3 c = min(textureCube(tCube, normalize(vD)).rgb, vec3(12.0));
          float l = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(c * (1.0 + uBoost * smoothstep(0.8, 1.25, l)), 1.0);
        }`,
    });
    this.expandScene = new THREE.Scene();
    this.expandScene.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), this.expandMat));
    // Stand-in environment: every material is compiled once, with an environment, instead of with and without
    this.blankRT = this.pmrem.fromScene(new THREE.Scene(), 0, 0.1, 40);
    this.envRT = null;
    this.room = null;
    this.sun = null;
    this.fills = [];
  }

  attach(handle, isDark) {
    this.detach();
    this.room = handle;
    const { group, spec } = handle;
    this.sun = null;
    this.fills = [];
    group.traverse((o) => {
      if (o.isDirectionalLight) this.sun = o;
      else if (o.isHemisphereLight || o.isAmbientLight) this.fills.push(o);
      else if (o.isMesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          const scan = scanFor(m, o.name);
          if (m.userData.photo) patchPhoto(m);
          else if (scan) patchScan(m, scan, this.noise, this.highTier, o.name === "walkable-floor");
          else patchMaterial(m, this.noise, this.highTier);
        });
        const m = mats[0];
        // Everything solid casts, so window bars, frames and small props land in the sun patches
        if (this.highTier && m.isMeshStandardMaterial && !m.transparent && !o.userData.noAO && o.name !== "walkable-floor") {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      }
    });
    if (this.sun) {
      const sh = this.sun.shadow;
      sh.autoUpdate = false;
      if (!spec.isOutdoor) {
        const built = buildShell(group, spec);
        this.shell = built;
        group.add(built.shell);
        this.windowSide = built.side;
        const R = Math.hypot(spec.w, spec.d, spec.h) / 2 + 0.6;
        // Low enough to reach across the deeper rooms
        const deep = built.side === "e" || built.side === "w" ? spec.w : spec.d;
        const up = Math.min(0.62, Math.max(0.34, spec.h / deep));
        const dir = { s: [0.42, up, 1], n: [0.42, up, -1], e: [1, up, 0.42], w: [-1, up, 0.42] }[built.side || "s"];
        const v = new THREE.Vector3(...dir).normalize().multiplyScalar(R + 2);
        this.sun.position.set(v.x, v.y + spec.h / 2, v.z);
        this.sun.target.position.set(0, spec.h / 2, 0);
        group.add(this.sun.target);
        Object.assign(sh.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.5, far: R * 2 + 3 });
        sh.camera.updateProjectionMatrix();
      }
      sh.mapSize.set(this.highTier ? 2048 : 1024, this.highTier ? 2048 : 1024);
      sh.radius = this.highTier ? 3.5 : 2;
      sh.bias = -0.0004;
      sh.normalBias = 0.018;
      if (sh.map) { sh.map.dispose(); sh.map = null; }
    }
    this.scene.environment = this.blankRT.texture;
    this.themed(isDark);
    this.captureAt = [2, 40, 150, 420];                                     // again once photos and the sky have arrived
    this.frame = 0;
  }

  // Call right after every applyTheme: it resets the lights this tunes
  themed(isDark) {
    if (!this.room) return;
    this.isDark = isDark;
    const outdoor = Boolean(this.room.spec.isOutdoor);
    const keep = outdoor ? 0.62 : this.windowSide ? 0.4 : 0.5;             // no window, no sun: the lamps and bounce do the work
    this.fills.forEach((l) => { l.intensity *= keep; });
    if (this.sun && !outdoor) this.sun.intensity = this.windowSide ? (isDark ? 0.55 : 5.2) : 0;
    this.expandMat.uniforms.uBoost.value = isDark ? 1.6 : 2.6;
    this.scene.environmentIntensity = outdoor ? 0.55 : (isDark ? 0.8 : 0.85);
    this.frame = 0;
    this.captureAt = [2, 40, 150];
    this.wake(900);
  }

  wake(ms) { this.shadowUntil = performance.now() + ms; }

  update() {
    if (!this.room) return;
    this.frame++;
    // No map yet (page opened in a hidden tab): WebGL rejects a shadow sampler without one
    if (this.sun && (performance.now() < this.shadowUntil || !this.sun.shadow.map)) this.sun.shadow.needsUpdate = true;
    if (this.captureAt[0] <= this.frame) {
      this.captureAt.shift();
      this.capture();
      if (this.sun) this.sun.shadow.needsUpdate = true;
    }
  }

  // Builds the room's shaders off the main thread, for the capture and for the picture itself
  compile(camera) {
    const r = this.renderer;
    r.setRenderTarget(this.cubeRT);
    const jobs = [r.compileAsync(this.scene, camera)];
    r.setRenderTarget(null);
    if (!this.highTier) jobs.push(r.compileAsync(this.scene, camera));     // high tier always draws into a buffer, same shaders
    return Promise.all(jobs);
  }

  capture() {
    const { group, spec } = this.room;
    const hidden = [];
    group.traverse((o) => {
      const m = o.material;
      if (o.visible && (o.isPoints || o.type === "Reflector" || o.isReflector || (m && m.blending === THREE.AdditiveBlending))) {
        o.visible = false;
        hidden.push(o);
      }
    });
    const env = this.scene.environment !== this.blankRT.texture;
    this.scene.environment = this.blankRT.texture;                                      // one clean bounce, never feeds on itself
    const fills = this.fills.map((l) => l.intensity);
    this.fills.forEach((l) => { l.intensity *= 1.6; });
    this.cubeCam.position.set(0, spec.isOutdoor ? 2.4 : Math.min(1.7, spec.h * 0.55), spec.isOutdoor ? 3 : 0);
    this.scene.add(this.cubeCam);
    this.cubeCam.update(this.renderer, this.scene);
    this.scene.remove(this.cubeCam);
    hidden.forEach((o) => { o.visible = true; });
    this.fills.forEach((l, i) => { l.intensity = fills[i]; });
    const rt = this.pmrem.fromScene(this.expandScene, 0, 0.1, 40);
    this.scene.environment = rt.texture;
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    if (!env) this.wake(300);
  }

  detach() {
    if (this.shell) {
      this.shell.shell.removeFromParent();
      this.shell.shell.children.forEach((m) => m.geometry.dispose());
      this.shell.mat.dispose();
      this.shell = null;
    }
    if (this.sun && this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this.sun = null;
    this.fills = [];
    this.room = null;
    this.scene.environment = null;
  }

  dispose() {
    this.detach();
    this.noise.dispose();
    disposeScans();
    this.pmrem.dispose();
    this.cubeRT.dispose();
    this.expandMat.dispose();
    this.expandScene.children[0].geometry.dispose();
    if (this.envRT) this.envRT.dispose();
    this.blankRT.dispose();
  }
}
