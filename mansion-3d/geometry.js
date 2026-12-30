/* ==========================================================================
   High-Poly Architectural Geometry Builders, Build-Time LOD & Static Batcher
   - Beveled hard surfaces (ExtrudeGeometry, zero sharp 90-deg box seams)
   - LatheGeometry turned legs, sculpted lamp bases, balusters, wheels
   - Extruded crown moldings, baseboards, door casings, wainscot, mullions, arches
   - Subdivided tufted soft cushions & gravity-folded draped curtains
   - Sculpted collector coupe silhouette (Ben Rose Auto Pavilion)
   - StaticBatcher merges static meshes per (material, shadow flags) to keep
     draw calls low while pushing high geometric fidelity.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";

export function getLOD(highTier) {
  return highTier
    ? { bevel: 3, curve: 10, lathe: 26, cushion: 8, drapeX: 16, drapeY: 12, arch: 18 }
    : { bevel: 1, curve: 4, lathe: 12, cushion: 4, drapeX: 6, drapeY: 5, arch: 8 };
}

// Re-project clean box UVs onto any geometry so procedural PBR textures never stretch on bevels/extrusions
export function applyBoxUVs(geo, scale = 1.0) {
  const pos = geo.attributes.position;
  let nrm = geo.attributes.normal;
  if (!nrm) {
    geo.computeVertexNormals();
    nrm = geo.attributes.normal;
  }
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * scale;
    const y = pos.getY(i) * scale;
    const z = pos.getZ(i) * scale;
    const nx = Math.abs(nrm.getX(i));
    const ny = Math.abs(nrm.getY(i));
    const nz = Math.abs(nrm.getZ(i));
    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x;
      uvs[i * 2 + 1] = z;
    } else if (nx >= nz) {
      uvs[i * 2] = z;
      uvs[i * 2 + 1] = y;
    } else {
      uvs[i * 2] = x;
      uvs[i * 2 + 1] = y;
    }
  }
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

// Beveled architectural slab/block (centered at origin, exact outer dims w x h x d)
export function makeBeveledBox(w, h, d, radius = 0.015, highTier = true) {
  const lod = getLOD(highTier);
  const r = Math.min(radius, w * 0.24, h * 0.24, d * 0.24);
  const innerW = Math.max(0.004, w - r * 2);
  const innerH = Math.max(0.004, h - r * 2);
  const innerD = Math.max(0.004, d - r * 2);
  const hw = innerW * 0.5;
  const hh = innerH * 0.5;
  const cr = Math.min(r * 0.85, hw * 0.5, hh * 0.5);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerD,
    bevelEnabled: true,
    bevelSegments: lod.bevel,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: Math.max(2, Math.floor(lod.curve * 0.5)),
  });
  geo.translate(0, 0, -innerD * 0.5);
  geo.computeVertexNormals();
  return applyBoxUVs(geo, 0.85);
}

// Extruded architectural molding running along X (centered on X, back flush at Z=0, extending +Z)
export function makeMoldingBar(length, profileKind, highTier = true) {
  const lod = getLOD(highTier);
  const shape = new THREE.Shape();

  if (profileKind === "crown") {
    // Classic stepped cove crown molding
    shape.moveTo(0, 0);
    shape.lineTo(0.085, 0);
    shape.lineTo(0.085, -0.022);
    shape.quadraticCurveTo(0.048, -0.032, 0.044, -0.075);
    shape.lineTo(0.022, -0.095);
    shape.lineTo(0.022, -0.125);
    shape.lineTo(0, -0.125);
    shape.closePath();
  } else if (profileKind === "baseboard") {
    // Stepped ogee baseboard
    shape.moveTo(0, 0);
    shape.lineTo(0.046, 0);
    shape.lineTo(0.046, 0.11);
    shape.quadraticCurveTo(0.044, 0.145, 0.022, 0.155);
    shape.lineTo(0.014, 0.175);
    shape.lineTo(0, 0.175);
    shape.closePath();
  } else if (profileKind === "casing") {
    // Sculpted stepped door casing (width ~0.12, depth ~0.07)
    shape.moveTo(-0.06, 0);
    shape.lineTo(0.06, 0);
    shape.lineTo(0.06, 0.048);
    shape.lineTo(0.035, 0.065);
    shape.lineTo(-0.022, 0.065);
    shape.quadraticCurveTo(-0.045, 0.055, -0.06, 0.038);
    shape.closePath();
  } else {
    // Chamfered window mullion / astragal bar
    shape.moveTo(-0.022, 0);
    shape.lineTo(0.022, 0);
    shape.lineTo(0.022, 0.036);
    shape.lineTo(0.011, 0.054);
    shape.lineTo(-0.011, 0.054);
    shape.lineTo(-0.022, 0.036);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    curveSegments: lod.curve,
  });
  if (profileKind === "casing" || profileKind === "mullion") {
    // Profile in XY (width X, protrusion +Y); rotateX(+pi/2) maps +Y -> +Z (into room) and +Z -> -Y
    geo.rotateX(Math.PI / 2);
    geo.translate(0, length * 0.5, 0);
  } else {
    // Crown/baseboard: profile in XY (protrusion +X, height Y); rotateY(-pi/2) maps +X -> +Z (into room) and +Z -> -X
    geo.rotateY(-Math.PI / 2);
    geo.translate(length * 0.5, 0, 0);
  }
  geo.computeVertexNormals();
  return applyBoxUVs(geo, 1.0);
}

// Raised recessed wainscot panel with beveled bolection frame (centered at X=0, Y=h/2, back at Z=0)
export function makeWainscotSection(spanW, panelH, highTier = true) {
  const parts = [];
  const count = Math.max(2, Math.round(spanW / 1.1));
  const cellW = spanW / count;
  const railH = 0.095;
  const stileW = 0.085;

  // Top & bottom beveled rails
  const topRail = makeBeveledBox(spanW, railH, 0.045, 0.01, highTier);
  topRail.translate(0, panelH - railH * 0.5, 0.022);
  parts.push(topRail);

  const botRail = makeBeveledBox(spanW, railH, 0.042, 0.01, highTier);
  botRail.translate(0, 0.16 + railH * 0.5, 0.021);
  parts.push(botRail);

  // Chair-rail cap molding along top of wainscot
  const cap = makeBeveledBox(spanW, 0.042, 0.072, 0.01, highTier);
  cap.translate(0, panelH + 0.018, 0.036);
  parts.push(cap);

  const innerH = Math.max(0.2, panelH - 0.16 - railH * 2);
  const innerY = 0.16 + railH + innerH * 0.5;

  for (let i = 0; i <= count; i++) {
    const sx = -spanW * 0.5 + i * cellW;
    const stile = makeBeveledBox(stileW, innerH + 0.02, 0.042, 0.008, highTier);
    stile.translate(sx, innerY, 0.021);
    parts.push(stile);

    if (i < count) {
      const px = sx + cellW * 0.5;
      const pw = Math.max(0.18, cellW - stileW - 0.04);
      const panel = makeBeveledBox(pw, innerH - 0.04, 0.026, 0.012, highTier);
      panel.translate(px, innerY, 0.014);
      parts.push(panel);
    }
  }

  return mergeGeometriesList(parts);
}

// Turned LatheGeometry furniture leg (y from 0 at floor to height at top)
export function makeTurnedLeg(height, radius = 0.032, style = "turned", highTier = true) {
  const lod = getLOD(highTier);
  let pts;
  if (style === "tapered") {
    pts = [
      [0.001, 0],
      [radius * 0.65, 0.0],
      [radius * 0.68, height * 0.08],
      [radius * 0.86, height * 0.55],
      [radius * 1.05, height * 0.86],
      [radius * 0.92, height * 0.92],
      [radius * 1.12, height * 0.96],
      [radius * 1.05, height],
      [0.001, height],
    ];
  } else {
    // Classic turned baluster leg with collars & gentle belly
    pts = [
      [0.001, 0],
      [radius * 0.72, 0.0],
      [radius * 0.82, height * 0.06],
      [radius * 0.58, height * 0.14],
      [radius * 0.95, height * 0.28],
      [radius * 1.15, height * 0.52],
      [radius * 0.86, height * 0.74],
      [radius * 0.65, height * 0.82],
      [radius * 1.08, height * 0.88],
      [radius * 0.96, height * 0.94],
      [radius * 1.05, height],
      [0.001, height],
    ];
  }
  const vecs = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, lod.lathe);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted LatheGeometry architectural lamp pedestal & turned baluster stem
export function makeTurnedLampBase(scale = 1.0, highTier = true) {
  const lod = getLOD(highTier);
  const raw = [
    [0.001, 0.0],
    [0.145, 0.0],
    [0.145, 0.018],
    [0.125, 0.032],
    [0.105, 0.048],
    [0.062, 0.065],
    [0.034, 0.095],
    [0.056, 0.155],
    [0.048, 0.215],
    [0.022, 0.255],
    [0.018, 0.345],
    [0.036, 0.362],
    [0.028, 0.382],
    [0.001, 0.385],
  ];
  const vecs = raw.map(([r, y]) => new THREE.Vector2(r * scale, y * scale));
  const geo = new THREE.LatheGeometry(vecs, lod.lathe);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted LatheGeometry wall sconce backplate/cup + arm
export function makeSconceBracket(highTier = true) {
  const lod = getLOD(highTier);
  const cupPts = [
    [0.001, 0.0],
    [0.022, 0.0],
    [0.052, 0.025],
    [0.062, 0.058],
    [0.054, 0.062],
    [0.001, 0.04],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const cup = new THREE.LatheGeometry(cupPts, lod.lathe);
  cup.translate(0, -0.055, 0.09);

  const plate = makeBeveledBox(0.11, 0.25, 0.028, 0.01, highTier);
  const arm = makeBeveledBox(0.024, 0.024, 0.095, 0.006, highTier);
  arm.translate(0, -0.045, 0.048);

  return mergeGeometriesList([plate, arm, cup]);
}

// Soft subdivided upholstered cushion with rounded pillow crown, edge piping & optional tufting dimples
export function makeSoftCushion(w, h, d, highTier = true, { tufted = false, tuftsX = 3, tuftsZ = 1 } = {}) {
  const lod = getLOD(highTier);
  const segX = lod.cushion * 2;
  const segY = Math.max(3, Math.floor(lod.cushion * 0.75));
  const segZ = lod.cushion;
  const geo = new THREE.BoxGeometry(w, h, d, segX, segY, segZ);
  const pos = geo.attributes.position;

  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / hw; // -1..1
    const ny = y / hh;
    const nz = z / hd;

    // Soft pillow rounding (superellipsoid pull-in at corners & edges)
    const edgeDist = Math.hypot(nx, nz);
    const crown = Math.max(0, 1 - (nx * nx * 0.55 + nz * nz * 0.55));
    const roundPull = 1 - 0.14 * Math.pow(Math.min(1.4, edgeDist), 2.4) * Math.abs(ny);

    // Subtle organic fabric crease wave
    const wrinkle = Math.sin(nx * 5.2 + nz * 3.1) * 0.006 + Math.cos(nz * 6.4 - nx * 2.5) * 0.004;

    // Optional upholstery button tufting on top face
    let dimple = 0;
    if (tufted && ny > 0.35) {
      for (let tx = 0; tx < tuftsX; tx++) {
        const cx = tuftsX === 1 ? 0 : -0.58 + (tx / (tuftsX - 1)) * 1.16;
        for (let tz = 0; tz < tuftsZ; tz++) {
          const cz = tuftsZ === 1 ? 0 : -0.45 + (tz / (tuftsZ - 1)) * 0.9;
          const dist = Math.hypot((nx - cx) * (w / Math.max(d, 0.5)), nz - cz);
          dimple += Math.exp(-dist * dist * 16.0) * 0.032;
        }
      }
    }

    x *= roundPull;
    z *= roundPull;
    y = y * (0.86 + 0.24 * crown) + (ny > 0 ? wrinkle - dimple : -wrinkle * 0.5);

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Soft-fold gravity-draped window curtain with pinched header pleats and gentle floor-length flare
export function makeDrapedCurtain(w, h, highTier = true, side = -1) {
  const lod = getLOD(highTier);
  const geo = new THREE.PlaneGeometry(w, h, lod.drapeX, lod.drapeY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x / w) + 0.5;   // 0..1 across width
    const v = 0.5 - (y / h);   // 0 at top rod, 1 at floor hem

    // Tight header pleats loosening gently into fuller folds near hem
    const pleatFreq = 18.0;
    const primary = Math.sin(u * pleatFreq + side * 0.8) * (0.032 + v * 0.032);
    const secondary = Math.sin(u * 31.0 - v * 2.2) * (0.008 + v * 0.012);
    // Subtle tie-back pinch at ~62% down height
    const tieFactor = Math.exp(-Math.pow((v - 0.62) / 0.16, 2));
    const pullX = side * tieFactor * 0.065 * (side < 0 ? u : (1 - u));
    const swayZ = primary + secondary + v * 0.035;

    pos.setXYZ(i, x + pullX, y, swayZ);
  }
  geo.computeVertexNormals();
  return geo;
}

// True semicircular arched window head molding (Filoli Ballroom & Hearst Castle Library)
export function makeArchHead(winW, thickness, depth, highTier = true) {
  const lod = getLOD(highTier);
  const rIn = winW * 0.5;
  const rOut = rIn + thickness;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, 0, Math.PI, false);
  shape.lineTo(-rIn, 0);
  shape.absarc(0, 0, rIn, Math.PI, 0, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: lod.bevel,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    curveSegments: lod.arch,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return applyBoxUVs(geo, 1.0);
}

// Sculpted collector coupe body for Ben Rose Auto Pavilion (curved extruded side profile + bevels)
export function makeSculptedCoupeBody(highTier = true) {
  const lod = getLOD(highTier);
  // Side profile in XY (length along X from -1.85 rear to +1.85 front, height Y above axle)
  const s = new THREE.Shape();
  s.moveTo(-1.82, 0.16);
  s.lineTo(1.82, 0.16);
  s.quadraticCurveTo(1.90, 0.24, 1.84, 0.44); // front splitter & nose
  s.quadraticCurveTo(1.42, 0.56, 0.88, 0.60); // sculpted hood
  s.quadraticCurveTo(0.45, 0.94, 0.02, 1.02); // windshield & roofline
  s.quadraticCurveTo(-0.56, 1.02, -1.08, 0.64); // fastback rear glass
  s.quadraticCurveTo(-1.58, 0.62, -1.86, 0.54); // rear decklid & spoiler lip
  s.quadraticCurveTo(-1.90, 0.34, -1.82, 0.16);
  s.closePath();

  const width = 1.46;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: lod.bevel,
    bevelSize: 0.09,
    bevelThickness: 0.11,
    curveSegments: lod.curve,
  });
  geo.translate(0, 0, -width * 0.5);
  // Align car length along Z axis
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Turned alloy wheel + tire profile (LatheGeometry rotated onto axle)
export function makeSculptedWheel(highTier = true) {
  const lod = getLOD(highTier);
  const pts = [
    [0.001, -0.095],
    [0.18, -0.095],
    [0.24, -0.095],
    [0.285, -0.082],
    [0.295, -0.04],
    [0.295, 0.04],
    [0.285, 0.082],
    [0.24, 0.095],
    [0.19, 0.092],
    [0.18, 0.055], // recessed rim dish
    [0.05, 0.065],
    [0.001, 0.072],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, lod.lathe);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Merge an array of BufferGeometries into one single BufferGeometry and dispose sources
export function mergeGeometriesList(geos) {
  if (!geos.length) return new THREE.BufferGeometry();
  const normalized = [];
  let totalVerts = 0;
  let anyColor = false;

  for (let i = 0; i < geos.length; i++) {
    const raw = geos[i];
    if (!raw || !raw.attributes || !raw.attributes.position) continue;
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) applyBoxUVs(g, 1.0);
    if (g.attributes.color) anyColor = true;
    totalVerts += g.attributes.position.count;
    normalized.push({ g, owned: g !== raw, raw });
  }

  const posOut = new Float32Array(totalVerts * 3);
  const nrmOut = new Float32Array(totalVerts * 3);
  const uvOut = new Float32Array(totalVerts * 2);
  const colOut = anyColor ? new Float32Array(totalVerts * 3) : null;

  let offset = 0;
  for (let i = 0; i < normalized.length; i++) {
    const { g, owned, raw } = normalized[i];
    const count = g.attributes.position.count;
    posOut.set(g.attributes.position.array, offset * 3);
    nrmOut.set(g.attributes.normal.array, offset * 3);
    uvOut.set(g.attributes.uv.array, offset * 2);
    if (colOut) {
      if (g.attributes.color) {
        colOut.set(g.attributes.color.array, offset * 3);
      } else {
        colOut.fill(1.0, offset * 3, (offset + count) * 3);
      }
    }
    offset += count;
    if (owned) g.dispose();
    raw.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(posOut, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(nrmOut, 3));
  merged.setAttribute("uv", new THREE.Float32BufferAttribute(uvOut, 2));
  if (colOut) merged.setAttribute("color", new THREE.Float32BufferAttribute(colOut, 3));
  merged.computeBoundingSphere();
  return merged;
}

// StaticBatcher: groups static architectural parts by (material, castShadow, receiveShadow)
// and emits ONE merged Mesh per bucket so high-poly rooms render in ~10-15 draw calls!
export class StaticBatcher {
  constructor() {
    this.buckets = new Map();
    this._matIds = new WeakMap();
    this._nextMatId = 1;
  }

  _idFor(mat) {
    let id = this._matIds.get(mat);
    if (!id) {
      id = this._nextMatId++;
      this._matIds.set(mat, id);
    }
    return id;
  }

  add(geo, material, matrix = null, castShadow = false, receiveShadow = true) {
    if (!geo || !material) return;
    if (matrix) geo.applyMatrix4(matrix);
    const key = `${this._idFor(material)}:${castShadow ? 1 : 0}:${receiveShadow ? 1 : 0}`;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { material, castShadow, receiveShadow, geos: [] };
      this.buckets.set(key, bucket);
    }
    bucket.geos.push(geo);
  }

  addAt(geo, material, x, y, z, rotY = 0, castShadow = false, receiveShadow = true) {
    if (rotY !== 0) geo.rotateY(rotY);
    if (x !== 0 || y !== 0 || z !== 0) geo.translate(x, y, z);
    this.add(geo, material, null, castShadow, receiveShadow);
  }

  flush(parent) {
    for (const bucket of this.buckets.values()) {
      if (!bucket.geos.length) continue;
      const merged = mergeGeometriesList(bucket.geos);
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      parent.add(mesh);
    }
    this.buckets.clear();
  }
}
