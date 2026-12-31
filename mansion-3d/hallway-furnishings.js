/* ==========================================================================
   Furnished Grand Hallway ("foyer")
   - Warm traditional Georgian entry hall: cream raised-panel wainscot below,
     soft cream-and-gold patterned damask paper above (uniform world-metre UVs).
   - Main staircase along the South-West stretch (10 steps with cream risers,
     walnut treads, crimson-and-gold runner with brass stair rods, turned cream
     spindles, swept dark-walnut handrail, carved volute newel post, paneled
     upper landing railing — cleanly closed off, no upstairs).
   - Long traditional patterned runner rug down the honey oak corridor.
   - Walnut console table with lit brass table lamp & two vintage film cameras,
     topped by a gilded beveled wall mirror (clear of the 6 portraits).
   - Tufted crimson-velvet upholstered hall bench with bolsters & piping.
   - Brass coat hooks with a tailored dark-wool jacket by the front door.
   - Tall potted indoor plant near the sunlit North Garden glass doors.
   - All doors, plaques, angled blade signs & 6 portraits remain fully readable
     and reachable at 1280x800 and 375x812.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import {
  getLOD,
  makeBeveledBox,
  makeTurnedLeg,
  makeSoftCushion,
  makeWainscotSection,
} from "./geometry.js";
import { createLayeredFabric } from "./materials.js";
import { createLampCone, createSSSMaterial } from "./effects.js";

// Long traditional crimson, cream, forest-green & gold patterned hall runner rug
function makeHallRunnerTex(lowTier) {
  const w = lowTier ? 128 : 256;
  const h = lowTier ? 512 : 1024;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Rich heritage crimson runner ground
  ctx.fillStyle = "#722325";
  ctx.fillRect(0, 0, w, h);

  // Subtle woven rug weft lines
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? "rgba(255,238,210,0.05)" : "rgba(24,8,8,0.07)";
    ctx.fillRect(0, y, w, 1.5);
  }

  // Ornamental running borders along left/right & ends
  const borders = [
    { inset: 0.05, color: "#243b2e", lw: w * 0.065 },
    { inset: 0.12, color: "#e5d8bc", lw: w * 0.032 },
    { inset: 0.165, color: "#c2964e", lw: w * 0.018 },
  ];
  borders.forEach((b) => {
    const ix = w * b.inset;
    const iy = w * b.inset;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = Math.max(2, b.lw);
    ctx.strokeRect(ix, iy, w - ix * 2, h - iy * 2);
  });

  // Repeating diamond medallions running smoothly down the length of the hall
  const count = 7;
  const step = (h - w * 0.44) / count;
  for (let i = 0; i < count; i++) {
    const cy = w * 0.22 + (i + 0.5) * step;
    ctx.save();
    ctx.translate(w * 0.5, cy);
    ctx.fillStyle = "#263f30";
    ctx.beginPath();
    ctx.moveTo(0, -step * 0.34);
    ctx.lineTo(w * 0.25, 0);
    ctx.lineTo(0, step * 0.34);
    ctx.lineTo(-w * 0.25, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#e3d6b8";
    ctx.lineWidth = Math.max(2, w * 0.016);
    ctx.stroke();

    ctx.fillStyle = "#c99f56";
    ctx.beginPath();
    ctx.moveTo(0, -step * 0.14);
    ctx.lineTo(w * 0.10, 0);
    ctx.lineTo(0, step * 0.14);
    ctx.lineTo(-w * 0.10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Detailed vintage film camera prop (SLR or rangefinder)
function addFilmCameraProp(batcher, bodyMat, chromeMat, x, y, z, rotY, highTier, scale = 1.0) {
  const mAt = (lx, ly, lz, rx = 0) => {
    const m = new THREE.Matrix4()
      .makeTranslation(x, y, z)
      .multiply(new THREE.Matrix4().makeRotationY(rotY))
      .multiply(new THREE.Matrix4().makeTranslation(lx * scale, ly * scale, lz * scale));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    return m;
  };
  batcher.add(makeBeveledBox(0.14 * scale, 0.070 * scale, 0.044 * scale, 0.005 * scale, highTier), bodyMat, mAt(0, 0.035, 0), true, true);
  batcher.add(makeBeveledBox(0.14 * scale, 0.018 * scale, 0.044 * scale, 0.004 * scale, highTier), chromeMat, mAt(0, 0.074, 0), false, true);
  batcher.add(makeBeveledBox(0.048 * scale, 0.022 * scale, 0.046 * scale, 0.004 * scale, highTier), chromeMat, mAt(0, 0.090, 0), false, true);
  batcher.add(new THREE.CylinderGeometry(0.028 * scale, 0.030 * scale, 0.052 * scale, highTier ? 14 : 8), bodyMat, mAt(0, 0.040, 0.044, Math.PI / 2), true, true);
  batcher.add(new THREE.CylinderGeometry(0.022 * scale, 0.022 * scale, 0.006 * scale, highTier ? 12 : 8), chromeMat, mAt(0, 0.040, 0.070, Math.PI / 2), false, false);
}

export function buildHallwayFurnishings({
  group,
  batcher,
  texLib,
  highTier,
  w,
  d,
  h,
  whiteTrimMat,
  brassMat,
  ownedTextures,
  interiorLights,
  lampCones,
  sssShades,
  sssWaxes,
  candleFlames,
  anchors,
  addCollider,
  addContactAO,
  addTableLamp,
  makeWaxCandleCluster,
  makeBroadleafPlant,
}) {
  const lod = getLOD(highTier);

  const creamPanelMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4efe4,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: highTier ? 0.16 : 0.0,
  });
  const walnutStairMat = new THREE.MeshPhysicalMaterial({
    map: texLib.get("doorwood", 2, 2).map,
    normalMap: texLib.get("doorwood", 2, 2).normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    color: 0xb68d68,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: highTier ? 0.42 : 0.14,
  });
  const crimsonVelvetMat = createLayeredFabric(texLib, "velvet", 3, 3, highTier, 0x862225);
  const darkWoolMat = createLayeredFabric(texLib, "linen", 4, 4, highTier, 0x262e38);
  const blackCamMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.36, metalness: 0.55 });
  const silverCamMat = new THREE.MeshStandardMaterial({ color: 0xd8dfe6, roughness: 0.18, metalness: 0.90 });

  // =========================================================================
  // 1) LONG PATTERNED RUNNER RUG DOWN THE CENTER CORRIDOR
  // =========================================================================
  const runnerTex = makeHallRunnerTex(!highTier);
  ownedTextures.push(runnerTex);
  const runnerMat = new THREE.MeshStandardMaterial({
    map: runnerTex,
    normalMap: texLib.get("linen", 4, 16).normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.92,
    metalness: 0.0,
  });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.012, 13.8), runnerMat);
  rug.position.set(0.18, 0.006, 0.0);
  rug.receiveShadow = true;
  group.add(rug);

  // =========================================================================
  // 2) CREAM RAISED-PANEL WAINSCOT ON CLEAR WALL STRETCHES (stops at every door)
  // =========================================================================
  const wainH = 0.94;
  // East wall clear stretches (Garage door z in [+0.37, +1.73], Observatory z in [-4.33, -2.97])
  const eastWainRuns = [
    { z0: 2.00, z1: 7.80 },
    { z0: -2.75, z1: 0.15 },
    { z0: -7.80, z1: -4.55 },
  ];
  eastWainRuns.forEach(({ z0, z1 }) => {
    const span = z1 - z0;
    const midZ = (z0 + z1) * 0.5;
    const m = new THREE.Matrix4().makeTranslation(w * 0.5 - 0.005, 0, midZ).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    batcher.add(makeWainscotSection(span, wainH, highTier), creamPanelMat, m, false, true);
  });
  // West wall clear stretches (Workspace z in [+1.12, +2.48], Living z in [-1.98, -0.62], Gallery z in [-5.08, -3.72])
  const westWainRuns = [
    { z0: 2.70, z1: 7.80 },
    { z0: -0.42, z1: 0.92 },
    { z0: -3.52, z1: -2.18 },
    { z0: -7.80, z1: -5.28 },
  ];
  westWainRuns.forEach(({ z0, z1 }) => {
    const span = z1 - z0;
    const midZ = (z0 + z1) * 0.5;
    const m = new THREE.Matrix4().makeTranslation(-w * 0.5 + 0.005, 0, midZ).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
    batcher.add(makeWainscotSection(span, wainH, highTier), creamPanelMat, m, false, true);
  });

  // =========================================================================
  // 3) GRAND MAIN STAIRCASE WITH RED RUNNER, BRASS RODS, HIGH-RADIAL CREAM
  //    SPINDLES & DARK WALNUT HANDRAIL (tucked cleanly in South-West corner
  //    z = 4.95..7.55 so Workspace, Living room & Gallery blade signs stay 100%
  //    visible from the opening view at BOTH 1280x800 and 375x812!)
  // =========================================================================
  const stW = 0.96;
  const stCenterX = -w * 0.5 + stW * 0.5 + 0.02; // -1.70 (inner rail at x = -1.22)
  const stOuterX = stCenterX + stW * 0.5;        // -1.22
  const stepCount = 8;
  const stepRise = 0.175;
  const stepRun = 0.275;
  const startZ = 7.42; // bottom step near front door, ascending North (-Z) to z = 5.22

  for (let i = 0; i < stepCount; i++) {
    const sy = (i + 1) * stepRise;
    const sz = startZ - i * stepRun;
    batcher.addAt(makeBeveledBox(stW, sy, stepRun + 0.01, 0.006, highTier), creamPanelMat, stCenterX, sy * 0.5, sz, 0, true, true);
    batcher.addAt(makeBeveledBox(stW + 0.04, 0.036, stepRun + 0.04, 0.010, highTier), walnutStairMat, stCenterX + 0.01, sy + 0.012, sz + 0.012, 0, true, true);
    batcher.addAt(makeBeveledBox(0.62, 0.014, stepRun + 0.035, 0.004, highTier), crimsonVelvetMat, stCenterX, sy + 0.032, sz + 0.010, 0, false, true);
    batcher.addAt(makeBeveledBox(0.62, stepRise + 0.01, 0.014, 0.003, highTier), crimsonVelvetMat, stCenterX, sy - stepRise * 0.5, sz + stepRun * 0.5 + 0.008, 0, false, true);
    if (highTier) {
      const rod = new THREE.CylinderGeometry(0.007, 0.007, 0.68, 12);
      rod.rotateZ(Math.PI / 2);
      batcher.addAt(rod, brassMat, stCenterX, sy - stepRise + 0.036, sz + stepRun * 0.5 + 0.012, 0, false, false);
    }
    // Smooth high-radial turned cream spindles (lod.lathe = 36 on high tier!)
    const spindCount = highTier ? 2 : 1;
    for (let sp = 0; sp < spindCount; sp++) {
      const spZ = sz + (sp === 0 ? 0.06 : -0.07);
      batcher.addAt(makeTurnedLeg(0.82, 0.017, "turned", highTier), creamPanelMat, stOuterX - 0.04, sy + 0.02, spZ, 0, true, true);
    }
  }

  // Paneled upper half-landing (cleanly closed off — no open upstairs, well South of Workspace door)
  const landY = stepCount * stepRise; // 1.40 m
  const landD = 0.66;
  const landZ = startZ - stepCount * stepRun - landD * 0.5 + 0.14; // ~5.03
  batcher.addAt(makeBeveledBox(stW + 0.04, landY, landD, 0.010, highTier), creamPanelMat, stCenterX, landY * 0.5, landZ, 0, true, true);
  batcher.addAt(makeBeveledBox(stW + 0.08, 0.055, landD + 0.06, 0.010, highTier), walnutStairMat, stCenterX, landY + 0.02, landZ, 0, true, true);
  for (let b = 0; b < (highTier ? 4 : 2); b++) {
    const bx = -w * 0.5 + 0.16 + b * 0.22;
    batcher.addAt(makeTurnedLeg(0.82, 0.017, "turned", highTier), creamPanelMat, bx, landY + 0.04, landZ - landD * 0.5 + 0.08, 0, false, true);
  }
  batcher.addAt(makeBeveledBox(stW + 0.04, 0.062, 0.082, 0.014, highTier), walnutStairMat, stCenterX, landY + 0.86, landZ - landD * 0.5 + 0.08, 0, true, true);

  // Smooth high-segment swept dark-walnut handrail + carved bottom newel post
  const railPts = [
    new THREE.Vector3(stOuterX - 0.04, 0.96, startZ + 0.14),
    new THREE.Vector3(stOuterX - 0.04, 1.02, startZ),
    new THREE.Vector3(stOuterX - 0.04, landY + 0.86, startZ - (stepCount - 1) * stepRun),
    new THREE.Vector3(stOuterX - 0.04, landY + 0.86, landZ - landD * 0.5 + 0.08),
  ];
  batcher.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), highTier ? 48 : 14, 0.036, highTier ? 18 : 8, false), walnutStairMat, null, true, true);
  batcher.addAt(makeBeveledBox(0.11, 1.00, 0.11, 0.014, highTier), creamPanelMat, stOuterX - 0.04, 0.50, startZ + 0.12, 0, true, true);
  batcher.addAt(new THREE.SphereGeometry(0.060, highTier ? 20 : 8, highTier ? 14 : 6), walnutStairMat, stOuterX - 0.04, 1.04, startZ + 0.12, 0, true, true);

  addContactAO(group, texLib, stCenterX + 0.08, (startZ + landZ) * 0.5, stW + 0.34, (startZ - landZ) + 0.85, 0.42);
  addCollider(stCenterX + 0.04, (startZ + landZ) * 0.5, stW + 0.18, (startZ - landZ) + 0.55);

  // =========================================================================
  // 4) CONSOLE TABLE WITH LIT LAMP & TWO FILM CAMERAS + GILDED WALL MIRROR
  //    (East wall south of the 6 portraits at z = +5.45)
  // =========================================================================
  const csX = w * 0.5 - 0.26; // +1.94
  const csZ = 5.45;
  const csD = 0.42;
  const csL = 1.56;
  batcher.addAt(makeBeveledBox(csD, 0.048, csL, 0.012, highTier), walnutStairMat, csX, 0.82, csZ, 0, true, true);
  batcher.addAt(makeBeveledBox(csD - 0.08, 0.034, csL - 0.12, 0.008, highTier), walnutStairMat, csX, 0.24, csZ, 0, false, true);
  [[-0.14, -0.68], [0.14, -0.68], [-0.14, 0.68], [0.14, 0.68]].forEach(([ox, oz]) => {
    batcher.addAt(makeTurnedLeg(0.80, 0.024, "turned", highTier), walnutStairMat, csX + ox, 0, csZ + oz, 0, true, true);
  });
  addContactAO(group, texLib, csX, csZ, 0.68, csL + 0.28, 0.36);
  addCollider(csX, csZ, csD + 0.14, csL + 0.12);

  // Warm glowing brass table lamp + two vintage film cameras + wax candles on console
  addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, csX - 0.02, 0.844, csZ + 0.46, 0.96);
  const csLight = new THREE.PointLight(0xffcf88, 1.1, 5.5, 1.55);
  csLight.position.set(csX - 0.10, 1.24, csZ + 0.46);
  group.add(csLight);
  interiorLights.push(csLight);

  addFilmCameraProp(batcher, blackCamMat, silverCamMat, csX - 0.04, 0.844, csZ - 0.14, -Math.PI * 0.62, highTier, 1.05);
  if (highTier) {
    addFilmCameraProp(batcher, silverCamMat, blackCamMat, csX - 0.02, 0.844, csZ - 0.46, -Math.PI * 0.38, highTier, 0.92);
  }
  const candles = makeWaxCandleCluster(highTier, sssWaxes);
  candles.position.set(csX - 0.02, 0.844, csZ + 0.12);
  group.add(candles);
  candles.traverse((c) => { if (c.userData.isCandleFlame) candleFlames.push(c); });

  // Gilded beveled oval/arched mirror hanging directly above the console table
  const mirX = w * 0.5 - 0.032;
  const mirY = 1.74;
  const mirZ = csZ;
  const mirFrameGeo = new THREE.TorusGeometry(0.46, 0.034, highTier ? 12 : 6, highTier ? 32 : 16);
  mirFrameGeo.scale(0.84, 1.18, 0.65);
  mirFrameGeo.rotateY(-Math.PI / 2);
  batcher.addAt(mirFrameGeo, brassMat, mirX, mirY, mirZ, 0, true, true);
  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8e0e6,
    metalness: 0.94,
    roughness: 0.06,
    clearcoat: 0.8,
  });
  const mirGlassGeo = new THREE.CircleGeometry(0.45, highTier ? 28 : 14);
  mirGlassGeo.scale(0.84, 1.18, 1.0);
  const mirGlass = new THREE.Mesh(mirGlassGeo, mirrorGlassMat);
  mirGlass.rotation.y = -Math.PI / 2;
  mirGlass.position.set(mirX - 0.004, mirY, mirZ);
  group.add(mirGlass);

  // =========================================================================
  // 5) TUFTED UPHOLSTERED HALL BENCH (East wall between Garage & Observatory doors)
  // =========================================================================
  const bnX = w * 0.5 - 0.34;
  const bnZ = -1.35;
  batcher.addAt(makeBeveledBox(0.50, 0.055, 1.48, 0.012, highTier), walnutStairMat, bnX, 0.38, bnZ, 0, true, true);
  batcher.addAt(makeSoftCushion(0.48, 0.14, 1.44, highTier, { tufted: true, tuftsX: 1, tuftsZ: 4 }), crimsonVelvetMat, bnX, 0.47, bnZ, 0, true, true);
  // Rolled side bolster pillows on bench ends
  [-0.58, 0.58].forEach((oz) => {
    const bol = new THREE.CylinderGeometry(0.085, 0.085, 0.42, highTier ? 14 : 8);
    bol.rotateZ(Math.PI / 2);
    batcher.addAt(bol, crimsonVelvetMat, bnX, 0.58, bnZ + oz, 0, true, true);
  });
  [[-0.18, -0.62], [0.18, -0.62], [-0.18, 0.62], [0.18, 0.62]].forEach(([ox, oz]) => {
    batcher.addAt(makeTurnedLeg(0.37, 0.024, "turned", highTier), walnutStairMat, bnX + ox, 0, bnZ + oz, 0, true, true);
  });
  addContactAO(group, texLib, bnX, bnZ, 0.72, 1.72, 0.36);
  addCollider(bnX, bnZ, 0.62, 1.56);

  // =========================================================================
  // 6) BRASS COAT HOOKS WITH DRAPED WOOL JACKET (West wall between stairs & Workspace)
  // =========================================================================
  const hkX = -w * 0.5 + 0.025;
  const hkY = 1.66;
  const hkZ = 3.55;
  batcher.addAt(makeBeveledBox(0.032, 0.11, 0.72, 0.008, highTier), walnutStairMat, hkX, hkY, hkZ, 0, true, true);
  [-0.24, -0.08, 0.08, 0.24].forEach((oz) => {
    const peg = new THREE.CylinderGeometry(0.008, 0.008, 0.065, 8);
    peg.rotateZ(Math.PI / 2);
    batcher.addAt(peg, brassMat, hkX + 0.04, hkY - 0.01, hkZ + oz, 0, false, false);
  });
  // Tailored draped wool coat/jacket hanging naturally from a brass hook
  const jktGeo = makeSoftCushion(0.14, 0.72, 0.32, highTier, { tufted: false });
  batcher.addAt(jktGeo, darkWoolMat, hkX + 0.08, hkY - 0.40, hkZ - 0.08, 0, true, true);
  const sleeveGeo = makeSoftCushion(0.10, 0.58, 0.12, highTier, { tufted: false });
  batcher.addAt(sleeveGeo, darkWoolMat, hkX + 0.11, hkY - 0.42, hkZ + 0.09, 0.06, true, true);

  // =========================================================================
  // 7) TALL POTTED INDOOR PLANT BY NORTH GARDEN GLASS DOORS + PICTURE LIGHTS
  // =========================================================================
  const plX = w * 0.5 - 0.52;
  const plZ = -d * 0.5 + 0.78;
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9b5a3c, roughness: 0.76 });
  const potPts = [
    [0.001, 0], [0.15, 0], [0.21, 0.36], [0.23, 0.39], [0.23, 0.42], [0.20, 0.42], [0.19, 0.38], [0.001, 0.38],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  batcher.addAt(new THREE.LatheGeometry(potPts, lod.lathe), potMat, plX, 0, plZ, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.228, 0.228, 0.026, lod.lathe), brassMat, plX, 0.408, plZ, 0, false, true);
  const leafMat = createSSSMaterial("leaf", highTier);
  const plant = makeBroadleafPlant(highTier, leafMat, 1.24);
  plant.position.set(plX, 0.39, plZ);
  group.add(plant);
  addContactAO(group, texLib, plX, plZ, 0.62, 0.62, 0.34);
  addCollider(plX, plZ, 0.52, 0.52);

  // Brass picture lights above the 6-portrait gallery cluster on East wall
  [2.38, 3.00, 3.58].forEach((pz) => {
    batcher.addAt(makeBeveledBox(0.18, 0.028, 0.38, 0.006, highTier), brassMat, w * 0.5 - 0.12, 2.38, pz, 0, false, true);
    const cone = createLampCone({ topRadius: 0.06, bottomRadius: 0.42, height: 1.35, color: 0xffe2b0, opacity: 0.11 });
    cone.position.set(w * 0.5 - 0.18, 2.36, pz);
    group.add(cone);
    lampCones.push(cone);
  });

  // Anchor "About me" cleanly beside the 6 portraits on East wall (off the photos)
  anchors.plaque = {
    roomId: "foyer",
    name: "Hallway",
    label: "About me",
    worldPos: new THREE.Vector3(w * 0.5 - 0.014, 1.54, 4.32),
    plate: { width: 0.66, rotY: -Math.PI / 2 },
  };
}
