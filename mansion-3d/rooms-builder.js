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
  StaticBatcher,
  createObjectOutlineRim,
  worldThicknessForPixels,
} from "./geometry.js";
import { loadBmwGroup } from "./car-loader.js";
import { makeEngravedPlaqueTex, makeNamePlate } from "./name-plates.js";
import { buildOutsideScene, capImageTexture } from "./outside-scene.js";
import { buildGarageFurnishings } from "./garage-furnishings.js";
import { buildLivingFurnishings, makeDamaskWallpaperTex } from "./living-furnishings.js";
import { buildHallwayFurnishings } from "./hallway-furnishings.js";
import { buildWorkspaceFurnishings } from "./workspace-furnishings.js";
import {
  buildGalleryFurnishings,
  buildGardenFurnishings,
  buildObservatoryFurnishings,
} from "./extra-rooms-furnishings.js";
import {
  createLayeredWoodFloor,
  createLayeredPlaster,
  createLayeredBrass,
  createLayeredFabric,
  createLayeredLeather,
  createArchitecturalPBR,
} from "./materials.js";

const DIRS = [
  { key: "n", yaw: 0,           nx:  0, nz:  1 },
  { key: "e", yaw: -Math.PI / 2, nx: -1, nz:  0 },
  { key: "s", yaw: Math.PI,     nx:  0, nz: -1 },
  { key: "w", yaw: Math.PI / 2, nx:  1, nz:  0 },
];

// Bright modern suburban family home specs (tree plan: Outside -> central Hallway -> every room)
const SPECS = {
  outside:     { w: 16.0, d: 18.0, h: 6.50, wallTint: 0xdce6f0, floorMat: "grass",    reflector: false, particles: "dust",   winWalls: [],           galleryWall: null },
  foyer:       { w: 4.4,  d: 16.0, h: 3.25, wallTint: 0xf4eee0, floorMat: "oak",      reflector: true,  particles: "dust",   winWalls: [],           galleryWall: "e" },
  living:      { w: 10.6, d: 10.0, h: 3.15, wallTint: 0xf0eadb, floorMat: "oak",      reflector: false, particles: "dust",   winWalls: ["s", "w"],   galleryWall: null },
  observatory: { w: 10.2, d: 9.4,  h: 3.70, wallTint: 0xe4eef4, floorMat: "oak",      reflector: false, particles: "dust",   winWalls: ["n"],        galleryWall: null },
  garden:      { w: 10.2, d: 10.2, h: 4.10, wallTint: 0xebf2e8, floorMat: "brick",    reflector: false, particles: "garden", winWalls: ["n", "e"],   galleryWall: null },
  office:      { w: 9.6,  d: 9.4,  h: 3.30, wallTint: 0xebe6d9, floorMat: "oak",      reflector: false, particles: "dust",   winWalls: ["w"],        galleryWall: null },
  gallery:     { w: 10.0, d: 11.2, h: 3.75, wallTint: 0xf7f5f0, floorMat: "parquet",  reflector: true,  particles: "dust",   winWalls: [],           galleryWall: null },
  garage:      { w: 10.8, d: 9.6,  h: 3.55, wallTint: 0xe9ebe6, floorMat: "concrete", reflector: false, particles: "dust",   winWalls: ["s"],        galleryWall: null },
};

const INSPECT_LABELS = {
  foyer: "About me",
  office: "My projects",
  living: "Cortex",
  gallery: "Film",
  garage: "BMW build",
};

const DOOR_W = 1.66;
const HALL_DOOR_W = 1.36;
const DOOR_H = 2.42;
const HALL_DEPTH = 1.65;

// Per-room hero target (world XYZ), clear direct-entry spawn (XZ), and optional door-entry inset
// so every room opens framing its hero cleanly at both 1280x800 and 375x812 from every door.
const ROOM_HEROES = {
  outside:     { target: [0.00, 2.05, -6.70], spawn: [0.00,  6.40] },
  foyer:       { target: [0.15, 1.56, -0.80], spawn: [0.38,  6.75], returnTarget: [0.00, 1.52, -7.60], returnSouthTarget: [0.35, 1.52, 3.00], doorInset: { n: 1.55, s: 1.25, e: 1.25, w: 1.25 } },
  living:      { target: [-1.55, 1.18, -2.15], spawn: [3.65,  0.40], doorInset: { e: 1.45 } },
  office:      { target: [-2.25, 1.38, -2.55], spawn: [3.20,  0.45], doorInset: { e: 1.45 } },
  garage:      { target: [2.25,  1.06, -0.35], spawn: [-2.85, -1.05], doorInset: { w: 1.35 } },
  gallery:     { target: [0.00, 1.42, -5.55], spawn: [0.00,  3.15] },
  observatory: { target: [1.80, 1.48, -1.55], spawn: [-2.85, 1.15] },
  garden:      { target: [-1.45, 1.32, -1.45], spawn: [1.35,  3.25] },
};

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
  // Sit at y=0.002 (below the y=0.004 Reflector plane) so planar floor reflectors never mirror a dark AO rectangle
  m.position.set(x, 0.002, z);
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

// Add a wall plane segment cleanly with subtle corner AO (+ uniform world-metre UVs when wallMat uses wallpaper)
function addWallSegment(wallGroup, wallMat, segW, segH, cx, cy) {
  if (segW <= 0.04 || segH <= 0.04) return;
  const g = bakeWallVertexAO(new THREE.PlaneGeometry(segW, segH, 4, 4), segW, segH, 0.16);
  if (wallMat && wallMat.userData && wallMat.userData.worldUV) {
    const scale = wallMat.userData.worldUVScale || 0.72;
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (cx + pos.getX(i)) * scale, (cy + pos.getY(i)) * scale);
    }
    uv.needsUpdate = true;
  }
  const m = new THREE.Mesh(g, wallMat);
  m.position.set(cx, cy, 0);
  m.receiveShadow = true;
  wallGroup.add(m);
}

// Fixed-seed asymmetric salon layouts per room (zero grid, zero shared top line,
// 1 large anchor + varied smaller sizes, 9-15 cm gaps, y in [0.90, 2.30], mixed styles + 1 leaning)
const SALON_LAYOUTS = {
  // Hallway: 6 portraits (4:5) on East wall first clear stretch near front door (lx = world z in [+2.05, +3.85]),
  // clear of Garage door casing (lx <= +1.84) and readable together from just inside the front door at 1280 & 375px.
  foyer: [
    { x: 2.36, y: 1.91, imgW: 0.36, imgH: 0.45, style: "oak-mat" },
    { x: 3.01, y: 1.94, imgW: 0.38, imgH: 0.47, style: "black-metal" },
    { x: 3.58, y: 1.85, imgW: 0.40, imgH: 0.50, style: "canvas" },
    { x: 2.38, y: 1.21, imgW: 0.38, imgH: 0.47, style: "poster-clips" },
    { x: 3.01, y: 1.24, imgW: 0.40, imgH: 0.50, style: "poster-hanger" },
    { x: 3.58, y: 1.21, imgW: 0.34, imgH: 0.43, style: "black-metal", leaning: true },
  ],
};

