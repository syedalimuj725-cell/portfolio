/* ==========================================================================
   Outside Clearing Scene ("outside") — 1920s Red-Brick Georgian Colonial
   in the Photo-13 Clearing with ONE Continuous 360° Curved Backdrop Dome
   - Replaces separate compass photo cards with a single seamless curved dome:
     photo 13 in the front arc (white shed seamlessly patched out), softly
     cross-faded into photos 11 (east, zero person), 12 (south, zero grill),
     and 10 (west, zero patio roof/chairs) over wide ~25 deg overlaps, with
     the top melting smoothly into the sampled sky colour from photo 13.
   - 1920s symmetrical red-brick Georgian Colonial house (5-bay 2.5-storey
     main block + 3 attic dormers + paired white Tuscan portico columns +
     dark-green shutters + symmetrical side wings + twin brick chimneys),
     completely covering the shed position from every spot on the path.
   - Natural mown lawn meeting photo 13's grass at the horizon, real paved
     bluestone-and-brick front walkway, neat low boxwood hedges (no spiky
     grass tufts), clickable front door + porch walk-in to Hallway.
   - First-frame budget: loads ONLY assets/film/13.webp before resolving
     whenReady; surround photos 10/11/12 load strictly after frame 1.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { makeBeveledBox, makeMoldingBar, StaticBatcher, createObjectOutlineRim, worldThicknessForPixels } from "./geometry.js";
import { createSSSMaterial } from "./effects.js";
import { makeNamePlate } from "./name-plates.js";

const PHOTO_13 = "assets/film/13.webp";
const DEFERRED_SURROUND = [
  { uniform: "tSouth", src: "assets/film/12.webp" },
];

// Cap any uploaded image texture to <= 2048 px on the long edge (phone GPU memory budget)
export function capImageTexture(tex, maxDim = 2048) {
  const img = tex && tex.image;
  if (!img || !img.naturalWidth || !img.naturalHeight) return tex;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= maxDim && h <= maxDim) return tex;
  const s = maxDim / Math.max(w, h);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.drawImage(img, 0, 0, c.width, c.height);
    tex.image = c;
    tex.needsUpdate = true;
  }
  return tex;
}

function makeBackdropFallbackTex() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0.0, "#a9c7e2");
  g.addColorStop(0.42, "#cfe1f0");
  g.addColorStop(0.64, "#35472b");
  g.addColorStop(0.84, "#293821");
  g.addColorStop(1.0, "#7a8559");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

// Classic muted Midwest colonial red-brown running-bond brick texture (softer, lighter aged mortar contrast)
function makeColonialBrickTex(lowTier) {
  const s = lowTier ? 128 : 256;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#9f8c7d"; // softer aged lime-sand mortar (lighter contrast against brick)
  ctx.fillRect(0, 0, s, s);

  const rows = 16;
  const cols = 6;
  const rh = s / rows;
  const cw = s / cols;
  let seed = 4219;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) ? cw * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off;
      const y = r * rh;
      const v = rnd();
      const red = Math.round(134 + v * 30);
      const grn = Math.round(62 + v * 20);
      const blu = Math.round(48 + v * 15);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(x + 1.0, y + 1.0, cw - 2.0, rh - 1.9);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // Repeat 1x1 because makeBrickBox projects real-world metre UVs uniformly onto every brick surface
  tex.repeat.set(1, 1);
  tex.needsUpdate = true;
  return tex;
}

// Clean ashlar bluestone/limestone front walk texture with subtle red-brick curb edging
function makePavedWalkTex(lowTier) {
  const w = lowTier ? 128 : 256;
  const h = lowTier ? 256 : 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Warm limestone paver bed & mortar joints
  ctx.fillStyle = "#b5aea1";
  ctx.fillRect(0, 0, w, h);

  const curbW = Math.round(w * 0.09);
  const innerW = w - curbW * 2;
  const rows = 10;
  const rowH = h / rows;

  let seed = 8801;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const split = 0.34 + ((r % 3) * 0.16);
    const x1 = curbW;
    const w1 = innerW * split;
    const w2 = innerW - w1;
    const t1 = 186 + Math.round((rnd() - 0.5) * 18);
    const t2 = 184 + Math.round((rnd() - 0.5) * 18);
    ctx.fillStyle = `rgb(${t1},${t1 - 4},${t1 - 11})`;
    ctx.fillRect(x1 + 2, y + 2, w1 - 4, rowH - 4);
    ctx.fillStyle = `rgb(${t2},${t2 - 5},${t2 - 12})`;
    ctx.fillRect(x1 + w1 + 2, y + 2, w2 - 4, rowH - 4);

    // Matching red-brick soldier-course border edging on both sides of the walk
    const brickCount = 3;
    const bh = rowH / brickCount;
    for (let b = 0; b < brickCount; b++) {
      const bv = rnd();
      ctx.fillStyle = `rgb(${Math.round(138 + bv * 24)},${Math.round(64 + bv * 16)},${Math.round(50 + bv * 12)})`;
      ctx.fillRect(2, y + b * bh + 1.2, curbW - 4, bh - 2.4);
      ctx.fillRect(w - curbW + 2, y + b * bh + 1.2, curbW - 4, bh - 2.4);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3.2);
  tex.needsUpdate = true;
  return tex;
}

// Smooth pale architectural limestone texture (lintels, sills, water-table, steps, porch — zero cobbles)
function makeLimestoneTex(lowTier) {
  const s = lowTier ? 128 : 256;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#e4dfd5";
  ctx.fillRect(0, 0, s, s);

  let seed = 6103;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Very fine subtle sedimentary grain & light mineral variation (no cobble seams)
  for (let i = 0; i < (lowTier ? 450 : 1200); i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 1 + rnd() * 3.5;
    const v = Math.round(214 + (rnd() - 0.5) * 20);
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 11},0.22)`;
    ctx.fillRect(x, y, r * 2.4, r * 0.7);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

// Clipped-boxwood dense tiny-leaf hedge texture (replaces smooth plastic green boxes)
function makeBoxwoodTex(lowTier) {
  const s = lowTier ? 128 : 256;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#192a15"; // deep interior shadow between leaves
  ctx.fillRect(0, 0, s, s);

  let seed = 9317;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const count = lowTier ? 900 : 2800;
  for (let i = 0; i < count; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const rx = (lowTier ? 2.2 : 3.0) + rnd() * 2.6;
    const ry = rx * (0.58 + rnd() * 0.35);
    const ang = rnd() * Math.PI;
    const t = rnd();
    const r = Math.round(32 + t * 44);
    const g = Math.round(58 + t * 62);
    const b = Math.round(26 + t * 30);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.needsUpdate = true;
  return tex;
}

// Daytime colonial window glass: dark reflective slate-navy glass + cool sky reflection + hint of cream curtains
function makeColonialWindowDayTex(lowTier) {
  const w = lowTier ? 128 : 256;
  const h = lowTier ? 192 : 384;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Deep dark room glass base
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0.0, "#1d2d3d");
  base.addColorStop(0.55, "#141f2a");
  base.addColorStop(1.0, "#0e151d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Subtle cream-linen side curtains visible softly behind the glass
  const curW = w * 0.27;
  const drawCurtain = (left) => {
    const x0 = left ? 0 : w - curW;
    const cg = ctx.createLinearGradient(left ? 0 : w, 0, left ? curW : w - curW, 0);
    cg.addColorStop(0.0, "rgba(218,210,194,0.34)");
    cg.addColorStop(0.68, "rgba(196,188,172,0.22)");
    cg.addColorStop(1.0, "rgba(160,152,140,0.0)");
    ctx.fillStyle = cg;
    ctx.fillRect(x0, 0, curW, h);
    // Soft vertical drape folds
    for (let f = 0; f < 3; f++) {
      const fx = left ? (f + 0.4) * (curW * 0.28) : w - (f + 0.6) * (curW * 0.28);
      ctx.fillStyle = "rgba(24,28,32,0.16)";
      ctx.fillRect(fx, 0, curW * 0.10, h);
    }
  };
  drawCurtain(true);
  drawCurtain(false);

  // Cool sky reflection sweep across the upper & diagonal glass surface
  const skyRef = ctx.createLinearGradient(0, 0, w * 0.72, h * 0.78);
  skyRef.addColorStop(0.0, "rgba(176,214,242,0.48)");
  skyRef.addColorStop(0.38, "rgba(148,192,226,0.28)");
  skyRef.addColorStop(0.75, "rgba(116,154,186,0.10)");
  skyRef.addColorStop(1.0, "rgba(76,104,126,0.03)");
  ctx.fillStyle = skyRef;
  ctx.fillRect(0, 0, w, h);

  // Crisp angled specular sky-glint streak
  ctx.save();
  ctx.fillStyle = "rgba(225,240,252,0.20)";
  ctx.beginPath();
  ctx.moveTo(w * 0.08, 0);
  ctx.lineTo(w * 0.46, 0);
  ctx.lineTo(w * 0.18, h * 0.52);
  ctx.lineTo(0, h * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Dusk emissive map: warm interior lamplight glowing through the curtain gap
function makeColonialWindowDuskTex(lowTier) {
  const w = lowTier ? 64 : 128;
  const h = lowTier ? 96 : 192;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  const g = ctx.createRadialGradient(w * 0.5, h * 0.58, w * 0.08, w * 0.5, h * 0.52, h * 0.62);
  g.addColorStop(0.0, "#ffe09a");
  g.addColorStop(0.58, "#f0a94f");
  g.addColorStop(1.0, "#9b5e22");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Slightly dimmer silhouette along the side curtains
  ctx.fillStyle = "rgba(45,24,10,0.34)";
  ctx.fillRect(0, 0, w * 0.22, h);
  ctx.fillRect(w * 0.78, 0, w * 0.22, h);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// World-metre brick box: identical real-world brick size across main block, side wings & chimneys
// (6 bricks wide x 16 courses per UV tile -> 0.56 tiles/m horizontally, 0.72 tiles/m vertically = ~295 x 87 mm bricks)
function makeBrickBox(bw, bh, bd, highTier) {
  const geo = makeBeveledBox(bw, bh, bd, 0.025, highTier);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const uPerM = 0.56;
  const vPerM = 0.72;
  if (pos && norm && uv) {
    for (let i = 0; i < pos.count; i++) {
      const ax = Math.abs(norm.getX(i));
      const ay = Math.abs(norm.getY(i));
      const az = Math.abs(norm.getZ(i));
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (az >= ax && az >= ay) {
        uv.setXY(i, (x + bw * 0.5) * uPerM, (y + bh * 0.5) * vPerM);
      } else if (ax >= ay) {
        uv.setXY(i, (z + bd * 0.5) * uPerM, (y + bh * 0.5) * vPerM);
      } else {
        uv.setXY(i, (x + bw * 0.5) * uPerM, (z + bd * 0.5) * vPerM);
      }
    }
    uv.needsUpdate = true;
  }
  return geo;
}

// Side-gabled roof prism running along X (span = width along X, depth along Z, ridgeH above eaves)
function makeSideGableRoofGeo(spanX, depthZ, ridgeH, overhang = 0.42) {
  const hd = depthZ * 0.5 + overhang;
  const shape = new THREE.Shape();
  shape.moveTo(-hd, 0);
  shape.lineTo(0, ridgeH);
  shape.lineTo(hd, 0);
  shape.closePath();

  const totalX = spanX + overhang * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: totalX,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -totalX * 0.5);
  // Rotate so ridge runs along X (profile in YZ plane)
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Triangular front-facing gable pediment or dormer roof (ridge running along Z)
function makeFrontGableGeo(widthX, depthZ, peakH, thick = 0.16) {
  const hw = widthX * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(0, peakH);
  shape.lineTo(hw, 0);
  shape.lineTo(hw - thick, -0.06);
  shape.lineTo(0, peakH - thick);
  shape.lineTo(-(hw - thick), -0.06);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthZ,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -depthZ * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function makeGableFillTriangle(widthX, peakH, depthZ) {
  const hw = widthX * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, peakH);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: depthZ, bevelEnabled: false, steps: 1 });
  geo.translate(0, 0, -depthZ * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function buildOutsideScene({
  room,
  M,
  texLib,
  highTier,
  reducedMotion,
  isAlive,
}) {
  const group = new THREE.Group();
  group.name = "room-outside";

  const batcher = new StaticBatcher();
  const ownedTextures = [];
  const texLoader = new THREE.TextureLoader();
  const windowGlowMats = [];
  const colliders = [];
  const doorTriggers = [];
  const frameItems = [];
  const frameHitMeshes = [];
  const doorHitMeshes = [];
  const anchors = { doorways: [], plaque: null, frames: [] };

  let currentIsDark = false;
  let surroundStarted = false;

  // Walkable bounds: strictly on the front paved walkway from clearing up to the Georgian portico steps
  const spec = { w: 18.0, d: 20.0, h: 9.5, wallTint: 0xdce6f0, isOutdoor: true };
  colliders.push({ minX: -9.5, maxX: -1.55, minZ: -10.0, maxZ: 10.0 });
  colliders.push({ minX:  1.55, maxX: 9.5,  minZ: -10.0, maxZ: 10.0 });
  colliders.push({ minX: -9.5, maxX: 9.5,   minZ: -10.5, maxZ: -6.15 });
  colliders.push({ minX: -9.5, maxX: 9.5,   minZ: 8.6,   maxZ: 10.5 });

  // ---- 1) Natural Mown Lawn + Horizon Clearing Blend (zero mustard tiles, zero grass spikes) ----
  const grassQuad = texLib.get("grass", 12, 12);
  const groundMat = new THREE.MeshStandardMaterial({
    map: grassQuad.map,
    normalMap: grassQuad.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: grassQuad.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    color: 0xe6e6d8,
  });
  groundMat.customProgramCacheKey = () => "m3d-outside-lawn-v1";
  const lawnHorizonUniforms = {
    uHorizonGrass: { value: new THREE.Color(0x9a9972) },
    uDark: { value: 0.0 },
  };
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uHorizonGrass = lawnHorizonUniforms.uHorizonGrass;
    shader.uniforms.uDark = lawnHorizonUniforms.uDark;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLawnWp;")
      .replace("#include <project_vertex>", "vLawnWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLawnWp;\nuniform vec3 uHorizonGrass;\nuniform float uDark;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         // Soft large-scale lawn tone variation so grass never reads as tiled squares
         float macro = sin(vLawnWp.x * 0.22) * cos(vLawnWp.z * 0.19) * 0.06 + sin((vLawnWp.x + vLawnWp.z) * 0.11) * 0.05;
         diffuseColor.rgb *= (1.0 + macro);
         // Smoothly meet photo 13's warm dry clearing grass toward the horizon
         float hDist = length(vLawnWp.xz);
         float hFade = smoothstep(9.0, 26.0, hDist);
         diffuseColor.rgb = mix(diffuseColor.rgb, uHorizonGrass, hFade * 0.78);`
      );
  };

  const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(33.8, 48), groundMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, 0);
  floorMesh.receiveShadow = true;
  floorMesh.name = "walkable-floor";
  group.add(floorMesh);

  // Real paved bluestone-and-brick front walkway leading straight to the portico steps
  const walkTex = makePavedWalkTex(!highTier);
  ownedTextures.push(walkTex);
  const walkMat = new THREE.MeshStandardMaterial({
    map: walkTex,
    roughness: 0.86,
    metalness: 0.02,
  });
  const walkMesh = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.036, 13.8), walkMat);
  walkMesh.position.set(0, 0.018, 1.15);
  walkMesh.receiveShadow = true;
  group.add(walkMesh);

  // ---- 2) 1920s Symmetrical Red-Brick Georgian Colonial House -------------
  // Main 2.5-storey 5-bay central block (11.6 m wide) + symmetrical lower side brick wings (total 18.0 m)
  // Front facade at frontZ = -7.6; completely covers photo 13's white shed from every standing spot on the path.
  const frontZ = -7.6;
  const mainD = 6.8;
  const mainZ = frontZ - mainD * 0.5; // -11.0
  const mainW = 11.6;
  const mainH = 6.15;

  const brickTex = makeColonialBrickTex(!highTier);
  brickTex.name = "housebrick";
  ownedTextures.push(brickTex);

  const stoneTex = makeLimestoneTex(!highTier);
  const boxwoodTex = makeBoxwoodTex(!highTier);
  const winDayTex = makeColonialWindowDayTex(!highTier);
  const winDuskTex = makeColonialWindowDuskTex(!highTier);
  ownedTextures.push(stoneTex, boxwoodTex, winDayTex, winDuskTex);

  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTex,
    roughness: 0.86,
    metalness: 0.02,
    color: 0xf2eae2,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf7f5ef,
    roughness: 0.44,
    metalness: 0.02,
  });
  // Smooth pale architectural limestone (lintels, sills, foundation water-table, steps, porch, threshold)
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0xeeeae1,
    roughness: 0.76,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x2c3037,
    roughness: 0.86,
    metalness: 0.08,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    color: 0x1d3528, // classic dark Georgian forest-green louvered shutters
    roughness: 0.62,
    metalness: 0.04,
  });
  const frontDoorMat = new THREE.MeshStandardMaterial({
    color: 0x1a2e23, // stately dark forest-green 6-panel front door
    roughness: 0.34,
    metalness: 0.06,
  });
  const frontDoorRecessMat = new THREE.MeshStandardMaterial({
    color: 0x132219,
    roughness: 0.42,
    metalness: 0.04,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d20,
    roughness: 0.45,
    metalness: 0.72,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd8ac5e,
    metalness: 0.86,
    roughness: 0.24,
  });
  // Clipped boxwood foliage material with translucent SSS leaf sheen (used on clustered foliage clumps)
  const hedgeMat = createSSSMaterial("leaf", highTier);
  hedgeMat.map = boxwoodTex;
  hedgeMat.bumpMap = boxwoodTex;
  hedgeMat.bumpScale = 0.045;
  hedgeMat.color.setHex(0xd4dec8);
  hedgeMat.roughness = 0.88;
  hedgeMat.emissiveIntensity = 0.08;
  const hedgeCoreMat = new THREE.MeshStandardMaterial({ color: 0x182814, roughness: 0.96 });

  // Soft contact shadow grounding the house, side wings & porch steps into the mown lawn
  const houseAO = new THREE.Mesh(
    new THREE.PlaneGeometry(21.0, 10.6),
    new THREE.MeshBasicMaterial({
      map: texLib.getContactAOTexture(),
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  houseAO.rotation.x = -Math.PI / 2;
  houseAO.position.set(0, 0.008, mainZ + 0.6);
  houseAO.userData.noAO = true;
  group.add(houseAO);

  // Limestone foundation water-table + main 2-storey red-brick block with a REAL cut-out vestibule opening for the swinging front door
  const doorCutW = 1.20;
  const doorCutH = 2.34;
  const sideSpanW = (mainW - doorCutW) * 0.5;
  const upperH = mainH - doorCutH;
  const rearD = mainD - 1.15;
  batcher.addAt(makeBeveledBox(mainW + 0.22, 0.56, mainD + 0.22, 0.02, highTier), stoneMat, 0, 0.28, mainZ, 0, false, true);
  // Left & right full-height brick masses flanking the recessed entry vestibule
  batcher.addAt(makeBrickBox(sideSpanW, mainH, mainD, highTier), brickMat, -(doorCutW * 0.5 + sideSpanW * 0.5), 0.54 + mainH * 0.5, mainZ, 0, true, true);
  batcher.addAt(makeBrickBox(sideSpanW, mainH, mainD, highTier), brickMat,  (doorCutW * 0.5 + sideSpanW * 0.5), 0.54 + mainH * 0.5, mainZ, 0, true, true);
  // Center brick mass above the doorway + solid rear core behind the vestibule recess
  batcher.addAt(makeBrickBox(doorCutW + 0.04, upperH, mainD, highTier), brickMat, 0, 0.54 + doorCutH + upperH * 0.5, mainZ, 0, true, true);
  batcher.addAt(makeBrickBox(doorCutW + 0.04, doorCutH + 0.04, rearD, highTier), brickMat, 0, 0.54 + doorCutH * 0.5, (mainZ - mainD * 0.5) + rearD * 0.5, 0, true, true);

  // White Georgian cornice eaves with real stepped cove crown moulding profile
  const eaveY = 0.54 + mainH; // 6.69
  batcher.addAt(makeBeveledBox(mainW + 0.68, 0.22, mainD + 0.68, 0.02, highTier), whiteTrimMat, 0, eaveY + 0.08, mainZ, 0, false, true);
  batcher.addAt(makeMoldingBar(mainW + 0.52, "crown", highTier), whiteTrimMat, 0, eaveY + 0.04, frontZ + 0.24, 0, false, true);

  // Steep dark charcoal-slate side-gabled roof (ridge height 2.85 m -> peak at y = 9.65 m)
  batcher.addAt(makeSideGableRoofGeo(mainW, mainD, 2.85, 0.46), roofMat, 0, eaveY + 0.16, mainZ, 0, true, true);

  // Two symmetrical tall red-brick end chimneys with pale limestone caps (same world-metre brick scale)
  [-mainW * 0.5 + 0.35, mainW * 0.5 - 0.35].forEach((cx) => {
    batcher.addAt(makeBrickBox(0.95, 3.6, 1.15, highTier), brickMat, cx, eaveY + 1.55, mainZ - 0.2, 0, true, true);
    batcher.addAt(makeBeveledBox(1.12, 0.18, 1.32, 0.02, highTier), stoneMat, cx, eaveY + 3.42, mainZ - 0.2, 0, false, true);
  });

  // Symmetrical 1.5-storey red-brick side wings (same world-metre brick scale as main block)
  const wingW = 3.2;
  const wingH = 4.25;
  const wingD = 5.4;
  const wingFrontZ = frontZ - 0.55;
  const wingZ = wingFrontZ - wingD * 0.5;
  [-1, 1].forEach((side) => {
    const wx = side * (mainW * 0.5 + wingW * 0.5 - 0.06);
    batcher.addAt(makeBeveledBox(wingW + 0.16, 0.52, wingD + 0.16, 0.02, highTier), stoneMat, wx, 0.26, wingZ, 0, false, true);
    batcher.addAt(makeBrickBox(wingW, wingH, wingD, highTier), brickMat, wx, 0.50 + wingH * 0.5, wingZ, 0, true, true);
    const wEaveY = 0.50 + wingH;
    batcher.addAt(makeBeveledBox(wingW + 0.38, 0.20, wingD + 0.44, 0.02, highTier), whiteTrimMat, wx, wEaveY + 0.04, wingZ, 0, false, true);
    batcher.addAt(makeSideGableRoofGeo(wingW, wingD, 1.75, 0.34), roofMat, wx, wEaveY + 0.12, wingZ, 0, true, true);
  });

  // Dark reflective glass with sky reflection & subtle curtains by day; warm lamplight glow at dusk ONLY
  const winGlowMat = new THREE.MeshStandardMaterial({
    map: winDayTex,
    color: 0xffffff,
    emissive: 0xffc66e,
    emissiveMap: winDuskTex,
    emissiveIntensity: 0.0,
    roughness: 0.14,
    metalness: 0.24,
  });
  windowGlowMats.push({ mat: winGlowMat, dayE: 0.0, duskE: 1.65 });

  // Reusable multi-pane Georgian Colonial window with REAL extruded stepped casing profiles, stone sill & lintel
  function addColonialWindow(wx, wy, wz, ww, wh, withShutters = true) {
    // Stepped extruded casing mouldings framing left, right & head + pale limestone sill & keystone lintel
    batcher.addAt(makeMoldingBar(wh + 0.14, "casing", highTier), whiteTrimMat, wx - ww * 0.5 - 0.045, wy, wz + 0.015, 0, false, true);
    batcher.addAt(makeMoldingBar(wh + 0.14, "casing", highTier), whiteTrimMat, wx + ww * 0.5 + 0.045, wy, wz + 0.015, 0, false, true);
    const headTrim = makeMoldingBar(ww + 0.22, "casing", highTier);
    headTrim.rotateZ(Math.PI / 2);
    batcher.addAt(headTrim, whiteTrimMat, wx, wy + wh * 0.5 + 0.048, wz + 0.015, 0, false, true);
    batcher.addAt(makeBeveledBox(ww + 0.30, 0.12, 0.18, 0.016, highTier), stoneMat, wx, wy - wh * 0.5 - 0.10, wz + 0.07, 0, false, true);
    batcher.addAt(makeBeveledBox(ww + 0.28, 0.16, 0.11, 0.014, highTier), stoneMat, wx, wy + wh * 0.5 + 0.14, wz + 0.045, 0, false, true);
    batcher.addAt(makeBeveledBox(0.18, 0.21, 0.13, 0.012, highTier), stoneMat, wx, wy + wh * 0.5 + 0.16, wz + 0.055, 0, false, true);

    const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), winGlowMat);
    pane.position.set(wx, wy, wz + 0.068);
    group.add(pane);

    // Crisp 6-over-6 white muntin grid (2 vertical, 3 horizontal bars)
    [-ww * 0.17, ww * 0.17].forEach((mx) => {
      batcher.addAt(makeBeveledBox(0.032, wh, 0.024, 0.004, highTier), whiteTrimMat, wx + mx, wy, wz + 0.076, 0, false, false);
    });
    [-wh * 0.25, 0.0, wh * 0.25].forEach((my) => {
      batcher.addAt(makeBeveledBox(ww, my === 0 ? 0.048 : 0.030, 0.026, 0.004, highTier), whiteTrimMat, wx, wy + my, wz + 0.076, 0, false, false);
    });

    if (withShutters) {
      const shW = ww * 0.44;
      [-1, 1].forEach((s) => {
        batcher.addAt(
          makeBeveledBox(shW, wh + 0.04, 0.045, 0.008, highTier),
          shutterMat,
          wx + s * (ww * 0.5 + shW * 0.5 + 0.10),
          wy,
          wz + 0.035,
          0,
          true,
          true
        );
      });
    }
  }

  // Symmetrical 5-bay window grid on main facade (bays at x = -4.3, -2.25, 0, +2.25, +4.3)
  const bayX = [-4.30, -2.25, 0.0, 2.25, 4.30];
  // Ground floor: bays 0, 1, 3, 4 (center bay 2 holds the portico & front door)
  [bayX[0], bayX[1], bayX[3], bayX[4]].forEach((bx) => {
    addColonialWindow(bx, 2.15, frontZ, 1.06, 1.66, true);
  });
  // Second floor: all 5 evenly aligned bays
  bayX.forEach((bx) => {
    addColonialWindow(bx, 5.02, frontZ, 1.06, 1.54, true);
  });
  // Symmetrical side wing windows (left & right wings)
  [-1, 1].forEach((side) => {
    const wx = side * (mainW * 0.5 + wingW * 0.5 - 0.06);
    addColonialWindow(wx, 2.35, wingFrontZ, 1.24, 1.68, true);
  });

  // Third-floor attic: 3 classic white gabled roof dormers centered over bays 0, 2, and 4
  [bayX[0], bayX[2], bayX[4]].forEach((dx) => {
    const dormY = eaveY + 0.92;
    const dormZ = frontZ - 1.15;
    batcher.addAt(makeBeveledBox(1.26, 1.28, 1.45, 0.02, highTier), whiteTrimMat, dx, dormY, dormZ, 0, true, true);
    batcher.addAt(makeGableFillTriangle(1.26, 0.56, 1.42), whiteTrimMat, dx, dormY + 0.64, dormZ, 0, false, true);
    batcher.addAt(makeFrontGableGeo(1.52, 1.68, 0.68, 0.12), roofMat, dx, dormY + 0.60, dormZ + 0.06, 0, true, true);
    addColonialWindow(dx, dormY - 0.02, dormZ + 0.72, 0.74, 0.94, false);
  });

  // Centered White Georgian Portico: stone landing & steps, paired round Tuscan columns, triangular pediment & front door
  const porchD = 1.62;
  const porchZ = frontZ + porchD * 0.5;
  batcher.addAt(makeBeveledBox(3.35, 0.54, porchD + 0.12, 0.02, highTier), stoneMat, 0, 0.27, porchZ, 0, true, true);
  batcher.addAt(makeBeveledBox(2.25, 0.36, 0.42, 0.015, highTier), stoneMat, 0, 0.18, frontZ + porchD + 0.24, 0, false, true);
  batcher.addAt(makeBeveledBox(2.25, 0.18, 0.42, 0.015, highTier), stoneMat, 0, 0.09, frontZ + porchD + 0.62, 0, false, true);

  // Paired white Tuscan columns (front left & right + pilasters against brick wall)
  const colSegs = highTier ? 16 : 10;
  [-1.32, 1.32].forEach((cx) => {
    const colZ = frontZ + porchD - 0.22;
    batcher.addAt(makeBeveledBox(0.32, 0.24, 0.32, 0.014, highTier), whiteTrimMat, cx, 0.66, colZ, 0, true, true);
    batcher.addAt(new THREE.CylinderGeometry(0.115, 0.135, 2.74, colSegs), whiteTrimMat, cx, 2.15, colZ, 0, true, true);
    batcher.addAt(makeBeveledBox(0.34, 0.16, 0.34, 0.014, highTier), whiteTrimMat, cx, 3.56, colZ, 0, false, true);
    // Matching flat wall pilaster behind column
    batcher.addAt(makeBeveledBox(0.24, 3.12, 0.10, 0.01, highTier), whiteTrimMat, cx, 2.10, frontZ + 0.05, 0, false, true);
    // Wrought-iron step railings
    batcher.addAt(makeBeveledBox(0.04, 0.85, 0.04, 0.005, highTier), ironMat, cx * 0.82, 0.60, frontZ + porchD + 0.56, 0, false, false);
    batcher.addAt(makeBeveledBox(0.04, 0.04, 0.92, 0.005, highTier), ironMat, cx * 0.82, 1.05, frontZ + porchD + 0.14, 0, false, false);
  });

  // Portico entablature & triangular Georgian pediment
  batcher.addAt(makeBeveledBox(3.48, 0.32, porchD + 0.22, 0.02, highTier), whiteTrimMat, 0, 3.78, porchZ, 0, true, true);
  batcher.addAt(makeGableFillTriangle(3.30, 0.96, porchD + 0.12), whiteTrimMat, 0, 3.92, porchZ, 0, true, true);
  batcher.addAt(makeFrontGableGeo(3.68, porchD + 0.34, 1.10, 0.14), roofMat, 0, 3.90, porchZ + 0.04, 0, true, true);

  // Real 6-panel inward-swinging Georgian front door in a deep moulded frame with pale limestone threshold,
  // arched semicircular glass fanlight transom, brass knob, horizontal letter plate, knocker & warm interior spill
  const doorW = 1.16;
  const doorH = 2.24;
  const doorBaseY = 0.54;
  const doorRecessZ = frontZ - 0.06;

  // Deep moulded white surround with real stepped architrave casing profiles, transom crown & pale limestone threshold
  batcher.addAt(makeBeveledBox(doorW + 0.30, 0.065, 0.42, 0.012, highTier), stoneMat, 0, doorBaseY + 0.032, frontZ + 0.04, 0, false, true);
  batcher.addAt(makeBeveledBox(0.24, doorH + 0.12, 0.32, 0.014, highTier), whiteTrimMat, -(doorW * 0.5 + 0.12), doorBaseY + (doorH + 0.12) * 0.5, frontZ - 0.04, 0, true, true);
  batcher.addAt(makeBeveledBox(0.24, doorH + 0.12, 0.32, 0.014, highTier), whiteTrimMat,  (doorW * 0.5 + 0.12), doorBaseY + (doorH + 0.12) * 0.5, frontZ - 0.04, 0, true, true);
  batcher.addAt(makeMoldingBar(doorH + 0.14, "casing", highTier), whiteTrimMat, -(doorW * 0.5 + 0.14), doorBaseY + (doorH + 0.12) * 0.5, frontZ + 0.10, 0, false, true);
  batcher.addAt(makeMoldingBar(doorH + 0.14, "casing", highTier), whiteTrimMat,  (doorW * 0.5 + 0.14), doorBaseY + (doorH + 0.12) * 0.5, frontZ + 0.10, 0, false, true);
  // Moulded horizontal transom entablature bar & stepped crown separating door leaf from semicircular fanlight
  const transomY = doorBaseY + doorH + 0.08;
  batcher.addAt(makeBeveledBox(doorW + 0.56, 0.11, 0.34, 0.014, highTier), whiteTrimMat, 0, transomY, frontZ - 0.02, 0, true, true);
  batcher.addAt(makeMoldingBar(doorW + 0.58, "crown", highTier), whiteTrimMat, 0, transomY + 0.055, frontZ + 0.13, 0, false, true);

  // Proper semicircular Georgian glass fanlight transom with radial white spokes & moulded arch surround
  const fanR = doorW * 0.50;
  const fanBaseY = transomY + 0.045;
  const fanZ = frontZ + 0.02;
  const fanGlass = new THREE.Mesh(new THREE.CircleGeometry(fanR, highTier ? 28 : 16, 0, Math.PI), winGlowMat);
  fanGlass.position.set(0, fanBaseY, fanZ);
  group.add(fanGlass);

  // Semicircular white moulded arch rim extruded cleanly around the fanlight
  const archShape = new THREE.Shape();
  archShape.absarc(0, 0, fanR + 0.11, 0, Math.PI, false);
  archShape.absarc(0, 0, fanR - 0.01, Math.PI, 0, true);
  archShape.closePath();
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.14, bevelEnabled: false, curveSegments: highTier ? 20 : 12 });
  archGeo.translate(0, 0, -0.04);
  batcher.addAt(archGeo, whiteTrimMat, 0, fanBaseY, fanZ, 0, true, true);

  // Central fanlight hub & 5 radial muntin spokes inside the glass semicircle
  const hubGeo = new THREE.CircleGeometry(0.13, 14, 0, Math.PI);
  const hubMesh = new THREE.Mesh(hubGeo, whiteTrimMat);
  hubMesh.position.set(0, fanBaseY, fanZ + 0.014);
  group.add(hubMesh);
  for (let s = 1; s <= 5; s++) {
    const ang = (s / 6) * Math.PI;
    const spLen = fanR - 0.06;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.026, spLen, 0.022), whiteTrimMat);
    sp.position.set(Math.cos(ang) * (spLen * 0.5 + 0.04), fanBaseY + Math.sin(ang) * (spLen * 0.5 + 0.04), fanZ + 0.014);
    sp.rotation.z = ang - Math.PI * 0.5;
    group.add(sp);
  }

  // Warm interior vestibule behind the front door (revealed when the door swings inward on click/walk-in)
  const vestW = doorW + 0.02;
  const vestH = doorH + 0.04;
  const vestD = 1.05;
  const vestWallMat = new THREE.MeshStandardMaterial({
    color: 0xf4e8d2,
    emissive: 0xffce82,
    emissiveIntensity: 0.0,
    roughness: 0.80,
  });
  const vestBack = new THREE.Mesh(new THREE.PlaneGeometry(vestW, vestH), vestWallMat);
  vestBack.position.set(0, doorBaseY + vestH * 0.5, doorRecessZ - vestD);
  vestBack.userData.noAO = true;
  const vestSideL = new THREE.Mesh(new THREE.PlaneGeometry(vestD, vestH), vestWallMat);
  vestSideL.rotation.y = Math.PI / 2;
  vestSideL.position.set(-vestW * 0.5, doorBaseY + vestH * 0.5, doorRecessZ - vestD * 0.5);
  const vestSideR = new THREE.Mesh(new THREE.PlaneGeometry(vestD, vestH), vestWallMat);
  vestSideR.rotation.y = -Math.PI / 2;
  vestSideR.position.set(vestW * 0.5, doorBaseY + vestH * 0.5, doorRecessZ - vestD * 0.5);
  const vestFloor = new THREE.Mesh(new THREE.PlaneGeometry(vestW, vestD), stoneMat);
  vestFloor.rotation.x = -Math.PI / 2;
  vestFloor.position.set(0, doorBaseY + 0.04, doorRecessZ - vestD * 0.5);
  group.add(vestBack, vestSideL, vestSideR, vestFloor);

  // Warm light spilling out over the porch steps as the front door opens
  const doorSpillLight = new THREE.PointLight(0xffcb78, 0.0, 9.5, 1.45);
  doorSpillLight.position.set(0, doorBaseY + 1.50, frontZ + 0.55);
  group.add(doorSpillLight);

  // Hinged 6-panel wood front door (left hinge pivot -> +Y rotation swings INWARD into the vestibule)
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(-doorW * 0.5, doorBaseY + 0.05, doorRecessZ);
  group.add(frontDoorPivot);

  const leafH = doorH - 0.02;
  const leafCX = doorW * 0.5;
  const leafCY = leafH * 0.5;

  const doorSlab = new THREE.Mesh(makeBeveledBox(doorW, leafH, 0.056, 0.008, highTier), frontDoorMat);
  doorSlab.position.set(leafCX, leafCY, 0);
  doorSlab.castShadow = true;
  doorSlab.receiveShadow = true;
  frontDoorPivot.add(doorSlab);

  // Six crisp raised Georgian door panels (2 top, 2 tall mid, 2 bottom) on front face
  const panelColX = [doorW * 0.27, doorW * 0.73];
  const panelRows = [
    { y: leafH * 0.81, h: 0.38 },
    { y: leafH * 0.50, h: 0.64 },
    { y: leafH * 0.18, h: 0.44 },
  ];
  panelRows.forEach((pr) => {
    panelColX.forEach((px) => {
      const recess = new THREE.Mesh(new THREE.BoxGeometry(0.35, pr.h + 0.04, 0.012), frontDoorRecessMat);
      recess.position.set(px, pr.y, 0.028);
      const raised = new THREE.Mesh(makeBeveledBox(0.30, pr.h - 0.02, 0.018, 0.006, highTier), frontDoorMat);
      raised.position.set(px, pr.y, 0.036);
      frontDoorPivot.add(recess, raised);
    });
  });

  // Brass doorknob + oval backplate escutcheon (right lock stile)
  const escutcheon = new THREE.Mesh(makeBeveledBox(0.055, 0.19, 0.014, 0.005, highTier), brassMat);
  escutcheon.position.set(doorW - 0.13, 1.02, 0.034);
  const knobStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.055, 10), brassMat);
  knobStem.rotation.x = Math.PI / 2;
  knobStem.position.set(doorW - 0.13, 1.02, 0.058);
  const knobBall = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), brassMat);
  knobBall.scale.set(1.0, 1.0, 0.72);
  knobBall.position.set(doorW - 0.13, 1.02, 0.088);
  frontDoorPivot.add(escutcheon, knobStem, knobBall);

  // Horizontal brass letter plate centered on lock rail + dark mail slot
  const letterPlate = new THREE.Mesh(makeBeveledBox(0.24, 0.068, 0.016, 0.005, highTier), brassMat);
  letterPlate.position.set(leafCX, 0.96, 0.035);
  const letterSlot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.012), ironMat);
  letterSlot.position.set(leafCX, 0.96, 0.041);
  frontDoorPivot.add(letterPlate, letterSlot);

  // Brass Georgian ring knocker upper center
  const knockBase = new THREE.Mesh(makeBeveledBox(0.055, 0.11, 0.016, 0.005, highTier), brassMat);
  knockBase.position.set(leafCX, 1.54, 0.035);
  const knockRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.010, 8, 16), brassMat);
  knockRing.position.set(leafCX, 1.49, 0.046);
  frontDoorPivot.add(knockBase, knockRing);

  // Invisible clickable door hit mesh covering the full door leaf
  const frontDoorHit = new THREE.Mesh(
    new THREE.PlaneGeometry(doorW, leafH),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  frontDoorHit.position.set(leafCX, leafCY, 0.06);
  frontDoorHit.userData.doorHit = { roomId: "foyer" };
  frontDoorHit.userData.noAO = true;
  frontDoorPivot.add(frontDoorHit);
  doorHitMeshes.push(frontDoorHit);

  // Perspective-accurate 3D brass perimeter outline around the front door opening (~2 px apparent width)
  const frontOutlineRim = createObjectOutlineRim(doorW, leafH, { zOffset: 0, highTier });
  frontOutlineRim.group.position.set(0, doorBaseY + 0.05 + leafCY, frontZ + 0.075);
  group.add(frontOutlineRim.group);
  const frontOutlineMat = frontOutlineRim.mat;

  const frontDoorAnim = {
    progress: 0,
    target: 0,
    hoverTarget: 0,
    glow: 0,
    lastSec: 0,
  };

  // Warm Georgian brass porch lantern under the portico ceiling
  const lanternBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffce7a,
    emissiveIntensity: 0.32,
    roughness: 0.20,
  });
  windowGlowMats.push({ mat: lanternBulbMat, dayE: 0.32, duskE: 1.85 });
  batcher.addAt(makeBeveledBox(0.18, 0.30, 0.18, 0.012, highTier), ironMat, 0, 3.32, frontZ + porchD * 0.58, 0, false, false);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, 0.12), lanternBulbMat);
  bulb.position.set(0, 3.32, frontZ + porchD * 0.58);
  group.add(bulb);

  const porchLight = new THREE.PointLight(0xffc978, 0.45, 13.0, 1.45);
  porchLight.position.set(0, 3.16, frontZ + porchD * 0.65);
  group.add(porchLight);

  // Organic clustered boxwood hedges lining the brick foundation & porch steps (sculpted foliage clumps, not smooth boxes!)
  const hedgeRuns = [
    { x: -3.75, z: frontZ + 0.58, w: 4.1, h: 0.86, d: 0.88 },
    { x:  3.75, z: frontZ + 0.58, w: 4.1, h: 0.86, d: 0.88 },
    { x: -7.25, z: wingFrontZ + 0.56, w: 2.7, h: 0.80, d: 0.84 },
    { x:  7.25, z: wingFrontZ + 0.56, w: 2.7, h: 0.80, d: 0.84 },
    { x: -1.78, z: frontZ + porchD + 0.45, w: 0.85, h: 0.72, d: 0.85 },
    { x:  1.78, z: frontZ + porchD + 0.45, w: 0.85, h: 0.72, d: 0.85 },
  ];
  let hSeed = 5171;
  const hRnd = () => {
    hSeed = (hSeed * 1664525 + 1013904223) >>> 0;
    return hSeed / 4294967296;
  };
  hedgeRuns.forEach((hg) => {
    // Deep shadowed inner twig core
    batcher.addAt(makeBeveledBox(hg.w * 0.88, hg.h * 0.76, hg.d * 0.74, 0.14, false), hedgeCoreMat, hg.x, hg.h * 0.38, hg.z, 0, true, true);
    // Overlapping organic clipped-boxwood leaf clumps along the full hedge volume
    const cols = Math.max(2, Math.round(hg.w / (highTier ? 0.36 : 0.54)));
    const rows = highTier ? 2 : 1;
    for (let c = 0; c < cols; c++) {
      const fx = cols === 1 ? 0 : (-0.5 + (c + 0.5) / cols) * (hg.w - 0.24);
      for (let r = 0; r < rows; r++) {
        const fz = rows === 1 ? 0 : (r === 0 ? -0.18 : 0.18) * hg.d;
        const rad = (0.24 + hRnd() * 0.10) * (hg.h / 0.84);
        const puff = new THREE.IcosahedronGeometry(rad, highTier ? 2 : 1);
        const pPos = puff.attributes.position;
        for (let k = 0; k < pPos.count; k++) {
          const px = pPos.getX(k), py = pPos.getY(k), pz = pPos.getZ(k);
          const bump = 1.0 + Math.sin(px * 19.0 + py * 13.0) * 0.11 + Math.cos(pz * 17.0 - px * 11.0) * 0.09;
          pPos.setXYZ(k, px * bump * 1.12, py * bump * 0.94, pz * bump * 1.06);
        }
        puff.computeVertexNormals();
        const py = hg.h * (0.44 + (c % 2) * 0.10 + hRnd() * 0.18);
        batcher.addAt(puff, hedgeMat, hg.x + fx + (hRnd() - 0.5) * 0.08, py, hg.z + fz + (hRnd() - 0.5) * 0.08, hRnd() * 3.14, true, true);
      }
    }
  });

  // Natural olive-green instanced grass blades bordering both edges of the paved front walkway
  // (curved slim blades matched to lawn tones with dark root-to-tip gradient — never white spikes!)
  const bladeCount = highTier ? 1200 : 320;
  const bladeGeo = new THREE.PlaneGeometry(0.022, 0.145, 1, 3);
  const bPos = bladeGeo.attributes.position;
  const bCol = new Float32Array(bPos.count * 3);
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const t = Math.max(0, Math.min(1, (y + 0.0725) / 0.145)); // 0 root -> 1 tip
    // Taper to soft blade tip & gentle natural outward droop
    bPos.setXYZ(i, x * (1 - t * 0.85), t * 0.145, Math.pow(t, 1.9) * 0.042);
    // Natural mown-lawn olive gradient (shadowed base to warm sun-dappled olive tip)
    bCol[i * 3]     = 0.18 + t * 0.24;
    bCol[i * 3 + 1] = 0.24 + t * 0.28;
    bCol[i * 3 + 2] = 0.12 + t * 0.14;
  }
  bladeGeo.setAttribute("color", new THREE.Float32BufferAttribute(bCol, 3));
  bladeGeo.computeVertexNormals();
  const grassBladeMat = createSSSMaterial("leaf", highTier);
  grassBladeMat.color.setHex(0xffffff);
  grassBladeMat.vertexColors = true;
  grassBladeMat.roughness = 0.86;
  grassBladeMat.emissiveIntensity = 0.04;
  const grassInst = new THREE.InstancedMesh(bladeGeo, grassBladeMat, bladeCount);
  grassInst.receiveShadow = true;
  grassInst.userData.noAO = true;
  const bDummy = new THREE.Object3D();
  for (let i = 0; i < bladeCount; i++) {
    const side = (i % 2 === 0) ? -1 : 1;
    const gx = side * (1.06 + Math.pow(hRnd(), 1.5) * 0.65);
    const gz = -5.5 + hRnd() * 13.4;
    bDummy.position.set(gx, 0.0, gz);
    bDummy.rotation.set((hRnd() - 0.5) * 0.35, hRnd() * Math.PI * 2, (hRnd() - 0.5) * 0.28);
    const sc = 0.68 + hRnd() * 0.68;
    bDummy.scale.set(sc, sc, sc);
    bDummy.updateMatrix();
    grassInst.setMatrixAt(i, bDummy.matrix);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  group.add(grassInst);

  // "Enter": a brass sign hanging from a white garden post beside the path (a plate on the door is too small from here)
  const signX = 1.42, signY = 1.16, signZ = 1.35, postX = 1.98;
  const signPostMat = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.55 });
  batcher.addAt(makeBeveledBox(0.10, 1.72, 0.10, 0.010, highTier), signPostMat, postX, 0.86, signZ, 0, true, true);
  batcher.addAt(makeBeveledBox(0.15, 0.04, 0.15, 0.010, highTier), signPostMat, postX, 1.74, signZ, 0, true, true);
  batcher.addAt(new THREE.SphereGeometry(0.052, 16, 12), signPostMat, postX, 1.80, signZ, 0, true, true);
  batcher.addAt(makeBeveledBox(1.08, 0.055, 0.055, 0.008, highTier), signPostMat, postX - 0.50, 1.50, signZ, 0, true, true);
  [-0.30, 0.30].forEach((ox) => {
    batcher.addAt(new THREE.CylinderGeometry(0.006, 0.006, 0.20, 6), ironMat, signX + ox, 1.375, signZ, 0, false, false);
  });
  const enterSign = makeNamePlate({ label: "Enter", width: 0.86, pos: new THREE.Vector3(signX, signY, signZ), highTier });
  group.add(enterSign.group);
  ownedTextures.push(enterSign.tex);

  // Front door button: single word "Enter", accessible name "Enter the house" (no "Door" kicker, no "Hallway")
  anchors.doorways.push({
    roomId: "foyer",
    name: "Enter",
    label: "Enter",
    ariaLabel: "Enter the house",
    noKicker: true,
    dir: "n",
    worldPos: new THREE.Vector3(signX, signY, signZ),
    corners: enterSign.corners,
    isSign: true,
  });
  doorTriggers.push({
    dir: "n",
    to: "foyer",
    roomId: "foyer",
    worldX: 0,
    worldZ: frontZ + porchD + 0.45,
    triggerZ: -5.35,
    nx: 0,
    nz: 1,
    halfW: 1.25,
  });

  // ---- 3) ONE Continuous 360° Curved Backdrop Dome (ZERO photo-card edges, ZERO gaps!) ----
  const fallbackTex = makeBackdropFallbackTex();
  ownedTextures.push(fallbackTex);

  const domeUniforms = {
    tFront: { value: fallbackTex },
    tEast:  { value: fallbackTex },
    tSouth: { value: fallbackTex },
    tWest:  { value: fallbackTex },
    uTime:  { value: 0 },
    uWind:  { value: reducedMotion ? 0.0 : 1.0 },
    uDark:  { value: 0.0 },
  };

  const domeMat = new THREE.ShaderMaterial({
    uniforms: domeUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tFront;
      uniform sampler2D tEast;
      uniform sampler2D tSouth;
      uniform sampler2D tWest;
      uniform float uTime;
      uniform float uWind;
      uniform float uDark;
      varying vec3 vDir;

      const float PI = 3.14159265359;
      float pluma(vec3 c) { return sqrt(max(0.0, dot(c, vec3(0.299, 0.587, 0.114)))); }

      // Sample Photo 13 straight across the front AND flipped once cleanly across left/right shoulders
      // at the EXACT SAME angular magnification (stops photos 10/11/12 from appearing in the front half)
      vec3 sampleFront13(float u, float v) {
        vec2 uv = clamp(vec2(u, v), vec2(0.006), vec2(0.994));
        float sx = smoothstep(0.36, 0.42, uv.x) * smoothstep(0.64, 0.58, uv.x);
        float sy = smoothstep(0.24, 0.30, uv.y) * smoothstep(0.52, 0.46, uv.y);
        vec2 pUv = mix(uv, vec2(uv.x, clamp(uv.y + 0.23, 0.52, 0.74)), sx * sy);
        return texture2D(tFront, pUv).rgb;
      }

      // Sample Photo 13's outer oak trees only (excluding the central shed zone) for the left & right shoulders
      vec3 sampleShoulder13(float uRaw, float v) {
        // Flip once seamlessly at u = 0 and u = 1 so left/right tree lines continue at identical scale & exposure
        float u = uRaw;
        if (u < 0.0) u = -u;
        else if (u > 1.0) u = 2.0 - u;
        u = clamp(u, 0.006, 0.994);
        // Keep shoulder oak foliage clean if flipped past the shed region
        float sx = smoothstep(0.34, 0.42, u) * smoothstep(0.66, 0.58, u);
        float sy = smoothstep(0.22, 0.30, v) * smoothstep(0.54, 0.44, v);
        vec2 pUv = mix(vec2(u, v), vec2(u, clamp(v + 0.24, 0.52, 0.74)), sx * sy);
        return texture2D(tFront, clamp(pUv, vec2(0.006), vec2(0.994))).rgb;
      }

      // Sample rear photo 12 strictly behind the viewer (never visible in front hemisphere)
      vec3 sampleRear12(float uNorm, float vNorm) {
        float u = mix(0.05, 0.95, clamp(uNorm, 0.0, 1.0));
        float v = mix(0.24, 0.90, clamp(vNorm, 0.0, 1.0));
        vec3 c = texture2D(tSouth, vec2(u, v)).rgb * vec3(0.84, 0.88, 0.83);
        vec3 over = max(c - vec3(0.72), vec3(0.0));
        return c - over * 0.55;
      }

      void main() {
        vec3 d = normalize(vDir);
        // az = 0 straight North (-Z), +PI/2 East (+X), -PI/2 West (-X), +-PI South (+Z)
        float az = atan(d.x, -d.z);
        float elev = asin(clamp(d.y, -0.5, 1.0));

        // Natural vertical scale matched to photo 13 everywhere around the front & shoulders
        float v13 = clamp(0.19 + (elev + 0.04) / 0.72 * 0.78, 0.02, 0.96);
        float vSur = clamp((elev + 0.06) / 0.68, 0.0, 1.0);

        // Uniform magnification: 1.66 rad (~95 deg) per photo width across centre AND both left/right shoulders!
        // uFront in [0..1] covers az in [-0.83..+0.83]; uFront < 0 and > 1 flip once into crisp photo 13 oak trees.
        float uFront = az / 1.66 + 0.5;
        vec3 frontAndShoulders = (uFront >= 0.0 && uFront <= 1.0)
          ? sampleFront13(uFront, v13)
          : sampleShoulder13(uFront, v13);

        // Rear hemisphere ONLY (strictly behind viewer, |az| > 2.05 rad): softly crossfade into photo 12
        float azS = az < 0.0 ? az + 2.0 * PI : az;
        float azSouth = azS - PI;
        float uRear = clamp(azSouth / 1.90 + 0.5, 0.0, 1.0);
        vec3 rearCol = sampleRear12(uRear, vSur);
        float rearW = smoothstep(1.92, 2.48, abs(az));
        vec3 ringCol = mix(frontAndShoulders, rearCol, rearW);

        // Sample clear upper sky directly from photo 13 so zenith blends smoothly with zero horizontal edge!
        vec3 skySample = (
          texture2D(tFront, vec2(0.18, 0.92)).rgb +
          texture2D(tFront, vec2(0.34, 0.94)).rgb +
          texture2D(tFront, vec2(0.48, 0.92)).rgb
        ) / 3.0;
        vec3 zenithDay = mix(skySample, skySample * vec3(0.82, 0.90, 1.04), smoothstep(0.40, 1.35, elev));
        float topBlend = smoothstep(0.34, 0.56, elev);
        vec3 col = mix(ringCol, zenithDay, topBlend);

        // Soft horizon-to-lawn blend below elev = 0.03 so the dome meets the 3D lawn seamlessly
        vec3 lawnHorizon = vec3(0.36, 0.36, 0.21);
        float botBlend = smoothstep(0.03, -0.10, elev);
        col = mix(col, lawnHorizon, botBlend);

        // Continuous dusk twilight grading across the entire 360 deg dome (zero dark slabs)
        float isSky = max(topBlend, smoothstep(0.28, 0.50, elev) * smoothstep(0.45, 0.72, pluma(col)));
        vec3 duskSky = col * vec3(0.19, 0.26, 0.48) + vec3(0.025, 0.032, 0.075) * isSky;
        vec3 duskLand = col * vec3(0.18, 0.23, 0.32);
        col = mix(col, mix(duskLand, duskSky, isSky), uDark);

        // Subtle warm 35mm film grain matching photo 13
        float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.014;
        gl_FragColor = vec4(max(col + grain, vec3(0.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(34, 64, 36), domeMat);
  domeMesh.position.set(0, 1.0, 0);
  domeMesh.renderOrder = -10;
  domeMesh.userData.noAO = true;
  group.add(domeMesh);

  batcher.flush(group);

  // ---- 4) Afternoon Sun Matched to Photo 13 (Upper-Left-Front) + Dusk Mode ----
  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.55);
  sunLight.position.set(-15.0, 17.0, 12.0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(highTier ? 1024 : 512, highTier ? 1024 : 512);
  sunLight.shadow.camera.near = 2.0;
  sunLight.shadow.camera.far = 48.0;
  sunLight.shadow.camera.left = -15;
  sunLight.shadow.camera.right = 15;
  sunLight.shadow.camera.top = 15;
  sunLight.shadow.camera.bottom = -15;
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.radius = 2.6;
  group.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xdcebfa, 0x9aa078, 1.32);
  group.add(hemiLight);

  const ambLight = new THREE.AmbientLight(0xfff8ec, 0.42);
  group.add(ambLight);

  // ---- 5) First-Frame Priority Loading: Load ONLY 13.webp before resolving whenReady ----
  const whenReady = new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const safety = window.setTimeout(done, 2400);

    texLoader.load(
      PHOTO_13,
      (tex) => {
        window.clearTimeout(safety);
        if (!isAlive()) {
          tex.dispose();
          done();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        capImageTexture(tex, 2048);
        ownedTextures.push(tex);
        domeUniforms.tFront.value = tex;
        done();
      },
      undefined,
      () => {
        window.clearTimeout(safety);
        done();
      }
    );
  });

  // Load side & rear surround photos (10, 11, 12) strictly AFTER the first outdoor frame renders
  function loadDeferredAssets() {
    if (surroundStarted || !isAlive()) return;
    surroundStarted = true;
    DEFERRED_SURROUND.forEach(({ uniform, src }) => {
      texLoader.load(src, (tex) => {
        if (!isAlive()) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        capImageTexture(tex, 2048);
        ownedTextures.push(tex);
        domeUniforms[uniform].value = tex;
      });
    });
  }

  function applyTheme(isDark) {
    currentIsDark = Boolean(isDark);
    const d = currentIsDark ? 1.0 : 0.0;
    domeUniforms.uDark.value = d;
    lawnHorizonUniforms.uDark.value = d;

    if (currentIsDark) {
      sunLight.color.setHex(0x6e88bd);
      sunLight.intensity = 0.52;
      hemiLight.color.setHex(0x3a4d70);
      hemiLight.groundColor.setHex(0x282d26);
      hemiLight.intensity = 0.62;
      ambLight.color.setHex(0x263046);
      ambLight.intensity = 0.34;
      porchLight.intensity = 4.6;
      porchLight.color.setHex(0xffbe68);
      windowGlowMats.forEach(({ mat, duskE }) => { mat.emissiveIntensity = duskE; });
      groundMat.color.setHex(0x4a525e);
      lawnHorizonUniforms.uHorizonGrass.value.setHex(0x222926);
    } else {
      sunLight.color.setHex(0xfff5e0);
      sunLight.intensity = 2.55;
      hemiLight.color.setHex(0xdcebfa);
      hemiLight.groundColor.setHex(0x9aa078);
      hemiLight.intensity = 1.32;
      ambLight.color.setHex(0xfff8ec);
      ambLight.intensity = 0.42;
      porchLight.intensity = 0.45;
      porchLight.color.setHex(0xffd79b);
      windowGlowMats.forEach(({ mat, dayE }) => { mat.emissiveIntensity = dayE; });
      groundMat.color.setHex(0xe6e6d8);
      lawnHorizonUniforms.uHorizonGrass.value.setHex(0x9a9972);
    }
  }

  function startDoorOpen(roomId) {
    if (roomId && roomId !== "foyer") return;
    frontDoorAnim.target = 1;
  }

  function startDoorClose(roomId) {
    if (roomId && roomId !== "foyer") return;
    frontDoorAnim.progress = 1;
    frontDoorAnim.target = 0;
  }

  function setDoorHighlight(roomId, active) {
    frontDoorAnim.hoverTarget = (active && (!roomId || roomId === "foyer")) ? 1 : 0;
  }

  function updateFrame(elapsedSec, _skyOpen, reduced, camera, stageH) {
    domeUniforms.uTime.value = reduced ? 0 : elapsedSec;
    domeUniforms.uWind.value = reduced ? 0.0 : 1.0;

    if (camera && stageH) {
      frontOutlineRim.setThickness(worldThicknessForPixels(camera, stageH, frontOutlineRim.group, 2.2));
      enterSign.rim.setThickness(worldThicknessForPixels(camera, stageH, enterSign.rim.group, 2.2));
    }

    const dt = Math.min(0.05, Math.max(0.001, elapsedSec - (frontDoorAnim.lastSec || elapsedSec)));
    frontDoorAnim.lastSec = elapsedSec;

    // Smooth inward swing (~480 ms) + warm interior light spilling across the porch steps
    if (reduced) {
      frontDoorAnim.progress = frontDoorAnim.target;
    } else {
      const rate = dt / 0.48;
      if (frontDoorAnim.progress < frontDoorAnim.target) {
        frontDoorAnim.progress = Math.min(frontDoorAnim.target, frontDoorAnim.progress + rate);
      } else if (frontDoorAnim.progress > frontDoorAnim.target) {
        frontDoorAnim.progress = Math.max(frontDoorAnim.target, frontDoorAnim.progress - rate);
      }
    }
    const p = frontDoorAnim.progress;
    const ease = 1 - Math.pow(1 - p, 3);
    frontDoorPivot.rotation.y = ease * 1.42; // ~81 deg inward swing into vestibule
    doorSpillLight.intensity = ease * (currentIsDark ? 7.8 : 5.8);
    vestWallMat.emissiveIntensity = ease * 1.45;

    // Subtle brass frame outline on hover/focus (180 ms ease)
    const gTarget = frontDoorAnim.hoverTarget;
    if (reduced) {
      frontDoorAnim.glow = gTarget ? 0.90 : 0.22;
    } else {
      const gStep = Math.min(1, dt / 0.18);
      frontDoorAnim.glow += (gTarget - frontDoorAnim.glow) * gStep;
    }
    enterSign.rim.mat.opacity = frontDoorAnim.glow * 0.96;
    frontOutlineMat.opacity = gTarget > 0 ? (0.18 + frontDoorAnim.glow * 0.78) : (reduced ? 0.22 : frontDoorAnim.glow * 0.78);
  }

  function dispose() {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
    ownedTextures.forEach((t) => t.dispose());
    ownedTextures.length = 0;
  }

  const hero = {
    target: new THREE.Vector3(0.0, 3.10, frontZ),
    phoneTarget: new THREE.Vector3(0.0, 3.45, frontZ),
    returnTarget: null,
    returnSouthTarget: null,
    spawn: { x: 0.0, z: 6.4 },
    phoneSpawn: { x: 0.0, z: 2.3 },
    doorInset: { n: 3.4 },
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
    anchors,
    reflectors: [],
    whenReady,
    loadDeferredAssets,
    setFrameHighlight() {},
    setGroupHighlight() {},
    setDoorHighlight,
    startDoorOpen,
    startDoorClose,
    applyTheme,
    updateFrame,
    dispose,
  };
}
