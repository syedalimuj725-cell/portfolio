/* ==========================================================================
   Furnished Personal Workspace ("office")
   - Owner's lived-in personal workspace, intentionally a little messy (~12
     thoughtfully placed items, zero readable private text, clear walk path):
     * Big walnut desk with dual widescreen monitors on articulated arms,
       open silver laptop on riser, keyboard, mouse & neat rear cables.
     * Herman Miller Aeron-style ergonomic mesh desk chair (curved graphite
       frame, semi-translucent Pellicle mesh back & seat, lumbar bar, sculpted
       arms, 5-star caster base) with a jacket draped casually over the back.
     * Open spiral notebook, loose angled papers, sticky notes on monitor &
       desk, ceramic coffee mug, over-ear headphones, vintage 35mm camera &
       two metallic 35mm film roll canisters, stacked books & brass task lamp.
   - Framed project pinboard on the North wall displaying cards derived from
     M.room("office").content with a 3D brass outline rim & "My projects"
     anchor cleanly below it (clicking either opens the projects panel).
   - Overfull tall walnut bookshelf on the South wall, sculpted walnut &
     cognac-leather lounge chair with draped throw, patterned woven area rug,
     warm floor lamp, and floor-length draped curtains on the West window.
   - Low tier drops small desk props first; static parts merged in StaticBatcher.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import {
  getLOD,
  makeBeveledBox,
  makeTurnedLeg,
  makeSoftCushion,
  makeDrapedCurtain,
  applyBoxUVs,
  createObjectOutlineRim,
} from "./geometry.js";
import {
  createLayeredFabric,
  createLayeredLeather,
} from "./materials.js";
import { createSSSMaterial, createLampCone } from "./effects.js";

const PROJECT_LABELS = {
  "case-gts": "GTS GROWTH",
  "case-scriptsmith": "SCRIPTSMITH",
  "case-voicescripter": "VOICESCRIPTER",
  "case-unbiased": "UNBIASED NEWS",
  "more-builds": "MORE BUILDS",
};

// Abstract dark-mode code / system diagram monitor screen (zero private text)
function makeMonitorScreenTex(variant, lowTier) {
  const w = lowTier ? 128 : 256;
  const h = lowTier ? 80 : 160;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#11161d";
  ctx.fillRect(0, 0, w, h);
  // Top window bar
  ctx.fillStyle = "#1a222d";
  ctx.fillRect(0, 0, w, h * 0.11);
  // Left sidebar
  ctx.fillStyle = "#151c25";
  ctx.fillRect(0, h * 0.11, w * 0.22, h * 0.89);

  if (variant === 0) {
    // Abstract syntax-colored code lines
    const colors = ["#6cb4ee", "#d9a86c", "#74c99b", "#a9b7c6", "#c68ee0"];
    for (let i = 0; i < 14; i++) {
      const y = h * (0.17 + i * 0.055);
      const indent = ((i * 3) % 4) * w * 0.04;
      const len = w * (0.18 + ((i * 19) % 42) / 100);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(w * 0.26 + indent, y, len, Math.max(2, h * 0.022));
    }
  } else {
    // Abstract UI dashboard cards & chart wave
    ctx.fillStyle = "#1d2734";
    ctx.fillRect(w * 0.27, h * 0.18, w * 0.30, h * 0.26);
    ctx.fillRect(w * 0.62, h * 0.18, w * 0.30, h * 0.26);
    ctx.fillRect(w * 0.27, h * 0.50, w * 0.65, h * 0.38);
    ctx.strokeStyle = "#62d2a2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 12; x++) {
      const px = w * (0.30 + (x / 12) * 0.59);
      const py = h * (0.76 - Math.sin(x * 0.65) * 0.12 - (x / 12) * 0.12);
      if (x === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Cork/linen project pinboard driven directly from M.room("office").content
function makePinboardTex(contentIds, lowTier) {
  const w = lowTier ? 256 : 512;
  const h = lowTier ? 144 : 288;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Warm natural woven cork/linen pinboard texture
  ctx.fillStyle = "#b8966b";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < (lowTier ? 240 : 750); i++) {
    const x = ((i * 73) % w);
    const y = ((i * 131) % h);
    ctx.fillStyle = i % 2 ? "rgba(84,56,28,0.12)" : "rgba(240,218,184,0.10)";
    ctx.fillRect(x, y, 4, 2);
  }

  // Title ribbon at top
  ctx.fillStyle = "#202724";
  ctx.fillRect(w * 0.31, h * 0.05, w * 0.38, h * 0.11);
  ctx.fillStyle = "#f2e7d0";
  ctx.font = `700 ${Math.round(h * 0.062)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("ACTIVE PROJECTS", w * 0.50, h * 0.108);

  const ids = (Array.isArray(contentIds) && contentIds.length)
    ? contentIds
    : ["case-gts", "case-scriptsmith", "case-voicescripter", "case-unbiased", "more-builds"];

  const cardSpots = [
    { x: 0.06, y: 0.22, w: 0.27, h: 0.32, tilt: -0.025, bg: "#f7f2e6", accent: "#2c5e48" },
    { x: 0.365, y: 0.21, w: 0.27, h: 0.32, tilt: 0.018, bg: "#f4efe2", accent: "#8c2c2c" },
    { x: 0.67, y: 0.23, w: 0.27, h: 0.32, tilt: -0.016, bg: "#f7f3e8", accent: "#2d4c73" },
    { x: 0.18, y: 0.59, w: 0.29, h: 0.32, tilt: 0.022, bg: "#f5f0e4", accent: "#9a6b2e" },
    { x: 0.53, y: 0.60, w: 0.29, h: 0.32, tilt: -0.020, bg: "#f3eee2", accent: "#3f5349" },
  ];

  // Subtle brass connector lines between pinned project cards
  ctx.strokeStyle = "rgba(182,56,52,0.42)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.20, h * 0.36);
  ctx.lineTo(w * 0.50, h * 0.35);
  ctx.lineTo(w * 0.80, h * 0.37);
  ctx.moveTo(w * 0.50, h * 0.35);
  ctx.lineTo(w * 0.32, h * 0.72);
  ctx.moveTo(w * 0.50, h * 0.35);
  ctx.lineTo(w * 0.67, h * 0.73);
  ctx.stroke();

  ids.slice(0, cardSpots.length).forEach((id, idx) => {
    const sp = cardSpots[idx];
    const cw = w * sp.w;
    const ch = h * sp.h;
    const cx = w * sp.x + cw * 0.5;
    const cy = h * sp.y + ch * 0.5;
    const title = PROJECT_LABELS[id] || String(id).replace(/^case-/, "").replace(/-/g, " ").toUpperCase();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sp.tilt);
    ctx.fillStyle = "rgba(24,18,12,0.22)";
    ctx.fillRect(-cw * 0.5 + 3, -ch * 0.5 + 4, cw, ch);
    ctx.fillStyle = sp.bg;
    ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
    ctx.fillStyle = sp.accent;
    ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch * 0.24);

    ctx.fillStyle = "#faf6ec";
    ctx.font = `700 ${Math.round(ch * 0.145)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, 0, -ch * 0.38);

    // Abstract schematic diagram lines inside card (zero private notes)
    ctx.fillStyle = "rgba(44,48,54,0.34)";
    for (let ln = 0; ln < 3; ln++) {
      ctx.fillRect(-cw * 0.38, -ch * 0.10 + ln * ch * 0.16, cw * (0.72 - ln * 0.14), ch * 0.06);
    }
    // Brass pushpin at top center
    ctx.fillStyle = "#d9a86c";
    ctx.beginPath();
    ctx.arc(0, -ch * 0.44, Math.max(3, ch * 0.055), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Warm study woven patterned rug (muted navy, sage, cream & rust geometric weave)
function makeStudyRugTex(lowTier) {
  const w = lowTier ? 256 : 512;
  const h = lowTier ? 192 : 384;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#2b3a3e";
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? "rgba(245,235,215,0.06)" : "rgba(12,16,18,0.08)";
    ctx.fillRect(0, y, w, 1);
  }
  ctx.strokeStyle = "#dfd4bc";
  ctx.lineWidth = Math.max(3, h * 0.036);
  ctx.strokeRect(w * 0.05, h * 0.05, w * 0.90, h * 0.90);
  ctx.strokeStyle = "#9d4e34";
  ctx.lineWidth = Math.max(2, h * 0.020);
  ctx.strokeRect(w * 0.10, h * 0.10, w * 0.80, h * 0.80);

  // Subtle geometric diamond lattice across center field
  ctx.strokeStyle = "rgba(223,212,188,0.22)";
  ctx.lineWidth = 2;
  const cols = 6;
  const rows = 4;
  const dx = (w * 0.72) / cols;
  const dy = (h * 0.72) / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const cx = w * 0.14 + (col + 0.5) * dx;
      const cy = h * 0.14 + (r + 0.5) * dy;
      ctx.beginPath();
      ctx.moveTo(cx, cy - dy * 0.42);
      ctx.lineTo(cx + dx * 0.42, cy);
      ctx.lineTo(cx, cy + dy * 0.42);
      ctx.lineTo(cx - dx * 0.42, cy);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Fine woven graphite Pellicle mesh texture for the Aeron-style ergonomic desk chair
function makeAeronMeshTex(lowTier) {
  const s = lowTier ? 64 : 128;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#222529";
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = "#3c4148";
  ctx.lineWidth = 1;
  for (let i = 0; i < s; i += 4) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

// Compound-curved backrest/seat contour for Aeron mesh chair & reading lounge chair
function makeCurvedContourGeo(w, h, thick, curveX, curveY, highTier) {
  const segX = highTier ? 14 : 7;
  const segY = highTier ? 10 : 5;
  const geo = new THREE.BoxGeometry(w, h, thick, segX, segY, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / Math.max(0.01, w * 0.5);
    const ny = y / Math.max(0.01, h * 0.5);
    const r2 = nx * nx + ny * ny;
    if (r2 > 1.12) {
      const pull = Math.sqrt(1.12 / r2);
      x *= 0.65 + 0.35 * pull;
      y *= 0.65 + 0.35 * pull;
    }
    pos.setXYZ(i, x, y, z - (1 - nx * nx) * curveX - (1 - ny * ny) * curveY);
  }
  geo.computeVertexNormals();
  return applyBoxUVs(geo, 1.4);
}

export function buildWorkspaceFurnishings({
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
}) {
  const lod = getLOD(highTier);

  const walnutMat = new THREE.MeshPhysicalMaterial({
    map: texLib.get("doorwood", 2, 2).map,
    normalMap: texLib.get("doorwood", 2, 2).normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: 0xb68d68,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: highTier ? 0.34 : 0.12,
  });
  const creamTrimMat = new THREE.MeshPhysicalMaterial({ color: 0xf4eee2, roughness: 0.38, metalness: 0.0 });
  const graphiteFrameMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.34, metalness: 0.64 });
  const silverAlumMat = new THREE.MeshStandardMaterial({ color: 0xcfd5dc, roughness: 0.22, metalness: 0.86 });
  const leatherMat = createLayeredLeather(texLib, 2, 2, highTier, 0x8f5331);
  const darkLeatherMat = createLayeredLeather(texLib, 2, 2, highTier, 0x262422);
  const sageVelvetMat = createLayeredFabric(texLib, "velvet", 3, 3, highTier, 0x455c50);
  const creamThrowMat = createLayeredFabric(texLib, "linen", 3, 3, highTier, 0xe8dec9);
  const jacketMat = createLayeredFabric(texLib, "linen", 4, 4, highTier, 0x2c3642);
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ea, roughness: 0.90 });
  const stickyYellowMat = new THREE.MeshStandardMaterial({ color: 0xf0d66a, roughness: 0.88 });
  const stickySageMat = new THREE.MeshStandardMaterial({ color: 0xa6cca8, roughness: 0.88 });
  const mugMat = new THREE.MeshPhysicalMaterial({ color: 0xeae4d6, roughness: 0.22, clearcoat: 0.6 });
  const filmGoldMat = new THREE.MeshStandardMaterial({ color: 0xd9a429, roughness: 0.34, metalness: 0.55 });

  const meshTex = makeAeronMeshTex(!highTier);
  const rugTex = makeStudyRugTex(!highTier);
  const pinTex = makePinboardTex(room && room.content, !highTier);
  const monTex0 = makeMonitorScreenTex(0, !highTier);
  const monTex1 = makeMonitorScreenTex(1, !highTier);
  ownedTextures.push(meshTex, rugTex, pinTex, monTex0, monTex1);

  const aeronMeshMat = new THREE.MeshStandardMaterial({
    map: meshTex,
    roughness: 0.72,
    metalness: 0.16,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const rugMat = new THREE.MeshStandardMaterial({
    map: rugTex,
    normalMap: texLib.get("linen", 8, 8).normalMap,
    normalScale: new THREE.Vector2(0.30, 0.30),
    roughness: 0.94,
  });

  // =========================================================================
  // 1) PATTERNED WOVEN STUDY AREA RUG
  // =========================================================================
  const rugMesh = new THREE.Mesh(new THREE.BoxGeometry(4.80, 0.012, 4.40), rugMat);
  rugMesh.position.set(-1.35, 0.006, 0.10);
  rugMesh.receiveShadow = true;
  group.add(rugMesh);

  // =========================================================================
  // 2) BIG WALNUT EXECUTIVE DESK (Lived-in on purpose: dual monitors, laptop,
  //    keyboard, mouse, cables, notebook, papers, sticky notes, mug,
  //    headphones, 35mm camera + film rolls, books, brass task lamp)
  // =========================================================================
  const dx = -2.10;
  const dz = -0.25;
  const dW = 1.08; // depth along X (front faces East +X toward door)
  const dL = 2.38; // length along Z
  const dH = 0.76;

  // Solid beveled walnut desktop + dual drawer pedestals + brass drawer pulls + dark leather desk mat
  batcher.addAt(makeBeveledBox(dW, 0.056, dL, 0.014, highTier), walnutMat, dx, dH, dz, 0, true, true);
  batcher.addAt(makeBeveledBox(0.58, 0.008, 1.08, 0.003, highTier), darkLeatherMat, dx + 0.16, dH + 0.030, dz, 0, false, true);
  [-0.92, 0.92].forEach((oz) => {
    batcher.addAt(makeBeveledBox(0.86, dH - 0.04, 0.44, 0.012, highTier), walnutMat, dx - 0.04, (dH - 0.04) * 0.5, dz + oz, 0, true, true);
    [0.20, 0.44, 0.62].forEach((py) => {
      batcher.addAt(makeBeveledBox(0.018, 0.016, 0.14, 0.004, highTier), brassMat, dx + 0.40, py, dz + oz, 0, false, false);
    });
  });
  addContactAO(group, texLib, dx, dz, 1.48, dL + 0.35, 0.40);
  addCollider(dx, dz, dW + 0.18, dL + 0.18);

  const topY = dH + 0.030;

  // Dual sleek widescreen monitors on articulated rear arms (angled slightly toward the chair)
  batcher.addAt(new THREE.CylinderGeometry(0.022, 0.026, 0.42, 10), graphiteFrameMat, dx - 0.44, topY + 0.21, dz - 0.12, 0, true, true);
  [
    { oz: -0.44, rotY: 0.16, tex: monTex0 },
    { oz:  0.22, rotY: -0.14, tex: monTex1 },
  ].forEach((mon) => {
    const mx = dx - 0.26;
    const my = topY + 0.36;
    const mz = dz + mon.oz;
    const mBody = makeBeveledBox(0.026, 0.38, 0.62, 0.006, highTier);
    batcher.addAt(mBody, graphiteFrameMat, mx, my, mz, mon.rotY, true, true);
    // Articulated arm strut back to clamp
    batcher.addAt(makeBeveledBox(0.18, 0.028, 0.028, 0.005, highTier), graphiteFrameMat, mx - 0.10, my - 0.04, mz, mon.rotY * 0.5, false, true);
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(0.59, 0.35),
      new THREE.MeshBasicMaterial({ map: mon.tex, toneMapped: false })
    );
    scr.position.set(mx + Math.cos(mon.rotY) * 0.016, my, mz - Math.sin(mon.rotY) * 0.016);
    scr.rotation.y = Math.PI / 2 + mon.rotY;
    scr.userData.noAO = true;
    group.add(scr);
  });

  // Open silver aluminum laptop on an angled riser stand (right side of desk)
  const lpX = dx - 0.05;
  const lpZ = dz + 0.80;
  const lpRot = -0.34;
  const lpM = (lx, ly, lz, rz = 0) => {
    const m = new THREE.Matrix4().makeTranslation(lpX, topY, lpZ).multiply(new THREE.Matrix4().makeRotationY(lpRot));
    m.multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (rz) m.multiply(new THREE.Matrix4().makeRotationZ(rz));
    return m;
  };
  batcher.add(makeBeveledBox(0.24, 0.012, 0.33, 0.004, highTier), silverAlumMat, lpM(0, 0.075, 0, -0.22), true, true);
  batcher.add(makeBeveledBox(0.010, 0.22, 0.33, 0.003, highTier), silverAlumMat, lpM(-0.14, 0.185, 0, 0.26), true, true);
  batcher.add(makeBeveledBox(0.18, 0.07, 0.24, 0.005, highTier), silverAlumMat, lpM(-0.02, 0.036, 0), false, true);

  // Mechanical keyboard & mouse on leather desk mat
  batcher.addAt(makeBeveledBox(0.14, 0.022, 0.38, 0.005, highTier), graphiteFrameMat, dx + 0.14, topY + 0.012, dz - 0.06, 0.05, true, true);
  batcher.addAt(makeBeveledBox(0.095, 0.026, 0.062, 0.012, highTier), graphiteFrameMat, dx + 0.16, topY + 0.014, dz + 0.28, -0.10, false, true);

  // Lived-in desk clutter (dropped selectively on low tier while keeping core items)
  // Open spiral notebook + loose angled sketch papers
  batcher.addAt(makeBeveledBox(0.24, 0.014, 0.32, 0.003, highTier), paperMat, dx + 0.20, topY + 0.008, dz - 0.62, 0.22, false, true);
  batcher.addAt(makeBeveledBox(0.22, 0.006, 0.28, 0.002, highTier), paperMat, dx + 0.04, topY + 0.004, dz - 0.86, -0.34, false, true);
  if (highTier) {
    batcher.addAt(makeBeveledBox(0.21, 0.004, 0.27, 0.002, highTier), paperMat, dx + 0.10, topY + 0.007, dz - 0.80, 0.12, false, true);
    // Sticky notes along monitor bottom bezel & desk edge
    batcher.addAt(new THREE.BoxGeometry(0.004, 0.065, 0.065), stickyYellowMat, dx - 0.22, topY + 0.20, dz - 0.62, 0.16, false, false);
    batcher.addAt(new THREE.BoxGeometry(0.004, 0.065, 0.065), stickySageMat, dx - 0.22, topY + 0.20, dz - 0.54, 0.16, false, false);
    batcher.addAt(new THREE.BoxGeometry(0.070, 0.003, 0.070), stickyYellowMat, dx + 0.34, topY + 0.003, dz + 0.44, 0.28, false, false);
    // Neat dark desk cable curving behind the monitors
    const cabPts = [
      new THREE.Vector3(dx - 0.28, topY + 0.02, dz + 0.20),
      new THREE.Vector3(dx - 0.42, topY + 0.015, dz + 0.36),
      new THREE.Vector3(dx - 0.54, topY - 0.04, dz + 0.42),
    ];
    batcher.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cabPts), 12, 0.006, 6, false), graphiteFrameMat, null, false, false);
  }

  // Ceramic coffee mug
  const mgX = dx + 0.26;
  const mgZ = dz + 0.56;
  batcher.addAt(new THREE.CylinderGeometry(0.042, 0.038, 0.098, highTier ? 16 : 8), mugMat, mgX, topY + 0.049, mgZ, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.036, 0.036, 0.006, 12), darkLeatherMat, mgX, topY + 0.088, mgZ, 0, false, false);

  // Over-ear studio headphones resting on the right desk corner
  const hpX = dx + 0.26;
  const hpZ = dz + 0.96;
  const hpBand = new THREE.TorusGeometry(0.085, 0.012, 8, highTier ? 18 : 10, Math.PI);
  hpBand.rotateX(Math.PI / 2);
  batcher.addAt(hpBand, graphiteFrameMat, hpX, topY + 0.038, hpZ, 0.45, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.042, 0.042, 0.032, 12), darkLeatherMat, hpX - 0.075, topY + 0.032, hpZ + 0.04, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.042, 0.042, 0.032, 12), darkLeatherMat, hpX + 0.075, topY + 0.032, hpZ - 0.04, 0, true, true);

  // Vintage 35mm camera + two 35mm film roll canisters on the front-left desk corner
  const fcX = dx + 0.24;
  const fcZ = dz - 0.96;
  batcher.addAt(makeBeveledBox(0.046, 0.072, 0.140, 0.005, highTier), graphiteFrameMat, fcX, topY + 0.036, fcZ, 0.35, true, true);
  batcher.addAt(makeBeveledBox(0.046, 0.018, 0.140, 0.004, highTier), silverAlumMat, fcX, topY + 0.076, fcZ, 0.35, false, true);
  const lensGeo = new THREE.CylinderGeometry(0.028, 0.030, 0.052, highTier ? 14 : 8);
  lensGeo.rotateZ(Math.PI / 2);
  batcher.addAt(lensGeo, graphiteFrameMat, fcX + 0.042, topY + 0.040, fcZ - 0.015, 0.35, true, true);
  // Two 35mm film canisters (gold-yellow & black) beside camera
  batcher.addAt(new THREE.CylinderGeometry(0.015, 0.015, 0.048, 10), filmGoldMat, fcX + 0.08, topY + 0.024, fcZ + 0.11, 0, false, true);
  if (highTier) {
    batcher.addAt(new THREE.CylinderGeometry(0.015, 0.015, 0.048, 10), graphiteFrameMat, fcX + 0.03, topY + 0.024, fcZ + 0.15, 0, false, true);
  }

  // Brass desk task lamp casting warm light across the desk
  const dlX = dx - 0.32;
  const dlZ = dz - 0.94;
  batcher.addAt(new THREE.CylinderGeometry(0.08, 0.09, 0.026, lod.lathe), brassMat, dlX, topY + 0.013, dlZ, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 10), brassMat, dlX, topY + 0.23, dlZ, 0, false, true);
  batcher.addAt(new THREE.ConeGeometry(0.11, 0.14, lod.lathe, 1, false), brassMat, dlX + 0.10, topY + 0.42, dlZ + 0.08, 0, true, true);
  const deskLampCone = createLampCone({ topRadius: 0.08, bottomRadius: 0.54, height: 0.48, color: 0xffd592, opacity: 0.14 });
  deskLampCone.position.set(dlX + 0.10, topY + 0.36, dlZ + 0.08);
  group.add(deskLampCone);
  lampCones.push(deskLampCone);
  const deskPt = new THREE.PointLight(0xffd28c, 1.15, 4.8, 1.6);
  deskPt.position.set(dlX + 0.12, topY + 0.32, dlZ + 0.10);
  group.add(deskPt);
  interiorLights.push(deskPt);

  // =========================================================================
  // 3) HERMAN MILLER AERON-STYLE ERGONOMIC MESH DESK CHAIR (+ DRAPED JACKET)
  // =========================================================================
  const chX = dx + 1.06;
  const chZ = dz + 0.12;
  const chRot = -Math.PI * 0.5 + 0.24; // facing West toward desk, angled slightly as if just stood up
  const chM = (lx, ly, lz, rx = 0, ry = 0) => {
    const m = new THREE.Matrix4().makeTranslation(chX, 0, chZ).multiply(new THREE.Matrix4().makeRotationY(chRot));
    m.multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    return m;
  };
  // 5-star graphite swivel base with pneumatic cylinder & caster wheels
  batcher.add(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 12), graphiteFrameMat, chM(0, 0.24, 0), true, true);
  batcher.add(makeBeveledBox(0.22, 0.09, 0.24, 0.014, highTier), graphiteFrameMat, chM(0, 0.42, 0), true, true);
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    batcher.add(makeBeveledBox(0.030, 0.024, 0.30, 0.005, highTier), graphiteFrameMat, chM(Math.sin(ang) * 0.15, 0.075, Math.cos(ang) * 0.15, 0.14, ang), true, true);
    batcher.add(new THREE.CylinderGeometry(0.024, 0.024, 0.024, 8), graphiteFrameMat, chM(Math.sin(ang) * 0.29, 0.024, Math.cos(ang) * 0.29), false, true);
  }
  // Curved contoured Pellicle mesh seat pan + outer graphite rim
  const seatPan = makeCurvedContourGeo(0.50, 0.46, 0.026, 0.028, 0.024, highTier);
  seatPan.rotateX(-Math.PI / 2);
  batcher.add(seatPan, aeronMeshMat, chM(0, 0.47, 0.02), true, true);
  // Iconic curved Aeron backrest frame + translucent mesh back + horizontal PostureFit lumbar support
  const backMesh = makeCurvedContourGeo(0.46, 0.56, 0.018, 0.055, 0.035, highTier);
  batcher.add(backMesh, aeronMeshMat, chM(0, 0.84, -0.22, -0.14), true, true);
  // Outer sculptural graphite frame arch & rear spine bar + lumbar pad
  batcher.add(makeBeveledBox(0.036, 0.56, 0.030, 0.008, highTier), graphiteFrameMat, chM(-0.23, 0.83, -0.21, -0.14), true, true);
  batcher.add(makeBeveledBox(0.036, 0.56, 0.030, 0.008, highTier), graphiteFrameMat, chM( 0.23, 0.83, -0.21, -0.14), true, true);
  batcher.add(makeBeveledBox(0.48, 0.038, 0.032, 0.008, highTier), graphiteFrameMat, chM(0, 1.11, -0.25, -0.14), true, true);
  batcher.add(makeBeveledBox(0.044, 0.42, 0.036, 0.008, highTier), graphiteFrameMat, chM(0, 0.64, -0.26, -0.22), true, true);
  batcher.add(makeBeveledBox(0.32, 0.075, 0.032, 0.010, highTier), graphiteFrameMat, chM(0, 0.72, -0.25, -0.14), false, true);
  // Sculpted height-adjustable armrests
  [-0.27, 0.27].forEach((ax) => {
    batcher.add(makeBeveledBox(0.028, 0.24, 0.034, 0.006, highTier), graphiteFrameMat, chM(ax, 0.56, -0.04), true, true);
    batcher.add(makeBeveledBox(0.085, 0.028, 0.26, 0.010, highTier), graphiteFrameMat, chM(ax, 0.68, 0.02), true, true);
  });
  // Casual dark-navy jacket draped naturally over the upper corner of the desk chair back
  batcher.add(makeSoftCushion(0.28, 0.42, 0.085, highTier), jacketMat, chM(0.10, 0.92, -0.29, -0.12), true, true);

  addContactAO(group, texLib, chX, chZ, 0.82, 0.82, 0.36);
  addCollider(chX, chZ, 0.74, 0.74);

  // =========================================================================
  // 4) PROJECT PINBOARD (North wall shifted West to pbX = -2.35 so BOTH desk
  //    and the entire pinboard + "My projects" fit cleanly inside the opening
  //    view at 1280x800 and 375x812!)
  // =========================================================================
  const pbX = -2.35;
  const pbY = 1.66;
  const pbZ = -d * 0.5 + 0.04;
  const pbW = 2.16;
  const pbH = 1.22;
  batcher.addAt(makeBeveledBox(pbW + 0.10, pbH + 0.10, 0.052, 0.012, highTier), walnutMat, pbX, pbY, pbZ, 0, true, true);
  const pinBoardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(pbW, pbH),
    new THREE.MeshStandardMaterial({ map: pinTex, roughness: 0.88 })
  );
  pinBoardMesh.position.set(pbX, pbY, pbZ + 0.030);
  pinBoardMesh.receiveShadow = true;
  pinBoardMesh.userData.openPanelRoom = "office";
  group.add(pinBoardMesh);
  if (panelHitMeshes) panelHitMeshes.push(pinBoardMesh);

  // Perspective-accurate 3D brass outline rim parented to the project pinboard
  const pinRim = createObjectOutlineRim(pbW + 0.10, pbH + 0.10, { zOffset: 0, highTier });
  pinRim.group.position.set(pbX, pbY, pbZ + 0.036);
  group.add(pinRim.group);
  if (accentRims) {
    accentRims.push({ rim: pinRim, hoverTarget: 0, glow: 0 });
  }

  // Easy-to-spot "My projects" plaque cleanly below the project pinboard
  anchors.plaque = {
    roomId: "office",
    name: "Workspace",
    label: "My projects",
    worldPos: new THREE.Vector3(pbX, pbY - pbH * 0.5 - 0.27, -d * 0.5 + 0.014),
    plate: { width: 1.16 },
  };

  // =========================================================================
  // 5) OVERFULL TALL WALNUT BOOKSHELF (South wall, packed with books & boxes)
  // =========================================================================
  const bsX = -1.65;
  const bsZ = d * 0.5 - 0.24;
  const bsW = 2.16;
  const bsH = 2.28;
  const bsD = 0.40;
  batcher.addAt(makeBeveledBox(bsW, bsH, 0.032, 0.008, highTier), walnutMat, bsX, bsH * 0.5, bsZ + bsD * 0.5 - 0.016, 0, false, true);
  batcher.addAt(makeBeveledBox(0.045, bsH, bsD, 0.008, highTier), walnutMat, bsX - bsW * 0.5 + 0.022, bsH * 0.5, bsZ, 0, true, true);
  batcher.addAt(makeBeveledBox(0.045, bsH, bsD, 0.008, highTier), walnutMat, bsX + bsW * 0.5 - 0.022, bsH * 0.5, bsZ, 0, true, true);
  batcher.addAt(makeBeveledBox(bsW + 0.08, 0.06, bsD + 0.04, 0.010, highTier), walnutMat, bsX, bsH + 0.02, bsZ, 0, true, true);
  batcher.addAt(makeBeveledBox(bsW + 0.04, 0.10, bsD + 0.02, 0.008, highTier), walnutMat, bsX, 0.05, bsZ, 0, true, true);

  const bookMats = [0x7e2524, 0x264435, 0x22324a, 0x9e6f3b, 0xd6cab0, 0x4b352c, 0x3b4856].map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72 })
  );
  [0.44, 0.86, 1.28, 1.70, 2.08].forEach((sy, sIdx) => {
    batcher.addAt(makeBeveledBox(bsW - 0.06, 0.032, bsD - 0.02, 0.005, highTier), walnutMat, bsX, sy, bsZ, 0, true, true);
    const count = highTier ? 16 : 7;
    let cx = bsX - bsW * 0.5 + 0.10;
    for (let b = 0; b < count; b++) {
      const bw = highTier ? (0.040 + ((b * 5 + sIdx * 3) % 4) * 0.015) : 0.16;
      const bh = 0.22 + ((b * 7 + sIdx * 2) % 5) * 0.028;
      const bd = 0.24 + ((b + sIdx) % 3) * 0.02;
      if (cx + bw * 0.5 > bsX + bsW * 0.5 - 0.10) break;
      const tilt = (b === count - 2 && sIdx % 2 === 0) ? 0.24 : 0; // occasional leaning book for overfull lived-in look
      batcher.addAt(makeBeveledBox(bw, bh, bd, 0.004, highTier), bookMats[(b + sIdx * 3) % bookMats.length], cx + bw * 0.5, sy + 0.016 + bh * 0.5, bsZ - 0.02, tilt, false, true);
      cx += bw + (highTier ? 0.006 : 0.022);
    }
  });
  addContactAO(group, texLib, bsX, bsZ - 0.06, bsW + 0.30, 0.68, 0.38);
  addCollider(bsX, bsZ - 0.04, bsW + 0.16, 0.54);

  // =========================================================================
  // 6) READING LOUNGE CHAIR WITH DRAPED THROW + WARM FLOOR LAMP (SE corner)
  // =========================================================================
  const lcX = 1.55;
  const lcZ = 2.25;
  const lcRot = -2.35; // facing NW toward desk & window (clear of East door path!)
  const lcM = (lx, ly, lz, rx = 0, ry = 0) => {
    const m = new THREE.Matrix4().makeTranslation(lcX, 0, lcZ).multiply(new THREE.Matrix4().makeRotationY(lcRot));
    m.multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    return m;
  };
  // Curved moulded walnut shell lounge chair + tufted cognac leather cushions + 4 turned walnut legs
  const lSeat = makeCurvedContourGeo(0.76, 0.58, 0.024, 0.09, 0.05, highTier);
  lSeat.rotateX(-Math.PI / 2);
  batcher.add(lSeat, walnutMat, lcM(0, 0.32, 0.04, -0.20), true, true);
  const lBack = makeCurvedContourGeo(0.76, 0.56, 0.024, 0.12, 0.06, highTier);
  batcher.add(lBack, walnutMat, lcM(0, 0.66, -0.26, -0.32), true, true);
  batcher.add(makeSoftCushion(0.68, 0.14, 0.52, highTier, { tufted: true, tuftsX: 2, tuftsZ: 2 }), leatherMat, lcM(0, 0.40, 0.05, -0.20), true, true);
  batcher.add(makeSoftCushion(0.68, 0.48, 0.14, highTier, { tufted: true, tuftsX: 2, tuftsZ: 2 }), leatherMat, lcM(0, 0.68, -0.17, -0.32), true, true);
  [[-0.30, -0.22], [0.30, -0.22], [-0.30, 0.24], [0.30, 0.24]].forEach(([lx, lz]) => {
    batcher.add(makeTurnedLeg(0.32, 0.022, "tapered", highTier), walnutMat, lcM(lx, 0, lz), true, true);
  });
  // Soft woven cream throw draped casually across one side of the lounge chair
  const thGeo = makeSoftCushion(0.28, 0.44, 0.06, highTier, { tufted: false });
  batcher.add(thGeo, creamThrowMat, lcM(-0.26, 0.54, 0.04, 0.18), true, true);
  addContactAO(group, texLib, lcX, lcZ, 1.15, 1.15, 0.38);
  addCollider(lcX, lcZ, 1.00, 1.00);

  // Warm brass floor lamp beside the lounge chair
  const flX = 2.45;
  const flZ = 2.85;
  batcher.addAt(new THREE.CylinderGeometry(0.16, 0.18, 0.036, highTier ? 18 : 10), brassMat, flX, 0.018, flZ, 0, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.014, 0.018, 1.54, 10), brassMat, flX, 0.78, flZ, 0, true, true);
  const flShadeMat = createSSSMaterial("lampshade", highTier, texLib.get("linen", 2, 2));
  sssShades.push(flShadeMat);
  const flShade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.23, 0.26, lod.lathe, 1, true), flShadeMat);
  flShade.position.set(flX, 1.62, flZ);
  group.add(flShade);
  const flCone = createLampCone({ topRadius: 0.15, bottomRadius: 0.84, height: 1.52, color: 0xffd28c, opacity: 0.15 });
  flCone.position.set(flX, 1.54, flZ);
  group.add(flCone);
  lampCones.push(flCone);
  const flPt = new THREE.PointLight(0xffcf88, 1.35, 6.4, 1.55);
  flPt.position.set(flX, 1.50, flZ);
  group.add(flPt);
  interiorLights.push(flPt);

  // =========================================================================
  // 7) FLOOR-LENGTH DRAPED CURTAINS ON WEST WINDOW + CREAM WAINSCOT CHAIR-RAIL
  // =========================================================================
  const curW = 0.76;
  const curH = h - 0.38;
  const curY = curH * 0.5 + 0.04;
  const wRod = new THREE.CylinderGeometry(0.018, 0.018, 6.2, 10);
  wRod.rotateX(Math.PI / 2);
  batcher.addAt(wRod, brassMat, -w * 0.5 + 0.16, h - 0.34, 0, 0, false, false);
  [-2.75, 2.75].forEach((cz, idx) => {
    const cur = new THREE.Mesh(makeDrapedCurtain(curW, curH, highTier, idx === 0 ? -1 : 1), sageVelvetMat);
    cur.rotation.y = Math.PI / 2;
    cur.position.set(-w * 0.5 + 0.18, curY, cz);
    cur.userData.noAO = true;
    group.add(cur);
  });

  // Subtle cream chair-rail below window sill (0.68 m)
  const railY = 0.68;
  batcher.addAt(makeBeveledBox(w, 0.046, 0.042, 0.008, highTier), creamTrimMat, 0, railY, -d * 0.5 + 0.021, 0, false, true);
  batcher.addAt(makeBeveledBox(w, 0.046, 0.042, 0.008, highTier), creamTrimMat, 0, railY,  d * 0.5 - 0.021, 0, false, true);
  batcher.addAt(makeBeveledBox(0.042, 0.046, d, 0.008, highTier), creamTrimMat, -w * 0.5 + 0.021, railY, 0, 0, false, true);
}