// Size one run of picture columns (rooms.js `hang`) so every column shares the same top and bottom edge
// and the run fits between x0 and x1. Returns [{ item, lay }].
const HANG_PAD = { "oak-mat": 0.121, "black-metal": 0.060, canvas: 0 }; // moulding + mat, as in makeSalonPiece
const HANG_STYLES = ["black-metal", "oak-mat", "canvas"];
function hangRun(columns, x0, x1, bottom, maxH) {
  if (!columns.length) return [];
  const gapX = 0.15, gapY = 0.10;
  const cols = columns.map((items, c) => {
    const pics = items.map((item, i) => {
      const style = items.length === 1 ? "oak-mat" : HANG_STYLES[(c + i) % 3];
      return { item, style, pad: HANG_PAD[style], r: item.ratio || 1.5 };
    });
    const inv = pics.reduce((s, p) => s + 1 / p.r, 0);
    const fixed = pics.reduce((s, p) => s + 2 * p.pad * (1 - 1 / p.r), gapY * (pics.length - 1));
    return { pics, inv, fixed };
  });
  // Column width is linear in the hang height H: W = (H - fixed) / inv
  const room = x1 - x0 - gapX * (cols.length - 1);
  const H = Math.min(maxH, (room + cols.reduce((s, c) => s + c.fixed / c.inv, 0)) / cols.reduce((s, c) => s + 1 / c.inv, 0));
  const used = cols.reduce((s, c) => s + (H - c.fixed) / c.inv, 0) + gapX * (cols.length - 1);
  let x = (x0 + x1 - used) * 0.5;
  const topY = bottom + (maxH + H) * 0.5; // shorter runs stay centred on the same line
  return cols.flatMap(({ pics, inv, fixed }) => {
    const W = (H - fixed) / inv;
    let top = topY;
    const out = pics.map(({ item, style, pad, r }) => {
      const imgW = W - pad * 2, imgH = imgW / r, outerH = imgH + pad * 2;
      const lay = { x: x + W * 0.5, y: top - outerH * 0.5, imgW, imgH, style, big: pics.length === 1 };
      top -= outerH + gapY;
      return { item, lay };
    });
    x += W + gapX;
    return out;
  });
}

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
  dense = false, // walls full of pictures: merge the frames, load the small files except for big prints
}) {
  const { imgW, imgH, style, leaning } = layout;
  const rootGrp = new THREE.Group();
  const mergeStatic = (!highTier || dense) && batcher && wt;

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
  artMat.userData.photo = true;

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

  // True 3D brass perimeter outline parented to the frame/poster itself (true perspective, parallax, tilt & curl!)
  const isCurledPoster = style === "poster-clips" || style === "poster-hanger";
  const outlineRim = createObjectOutlineRim(outerW, outerH, {
    zOffset: isCurledPoster ? 0.015 : (artZ + 0.005),
    curled: isCurledPoster,
    highTier,
  });
  rootGrp.add(outlineRim.group);
  const rimMat = outlineRim.mat;

  // Subtle picture-light glow strip above non-leaning frames (high tier only; capped so exposure stays natural)
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffe4b3,
    transparent: true,
    opacity: (!highTier || leaning || dense) ? 0.0 : 0.16,
    depthWrite: false,
  });
  if (highTier && !leaning && !dense) {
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
    const src = dense && !layout.big && item.thumb ? item.thumb : item.src;
    const show = (tex) => {
      if (!onLoadCheck()) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      capImageTexture(tex, dense && !highTier ? (layout.big ? 1024 : 640) : 2048);
      tex.needsUpdate = true;
      ownedTextures.push(tex);
      artMat.map = tex;
      artMat.color.setHex(0xffffff);
      artMat.needsUpdate = true;
    };
    // One dropped connection must not leave an empty frame: try once more
    texLoader.load(src, show, undefined, () => setTimeout(() => { if (onLoadCheck()) texLoader.load(src, show); }, 800));
  }

  return { group: rootGrp, outlineRim, rimMat, glowMat, artMat, hitMesh, outerW, outerH, leaning: Boolean(leaning), mergedStatic: Boolean(mergeStatic) };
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

// Botanical species 1: Broadleaf fiddle-leaf / rubber plant (curved branching stems, petioles, V-midrib leaves, varied sizes)
function makeBroadleafPlant(highTier, leafMat, scale = 1.0) {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x564331, roughness: 0.86 });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x62804a, roughness: 0.70 });

  // Sculpted ovate botanical leaf blade with central V-fold midrib, natural tip arch & gentle margin wave
  function makeLeafGeo(lScale) {
    const w = 0.25 * lScale;
    const h = 0.37 * lScale;
    const geo = new THREE.PlaneGeometry(w, h, highTier ? 6 : 4, highTier ? 8 : 5);
    const lp = geo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const rx = lp.getX(i);
      const ry = lp.getY(i);
      const t = Math.max(0, Math.min(1, (ry + h * 0.5) / h)); // 0 at petiole base -> 1 at tip
      const u = rx / Math.max(0.001, w * 0.5); // -1..1 across blade
      // Fiddle-leaf silhouette: tapers to petiole at base, broadens smoothly toward upper third, pointed tip
      const wEnv = Math.sin(Math.pow(t, 0.76) * Math.PI) * (0.86 + 0.14 * Math.sin(t * Math.PI * 2.5));
      const vFold = Math.abs(u) * 0.032 * lScale * Math.sin(t * Math.PI); // crisp central V-midrib channel
      const arch = Math.sin(t * Math.PI) * 0.022 * lScale - Math.pow(t, 2.2) * 0.075 * lScale;
      const edgeRipple = Math.sin(t * 11.0 + u * 2.0) * 0.006 * lScale * Math.abs(u);
      lp.setX(i, rx * wEnv);
      lp.setY(i, t * h); // pivot directly at petiole attachment point (y = 0)
      lp.setZ(i, vFold + arch + edgeRipple);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // 3 varied leaf sizes shared across stems for natural organic rhythm
  const leafSizes = highTier
    ? [makeLeafGeo(0.76 * scale), makeLeafGeo(1.00 * scale), makeLeafGeo(1.22 * scale)]
    : [makeLeafGeo(0.84 * scale), makeLeafGeo(1.08 * scale)];

  const stems = highTier ? 6 : 4;
  for (let s = 0; s < stems; s++) {
    const h = (0.58 + (s % 3) * 0.24 + ((s * 7) % 5) * 0.03) * scale;
    const ang = (s / stems) * Math.PI * 2 + 0.35;
    const reach = (0.14 + (s % 2) * 0.08) * scale;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.03 * scale, 0, Math.sin(ang) * 0.03 * scale),
      new THREE.Vector3(Math.cos(ang) * reach * 0.52, h * 0.48, Math.sin(ang) * reach * 0.52),
      new THREE.Vector3(Math.cos(ang + 0.14) * reach, h, Math.sin(ang + 0.14) * reach),
    ]);
    const stGeo = new THREE.TubeGeometry(curve, highTier ? 10 : 5, (0.012 - (s % 2) * 0.002) * scale, highTier ? 8 : 5, false);
    const st = new THREE.Mesh(stGeo, stemMat);
    st.castShadow = true;
    g.add(st);

    const leaves = highTier ? 6 : 4;
    for (let l = 0; l < leaves; l++) {
      const frac = 0.38 + (l / Math.max(1, leaves - 1)) * 0.60;
      const attach = curve.getPoint(frac);
      const la = ang + l * 2.399; // golden-angle phyllotaxis spiral
      const petLen = (0.055 + (1 - frac) * 0.045) * scale;
      const tipPos = new THREE.Vector3(
        attach.x + Math.cos(la) * petLen,
        attach.y + petLen * 0.48,
        attach.z + Math.sin(la) * petLen
      );

      // Slender curved petiole connecting leaf blade to main woody stem
      if (highTier) {
        const petGeo = new THREE.TubeGeometry(new THREE.LineCurve3(attach, tipPos), 2, 0.004 * scale, 5, false);
        g.add(new THREE.Mesh(petGeo, ribMat));
      }

      const sizeIdx = l === leaves - 1 ? 0 : (l + s) % leafSizes.length;
      const lf = new THREE.Mesh(leafSizes[sizeIdx], leafMat);
      lf.position.copy(tipPos);
      // Orient outward from stem with graceful droop (steeper lower leaves, upright crown leaves)
      lf.rotation.order = "YXZ";
      lf.rotation.y = -la + Math.PI * 0.5;
      lf.rotation.x = 0.92 - frac * 0.44 + ((l % 2) ? 0.08 : -0.06);
      lf.rotation.z = ((l % 3) - 1) * 0.10;
      lf.castShadow = highTier;
      g.add(lf);
    }
  }
  return g;
}

// Botanical species 2: Soft arching conservatory fern (V-midrib scalloped fronds, inner young & outer arching tiers, clamped t in [0,1])
function makeSoftFern(highTier, fernMat, scale = 1.0) {
  const g = new THREE.Group();
  const fronds = highTier ? 16 : 9;
  const segX = highTier ? 4 : 2;
  const segY = highTier ? 10 : 5;
  for (let i = 0; i < fronds; i++) {
    const innerRing = i < Math.floor(fronds * 0.35);
    const ang = (i / fronds) * Math.PI * 2 + (i % 3) * 0.19;
    const len = (innerRing ? (0.42 + (i % 3) * 0.08) : (0.62 + (i % 4) * 0.12)) * scale;
    const width = (innerRing ? 0.15 : 0.21) * scale;
    const bladeGeo = new THREE.PlaneGeometry(width, len, segX, segY);
    const pos = bladeGeo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const rx = pos.getX(k);
      const y = pos.getY(k);
      const t = Math.max(0, Math.min(1, (y + len * 0.5) / len));
      const u = rx / Math.max(0.001, width * 0.5);
      const arch = Math.pow(t, 1.72) * (innerRing ? 0.24 : 0.42) * scale;
      const pinnaWave = 0.80 + 0.20 * Math.abs(Math.sin(t * Math.PI * 7.5));
      const widthEnv = Math.sin(Math.pow(t, 0.72) * Math.PI) * pinnaWave;
      const midribV = Math.abs(u) * 0.018 * scale * Math.sin(t * Math.PI);
      pos.setX(k, rx * widthEnv);
      pos.setZ(k, arch + midribV);
      pos.setY(k, t * len * (1.0 - 0.30 * t));
    }
    bladeGeo.computeVertexNormals();
    const frond = new THREE.Mesh(bladeGeo, fernMat);
    frond.rotation.y = ang;
    frond.rotation.x = innerRing ? (0.14 + (i % 2) * 0.08) : (0.34 + (i % 3) * 0.14);
    g.add(frond);
  }
  return g;
}

