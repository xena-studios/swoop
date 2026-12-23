import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index.ts";
import { GLOBAL_LIMIT_KEY, MAX_BODY, MAX_IDS, TTL } from "../src/routes/curseforge.ts";
import { Api, BASE } from "./helpers/api.ts";
import { curseforge } from "./helpers/curseforge.ts";

const KEY = "test-curseforge-key-0123456789";
let unique = 1000;
/** A project id no other test has asked for, so the cache starts cold. */
const freshId = () => ++unique;

beforeEach(() => curseforge.reset());

describe("CurseForge proxy: allowlist", () => {
  it("forwards each endpoint the launcher uses, with Swoop's key", async () => {
    const api = new Api();
    const id = freshId();
    const calls: [string, string, unknown?][] = [
      ["GET", "/mods/search?gameId=432&classId=6&index=0&pageSize=20&searchFilter=jei"],
      ["GET", "/categories?gameId=432&classId=6"],
      ["GET", `/mods/${id}`],
      ["GET", `/mods/${id}/description`],
      ["GET", `/mods/${id}/files?pageSize=50&gameVersion=1.21.1&modLoaderType=6`],
      ["GET", `/mods/${id}/files/5000${id}`],
      ["GET", `/mods/${id}/files/5000${id}/changelog`],
      ["POST", "/mods", { modIds: [id, 2], filterPcOnly: false }],
      ["POST", "/mods/files", { fileIds: [id] }],
      ["POST", "/fingerprints/432", { fingerprints: [id, 0] }],
    ];
    for (const [method, path, body] of calls) {
      const res = await api.req(method, `/v1/curseforge${path}`, body);
      expect(res.status, `${method} ${path}`).toBe(200);
      expect(res.headers.get("x-swoop-proxy")).toBe("curseforge");
    }
    expect(curseforge.sent).toHaveLength(calls.length);
    for (const s of curseforge.sent) {
      expect(s.url.startsWith("https://api.curseforge.com/v1/")).toBe(true);
      expect(s.headers["x-api-key"]).toBe(KEY);
    }
    expect(curseforge.sent[7]?.body).toBe(JSON.stringify({ modIds: [id, 2], filterPcOnly: false }));
  });

  it("leaves out other games' projects and files", async () => {
    const api = new Api();
    const other = { gameId: 83374, name: "Not Minecraft" };
    const mc = { gameId: 432, name: "A mod" };
    // One thing asked for by id: 404 unless it's Minecraft's.
    for (const path of [`/mods/${freshId()}`, `/mods/${freshId()}/files/77`]) {
      curseforge.answer = () => Response.json({ data: other });
      const res = await api.get(`/v1/curseforge${path}`);
      expect(res.status, path).toBe(404);
      expect(res.body.error).toBe("not_found");
      expect(JSON.stringify(res.body)).not.toContain("Not Minecraft");
    }
    // Lists: only Minecraft's are kept.
    curseforge.answer = () =>
      Response.json({ data: [mc, other], pagination: { index: 0, resultCount: 2 } });
    const files = await api.get(`/v1/curseforge/mods/${freshId()}/files`);
    expect(files.status).toBe(200);
    expect(files.body.data).toEqual([mc]);
    expect(files.body.pagination).toEqual({ index: 0, resultCount: 2 });
    for (const [path, body] of [
      ["/mods", { modIds: [freshId(), freshId()] }],
      ["/mods/files", { fileIds: [freshId(), freshId()] }],
    ] as const) {
      const res = await api.post(`/v1/curseforge${path}`, body);
      expect(res.status, path).toBe(200);
      expect(res.body.data, path).toEqual([mc]);
    }
    // An answer that isn't the documented shape isn't passed on.
    curseforge.answer = () => Response.json({ data: "?" });
    expect((await api.get(`/v1/curseforge/mods/${freshId()}`)).status).toBe(502);
  });

  it("answers 404 for everything else, without calling CurseForge", async () => {
    const api = new Api();
    for (const [method, path] of [
      ["GET", "/games"],
      ["GET", "/mods"],
      ["GET", "/mods/abc"],
      ["GET", "/mods/1/files/2/download-url"],
      ["GET", "/minecraft/version"],
      ["GET", "/fingerprints/432"],
      ["POST", "/fingerprints/1"],
      ["POST", "/mods/search?gameId=432"],
      ["DELETE", "/mods/1"],
      ["GET", "/mods/1/../../games"],
    ] as const) {
      const res = await api.req(
        method,
        `/v1/curseforge${path}`,
        method === "POST" ? {} : undefined,
      );
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(res.body.error).toBe("not_found");
    }
    expect(curseforge.sent).toHaveLength(0);
  });
});

