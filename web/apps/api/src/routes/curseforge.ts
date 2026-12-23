// CurseForge proxy (docs/swoop-api.md, "CurseForge"). The launcher browses CurseForge
// through here so players never need an API key of their own: the Worker adds Swoop's key
// (the CURSEFORGE_API_KEY secret) and forwards a short allowlist of read-only calls to
// api.curseforge.com, with only the query parameters and body fields CurseForge documents
// for them. Replies are cached at the edge (caches.default); each address is rate limited,
// and calls that miss the cache (the ones that spend Swoop's key) have a cap of their own
// across all addresses. Projects and files from other games are left out (404 for one, and
// missing from a list). File downloads never come through here: CurseForge's CDN needs no
// key.
//
//   GET  /v1/curseforge/mods/search                          search (Minecraft only)
//   GET  /v1/curseforge/categories                           categories (Minecraft only)
//   GET  /v1/curseforge/mods/:modId                          a project
//   GET  /v1/curseforge/mods/:modId/description              its description (HTML)
//   GET  /v1/curseforge/mods/:modId/files                    its files
//   GET  /v1/curseforge/mods/:modId/files/:fileId            one file
//   GET  /v1/curseforge/mods/:modId/files/:fileId/changelog  one file's changelog (HTML)
//   POST /v1/curseforge/mods {modIds, filterPcOnly?}         several projects
//   POST /v1/curseforge/mods/files {fileIds}                 several files
//   POST /v1/curseforge/fingerprints/432 {fingerprints}      which files these are
//
// Anything else is 404. Every reply carries `X-Swoop-Proxy: curseforge`, so the launcher can
// tell this proxy's answers (errors included) from anything else at the address.

import { type Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppEnv } from "../env.ts";
import { clientIp, hex, ipBucket, sha256 } from "../util.ts";

export const CURSEFORGE_API = "https://api.curseforge.com/v1";
/** CurseForge's id for Minecraft: the only game Swoop proxies. Search and categories ask
 *  for it; projects and files fetched by id are checked against it (`minecraftOnly`). */
const MINECRAFT = "432";
/** The one key every call that misses the cache counts against (CURSEFORGE_GLOBAL_LIMIT). */
export const GLOBAL_LIMIT_KEY = "curseforge-upstream";
/** How long CurseForge gets before the proxy gives up, so the launcher hears back quickly. */
export const UPSTREAM_TIMEOUT_MS = 8000;
/** POST bodies are short lists of ids. */
export const MAX_BODY = 32 * 1024;
/** Ids in one batch call (a big modpack names a few hundred mods). */
export const MAX_IDS = 2000;
/** CurseForge's own page size limit. */
export const MAX_PAGE_SIZE = 50;
/** CurseForge answers nothing past result 10,000. */
const MAX_INDEX = 10_000;
/** Longest text in a query parameter (a search, a version, a slug). */
const MAX_TEXT = 100;

/** Seconds a reply is cached for. */
export const TTL = {
  /** Search results and categories change through the day. */
  list: 600,
  /** Projects, files and descriptions. */
  project: 1800,
  /** A file's changelog doesn't change once it's published. */
  changelog: 86400,
} as const;

type Param = "game" | "int" | "intList" | "text" | "textList" | "bool" | "order" | "pageSize";

interface Endpoint {
  method: "GET" | "POST";
  path: RegExp;
  /** The query parameters CurseForge documents for it, and what each must look like. */
  params?: Record<string, Param>;
  /** The body CurseForge documents for it, rebuilt from the request's (POST only). */
  body?: (raw: Record<string, unknown>) => Record<string, unknown>;
  /** Its `data` is a project or file (`one`: 404 unless it's Minecraft's) or a list of them
   *  (`list`: other games' left out), each with CurseForge's `gameId`. */
  game?: "one" | "list";
  ttl: number;
}

const ID = "[1-9][0-9]{0,11}";

