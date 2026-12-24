import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Tauri sets TAURI_ENV_* while it runs `tauri dev` / `tauri build`.
const platform = process.env.TAURI_ENV_PLATFORM;
const debug = Boolean(process.env.TAURI_ENV_DEBUG);
const version: string = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
).version;

export default defineConfig(({ command }) => ({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  define: {
    "import.meta.env.VITE_SWOOP_VERSION": JSON.stringify(version),
    // The fake backends (src/lib/fake/lazy.ts): in the dev server, the tests and the site's
    // demo (SWOOP_DEMO=1), never in the desktop app's build.
    "import.meta.env.VITE_FAKES": JSON.stringify(
      command === "serve" || process.env.SWOOP_DEMO === "1",
    ),
  },
  // Keep Rust's errors on screen, and the port Tauri expects (tauri.conf.json devUrl).
  clearScreen: false,
  // The brand kit (background art, the logo) lives at the repo root, in assets/brand.
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: [fileURLToPath(new URL("../../..", import.meta.url))] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: {
    // The oldest web views Swoop supports: WebView2 (Chromium) and Safari 15.4 (macOS 12.3+).
    target: platform === "windows" ? "chrome105" : "safari15.4",
    minify: !debug,
    sourcemap: debug,
  },
}));