// Botanical species 3: Mounded flowering conservatory shrub (layered foliage puffs + cream-white blossoms)
function makeFloweringShrub(highTier, shrubMat, scale = 1.0) {
  const g = new THREE.Group();
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e4, roughness: 0.72 });
  const puffs = [
    [0.0, 0.24, 0.0, 0.26],
    [-0.18, 0.20, 0.12, 0.20],
    [0.19, 0.22, -0.09, 0.21],
    [0.06, 0.34, 0.11, 0.19],
    [-0.10, 0.30, -0.14, 0.18],
  ];
  const seg = highTier ? 10 : 6;
  puffs.forEach(([px, py, pz, r], idx) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, highTier ? 1 : 0), shrubMat);
    m.scale.set(1.15, 0.84, 1.10);
    m.position.set(px * scale, py * scale, pz * scale);
    g.add(m);
    if (idx < 4) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, seg, seg), blossomMat);
      fl.position.set((px + (idx % 2 ? 0.08 : -0.07)) * scale, (py + r * 0.72) * scale, (pz + 0.05) * scale);
      g.add(fl);
    }
  });
  return g;
}

// Map a door's `at` (-1..1, west->east on n/s walls, north->south on e/w walls) to wall-local lx
function doorLocalX(roomId, wallKey, span, at, doorW) {
  const a = Number(at) || 0;
  // In the Hallway, shift E/W doors slightly north (-1.30 m) so the south-east stretch near the front door
  // holds all 6 portraits cleanly without crowding any of the 5 side doorways.
  if (roomId === "foyer" && (wallKey === "e" || wallKey === "w")) {
    const worldZ = -1.30 + a * 4.70;
    return wallKey === "e" ? worldZ : -worldZ;
  }
  const usableHalf = Math.max(0.5, span * 0.5 - doorW * 0.5 - 0.85);
  const signed = (wallKey === "s" || wallKey === "w") ? -a : a;
  return signed * usableHalf;
}