const ENDPOINTS: Endpoint[] = [
  {
    method: "GET",
    path: /^\/mods\/search$/,
    params: {
      gameId: "game",
      classId: "int",
      categoryId: "int",
      categoryIds: "intList",
      gameVersion: "text",
      gameVersions: "textList",
      searchFilter: "text",
      sortField: "int",
      sortOrder: "order",
      modLoaderType: "int",
      modLoaderTypes: "intList",
      gameVersionTypeId: "int",
      authorId: "int",
      primaryAuthorId: "int",
      slug: "text",
      index: "int",
      pageSize: "pageSize",
    },
    ttl: TTL.list,
  },
  {
    method: "GET",
    path: /^\/categories$/,
    params: { gameId: "game", classId: "int", classesOnly: "bool" },
    ttl: TTL.list,
  },
  { method: "GET", path: new RegExp(`^/mods/${ID}$`), game: "one", ttl: TTL.project },
  {
    method: "GET",
    path: new RegExp(`^/mods/${ID}/description$`),
    params: { raw: "bool", stripped: "bool", markup: "bool" },
    ttl: TTL.project,
  },
  {
    method: "GET",
    path: new RegExp(`^/mods/${ID}/files$`),
    params: {
      gameVersion: "text",
      modLoaderType: "int",
      gameVersionTypeId: "int",
      index: "int",
      pageSize: "pageSize",
    },
    game: "list",
    ttl: TTL.project,
  },
  {
    method: "GET",
    path: new RegExp(`^/mods/${ID}/files/${ID}$`),
    game: "one",
    ttl: TTL.project,
  },
  {
    method: "GET",
    path: new RegExp(`^/mods/${ID}/files/${ID}/changelog$`),
    ttl: TTL.changelog,
  },
  {
    method: "POST",
    path: /^\/mods$/,
    body: (raw) => {
      const out: Record<string, unknown> = { modIds: ids(raw.modIds, "modIds") };
      if (raw.filterPcOnly !== undefined) out.filterPcOnly = bool(raw.filterPcOnly, "filterPcOnly");
      return out;
    },
    game: "list",
    ttl: TTL.project,
  },
  {
    method: "POST",
    path: /^\/mods\/files$/,
    body: (raw) => ({ fileIds: ids(raw.fileIds, "fileIds") }),
    game: "list",
    ttl: TTL.project,
  },
  {
    method: "POST",
    path: new RegExp(`^/fingerprints/${MINECRAFT}$`),
    body: (raw) => ({ fingerprints: ids(raw.fingerprints, "fingerprints", true) }),
    ttl: TTL.project,
  },
];

class BadRequest extends Error {}

function ids(v: unknown, name: string, zero = false): number[] {
  if (!Array.isArray(v) || v.length === 0) throw new BadRequest(`"${name}" must be a list of ids.`);
  if (v.length > MAX_IDS) throw new BadRequest(`"${name}" has more than ${MAX_IDS} ids.`);
  for (const n of v) {
    // Fingerprints are unsigned 32-bit numbers and may be 0; ids are positive.
    if (!Number.isSafeInteger(n) || n < (zero ? 0 : 1)) {
      throw new BadRequest(`"${name}" must be a list of whole numbers.`);
    }
  }
  return v as number[];
}

function bool(v: unknown, name: string): boolean {
  if (typeof v !== "boolean") throw new BadRequest(`"${name}" must be true or false.`);
  return v;
}

const INT_RE = /^(0|[1-9][0-9]{0,11})$/;
/** Text without control characters. */
const plain = (v: string) => ![...v].some((ch) => ch < " " || ch === "\x7f");

