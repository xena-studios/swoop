// Accessibility checks (e2e/a11y.spec.ts): the app in a browser on its fake backend, so no
// desktop window and no Rust. `pnpm --filter @swoop/app test:a11y`.
import { defineConfig, devices } from "@playwright/test";

// E2E_PORT: a port of its own when another run (or the dev server) has 5891.
const port = Number(process.env.E2E_PORT ?? 5891);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // More workers race the layout on a busy machine and give flaky results.
  workers: 2,
  timeout: 60_000,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    // The binary directly: through `pnpm exec` the server outlives the run.
    command: `./node_modules/.bin/vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
