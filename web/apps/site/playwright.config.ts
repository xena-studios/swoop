// Accessibility checks (e2e/a11y.spec.ts) against the built site. Build first:
// `pnpm --filter @swoop/site build && pnpm --filter @swoop/site test:a11y`.
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 5892);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // More workers race the layout on a busy machine (fonts, transitions) and give flaky results.
  workers: 2,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${port}`, ...devices["Desktop Chrome"] },
  webServer: {
    // A plain static server: `astro preview` is one shared server per machine.
    command: `python3 -m http.server ${port} --bind 127.0.0.1 --directory dist`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
