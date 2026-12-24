// Flows and accessibility checks: the app in a browser on its fake backend, so no desktop
// window and no Rust. `pnpm --filter @swoop/app test:a11y`. In WebKit (the web view on macOS
// and Linux) and Chromium (WebView2 on Windows), as in Raptr; `--project=webkit` for one.
import { defineConfig, devices } from "@playwright/test";

// E2E_PORT: a port of its own when another run (or the dev server) has 5891.
const port = Number(process.env.E2E_PORT ?? 5891);
const viewport = { width: 1280, height: 800 };

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // More workers race the layout on a busy machine and give flaky results.
  workers: 2,
  timeout: 60_000,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    viewport,
  },
  projects: [
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
        viewport,
        // Without a graphics card (CI) one screen transition takes WebKit seconds. Chromium
        // runs with motion on.
        contextOptions: { reducedMotion: "reduce" },
      },
    },
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport } },
  ],
  webServer: {
    // The binary directly: through `pnpm exec` the server outlives the run.
    command: `./node_modules/.bin/vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
