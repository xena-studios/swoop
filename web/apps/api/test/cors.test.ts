import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { BASE } from "./helpers/api.ts";

async function preflight(origin: string): Promise<Response> {
  return exports.default.fetch(`${BASE}/v1/skins`, {
    method: "OPTIONS",
    headers: {
      origin,
      "access-control-request-method": "POST",
      "access-control-request-headers": "authorization, content-type",
    },
  });
}

describe("CORS", () => {
  it("allows the launcher, the site and APP_ORIGIN", async () => {
    for (const origin of [
      "tauri://localhost",
      "http://tauri.localhost",
      "https://swoopclient.com",
      "http://localhost:4321",
    ]) {
      const res = await preflight(origin);
      expect(res.headers.get("access-control-allow-origin"), origin).toBe(origin);
      expect(res.headers.get("access-control-allow-credentials")).toBeNull();
    }
  });

  it("gives other origins nothing", async () => {
    const res = await preflight("https://evil.example");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("answers health checks and unknown paths as JSON", async () => {
    const ok = await exports.default.fetch(`${BASE}/health`);
    expect(await ok.json()).toEqual({ ok: true, service: "swoop-api" });
    const missing = await exports.default.fetch(`${BASE}/v1/nope`);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
