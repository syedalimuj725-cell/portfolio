/* ==========================================================================
   Procedural Material Textures — FBM, Periodic Simplex & Worley Noise
   Generates paired { map, normalMap, roughnessMap, maskMap } from the SAME
   noise heightfield per material so grain, wear, tarnish, grime, creases,
   and clearcoat masks stay 100% aligned with surface relief.
   Calm plaster (subtle Venetian trowel) and calm architectural oak/parquet.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { SimplexNoise } from "../vendor/three/addons/math/SimplexNoise.js";

function seededRng(seed) {
  let s = seed >>> 0;
  return {
    random() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

const SIMPLEX_A = new SimplexNoise(seededRng(4111));
const SIMPLEX_B = new SimplexNoise(seededRng(8237));

// Seamless periodic 2D simplex via 4D torus projection
function tileSimplex(u, v, freqX, freqY, useB) {
  const a = u * Math.PI * 2;
  const b = v * Math.PI * 2;
  const rx = freqX / (Math.PI * 2);
  const ry = freqY / (Math.PI * 2);
  const simp = useB ? SIMPLEX_B : SIMPLEX_A;
  return simp.noise4d(Math.cos(a) * rx, Math.sin(a) * rx, Math.cos(b) * ry, Math.sin(b) * ry) * 0.5 + 0.5;
}

function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileValueNoise(x, y, px, py, seed) {
  const gx = x * px;
  const gy = y * py;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % px) + px) % px;
  const x1 = (x0 + 1) % px;
  const y0 = ((iy % py) + py) % py;
  const y1 = (y0 + 1) % py;

  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileFbm(x, y, basePx, basePy, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePx;
  let py = basePy;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileValueNoise(x, y, px, py, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

function tileWorley(x, y, cx, cy, seed) {
  const gx = x * cx;
  const gy = y * cy;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let d1 = 9;
  let d2 = 9;
  let cellId = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = (((ix + dx) % cx) + cx) % cx;
      const ny = (((iy + dy) % cy) + cy) % cy;
      const px = ix + dx + 0.16 + 0.68 * hash2(nx, ny, seed);
      const py = iy + dy + 0.16 + 0.68 * hash2(nx, ny, seed + 31);
      const dist = Math.hypot(gx - px, gy - py);
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
        cellId = hash2(nx, ny, seed + 73);
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }
  return { d1, edge: d2 - d1, id: cellId };
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smooth01(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Convert scalar heightfield Float32Array [0..1] into a seamless Sobel normal CanvasTexture
function buildNormalCanvas(height, size, strength) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const mask = size - 1;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1) & mask;
    const yp = (y + 1) & mask;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;

      const tl = height[ym * size + xm];
      const t = height[ym * size + x];
      const tr = height[ym * size + xp];
      const l = height[y * size + xm];
      const r = height[y * size + xp];
      const bl = height[yp * size + xm];
      const b = height[yp * size + x];
      const br = height[yp * size + xp];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);

      const i = (y * size + x) * 4;
      data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeCanvasTex(canvas, isColor, repX, repY, maxAniso) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(maxAniso || 4, 8);
  tex.needsUpdate = true;
  return tex;
}

// Generates { map, normalMap, roughnessMap, maskMap } from ONE unified procedural sampler.
// maskMap channels: R = wear/polish/grime/crease, G = tarnish/varnish/slub, B = cavity/seam
function generateQuad(size, maxAniso, normalStrength, repX, repY, sampler) {
  const cMap = document.createElement("canvas");
  const cRough = document.createElement("canvas");
  const cMask = document.createElement("canvas");
  cMap.width = cRough.width = cMask.width = size;
  cMap.height = cRough.height = cMask.height = size;

  const ctxMap = cMap.getContext("2d");
  const ctxRough = cRough.getContext("2d");
  const ctxMask = cMask.getContext("2d");
  const imgMap = ctxMap.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);
  const imgMask = ctxMask.createImageData(size, size);
  const height = new Float32Array(size * size);

  const out = { r: 0, g: 0, b: 0, h: 0.5, rough: 0.5, mR: 0.5, mG: 0.5, mB: 0.5 };
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      out.mR = 0.5;
      out.mG = 0.5;
      out.mB = 0.5;
      sampler(u, v, out);
      const idx = y * size + x;
      height[idx] = clamp01(out.h);

      const p = idx * 4;
      imgMap.data[p] = Math.round(clamp01(out.r) * 255);
      imgMap.data[p + 1] = Math.round(clamp01(out.g) * 255);
      imgMap.data[p + 2] = Math.round(clamp01(out.b) * 255);
      imgMap.data[p + 3] = 255;

      const rv = Math.round(clamp01(out.rough) * 255);
      imgRough.data[p] = rv;
      imgRough.data[p + 1] = rv;
      imgRough.data[p + 2] = rv;
      imgRough.data[p + 3] = 255;

      imgMask.data[p] = Math.round(clamp01(out.mR) * 255);
      imgMask.data[p + 1] = Math.round(clamp01(out.mG) * 255);
      imgMask.data[p + 2] = Math.round(clamp01(out.mB) * 255);
      imgMask.data[p + 3] = 255;
    }
  }
  ctxMap.putImageData(imgMap, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);
  ctxMask.putImageData(imgMask, 0, 0);
  const cNorm = buildNormalCanvas(height, size, normalStrength);

  return {
    map: makeCanvasTex(cMap, true, repX, repY, maxAniso),
    normalMap: makeCanvasTex(cNorm, false, repX, repY, maxAniso),
    roughnessMap: makeCanvasTex(cRough, false, repX, repY, maxAniso),
    maskMap: makeCanvasTex(cMask, false, repX, repY, maxAniso),
  };
}

export class TextureLibrary {
  constructor(maxAnisotropy = 4, lowTier = false) {
    this.maxAniso = maxAnisotropy;
    this.size = lowTier ? 128 : 256;
    this.cache = new Map();
    this.extra = [];
  }

  get(name, repX = 2, repY = 2) {
    const key = `${name}:${repX}x${repY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const s = this.size;
    const a = this.maxAniso;
    let quad;

    switch (name) {
      case "plaster":
        // Calm Venetian lime plaster: broad soft trowel sweeps, low micro-noise, grime mask
        quad = generateQuad(s, a, 0.34, repX, repY, (u, v, o) => {
          const broad = tileSimplex(u, v, 2.2, 2.2, false);
          const mid = tileFbm(u, v, 4, 4, 3, 101);
          const fine = tileFbm(u, v, 14, 14, 2, 211);
          const trowel = Math.sin((u * 2.0 + broad * 0.55) * Math.PI * 2) * 0.5 + 0.5;
          const h = broad * 0.55 + mid * 0.30 + trowel * 0.10 + fine * 0.05;
          o.r = lerp(0.87, 0.94, h);
          o.g = lerp(0.84, 0.91, h);
          o.b = lerp(0.79, 0.86, h);
          o.h = h;
          o.rough = lerp(0.76, 0.92, 1 - trowel * 0.25 + (fine - 0.5) * 0.12);
          o.mR = smooth01(0.25, 0.85, mid * 0.65 + broad * 0.35); // grime mask
          o.mG = trowel;
          o.mB = h;
        });
        break;

      case "oak":
        // Bright natural honey/white suburban oak floor: calm grain, clearcoat varnish & worn-through matte patches
        quad = generateQuad(s, a, 0.52, repX, repY, (u, v, o) => {
          const planks = 5;
          const py = v * planks;
          const row = Math.floor(py);
          const fy = py - row;
          const offset = hash2(row, 11, 307);
          const px = (u + offset) * 2;
          const col = Math.floor(px);
          const fx = px - col;
          const plankTint = hash2(col, row, 313);

          const seamY = Math.min(fy, 1 - fy) < 0.020 ? 0 : 1;
          const seamX = Math.min(fx, 1 - fx) < 0.008 ? 0 : 1;
          const seam = seamY * seamX;

          const warp = tileSimplex(u, v, 2.5, 6.0, false) * 0.18;
          const grain = Math.sin((v * 22 + warp * 4 + plankTint * 4) * Math.PI) * 0.5 + 0.5;
          const fine = tileFbm(u, v, 6, 22, 2, 349);
          const wearNoise = tileSimplex(u, v, 2.0, 2.0, true);
          const wornPatch = smooth01(0.56, 0.82, wearNoise);

          const g = (0.42 + grain * 0.34 + fine * 0.24) * (seam ? 1.0 : 0.62);
          const tone = lerp(0.93, 1.06, plankTint);
          o.r = lerp(0.60, 0.78, g) * tone;
          o.g = lerp(0.49, 0.65, g) * tone;
          o.b = lerp(0.35, 0.49, g) * tone;
          o.h = seam ? 0.5 + (g - 0.5) * 0.34 : 0.20;
          o.rough = seam ? lerp(0.24, 0.64, wornPatch * 0.75 + (1 - g) * 0.25) : 0.86;
          o.mR = seam ? 1 - wornPatch : 0; // intact clearcoat varnish mask (read by clearcoatMap.r)
          o.mG = wornPatch;                // worn-through matte patch mask
          o.mB = seam;
        });
        break;

      case "parquet":
        // Bright natural honey oak parquet: refined slats + glossy/worn clearcoat mask
        quad = generateQuad(s, a, 0.50, repX, repY, (u, v, o) => {
          const cells = 4;
          const gx = u * cells;
          const gy = v * cells;
          const cx = Math.floor(gx);
          const cy = Math.floor(gy);
          const fx = gx - cx;
          const fy = gy - cy;
          const flip = (cx + cy) & 1;
          const pu = flip ? fy : fx;
          const pv = flip ? fx : fy;
          const slats = 4;
          const slatIdx = Math.floor(pv * slats);
          const sf = pv * slats - slatIdx;
          const seam = (Math.min(sf, 1 - sf) < 0.026 || Math.min(pu, 1 - pu) < 0.018) ? 0 : 1;
          const tint = hash2(cx * 7 + slatIdx, cy * 13, 401);
          const grain = tileFbm(pu, pv, 4, 16, 2, 419);
          const wearNoise = tileSimplex(u, v, 2.2, 2.2, true);
          const worn = smooth01(0.60, 0.86, wearNoise);

          const g = (0.46 + grain * 0.44) * (seam ? 1.0 : 0.66);
          const tone = lerp(0.94, 1.06, tint);
          o.r = lerp(0.62, 0.79, g) * tone;
          o.g = lerp(0.51, 0.66, g) * tone;
          o.b = lerp(0.37, 0.50, g) * tone;
          o.h = seam ? 0.5 + (g - 0.5) * 0.30 : 0.22;
          o.rough = seam ? lerp(0.18, 0.50, worn * 0.72 + (1 - g) * 0.28) : 0.84;
          o.mR = seam ? 1 - worn : 0; // intact clearcoat varnish mask (read by clearcoatMap.r)
          o.mG = worn;                // worn-through matte patch mask
          o.mB = seam;
        });
        break;

      case "teak":
        quad = generateQuad(s, a, 0.82, repX, repY, (u, v, o) => {
          const grain = tileFbm(u, v, 20, 5, 3, 503);
          const streak = Math.sin((u * 26 + grain * 2.5) * Math.PI) * 0.5 + 0.5;
          const g = 0.25 + grain * 0.45 + streak * 0.30;
          o.r = lerp(0.22, 0.41, g);
          o.g = lerp(0.13, 0.26, g);
          o.b = lerp(0.07, 0.14, g);
          o.h = g;
          o.rough = lerp(0.28, 0.54, 1 - g * 0.45);
          o.mR = smooth01(0.55, 0.85, tileSimplex(u, v, 2.5, 2.5, false));
          o.mG = 1 - o.mR;
          o.mB = g;
        });
        break;

      case "walnut":
        quad = generateQuad(s, a, 0.78, repX, repY, (u, v, o) => {
          const grain = tileFbm(u, v, 5, 20, 3, 563);
          const wave = Math.sin((v * 24 + grain * 3.0) * Math.PI) * 0.5 + 0.5;
          const g = 0.2 + grain * 0.45 + wave * 0.35;
          o.r = lerp(0.15, 0.31, g);
          o.g = lerp(0.09, 0.20, g);
          o.b = lerp(0.06, 0.12, g);
          o.h = g;
          o.rough = lerp(0.28, 0.56, 1 - g * 0.4);
          o.mR = smooth01(0.58, 0.85, tileSimplex(u, v, 2.5, 2.5, true));
          o.mG = 1 - o.mR;
          o.mB = g;
        });
        break;

      case "stone":
        quad = generateQuad(s, a, 2.1, repX, repY, (u, v, o) => {
          const w = tileWorley(u, v, 4, 8, 607);
          const n = tileFbm(u, v, 10, 10, 3, 619);
          const mortar = clamp01((w.edge - 0.03) / 0.08);
          const blockShade = lerp(0.80, 1.12, w.id);
          const h = mortar * (0.45 + 0.55 * n);
          o.r = lerp(0.30, 0.62, h) * blockShade;
          o.g = lerp(0.27, 0.55, h) * blockShade;
          o.b = lerp(0.22, 0.46, h) * blockShade;
          o.h = h;
          o.rough = lerp(0.95, 0.66, mortar * n);
          o.mR = 1 - mortar;
          o.mG = n;
          o.mB = mortar;
        });
        break;

      case "doorwood":
        // Warm satin mid-dark walnut / mahogany with fine straight vertical grain (zero watery ripple, readable in light & dark)
        quad = generateQuad(s, a, 0.36, repX, repY, (u, v, o) => {
          const streak = tileFbm(u, v, 28, 3, 3, 577);
          const fine = tileFbm(u, v, 64, 6, 2, 587);
          const pore = tileValueNoise(u, v, 48, 8, 593);
          const g = clamp01(0.32 + streak * 0.42 + fine * 0.16 + pore * 0.10);
          o.r = lerp(0.38, 0.56, g);
          o.g = lerp(0.24, 0.37, g);
          o.b = lerp(0.15, 0.24, g);
          o.h = 0.45 + (g - 0.5) * 0.35;
          o.rough = lerp(0.42, 0.56, 1 - g * 0.35);
          o.mR = 0.25;
          o.mG = g;
          o.mB = g;
        });
        break;

      case "concrete":
        // Clean troweled poured-concrete garage slab with subtle traffic wear & crisp wide control joints (zero blurry planks)
        quad = generateQuad(s, a, 0.42, repX, repY, (u, v, o) => {
          const trowel = tileSimplex(u, v, 2.2, 2.2, false);
          const mid = tileFbm(u, v, 6, 6, 3, 719);
          const agg = tileFbm(u, v, 28, 28, 2, 727);
          const wear = smooth01(0.48, 0.84, tileSimplex(u, v, 1.8, 1.8, true));
          // Subtle narrow poured-slab expansion joint once per tile (clean square slab, not planks)
          const jointX = Math.min(u, 1 - u) < 0.006 ? 0.78 : 1.0;
          const jointY = Math.min(v, 1 - v) < 0.006 ? 0.78 : 1.0;
          const joint = Math.min(jointX, jointY);
          const h = (trowel * 0.48 + mid * 0.34 + agg * 0.18) * joint;
          const shade = lerp(0.58, 0.71, h) * lerp(1.0, 0.91, wear * 0.55);
          o.r = shade * 1.00;
          o.g = shade * 0.99;
          o.b = shade * 0.96;
          o.h = h;
          o.rough = lerp(0.56, 0.86, (1 - wear * 0.45) * 0.65 + (1 - agg) * 0.35);
          o.mR = wear;
          o.mG = trowel;
          o.mB = joint;
        });
        break;

      case "brick":
        // Muted sun-warmed Mediterranean terracotta tile/brick with soft warm lime mortar
        quad = generateQuad(s, a, 1.4, repX, repY, (u, v, o) => {
          const rows = 10;
          const cols = 5;
          const gy = v * rows;
          const row = Math.floor(gy);
          const fy = gy - row;
          const gx = u * cols + (row % 2 ? 0.5 : 0);
          const col = Math.floor(gx);
          const fx = gx - col;
          const inBrick = fy > 0.09 && fy < 0.92 && fx > 0.04 && fx < 0.96 ? 1 : 0;
          const tone = hash2(col, row, 809);
          const grain = tileFbm(u, v, 12, 12, 3, 821);
          const damp = tileSimplex(u, v, 2.5, 2.5, false);
          if (inBrick) {
            o.r = lerp(0.56, 0.67, tone * 0.6 + grain * 0.4);
            o.g = lerp(0.43, 0.52, tone * 0.5 + grain * 0.5);
            o.b = lerp(0.35, 0.43, grain);
            o.h = 0.58 + grain * 0.42;
            o.rough = lerp(0.66, 0.88, damp);
          } else {
            o.r = 0.72 * (0.92 + grain * 0.14);
            o.g = 0.68 * (0.92 + grain * 0.14);
            o.b = 0.62 * (0.92 + grain * 0.14);
            o.h = 0.18 + grain * 0.1;
            o.rough = 0.95;
          }
          o.mR = damp;
          o.mG = inBrick;
          o.mB = inBrick;
        });
        break;

      case "grass":
        // Natural sun-dappled mown lawn (muted California olive-sage & warm straw — zero mustard yellow, low-contrast non-tiling)
        quad = generateQuad(s, a, 0.45, repX, repY, (u, v, o) => {
          const broad = tileSimplex(u, v, 2.0, 2.0, false);
          const mid = tileFbm(u, v, 7, 7, 3, 881);
          const fine = tileFbm(u, v, 20, 20, 2, 887);
          const dry = smooth01(0.28, 0.78, broad * 0.65 + mid * 0.35);
          const lawnR = lerp(0.38, 0.50, fine * 0.5 + mid * 0.5);
          const lawnG = lerp(0.45, 0.56, fine * 0.5 + mid * 0.5);
          const lawnB = lerp(0.28, 0.36, fine * 0.5 + mid * 0.5);
          const warmR = lerp(0.54, 0.64, mid);
          const warmG = lerp(0.52, 0.61, mid);
          const warmB = lerp(0.37, 0.44, mid);
          o.r = lerp(lawnR, warmR, dry * 0.42);
          o.g = lerp(lawnG, warmG, dry * 0.42);
          o.b = lerp(lawnB, warmB, dry * 0.42);
          o.h = mid * 0.6 + fine * 0.4;
          o.rough = lerp(0.90, 0.98, mid);
          o.mR = dry;
          o.mG = mid;
          o.mB = fine;
        });
        break;

      case "linen":
        quad = generateQuad(s, a, 0.8, repX, repY, (u, v, o) => {
          const warp = Math.sin(u * 56 * Math.PI) * 0.5 + 0.5;
          const weft = Math.sin(v * 56 * Math.PI) * 0.5 + 0.5;
          const weave = ((Math.floor(u * 56) + Math.floor(v * 56)) & 1) ? warp : weft;
          const slub = tileFbm(u, v, 8, 8, 3, 907);
          const h = weave * 0.45 + slub * 0.55;
          o.r = lerp(0.78, 0.91, h);
          o.g = lerp(0.74, 0.87, h);
          o.b = lerp(0.67, 0.80, h);
          o.h = h;
          o.rough = lerp(0.84, 0.98, 1 - weave * 0.25);
          o.mR = slub;
          o.mG = weave;
          o.mB = h;
        });
        break;

      case "velvet":
        quad = generateQuad(s, a, 0.55, repX, repY, (u, v, o) => {
          const nap = tileSimplex(u, v, 6.0, 6.0, false);
          const fine = tileFbm(u, v, 24, 24, 2, 919);
          const h = nap * 0.65 + fine * 0.35;
          o.r = lerp(0.32, 0.46, h);
          o.g = lerp(0.37, 0.52, h);
          o.b = lerp(0.34, 0.47, h);
          o.h = h;
          o.rough = lerp(0.82, 0.96, fine);
          o.mR = nap;
          o.mG = fine;
          o.mB = h;
        });
        break;

      case "leather":
        // Full-grain cognac/espresso leather: Worley pebble grain + organic fold creases + sheen mask
        quad = generateQuad(s, a, 1.35, repX, repY, (u, v, o) => {
          const pebble = tileWorley(u, v, 14, 14, 929);
          const creaseWave = Math.abs(tileSimplex(u, v, 3.2, 5.2, true) - 0.5) * 2.0;
          const crease = 1.0 - smooth01(0.0, 0.24, creaseWave); // 1 inside crease
          const rub = smooth01(0.52, 0.84, tileSimplex(u, v, 2.4, 2.4, false));
          const grain = clamp01(pebble.edge * 1.45);
          const h = clamp01(0.55 + grain * 0.35 - crease * 0.45);
          const tone = lerp(0.82, 1.12, rub) * (1.0 - crease * 0.28);
          o.r = 0.36 * tone;
          o.g = 0.20 * tone;
          o.b = 0.12 * tone;
          o.h = h;
          o.rough = clamp01(lerp(0.34, 0.72, crease * 0.65 + (1 - rub) * 0.35));
          o.mR = crease; // crease darkening mask
          o.mG = rub;    // polished highlight wear mask
          o.mB = grain;
        });
        break;

      case "brass":
        // Anisotropic brushed brass + darker tarnish patches (mG) + bright polished touch spots (mR)
        quad = generateQuad(s, a, 0.65, repX, repY, (u, v, o) => {
          const brush = tileFbm(u, v, 3, 36, 3, 941);
          const patina = tileSimplex(u, v, 3.4, 3.4, false);
          const polish = smooth01(0.62, 0.88, tileSimplex(u, v, 2.2, 2.2, true));
          const tarnish = smooth01(0.56, 0.85, 1.0 - patina) * (1.0 - polish);
          const h = brush * 0.55 + patina * 0.45;
          const baseMul = lerp(1.0, 0.62, tarnish) * lerp(1.0, 1.14, polish);
          o.r = lerp(0.70, 0.89, h) * baseMul;
          o.g = lerp(0.53, 0.72, h) * baseMul;
          o.b = lerp(0.24, 0.38, h) * baseMul;
          o.h = h;
          o.rough = clamp01(lerp(0.14, 0.62, tarnish * 0.72 + (1 - polish) * 0.28));
          o.mR = polish;  // polished touch spot mask
          o.mG = tarnish; // darker tarnish mask
          o.mB = brush;   // anisotropic brush streak
        });
        break;

      case "steel":
      default:
        quad = generateQuad(s, a, 0.65, repX, repY, (u, v, o) => {
          const brush = tileFbm(u, v, 5, 30, 3, 977);
          const smudge = tileSimplex(u, v, 3.0, 3.0, true);
          const h = brush * 0.55 + smudge * 0.45;
          o.r = lerp(0.15, 0.24, h);
          o.g = lerp(0.16, 0.25, h);
          o.b = lerp(0.17, 0.27, h);
          o.h = h;
          o.rough = lerp(0.26, 0.56, smudge);
          o.mR = smudge;
          o.mG = brush;
          o.mB = h;
        });
        break;
    }

    quad.map.name = name;                                                    // scans.js looks surfaces up by this name
    this.cache.set(key, quad);
    return quad;
  }

  getContactAOTexture() {
    if (this._aoTex) return this._aoTex;
    const size = 128;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.5);
    g.addColorStop(0, "rgba(0,0,0,0.58)");
    g.addColorStop(0.55, "rgba(0,0,0,0.24)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._aoTex = tex;
    this.extra.push(tex);
    return tex;
  }

  disposeAll() {
    for (const t of this.cache.values()) {
      t.map.dispose();
      t.normalMap.dispose();
      t.roughnessMap.dispose();
      if (t.maskMap) t.maskMap.dispose();
    }
    this.cache.clear();
    for (const tex of this.extra) tex.dispose();
    this.extra.length = 0;
    this._aoTex = null;
  }
}
