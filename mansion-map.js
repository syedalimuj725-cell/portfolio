// The house, 2D side: floor plan, room panel, 3D/Map toggle. Loads last.
// Moves existing section nodes between the panel and a hidden store (no clones, ids stay unique).
(function () {
  var M = window.MANSION;
  var main = document.getElementById("main");
  if (!M || !main) return;

  var root = document.documentElement;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var has3d = !!(window.Mansion3D || window.MANSION_3D);
  var ARROWS = { n: "↑", w: "←", e: "→", s: "↓" };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function fire(name, detail) { document.dispatchEvent(new CustomEvent(name, { detail: detail })); }
  function saved() { try { return localStorage.getItem("mansion-mode"); } catch (e) { return null; } }
  function save(m) { try { localStorage.setItem("mansion-mode", m); } catch (e) {} }

  // ---- Mounts -------------------------------------------------------------
  var stage3d = document.getElementById("mansion-3d");
  var store = el("div", "mansion-store");
  store.hidden = true;

  var house = el("div", "mansion-house");
  var map = el("nav", "mansion-map");
  map.setAttribute("aria-label", "Floor plan");
  var plan = el("div", "mansion-plan");
  map.appendChild(plan);

  var panel = el("section", "mansion-room");
  panel.id = "mansion-room";
  panel.setAttribute("aria-labelledby", "mansion-room-name");
  var bar = el("div", "mansion-room-bar");
  var title = el("h2", "mansion-room-name");
  title.id = "mansion-room-name";
  title.tabIndex = -1;
  var close = el("button", "ctrl-btn mansion-close", "Close");
  close.type = "button";
  bar.appendChild(title);
  bar.appendChild(close);
  var doors = el("div", "mansion-doors");
  var walls = el("div", "mansion-walls");
  var slot = el("div", "mansion-slot");
  panel.appendChild(bar);
  panel.appendChild(doors);
  // One layout for every room: pictures top left, the information beside them.
  var spread = el("div", "mansion-spread");
  spread.appendChild(walls);
  spread.appendChild(slot);
  panel.appendChild(spread);

  house.appendChild(map);
  house.appendChild(panel);

  // Everything in main that is not a mansion mount goes to the store; rooms pull their ids from it.
  Array.prototype.slice.call(main.children).forEach(function (n) {
    if (n !== stage3d) store.appendChild(n);
  });
  main.appendChild(house);
  main.appendChild(store);

  var nodes = {};
  M.rooms.forEach(function (r) {
    r.content.forEach(function (id) { var n = document.getElementById(id); if (n) nodes[id] = n; });
  });

  var cells = {};
  M.rooms.forEach(function (r) {
    var b = el("button", "mansion-cell", r.name);
    b.type = "button";
    b.dataset.room = r.id;
    b.addEventListener("click", function () { fire("mansion:goto", { room: r.id }); });
    plan.appendChild(b);
    cells[r.id] = b;
  });

  // ---- Rendering ----------------------------------------------------------
  var mode = null;
  var open = false;
  var lastFocus = null;
  var shownId = null;

  function fill(r) {
    title.textContent = r.name;
    while (slot.firstChild) store.appendChild(slot.firstChild);
    r.content.forEach(function (id) { if (nodes[id]) slot.appendChild(nodes[id]); });

    doors.textContent = "";
    r.doors.forEach(function (d) {
      var nb = M.room(d.to);
      var b = el("button", "mansion-door");
      b.type = "button";
      b.appendChild(el("span", "mansion-door-arrow", ARROWS[d.dir])).setAttribute("aria-hidden", "true");
      b.appendChild(el("span", "", nb.name));
      b.addEventListener("click", function () { fire("mansion:goto", { room: nb.id }); });
      doors.appendChild(b);
    });

    walls.textContent = "";
    // The gallery's film section already shows every frame, so skip its wall prints.
    var prints = r.content.indexOf("film") === -1 ? r.walls : [];
    walls.hidden = !prints.length;
    spread.classList.toggle("has-both", !!(prints.length && slot.firstChild));
    prints.forEach(function (p) {
      var img = el("img", /\/portrait\//.test(p.src) ? "is-portrait" : "");
      img.src = p.thumb || p.src;
      img.dataset.src = p.src;
      img.alt = p.alt;
      img.loading = "lazy";
      img.decoding = "async";
      walls.appendChild(img);
    });
  }

  // Pictures travel from where they hung in 3D to their place in the panel.
  // from: [{ src, left, top, width, height }] in viewport pixels; pictures without one just fade up.
  function flyIn(from) {
    if (reduced || !walls.animate) return;
    Array.prototype.forEach.call(walls.children, function (img, i) {
      var a = (from || []).filter(function (f) { return img.dataset.src === f.src; })[0];
      var b = img.getBoundingClientRect();
      var start = a && b.width && b.height
        ? { transformOrigin: "0 0", transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px) scale(" + a.width / b.width + "," + a.height / b.height + ")" }
        : { opacity: 0, transform: "translateY(16px)" };
      var end = a ? { transformOrigin: "0 0", transform: "none" } : { opacity: 1, transform: "none" };
      img.animate([start, end], { duration: 620, delay: i * 35, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards" });
    });
    slot.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 220, easing: "ease-out", fill: "backwards" });
  }

  function show(id, focus) {
    var r = M.room(id);
    if (!r) return;
    M.current = r.id;
    shownId = r.id;
    Object.keys(cells).forEach(function (k) {
      var on = k === r.id;
      if (on) cells[k].setAttribute("aria-current", "location");
      else cells[k].removeAttribute("aria-current");
    });
    fill(r);
    if (focus) title.focus({ preventScroll: true });
  }

  function setOpen(on) {
    var was = open;
    open = on;
    panel.classList.toggle("is-open", on);
    root.classList.toggle("mansion-panel-open", on && mode === "3d");
    // In 3D the open panel is a modal overlay; in 2D it is the page.
    if (on && mode === "3d") {
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
    } else {
      panel.removeAttribute("role");
      panel.removeAttribute("aria-modal");
    }
    if (on) {
      if (!was) lastFocus = document.activeElement;
      title.focus({ preventScroll: true });
    } else if (was) {
      var ok = lastFocus && lastFocus.isConnected && lastFocus !== document.body && !panel.contains(lastFocus);
      var back = ok ? lastFocus : toggle;
      if (back && back.focus) back.focus({ preventScroll: true });
      fire("mansion:close", { room: M.current });
    }
  }

  function setMode(m) {
    if (m === "3d" && !has3d) m = "2d";
    var from = mode;
    mode = m;
    root.setAttribute("data-mansion", m);
    toggle.hidden = !has3d;
    toggleLabel.textContent = m === "3d" ? "Map" : "3D";
    toggle.setAttribute("aria-label", m === "3d" ? "Show the floor plan" : "Show the 3D house");
    if (m === "2d") {
      setOpen(false);
      if (from === "3d" && !reduced) {
        house.classList.remove("is-unfolding");
        void house.offsetWidth; // restart the animation
        house.classList.add("is-unfolding");
      }
    } else {
      setOpen(false);
    }
  }

  // The room fade ends last; the plan's unfold (and any nested animation) must not cut it short.
  house.addEventListener("animationend", function (e) {
    if (e.animationName === "mansion-fade-up") house.classList.remove("is-unfolding");
  });

  // ---- Toggle in the header ----------------------------------------------
  var toggle = document.getElementById("mansion-toggle");
  var toggleLabel = document.getElementById("mansion-toggle-label");
  if (!toggle) { toggle = el("button"); toggleLabel = el("span"); }
  toggle.addEventListener("click", function () {
    var next = mode === "3d" ? "2d" : "3d";
    save(next);
    fire("mansion:mode", { mode: next });
  });

  // ---- Events (both halves fire these) -----------------------------------
  document.addEventListener("mansion:mode", function (e) {
    var m = e.detail && e.detail.mode;
    if (m === "3d" || m === "2d") setMode(m);
  });
  document.addEventListener("mansion:goto", function (e) {
    var id = e.detail && e.detail.room;
    if (!M.room(id) || id === shownId) return;
    show(id, mode === "2d" && e.detail.focus !== false);
    try { history.replaceState(null, "", "#room-" + id); } catch (err) {}
  });
  document.addEventListener("mansion:open", function (e) {
    var id = e.detail && e.detail.room;
    if (id && id !== M.current) show(id, false);
    if (mode === "3d") {
      setOpen(true);
      panel.scrollTop = 0;
      flyIn(e.detail && e.detail.from);
    }
  });
  close.addEventListener("click", function () { setOpen(false); });
  document.addEventListener("keydown", function (e) {
    if (!open || mode !== "3d") return;
    // A dialog inside the room (the film loupe) takes Escape first.
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") { setOpen(false); return; }
    if (e.key !== "Tab") return;
    var f = panel.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])');
    f = Array.prototype.filter.call(f, function (n) { return n.offsetParent !== null; });
    if (!f.length) return;
    var a = f[0], z = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === a || document.activeElement === title)) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });

  // ---- In-page links go to the room that holds their target ---------------
  var linkRoom = { projects: "office", top: "foyer", main: null, "room-workshop": "office", "room-newsroom": "office" };
  function roomFor(hash) {
    var id = hash.slice(1);
    if (id in linkRoom) return linkRoom[id];
    var m = /^room-(.+)$/.exec(id);
    if (m) return M.room(m[1]) ? m[1] : null;
    var target = id && document.getElementById(id);
    if (!target) return null;
    var hit = M.rooms.filter(function (r) {
      return r.content.some(function (c) { return nodes[c] && nodes[c].contains(target); });
    })[0];
    return hit ? hit.id : null;
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var id = roomFor(a.getAttribute("href"));
    if (!id) return;
    e.preventDefault();
    fire("mansion:goto", { room: id });
    // The brand link just walks home; other links open the room that holds them.
    if (mode === "3d" && a.getAttribute("href") !== "#top") fire("mansion:open", { room: id });
    else if (mode === "3d") setOpen(false);
  });
  window.addEventListener("hashchange", function () {
    var id = roomFor(location.hash);
    if (id) fire("mansion:goto", { room: id });
  });

  // ---- First paint: mode, then room --------------------------------------
  var s = saved();
  var first = s === "2d" || s === "3d" ? s : reduced ? "2d" : "3d";
  // Settle the room first so the 3D side renders it straight away, with no walk from the foyer.
  M.current = roomFor(location.hash) || M.current || "foyer";
  fire("mansion:mode", { mode: has3d ? first : "2d" });
  fire("mansion:goto", { room: M.current, focus: false });
})();
