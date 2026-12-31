/* ==========================================================================
   Planar Floor Reflector Wrapper (uses vendored Three.js r186 Reflector)
   Polished floor reflection for Foyer and Gallery with Fresnel grazing blend
   so underlying procedural oak/parquet grain remains rich and tactile.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { Reflector } from "../vendor/three/addons/objects/Reflector.js";

const FRESNEL_REFLECTOR_SHADER = {
  name: "MansionFresnelReflectorShader",
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uOpacity: { value: 0.34 },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vUv = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */`
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uOpacity;
    varying vec4 vUv;
    varying vec3 vWorldPos;
    void main() {
      vec2 uv = vUv.xy / max(vUv.w, 0.0001);
      // Soft 5-tap lacquer blur so polished wood feels hand-rubbed, not raw mirror
      vec2 px = vec2(1.0 / 512.0);
      vec3 col = texture2D(tDiffuse, uv).rgb * 0.44;
      col += texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb * 0.14;
      col += texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb * 0.14;
      col += texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb * 0.14;
      col += texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb * 0.14;

      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 2.2);
      float alpha = clamp(uOpacity * (0.36 + 0.64 * fresnel), 0.0, 0.72);
      gl_FragColor = vec4(col * color, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export function createFloorReflector(width, depth, options = {}) {
  const geo = new THREE.PlaneGeometry(width, depth);
  const reflector = new Reflector(geo, {
    color: options.color !== undefined ? options.color : 0xc8baa4,
    textureWidth: options.textureSize || 512,
    textureHeight: options.textureSize || 512,
    clipBias: 0.003,
    multisample: 0,
    shader: FRESNEL_REFLECTOR_SHADER,
  });

  reflector.material.transparent = true;
  reflector.material.depthWrite = false;
  reflector.material.uniforms.uOpacity.value = options.opacity !== undefined ? options.opacity : 0.34;
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.003;
  reflector.renderOrder = 2;
  reflector.userData.noAO = true;
  reflector.userData.isReflector = true;

  // Standing still, the mirror image hardly changes: redraw it every 8th frame only
  const draw = reflector.onBeforeRender;
  const last = new THREE.Matrix4();
  let still = 8;
  reflector.onBeforeRender = function (renderer, scene, camera) {
    still = last.equals(camera.matrixWorld) ? still + 1 : 8;
    if (still < 8) return;
    still = 0;
    last.copy(camera.matrixWorld);
    draw.call(this, renderer, scene, camera);
  };
  return reflector;
}