describe("CurseForge proxy: sanitising", () => {
  it("passes only documented parameters, caps pageSize and forwards no client headers", async () => {
    const api = new Api();
    const res = await api.req(
      "GET",
      "/v1/curseforge/mods/search?pageSize=500&gameId=432&searchFilter=a%20b&evil=1&classId=6&classId=12",
      undefined,
      { authorization: "Bearer player-token", cookie: "a=b", "x-api-key": "someone-elses" },
    );
    expect(res.status).toBe(200);
    const sent = curseforge.sent[0];
    const url = new URL(sent?.url ?? "");
    expect([...url.searchParams.keys()]).toEqual(["classId", "gameId", "pageSize", "searchFilter"]);
    expect(url.searchParams.get("pageSize")).toBe("50");
    expect(url.searchParams.get("classId")).toBe("6");
    expect(url.searchParams.get("searchFilter")).toBe("a b");
    expect(Object.keys(sent?.headers ?? {}).sort()).toEqual(["accept", "user-agent", "x-api-key"]);
    expect(sent?.headers["x-api-key"]).toBe(KEY);
  });

  it("refuses other games and malformed values", async () => {
    const api = new Api();
    for (const q of [
      "/mods/search?gameId=1",
      "/mods/search?classId=6",
      "/mods/search?gameId=432&classId=six",
      "/mods/search?gameId=432&sortOrder=sideways",
      "/mods/search?gameId=432&index=20000",
      "/mods/search?gameId=432&categoryIds=[1,%22x%22]",
      `/mods/search?gameId=432&searchFilter=${"a".repeat(101)}`,
      "/categories?gameId=78022",
      "/mods/1/description?raw=yes",
    ]) {
      const res = await api.get(`/v1/curseforge${q}`);
      expect(res.status, q).toBe(400);
    }
    expect(curseforge.sent).toHaveLength(0);
  });

  it("rebuilds bodies from documented fields, and caps their size", async () => {
    const api = new Api();
    const id = freshId();
    const res = await api.post("/v1/curseforge/mods/files", { fileIds: [id], extra: "x" });
    expect(res.status).toBe(200);
    expect(curseforge.sent[0]?.body).toBe(JSON.stringify({ fileIds: [id] }));
    expect(curseforge.sent[0]?.headers["content-type"]).toBe("application/json");

    for (const body of [
      { fileIds: [] },
      { fileIds: ["1"] },
      { fileIds: [1.5] },
      { fileIds: Array.from({ length: MAX_IDS + 1 }, (_, i) => i + 1) },
    ]) {
      expect((await api.post("/v1/curseforge/mods/files", body)).status).toBe(400);
    }
    const big = await api.req("POST", "/v1/curseforge/mods/files", undefined, {
      "content-type": "application/json",
      "content-length": String(MAX_BODY + 1),
    });
    expect(big.status).toBe(413);
    expect(curseforge.sent).toHaveLength(1);
  });
});

