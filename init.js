(function () {
  var root = document.documentElement;
  try {
    var palette = localStorage.getItem("portfolio-palette");
    if (palette === "darkroom" || palette === "pier-dusk" || palette === "teal-sky") {
      root.setAttribute("data-palette", palette);
    }
    var theme = localStorage.getItem("portfolio-theme");
    if (theme === "light" || theme === "dark") {
      root.setAttribute("data-theme", theme);
    }
    var bgMode = localStorage.getItem("portfolio-bg");
    if (bgMode === "palette" || bgMode === "film") {
      root.setAttribute("data-bg", bgMode);
    }
  } catch (e) {}

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduced) {
    var introSeen = false;
    try {
      introSeen = sessionStorage.getItem("portfolio-intro-seen") === "1";
    } catch (e) {}

    root.classList.add("m-enter");
    if (!introSeen) {
      root.classList.add("has-intro");
      window.setTimeout(function () {
        root.classList.remove("has-intro");
        root.classList.add("m-enter-run");
        root.classList.add("m-enter-done");
      }, 2700);
    } else {
      window.setTimeout(function () {
        root.classList.add("m-enter-done");
      }, 700);
    }
  }
})();
