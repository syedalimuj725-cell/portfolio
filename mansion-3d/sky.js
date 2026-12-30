/* ==========================================================================
   360° Horizon-Band Sky Dome Controller v3.3 (Still Photos Only)
   - Wraps each sky photo into the 0°..28° horizon band around the house
     (4 seamless mirror-tiled 90° panels), keeping trees on the horizon
     outside windows.
   - Everything above ~28°–30° (the entire overhead skylight view) smoothly
     blends into a clean sky cap sampled from that photo's clear top sky rows
     (zero trees, zero wires, zero polar pinch).
   - Drops photo 04 from the dome (diagonal power lines cross the whole frame
     to the top edge). Trims photo 17's right light-leak/wire edge (u: 0..0.60).
   - 45 s shared crossfade across rooms, reduced-motion instant cut, next-only
     preload, pauses when hidden/overlay/loupe/2D.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";

const CYCLE_MS = 45000;
const FADE_MS = 2400;

const SKIP_DOME = new Set(["04"]);

const HORIZ_TRIM = {
  "17": [0.0, 0.60],
};

const CAP_U_BAND = {
  "06": [0.04, 0.36],
  "08": [0.38, 0.62],
  "17": [0.18, 0.54],
};

function photoCodeFromSrc(src) {
  const m = /\/(\d{2})(?:-sm)?\.[^./]+$/i.exec(src || "");
  return m ? m[1] : null;
}

export class SkyController {
  constructor(skyItems, reducedMotion = false) {
    this.items = (Array.isArray(skyItems) ? skyItems : [])
      .map((s) => {
        const src = typeof s === "string" ? s : (s && s.src) || "";
        const alt = typeof s === "string" ? "" : (s && s.alt) || "";
        const code = photoCodeFromSrc(src);
        if (!src || (code && SKIP_DOME.has(code))) return null;
        const hTrim = (code && HORIZ_TRIM[code]) ? HORIZ_TRIM[code] : [0.0, 1.0];
        const capBand = (code && CAP_U_BAND[code]) ? CAP_U_BAND[code] : [hTrim[0] + 0.08, hTrim[1] - 0.08];
        return { src, alt, code, uRange: hTrim, capRange: capBand };
      })
      .filter(Boolean);

    this.reducedMotion = Boolean(reducedMotion);
    this.loader = new THREE.TextureLoader();

    this.currentIdx = 0;
    this.nextIdx = this.items.length > 1 ? 1 : 0;
    this.elapsedMs = 0;
    this.fading = false;
    this.fadeElapsedMs = 0;
    this.paused = false;
    this.disposed = false;

    this.curSlot = null;  // { tex, uRange, capRange }
    this.nextSlot = null; // { tex, uRange, capRange }
    this.nextReady = false;
    this.loadingNextFor = -1;

    this.fallbackTex = this._makeFallbackSky();

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tCurrent: { value: this.fallbackTex },
        tNext: { value: this.fallbackTex },
        uRangeCur: { value: new THREE.Vector2(0.0, 1.0) },
        uRangeNext: { value: new THREE.Vector2(0.0, 1.0) },
        uCapCur: { value: new THREE.Vector2(0.1, 0.9) },
        uCapNext: { value: new THREE.Vector2(0.1, 0.9) },
        uGroundColor: { value: new THREE.Color(0x5c6d56) },
        uMix: { value: 0.0 },
        uBrightness: { value: 1.06 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tCurrent;
        uniform sampler2D tNext;
        uniform vec2 uRangeCur;
        uniform vec2 uRangeNext;
        uniform vec2 uCapCur;
        uniform vec2 uCapNext;
        uniform vec3 uGroundColor;
        uniform float uMix;
        uniform float uBrightness;
        varying vec3 vDir;

        const float PI = 3.14159265359;

        vec3 sampleDome(sampler2D tex, vec2 uRange, vec2 capRange, vec3 d) {
          float az = atan(d.z, d.x) / (2.0 * PI) + 0.5;
          float tri = 1.0 - abs(fract(az * 2.0) * 2.0 - 1.0);
          float u = mix(uRange.x + 0.01, uRange.y - 0.01, tri);

          float elev = asin(clamp(d.y, -0.35, 1.0));
          float v = clamp(elev / 0.49, 0.01, 0.98);
          vec3 horizonCol = texture2D(tex, vec2(u, v)).rgb;

          float c1 = mix(capRange.x, capRange.y, 0.15);
          float c2 = mix(capRange.x, capRange.y, 0.40);
          float c3 = mix(capRange.x, capRange.y, 0.65);
          float c4 = mix(capRange.x, capRange.y, 0.88);
          vec3 capHigh = (
            texture2D(tex, vec2(c1, 0.94)).rgb +
            texture2D(tex, vec2(c2, 0.97)).rgb +
            texture2D(tex, vec2(c3, 0.94)).rgb +
            texture2D(tex, vec2(c4, 0.97)).rgb
          ) * 0.25;
          vec3 capMid = (
            texture2D(tex, vec2(c1, 0.84)).rgb +
            texture2D(tex, vec2(c2, 0.88)).rgb +
            texture2D(tex, vec2(c3, 0.84)).rgb +
            texture2D(tex, vec2(c4, 0.88)).rgb
          ) * 0.25;
          vec3 zenithCol = mix(capMid, capHigh, smoothstep(0.42, 1.35, elev));

          float capBlend = smoothstep(0.34, 0.52, elev);
          vec3 col = mix(horizonCol, zenithCol, capBlend);

          float below = smoothstep(0.01, -0.14, d.y);
          return mix(col, uGroundColor, below);
        }

        void main() {
          vec3 d = normalize(vDir);
          vec3 c0 = sampleDome(tCurrent, uRangeCur, uCapCur, d);
          vec3 c1 = sampleDome(tNext, uRangeNext, uCapNext, d);
          vec3 col = mix(c0, c1, smoothstep(0.0, 1.0, uMix)) * uBrightness;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });

    if (this.items.length > 0) {
      this._loadSlot(0, true);
    }
  }

  _makeFallbackSky() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#7eb3e0");
    g.addColorStop(0.65, "#cfe5f7");
    g.addColorStop(1, "#e8efe9");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  _prepTexture(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  _disposeSlot(slot) {
    if (slot && slot.tex && slot.tex !== this.fallbackTex) {
      slot.tex.dispose();
    }
  }

  _loadSlot(idx, isCurrent) {
    const item = this.items[idx];
    if (!item || !item.src) return;

    const uRange = new THREE.Vector2(item.uRange[0], item.uRange[1]);
    const capRange = new THREE.Vector2(item.capRange[0], item.capRange[1]);

    this.loader.load(item.src, (tex) => {
      if (this.disposed) {
        tex.dispose();
        return;
      }
      this._prepTexture(tex);
      const slot = { tex, uRange, capRange };

      if (isCurrent) {
        this._disposeSlot(this.curSlot);
        this.curSlot = slot;
        this.material.uniforms.tCurrent.value = slot.tex;
        this.material.uniforms.uRangeCur.value.copy(slot.uRange);
        this.material.uniforms.uCapCur.value.copy(slot.capRange);
        if (this.items.length > 1) {
          this._preloadNext((idx + 1) % this.items.length);
        }
      } else {
        if (this.loadingNextFor !== idx) {
          tex.dispose();
          return;
        }
        this._disposeSlot(this.nextSlot);
        this.nextSlot = slot;
        this.nextReady = true;
        this.material.uniforms.tNext.value = slot.tex;
        this.material.uniforms.uRangeNext.value.copy(slot.uRange);
        this.material.uniforms.uCapNext.value.copy(slot.capRange);
      }
    });
  }

  _preloadNext(idx) {
    if (this.items.length < 2 || this.loadingNextFor === idx) return;
    this.loadingNextFor = idx;
    this.nextIdx = idx;
    this.nextReady = false;
    this._loadSlot(idx, false);
  }

  setPaused(flag) {
    this.paused = Boolean(flag);
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
  }

  setDarkTheme(isDark) {
    this.material.uniforms.uBrightness.value = isDark ? 0.68 : 1.08;
    this.material.uniforms.uGroundColor.value.setHex(isDark ? 0x161d19 : 0x5c6d56);
  }

  update(dtSeconds) {
    if (this.paused || this.disposed || this.items.length < 2) return;
    const dtMs = Math.min(250, Math.max(0, dtSeconds * 1000));

    if (!this.fading) {
      this.elapsedMs += dtMs;
      if (this.elapsedMs >= CYCLE_MS && this.nextReady && this.nextSlot) {
        this.elapsedMs = 0;
        if (this.reducedMotion) {
          this._commitSwap();
        } else {
          this.fading = true;
          this.fadeElapsedMs = 0;
          this.material.uniforms.tNext.value = this.nextSlot.tex;
          this.material.uniforms.uRangeNext.value.copy(this.nextSlot.uRange);
          this.material.uniforms.uCapNext.value.copy(this.nextSlot.capRange);
          this.material.uniforms.uMix.value = 0.0;
        }
      }
    } else {
      this.fadeElapsedMs += dtMs;
      const t = Math.min(1, this.fadeElapsedMs / FADE_MS);
      this.material.uniforms.uMix.value = t;
      if (t >= 1) {
        this._commitSwap();
      }
    }
  }

  _commitSwap() {
    const old = this.curSlot;
    this.curSlot = this.nextSlot;
    this.nextSlot = null;
    this.nextReady = false;
    this.fading = false;
    this.fadeElapsedMs = 0;
    this.currentIdx = this.nextIdx;
    this.loadingNextFor = -1;

    if (this.curSlot) {
      this.material.uniforms.tCurrent.value = this.curSlot.tex;
      this.material.uniforms.uRangeCur.value.copy(this.curSlot.uRange);
      this.material.uniforms.uCapCur.value.copy(this.curSlot.capRange);
    } else {
      this.material.uniforms.tCurrent.value = this.fallbackTex;
    }
    this.material.uniforms.uMix.value = 0.0;

    if (old && old !== this.curSlot) {
      this._disposeSlot(old);
    }
    this._preloadNext((this.currentIdx + 1) % this.items.length);
  }

  createDomeMesh(radius = 28) {
    const geo = new THREE.SphereGeometry(radius, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.renderOrder = -10;
    mesh.userData.noAO = true;
    return mesh;
  }

  dispose() {
    this.disposed = true;
    this._disposeSlot(this.curSlot);
    this._disposeSlot(this.nextSlot);
    this.fallbackTex.dispose();
    this.material.dispose();
    this.curSlot = null;
    this.nextSlot = null;
  }
}
