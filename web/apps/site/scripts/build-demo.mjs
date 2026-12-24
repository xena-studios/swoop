// Builds the launcher's UI (web/apps/app) into public/demo/ for the home page's live demo. It
// runs on its own fake backend (`?fake`), so nothing in it talks to a real computer or account.
// Run before `astro build`; the output is git-ignored. SWOOP_SKIP_DEMO=1 skips it (and the demo
// section then shows an empty frame).
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.SWOOP_SKIP_DEMO === "1") process.exit(0);
const site = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = join(site, "../app");
execFileSync("pnpm", ["exec", "vite", "build", "--base=/demo/", `--outDir=${join(site, "public/demo")}`, "--emptyOutDir"], {
  cwd: app,
  stdio: "inherit",
  // Keeps the fake backends in; the desktop app's own build leaves them out.
  env: { ...process.env, SWOOP_DEMO: "1" },
});