/** One query parameter's value, checked and normalised; throws BadRequest when it's wrong. */
function param(name: string, kind: Param, v: string): string {
  const bad = () => new BadRequest(`"${name}" isn't valid.`);
  switch (kind) {
    case "game":
      if (v !== MINECRAFT) throw new BadRequest("Only Minecraft (gameId 432) is available.");
      return v;
    case "int": {
      if (!INT_RE.test(v)) throw bad();
      if (name === "index" && Number(v) > MAX_INDEX) throw bad();
      return v;
    }
    case "pageSize": {
      if (!INT_RE.test(v) || v === "0") throw bad();
      return String(Math.min(Number(v), MAX_PAGE_SIZE));
    }
    case "bool":
      if (v !== "true" && v !== "false") throw bad();
      return v;
    case "order":
      if (v !== "asc" && v !== "desc") throw bad();
      return v;
    case "text":
      if (v.length > MAX_TEXT || !plain(v)) throw bad();
      return v;
    case "intList":
    case "textList": {
      // CurseForge takes lists as JSON arrays: [1,4] or ["1.20.1","1.21.1"].
      let list: unknown;
      try {
        list = JSON.parse(v);
      } catch {
        throw bad();
      }
      if (!Array.isArray(list) || list.length === 0 || list.length > 10) throw bad();
      const ok =
        kind === "intList"
          ? list.every((x) => Number.isSafeInteger(x) && x >= 0)
          : list.every((x) => typeof x === "string" && x.length <= MAX_TEXT && plain(x));
      if (!ok) throw bad();
      return JSON.stringify(list);
    }
  }
}

/** The upstream URL for a request: allowed parameters only, each once, in a fixed order, so
 *  equal requests share a cache entry. */
export function upstreamUrl(path: string, query: URLSearchParams, allowed: Endpoint["params"]) {
  const out = new URLSearchParams();
  for (const [name, kind] of Object.entries(allowed ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const v = query.get(name);
    if (v === null || v === "") continue;
    out.set(name, param(name, kind, v));
  }
  if (allowed?.gameId && !out.has("gameId")) {
    throw new BadRequest("Only Minecraft (gameId 432) is available.");
  }
  const qs = out.toString();
  return `${CURSEFORGE_API}${path}${qs ? `?${qs}` : ""}`;
}

const isMinecraft = (v: unknown) =>
  typeof v === "object" && v !== null && (v as { gameId?: unknown }).gameId === Number(MINECRAFT);

/** CurseForge's answer with other games' projects and files taken out: the text to send,
 *  `"other_game"` when the one thing asked for isn't Minecraft's, or null when the answer
 *  isn't the shape CurseForge documents. */
export function minecraftOnly(text: string, kind: "one" | "list"): string | "other_game" | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof json !== "object" || json === null) return null;
  const data = (json as { data?: unknown }).data;
  if (kind === "one") {
    if (typeof data !== "object" || data === null) return null;
    return isMinecraft(data) ? text : "other_game";
  }
  if (!Array.isArray(data)) return null;
  const kept = data.filter(isMinecraft);
  return kept.length === data.length ? text : JSON.stringify({ ...json, data: kept });
}

const PROXY_HEADER = "X-Swoop-Proxy";

function fail(
  c: Context<AppEnv>,
  status: ContentfulStatusCode,
  error: string,
  message: string,
  headers: Record<string, string> = {},
): Response {
  return c.json({ error, message }, status, {
    [PROXY_HEADER]: "curseforge",
    "Cache-Control": "no-store",
    ...headers,
  });
}

