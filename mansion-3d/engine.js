/* ==========================================================================
   Portfolio Mansion 3D v2 — Three.js r186 WebGL2 Engine
   Lazy-imported ONLY when entering 3D mode (2D downloads zero Three.js).
   - Quality tiers: High (GTAO, Planar Reflector, 1024 shadows, DPR<=1.5)
                    Low  (baked AO, no reflector, 512 shadows, DPR=1)
                    Auto-drops High -> Low if frame times stay > 33ms
   - Live light/dark theme sync (daytime sunlit windows vs evening warm lamps)
   - Cycling 45s single-photo sky dome (shared timer across rooms)
   - Edge pan (fine pointer, outer 12% min 48px band, eased, corners combine)
   - Accessible DOM button overlay projected over 3D doorways & room plaque
   - Cortex hologram over the Living Room mantel (cortex-hologram.js)
   - Full GPU resource disposal when leaving 3D; context-loss -> 2D fallback
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { TextureLibrary } from "./textures.js";
import { MansionPostFX } from "./ssao.js";
import { SkyController } from "./sky.js";
import { createCarEnvMap } from "./materials.js";
import { prefetchBmw } from "./car-loader.js";
import { RoomRealism, EXPOSURE } from "./realism.js";
import { buildRoomScene } from "./rooms-builder.js";

const DIR_YAW = { n: 0, e: 90, s: 180, w: -90 };

const DEG2RAD = Math.PI / 180;
const EYE_HEIGHT = 1.60;
const PLAYER_RADIUS = 0.44;
const WALK_SPEED = 3.2;
const STRAFE_SPEED = 2.6;
const EDGE_BAND_RATIO = 0.12;
const EDGE_BAND_MIN_PX = 48;
const EDGE_YAW_DPS = 74;
const EDGE_PITCH_DPS = 44;

export function createMansionEngine({ mount, M, onFirstFrame }) {
  const root = document.documentElement;
  const mediaReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mediaFineHover = window.matchMedia("(hover: hover) and (pointer: fine)");
  const mediaCoarse = window.matchMedia("(pointer: coarse)");

  const roomsById = new Map();
  M.rooms.forEach((r) => roomsById.set(r.id, r));

  // ---- Persistent Stage DOM Shell (canvas aria-hidden + accessible DOM overlay) ----
  mount.textContent = "";

  const stage = document.createElement("div");
  stage.className = "m3d-stage";


  const canvasHost = document.createElement("div");
  canvasHost.className = "m3d-canvas-host";
  stage.appendChild(canvasHost);

  const overlay = document.createElement("div");
  overlay.className = "m3d-overlay";
  stage.appendChild(overlay);

  // Minimal accessible HUD bar (44px+ touch targets for 375px Safari & keyboard)
  const hud = document.createElement("div");
  hud.className = "m3d-hud";

  const hudLeft = document.createElement("div");
  hudLeft.className = "m3d-hud-group";

  const hudRoomName = document.createElement("div");
  hudRoomName.className = "m3d-hud-room";
  hudLeft.appendChild(hudRoomName);

  const hudOpenBtn = document.createElement("button");
  hudOpenBtn.type = "button";
  hudOpenBtn.className = "m3d-hud-open";
  hudOpenBtn.hidden = true;
  hudLeft.appendChild(hudOpenBtn);

  const hudNav = document.createElement("div");
  hudNav.className = "m3d-hud-dial";

  // Game-style prompt: says what a click will do to whatever is under the pointer or focused.
  // The buttons carry the same words for screen readers, so this one is hidden from them.
  const hudPrompt = document.createElement("div");
  hudPrompt.className = "m3d-hud-prompt";
  hudPrompt.setAttribute("aria-hidden", "true");
  const hudPromptText = document.createElement("span");
  hudPrompt.appendChild(hudPromptText);
  function setPrompt(text) {
    if (text) hudPromptText.textContent = text;
    hudPrompt.classList.toggle("is-on", Boolean(text));
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  function makeHudBtn(path, ariaLabel, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "m3d-hud-btn";
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", path);
    svg.appendChild(p);
    b.appendChild(svg);
    b.setAttribute("aria-label", ariaLabel);
    b.title = ariaLabel;
    b.addEventListener("click", onClick);
    return b;
  }

  hudNav.appendChild(makeHudBtn("M14.5 5.5 8 12l6.5 6.5", "Turn left", () => turnBy(-45)));
  hudNav.appendChild(makeHudBtn("M5.5 14.5 12 8l6.5 6.5", "Look up at sky", () => toggleSkyLook()));
  hudNav.appendChild(makeHudBtn("M9.5 5.5 16 12l-6.5 6.5", "Turn right", () => turnBy(45)));

  hud.append(hudLeft, hudPrompt, hudNav);
  stage.appendChild(hud);
  mount.appendChild(stage);

  // ---- Engine & Camera State ----------------------------------------------
  let mode = "2d";
  let currentRoomId = (M.current && roomsById.has(M.current)) ? M.current : (roomsById.has("foyer") ? "foyer" : M.rooms[0].id);
  let highTier = !(mediaCoarse.matches || window.innerWidth < 768);
  let gpuActive = false;
  let walking = false;
  let navSeq = 0;

  // WebGL / Three.js handles (created on entering 3D, fully disposed on leaving 3D)
  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let postFX = null;
  let texLib = null;
  let carEnv = null;
  let skyCtrl = null;
  let skyDome = null;
  let roomHandle = null;
  let roomBuildSeq = 0;
  let firstFrameNotified = false;
  let roomAssetsReady = true;
  let deferredTriggeredFor = -1;

  // Camera position (walkable floor XZ) & orientation (degrees: yaw unlimited, pitch [-22, 74])
  let camX = 0;
  let camZ = 0;
  let stepTarget = null; // { x, z } for floor click/tap eased glide
  let floorMarker = null;
  let doorCooldownUntil = 0;
  let baseYaw = 0;
  let basePitch = 0;
  let curYaw = 0;
  let curPitch = 0;
  let cursorOffsetYaw = 0;
  let cursorOffsetPitch = 0;
  let curZ = 0;
  let targetZ = 0;
  let autoTurn = null; // { fromYaw, toYaw, fromPitch, toPitch, elapsed, duration }
  const keysHeld = new Set();
  const raycaster = new THREE.Raycaster();
  const ndcPointer = new THREE.Vector2();
  const loupeEl = document.getElementById("loupe");

  // Edge pan state
  let edgeYawVel = 0;
  let edgePitchVel = 0;
  let overInteractiveBtn = false;

  // Drag state
  let dragPointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragLastX = 0;
  let dragLastY = 0;
  let dragged = false;

  // Loop & performance tracking
  let rafId = 0;
  let lastTs = 0;
  let elapsedSec = 0;
  let emaFrameMs = 16;
  let slowFrames = 0;
  let recentFrameMs = [];
  let autoDropReadyAt = 0;
  let perfGraceFrames = 0;
  const siteHeader = document.querySelector(".site-header");

  // Projected DOM overlay buttons
  let overlayButtons = [];
  const projVec = new THREE.Vector3();

  // Neighbour image preloader cache & deferred BMW prefetch timer
  const preloadedUrls = new Set();
  let bmwPrefetchTimer = 0;
  let realism = null;
  let dprCap = 1.5;
  let compilingSeq = 0;

  function isDarkTheme() {
    const t = root.getAttribute("data-theme");
    if (t === "light") return false;
    if (t === "dark") return true;
    const pal = root.getAttribute("data-palette");
    if (pal === "pier-dusk" || pal === "teal-sky") return false;
    return true;
  }

  function isPanelOpen() {
    return root.classList.contains("mansion-panel-open") || Boolean(loupeEl && loupeEl.open);
  }

  // ---- Photo Click Handling: Panel Fly-In (rooms with content) vs Single-Photo Loupe (photo-only rooms) ----
  function roomOpensPanelOnPhotoClick(room) {
    return Boolean(
      room &&
      Array.isArray(room.content) &&
      room.content.length > 0 &&
      room.content.indexOf("film") === -1
    );
  }

  // Project every wall frame currently in front of the camera to viewport CSS pixel rects for mansion-map.js flyIn()
  function collectVisibleFrameRects() {
    if (!camera || !roomHandle || !Array.isArray(roomHandle.frameItems) || !roomHandle.frameItems.length) {
      return [];
    }
    const stageRect = stage.getBoundingClientRect();
    if (!stageRect.width || !stageRect.height) return [];

    const cornerVec = new THREE.Vector3();
    const out = [];

    for (let i = 0; i < roomHandle.frameItems.length; i++) {
      const fr = roomHandle.frameItems[i];
      if (!fr || !fr.src || !Array.isArray(fr.corners) || fr.corners.length < 4) continue;

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let inFront = 0;
      for (let c = 0; c < fr.corners.length; c++) {
        cornerVec.copy(fr.corners[c]).project(camera);
        if (cornerVec.z >= -1 && cornerVec.z <= 1) {
          inFront++;
          const px = (cornerVec.x * 0.5 + 0.5) * stageRect.width;
          const py = (-cornerVec.y * 0.5 + 0.5) * stageRect.height;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }

      if (inFront < 2) continue;
      const w = maxX - minX;
      const h = maxY - minY;
      if (w < 4 || h < 4) continue;
      if (maxX <= 0 || minX >= stageRect.width || maxY <= 0 || minY >= stageRect.height) continue;

      out.push({
        src: fr.src,
        left: stageRect.left + minX,
        top: stageRect.top + minY,
        width: w,
        height: h,
      });
    }
    return out;
  }

  function openRoomPanelFromPhotos(triggerBtn) {
    const room = roomsById.get(currentRoomId);
    if (!room) return;
    cancelAutoTurn();
    clearEdgePan();
    keysHeld.clear();
    stepTarget = null;
    if (triggerBtn && triggerBtn.isConnected && triggerBtn.tabIndex === 0 && document.activeElement !== triggerBtn) {
      triggerBtn.focus({ preventScroll: true });
    }
    const from = collectVisibleFrameRects();
    document.dispatchEvent(new CustomEvent("mansion:open", { detail: { room: room.id, from } }));
  }

  function openFrameInLoupe(frame, triggerBtn) {
    if (!loupeEl || !frame || !frame.src) return;
    cancelAutoTurn();
    clearEdgePan();
    keysHeld.clear();
    stepTarget = null;

    const filmFrames = Array.isArray(window.FILM_FRAMES) ? window.FILM_FRAMES : [];
    const filmIdx = filmFrames.findIndex((f) => f && f.src === frame.src);

    const onClose = () => {
      if (triggerBtn && triggerBtn.isConnected && triggerBtn.tabIndex === 0) {
        triggerBtn.focus({ preventScroll: true });
      }
      if (roomHandle && roomHandle.resumeMedia) roomHandle.resumeMedia();
      scheduleLoop();
    };
    loupeEl.addEventListener("close", onClose, { once: true });

    if (filmIdx >= 0) {
      const triggers = document.querySelectorAll("#contact-sheet .film-trigger");
      if (triggers[filmIdx]) {
        if (roomHandle && roomHandle.pauseMedia) roomHandle.pauseMedia();
        stopLoop();
        triggers[filmIdx].click();
        return;
      }
    }

    const lImg = document.getElementById("loupe-img");
    const lCode = document.getElementById("loupe-code");
    const lMeta = document.getElementById("loupe-meta");
    const lPrev = document.getElementById("loupe-prev");
    const lNext = document.getElementById("loupe-next");
    const room = roomsById.get(currentRoomId);
    if (lImg) {
      lImg.src = frame.src;
      lImg.alt = frame.alt || "";
    }
    if (lCode) lCode.textContent = room ? room.name.toUpperCase() : "FRAME";
    if (lMeta) lMeta.textContent = frame.alt || "";
    if (lPrev) lPrev.disabled = true;
    if (lNext) lNext.disabled = true;
    if (roomHandle && roomHandle.pauseMedia) roomHandle.pauseMedia();
    stopLoop();
    if (typeof loupeEl.showModal === "function" && !loupeEl.open) {
      loupeEl.showModal();
    }
  }

  // Raycast 3D gallery frame meshes so clicking/hovering any pixel of the full frame works directly
  function raycastFrameHit(clientX, clientY) {
    if (!gpuActive || !camera || !roomHandle || !roomHandle.frameHitMeshes || !roomHandle.frameHitMeshes.length) {
      return null;
    }
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndcPointer, camera);
    const hits = raycaster.intersectObjects(roomHandle.frameHitMeshes, false);
    if (!hits.length) return null;
    return hits[0].object.userData && hits[0].object.userData.frameHit ? hits[0].object.userData.frameHit : null;
  }

  // Raycast 3D door meshes (e.g. Outside wooden front door) so clicking the door directly enters the room
  function raycastDoorHit(clientX, clientY) {
    if (!gpuActive || !camera || !roomHandle || !roomHandle.doorHitMeshes || !roomHandle.doorHitMeshes.length) {
      return null;
    }
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndcPointer, camera);
    const hits = raycaster.intersectObjects(roomHandle.doorHitMeshes, false);
    if (!hits.length) return null;
    return hits[0].object.userData && hits[0].object.userData.doorHit ? hits[0].object.userData.doorHit : null;
  }

  // Raycast 3D panel-open meshes (e.g. Garage 55" wall TV) so clicking directly opens the room panel
  function raycastPanelHit(clientX, clientY) {
    if (!gpuActive || !camera || !roomHandle || !roomHandle.panelHitMeshes || !roomHandle.panelHitMeshes.length) {
      return null;
    }
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndcPointer, camera);
    const hits = raycaster.intersectObjects(roomHandle.panelHitMeshes, false);
    if (!hits.length) return null;
    return hits[0].object.userData && hits[0].object.userData.openPanelRoom ? hits[0].object.userData.openPanelRoom : null;
  }

  function clampPitch(p) {
    return Math.max(-22, Math.min(74, p));
  }

  function preloadNeighbourPhotos(room) {
    if (!room || !Array.isArray(room.doors)) return;
    let garageAdjacent = false;
    room.doors.forEach((dr) => {
      if (dr.to === "garage") garageAdjacent = true;
      const nb = roomsById.get(dr.to);
      if (!nb || !Array.isArray(nb.walls)) return;
      nb.walls.forEach((w) => {
        const src = typeof w === "string" ? w : (w && w.src);
        if (!src || preloadedUrls.has(src)) return;
        preloadedUrls.add(src);
        const im = new Image();
        im.decoding = "async";
        im.src = src;
      });
    });
    // Lazily prefetch the Garage BMW model only when adjacent to Garage AND strictly after first paint
    if (garageAdjacent && !bmwPrefetchTimer) {
      bmwPrefetchTimer = window.setTimeout(() => {
        bmwPrefetchTimer = 0;
        if (gpuActive && mode === "3d") prefetchBmw();
      }, 1200);
    }
  }

  // ---- Accessible DOM Button Overlay (Doorways + Room Plaque) -------------
  function doorPrompt(roomId) {
    if (roomId === "outside") return "Go outside";
    if (currentRoomId === "outside") return "Enter the house";
    const r = roomsById.get(roomId);
    return r ? `Go to the ${r.name.toLowerCase()}` : "";
  }

  function rebuildOverlayButtons() {
    overlay.textContent = "";
    overlayButtons = [];
    setPrompt("");
    if (!roomHandle) return;

    roomHandle.anchors.doorways.forEach((dw) => {
      const btn = document.createElement("button");
      btn.type = "button";

      const doorGlowOn = () => {
        overInteractiveBtn = true;
        setPrompt(doorPrompt(dw.roomId));
        clearEdgePan();
        if (roomHandle && roomHandle.setDoorHighlight) {
          roomHandle.setDoorHighlight(dw.roomId, true);
        }
      };
      const doorGlowOff = () => {
        overInteractiveBtn = false;
        setPrompt("");
        if (roomHandle && roomHandle.setDoorHighlight) {
          roomHandle.setDoorHighlight(dw.roomId, false);
        }
      };

      if (dw.isSlidingDoor) {
        // Inside sliding pocket door: engraved brass plaque carries the room name;
        // button is transparent over the full door leaf (min 44x44, keyboard/SR accessible)
        btn.className = "m3d-spot m3d-spot-door-leaf";
        btn.setAttribute("aria-label", dw.name);
      } else if (dw.isSign) {
        // Outside: transparent button over the hanging brass "Enter" sign
        btn.className = "m3d-spot m3d-spot-door-leaf";
        btn.setAttribute("aria-label", dw.ariaLabel);
      } else {
        btn.className = "m3d-spot m3d-spot-door";
        btn.setAttribute("aria-label", `Enter ${dw.name}`);
        const dirTag = document.createElement("span");
        dirTag.className = "m3d-spot-kicker";
        dirTag.textContent = "Door";
        const label = document.createElement("span");
        label.className = "m3d-spot-label";
        label.textContent = dw.name;
        btn.append(dirTag, label);
      }

      btn.addEventListener("pointerenter", doorGlowOn);
      btn.addEventListener("pointerleave", doorGlowOff);
      btn.addEventListener("focus", () => {
        doorGlowOn();
        faceWorldPoint(dw.worldPos);
      });
      btn.addEventListener("blur", doorGlowOff);
      btn.addEventListener("click", () => {
        document.dispatchEvent(new CustomEvent("mansion:goto", { detail: { room: dw.roomId, viaDoor: true } }));
      });
      overlay.appendChild(btn);
      overlayButtons.push({
        el: btn,
        worldPos: dw.worldPos,
        corners: dw.corners || null,
        isDoorLeaf: Boolean(dw.isSlidingDoor || dw.isSign),
      });
    });

    if (roomHandle.anchors.plaque) {
      const pl = roomHandle.anchors.plaque;
      const labelText = pl.label || pl.name;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "m3d-spot m3d-spot-door-leaf"; // transparent over the brass plate
      btn.setAttribute("aria-label", `Open ${labelText}`);

      const accentOn = () => {
        overInteractiveBtn = true;
        setPrompt(`Open ${labelText}`);
        clearEdgePan();
        if (roomHandle && roomHandle.setAccentOutline) roomHandle.setAccentOutline(true);
      };
      const accentOff = () => {
        overInteractiveBtn = false;
        setPrompt("");
        if (roomHandle && roomHandle.setAccentOutline) roomHandle.setAccentOutline(false);
      };
      btn.addEventListener("pointerenter", accentOn);
      btn.addEventListener("pointerleave", accentOff);
      btn.addEventListener("click", () => {
        document.dispatchEvent(new CustomEvent("mansion:open", { detail: { room: pl.roomId } }));
      });
      btn.addEventListener("focus", () => {
        accentOn();
        faceWorldPoint(pl.worldPos);
      });
      btn.addEventListener("blur", accentOff);
      overlay.appendChild(btn);
      overlayButtons.push({ el: btn, worldPos: pl.worldPos, corners: pl.corners, isDoorLeaf: Boolean(pl.corners) });
    }

    // Highlightable salon frame buttons (whole frame = button; Foyer portraits = ONE group button!)
    if (Array.isArray(roomHandle.anchors.frames)) {
      roomHandle.anchors.frames.forEach((fr) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = fr.isGroup ? "m3d-spot m3d-spot-frame m3d-spot-group" : "m3d-spot m3d-spot-frame";
        btn.setAttribute("aria-label", fr.isGroup ? fr.label : fr.alt);

        const highlightOn = () => {
          overInteractiveBtn = true;
          setPrompt(fr.isGroup ? fr.caption : fr.alt);
          clearEdgePan();
          if (!roomHandle) return;
          if (fr.isGroup) roomHandle.setGroupHighlight(fr.groupId, true);
          else roomHandle.setFrameHighlight(fr.index, true);
        };
        const highlightOff = () => {
          overInteractiveBtn = false;
          setPrompt("");
          if (!roomHandle) return;
          if (fr.isGroup) roomHandle.setGroupHighlight(fr.groupId, false);
          else roomHandle.setFrameHighlight(fr.index, false);
        };

        btn.addEventListener("pointerenter", highlightOn);
        btn.addEventListener("pointerleave", highlightOff);
        btn.addEventListener("focus", () => {
          highlightOn();
          faceWorldPoint(fr.worldPos);
        });
        btn.addEventListener("blur", highlightOff);
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const room = roomsById.get(currentRoomId);
          if (fr.isGroup || roomOpensPanelOnPhotoClick(room)) {
            openRoomPanelFromPhotos(btn);
          } else {
            openFrameInLoupe(fr, btn);
          }
        });

        overlay.appendChild(btn);
        overlayButtons.push({
          el: btn,
          worldPos: fr.worldPos,
          corners: fr.corners,
          isFrame: true,
          isGroup: Boolean(fr.isGroup),
          frameData: fr,
        });
      });
    }
  }

  function computeLookAngles(fromX, fromZ, wp) {
    const dx = wp.x - fromX;
    const dz = wp.z - fromZ;
    const dy = wp.y - EYE_HEIGHT;
    const horiz = Math.hypot(dx, dz) || 1;
    // Camera looks along -Z at yaw=0; +yaw turns clockwise toward +X
    return {
      yaw: Math.atan2(dx, -dz) / DEG2RAD,
      pitch: clampPitch(Math.atan2(dy, horiz) / DEG2RAD),
    };
  }

  function cancelAutoTurn() {
    if (!autoTurn) return;
    baseYaw = curYaw;
    basePitch = curPitch;
    autoTurn = null;
  }

  function faceWorldPoint(wp) {
    if (!camera) return;
    cancelAutoTurn();
    const ang = computeLookAngles(camera.position.x, camera.position.z, wp);
    const diff = ((ang.yaw - baseYaw + 540) % 360) - 180;
    baseYaw += diff;
    basePitch = ang.pitch;
    cursorOffsetYaw = 0;
    cursorOffsetPitch = 0;
  }

  // 2D convex hull (Andrew's monotone chain) for projecting multi-corner groups to a perspective clip-path polygon
  function convexHull2D(pts) {
    if (pts.length <= 3) return pts;
    const sorted = pts.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (let i = 0; i < sorted.length; i++) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], sorted[i]) <= 0) lower.pop();
      lower.push(sorted[i]);
    }
    const upper = [];
    for (let i = sorted.length - 1; i >= 0; i--) {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], sorted[i]) <= 0) upper.pop();
      upper.push(sorted[i]);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
  }

  function projectOverlayButtons() {
    if (!camera || !overlayButtons.length) return;
    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    if (!sw || !sh) return;

    const cornerVec = new THREE.Vector3();
    const visibleSpots = [];

    for (let i = 0; i < overlayButtons.length; i++) {
      const item = overlayButtons[i];
      if ((item.isFrame || item.isDoorLeaf) && Array.isArray(item.corners) && item.corners.length >= 4) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        let visibleCount = 0;
        const projPts = [];
        for (let c = 0; c < item.corners.length; c++) {
          cornerVec.copy(item.corners[c]).project(camera);
          if (cornerVec.z >= -1 && cornerVec.z <= 1) {
            visibleCount++;
            const px = (cornerVec.x * 0.5 + 0.5) * sw;
            const py = (-cornerVec.y * 0.5 + 0.5) * sh;
            projPts.push({ x: px, y: py });
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
        const intersects = visibleCount >= 2 && maxX > 12 && minX < sw - 12 && maxY > 12 && minY < sh - 56;
        if (intersects) {
          const cMinX = Math.max(4, minX);
          const cMaxX = Math.min(sw - 4, maxX);
          const cMinY = Math.max(4, minY);
          const cMaxY = Math.min(sh - 56, maxY);
          const rawW = cMaxX - cMinX;
          const rawH = cMaxY - cMinY;
          const fw = Math.max(44, rawW);
          const fh = Math.max(44, rawH);
          const cx = (cMinX + cMaxX) * 0.5;
          const cy = (cMinY + cMaxY) * 0.5;
          const boxLeft = cx - fw * 0.5;
          const boxTop = cy - fh * 0.5;

          // Perspective-accurate clickable polygon clipped to the real projected 3D corners
          // (only applied when the quad is >= 44x44px so touch targets never shrink below 44px)
          let clipVal = "none";
          if (visibleCount === item.corners.length && rawW >= 44 && rawH >= 44 && projPts.length >= 3) {
            const poly = projPts.length === 4 ? projPts : convexHull2D(projPts);
            if (poly.length >= 3) {
              const parts = poly.map((p) => {
                const ux = Math.max(0, Math.min(100, ((p.x - boxLeft) / fw) * 100));
                const uy = Math.max(0, Math.min(100, ((p.y - boxTop) / fh) * 100));
                return `${ux.toFixed(1)}% ${uy.toFixed(1)}%`;
              });
              clipVal = `polygon(${parts.join(",")})`;
            }
          }

          item.el.classList.remove("is-offscreen");
          item.el.tabIndex = 0;
          item.el.removeAttribute("aria-hidden");
          item.el.style.setProperty("--spot-x", `${cx.toFixed(1)}px`);
          item.el.style.setProperty("--spot-y", `${cy.toFixed(1)}px`);
          item.el.style.setProperty("--spot-w", `${fw.toFixed(1)}px`);
          item.el.style.setProperty("--spot-h", `${fh.toFixed(1)}px`);
          item.el.style.setProperty("--spot-clip", clipVal);
        } else {
          if (document.activeElement === item.el) item.el.blur();
          item.el.classList.add("is-offscreen");
          item.el.tabIndex = -1;
          item.el.setAttribute("aria-hidden", "true");
        }
        continue;
      }

      projVec.copy(item.worldPos).project(camera);
      const inFront = projVec.z >= -1 && projVec.z <= 1;
      const sx = (projVec.x * 0.5 + 0.5) * sw;
      const sy = (-projVec.y * 0.5 + 0.5) * sh;
      const onScreen = inFront && sx >= 0 && sx <= sw && sy >= 0 && sy <= sh;

      if (onScreen) {
        const cx = Math.max(58, Math.min(sw - 58, sx));
        const cy = Math.max(54, Math.min(sh - 84, sy));
        const dist = camera.position.distanceTo(item.worldPos);
        visibleSpots.push({ item, cx, cy, dist });
      } else {
        if (document.activeElement === item.el) item.el.blur();
        item.el.classList.add("is-offscreen");
        item.el.tabIndex = -1;
        item.el.setAttribute("aria-hidden", "true");
        item.el.style.setProperty("--spot-x", `${(sw * 0.5).toFixed(1)}px`);
        item.el.style.setProperty("--spot-y", `${(sh * 0.5).toFixed(1)}px`);
      }
    }

    // Prevent doorway/plaque pills from overlapping in long multi-door views (especially at 375x812)
    visibleSpots.sort((a, b) => a.dist - b.dist);
    const pillW = sw < 520 ? 106 : 120;
    const pillH = 52;
    const placed = [];
    for (let i = 0; i < visibleSpots.length; i++) {
      const s = visibleSpots[i];
      let cy = s.cy;
      const overlaps = (yTry) => placed.some((p) => Math.abs(s.cx - p.cx) < pillW && Math.abs(yTry - p.cy) < pillH);
      if (overlaps(cy)) {
        const offsets = [-56, 56, -112, 112, -168, 168];
        for (let o = 0; o < offsets.length; o++) {
          const cand = Math.max(54, Math.min(sh - 86, s.cy + offsets[o]));
          if (!overlaps(cand)) {
            cy = cand;
            break;
          }
        }
      }
      placed.push({ cx: s.cx, cy });
      s.item.el.classList.remove("is-offscreen");
      s.item.el.tabIndex = 0;
      s.item.el.removeAttribute("aria-hidden");
      s.item.el.style.setProperty("--spot-x", `${s.cx.toFixed(1)}px`);
      s.item.el.style.setProperty("--spot-y", `${cy.toFixed(1)}px`);
    }
  }

  // ---- GPU Lifecycle (Init on 3D, Dispose on 2D) --------------------------
  function initGPU() {
    if (gpuActive) return true;

    canvas = document.createElement("canvas");
    canvas.className = "m3d-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvasHost.textContent = "";
    canvasHost.appendChild(canvas);

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch (err) {
      failTo2D();
      return false;
    }

    if (!renderer.capabilities.isWebGL2) {
      renderer.dispose();
      renderer = null;
      failTo2D();
      return false;
    }

    canvas.addEventListener("webglcontextlost", onContextLost, false);

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = EXPOSURE;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const dpr = Math.min(window.devicePixelRatio || 1, highTier ? 1.5 : 1.0);
    renderer.setPixelRatio(dpr);

    syncHeaderHeight();
    const w = Math.max(300, stage.clientWidth || window.innerWidth);
    const h = Math.max(300, stage.clientHeight || 560);
    renderer.setSize(w, h, false);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(isDarkTheme() ? 0x101824 : 0xcfe4f5);

    camera = new THREE.PerspectiveCamera(computeFov(w / h), w / h, 0.1, 65);
    camera.position.set(0, 1.62, 0);
    camera.rotation.order = "YXZ";

    texLib = new TextureLibrary(renderer.capabilities.getMaxAnisotropy(), !highTier);
    carEnv = createCarEnvMap(renderer);
    skyCtrl = new SkyController(M.sky, mediaReduced.matches, isDarkTheme(), highTier, currentRoomId === "outside");
    skyDome = null;

    // Subtle brass ring indicator on floor when clicking/tapping a destination
    const ringGeo = new THREE.RingGeometry(0.16, 0.22, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd9a86c,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    floorMarker = new THREE.Mesh(ringGeo, ringMat);
    floorMarker.position.y = 0.014;
    floorMarker.userData.noAO = true;
    scene.add(floorMarker);

    realism = new RoomRealism(renderer, scene, highTier);

    if (highTier) {
      postFX = new MansionPostFX(renderer, scene, camera, w, h);
    }

    gpuActive = true;
    emaFrameMs = 16;
    slowFrames = 0;
    recentFrameMs = [];
    autoDropReadyAt = performance.now() + 3200;
    perfGraceFrames = 8;
    return true;
  }

  function teardownGPU() {
    stopLoop();
    if (bmwPrefetchTimer) {
      clearTimeout(bmwPrefetchTimer);
      bmwPrefetchTimer = 0;
    }
    autoTurn = null;
    edgeYawVel = 0;
    edgePitchVel = 0;
    keysHeld.clear();
    stepTarget = null;
    walking = false;
    stage.classList.remove("is-walking", "is-dragging", "is-hover-frame");
    overlay.textContent = "";
    overlayButtons = [];

    if (!gpuActive) return;
    gpuActive = false;
    roomBuildSeq++;

    if (roomHandle) {
      if (roomHandle.pauseMedia) roomHandle.pauseMedia();
      scene.remove(roomHandle.group);
      roomHandle.dispose();
      roomHandle = null;
    }
    if (skyDome) {
      scene.remove(skyDome);
      skyDome.traverse((obj) => { if (obj.geometry) obj.geometry.dispose(); });
      skyDome = null;
    }
    if (floorMarker) {
      scene.remove(floorMarker);
      floorMarker.geometry.dispose();
      floorMarker.material.dispose();
      floorMarker = null;
    }
    if (skyCtrl) {
      skyCtrl.dispose();
      skyCtrl = null;
    }
    if (realism) {
      realism.dispose();
      realism = null;
    }
    if (postFX) {
      postFX.dispose();
      postFX = null;
    }
    if (texLib) {
      texLib.disposeAll();
      texLib = null;
    }
    if (carEnv) {
      carEnv.dispose();
      carEnv = null;
    }
    if (canvas) {
      canvas.removeEventListener("webglcontextlost", onContextLost, false);
    }
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    canvasHost.textContent = "";
    canvas = null;
    scene = null;
    camera = null;
  }

  function onContextLost(e) {
    e.preventDefault();
    failTo2D();
  }

  function failTo2D() {
    teardownGPU();
    mode = "2d";
    delete window.Mansion3D;
    document.dispatchEvent(new CustomEvent("mansion:mode", { detail: { mode: "2d" } }));
    const toggle = document.getElementById("mansion-toggle");
    if (toggle) toggle.hidden = true;
  }

  function dropToLowTier() {
    if (!highTier || !gpuActive) return;
    highTier = false;
    if (skyCtrl) skyCtrl.setHighTier(false);
    if (postFX) {
      postFX.dispose();
      postFX = null;
    }
    if (realism) realism.dispose();
    realism = new RoomRealism(renderer, scene, false);
    renderer.setPixelRatio(1.0);
    resizeRenderer();
    mountRoom(currentRoomId);
  }

  // ---- Room Mounting & Walk-Through Navigation ----------------------------
  function updateHud(room) {
    const hasContent = Array.isArray(room.content) && room.content.length > 0;
    if (hasContent) {
      const labelText = (roomHandle && roomHandle.anchors && roomHandle.anchors.plaque && roomHandle.anchors.plaque.label) || (room.content.includes("film") ? "Film" : room.name);
      hudRoomName.hidden = true;
      hudOpenBtn.hidden = false;
      const title = document.createElement("span");
      title.className = "m3d-hud-title";
      title.textContent = room.name;
      const action = document.createElement("span");
      action.className = "m3d-hud-action";
      action.textContent = `Open ${labelText}`;
      hudOpenBtn.replaceChildren(title, action);
      hudOpenBtn.setAttribute("aria-label", `${room.name}. Open ${labelText}`);
      hudOpenBtn.onclick = () => {
        document.dispatchEvent(new CustomEvent("mansion:open", { detail: { room: room.id } }));
      };
    } else {
      hudRoomName.hidden = false;
      hudRoomName.textContent = room.name;
      hudOpenBtn.hidden = true;
      hudOpenBtn.onclick = null;
    }
  }

  // ---- Walkable Room Collision, Safe Spawn & Doorway Walk-In Triggers -----
  function resolveCollision(nx, nz, allowDoorThreshold = true) {
    if (!roomHandle) return { x: nx, z: nz };
    const { w, d } = roomHandle.spec;
    const hw = w * 0.5 - 0.56;
    const hd = d * 0.5 - 0.56;

    let x = nx;
    let z = nz;

    // Allow stepping slightly past wall margin ONLY inside a real doorway opening (handles 1..N doors per wall)
    let inDoorN = false, inDoorS = false, inDoorE = false, inDoorW = false;
    if (allowDoorThreshold && roomHandle.doorTriggers) {
      for (let i = 0; i < roomHandle.doorTriggers.length; i++) {
        const dt = roomHandle.doorTriggers[i];
        if (dt.dir === "n" && Math.abs(x - dt.worldX) < dt.halfW) inDoorN = true;
        if (dt.dir === "s" && Math.abs(x - dt.worldX) < dt.halfW) inDoorS = true;
        if (dt.dir === "e" && Math.abs(z - dt.worldZ) < dt.halfW) inDoorE = true;
        if (dt.dir === "w" && Math.abs(z - dt.worldZ) < dt.halfW) inDoorW = true;
      }
    }

    const minX = inDoorW ? -(w * 0.5 + 0.15) : -hw;
    const maxX = inDoorE ? (w * 0.5 + 0.15) : hw;
    const minZ = inDoorN ? -(d * 0.5 + 0.15) : -hd;
    const maxZ = inDoorS ? (d * 0.5 + 0.15) : hd;

    x = Math.max(minX, Math.min(maxX, x));
    z = Math.max(minZ, Math.min(maxZ, z));

    // Simple per-furniture AABB collision resolution
    const boxes = roomHandle.colliders || [];
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const exMinX = b.minX - PLAYER_RADIUS;
      const exMaxX = b.maxX + PLAYER_RADIUS;
      const exMinZ = b.minZ - PLAYER_RADIUS;
      const exMaxZ = b.maxZ + PLAYER_RADIUS;
      if (x > exMinX && x < exMaxX && z > exMinZ && z < exMaxZ) {
        const pushLeft = x - exMinX;
        const pushRight = exMaxX - x;
        const pushBack = z - exMinZ;
        const pushFront = exMaxZ - z;
        const m = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (m === pushLeft) x = exMinX;
        else if (m === pushRight) x = exMaxX;
        else if (m === pushBack) z = exMinZ;
        else z = exMaxZ;
      }
    }
    return { x, z };
  }

  function pickSpawnPosition(fromRoomId) {
    if (!roomHandle) return { x: 0, z: 0 };
    const { d } = roomHandle.spec;
    const hero = roomHandle.hero;
    let sx = 0;
    let sz = 0;

    const entryDoor = fromRoomId && roomHandle.doorTriggers
      ? roomHandle.doorTriggers.find((tr) => tr.to === fromRoomId)
      : null;

    if (entryDoor) {
      // Entering through a specific door places you right inside THAT door (e.g. returning to Hallway from Living room)
      const inset = (hero && hero.doorInset && hero.doorInset[entryDoor.dir]) || 1.45;
      sx = entryDoor.worldX + entryDoor.nx * inset;
      sz = entryDoor.worldZ + entryDoor.nz * inset;
      // Entering Hallway from the South front door frames portraits + doors + Garden light just inside the threshold
      if (currentRoomId === "foyer" && entryDoor.dir === "s") {
        sx = hero.spawn.x;
        sz = hero.spawn.z;
      }
    } else if (hero && hero.phoneSpawn && camera && camera.aspect < 0.85) {
      sx = hero.phoneSpawn.x;
      sz = hero.phoneSpawn.z;
    } else if (hero && hero.spawn) {
      sx = hero.spawn.x;
      sz = hero.spawn.z;
    } else {
      const boxes = roomHandle.colliders || [];
      const blocked = boxes.some((b) => 0 > b.minX - PLAYER_RADIUS && 0 < b.maxX + PLAYER_RADIUS && 0 > b.minZ - PLAYER_RADIUS && 0 < b.maxZ + PLAYER_RADIUS);
      if (blocked) sz = Math.min(d * 0.30, 2.65);
    }
    return resolveCollision(sx, sz, false);
  }

  function checkDoorwayWalkIn(now) {
    if (walking || !roomHandle || now < doorCooldownUntil) return;
    const triggers = roomHandle.doorTriggers;
    if (!triggers || !triggers.length) return;
    const { w, d } = roomHandle.spec;

    for (let i = 0; i < triggers.length; i++) {
      const tr = triggers[i];
      let entered = false;
      // Trigger when stepping into a room doorway OR onto the outdoor porch steps
      if (typeof tr.triggerZ === "number") {
        if (camZ < tr.triggerZ && Math.abs(camX - tr.worldX) < tr.halfW) entered = true;
      } else if (tr.dir === "n" && camZ < -(d * 0.5 - 0.42) && Math.abs(camX - tr.worldX) < tr.halfW) entered = true;
      else if (tr.dir === "s" && camZ > (d * 0.5 - 0.42) && Math.abs(camX - tr.worldX) < tr.halfW) entered = true;
      else if (tr.dir === "e" && camX > (w * 0.5 - 0.42) && Math.abs(camZ - tr.worldZ) < tr.halfW) entered = true;
      else if (tr.dir === "w" && camX < -(w * 0.5 - 0.42) && Math.abs(camZ - tr.worldZ) < tr.halfW) entered = true;

      if (entered) {
        stepTarget = null;
        keysHeld.clear();
        document.dispatchEvent(new CustomEvent("mansion:goto", { detail: { room: tr.roomId, viaDoor: true } }));
        return;
      }
    }
  }

  function mountRoom(roomId, fromRoomId = null, startYawForDoor = null) {
    const room = roomsById.get(roomId);
    if (!room || !gpuActive) return;

    currentRoomId = room.id;
    const seq = ++roomBuildSeq;

    if (roomHandle) {
      if (roomHandle.pauseMedia) roomHandle.pauseMedia();
      if (realism) realism.detach();
      scene.remove(roomHandle.group);
      roomHandle.dispose();
      roomHandle = null;
    }

    roomHandle = buildRoomScene({
      room,
      M,
      texLib,
      highTier,
      reducedMotion: mediaReduced.matches,
      carEnvMap: carEnv ? carEnv.texture : null,
      isAlive: () => gpuActive && seq === roomBuildSeq,
    });
    roomHandle.applyTheme(isDarkTheme());
    scene.add(roomHandle.group);
    if (realism) realism.attach(roomHandle, isDarkTheme());

    // Outdoor scene provides its own Photo-13 sky & surround; indoor rooms use the flat living picture-window backdrop
    if (skyDome) {
      scene.remove(skyDome);
      skyDome.traverse((obj) => { if (obj.geometry) obj.geometry.dispose(); });
      skyDome = null;
    }
    if (skyCtrl) {
      if (roomHandle.spec && roomHandle.spec.isOutdoor) {
        skyCtrl.setPaused(true);
      } else {
        skyCtrl.ensureStarted();
        skyCtrl.setPaused(false);
        skyDome = skyCtrl.createBackdropRig(roomHandle.spec.w, roomHandle.spec.d);
        scene.add(skyDome);
      }
    }

    // Track first-frame readiness (e.g. wait for 13.webp in Outside before resolving Mansion3D.ready)
    roomAssetsReady = !roomHandle.whenReady;
    if (roomHandle.whenReady) {
      roomHandle.whenReady.then(() => {
        if (gpuActive && seq === roomBuildSeq) {
          roomAssetsReady = true;
        }
      });
    }

    // Place player on clean walkable floor (at the matching entry door when walking from a room, else hero framing spot)
    const sp = pickSpawnPosition(fromRoomId);
    camX = sp.x;
    camZ = sp.z;
    stepTarget = null;
    if (floorMarker) floorMarker.material.opacity = 0;
    doorCooldownUntil = performance.now() + 700;

    // Face the room's hero target (or down the bright Hallway when returning from a branch room)
    const useReturnSouth = Boolean(
      fromRoomId === "garden" && roomHandle.hero && roomHandle.hero.returnSouthTarget
    );
    const useReturnTarget = Boolean(
      !useReturnSouth && fromRoomId && fromRoomId !== "outside" && roomHandle.hero && roomHandle.hero.returnTarget
    );
    const usePhoneTarget = Boolean(
      !fromRoomId && camera && camera.aspect < 0.85 && roomHandle.hero && roomHandle.hero.phoneTarget
    );
    const lookTarget = useReturnSouth
      ? roomHandle.hero.returnSouthTarget
      : (useReturnTarget
        ? roomHandle.hero.returnTarget
        : (usePhoneTarget ? roomHandle.hero.phoneTarget : (roomHandle.hero ? roomHandle.hero.target : null)));
    const heroLook = lookTarget
      ? computeLookAngles(camX, camZ, lookTarget)
      : { yaw: 0, pitch: 0 };

    cursorOffsetYaw = 0;
    cursorOffsetPitch = 0;
    if (fromRoomId && startYawForDoor !== null && !mediaReduced.matches) {
      const diff = ((heroLook.yaw - startYawForDoor + 540) % 360) - 180;
      baseYaw = startYawForDoor;
      curYaw = startYawForDoor;
      basePitch = 0;
      curPitch = 0;
      autoTurn = Math.abs(diff) > 1.5 || Math.abs(heroLook.pitch) > 1.0
        ? {
            fromYaw: startYawForDoor,
            toYaw: startYawForDoor + diff,
            fromPitch: 0,
            toPitch: heroLook.pitch,
            elapsed: 0,
            duration: 0.78,
            refX: null,
            refY: null,
          }
        : null;
      if (!autoTurn) {
        baseYaw = curYaw = heroLook.yaw;
        basePitch = curPitch = heroLook.pitch;
      }
    } else {
      autoTurn = null;
      baseYaw = curYaw = heroLook.yaw;
      basePitch = curPitch = heroLook.pitch;
    }

    if (camera) {
      camera.position.set(camX, EYE_HEIGHT, camZ);
      camera.rotation.set(curPitch * DEG2RAD, -curYaw * DEG2RAD, 0, "YXZ");
      camera.updateMatrixWorld();
    }

    updateHud(room);
    rebuildOverlayButtons();
    projectOverlayButtons();
    perfGraceFrames = Math.max(perfGraceFrames, 8);

    // First visit: shaders build in the background and the last picture stays up, instead of a frozen page
    if (realism) {
      compilingSeq = seq;
      const done = () => { if (compilingSeq === seq) compilingSeq = 0; };
      realism.compile(camera).then(done, done);
      window.setTimeout(done, 6000);
    }
  }

  function goToRoom(nextId, viaDoor = false) {
    const target = roomsById.get(nextId);
    if (!target) return;

    const prev = roomsById.get(currentRoomId);
    if (mode !== "3d" || !gpuActive) {
      currentRoomId = target.id;
      return;
    }

    const seq = ++navSeq;
    const sharedDoor = (viaDoor && prev && Array.isArray(prev.doors))
      ? prev.doors.find((d) => d.to === target.id)
      : null;

    // First load, #room-… links, header links, 2D map jumps (no shared door), or reduced motion:
    // land immediately on the room's clear floor spot already facing the hero.
    if (!sharedDoor || !prev || prev.id === target.id || mediaReduced.matches) {
      autoTurn = null;
      curZ = 0;
      targetZ = 0;
      stepTarget = null;
      walking = false;
      stage.classList.remove("is-walking");
      mountRoom(target.id, sharedDoor ? prev.id : null, null);
      return;
    }

    // Walking in through a shared door:
    // 1) Open the front door (inward swing + light spill) or sliding pocket door (~450 ms) BEFORE rendering the next room
    // 2) Glide through the open doorway
    // 3) Mount the next room and slide/swing the twin door closed behind you
    const travelYaw = DIR_YAW[sharedDoor.dir] ?? 0;
    const doorAnchor = roomHandle && roomHandle.anchors && Array.isArray(roomHandle.anchors.doorways)
      ? roomHandle.anchors.doorways.find((d) => d.roomId === target.id)
      : null;
    const faceAng = doorAnchor
      ? computeLookAngles(camX, camZ, doorAnchor.worldPos)
      : { yaw: travelYaw, pitch: 0 };

    autoTurn = null;
    const diff = ((faceAng.yaw - baseYaw + 540) % 360) - 180;
    baseYaw += diff;
    basePitch = Math.max(-8, Math.min(12, faceAng.pitch));
    cursorOffsetYaw = 0;
    cursorOffsetPitch = 0;
    edgeYawVel = 0;
    edgePitchVel = 0;
    keysHeld.clear();
    stepTarget = null;
    walking = true;

    if (roomHandle && roomHandle.startDoorOpen) {
      roomHandle.startDoorOpen(target.id);
      if (realism) realism.wake(1500);
    }

    // Step forward through the open doorway once leaves/door have opened clearly
    window.setTimeout(() => {
      if (seq !== navSeq || mode !== "3d" || !gpuActive) return;
      targetZ = 1.15;
      stage.classList.add("is-walking");
    }, 280);

    // Mount the next room only after the door has opened (~520 ms), then close the twin door behind
    window.setTimeout(() => {
      if (seq !== navSeq || mode !== "3d" || !gpuActive) return;
      mountRoom(target.id, prev.id, travelYaw);
      if (roomHandle && roomHandle.startDoorClose) {
        roomHandle.startDoorClose(prev.id);
      }
      curZ = -0.45;
      targetZ = 0;
      walking = false;
      stage.classList.remove("is-walking");
    }, 520);
  }

  // ---- Main Render Loop (stops when hidden, overlay open, or 2D) ----------
  function shouldRender() {
    return gpuActive && mode === "3d" && !document.hidden && !isPanelOpen();
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (skyCtrl) skyCtrl.setPaused(true);
  }

  function scheduleLoop() {
    if (!shouldRender()) {
      stopLoop();
      return;
    }
    if (skyCtrl) skyCtrl.setPaused(false);
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    rafId = 0;
    if (!shouldRender()) {
      if (skyCtrl) skyCtrl.setPaused(true);
      return;
    }

    if (compilingSeq) {
      lastTs = now;
      rafId = requestAnimationFrame(tick);
      return;
    }

    const frameStart = performance.now();
    const frameGap = now - lastTs;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    elapsedSec += dt;

    // Door-entry smooth turn toward room hero (<1s cubic ease-out, cancelled immediately by any input)
    if (autoTurn && !walking) {
      autoTurn.elapsed += dt;
      const u = Math.min(1, autoTurn.elapsed / autoTurn.duration);
      const ease = 1 - Math.pow(1 - u, 3);
      baseYaw = autoTurn.fromYaw + (autoTurn.toYaw - autoTurn.fromYaw) * ease;
      basePitch = autoTurn.fromPitch + (autoTurn.toPitch - autoTurn.fromPitch) * ease;
      curYaw = baseYaw;
      curPitch = basePitch;
      curZ += (targetZ - curZ) * (1 - Math.exp(-9.0 * dt));
      if (u >= 1) autoTurn = null;
    } else {
      // Continuous eased edge-pan integration (fine pointer only, never mid-walk/overlay/hover/reduced)
      if (!mediaReduced.matches && !walking && !dragged && !overInteractiveBtn && mediaFineHover.matches) {
        if (edgeYawVel !== 0) {
          baseYaw += edgeYawVel * dt;
        }
        if (edgePitchVel !== 0) {
          basePitch = clampPitch(basePitch + edgePitchVel * dt);
        }
      }

      // Smooth camera easing (instant under reduced motion)
      const wantYaw = baseYaw + (edgeYawVel === 0 ? cursorOffsetYaw : 0);
      const wantPitch = clampPitch(basePitch + (edgePitchVel === 0 ? cursorOffsetPitch : 0));

      if (mediaReduced.matches) {
        curYaw = wantYaw;
        curPitch = wantPitch;
        curZ = targetZ;
      } else {
        const k = 1 - Math.exp(-10.5 * dt);
        curYaw += (wantYaw - curYaw) * k;
        curPitch += (wantPitch - curPitch) * k;
        curZ += (targetZ - curZ) * (1 - Math.exp(-9.0 * dt));
      }
    }

    // Apply camera orientation & walkable movement (WASD / ArrowUp-Down + Floor Click/Tap Step)
    const yawRad = -curYaw * DEG2RAD;
    const pitchRad = curPitch * DEG2RAD;
    camera.rotation.set(pitchRad, yawRad, 0, "YXZ");
    const fwdX = -Math.sin(yawRad);
    const fwdZ = -Math.cos(yawRad);
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);

    if (!walking && roomHandle) {
      let moveF = 0;
      let moveR = 0;
      if (keysHeld.has("w") || keysHeld.has("arrowup")) moveF += 1;
      if (keysHeld.has("s") || keysHeld.has("arrowdown")) moveF -= 1;
      if (keysHeld.has("d")) moveR += 1;
      if (keysHeld.has("a")) moveR -= 1;

      if (moveF !== 0 || moveR !== 0) {
        stepTarget = null;
        if (floorMarker) floorMarker.material.opacity = 0;
        const len = Math.hypot(moveF, moveR) || 1;
        const stepFwd = (moveF / len) * WALK_SPEED * dt;
        const stepSide = (moveR / len) * STRAFE_SPEED * dt;
        const nx = camX + fwdX * stepFwd + rightX * stepSide;
        const nz = camZ + fwdZ * stepFwd + rightZ * stepSide;
        const r1 = resolveCollision(nx, camZ, true);
        const r2 = resolveCollision(r1.x, nz, true);
        camX = r2.x;
        camZ = r2.z;
        checkDoorwayWalkIn(now);
      } else if (stepTarget) {
        const dx = stepTarget.x - camX;
        const dz = stepTarget.z - camZ;
        const dist = Math.hypot(dx, dz);
        if (mediaReduced.matches || dist < 0.06) {
          const snapped = resolveCollision(stepTarget.x, stepTarget.z, true);
          camX = snapped.x;
          camZ = snapped.z;
          stepTarget = null;
          if (floorMarker) floorMarker.material.opacity = 0;
        } else {
          const step = Math.min(dist, Math.max(1.2, dist * 3.8) * dt);
          const next = resolveCollision(camX + (dx / dist) * step, camZ + (dz / dist) * step, true);
          camX = next.x;
          camZ = next.z;
          if (floorMarker) {
            floorMarker.position.set(stepTarget.x, 0.014, stepTarget.z);
            floorMarker.material.opacity = Math.min(0.65, dist * 0.45);
          }
        }
        checkDoorwayWalkIn(now);
      } else if (floorMarker && floorMarker.material.opacity > 0.01) {
        floorMarker.material.opacity *= 0.85;
      }
    }

    camera.position.set(camX + fwdX * curZ, EYE_HEIGHT, camZ + fwdZ * curZ);
    camera.updateMatrixWorld();

    // Retractable sky shutters open smoothly when pitching up past 14 degrees
    const skyOpen = Math.max(0, Math.min(1, (curPitch - 14) / 28));
    if (skyCtrl && !(roomHandle && roomHandle.spec && roomHandle.spec.isOutdoor)) skyCtrl.update(dt);

    if (roomHandle) {
      roomHandle.updateFrame(elapsedSec, skyOpen, mediaReduced.matches, camera, stage.clientHeight || 600);
    }

    if (realism) realism.update();
    if (highTier && postFX) {
      postFX.setSun(realism && realism.sun, realism ? realism.isDark : false, roomHandle && roomHandle.spec);
      postFX.render();
    } else {
      renderer.render(scene, camera);
    }

    projectOverlayButtons();

    // Resolve Mansion3D.ready ONLY after the first ready room frame has rendered, then load deferred/neighbour assets
    if (roomAssetsReady) {
      if (!firstFrameNotified) {
        firstFrameNotified = true;
        if (typeof onFirstFrame === "function") onFirstFrame();
      }
      if (deferredTriggeredFor !== roomBuildSeq) {
        deferredTriggeredFor = roomBuildSeq;
        if (roomHandle && typeof roomHandle.loadDeferredAssets === "function") {
          roomHandle.loadDeferredAssets();
        }
        const curRoom = roomsById.get(currentRoomId);
        if (curRoom) preloadNeighbourPhotos(curRoom);
      }
    }

    // Auto-drop the quality tier when frames stay slow. The gap between frames also counts the GPU;
    // 42 ms leaves phones capped at 30 fps alone, and gaps over 250 ms are a throttled tab, not a slow one
    const frameMs = frameGap > 250 ? performance.now() - frameStart : frameGap;
    if (perfGraceFrames > 0) {
      perfGraceFrames--;
    } else if (now >= autoDropReadyAt) {
      emaFrameMs = emaFrameMs * 0.92 + frameMs * 0.08;
      recentFrameMs.push(frameMs);
      if (recentFrameMs.length > 60) recentFrameMs.shift();

      if (highTier) {
        if (emaFrameMs > 20 && dprCap > 1 && renderer.getPixelRatio() > 1) {            // first a slightly softer picture, only then fewer effects
          slowFrames++;
          if (slowFrames >= 40) {
            slowFrames = 0;
            emaFrameMs = 16;
            dprCap = Math.max(1, renderer.getPixelRatio() - 0.25);
            resizeRenderer();
          }
        } else if (emaFrameMs > 42) {
          slowFrames++;
          if (slowFrames >= 45) {
            slowFrames = 0;
            dropToLowTier();
          }
        } else {
          slowFrames = Math.max(0, slowFrames - 2);
        }
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  // ---- Header Height, Portrait FOV & Resize Handling ----------------------
  function syncHeaderHeight() {
    if (!siteHeader) return;
    const hh = Math.ceil(siteHeader.getBoundingClientRect().height);
    if (hh > 0) stage.style.setProperty("--m3d-header-h", `${hh}px`);
  }

  function computeFov(aspect) {
    if (aspect >= 1) return 58;
    // Widen vertical FOV on portrait phones so horizontal framing stays close to landscape
    const targetTanHalfH = Math.tan(34 * DEG2RAD);
    const vFov = (2 * Math.atan(targetTanHalfH / Math.max(aspect, 0.42))) / DEG2RAD;
    return Math.min(88, Math.max(60, vFov));
  }

  function resizeRenderer() {
    syncHeaderHeight();
    if (!gpuActive || !renderer || !camera) return;
    const w = Math.max(280, stage.clientWidth || window.innerWidth);
    const h = Math.max(280, stage.clientHeight || 420);
    const dpr = Math.min(window.devicePixelRatio || 1, highTier ? dprCap : 1.0);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = computeFov(w / h);
    camera.updateProjectionMatrix();
    if (postFX) postFX.setSize(w, h, dpr);
    perfGraceFrames = Math.max(perfGraceFrames, 4);
  }

  const ro = "ResizeObserver" in window ? new ResizeObserver(resizeRenderer) : null;
  if (ro) {
    ro.observe(stage);
    if (siteHeader) ro.observe(siteHeader);
  }
  syncHeaderHeight();
  window.addEventListener("resize", resizeRenderer, { passive: true });

  // ---- Pointer Controls: Edge Pan + Center Look + 360 Touch/Mouse Drag ----
  function clearEdgePan() {
    edgeYawVel = 0;
    edgePitchVel = 0;
  }

  function updateEdgePan(clientX, clientY) {
    if (!mediaFineHover.matches || mediaReduced.matches || isPanelOpen() || walking || dragged || overInteractiveBtn) {
      clearEdgePan();
      return;
    }

    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      clearEdgePan();
      return;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || x > rect.width || y < 0 || y > rect.height) {
      clearEdgePan();
      return;
    }

    const bandX = Math.max(EDGE_BAND_MIN_PX, rect.width * EDGE_BAND_RATIO);
    const bandY = Math.max(EDGE_BAND_MIN_PX, rect.height * EDGE_BAND_RATIO);

    // Horizontal edge pan (unlimited yaw)
    let rawX = 0;
    if (x < bandX) {
      rawX = -(1 - x / bandX);
    } else if (x > rect.width - bandX) {
      rawX = (x - (rect.width - bandX)) / bandX;
    }

    // Vertical edge pan (top pitches UP toward sky, bottom pitches DOWN)
    let rawY = 0;
    if (y < bandY) {
      rawY = 1 - y / bandY;
    } else if (y > rect.height - bandY) {
      rawY = -((y - (rect.height - bandY)) / bandY);
    }

    // Quadratic smooth ease from 0 at inner band edge to full at screen edge
    edgeYawVel = Math.sign(rawX) * rawX * rawX * EDGE_YAW_DPS;
    edgePitchVel = Math.sign(rawY) * rawY * rawY * EDGE_PITCH_DPS;

    // Gentle center look parallax only when outside the edge bands
    if (rawX === 0 && rawY === 0) {
      const nx = x / rect.width - 0.5;
      const ny = y / rect.height - 0.5;
      cursorOffsetYaw = nx * 16;
      cursorOffsetPitch = -ny * 10;
    } else {
      cursorOffsetYaw = 0;
      cursorOffsetPitch = 0;
    }
  }

  stage.addEventListener("pointerdown", (e) => {
    if (mode !== "3d" || isPanelOpen()) return;
    cancelAutoTurn();
    if (e.target && e.target.closest("button, a, input")) return;
    dragPointerId = e.pointerId;
    dragStartX = dragLastX = e.clientX;
    dragStartY = dragLastY = e.clientY;
    dragged = false;
    clearEdgePan();
  });

  stage.addEventListener("pointermove", (e) => {
    if (mode !== "3d" || isPanelOpen()) return;

    if (dragPointerId === e.pointerId) {
      const dx = e.clientX - dragLastX;
      const dy = e.clientY - dragLastY;
      dragLastX = e.clientX;
      dragLastY = e.clientY;

      if (!dragged && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 6) {
        dragged = true;
        stage.classList.add("is-dragging");
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (dragged) {
        baseYaw -= dx * 0.28;
        basePitch = clampPitch(basePitch + dy * 0.24);
        cursorOffsetYaw = 0;
        cursorOffsetPitch = 0;
      }
      return;
    }

    if (e.pointerType === "mouse") {
      if (autoTurn) {
        if (autoTurn.refX === null) {
          autoTurn.refX = e.clientX;
          autoTurn.refY = e.clientY;
        } else if (Math.hypot(e.clientX - autoTurn.refX, e.clientY - autoTurn.refY) >= 6) {
          cancelAutoTurn();
        }
      }
      const onBtn = Boolean(e.target && e.target.closest("button, a"));
      overInteractiveBtn = onBtn;
      if (!onBtn && roomHandle) {
        const hit = raycastFrameHit(e.clientX, e.clientY);
        const doorHit = hit ? null : raycastDoorHit(e.clientX, e.clientY);
        const panelHit = (hit || doorHit) ? null : raycastPanelHit(e.clientX, e.clientY);
        stage.classList.toggle("is-hover-frame", Boolean(hit || doorHit || panelHit));
        const hitFrame = hit && roomHandle.anchors.frames.find((f) => (hit.groupId ? f.groupId === hit.groupId : f.index === hit.index));
        setPrompt(hitFrame ? (hitFrame.caption || hitFrame.alt) : doorHit ? doorPrompt(doorHit.roomId) : panelHit && roomHandle.anchors.plaque ? `Open ${roomHandle.anchors.plaque.label}` : "");
        if (hit) {
          overInteractiveBtn = true;
          clearEdgePan();
          if (roomHandle.setDoorHighlight) roomHandle.setDoorHighlight(null, false);
          if (roomHandle.setAccentOutline) roomHandle.setAccentOutline(false);
          if (hit.groupId) roomHandle.setGroupHighlight(hit.groupId, true);
          else roomHandle.setFrameHighlight(hit.index, true);
          return;
        } else {
          roomHandle.setFrameHighlight(-1, false);
          if (doorHit) {
            overInteractiveBtn = true;
            clearEdgePan();
            if (roomHandle.setAccentOutline) roomHandle.setAccentOutline(false);
            if (roomHandle.setDoorHighlight) roomHandle.setDoorHighlight(doorHit.roomId, true);
            return;
          }
          if (roomHandle.setDoorHighlight) roomHandle.setDoorHighlight(null, false);
          if (panelHit) {
            overInteractiveBtn = true;
            clearEdgePan();
            if (roomHandle.setAccentOutline) roomHandle.setAccentOutline(true);
            return;
          }
          if (roomHandle.setAccentOutline) roomHandle.setAccentOutline(false);
        }
      } else {
        stage.classList.remove("is-hover-frame");
      }
      updateEdgePan(e.clientX, e.clientY);
    }
  });

  function tryFloorStep(clientX, clientY) {
    if (!gpuActive || !camera || !roomHandle || !roomHandle.floorMesh || walking) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndcPointer, camera);

    const hits = raycaster.intersectObject(roomHandle.floorMesh, false);
    if (!hits.length) return;
    const pt = hits[0].point;
    // Stay cleanly inside the room floor so stray taps near a wall/phone edge never trigger a doorway exit
    const safe = resolveCollision(pt.x, pt.z, false);
    if (mediaReduced.matches) {
      camX = safe.x;
      camZ = safe.z;
      stepTarget = null;
      if (floorMarker) floorMarker.material.opacity = 0;
    } else {
      stepTarget = safe;
      if (floorMarker) {
        floorMarker.position.set(safe.x, 0.014, safe.z);
        floorMarker.material.opacity = 0.65;
      }
    }
  }

  function endDrag(e) {
    if (dragPointerId !== e.pointerId) return;
    const wasTap = !dragged && e.type === "pointerup";
    dragPointerId = null;
    dragged = false;
    stage.classList.remove("is-dragging");
    try { stage.releasePointerCapture(e.pointerId); } catch (err) {}
    if (wasTap && !(e.target && e.target.closest("button, a, input"))) {
      // Clicking/tapping a 3D frame mesh directly works identically to its DOM button
      const hit = raycastFrameHit(e.clientX, e.clientY);
      if (hit && roomHandle && Array.isArray(roomHandle.anchors.frames)) {
        const matchBtn = overlayButtons.find((b) =>
          b.isFrame && b.frameData && (hit.groupId ? b.frameData.groupId === hit.groupId : b.frameData.index === hit.index)
        );
        const room = roomsById.get(currentRoomId);
        if (matchBtn && (matchBtn.frameData.isGroup || roomOpensPanelOnPhotoClick(room))) {
          openRoomPanelFromPhotos(matchBtn.el);
          return;
        }
        if (matchBtn && matchBtn.frameData) {
          openFrameInLoupe(matchBtn.frameData, matchBtn.el);
          return;
        }
      }
      const doorHit = raycastDoorHit(e.clientX, e.clientY);
      if (doorHit && doorHit.roomId) {
        document.dispatchEvent(new CustomEvent("mansion:goto", { detail: { room: doorHit.roomId, viaDoor: true } }));
        return;
      }
      const panelHit = raycastPanelHit(e.clientX, e.clientY);
      if (panelHit) {
        document.dispatchEvent(new CustomEvent("mansion:open", { detail: { room: panelHit } }));
        return;
      }
      tryFloorStep(e.clientX, e.clientY);
    }
  }

  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("pointerleave", () => {
    overInteractiveBtn = false;
    stage.classList.remove("is-hover-frame");
    setPrompt("");
    if (roomHandle) {
      roomHandle.setFrameHighlight(-1, false);
      if (roomHandle.setDoorHighlight) roomHandle.setDoorHighlight(null, false);
      if (roomHandle.setAccentOutline) roomHandle.setAccentOutline(false);
    }
    clearEdgePan();
    if (dragPointerId === null) {
      cursorOffsetYaw = 0;
      cursorOffsetPitch = 0;
    }
  });
  document.addEventListener("mouseleave", clearEdgePan);
  window.addEventListener("blur", () => {
    clearEdgePan();
    keysHeld.clear();
  });

  function turnBy(deg) {
    cancelAutoTurn();
    baseYaw += deg;
    cursorOffsetYaw = 0;
  }

  function toggleSkyLook() {
    cancelAutoTurn();
    basePitch = basePitch > 34 ? 0 : 60;
    cursorOffsetPitch = 0;
  }

  // ---- Keyboard Movement (WASD / ArrowUp-Down) & Look (ArrowLeft-Right) ----
  document.addEventListener("keydown", (e) => {
    if (mode !== "3d" || isPanelOpen()) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (document.querySelector('dialog[open], [role="dialog"]:not([hidden])')) return;

    const k = e.key.toLowerCase();
    if (k === "arrowleft") {
      e.preventDefault();
      turnBy(-28);
    } else if (k === "arrowright") {
      e.preventDefault();
      turnBy(28);
    } else if (k === "arrowup" || k === "arrowdown") {
      cancelAutoTurn();
      e.preventDefault();
      keysHeld.add(k);
    } else if (k === "w" || k === "a" || k === "s" || k === "d") {
      cancelAutoTurn();
      keysHeld.add(k);
    }
  });

  document.addEventListener("keyup", (e) => {
    keysHeld.delete(e.key.toLowerCase());
  });

  // ---- Live Theme, Visibility & Panel-Open Observers ----------------------
  function syncTheme() {
    if (!gpuActive) return;
    const dark = isDarkTheme();
    if (scene) scene.background.setHex(dark ? 0x101824 : 0xcfe4f5);
    if (skyCtrl) skyCtrl.setDarkTheme(dark);
    if (roomHandle) roomHandle.applyTheme(dark);
    if (realism) realism.themed(dark);
  }

  const rootObs = new MutationObserver((mutations) => {
    let themeChanged = false;
    let panelChanged = false;
    for (const m of mutations) {
      if (m.attributeName === "data-theme" || m.attributeName === "data-palette") themeChanged = true;
      if (m.attributeName === "class") panelChanged = true;
    }
    if (themeChanged) syncTheme();
    if (panelChanged) {
      if (isPanelOpen()) {
        clearEdgePan();
        if (roomHandle && roomHandle.pauseMedia) roomHandle.pauseMedia();
        stopLoop();
      } else if (mode === "3d" && gpuActive) {
        if (roomHandle && roomHandle.resumeMedia) roomHandle.resumeMedia();
        scheduleLoop();
      }
    }
  });
  rootObs.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-palette", "class"] });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearEdgePan();
      keysHeld.clear();
      if (roomHandle && roomHandle.pauseMedia) roomHandle.pauseMedia();
      stopLoop();
    } else if (mode === "3d" && gpuActive && !isPanelOpen()) {
      if (roomHandle && roomHandle.resumeMedia) roomHandle.resumeMedia();
      scheduleLoop();
    }
  });

  // ---- Public Controller Methods Driven by Thin Loader (mansion-3d.js) ----
  function setMode(nextMode) {
    if (nextMode !== "3d" && nextMode !== "2d") return;
    if (nextMode === "2d") {
      mode = "2d";
      teardownGPU();
      return;
    }

    if (mode === "3d" && gpuActive) return;
    mode = "3d";
    if (M.current && roomsById.has(M.current)) {
      currentRoomId = M.current;
    }
    if (!initGPU()) return;
    mountRoom(currentRoomId);
    scheduleLoop();
  }

  function handleOpen() {
    cancelAutoTurn();
    clearEdgePan();
    if (roomHandle && roomHandle.pauseMedia) roomHandle.pauseMedia();
    stopLoop();
  }

  function handleClose() {
    if (mode !== "3d" || !gpuActive) return;
    if (roomHandle && roomHandle.resumeMedia) roomHandle.resumeMedia();
    scheduleLoop();
  }

  function stats() {
    const avg = recentFrameMs.length
      ? recentFrameMs.reduce((a, b) => a + b, 0) / recentFrameMs.length
      : emaFrameMs;
    return {
      tier: highTier ? "high" : "low",
      avgFrameMs: Number(avg.toFixed(2)),
      emaFrameMs: Number(emaFrameMs.toFixed(2)),
      room: currentRoomId,
      gpuActive,
    };
  }

  return {
    setMode,
    goToRoom,
    handleOpen,
    handleClose,
    stats,
  };
}