// Engraved antique-brass door plaque texture (room name from M.room(id).name, AA contrast in light & dark)
// Inside sliding pocket door (1 or 2 panelled wood leaves, or 2 sliding glass leaves for Garden)
// + eye-level engraved brass plaque + optional Hallway blade sign + glowing --m3d-brass door outline
function addSlidingPocketDoor({
  wallGroup,
  batcher,
  wt,
  roomId,
  wallKey,
  lx,
  doorW,
  nbRoom,
  isGlass,
  twoLeaves,
  slideDir,
  bladeY,
  whiteTrimMat,
  doorWoodMat,
  doorPanelRecessMat,
  brassMat,
  darkBronzeMat,
  highTier,
  ownedTextures,
  doorItems,
  doorHitMeshes,
  plaqueMats,
}) {
  const dw = doorW;
  const dh = DOOR_H;
  const leafZ = -0.058; // safely behind z=0 interior wall plane so wall piers naturally mask pocketed leaves
  const leafThick = 0.042;
  const labelText = nbRoom ? nbRoom.name : "";

  // Engraved brass plaque texture (shared by leaf plaque & optional perpendicular blade sign)
  const plaqueTex = makeEngravedPlaqueTex(labelText);
  ownedTextures.push(plaqueTex);
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.42,
    emissive: 0xffd584,
    emissiveMap: plaqueTex,
    emissiveIntensity: 0.24,
  });
  plaqueMats.push(plaqueMat);

  // Build pocket door leaf(s)
  const leaves = [];
  const leafW = twoLeaves ? dw * 0.5 : dw;
  const slideDist = twoLeaves ? Math.max(0.55, leafW - 0.04) : Math.max(1.10, leafW - 0.06);

  function buildWoodLeaf(wLeaf, pullSide) {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(makeBeveledBox(wLeaf - 0.008, dh - 0.014, leafThick, 0.006, highTier), doorWoodMat);
    slab.position.set(0, dh * 0.5, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // Classic recessed & raised vertical wood panels (2 columns on wide 1-leaf, 1 column on narrow half-leaf)
    const cols = wLeaf > 1.05 ? [-wLeaf * 0.23, wLeaf * 0.23] : [0];
    const pw = wLeaf > 1.05 ? wLeaf * 0.34 : wLeaf * 0.62;
    const rows = [
      { y: dh * 0.72, h: dh * 0.34 },
      { y: dh * 0.26, h: dh * 0.32 },
    ];
    rows.forEach((r) => {
      cols.forEach((cx) => {
        const rec = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.036, r.h + 0.036, 0.008), doorPanelRecessMat);
        rec.position.set(cx, r.y, leafThick * 0.5 + 0.002);
        const pan = new THREE.Mesh(makeBeveledBox(pw, r.h, 0.012, 0.004, highTier), doorWoodMat);
        pan.position.set(cx, r.y, leafThick * 0.5 + 0.007);
        g.add(rec, pan);
      });
    });

    // Flush recessed antique-brass pocket door edge pull
    const pullX = pullSide * (wLeaf * 0.5 - 0.095);
    const pull = new THREE.Mesh(makeBeveledBox(0.036, 0.16, 0.010, 0.003, highTier), brassMat);
    pull.position.set(pullX, 1.08, leafThick * 0.5 + 0.005);
    g.add(pull);
    return g;
  }

  function buildGlassLeaf(wLeaf, pullSide) {
    const g = new THREE.Group();
    const stileW = 0.095;
    const topH = 0.11;
    const botH = 0.22;
    const midY = 1.48;
    const midH = 0.20; // solid center transom rail holding the engraved brass plaque cleanly

    const lStile = new THREE.Mesh(makeBeveledBox(stileW, dh - 0.01, leafThick, 0.005, highTier), whiteTrimMat);
    lStile.position.set(-wLeaf * 0.5 + stileW * 0.5, dh * 0.5, 0);
    const rStile = new THREE.Mesh(makeBeveledBox(stileW, dh - 0.01, leafThick, 0.005, highTier), whiteTrimMat);
    rStile.position.set(wLeaf * 0.5 - stileW * 0.5, dh * 0.5, 0);
    const tRail = new THREE.Mesh(makeBeveledBox(wLeaf - 0.006, topH, leafThick, 0.005, highTier), whiteTrimMat);
    tRail.position.set(0, dh - topH * 0.5 - 0.005, 0);
    const bRail = new THREE.Mesh(makeBeveledBox(wLeaf - 0.006, botH, leafThick, 0.005, highTier), whiteTrimMat);
    bRail.position.set(0, botH * 0.5 + 0.005, 0);
    const mRail = new THREE.Mesh(makeBeveledBox(wLeaf - 0.006, midH, leafThick, 0.005, highTier), whiteTrimMat);
    mRail.position.set(0, midY, 0);
    g.add(lStile, rStile, tRail, bRail, mRail);

    // Delicate white French muntins
    const innerW = Math.max(0.18, wLeaf - stileW * 2);
    const vMun = new THREE.Mesh(new THREE.BoxGeometry(0.022, dh - topH - botH, 0.018), whiteTrimMat);
    vMun.position.set(0, botH + (dh - topH - botH) * 0.5, 0);
    const hMunTop = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.022, 0.018), whiteTrimMat);
    hMunTop.position.set(0, 1.94, 0);
    const hMunBot = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.022, 0.018), whiteTrimMat);
    hMunBot.position.set(0, 0.84, 0);
    g.add(vMun, hMunTop, hMunBot);

    // Non-specular clear glass pane (daylight floods through cleanly without point-light dots)
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(innerW, dh - topH - botH),
      new THREE.MeshBasicMaterial({ color: 0xeef6fc, transparent: true, opacity: 0.06, depthWrite: false })
    );
    pane.position.set(0, botH + (dh - topH - botH) * 0.5, 0);
    pane.userData.noAO = true;
    g.add(pane);

    const pull = new THREE.Mesh(makeBeveledBox(0.032, 0.16, 0.010, 0.003, highTier), brassMat);
    pull.position.set(pullSide * (wLeaf * 0.5 - 0.052), 1.08, leafThick * 0.5 + 0.006);
    g.add(pull);
    return g;
  }

  if (twoLeaves) {
    const leftLeaf = isGlass ? buildGlassLeaf(leafW, 1) : buildWoodLeaf(leafW, 1);
    const rightLeaf = isGlass ? buildGlassLeaf(leafW, -1) : buildWoodLeaf(leafW, -1);
    leftLeaf.position.set(lx - leafW * 0.5, 0, leafZ);
    rightLeaf.position.set(lx + leafW * 0.5, 0, leafZ);
    wallGroup.add(leftLeaf, rightLeaf);
    leaves.push({ group: leftLeaf, baseX: lx - leafW * 0.5, dir: -1 });
    leaves.push({ group: rightLeaf, baseX: lx + leafW * 0.5, dir: 1 });
  } else {
    const singleLeaf = isGlass ? buildGlassLeaf(leafW, -slideDir) : buildWoodLeaf(leafW, -slideDir);
    singleLeaf.position.set(lx, 0, leafZ);
    wallGroup.add(singleLeaf);
    leaves.push({ group: singleLeaf, baseX: lx, dir: slideDir });
  }

  // Engraved golden brass plaque at eye level (mounted on the door leaf; slides cleanly into wall pocket)
  const plaqueW = isGlass ? Math.min(dw * 0.52, 0.68) : Math.min(dw * 0.50, 0.64);
  const plaqueH = plaqueW * (144 / 512);
  const plaqueY = isGlass ? 1.48 : 1.54;
  const plaqueBacking = new THREE.Mesh(makeBeveledBox(plaqueW + 0.014, plaqueH + 0.014, 0.012, 0.003, highTier), brassMat);
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(plaqueW, plaqueH), plaqueMat);
  plaqueFace.position.z = 0.007;
  const plaqueGrp = new THREE.Group();
  plaqueGrp.add(plaqueBacking, plaqueFace);
  // Mount centered across the closed door; parent to lead leaf so it slides into the pocket with the door
  const hostLeaf = leaves[0];
  plaqueGrp.position.set(twoLeaves ? leafW * 0.5 : 0, plaqueY, leafThick * 0.5 + 0.010);
  hostLeaf.group.add(plaqueGrp);

  // Hallway side doors (seen at a steep angle from the front door): large bold brass blade sign
  // angled slightly toward the viewer at staggered heights so every name reads clearly at 375x812 with zero overlap
  const extraCorners = [];
  if (roomId === "foyer" && (wallKey === "e" || wallKey === "w")) {
    const bladeLen = (nbRoom.id === "gallery" || nbRoom.id === "observatory") ? 0.82 : 0.72;
    const bladeH = 0.25;
    const bladeThick = 0.020;
    const by = bladeY || 2.04;
    // Mount on the North-side door casing so blade sits cleanly beside the doorway & away from portraits
    const casingX = lx + (wallKey === "e" ? -(dw * 0.5 + 0.06) : (dw * 0.5 + 0.06));

    const bladeTex = makeEngravedPlaqueTex(labelText, { blade: true });
    ownedTextures.push(bladeTex);
    const bladeMat = new THREE.MeshStandardMaterial({
      map: bladeTex,
      color: 0xffffff,
      roughness: 0.30,
      metalness: 0.38,
      emissive: 0xffd788,
      emissiveMap: bladeTex,
      emissiveIntensity: 0.34,
    });
    plaqueMats.push(bladeMat);

    batcher.add(makeBeveledBox(0.040, bladeH + 0.06, 0.055, 0.005, highTier), darkBronzeMat, wallMatrix(wt, casingX, by, 0.032), false, true);

    // Pivot at the casing and angle 16 deg toward the South entrance so lettering faces the opening view squarely
    const bladePivot = new THREE.Group();
    bladePivot.position.set(casingX, by, 0.045);
    bladePivot.rotation.y = wallKey === "e" ? -0.28 : 0.28;
    const bladeCenterZ = bladeLen * 0.5;

    const bladeBody = new THREE.Mesh(makeBeveledBox(bladeThick, bladeH, bladeLen, 0.005, highTier), brassMat);
    bladeBody.position.set(0, 0, bladeCenterZ);
    bladeBody.castShadow = true;
    bladePivot.add(bladeBody);

    // Double-sided engraved plaque faces oriented LEFT-TO-RIGHT from both South and North views
    const facePosX = new THREE.Mesh(new THREE.PlaneGeometry(bladeLen - 0.018, bladeH - 0.016), bladeMat);
    facePosX.rotation.y = Math.PI / 2;
    facePosX.position.set(bladeThick * 0.5 + 0.002, 0, bladeCenterZ);
    const faceNegX = new THREE.Mesh(new THREE.PlaneGeometry(bladeLen - 0.018, bladeH - 0.016), bladeMat);
    faceNegX.rotation.y = -Math.PI / 2;
    faceNegX.position.set(-bladeThick * 0.5 - 0.002, 0, bladeCenterZ);
    bladePivot.add(facePosX, faceNegX);
    wallGroup.add(bladePivot);

    // Include blade sign in the accessible door button's projected bounding box
    extraCorners.push(
      new THREE.Vector3(casingX, by + bladeH * 0.5, 0.05 + bladeLen),
      new THREE.Vector3(casingX, by - bladeH * 0.5, 0.05 + bladeLen)
    );
  }

  // Perspective-accurate 3D brass outline strictly hugging the door perimeter (~2 px apparent width at any distance)
  const doorOutlineRim = createObjectOutlineRim(dw, dh, { zOffset: 0, highTier });
  doorOutlineRim.group.position.set(lx, dh * 0.5, 0.048);
  wallGroup.add(doorOutlineRim.group);
  const outlineMat = doorOutlineRim.mat;
  outlineMat.opacity = 0.06;

  const seamMat = new THREE.MeshBasicMaterial({
    color: 0xd9a86c,
    transparent: true,
    opacity: 0.04,
    depthWrite: false,
    toneMapped: false,
  });
  let seamBar = null;
  if (twoLeaves) {
    seamBar = new THREE.Mesh(new THREE.PlaneGeometry(0.012, dh - 0.02), seamMat);
    seamBar.position.set(lx, dh * 0.5, leafZ + leafThick * 0.5 + 0.008);
    seamBar.userData.noAO = true;
    wallGroup.add(seamBar);
  }

  // Invisible full-leaf hit target so clicking/hovering any pixel of the door leaf works directly
  const hitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(dw + 0.06, dh),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(lx, dh * 0.5, 0.055);
  hitMesh.userData.doorHit = { roomId: nbRoom.id };
  hitMesh.userData.noAO = true;
  wallGroup.add(hitMesh);
  doorHitMeshes.push(hitMesh);

  doorItems.push({
    roomId: nbRoom.id,
    leaves,
    slideDist,
    outlineRim: doorOutlineRim,
    outlineMat,
    seamMat,
    seamBar,
    hoverTarget: 0,
    hoverLevel: 0,
    openProgress: 0,
    openTarget: 0,
  });

  // 4 outer door corners (plus blade sign corners if present) in wallGroup local space
  const localCorners = [
    new THREE.Vector3(lx - dw * 0.5, dh, 0.05),
    new THREE.Vector3(lx + dw * 0.5, dh, 0.05),
    new THREE.Vector3(lx + dw * 0.5, 0.02, 0.05),
    new THREE.Vector3(lx - dw * 0.5, 0.02, 0.05),
    ...extraCorners,
  ];
  return { localCorners };
}

// Clean modern open doorway at wall offset lx with flat white casing + 1.65 m lit hallway continuing floor & next-room wall tint
function addDoorwayHallway(wallGroup, batcher, wt, lx, doorW, nbRoom, whiteTrimMat, oakTrimMat, floorMat, highTier, portalMats, hallWallMats) {
  const dw = doorW;
  const dh = DOOR_H;
  const hd = HALL_DEPTH;
  const nbSpec = SPECS[nbRoom.id] || SPECS.foyer;
  const nbTint = new THREE.Color(nbSpec.wallTint);

  // Simple flat crisp white suburban door casings + flat header trim + natural oak threshold
  batcher.add(makeBeveledBox(0.105, dh + 0.06, 0.045, 0.008, highTier), whiteTrimMat, wallMatrix(wt, lx - dw * 0.5 - 0.052, (dh + 0.06) * 0.5, 0.022), false, true);
  batcher.add(makeBeveledBox(0.105, dh + 0.06, 0.045, 0.008, highTier), whiteTrimMat, wallMatrix(wt, lx + dw * 0.5 + 0.052, (dh + 0.06) * 0.5, 0.022), false, true);
  batcher.add(makeBeveledBox(dw + 0.24, 0.11, 0.05, 0.008, highTier), whiteTrimMat, wallMatrix(wt, lx, dh + 0.055, 0.025), false, true);
  batcher.add(makeBeveledBox(dw + 0.04, 0.016, 0.16, 0.004, highTier), oakTrimMat, wallMatrix(wt, lx, 0.008, 0.0), false, true);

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
  hallFloor.position.set(lx, 0.003, -hd * 0.5);
  hallFloor.receiveShadow = true;
  wallGroup.add(hallFloor);

  const hallCeil = new THREE.Mesh(new THREE.PlaneGeometry(dw + 0.04, hd), whiteTrimMat);
  hallCeil.rotation.x = Math.PI / 2;
  hallCeil.position.set(lx, dh, -hd * 0.5);
  wallGroup.add(hallCeil);

  const hallSideL = new THREE.Mesh(new THREE.PlaneGeometry(hd, dh), hallMat);
  hallSideL.rotation.y = Math.PI / 2;
  hallSideL.position.set(lx - dw * 0.5, dh * 0.5, -hd * 0.5);
  const hallSideR = new THREE.Mesh(new THREE.PlaneGeometry(hd, dh), hallMat);
  hallSideR.rotation.y = -Math.PI / 2;
  hallSideR.position.set(lx + dw * 0.5, dh * 0.5, -hd * 0.5);
  wallGroup.add(hallSideL, hallSideR);

  // White baseboard continuing through hallway
  batcher.add(makeBeveledBox(0.025, 0.13, hd, 0.005, highTier), whiteTrimMat, wallMatrix(wt, lx - dw * 0.5 + 0.012, 0.065, -hd * 0.5), false, true);
  batcher.add(makeBeveledBox(0.025, 0.13, hd, 0.005, highTier), whiteTrimMat, wallMatrix(wt, lx + dw * 0.5 - 0.012, 0.065, -hd * 0.5), false, true);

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
  backWall.position.set(lx, dh * 0.5, -hd);
  backWall.userData.noAO = true;
  wallGroup.add(backWall);
}

