/* Portfolio Cortex — Raw WebGL procedural 3D brain point cloud with cortical light waves.
   Anatomy SDF and WebGL shaders ported from GTS Cortex; fed exclusively with synthetic
   procedural rows (zero network calls, zero private records, zero labels). */
(() => {
  "use strict";

  const R = { frontal: 0, parietal: 1, occipital: 2, temporal: 3, cerebellum: 4, stem: 5 };
  const REGION_COUNT = 6;
  const DAY = 86400;
  const FOV = 0.62;
  // Center on the brain mass so it fills ~70% of frame height at the default GTS Cortex angle
  const CENTER = [-0.08, -0.09, 0];
  const HOME = { yaw: -0.65, pitch: 0.16, dist: 3.85 };

  // Kinds 0-7 synthetic clusters, 8 cortical scaffold, 9 wave/comet/spark FX
  const COL = [
    "#3ddc97", "#2fc488", "#1f9a6c", "#6fe3b4",
    "#8fd3b8", "#5ea892", "#56e8c8", "#2da88e",
    "#4f9c80", "#e2fff3",
  ];
  const SIZE = [0.017, 0.013, 0.0115, 0.0155, 0.017, 0.0115, 0.017, 0.0125, 0.012, 0.028];
  const ALPHA = [0.82, 0.54, 0.44, 0.76, 0.82, 0.48, 0.82, 0.5, 0.48, 1.0];
  const KIND_REGION = [
    R.frontal, R.frontal, R.occipital, R.occipital,
    R.temporal, R.temporal, R.cerebellum, R.cerebellum,
  ];
  const THALAMUS = [-0.08, -0.06, 0];
  // Shortened stems sit subtly behind the brainstem instead of extending bright streaks below it
  const BUNDLES = [
    { from: [-0.34, -1.04, -0.22], regions: [R.frontal, R.parietal, R.occipital] },
    { from: [-0.04, -1.04, 0.24], regions: [R.temporal] },
    { from: [-0.52, -0.98, 0.04], regions: [R.cerebellum] },
  ];
  const STRAND_STEPS = 44;

  // Wave origins distributed across brain poles + thalamus so waves sweep visibly across both hemispheres
  const WAVE_ORIGINS = [
    [0.82, 0.14, 0.24],    // anterior frontal right
    [-0.84, 0.06, -0.22],  // occipital left
    [0.08, -0.24, 0.68],   // right temporal
    [0.08, -0.24, -0.68],  // left temporal
    [-0.08, -0.06, 0.0],   // thalamus radial burst
    [-0.14, 0.62, 0.04],   // superior parietal crown
    [-0.58, -0.46, 0.22],  // cerebellum
  ];

  const bundleFor = (k) => (k <= 3 ? 0 : k <= 5 ? 1 : 2);
  const hex = (c) => {
    const n = parseInt(c.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  // ---------- seeded random + 3D gradient noise ----------
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (n) => rng(Math.imul(n | 0, 0x9e3779b1))();
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());

  const PERM = (() => {
    const r = rng(1879);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    return Uint8Array.from([...p, ...p]);
  })();
  const G = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
  ];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function grad(h, x, y, z) {
    const g = G[h % 12];
    return g[0] * x + g[1] * y + g[2] * z;
  }
  function noise(x, y, z) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z), P = PERM;
    const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z;
    const B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    const l = (a, b, t) => a + t * (b - a);
    return l(
      l(l(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), l(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
      l(l(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), l(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v),
      w
    );
  }

  // ---------- procedural adult brain SDF + cortical sulci/gyri ----------
  function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
    const px = x - cx, py = y - cy, pz = z - cz;
    const k0 = Math.hypot(px / rx, py / ry, pz / rz);
    const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
    return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  }
  const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
  function capsule(x, y, z, a, b, r) {
    const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    const h = Math.min(1, Math.max(0, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)));
    return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - r;
  }

  function brainSdf(x, y, z) {
    const q = Math.abs(z);
    let c = ell(x, y, q, 0.02, 0.12, 0.36, 0.95, 0.56, 0.42);
    c = smin(c, ell(x, y, q, 0.5, 0.02, 0.33, 0.48, 0.47, 0.38), 0.2);
    c = smin(c, ell(x, y, q, -0.62, 0.05, 0.3, 0.42, 0.44, 0.34), 0.2);
    c = smin(c, ell(x, y, q, -0.12, 0.32, 0.34, 0.6, 0.38, 0.4), 0.2);
    c = Math.max(c, -0.3 - y + 0.12 * Math.max(0, x - 0.3));
    const t = ell(x, y, q, 0.02, -0.3 + 0.12 * x, 0.52, 0.52, 0.22, 0.26);
    let body = smin(c, t, 0.05);
    body = Math.max(body, 0.016 - q); // crisp longitudinal fissure separating left & right hemispheres
    const cb = ell(x, y, q, -0.55, -0.45, 0.2, 0.34, 0.22, 0.3);
    const st = Math.min(
      capsule(x, y, z, [-0.1, -0.12, 0], [-0.24, -0.92, 0], 0.115),
      ell(x, y, z, -0.15, -0.5, 0, 0.165, 0.165, 0.165)
    );
    let d = body, part = t < c ? 1 : 0;
    if (cb < d) { d = cb; part = 2; }
    if (st < d) { d = st; part = 3; }
    return [d, part];
  }

  const E = 0.002;
  function normal(x, y, z) {
    const nx = brainSdf(x + E, y, z)[0] - brainSdf(x - E, y, z)[0];
    const ny = brainSdf(x, y + E, z)[0] - brainSdf(x, y - E, z)[0];
    const nz = brainSdf(x, y, z + E)[0] - brainSdf(x, y, z - E)[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  }

  function smoothstep(a, b, v) {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function gyrus(x, y, z, part) {
    const w = 0.55 * noise(x * 1.3 + 7, y * 1.3, z * 1.3);
    const n = noise(x * 5.2 + w, y * 5.2 - w, z * 5.2 + 2.1) + 0.3 * noise(x * 10 + 3, y * 10, z * 10 - w);
    if (part === 2) return smoothstep(0.1, 0.55, Math.abs(Math.sin((y + 0.25 * x) * 34 + 3 * n)));
    if (part === 3) return 0.72;
    let s = smoothstep(0.055, 0.21, Math.abs(n));
    if (part === 0 && y > -0.1) s = Math.min(s, smoothstep(0.015, 0.06, Math.abs(x - (0.02 - 0.28 * (y - 0.45)))));
    return s;
  }

  function region(x, y, part) {
    if (part === 2) return R.cerebellum;
    if (part === 3) return R.stem;
    if (part === 1) return R.temporal;
    if (x < -0.5 - 0.15 * y) return R.occipital;
    return x - (0.02 - 0.28 * (y - 0.45)) > 0 ? R.frontal : R.parietal;
  }

  function snap(p, lift) {
    let x = p[0], y = p[1], z = p[2];
    for (let i = 0; i < 3; i++) {
      const d = brainSdf(x, y, z)[0];
      const n = normal(x, y, z);
      x -= d * n[0];
      y -= d * n[1];
      z -= d * n[2];
    }
    const part = brainSdf(x, y, z)[1];
    const n = normal(x, y, z);
    const s = gyrus(x, y, z, part);
    const sink = (lift || 0) - 0.045 * (1 - s);
    return { p: [x + n[0] * sink, y + n[1] * sink, z + n[2] * sink], s, reg: region(x, y, part), n };
  }

  function buildScaffold(count, seed) {
    const r = rng(seed);
    const pos = new Float32Array(count * 3);
    const nrm = new Float32Array(count * 3);
    const s = new Float32Array(count);
    const reg = new Uint8Array(count);
    const pools = Array.from({ length: REGION_COUNT }, () => []);
    let n = 0;
    for (let guard = 0; n < count && guard < 3.2e6; guard++) {
      const x = -1.06 + r() * 2.1;
      const y = -1.06 + r() * 1.84;
      const z = -0.8 + r() * 1.6;
      const pair = brainSdf(x, y, z);
      const d = pair[0], part = pair[1];
      if (Math.abs(d) > 0.011) continue;
      const g = gyrus(x, y, z, part);
      if (r() > 0.025 + 0.975 * g * g) continue;
      const nn = normal(x, y, z);
      const sink = -0.045 * (1 - g);
      nrm.set(nn, n * 3);
      pos[n * 3] = x + nn[0] * sink;
      pos[n * 3 + 1] = y + nn[1] * sink;
      pos[n * 3 + 2] = z + nn[2] * sink;
      s[n] = g;
      reg[n] = region(x, y, part);
      pools[reg[n]].push(n);
      n++;
    }
    return {
      pos: pos.subarray(0, n * 3),
      nrm: nrm.subarray(0, n * 3),
      s: s.subarray(0, n),
      reg: reg.subarray(0, n),
      pools,
    };
  }

  const cortexPools = new WeakMap();
  function centroidFor(sc, which, g, pj, projects) {
    let pool, band = [0, 1], salt = 0x6d1;
    if (which === "c") {
      pool = cortexPools.get(sc);
      if (!pool) {
        pool = [...sc.pools[R.frontal], ...sc.pools[R.parietal]].sort((a, b) => sc.pos[b * 3] - sc.pos[a * 3]);
        cortexPools.set(sc, pool);
      }
      const pCount = Math.max(1, projects || 1);
      band = [(pj || 0) / pCount, ((pj || 0) + 1) / pCount];
      salt = 0x51;
    } else if (which === "o") {
      pool = sc.pools[R.occipital];
      salt = 0x2a7;
    } else if (which === "a") {
      pool = sc.pools[R.cerebellum];
      salt = 0x3b5;
    } else {
      pool = sc.pools[R.temporal];
    }
    const lo = Math.floor(band[0] * pool.length);
    const hi = Math.max(lo + 1, Math.floor(band[1] * pool.length));
    const idx = pool[(lo + Math.floor(hash(g ^ salt) * (hi - lo))) % pool.length];
    return [sc.pos[idx * 3], sc.pos[idx * 3 + 1], sc.pos[idx * 3 + 2]];
  }

  function layoutSynthetic(rows, sessionProject, projects, sc, t0) {
    const n = rows.length / 4;
    const pos = new Float32Array(n * 3);
    const nrm = new Float32Array(n * 3);
    const kind = new Float32Array(n);
    const ts = new Float32Array(n);
    const reg = new Float32Array(n);
    const s = new Float32Array(n);
    const centroid = new Map();
    const cen = (which, g, pj) => {
      const key = which + g;
      let c = centroid.get(key);
      if (!c) {
        c = centroidFor(sc, which, g, pj || 0, projects);
        centroid.set(key, c);
      }
      return c;
    };

    const lines = [];
    const lineTs = [];
    const link = (a, b, t) => {
      lines.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      lineTs.push(t, t);
    };
    const groupFirstA = new Map();
    const groupFirstB = new Map();

    for (let i = 0; i < n; i++) {
      const id = rows[i * 4];
      const k = rows[i * 4 + 1];
      const t = rows[i * 4 + 2] - t0;
      const g = rows[i * 4 + 3];
      const r = rng(id * 977 + 13);
      let c, sigma, lift;
      if (k <= 3) {
        c = k <= 1 ? cen("c", g, sessionProject[g] || 0) : cen("o", g);
        sigma = k === 1 ? 0.04 : 0.06;
        lift = k === 1 ? -0.025 : k === 2 ? -0.01 : 0.01;
        if (!groupFirstA.has(g)) groupFirstA.set(g, t);
      } else if (k <= 5) {
        c = cen("m", g);
        sigma = 0.055;
        lift = k === 5 ? -0.012 : 0.01;
      } else {
        c = cen("a", g);
        sigma = 0.048;
        lift = k === 7 ? -0.012 : 0.01;
        if (!groupFirstB.has(g)) groupFirstB.set(g, t);
      }
      let sn = snap([c[0] + gauss(r) * sigma, c[1] + gauss(r) * sigma, c[2] + gauss(r) * sigma], lift);
      for (let tries = 0; tries < 3 && sn.s < 0.62; tries++) {
        sn = snap([c[0] + gauss(r) * sigma, c[1] + gauss(r) * sigma, c[2] + gauss(r) * sigma], lift);
      }
      pos.set(sn.p, i * 3);
      nrm.set(sn.n, i * 3);
      kind[i] = k;
      ts[i] = t;
      reg[i] = KIND_REGION[k] === R.frontal ? sn.reg : KIND_REGION[k];
      s[i] = sn.s;
      if ((k === 0 || k === 4 || k === 6) && i % 2 === 0) link(sn.p, c, t);
    }

    const lastOfBucket = new Map();
    for (const [g, t] of [...groupFirstA].sort((a, b) => a[1] - b[1])) {
      const c = centroid.get("c" + g) || centroid.get("o" + g);
      if (!c) continue;
      const pj = sessionProject[g] || 0;
      const prev = lastOfBucket.get(pj);
      if (prev) link(prev, c, t);
      const arch = centroid.get("o" + g);
      const cor = centroid.get("c" + g);
      if (arch && cor) link(cor, arch, t);
      lastOfBucket.set(pj, c);
    }
    let prevB = null;
    for (const [g, t] of [...groupFirstB].sort((a, b) => a[1] - b[1])) {
      const c = centroid.get("a" + g);
      if (!c) continue;
      if (prevB) link(prevB, c, t);
      prevB = c;
    }

    return { pos, nrm, kind, ts, reg, s, lines: Float32Array.from(lines), lineTs: Float32Array.from(lineTs) };
  }

  function bez(a, b, c, t) {
    const u = 1 - t;
    return [
      u * u * a[0] + 2 * u * t * b[0] + t * t * c[0],
      u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
      u * u * a[2] + 2 * u * t * b[2] + t * t * c[2],
    ];
  }

  function buildTracts(sc, perBundle) {
    return BUNDLES.map((b, bi) => {
      const r = rng(500 + bi);
      const out = [];
      const pool = b.regions.flatMap((rg) => sc.pools[rg]);
      for (let k = 0; k < perBundle; k++) {
        const ti = pool[Math.floor(r() * pool.length)];
        const tgt = [sc.pos[ti * 3], sc.pos[ti * 3 + 1], sc.pos[ti * 3 + 2]];
        const phase = r() * Math.PI * 2;
        const amp = 0.04 + r() * 0.04;
        const c1 = [-0.22 + (r() - 0.5) * 0.14, -0.58, (r() - 0.5) * 0.12];
        const c2 = [
          THALAMUS[0] + (tgt[0] - THALAMUS[0]) * 0.3,
          THALAMUS[1] + 0.25 + (tgt[1] - THALAMUS[1]) * 0.4,
          tgt[2] * 0.35,
        ];
        for (let i = 0; i <= STRAND_STEPS; i++) {
          const u = i / STRAND_STEPS;
          const p = u < 0.5 ? bez(b.from, c1, THALAMUS, u * 2) : bez(THALAMUS, c2, tgt, (u - 0.5) * 2);
          const pinch = Math.min(1, Math.abs(u - 0.5) * 3.2);
          const wv = Math.sin(u * 14 + phase) * amp * pinch * (u < 0.5 ? 0.7 : 0.4);
          out.push(p[0] + wv, p[1], p[2] + Math.cos(u * 11 + phase) * amp * pinch * (u < 0.5 ? 0.7 : 0.4));
        }
      }
      return Float32Array.from(out);
    });
  }

  // Purely procedural synthetic rows (random kinds and ages only — zero real data)
  function generateSyntheticData() {
    const r = rng(9137);
    const now = Math.floor(Date.now() / 1000);
    const span = 180 * DAY;
    const count = 5200;
    const projects = 8;
    const rows = [];
    const sp = {};
    const weights = [0.22, 0.38, 0.50, 0.62, 0.74, 0.84, 0.93, 1.0];

    for (let i = 1; i <= count; i++) {
      const u = r();
      let k = 0;
      while (k < 7 && u > weights[k]) k++;
      const age = Math.floor(Math.pow(r(), 1.15) * span);
      const ts = now - span + age;
      let g;
      if (k <= 3) {
        g = 1 + Math.floor(r() * 72);
        if (!(g in sp)) sp[g] = Math.floor(r() * projects);
      } else if (k <= 5) {
        g = 100 + Math.floor(r() * 40);
      } else {
        g = 200 + Math.floor(r() * 34);
      }
      rows.push(i, k, ts, g);
    }
    const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => rows[a * 4 + 2] - rows[b * 4 + 2]);
    const sorted = new Array(rows.length);
    for (let i = 0; i < count; i++) {
      const src = order[i] * 4;
      const dst = i * 4;
      sorted[dst] = rows[src];
      sorted[dst + 1] = rows[src + 1];
      sorted[dst + 2] = rows[src + 2];
      sorted[dst + 3] = rows[src + 3];
    }
    const t0 = sorted[2] - 2 * DAY;
    const tMax = Math.max(DAY, now - t0);
    return { rows: sorted, sp, P: projects, t0, tMax };
  }

  let sharedModel = null;
  function getSharedModel() {
    if (sharedModel) return sharedModel;
    const sc = buildScaffold(28000, 7);
    const tractArrays = buildTracts(sc, 16);
    const synth = generateSyntheticData();
    const L = layoutSynthetic(synth.rows, synth.sp, synth.P, sc, synth.t0);
    const strandLen = (STRAND_STEPS + 1) * 3;
    const strands = tractArrays.map((a) =>
      Array.from({ length: a.length / strandLen }, (_, i) => a.subarray(i * strandLen, (i + 1) * strandLen))
    );
    const tractSegs = tractArrays.map((a) => {
      const segs = [];
      for (let s = 0; s < a.length; s += strandLen) {
        for (let i = 0; i < STRAND_STEPS; i++) {
          for (let j = 0; j < 6; j++) segs.push(a[s + i * 3 + j]);
        }
      }
      return Float32Array.from(segs);
    });
    sharedModel = { sc, L, strands, tractSegs, synth };
    return sharedModel;
  }

  // ---------- matrices (column-major) ----------
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
    }
    return o;
  }
  const persp = (f, asp, n, fa) => {
    const t = 1 / Math.tan(f / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0]);
  };
  const trans = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const rotX = (a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  };
  const rotY = (a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  };

  // ---------- WebGL shaders (GTS Cortex look + cortical surface light waves & silhouette rim) ----------
  const POINT_VS = `
precision highp float;
attribute vec3 aPos, aN;
attribute float aKind, aTs, aReg, aS, aBorn;
uniform mat4 uMVP, uRot;
uniform float uTime, uTl, uTau, uClock, uPx, uDist, uFa, uFb, uGain, uAct;
uniform vec3 uCol[10];
uniform float uSize[10];
uniform float uAlpha[10];
uniform vec3 uWaveO[3];
uniform float uWaveR[3];
uniform float uWaveA[3];
varying vec4 vC;
void main() {
  int k = int(aKind + 0.5);
  if (aTs > uTime || aBorn > uClock) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec4 c = uMVP * vec4(aPos, 1.0);
  gl_Position = c;
  float baseFlash = aTs < -1e8 ? 0.0 : max(uTl * exp(-max(0.0, uTime - aTs) / uTau), exp(-(uClock - aBorn) / 2.5));
  float wave = 0.0;
  if (k < 9) {
    for (int i = 0; i < 3; i++) {
      float wa = uWaveA[i];
      if (wa > 0.001) {
        float dw = length(aPos - uWaveO[i]) - uWaveR[i];
        wave += wa * exp(-(dw * dw) / 0.018);
      }
    }
  }
  float flash = max(baseFlash, min(1.0, wave));
  float size = uSize[k], a = uAlpha[k];
  if (k == 8) a *= mix(0.24, 1.0, aS);
  if (k == 9) { size *= aS; a *= min(1.0, aS); }
  else {
    a *= uGain;
    a *= 0.84 + uAct * 0.52 * max(0.0, sin(uClock * (1.1 + fract(aPos.x * 91.7 + aPos.z * 37.3) * 2.4) + aPos.y * 31.0));
  }
  a *= mix(0.24, 1.0, clamp((uDist + 1.15 - c.w) / 2.25, 0.0, 1.0));
  if (k < 9) {
    float nz = (uRot * vec4(aN, 0.0)).z;
    float facing = mix(0.14, 1.0, smoothstep(-0.22, 0.38, nz));
    float rim = pow(clamp(1.0 - abs(nz), 0.0, 1.0), 2.4) * 0.42 * aS;
    a *= min(1.35, facing + rim);
  }
  if (uFa > -0.5 && k < 9) a *= (abs(aReg - uFa) < 0.5 || abs(aReg - uFb) < 0.5) ? 1.5 : 0.15;
  gl_PointSize = max(1.0, size * (1.0 + 1.15 * flash) * uPx / c.w);
  vC = vec4(mix(uCol[k], uCol[9], min(1.0, flash * 0.92)), min(1.0, a * (1.0 + 1.45 * flash)));
}`;

  const POINT_FS = `
precision mediump float;
varying vec4 vC;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d) * 4.0;
  if (r > 1.0) discard;
  float a = vC.a * (1.0 - r) * (1.0 - r);
  gl_FragColor = vec4(vC.rgb * a, a);
}`;

  const LINE_VS = `
precision highp float;
attribute vec3 aPos;
attribute float aTs;
uniform mat4 uMVP;
uniform float uTime, uDist, uA;
varying float vA;
void main() {
  vec4 c = uMVP * vec4(aPos, 1.0);
  gl_Position = aTs > uTime ? vec4(2.0, 2.0, 2.0, 1.0) : c;
  vA = uA * mix(0.2, 1.0, clamp((uDist + 1.1 - c.w) / 2.2, 0.0, 1.0));
}`;

  const LINE_FS = `
precision mediump float;
uniform vec3 uC;
varying float vA;
void main() { gl_FragColor = vec4(uC * vA, vA); }`;

  const ROOM_VS = `
precision highp float;
attribute vec3 aPos;
attribute float aTs;
uniform mat4 uMVP;
varying vec3 vP;
varying float vK;
void main() {
  gl_Position = uMVP * vec4(aPos, 1.0);
  vP = aPos;
  vK = aTs;
}`;

  const ROOM_FS = `
precision mediump float;
uniform vec3 uC;
uniform float uA, uBrainZ;
varying vec3 vP;
varying float vK;
void main() {
  float d = -vP.z;
  float fog = smoothstep(2.4, 5.2, d) * (1.0 - smoothstep(5.0, 14.0, d));
  float pool = vK > 0.95 ? exp(-(vP.x * vP.x * 0.85 + (d - uBrainZ) * (d - uBrainZ) * 0.35)) * 1.4 : 0.0;
  float a = uA * (vK * fog + pool * smoothstep(2.4, 4.2, d));
  gl_FragColor = vec4(uC * a, a);
}`;

  const FIELDS = {
    aPos: ["pos", 3], aN: ["nrm", 3], aKind: ["kind", 1],
    aTs: ["ts", 1], aReg: ["reg", 1], aS: ["s", 1], aBorn: ["born", 1],
  };

  function filled(n, v) {
    return new Float32Array(n).fill(v);
  }

  function pt(a, i) {
    return [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
  }

  // Minimal Canvas 2D fallback if WebGL is unavailable
  function draw2dFallback(canvas, model) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round((rect.width || 640) * dpr));
    const h = Math.max(1, Math.round((rect.height || 360) * dpr));
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = "#060b09";
    ctx.fillRect(0, 0, w, h);
    const pos = model.sc.pos;
    const scale = Math.min(w, h) * 0.44;
    const cx = w * 0.5, cy = h * 0.52;
    const cosY = Math.cos(HOME.yaw), sinY = Math.sin(HOME.yaw);
    ctx.fillStyle = "rgba(61, 220, 151, 0.72)";
    for (let i = 0; i < pos.length; i += 9) {
      const rx = pos[i] * cosY - pos[i + 2] * sinY;
      const ry = pos[i + 1];
      ctx.fillRect(cx + rx * scale, cy - ry * scale, 1.6 * dpr, 1.6 * dpr);
    }
  }

  function mount(canvas, opts) {
    const options = opts || {};
    const reduce = Boolean(options.reducedMotion);
    const isIntro = Boolean(options.intro);
    const model = getSharedModel();
    const { sc, L, strands, tractSegs, synth } = model;

    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) {
      draw2dFallback(canvas, model);
      return { start() {}, stop() {}, pulse() {}, destroy() {} };
    }

    function compileProgram(vs, fs) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
        gl.attachShader(p, sh);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "program");
      const u = {}, a = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const n = gl.getActiveUniform(p, i).name.replace("[0]", "");
        u[n] = gl.getUniformLocation(p, n);
      }
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) {
        const n = gl.getActiveAttrib(p, i).name;
        a[n] = gl.getAttribLocation(p, n);
      }
      return { p, u, a };
    }

    let PP, LP, RP;
    try {
      PP = compileProgram(POINT_VS, POINT_FS);
      LP = compileProgram(LINE_VS, LINE_FS);
      RP = compileProgram(ROOM_VS, ROOM_FS);
    } catch (e) {
      draw2dFallback(canvas, model);
      return { start() {}, stop() {}, pulse() {}, destroy() {} };
    }

    gl.useProgram(PP.p);
    gl.uniform3fv(PP.u.uCol, new Float32Array(COL.flatMap(hex)));
    gl.uniform1fv(PP.u.uSize, SIZE);
    gl.uniform1fv(PP.u.uAlpha, ALPHA);

    const buf = (arr, usage, existing) => {
      const b = existing || gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, usage || gl.STATIC_DRAW);
      return b;
    };
    function pointSet(o, existing) {
      const set = existing || { b: {} };
      set.n = o.pos.length / 3;
      for (const [attr, [key]] of Object.entries(FIELDS)) {
        set.b[attr] = buf(o[key], gl.DYNAMIC_DRAW, set.b[attr]);
      }
      return set;
    }
    function lineSet(pos, ts, existing) {
      const set = existing || {};
      set.n = pos.length / 3;
      set.pos = buf(pos, gl.STATIC_DRAW, set.pos);
      set.ts = buf(ts, gl.STATIC_DRAW, set.ts);
      return set;
    }

    const nS = sc.s.length;
    const scaffold = pointSet({
      pos: sc.pos, nrm: sc.nrm, kind: filled(nS, 8), ts: filled(nS, -1e9),
      reg: Float32Array.from(sc.reg), s: sc.s, born: filled(nS, -1e9),
    });
    const nD = L.kind.length;
    const dataSet = pointSet({
      pos: L.pos, nrm: L.nrm, kind: L.kind, ts: L.ts,
      reg: L.reg, s: L.s, born: filled(nD, -1e9),
    });
    const linkSet = lineSet(L.lines, L.lineTs);
    const tractSets = tractSegs.map((segs) => lineSet(segs, filled(segs.length / 3, -1e9)));

    const FX_MAX = 2400;
    const fx = { pos: new Float32Array(FX_MAX * 3), s: new Float32Array(FX_MAX) };
    const fxSet = pointSet({
      pos: fx.pos, nrm: new Float32Array(FX_MAX * 3), kind: filled(FX_MAX, 9),
      ts: filled(FX_MAX, -1e9), reg: filled(FX_MAX, -9), s: fx.s, born: filled(FX_MAX, -1e9),
    });

    const ROOM_H = 1.6, ROOM_NEAR = 2.2, ROOM_FAR = 14;
    let roomSet = null, roomAspect = 0;
    function buildRoom(aspect) {
      const H = ROOM_H, W = H * aspect, n = -ROOM_NEAR, f = -ROOM_FAR;
      const pos = [], k = [];
      const quad = (a, b, c, d, w) => {
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        k.push(w, w, w, w, w, w);
      };
      quad([-W, -H, n], [W, -H, n], [W, -H, f], [-W, -H, f], 1);
      quad([-W, H, n], [-W, H, f], [W, H, f], [W, H, n], 0.35);
      quad([-W, -H, n], [-W, -H, f], [-W, H, f], [-W, H, n], 0.6);
      quad([W, -H, n], [W, H, n], [W, H, f], [W, -H, f], 0.6);
      quad([-W, -H, f], [W, -H, f], [W, H, f], [-W, H, f], 0.8);
      roomSet = lineSet(Float32Array.from(pos), Float32Array.from(k), roomSet || undefined);
      roomAspect = aspect;
    }

    // ---------- Cortical surface light waves (3 concurrent expanding wavefronts) ----------
    const waves = [
      { o: [0, 0, 0], start: -10, dur: 1.5, amp: 0 },
      { o: [0, 0, 0], start: -10, dur: 1.5, amp: 0 },
      { o: [0, 0, 0], start: -10, dur: 1.5, amp: 0 },
    ];
    let waveSlot = 0;
    let waveOriginIdx = 0;
    const waveOArr = new Float32Array(9);
    const waveRArr = new Float32Array(3);
    const waveAArr = new Float32Array(3);

    function spawnSurfaceWave(delay, amp) {
      const w = waves[waveSlot % waves.length];
      waveSlot++;
      const orig = WAVE_ORIGINS[waveOriginIdx % WAVE_ORIGINS.length];
      waveOriginIdx++;
      w.o = orig;
      w.start = clock + (delay || 0);
      w.dur = isIntro ? 1.05 : 1.55;
      w.amp = amp || 0.92;
    }

    // ---------- Cortical comets & sparks (travelling inside & across lobes) ----------
    const comets = [];
    const sparks = [];
    function cometTo(tgt, bundle, start, bright) {
      const S = strands[bundle];
      const st = S[Math.floor(Math.random() * S.length)];
      const c2 = [
        THALAMUS[0] + (tgt[0] - THALAMUS[0]) * 0.3,
        THALAMUS[1] + 0.25 + (tgt[1] - THALAMUS[1]) * 0.4,
        tgt[2] * 0.35,
      ];
      comets.push({ mode: "tract", st, c2, tgt, start, dur: isIntro ? 1.05 : 1.9, bright: bright || 0.78 });
      if (comets.length > 90) comets.shift();
    }
    function corticalArc(a, b, start, bright) {
      const mid = [
        (a[0] + b[0]) * 0.52,
        (a[1] + b[1]) * 0.52 + 0.22,
        (a[2] + b[2]) * 0.52,
      ];
      comets.push({ mode: "arc", a, c2: mid, tgt: b, start, dur: isIntro ? 0.85 : 1.35, bright: bright || 0.95 });
      if (comets.length > 90) comets.shift();
    }
    function cometAt(c, u) {
      if (c.mode === "arc") return bez(c.a, c.c2, c.tgt, u);
      if (u >= 0.5) return bez(THALAMUS, c.c2, c.tgt, (u - 0.5) * 2);
      const half = STRAND_STEPS / 2;
      const f = u * 2 * half;
      const i = Math.min(half - 1, Math.floor(f));
      const w = f - i;
      return [
        c.st[i * 3] * (1 - w) + c.st[(i + 1) * 3] * w,
        c.st[i * 3 + 1] * (1 - w) + c.st[(i + 1) * 3 + 1] * w,
        c.st[i * 3 + 2] * (1 - w) + c.st[(i + 1) * 3 + 2] * w,
      ];
    }

    const V = {
      yaw: options.yaw !== undefined ? options.yaw : HOME.yaw,
      pitch: HOME.pitch,
      dist: options.dist !== undefined ? options.dist : HOME.dist,
    };
    let clock = 0;
    let wall = performance.now() / 1000;
    let running = false;
    let alive = true;
    let rafId = 0;
    let pulseTimer = 0;
    let W = 0, H = 0;
    let pulseSeed = 1;

    function tick(pulses) {
      if (!alive || reduce) return;
      spawnSurfaceWave(0, 0.92);
      for (const p of pulses) {
        const which = p.which;
        const bundle = which === "a" ? 2 : which === "m" ? 1 : 0;
        const c = centroidFor(sc, which, p.g, p.pj || 0, synth.P);
        const c2 = centroidFor(sc, p.toWhich || "o", p.g + 13, (p.pj + 2) % synth.P, synth.P);
        corticalArc(c, c2, clock, 0.92);
        if (p.withTract) {
          cometTo(
            [c[0] + (Math.random() - 0.5) * 0.05, c[1] + (Math.random() - 0.5) * 0.05, c[2] + (Math.random() - 0.5) * 0.05],
            bundle,
            clock + 0.12,
            0.55
          );
        }
      }
    }

    function fireSyntheticWave() {
      const regions = ["c", "o", "m", "a"];
      const which = regions[pulseSeed % regions.length];
      const toWhich = regions[(pulseSeed + 2) % regions.length];
      pulseSeed++;
      tick([{
        which,
        toWhich,
        g: 1 + (pulseSeed * 17) % 64,
        pj: pulseSeed % synth.P,
        withTract: pulseSeed % 2 === 0,
      }]);
    }

    const attribsOff = () => {
      for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
    };

    function setUniforms(M, prog, effDist) {
      gl.useProgram(prog.p);
      gl.uniformMatrix4fv(prog.u.uMVP, false, M);
      gl.uniform1f(prog.u.uTime, 1e12);
      gl.uniform1f(prog.u.uDist, effDist);
    }

    function drawLines(set, color, alpha) {
      if (!set || !set.n) return;
      attribsOff();
      gl.uniform3fv(LP.u.uC, hex(color));
      gl.uniform1f(LP.u.uA, alpha);
      gl.bindBuffer(gl.ARRAY_BUFFER, set.pos);
      gl.vertexAttribPointer(LP.a.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(LP.a.aPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, set.ts);
      gl.vertexAttribPointer(LP.a.aTs, 1, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(LP.a.aTs);
      gl.drawArrays(gl.LINES, 0, set.n);
    }

    function drawPoints(set, n) {
      const count = n !== undefined ? n : set && set.n;
      if (!set || !count) return;
      attribsOff();
      for (const [attr, [, size]] of Object.entries(FIELDS)) {
        const loc = PP.a[attr];
        if (loc === undefined || loc < 0) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, set.b[attr]);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(loc);
      }
      gl.drawArrays(gl.POINTS, 0, count);
    }

    function renderFrame(dt) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(canvas.clientWidth * dpr);
      const ch = Math.round(canvas.clientHeight * dpr);
      if (!cw || !ch) return;
      if (cw !== W || ch !== H) {
        W = canvas.width = cw;
        H = canvas.height = ch;
      }

      if (!reduce && dt > 0) {
        clock += dt;
        V.yaw += dt * (isIntro ? 0.45 : 0.16);
        if (L.kind.length && Math.random() < (isIntro ? 3.5 : 1.1) * dt) {
          const i1 = Math.floor(Math.random() * L.kind.length);
          const i2 = Math.floor(Math.random() * L.kind.length);
          corticalArc(pt(L.pos, i1), pt(L.pos, i2), clock, 0.72);
        }
      }

      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const aspect = W / H;
      const cssW = canvas.clientWidth || (W / dpr);
      // Desktop/wide: ~70% of frame height; narrow/portrait: pull back so brain fills ~70% of canvas WIDTH with clean margin
      const effDist = Math.max(V.dist, 4.8 / Math.max(0.45, aspect));

      const P = persp(FOV, aspect, 0.1, 50);
      if (Math.abs(aspect - roomAspect) > 0.01) buildRoom(aspect);
      gl.useProgram(RP.p);
      attribsOff();
      gl.uniformMatrix4fv(RP.u.uMVP, false, P);
      gl.uniform3fv(RP.u.uC, hex("#2f7d5f"));
      gl.uniform1f(RP.u.uA, isIntro ? 0.11 : 0.14);
      gl.uniform1f(RP.u.uBrainZ, effDist);
      gl.bindBuffer(gl.ARRAY_BUFFER, roomSet.pos);
      gl.vertexAttribPointer(RP.a.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(RP.a.aPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, roomSet.ts);
      gl.vertexAttribPointer(RP.a.aTs, 1, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(RP.a.aTs);
      gl.drawArrays(gl.TRIANGLES, 0, roomSet.n);

      const ROT = mul(rotX(V.pitch), rotY(V.yaw));
      const M = mul(P, mul(trans(0, 0, -effDist), mul(ROT, trans(-CENTER[0], -CENTER[1], -CENTER[2]))));
      const act = 0.95;
      const narrowScale = Math.min(1, cssW / 640);
      const gain = cssW < 640 ? 0.65 + 0.35 * narrowScale : 1.0;

      // Update expanding cortical surface waves
      for (let i = 0; i < 3; i++) {
        const w = waves[i];
        waveOArr[i * 3] = w.o[0];
        waveOArr[i * 3 + 1] = w.o[1];
        waveOArr[i * 3 + 2] = w.o[2];
        const u = (clock - w.start) / w.dur;
        if (w.amp > 0 && u >= 0 && u <= 1) {
          waveRArr[i] = u * 2.35;
          const env = Math.sin(u * Math.PI);
          waveAArr[i] = w.amp * env;
        } else {
          waveRArr[i] = 0;
          waveAArr[i] = 0;
        }
      }

      // Draw subtle neural tracts & intra-cortical links FIRST so they sit behind the glowing brain
      setUniforms(M, LP, effDist);
      drawLines(linkSet, COL[0], 0.028 * gain);
      drawLines(tractSets[0], COL[0], 0.03 * gain);
      drawLines(tractSets[1], COL[4], 0.03 * gain);
      drawLines(tractSets[2], COL[6], 0.03 * gain);

      // Update FX buffer (subtle thalamus pulse, cortical arcs, muted trunk comets, landing sparks)
      let n = 0;
      const put = (p, s) => {
        if (n >= FX_MAX) return;
        fx.pos[n * 3] = p[0];
        fx.pos[n * 3 + 1] = p[1];
        fx.pos[n * 3 + 2] = p[2];
        fx.s[n++] = s;
      };
      const beat = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 2.4);
      put(THALAMUS, 1.35 + act * 0.9 * beat);

      for (let i = comets.length - 1; i >= 0; i--) {
        const c = comets[i];
        const u = (clock - c.start) / c.dur;
        if (u < 0) continue;
        if (u >= 1) {
          for (let k = 0; k < 5; k++) {
            sparks.push({
              p: [c.tgt[0] + (Math.random() - 0.5) * 0.05, c.tgt[1] + (Math.random() - 0.5) * 0.05, c.tgt[2] + (Math.random() - 0.5) * 0.05],
              start: clock,
              b: c.bright,
            });
          }
          comets.splice(i, 1);
          continue;
        }
        // Keep tract streaks quieter below the thalamus, bright once inside the cortex
        const stemFade = c.mode === "tract" ? (u < 0.45 ? 0.32 + u : 0.85) : 1.0;
        for (let k = 0; k < 12; k++) {
          const uu = u - k * 0.012;
          if (uu > 0) put(cometAt(c, uu), c.bright * stemFade * Math.pow(1 - k / 12, 1.65));
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const spk = sparks[i];
        const age = clock - spk.start;
        if (age > 2.0) {
          sparks.splice(i, 1);
          continue;
        }
        put(spk.p, spk.b * 0.8 * (1 - age / 2.0));
      }
      if (sparks.length > 500) sparks.splice(0, sparks.length - 500);

      gl.bindBuffer(gl.ARRAY_BUFFER, fxSet.b.aPos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, fx.pos.subarray(0, n * 3));
      gl.bindBuffer(gl.ARRAY_BUFFER, fxSet.b.aS);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, fx.s.subarray(0, n));

      // Scale point projection by real canvas size on narrow screens (no 680px floor bloat) while keeping desktop identical
      const effPxH = cssW < 640 ? H * (1.0 + 0.15 * narrowScale) : Math.max(H, 680 * dpr);
      setUniforms(M, PP, effDist);
      const u = PP.u;
      gl.uniformMatrix4fv(u.uRot, false, ROT);
      gl.uniform1f(u.uTl, 0);
      gl.uniform1f(u.uTau, Math.max(DAY, synth.tMax / 40));
      gl.uniform1f(u.uClock, clock);
      gl.uniform1f(u.uPx, effPxH / (2 * Math.tan(FOV / 2)));
      gl.uniform1f(u.uFa, -1);
      gl.uniform1f(u.uFb, -1);
      gl.uniform1f(u.uGain, gain);
      gl.uniform1f(u.uAct, reduce ? 0 : act);
      gl.uniform3fv(u.uWaveO, waveOArr);
      gl.uniform1fv(u.uWaveR, waveRArr);
      gl.uniform1fv(u.uWaveA, waveAArr);

      drawPoints(scaffold);
      drawPoints(dataSet);
      drawPoints(fxSet, n);
    }

    function loop(ms) {
      if (!running || !alive) {
        rafId = 0;
        return;
      }
      const w = ms / 1000;
      const dt = Math.min(0.05, Math.max(0, w - wall));
      wall = w;
      renderFrame(dt);
      rafId = requestAnimationFrame(loop);
    }

    function start() {
      if (!alive) return;
      if (reduce) {
        renderFrame(0);
        return;
      }
      if (running) return;
      running = true;
      wall = performance.now() / 1000;
      // Launch immediate cortical waves so the first frame already pulses across the hemispheres
      if (isIntro) {
        spawnSurfaceWave(-0.15, 0.98);
        spawnSurfaceWave(0.28, 0.92);
        fireSyntheticWave();
      } else {
        spawnSurfaceWave(-0.1, 0.92);
        fireSyntheticWave();
      }
      if (!pulseTimer && !isIntro) {
        pulseTimer = window.setInterval(fireSyntheticWave, 1400);
      }
      rafId = requestAnimationFrame(loop);
    }

    function stop() {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (pulseTimer) {
        window.clearInterval(pulseTimer);
        pulseTimer = 0;
      }
    }

    function onContextLost(e) {
      e.preventDefault();
      stop();
    }
    function onResize() {
      if (!alive) return;
      if (reduce || !running) renderFrame(0);
    }

    canvas.addEventListener("webglcontextlost", onContextLost);
    window.addEventListener("resize", onResize, { passive: true });

    // Seed crisp initial still frame (with a gentle mid-cortex wave for reduced motion)
    if (reduce) {
      waves[0] = { o: WAVE_ORIGINS[0], start: -0.62, dur: 1.55, amp: 0.72 };
      const cA = centroidFor(sc, "c", 11, 1, synth.P);
      const cB = centroidFor(sc, "o", 27, 3, synth.P);
      corticalArc(cA, cB, -0.55, 0.85);
    }
    renderFrame(0);

    return {
      start,
      stop,
      pulse: fireSyntheticWave,
      destroy() {
        alive = false;
        stop();
        canvas.removeEventListener("webglcontextlost", onContextLost);
        window.removeEventListener("resize", onResize);
        if (options.releaseContext) {
          const ext = gl.getExtension("WEBGL_lose_context");
          if (ext) ext.loseContext();
        }
      },
    };
  }

  window.PortfolioCortex = { mount, cloud: getSharedModel };
})();
