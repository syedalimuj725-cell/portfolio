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
   - Live #cortex-canvas CanvasTexture on Living Room mantle + open/close handoff
   - Full GPU resource disposal when leaving 3D; context-loss -> 2D fallback
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";
import { TextureLibrary } from "./textures.js";
import { MansionPostFX } from "./ssao.js";
import { SkyController } from "./sky.js";
import { buildRoomScene } from "./rooms-builder.js";

const DIRS = [
  { key: "n", dx: 0, dy: -1, yawDeg: 0 },
  { key: "e", dx: 1, dy: 0, yawDeg: 90 },
  { key: "s", dx: 0, dy: 1, yawDeg: 180 },
  { key: "w", dx: -1, dy: 0, yawDeg: -90 },
];

const DEG2RAD = Math.PI / 180;
const EYE_HEIGHT = 1.60;
const PLAYER_RADIUS = 0.44;
const WALK_SPEED = 3.2;
const STRAFE_SPEED = 2.6;
const EDGE_BAND_RATIO = 0.12;
const EDGE_BAND_MIN_PX = 48;
const EDGE_YAW_DPS = 74;
const EDGE_PITCH_DPS = 44;

export function createMansionEngine({ mount, M }) {
  const root = document.documentElement;
  const mediaReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mediaFineHover = window.matchMedia("(hover: hover) and (pointer: fine)");
  const mediaCoarse = window.matchMedia("(pointer: coarse)");

  const roomsById = new Map();
  M.rooms.forEach((r) => roomsById.set(r.id, r));

  // ---- Living Room Cortex DOM Handoff Anchor ------------------------------
  const cortexStageEl = document.querySelector("figure.cortex-stage");
  const cortexCanvas = document.getElementById("cortex-canvas");
  let cortexAnchor = null;
  if (cortexStageEl && cortexStageEl.parentNode) {
    cortexAnchor = document.createComment("mansion-cortex-home");
    cortexStageEl.parentNode.insertBefore(cortexAnchor, cortexStageEl);
  }

  // ---- Persistent Stage DOM Shell (canvas aria-hidden + accessible DOM overlay) ----
  mount.textContent = "";

  const stage = document.createElement("div");
  stage.className = "m3d-stage";

  // Live-sized invisible host keeps #cortex-canvas intersecting viewport when sampled on mantle
  const cortexFeeder = document.createElement("div");
  cortexFeeder.className = "m3d-cortex-feeder";
  cortexFeeder.setAttribute("aria-hidden", "true");
  stage.appendChild(cortexFeeder);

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
  hudOpenBtn.className = "m3d-hud-btn m3d-hud-btn-accent";
  hudOpenBtn.hidden = true;
  hudLeft.appendChild(hudOpenBtn);

  const hudNav = document.createElement("div");
  hudNav.className = "m3d-hud-group";

  function makeHudBtn(symbol, ariaLabel, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "m3d-hud-btn";
    b.textContent = symbol;
    b.setAttribute("aria-label", ariaLabel);
    b.addEventListener("click", onClick);
    return b;
  }

  hudNav.appendChild(makeHudBtn("←", "Turn left", () => turnBy(-45)));
  hudNav.appendChild(makeHudBtn("↑", "Look up at sky", () => toggleSkyLook()));
  hudNav.appendChild(makeHudBtn("→", "Turn right", () => turnBy(45)));

  hud.append(hudLeft, hudNav);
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
  let skyCtrl = null;
  let skyDome = null;
  let roomHandle = null;
  let roomBuildSeq = 0;
  let cortexTexture = null;
  let cortexFeeding = false;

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

  // Neighbour image preloader cache
  const preloadedUrls = new Set();

  function isDarkTheme() {
    const t = root.getAttribute("data-theme");
    if (t === "light") return false;
    if (t === "dark") return true;
    const pal = root.getAttribute("data-palette");
    if (pal === "pier-dusk" || pal === "teal-sky") return false;
    return true;
  }

  function isLivingRoom(id) {
    return id === "living" || id === "living-room";
  }

  function isPanelOpen() {
    return root.classList.contains("mansion-panel-open") || Boolean(loupeEl && loupeEl.open);
  }

  // ---- Reuse Existing Fullscreen Photo Lightbox (#loupe) for Gallery Frames & Portrait Sets ----
  function openFrameSetInLoupe(items, startIdx, triggerBtn) {
    if (!loupeEl || !Array.isArray(items) || !items.length) return;
    clearEdgePan();
    keysHeld.clear();
    stepTarget = null;

    let cur = Math.max(0, Math.min(items.length - 1, startIdx || 0));
    const lImg = document.getElementById("loupe-img");
    const lCode = document.getElementById("loupe-code");
    const lMeta = document.getElementById("loupe-meta");
    const lPrev = document.getElementById("loupe-prev");
    const lNext = document.getElementById("loupe-next");

    function renderSetItem() {
      const it = items[cur];
      if (!it) return;
      if (lImg) {
        lImg.src = it.src;
        lImg.alt = it.alt || "Portrait";
      }
      if (lCode) lCode.textContent = `PORTRAITS · ${cur + 1} / ${items.length}`;
      if (lMeta) lMeta.textContent = it.alt || "Syed Ali Mujtaba";
      if (lPrev) lPrev.disabled = items.length < 2;
      if (lNext) lNext.disabled = items.length < 2;
    }

    const step = (delta) => {
      cur = (cur + delta + items.length) % items.length;
      renderSetItem();
    };
    const onPrev = (e) => { e.preventDefault(); e.stopImmediatePropagation(); step(-1); };
    const onNext = (e) => { e.preventDefault(); e.stopImmediatePropagation(); step(1); };
    const onKey = (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); e.stopImmediatePropagation(); step(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); e.stopImmediatePropagation(); step(1); }
    };

    if (lPrev) lPrev.addEventListener("click", onPrev, true);
    if (lNext) lNext.addEventListener("click", onNext, true);
    loupeEl.addEventListener("keydown", onKey, true);

    loupeEl.addEventListener("close", () => {
      if (lPrev) lPrev.removeEventListener("click", onPrev, true);
      if (lNext) lNext.removeEventListener("click", onNext, true);
      loupeEl.removeEventListener("keydown", onKey, true);
      if (triggerBtn && triggerBtn.isConnected && triggerBtn.tabIndex === 0) {
        triggerBtn.focus({ preventScroll: true });
      }
      scheduleLoop();
    }, { once: true });

    renderSetItem();
    stopLoop();
    if (typeof loupeEl.showModal === "function" && !loupeEl.open) {
      loupeEl.showModal();
    }
  }

  function openFrameInLoupe(frame, triggerBtn) {
    if (!loupeEl || !frame || !frame.src) return;
    clearEdgePan();
    keysHeld.clear();
    stepTarget = null;

    const filmFrames = Array.isArray(window.FILM_FRAMES) ? window.FILM_FRAMES : [];
    const filmIdx = filmFrames.findIndex((f) => f && f.src === frame.src);

    const onClose = () => {
      if (triggerBtn && triggerBtn.isConnected && triggerBtn.tabIndex === 0) {
        triggerBtn.focus({ preventScroll: true });
      }
      scheduleLoop();
    };
    loupeEl.addEventListener("close", onClose, { once: true });

    if (filmIdx >= 0) {
      const triggers = document.querySelectorAll("#contact-sheet .film-trigger");
      if (triggers[filmIdx]) {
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

  function clampPitch(p) {
    return Math.max(-22, Math.min(74, p));
  }

  function preloadNeighbourPhotos(room) {
    if (!room || !M.neighbour) return;
    DIRS.forEach((d) => {
      const nb = M.neighbour(room.id, d.key);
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
  }

  // ---- Cortex Handoff (Mantle CanvasTexture <-> Living Room Overlay) ------
  function restoreCortexHome() {
    cortexFeeding = false;
    if (!cortexStageEl || !cortexAnchor || !cortexAnchor.parentNode) return;
    if (cortexStageEl.parentNode !== cortexAnchor.parentNode || cortexStageEl.classList.contains("m3d-is-feeding")) {
      cortexStageEl.classList.remove("m3d-is-feeding");
      cortexAnchor.parentNode.insertBefore(cortexStageEl, cortexAnchor.nextSibling);
      requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    }
  }

  function startCortexFeed() {
    if (!cortexStageEl || !cortexCanvas || mode !== "3d" || isPanelOpen() || walking) return;
    if (!isLivingRoom(currentRoomId)) return;
    if (cortexStageEl.parentNode !== cortexFeeder) {
      cortexStageEl.classList.add("m3d-is-feeding");
      cortexFeeder.appendChild(cortexStageEl);
    }
    cortexFeeding = true;

    // Ensure our rAF runs AFTER cortex-brain.js's rAF so preserveDrawingBuffer:false stays populated
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    requestAnimationFrame(() => {
      if (!gpuActive || mode !== "3d") return;
      if (mediaReduced.matches) {
        // Trigger a single fresh still draw right before capturing into CanvasTexture
        window.dispatchEvent(new Event("resize"));
        if (cortexTexture) cortexTexture.needsUpdate = true;
      }
      scheduleLoop();
    });
  }

  // ---- Accessible DOM Button Overlay (Doorways + Room Plaque) -------------
  function rebuildOverlayButtons() {
    overlay.textContent = "";
    overlayButtons = [];
    if (!roomHandle) return;

    roomHandle.anchors.doorways.forEach((dw) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "m3d-spot m3d-spot-door";
      btn.setAttribute("aria-label", `Enter ${dw.name}`);

      const dirTag = document.createElement("span");
      dirTag.className = "m3d-spot-kicker";
      dirTag.textContent = "Door";
      const label = document.createElement("span");
      label.className = "m3d-spot-label";
      label.textContent = dw.name;
      btn.append(dirTag, label);

      btn.addEventListener("click", () => {
        document.dispatchEvent(new CustomEvent("mansion:goto", { detail: { room: dw.roomId } }));
      });
      btn.addEventListener("focus", () => {
        faceWorldPoint(dw.worldPos);
      });
      overlay.appendChild(btn);
      overlayButtons.push({ el: btn, worldPos: dw.worldPos });
    });

    if (roomHandle.anchors.plaque) {
      const pl = roomHandle.anchors.plaque;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "m3d-spot m3d-spot-plaque";
      btn.setAttribute("aria-label", `Open ${pl.name}`);

      const kicker = document.createElement("span");
      kicker.className = "m3d-spot-kicker";
      kicker.textContent = "Inspect";
      const label = document.createElement("span");
      label.className = "m3d-spot-label";
      label.textContent = pl.name;
      btn.append(kicker, label);

      btn.addEventListener("click", () => {
        document.dispatchEvent(new CustomEvent("mansion:open", { detail: { room: pl.roomId } }));
      });
      btn.addEventListener("focus", () => {
        faceWorldPoint(pl.worldPos);
      });
      overlay.appendChild(btn);
      overlayButtons.push({ el: btn, worldPos: pl.worldPos });
    }

    // Highlightable salon frame buttons (whole frame = button; Foyer portraits = ONE group button!)
    if (Array.isArray(roomHandle.anchors.frames)) {
      roomHandle.anchors.frames.forEach((fr) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = fr.isGroup ? "m3d-spot m3d-spot-frame m3d-spot-group" : "m3d-spot m3d-spot-frame";
        btn.setAttribute("aria-label", fr.isGroup ? fr.label : fr.alt);

        const cap = document.createElement("span");
        cap.className = "m3d-frame-caption";
        cap.textContent = fr.isGroup ? fr.caption : fr.alt;
        btn.appendChild(cap);

        const highlightOn = () => {
          overInteractiveBtn = true;
          clearEdgePan();
          if (!roomHandle) return;
          if (fr.isGroup) roomHandle.setGroupHighlight(fr.groupId, true);
          else roomHandle.setFrameHighlight(fr.index, true);
        };
        const highlightOff = () => {
          overInteractiveBtn = false;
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
          if (fr.isGroup) {
            // Pointer click opens the portrait under the pointer (or nearest if clicked in a narrow gap); keyboard Enter opens the first
            let startIdx = 0;
            if (e.detail > 0) {
              const hit = raycastFrameHit(e.clientX, e.clientY);
              if (hit && hit.groupId === fr.groupId && typeof hit.itemIndex === "number") {
                startIdx = hit.itemIndex;
              } else if (camera && fr.items && fr.items.length) {
                const rect = stage.getBoundingClientRect();
                const pv = new THREE.Vector3();
                let bestD = Infinity;
                fr.items.forEach((it, idx) => {
                  if (!it.worldPos) return;
                  pv.copy(it.worldPos).project(camera);
                  const sx = rect.left + (pv.x * 0.5 + 0.5) * rect.width;
                  const sy = rect.top + (-pv.y * 0.5 + 0.5) * rect.height;
                  const d = Math.hypot(sx - e.clientX, sy - e.clientY);
                  if (d < bestD) { bestD = d; startIdx = idx; }
                });
              }
            }
            openFrameSetInLoupe(fr.items, startIdx, btn);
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

  function faceWorldPoint(wp) {
    if (!camera) return;
    const dx = wp.x - camera.position.x;
    const dz = wp.z - camera.position.z;
    const dy = wp.y - camera.position.y;
    const horiz = Math.hypot(dx, dz) || 1;
    // Camera looks along -Z at yaw=0; +yaw turns clockwise toward +X
    const targetYaw = Math.atan2(dx, -dz) / DEG2RAD;
    const targetPitch = Math.atan2(dy, horiz) / DEG2RAD;
    const diff = ((targetYaw - baseYaw + 540) % 360) - 180;
    baseYaw += diff;
    basePitch = clampPitch(targetPitch);
    cursorOffsetYaw = 0;
    cursorOffsetPitch = 0;
  }

  function projectOverlayButtons() {
    if (!camera || !overlayButtons.length) return;
    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    if (!sw || !sh) return;

    const cornerVec = new THREE.Vector3();

    for (let i = 0; i < overlayButtons.length; i++) {
      const item = overlayButtons[i];
      if (item.isFrame && Array.isArray(item.corners) && item.corners.length >= 4) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        let visibleCount = 0;
        for (let c = 0; c < item.corners.length; c++) {
          cornerVec.copy(item.corners[c]).project(camera);
          if (cornerVec.z >= -1 && cornerVec.z <= 1) {
            visibleCount++;
            const px = (cornerVec.x * 0.5 + 0.5) * sw;
            const py = (-cornerVec.y * 0.5 + 0.5) * sh;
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
          const fw = Math.max(44, cMaxX - cMinX);
          const fh = Math.max(44, cMaxY - cMinY);
          const cx = (cMinX + cMaxX) * 0.5;
          const cy = (cMinY + cMaxY) * 0.5;
          item.el.classList.remove("is-offscreen");
          item.el.tabIndex = 0;
          item.el.removeAttribute("aria-hidden");
          item.el.style.setProperty("--spot-x", `${cx.toFixed(1)}px`);
          item.el.style.setProperty("--spot-y", `${cy.toFixed(1)}px`);
          item.el.style.setProperty("--spot-w", `${fw.toFixed(1)}px`);
          item.el.style.setProperty("--spot-h", `${fh.toFixed(1)}px`);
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
        item.el.classList.remove("is-offscreen");
        item.el.tabIndex = 0;
        item.el.removeAttribute("aria-hidden");
        item.el.style.setProperty("--spot-x", `${cx.toFixed(1)}px`);
        item.el.style.setProperty("--spot-y", `${cy.toFixed(1)}px`);
      } else {
        if (document.activeElement === item.el) item.el.blur();
        item.el.classList.add("is-offscreen");
        item.el.tabIndex = -1;
        item.el.setAttribute("aria-hidden", "true");
        item.el.style.setProperty("--spot-x", `${(sw * 0.5).toFixed(1)}px`);
        item.el.style.setProperty("--spot-y", `${(sh * 0.5).toFixed(1)}px`);
      }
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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const dpr = Math.min(window.devicePixelRatio || 1, highTier ? 1.5 : 1.0);
    renderer.setPixelRatio(dpr);

    syncHeaderHeight();
    const w = Math.max(300, stage.clientWidth || window.innerWidth);
    const h = Math.max(300, stage.clientHeight || 560);
    renderer.setSize(w, h, false);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(isDarkTheme() ? 0x101824 : 0xcfe4f5);

    camera = new THREE.PerspectiveCamera(computeFov(w / h), w / h, 0.1, 40);
    camera.position.set(0, 1.62, 0);
    camera.rotation.order = "YXZ";

    texLib = new TextureLibrary(renderer.capabilities.getMaxAnisotropy(), !highTier);
    skyCtrl = new SkyController(M.sky, mediaReduced.matches);
    skyCtrl.setDarkTheme(isDarkTheme());
    skyDome = skyCtrl.createDomeMesh(28);
    skyDome.position.set(0, 1.4, 0);
    scene.add(skyDome);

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

    if (cortexCanvas) {
      cortexTexture = new THREE.CanvasTexture(cortexCanvas);
      cortexTexture.colorSpace = THREE.SRGBColorSpace;
      cortexTexture.minFilter = THREE.LinearFilter;
      cortexTexture.magFilter = THREE.LinearFilter;
    }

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
    restoreCortexHome();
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
      scene.remove(roomHandle.group);
      roomHandle.dispose();
      roomHandle = null;
    }
    if (skyDome) {
      scene.remove(skyDome);
      skyDome.geometry.dispose();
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
    if (postFX) {
      postFX.dispose();
      postFX = null;
    }
    if (texLib) {
      texLib.disposeAll();
      texLib = null;
    }
    if (cortexTexture) {
      cortexTexture.dispose();
      cortexTexture = null;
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
    if (postFX) {
      postFX.dispose();
      postFX = null;
    }
    renderer.setPixelRatio(1.0);
    resizeRenderer();
    mountRoom(currentRoomId);
  }

  // ---- Room Mounting & Walk-Through Navigation ----------------------------
  function updateHud(room) {
    const hasContent = Array.isArray(room.content) && room.content.length > 0;
    if (hasContent) {
      hudRoomName.hidden = true;
      hudOpenBtn.hidden = false;
      hudOpenBtn.textContent = room.name;
      hudOpenBtn.setAttribute("aria-label", `Open ${room.name}`);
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

    // Allow stepping slightly past wall margin ONLY inside a real doorway opening
    let inDoorN = false, inDoorS = false, inDoorE = false, inDoorW = false;
    if (allowDoorThreshold && roomHandle.doorTriggers) {
      for (let i = 0; i < roomHandle.doorTriggers.length; i++) {
        const dt = roomHandle.doorTriggers[i];
        if (dt.dir === "n" && Math.abs(x) < dt.halfW) inDoorN = true;
        if (dt.dir === "s" && Math.abs(x) < dt.halfW) inDoorS = true;
        if (dt.dir === "e" && Math.abs(z) < dt.halfW) inDoorE = true;
        if (dt.dir === "w" && Math.abs(z) < dt.halfW) inDoorW = true;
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

  function pickSpawnPosition(entryTravelDir) {
    if (!roomHandle) return { x: 0, z: 0 };
    const { w, d } = roomHandle.spec;
    let sx = 0;
    let sz = 0;
    if (entryTravelDir === "n") sz = d * 0.5 - 1.45;
    else if (entryTravelDir === "s") sz = -d * 0.5 + 1.45;
    else if (entryTravelDir === "e") sx = -w * 0.5 + 1.45;
    else if (entryTravelDir === "w") sx = w * 0.5 - 1.45;
    else {
      // Initial/direct room entry: default center, or step back onto open floor if central furniture sits at (0,0)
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
      // Trigger only when actually stepping past the room wall margin (0.56m) into the doorway opening
      if (tr.dir === "n" && camZ < -(d * 0.5 - 0.42) && Math.abs(camX) < tr.halfW) entered = true;
      else if (tr.dir === "s" && camZ > (d * 0.5 - 0.42) && Math.abs(camX) < tr.halfW) entered = true;
      else if (tr.dir === "e" && camX > (w * 0.5 - 0.42) && Math.abs(camZ) < tr.halfW) entered = true;
      else if (tr.dir === "w" && camX < -(w * 0.5 - 0.42) && Math.abs(camZ) < tr.halfW) entered = true;

      if (entered) {
        stepTarget = null;
        keysHeld.clear();
        document.dispatchEvent(new CustomEvent("mansion:goto", { detail: { room: tr.roomId } }));
        return;
      }
    }
  }

  function mountRoom(roomId, entryTravelDir = null) {
    const room = roomsById.get(roomId);
    if (!room || !gpuActive) return;

    currentRoomId = room.id;
    const seq = ++roomBuildSeq;

    if (!isLivingRoom(room.id)) {
      restoreCortexHome();
    }

    if (roomHandle) {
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
      cortexTexture,
      isAlive: () => gpuActive && seq === roomBuildSeq,
    });
    roomHandle.applyTheme(isDarkTheme());
    scene.add(roomHandle.group);

    // Place player on clean walkable floor (inside entry doorway if walked from adjacent room)
    const sp = pickSpawnPosition(entryTravelDir);
    camX = sp.x;
    camZ = sp.z;
    stepTarget = null;
    if (floorMarker) floorMarker.material.opacity = 0;
    doorCooldownUntil = performance.now() + 700;

    if (camera) {
      camera.position.set(camX, EYE_HEIGHT, camZ);
      camera.updateMatrixWorld();
    }

    updateHud(room);
    rebuildOverlayButtons();
    projectOverlayButtons();
    preloadNeighbourPhotos(room);
    perfGraceFrames = Math.max(perfGraceFrames, 8);

    if (isLivingRoom(room.id) && !isPanelOpen()) {
      startCortexFeed();
    }
  }

  function goToRoom(nextId) {
    const target = roomsById.get(nextId);
    if (!target) return;

    const prev = roomsById.get(currentRoomId);
    if (mode !== "3d" || !gpuActive) {
      currentRoomId = target.id;
      return;
    }

    const seq = ++navSeq;
    const dx = prev ? (target.x - prev.x) : 0;
    const dy = prev ? (target.y - prev.y) : 0;
    const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
    const travelYaw = dir ? dir.yawDeg : 0;

    if (!prev || prev.id === target.id || mediaReduced.matches) {
      baseYaw = travelYaw;
      curYaw = travelYaw;
      basePitch = 0;
      curPitch = 0;
      cursorOffsetYaw = 0;
      cursorOffsetPitch = 0;
      curZ = 0;
      targetZ = 0;
      stepTarget = null;
      mountRoom(target.id, dir ? dir.key : null);
      return;
    }

    const diff = ((travelYaw - baseYaw + 540) % 360) - 180;
    baseYaw += diff;
    basePitch = 0;
    cursorOffsetYaw = 0;
    cursorOffsetPitch = 0;
    edgeYawVel = 0;
    edgePitchVel = 0;
    stepTarget = null;
    targetZ = 1.05;
    walking = true;
    stage.classList.add("is-walking");

    window.setTimeout(() => {
      if (seq !== navSeq || mode !== "3d" || !gpuActive) return;
      mountRoom(target.id, dir ? dir.key : null);
      baseYaw = travelYaw;
      curYaw = travelYaw;
      basePitch = 0;
      curPitch = 0;
      curZ = -0.45;
      targetZ = 0;
      walking = false;
      stage.classList.remove("is-walking");
    }, 240);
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

    const frameStart = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    elapsedSec += dt;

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
    if (skyDome) {
      skyDome.position.set(camera.position.x, 1.4, camera.position.z);
    }

    // Retractable sky shutters open smoothly when pitching up past 14 degrees
    const skyOpen = Math.max(0, Math.min(1, (curPitch - 14) / 28));
    if (skyCtrl) skyCtrl.update(dt);

    if (roomHandle) {
      roomHandle.updateFrame(elapsedSec, skyOpen, mediaReduced.matches);
      if (cortexFeeding && cortexTexture && cortexCanvas && cortexCanvas.width > 0 && cortexCanvas.height > 0) {
        cortexTexture.needsUpdate = true;
      }
    }

    if (highTier && postFX) {
      postFX.render();
    } else {
      renderer.render(scene, camera);
    }

    projectOverlayButtons();

    // Track frame time & auto-drop quality tier if sustained > 33 ms (skip warm-up & room-build frames)
    const frameMs = performance.now() - frameStart;
    if (perfGraceFrames > 0) {
      perfGraceFrames--;
    } else if (now >= autoDropReadyAt) {
      emaFrameMs = emaFrameMs * 0.92 + frameMs * 0.08;
      recentFrameMs.push(frameMs);
      if (recentFrameMs.length > 60) recentFrameMs.shift();

      if (highTier) {
        if (emaFrameMs > 33) {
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
    const dpr = Math.min(window.devicePixelRatio || 1, highTier ? 1.5 : 1.0);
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
      const onBtn = Boolean(e.target && e.target.closest("button, a"));
      overInteractiveBtn = onBtn;
      if (!onBtn && roomHandle) {
        const hit = raycastFrameHit(e.clientX, e.clientY);
        stage.classList.toggle("is-hover-frame", Boolean(hit));
        if (hit) {
          overInteractiveBtn = true;
          clearEdgePan();
          if (hit.groupId) roomHandle.setGroupHighlight(hit.groupId, true);
          else roomHandle.setFrameHighlight(hit.index, true);
          return;
        } else {
          roomHandle.setFrameHighlight(-1, false);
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
        if (matchBtn && matchBtn.frameData.isGroup) {
          openFrameSetInLoupe(matchBtn.frameData.items, hit.itemIndex || 0, matchBtn.el);
          return;
        }
        if (matchBtn && matchBtn.frameData) {
          openFrameInLoupe(matchBtn.frameData, matchBtn.el);
          return;
        }
      }
      tryFloorStep(e.clientX, e.clientY);
    }
  }

  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("pointerleave", () => {
    overInteractiveBtn = false;
    stage.classList.remove("is-hover-frame");
    if (roomHandle) roomHandle.setFrameHighlight(-1, false);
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
    baseYaw += deg;
    cursorOffsetYaw = 0;
  }

  function toggleSkyLook() {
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
      e.preventDefault();
      keysHeld.add(k);
    } else if (k === "w" || k === "a" || k === "s" || k === "d") {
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
        stopLoop();
      } else if (mode === "3d" && gpuActive) {
        scheduleLoop();
      }
    }
  });
  rootObs.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-palette", "class"] });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearEdgePan();
      keysHeld.clear();
      stopLoop();
    } else if (mode === "3d" && gpuActive && !isPanelOpen()) {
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

  function handleOpen(roomId) {
    clearEdgePan();
    stopLoop();
    const id = roomId || M.current || currentRoomId;
    if (mode === "3d" && isLivingRoom(id)) {
      restoreCortexHome();
    }
  }

  function handleClose() {
    if (mode !== "3d" || !gpuActive) return;
    const id = M.current || currentRoomId;
    if (!walking && isLivingRoom(id)) {
      startCortexFeed();
    }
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
