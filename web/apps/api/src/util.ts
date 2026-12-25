// Small shared pieces: errors, request bodies, ids and secrets, rate limits and the audit
// trail. Kept in step with Raptr Cloud's (web/apps/cloud/src/util.ts in the raptr repo).

import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppEnv, Env } from "./env.ts";

export class ApiError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: string,
    message: string,
    public headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

export const now = (): number => Math.floor(Date.now() / 1000);

/** Request bodies are small JSON objects (a skin upload is at most ~44 KiB of base64);
 *  anything over 64 KiB is refused. */
const MAX_BODY = 64 * 1024;

/** The request's body, read as it arrives and given up on past `max` bytes: Content-Length is
 *  only what the caller says, and may be missing. */
export async function readBytes(c: Context<AppEnv>, max: number): Promise<Uint8Array> {
  const tooBig = () => new ApiError(413, "payload_too_large", "That request is too big.");
  if (Number(c.req.header("content-length") ?? "0") > max) throw tooBig();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = (c.req.raw.body as ReadableStream<Uint8Array> | null)?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw tooBig();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

export async function readBody(c: Context<AppEnv>): Promise<Record<string, unknown>> {
  const text = new TextDecoder().decode(await readBytes(c, MAX_BODY));
  if (text.trim() === "") return {};
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError(400, "bad_request", "The request body isn't valid JSON.");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError(400, "bad_request", "The request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

export function str(
  body: Record<string, unknown>,
  key: string,
  opts: { max?: number; optional?: boolean } = {},
): string | undefined {
  const v = body[key];
  if (v === undefined || v === null || v === "") {
    if (opts.optional) return undefined;
    throw new ApiError(400, "bad_request", `"${key}" is required.`);
  }
  if (typeof v !== "string") throw new ApiError(400, "bad_request", `"${key}" must be a string.`);
  if (v.length > (opts.max ?? 200)) throw new ApiError(400, "bad_request", `"${key}" is too long.`);
  return v;
}

export function reqStr(body: Record<string, unknown>, key: string, max?: number): string {
  return str(body, key, { max }) as string;
}

/** Text without characters nobody can see: control characters, the formatting ones (zero-width
 *  spaces, direction overrides, tags), line and paragraph separators, and letters that draw
 *  nothing. Joiners stay between letters or emoji, where Persian, Indic scripts and combined
 *  emoji need them. `newlines` keeps line breaks (messages). */
export function visibleText(s: string, newlines = false): string {
  return s
    .replace(newlines ? /(?!\n)\p{Cc}/gu : /\p{Cc}/gu, "")
    .replace(
      /(?![\u200c\u200d])[\p{Cf}\p{Cs}\p{Zl}\p{Zp}\u115f\u1160\u2800\u3164\uffa0]|\u034f/gu,
      "",
    )
    .replace(/(?<![\p{L}\p{M}\p{Emoji_Modifier}\p{Extended_Pictographic}])[\u200c\u200d]/gu, "")
    .replace(/[\u200c\u200d](?![\p{L}\p{Extended_Pictographic}])/gu, "")
    .trim();
}

/** A PNG sent as base64 in a JSON body. */
export function decodeBase64(s: string): Uint8Array {
  let bin: string;
  try {
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new Error("not base64");
    bin = atob(s);
  } catch {
    throw new ApiError(400, "bad_request", '"png" must be base64.');
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256(data: string | Uint8Array): Promise<Uint8Array> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

/** Opaque ids: a short prefix and 120 random bits in lowercase base32 (24 characters). */
export function newId(prefix: string): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let out = "";
  let acc = 0;
  let bits = 0;
  for (const b of randomBytes(15)) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += alphabet[(acc >> bits) & 31];
    }
  }
  return `${prefix}_${out}`;
}

/** A random secret (a session token): 256 bits, base64url. */
export function newSecret(prefix = ""): string {
  return prefix + b64url(randomBytes(32));
}

export async function hashSecret(secret: string): Promise<string> {
  return b64url(await sha256(secret));
}

export function clientIp(c: Context<AppEnv>): string {
  return c.req.header("cf-connecting-ip") ?? "unknown";
}

/**
 * The address a rate limit counts: IPv4 as it is, IPv6 by its /64 (one home or one server
 * gets a whole /64, so counting single addresses would be no limit at all).
 */
export function ipBucket(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = [
    ...left,
    ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"),
    ...right,
  ];
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}

// --- Rate limits ---------------------------------------------------------------------------

export interface Limit {
  bucket: string;
  max: number;
  /** Window length in seconds. */
  window: number;
}

export const LIMITS = {
  /** Challenges and verifications per address. */
  auth: { bucket: "auth", max: 30, window: 600 },
  /** Uploads per player a day, and per address a day (many accounts behind one address). */
  upload: { bucket: "upload", max: 20, window: 86400 },
  uploadIp: { bucket: "upload-ip", max: 60, window: 86400 },
  /** Likes and unlikes per player. */
  like: { bucket: "like", max: 300, window: 3600 },
  /** Reports per player a day. */
  report: { bucket: "report", max: 30, window: 86400 },
  /** Download calls per address an hour (each skin's count is kept separately below). */
  download: { bucket: "download-ip", max: 120, window: 3600 },
  /** Friend requests per player an hour (each asks Mojang for a name). */
  friendRequest: { bucket: "friend-request", max: 30, window: 3600 },
  /** Accepting, declining, removing, blocking and settings, per player. */
  friends: { bucket: "friends", max: 120, window: 600 },
  /** Direct messages per player a minute. */
  message: { bucket: "message", max: 30, window: 60 },
  /** Party invites per player. */
  invite: { bucket: "invite", max: 20, window: 600 },
  /** Presence connections per player (a launcher reconnecting with backoff makes a few). */
  presence: { bucket: "presence", max: 60, window: 600 },
  /** Equipping and unequipping cosmetics, per player. */
  cosmetics: { bucket: "cosmetics", max: 120, window: 600 },
  /** Checkouts opened per player an hour (each is a few calls to PayNow). */
  checkout: { bucket: "checkout", max: 20, window: 3600 },
} satisfies Record<string, Limit>;

/** A download is counted once per address per skin a day (the counter, not a refusal). */
export const DOWNLOAD_COUNT: Limit = { bucket: "download", max: 1, window: 86400 };

/** The longest window of any limit: the cleanup's fallback for buckets it doesn't know. */
export const LONGEST_WINDOW = 86400;

/** The limits' buckets grouped by window length, for the cleanup: a row goes once its
 *  window has ended. */
export function bucketsByWindow(
  limits: Limit[] = [...Object.values(LIMITS), DOWNLOAD_COUNT],
): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const l of limits) out.set(l.window, [...(out.get(l.window) ?? []), l.bucket]);
  return out;
}

