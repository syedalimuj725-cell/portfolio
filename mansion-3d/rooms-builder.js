/* ==========================================================================
   Portfolio House Room Builder v3.1 (Bright Modern Suburban Family Home)
   - Bright, lived-in American suburban modern feel: light painted walls
     (warm white, pale sage, soft blue, warm cream), clean flat white trims &
     baseboards, bright white ceilings, light honey oak / carpet rug floors,
     big plain open windows with REAL wall cutouts revealing the 360° sky dome!
   - Original room layouts (no replica of any TV show set); keeps all 9 grid
     rooms, walkable 2x scale, colliders, recessed open doorway hallways,
     side-by-side highlightable gallery walls, Cortex media-shelf centerpiece,
     high-poly beveled/lathed geometry, StaticBatcher & layered PBR materials.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { createFloorReflector } from "./reflector.js";
import {
  createSSSMaterial,
  createVolumetricShaft,
  createLampCone,
  createParticleSystem,
  bakeWallVertexAO,
} from "./effects.js";
import {
  getLOD,
  makeBeveledBox,
  makeMoldingBar,
  makeTurnedLeg,
  makeTurnedLampBase,
  makeSconceBracket,
  makeSoftCushion,
  makeDrapedCurtain,
  makeSculptedCoupeBody,
  makeSculptedWheel,
  StaticBatcher,
} from "./geometry.js";
import {
  createLayeredWoodFloor,
  createLayeredPlaster,
  createLayeredBrass,
  createLayeredFabric,
  createLayeredLeather,
  createArchitecturalPBR,
} from "./materials.js";

const DIRS = [
  { key: "n", dx: 0, dy: -1, yaw: 0 },
  { key: "e", dx: 1, dy: 0, yaw: -Math.PI / 2 },
  { key: "s", dx: 0, dy: 1, yaw: Math.PI },
  { key: "w", dx: -1, dy: 0, yaw: Math.PI / 2 },
];

// Bright modern suburban family home specs (~2x walkable floor area)
const SPECS = {
  foyer:       { w: 9.2,  d: 9.0,  h: 3.25, wallTint: 0xf6f3ec, floorMat: "oak",      reflector: true,  particles: "dust",   winWalls: ["s"] },
  living:      { w: 10.6, d: 10.0, h: 3.15, wallTint: 0xf5f0e6, floorMat: "oak",      reflector: false, particles: "dust",   winWalls: ["s", "w"] },
  observatory: { w: 10.2, d: 9.4,  h: 3.70, wallTint: 0xe4eef4, floorMat: "oak",      reflector: false, particles: "dust",   winWalls: ["n"] },
  garden:      { w: 10.2, d: 10.2, h: 4.10, wallTint: 0xebf2e8, floorMat: "brick",    reflector: false, particles: "garden", winWalls: ["n", "e"] },
  office:      { w: 9.6,  d: 9.4,  h: 3.30, wallTint: 0xe3ebe1, floorMat: "oak",      reflector: false, particles: "dust",   winWalls: ["e"] },
  workshop:    { w: 10.6, d: 9.6,  h: 3.85, wallTint: 0xf4f4f0, floorMat: "concrete", reflector: false, particles: "dust",   winWalls: ["n", "w"] },
  newsroom:    { w: 9.6,  d: 10.2, h: 3.45, wallTint: 0xf3ecd9, floorMat: "oak",      reflector: false, particles: "dust",   winWalls: ["w"] },
  gallery:     { w: 10.0, d: 11.2, h: 3.75, wallTint: 0xf7f5f0, floorMat: "parquet",  reflector: true,  particles: "dust",   winWalls: ["w"] },
  garage:      { w: 10.8, d: 9.6,  h: 3.55, wallTint: 0xedefe9, floorMat: "concrete", reflector: false, particles: "dust",   winWalls: ["e", "s"] },
};

const DOOR_W = 1.66;
const DOOR_H = 2.42;
const HALL_DEPTH = 1.65;

function addContactAO(parent, texLib, x, z, sx, sz, opacity = 0.36) {
  const geo = new THREE.PlaneGeometry(sx, sz);
  const mat = new THREE.MeshBasicMaterial({
    map: texLib.getContactAOTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.006, z);
  m.renderOrder = 1;
  m.userData.noAO = true;
  m.userData.isContactAO = true;
  parent.add(m);
  return m;
}

function wallMatrix(wt, lx, ly, lz, extraRotY = 0, extraRotZ = 0) {
  const mWall = new THREE.Matrix4()
    .makeRotationY(wt.rotY)
    .setPosition(wt.pos[0], 0, wt.pos[2]);
  const mLoc = new THREE.Matrix4().makeTranslation(lx, ly, lz);
  if (extraRotY) mLoc.multiply(new THREE.Matrix4().makeRotationY(extraRotY));
  if (extraRotZ) mLoc.multiply(new THREE.Matrix4().makeRotationZ(extraRotZ));
  return mWall.multiply(mLoc);
}

// Add a wall plane segment cleanly with subtle corner AO
function addWallSegment(wallGroup, wallMat, segW, segH, cx, cy) {
  if (segW <= 0.04 || segH <= 0.04) return;
  const g = bakeWallVertexAO(new THREE.PlaneGeometry(segW, segH, 4, 4), segW, segH, 0.16);
  const m = new THREE.Mesh(g, wallMat);
  m.position.set(cx, cy, 0);
  m.receiveShadow = true;
  wallGroup.add(m);
}

// Fixed-seed asymmetric salon layouts per room (zero grid, zero shared top line,
// 1 large anchor + varied smaller sizes, 9-15 cm gaps, y in [0.90, 2.30], mixed styles + 1 leaning)
const SALON_LAYOUTS = {
  // Foyer: 6 portraits (4:5) on N right pier (usable X: [1.05, 4.35]), selects together as ONE group
  foyer: [
    { x: 1.72, y: 1.72, imgW: 0.64, imgH: 0.80, style: "oak-mat" },
    { x: 2.58, y: 1.92, imgW: 0.46, imgH: 0.57, style: "black-metal" },
    { x: 3.28, y: 1.67, imgW: 0.52, imgH: 0.65, style: "poster-hanger" },
    { x: 3.91, y: 1.95, imgW: 0.46, imgH: 0.58, style: "canvas" },
    { x: 2.53, y: 1.19, imgW: 0.44, imgH: 0.55, style: "poster-clips" },
    { x: 3.96, y: 1.24, imgW: 0.40, imgH: 0.50, style: "black-metal", leaning: true },
  ],
  // Gallery: 6 landscape 3:2 city prints balanced around center on solid 10.0m S wall (usable X: [-4.0, +4.0])
  gallery: [
    { x: -0.70, y: 1.66, imgW: 1.44, imgH: 0.96, style: "oak-mat" },
    { x: -2.19, y: 1.92, imgW: 0.90, imgH: 0.60, style: "black-metal" },
    { x: -2.09, y: 1.18, imgW: 0.78, imgH: 0.52, style: "poster-clips" },
    { x:  0.75, y: 1.94, imgW: 0.96, imgH: 0.64, style: "canvas" },
    { x:  0.83, y: 1.22, imgW: 0.86, imgH: 0.57, style: "poster-hanger" },
    { x:  2.04, y: 1.36, imgW: 1.14, imgH: 0.76, style: "black-metal", leaning: true },
  ],
  // Observatory: 8 landscape 3:2 sky prints on E right pier (usable X: [1.02, 4.52])
  observatory: [
    { x: 1.62, y: 1.88, imgW: 0.86, imgH: 0.57, style: "oak-mat" },
    { x: 1.48, y: 1.14, imgW: 0.62, imgH: 0.41, style: "poster-clips" },
    { x: 2.22, y: 1.14, imgW: 0.54, imgH: 0.36, style: "black-metal" },
    { x: 2.62, y: 2.02, imgW: 0.68, imgH: 0.45, style: "canvas" },
    { x: 2.98, y: 1.44, imgW: 0.60, imgH: 0.40, style: "poster-hanger" },
    { x: 3.43, y: 2.02, imgW: 0.60, imgH: 0.40, style: "black-metal" },
    { x: 4.18, y: 1.90, imgW: 0.56, imgH: 0.37, style: "canvas" },
    { x: 3.88, y: 1.26, imgW: 0.62, imgH: 0.41, style: "oak-mat", leaning: true },
  ],
  // Garden: 9 landscape 3:2 nature prints on W right pier (usable X: [1.02, 4.92])
  garden: [
    { x: 1.62, y: 1.88, imgW: 0.88, imgH: 0.59, style: "oak-mat" },
    { x: 1.46, y: 1.14, imgW: 0.60, imgH: 0.40, style: "poster-hanger" },
    { x: 2.23, y: 1.15, imgW: 0.56, imgH: 0.37, style: "black-metal" },
    { x: 2.62, y: 2.04, imgW: 0.66, imgH: 0.44, style: "canvas" },
    { x: 2.96, y: 1.48, imgW: 0.56, imgH: 0.37, style: "poster-clips" },
    { x: 3.43, y: 2.01, imgW: 0.62, imgH: 0.41, style: "black-metal" },
    { x: 3.65, y: 1.44, imgW: 0.58, imgH: 0.39, style: "canvas" },
    { x: 4.30, y: 1.95, imgW: 0.66, imgH: 0.44, style: "poster-hanger" },
    { x: 4.48, y: 1.25, imgW: 0.60, imgH: 0.40, style: "oak-mat", leaning: true },
  ],
  // Garage: 3 automotive prints (BMW poster anchor + 2 film frames) on N right pier (usable X: [1.05, 5.15])
  garage: [
    { x: 1.98, y: 1.72, imgW: 1.38, imgH: 0.92, style: "poster-clips" },
    { x: 3.32, y: 1.89, imgW: 0.92, imgH: 0.61, style: "black-metal" },
    { x: 4.50, y: 1.32, imgW: 0.84, imgH: 0.56, style: "oak-mat", leaning: true },
  ],
};

// Gently curled paper geometry for unframed posters (subtle natural curl near bottom corners)
function makeCurledPosterGeo(w, h, highTier) {
  const segX = highTier ? 8 : 4;
  const segY = highTier ? 10 : 4;
  const geo = new THREE.PlaneGeometry(w, h, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (w * 0.5);       // -1..1
    const vBot = 0.5 - y / h;       // 0 at top, 1 at bottom
    const bow = Math.sin(vBot * Math.PI) * 0.008;
    const cornerCurl = Math.pow(Math.max(0, vBot - 0.55) / 0.45, 2.0) * (0.010 + 0.016 * nx * nx);
    pos.setZ(i, bow + cornerCurl);
  }
  geo.computeVertexNormals();
  return geo;
}

// Mixed-style highlightable salon piece (oak-mat, black-metal, canvas, poster-hanger, poster-clips, optional leaning)
// On Low tier, all frame mouldings, mats, stretchers, hanger bars & brass clips merge into StaticBatcher per wall.
function makeSalonPiece({
  item,
  layout,
  mats,
  highTier,
  batcher,
  wt,
  baseZ,
  texLoader,
  ownedTextures,
  onLoadCheck,
  hitMeta,
}) {
  const { imgW, imgH, style, leaning } = layout;
  const rootGrp = new THREE.Group();
  const mergeStatic = !highTier && batcher && wt;

  function addStaticPart(geo, mat, ox, oy, oz, cast = false, recv = true) {
    if (mergeStatic) {
      const mWall = new THREE.Matrix4().makeRotationY(wt.rotY).setPosition(wt.pos[0], 0, wt.pos[2]);
      const mPiece = new THREE.Matrix4().makeTranslation(layout.x, layout.y, baseZ);
      if (leaning) mPiece.multiply(new THREE.Matrix4().makeRotationX(-0.12));
      const mPart = new THREE.Matrix4().makeTranslation(ox, oy, oz);
      batcher.add(geo, mat, mWall.multiply(mPiece).multiply(mPart), cast, recv);
    } else {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(ox, oy, oz);
      m.castShadow = cast;
      m.receiveShadow = recv;
      rootGrp.add(m);
    }
  }

  let outerW = imgW;
  let outerH = imgH;
  let artZ = 0.030;

  const artMat = new THREE.MeshStandardMaterial({
    color: 0x35322e,
    roughness: style.startsWith("poster") ? 0.62 : style === "canvas" ? 0.72 : 0.44,
    metalness: 0.02,
  });

  if (style === "oak-mat" || style === "black-metal") {
    const isMetal = style === "black-metal";
    const pad = isMetal ? 0.042 : 0.085;
    const border = isMetal ? 0.018 : 0.036;
    const depth = isMetal ? 0.032 : 0.046;
    outerW = imgW + (pad + border) * 2;
    outerH = imgH + (pad + border) * 2;

    addStaticPart(
      makeBeveledBox(outerW, outerH, depth, isMetal ? 0.004 : 0.009, highTier),
      isMetal ? mats.blackMetal : mats.lightOak,
      0, 0, depth * 0.5, true, true
    );
    addStaticPart(
      new THREE.PlaneGeometry(imgW + pad * 2, imgH + pad * 2),
      mats.matBoard,
      0, 0, depth + 0.002, false, true
    );
    artZ = depth + 0.006;

    const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(imgW, imgH), artMat);
    artMesh.position.z = artZ;
    rootGrp.add(artMesh);
  } else if (style === "canvas") {
    // Floating frameless gallery-wrap canvas with dark shadow gap
    const depth = 0.036;
    outerW = imgW;
    outerH = imgH;

    addStaticPart(
      new THREE.BoxGeometry(imgW * 0.90, imgH * 0.90, 0.020),
      mats.shadowGap,
      0, 0, 0.010, false, false
    );
    addStaticPart(
      makeBeveledBox(imgW, imgH, depth, 0.006, highTier),
      mats.canvasEdge,
      0, 0, 0.020 + depth * 0.5, true, true
    );

    artZ = 0.020 + depth + 0.003;
    const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(imgW - 0.004, imgH - 0.004), artMat);
    artMesh.position.z = artZ;
    rootGrp.add(artMesh);
  } else if (style === "poster-hanger") {
    // Unframed print with slight paper curl clamped by wooden poster hanger bars top & bottom
    outerW = imgW + 0.04;
    outerH = imgH + 0.06;

    addStaticPart(
      makeBeveledBox(outerW, 0.028, 0.022, 0.005, highTier),
      mats.lightOak,
      0, imgH * 0.5 + 0.010, 0.016, true, true
    );
    addStaticPart(
      makeBeveledBox(outerW, 0.024, 0.020, 0.004, highTier),
      mats.lightOak,
      0, -imgH * 0.5 - 0.008, 0.020, true, true
    );

    const posterMesh = new THREE.Mesh(makeCurledPosterGeo(imgW, imgH, highTier), artMat);
    posterMesh.position.z = 0.012;
    posterMesh.castShadow = false;
    posterMesh.receiveShadow = true;
    rootGrp.add(posterMesh);
    artZ = 0.026;
  } else {
    // "poster-clips": unframed print with slight paper curl + twin brushed-brass binder clips
    outerW = imgW;
    outerH = imgH + 0.03;

    const posterMesh = new THREE.Mesh(makeCurledPosterGeo(imgW, imgH, highTier), artMat);
    posterMesh.position.z = 0.012;
    posterMesh.receiveShadow = true;
    rootGrp.add(posterMesh);

    const clipOffX = Math.max(0.10, imgW * 0.34);
    [-clipOffX, clipOffX].forEach((cx) => {
      addStaticPart(
        makeBeveledBox(0.032, 0.038, 0.020, 0.004, highTier),
        mats.brass,
        cx, imgH * 0.5 + 0.004, 0.018, true, true
      );
    });
    artZ = 0.026;
  }

  // Subtle brass highlight halo behind frame edge (zero wash-out on the photo itself)
  const rimMat = new THREE.MeshBasicMaterial({
    color: 0xe6b672,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(outerW + 0.048, outerH + 0.048), rimMat);
  rim.position.z = 0.005;
  rim.userData.noAO = true;
  rootGrp.add(rim);

  // Subtle picture-light glow strip above non-leaning frames (high tier only; capped so exposure stays natural)
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffe4b3,
    transparent: true,
    opacity: (!highTier || leaning) ? 0.0 : 0.16,
    depthWrite: false,
  });
  if (highTier && !leaning) {
    const glowBar = new THREE.Mesh(new THREE.PlaneGeometry(outerW * 0.62, 0.024), glowMat);
    glowBar.position.set(0, outerH * 0.5 + 0.06, 0.065);
    glowBar.userData.noAO = true;
    rootGrp.add(glowBar);
  }

  // Invisible full-frame raycast hit target covering the ENTIRE frame (moulding + mat + photo)
  const hitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(outerW, outerH),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.z = artZ + 0.004;
  hitMesh.userData.frameHit = hitMeta;
  hitMesh.userData.noAO = true;
  rootGrp.add(hitMesh);

  if (leaning) {
    // Tilt gently back against the wall while resting on a wall picture ledge
    rootGrp.rotation.x = -0.12;
  }

  if (item.src) {
    texLoader.load(item.src, (tex) => {
      if (!onLoadCheck()) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      ownedTextures.push(tex);
      artMat.map = tex;
      artMat.color.setHex(0xffffff);
      artMat.needsUpdate = true;
    });
  }

  return { group: rootGrp, rimMat, glowMat, artMat, hitMesh, outerW, outerH, leaning: Boolean(leaning), mergedStatic: Boolean(mergeStatic) };
}

function addTableLamp(parent, batcher, baseMat, texLib, highTier, lampCones, sssShades, x, y, z, scale = 1.0) {
  const lod = getLOD(highTier);
  batcher.addAt(makeTurnedLampBase(scale, highTier), baseMat, x, y, z, 0, true, true);

  const g = new THREE.Group();
  g.position.set(x, y, z);

  const shadeMat = createSSSMaterial("lampshade", highTier, texLib.get("linen", 2, 2));
  sssShades.push(shadeMat);

  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * scale, 0.20 * scale, 0.24 * scale, lod.lathe, 1, true),
    shadeMat
  );
  shade.position.y = 0.42 * scale;
  g.add(shade);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.038 * scale, Math.max(8, lod.curve), Math.max(6, lod.curve)),
    new THREE.MeshBasicMaterial({ color: 0xffe8be })
  );
  bulb.position.y = 0.40 * scale;
  bulb.userData.isBulb = true;
  g.add(bulb);

  const cone = createLampCone({
    topRadius: 0.13 * scale,
    bottomRadius: 0.72 * scale,
    height: 1.15 * scale,
    color: 0xffd28c,
    opacity: 0.14,
  });
  cone.position.y = 0.34 * scale;
  g.add(cone);
  lampCones.push(cone);

  parent.add(g);
}

function makeWaxCandleCluster(highTier, sssWaxes) {
  const g = new THREE.Group();
  const lod = getLOD(highTier);
  const waxMat = createSSSMaterial("wax", highTier);
  sssWaxes.push(waxMat);

  const specs = [
    { x: 0, z: 0, r: 0.034, h: 0.15 },
    { x: 0.08, z: 0.035, r: 0.028, h: 0.10 },
  ];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd480 });

  specs.forEach((s) => {
    const pts = [
      [0.001, 0], [s.r * 1.04, 0], [s.r * 1.02, s.h * 0.85],
      [s.r * 0.96, s.h], [s.r * 0.68, s.h * 0.94], [0.001, s.h * 0.92],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, Math.max(10, Math.floor(lod.lathe * 0.65))), waxMat);
    body.position.set(s.x, 0, s.z);
    g.add(body);

    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), flameMat);
    flame.scale.set(0.7, 1.75, 0.7);
    flame.position.set(s.x, s.h + 0.02, s.z);
    flame.userData.isCandleFlame = true;
    flame.userData.baseY = s.h + 0.02;
    g.add(flame);
  });

  return g;
}

function addWallSconce(wallGroup, batcher, wt, brassMat, highTier, lampCones, sssShades, lx, ly) {
  const lod = getLOD(highTier);
  batcher.add(makeSconceBracket(highTier), brassMat, wallMatrix(wt, lx, ly, 0.025), false, false);

  const g = new THREE.Group();
  g.position.set(lx, ly, 0.025);
  const shadeMat = createSSSMaterial("lampshade", highTier);
  sssShades.push(shadeMat);

  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.056, 0.19, Math.max(12, Math.floor(lod.lathe * 0.7)), 1, true),
    shadeMat
  );
  glass.position.set(0, 0.05, 0.09);
  g.add(glass);

  const cone = createLampCone({
    topRadius: 0.07,
    bottomRadius: 0.54,
    height: 1.4,
    color: 0xffd28e,
    opacity: 0.11,
  });
  cone.position.set(0, -0.02, 0.09);
  g.add(cone);
  lampCones.push(cone);

  wallGroup.add(g);
}

function makeHousePlant(highTier, leafMat, scale = 1.0) {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x425c30, roughness: 0.80 });
  const fronds = highTier ? 11 : 7;
  const segX = highTier ? 3 : 2;
  const segY = highTier ? 6 : 3;

  for (let i = 0; i < fronds; i++) {
    const ang = (i / fronds) * Math.PI * 2 + (i % 2) * 0.25;
    const tilt = 0.38 + (i % 3) * 0.24;
    const len = (0.92 + (i % 3) * 0.26) * scale;

    const pivot = new THREE.Group();
    pivot.rotation.y = ang;
    pivot.rotation.x = tilt;

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * scale, 0.015 * scale, len, highTier ? 8 : 5), stemMat);
    stalk.position.y = len * 0.5;
    pivot.add(stalk);

    const bladeGeo = new THREE.PlaneGeometry(0.34 * scale, len * 0.8, segX, segY);
    const pos = bladeGeo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k);
      const u = (y + len * 0.4) / Math.max(len * 0.8, 0.01);
      const midRib = Math.abs(pos.getX(k)) / (0.17 * scale);
      pos.setZ(k, Math.sin(u * Math.PI) * 0.08 * scale - midRib * 0.022 * scale);
      pos.setX(k, pos.getX(k) * Math.sin(Math.min(1, Math.max(0.08, u)) * Math.PI));
    }
    bladeGeo.computeVertexNormals();

    const blade = new THREE.Mesh(bladeGeo, leafMat);
    blade.position.y = len * 0.62;
    pivot.add(blade);
    g.add(pivot);
  }
  return g;
}

// Clean modern open doorway with simple flat white casing + 1.65 m lit hallway continuing floor & next-room wall tint
function addDoorwayHallway(wallGroup, batcher, wt, nbRoom, whiteTrimMat, oakTrimMat, floorMat, highTier, portalMats, hallWallMats) {
  const dw = DOOR_W;
  const dh = DOOR_H;
  const hd = HALL_DEPTH;
  const nbSpec = SPECS[nbRoom.id] || SPECS.foyer;
  const nbTint = new THREE.Color(nbSpec.wallTint);

  // Simple flat crisp white suburban door casings + flat header trim + natural oak threshold
  batcher.add(makeBeveledBox(0.105, dh + 0.06, 0.045, 0.008, highTier), whiteTrimMat, wallMatrix(wt, -dw * 0.5 - 0.052, (dh + 0.06) * 0.5, 0.022), false, true);
  batcher.add(makeBeveledBox(0.105, dh + 0.06, 0.045, 0.008, highTier), whiteTrimMat, wallMatrix(wt, dw * 0.5 + 0.052, (dh + 0.06) * 0.5, 0.022), false, true);
  batcher.add(makeBeveledBox(dw + 0.24, 0.11, 0.05, 0.008, highTier), whiteTrimMat, wallMatrix(wt, 0, dh + 0.055, 0.025), false, true);
  batcher.add(makeBeveledBox(dw + 0.04, 0.016, 0.16, 0.004, highTier), oakTrimMat, wallMatrix(wt, 0, 0.008, 0.0), false, true);

  const hallMat = new THREE.MeshStandardMaterial({
    color: nbTint,
    roughness: 0.84,
    metalness: 0.0,
    emissive: nbTint.clone().multiplyScalar(0.30),
    emissiveIntensity: 0.55,
  });
  hallWallMats.push({ mat: hallMat, baseColor: nbTint });

  // Bake vertex colors onto hallway floor so floorMat (vertexColors: true) renders bright oak, never black
  const hallFloorGeo = bakeWallVertexAO(new THREE.PlaneGeometry(dw + 0.04, hd + 0.12, 2, 2), dw + 0.04, hd + 0.12, 0.10);
  const hallFloor = new THREE.Mesh(hallFloorGeo, floorMat);
  hallFloor.rotation.x = -Math.PI / 2;
  hallFloor.position.set(0, 0.003, -hd * 0.5);
  hallFloor.receiveShadow = true;
  wallGroup.add(hallFloor);

  const hallCeil = new THREE.Mesh(new THREE.PlaneGeometry(dw + 0.04, hd), whiteTrimMat);
  hallCeil.rotation.x = Math.PI / 2;
  hallCeil.position.set(0, dh, -hd * 0.5);
  wallGroup.add(hallCeil);

  const hallSideL = new THREE.Mesh(new THREE.PlaneGeometry(hd, dh), hallMat);
  hallSideL.rotation.y = Math.PI / 2;
  hallSideL.position.set(-dw * 0.5, dh * 0.5, -hd * 0.5);
  const hallSideR = new THREE.Mesh(new THREE.PlaneGeometry(hd, dh), hallMat);
  hallSideR.rotation.y = -Math.PI / 2;
  hallSideR.position.set(dw * 0.5, dh * 0.5, -hd * 0.5);
  wallGroup.add(hallSideL, hallSideR);

  // White baseboard continuing through hallway
  batcher.add(makeBeveledBox(0.025, 0.13, hd, 0.005, highTier), whiteTrimMat, wallMatrix(wt, -dw * 0.5 + 0.012, 0.065, -hd * 0.5), false, true);
  batcher.add(makeBeveledBox(0.025, 0.13, hd, 0.005, highTier), whiteTrimMat, wallMatrix(wt, dw * 0.5 - 0.012, 0.065, -hd * 0.5), false, true);

  const portalMat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: nbTint.clone() },
      uMid: { value: nbTint.clone().multiplyScalar(0.92) },
      uFloor: { value: nbTint.clone().multiplyScalar(0.70) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uFloor;
      varying vec2 vUv;
      void main() {
        float horiz = sin(vUv.x * 3.14159265);
        float reveal = 0.78 + 0.22 * pow(max(horiz, 0.0), 0.35);
        vec3 col = vUv.y < 0.24
          ? mix(uFloor, uMid, smoothstep(0.0, 0.24, vUv.y))
          : mix(uMid, uTop, smoothstep(0.24, 1.0, vUv.y));
        float glow = exp(-pow((vUv.x - 0.5) * 2.2, 2.0) - pow((vUv.y - 0.5) * 2.0, 2.0)) * 0.14;
        gl_FragColor = vec4((col + col * glow) * reveal, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  portalMats.push({ mat: portalMat, tint: nbTint });

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(dw + 0.04, dh + 0.04), portalMat);
  backWall.position.set(0, dh * 0.5, -hd);
  backWall.userData.noAO = true;
  wallGroup.add(backWall);
}

// Big plain suburban window with REAL crystal-clear opening looking straight out onto the 360° sky dome!
function addClearWindowBay(wallGroup, batcher, wt, lx, ly, w, h, frameMat, highTier, texLib, opts = {}) {
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.02,
    transparent: true,
    opacity: 0.11, // crystal clear so the 360° sky dome (horizon trees + clouds) reads crisply outside!
    depthWrite: false,
  });

  const g = new THREE.Group();
  g.position.set(lx, ly, 0.0);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
  glass.position.z = 0.0;
  glass.userData.isWindowGlass = true;
  glass.userData.noAO = true;
  g.add(glass);

  // Clean flat white suburban window casing, sill & light mullions
  const t = 0.075;
  batcher.add(makeBeveledBox(w + t * 2, t, 0.06, 0.008, highTier), frameMat, wallMatrix(wt, lx, ly + h * 0.5 + t * 0.35, 0.028), false, true);
  batcher.add(makeBeveledBox(w + t * 2.4, t * 1.15, 0.14, 0.01, highTier), frameMat, wallMatrix(wt, lx, ly - h * 0.5 - t * 0.35, 0.055), true, true);
  batcher.add(makeBeveledBox(t, h + t, 0.06, 0.008, highTier), frameMat, wallMatrix(wt, lx - w * 0.5 - t * 0.35, ly, 0.028), false, true);
  batcher.add(makeBeveledBox(t, h + t, 0.06, 0.008, highTier), frameMat, wallMatrix(wt, lx + w * 0.5 + t * 0.35, ly, 0.028), false, true);

  const cols = opts.cols || 2;
  for (let i = 1; i < cols; i++) {
    const mx = -w * 0.5 + (w / cols) * i;
    batcher.add(makeMoldingBar(h, "mullion", highTier), frameMat, wallMatrix(wt, lx + mx, ly, 0.01), false, false);
  }
  const rows = opts.rows || 2;
  for (let j = 1; j < rows; j++) {
    const my = -h * 0.5 + (h / rows) * j;
    batcher.add(makeMoldingBar(w, "mullion", highTier), frameMat, wallMatrix(wt, lx, ly + my, 0.01, 0, Math.PI / 2), false, false);
  }

  if (opts.curtains) {
    const curtainMat = createSSSMaterial("curtain", highTier, texLib.get("linen", 2, 4));
    const cw = Math.min(0.60, w * 0.24);
    const ch = h + 0.36;

    const curL = new THREE.Mesh(makeDrapedCurtain(cw, ch, highTier, -1), curtainMat);
    curL.position.set(-w * 0.5 + cw * 0.36, -0.06, 0.12);
    curL.userData.noAO = true;

    const curR = new THREE.Mesh(makeDrapedCurtain(cw, ch, highTier, 1), curtainMat);
    curR.position.set(w * 0.5 - cw * 0.36, -0.06, 0.12);
    curR.userData.noAO = true;
    g.add(curL, curR);
  }

  wallGroup.add(g);
}

function getNeighbours(M, room) {
  const nbs = {};
  DIRS.forEach((d) => {
    const nb = M.neighbour ? M.neighbour(room.id, d.key) : null;
    if (nb) nbs[d.key] = nb;
  });
  return nbs;
}

export function buildRoomScene({
  room,
  M,
  texLib,
  highTier,
  reducedMotion,
  cortexTexture,
  isAlive,
}) {
  const spec = SPECS[room.id] || SPECS.foyer;
  const { w, d, h } = spec;
  const nbs = getNeighbours(M, room);
  const hasContent = Array.isArray(room.content) && room.content.length > 0;

  const group = new THREE.Group();
  group.name = `room-${room.id}`;

  const batcher = new StaticBatcher();
  const ownedTextures = [];
  const texLoader = new THREE.TextureLoader();
  const shutters = [];
  const volumetricMeshes = [];
  const lampCones = [];
  const sssShades = [];
  const sssWaxes = [];
  const interiorLights = [];
  const candleFlames = [];
  const reflectors = [];
  const portalMats = [];
  const hallWallMats = [];
  const colliders = [];
  const doorTriggers = [];
  const frameItems = [];
  const frameHitMeshes = [];
  const anchors = { doorways: [], plaque: null, frames: [] };
  let cortexMesh = null;

  function addCollider(cx, cz, sx, sz) {
    colliders.push({
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5,
    });
  }

  // ---- Bright Modern Suburban Materials (Layered MeshPhysicalMaterial) ----
  const wallMat = createLayeredPlaster(texLib, 3.2, 1.6, spec.wallTint, highTier);
  wallMat.normalScale.set(0.16, 0.16);

  const floorMat = (spec.floorMat === "oak" || spec.floorMat === "parquet")
    ? createLayeredWoodFloor(texLib, spec.floorMat, 4.2, 4.2, w, d, highTier)
    : createArchitecturalPBR(texLib, spec.floorMat, 4.2, 4.2, {
        color: spec.floorMat === "concrete" ? 0xe5e5e0 : 0xdcb49e,
        vertexColors: true,
        normalScale: spec.floorMat === "concrete" ? 0.28 : 0.55,
      });

  // Clean bright white ceiling (vertexColors: false so beveled ceiling boxes & shutters render bright white, never black)
  const ceilMat = createLayeredPlaster(texLib, 3.0, 3.0, 0xfaf8f3, highTier, false);
  ceilMat.normalScale.set(0.12, 0.12);

  const whiteTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xf9f7f2,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: highTier ? 0.22 : 0.0,
    clearcoatRoughness: 0.42,
  });

  const lightOakMat = createArchitecturalPBR(texLib, "oak", 2, 1, {
    color: 0xf5ece0,
    normalScale: 0.30,
    clearcoat: 0.34,
  });
  const warmWoodMat = createArchitecturalPBR(texLib, "walnut", 2, 2, {
    color: 0xc29e78,
    normalScale: 0.32,
  });
  const stoneMat = createArchitecturalPBR(texLib, "stone", 2, 2, {
    color: 0xe6e1d7,
    normalScale: 0.48,
  });
  const charcoalMat = createArchitecturalPBR(texLib, "steel", 1, 1, {
    color: 0x454b52,
    metalness: 0.55,
    normalScale: 0.28,
  });
  const brassMat = createLayeredBrass(texLib, 1, 1, highTier);
  const linenMat = createLayeredFabric(texLib, "linen", 3, 3, highTier, 0xf2ece1);
  const sofaFabricMat = createLayeredFabric(texLib, "linen", 3, 3, highTier, 0xd8e0dc); // fresh soft slate-sage sofa
  const velvetMat = createLayeredFabric(texLib, "velvet", 3, 3, highTier, 0x6f857b);
  const leatherMat = createLayeredLeather(texLib, 2, 2, highTier, 0xc7956d); // warm tan saddle leather

  // ---- Walkable Bright Floor (+ Subtle Planar Reflector in Foyer & Gallery) ----
  const floorGeo = bakeWallVertexAO(new THREE.PlaneGeometry(w, d, 12, 12), w, d, 0.20);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  floorMesh.name = "walkable-floor";
  group.add(floorMesh);

  if (spec.reflector && highTier) {
    const refl = createFloorReflector(w - 0.14, d - 0.14, {
      color: 0xe6dccd,
      opacity: room.id === "gallery" ? 0.26 : 0.22,
      textureSize: 512,
    });
    group.add(refl);
    reflectors.push(refl);
  }

  // ---- Wall Transforms, Gallery Wall & Plaque Wall ------------------------
  const wallTransforms = {
    n: { pos: [0, h * 0.5, -d * 0.5], rotY: 0, span: w },
    e: { pos: [w * 0.5, h * 0.5, 0], rotY: -Math.PI / 2, span: d },
    s: { pos: [0, h * 0.5, d * 0.5], rotY: Math.PI, span: w },
    w: { pos: [-w * 0.5, h * 0.5, 0], rotY: Math.PI / 2, span: d },
  };

  const wallPhotos = Array.isArray(room.walls) ? room.walls : [];
  let galleryWall = null;
  if (wallPhotos.length > 0) {
    galleryWall =
      DIRS.map((x) => x.key).find((k) => !nbs[k] && !spec.winWalls.includes(k)) ||
      DIRS.map((x) => x.key).find((k) => !spec.winWalls.includes(k)) ||
      DIRS.map((x) => x.key).find((k) => !nbs[k]) ||
      "n";
  }

  let plaqueWall = null;
  if (hasContent) {
    plaqueWall =
      DIRS.map((x) => x.key).find((k) => !nbs[k] && !spec.winWalls.includes(k) && k !== galleryWall) ||
      DIRS.map((x) => x.key).find((k) => !nbs[k] && k !== galleryWall) ||
      DIRS.map((x) => x.key).find((k) => k !== galleryWall) ||
      "n";
  }

  DIRS.forEach(({ key }) => {
    const wt = wallTransforms[key];
    const nb = nbs[key];
    const hasWindow = spec.winWalls.includes(key);
    const wallGroup = new THREE.Group();
    wallGroup.position.set(wt.pos[0], 0, wt.pos[2]);
    wallGroup.rotation.y = wt.rotY;

    // ---- Build Wall Geometry with REAL Open Cutouts for Doorways & Windows! ----
    if (nb && hasWindow) {
      // Wall has BOTH a center doorway AND two flanking open picture windows (e.g. Living Room)
      const pierW = (wt.span - DOOR_W) * 0.5;
      const fw = Math.max(1.3, pierW - 1.25);
      const fh = Math.min(h - 1.15, 1.75);
      const sillY = 0.78;
      const winTopY = sillY + fh;
      const winCenterY = sillY + fh * 0.5;

      // Top transom above doorway
      addWallSegment(wallGroup, wallMat, DOOR_W, h - DOOR_H, 0, DOOR_H + (h - DOOR_H) * 0.5);

      [-1, 1].forEach((side) => {
        const pierCenter = side * (DOOR_W * 0.5 + pierW * 0.5);
        const sideMargin = (pierW - fw) * 0.5;
        // Left/right mullions around the flanking window cutout
        addWallSegment(wallGroup, wallMat, sideMargin, h, pierCenter - (fw * 0.5 + sideMargin * 0.5), h * 0.5);
        addWallSegment(wallGroup, wallMat, sideMargin, h, pierCenter + (fw * 0.5 + sideMargin * 0.5), h * 0.5);
        addWallSegment(wallGroup, wallMat, fw, sillY, pierCenter, sillY * 0.5);
        addWallSegment(wallGroup, wallMat, fw, h - winTopY, pierCenter, winTopY + (h - winTopY) * 0.5);

        addClearWindowBay(wallGroup, batcher, wt, pierCenter, winCenterY, fw, fh, whiteTrimMat, highTier, texLib, {
          cols: 2,
          rows: 2,
          curtains: room.id === "living",
        });

        const shaft = createVolumetricShaft({
          width: fw * 0.85,
          length: Math.min(w, d) * 0.52,
          color: 0xfff6e2,
          opacity: 0.11,
        });
        shaft.position.set(pierCenter, winTopY - 0.12, 0.22);
        shaft.rotation.x = -0.68;
        wallGroup.add(shaft);
        volumetricMeshes.push(shaft);
      });

      // Simple flat white baseboards on left & right piers
      batcher.add(makeBeveledBox(pierW, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, -(DOOR_W * 0.5 + pierW * 0.5), 0.07, 0.014), false, true);
      batcher.add(makeBeveledBox(pierW, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, DOOR_W * 0.5 + pierW * 0.5, 0.07, 0.014), false, true);
    } else if (nb) {
      // Wall with open doorway only
      const pierW = (wt.span - DOOR_W) * 0.5;
      addWallSegment(wallGroup, wallMat, pierW, h, -(DOOR_W * 0.5 + pierW * 0.5), h * 0.5);
      addWallSegment(wallGroup, wallMat, pierW, h, DOOR_W * 0.5 + pierW * 0.5, h * 0.5);
      addWallSegment(wallGroup, wallMat, DOOR_W, h - DOOR_H, 0, DOOR_H + (h - DOOR_H) * 0.5);

      batcher.add(makeBeveledBox(pierW, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, -(DOOR_W * 0.5 + pierW * 0.5), 0.07, 0.014), false, true);
      batcher.add(makeBeveledBox(pierW, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, DOOR_W * 0.5 + pierW * 0.5, 0.07, 0.014), false, true);
    } else if (hasWindow) {
      // Wall with big plain open window looking straight out onto the 360° sky dome!
      const isWideGlass = room.id === "garage" || room.id === "observatory" || room.id === "garden";
      const winW = isWideGlass ? wt.span - 1.3 : Math.min(wt.span - 2.2, 5.4);
      const sillY = isWideGlass ? 0.42 : 0.72;
      const headMargin = 0.46;
      const winH = Math.max(1.4, h - sillY - headMargin);
      const winTopY = sillY + winH;
      const winY = sillY + winH * 0.5;
      const sideW = (wt.span - winW) * 0.5;

      addWallSegment(wallGroup, wallMat, sideW, h, -(winW * 0.5 + sideW * 0.5), h * 0.5);
      addWallSegment(wallGroup, wallMat, sideW, h, winW * 0.5 + sideW * 0.5, h * 0.5);
      addWallSegment(wallGroup, wallMat, winW, sillY, 0, sillY * 0.5);
      addWallSegment(wallGroup, wallMat, winW, h - winTopY, 0, winTopY + (h - winTopY) * 0.5);

      batcher.add(makeBeveledBox(wt.span, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, 0, 0.07, 0.014), false, true);

      addClearWindowBay(wallGroup, batcher, wt, 0, winY, winW, winH, whiteTrimMat, highTier, texLib, {
        cols: isWideGlass ? 4 : 3,
        rows: 2,
        curtains: room.id === "gallery" || room.id === "newsroom" || room.id === "foyer",
      });

      const shaft = createVolumetricShaft({
        width: Math.min(winW * 0.78, 3.8),
        length: Math.min(w, d) * 0.58,
        color: 0xfff6e4,
        opacity: 0.11,
      });
      shaft.position.set(0, winTopY - 0.14, 0.22);
      shaft.rotation.x = -0.68;
      wallGroup.add(shaft);
      volumetricMeshes.push(shaft);
    } else {
      // Solid bright painted wall
      addWallSegment(wallGroup, wallMat, wt.span, h, 0, h * 0.5);
      batcher.add(makeBeveledBox(wt.span, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, 0, 0.07, 0.014), false, true);
    }

    // Subtle slim white flat ceiling trim (no heavy Victorian crown)
    batcher.add(makeBeveledBox(wt.span, 0.06, 0.032, 0.006, highTier), whiteTrimMat, wallMatrix(wt, 0, h - 0.03, 0.016), false, true);

    // Open sunlit/lamplit doorway hallway + walk-in trigger + DOM overlay anchor
    if (nb) {
      addDoorwayHallway(wallGroup, batcher, wt, nb, whiteTrimMat, lightOakMat, floorMat, highTier, portalMats, hallWallMats);
      wallGroup.updateMatrixWorld(true);

      const anchorLocal = new THREE.Vector3(0, 1.42, 0.14);
      anchorLocal.applyMatrix4(wallGroup.matrixWorld);
      anchors.doorways.push({ roomId: nb.id, name: nb.name, dir: key, worldPos: anchorLocal });

      const trigLocal = new THREE.Vector3(0, 0, -0.12);
      trigLocal.applyMatrix4(wallGroup.matrixWorld);
      doorTriggers.push({ dir: key, roomId: nb.id, x: trigLocal.x, z: trigLocal.z, halfW: DOOR_W * 0.45 });
    }

    // Clean modern light-oak & brass room plaque
    if (plaqueWall === key) {
      const px = nb ? Math.min(wt.span * 0.30, 2.65) : (hasWindow ? Math.min(wt.span * 0.42, wt.span * 0.5 - 0.58) : 0);
      const py = 1.50;
      batcher.add(makeBeveledBox(0.76, 0.44, 0.04, 0.01, highTier), lightOakMat, wallMatrix(wt, px, py, 0.02), true, true);
      batcher.add(makeBeveledBox(0.66, 0.34, 0.02, 0.006, highTier), brassMat, wallMatrix(wt, px, py, 0.042), false, true);

      wallGroup.updateMatrixWorld(true);
      const pWorld = new THREE.Vector3(px, py, 0.10);
      pWorld.applyMatrix4(wallGroup.matrixWorld);
      anchors.plaque = { roomId: room.id, name: room.name, worldPos: pWorld };
    }

    // ---- Asymmetric Salon Wall Hang (mixed frame styles, posters, 1 leaning frame; Foyer portraits = 1 group) ----
    if (galleryWall === key && wallPhotos.length > 0) {
      const isPortraitSet = room.id === "foyer" && wallPhotos.every((p) => /\/portrait\//.test(p.src || ""));
      const salonMats = {
        lightOak: lightOakMat,
        blackMetal: new THREE.MeshPhysicalMaterial({ color: 0x1a1c1e, metalness: 0.78, roughness: 0.34 }),
        brass: brassMat,
        matBoard: new THREE.MeshStandardMaterial({ color: 0xfbf9f4, roughness: 0.90 }),
        canvasEdge: new THREE.MeshStandardMaterial({ color: 0xf0ebe2, roughness: 0.86 }),
        shadowGap: new THREE.MeshStandardMaterial({ color: 0x171819, roughness: 0.95 }),
      };

      const preset = SALON_LAYOUTS[room.id] || [];
      wallGroup.updateMatrixWorld(true);

      const groupCorners = [];
      const groupItems = [];
      let sumX = 0, sumY = 0, sumZ = 0;

      wallPhotos.forEach((item, idx) => {
        const lay = preset[idx] || {
          x: (nb ? 1.5 : -1.5) + (idx % 4) * 0.95,
          y: 1.65 - Math.floor(idx / 4) * 0.65,
          imgW: 0.72,
          imgH: 0.48,
          style: idx % 2 ? "black-metal" : "oak-mat",
        };
        const groupId = isPortraitSet ? "portraits" : null;
        const fIdx = frameItems.length;

        const baseZ = lay.leaning ? 0.055 : 0.01;
        const built = makeSalonPiece({
          item,
          layout: lay,
          mats: salonMats,
          highTier,
          batcher,
          wt,
          baseZ,
          texLoader,
          ownedTextures,
          onLoadCheck: isAlive,
          hitMeta: { index: fIdx, groupId, itemIndex: idx },
        });

        built.group.position.set(lay.x, lay.y, baseZ);
        wallGroup.add(built.group);
        frameHitMeshes.push(built.hitMesh);

        // Add a sleek beveled wall picture ledge underneath any leaning frame (merged in StaticBatcher)
        if (lay.leaning) {
          const ledgeY = lay.y - built.outerH * 0.5 - 0.018;
          const ledgeW = built.outerW + 0.16;
          batcher.add(
            makeBeveledBox(ledgeW, 0.032, 0.13, 0.006, highTier),
            whiteTrimMat,
            wallMatrix(wt, lay.x, ledgeY, 0.065),
            true,
            true
          );
          batcher.add(
            makeBeveledBox(ledgeW, 0.022, 0.016, 0.004, highTier),
            whiteTrimMat,
            wallMatrix(wt, lay.x, ledgeY + 0.022, 0.122),
            false,
            true
          );
        }

        // Exact 4 outer world corners covering the full frame (moulding + mat + photo)
        const hwF = built.outerW * 0.5;
        const hhF = built.outerH * 0.5;
        const cz = baseZ + 0.03;
        const corners = [
          new THREE.Vector3(lay.x - hwF, lay.y + hhF, cz).applyMatrix4(wallGroup.matrixWorld),
          new THREE.Vector3(lay.x + hwF, lay.y + hhF, cz).applyMatrix4(wallGroup.matrixWorld),
          new THREE.Vector3(lay.x + hwF, lay.y - hhF, cz).applyMatrix4(wallGroup.matrixWorld),
          new THREE.Vector3(lay.x - hwF, lay.y - hhF, cz).applyMatrix4(wallGroup.matrixWorld),
        ];
        const wPos = new THREE.Vector3(lay.x, lay.y, cz + 0.04).applyMatrix4(wallGroup.matrixWorld);
        const alt = item.alt || `${room.name} photograph ${idx + 1}`;

        frameItems.push({
          index: fIdx,
          groupId,
          group: built.group,
          rimMat: built.rimMat,
          glowMat: built.glowMat,
          artMat: built.artMat,
          leaning: built.leaning,
          mergedStatic: built.mergedStatic,
          baseZ,
          highlight: 0,
          targetHighlight: 0,
          src: item.src || "",
          alt,
        });

        if (isPortraitSet) {
          groupCorners.push(...corners);
          groupItems.push({ index: fIdx, src: item.src || "", alt, worldPos: wPos });
          sumX += wPos.x;
          sumY += wPos.y;
          sumZ += wPos.z;
        } else {
          anchors.frames.push({
            isGroup: false,
            index: fIdx,
            src: item.src || "",
            alt,
            worldPos: wPos,
            corners,
          });
        }
      });

      // Foyer portraits expose ONE single accessible DOM button covering the whole group's bounding box
      if (isPortraitSet && groupItems.length > 0) {
        const n = groupItems.length;
        anchors.frames.push({
          isGroup: true,
          groupId: "portraits",
          label: `Portraits (${n})`,
          caption: `Portraits · ${n} photos`,
          items: groupItems,
          worldPos: new THREE.Vector3(sumX / n, sumY / n, sumZ / n),
          corners: groupCorners,
        });
      }
    }

    // Subtle brass wall sconces for evening light
    const sx = Math.min(wt.span * 0.43, 4.1);
    [-sx, sx].forEach((xPos) => {
      if (hasWindow && Math.abs(xPos) < wt.span * 0.40) return;
      if (galleryWall === key && Math.abs(xPos) < wt.span * 0.38) return;
      addWallSconce(wallGroup, batcher, wt, brassMat, highTier, lampCones, sssShades, xPos, Math.min(h - 0.55, 2.25));
    });

    group.add(wallGroup);
  });

  // ---- Bright White Ceiling + Clean White Skylight Oculus + Shutters ------
  const oculusW = w * 0.50;
  const oculusD = d * 0.50;
  batcher.addAt(makeBeveledBox(w, 0.16, (d - oculusD) * 0.5, 0.012, highTier), ceilMat, 0, h + 0.05, -(oculusD + (d - oculusD) * 0.5) * 0.5, 0, false, true);
  batcher.addAt(makeBeveledBox(w, 0.16, (d - oculusD) * 0.5, 0.012, highTier), ceilMat, 0, h + 0.05, (oculusD + (d - oculusD) * 0.5) * 0.5, 0, false, true);
  batcher.addAt(makeBeveledBox((w - oculusW) * 0.5, 0.16, oculusD, 0.012, highTier), ceilMat, -(oculusW + (w - oculusW) * 0.5) * 0.5, h + 0.05, 0, 0, false, true);
  batcher.addAt(makeBeveledBox((w - oculusW) * 0.5, 0.16, oculusD, 0.012, highTier), ceilMat, (oculusW + (w - oculusW) * 0.5) * 0.5, h + 0.05, 0, 0, false, true);

  batcher.addAt(makeBeveledBox(oculusW + 0.12, 0.08, 0.07, 0.01, highTier), whiteTrimMat, 0, h - 0.01, -oculusD * 0.5);
  batcher.addAt(makeBeveledBox(oculusW + 0.12, 0.08, 0.07, 0.01, highTier), whiteTrimMat, 0, h - 0.01, oculusD * 0.5);
  batcher.addAt(makeBeveledBox(0.07, 0.08, oculusD, 0.01, highTier), whiteTrimMat, -oculusW * 0.5, h - 0.01, 0);
  batcher.addAt(makeBeveledBox(0.07, 0.08, oculusD, 0.01, highTier), whiteTrimMat, oculusW * 0.5, h - 0.01, 0);

  const shutterGeo = makeBeveledBox(oculusW * 0.51, 0.05, oculusD + 0.04, 0.008, highTier);
  const shutterL = new THREE.Mesh(shutterGeo, ceilMat);
  shutterL.position.set(-oculusW * 0.25, h + 0.02, 0);
  shutterL.userData.baseX = -oculusW * 0.25;
  shutterL.userData.slideDir = -1;
  shutterL.userData.slideDist = oculusW * 0.52;

  const shutterR = new THREE.Mesh(shutterGeo.clone(), ceilMat);
  shutterR.position.set(oculusW * 0.25, h + 0.02, 0);
  shutterR.userData.baseX = oculusW * 0.25;
  shutterR.userData.slideDir = 1;
  shutterR.userData.slideDist = oculusW * 0.52;
  group.add(shutterL, shutterR);
  shutters.push(shutterL, shutterR);

  // ---- Homey Modern Suburban Furnishings + Walkable Colliders -------------
  if (room.id === "foyer") {
    // Bright entryway: woven runner rug, white-and-oak entry console, ceramic/brass table lamp & potted plant
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2), linenMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.007, 0.6);
    rug.receiveShadow = true;
    group.add(rug);

    const cx = -3.15;
    const cz = 3.85;
    batcher.addAt(makeBeveledBox(1.65, 0.055, 0.44, 0.012, highTier), lightOakMat, cx, 0.82, cz, 0, true, true);
    batcher.addAt(makeBeveledBox(1.52, 0.04, 0.34, 0.008, highTier), whiteTrimMat, cx, 0.24, cz, 0, false, true);
    [[-0.70, -0.15], [0.70, -0.15], [-0.70, 0.15], [0.70, 0.15]].forEach(([lx, lz]) => {
      batcher.addAt(makeTurnedLeg(0.80, 0.025, "tapered", highTier), whiteTrimMat, cx + lx, 0, cz + lz, 0, true, true);
    });
    addContactAO(group, texLib, cx, cz, 1.95, 0.80, 0.34);
    addCollider(cx, cz, 1.80, 0.62);

    addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, cx - 0.42, 0.85, cz, 1.0);
    const candles = makeWaxCandleCluster(highTier, sssWaxes);
    candles.position.set(cx + 0.36, 0.85, cz + 0.02);
    group.add(candles);
    candles.traverse((c) => { if (c.userData.isCandleFlame) candleFlames.push(c); });
  }

  if (room.id === "living") {
    // Bright suburban family living room: cozy sofa + coffee table on cream carpet rug FACING a modern oak & white media shelf holding the live Cortex hologram!
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.4), linenMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.2, 0.008, 0.2);
    rug.receiveShadow = true;
    group.add(rug);

    // Modern oak-and-white media wall / low hearth shelf in NE bay (clear of all 4 open doorways!)
    const mx = 3.25;
    const mz = -3.05;
    const mediaRot = -Math.PI * 0.25;
    const mMat = (lx, ly, lz) => new THREE.Matrix4()
      .makeTranslation(mx, 0, mz)
      .multiply(new THREE.Matrix4().makeRotationY(mediaRot))
      .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));

    // White architectural surround + natural oak media console credenza
    batcher.add(makeBeveledBox(2.45, 0.56, 0.54, 0.016, highTier), whiteTrimMat, mMat(0, 0.34, 0.14), true, true);
    batcher.add(makeBeveledBox(2.52, 0.06, 0.58, 0.014, highTier), lightOakMat, mMat(0, 0.65, 0.14), true, true);
    [[-1.08, -0.16], [1.08, -0.16], [-1.08, 0.38], [1.08, 0.38]].forEach(([lx, lz]) => {
      batcher.add(makeTurnedLeg(0.10, 0.022, "tapered", highTier), lightOakMat, mMat(lx, 0, lz));
    });
    // Slim dark-framed screen housing above the oak media shelf for the live Cortex hologram
    batcher.add(makeBeveledBox(1.72, 1.06, 0.055, 0.014, highTier), charcoalMat, mMat(0, 1.54, 0.08), true, true);
    addCollider(mx, mz, 2.3, 2.2);

    const mediaGroup = new THREE.Group();
    mediaGroup.position.set(mx, 0, mz);
    mediaGroup.rotation.y = mediaRot;

    const cortexMat = new THREE.MeshBasicMaterial({
      map: cortexTexture || null,
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      toneMapped: false,
    });
    cortexMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.60, 0.96), cortexMat);
    cortexMesh.position.set(0, 1.54, 0.115);
    cortexMesh.userData.noAO = true;
    mediaGroup.add(cortexMesh);

    const cortexLight = new THREE.PointLight(0x4be6a6, 0.95, 4.8, 1.8);
    cortexLight.position.set(0, 1.55, 0.55);
    mediaGroup.add(cortexLight);
    interiorLights.push(cortexLight);
    group.add(mediaGroup);
    addContactAO(group, texLib, mx, mz, 2.75, 1.75, 0.34);

    // Cozy family sofa facing the media/Cortex shelf across the coffee table
    const sx = -1.65;
    const sz = 1.85;
    const sRot = Math.PI * 0.75; // faces NE directly toward the media shelf!
    const sMat = (lx, ly, lz) => new THREE.Matrix4()
      .makeTranslation(sx, 0, sz)
      .multiply(new THREE.Matrix4().makeRotationY(sRot))
      .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));

    batcher.add(makeBeveledBox(2.55, 0.24, 0.96, 0.02, highTier), lightOakMat, sMat(0, 0.24, 0), true, true);
    batcher.add(makeBeveledBox(0.18, 0.46, 0.92, 0.024, highTier), sofaFabricMat, sMat(-1.24, 0.52, 0), true, true);
    batcher.add(makeBeveledBox(0.18, 0.46, 0.92, 0.024, highTier), sofaFabricMat, sMat(1.24, 0.52, 0), true, true);
    [[-1.12, -0.36], [1.12, -0.36], [-1.12, 0.36], [1.12, 0.36]].forEach(([lx, lz]) => {
      batcher.add(makeTurnedLeg(0.14, 0.026, "tapered", highTier), lightOakMat, sMat(lx, 0, lz), true, true);
    });
    batcher.add(makeSoftCushion(0.76, 0.18, 0.80, highTier, { tufted: true, tuftsX: 2, tuftsZ: 1 }), sofaFabricMat, sMat(-0.78, 0.44, 0.02), true, true);
    batcher.add(makeSoftCushion(0.76, 0.18, 0.80, highTier, { tufted: true, tuftsX: 2, tuftsZ: 1 }), sofaFabricMat, sMat(0, 0.44, 0.02), true, true);
    batcher.add(makeSoftCushion(0.76, 0.18, 0.80, highTier, { tufted: true, tuftsX: 2, tuftsZ: 1 }), sofaFabricMat, sMat(0.78, 0.44, 0.02), true, true);
    batcher.add(makeSoftCushion(0.75, 0.44, 0.22, highTier, { tufted: true, tuftsX: 2, tuftsZ: 1 }), sofaFabricMat, sMat(-0.78, 0.70, -0.34), true, true);
    batcher.add(makeSoftCushion(0.75, 0.44, 0.22, highTier, { tufted: true, tuftsX: 2, tuftsZ: 1 }), sofaFabricMat, sMat(0, 0.70, -0.34), true, true);
    batcher.add(makeSoftCushion(0.75, 0.44, 0.22, highTier, { tufted: true, tuftsX: 2, tuftsZ: 1 }), sofaFabricMat, sMat(0.78, 0.70, -0.34), true, true);
    batcher.add(makeSoftCushion(0.44, 0.30, 0.16, highTier), leatherMat, sMat(0.86, 0.64, -0.14), true, true);
    addContactAO(group, texLib, sx, sz, 2.75, 1.85, 0.36);
    addCollider(sx, sz, 2.25, 2.15);

    // Light-oak coffee table between sofa and media shelf
    const tx = 0.25;
    const tz = 0.05;
    const tMat = (lx, ly, lz) => new THREE.Matrix4()
      .makeTranslation(tx, 0, tz)
      .multiply(new THREE.Matrix4().makeRotationY(sRot))
      .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    batcher.add(makeBeveledBox(1.36, 0.06, 0.76, 0.016, highTier), lightOakMat, tMat(0, 0.40, 0), true, true);
    [[-0.54, -0.26], [0.54, -0.26], [-0.54, 0.26], [0.54, 0.26]].forEach(([lx, lz]) => {
      batcher.add(makeTurnedLeg(0.38, 0.02, "tapered", highTier), lightOakMat, tMat(lx, 0, lz), true, true);
    });
    addContactAO(group, texLib, tx, tz, 1.55, 1.15, 0.34);
    addCollider(tx, tz, 1.35, 1.35);

    const candles = makeWaxCandleCluster(highTier, sssWaxes);
    candles.position.set(tx, 0.43, tz);
    group.add(candles);
    candles.traverse((c) => { if (c.userData.isCandleFlame) candleFlames.push(c); });

    // Warm side end-table + table lamp beside sofa for cozy evening glow
    const ex = -3.35;
    const ez = 0.35;
    batcher.addAt(makeBeveledBox(0.56, 0.045, 0.56, 0.012, highTier), lightOakMat, ex, 0.58, ez, 0, true, true);
    [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(([lx, lz]) => {
      batcher.addAt(makeTurnedLeg(0.56, 0.018, "tapered", highTier), lightOakMat, ex + lx, 0, ez + lz, 0, true, true);
    });
    addCollider(ex, ez, 0.68, 0.68);
    addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, ex, 0.605, ez, 0.96);
  }

  if (room.id === "observatory") {
    // Bright sky-blue sunroom lounge with cozy viewing daybed under the skylight
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.2), linenMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.008, -2.8);
    rug.receiveShadow = true;
    group.add(rug);

    batcher.addAt(makeBeveledBox(3.0, 0.28, 1.02, 0.018, highTier), lightOakMat, 0, 0.22, -3.1, 0, true, true);
    [[-1.32, -0.4], [1.32, -0.4], [-1.32, 0.4], [1.32, 0.4]].forEach(([lx, lz]) => {
      batcher.addAt(makeTurnedLeg(0.12, 0.024, "tapered", highTier), lightOakMat, lx, 0, -3.1 + lz, 0, true, true);
    });
    batcher.addAt(makeSoftCushion(2.86, 0.17, 0.92, highTier, { tufted: true, tuftsX: 5, tuftsZ: 1 }), velvetMat, 0, 0.43, -3.1, 0, true, true);
    addContactAO(group, texLib, 0, -3.1, 3.3, 1.35, 0.34);
    addCollider(0, -3.1, 3.15, 1.18);
  }

  if (room.id === "garden") {
    // Bright sunlit backyard sunroom / conservatory with white planter boxes & backlit SSS foliage
    for (let i = -2; i <= 2; i++) {
      batcher.addAt(makeBeveledBox(w - 0.2, 0.12, 0.10, 0.012, highTier), whiteTrimMat, 0, h - 0.10, i * 2.0);
    }

    const leafMat = createSSSMaterial("leaf", highTier);
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x33271d, roughness: 0.95 });
    const planterSpots = [
      { x: -3.25, z: -3.85, pw: 2.4, pd: 1.1 },
      { x: 3.15,  z: -3.85, pw: 2.4, pd: 1.1 },
      { x: 3.85,  z: 2.75,  pw: 1.1, pd: 2.5 },
    ];
    planterSpots.forEach((ps) => {
      batcher.addAt(makeBeveledBox(ps.pw, 0.50, ps.pd, 0.018, highTier), whiteTrimMat, ps.x, 0.25, ps.z, 0, true, true);
      batcher.addAt(makeBeveledBox(ps.pw + 0.08, 0.055, ps.pd + 0.08, 0.012, highTier), lightOakMat, ps.x, 0.51, ps.z, 0, true, true);
      addContactAO(group, texLib, ps.x, ps.z, ps.pw + 0.35, ps.pd + 0.35, 0.36);
      addCollider(ps.x, ps.z, ps.pw + 0.2, ps.pd + 0.2);

      const soil = new THREE.Mesh(new THREE.PlaneGeometry(ps.pw - 0.14, ps.pd - 0.14), soilMat);
      soil.rotation.x = -Math.PI / 2;
      soil.position.set(ps.x, 0.545, ps.z);
      group.add(soil);

      const p1 = makeHousePlant(highTier, leafMat, 1.12);
      p1.position.set(ps.x - ps.pw * 0.22, 0.54, ps.z);
      const p2 = makeHousePlant(highTier, leafMat, 0.92);
      p2.position.set(ps.x + ps.pw * 0.22, 0.54, ps.z + 0.08);
      group.add(p1, p2);
    });

    addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, 0, h - 1.35, 0, 1.15);
    batcher.addAt(new THREE.CylinderGeometry(0.012, 0.012, 0.95, getLOD(highTier).lathe), whiteTrimMat, 0, h - 0.48, 0);
  }

  if (room.id === "office") {
    // Bright modern home office: pale sage walls, light oak desk, cognac leather chair, white shelving
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.2), linenMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(2.4, 0.008, 0);
    rug.receiveShadow = true;
    group.add(rug);

    const dx = 2.95;
    batcher.addAt(makeBeveledBox(1.04, 0.065, 2.70, 0.014, highTier), lightOakMat, dx, 0.76, 0, 0, true, true);
    batcher.addAt(makeBeveledBox(0.58, 0.014, 0.98, 0.005, highTier), leatherMat, dx - 0.08, 0.80, 0.05, 0, false, true);
    [-1.12, 1.12].forEach((lz) => {
      batcher.addAt(makeBeveledBox(0.82, 0.74, 0.09, 0.014, highTier), whiteTrimMat, dx, 0.37, lz, 0, true, true);
    });
    addCollider(dx, 0, 1.2, 2.85);

    batcher.addAt(makeSoftCushion(0.48, 0.10, 0.48, highTier), leatherMat, dx - 0.94, 0.50, 0.05, 0, true, true);
    batcher.addAt(makeSoftCushion(0.10, 0.44, 0.46, highTier), leatherMat, dx - 1.15, 0.74, 0.05, 0, true, true);
    [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]].forEach(([sx, sz]) => {
      batcher.addAt(makeTurnedLeg(0.46, 0.02, "tapered", highTier), lightOakMat, dx - 0.94 + sx, 0, 0.05 + sz, 0, true, true);
    });
    addCollider(dx - 0.96, 0.05, 0.72, 0.68);
    addContactAO(group, texLib, dx, 0, 1.45, 3.0, 0.36);
    addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, dx + 0.12, 0.798, -0.85, 0.95);
  }

  if (room.id === "workshop") {
    // Bright crisp home maker studio: white walls, pale concrete floor, oak workbench, clean charcoal frames & pendant lights
    const bx = -3.45;
    batcher.addAt(makeBeveledBox(0.98, 0.08, 3.25, 0.014, highTier), lightOakMat, bx, 0.88, 0, 0, true, true);
    [-1.42, 0, 1.42].forEach((lz) => {
      batcher.addAt(makeBeveledBox(0.84, 0.85, 0.07, 0.01, highTier), charcoalMat, bx, 0.425, lz, 0, true, true);
    });
    addContactAO(group, texLib, bx, 0, 1.35, 3.55, 0.36);
    addCollider(bx, 0, 1.15, 3.4);

    const lod = getLOD(highTier);
    const hoodPts = [
      [0.03, 0.18], [0.05, 0.15], [0.14, 0.10], [0.24, 0.02], [0.25, 0.0], [0.23, 0.0],
    ].map(([r, y]) => new THREE.Vector2(r, y));

    [-0.95, 0.95].forEach((pz) => {
      batcher.addAt(new THREE.CylinderGeometry(0.012, 0.012, h - 2.38, 10), charcoalMat, bx + 0.08, h - (h - 2.38) * 0.5, pz);
      batcher.addAt(new THREE.LatheGeometry(hoodPts, lod.lathe), whiteTrimMat, bx + 0.08, 2.24, pz);
      const cone = createLampCone({ topRadius: 0.18, bottomRadius: 0.98, height: 1.55, color: 0xffe4b8, opacity: 0.14 });
      cone.position.set(bx + 0.08, 2.26, pz);
      group.add(cone);
      lampCones.push(cone);
    });
  }

  if (room.id === "newsroom") {
    // Bright family library / study: warm cream walls, painted white built-in bookcases, oak reading table & tan leather chairs
    const bookColors = [0x8c3d35, 0x386655, 0x3b5273, 0xa88246, 0x6e475c, 0x5c7366];
    const bookMats = bookColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }));
    const shelfSpots = [
      { x: -w * 0.5 + 0.24, z: -3.55, rotY: Math.PI / 2 },
      { x: -w * 0.5 + 0.24, z: 3.55,  rotY: Math.PI / 2 },
      { x: w * 0.5 - 0.24,  z: -3.55, rotY: -Math.PI / 2 },
      { x: w * 0.5 - 0.24,  z: 3.55,  rotY: -Math.PI / 2 },
    ];
    shelfSpots.forEach((sp) => {
      const uMat = (lx, ly, lz) => new THREE.Matrix4()
        .makeTranslation(sp.x, 0, sp.z)
        .multiply(new THREE.Matrix4().makeRotationY(sp.rotY))
        .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
      batcher.add(makeBeveledBox(1.85, 2.65, 0.36, 0.014, highTier), whiteTrimMat, uMat(0, 1.325, 0), true, true);
      batcher.add(makeBeveledBox(1.94, 0.07, 0.40, 0.012, highTier), lightOakMat, uMat(0, 2.68, 0.02), false, true);
      addCollider(sp.x, sp.z, 0.55, 2.0);

      for (let row = 0; row < 5; row++) {
        const sy = 0.36 + row * 0.45;
        for (let b = 0; b < 6; b++) {
          const bh = 0.25 + ((row + b) % 3) * 0.03;
          batcher.add(
            makeBeveledBox(0.24, bh, 0.22, 0.008, highTier),
            bookMats[(row * 6 + b) % bookMats.length],
            uMat(-0.70 + b * 0.28, sy, 0.08),
            false,
            true
          );
        }
      }
    });

    const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.8), linenMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.008, 0);
    rug.receiveShadow = true;
    group.add(rug);

    batcher.addAt(makeBeveledBox(1.28, 0.075, 3.25, 0.016, highTier), lightOakMat, 0, 0.78, 0, 0, true, true);
    [[-0.48, -1.30], [0.48, -1.30], [-0.48, 1.30], [0.48, 1.30]].forEach(([lx, lz]) => {
      batcher.addAt(makeTurnedLeg(0.75, 0.042, "tapered", highTier), lightOakMat, lx, 0, lz, 0, true, true);
    });
    [-1.05, 1.05].forEach((cx) => {
      batcher.addAt(makeSoftCushion(0.50, 0.11, 0.48, highTier), leatherMat, cx, 0.47, 0, 0, true, true);
      batcher.addAt(makeSoftCushion(0.11, 0.42, 0.46, highTier), leatherMat, cx + Math.sign(cx) * 0.22, 0.72, 0, 0, true, true);
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz]) => {
        batcher.addAt(makeTurnedLeg(0.44, 0.018, "tapered", highTier), lightOakMat, cx + lx, 0, lz, 0, true, true);
      });
    });
    addContactAO(group, texLib, 0, 0, 2.2, 3.6, 0.36);
    addCollider(0, 0, 2.45, 3.45);

    [-1.02, 1.02].forEach((lz) => {
      addTableLamp(group, batcher, brassMat, texLib, highTier, lampCones, sssShades, 0, 0.818, lz, 0.94);
    });

    const candles = makeWaxCandleCluster(highTier, sssWaxes);
    candles.position.set(0, 0.818, 0);
    group.add(candles);
    candles.traverse((c) => { if (c.userData.isCandleFlame) candleFlames.push(c); });
  }

  if (room.id === "gallery") {
    // Bright sunlit photo hall: tufted muted-sage velvet bench over light honey parquet
    batcher.addAt(makeSoftCushion(0.86, 0.18, 2.80, highTier, { tufted: true, tuftsX: 2, tuftsZ: 6 }), velvetMat, 0, 0.50, 0, 0, true, true);
    batcher.addAt(makeBeveledBox(0.78, 0.055, 2.72, 0.012, highTier), lightOakMat, 0, 0.39, 0, 0, true, true);
    [[-0.33, -1.18], [0.33, -1.18], [-0.33, 1.18], [0.33, 1.18]].forEach(([lx, lz]) => {
      batcher.addAt(makeTurnedLeg(0.38, 0.024, "tapered", highTier), brassMat, lx, 0, lz, 0, true, true);
    });
    addContactAO(group, texLib, 0, 0, 1.25, 3.15, 0.34);
    addCollider(0, 0, 1.05, 2.95);
  }

  if (room.id === "garage") {
    // Bright attached modern suburban garage: clean light drywall, light concrete floor, sculpted coupe & oak/charcoal workbench
    const carX = 2.05;
    const carZ = 0.65;
    batcher.addAt(makeBeveledBox(2.35, 0.05, 4.40, 0.014, highTier), stoneMat, carX, 0.025, carZ, 0, false, true);
    addContactAO(group, texLib, carX, carZ, 2.65, 4.70, 0.36);
    addCollider(carX, carZ, 2.45, 4.5);

    const bodyPaint = new THREE.MeshPhysicalMaterial({
      color: 0x1e3342,
      metalness: 0.62,
      roughness: 0.20,
      clearcoat: highTier ? 1.0 : 0.3,
      clearcoatRoughness: 0.08,
    });
    batcher.addAt(makeSculptedCoupeBody(highTier), bodyPaint, carX, 0.18, carZ, 0, true, true);

    const wheelMat = new THREE.MeshPhysicalMaterial({ color: 0x1b1d20, roughness: 0.62, metalness: 0.2 });
    [[-0.79, -1.12], [0.79, -1.12], [-0.79, 1.12], [0.79, 1.12]].forEach(([wx, wz]) => {
      batcher.addAt(makeSculptedWheel(highTier), wheelMat, carX + wx, 0.34, carZ + wz, 0, true, true);
    });

    const credX = -3.15;
    const credZ = -4.25;
    batcher.addAt(makeBeveledBox(2.20, 0.72, 0.50, 0.014, highTier), whiteTrimMat, credX, 0.40, credZ, 0, true, true);
    batcher.addAt(makeBeveledBox(2.24, 0.05, 0.54, 0.01, highTier), warmWoodMat, credX, 0.78, credZ, 0, false, true);
    addContactAO(group, texLib, credX, credZ, 2.5, 0.88, 0.36);
    addCollider(credX, credZ, 2.35, 0.68);

    const lightBar = new THREE.Mesh(
      makeBeveledBox(0.22, 0.05, 3.6, 0.012, highTier),
      new THREE.MeshBasicMaterial({ color: 0xfff8eb })
    );
    lightBar.position.set(carX, h - 0.14, carZ);
    group.add(lightBar);
  }

  batcher.flush(group);

  // ---- Particles ----------------------------------------------------------
  const pCount = spec.particles === "garden" ? (highTier ? 125 : 48) : (highTier ? 85 : 32);
  const particles = createParticleSystem({
    mode: spec.particles,
    bounds: [w, h, d],
    count: pCount,
    reducedMotion,
  });
  group.add(particles);

  // ---- Bright Daytime Sunlight + Cozy Evening Lamps Rig -------------------
  const sunLight = new THREE.DirectionalLight(0xfff9ee, 2.45);
  sunLight.position.set(w * 0.45, h + 3.0, -d * 0.35);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(highTier ? 1024 : 512, highTier ? 1024 : 512);
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 24;
  const sc = Math.max(w, d) * 0.62;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.radius = 3.2;
  group.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2d8c8, 1.6);
  group.add(hemiLight);

  const ambLight = new THREE.AmbientLight(0xfffbf4, 0.62);
  group.add(ambLight);

  const roomLamp = new THREE.PointLight(0xffd298, 1.2, 18.0, 1.45);
  roomLamp.position.set(0, Math.min(h - 0.55, 2.75), 0);
  roomLamp.castShadow = true;
  roomLamp.shadow.mapSize.set(highTier ? 512 : 256, highTier ? 512 : 256);
  roomLamp.shadow.bias = -0.0014;
  roomLamp.shadow.radius = 3.5;
  group.add(roomLamp);
  interiorLights.push(roomLamp);

  const fillLight = new THREE.PointLight(0xfff4e0, 0.85, 16.0, 1.45);
  fillLight.position.set(w * 0.22, 1.9, d * 0.22);
  group.add(fillLight);
  interiorLights.push(fillLight);

  function setFrameHighlight(idx, active) {
    const target = (idx >= 0 && idx < frameItems.length) ? frameItems[idx] : null;
    const grp = target ? target.groupId : null;
    for (let i = 0; i < frameItems.length; i++) {
      if (!active) {
        frameItems[i].targetHighlight = 0;
      } else if (grp) {
        frameItems[i].targetHighlight = frameItems[i].groupId === grp ? 1 : 0;
      } else {
        frameItems[i].targetHighlight = i === idx ? 1 : 0;
      }
    }
  }

  function setGroupHighlight(groupId, active) {
    for (let i = 0; i < frameItems.length; i++) {
      frameItems[i].targetHighlight = (active && frameItems[i].groupId === groupId) ? 1 : 0;
    }
  }

  function applyTheme(isDark) {
    if (isDark) {
      // Same bright suburban home in the evening with warm lamps on
      sunLight.color.setHex(0x88a8d8);
      sunLight.intensity = 0.44;
      hemiLight.color.setHex(0x4b5c76);
      hemiLight.groundColor.setHex(0x695644);
      hemiLight.intensity = 0.68;
      ambLight.color.setHex(0x423830);
      ambLight.intensity = 0.30;
      roomLamp.color.setHex(0xffcd8e);
      roomLamp.intensity = 3.0;
      fillLight.color.setHex(0xffd49a);
      fillLight.intensity = 1.25;
      hallWallMats.forEach(({ mat, baseColor }) => {
        mat.emissive.copy(baseColor).multiplyScalar(0.24);
        mat.emissiveIntensity = 0.48;
      });
      portalMats.forEach(({ mat, tint }) => {
        mat.uniforms.uTop.value.copy(tint).multiplyScalar(0.38);
        mat.uniforms.uMid.value.copy(tint).multiplyScalar(0.48);
        mat.uniforms.uFloor.value.copy(tint).multiplyScalar(0.24);
      });
      volumetricMeshes.forEach((m) => {
        m.material.uniforms.uColor.value.setHex(0x9cb9e8);
        m.material.uniforms.uOpacity.value = (m.userData.baseOpacity || 0.11) * 1.15;
      });
      lampCones.forEach((c) => {
        c.material.uniforms.uOpacity.value = (c.userData.baseOpacity || 0.14) * 1.55;
      });
      sssShades.forEach((m) => { m.emissiveIntensity = 0.88; });
      sssWaxes.forEach((m) => { m.emissiveIntensity = 0.68; });
      particles.material.uniforms.uColor.value.setHex(spec.particles === "garden" ? 0xd9ff73 : 0xffdb9f);
      particles.material.uniforms.uOpacity.value = spec.particles === "garden" ? 0.90 : 0.42;
    } else {
      // Bright airy daytime sunlight flooding through the open windows
      sunLight.color.setHex(0xfffaf0);
      sunLight.intensity = 2.55;
      hemiLight.color.setHex(0xffffff);
      hemiLight.groundColor.setHex(0xe5dbcc);
      hemiLight.intensity = 1.65;
      ambLight.color.setHex(0xfffbf4);
      ambLight.intensity = 0.64;
      roomLamp.color.setHex(0xfff6e6);
      roomLamp.intensity = 0.85;
      fillLight.color.setHex(0xfff8ec);
      fillLight.intensity = 0.95;
      hallWallMats.forEach(({ mat, baseColor }) => {
        mat.emissive.copy(baseColor).multiplyScalar(0.46);
        mat.emissiveIntensity = 0.62;
      });
      portalMats.forEach(({ mat, tint }) => {
        mat.uniforms.uTop.value.copy(tint).multiplyScalar(1.06);
        mat.uniforms.uMid.value.copy(tint).multiplyScalar(0.98);
        mat.uniforms.uFloor.value.copy(tint).multiplyScalar(0.82);
      });
      volumetricMeshes.forEach((m) => {
        m.material.uniforms.uColor.value.setHex(0xfff7e6);
        m.material.uniforms.uOpacity.value = (m.userData.baseOpacity || 0.11) * 0.82;
      });
      lampCones.forEach((c) => {
        c.material.uniforms.uOpacity.value = (c.userData.baseOpacity || 0.14) * 0.28;
      });
      sssShades.forEach((m) => { m.emissiveIntensity = 0.18; });
      sssWaxes.forEach((m) => { m.emissiveIntensity = 0.16; });
      particles.material.uniforms.uColor.value.setHex(spec.particles === "garden" ? 0xf7e48b : 0xfff6e2);
      particles.material.uniforms.uOpacity.value = spec.particles === "garden" ? 0.62 : 0.28;
    }
  }

  function updateFrame(elapsedSec, skyOpen, reduced) {
    for (let i = 0; i < shutters.length; i++) {
      const sh = shutters[i];
      sh.position.x = sh.userData.baseX + sh.userData.slideDir * sh.userData.slideDist * skyOpen;
    }
    const t = reduced ? 0 : elapsedSec;
    for (let i = 0; i < volumetricMeshes.length; i++) {
      volumetricMeshes[i].material.uniforms.uTime.value = t;
    }
    for (let i = 0; i < lampCones.length; i++) {
      lampCones[i].material.uniforms.uTime.value = t;
    }
    particles.material.uniforms.uTime.value = elapsedSec;
    particles.material.uniforms.uSpeed.value = reduced ? 0 : 1;

    for (let i = 0; i < frameItems.length; i++) {
      const f = frameItems[i];
      if (reduced) {
        f.highlight = f.targetHighlight;
      } else {
        f.highlight += (f.targetHighlight - f.highlight) * 0.22;
      }
      if (f.highlight > 0.002 || f.targetHighlight > 0) {
        if (!f.mergedStatic) {
          f.group.position.z = f.baseZ + f.highlight * 0.055;
          const sc = 1 + f.highlight * 0.035;
          f.group.scale.set(sc, sc, 1);
          if (!f.leaning) f.glowMat.opacity = 0.16 + f.highlight * 0.30;
        }
        f.rimMat.opacity = f.highlight * (f.mergedStatic ? 0.65 : 0.55);
      } else {
        if (!f.mergedStatic) {
          f.group.position.z = f.baseZ;
          f.group.scale.set(1, 1, 1);
          if (!f.leaning) f.glowMat.opacity = 0.16;
        }
        f.rimMat.opacity = 0;
      }
    }

    if (!reduced && candleFlames.length) {
      for (let i = 0; i < candleFlames.length; i++) {
        const fl = candleFlames[i];
        const f = 0.92 + 0.12 * Math.sin(elapsedSec * 9.5 + i * 2.1) + 0.06 * Math.sin(elapsedSec * 16.3 + i);
        fl.scale.set(0.68 * f, 1.75 * f, 0.68 * f);
      }
    }
  }

  function dispose() {
    group.traverse((obj) => {
      if (obj.isReflector && typeof obj.dispose === "function") obj.dispose();
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
    ownedTextures.forEach((t) => t.dispose());
    ownedTextures.length = 0;
  }

  return {
    group,
    spec,
    floorMesh,
    colliders,
    doorTriggers,
    frameHitMeshes,
    anchors,
    reflectors,
    cortexMesh,
    setFrameHighlight,
    setGroupHighlight,
    applyTheme,
    updateFrame,
    dispose,
  };
}
