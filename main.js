(() => {
  "use strict";

  const root = document.documentElement;
  const mediaReduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Founder portraits for the About strip rotator (1 to 9 files: assets/portrait/01.webp ... NN.webp).
  const PORTRAITS = [1, 2, 3, 4, 5, 6].map((n) => `assets/portrait/0${n}.webp`);

  // =========================================================================
  // 1. Display controls: Background mode (Palette vs Film BG), Palette, Theme
  // =========================================================================
  const PALETTES = [
    { id: "darkroom", label: "Darkroom", defaultTheme: "dark" },
    { id: "pier-dusk", label: "Pier Dusk", defaultTheme: "light" },
    { id: "teal-sky", label: "Teal Sky", defaultTheme: "light" },
  ];

  const bgModeBtn = document.getElementById("bg-mode-toggle");
  const bgModeLabel = document.getElementById("bg-mode-label");
  const paletteBtn = document.getElementById("palette-toggle");
  const paletteLabel = document.getElementById("palette-label");
  const themeBtn = document.getElementById("theme-toggle");
  const themeLabel = document.getElementById("theme-label");

  function currentPalette() {
    const id = root.getAttribute("data-palette") || "darkroom";
    return PALETTES.find((p) => p.id === id) || PALETTES[0];
  }

  function currentTheme() {
    const explicit = root.getAttribute("data-theme");
    if (explicit === "light" || explicit === "dark") return explicit;
    return currentPalette().defaultTheme;
  }

  function currentBgMode() {
    return root.getAttribute("data-bg") === "film" ? "film" : "palette";
  }

  function syncControls() {
    const mode = currentBgMode();
    const pal = currentPalette();
    const theme = currentTheme();
    const isFilm = mode === "film";
    const isDark = theme === "dark";

    if (bgModeBtn && bgModeLabel) {
      bgModeBtn.setAttribute("aria-pressed", String(isFilm));
      bgModeBtn.setAttribute("aria-label", isFilm ? "Switch background mode to fixed palette" : "Switch background mode to ambient film frames");
      bgModeLabel.textContent = isFilm ? "Film BG" : "Palette";
    }
    if (paletteBtn && paletteLabel) {
      paletteLabel.textContent = pal.label;
      paletteBtn.setAttribute("aria-label", `Palette: ${pal.label}. Switch to next palette`);
    }
    if (themeBtn && themeLabel) {
      themeBtn.setAttribute("aria-pressed", String(isDark));
      themeBtn.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
      themeLabel.textContent = isDark ? "Light" : "Dark";
    }
  }

  if (bgModeBtn) {
    bgModeBtn.addEventListener("click", () => {
      const next = currentBgMode() === "film" ? "palette" : "film";
      root.setAttribute("data-bg", next);
      try { localStorage.setItem("portfolio-bg", next); } catch (e) {}
      syncControls();
      syncAmbientLoop();
    });
  }

  if (paletteBtn) {
    paletteBtn.addEventListener("click", () => {
      const idx = PALETTES.findIndex((p) => p.id === currentPalette().id);
      const next = PALETTES[(idx + 1) % PALETTES.length];
      root.setAttribute("data-palette", next.id);
      root.setAttribute("data-theme", next.defaultTheme);
      try {
        localStorage.setItem("portfolio-palette", next.id);
        localStorage.setItem("portfolio-theme", next.defaultTheme);
      } catch (e) {}
      syncControls();
    });
  }

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("portfolio-theme", next); } catch (e) {}
      syncControls();
    });
  }

  // =========================================================================
  // 2. Option B: Ambient crossfading 35mm background (full files, ~8s/frame)
  // =========================================================================
  const ambientA = document.getElementById("ambient-a");
  const ambientB = document.getElementById("ambient-b");
  const ambientSrcs = [
    "assets/film/08.webp",
    "assets/film/03.webp",
    "assets/film/06.webp",
    "assets/film/20.webp",
    "assets/film/04.webp",
    "assets/film/17.webp",
    "assets/film/07.webp",
    "assets/film/14.webp",
  ];
  let ambientIdx = 0;
  let showingA = true;
  let ambientTimer = null;

  function stepAmbient() {
    if (!ambientA || !ambientB || document.hidden || mediaReduced.matches) return;
    ambientIdx = (ambientIdx + 1) % ambientSrcs.length;
    const incoming = showingA ? ambientB : ambientA;
    const outgoing = showingA ? ambientA : ambientB;
    incoming.src = ambientSrcs[ambientIdx];
    incoming.classList.add("is-visible");
    outgoing.classList.remove("is-visible");
    showingA = !showingA;
  }

  function syncAmbientLoop() {
    if (ambientTimer) {
      window.clearInterval(ambientTimer);
      ambientTimer = null;
    }
    if (currentBgMode() === "film" && !mediaReduced.matches && !document.hidden) {
      ambientTimer = window.setInterval(stepAmbient, 8000);
    }
  }

  syncControls();
  syncAmbientLoop();

  // =========================================================================
  // 2b. Header brand visibility: hide while hero heading is on screen, fade in
  //     once scrolled past (always visible under no-JS and reduced motion)
  // =========================================================================
  const siteHeader = document.querySelector(".site-header");
  const heroHeading = document.getElementById("hero-heading");

  if (siteHeader && heroHeading && !mediaReduced.matches && "IntersectionObserver" in window) {
    root.dataset.brandGate = "1";
    const headerBrandIo = new IntersectionObserver(
      (entries) => {
        const heroVisible = entries.some((e) => e.isIntersecting);
        siteHeader.classList.toggle("is-brand-visible", !heroVisible);
      },
      { rootMargin: "-60px 0px 0px 0px", threshold: 0 }
    );
    headerBrandIo.observe(heroHeading);
  }

  // =========================================================================
  // 3. Opening intro loader (< 2.5s, once/session, skip on any input) +
  //    Hero load entrance
  // =========================================================================
  function runHeroEntrance() {
    if (!mediaReduced.matches && root.classList.contains("m-enter")) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          root.classList.add("m-enter-run");
          root.classList.add("m-enter-done");
        });
      });
    } else {
      root.classList.add("m-enter-done");
    }
  }

  const introStage = document.getElementById("intro-stage");
  const introPhotos = introStage ? [...introStage.querySelectorAll(".intro-photo")] : [];
  const introCanvas = document.getElementById("intro-cortex");

  if (!mediaReduced.matches && root.classList.contains("has-intro") && introStage) {
    const introTimers = [];
    let introDone = false;
    let introBrain = null;

    const skipEvents = ["keydown", "pointerdown", "wheel", "touchstart"];
    const onSkip = () => finishIntro(true);

    function finishIntro(immediate) {
      if (introDone) return;
      introDone = true;
      introTimers.forEach((id) => window.clearTimeout(id));
      skipEvents.forEach((ev) => window.removeEventListener(ev, onSkip));
      try { sessionStorage.setItem("portfolio-intro-seen", "1"); } catch (e) {}

      if (immediate) {
        if (introBrain) {
          introBrain.destroy();
          introBrain = null;
        }
        root.classList.remove("has-intro");
        introStage.classList.remove("is-expand", "is-brain", "is-leaving");
        runHeroEntrance();
        return;
      }

      introStage.classList.add("is-leaving");
      runHeroEntrance();
      window.setTimeout(() => {
        if (introBrain) {
          introBrain.destroy();
          introBrain = null;
        }
        root.classList.remove("has-intro");
        introStage.classList.remove("is-expand", "is-brain", "is-leaving");
      }, 460);
    }

    skipEvents.forEach((ev) => window.addEventListener(ev, onSkip, { once: true, passive: true }));

    // Step 1 (0ms -> 920ms): expand small centered 35mm frames into the hero photo
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!introDone) introStage.classList.add("is-expand");
      });
    });

    const showIntroPhoto = (idx) => {
      introPhotos.forEach((img, i) => img.classList.toggle("is-on", i === idx));
    };
    introTimers.push(window.setTimeout(() => showIntroPhoto(1), 260));
    introTimers.push(window.setTimeout(() => showIntroPhoto(2), 540));

    // Step 2 (920ms -> 1620ms): brief Cortex brain flash with emerald light waves
    introTimers.push(window.setTimeout(() => {
      if (introDone) return;
      if (introCanvas && window.PortfolioCortex) {
        introBrain = window.PortfolioCortex.mount(introCanvas, {
          intro: true,
          reducedMotion: false,
          releaseContext: true,
        });
        introBrain.start();
        introStage.classList.add("is-brain");
      } else {
        finishIntro(false);
      }
    }, 920));

    // Step 3 (1620ms -> 2080ms): reveal the real page underneath (< 2.5s total)
    // Hold the intro until the 3D house has drawn its first frame, 6s at most. Any input still skips.
    introTimers.push(window.setTimeout(() => {
      const ready = root.dataset.mansion === "3d" && window.Mansion3D && window.Mansion3D.ready;
      if (!ready) { finishIntro(false); return; }
      introTimers.push(window.setTimeout(() => finishIntro(false), 4400));
      Promise.resolve(ready).then(() => finishIntro(false), () => finishIntro(false));
    }, 1620));
  } else {
    root.classList.remove("has-intro");
    runHeroEntrance();
  }

  // =========================================================================
  // 4. Founder Portrait Rotator (assets/portrait/01.webp .. NN.webp, 5s crossfade)
  // =========================================================================
  const portraitBox = document.getElementById("portrait-rotator");
  let portraitVisible = true;
  let portraitTimer = null;
  let portraitImgs = [];
  let portraitIdx = 0;

  function stepPortrait() {
    if (document.hidden || mediaReduced.matches || !portraitVisible) return;
    const ready = portraitImgs.filter((im) => im.complete && im.naturalWidth > 0);
    if (ready.length < 2) return;
    const currentPos = ready.indexOf(portraitImgs[portraitIdx]);
    const nextImg = ready[(currentPos + 1 + ready.length) % ready.length];
    portraitImgs.forEach((im) => im.classList.toggle("is-active", im === nextImg));
    portraitIdx = portraitImgs.indexOf(nextImg);
  }

  function syncPortraitLoop() {
    if (portraitTimer) {
      window.clearInterval(portraitTimer);
      portraitTimer = null;
    }
    if (!mediaReduced.matches && !document.hidden && portraitVisible && portraitImgs.length > 1) {
      portraitTimer = window.setInterval(stepPortrait, 5000);
    }
  }

  if (portraitBox && Array.isArray(PORTRAITS) && PORTRAITS.length) {
    const list = mediaReduced.matches ? PORTRAITS.slice(0, 1) : PORTRAITS.slice(0, 9);
    portraitImgs = list.map((src, i) => {
      const img = document.createElement("img");
      img.className = i === 0 ? "portrait-img is-active" : "portrait-img";
      img.src = src;
      img.alt = "Syed Ali Mujtaba";
      img.width = 600;
      img.height = 750;
      img.decoding = "async";
      if (i > 0) img.loading = "lazy";
      img.addEventListener("load", () => {
        portraitBox.classList.add("has-portraits");
        // If first image failed earlier, promote the first loaded one
        if (!portraitImgs.some((im) => im.classList.contains("is-active") && im.complete && im.naturalWidth > 0)) {
          portraitImgs.forEach((im) => im.classList.toggle("is-active", im === img));
          portraitIdx = i;
        }
      });
      portraitBox.appendChild(img);
      return img;
    });

    if ("IntersectionObserver" in window && portraitImgs.length > 1 && !mediaReduced.matches) {
      const pIo = new IntersectionObserver(
        (entries) => {
          portraitVisible = entries.some((e) => e.isIntersecting);
          syncPortraitLoop();
        },
        { threshold: 0.05 }
      );
      pIo.observe(portraitBox);
    }
    syncPortraitLoop();
  }

  // =========================================================================
  // 5. Scroll-driven depth: Hero parallax, featured case scale, interlude,
  //    and Film band section rise (single passive rAF reader)
  // =========================================================================
  const heroEl = document.getElementById("top");
  const featuredCase = document.querySelector("[data-scale-stage]");
  const interludePhoto = document.getElementById("interlude-photo");
  const filmSection = document.getElementById("film");

  let scrollQueued = false;
  function updateScroll() {
    scrollQueued = false;
    if (mediaReduced.matches) return;
    const vh = window.innerHeight || 800;

    if (heroEl) {
      const hr = heroEl.getBoundingClientRect();
      if (hr.bottom > 0 && hr.top < vh) {
        const scrolled = Math.max(0, -hr.top);
        const ratio = Math.min(1, scrolled / Math.max(hr.height, 1));
        root.style.setProperty("--hero-y", `${(scrolled * 0.24).toFixed(1)}px`);
        root.style.setProperty("--hero-scale", (1.06 + ratio * 0.06).toFixed(4));
        root.style.setProperty("--hero-type-y", `${(-scrolled * 0.08).toFixed(1)}px`);
      }
    }

    if (featuredCase) {
      const cr = featuredCase.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (vh * 0.96 - cr.top) / (vh * 0.55)));
      const eased = 1 - Math.pow(1 - p, 3);
      root.style.setProperty("--case-scale", (0.97 + eased * 0.03).toFixed(4));
    }

    if (interludePhoto && interludePhoto.parentElement) {
      const ir = interludePhoto.parentElement.getBoundingClientRect();
      if (ir.bottom > 0 && ir.top < vh) {
        const p = (vh - ir.top) / (vh + ir.height);
        const pct = (-12 + p * 12).toFixed(2);
        interludePhoto.style.setProperty("--interlude-y", `${pct}%`);
      }
    }

    if (filmSection) {
      const fr = filmSection.getBoundingClientRect();
      const dist = Math.max(0, Math.min(1, (vh - fr.top) / (vh * 0.55)));
      const bell = Math.sin(dist * Math.PI);
      filmSection.style.setProperty("--rise", bell.toFixed(3));
    }
  }

  if (!mediaReduced.matches) {
    const onScroll = () => {
      if (scrollQueued) return;
      scrollQueued = true;
      requestAnimationFrame(updateScroll);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    updateScroll();
  }

  // =========================================================================
  // 6. Clip-path wipe reveals & Film darkroom develop trigger
  // =========================================================================
  const wipes = document.querySelectorAll("[data-wipe]");
  if (mediaReduced.matches || !("IntersectionObserver" in window)) {
    wipes.forEach((el) => el.classList.add("is-wiped"));
    if (filmSection) filmSection.classList.add("is-developed");
  } else {
    const wipeIo = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-wiped");
            wipeIo.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    wipes.forEach((el) => wipeIo.observe(el));

    if (filmSection) {
      const filmIo = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            filmSection.classList.add("is-developed");
            filmIo.disconnect();
          }
        },
        { threshold: 0.1 }
      );
      filmIo.observe(filmSection);
    }
  }

  // =========================================================================
  // 7. Cortex: Raw WebGL GTS Cortex brain (synthetic data only, zero labels)
  // =========================================================================
  const cortexCanvas = document.getElementById("cortex-canvas");
  let cortexCtrl = null;
  let cortexVisible = false;

  if (cortexCanvas && window.PortfolioCortex) {
    cortexCtrl = window.PortfolioCortex.mount(cortexCanvas, {
      reducedMotion: mediaReduced.matches,
    });

    if ("IntersectionObserver" in window) {
      const brainIo = new IntersectionObserver(
        (entries) => {
          cortexVisible = entries.some((e) => e.isIntersecting);
          if (cortexVisible && !document.hidden) cortexCtrl.start();
          else cortexCtrl.stop();
        },
        { threshold: 0.05 }
      );
      brainIo.observe(cortexCanvas);
    } else {
      cortexVisible = true;
      if (!document.hidden) cortexCtrl.start();
    }
  }

  // =========================================================================
  // 7b. Garage BMW video (plays only while on screen & tab visible; never under reduced motion)
  // =========================================================================
  // iPhones only play video a server can send in pieces, and Cloudflare Pages sends whole files.
  // So the clip is fetched once and played from memory, here and on the 3D garage TV.
  const videoUrls = new Map();
  window.portfolioVideo = (src) => {
    if (!videoUrls.has(src)) {
      videoUrls.set(src, fetch(src)
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
        .then((b) => URL.createObjectURL(b))
        .catch(() => { videoUrls.delete(src); return src; }));
    }
    return videoUrls.get(src);
  };

  const garageVideo = document.querySelector(".garage-video");
  let garageVideoVisible = false;
  let garageVideoReady = false;

  function syncGarageVideo() {
    if (!garageVideo) return;
    if (mediaReduced.matches || document.hidden || !garageVideoVisible) {
      if (!garageVideo.paused) garageVideo.pause();
      return;
    }
    if (!garageVideoReady) {
      window.portfolioVideo(garageVideo.getAttribute("src")).then((src) => {
        if (garageVideoReady) return;
        garageVideoReady = true;
        garageVideo.src = src;
        syncGarageVideo();
      });
      return;
    }
    const p = garageVideo.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  }

  if (garageVideo && !mediaReduced.matches) {
    if ("IntersectionObserver" in window) {
      const videoIo = new IntersectionObserver(
        (entries) => {
          garageVideoVisible = entries.some((e) => e.isIntersecting);
          syncGarageVideo();
        },
        { threshold: 0.2 }
      );
      videoIo.observe(garageVideo);
    } else {
      garageVideoVisible = true;
      syncGarageVideo();
    }
  }

  document.addEventListener("visibilitychange", () => {
    syncAmbientLoop();
    syncPortraitLoop();
    syncGarageVideo();
    if (cortexCtrl) {
      if (document.hidden) cortexCtrl.stop();
      else if (cortexVisible) cortexCtrl.start();
    }
  });

  // =========================================================================
  // 8. Film Contact Sheet (25 real 35mm thumbs -> full-res loupe dialog)
  // =========================================================================
  const sheet = document.getElementById("contact-sheet");
  const loupe = document.getElementById("loupe");
  const loupeImg = document.getElementById("loupe-img");
  const loupeCode = document.getElementById("loupe-code");
  const loupeMeta = document.getElementById("loupe-meta");
  const loupePrev = document.getElementById("loupe-prev");
  const loupeNext = document.getElementById("loupe-next");
  const loupeClose = document.getElementById("loupe-close");

  const frames = Array.isArray(window.FILM_FRAMES) ? window.FILM_FRAMES : [];
  let currentIndex = -1;
  let lastTrigger = null;

  function formatMeta(frame) {
    const details = [frame.camera, frame.stock, frame.place].filter(Boolean).join(" / ");
    return details || frame.alt || "";
  }

  function showInLoupe(index, swap) {
    const frame = frames[index];
    if (!frame || !loupeImg || !loupeCode || !loupeMeta) return;
    currentIndex = index;
    const apply = () => {
      loupeImg.src = frame.src;
      loupeImg.alt = frame.alt || `35mm frame ${frame.code}`;
      loupeCode.textContent = `35MM / ${frame.code}`;
      loupeMeta.textContent = formatMeta(frame);
      loupeImg.classList.remove("is-swapping");
    };
    if (swap && !mediaReduced.matches) {
      loupeImg.classList.add("is-swapping");
      window.setTimeout(apply, 90);
    } else {
      apply();
    }
    const multi = frames.length > 1;
    if (loupePrev) loupePrev.disabled = !multi;
    if (loupeNext) loupeNext.disabled = !multi;
  }

  function stepLoupe(delta) {
    if (frames.length < 2) return;
    const nextIdx = (currentIndex + delta + frames.length) % frames.length;
    showInLoupe(nextIdx, true);
  }

  if (sheet && frames.length) {
    frames.forEach((frame, index) => {
      const card = document.createElement("article");
      card.className = "film-card";

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "film-trigger";
      trigger.setAttribute("aria-label", `Open frame ${frame.code}: ${frame.alt || "35mm photograph"}`);

      const frameBox = document.createElement("div");
      frameBox.className = "film-frame";

      const img = document.createElement("img");
      img.src = frame.thumb || frame.src;
      img.alt = frame.alt || `35mm frame ${frame.code}`;
      img.width = 600;
      img.height = 400;
      img.loading = "lazy";
      img.decoding = "async";
      frameBox.appendChild(img);

      const edge = document.createElement("div");
      edge.className = "film-edge mono";
      const codeEl = document.createElement("span");
      codeEl.className = "film-code";
      codeEl.textContent = frame.code;
      const metaEl = document.createElement("span");
      metaEl.textContent = frame.place || frame.stock || "35MM";
      edge.append(codeEl, metaEl);

      trigger.append(frameBox, edge);
      card.appendChild(trigger);
      sheet.appendChild(card);

      trigger.addEventListener("click", () => {
        if (!loupe) return;
        lastTrigger = trigger;
        showInLoupe(index, false);
        loupe.showModal();
      });
    });
  }

  if (loupePrev) loupePrev.addEventListener("click", () => stepLoupe(-1));
  if (loupeNext) loupeNext.addEventListener("click", () => stepLoupe(1));
  if (loupeClose && loupe) loupeClose.addEventListener("click", () => loupe.close());

  if (loupe) {
    loupe.addEventListener("click", (e) => {
      if (e.target === loupe) loupe.close();
    });
    loupe.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepLoupe(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepLoupe(1);
      }
    });
    loupe.addEventListener("close", () => {
      if (lastTrigger) lastTrigger.focus();
    });
  }

  root.dataset.ready = "1";
})();