/** Counts one hit against `limit` for `who`; returns the count in this window. Once the
 *  count is past `max` it stops going up (the row isn't written again), and the answer is
 *  `max + 1`: a caller who keeps going past the limit costs no more writes. */
async function hit(env: Env, limit: Limit, who: string): Promise<{ count: number; retry: number }> {
  const t = now();
  // The window's start time, so the hourly cleanup can drop old windows of any length.
  const window = Math.floor(t / limit.window) * limit.window;
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window, count) VALUES (?, ?, 1)
     ON CONFLICT (key, window) DO UPDATE SET count = count + 1 WHERE count <= ?
     RETURNING count`,
  )
    .bind(`${limit.bucket}:${who}`, window, limit.max)
    .first<{ count: number }>();
  // No row back: the update's WHERE held it, so the window is already past the limit.
  return { count: row?.count ?? limit.max + 1, retry: window + limit.window - t };
}

/** Counts one hit against `limit` for `who`; throws 429 once the window is full. */
export async function rateLimit(env: Env, limit: Limit, who: string): Promise<void> {
  const { count, retry } = await hit(env, limit, who);
  if (count > limit.max) {
    throw new ApiError(429, "rate_limited", "Too many tries. Wait a little and try again.", {
      "Retry-After": String(retry),
    });
  }
}

/** Counts one hit; true while the window still has room (for counters that never refuse). */
export async function withinLimit(env: Env, limit: Limit, who: string): Promise<boolean> {
  return (await hit(env, limit, who)).count <= limit.max;
}

/** A Workers rate-limiting binding, per address: the public routes, where a D1 row per request
 *  would cost more than the answer. Without the binding (tests, self-hosting) there's no limit. */
export async function limitAddress(c: Context<AppEnv>, limit: RateLimit | undefined) {
  if (!limit) return;
  const { success } = await limit.limit({ key: ipBucket(clientIp(c)) });
  if (!success) {
    throw new ApiError(429, "rate_limited", "Too many requests. Wait a minute and try again.", {
      "Retry-After": "60",
    });
  }
}

// --- Edge cache -----------------------------------------------------------------------------

/** Answers from the Workers cache (or makes the body and caches it for `ttl` seconds), with an
 *  ETag; a matching If-None-Match gets 304. Only for answers that are the same for everyone. */
export async function cachedJson(
  c: Context<AppEnv>,
  key: Request,
  ttl: number,
  make: () => Promise<unknown>,
  extra: Record<string, string> = {},
): Promise<Response> {
  const cache = caches.default;
  const cacheControl = `public, max-age=${ttl}`;
  let body: string;
  let etag: string;
  const hit = await cache.match(key);
  if (hit) {
    body = await hit.text();
    etag = hit.headers.get("ETag") ?? "";
  } else {
    body = JSON.stringify(await make());
    etag = `"${b64url(await sha256(body)).slice(0, 27)}"`;
    c.executionCtx.waitUntil(
      cache.put(
        key,
        new Response(body, {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": cacheControl,
            ETag: etag,
          },
        }),
      ),
    );
  }
  const headers = { "Cache-Control": cacheControl, ETag: etag, ...extra };
  const asked = c.req.header("if-none-match");
  if (asked && etag && asked.split(",").some((t) => t.trim().replace(/^W\//, "") === etag)) {
    return c.body(null, 304, headers);
  }
  return c.body(body, 200, { ...headers, "Content-Type": "application/json; charset=UTF-8" });
}

/** A D1 write that lost a race to an equal one: a UNIQUE or PRIMARY KEY constraint failed. */
export function isConstraintError(e: unknown): boolean {
  return /UNIQUE constraint failed|PRIMARY KEY constraint failed|SQLITE_CONSTRAINT/i.test(
    e instanceof Error ? e.message : String(e),
  );
}

// --- Audit ----------------------------------------------------------------------------------

/** The address the audit log keeps: IPv4 by its /24, IPv6 by its /64, never a whole one. */
export function ipPrefix(ip: string): string | null {
  if (ip.includes(":")) return ipBucket(ip);
  const parts = ip.split(".");
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) return null;
  return `${parts.slice(0, 3).join(".")}.0/24`;
}

export interface AuditEntry {
  action: string;
  uuid?: string | null;
  target?: string | null;
  detail?: string | null;
}

/** One audit row, as a statement (to batch with the change it records). */
export function auditStatement(c: Context<AppEnv>, entry: AuditEntry): D1PreparedStatement {
  return c.env.DB.prepare(
    "INSERT INTO audit (at, uuid, action, target, detail, ip) VALUES (?, ?, ?, ?, ?, ?)",
  ).bind(
    now(),
    entry.uuid ?? null,
    entry.action,
    entry.target ?? null,
    entry.detail?.slice(0, 500) ?? null,
    ipPrefix(clientIp(c)),
  );
}

// --- Origins --------------------------------------------------------------------------------

/** The launcher's web view (macOS/Linux, then Windows over http and https) and the site:
 *  always allowed. */
const BUILT_IN_ORIGINS = [
  "tauri://localhost",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "https://swoopclient.com",
  "https://www.swoopclient.com",
];

export function allowedOrigins(env: Env): string[] {
  const extra = (env.APP_ORIGIN ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...BUILT_IN_ORIGINS, ...extra];
}

/** A Minecraft UUID as the API keeps it: 32 lowercase hex characters, or null. */
export function normUuid(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const u = s.trim().replace(/-/g, "").toLowerCase();
  return /^[0-9a-f]{32}$/.test(u) ? u : null;
}

function admins(env: Env): string[] {
  return (env.ADMIN_UUIDS ?? "")
    .split(",")
    .map(normUuid)
    .filter((u) => u !== null);
}

export function isAdmin(env: Env, uuid: string): boolean {
  return admins(env).includes(uuid);
}

/** Whether anyone can moderate. Sharing skins is off until someone can. */
export function hasAdmins(env: Env): boolean {
  return admins(env).length > 0;
}
