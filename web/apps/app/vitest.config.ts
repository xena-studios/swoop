import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // The tests run on the fake backends (src/lib/fake-lazy.ts).
  define: { "import.meta.env.VITE_FAKES": "true" },
  // e2e/ is Playwright (test:a11y), not Vitest.
  test: { environment: "jsdom", exclude: [...configDefaults.exclude, "e2e/**"] },
});
