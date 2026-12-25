import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations(new URL("./migrations", import.meta.url).pathname);
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            // The admin the moderation tests sign in as (test/helpers/api.ts).
            ADMIN_UUIDS: "00000000000000000000000000ad0001",
            REPORT_HIDE_THRESHOLD: "3",
            APP_ORIGIN: "http://localhost:4321",
            // A stand-in for Swoop's CurseForge key: the tests check it never leaks.
            CURSEFORGE_API_KEY: "test-curseforge-key-0123456789",
            // PayNow's store, key and webhook secret (test/helpers/paynow.ts).
            PAYNOW_STORE_ID: "411486491630370816",
            PAYNOW_API_KEY: "test-paynow-key",
            PAYNOW_WEBHOOK_SECRET: "test-paynow-secret",
          },
          // A small per-address CurseForge limit, so the test can reach it. The global one is
          // out of the way here; its test passes a stand-in limiter.
          ratelimits: {
            CURSEFORGE_LIMIT: { namespace_id: "1001", simple: { limit: 12, period: 60 } },
            CURSEFORGE_GLOBAL_LIMIT: { namespace_id: "1002", simple: { limit: 10000, period: 60 } },
            // Out of the way too; the public routes' limit tests pass a stand-in limiter.
            PLAYERS_LIMIT: { namespace_id: "1003", simple: { limit: 10000, period: 60 } },
            GALLERY_LIMIT: { namespace_id: "1004", simple: { limit: 10000, period: 60 } },
            TEXTURE_LIMIT: { namespace_id: "1005", simple: { limit: 10000, period: 60 } },
          },
        },
      }),
    ],
    test: {
      setupFiles: ["./test/helpers/setup.ts"],
    },
  };
});
