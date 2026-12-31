/* ==========================================================================
   Living Flat-Backdrop Picture Window Sky Controller v4.0
   - Replaces the spherical dome with flat unwarped exterior planes outside
     every wall (uniform pixel scale using each photo's real natural aspect
     ratio: zero stretching, zero spherical warp, zero intra-wall mirroring).
   - Fixed in room world coordinates (7.5 m beyond each wall) so all windows
     on one wall open onto the exact same continuous picture with natural
     walking parallax, and no edges ever show at 1280x800 or 375x812.
   - Zero vertical clamp streaks: photo fades cleanly to a soft atmospheric
     horizon/ground gradient BEFORE reaching vRange.x, and to a clean overhead
     sky cap BEFORE reaching vRange.y (matching the skylight ceiling plane).
   - Shader-only living motion ("Starry Night" feel on the owner's photos):
     * Clouds/sunsets (20, 22, 06, 08, 17): seamless dual-phase curl-flow
       advection masked to bright sky so trees/wires/rooflines stay still.
     * Stars (07): crisp anchored stars with soft per-star twinkling.
     * Moon (25): anchored moon with a gently breathing lunar aureole glow.
     * Reduced motion: still photo. Low tier: lightweight horizontal drift.
   - Keeps light (20, 22) / dark (06, 08, 17, 07, 25) theme sets, 04 dropped,
     flash-free theme swap, 45 s crossfade, and next-only preload.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";

const CYCLE_MS = 45000;
const FADE_MS = 2400;
const BACKDROP_DIST = 9.0;
const BACKDROP_H = 42.0;
const BACKDROP_CENTER_Y = -1.5;
const CAP_Y = 17.5;

const SKIP_DOME = new Set(["04"]);

// Theme-keyed photo code sets (ordered so the clearest hero sky loads first)
const LIGHT_CODES = ["20", "22"];
const DARK_CODES = ["06", "08", "17", "07", "25"];

// Per-photo horizontal/vertical crops (v=0 bottom, v=1 top), vertical world placement (yBot),
// overhead cap U band, and animation mode (0 = curling clouds, 1 = twinkling stars, 2 = breathing moon)
const PHOTO_CROP = {
  // Light set (clear bright upper daytime sky — skips the dark green-grey cloud underside on 20 & storm bank on 22)
  "20": { uRange: [0.06, 0.96], vRange: [0.46, 0.84], capRange: [0.52, 0.94], yBot: -0.9, mode: 0 },
  "22": { uRange: [0.48, 0.96], vRange: [0.34, 0.84], capRange: [0.68, 0.94], yBot: -1.0, mode: 0 },
  // Dark set (sunset & night)
  "06": { uRange: [0.02, 0.88], vRange: [0.22, 0.98], capRange: [0.04, 0.36], yBot: -1.8, mode: 0 },
  "08": { uRange: [0.08, 0.92], vRange: [0.18, 0.98], capRange: [0.36, 0.64], yBot: -1.8, mode: 0 },
  "17": { uRange: [0.04, 0.60], vRange: [0.30, 0.96], capRange: [0.20, 0.54], yBot: -2.2, mode: 0 },
  "07": { uRange: [0.04, 0.96], vRange: [0.06, 0.94], capRange: [0.15, 0.85], yBot: -3.6, mode: 1 },
  "25": { uRange: [0.04, 0.96], vRange: [0.06, 0.94], capRange: [0.08, 0.34], yBot: -5.6, mode: 2 },
};

function photoCodeFromSrc(src) {
  const m = /\/(\d{2})(?:-sm)?\.[^./]+$/i.exec(src || "");
  return m ? m[1] : null;
}

export class SkyController {
  constructor(skyItems, reducedMotion = false, initialDark = false, highTier = true, deferLoad = false) {
    const byCode = new Map();
    const allParsed = (Array.isArray(skyItems) ? skyItems : [])
      .map((s) => {
        const src = typeof s === "string" ? s : (s && s.src) || "";
        const alt = typeof s === "string" ? "" : (s && s.alt) || "";
        const code = photoCodeFromSrc(src);
        if (!src || (code && SKIP_DOME.has(code))) return null;
        const cfg = (code && PHOTO_CROP[code]) || {
          uRange: [0.04, 0.96],
          vRange: [0.16, 0.96],
          capRange: [0.15, 0.85],
          yBot: -2.0,
          mode: 0,
        };
        const entry = {
          src,
          alt,
          code,
          uRange: cfg.uRange,
          vRange: cfg.vRange,
          capRange: cfg.capRange,
          yBot: cfg.yBot,
          mode: cfg.mode,
        };
        if (code) byCode.set(code, entry);
        return entry;
      })
      .filter(Boolean);

    this.lightItems = LIGHT_CODES.map((c) => byCode.get(c)).filter(Boolean);
    this.darkItems = DARK_CODES.map((c) => byCode.get(c)).filter(Boolean);
    if (!this.lightItems.length) this.lightItems = allParsed.slice();
    if (!this.darkItems.length) this.darkItems = allParsed.slice();

    this.isDark = Boolean(initialDark);
    this.highTier = Boolean(highTier);
    this.items = this.isDark ? this.darkItems : this.lightItems;
    this.reducedMotion = Boolean(reducedMotion);
    this.loader = new THREE.TextureLoader();

    this.currentIdx = 0;
    this.nextIdx = this.items.length > 1 ? 1 : 0;
    this.elapsedMs = 0;
    this.animSec = 0;
    this.fading = false;
    this.fadeElapsedMs = 0;
    this.paused = false;
    this.disposed = false;
    this.themeSeq = 1;

    this.curSlot = null;  // { tex, uRange, vRange, capRange, aspect, yBot, mode }
    this.nextSlot = null;
    this.nextReady = false;
    this.loadingNextFor = -1;

    this.fallbackLightTex = this._makeFallbackSky(false);
    this.fallbackDarkTex = this._makeFallbackSky(true);

    const initFallback = this.isDark ? this.fallbackDarkTex : this.fallbackLightTex;

    // Shared uniforms read by both the flat wall backdrops and the overhead skylight cap
    this.sharedUniforms = {
      tCurrent: { value: initFallback },
      tNext: { value: initFallback },
      uRangeCur: { value: new THREE.Vector2(0.04, 0.96) },
      uRangeNext: { value: new THREE.Vector2(0.04, 0.96) },
      uVRangeCur: { value: new THREE.Vector2(0.08, 0.94) },
      uVRangeNext: { value: new THREE.Vector2(0.08, 0.94) },
      uCapCur: { value: new THREE.Vector2(0.20, 0.85) },
      uCapNext: { value: new THREE.Vector2(0.20, 0.85) },
      uAspectCur: { value: 1.5 },
      uAspectNext: { value: 1.5 },
      uYBotCur: { value: -2.0 },
      uYBotNext: { value: -2.0 },
      uModeCur: { value: 0.0 },
      uModeNext: { value: 0.0 },
      uWallSpan: { value: 26.0 },
      uHorizonTint: { value: new THREE.Color(this.isDark ? 0x1c2536 : 0xcfe2ee) },
      uGroundColor: { value: new THREE.Color(this.isDark ? 0x121922 : 0x9db7a8) },
      uMix: { value: 0.0 },
      uBrightness: { value: this.isDark ? 0.88 : 1.24 },
      uTime: { value: 0.0 },
      uMotion: { value: this.reducedMotion ? 0.0 : 1.0 },
      uAnimDetail: { value: this.highTier ? 1.0 : 0.0 },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.sharedUniforms,
      vertexShader: `
        varying float vWallU;
        varying float vWorldY;
        void main() {
          vWallU = uv.x;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldY = wp.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D tCurrent;
        uniform sampler2D tNext;
        uniform vec2 uRangeCur;
        uniform vec2 uRangeNext;
        uniform vec2 uVRangeCur;
        uniform vec2 uVRangeNext;
        uniform vec2 uCapCur;
        uniform vec2 uCapNext;
        uniform float uAspectCur;
        uniform float uAspectNext;
        uniform float uYBotCur;
        uniform float uYBotNext;
        uniform float uModeCur;
        uniform float uModeNext;
        uniform float uWallSpan;
        uniform vec3 uHorizonTint;
        uniform vec3 uGroundColor;
        uniform float uMix;
        uniform float uBrightness;
        uniform float uTime;
        uniform float uMotion;
        uniform float uAnimDetail;
        varying float vWallU;
        varying float vWorldY;

        // Perceptual (gamma-encoded) luminance since SRGBColorSpace textures decode to linear in GLSL
        float pluma(vec3 c) {
          return sqrt(max(0.0, dot(c, vec3(0.299, 0.587, 0.114))));
        }

        // Smooth multi-octave stream function for divergence-free curling brush-stroke flow
        float streamFn(vec2 p, float t) {
          float a = sin(p.x * 1.15 + t * 0.16) * cos(p.y * 1.35 - t * 0.12);
          float b = 0.55 * sin(p.x * 2.30 - p.y * 1.80 + t * 0.21);
          float c = 0.28 * cos(p.x * 3.70 + p.y * 3.10 - t * 0.25);
          return a + b + c;
        }

        vec2 curlFlow(vec2 uv, float t) {
          vec2 p = uv * vec2(7.2, 5.2);
          float e = 0.04;
          float dPsiDy = (streamFn(p + vec2(0.0, e), t) - streamFn(p - vec2(0.0, e), t)) / (2.0 * e);
          float dPsiDx = (streamFn(p + vec2(e, 0.0), t) - streamFn(p - vec2(e, 0.0), t)) / (2.0 * e);
          return normalize(vec2(dPsiDy, -dPsiDx) + vec2(0.52, 0.10));
        }

        vec3 sampleOverheadCap(sampler2D tex, vec2 vRange, vec2 capRange) {
          float c1 = mix(capRange.x, capRange.y, 0.15);
          float c2 = mix(capRange.x, capRange.y, 0.40);
          float c3 = mix(capRange.x, capRange.y, 0.65);
          float c4 = mix(capRange.x, capRange.y, 0.88);
          float vHigh = min(0.97, vRange.y);
          float vMid  = mix(vRange.x, vRange.y, 0.84);
          vec3 hi = (
            texture2D(tex, vec2(c1, vHigh)).rgb +
            texture2D(tex, vec2(c2, vHigh)).rgb +
            texture2D(tex, vec2(c3, vHigh)).rgb +
            texture2D(tex, vec2(c4, vHigh)).rgb
          ) * 0.25;
          vec3 md = (
            texture2D(tex, vec2(c1, vMid)).rgb +
            texture2D(tex, vec2(c2, vMid)).rgb +
            texture2D(tex, vec2(c3, vMid)).rgb +
            texture2D(tex, vec2(c4, vMid)).rgb
          ) * 0.25;
          return mix(md, hi, 0.6);
        }

        vec3 sampleLivingPhoto(sampler2D tex, vec2 uv, vec2 uRange, vec2 vRange, float aspect, float mode) {
          vec3 baseCol = texture2D(tex, uv).rgb;
          if (uMotion < 0.5) return baseCol;

          // Mode 1 (07): stars stay anchored and twinkle softly
          if (mode > 0.5 && mode < 1.5) {
            float br = pluma(baseCol);
            float starMask = smoothstep(0.22, 0.46, br);
            vec2 cell = floor(uv * vec2(210.0, 140.0));
            float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
            float freq = 1.5 + h * 2.5;
            float tw = 0.70 + 0.62 * (0.5 + 0.5 * sin(uTime * freq + h * 6.28318));
            return baseCol * mix(1.0, tw, starMask);
          }

          // Mode 2 (25): moon stays put while its luminous halo breathes gently
          if (mode >= 1.5) {
            vec2 moonC = vec2(0.458, 0.502);
            vec2 md = (uv - moonC) * vec2(aspect, 1.0);
            float dist = length(md);
            float breath = 0.5 + 0.5 * sin(uTime * 0.85);
            float halo = exp(-dist * 11.0) * (0.04 + 0.06 * breath) + exp(-dist * 4.5) * (0.014 + 0.024 * breath);
            float disc = smoothstep(0.055, 0.022, dist);
            return baseCol * (1.0 + disc * 0.10 * breath) + vec3(0.76, 0.82, 0.94) * halo * (1.0 - disc * 0.65);
          }

          // Mode 0 (clouds & sunsets): mask motion strictly to bright sky so trees, wires & rooflines stay still
          float minL = pluma(baseCol);
          if (uAnimDetail > 0.5) {
            vec2 eps = vec2(0.007, 0.009);
            vec2 lo = vec2(uRange.x + 0.002, vRange.x + 0.002);
            vec2 hi = vec2(uRange.y - 0.002, vRange.y - 0.002);
            minL = min(minL, pluma(texture2D(tex, clamp(uv + vec2( eps.x, 0.0), lo, hi)).rgb));
            minL = min(minL, pluma(texture2D(tex, clamp(uv + vec2(-eps.x, 0.0), lo, hi)).rgb));
            minL = min(minL, pluma(texture2D(tex, clamp(uv + vec2(0.0,  eps.y), lo, hi)).rgb));
            minL = min(minL, pluma(texture2D(tex, clamp(uv + vec2(0.0, -eps.y), lo, hi)).rgb));
          }
          float lumaMask = smoothstep(0.18, 0.34, minL);
          float hMask = smoothstep(vRange.x + 0.02, vRange.x + 0.14, uv.y);
          float skyMask = lumaMask * mix(0.28, 1.0, hMask);
          if (skyMask <= 0.001) return baseCol;

          // Seamless dual-phase advection (zero loop jump; photo stays recognizable at every moment)
          float rate = 0.075;
          float p0 = fract(uTime * rate);
          float p1 = fract(uTime * rate + 0.5);
          float blend = abs(2.0 * p0 - 1.0);

          vec2 flow = (uAnimDetail > 0.5) ? curlFlow(uv, uTime * 0.45) : vec2(0.95, 0.08);
          float amp = (uAnimDetail > 0.5 ? 0.024 : 0.015) * skyMask;

          vec2 lo = vec2(uRange.x + 0.002, vRange.x + 0.002);
          vec2 hi = vec2(uRange.y - 0.002, vRange.y - 0.002);
          vec3 c0 = texture2D(tex, clamp(uv - flow * (p0 - 0.5) * amp, lo, hi)).rgb;
          vec3 c1 = texture2D(tex, clamp(uv - flow * (p1 - 0.5) * amp, lo, hi)).rgb;

          // Never drag dark silhouette tree/wire pixels up into the bright sky
          c0 = mix(baseCol, c0, smoothstep(0.16, 0.30, pluma(c0)));
          c1 = mix(baseCol, c1, smoothstep(0.16, 0.30, pluma(c1)));
          vec3 adv = mix(c0, c1, blend);

          if (uAnimDetail > 0.5) {
            float sheen = 1.0 + 0.036 * sin(streamFn(uv * vec2(11.0, 8.5), uTime * 0.45) * 6.0) * skyMask;
            adv *= sheen;
          }
          return mix(baseCol, adv, skyMask);
        }

        vec3 sampleFlatWall(sampler2D tex, vec2 uRange, vec2 vRange, vec2 capRange, float aspect, float yBot, float mode) {
          float uSpan = max(0.01, uRange.y - uRange.x);
          float vSpan = max(0.01, vRange.y - vRange.x);
          // Uniform scale: 1 world meter maps identically in horizontal and vertical photo pixels (zero stretch)
          float cropAspect = aspect * (uSpan / vSpan);
          float photoH = uWallSpan / max(cropAspect, 0.25);

          float uNorm = clamp(vWallU, 0.0, 1.0);
          float u = mix(uRange.x, uRange.y, uNorm);
          float vNorm = (vWorldY - yBot) / photoH;
          float rawV = mix(vRange.x, vRange.y, vNorm);

          vec2 safeUv = vec2(
            clamp(u, uRange.x + 0.002, uRange.y - 0.002),
            clamp(rawV, vRange.x + 0.002, vRange.y - 0.002)
          );
          vec3 photoCol = sampleLivingPhoto(tex, safeUv, uRange, vRange, aspect, mode);
          vec3 capCol = sampleOverheadCap(tex, vRange, capRange);

          // Blend smoothly into clean overhead sky cap before hitting top edge
          float topFade = smoothstep(vRange.y - 0.07, vRange.y, rawV);
          vec3 col = mix(photoCol, capCol, topFade);

          // Blend smoothly into soft horizon/ground gradient BEFORE rawV reaches vRange.x
          // (reaches 1.0 at vRange.x so the lowest photo row is NEVER clamp-stretched into streaks)
          float botFade = smoothstep(vRange.x + 0.06, vRange.x, rawV);
          vec3 groundGrad = mix(uHorizonTint, uGroundColor, smoothstep(0.0, -0.35, rawV - vRange.x));
          return mix(col, groundGrad, botFade);
        }

        void main() {
          vec3 c0 = sampleFlatWall(tCurrent, uRangeCur, uVRangeCur, uCapCur, uAspectCur, uYBotCur, uModeCur);
          vec3 c1 = sampleFlatWall(tNext, uRangeNext, uVRangeNext, uCapNext, uAspectNext, uYBotNext, uModeNext);
          vec3 col = mix(c0, c1, smoothstep(0.0, 1.0, uMix)) * uBrightness;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: THREE.FrontSide,
      depthWrite: false,
    });

    // Overhead skylight ceiling cap material (clean sampled sky colour, zero seams)
    this.capMaterial = new THREE.ShaderMaterial({
      uniforms: this.sharedUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tCurrent;
        uniform sampler2D tNext;
        uniform vec2 uVRangeCur;
        uniform vec2 uVRangeNext;
        uniform vec2 uCapCur;
        uniform vec2 uCapNext;
        uniform float uMix;
        uniform float uBrightness;
        varying vec2 vUv;

        vec3 capColor(sampler2D tex, vec2 vRange, vec2 capRange) {
          float c1 = mix(capRange.x, capRange.y, 0.15);
          float c2 = mix(capRange.x, capRange.y, 0.40);
          float c3 = mix(capRange.x, capRange.y, 0.65);
          float c4 = mix(capRange.x, capRange.y, 0.88);
          float vHigh = min(0.97, vRange.y);
          float vMid  = mix(vRange.x, vRange.y, 0.84);
          vec3 hi = (
            texture2D(tex, vec2(c1, vHigh)).rgb +
            texture2D(tex, vec2(c2, vHigh)).rgb +
            texture2D(tex, vec2(c3, vHigh)).rgb +
            texture2D(tex, vec2(c4, vHigh)).rgb
          ) * 0.25;
          vec3 md = (
            texture2D(tex, vec2(c1, vMid)).rgb +
            texture2D(tex, vec2(c2, vMid)).rgb +
            texture2D(tex, vec2(c3, vMid)).rgb +
            texture2D(tex, vec2(c4, vMid)).rgb
          ) * 0.25;
          float r = clamp(length(vUv - vec2(0.5)) * 1.4, 0.0, 1.0);
          return mix(hi, md, r * 0.45);
        }

        void main() {
          vec3 c0 = capColor(tCurrent, uVRangeCur, uCapCur);
          vec3 c1 = capColor(tNext, uVRangeNext, uCapNext);
          vec3 col = mix(c0, c1, smoothstep(0.0, 1.0, uMix)) * uBrightness;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: THREE.FrontSide,
      depthWrite: false,
    });

    this.started = false;
    if (!deferLoad && this.items.length > 0) {
      this.ensureStarted();
    }
  }

  ensureStarted() {
    if (this.started || this.disposed) return;
    this.started = true;
    if (this.items.length > 0) {
      this._loadSlot(0, true, this.themeSeq);
    }
  }

  _makeFallbackSky(isDark) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    if (isDark) {
      g.addColorStop(0.0, "#101829");
      g.addColorStop(0.55, "#232a3d");
      g.addColorStop(0.85, "#4c3538");
      g.addColorStop(1.0, "#1d222e");
    } else {
      g.addColorStop(0.0, "#6fa8d6");
      g.addColorStop(0.58, "#b7daf2");
      g.addColorStop(0.88, "#e6f1f8");
      g.addColorStop(1.0, "#dce8e5");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }

  _prepTexture(tex) {
    // Cap textures at 2048 px on the long edge (phone GPU memory budget)
    const img = tex.image;
    if (img && img.naturalWidth && img.naturalHeight) {
      const mx = Math.max(img.naturalWidth, img.naturalHeight);
      if (mx > 2048) {
        const s = 2048 / mx;
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * s));
        c.height = Math.max(1, Math.round(img.naturalHeight * s));
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, c.width, c.height);
          tex.image = c;
        }
      }
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  _disposeSlot(slot) {
    if (slot && slot.tex && slot.tex !== this.fallbackLightTex && slot.tex !== this.fallbackDarkTex) {
      slot.tex.dispose();
    }
  }

  _applyUniformSlot(prefix, slot) {
    const u = this.sharedUniforms;
    if (prefix === "cur") {
      u.tCurrent.value = slot.tex;
      u.uRangeCur.value.copy(slot.uRange);
      u.uVRangeCur.value.copy(slot.vRange);
      u.uCapCur.value.copy(slot.capRange);
      u.uAspectCur.value = slot.aspect;
      u.uYBotCur.value = slot.yBot;
      u.uModeCur.value = slot.mode;
    } else {
      u.tNext.value = slot.tex;
      u.uRangeNext.value.copy(slot.uRange);
      u.uVRangeNext.value.copy(slot.vRange);
      u.uCapNext.value.copy(slot.capRange);
      u.uAspectNext.value = slot.aspect;
      u.uYBotNext.value = slot.yBot;
      u.uModeNext.value = slot.mode;
    }
  }

  _loadSlot(idx, isCurrent, seq) {
    const item = this.items[idx];
    if (!item || !item.src) return;

    const uRange = new THREE.Vector2(item.uRange[0], item.uRange[1]);
    const vRange = new THREE.Vector2(item.vRange[0], item.vRange[1]);
    const capRange = new THREE.Vector2(item.capRange[0], item.capRange[1]);

    this.loader.load(item.src, (tex) => {
      if (this.disposed || seq !== this.themeSeq) {
        tex.dispose();
        return;
      }
      this._prepTexture(tex);
      const img = tex.image;
      const aspect = (img && img.naturalWidth && img.naturalHeight)
        ? (img.naturalWidth / img.naturalHeight)
        : 1.5;
      const slot = {
        tex,
        uRange,
        vRange,
        capRange,
        aspect,
        yBot: item.yBot,
        mode: item.mode,
      };

      if (isCurrent) {
        this._disposeSlot(this.curSlot);
        this.curSlot = slot;
        this._applyUniformSlot("cur", slot);
        if (this.items.length > 1) {
          this._preloadNext((idx + 1) % this.items.length, seq);
        }
      } else {
        if (this.loadingNextFor !== idx) {
          tex.dispose();
          return;
        }
        this._disposeSlot(this.nextSlot);
        this.nextSlot = slot;
        this.nextReady = true;
        this._applyUniformSlot("next", slot);
      }
    });
  }

  _preloadNext(idx, seq = this.themeSeq) {
    if (this.items.length < 2 || this.loadingNextFor === idx) return;
    this.loadingNextFor = idx;
    this.nextIdx = idx;
    this.nextReady = false;
    this._loadSlot(idx, false, seq);
  }

  setPaused(flag) {
    this.paused = Boolean(flag);
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
    this.sharedUniforms.uMotion.value = this.reducedMotion ? 0.0 : 1.0;
  }

  setHighTier(flag) {
    this.highTier = Boolean(flag);
    this.sharedUniforms.uAnimDetail.value = this.highTier ? 1.0 : 0.0;
  }

  setDarkTheme(isDark) {
    const nextDark = Boolean(isDark);
    this.sharedUniforms.uBrightness.value = nextDark ? 0.88 : 1.24;
    this.sharedUniforms.uHorizonTint.value.setHex(nextDark ? 0x1c2536 : 0xcfe2ee);
    this.sharedUniforms.uGroundColor.value.setHex(nextDark ? 0x121922 : 0x9db7a8);

    if (nextDark === this.isDark) return;
    this.isDark = nextDark;
    this.themeSeq++;

    // Swap immediately to the matching theme's fallback sky so zero flash of the wrong sky ever appears
    this._disposeSlot(this.curSlot);
    this._disposeSlot(this.nextSlot);
    this.curSlot = null;
    this.nextSlot = null;
    this.nextReady = false;
    this.fading = false;
    this.fadeElapsedMs = 0;
    this.elapsedMs = 0;
    this.loadingNextFor = -1;

    this.items = this.isDark ? this.darkItems : this.lightItems;
    this.currentIdx = 0;
    this.nextIdx = this.items.length > 1 ? 1 : 0;

    const fb = this.isDark ? this.fallbackDarkTex : this.fallbackLightTex;
    const fbSlot = {
      tex: fb,
      uRange: new THREE.Vector2(0.02, 0.98),
      vRange: new THREE.Vector2(0.05, 0.95),
      capRange: new THREE.Vector2(0.15, 0.85),
      aspect: 1.5,
      yBot: -2.0,
      mode: 0,
    };
    this._applyUniformSlot("cur", fbSlot);
    this._applyUniformSlot("next", fbSlot);
    this.sharedUniforms.uMix.value = 0.0;

    if (this.started && this.items.length > 0) {
      this._loadSlot(0, true, this.themeSeq);
    }
  }

  update(dtSeconds) {
    if (this.paused || this.disposed) return;
    const dt = Math.min(0.25, Math.max(0, dtSeconds));
    if (!this.reducedMotion) {
      this.animSec += dt;
      this.sharedUniforms.uTime.value = this.animSec;
    }

    if (this.items.length < 2) return;
    const dtMs = dt * 1000;

    if (!this.fading) {
      this.elapsedMs += dtMs;
      if (this.elapsedMs >= CYCLE_MS && this.nextReady && this.nextSlot) {
        this.elapsedMs = 0;
        if (this.reducedMotion) {
          this._commitSwap();
        } else {
          this.fading = true;
          this.fadeElapsedMs = 0;
          this._applyUniformSlot("next", this.nextSlot);
          this.sharedUniforms.uMix.value = 0.0;
        }
      }
    } else {
      this.fadeElapsedMs += dtMs;
      const t = Math.min(1, this.fadeElapsedMs / FADE_MS);
      this.sharedUniforms.uMix.value = t;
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
      this._applyUniformSlot("cur", this.curSlot);
    } else {
      this.sharedUniforms.tCurrent.value = this.isDark ? this.fallbackDarkTex : this.fallbackLightTex;
    }
    this.sharedUniforms.uMix.value = 0.0;

    if (old && old !== this.curSlot) {
      this._disposeSlot(old);
    }
    this._preloadNext((this.currentIdx + 1) % this.items.length, this.themeSeq);
  }

  // Build square flat unwarped exterior picture walls around a room (fixed in world space for real parallax).
  // N & S run u: 0->1 while E & W run u: 1->0 so there is ZERO mirroring within any single wall AND
  // every corner (NE, SE, SW, NW) matches pixel-for-pixel with zero hard vertical edge line!
  createBackdropRig(roomW = 10.6, roomD = 10.6) {
    const rig = new THREE.Group();
    rig.name = "flat-sky-backdrop";

    const half = Math.max(roomW, roomD) * 0.5 + BACKDROP_DIST;
    const span = half * 2;
    this.sharedUniforms.uWallSpan.value = span;

    const wallDefs = [
      { x: 0,     z: -half, rotY: 0,            flipU: false },
      { x: 0,     z:  half, rotY: Math.PI,      flipU: false },
      { x:  half, z: 0,     rotY: -Math.PI / 2, flipU: true },
      { x: -half, z: 0,     rotY:  Math.PI / 2, flipU: true },
    ];

    wallDefs.forEach((wd) => {
      const geo = new THREE.PlaneGeometry(span, BACKDROP_H);
      if (wd.flipU) {
        const uvAttr = geo.attributes.uv;
        for (let i = 0; i < uvAttr.count; i++) {
          uvAttr.setX(i, 1.0 - uvAttr.getX(i));
        }
        uvAttr.needsUpdate = true;
      }
      const m = new THREE.Mesh(geo, this.material);
      m.position.set(wd.x, BACKDROP_CENTER_Y, wd.z);
      m.rotation.y = wd.rotY;
      m.renderOrder = -10;
      m.userData.noAO = true;
      rig.add(m);
    });

    // Clean flat overhead sky cap above the skylight opening
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(span + 0.4, span + 0.4), this.capMaterial);
    cap.position.set(0, CAP_Y, 0);
    cap.rotation.x = Math.PI / 2;
    cap.renderOrder = -10;
    cap.userData.noAO = true;
    rig.add(cap);

    return rig;
  }

  // Backward-compatible alias so live reloads never fail between module fetches
  createDomeMesh() {
    return this.createBackdropRig(10.8, 11.2);
  }

  dispose() {
    this.disposed = true;
    this._disposeSlot(this.curSlot);
    this._disposeSlot(this.nextSlot);
    this.fallbackLightTex.dispose();
    this.fallbackDarkTex.dispose();
    this.material.dispose();
    this.capMaterial.dispose();
    this.curSlot = null;
    this.nextSlot = null;
  }
}
