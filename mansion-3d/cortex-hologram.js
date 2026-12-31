/* ==========================================================================
   Cortex hologram: the same procedural brain cloud as cortex-brain.js, drawn as
   real 3D points standing in the room, so it has depth when you walk past it.
   Scan lines, a slow sweep, light waves and small glitches live in the shader.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";

const TINTS = ["#3ddc97", "#2fc488", "#27b583", "#6fe3b4", "#8fd3b8", "#5ea892", "#56e8c8", "#2da88e"];
const SCAFFOLD_TINT = "#46c79a";

const VS = `
attribute vec3 aN, aTint;
attribute float aS;
uniform float uTime, uPx, uScale, uLive, uGain;
varying vec4 vC;
vec3 origin(float i) {
  if (i < 0.5) return vec3(0.82, 0.14, 0.24);
  if (i < 1.5) return vec3(-0.84, 0.06, -0.22);
  if (i < 2.5) return vec3(0.08, -0.24, 0.68);
  return vec3(-0.14, 0.62, 0.04);
}
void main() {
  vec3 p = position;
  // Now and then one thin slice of the picture slips sideways
  float slip = step(0.985, fract(sin(floor(uTime * 9.0) * 12.9898) * 43758.5453)) * uLive;
  float at = fract(sin(floor(uTime * 9.0) * 78.233) * 9631.37) * 1.6 - 0.9;
  p.x += slip * 0.09 * smoothstep(0.10, 0.0, abs(p.y - at));

  vec4 world = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;

  // Waves of light cross the surface, one origin after another
  float turn = uTime / 1.9;
  float r = fract(turn) * 2.4;
  float d = length(position - origin(mod(floor(turn), 4.0))) - r;
  float wave = exp(-(d * d) / 0.016) * sin(fract(turn) * 3.14159);
  // A bright scan plane travels up the body
  float sweep = exp(-pow((position.y - (fract(uTime * 0.19) * 2.3 - 1.25)) / 0.035, 2.0));
  float flash = min(1.0, wave * 0.9 + sweep * 0.65);

  vec3 n = normalize((modelMatrix * vec4(aN, 0.0)).xyz);
  float nz = dot(n, normalize(cameraPosition - world.xyz));
  float facing = mix(0.16, 1.0, smoothstep(-0.22, 0.38, nz));
  float rim = pow(clamp(1.0 - abs(nz), 0.0, 1.0), 2.4) * 0.5;
  float lines = 0.72 + 0.28 * sin(world.y * 330.0 - uTime * 7.0);
  float flicker = 1.0 - uLive * 0.07 * step(0.93, fract(sin(floor(uTime * 22.0) * 3.17) * 917.3));

  float a = mix(0.26, 1.0, aS) * (facing + rim) * lines * flicker;
  gl_PointSize = max(1.3, 0.0135 * uScale * (1.0 + 0.9 * flash) * uPx / -mv.z);
  vC = vec4(mix(aTint, vec3(0.86, 1.0, 0.95), flash * 0.85), min(1.0, a * uGain * (0.62 + 1.1 * flash)));
}`;

const FS = `
varying vec4 vC;
uniform float uCover;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d) * 4.0;
  if (r > 1.0) discard;
  float a = vC.a * (1.0 - r) * (1.0 - r);
  gl_FragColor = vec4(vC.rgb * 1.25, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * uCover);
}`;

const BEAM_VS = `
varying vec3 vP;
varying vec3 vW;
void main() {
  vP = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const BEAM_FS = `
uniform float uTime;
varying vec3 vP;
varying vec3 vW;
void main() {
  float up = clamp(vP.y + 0.5, 0.0, 1.0);
  float ang = atan(vP.z, vP.x);
  float rays = 0.55 + 0.45 * sin(ang * 14.0 + uTime * 0.5) * sin(ang * 5.0 - uTime * 0.31);
  float lines = 0.8 + 0.2 * sin(vW.y * 190.0 - uTime * 7.0);
  float a = pow(1.0 - up, 1.7) * smoothstep(0.0, 0.03, up) * rays * lines * 0.26;
  gl_FragColor = vec4(vec3(0.24, 0.92, 0.66) * a, a);
  #include <colorspace_fragment>
}`;

// base = top centre of the projector, center = middle of the brain, both in room metres.
export function makeCortexHologram({ base, center, scale, highTier }) {
  const group = new THREE.Group();
  const uniforms = {
    uTime: { value: 0 }, uPx: { value: 800 }, uScale: { value: scale },
    uLive: { value: 1 }, uCover: { value: 0.55 }, uGain: { value: 1 },
  };

  const lib = window.PortfolioCortex;
  const cloud = lib && lib.cloud ? lib.cloud() : null;
  let brain = null;
  if (cloud) {
    const { sc, L } = cloud;
    const nData = L.pos.length / 3;
    const nShell = Math.min(sc.pos.length / 3, highTier ? 28000 : 9000); // shell points are in random order
    const n = nData + nShell;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), tint = new Float32Array(n * 3), s = new Float32Array(n);
    pos.set(L.pos); pos.set(sc.pos.subarray(0, nShell * 3), nData * 3);
    nrm.set(L.nrm); nrm.set(sc.nrm.subarray(0, nShell * 3), nData * 3);
    s.fill(1, 0, nData); s.set(sc.s.subarray(0, nShell), nData);
    const tints = TINTS.map((c) => new THREE.Color(c));
    const shell = new THREE.Color(SCAFFOLD_TINT);
    for (let i = 0; i < n; i++) (i < nData ? tints[L.kind[i]] : shell).toArray(tint, i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aN", new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute("aTint", new THREE.BufferAttribute(tint, 3));
    geo.setAttribute("aS", new THREE.BufferAttribute(s, 1));

    brain = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms, vertexShader: VS, fragmentShader: FS,
      transparent: true, depthWrite: false,
      // Glow that also covers a little, so it stays readable against a bright room
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    brain.position.copy(center);
    brain.scale.setScalar(scale);
    brain.rotation.y = -0.45;
    brain.renderOrder = 6;
    brain.userData.noAO = true;
    const vp = new THREE.Vector4();
    brain.onBeforeRender = (renderer, scene, camera) => {
      renderer.getCurrentViewport(vp);
      uniforms.uPx.value = vp.w * 0.5 * camera.projectionMatrix.elements[5];
      // Small on screen, the points pile up and wash out; large, they thin out. Keep the glow even.
      const size = uniforms.uPx.value * scale / camera.position.distanceTo(brain.position);
      uniforms.uGain.value = THREE.MathUtils.clamp(size / 75, 0.4, 1) * (highTier ? 1 : 1.5);
    };
    group.add(brain);
  }

  const beamH = center.y - base.y + scale * 0.1;
  const beamGeo = new THREE.CylinderGeometry(scale * 0.86, 0.07, 1, 48, 1, true);
  const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime }, vertexShader: BEAM_VS, fragmentShader: BEAM_FS,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, premultipliedAlpha: true,
  }));
  beam.scale.y = beamH;
  beam.position.set(base.x, base.y + beamH * 0.5, base.z);
  beam.renderOrder = 5;
  beam.userData.noAO = true;
  group.add(beam);

  const lens = new THREE.Mesh(
    new THREE.TorusGeometry(0.078, 0.007, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0x9dffd9, toneMapped: false })
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.copy(base);
  lens.userData.noAO = true;
  group.add(lens);

  return {
    group,
    update(t, reduced) {
      uniforms.uLive.value = reduced ? 0 : 1;
      uniforms.uTime.value = reduced ? 0.9 : t;
      if (!brain) return;
      brain.rotation.y = -0.45 + (reduced ? 0 : t * 0.22);
      brain.position.y = center.y + (reduced ? 0 : Math.sin(t * 0.8) * 0.012);
    },
  };
}
