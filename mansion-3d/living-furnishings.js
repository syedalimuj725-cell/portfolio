/* ==========================================================================
   Cozy Furnished Living Room ("living")
   - Warm traditional heritage palette: green-and-cream damask wallpaper,
     cream wainscot panelling, crimson & gold accents, glowing hearth fireplace
     with the Cortex hologram in a niche over the mantel.
   - Statement seating pieces (real proportions, rounded sculptural edges,
     woven boucle & pebble-grain leather PBR with seams & piping):
     * Low sculptural continuous-form curved sofa in the spirit of Pierre
       Paulin (deep forest-green boucle, zero visible legs, stitched channel
       piping, red cushions & draped cream-and-crimson throw).
     * Matching sculpted rounded boucle armchair.
     * Moulded walnut-shell lounge chair & matching ottoman in the spirit of
       Herman Miller's Eames (curved bentwood walnut shells, tufted cognac
       leather cushions, die-cast 5-star & 4-star polished swivel bases).
   - Big layered traditional patterned rug, oval walnut coffee table with
     stacked film books & vintage 35mm film camera, arched brass floor lamp,
     two lit warm table lamps on walnut end tables, tall walnut bookcase with
     books, potted indoor fiddle-leaf plant, floor-length draped curtains.
   - Arranged as ONE cohesive seating group facing the fireplace & Cortex,
     keeping the East door & walking path completely clear and framing sofa,
     chair, rug, fireplace & Cortex together on desktop and 375x812 phone.
   - Low tier drops small props first; static geometry merged in StaticBatcher.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { makeCortexHologram } from "./cortex-hologram.js";
import {
  getLOD,
  makeBeveledBox,
  makeTurnedLeg,
  makeSoftCushion,
  makeCushionPipingGeo,
  makeDrapedCurtain,
  applyBoxUVs,
  createObjectOutlineRim,
} from "./geometry.js";
import {
  createLayeredFabric,
  createLayeredLeather,
} from "./materials.js";
import { createSSSMaterial, createLampCone } from "./effects.js";

// Soft warm cream-and-sage damask wallpaper (uniform real-world tile size, gentle low contrast, more cream)
export function makeDamaskWallpaperTex(lowTier, { creamGround = "#ebe4d2", motifRgb = "82,114,90" } = {}) {
  const s = lowTier ? 128 : 256;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");

  // Warm sunlit cream paper ground with faint vertical linen weave stripes
  ctx.fillStyle = creamGround;
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = `rgba(${motifRgb},0.06)`;
  for (let x = 0; x < s; x += s / 4) {
    ctx.fillRect(x, 0, s * 0.038, s);
  }

  // Delicate low-contrast botanical trellis & medallion motif
  const drawMedallion = (cx, cy, rad) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = `rgba(${motifRgb},0.26)`;
    ctx.lineWidth = Math.max(1.2, s * 0.0085);
    ctx.beginPath();
    ctx.moveTo(0, -rad);
    ctx.quadraticCurveTo(rad * 0.68, -rad * 0.34, rad * 0.74, 0);
    ctx.quadraticCurveTo(rad * 0.68, rad * 0.34, 0, rad);
    ctx.quadraticCurveTo(-rad * 0.68, rad * 0.34, -rad * 0.74, 0);
    ctx.quadraticCurveTo(-rad * 0.68, -rad * 0.34, 0, -rad);
    ctx.stroke();

    ctx.fillStyle = `rgba(${motifRgb},0.19)`;
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * rad * 0.26, Math.sin(a) * rad * 0.26, rad * 0.18, rad * 0.082, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(182,150,94,0.22)";
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawMedallion(s * 0.5, s * 0.5, s * 0.34);
  drawMedallion(0, 0, s * 0.34);
  drawMedallion(s, 0, s * 0.34);
  drawMedallion(0, s, s * 0.34);
  drawMedallion(s, s, s * 0.34);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // Repeat 1x1 because world-metre UVs are applied uniformly to every wall segment in rooms-builder.js
  tex.repeat.set(1, 1);
  tex.needsUpdate = true;
  return tex;
}

// Big traditional layered crimson, forest-green, cream & gold woven medallion rug
function makePatternedRugTex(lowTier) {
  const w = lowTier ? 256 : 512;
  const h = lowTier ? 192 : 384;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Deep heritage crimson field
  ctx.fillStyle = "#6e2323";
  ctx.fillRect(0, 0, w, h);

  // Subtle woven carpet warp/weft grain
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? "rgba(255,235,205,0.05)" : "rgba(20,8,8,0.07)";
    ctx.fillRect(0, y, w, 1);
  }

  // Multi-layered ornamental borders (cream, forest green, antique gold)
  const borders = [
    { inset: 0.03, color: "#284031", lw: 0.045 },
    { inset: 0.075, color: "#dfd3b9", lw: 0.022 },
    { inset: 0.11, color: "#b68c48", lw: 0.014 },
    { inset: 0.145, color: "#243b2c", lw: 0.016 },
  ];
  borders.forEach((b) => {
    const ix = w * b.inset;
    const iy = h * b.inset;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = Math.max(2, h * b.lw);
    ctx.strokeRect(ix, iy, w - ix * 2, h - iy * 2);
  });

  // Border geometric corner rosettes & repeating gold diamonds
  ctx.fillStyle = "#c9a059";
  const stepX = w / 16;
  for (let x = w * 0.10; x <= w * 0.90; x += stepX) {
    [h * 0.052, h * 0.948].forEach((y) => {
      ctx.beginPath();
      ctx.arc(x, y, h * 0.013, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Central layered cream & forest-green traditional medallion
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.fillStyle = "#263f2f";
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.24, h * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#dfd2b4";
  ctx.lineWidth = h * 0.024;
  ctx.stroke();

  ctx.fillStyle = "#7e2a28";
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.14, h * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#c79b52";
  ctx.lineWidth = h * 0.014;
  ctx.stroke();

  // Inner cream starburst
  ctx.fillStyle = "#e6dac0";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * w * 0.06, Math.sin(a) * h * 0.065, w * 0.045, h * 0.018, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Tactile looped boucle upholstery texture + normal map
function makeBoucleMaterial(texLib, highTier, tintHex) {
  const linen = texLib.get("linen", 6, 6);
  return new THREE.MeshPhysicalMaterial({
    map: linen.map,
    normalMap: linen.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: linen.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    color: tintHex,
    sheen: highTier ? 0.92 : 0.40,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(0x9cb3a0),
  });
}

// Thin double-curved moulded bentwood plywood shell (smooth high-poly curvature in BOTH X and Y!)
function makeCurvedShellGeo(width, arcHeight, curveDepthX, thickness, highTier, curveDepthY = 0.062) {
  const segX = highTier ? 28 : 12;
  const segY = highTier ? 20 : 8;
  const geo = new THREE.BoxGeometry(width, arcHeight, thickness, segX, segY, 2);
  const pos = geo.attributes.position;
  const hw = width * 0.5;
  const hh = arcHeight * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / Math.max(0.01, hw); // -1..1
    const ny = y / Math.max(0.01, hh); // -1..1

    // Smooth elliptical corner rounding on outer moulded plywood contour
    const r2 = nx * nx + ny * ny;
    if (r2 > 1.08) {
      const pull = Math.sqrt(1.08 / r2);
      x *= 0.62 + 0.38 * pull;
      y *= 0.62 + 0.38 * pull;
    }

    // Compound saddle/bowl curvature in BOTH horizontal & vertical directions
    const dishX = (1 - nx * nx) * curveDepthX;
    const dishY = (1 - ny * ny) * curveDepthY;
    pos.setXYZ(i, x, y, z - dishX - dishY);
  }
  geo.computeVertexNormals();
  return applyBoxUVs(geo, 1.4);
}

// Smooth sculptural Pierre Paulin-inspired continuous rounded sofa / armchair
// (high-segment continuous wraparound curves, deeper cushion seams, subtle sit-sag, zero stripe steps!)
function addPaulinSeating({
  batcher,
  boucleMat,
  pipingMat,
  highTier,
  x,
  z,
  rotY,
  width,
  depth,
  channels,
}) {
  const mAt = (lx, ly, lz, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Matrix4()
      .makeTranslation(x, 0, z)
      .multiply(new THREE.Matrix4().makeRotationY(rotY))
      .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    if (rz) m.multiply(new THREE.Matrix4().makeRotationZ(rz));
    return m;
  };

  // Smooth continuous low floor-hugging base (high-segment rounded contour — zero visible legs or facets)
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const rOut = Math.min(0.34, hw * 0.46, hd * 0.68);
  const outer = new THREE.Shape();
  outer.moveTo(-hw + rOut, -hd);
  outer.lineTo(hw - rOut, -hd);
  outer.quadraticCurveTo(hw, -hd, hw, -hd + rOut);
  outer.lineTo(hw, hd - rOut);
  outer.quadraticCurveTo(hw, hd, hw - rOut, hd);
  outer.lineTo(-hw + rOut, hd);
  outer.quadraticCurveTo(-hw, hd, -hw, hd - rOut);
  outer.lineTo(-hw, -hd + rOut);
  outer.quadraticCurveTo(-hw, -hd, -hw + rOut, -hd);

  const baseGeo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSegments: highTier ? 7 : 3,
    bevelSize: 0.085,
    bevelThickness: 0.085,
    curveSegments: highTier ? 24 : 10,
  });
  baseGeo.rotateX(Math.PI / 2);
  baseGeo.computeVertexNormals();
  applyBoxUVs(baseGeo, 1.1);
  batcher.add(baseGeo, boucleMat, mAt(0, 0.29, 0), true, true);

  // Ultra-smooth continuous wraparound curved backrest + arms (64x20 tube on high tier -> zero stripe steps!)
  const wrapPts = [];
  const wrapSteps = highTier ? 28 : 12;
  for (let i = 0; i <= wrapSteps; i++) {
    const t = i / wrapSteps;
    const ang = Math.PI * t;
    const px = -Math.cos(ang) * (hw - 0.14);
    const pz = hd * 0.42 - Math.sin(ang) * (depth - 0.34);
    const py = 0.46 + Math.sin(ang) * 0.14;
    wrapPts.push(new THREE.Vector3(px, py, pz));
  }
  const wrapCurve = new THREE.CatmullRomCurve3(wrapPts);
  const wrapTube = new THREE.TubeGeometry(wrapCurve, highTier ? 64 : 20, 0.185, highTier ? 22 : 10, false);
  wrapTube.scale(1.0, 1.38, 1.0);
  wrapTube.computeVertexNormals();
  applyBoxUVs(wrapTube, 1.2);
  batcher.add(wrapTube, boucleMat, mAt(0, -0.14, 0), true, true);

  [-1, 1].forEach((side) => {
    const cap = new THREE.SphereGeometry(0.185, highTier ? 22 : 10, highTier ? 16 : 8);
    cap.scale(1.0, 1.38, 1.0);
    batcher.add(cap, boucleMat, mAt(side * (hw - 0.14), 0.46 * 1.38 - 0.14, hd * 0.42), true, true);
  });

  // Sculpted plush seat lobes with deeper recessed channel seams, soft sit-sag & tailored piping
  const innerW = width - 0.44;
  const gap = 0.024;
  const lobeW = (innerW - gap * (channels - 1)) / channels;
  for (let i = 0; i < channels; i++) {
    const lx = -innerW * 0.5 + lobeW * 0.5 + i * (lobeW + gap);
    batcher.add(
      makeSoftCushion(lobeW, 0.22, depth * 0.72, highTier, { tufted: false, sag: 0.018 }),
      boucleMat,
      mAt(lx, 0.36, 0.08),
      true,
      true
    );
    if (highTier) {
      // Perimeter piping cord hugging each seat cushion edge for deep crisp seam definition
      batcher.add(makeCushionPipingGeo(lobeW, depth * 0.72, 0.007, highTier), pipingMat, mAt(lx, 0.44, 0.08), false, false);
    }
  }

  // Smooth continuous crest piping along the wraparound back
  if (highTier) {
    const pipePts = wrapPts.map((p) => new THREE.Vector3(p.x, p.y * 1.38 - 0.14 + 0.245, p.z));
    const pipeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pipePts), 48, 0.010, 8, false);
    batcher.add(pipeGeo, pipingMat, mAt(0, 0, 0), false, false);
  }
}

// Herman Miller Eames-inspired Moulded Walnut-Shell Lounge Chair & Matching Ottoman
// Smooth plump leather cushions with piping & tuft buttons, thin double-curved shells, proper arms & 5-star base
function addEamesLoungeAndOttoman({
  batcher,
  walnutMat,
  leatherMat,
  pipingMat,
  chromeMat,
  blackMetalMat,
  highTier,
  x,
  z,
  rotY,
}) {
  const mChair = (lx, ly, lz, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Matrix4()
      .makeTranslation(x, 0, z)
      .multiply(new THREE.Matrix4().makeRotationY(rotY))
      .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    if (rz) m.multiply(new THREE.Matrix4().makeRotationZ(rz));
    return m;
  };

  // --- Sleek 5-Star Die-Cast Polished Aluminum Swivel Base (higher radial segments) ---
  batcher.add(new THREE.CylinderGeometry(0.030, 0.034, 0.24, highTier ? 24 : 10), blackMetalMat, mChair(0, 0.20, 0), true, true);
  batcher.add(new THREE.CylinderGeometry(0.050, 0.044, 0.05, highTier ? 24 : 10), chromeMat, mChair(0, 0.10, 0), false, true);
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.3;
    // Sculpted gently curved die-cast tapered leg arm with polished top edge & black underside
    const leg = makeBeveledBox(0.032, 0.024, 0.35, 0.008, highTier);
    batcher.add(leg, chromeMat, mChair(Math.sin(ang) * 0.165, 0.068, Math.cos(ang) * 0.165, 0.18, ang), true, true);
    batcher.add(
      new THREE.CylinderGeometry(0.018, 0.022, 0.018, highTier ? 16 : 8),
      chromeMat,
      mChair(Math.sin(ang) * 0.33, 0.010, Math.cos(ang) * 0.33),
      false,
      true
    );
  }

  // --- Three Thin Double-Curved Moulded Walnut Plywood Shells (15-deg recline) ---
  const seatShell = makeCurvedShellGeo(0.76, 0.56, 0.11, 0.016, highTier, 0.055);
  seatShell.rotateX(-Math.PI / 2);
  batcher.add(seatShell, walnutMat, mChair(0, 0.31, 0.04, -0.24), true, true);

  const lowBackShell = makeCurvedShellGeo(0.78, 0.34, 0.15, 0.016, highTier, 0.058);
  batcher.add(lowBackShell, walnutMat, mChair(0, 0.54, -0.24, -0.34), true, true);

  const headShell = makeCurvedShellGeo(0.74, 0.29, 0.14, 0.016, highTier, 0.052);
  batcher.add(headShell, walnutMat, mChair(0, 0.85, -0.36, -0.34), true, true);

  // Rear die-cast black spine shock-mount brackets bridging headrest & lower back shells
  [-0.20, 0.20].forEach((sx) => {
    batcher.add(makeBeveledBox(0.036, 0.44, 0.020, 0.007, highTier), blackMetalMat, mChair(sx, 0.70, -0.39, -0.34), true, true);
  });

  // --- Smooth Plump Tufted Leather Cushions + Piping Welt + Real Tuft Buttons ---
  const addButtons = (fnM, wC, dC, yB, tx, tz, vertical = false) => {
    if (!highTier) return;
    for (let ix = 0; ix < tx; ix++) {
      const bx = tx === 1 ? 0 : (-0.26 + (ix / (tx - 1)) * 0.52) * wC;
      for (let iz = 0; iz < tz; iz++) {
        const bz = tz === 1 ? 0 : (-0.20 + (iz / (tz - 1)) * 0.40) * dC;
        const btn = new THREE.SphereGeometry(0.014, 12, 8);
        btn.scale(1, 0.55, 1);
        if (vertical) {
          btn.rotateX(Math.PI / 2);
          batcher.add(btn, pipingMat, fnM(bx, bz, yB), false, false);
        } else {
          batcher.add(btn, pipingMat, fnM(bx, yB, bz), false, false);
        }
      }
    }
  };

  // Seat cushion + perimeter piping + 4 leather tuft buttons
  batcher.add(
    makeSoftCushion(0.68, 0.14, 0.52, highTier, { tufted: true, tuftsX: 2, tuftsZ: 2, sag: 0.012 }),
    leatherMat,
    mChair(0, 0.39, 0.06, -0.24),
    true,
    true
  );
  if (highTier) {
    batcher.add(makeCushionPipingGeo(0.68, 0.52, 0.007, highTier), pipingMat, mChair(0, 0.39, 0.06, -0.24), false, false);
    addButtons((bx, by, bz) => mChair(bx, 0.39 + by, 0.06 + bz, -0.24), 0.68, 0.52, 0.056, 2, 2, false);
  }

  // Lower-back & headrest leather cushions + piping + buttons
  batcher.add(
    makeSoftCushion(0.68, 0.30, 0.14, highTier, { tufted: true, tuftsX: 2, tuftsZ: 1 }),
    leatherMat,
    mChair(0, 0.56, -0.15, -0.34),
    true,
    true
  );
  batcher.add(
    makeSoftCushion(0.65, 0.26, 0.13, highTier, { tufted: true, tuftsX: 2, tuftsZ: 1 }),
    leatherMat,
    mChair(0, 0.86, -0.27, -0.34),
    true,
    true
  );
  if (highTier) {
    const pLow = makeCushionPipingGeo(0.68, 0.30, 0.007, highTier);
    pLow.rotateX(Math.PI / 2);
    batcher.add(pLow, pipingMat, mChair(0, 0.56, -0.15, -0.34), false, false);
    const pHead = makeCushionPipingGeo(0.65, 0.26, 0.007, highTier);
    pHead.rotateX(Math.PI / 2);
    batcher.add(pHead, pipingMat, mChair(0, 0.86, -0.27, -0.34), false, false);
    addButtons((bx, by, bz) => mChair(bx, 0.56 + by, -0.15 + bz, -0.34), 0.68, 0.30, 0.058, 2, 1, true);
    addButtons((bx, by, bz) => mChair(bx, 0.86 + by, -0.27 + bz, -0.34), 0.65, 0.26, 0.054, 2, 1, true);
  }

  // Proper curved walnut arm brackets + sculpted padded leather armrests wrapping the shell sides
  [-1, 1].forEach((s) => {
    batcher.add(makeBeveledBox(0.022, 0.14, 0.34, 0.006, highTier), walnutMat, mChair(s * 0.38, 0.44, -0.02, -0.12), true, true);
    batcher.add(
      makeSoftCushion(0.14, 0.09, 0.42, highTier, { tufted: false }),
      leatherMat,
      mChair(s * 0.38, 0.52, -0.02, -0.12),
      true,
      true
    );
  });

  // --- Matching Thin Double-Curved Moulded Walnut-Shell Ottoman on 4-Star Swivel Base ---
  const otDist = 0.76;
  const ox = x + Math.sin(rotY) * otDist;
  const oz = z + Math.cos(rotY) * otDist;
  const mOt = (lx, ly, lz, rx = 0, ry = 0) => {
    const m = new THREE.Matrix4()
      .makeTranslation(ox, 0, oz)
      .multiply(new THREE.Matrix4().makeRotationY(rotY))
      .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    return m;
  };

  batcher.add(new THREE.CylinderGeometry(0.028, 0.032, 0.24, highTier ? 20 : 10), blackMetalMat, mOt(0, 0.18, 0), true, true);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    batcher.add(
      makeBeveledBox(0.030, 0.022, 0.29, 0.007, highTier),
      chromeMat,
      mOt(Math.sin(ang) * 0.135, 0.062, Math.cos(ang) * 0.135, 0.16, ang),
      true,
      true
    );
    batcher.add(
      new THREE.CylinderGeometry(0.016, 0.020, 0.016, highTier ? 14 : 8),
      chromeMat,
      mOt(Math.sin(ang) * 0.27, 0.010, Math.cos(ang) * 0.27),
      false,
      true
    );
  }
  const otShell = makeCurvedShellGeo(0.62, 0.50, 0.085, 0.016, highTier, 0.048);
  otShell.rotateX(-Math.PI / 2);
  batcher.add(otShell, walnutMat, mOt(0, 0.30, 0), true, true);
  batcher.add(
    makeSoftCushion(0.58, 0.13, 0.48, highTier, { tufted: true, tuftsX: 2, tuftsZ: 2, sag: 0.008 }),
    leatherMat,
    mOt(0, 0.39, 0),
    true,
    true
  );
  if (highTier) {
    batcher.add(makeCushionPipingGeo(0.58, 0.48, 0.007, highTier), pipingMat, mOt(0, 0.39, 0), false, false);
    addButtons((bx, by, bz) => mOt(bx, 0.39 + by, bz), 0.58, 0.48, 0.054, 2, 2, false);
  }

  return { otX: ox, otZ: oz };
}

export function buildLivingFurnishings({
  group,
  batcher,
  texLib,
  highTier,
  reducedMotion,
  w,
  d,
  h,
  whiteTrimMat,
  lightOakMat,
  warmWoodMat,
  brassMat,
  charcoalMat,
  ownedTextures,
  interiorLights,
  lampCones,
  sssShades,
  sssWaxes,
  candleFlames,
  anchors,
  accentRims,
  panelHitMeshes,
  addCollider,
  addContactAO,
  addTableLamp,
  makeWaxCandleCluster,
  makeBroadleafPlant,
}) {
  const lod = getLOD(highTier);

  // Rich Living Room material palette (green-and-cream warmth, walnut, cognac leather, crimson accents)
  const darkWalnutMat = new THREE.MeshPhysicalMaterial({
    map: texLib.get("doorwood", 2, 2).map,
    normalMap: texLib.get("doorwood", 2, 2).normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: 0xb68d68,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: highTier ? 0.36 : 0.12,
    clearcoatRoughness: 0.28,
  });
  const creamTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4eee2,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: highTier ? 0.18 : 0.0,
  });
  const marbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xeae5db,
    roughness: 0.22,
    metalness: 0.02,
    clearcoat: highTier ? 0.55 : 0.15,
  });
  const fireboxBrickMat = new THREE.MeshStandardMaterial({
    color: 0x3b2620,
    roughness: 0.94,
  });
  const paulinBoucleMat = makeBoucleMaterial(texLib, highTier, 0x2c4b39); // deep lush forest-green boucle
  const pipingMat = new THREE.MeshStandardMaterial({ color: 0x1d3427, roughness: 0.85 });
  const crimsonVelvetMat = createLayeredFabric(texLib, "velvet", 3, 3, highTier, 0x8e2426);
  const creamLinenMat = createLayeredFabric(texLib, "linen", 3, 3, highTier, 0xefe7d7);
  const cognacLeatherMat = createLayeredLeather(texLib, 2, 2, highTier, 0x9b5a34);
  cognacLeatherMat.normalScale.set(0.24, 0.24); // calm supple aniline leather grain (never rocky!)
  const leatherPipingMat = new THREE.MeshStandardMaterial({ color: 0x5c321a, roughness: 0.42, metalness: 0.04 });
  const polishedChromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dfe6,
    metalness: 0.92,
    roughness: 0.14,
  });
  const blackCastMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d20,
    metalness: 0.65,
    roughness: 0.34,
  });
  const rugTex = makePatternedRugTex(!highTier);
  ownedTextures.push(rugTex);
  const rugMat = new THREE.MeshStandardMaterial({
    map: rugTex,
    normalMap: texLib.get("linen", 10, 8).normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.94,
    metalness: 0.0,
  });

  // =========================================================================
  // 1) BIG LAYERED TRADITIONAL PATTERNED RUG (anchors the whole seating group)
  // =========================================================================
  const rugX = -1.60;
  const rugZ = -1.55;
  const rugW = 5.10;
  const rugD = 4.10;
  const rugMesh = new THREE.Mesh(new THREE.BoxGeometry(rugW, 0.014, rugD), rugMat);
  rugMesh.position.set(rugX, 0.008, rugZ);
  rugMesh.receiveShadow = true;
  group.add(rugMesh);

  // Subtle cream fringe trim along rug ends (high tier)
  if (highTier) {
    [-rugW * 0.5 - 0.04, rugW * 0.5 + 0.04].forEach((fx) => {
      const fr = new THREE.Mesh(new THREE.PlaneGeometry(0.08, rugD - 0.08), creamLinenMat);
      fr.rotation.x = -Math.PI / 2;
      fr.position.set(rugX + fx, 0.009, rugZ);
      group.add(fr);
    });
  }

  // =========================================================================
  // 2) TRADITIONAL FIREPLACE WITH MANTEL + LARGE LIVE CORTEX OVER IT (North wall)
  // =========================================================================
  const fpX = -1.60;
  const fpZ = -d * 0.5 + 0.24; // -4.76 (flush on solid North wall)
  const fpW = 2.26;
  const mantelY = 1.32;

  // Raised honed marble hearth slab & chimney breast projection
  batcher.addAt(makeBeveledBox(fpW + 0.26, 0.075, 0.66, 0.012, highTier), marbleMat, fpX, 0.038, fpZ + 0.16, 0, false, true);
  // Cream chimney breast rising to the ceiling, built around a real niche for the Cortex hologram
  const nicheW = 1.74, nicheY0 = 1.46, nicheY1 = 2.84;
  const brW = fpW + 0.12, brZ = fpZ - 0.11, pierW = (brW - nicheW) * 0.5;
  batcher.addAt(makeBeveledBox(brW, nicheY0, 0.26, 0.014, highTier), creamTrimMat, fpX, nicheY0 * 0.5, brZ, 0, false, true);
  batcher.addAt(makeBeveledBox(brW, h - nicheY1, 0.26, 0.014, highTier), creamTrimMat, fpX, (h + nicheY1) * 0.5, brZ, 0, false, true);
  [-1, 1].forEach((side) => {
    batcher.addAt(makeBeveledBox(pierW, nicheY1 - nicheY0, 0.26, 0.004, highTier), creamTrimMat, fpX + side * (brW - pierW) * 0.5, (nicheY0 + nicheY1) * 0.5, brZ, 0, false, true);
  });
  // Moulded side jamb columns + frieze + projecting mantel shelf
  batcher.addAt(makeBeveledBox(0.38, mantelY - 0.08, 0.34, 0.014, highTier), creamTrimMat, fpX - 0.90, (mantelY - 0.08) * 0.5 + 0.04, fpZ + 0.04, 0, true, true);
  batcher.addAt(makeBeveledBox(0.38, mantelY - 0.08, 0.34, 0.014, highTier), creamTrimMat, fpX + 0.90, (mantelY - 0.08) * 0.5 + 0.04, fpZ + 0.04, 0, true, true);
  batcher.addAt(makeBeveledBox(fpW, 0.28, 0.34, 0.014, highTier), creamTrimMat, fpX, mantelY - 0.16, fpZ + 0.04, 0, true, true);
  batcher.addAt(makeBeveledBox(fpW + 0.24, 0.095, 0.44, 0.016, highTier), creamTrimMat, fpX, mantelY + 0.02, fpZ + 0.08, 0, true, true);
  // Marble inner fireplace surround slip
  batcher.addAt(makeBeveledBox(0.14, 0.96, 0.10, 0.008, highTier), marbleMat, fpX - 0.64, 0.54, fpZ + 0.16, 0, false, true);
  batcher.addAt(makeBeveledBox(0.14, 0.96, 0.10, 0.008, highTier), marbleMat, fpX + 0.64, 0.54, fpZ + 0.16, 0, false, true);
  batcher.addAt(makeBeveledBox(1.42, 0.14, 0.10, 0.008, highTier), marbleMat, fpX, 1.00, fpZ + 0.16, 0, false, true);

  // Dark brick firebox recess, wrought-iron grate, split logs & warm glowing hearth fire!
  const fbBack = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.92), fireboxBrickMat);
  fbBack.position.set(fpX, 0.52, fpZ - 0.06);
  group.add(fbBack);
  batcher.addAt(makeBeveledBox(0.84, 0.04, 0.24, 0.006, highTier), blackCastMat, fpX, 0.13, fpZ + 0.08, 0, false, true);
  const logMat = new THREE.MeshStandardMaterial({ color: 0x3a2315, roughness: 0.95 });
  const log1 = new THREE.CylinderGeometry(0.055, 0.062, 0.62, 10);
  log1.rotateZ(Math.PI / 2);
  batcher.addAt(log1, logMat, fpX - 0.05, 0.19, fpZ + 0.08, 0.18, false, true);
  const log2 = new THREE.CylinderGeometry(0.048, 0.052, 0.54, 10);
  log2.rotateZ(Math.PI / 2);
  batcher.addAt(log2, logMat, fpX + 0.04, 0.22, fpZ + 0.07, -0.22, false, true);

  const emberGlowMat = new THREE.MeshBasicMaterial({ color: 0xff9a36 });
  const fireFlames = [];
  [[-0.14, 0.28, 0.06], [0.0, 0.34, 0.08], [0.15, 0.27, 0.06]].forEach(([fx, fy, fr]) => {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(fr, 10, 8), emberGlowMat);
    fl.scale.set(0.8, 1.85, 0.7);
    fl.position.set(fpX + fx, fy, fpZ + 0.09);
    fl.userData.isCandleFlame = true;
    group.add(fl);
    candleFlames.push(fl);
    fireFlames.push(fl);
  });
  const hearthLight = new THREE.PointLight(0xff9b42, 2.1, 7.5, 1.55);
  hearthLight.position.set(fpX, 0.48, fpZ + 0.45);
  group.add(hearthLight);
  interiorLights.push(hearthLight);

  // Brass mantel accents (mantel clock & brass candlesticks — dropped on low tier)
  if (highTier) {
    batcher.addAt(makeBeveledBox(0.22, 0.18, 0.09, 0.012, highTier), darkWalnutMat, fpX - 0.92, mantelY + 0.155, fpZ + 0.12, 0.12, true, true);
    const dialGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.014, 14);
    dialGeo.rotateX(Math.PI / 2);
    batcher.addAt(dialGeo, brassMat, fpX - 0.92, mantelY + 0.16, fpZ + 0.17, 0.12, false, false);
    const mantelCandles = makeWaxCandleCluster(highTier, sssWaxes);
    mantelCandles.position.set(fpX + 0.92, mantelY + 0.07, fpZ + 0.12);
    group.add(mantelCandles);
    mantelCandles.traverse((c) => { if (c.userData.isCandleFlame) candleFlames.push(c); });
  }

  // --- CORTEX HOLOGRAM: floats out of a dark green niche, thrown up by a brass projector on the mantel ---
  const cX = fpX;
  const cY = (nicheY0 + nicheY1) * 0.5;
  const nicheMat = new THREE.MeshStandardMaterial({ color: 0x0d1f18, roughness: 0.92, metalness: 0 });
  const nicheH = nicheY1 - nicheY0;
  const nicheBack = new THREE.Mesh(new THREE.PlaneGeometry(nicheW, nicheH), nicheMat);
  nicheBack.position.set(cX, cY, fpZ - 0.228);
  nicheBack.receiveShadow = true;
  nicheBack.userData.openPanelRoom = "living";
  group.add(nicheBack);
  if (panelHitMeshes) panelHitMeshes.push(nicheBack);
  [-1, 1].forEach((side) => {
    batcher.addAt(new THREE.BoxGeometry(0.012, nicheH, 0.234), nicheMat, cX + side * (nicheW * 0.5 - 0.004), cY, fpZ - 0.108, 0, false, true);
    batcher.addAt(new THREE.BoxGeometry(nicheW, 0.012, 0.234), nicheMat, cX, cY + side * (nicheH * 0.5 - 0.004), fpZ - 0.108, 0, false, true);
    batcher.addAt(new THREE.BoxGeometry(0.026, nicheH + 0.052, 0.022), brassMat, cX + side * (nicheW * 0.5 + 0.013), cY, fpZ + 0.026, 0, true, true);
    batcher.addAt(new THREE.BoxGeometry(nicheW, 0.026, 0.022), brassMat, cX, cY + side * (nicheH * 0.5 + 0.013), fpZ + 0.026, 0, true, true);
  });

  const projZ = fpZ + 0.18;
  const projY = mantelY + 0.0675;
  batcher.addAt(new THREE.CylinderGeometry(0.135, 0.150, 0.030, 40), brassMat, cX, projY + 0.015, projZ, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.095, 0.120, 0.024, 40), charcoalMat, cX, projY + 0.042, projZ, 0, true, true);
  const hologram = makeCortexHologram({
    base: new THREE.Vector3(cX, projY + 0.058, projZ),
    center: new THREE.Vector3(cX, 2.19, fpZ + 0.30),
    scale: 0.56,
    highTier,
  });
  group.add(hologram.group);

  // Hover outline around the niche
  const cortexRim = createObjectOutlineRim(nicheW + 0.052, nicheH + 0.052, { zOffset: 0, highTier });
  cortexRim.group.position.set(cX, cY, fpZ + 0.040);
  group.add(cortexRim.group);
  if (accentRims) {
    accentRims.push({ rim: cortexRim, hoverTarget: 0, glow: 0 });
  }

  const cortexLight = new THREE.PointLight(0x4be6a6, 0.95, 5.2, 1.75);
  cortexLight.position.set(cX, cY, fpZ + 0.59);
  group.add(cortexLight);
  interiorLights.push(cortexLight);

  addContactAO(group, texLib, fpX, fpZ + 0.15, fpW + 0.45, 0.95, 0.38);
  addCollider(fpX, fpZ + 0.12, fpW + 0.30, 0.85);

  // Brass plate on the mantel frieze, centred under the Cortex hologram
  anchors.plaque = {
    roomId: "living",
    name: "Living room",
    label: "Cortex",
    worldPos: new THREE.Vector3(fpX, mantelY - 0.155, fpZ + 0.225),
    plate: { width: 0.88 },
  };

  // =========================================================================
  // 3) PIERRE PAULIN-INSPIRED SCULPTURAL CURVED SOFA + MATCHING ARMCHAIR
  //    With crimson accent cushions & draped woven throw blanket
  // =========================================================================
  const sfX = -1.72;
  const sfZ = 0.15;
  const sfRot = Math.PI; // faces North directly toward fireplace & Cortex!
  addPaulinSeating({
    batcher,
    boucleMat: paulinBoucleMat,
    pipingMat,
    highTier,
    x: sfX,
    z: sfZ,
    rotY: sfRot,
    width: 2.48,
    depth: 0.96,
    channels: 4,
  });
  addContactAO(group, texLib, sfX, sfZ, 2.75, 1.24, 0.42);
  addCollider(sfX, sfZ, 2.58, 1.08);

  // Plump crimson & cream piped throw cushions nestled into the sofa
  batcher.addAt(makeSoftCushion(0.42, 0.36, 0.16, highTier), crimsonVelvetMat, sfX - 0.80, 0.56, sfZ + 0.16, 0.25, true, true);
  batcher.addAt(makeSoftCushion(0.38, 0.34, 0.15, highTier), creamLinenMat, sfX - 0.46, 0.54, sfZ + 0.20, -0.14, true, true);
  batcher.addAt(makeSoftCushion(0.42, 0.36, 0.16, highTier), crimsonVelvetMat, sfX + 0.76, 0.56, sfZ + 0.16, -0.28, true, true);

  // Soft woven crimson-and-cream throw blanket draped organically across the right arm of the sofa
  const throwGeo = new THREE.PlaneGeometry(0.68, 0.92, highTier ? 12 : 6, highTier ? 14 : 6);
  const tp = throwGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const u = tp.getX(i) / 0.68; // -0.5..0.5
    const v = tp.getY(i) / 0.92; // -0.5..0.5
    // Drape smoothly up over the rounded sofa arm and cascade down the front
    const archY = Math.cos(v * Math.PI) * 0.24;
    const fold = Math.sin(u * 14.0 + v * 5.0) * 0.018;
    tp.setZ(i, archY + fold);
  }
  throwGeo.computeVertexNormals();
  const throwMesh = new THREE.Mesh(throwGeo, crimsonVelvetMat);
  throwMesh.position.set(sfX + 0.94, 0.46, sfZ - 0.08);
  throwMesh.rotation.set(0.32, -0.35, -0.28);
  throwMesh.castShadow = true;
  throwMesh.receiveShadow = true;
  group.add(throwMesh);

  // Matching Pierre Paulin-inspired sculpted rounded boucle armchair (West side of rug, angled toward fireplace)
  const acX = -3.72;
  const acZ = -1.72;
  const acRot = 1.05; // angled NE toward fireplace & coffee table
  addPaulinSeating({
    batcher,
    boucleMat: paulinBoucleMat,
    pipingMat,
    highTier,
    x: acX,
    z: acZ,
    rotY: acRot,
    width: 1.02,
    depth: 0.94,
    channels: 2,
  });
  batcher.addAt(makeSoftCushion(0.36, 0.30, 0.14, highTier), crimsonVelvetMat, acX - 0.10, 0.54, acZ - 0.08, acRot + 0.15, true, true);
  addContactAO(group, texLib, acX, acZ, 1.32, 1.24, 0.40);
  addCollider(acX, acZ, 1.15, 1.10);

  // =========================================================================
  // 4) EAMES-INSPIRED MOULDED WALNUT-SHELL LOUNGE CHAIR + MATCHING OTTOMAN
  //    Turned open 3/4 toward the opening view so compound-curved shells,
  //    tufted cognac leather cushions & ottoman read cleanly together!
  // =========================================================================
  const emX = 0.62;
  const emZ = -2.35;
  const emRot = -0.38; // faces SSW toward sofa & coffee table; shows lush open front-3/4 silhouette from East door!
  const { otX, otZ } = addEamesLoungeAndOttoman({
    batcher,
    walnutMat: darkWalnutMat,
    leatherMat: cognacLeatherMat,
    pipingMat: leatherPipingMat,
    chromeMat: polishedChromeMat,
    blackMetalMat: blackCastMat,
    highTier,
    x: emX,
    z: emZ,
    rotY: emRot,
  });
  addContactAO(group, texLib, emX, emZ, 1.15, 1.15, 0.38);
  addContactAO(group, texLib, otX, otZ, 0.85, 0.80, 0.34);
  addCollider(emX, emZ, 0.98, 0.98);
  addCollider(otX, otZ, 0.72, 0.68);

  // =========================================================================
  // 5) LOW OVAL WALNUT COFFEE TABLE + FILM BOOKS + VINTAGE 35MM FILM CAMERA
  // =========================================================================
  const ctX = -1.62;
  const ctZ = -1.55;
  const ctH = 0.40;
  // Smooth rounded oval walnut top (beveled CylinderGeometry scaled into a graceful oval)
  const ctTop = new THREE.CylinderGeometry(0.76, 0.74, 0.044, highTier ? 36 : 18);
  ctTop.scale(1.0, 1.0, 0.56);
  batcher.addAt(ctTop, darkWalnutMat, ctX, ctH, ctZ, 0, true, true);
  // 4 tapered turned walnut legs + brass stretcher
  [[-0.48, -0.22], [0.48, -0.22], [-0.48, 0.22], [0.48, 0.22]].forEach(([lx, lz]) => {
    batcher.addAt(makeTurnedLeg(ctH - 0.01, 0.022, "tapered", highTier), darkWalnutMat, ctX + lx, 0, ctZ + lz, 0, true, true);
  });
  const ctRail = new THREE.CylinderGeometry(0.010, 0.010, 0.92, 8);
  ctRail.rotateZ(Math.PI / 2);
  batcher.addAt(ctRail, brassMat, ctX, 0.14, ctZ, 0, false, false);
  addContactAO(group, texLib, ctX, ctZ, 1.72, 1.10, 0.38);
  addCollider(ctX, ctZ, 1.56, 0.92);

  // Stack of hardcover film / photography art books on coffee table
  const bookColors = [0x8b2424, 0x264133, 0x1e2b3c, 0xc7a052];
  const bookMats = bookColors.map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.68 }));
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.90 });
  const bkX = ctX - 0.32;
  const bkZ = ctZ + 0.04;
  [
    { w: 0.30, d: 0.23, h: 0.032, y: ctH + 0.038, r: 0.14, m: bookMats[0] },
    { w: 0.26, d: 0.20, h: 0.028, y: ctH + 0.068, r: -0.08, m: bookMats[1] },
    { w: 0.23, d: 0.18, h: 0.024, y: ctH + 0.094, r: 0.22, m: bookMats[3] },
  ].forEach((b) => {
    batcher.addAt(makeBeveledBox(b.w, b.h, b.d, 0.004, highTier), b.m, bkX, b.y, bkZ, b.r, true, true);
    if (highTier) {
      batcher.addAt(new THREE.BoxGeometry(b.w - 0.012, b.h - 0.008, b.d - 0.010), pageMat, bkX + 0.004, b.y, bkZ, b.r, false, false);
    }
  });

  // Vintage 35mm film camera resting beside the books (silver top plate, leatherette body, 50mm lens barrel)
  const camX = ctX + 0.24;
  const camZ = ctZ - 0.04;
  const camY = ctH + 0.022;
  const camRot = -0.58;
  const cM = (lx, ly, lz, rx = 0) => {
    const m = new THREE.Matrix4().makeTranslation(camX, camY, camZ).multiply(new THREE.Matrix4().makeRotationY(camRot));
    m.multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    return m;
  };
  batcher.add(makeBeveledBox(0.145, 0.072, 0.044, 0.006, highTier), blackCastMat, cM(0, 0.036, 0), true, true);
  batcher.add(makeBeveledBox(0.145, 0.020, 0.044, 0.004, highTier), polishedChromeMat, cM(0, 0.076, 0), false, true);
  batcher.add(makeBeveledBox(0.052, 0.024, 0.046, 0.005, highTier), polishedChromeMat, cM(0, 0.092, 0), false, true);
  batcher.add(new THREE.CylinderGeometry(0.029, 0.031, 0.056, highTier ? 16 : 10), blackCastMat, cM(0, 0.042, 0.045, Math.PI / 2), true, true);
  batcher.add(new THREE.CylinderGeometry(0.023, 0.023, 0.006, highTier ? 14 : 8), polishedChromeMat, cM(0, 0.042, 0.073, Math.PI / 2), false, false);
  if (highTier) {
    batcher.add(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 8), polishedChromeMat, cM(-0.048, 0.092, 0), false, false);
    batcher.add(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 8), polishedChromeMat, cM(0.045, 0.092, 0), false, false);
  }

  // Warm glowing wax candles on the coffee table
  const ctCandles = makeWaxCandleCluster(highTier, sssWaxes);
  ctCandles.position.set(ctX + 0.02, ctH + 0.024, ctZ + 0.14);
  group.add(ctCandles);
  ctCandles.traverse((c) => { if (c.userData.isCandleFlame) candleFlames.push(c); });

  // =========================================================================
  // 6) TWO LIT TABLE LAMPS ON SIDE TABLES + ARCHED BRASS FLOOR LAMP (ALL ON!)
  // =========================================================================
  [
    { x: -3.45, z: 0.10 },
    { x:  0.04, z: 0.14 },
  ].forEach((st) => {
    const tTop = new THREE.CylinderGeometry(0.32, 0.30, 0.038, highTier ? 24 : 12);
    batcher.addAt(tTop, darkWalnutMat, st.x, 0.60, st.z, 0, true, true);
    batcher.addAt(makeTurnedLeg(0.58, 0.042, "turned", highTier), darkWalnutMat, st.x, 0, st.z, 0, true, true);
    batcher.addAt(new THREE.CylinderGeometry(0.20, 0.22, 0.032, highTier ? 20 : 10), darkWalnutMat, st.x, 0.018, st.z, 0, false, true);
    addContactAO(group, texLib, st.x, st.z, 0.78, 0.78, 0.34);
    addCollider(st.x, st.z, 0.68, 0.68);
    addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, st.x, 0.62, st.z, 1.04);
    const tblPt = new THREE.PointLight(0xffcf88, 1.25, 6.2, 1.55);
    tblPt.position.set(st.x, 1.04, st.z);
    group.add(tblPt);
    interiorLights.push(tblPt);
  });

  // Arched brushed-brass floor lamp in SW corner arching over the Paulin armchair —
  // 100% clear of the Cortex screen at BOTH 1280x800 and 375x812, smooth 64-seg arc & beveled marble base!
  const flX = -4.32;
  const flZ = -0.15;
  const marbleBasePts = [
    [0.001, 0.0], [0.205, 0.0], [0.205, 0.052], [0.186, 0.072], [0.042, 0.076], [0.032, 0.092], [0.001, 0.092],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  batcher.addAt(new THREE.LatheGeometry(marbleBasePts, lod.lathe), marbleMat, flX, 0, flZ, 0, true, true);
  const arcPts = [
    new THREE.Vector3(flX, 0.09, flZ),
    new THREE.Vector3(flX, 1.38, flZ),
    new THREE.Vector3(flX + 0.16, 2.08, flZ - 0.18),
    new THREE.Vector3(flX + 0.56, 2.24, flZ - 0.48),
    new THREE.Vector3(flX + 0.92, 1.98, flZ - 0.72),
  ];
  batcher.add(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), highTier ? 64 : 20, 0.015, highTier ? 16 : 8, false),
    brassMat,
    null,
    true,
    false
  );
  const flShadeMat = createSSSMaterial("lampshade", highTier, texLib.get("linen", 2, 2));
  sssShades.push(flShadeMat);
  const flShade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.24, lod.lathe, 1, true), flShadeMat);
  flShade.position.set(flX + 0.92, 1.88, flZ - 0.72);
  group.add(flShade);
  const flCone = createLampCone({ topRadius: 0.16, bottomRadius: 0.88, height: 1.55, color: 0xffd28c, opacity: 0.16 });
  flCone.position.set(flX + 0.92, 1.82, flZ - 0.72);
  group.add(flCone);
  lampCones.push(flCone);
  const flPt = new THREE.PointLight(0xffcf88, 1.55, 7.2, 1.5);
  flPt.position.set(flX + 0.92, 1.78, flZ - 0.72);
  group.add(flPt);
  interiorLights.push(flPt);
  addContactAO(group, texLib, flX, flZ, 0.54, 0.54, 0.34);

  // =========================================================================
  // 7) TALL WALNUT BOOKCASE FILLED WITH BOOKS + POTTED INDOOR PLANT
  // =========================================================================
  const bcX = -3.92;
  const bcZ = -d * 0.5 + 0.24;
  const bcW = 1.48;
  const bcH = 2.28;
  const bcD = 0.38;
  batcher.addAt(makeBeveledBox(bcW, bcH, 0.032, 0.008, highTier), darkWalnutMat, bcX, bcH * 0.5, bcZ - bcD * 0.5 + 0.016, 0, false, true);
  batcher.addAt(makeBeveledBox(0.045, bcH, bcD, 0.008, highTier), darkWalnutMat, bcX - bcW * 0.5 + 0.022, bcH * 0.5, bcZ, 0, true, true);
  batcher.addAt(makeBeveledBox(0.045, bcH, bcD, 0.008, highTier), darkWalnutMat, bcX + bcW * 0.5 - 0.022, bcH * 0.5, bcZ, 0, true, true);
  // Moulded crown cap & base plinth
  batcher.addAt(makeBeveledBox(bcW + 0.08, 0.065, bcD + 0.05, 0.010, highTier), darkWalnutMat, bcX, bcH + 0.02, bcZ + 0.01, 0, true, true);
  batcher.addAt(makeBeveledBox(bcW + 0.04, 0.12, bcD + 0.02, 0.008, highTier), darkWalnutMat, bcX, 0.06, bcZ, 0, true, true);

  const shelfYs = [0.46, 0.88, 1.30, 1.72, 2.12];
  const shelfPalette = [0x7d2323, 0x264234, 0x233349, 0x9b6b3a, 0xd4c8ae, 0x523128].map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72 })
  );
  shelfYs.forEach((sy, sIdx) => {
    batcher.addAt(makeBeveledBox(bcW - 0.06, 0.032, bcD - 0.02, 0.005, highTier), darkWalnutMat, bcX, sy, bcZ, 0, true, true);
    // Populate shelves with varied hardcover books (fewer clusters on low tier)
    const count = highTier ? 11 : 5;
    let curX = bcX - bcW * 0.5 + 0.12;
    for (let b = 0; b < count; b++) {
      const bw = highTier ? (0.042 + ((b * 7 + sIdx * 3) % 4) * 0.016) : 0.16;
      const bh = 0.22 + ((b * 5 + sIdx * 2) % 5) * 0.026;
      const bd = 0.22 + ((b + sIdx) % 3) * 0.022;
      if (curX + bw * 0.5 > bcX + bcW * 0.5 - 0.10) break;
      const mat = shelfPalette[(b + sIdx * 2) % shelfPalette.length];
      batcher.addAt(makeBeveledBox(bw, bh, bd, 0.004, highTier), mat, curX + bw * 0.5, sy + 0.016 + bh * 0.5, bcZ + 0.02, 0, false, true);
      curX += bw + (highTier ? 0.008 : 0.035);
      if (b === 5) curX += 0.09; // natural breathing space on shelf
    }
  });
  addContactAO(group, texLib, bcX, bcZ + 0.05, bcW + 0.30, 0.65, 0.38);
  addCollider(bcX, bcZ + 0.05, bcW + 0.16, 0.54);

  // Tall potted indoor fiddle-leaf plant right of the fireplace (uses curved midrib SSS leaves!)
  const plX = 0.52;
  const plZ = -4.25;
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9b5a3c, roughness: 0.78 });
  const potPts = [
    [0.001, 0], [0.165, 0], [0.225, 0.38], [0.248, 0.41], [0.248, 0.45], [0.218, 0.45], [0.205, 0.40], [0.001, 0.40],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  batcher.addAt(new THREE.LatheGeometry(potPts, lod.lathe), potMat, plX, 0, plZ, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.246, 0.246, 0.028, lod.lathe), brassMat, plX, 0.435, plZ, 0, false, true);
  const leafMat = createSSSMaterial("leaf", highTier);
  const plant = makeBroadleafPlant(highTier, leafMat, 1.32);
  plant.position.set(plX, 0.41, plZ);
  group.add(plant);
  addContactAO(group, texLib, plX, plZ, 0.68, 0.68, 0.34);
  addCollider(plX, plZ, 0.58, 0.58);

  // =========================================================================
  // 8) FLOOR-LENGTH RICH CRIMSON VELVET DRAPED CURTAINS ON BRASS RODS
  //    Framing the South & West window bays
  // =========================================================================
  const curtainW = 0.78;
  const curtainH = h - 0.38;
  const curtainY = curtainH * 0.5 + 0.04;
  // South window wall (z = +d/2 - 0.14)
  const sRod = new THREE.CylinderGeometry(0.018, 0.018, 6.4, 10);
  sRod.rotateZ(Math.PI / 2);
  batcher.addAt(sRod, brassMat, 0, h - 0.34, d * 0.5 - 0.16, 0, false, false);
  [-2.82, 2.82].forEach((cx, idx) => {
    const cur = new THREE.Mesh(makeDrapedCurtain(curtainW, curtainH, highTier, idx === 0 ? -1 : 1), crimsonVelvetMat);
    cur.rotation.y = Math.PI;
    cur.position.set(cx, curtainY, d * 0.5 - 0.18);
    cur.userData.noAO = true;
    group.add(cur);
  });
  // West window wall (x = -w/2 + 0.14)
  const wRod = new THREE.CylinderGeometry(0.018, 0.018, 6.4, 10);
  wRod.rotateX(Math.PI / 2);
  batcher.addAt(wRod, brassMat, -w * 0.5 + 0.16, h - 0.34, 0, 0, false, false);
  [-2.82, 2.82].forEach((cz, idx) => {
    const cur = new THREE.Mesh(makeDrapedCurtain(curtainW, curtainH, highTier, idx === 0 ? -1 : 1), crimsonVelvetMat);
    cur.rotation.y = Math.PI / 2;
    cur.position.set(-w * 0.5 + 0.18, curtainY, cz);
    cur.userData.noAO = true;
    group.add(cur);
  });

  // Cream traditional wainscot chair-rail around lower walls (cleanly below the 0.72 m window sills)
  const railY = 0.68;
  batcher.addAt(makeBeveledBox(w, 0.048, 0.045, 0.008, highTier), creamTrimMat, 0, railY, -d * 0.5 + 0.022, 0, false, true);
  batcher.addAt(makeBeveledBox(w, 0.048, 0.045, 0.008, highTier), creamTrimMat, 0, railY,  d * 0.5 - 0.022, 0, false, true);
  batcher.addAt(makeBeveledBox(0.045, 0.048, d, 0.008, highTier), creamTrimMat, -w * 0.5 + 0.022, railY, 0, 0, false, true);

  return { hologram };
}