// Sunlit French glass Garden doorway surround at the north end of the Hallway (sliding glass leaves added separately)
function addGardenGlassDoorway(wallGroup, batcher, wt, lx, doorW, whiteTrimMat, oakTrimMat, highTier, volumetricMeshes) {
  const dw = doorW;
  const dh = DOOR_H;
  batcher.add(makeBeveledBox(0.11, dh + 0.08, 0.055, 0.008, highTier), whiteTrimMat, wallMatrix(wt, lx - dw * 0.5 - 0.055, (dh + 0.08) * 0.5, 0.025), false, true);
  batcher.add(makeBeveledBox(0.11, dh + 0.08, 0.055, 0.008, highTier), whiteTrimMat, wallMatrix(wt, lx + dw * 0.5 + 0.055, (dh + 0.08) * 0.5, 0.025), false, true);
  batcher.add(makeBeveledBox(dw + 0.24, 0.12, 0.06, 0.008, highTier), whiteTrimMat, wallMatrix(wt, lx, dh + 0.06, 0.028), false, true);
  batcher.add(makeBeveledBox(dw + 0.06, 0.024, 0.18, 0.005, highTier), oakTrimMat, wallMatrix(wt, lx, 0.012, 0.0), false, true);

  const shaft = createVolumetricShaft({
    width: dw * 0.92,
    length: 5.8,
    color: 0xfff8e8,
    opacity: 0.15,
  });
  shaft.position.set(lx, dh - 0.10, 0.20);
  shaft.rotation.x = -0.78;
  wallGroup.add(shaft);
  volumetricMeshes.push(shaft);
}