describe("CurseForge proxy: caching", () => {
  it("answers the second time from the cache, whatever the parameter order", async () => {
    const api = new Api();
    const id = freshId();
    const first = await api.get(`/v1/curseforge/mods/${id}/files?pageSize=50&gameVersion=1.20.1`);
    expect(first.headers.get("x-swoop-cache")).toBe("miss");
    expect(first.headers.get("cache-control")).toBe(`public, max-age=${TTL.project}`);
    const second = await api.get(
      `/v1/curseforge/mods/${id}/files?gameVersion=1.20.1&pageSize=50&junk=1`,
    );
    expect(second.headers.get("x-swoop-cache")).toBe("hit");
    expect(second.body).toEqual(first.body);
    expect(curseforge.sent).toHaveLength(1);
  });

  it("keys POSTs on their body", async () => {
    const api = new Api();
    const [a, b] = [freshId(), freshId()];
    expect(
      (await api.post("/v1/curseforge/mods", { modIds: [a] })).headers.get("x-swoop-cache"),
    ).toBe("miss");
    expect(
      (await api.post("/v1/curseforge/mods", { modIds: [a] })).headers.get("x-swoop-cache"),
    ).toBe("hit");
    expect(
      (await api.post("/v1/curseforge/mods", { modIds: [b] })).headers.get("x-swoop-cache"),
    ).toBe("miss");
    expect(curseforge.sent).toHaveLength(2);
  });

  it("caches each kind for its own time, and never caches errors", async () => {
    const api = new Api();
    const id = freshId();
    const search = await api.get(`/v1/curseforge/mods/search?gameId=432&searchFilter=t${id}`);
    expect(search.headers.get("cache-control")).toBe(`public, max-age=${TTL.list}`);
    const log = await api.get(`/v1/curseforge/mods/${id}/files/1/changelog`);
    expect(log.headers.get("cache-control")).toBe(`public, max-age=${TTL.changelog}`);

    curseforge.answer = () => new Response("nope", { status: 404 });
    const missing = await api.get(`/v1/curseforge/mods/${id}`);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBe("no-store");
    curseforge.answer = (url) => Response.json({ data: { id, gameId: 432, path: url.pathname } });
    const found = await api.get(`/v1/curseforge/mods/${id}`);
    expect(found.status).toBe(200);
    expect(found.headers.get("x-swoop-cache")).toBe("miss");
  });
});

