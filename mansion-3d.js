/* ==========================================================================
   Portfolio Mansion 3D — Thin Lazy Bootstrapper
   - Synchronously probes WebGL2 so mansion-map.js knows whether 3D is supported
     (if WebGL2 is unavailable, window.Mansion3D is NOT set and map stays 2D).
   - Dynamically imports ./mansion-3d/engine.js + vendored Three.js r186 ONLY
     on the first "3d" mode request; 2D mode downloads zero Three.js bytes.
   - Strict CSP safe: zero inline styles or scripts.
   ========================================================================== */
(() => {
  "use strict";

  const mount = document.getElementById("mansion-3d");
  const M = window.MANSION;
  if (!mount || !M || !Array.isArray(M.rooms) || !M.rooms.length) return;

  // Synchronous WebGL2 probe (released immediately so zero contexts leak in 2D)
  function hasWebGL2() {
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: false });
      if (!gl) return false;
      const ext = gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
      return true;
    } catch (e) {
      return false;
    }
  }

  if (!hasWebGL2()) return;

  const root = document.documentElement;
  const scriptSrc = (document.currentScript && document.currentScript.src) || location.href;
  const engineUrl = new URL("mansion-3d/engine.js", scriptSrc).href;

  let engine = null;
  let loading = null;
  let desiredMode = root.getAttribute("data-mansion") === "3d" ? "3d" : "2d";
  let pendingRoom = null;
  let pendingOpen = null;

  function fallback2D() {
    desiredMode = "2d";
    delete window.Mansion3D;
    document.dispatchEvent(new CustomEvent("mansion:mode", { detail: { mode: "2d" } }));
    const toggle = document.getElementById("mansion-toggle");
    if (toggle) toggle.hidden = true;
  }

  function ensureEngine() {
    if (engine) return Promise.resolve(engine);
    if (loading) return loading;

    loading = import(engineUrl)
      .then((mod) => {
        engine = mod.createMansionEngine({ mount, M });
        if (window.Mansion3D) {
          window.Mansion3D.stats = engine.stats;
        }
        engine.setMode(desiredMode);
        if (pendingRoom) {
          engine.goToRoom(pendingRoom);
          pendingRoom = null;
        }
        if (pendingOpen) {
          engine.handleOpen(pendingOpen);
          pendingOpen = null;
        }
        return engine;
      })
      .catch(() => {
        loading = null;
        fallback2D();
        return null;
      });

    return loading;
  }

  document.addEventListener("mansion:mode", (e) => {
    const m = e && e.detail && e.detail.mode;
    if (m !== "3d" && m !== "2d") return;
    desiredMode = m;
    if (m === "3d") {
      ensureEngine().then((eng) => {
        if (eng && desiredMode === "3d") eng.setMode("3d");
      });
    } else if (engine) {
      engine.setMode("2d");
    }
  });

  document.addEventListener("mansion:goto", (e) => {
    const id = e && e.detail && e.detail.room;
    if (!id) return;
    if (engine) engine.goToRoom(id);
    else pendingRoom = id;
  });

  document.addEventListener("mansion:open", (e) => {
    const id = (e && e.detail && e.detail.room) || M.current;
    if (engine) engine.handleOpen(id);
    else pendingOpen = id;
  });

  document.addEventListener("mansion:close", () => {
    pendingOpen = null;
    if (engine) engine.handleClose();
  });

  // Expose readiness synchronously for mansion-map.js (which loads after this script)
  window.Mansion3D = { ready: true };

  if (desiredMode === "3d") {
    ensureEngine();
  }
})();
