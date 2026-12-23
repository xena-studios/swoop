// Settings → Appearance, applied before the page draws so it never flashes the wrong theme.
// A plain script (the app's CSP allows no inline ones); src/lib/theme.ts and
// src/lib/accent.ts do the rest.
(() => {
  const root = document.documentElement;
  let choice = "dark";
  let accent = null;
  try {
    choice = localStorage.getItem("swoop-theme") || "dark";
    accent = JSON.parse(localStorage.getItem("swoop-accent-vars") || "null");
  } catch {}
  const light =
    choice === "light" ||
    (choice === "system" && window.matchMedia("(prefers-color-scheme: light)").matches);
  const mode = light ? "light" : "dark";
  root.dataset.theme = mode;
  // An accent theme's colours for this mode (Monotone stores none).
  const vars = accent?.[mode];
  if (vars && typeof vars === "object") {
    for (const [name, value] of Object.entries(vars))
      if (/^(on-)?accent(-strong|-wash)?$/.test(name) && /^#[0-9a-fA-F]{6}$/.test(String(value)))
        root.style.setProperty(`--swoop-${name}`, String(value));
    root.dataset.accent = String(accent.id);
  }
})();
