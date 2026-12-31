/* ==========================================================================
   High-tier post-processing: RenderPass (4x MSAA) + GTAO contact shadows +
   sun shafts marched through the shadow map + OutputPass.
   Objects with userData.noAO stay out of the depth/normal buffer.
   Low tier skips all of this and uses baked vertex and contact AO.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { EffectComposer } from "../vendor/three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "../vendor/three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "../vendor/three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "../vendor/three/addons/postprocessing/OutputPass.js";
import { Pass, FullScreenQuad } from "../vendor/three/addons/postprocessing/Pass.js";

// Real light shafts: walk each view ray through the sun's shadow map at quarter area, then blur and add
class SunShaftPass extends Pass {
  constructor(camera, getDepth) {
    super();
    this.camera = camera;
    this.getDepth = getDepth;
    this.sun = null;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
    this.march = new THREE.ShaderMaterial({
      vertexShader,
      uniforms: {
        tDepth: { value: null }, tShadow: { value: null },
        uInvPV: { value: new THREE.Matrix4() }, uShadow: { value: new THREE.Matrix4() },
        uCam: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() },
        uHalf: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color() },
      },
      fragmentShader: `
        precision highp sampler2DShadow;
        varying vec2 vUv;
        uniform highp sampler2D tDepth; uniform sampler2DShadow tShadow;
        uniform mat4 uInvPV, uShadow; uniform vec3 uCam, uDir, uHalf, uColor;
        void main() {
          float z = texture2D(tDepth, vUv).x;
          vec4 p = uInvPV * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0);
          vec3 ray = p.xyz / p.w - uCam;
          float len = min(length(ray), 14.0);
          ray = normalize(ray);
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float lit = 0.0;
          for (int i = 0; i < 16; i++) {
            vec3 q = uCam + ray * len * (float(i) + j) / 16.0;
            if (abs(q.x) > uHalf.x || abs(q.z) > uHalf.z || q.y > uHalf.y || q.y < 0.0) continue;
            vec4 s = uShadow * vec4(q, 1.0);
            lit += texture(tShadow, s.xyz / s.w);
          }
          float g = 0.45 + 0.55 * pow(max(dot(ray, uDir), 0.0), 3.0);      // brighter looking towards the window
          gl_FragColor = vec4(uColor * lit / 16.0 * len * g, 1.0);
        }`,
    });
    this.add = new THREE.ShaderMaterial({
      vertexShader,
      uniforms: { tDiffuse: { value: null }, tShaft: { value: this.rt.texture }, uPx: { value: new THREE.Vector2() } },
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D tDiffuse, tShaft; uniform vec2 uPx;
        void main() {
          vec3 s = vec3(0.0);
          for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) s += texture2D(tShaft, vUv + vec2(x, y) * uPx).rgb;
          gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb + s / 25.0, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.march);
  }

  setSize(w, h) {
    this.rt.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.add.uniforms.uPx.value.set(1 / this.rt.width, 1 / this.rt.height);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.march.uniforms;
    u.tDepth.value = this.getDepth();
    u.tShadow.value = this.sun.shadow.map.depthTexture;
    u.uInvPV.value.copy(this.camera.matrixWorld).multiply(this.camera.projectionMatrixInverse);
    u.uShadow.value.copy(this.sun.shadow.matrix);
    u.uCam.value.setFromMatrixPosition(this.camera.matrixWorld);
    u.uDir.value.copy(this.sun.position).sub(this.sun.target.position).normalize();
    this.quad.material = this.march;
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    this.add.uniforms.tDiffuse.value = readBuffer.texture;
    this.quad.material = this.add;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.rt.dispose();
    this.march.dispose();
    this.add.dispose();
    this.quad.dispose();
  }
}

export class MansionPostFX {
  constructor(renderer, scene, camera, width, height) {
    const pr = renderer.getPixelRatio();
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(width * pr, height * pr, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.setPixelRatio(pr);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.gtaoPass = new GTAOPass(scene, camera, width, height);
    this.gtaoPass.output = GTAOPass.OUTPUT.Default;
    this.gtaoPass.blendIntensity = 0.85;
    this.gtaoPass.pdSamples = 8;
    this.gtaoPass.updateGtaoMaterial({
      radius: 0.27,
      distanceExponent: 1.4,
      thickness: 0.6,
      scale: 1.1,
      samples: 8,
      distanceFallOff: 1.0,
    });
    this.gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 6,
      radiusExponent: 2,
      rings: 2,
      samples: 8,
    });

    // Exclude additive light shafts, floor reflectors, glass & sky dome from GTAO G-buffer
    const origOverride = this.gtaoPass._overrideVisibility.bind(this.gtaoPass);
    this.gtaoPass._overrideVisibility = () => {
      origOverride();
      scene.traverse((obj) => {
        if (obj.visible && obj.userData && obj.userData.noAO) {
          obj.visible = false;
          this.gtaoPass._visibilityCache.push(obj);
        }
      });
    };
    // Contact shadows are soft, so 60% resolution looks the same for about a third of the cost
    const setAoSize = this.gtaoPass.setSize.bind(this.gtaoPass);
    this.gtaoPass.setSize = (w, h) => setAoSize(Math.ceil(w * 0.6), Math.ceil(h * 0.6));
    this.composer.addPass(this.gtaoPass);

    this.shaftPass = new SunShaftPass(camera, () => this.gtaoPass.normalRenderTarget.depthTexture);
    this.shaftPass.enabled = false;
    this.composer.addPass(this.shaftPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
    this.composer.setSize(width, height);
  }

  setSun(sun, isDark, spec) {
    const p = this.shaftPass;
    p.sun = sun;
    p.enabled = Boolean(sun && spec && !spec.isOutdoor && sun.intensity > 0 && sun.shadow.map && sun.shadow.map.depthTexture);
    if (!p.enabled) return;
    p.march.uniforms.uHalf.value.set(spec.w / 2, spec.h, spec.d / 2);
    p.march.uniforms.uColor.value.copy(sun.color).multiplyScalar(isDark ? 0.012 : 0.02);
  }

  setSize(width, height, pixelRatio) {
    if (pixelRatio) this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
  }

  render() {
    this.composer.render();
  }

  dispose() {
    this.gtaoPass.dispose();
    this.shaftPass.dispose();
    this.outputPass.dispose();
    this.renderPass.dispose();
    this.composer.dispose();
  }
}