// Big plain suburban window with REAL crystal-clear opening looking straight out onto the flat living picture sky!
function addClearWindowBay(wallGroup, batcher, wt, lx, ly, w, h, frameMat, highTier, texLib, opts = {}) {
  // Non-specular crystal-clear tint so interior point lights never reflect as bright fixed dots on the glass
  const glassMat = new THREE.MeshBasicMaterial({
    color: 0xeef6fc,
    transparent: true,
    opacity: 0.04,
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

function groupDoorsByWall(M, room) {
  const map = { n: [], e: [], s: [], w: [] };
  const list = Array.isArray(room.doors) ? room.doors : [];
  list.forEach((d) => {
    const nb = M.room ? M.room(d.to) : (M.rooms || []).find((r) => r.id === d.to);
    if (nb && map[d.dir]) {
      map[d.dir].push({ to: d.to, dir: d.dir, at: Number(d.at) || 0, nb });
    }
  });
  return map;
}

export function buildRoomScene({
  room,
  M,
  texLib,
  highTier,
  reducedMotion,
  carEnvMap,
  isAlive,
}) {
  if (room.id === "outside") {
    return buildOutsideScene({ room, M, texLib, highTier, reducedMotion, isAlive });
  }
  const spec = SPECS[room.id] || SPECS.foyer;
  const { w, d, h } = spec;
  const doorsByWall = groupDoorsByWall(M, room);
  const doorW = room.id === "foyer" ? HALL_DOOR_W : DOOR_W;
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
  const carEnvMats = [];
  const carLightMats = [];
  const colliders = [];
  let garageCarLight = null;
  let currentIsDark = false;
  const doorTriggers = [];
  const doorItems = [];
  const doorHitMeshes = [];
  const panelHitMeshes = [];
  const accentRims = [];
  const plaqueMats = [];
  let garageCtrl = null;
  let lastTickSec = 0;
  const frameItems = [];
  const frameHitMeshes = [];
  const anchors = { doorways: [], plaque: null, frames: [] };
  let hologram = null;

  function addCollider(cx, cz, sx, sz) {
    colliders.push({
      minX: cx - sx * 0.5,
      maxX: cx + sx * 0.5,
      minZ: cz - sz * 0.5,
      maxZ: cz + sz * 0.5,
    });
  }

  // ---- Wall & Architectural Materials (uniform world-metre wallpaper in Living room & Hallway) ----
  let wallMat;
  if (room.id === "living" || room.id === "foyer") {
    const damaskTex = makeDamaskWallpaperTex(
      !highTier,
      room.id === "foyer"
        ? { creamGround: "#f0e9da", motifRgb: "142,118,78" }
        : { creamGround: "#ebe4d2", motifRgb: "82,114,90" }
    );
    ownedTextures.push(damaskTex);
    wallMat = new THREE.MeshStandardMaterial({
      map: damaskTex,
      normalMap: texLib.get("linen", 4, 4).normalMap,
      normalScale: new THREE.Vector2(0.10, 0.10),
      roughness: 0.90,
      metalness: 0.0,
      vertexColors: true,
    });
    wallMat.userData.worldUV = true;
    wallMat.userData.worldUVScale = 0.72; // identical real-world repeat on every wall, pier & transom
  } else {
    wallMat = createLayeredPlaster(texLib, 3.2, 1.6, spec.wallTint, highTier);
    wallMat.normalScale.set(0.16, 0.16);
  }

  const floorMat = (spec.floorMat === "oak" || spec.floorMat === "parquet")
    ? createLayeredWoodFloor(texLib, spec.floorMat, 4.2, 4.2, w, d, highTier)
    : createArchitecturalPBR(texLib, spec.floorMat, 4.2, 4.2, {
        color: spec.floorMat === "concrete" ? 0xe5e5e0 : 0xebe2d6,
        vertexColors: true,
        normalScale: spec.floorMat === "concrete" ? 0.28 : 0.42,
      });

  // Clean bright white ceiling (subtle ambient lift so skylight shutters never reflect as a dark square on parquet)
  const ceilMat = createLayeredPlaster(texLib, 3.0, 3.0, 0xfaf8f3, highTier, false);
  ceilMat.normalScale.set(0.12, 0.12);
  ceilMat.emissive = new THREE.Color(0xfffcf5);
  ceilMat.emissiveIntensity = 0.14;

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
  // Warm mid-dark satin walnut with fine straight vertical grain (zero black slab, zero watery ripple)
  const doorWoodMat = createArchitecturalPBR(texLib, "doorwood", 1, 2, {
    color: 0xffffff,
    roughness: 1.0,
    clearcoat: 0.08,
    normalScale: 0.18,
  });
  const doorPanelRecessMat = new THREE.MeshStandardMaterial({
    color: 0x3f2616,
    roughness: 0.58,
    metalness: 0.03,
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c1a,
    roughness: 0.42,
    metalness: 0.72,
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
      color: 0xf4ecde,
      opacity: room.id === "gallery" ? 0.14 : 0.15,
      textureSize: 512,
    });
    refl.position.y = 0.004;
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

  // Garage wall TV replaces bmw-poster.webp; the two film prints (14 & 18) remain as plain prints
  const wallPhotos = (Array.isArray(room.walls) ? room.walls : []).filter(
    (p) => !(room.id === "garage" && p && typeof p.src === "string" && p.src.includes("bmw-poster"))
  );
  let galleryWall = spec.galleryWall || null;
  if (!galleryWall && !room.hang && wallPhotos.length > 0 && room.id !== "outside") {
    galleryWall =
      DIRS.map((x) => x.key).find((k) => !doorsByWall[k].length && !spec.winWalls.includes(k)) ||
      DIRS.map((x) => x.key).find((k) => !spec.winWalls.includes(k)) ||
      DIRS.map((x) => x.key).find((k) => !doorsByWall[k].length) ||
      "n";
  }

  let plaqueWall = null;
  if (hasContent && room.id !== "foyer" && room.id !== "living" && room.id !== "garage" && room.id !== "office") {
    if (room.id !== "gallery") {
      plaqueWall =
        DIRS.map((x) => x.key).find((k) => !doorsByWall[k].length && !spec.winWalls.includes(k) && k !== galleryWall) ||
        DIRS.map((x) => x.key).find((k) => !doorsByWall[k].length && k !== galleryWall) ||
        DIRS.map((x) => x.key).find((k) => k !== galleryWall) ||
        "n";
    }
  }

  DIRS.forEach(({ key, nx, nz }) => {
    const wt = wallTransforms[key];
    const wallDoors = doorsByWall[key].map((dr) => ({
      ...dr,
      lx: doorLocalX(room.id, key, wt.span, dr.at, doorW),
    })).sort((a, b) => a.lx - b.lx);
    const hasDoors = wallDoors.length > 0;
    const hasWindow = spec.winWalls.includes(key);
    const wallGroup = new THREE.Group();
    wallGroup.position.set(wt.pos[0], 0, wt.pos[2]);
    wallGroup.rotation.y = wt.rotY;

    // ---- Build Wall Geometry with REAL Open Cutouts for 1..N Doorways & Windows! ----
    if (hasDoors && hasWindow && wallDoors.length === 1 && Math.abs(wallDoors[0].lx) < 0.25) {
      // Wall has BOTH a center doorway AND two flanking open picture windows
      const pierW = (wt.span - doorW) * 0.5;
      const fw = Math.max(1.3, pierW - 1.25);
      const fh = Math.min(h - 1.15, 1.75);
      const sillY = 0.78;
      const winTopY = sillY + fh;
      const winCenterY = sillY + fh * 0.5;

      addWallSegment(wallGroup, wallMat, doorW, h - DOOR_H, 0, DOOR_H + (h - DOOR_H) * 0.5);

      [-1, 1].forEach((side) => {
        const pierCenter = side * (doorW * 0.5 + pierW * 0.5);
        const sideMargin = (pierW - fw) * 0.5;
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

      batcher.add(makeBeveledBox(pierW, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, -(doorW * 0.5 + pierW * 0.5), 0.07, 0.014), false, true);
      batcher.add(makeBeveledBox(pierW, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, doorW * 0.5 + pierW * 0.5, 0.07, 0.014), false, true);
    } else if (hasDoors) {
      // Wall with 1, 2, or 3 doorways cleanly sliced into solid piers + top transoms
      let curX = -wt.span * 0.5;
      wallDoors.forEach((dr) => {
        const leftEdge = dr.lx - doorW * 0.5;
        const rightEdge = dr.lx + doorW * 0.5;
        const segW = leftEdge - curX;
        if (segW > 0.04) {
          const midX = curX + segW * 0.5;
          addWallSegment(wallGroup, wallMat, segW, h, midX, h * 0.5);
          batcher.add(makeBeveledBox(segW, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, midX, 0.07, 0.014), false, true);
        }
        addWallSegment(wallGroup, wallMat, doorW, h - DOOR_H, dr.lx, DOOR_H + (h - DOOR_H) * 0.5);
        curX = rightEdge;
      });
      const tailW = wt.span * 0.5 - curX;
      if (tailW > 0.04) {
        const midX = curX + tailW * 0.5;
        addWallSegment(wallGroup, wallMat, tailW, h, midX, h * 0.5);
        batcher.add(makeBeveledBox(tailW, 0.14, 0.028, 0.005, highTier), whiteTrimMat, wallMatrix(wt, midX, 0.07, 0.014), false, true);
      }
    } else if (hasWindow) {
      // Wall with big plain open window looking straight out onto the flat living picture sky!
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
        curtains: room.id === "gallery",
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

    // Closed sliding pocket doors (wood or Garden glass) + engraved brass plaques + glowing outlines
    if (hasDoors) {
      wallGroup.updateMatrixWorld(true);
      const HALLWAY_BLADE_Y = {
        office: 1.62,
        living: 2.04,
        gallery: 2.66,
        garage: 1.78,
        observatory: 2.42,
      };
      wallDoors.forEach((dr) => {
        const isGardenGlass = (room.id === "foyer" && dr.to === "garden") || (room.id === "garden" && dr.to === "foyer");
        if (room.id === "foyer" && dr.to === "garden") {
          addGardenGlassDoorway(wallGroup, batcher, wt, dr.lx, doorW, whiteTrimMat, lightOakMat, highTier, volumetricMeshes);
        } else {
          addDoorwayHallway(wallGroup, batcher, wt, dr.lx, doorW, dr.nb, whiteTrimMat, lightOakMat, floorMat, highTier, portalMats, hallWallMats);
        }

        // Two leaves for wide openings (1.66m branch rooms), Garden glass, and Hallway's narrow-pier South door;
        // single leaf sliding into the wide pier for Hallway's East/West side doors
        const twoLeaves = isGardenGlass || doorW >= 1.55 || (room.id === "foyer" && key === "s");
        const slideDir = dr.lx >= 0 ? 1 : -1;
        const { localCorners } = addSlidingPocketDoor({
          wallGroup,
          batcher,
          wt,
          roomId: room.id,
          wallKey: key,
          lx: dr.lx,
          doorW,
          nbRoom: dr.nb,
          isGlass: isGardenGlass,
          twoLeaves,
          slideDir,
          bladeY: HALLWAY_BLADE_Y[dr.to] || 2.08,
          whiteTrimMat,
          doorWoodMat,
          doorPanelRecessMat,
          brassMat,
          darkBronzeMat,
          highTier,
          ownedTextures,
          doorItems,
          doorHitMeshes,
          plaqueMats,
        });

        const worldCorners = localCorners.map((c) => c.clone().applyMatrix4(wallGroup.matrixWorld));
        const anchorLocal = new THREE.Vector3(dr.lx, 1.46, 0.14);
        anchorLocal.applyMatrix4(wallGroup.matrixWorld);
        anchors.doorways.push({
          roomId: dr.nb.id,
          name: dr.nb.name,
          dir: key,
          worldPos: anchorLocal,
          corners: worldCorners,
          isSlidingDoor: true,
        });

        const trigLocal = new THREE.Vector3(dr.lx, 0, 0.0);
        trigLocal.applyMatrix4(wallGroup.matrixWorld);
        doorTriggers.push({
          dir: key,
          to: dr.nb.id,
          roomId: dr.nb.id,
          worldX: trigLocal.x,
          worldZ: trigLocal.z,
          nx,
          nz,
          halfW: doorW * 0.46,
        });
      });
    }

    // Clean modern light-oak & brass room plaque (never on photo, screen, or car; Hallway uses portrait-side anchor with no dark wall panel)
    if (plaqueWall === key) {
      let px = hasDoors ? Math.min(wt.span * 0.30, 2.65) : (hasWindow ? Math.min(wt.span * 0.42, wt.span * 0.5 - 0.58) : 0);
      if (room.id === "living" && key === "n") px = -2.45;
      if (room.id === "garage" && key === "n") px = -3.15;
      if (room.id === "office" && key === "n") px = -2.20;
      const py = 1.50;
      batcher.add(makeBeveledBox(0.76, 0.44, 0.04, 0.01, highTier), lightOakMat, wallMatrix(wt, px, py, 0.02), true, true);
      batcher.add(makeBeveledBox(0.66, 0.34, 0.02, 0.006, highTier), brassMat, wallMatrix(wt, px, py, 0.042), false, true);

      wallGroup.updateMatrixWorld(true);
      const pWorld = new THREE.Vector3(px, py, 0.10);
      pWorld.applyMatrix4(wallGroup.matrixWorld);
      anchors.plaque = {
        roomId: room.id,
        name: room.name,
        label: INSPECT_LABELS[room.id] || room.name,
        worldPos: pWorld,
      };
    }

    // ---- Asymmetric Salon Wall Hang (mixed frame styles, posters, 1 leaning frame; Foyer portraits = 1 group) ----
    const hung = [];
    if (room.hang && room.hang[key]) {
      const edge = wt.span * 0.5 - 0.62;
      const doorEdge = doorW * 0.5 + 0.34;
      const [bottomY, tallest] = room.id === "gallery" ? [0.52, 2.5] : [0.95, 1.75];
      room.hang[key].forEach((run, i) => {
        const [x0, x1] = run.x || (!hasDoors ? [-edge, edge] : i === 0 ? [-edge, -doorEdge] : [doorEdge, edge]);
        const [yb, yh] = run.y || [bottomY, tallest];
        hung.push(...hangRun(run.cols, x0, x1, yb, yh));
      });
    } else if (galleryWall === key) {
      wallPhotos.forEach((item, idx) => {
        hung.push({
          item,
          lay: (SALON_LAYOUTS[room.id] || [])[idx] || {
            x: (hasDoors ? 1.5 : -1.5) + (idx % 4) * 0.95,
            y: 1.65 - Math.floor(idx / 4) * 0.65,
            imgW: 0.72,
            imgH: 0.48,
            style: idx % 2 ? "black-metal" : "oak-mat",
          },
        });
      });
    }
    if (hung.length > 0) {
      const isPortraitSet = room.id === "foyer" && wallPhotos.every((p) => /\/portrait\//.test(p.src || ""));
      const salonMats = {
        lightOak: lightOakMat,
        blackMetal: new THREE.MeshPhysicalMaterial({ color: 0x1a1c1e, metalness: 0.78, roughness: 0.34 }),
        brass: brassMat,
        matBoard: new THREE.MeshStandardMaterial({ color: 0xfbf9f4, roughness: 0.90 }),
        canvasEdge: new THREE.MeshStandardMaterial({ color: 0xf0ebe2, roughness: 0.86 }),
        shadowGap: new THREE.MeshStandardMaterial({ color: 0x171819, roughness: 0.95 }),
      };

      wallGroup.updateMatrixWorld(true);

      const groupCorners = [];
      const groupItems = [];
      let sumX = 0, sumY = 0, sumZ = 0;

      hung.forEach(({ item, lay }, idx) => {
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
          dense: Boolean(room.hang),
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
          outlineRim: built.outlineRim,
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
          corners,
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

    // Subtle brass wall sconces for evening light (Garage uses plain overhead shop lights instead)
    if (room.id === "foyer") {
      if (key === "e") {
        [-5.6, -1.25, 5.4].forEach((xPos) => {
          addWallSconce(wallGroup, batcher, wt, brassMat, highTier, lampCones, sssShades, xPos, 2.25);
        });
      } else if (key === "w") {
        [5.6, 2.7, -0.35, -3.55].forEach((xPos) => {
          addWallSconce(wallGroup, batcher, wt, brassMat, highTier, lampCones, sssShades, xPos, 2.25);
        });
      }
    } else if (room.id !== "garage" && !(room.id === "living" && key === "n") && !(room.id === "office" && key === "n")) {
      const sx = Math.min(wt.span * 0.43, 4.1);
      [-sx, sx].forEach((xPos) => {
        if (hasWindow && Math.abs(xPos) < wt.span * 0.40) return;
        if (hung.some(({ lay }) => Math.abs(xPos - lay.x) < lay.imgW * 0.5 + 0.28)) return; // never on a picture
        if (wallDoors.some((dr) => Math.abs(xPos - dr.lx) < doorW * 0.65)) return;
        addWallSconce(wallGroup, batcher, wt, brassMat, highTier, lampCones, sssShades, xPos, Math.min(h - 0.55, 2.25));
      });
    }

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

  // ---- Room Furnishings + Walkable Colliders -----------------------------
  if (room.id === "foyer") {
    buildHallwayFurnishings({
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
    });
  }

  if (room.id === "living") {
    const builtLiving = buildLivingFurnishings({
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
    });
    hologram = builtLiving.hologram;
  }

  if (room.id === "observatory") {
    buildObservatoryFurnishings({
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
    });
  }

  if (room.id === "garden") {
    buildGardenFurnishings({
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
    });
  }

  if (room.id === "office") {
    buildWorkspaceFurnishings({
      group,
      batcher,
      texLib,
      room,
      highTier,
      w,
      d,
      h,
      brassMat,
      ownedTextures,
      interiorLights,
      lampCones,
      sssShades,
      anchors,
      accentRims,
      panelHitMeshes,
      addCollider,
      addContactAO,
    });
  }

  if (room.id === "gallery") {
    buildGalleryFurnishings({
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
    });
  }

  if (room.id === "garage") {
    // Real working garage sized to the 2006 BMW 330i (4.52 x 2.01 x 1.42 m) on clean concrete + matte rubber pad
    const carX = 1.65;
    const carZ = 0.62;
    const carRotY = 0.14; // nose angled subtly toward West door so both canards & round fog lamps read in opening view
    const padH = 0.016;
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.88,
      metalness: 0.04,
    });
    batcher.addAt(makeBeveledBox(2.50, padH, 4.98, 0.008, highTier), rubberMat, carX, padH * 0.5, carZ, carRotY, false, true);
    const carShadow = addContactAO(group, texLib, carX, carZ, 2.85, 5.25, 0.46);
    carShadow.position.y = padH + 0.003;
    addCollider(carX, carZ, 2.55, 4.88);

    loadBmwGroup({
      carEnvMap: carEnvMap || null,
      highTier,
      carEnvMats,
      carLightMats,
    }).then((bmw) => {
      if (!bmw) return;
      if (!isAlive()) {
        bmw.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) obj.material.dispose();
        });
        return;
      }
      bmw.position.set(carX, padH, carZ);
      bmw.rotation.y = carRotY;
      group.add(bmw);
      // Sync newly attached car materials with current light/dark theme immediately
      carEnvMats.forEach(({ mat, lightI, darkI }) => { mat.envMapIntensity = currentIsDark ? darkI : lightI; });
      carLightMats.forEach(({ mat, lightE, darkE }) => { mat.emissiveIntensity = currentIsDark ? darkE : lightE; });
    });

    // Wall 75" TV playing bmw-build-2.mp4, red roller cabinet toolbox, workbench, larger pegboard, shelves, wheels & swapped parts
    garageCtrl = buildGarageFurnishings({
      group,
      batcher,
      texLib,
      highTier,
      reducedMotion,
      carEnvMap: carEnvMap || null,
      ownedTextures,
      interiorLights,
      lampCones,
      anchors,
      accentRims,
      addCollider,
      addContactAO,
      isAlive,
    });
    if (garageCtrl && Array.isArray(garageCtrl.interactiveMeshes)) {
      panelHitMeshes.push(...garageCtrl.interactiveMeshes);
    }

    // Two plain industrial overhead LED shop-light fixtures (replaces living-room wall sconces)
    const shopHousingMat = new THREE.MeshStandardMaterial({ color: 0xe6e8eb, roughness: 0.45, metalness: 0.35 });
    const shopTubeMat = new THREE.MeshBasicMaterial({ color: 0xfffaf2 });
    [
      { x: carX, z: carZ, len: 3.6 },
      { x: -1.65, z: -0.60, len: 2.8 },
    ].forEach((sl) => {
      batcher.addAt(makeBeveledBox(0.32, 0.045, sl.len + 0.14, 0.008, highTier), shopHousingMat, sl.x, h - 0.10, sl.z, 0, false, false);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, sl.len), shopTubeMat);
      tube.position.set(sl.x, h - 0.14, sl.z);
      group.add(tube);
    });

    // Overhead garage work light illuminating the dark graphite BMW cleanly in both light & dark themes
    garageCarLight = new THREE.PointLight(0xfff7ea, 1.65, 13.5, 1.45);
    garageCarLight.position.set(carX - 0.55, h - 0.40, carZ - 0.75);
    group.add(garageCarLight);
    interiorLights.push(garageCarLight);
  }

  // The room's "open" button is an engraved brass plate fixed under or beside the thing it opens
  if (anchors.plaque && anchors.plaque.plate) {
    const pl = anchors.plaque;
    const plate = makeNamePlate({ label: pl.label, pos: pl.worldPos, highTier, ...pl.plate });
    group.add(plate.group);
    ownedTextures.push(plate.tex);
    plaqueMats.push(plate.mat);
    accentRims.push({ rim: plate.rim, hoverTarget: 0, glow: 0 });
    pl.corners = plate.corners;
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
  roomLamp.castShadow = false;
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

  function setDoorHighlight(roomId, active) {
    for (let i = 0; i < doorItems.length; i++) {
      doorItems[i].hoverTarget = (active && roomId && doorItems[i].roomId === roomId) ? 1 : 0;
    }
  }

  function setAccentOutline(active) {
    for (let i = 0; i < accentRims.length; i++) {
      accentRims[i].hoverTarget = active ? 1 : 0;
    }
  }

  function startDoorOpen(roomId) {
    for (let i = 0; i < doorItems.length; i++) {
      if (doorItems[i].roomId === roomId) {
        doorItems[i].openTarget = 1;
      }
    }
  }

  function startDoorClose(roomId) {
    for (let i = 0; i < doorItems.length; i++) {
      if (doorItems[i].roomId === roomId) {
        doorItems[i].openProgress = 1;
        doorItems[i].openTarget = 0;
      }
    }
  }

  function applyTheme(isDark) {
    currentIsDark = Boolean(isDark);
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
      ceilMat.emissiveIntensity = 0.03;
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
      plaqueMats.forEach((m) => { m.emissiveIntensity = 0.42; });
      carEnvMats.forEach(({ mat, darkI }) => { mat.envMapIntensity = darkI; });
      carLightMats.forEach(({ mat, darkE }) => { mat.emissiveIntensity = darkE; });
      if (garageCarLight) {
        garageCarLight.color.setHex(0xffe7c4);
        garageCarLight.intensity = 3.2;
      }
      particles.material.uniforms.uColor.value.setHex(spec.particles === "garden" ? 0xd9ff73 : 0xffdb9f);
      particles.material.uniforms.uOpacity.value = spec.particles === "garden" ? 0.68 : 0.22;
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
      ceilMat.emissiveIntensity = 0.14;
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
      plaqueMats.forEach((m) => { m.emissiveIntensity = 0.24; });
      carEnvMats.forEach(({ mat, lightI }) => { mat.envMapIntensity = lightI; });
      carLightMats.forEach(({ mat, lightE }) => { mat.emissiveIntensity = lightE; });
      if (garageCarLight) {
        garageCarLight.color.setHex(0xfff9f0);
        garageCarLight.intensity = 1.6;
      }
      particles.material.uniforms.uColor.value.setHex(spec.particles === "garden" ? 0xf7e48b : 0xfff3dc);
      particles.material.uniforms.uOpacity.value = spec.particles === "garden" ? 0.22 : 0.08;
    }
  }

  function updateFrame(elapsedSec, skyOpen, reduced, camera, stageH) {
    const dt = Math.min(0.05, Math.max(0.001, elapsedSec - (lastTickSec || elapsedSec)));
    lastTickSec = elapsedSec;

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

    // 3D frame outlines (180 ms ease, true perspective/tilt/curl, distance-compensated ~2 px thickness)
    for (let i = 0; i < frameItems.length; i++) {
      const f = frameItems[i];
      if (reduced) {
        f.highlight = f.targetHighlight;
      } else {
        const hRate = dt / 0.18;
        if (f.highlight < f.targetHighlight) f.highlight = Math.min(f.targetHighlight, f.highlight + hRate);
        else if (f.highlight > f.targetHighlight) f.highlight = Math.max(f.targetHighlight, f.highlight - hRate);
      }
      if (f.outlineRim && camera && stageH && (f.highlight > 0.002 || f.targetHighlight > 0)) {
        f.outlineRim.setThickness(worldThicknessForPixels(camera, stageH, f.outlineRim.group, 2.2));
      }
      if (f.highlight > 0.002 || f.targetHighlight > 0) {
        if (!f.mergedStatic) {
          f.group.position.z = f.baseZ + f.highlight * 0.035;
          if (!f.leaning) f.glowMat.opacity = 0.16 + f.highlight * 0.26;
        }
        f.rimMat.opacity = f.highlight * 0.96;
      } else {
        if (!f.mergedStatic) {
          f.group.position.z = f.baseZ;
          if (!f.leaning) f.glowMat.opacity = 0.16;
        }
        f.rimMat.opacity = 0;
      }
    }

    // 3D accent outlines on hero interactive objects (Garage 75" TV, Living Cortex, Workspace pinboard)
    for (let i = 0; i < accentRims.length; i++) {
      const a = accentRims[i];
      if (camera && stageH) {
        a.rim.setThickness(worldThicknessForPixels(camera, stageH, a.rim.group, 2.2));
      }
      if (reduced) {
        a.glow = a.hoverTarget;
      } else {
        const r = dt / 0.18;
        if (a.glow < a.hoverTarget) a.glow = Math.min(a.hoverTarget, a.glow + r);
        else if (a.glow > a.hoverTarget) a.glow = Math.max(a.hoverTarget, a.glow - r);
      }
      const pulse = reduced ? 0.18 : (0.04 + (Math.sin(elapsedSec * 1.4 + i) * 0.5 + 0.5) * 0.22);
      a.rim.mat.opacity = pulse + (0.96 - pulse) * a.glow;
    }

    if (hologram) hologram.update(elapsedSec, reduced);

    if (!reduced && candleFlames.length) {
      for (let i = 0; i < candleFlames.length; i++) {
        const fl = candleFlames[i];
        const f = 0.92 + 0.12 * Math.sin(elapsedSec * 9.5 + i * 2.1) + 0.06 * Math.sin(elapsedSec * 16.3 + i);
        fl.scale.set(0.68 * f, 1.75 * f, 0.68 * f);
      }
    }

    // Animate inside sliding pocket doors (450 ms open/close) + 3D brass outline (~2 px apparent width, 180 ms ease, slow 1-at-a-time rest pulse)
    if (doorItems.length) {
      const pulsePeriod = 3.2;
      const activeIdx = Math.floor(elapsedSec / pulsePeriod) % doorItems.length;
      const phase = (elapsedSec % pulsePeriod) / pulsePeriod;
      const restPulse = Math.sin(phase * Math.PI);

      for (let i = 0; i < doorItems.length; i++) {
        const d = doorItems[i];
        if (d.outlineRim && camera && stageH) {
          d.outlineRim.setThickness(worldThicknessForPixels(camera, stageH, d.outlineRim.group, 2.2));
        }
        if (reduced) {
          d.openProgress = d.openTarget;
          d.hoverLevel = d.hoverTarget;
        } else {
          const slideRate = dt / 0.45;
          if (d.openProgress < d.openTarget) {
            d.openProgress = Math.min(d.openTarget, d.openProgress + slideRate);
          } else if (d.openProgress > d.openTarget) {
            d.openProgress = Math.max(d.openTarget, d.openProgress - slideRate);
          }
          const hoverRate = dt / 0.18;
          if (d.hoverLevel < d.hoverTarget) {
            d.hoverLevel = Math.min(d.hoverTarget, d.hoverLevel + hoverRate);
          } else if (d.hoverLevel > d.hoverTarget) {
            d.hoverLevel = Math.max(d.hoverTarget, d.hoverLevel - hoverRate);
          }
        }

        const easeSlide = 1 - Math.pow(1 - d.openProgress, 3);
        for (let j = 0; j < d.leaves.length; j++) {
          const lf = d.leaves[j];
          lf.group.position.x = lf.baseX + lf.dir * d.slideDist * easeSlide;
        }

        // Rest glow: steady faint outline in reduced motion; slow faint pulse one door at a time otherwise
        const baseGlow = reduced ? 0.26 : (i === activeIdx ? (0.05 + restPulse * 0.30) : 0.05);
        const targetOp = baseGlow + (0.96 - baseGlow) * d.hoverLevel;
        d.outlineMat.opacity = targetOp;
        if (d.seamBar) {
          const closedFactor = Math.max(0, 1 - easeSlide * 3.0);
          d.seamMat.opacity = targetOp * 0.55 * closedFactor;
          d.seamBar.visible = closedFactor > 0.02;
        }
      }
    }
  }

  function dispose() {
    if (garageCtrl && garageCtrl.disposeMedia) {
      garageCtrl.disposeMedia();
    }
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

  const heroDef = ROOM_HEROES[room.id] || { target: [0, 1.5, -3.5], spawn: [0, 1.5] };
  const hero = {
    target: new THREE.Vector3(heroDef.target[0], heroDef.target[1], heroDef.target[2]),
    returnTarget: heroDef.returnTarget
      ? new THREE.Vector3(heroDef.returnTarget[0], heroDef.returnTarget[1], heroDef.returnTarget[2])
      : null,
    returnSouthTarget: heroDef.returnSouthTarget
      ? new THREE.Vector3(heroDef.returnSouthTarget[0], heroDef.returnSouthTarget[1], heroDef.returnSouthTarget[2])
      : null,
    spawn: { x: heroDef.spawn[0], z: heroDef.spawn[1] },
    doorInset: heroDef.doorInset || null,
  };

  return {
    group,
    spec,
    hero,
    floorMesh,
    colliders,
    doorTriggers,
    frameItems,
    frameHitMeshes,
    doorHitMeshes,
    panelHitMeshes,
    anchors,
    reflectors,
    setFrameHighlight,
    setGroupHighlight,
    setDoorHighlight,
    setAccentOutline,
    startDoorOpen,
    startDoorClose,
    pauseMedia() { if (garageCtrl && garageCtrl.pauseMedia) garageCtrl.pauseMedia(); },
    resumeMedia() { if (garageCtrl && garageCtrl.resumeMedia) garageCtrl.resumeMedia(); },
    applyTheme,
    updateFrame,
    dispose,
  };
}
