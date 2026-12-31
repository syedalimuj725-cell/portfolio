/* ==========================================================================
   Furnished Gallery, Garden & Observatory (Original High-Poly Pieces)
   - Gallery: proper upholstered museum bench (sculpted walnut plinth, fluted
     turned legs with brass ferrules, smooth deeply-tufted burgundy velvet
     multi-channel cushion with piping & rolled bolsters), brass museum picture
     lights over the enlarged North-wall film prints, pedestal plinths with
     archival portfolio box & medium-format camera, woven gallery rug border.
   - Garden: curved slatted warm-teak & woven-wicker conservatory armchairs
     with piped linen cushions, round teak garden table with ceramic pitcher,
     turned terracotta & glazed pots, sculpted long-spout brass watering can,
     and much denser multi-species botanical planting (curved midrib broadleafs,
     arching ferns, flowering hydrangeas, trailing ivy) with SSS leaf glow.
   - Observatory: turned brass & walnut refractor telescope on splayed wooden
     tripod aimed at the North sky window, cozy walnut daybed with tufted deep-
     indigo velvet mattress, bolsters & draped cream throw, framed antique
     celestial star map on the South wall, brass armillary sphere on side table
     with reading lamp & stacked astronomy volumes, circular woven rug.
   - Static parts merged in StaticBatcher; low tier drops small props first.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import {
  getLOD,
  makeBeveledBox,
  makeTurnedLeg,
  makeSoftCushion,
  makeCushionPipingGeo,
  applyBoxUVs,
} from "./geometry.js";
import {
  createLayeredFabric,
  createLayeredLeather,
} from "./materials.js";
import { createSSSMaterial, createLampCone } from "./effects.js";

// Woven rattan/wicker cane texture for Garden conservatory seating
function makeWickerTex(lowTier) {
  const s = lowTier ? 64 : 128;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#8a6842";
  ctx.fillRect(0, 0, s, s);
  const step = s / 8;
  for (let y = 0; y < s; y += step) {
    for (let x = 0; x < s; x += step) {
      const alt = ((Math.round(x / step) + Math.round(y / step)) & 1) === 0;
      ctx.fillStyle = alt ? "#c49c68" : "#a67e4d";
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
      ctx.fillStyle = "rgba(48,30,14,0.22)";
      ctx.fillRect(x, y, step, 1.5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

// Original drawn antique celestial star map for Observatory South wall
function makeStarMapTex(lowTier) {
  const w = lowTier ? 256 : 512;
  const h = lowTier ? 192 : 384;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Deep midnight-indigo celestial parchment background
  ctx.fillStyle = "#111b2d";
  ctx.fillRect(0, 0, w, h);

  // Subtle brass outer border & corner compass ticks
  ctx.strokeStyle = "#c9a45c";
  ctx.lineWidth = Math.max(2, h * 0.012);
  ctx.strokeRect(w * 0.04, h * 0.05, w * 0.92, h * 0.90);
  ctx.lineWidth = 1;
  ctx.strokeRect(w * 0.06, h * 0.075, w * 0.88, h * 0.85);

  // Twin celestial hemispheres (Northern & Southern sky circles)
  const rad = h * 0.34;
  const centers = [w * 0.31, w * 0.69];
  const cy = h * 0.50;
  let seed = 3191;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  centers.forEach((cx) => {
    ctx.fillStyle = "#17253d";
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Right-ascension spokes & declination rings
    ctx.strokeStyle = "rgba(204,168,98,0.28)";
    ctx.lineWidth = 1;
    [0.33, 0.66, 1.0].forEach((k) => {
      ctx.beginPath();
      ctx.arc(cx, cy, rad * k, 0, Math.PI * 2);
      ctx.stroke();
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      ctx.stroke();
    }

    // Golden ecliptic dashed ellipse
    ctx.strokeStyle = "rgba(226,184,104,0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad * 0.86, rad * 0.58, 0.25, 0, Math.PI * 2);
    ctx.stroke();

    // Original constellation lines + bright stars
    const stars = [];
    for (let s = 0; s < 38; s++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * rad * 0.92;
      stars.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, mag: 1.2 + rnd() * 2.2 });
    }
    ctx.strokeStyle = "rgba(222,200,152,0.45)";
    ctx.lineWidth = 1;
    for (let s = 0; s < stars.length - 1; s += 3) {
      ctx.beginPath();
      ctx.moveTo(stars[s].x, stars[s].y);
      ctx.lineTo(stars[s + 1].x, stars[s + 1].y);
      if (s + 2 < stars.length) ctx.lineTo(stars[s + 2].x, stars[s + 2].y);
      ctx.stroke();
    }
    stars.forEach((st) => {
      ctx.fillStyle = st.mag > 2.6 ? "#fff6dc" : "#d8c9a0";
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.mag * (lowTier ? 0.65 : 1.0), 0, Math.PI * 2);
      ctx.fill();
    });
  });

  // Fine serif chart caption
  ctx.fillStyle = "#e0c283";
  ctx.font = `600 ${Math.round(h * 0.045)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.fillText("CELESTIAL HEMISPHERES", w * 0.5, h * 0.91);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ===========================================================================
// 1) GALLERY FURNISHINGS
//    Proper upholstered museum bench, brass picture lights, archival display
// ===========================================================================
export function buildGalleryFurnishings({
  group,
  batcher,
  texLib,
  highTier,
  w,
  d,
  brassMat,
  lightOakMat,
  lampCones,
  addCollider,
  addContactAO,
}) {
  const lod = getLOD(highTier);

  const darkWalnutMat = new THREE.MeshPhysicalMaterial({
    map: texLib.get("doorwood", 2, 2).map,
    normalMap: texLib.get("doorwood", 2, 2).normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    color: 0xb08762,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: highTier ? 0.36 : 0.14,
  });
  const burgundyVelvetMat = createLayeredFabric(texLib, "velvet", 3, 3, highTier, 0x6f2228);
  const pipingMat = new THREE.MeshStandardMaterial({ color: 0x4a161a, roughness: 0.80 });
  const linenMat = createLayeredFabric(texLib, "linen", 4, 4, highTier, 0xeae2d2);
  const creamMarbleMat = new THREE.MeshPhysicalMaterial({ color: 0xede8de, roughness: 0.24, clearcoat: highTier ? 0.45 : 0.15 });
  const camBlackMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.34, metalness: 0.60 });
  const camSilverMat = new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.18, metalness: 0.90 });

  // --- Proper Sculpted Upholstered Gallery Bench (centered facing North film wall!) ---
  const bx = 0.0;
  const bz = 0.35;
  const bLen = 2.68; // runs East-West facing the North film wall!
  const bDep = 0.86;
  // Sculpted beveled walnut apron frame + lower brass stretcher rail
  batcher.addAt(makeBeveledBox(bLen, 0.085, bDep, 0.018, highTier), darkWalnutMat, bx, 0.36, bz, 0, true, true);
  // 6 fluted turned walnut legs with gleaming brushed-brass foot ferrules
  [-1.14, 0.0, 1.14].forEach((ox) => {
    [-0.31, 0.31].forEach((oz) => {
      batcher.addAt(makeTurnedLeg(0.35, 0.028, "turned", highTier), darkWalnutMat, bx + ox, 0, bz + oz, 0, true, true);
      batcher.addAt(new THREE.CylinderGeometry(0.020, 0.018, 0.065, highTier ? 16 : 8), brassMat, bx + ox, 0.032, bz + oz, 0, false, true);
    });
  });
  const stretcher = new THREE.CylinderGeometry(0.012, 0.012, bLen - 0.36, highTier ? 14 : 8);
  stretcher.rotateZ(Math.PI / 2);
  batcher.addAt(stretcher, brassMat, bx, 0.14, bz, 0, false, false);

  // Smooth plump multi-section tufted burgundy-velvet bench seat + tailored piping welt + tuft buttons
  const secCount = 3;
  const gap = 0.018;
  const secW = (bLen - 0.08 - gap * (secCount - 1)) / secCount;
  for (let i = 0; i < secCount; i++) {
    const sx = bx - (bLen - 0.08) * 0.5 + secW * 0.5 + i * (secW + gap);
    batcher.addAt(
      makeSoftCushion(secW, 0.17, bDep - 0.04, highTier, { tufted: true, tuftsX: 2, tuftsZ: 2, sag: 0.010 }),
      burgundyVelvetMat,
      sx,
      0.47,
      bz,
      0,
      true,
      true
    );
    if (highTier) {
      batcher.addAt(makeCushionPipingGeo(secW, bDep - 0.04, 0.008, highTier), pipingMat, sx, 0.47, bz, 0, false, false);
      // 4 velvet-covered upholstery buttons per cushion
      [-0.22, 0.22].forEach((tx) => {
        [-0.18, 0.18].forEach((tz) => {
          const btn = new THREE.SphereGeometry(0.014, 12, 8);
          btn.scale(1, 0.55, 1);
          batcher.addAt(btn, pipingMat, sx + tx * secW, 0.538, bz + tz * (bDep - 0.04), 0, false, false);
        });
      });
    }
  }
  // Two cylindrical rolled velvet end bolsters resting cleanly on the bench ends
  [-bLen * 0.5 + 0.16, bLen * 0.5 - 0.16].forEach((ox) => {
    const bol = new THREE.CylinderGeometry(0.095, 0.095, bDep - 0.14, highTier ? 24 : 10);
    bol.rotateX(Math.PI / 2);
    batcher.addAt(bol, burgundyVelvetMat, bx + ox, 0.61, bz, 0, true, true);
    if (highTier) {
      [-1, 1].forEach((e) => {
        const cap = new THREE.SphereGeometry(0.095, 14, 10);
        cap.scale(1, 1, 0.35);
        batcher.addAt(cap, pipingMat, bx + ox, 0.61, bz + e * (bDep - 0.14) * 0.5, 0, false, false);
      });
    }
  });
  addContactAO(group, texLib, bx, bz, bLen + 0.45, bDep + 0.45, 0.38);
  addCollider(bx, bz, bLen + 0.18, bDep + 0.18);

  // --- Dedicated Brass Museum Picture Lights along the North film gallery wall ---
  const wallZ = -d * 0.5;
  [-2.7, 0, 2.7].forEach((px) => {
    const py = 3.14; // above the tallest prints
    batcher.addAt(makeBeveledBox(0.14, 0.075, 0.032, 0.008, highTier), brassMat, px, py, wallZ + 0.018, 0, false, true);
    const armPts = [
      new THREE.Vector3(px, py, wallZ + 0.03),
      new THREE.Vector3(px, py + 0.07, wallZ + 0.16),
      new THREE.Vector3(px, py + 0.03, wallZ + 0.30),
    ];
    batcher.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(armPts), highTier ? 16 : 8, 0.008, 8, false), brassMat, null, false, false);
    const hood = new THREE.CylinderGeometry(0.028, 0.028, 0.56, highTier ? 16 : 8);
    hood.rotateZ(Math.PI / 2);
    batcher.addAt(hood, brassMat, px, py + 0.02, wallZ + 0.30, 0, true, false);
    const cone = createLampCone({ topRadius: 0.10, bottomRadius: 0.72, height: 1.65, color: 0xffe4b5, opacity: 0.12 });
    cone.position.set(px, py, wallZ + 0.28);
    group.add(cone);
    lampCones.push(cone);
  });

  // --- Sculpted Gallery Display Pedestals (archival print portfolio box + medium-format camera) ---
  // Placed cleanly in NW and NE corners — clear of prints, East door & West window!
  const p1X = -4.62, p1Z = -5.22;
  batcher.addAt(makeBeveledBox(0.54, 1.02, 0.54, 0.014, highTier), creamMarbleMat, p1X, 0.51, p1Z, 0, true, true);
  batcher.addAt(makeBeveledBox(0.58, 0.04, 0.58, 0.010, highTier), darkWalnutMat, p1X, 1.03, p1Z, 0, false, true);
  // Vintage medium-format film camera displayed on pedestal
  batcher.addAt(makeBeveledBox(0.14, 0.13, 0.16, 0.010, highTier), camBlackMat, p1X, 1.115, p1Z, 0.42, true, true);
  const mfLens = new THREE.CylinderGeometry(0.044, 0.046, 0.085, highTier ? 18 : 10);
  mfLens.rotateX(Math.PI / 2);
  batcher.addAt(mfLens, camSilverMat, p1X + 0.04, 1.115, p1Z + 0.09, 0.42, true, true);
  addContactAO(group, texLib, p1X, p1Z, 0.78, 0.78, 0.34);
  addCollider(p1X, p1Z, 0.66, 0.66);

  const p2X = 4.62, p2Z = -5.22;
  batcher.addAt(makeBeveledBox(0.56, 0.94, 0.56, 0.014, highTier), creamMarbleMat, p2X, 0.47, p2Z, 0, true, true);
  batcher.addAt(makeBeveledBox(0.46, 0.075, 0.36, 0.008, highTier), linenMat, p2X, 0.98, p2Z, -0.18, true, true);
  if (highTier) {
    batcher.addAt(makeBeveledBox(0.36, 0.032, 0.28, 0.006, highTier), burgundyVelvetMat, p2X - 0.02, 1.035, p2Z + 0.01, -0.06, false, true);
  }
  addContactAO(group, texLib, p2X, p2Z, 0.78, 0.78, 0.34);
  addCollider(p2X, p2Z, 0.66, 0.66);
}

// ===========================================================================
// 2) GARDEN FURNISHINGS
//    Curved teak & wicker seating, terracotta pots, brass watering can,
//    and lush multi-species botanical planting beds (SSS midrib leaves!)
// ===========================================================================
export function buildGardenFurnishings({
  group,
  batcher,
  texLib,
  highTier,
  w,
  d,
  h,
  whiteTrimMat,
  lightOakMat,
  brassMat,
  ownedTextures,
  lampCones,
  sssShades,
  addCollider,
  addContactAO,
  addTableLamp,
  makeBroadleafPlant,
  makeSoftFern,
  makeFloweringShrub,
}) {
  const lod = getLOD(highTier);

  const teakMat = new THREE.MeshPhysicalMaterial({
    map: texLib.get("doorwood", 2, 2).map,
    normalMap: texLib.get("doorwood", 2, 2).normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: 0xc89a68,
    roughness: 0.48,
    metalness: 0.02,
  });
  const wickerTex = makeWickerTex(!highTier);
  ownedTextures.push(wickerTex);
  const wickerMat = new THREE.MeshStandardMaterial({
    map: wickerTex,
    normalMap: texLib.get("linen", 5, 5).normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.86,
  });
  const creamCushionMat = createLayeredFabric(texLib, "linen", 3, 3, highTier, 0xf2ebe0);
  const sagePillowMat = createLayeredFabric(texLib, "linen", 3, 3, highTier, 0x6f8b70);
  const terraMat = new THREE.MeshStandardMaterial({ color: 0xb26644, roughness: 0.78 });
  const glazePotMat = new THREE.MeshPhysicalMaterial({ color: 0x3b6052, roughness: 0.24, clearcoat: highTier ? 0.75 : 0.25 });
  const ceramicPitcherMat = new THREE.MeshPhysicalMaterial({ color: 0xf1ece2, roughness: 0.20, clearcoat: 0.65 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x382b20, roughness: 0.96 });

  // Curved SSS botanical leaf materials (varied lush greens!)
  const broadLeafMat = createSSSMaterial("leaf", highTier);
  broadLeafMat.color.setHex(0x3f703d);
  const fernLeafMat = createSSSMaterial("leaf", highTier);
  fernLeafMat.color.setHex(0x528046);
  const shrubLeafMat = createSSSMaterial("leaf", highTier);
  shrubLeafMat.color.setHex(0x365e38);

  // Conservatory overhead white rafters
  for (let i = -2; i <= 2; i++) {
    batcher.addAt(makeBeveledBox(w - 0.2, 0.12, 0.10, 0.012, highTier), whiteTrimMat, 0, h - 0.10, i * 2.0);
  }

  // --- Curved Slatted-Teak & Woven-Wicker Conservatory Armchairs (2 chairs + round teak table) ---
  function addConservatoryChair(cx, cz, rotY) {
    const mAt = (lx, ly, lz, rx = 0, ry = 0) => {
      const m = new THREE.Matrix4().makeTranslation(cx, 0, cz).multiply(new THREE.Matrix4().makeRotationY(rotY));
      m.multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
      if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
      if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
      return m;
    };
    // 4 tapered warm-teak legs + beveled teak frame
    [[-0.31, -0.28], [0.31, -0.28], [-0.31, 0.28], [0.31, 0.28]].forEach(([lx, lz]) => {
      batcher.add(makeTurnedLeg(0.39, 0.022, "tapered", highTier), teakMat, mAt(lx, 0, lz), true, true);
    });
    batcher.add(makeBeveledBox(0.70, 0.052, 0.64, 0.012, highTier), teakMat, mAt(0, 0.38, 0), true, true);

    // Sculpted curved continuous wicker backrest & arms wrapping around the teak frame
    const backPts = [];
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI * (i / 14);
      backPts.push(new THREE.Vector3(-Math.cos(a) * 0.34, 0.56 + Math.sin(a) * 0.18, 0.18 - Math.sin(a) * 0.48));
    }
    const backTube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(backPts), highTier ? 32 : 14, 0.042, highTier ? 14 : 6, false);
    backTube.scale(1.0, 2.2, 1.0);
    batcher.add(backTube, wickerMat, mAt(0, -0.58, 0), true, true);

    // Curved teak top rail crowning the wicker back
    const railPts = backPts.map((p) => new THREE.Vector3(p.x, (p.y * 2.2 - 0.58) + 0.09, p.z));
    batcher.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), highTier ? 32 : 14, 0.022, highTier ? 12 : 6, false), teakMat, mAt(0, 0, 0), true, true);

    // Plush smooth linen seat & back pillows + sage accent cushion
    batcher.add(makeSoftCushion(0.60, 0.14, 0.56, highTier, { sag: 0.010 }), creamCushionMat, mAt(0, 0.46, 0.03), true, true);
    batcher.add(makeSoftCushion(0.54, 0.36, 0.13, highTier), creamCushionMat, mAt(0, 0.68, -0.17, -0.18), true, true);
    batcher.add(makeSoftCushion(0.32, 0.26, 0.11, highTier), sagePillowMat, mAt(0.10, 0.62, -0.07, -0.12, -0.25), true, true);

    addContactAO(group, texLib, cx, cz, 0.98, 0.98, 0.34);
    addCollider(cx, cz, 0.84, 0.84);
  }

  // Seating group placed in East-Center sunny zone (100% clear of South door & West photo wall!)
  addConservatoryChair(0.95, 0.95, -0.82);
  addConservatoryChair(1.95, -0.75, -2.05);

  // Round slatted-teak garden coffee table between the chairs with ceramic water pitcher
  const gtX = 0.65;
  const gtZ = -0.35;
  batcher.addAt(new THREE.CylinderGeometry(0.46, 0.45, 0.036, lod.lathe), teakMat, gtX, 0.46, gtZ, 0, true, true);
  [0, 1, 2, 3].forEach((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    batcher.addAt(makeTurnedLeg(0.45, 0.020, "tapered", highTier), teakMat, gtX + Math.cos(a) * 0.30, 0, gtZ + Math.sin(a) * 0.30, 0, true, true);
  });
  // Turned ceramic pitcher on the garden table
  const pitPts = [
    [0.001, 0], [0.068, 0], [0.088, 0.08], [0.056, 0.18], [0.066, 0.22], [0.052, 0.22], [0.044, 0.17], [0.001, 0.17],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  batcher.addAt(new THREE.LatheGeometry(pitPts, highTier ? 24 : 10), ceramicPitcherMat, gtX - 0.10, 0.48, gtZ + 0.06, 0, true, true);
  addContactAO(group, texLib, gtX, gtZ, 1.08, 1.08, 0.34);
  addCollider(gtX, gtZ, 0.96, 0.96);

  // --- Sculpted Long-Spout Brass Watering Can resting beside the planter ---
  const wcX = -1.45;
  const wcZ = -2.92;
  const wcRot = 0.55;
  const wcM = (lx, ly, lz, rx = 0, rz = 0) => {
    const m = new THREE.Matrix4().makeTranslation(wcX, 0, wcZ).multiply(new THREE.Matrix4().makeRotationY(wcRot));
    m.multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    if (rz) m.multiply(new THREE.Matrix4().makeRotationZ(rz));
    return m;
  };
  const canPts = [
    [0.001, 0], [0.115, 0], [0.105, 0.24], [0.075, 0.25], [0.072, 0.22], [0.001, 0.22],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  batcher.add(new THREE.LatheGeometry(canPts, highTier ? 24 : 12), brassMat, wcM(0, 0, 0), true, true);
  const spoutPts = [
    new THREE.Vector3(0.095, 0.05, 0),
    new THREE.Vector3(0.24, 0.16, 0),
    new THREE.Vector3(0.35, 0.27, 0),
  ];
  batcher.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spoutPts), highTier ? 16 : 8, 0.013, 10, false), brassMat, wcM(0, 0, 0), true, true);
  const rose = new THREE.CylinderGeometry(0.036, 0.016, 0.032, highTier ? 16 : 8);
  rose.rotateZ(-0.85);
  batcher.add(rose, brassMat, wcM(0.36, 0.28, 0), false, true);
  const handlePts = [
    new THREE.Vector3(0.04, 0.25, 0),
    new THREE.Vector3(-0.08, 0.32, 0),
    new THREE.Vector3(-0.17, 0.20, 0),
    new THREE.Vector3(-0.11, 0.06, 0),
  ];
  batcher.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(handlePts), highTier ? 20 : 8, 0.010, 8, false), brassMat, wcM(0, 0, 0), false, true);
  addContactAO(group, texLib, wcX, wcZ, 0.56, 0.42, 0.28);

  // --- Clustered Turned Terracotta & Glazed Ceramic Floor Pots with Plants ---
  const floorPots = [
    { x: -1.95, z: -3.22, r: 0.22, h: 0.38, mat: terraMat, kind: "fern" },
    { x:  1.72, z: -3.35, r: 0.25, h: 0.44, mat: glazePotMat, kind: "broad" },
    { x:  3.65, z: -1.65, r: 0.20, h: 0.34, mat: terraMat, kind: "shrub" },
    { x:  3.45, z:  0.85, r: 0.23, h: 0.40, mat: glazePotMat, kind: "fern" },
    { x: -4.68, z:  4.68, r: 0.26, h: 0.46, mat: terraMat, kind: "broad" },
  ];
  floorPots.forEach((fp) => {
    const pts = [
      [0.001, 0], [fp.r * 0.72, 0], [fp.r * 0.94, fp.h * 0.86], [fp.r * 1.05, fp.h * 0.92],
      [fp.r * 1.05, fp.h], [fp.r * 0.90, fp.h], [fp.r * 0.85, fp.h * 0.88], [0.001, fp.h * 0.88],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    batcher.addAt(new THREE.LatheGeometry(pts, lod.lathe), fp.mat, fp.x, 0, fp.z, 0, true, true);
    addContactAO(group, texLib, fp.x, fp.z, fp.r * 3.0, fp.r * 3.0, 0.30);
    const pObj = fp.kind === "broad"
      ? makeBroadleafPlant(highTier, broadLeafMat, 0.95)
      : (fp.kind === "fern" ? makeSoftFern(highTier, fernLeafMat, 0.88) : makeFloweringShrub(highTier, shrubLeafMat, 0.82));
    pObj.position.set(fp.x, fp.h * 0.86, fp.z);
    group.add(pObj);
  });

  // --- Much Fuller, Denser Multi-Species Conservatory Planter Beds ---
  const planterSpots = [
    { x: -3.25, z: -3.95, pw: 2.6, pd: 1.15 },
    { x:  3.15, z: -3.95, pw: 2.6, pd: 1.15 },
    { x:  3.95, z:  2.75, pw: 1.15, pd: 2.7 },
  ];
  planterSpots.forEach((ps, pIdx) => {
    batcher.addAt(makeBeveledBox(ps.pw, 0.50, ps.pd, 0.020, highTier), whiteTrimMat, ps.x, 0.25, ps.z, 0, true, true);
    batcher.addAt(makeBeveledBox(ps.pw + 0.09, 0.058, ps.pd + 0.09, 0.014, highTier), lightOakMat, ps.x, 0.51, ps.z, 0, true, true);
    addContactAO(group, texLib, ps.x, ps.z, ps.pw + 0.38, ps.pd + 0.38, 0.34);
    addCollider(ps.x, ps.z, ps.pw + 0.20, ps.pd + 0.20);

    const soil = new THREE.Mesh(new THREE.PlaneGeometry(ps.pw - 0.14, ps.pd - 0.14), soilMat);
    soil.rotation.x = -Math.PI / 2;
    soil.position.set(ps.x, 0.545, ps.z);
    group.add(soil);

    const alongX = ps.pw >= ps.pd;
    const spots = alongX
      ? [[-0.92, -0.14], [-0.32, 0.16], [0.28, -0.12], [0.88, 0.14], [0.0, 0.22]]
      : [[-0.14, -0.95], [0.16, -0.34], [-0.12, 0.28], [0.14, 0.92], [-0.20, 0.0]];

    // Dense layered botanical composition: 2 tall broadleafs + 2 arching ferns + flowering shrub
    const t1 = makeBroadleafPlant(highTier, broadLeafMat, 1.18 + (pIdx % 2) * 0.12);
    t1.position.set(ps.x + spots[0][0], 0.54, ps.z + spots[0][1]);
    const f1 = makeSoftFern(highTier, fernLeafMat, 1.05);
    f1.position.set(ps.x + spots[1][0], 0.54, ps.z + spots[1][1]);
    const t2 = makeBroadleafPlant(highTier, broadLeafMat, 0.92);
    t2.position.set(ps.x + spots[2][0], 0.54, ps.z + spots[2][1]);
    const b1 = makeFloweringShrub(highTier, shrubLeafMat, 1.10);
    b1.position.set(ps.x + spots[3][0], 0.54, ps.z + spots[3][1]);
    group.add(t1, f1, t2, b1);

    if (highTier) {
      const f2 = makeSoftFern(highTier, fernLeafMat, 0.84);
      f2.position.set(ps.x + spots[4][0], 0.54, ps.z + spots[4][1]);
      group.add(f2);
    }
  });

  // Overhead brass conservatory pendant lantern
  addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, 0, h - 1.35, 0, 1.15);
  batcher.addAt(new THREE.CylinderGeometry(0.012, 0.012, 0.95, lod.lathe), whiteTrimMat, 0, h - 0.48, 0);
}

// ===========================================================================
// 3) OBSERVATORY FURNISHINGS
//    Turned brass & walnut refractor telescope on tripod, sculpted daybed
//    with draped throw & bolsters, framed celestial star map, armillary globe
// ===========================================================================
export function buildObservatoryFurnishings({
  group,
  batcher,
  texLib,
  highTier,
  w,
  d,
  brassMat,
  ownedTextures,
  interiorLights,
  lampCones,
  sssShades,
  addCollider,
  addContactAO,
  addTableLamp,
}) {
  const lod = getLOD(highTier);

  const walnutMat = new THREE.MeshPhysicalMaterial({
    map: texLib.get("doorwood", 2, 2).map,
    normalMap: texLib.get("doorwood", 2, 2).normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    color: 0xb68d68,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: highTier ? 0.36 : 0.14,
  });
  const indigoVelvetMat = createLayeredFabric(texLib, "velvet", 3, 3, highTier, 0x263854);
  const creamThrowMat = createLayeredFabric(texLib, "linen", 3, 3, highTier, 0xede5d4);
  creamThrowMat.side = THREE.DoubleSide;
  const goldPipingMat = new THREE.MeshStandardMaterial({ color: 0xb88f4c, roughness: 0.48, metalness: 0.45 });
  const lensGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x224468,
    roughness: 0.06,
    metalness: 0.15,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.34, metalness: 0.72 });

  // Circular woven deep-indigo & cream observatory rug
  const rugGeo = new THREE.CylinderGeometry(2.55, 2.55, 0.012, highTier ? 48 : 20);
  const rugMesh = new THREE.Mesh(rugGeo, indigoVelvetMat);
  rugMesh.position.set(0.0, 0.006, -1.65);
  rugMesh.receiveShadow = true;
  group.add(rugMesh);

  // --- Turned Brass & Walnut Refractor Telescope on Wooden Tripod (aimed at North sky window!) ---
  const tx = -1.65;
  const tz = -1.85;
  const tYaw = 0.28; // aimed gracefully up toward the North sky window & oculus!
  const mountY = 1.24;

  // 3 splayed tapered walnut tripod legs + brass leg tips & triangular brass spreader tray
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.45;
    const topP = new THREE.Vector3(tx + Math.cos(a) * 0.07, mountY, tz + Math.sin(a) * 0.07);
    const botP = new THREE.Vector3(tx + Math.cos(a) * 0.56, 0.01, tz + Math.sin(a) * 0.56);
    const legCurve = new THREE.LineCurve3(topP, botP);
    batcher.add(new THREE.TubeGeometry(legCurve, 4, 0.022, highTier ? 12 : 6, false), walnutMat, null, true, true);
    batcher.addAt(new THREE.CylinderGeometry(0.016, 0.012, 0.08, 10), brassMat, botP.x, 0.04, botP.z, 0, false, true);
  }
  batcher.addAt(new THREE.CylinderGeometry(0.24, 0.22, 0.022, highTier ? 24 : 10), walnutMat, tx, 0.56, tz, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.085, 0.095, 0.075, highTier ? 24 : 12), brassMat, tx, mountY, tz, 0, true, true);
  // Brass alt-azimuth fork cradle
  batcher.addAt(makeBeveledBox(0.18, 0.04, 0.08, 0.008, highTier), brassMat, tx, mountY + 0.055, tz, tYaw, true, true);
  batcher.addAt(makeBeveledBox(0.032, 0.22, 0.055, 0.008, highTier), brassMat, tx - Math.cos(tYaw) * 0.08, mountY + 0.16, tz + Math.sin(tYaw) * 0.08, tYaw, true, true);
  batcher.addAt(makeBeveledBox(0.032, 0.22, 0.055, 0.008, highTier), brassMat, tx + Math.cos(tYaw) * 0.08, mountY + 0.16, tz - Math.sin(tYaw) * 0.08, tYaw, true, true);

  // Turned stepped brass optical tube + dew shield + blue-coated objective lens + finder scope + angled eyepiece!
  const tubeM = (lx, ly, lz) => new THREE.Matrix4()
    .makeTranslation(tx, mountY + 0.24, tz)
    .multiply(new THREE.Matrix4().makeRotationY(tYaw))
    .multiply(new THREE.Matrix4().makeRotationX(0.56)) // pitched ~32 deg upward toward the North sky!
    .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));

  const tubePts = [
    [0.022, -0.68], [0.026, -0.58], [0.044, -0.54], [0.052, 0.15], [0.062, 0.18], [0.065, 0.56], [0.072, 0.58], [0.072, 0.78], [0.066, 0.78],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const mainTube = new THREE.LatheGeometry(tubePts, lod.lathe);
  mainTube.rotateX(-Math.PI / 2); // point objective toward -Z (North)
  batcher.add(mainTube, brassMat, tubeM(0, 0, 0), true, true);

  // Blue-coated objective lens inside front dew shield
  const objLens = new THREE.Mesh(new THREE.CircleGeometry(0.064, highTier ? 24 : 12), lensGlassMat);
  objLens.applyMatrix4(tubeM(0, 0, -0.62));
  group.add(objLens);

  // Brass focuser barrel & diagonal eyepiece + miniature finder scope on top rings
  const eyeTube = new THREE.CylinderGeometry(0.018, 0.020, 0.14, highTier ? 16 : 8);
  batcher.add(eyeTube, darkMetalMat, tubeM(0, 0.06, 0.68), false, true);
  if (highTier) {
    const finder = new THREE.CylinderGeometry(0.016, 0.018, 0.42, 14);
    finder.rotateX(-Math.PI / 2);
    batcher.add(finder, brassMat, tubeM(0.06, 0.095, 0.08), false, true);
  }
  addContactAO(group, texLib, tx, tz, 1.32, 1.32, 0.36);
  addCollider(tx, tz, 1.12, 1.12);

  // --- Cozy Sculpted Walnut Daybed with Tufted Indigo Velvet, Bolsters & Draped Cream Throw ---
  const dbX = 1.45;
  const dbZ = -2.35;
  const dbLen = 2.16;
  const dbDep = 0.96;
  batcher.addAt(makeBeveledBox(dbLen, 0.095, dbDep, 0.018, highTier), walnutMat, dbX, 0.28, dbZ, 0, true, true);
  [[-0.94, -0.36], [0.94, -0.36], [-0.94, 0.36], [0.94, 0.36]].forEach(([ox, oz]) => {
    batcher.addAt(makeTurnedLeg(0.26, 0.025, "tapered", highTier), walnutMat, dbX + ox, 0, dbZ + oz, 0, true, true);
  });
  // Smooth tufted velvet daybed mattress + gold piping welt
  batcher.addAt(
    makeSoftCushion(dbLen - 0.06, 0.20, dbDep - 0.04, highTier, { tufted: true, tuftsX: 4, tuftsZ: 2, sag: 0.014 }),
    indigoVelvetMat,
    dbX,
    0.41,
    dbZ,
    0,
    true,
    true
  );
  if (highTier) {
    batcher.addAt(makeCushionPipingGeo(dbLen - 0.06, dbDep - 0.04, 0.008, highTier), goldPipingMat, dbX, 0.41, dbZ, 0, false, false);
  }
  // Twin cylindrical bolsters + plump cream accent pillow
  [-dbLen * 0.5 + 0.16, dbLen * 0.5 - 0.16].forEach((ox) => {
    const bol = new THREE.CylinderGeometry(0.11, 0.11, dbDep - 0.14, highTier ? 24 : 10);
    bol.rotateX(Math.PI / 2);
    batcher.addAt(bol, indigoVelvetMat, dbX + ox, 0.58, dbZ, 0, true, true);
  });
  batcher.addAt(makeSoftCushion(0.42, 0.34, 0.15, highTier), creamThrowMat, dbX - 0.58, 0.62, dbZ - 0.18, 0.28, true, true);

  // Soft sculpted cream knit throw blanket draped organically across the right foot of the daybed
  const throwGeo = new THREE.PlaneGeometry(0.84, 1.24, highTier ? 16 : 6, highTier ? 18 : 6);
  const tp = throwGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const u = tp.getX(i) / 0.84;
    const v = tp.getY(i) / 1.24; // -0.5 front hang -> 0 top -> +0.5 back
    const yDrape = v < -0.18 ? -(Math.abs(v + 0.18) * 0.95) : 0.02 * Math.cos(u * 4.0);
    const fold = Math.sin(u * 16.0 + v * 6.0) * 0.014;
    tp.setXYZ(i, tp.getX(i), yDrape + fold, tp.getY(i) * (v < -0.18 ? 0.55 : 0.90));
  }
  throwGeo.computeVertexNormals();
  const throwMesh = new THREE.Mesh(throwGeo, creamThrowMat);
  throwMesh.position.set(dbX + 0.42, 0.525, dbZ + 0.08);
  throwMesh.castShadow = true;
  throwMesh.receiveShadow = true;
  group.add(throwMesh);

  addContactAO(group, texLib, dbX, dbZ, dbLen + 0.40, dbDep + 0.40, 0.38);
  addCollider(dbX, dbZ, dbLen + 0.14, dbDep + 0.14);

  // --- Side Table with Lit Reading Lamp & Brass Armillary Sphere beside the Daybed ---
  const stX = 3.15;
  const stZ = -2.35;
  batcher.addAt(new THREE.CylinderGeometry(0.34, 0.32, 0.036, lod.lathe), walnutMat, stX, 0.58, stZ, 0, true, true);
  batcher.addAt(makeTurnedLeg(0.56, 0.038, "turned", highTier), walnutMat, stX, 0, stZ, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.20, 0.22, 0.032, lod.lathe), walnutMat, stX, 0.016, stZ, 0, false, true);
  addContactAO(group, texLib, stX, stZ, 0.80, 0.80, 0.34);
  addCollider(stX, stZ, 0.70, 0.70);
  addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, stX + 0.06, 0.60, stZ - 0.06, 0.94);

  // Miniature brass celestial armillary sphere resting on the side table (high tier)
  if (highTier) {
    const ax = stX - 0.14, ay = 0.74, az = stZ + 0.12;
    batcher.addAt(new THREE.CylinderGeometry(0.045, 0.055, 0.024, 16), walnutMat, ax, 0.61, az, 0, false, true);
    batcher.addAt(new THREE.CylinderGeometry(0.008, 0.010, 0.08, 10), brassMat, ax, 0.65, az, 0, false, false);
    [0, Math.PI / 3, -Math.PI / 3].forEach((r) => {
      const ring = new THREE.TorusGeometry(0.085, 0.006, 8, 24);
      ring.rotateY(r);
      ring.rotateX(0.45);
      batcher.addAt(ring, brassMat, ax, ay, az, 0, false, false);
    });
    batcher.addAt(new THREE.SphereGeometry(0.018, 12, 10), brassMat, ax, ay, az, 0, false, false);
  }

  // --- Large Framed Antique Celestial Star Map on Solid South Wall ---
  const smX = 0.45;
  const smY = 1.72;
  const smZ = d * 0.5 - 0.04;
  const smW = 2.08;
  const smH = 1.48;
  const starTex = makeStarMapTex(!highTier);
  ownedTextures.push(starTex);
  batcher.addAt(makeBeveledBox(smW + 0.14, smH + 0.14, 0.055, 0.014, highTier), walnutMat, smX, smY, smZ, 0, true, true);
  batcher.addAt(makeBeveledBox(smW + 0.05, smH + 0.05, 0.025, 0.006, highTier), brassMat, smX, smY, smZ - 0.022, 0, false, true);
  const starMat = new THREE.MeshStandardMaterial({ map: starTex, roughness: 0.46, metalness: 0.04 });
  starMat.userData.photo = true; // keep celestial blues & gold true through ACES
  const starPlane = new THREE.Mesh(new THREE.PlaneGeometry(smW, smH), starMat);
  starPlane.rotation.y = Math.PI; // face North (-Z) into the Observatory
  starPlane.position.set(smX, smY, smZ - 0.036);
  group.add(starPlane);
}
