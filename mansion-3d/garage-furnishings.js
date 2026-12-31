/* ==========================================================================
   Working Garage Furnishings ("garage")
   - 55" wall-mounted TV playing assets/garage/bmw-build-2.mp4 (VideoTexture,
     poster fallback, muted/playsInline/loop, paused on tab hide / panel / 2D,
     poster-only under prefers-reduced-motion) replacing the old poster print.
   - Tall crimson roller cabinet toolbox with caster wheels & one open drawer,
     socket set & long ratchet on top, red-and-black work gloves.
   - Steel-and-butcher-block workbench with articulated work lamp, rubber
     mallet, pegboard & tool shelf with hand tools.
   - Swapped-out BMW parts: old front bumper in body colour leaning on the
     wall, two worn brake discs, cast-aluminum control arm, helical coil-over
     strut, black ribbed undertray panel, open cardboard box with bubble wrap.
   - Floor jack, pair of jack stands, padded mechanic's creeper.
   - Zero brand names or logos. Low tier drops small props first.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import {
  getLOD,
  makeBeveledBox,
  makeTurnedLeg,
  createObjectOutlineRim,
} from "./geometry.js";
import { createLampCone } from "./effects.js";
import { BMW_BODY_COLOR } from "./car-loader.js";

const VIDEO_SRC = "assets/garage/bmw-build-2.mp4";
const POSTER_SRC = "assets/garage/bmw-build-poster.webp";

function makePegboardTex(lowTier) {
  const s = lowTier ? 128 : 256;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#2b2f35";
  ctx.fillRect(0, 0, s, s);
  const step = s / 16;
  ctx.fillStyle = "#111317";
  for (let y = step * 0.5; y < s; y += step) {
    for (let x = step * 0.5; x < s; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, step * 0.17, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.needsUpdate = true;
  return tex;
}

function makeCardboardTex(lowTier) {
  const s = lowTier ? 64 : 128;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#b0895c";
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? "rgba(74,48,22,0.12)" : "rgba(235,205,165,0.08)";
    ctx.fillRect(0, y, s, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeBrakeRotorTex(lowTier) {
  const s = lowTier ? 128 : 256;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  const cx = s * 0.5;
  ctx.fillStyle = "#7a7f86";
  ctx.fillRect(0, 0, s, s);

  // Concentric pad wear grooves on swept steel ring
  for (let r = s * 0.24; r < s * 0.49; r += 2.2) {
    const v = 112 + Math.round(Math.sin(r * 1.4) * 20);
    ctx.strokeStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cx, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Subtle rust-patina outer lip & center hub hat
  ctx.strokeStyle = "rgba(116,66,34,0.65)";
  ctx.lineWidth = s * 0.03;
  ctx.beginPath();
  ctx.arc(cx, cx, s * 0.48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#5c4333";
  ctx.beginPath();
  ctx.arc(cx, cx, s * 0.23, 0, Math.PI * 2);
  ctx.fill();

  // 5 BMW lug bolt holes + center bore
  ctx.fillStyle = "#1d1e20";
  ctx.beginPath();
  ctx.arc(cx, cx, s * 0.075, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * s * 0.145, cx + Math.sin(ang) * s * 0.145, s * 0.022, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Sculpted curved OEM-style front bumper shell (leaning against the garage wall in body colour)
function makeOldFrontBumperGeo(highTier) {
  const segU = highTier ? 28 : 14;
  const segV = highTier ? 8 : 4;
  const width = 1.78;
  const height = 0.50;
  const geo = new THREE.PlaneGeometry(width, height, segU, segV);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5);   // -1..1
    const ny = y / (height * 0.5);  // -1..1
    // Wrap corners smoothly backward like a real front bumper cover
    const wrapZ = -Math.pow(Math.abs(nx), 2.35) * 0.38;
    // Lower air-dam recess + rounded upper nose crown
    const bellyZ = (1 - ny * ny) * 0.075 - (ny < -0.15 && Math.abs(nx) < 0.55 ? 0.045 : 0);
    pos.setZ(i, wrapZ + bellyZ);
  }
  geo.computeVertexNormals();
  return geo;
}

// Helical coil spring via TubeGeometry along a 3D helix curve
function makeCoilSpringGeo(radius, height, turns, tubeR, highTier) {
  const pts = [];
  const steps = highTier ? turns * 14 : turns * 7;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, (t - 0.5) * height, Math.sin(ang) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, tubeR, highTier ? 8 : 5, false);
}

export function buildGarageFurnishings({
  group,
  batcher,
  texLib,
  highTier,
  reducedMotion,
  carEnvMap,
  ownedTextures,
  interiorLights,
  lampCones,
  anchors,
  accentRims,
  addCollider,
  addContactAO,
  isAlive,
}) {
  const lod = getLOD(highTier);
  const interactiveMeshes = [];

  // Shared workshop materials (zero brand names/logos)
  const crimsonCabMat = new THREE.MeshPhysicalMaterial({
    color: 0xa41c1c,
    roughness: 0.24,
    metalness: 0.45,
    clearcoat: highTier ? 0.85 : 0.35,
    clearcoatRoughness: 0.14,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x25282e,
    roughness: 0.48,
    metalness: 0.72,
  });
  const chromeToolMat = new THREE.MeshStandardMaterial({
    color: 0xcfd6de,
    roughness: 0.18,
    metalness: 0.92,
    envMap: carEnvMap || null,
    envMapIntensity: 0.85,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    roughness: 0.90,
    metalness: 0.04,
  });
  const butcherBlockMat = new THREE.MeshStandardMaterial({
    map: texLib.get("oak", 2, 1).map,
    normalMap: texLib.get("oak", 2, 1).normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: 0xd8b282,
    roughness: 0.54,
    metalness: 0.02,
  });
  const bodyBumperMat = new THREE.MeshPhysicalMaterial({
    color: BMW_BODY_COLOR,
    metalness: 0.52,
    roughness: 0.34, // slightly worn compared to freshly fitted bumper
    clearcoat: highTier ? 0.55 : 0.25,
    clearcoatRoughness: 0.18,
    envMap: carEnvMap || null,
    envMapIntensity: 0.42,
    side: THREE.DoubleSide,
  });
  const castAlumMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    roughness: 0.52,
    metalness: 0.74,
  });
  const coilRedMat = new THREE.MeshStandardMaterial({
    color: 0xb62323,
    roughness: 0.36,
    metalness: 0.28,
  });
  const gloveRedMat = new THREE.MeshStandardMaterial({
    color: 0xb52424,
    roughness: 0.84,
  });

  const pegTex = makePegboardTex(!highTier);
  const boxTex = makeCardboardTex(!highTier);
  const rotorTex = makeBrakeRotorTex(!highTier);
  ownedTextures.push(pegTex, boxTex, rotorTex);

  const pegMat = new THREE.MeshStandardMaterial({ map: pegTex, roughness: 0.82, metalness: 0.20 });
  const cardboardMat = new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.92, side: THREE.DoubleSide });
  const rotorMat = new THREE.MeshStandardMaterial({ map: rotorTex, roughness: 0.42, metalness: 0.78 });
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef4f8,
    roughness: 0.18,
    metalness: 0.02,
    transparent: true,
    opacity: 0.52,
  });

  // =========================================================================
  // 1) 110-INCH WALL-MOUNTED TV (East wall, clearly above "BMW build" pill;
  //    whole TV visible on 375x812 phone; "BMW build" cleanly BELOW screen)
  // =========================================================================
  const tvX = 5.31;
  const tvY = 2.12;
  const tvZ = -1.10;
  const tvW = 2.50; // ~110-inch 16:9 display, big enough to watch from the doorway
  const tvH = 1.41;

  // Articulated wall bracket & slim matte-black TV housing (facing West -X toward viewer & BMW)
  batcher.addAt(makeBeveledBox(0.08, 0.34, 0.56, 0.010, highTier), darkSteelMat, tvX + 0.04, tvY, tvZ, 0, false, true);
  batcher.addAt(makeBeveledBox(0.056, tvH + 0.060, tvW + 0.060, 0.012, highTier), darkSteelMat, tvX - 0.01, tvY, tvZ, 0, true, true);

  const tvScreenMat = new THREE.MeshBasicMaterial({
    color: 0x16181c,
    toneMapped: false,
  });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(tvW, tvH), tvScreenMat);
  tvScreen.rotation.y = -Math.PI / 2; // face -X into the garage
  tvScreen.position.set(tvX - 0.042, tvY, tvZ);
  tvScreen.userData.noAO = true;
  tvScreen.userData.openPanelRoom = "garage";
  group.add(tvScreen);
  interactiveMeshes.push(tvScreen);

  // Perspective-accurate 3D brass outline rim parented directly to the TV bezel
  const tvRim = createObjectOutlineRim(tvW + 0.060, tvH + 0.060, { zOffset: 0, highTier });
  tvRim.group.rotation.y = -Math.PI / 2;
  tvRim.group.position.set(tvX - 0.046, tvY, tvZ);
  group.add(tvRim.group);
  if (accentRims) {
    accentRims.push({ rim: tvRim, hoverTarget: 0, glow: 0 });
  }

  // Subtle ambient screen glow light onto the workbench below
  const tvGlow = new THREE.PointLight(0xdce8f8, 0.6, 5.2, 1.8);
  tvGlow.position.set(tvX - 0.38, tvY - 0.08, tvZ);
  group.add(tvGlow);
  interiorLights.push(tvGlow);

  // Brass "BMW build" plate on the wall just under the TV
  anchors.plaque = {
    roomId: "garage",
    name: "Garage",
    label: "BMW build",
    worldPos: new THREE.Vector3(5.386, tvY - tvH * 0.5 - 0.20, tvZ),
    plate: { width: 1.10, rotY: -Math.PI / 2 },
  };

  // Video & poster lifecycle (loaded strictly when entering Garage; released on leave / 2D / dispose)
  let videoEl = null;
  let videoTex = null;
  let posterTex = null;
  let mediaPaused = false;

  const texLoader = new THREE.TextureLoader();
  texLoader.load(POSTER_SRC, (tex) => {
    if (!isAlive()) {
      tex.dispose();
      return;
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    posterTex = tex;
    ownedTextures.push(tex);
    if (!videoTex) {
      tvScreenMat.map = tex;
      tvScreenMat.color.setHex(0xffffff);
      tvScreenMat.needsUpdate = true;
    }
  });

  if (!reducedMotion) {
    videoEl = document.createElement("video");
    videoEl.poster = POSTER_SRC;
    videoEl.muted = true;
    videoEl.loop = true;
    videoEl.playsInline = true;
    videoEl.setAttribute("muted", "");
    videoEl.setAttribute("playsinline", "");
    videoEl.preload = "auto";

    const onVideoReady = () => {
      if (!isAlive() || !videoEl || videoTex) return;
      videoTex = new THREE.VideoTexture(videoEl);
      videoTex.colorSpace = THREE.SRGBColorSpace;
      videoTex.minFilter = THREE.LinearFilter;
      videoTex.magFilter = THREE.LinearFilter;
      tvScreenMat.map = videoTex;
      tvScreenMat.color.setHex(0xffffff);
      tvScreenMat.needsUpdate = true;
    };
    videoEl.addEventListener("loadeddata", onVideoReady, { once: true });
    videoEl.addEventListener("playing", onVideoReady, { once: true });
    const ready = window.portfolioVideo ? window.portfolioVideo(VIDEO_SRC) : Promise.resolve(VIDEO_SRC);
    ready.then((src) => {
      if (!isAlive() || !videoEl) return;
      videoEl.src = src;
      if (!mediaPaused) videoEl.play().catch(() => {});
    });
  }

  function pauseMedia() {
    mediaPaused = true;
    if (videoEl) {
      try { videoEl.pause(); } catch (e) {}
    }
  }

  function resumeMedia() {
    mediaPaused = false;
    if (videoEl && videoEl.src && !reducedMotion && isAlive()) {
      videoEl.play().catch(() => {});
    }
  }

  function disposeMedia() {
    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.removeAttribute("src");
        videoEl.load();
      } catch (e) {}
      videoEl = null;
    }
    if (videoTex) {
      videoTex.dispose();
      videoTex = null;
    }
  }

  // =========================================================================
  // 2) WORKBENCH + ARTICULATED WORK LAMP + RUBBER MALLET (East wall under TV)
  // =========================================================================
  const wbX = 5.02;
  const wbZ = -1.15;
  const wbD = 0.62;
  const wbL = 2.05;
  const wbH = 0.84;

  // Heavy beveled butcher-block worktop & chamfered steel frame legs + lower shelf
  batcher.addAt(makeBeveledBox(wbD, 0.058, wbL, 0.016, highTier), butcherBlockMat, wbX, wbH, wbZ, 0, true, true);
  batcher.addAt(makeBeveledBox(wbD - 0.08, 0.036, wbL - 0.10, 0.008, highTier), darkSteelMat, wbX, 0.22, wbZ, 0, false, true);
  [[-0.26, -0.96], [0.26, -0.96], [-0.26, 0.96], [0.26, 0.96]].forEach(([ox, oz]) => {
    batcher.addAt(makeBeveledBox(0.056, wbH - 0.02, 0.056, 0.010, highTier), darkSteelMat, wbX + ox, (wbH - 0.02) * 0.5, wbZ + oz, 0, true, true);
  });
  addContactAO(group, texLib, wbX, wbZ, 0.92, wbL + 0.35, 0.42);
  addCollider(wbX, wbZ, wbD + 0.14, wbL + 0.14);

  // Articulated clamp-on workbench lamp (warm glowing task cone onto bench & tools)
  const lampX = wbX + 0.12;
  const lampZ = wbZ - 0.86;
  batcher.addAt(new THREE.CylinderGeometry(0.065, 0.075, 0.04, lod.lathe), darkSteelMat, lampX, wbH + 0.045, lampZ, 0, false, true);
  batcher.addAt(makeBeveledBox(0.022, 0.42, 0.022, 0.005, highTier), darkSteelMat, lampX - 0.06, wbH + 0.25, lampZ + 0.05, 0.2, false, true);
  batcher.addAt(makeBeveledBox(0.28, 0.020, 0.020, 0.004, highTier), darkSteelMat, lampX - 0.16, wbH + 0.45, lampZ + 0.10, -0.35, false, true);
  batcher.addAt(new THREE.ConeGeometry(0.11, 0.15, lod.lathe, 1, false), darkSteelMat, lampX - 0.26, wbH + 0.42, lampZ + 0.14, 0, false, true);
  const taskBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe9be })
  );
  taskBulb.position.set(lampX - 0.26, wbH + 0.35, lampZ + 0.14);
  group.add(taskBulb);
  const taskCone = createLampCone({ topRadius: 0.09, bottomRadius: 0.56, height: 0.55, color: 0xffd796, opacity: 0.15 });
  taskCone.position.set(lampX - 0.26, wbH + 0.35, lampZ + 0.14);
  group.add(taskCone);
  lampCones.push(taskCone);
  const benchLight = new THREE.PointLight(0xffd796, 1.05, 4.5, 1.6);
  benchLight.position.set(lampX - 0.28, wbH + 0.30, lampZ + 0.15);
  group.add(benchLight);
  interiorLights.push(benchLight);

  // Rubber mallet resting on the workbench (dropped on low tier as small prop)
  if (highTier) {
    const mX = wbX - 0.06;
    const mZ = wbZ + 0.42;
    const malletHead = new THREE.CylinderGeometry(0.036, 0.036, 0.115, 14);
    malletHead.rotateZ(Math.PI / 2);
    batcher.addAt(malletHead, rubberMat, mX, wbH + 0.062, mZ, 0.35, true, true);
    const malletHandle = makeTurnedLeg(0.29, 0.015, "tapered", highTier);
    malletHandle.rotateX(Math.PI / 2);
    batcher.addAt(malletHandle, butcherBlockMat, mX, wbH + 0.044, mZ + 0.04, 0.35, false, true);
  }

  // =========================================================================
  // 3) TALL RED ROLLER CABINET TOOLBOX (one drawer slightly open, socket set,
  //    long ratchet & red-and-black work gloves on top — East wall)
  // =========================================================================
  const tbX = 5.04;
  const tbZ = 0.65;
  const tbD = 0.54;
  const tbW = 1.02;
  const tbBodyH = 0.98;
  const tbBaseY = 0.12; // caster wheel clearance

  // 4 heavy caster wheels
  [[-0.20, -0.42], [0.20, -0.42], [-0.20, 0.42], [0.20, 0.42]].forEach(([ox, oz]) => {
    const wheel = new THREE.CylinderGeometry(0.055, 0.055, 0.036, 12);
    wheel.rotateX(Math.PI / 2);
    batcher.addAt(wheel, rubberMat, tbX + ox, 0.056, tbZ + oz, 0, true, true);
  });

  // Main glossy red roller cabinet body (crisp chamfered bevels) + top rubber work mat + side chrome push handle
  batcher.addAt(makeBeveledBox(tbD, tbBodyH, tbW, 0.020, highTier), crimsonCabMat, tbX, tbBaseY + tbBodyH * 0.5, tbZ, 0, true, true);
  batcher.addAt(makeBeveledBox(tbD - 0.03, 0.020, tbW - 0.03, 0.006, highTier), rubberMat, tbX, tbBaseY + tbBodyH + 0.010, tbZ, 0, false, true);
  const pushBar = new THREE.CylinderGeometry(0.014, 0.014, tbD * 0.72, 10);
  pushBar.rotateZ(Math.PI / 2);
  batcher.addAt(pushBar, chromeToolMat, tbX, tbBaseY + tbBodyH - 0.12, tbZ + tbW * 0.5 + 0.055, 0, false, false);

  // 6 graduated drawers on West face (-X); drawer #3 pulled open 0.22 m revealing sockets inside!
  const drawerHeights = [0.09, 0.10, 0.11, 0.13, 0.17, 0.24];
  let curY = tbBaseY + tbBodyH - 0.04;
  drawerHeights.forEach((dh, idx) => {
    curY -= dh * 0.5;
    const isOpen = idx === 2;
    const pullOut = isOpen ? 0.22 : 0.0;
    const frontX = tbX - tbD * 0.5 - 0.010 - pullOut;

    if (isOpen) {
      // Open drawer box + dark liner + chrome sockets inside
      batcher.addAt(makeBeveledBox(0.26, dh - 0.018, tbW - 0.10, 0.004, highTier), darkSteelMat, tbX - tbD * 0.5 - pullOut * 0.5, curY, tbZ, 0, true, true);
      if (highTier) {
        for (let s = 0; s < 8; s++) {
          const sz = tbZ - 0.32 + s * 0.088;
          const sr = 0.012 + (s % 4) * 0.003;
          batcher.addAt(new THREE.CylinderGeometry(sr, sr, 0.042, 10), chromeToolMat, frontX + 0.09, curY - 0.01, sz, 0, false, false);
        }
      }
    }
    // Drawer front panel + full-width brushed aluminum pull strip
    batcher.addAt(makeBeveledBox(0.022, dh - 0.014, tbW - 0.08, 0.005, highTier), crimsonCabMat, frontX, curY, tbZ, 0, true, true);
    batcher.addAt(makeBeveledBox(0.018, 0.022, tbW - 0.14, 0.004, highTier), chromeToolMat, frontX - 0.014, curY + dh * 0.26, tbZ, 0, false, false);
    curY -= dh * 0.5 + 0.016;
  });

  // Top of toolbox: open socket set tray + long chrome ratchet wrench + red-and-black work gloves
  const tbTopY = tbBaseY + tbBodyH + 0.020;
  // Socket set case (molded dark tray + neat chrome socket rows)
  batcher.addAt(makeBeveledBox(0.28, 0.036, 0.38, 0.006, highTier), darkSteelMat, tbX + 0.04, tbTopY + 0.018, tbZ - 0.22, 0.08, true, true);
  if (highTier) {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        const sr = 0.010 + c * 0.0022;
        batcher.addAt(
          new THREE.CylinderGeometry(sr, sr, 0.034, 10),
          chromeToolMat,
          tbX - 0.02 + r * 0.10,
          tbTopY + 0.038,
          tbZ - 0.35 + c * 0.052,
          0,
          false,
          false
        );
      }
    }
  }
  // Long chrome ratchet wrench resting diagonally across the rubber mat
  const rX = tbX - 0.12;
  const rZ = tbZ + 0.14;
  batcher.addAt(makeBeveledBox(0.018, 0.014, 0.34, 0.005, highTier), chromeToolMat, rX, tbTopY + 0.012, rZ, -0.32, true, true);
  batcher.addAt(new THREE.CylinderGeometry(0.022, 0.022, 0.022, 12), chromeToolMat, rX + 0.055, tbTopY + 0.014, rZ - 0.15, 0, false, false);
  batcher.addAt(makeBeveledBox(0.024, 0.018, 0.11, 0.006, highTier), crimsonCabMat, rX - 0.048, tbTopY + 0.012, rZ + 0.13, -0.32, false, false);

  // Pair of red-and-black work gloves resting beside the ratchet (dropped on low tier)
  if (highTier) {
    [-1, 1].forEach((s) => {
      const gx = tbX + 0.06 + s * 0.04;
      const gz = tbZ + 0.30 + s * 0.07;
      batcher.addAt(makeBeveledBox(0.11, 0.024, 0.14, 0.010, highTier), gloveRedMat, gx, tbTopY + 0.014, gz, s * 0.25, false, true);
      batcher.addAt(makeBeveledBox(0.10, 0.014, 0.09, 0.006, highTier), rubberMat, gx - 0.05, tbTopY + 0.010, gz - 0.04, s * 0.25, false, true);
    });
  }

  addContactAO(group, texLib, tbX - 0.05, tbZ, 0.85, 1.30, 0.44);
  addCollider(tbX - 0.06, tbZ, tbD + 0.22, tbW + 0.16);

  // =========================================================================
  // 4) LARGER PEGBOARD & TOOL SHELF + 4-TIER PARTS SHELVING + SPARE WHEELS + COILED HOSE
  // =========================================================================
  const pbX = 5.34;
  const pbZ = 2.38;
  const pbY = 1.66;
  const pbW = 2.18;
  const pbH = 1.06;
  batcher.addAt(makeBeveledBox(0.032, pbH + 0.05, pbW + 0.05, 0.006, highTier), darkSteelMat, pbX, pbY, pbZ, 0, true, true);
  const pegFace = new THREE.Mesh(new THREE.PlaneGeometry(pbW, pbH), pegMat);
  pegFace.rotation.y = -Math.PI / 2;
  pegFace.position.set(pbX - 0.019, pbY, pbZ);
  pegFace.receiveShadow = true;
  group.add(pegFace);

  // Overhead steel tool shelf above pegboard with unlabelled shop cans & parts bins
  batcher.addAt(makeBeveledBox(0.30, 0.030, pbW + 0.04, 0.006, highTier), darkSteelMat, pbX - 0.13, pbY + pbH * 0.5 + 0.16, pbZ, 0, true, true);
  // Second mid-wall tool rack bar below pegboard
  batcher.addAt(makeBeveledBox(0.24, 0.026, pbW - 0.10, 0.005, highTier), darkSteelMat, pbX - 0.11, pbY - pbH * 0.5 - 0.14, pbZ, 0, false, true);

  if (highTier) {
    // Full graduated combination wrench set
    for (let i = 0; i < 8; i++) {
      const wz = pbZ - 0.92 + i * 0.075;
      const wLen = 0.15 + i * 0.030;
      batcher.addAt(makeBeveledBox(0.012, wLen, 0.018, 0.004, highTier), chromeToolMat, pbX - 0.035, pbY + 0.34 - wLen * 0.5, wz, 0, false, false);
    }
    // Screwdrivers & nut drivers row
    for (let i = 0; i < 6; i++) {
      const sz = pbZ - 0.16 + i * 0.078;
      batcher.addAt(new THREE.CylinderGeometry(0.014, 0.013, 0.10, 8), i % 2 ? crimsonCabMat : darkSteelMat, pbX - 0.036, pbY + 0.30, sz, 0, false, false);
      batcher.addAt(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 6), chromeToolMat, pbX - 0.036, pbY + 0.17, sz, 0, false, false);
    }
    // Pliers, hacksaw & long breaker bar hung on lower half of pegboard
    batcher.addAt(makeBeveledBox(0.014, 0.022, 0.44, 0.004, highTier), chromeToolMat, pbX - 0.036, pbY - 0.18, pbZ - 0.52, 0, false, false);
    batcher.addAt(makeBeveledBox(0.014, 0.12, 0.38, 0.004, highTier), crimsonCabMat, pbX - 0.036, pbY - 0.24, pbZ + 0.42, 0, false, false);
    for (let p = 0; p < 3; p++) {
      const pz = pbZ + 0.46 + p * 0.15;
      batcher.addAt(makeBeveledBox(0.014, 0.16, 0.028, 0.005, highTier), crimsonCabMat, pbX - 0.036, pbY + 0.22, pz, 0, false, false);
    }
    // Plain unlabelled steel shop cans & parts bins on top shelf
    [-0.82, -0.68, -0.54, 0.18, 0.32, 0.58, 0.78].forEach((oz, idx) => {
      batcher.addAt(
        new THREE.CylinderGeometry(0.040, 0.040, 0.19 + (idx % 3) * 0.03, 10),
        idx % 2 ? darkSteelMat : chromeToolMat,
        pbX - 0.13,
        pbY + pbH * 0.5 + 0.28,
        pbZ + oz,
        0,
        false,
        true
      );
    });
    batcher.addAt(makeBeveledBox(0.22, 0.14, 0.32, 0.006, highTier), crimsonCabMat, pbX - 0.13, pbY + pbH * 0.5 + 0.24, pbZ - 0.18, 0, false, true);
  }

  // Heavy 4-tier steel garage storage shelving unit (North wall West bay) stocked with spare parts & boxes
  const shX = -3.82;
  const shZ = -4.46;
  const shW = 1.66;
  const shD = 0.48;
  const shH = 1.96;
  [[-shW * 0.5 + 0.025, -shD * 0.5 + 0.025], [shW * 0.5 - 0.025, -shD * 0.5 + 0.025], [-shW * 0.5 + 0.025, shD * 0.5 - 0.025], [shW * 0.5 - 0.025, shD * 0.5 - 0.025]].forEach(([ox, oz]) => {
    batcher.addAt(makeBeveledBox(0.040, shH, 0.040, 0.005, highTier), darkSteelMat, shX + ox, shH * 0.5, shZ + oz, 0, true, true);
  });
  [0.14, 0.68, 1.24, 1.80].forEach((sy, sIdx) => {
    batcher.addAt(makeBeveledBox(shW, 0.030, shD, 0.005, highTier), darkSteelMat, shX, sy, shZ, 0, true, true);
    // Cardboard parts boxes & storage bins across shelves
    batcher.addAt(makeBeveledBox(0.46, 0.28, 0.36, 0.006, highTier), cardboardMat, shX - 0.48, sy + 0.155, shZ, 0.04 * (sIdx % 2 ? 1 : -1), true, true);
    batcher.addAt(makeBeveledBox(0.42, 0.24, 0.34, 0.006, highTier), sIdx % 2 ? crimsonCabMat : rubberMat, shX + 0.05, sy + 0.135, shZ, 0, true, true);
    if (highTier) {
      batcher.addAt(makeBeveledBox(0.36, 0.22, 0.32, 0.006, highTier), cardboardMat, shX + 0.52, sy + 0.125, shZ, -0.05, false, true);
    }
  });
  addContactAO(group, texLib, shX, shZ, shW + 0.28, shD + 0.26, 0.40);
  addCollider(shX, shZ, shW + 0.14, shD + 0.14);

  // Two spare alloy wheels with tyres stacked neatly (North wall) + second spare wheel pair by East wall!
  const addWheelStack = (wx, wz, count) => {
    for (let i = 0; i < count; i++) {
      const wy = 0.12 + i * 0.24;
      const tyreGeo = new THREE.TorusGeometry(0.22, 0.11, highTier ? 18 : 8, highTier ? 32 : 14);
      tyreGeo.rotateX(Math.PI / 2);
      batcher.addAt(tyreGeo, rubberMat, wx, wy, wz, 0, true, true);
      batcher.addAt(new THREE.CylinderGeometry(0.185, 0.185, 0.14, highTier ? 24 : 12), castAlumMat, wx, wy, wz, 0, false, true);
      batcher.addAt(new THREE.CylinderGeometry(0.048, 0.048, 0.17, highTier ? 14 : 8), darkSteelMat, wx, wy, wz, 0, false, true);
      if (highTier) {
        // 5 sculpted alloy spokes on the visible top wheel face
        for (let sp = 0; sp < 5; sp++) {
          const ang = (sp / 5) * Math.PI * 2;
          batcher.addAt(makeBeveledBox(0.028, 0.024, 0.145, 0.005, highTier), chromeToolMat, wx + Math.sin(ang) * 0.095, wy + 0.072, wz + Math.cos(ang) * 0.095, ang, false, true);
        }
      }
    }
    addContactAO(group, texLib, wx, wz, 0.78, 0.78, 0.40);
    addCollider(wx, wz, 0.70, 0.70);
  };
  addWheelStack(-2.35, -4.22, 2);
  addWheelStack(4.88, 3.65, 2);

  // Wall-mounted upper steel shop cabinet on North wall + magnetic tool strip
  batcher.addAt(makeBeveledBox(1.58, 0.62, 0.34, 0.014, highTier), darkSteelMat, 2.25, 2.28, -4.60, 0, true, true);
  batcher.addAt(makeBeveledBox(0.75, 0.56, 0.024, 0.006, highTier), crimsonCabMat, 1.86, 2.28, -4.42, 0, false, true);
  batcher.addAt(makeBeveledBox(0.75, 0.56, 0.024, 0.006, highTier), crimsonCabMat, 2.64, 2.28, -4.42, 0, false, true);
  batcher.addAt(makeBeveledBox(0.020, 0.14, 0.022, 0.004, highTier), chromeToolMat, 2.18, 2.28, -4.40, 0, false, false);
  batcher.addAt(makeBeveledBox(0.020, 0.14, 0.022, 0.004, highTier), chromeToolMat, 2.32, 2.28, -4.40, 0, false, false);

  // Coiled red air hose on North wall + heavy yellow-jacketed shop extension cable reel on East wall
  const hoseX = 0.22;
  const hoseY = 1.48;
  const hoseZ = -4.70;
  batcher.addAt(makeBeveledBox(0.06, 0.12, 0.10, 0.008, highTier), darkSteelMat, hoseX, hoseY + 0.20, hoseZ + 0.04, 0, false, true);
  for (let c = 0; c < (highTier ? 5 : 2); c++) {
    const loop = new THREE.TorusGeometry(0.20 + (c % 2) * 0.014, 0.015, highTier ? 12 : 6, highTier ? 30 : 12);
    batcher.addAt(loop, coilRedMat, hoseX, hoseY, hoseZ + 0.04 + c * 0.022, 0, false, true);
  }
  const cableYellowMat = new THREE.MeshStandardMaterial({ color: 0xd9a828, roughness: 0.62 });
  const cbZ = 3.85;
  batcher.addAt(makeBeveledBox(0.10, 0.12, 0.08, 0.008, highTier), darkSteelMat, 5.34, 1.56, cbZ, 0, false, true);
  for (let c = 0; c < (highTier ? 4 : 2); c++) {
    const cloop = new THREE.TorusGeometry(0.18 + (c % 2) * 0.012, 0.013, highTier ? 10 : 6, highTier ? 26 : 12);
    cloop.rotateY(Math.PI / 2);
    batcher.addAt(cloop, cableYellowMat, 5.30 - c * 0.020, 1.38, cbZ, 0, false, true);
  }

  // =========================================================================
  // 5) SWAPPED-OUT BMW PARTS (sculpted 3D old front bumper with real grille &
  //    round fog-light openings IN OPENING VIEW, brake discs, control arm,
  //    coil-over strut, black undertray, beveled open cardboard box + bubble wrap)
  // =========================================================================

  // 5a) Sculpted 3D old E90 front bumper in body colour leaning in NE corner — real grille slats & fog openings!
  const bmpX = 4.38;
  const bmpZ = -3.12;
  const bmpGrp = new THREE.Group();
  bmpGrp.rotation.order = "YXZ";
  bmpGrp.position.set(bmpX, 0.34, bmpZ);
  bmpGrp.rotation.set(-0.20, -Math.PI * 0.24, 0);

  const bmpMesh = new THREE.Mesh(makeOldFrontBumperGeo(highTier), bodyBumperMat);
  bmpMesh.castShadow = true;
  bmpMesh.receiveShadow = true;
  bmpGrp.add(bmpMesh);

  // Recessed center lower air-dam grille cavity + horizontal matte slats + upper trim bar
  const grilleRecess = new THREE.Mesh(makeBeveledBox(0.84, 0.18, 0.048, 0.008, highTier), rubberMat);
  grilleRecess.position.set(0, -0.09, 0.036);
  bmpGrp.add(grilleRecess);
  for (let sl = -1; sl <= 1; sl++) {
    const slat = new THREE.Mesh(makeBeveledBox(0.80, 0.016, 0.024, 0.004, highTier), darkSteelMat);
    slat.position.set(0, -0.09 + sl * 0.048, 0.056);
    bmpGrp.add(slat);
  }
  // Sculpted upper twin kidney-grille cutouts & lower corner intake vents + circular fog-light housings!
  [-0.17, 0.17].forEach((kx) => {
    const kidRim = new THREE.Mesh(makeBeveledBox(0.28, 0.11, 0.032, 0.018, highTier), darkSteelMat);
    kidRim.position.set(kx, 0.14, 0.058);
    const kidIn = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.075, 0.022), rubberMat);
    kidIn.position.set(kx, 0.14, 0.068);
    bmpGrp.add(kidRim, kidIn);
  });
  [-0.58, 0.58].forEach((fx) => {
    // Lower side fog-light pocket + round bezel ring + recessed glass opening
    const pocket = new THREE.Mesh(makeBeveledBox(0.24, 0.14, 0.042, 0.012, highTier), rubberMat);
    pocket.position.set(fx, -0.09, -0.025);
    pocket.rotation.y = fx < 0 ? 0.28 : -0.28;
    const fogRing = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.011, highTier ? 12 : 6, highTier ? 24 : 12), darkSteelMat);
    fogRing.position.set(fx, -0.09, 0.002);
    fogRing.rotation.y = fx < 0 ? 0.28 : -0.28;
    const fogHole = new THREE.Mesh(new THREE.CircleGeometry(0.040, highTier ? 20 : 10), chromeToolMat);
    fogHole.position.set(fx, -0.09, -0.002);
    fogHole.rotation.y = fx < 0 ? 0.28 : -0.28;
    bmpGrp.add(pocket, fogRing, fogHole);
  });
  group.add(bmpGrp);
  addContactAO(group, texLib, bmpX, bmpZ, 1.55, 1.55, 0.38);
  addCollider(bmpX, bmpZ, 1.35, 1.35);

  // 5b) Black ribbed plastic undertray splash shield resting against North wall right
  const utX = 3.55;
  const utZ = -4.32;
  batcher.addAt(makeBeveledBox(1.22, 0.72, 0.028, 0.012, highTier), rubberMat, utX, 0.38, utZ, 0.08, true, true);
  for (let r = -2; r <= 2; r++) {
    batcher.addAt(makeBeveledBox(0.032, 0.56, 0.018, 0.004, highTier), darkSteelMat, utX + r * 0.22, 0.38, utZ + 0.022, 0.08, false, true);
  }
  addContactAO(group, texLib, utX, utZ + 0.08, 1.35, 0.45, 0.34);
  addCollider(utX, utZ, 1.28, 0.42);

  // 5c) Beveled open corrugated cardboard parts box with 4 folded beveled flaps & translucent bubble wrap
  const bxX = 2.15;
  const bxZ = -4.18;
  const bxW = 0.78;
  const bxH = 0.38;
  const bxD = 0.52;
  const wallT = 0.016;
  batcher.addAt(makeBeveledBox(bxW, wallT, bxD, 0.004, highTier), cardboardMat, bxX, 0.008, bxZ, 0.06, false, true);
  batcher.addAt(makeBeveledBox(bxW, bxH, wallT, 0.005, highTier), cardboardMat, bxX, bxH * 0.5, bxZ + bxD * 0.5, 0.06, true, true);
  batcher.addAt(makeBeveledBox(bxW, bxH, wallT, 0.005, highTier), cardboardMat, bxX, bxH * 0.5, bxZ - bxD * 0.5, 0.06, true, true);
  batcher.addAt(makeBeveledBox(wallT, bxH, bxD, 0.005, highTier), cardboardMat, bxX - bxW * 0.5, bxH * 0.5, bxZ, 0.06, true, true);
  batcher.addAt(makeBeveledBox(wallT, bxH, bxD, 0.005, highTier), cardboardMat, bxX + bxW * 0.5, bxH * 0.5, bxZ, 0.06, true, true);
  const flapF = makeBeveledBox(bxW, 0.014, bxD * 0.44, 0.004, highTier);
  flapF.rotateX(0.68);
  batcher.addAt(flapF, cardboardMat, bxX, bxH + 0.04, bxZ + bxD * 0.66, 0.06, true, true);
  const flapB = makeBeveledBox(bxW, 0.014, bxD * 0.44, 0.004, highTier);
  flapB.rotateX(-0.72);
  batcher.addAt(flapB, cardboardMat, bxX, bxH + 0.05, bxZ - bxD * 0.66, 0.06, true, true);
  // Crinkled bubble wrap stuffing spilling over the box rim (high tier gets full organic puffs)
  const puffs = highTier
    ? [[-0.18, 0.34, 0.04, 0.14], [0.05, 0.38, -0.04, 0.16], [0.22, 0.33, 0.08, 0.13], [-0.04, 0.40, 0.12, 0.12], [0.16, 0.36, -0.10, 0.13]]
    : [[0, 0.35, 0, 0.20]];
  puffs.forEach(([px, py, pz, pr]) => {
    const bp = new THREE.Mesh(new THREE.IcosahedronGeometry(pr, highTier ? 1 : 0), bubbleMat);
    bp.scale.set(1.25, 0.72, 1.10);
    bp.position.set(bxX + px, py, bxZ + pz);
    group.add(bp);
  });
  addContactAO(group, texLib, bxX, bxZ, bxW + 0.28, bxD + 0.28, 0.36);
  addCollider(bxX, bxZ, bxW + 0.14, bxD + 0.18);

  // 5d) Two worn vented brake discs stacked slightly offset on the garage floor
  const rdX = 1.08;
  const rdZ = -3.92;
  const rotorGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.028, highTier ? 28 : 16);
  const rotor1 = new THREE.Mesh(rotorGeo, rotorMat);
  rotor1.position.set(rdX, 0.014, rdZ);
  rotor1.castShadow = true;
  rotor1.receiveShadow = true;
  const rotor2 = new THREE.Mesh(rotorGeo.clone(), rotorMat);
  rotor2.position.set(rdX + 0.12, 0.044, rdZ + 0.09);
  rotor2.rotation.z = -0.06;
  rotor2.castShadow = true;
  rotor2.receiveShadow = true;
  group.add(rotor1, rotor2);
  addContactAO(group, texLib, rdX + 0.05, rdZ + 0.04, 0.56, 0.56, 0.32);

  // 5e) Cast-aluminum lower control arm (wishbone Y-arm with bushings & ball joint)
  const caX = 1.54;
  const caZ = -3.52;
  const armA = makeBeveledBox(0.36, 0.028, 0.052, 0.008, highTier);
  batcher.addAt(armA, castAlumMat, caX, 0.022, caZ, 0.34, true, true);
  const armB = makeBeveledBox(0.32, 0.028, 0.048, 0.008, highTier);
  batcher.addAt(armB, castAlumMat, caX + 0.05, 0.022, caZ + 0.11, -0.42, true, true);
  // Rubber bushings at inner pivots + outer ball joint
  batcher.addAt(new THREE.CylinderGeometry(0.030, 0.030, 0.044, 12), rubberMat, caX - 0.16, 0.024, caZ - 0.05, 0, false, true);
  batcher.addAt(new THREE.CylinderGeometry(0.028, 0.028, 0.044, 12), rubberMat, caX - 0.08, 0.024, caZ + 0.17, 0, false, true);
  batcher.addAt(new THREE.CylinderGeometry(0.020, 0.024, 0.058, 10), chromeToolMat, caX + 0.18, 0.032, caZ + 0.05, 0, false, true);

  // 5f) Coil-over strut assembly (threaded steel body + real 3D helical wound spring + anodized top mount)
  const csX = 2.95;
  const csZ = -3.65;
  const strutGrp = new THREE.Group();
  strutGrp.rotation.order = "YXZ";
  strutGrp.position.set(csX, 0.072, csZ);
  strutGrp.rotation.set(Math.PI / 2, 0.38, 0);
  const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.56, 12), darkSteelMat);
  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.64, 10), chromeToolMat);
  const spring = new THREE.Mesh(makeCoilSpringGeo(0.056, 0.30, 7, 0.0085, highTier), coilRedMat);
  spring.position.y = 0.04;
  const topMount = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.024, 14), darkSteelMat);
  topMount.position.y = 0.28;
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.022, 14), crimsonCabMat);
  perch.position.y = -0.12;
  strutGrp.add(damper, piston, spring, topMount, perch);
  strutGrp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.add(strutGrp);
  addContactAO(group, texLib, csX, csZ, 0.68, 0.28, 0.30);

  // =========================================================================
  // 6) FLOOR JACK + PAIR OF JACK STANDS + PADDED MECHANIC'S CREEPER
  //    Parked cleanly to the side — NOTHING stands between opening view & car!
  // =========================================================================

  // 6a) Low-profile hydraulic floor jack (tucked neatly near North wall beside spare wheels)
  const fjX = -1.22;
  const fjZ = -3.35;
  const fjRot = -0.35;
  const fjM = (lx, ly, lz, rx = 0) => {
    const m = new THREE.Matrix4().makeTranslation(fjX, 0, fjZ).multiply(new THREE.Matrix4().makeRotationY(fjRot));
    m.multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
    if (rx) m.multiply(new THREE.Matrix4().makeRotationX(rx));
    return m;
  };
  batcher.add(makeBeveledBox(0.032, 0.12, 0.68, 0.006, highTier), darkSteelMat, fjM(-0.14, 0.075, 0), true, true);
  batcher.add(makeBeveledBox(0.032, 0.12, 0.68, 0.006, highTier), darkSteelMat, fjM( 0.14, 0.075, 0), true, true);
  batcher.add(makeBeveledBox(0.24, 0.065, 0.52, 0.008, highTier), crimsonCabMat, fjM(0, 0.11, -0.04, 0.12), true, true);
  batcher.add(new THREE.CylinderGeometry(0.052, 0.052, 0.022, 14), darkSteelMat, fjM(0, 0.155, -0.22), true, true);
  [-0.17, 0.17].forEach((ox) => {
    const fw = new THREE.CylinderGeometry(0.042, 0.042, 0.038, 12);
    fw.rotateZ(Math.PI / 2);
    batcher.add(fw, darkSteelMat, fjM(ox, 0.042, -0.28), false, true);
    const rw = new THREE.CylinderGeometry(0.030, 0.030, 0.028, 10);
    rw.rotateZ(Math.PI / 2);
    batcher.add(rw, darkSteelMat, fjM(ox * 0.85, 0.030, 0.28), false, true);
  });
  const handle = new THREE.CylinderGeometry(0.015, 0.016, 1.05, 10);
  batcher.add(handle, chromeToolMat, fjM(0, 0.54, -0.58, -0.62), true, true);
  addContactAO(group, texLib, fjX, fjZ, 0.62, 0.96, 0.36);
  addCollider(fjX, fjZ, 0.55, 0.92);

  // 6b) Pair of heavy pyramidal steel jack stands beside the floor jack (clear of sightline)
  [[-0.42, -3.55, 0.2], [0.05, -3.62, -0.35]].forEach(([jx, jz, jr]) => {
    const base = new THREE.CylinderGeometry(0.062, 0.135, 0.28, 4);
    batcher.addAt(base, crimsonCabMat, jx, 0.14, jz, jr + Math.PI / 4, true, true);
    batcher.addAt(makeBeveledBox(0.036, 0.16, 0.036, 0.005, highTier), darkSteelMat, jx, 0.31, jz, jr, true, true);
    batcher.addAt(makeBeveledBox(0.11, 0.026, 0.048, 0.006, highTier), darkSteelMat, jx, 0.39, jz, jr, true, true);
    addContactAO(group, texLib, jx, jz, 0.36, 0.36, 0.30);
  });

  // 6c) Padded red-and-black mechanic's creeper neatly to the South-West side (clear of opening view)
  const crX = -2.45;
  const crZ = 3.15;
  const crRot = 0.26;
  const crM = (lx, ly, lz) => new THREE.Matrix4()
    .makeTranslation(crX, 0, crZ)
    .multiply(new THREE.Matrix4().makeRotationY(crRot))
    .multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz));
  batcher.add(makeBeveledBox(0.46, 0.034, 1.04, 0.014, highTier), darkSteelMat, crM(0, 0.064, 0), true, true);
  batcher.add(makeBeveledBox(0.38, 0.032, 0.72, 0.014, highTier), crimsonCabMat, crM(0, 0.088, 0.10), true, true);
  batcher.add(makeBeveledBox(0.32, 0.056, 0.20, 0.022, highTier), rubberMat, crM(0, 0.102, -0.36), true, true);
  if (highTier) {
    [[-0.20, -0.40], [0.20, -0.40], [-0.20, 0], [0.20, 0], [-0.20, 0.40], [0.20, 0.40]].forEach(([cx, cz]) => {
      batcher.add(new THREE.CylinderGeometry(0.026, 0.026, 0.020, 8), rubberMat, crM(cx, 0.026, cz), false, true);
    });
  }
  addContactAO(group, texLib, crX, crZ, 0.68, 1.24, 0.36);
  addCollider(crX, crZ, 0.54, 1.12);

  return {
    interactiveMeshes,
    pauseMedia,
    resumeMedia,
    disposeMedia,
    isMediaPaused: () => mediaPaused,
  };
}