describe("CurseForge proxy: limits and failures", () => {
  it("limits each address, with Retry-After", async () => {
    const api = new Api();
    const other = new Api();
    const id = freshId();
    let limited: Awaited<ReturnType<Api["get"]>> | undefined;
    for (let i = 0; i < 20 && !limited; i++) {
      const res = await api.get(`/v1/curseforge/mods/${id}`);
      if (res.status === 429) limited = res;
    }
    expect(limited?.body.error).toBe("rate_limited");
    expect(Number(limited?.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(limited?.headers.get("x-swoop-proxy")).toBe("curseforge");
    // Another address isn't affected.
    expect((await other.get(`/v1/curseforge/mods/${id}`)).status).toBe(200);
  });

  it("caps calls on to CurseForge for everyone together, counting only cache misses", async () => {
    const keys: string[] = [];
    let allow = true;
    const global = {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success: allow };
      },
    };
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as never;
    const call = (path: string, ip: string) =>
      worker.fetch(
        new Request(`${BASE}/v1/curseforge${path}`, { headers: { "cf-connecting-ip": ip } }),
        { ...env, CURSEFORGE_GLOBAL_LIMIT: global } as never,
        ctx,
      );
    const cached = freshId();
    expect((await call(`/mods/${cached}`, "10.200.0.1")).status).toBe(200);
    // Wait for the reply to be cached.
    for (let i = 0; i < 50; i++) {
      const again = await call(`/mods/${cached}`, "10.200.0.2");
      if (again.headers.get("x-swoop-cache") === "hit") break;
    }
    const missesSoFar = curseforge.sent.length;
    expect(keys).toHaveLength(missesSoFar);
    // Every address counts against the same key.
    expect(new Set(keys)).toEqual(new Set([GLOBAL_LIMIT_KEY]));

    allow = false;
    const refused = await call(`/mods/${freshId()}`, "10.200.0.3");
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("60");
    expect(refused.headers.get("x-swoop-proxy")).toBe("curseforge");
    expect(((await refused.json()) as { error: string }).error).toBe("busy");
    expect(curseforge.sent).toHaveLength(missesSoFar);
    // A cache hit never reaches CurseForge, so the cap doesn't apply to it.
    const before = keys.length;
    const hit = await call(`/mods/${cached}`, "10.200.0.4");
    expect(hit.status).toBe(200);
    expect(hit.headers.get("x-swoop-cache")).toBe("hit");
    expect(keys).toHaveLength(before);
  });

  it("logs CurseForge refusing or limiting Swoop's key, without the key", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const api = new Api();
      for (const status of [401, 403, 429, 500]) {
        curseforge.answer = () => new Response("no", { status });
        await api.get(`/v1/curseforge/mods/${freshId()}`);
      }
      const lines = warn.mock.calls.map((args) => args.join(" "));
      expect(lines.filter((l) => l.includes("CurseForge answered"))).toHaveLength(3);
      for (const s of [401, 403, 429])
        expect(lines.some((l) => l.includes(`answered ${s}`))).toBe(true);
      expect(lines.some((l) => l.includes(KEY))).toBe(false);
    } finally {
      warn.mockRestore();
    }
  });

  it("answers 503 without a key, so the launcher can fall back", async () => {
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as never;
    for (const key of [undefined, "", "  "]) {
      const res = await worker.fetch(
        new Request(`${BASE}/v1/curseforge/mods/1`),
        { ...env, CURSEFORGE_API_KEY: key } as never,
        ctx,
      );
      expect(res.status).toBe(503);
      expect(res.headers.get("x-swoop-proxy")).toBe("curseforge");
      expect(((await res.json()) as { error: string }).error).toBe("curseforge_unavailable");
    }
    expect(curseforge.sent).toHaveLength(0);
  });

  it("maps CurseForge's errors, and never passes on its words or the key", async () => {
    const api = new Api();
    const cases: [number, Record<string, string>, number, string][] = [
      [403, {}, 502, "upstream_refused"],
      [401, {}, 502, "upstream_refused"],
      [429, { "retry-after": "17" }, 429, "upstream_rate_limited"],
      [500, {}, 502, "upstream_error"],
      [400, {}, 400, "bad_request"],
      [404, {}, 404, "not_found"],
    ];
    for (const [upstream, headers, status, error] of cases) {
      curseforge.answer = (_url, sent) =>
        new Response(`upstream says no; key was ${sent.headers["x-api-key"]}`, {
          status: upstream,
          headers,
        });
      const res = await api.get(`/v1/curseforge/mods/${freshId()}`);
      expect(res.status, String(upstream)).toBe(status);
      expect(res.body.error).toBe(error);
      expect(JSON.stringify(res.body)).not.toContain("upstream says");
      expect(JSON.stringify(res.body)).not.toContain(KEY);
      if (upstream === 429) expect(res.headers.get("retry-after")).toBe("17");
    }
  });

  it("gives up quickly when CurseForge hangs", async () => {
    curseforge.answer = () => new Promise<Response>(() => {});
    const api = new Api();
    const res = await api.get(`/v1/curseforge/mods/${freshId()}`);
    expect(res.status).toBe(504);
    expect(res.body.error).toBe("upstream_timeout");
  }, 15_000);

  it("never shows the key in any reply", async () => {
    curseforge.answer = (url) => Response.json({ data: { gameId: 432, path: url.pathname } });
    const api = new Api();
    const id = freshId();
    for (const path of [`/mods/${id}`, `/mods/${id}`, "/nope", "/mods/search?gameId=2"]) {
      const res = await api.get(`/v1/curseforge${path}`);
      expect(JSON.stringify(res.body)).not.toContain(KEY);
      for (const [, v] of res.headers) expect(v).not.toContain(KEY);
    }
  });
});
