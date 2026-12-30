/* ==========================================================================
   High-Tier Post-Processing Pipeline (EffectComposer + RenderPass + GTAOPass + OutputPass)
   Uses vendored Three.js r186 addons for denoised Ground-Truth Ambient Occlusion
   in room corners, under furniture, and around picture frames.
   Excludes transparent volumetric cones/reflectors/sky from GTAO G-buffer.
   Low tier bypasses this composer completely and uses baked vertex + contact AO.
   ========================================================================== */
import { EffectComposer } from "../vendor/three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "../vendor/three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "../vendor/three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "../vendor/three/addons/postprocessing/OutputPass.js";

export class MansionPostFX {
  constructor(renderer, scene, camera, width, height) {
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.gtaoPass = new GTAOPass(scene, camera, width, height);
    this.gtaoPass.output = GTAOPass.OUTPUT.Default;
    this.gtaoPass.blendIntensity = 0.72;
    this.gtaoPass.pdSamples = 12;
    this.gtaoPass.updateGtaoMaterial({
      radius: 0.36,
      distanceExponent: 1.75,
      thickness: 0.85,
      scale: 1.0,
      samples: 12,
      distanceFallOff: 1.0,
    });
    this.gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 6,
      radiusExponent: 2,
      rings: 2,
      samples: 12,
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

    this.composer.addPass(this.gtaoPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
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
    this.outputPass.dispose();
    this.renderPass.dispose();
    this.composer.dispose();
  }
}