function reply(body: string, ttl: number, cache: "hit" | "miss"): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${ttl}`,
      [PROXY_HEADER]: "curseforge",
      "X-Swoop-Cache": cache,
    },
  });
}

async function readJson(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  if (Number(c.req.header("content-length") ?? "0") > MAX_BODY) {
    throw new BadRequest("That request is too big.");
  }
  const text = await c.req.text();
  if (text.length > MAX_BODY) throw new BadRequest("That request is too big.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new BadRequest("The request body isn't valid JSON.");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new BadRequest("The request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

export const curseforgeRoutes = new Hono<AppEnv>();

curseforgeRoutes.all("/*", async (c) => {
  const url = new URL(c.req.url);
  const path = url.pathname.replace(/^\/v1\/curseforge/, "");
  const method = c.req.method;
  const endpoint = ENDPOINTS.find((e) => e.method === method && e.path.test(path));
  if (!endpoint) return fail(c, 404, "not_found", "No such endpoint.");

  const key = c.env.CURSEFORGE_API_KEY?.trim();
  if (!key) {
    return fail(
      c,
      503,
      "curseforge_unavailable",
      "Swoop's CurseForge access isn't set up on this server.",
    );
  }

  // Cache hits count too: the limit is about how hard one address can lean on the Worker.
  if (c.env.CURSEFORGE_LIMIT) {
    const { success } = await c.env.CURSEFORGE_LIMIT.limit({ key: ipBucket(clientIp(c)) });
    if (!success) {
      return fail(c, 429, "rate_limited", "Too many CurseForge requests. Try again in a minute.", {
        "Retry-After": "60",
      });
    }
  }

  let target: string;
  let body: string | undefined;
  let cacheKey: string;
  try {
    target = upstreamUrl(path, url.searchParams, endpoint.params);
    cacheKey = target;
    if (endpoint.body) {
      body = JSON.stringify(endpoint.body(await readJson(c)));
      // The Cache API keys on GET URLs: a POST is keyed by its URL and its body's hash.
      cacheKey = `${target}?body=${hex(await sha256(body))}`;
    }
  } catch (e) {
    if (e instanceof BadRequest) {
      const status = e.message === "That request is too big." ? 413 : 400;
      return fail(c, status, status === 413 ? "payload_too_large" : "bad_request", e.message);
    }
    throw e;
  }

  const cache = (caches as unknown as { default: Cache }).default;
  const cacheRequest = new Request(cacheKey, { method: "GET" });
  const hit = await cache.match(cacheRequest);
  if (hit) return reply(await hit.text(), endpoint.ttl, "hit");

  // Past the cache, a call spends Swoop's key: these have one cap for everyone, so many
  // addresses together can't run through CurseForge's allowance.
  if (c.env.CURSEFORGE_GLOBAL_LIMIT) {
    const { success } = await c.env.CURSEFORGE_GLOBAL_LIMIT.limit({ key: GLOBAL_LIMIT_KEY });
    if (!success) {
      console.warn("curseforge: the global limit on calls to CurseForge was reached");
      return fail(c, 429, "busy", "Swoop's CurseForge access is busy. Try again in a minute.", {
        "Retry-After": "60",
      });
    }
  }

  let res: Response;
  try {
    res = await fetch(target, {
      method,
      // Only what CurseForge needs: never the client's headers.
      headers: {
        "x-api-key": key,
        Accept: "application/json",
        "User-Agent": "swoop-api (+https://swoopclient.com)",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return timedOut
      ? fail(c, 504, "upstream_timeout", "CurseForge took too long to answer.")
      : fail(c, 502, "upstream_unreachable", "CurseForge couldn't be reached.");
  }

  // CurseForge's error bodies are never passed on: only a status and Swoop's own words.
  if (!res.ok) {
    await res.body?.cancel();
    // The key refused, or CurseForge limiting Swoop: worth seeing in the logs (never the key).
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      console.warn(`curseforge: CurseForge answered ${res.status} for ${method} ${path}`);
    }
    switch (res.status) {
      case 400:
        return fail(c, 400, "bad_request", "CurseForge didn't accept that request.");
      case 404:
        return fail(c, 404, "not_found", "CurseForge has no such project or file.");
      case 429: {
        const retry = Number(res.headers.get("retry-after"));
        return fail(c, 429, "upstream_rate_limited", "CurseForge is busy. Try again shortly.", {
          "Retry-After": String(Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : 60),
        });
      }
      case 401:
      case 403:
        return fail(c, 502, "upstream_refused", "CurseForge refused Swoop's request.");
      default:
        return fail(c, 502, "upstream_error", `CurseForge answered ${res.status}.`);
    }
  }

  let text = await res.text();
  if (endpoint.game) {
    const checked = minecraftOnly(text, endpoint.game);
    if (checked === "other_game") {
      return fail(c, 404, "not_found", "CurseForge has no such Minecraft project or file.");
    }
    if (checked === null) {
      return fail(c, 502, "upstream_error", "CurseForge's answer wasn't what Swoop expected.");
    }
    text = checked;
  }
  const out = reply(text, endpoint.ttl, "miss");
  const put = cache.put(cacheRequest, out.clone()).catch(() => {});
  try {
    c.executionCtx.waitUntil(put);
  } catch {
    await put;
  }
  return out;
});
