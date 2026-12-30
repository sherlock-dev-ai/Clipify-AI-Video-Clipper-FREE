(() => {
  // ---- Dark / Light Theme Toggle ----
  const THEME_KEY = "clipify_site_theme";
  const applyTheme = (theme) => {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#09090b" : "#ffffff");
    document.querySelectorAll("#themeToggleBtn, #mobileThemeToggleBtn").forEach((btn) => {
      btn.setAttribute("aria-pressed", t === "dark" ? "true" : "false");
      btn.setAttribute("title", t === "dark" ? "Switch to Light theme" : "Switch to Dark theme");
      const lbl = btn.querySelector(".theme-toggle-label");
      if (lbl) lbl.textContent = btn.id === "mobileThemeToggleBtn" ? (t === "dark" ? "Light mode" : "Dark mode") : (t === "dark" ? "Light" : "Dark");
    });
  };
  let initialTheme = document.documentElement.dataset.theme;
  if (initialTheme !== "dark" && initialTheme !== "light") {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      initialTheme = saved === "dark" || saved === "light"
        ? saved
        : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    } catch (_) {
      initialTheme = "light";
    }
  }
  applyTheme(initialTheme);
  document.querySelectorAll("#themeToggleBtn, #mobileThemeToggleBtn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
      applyTheme(next);
    });
  });

  const words = ["AI clipping", "Animated stories", "Narrate", "Live studio", "Auto clipping", "Sludge clips", "No watermarks"];
  const strip = document.querySelector(".strip div");
  if (strip) strip.innerHTML = words.map((w) => `<span>${w}</span>`).join("").repeat(4);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(hover: hover)").matches) return;

  const tilt = (area, move, reset) => {
    area.addEventListener("pointermove", (e) => {
      const r = area.getBoundingClientRect();
      move((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    });
    area.addEventListener("pointerleave", reset);
  };
  const stage = document.getElementById("stage");
  const rig = stage?.firstElementChild;
  if (rig) tilt(stage, (x, y) => {
    rig.style.setProperty("--ry", `${x * 22}deg`);
    rig.style.setProperty("--rx", `${-y * 14}deg`);
  }, () => rig.removeAttribute("style"));

  document.querySelectorAll(".section-band video, #showcase img").forEach((el) => {
    el.classList.add("tilt");
    tilt(el, (x, y) => (el.style.transform = `perspective(900px) rotateY(${x * 7}deg) rotateX(${-y * 7}deg)`), () => (el.style.transform = ""));
  });
})();
