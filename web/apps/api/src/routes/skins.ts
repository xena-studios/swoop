// The community skin gallery (docs/swoop-api.md, "Skins"): browsing is open to everyone;
// uploading, likes and reports need a signed-in Minecraft account.

import { type Context, Hono, type MiddlewareHandler } from "hono";
import { me, optionalAuth, requireAuth } from "../auth.ts";
import type { AppEnv, Env } from "../env.ts";
import { HOUSE_UUID } from "../house.ts";
import { PngError, sanitizeSkin } from "../png.ts";
import {
  ApiError,
  auditStatement,
  b64url,
  cachedJson,
  clientIp,
  DOWNLOAD_COUNT,
  decodeBase64,
  hasAdmins,
  hex,
  ipBucket,
  isConstraintError,
  LIMITS,
  limitAddress,
  newId,
  now,
  rateLimit,
  readBody,
  reqStr,
  sha256,
  str,
  visibleText,
  withinLimit,
} from "../util.ts";

export const skinRoutes = new Hono<AppEnv>();

/** Skins one player can have shared at once. */
export const MAX_SKINS_PER_PLAYER = 200;
const MAX_TAGS = 5;
const PAGE_DEFAULT = 24;
const PAGE_MAX = 60;
/** How long a guest's list or skin may be cached, in seconds. */
const LIST_TTL = 30;
/** Trending counts likes from this many days back. */
const TRENDING_DAYS = 7;
export const REPORT_REASONS = ["inappropriate", "stolen", "spam", "other"] as const;

type Sort = "newest" | "popular" | "trending";

interface SkinRow {
  id: string;
  hash: string;
  owner_uuid: string;
  owner_name: string;
  name: string;
  model: "classic" | "slim";
  width: number;
  height: number;
  created_at: number;
  likes: number;
  downloads: number;
  hidden: number;
  score?: number;
}

export interface Skin {
  id: string;
  name: string;
  model: "classic" | "slim";
  tags: string[];
  width: number;
  height: number;
  /** Who shared it. Null for Swoop's own skins. */
  owner: { uuid: string; name: string } | null;
  created: number;
  likes: number;
  downloads: number;
  /** The PNG, cached for good (its address is its hash). */
  texture: string;
  /** Signed-in requests only: whether you've liked it. */
  liked?: boolean;
  /** Your own skins and admins only: hidden while reports are reviewed. */
  hidden?: boolean;
}

export function textureUrl(env: Env, hash: string): string {
  return `${env.API_URL.replace(/\/$/, "")}/v1/textures/${hash}.png`;
}

export function skinOwner(uuid: string, name: string): Skin["owner"] {
  return uuid === HOUSE_UUID ? null : { uuid, name };
}

/** Fills in tags (and `liked` for a signed-in viewer) for rows from one query. */
async function present(
  c: Context<AppEnv>,
  rows: SkinRow[],
  opts: { showHidden?: boolean } = {},
): Promise<Skin[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const marks = ids.map(() => "?").join(", ");
  const tags = await c.env.DB.prepare(
    `SELECT skin_id, tag FROM skin_tags WHERE skin_id IN (${marks}) ORDER BY tag`,
  )
    .bind(...ids)
    .all<{ skin_id: string; tag: string }>();
  const byId = new Map<string, string[]>();
  for (const t of tags.results) byId.set(t.skin_id, [...(byId.get(t.skin_id) ?? []), t.tag]);
  const p = c.get("principal");
  let liked = new Set<string>();
  if (p) {
    const l = await c.env.DB.prepare(
      `SELECT skin_id FROM likes WHERE uuid = ? AND skin_id IN (${marks})`,
    )
      .bind(p.uuid, ...ids)
      .all<{ skin_id: string }>();
    liked = new Set(l.results.map((r) => r.skin_id));
  }
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    model: r.model,
    tags: byId.get(r.id) ?? [],
    width: r.width,
    height: r.height,
    owner: skinOwner(r.owner_uuid, r.owner_name),
    created: r.created_at,
    likes: r.likes,
    downloads: r.downloads,
    texture: textureUrl(c.env, r.hash),
    ...(p ? { liked: liked.has(r.id) } : {}),
    ...(opts.showHidden ? { hidden: r.hidden !== 0 } : {}),
  }));
}

function encodeCursor(row: SkinRow): string {
  return b64url(new TextEncoder().encode(JSON.stringify([row.score, row.created_at, row.id])));
}

/** The last row of a page: its score, when it was shared and its id. */
type Cursor = [score: number, created: number, id: string];

function decodeCursor(cursor: string | undefined): Cursor | null {
  if (!cursor) return null;
  try {
    const json = atob(cursor.replace(/-/g, "+").replace(/_/g, "/"));
    const v = JSON.parse(json) as unknown;
    if (
      Array.isArray(v) &&
      v.length === 3 &&
      typeof v[0] === "number" &&
      typeof v[1] === "number" &&
      typeof v[2] === "string"
    ) {
      return [v[0], v[1], v[2]];
    }
  } catch {
    // fall through
  }
  throw new ApiError(400, "bad_request", "That page link is broken.");
}

function normalizeTag(t: string): string {
  return t.trim().toLowerCase();
}

function validTag(t: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,19}$/.test(t);
}

/** The gallery's public reads, per address, before the session or the skins are looked up. */
const galleryLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
  await limitAddress(c, c.env.GALLERY_LIMIT);
  await next();
};

skinRoutes.get("/skins", galleryLimit, optionalAuth, async (c) => {
  const q = c.req.query();
  const sort: Sort =
    q.sort === "popular" || q.sort === "trending" || q.sort === undefined || q.sort === "newest"
      ? ((q.sort ?? "newest") as Sort)
      : (() => {
          throw new ApiError(400, "bad_request", "sort is newest, popular or trending.");
        })();
  const limit = Math.min(PAGE_MAX, Math.max(1, Number.parseInt(q.limit ?? "", 10) || PAGE_DEFAULT));
  const cursor = decodeCursor(q.cursor);
  const tag = q.tag ? normalizeTag(q.tag) : "";
  if (tag && !validTag(tag)) throw new ApiError(400, "bad_request", "That isn't a tag.");
  const term = (q.q ?? "").trim().slice(0, 40);
  if (q.owner && !/^[0-9a-f]{32}$/.test(q.owner)) {
    throw new ApiError(400, "bad_request", "That isn't a UUID.");
  }
  const list: ListQuery = { sort, limit, cursor, tag, term, owner: q.owner ?? "" };
  const vary = { Vary: "Authorization" };
  if (c.get("principal")) {
    c.header("Vary", vary.Vary);
    c.header("Cache-Control", "private, no-store");
    return c.json(await listSkins(c, list));
  }
  // The same page for every guest, so it's cached under the query as understood here: unknown
  // parameters, their order and the case of a search (LIKE ignores it for A to Z) don't matter.
  const key = new URL("/v1/skins", c.req.url);
  key.search = new URLSearchParams({
    sort,
    limit: String(limit),
    cursor: cursor ? JSON.stringify(cursor) : "",
    tag,
    q: term.replace(/[A-Z]/g, (l) => l.toLowerCase()),
    owner: list.owner,
  }).toString();
  return cachedJson(c, new Request(key), LIST_TTL, () => listSkins(c, list), vary);
});

interface ListQuery {
  sort: Sort;
  limit: number;
  cursor: Cursor | null;
  tag: string;
  term: string;
  owner: string;
}

/** What each sort orders by, highest first, in the order of its index (skins_newest,
 *  skins_popular): the last column is always the id, so no two rows tie. */
const ORDER: Record<Sort, string[]> = {
  newest: ["s.created_at", "s.id"],
  popular: ["s.likes", "s.created_at", "s.id"],
  trending: ["COALESCE(r.n, 0)", "s.created_at", "s.id"],
};

async function listSkins(c: Context<AppEnv>, q: ListQuery) {
  const order = ORDER[q.sort];
  const where: string[] = ["s.hidden = 0"];
  const binds: unknown[] = [];
  let recent = "";
  if (q.sort === "trending") {
    recent = `LEFT JOIN (SELECT skin_id, COUNT(*) AS n FROM likes WHERE at > ? GROUP BY skin_id) r
      ON r.skin_id = s.id`;
    binds.push(now() - TRENDING_DAYS * 86400);
  }
  if (q.tag) {
    where.push("s.id IN (SELECT skin_id FROM skin_tags WHERE tag = ?)");
    binds.push(q.tag);
  }
  if (q.term) {
    where.push("s.name LIKE ? ESCAPE '\\'");
    binds.push(`%${q.term.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
  }
  if (q.owner) {
    where.push("s.owner_uuid = ?");
    binds.push(q.owner);
  }
  if (q.cursor) {
    where.push(`(${order.join(", ")}) < (${order.map(() => "?").join(", ")})`);
    binds.push(...q.cursor.slice(-order.length));
  }
  const rows = await c.env.DB.prepare(
    `SELECT s.*, p.name AS owner_name, ${order[0]} AS score
     FROM skins s JOIN players p ON p.uuid = s.owner_uuid ${recent}
     WHERE ${where.join(" AND ")}
     ORDER BY ${order.map((o) => `${o} DESC`).join(", ")} LIMIT ?`,
  )
    .bind(...binds, q.limit + 1)
    .all<SkinRow>();
  const more = rows.results.length > q.limit;
  const pageRows = rows.results.slice(0, q.limit);
  const last = pageRows.at(-1);
  return {
    skins: await present(c, pageRows),
    next: more && last ? encodeCursor(last) : null,
  };
}

async function loadSkin(env: Env, id: string): Promise<SkinRow | null> {
  return env.DB.prepare(
    `SELECT s.*, p.name AS owner_name FROM skins s JOIN players p ON p.uuid = s.owner_uuid
     WHERE s.id = ?`,
  )
    .bind(id)
    .first<SkinRow>();
}

/** A skin as the viewer may see it: hidden ones only to their owner and admins. */
async function visibleSkin(c: Context<AppEnv>, id: string): Promise<SkinRow> {
  const row = await loadSkin(c.env, id);
  const p = c.get("principal");
  if (!row || (row.hidden && !(p && (p.admin || p.uuid === row.owner_uuid)))) {
    throw new ApiError(404, "not_found", "That skin isn't there any more.");
  }
  return row;
}

skinRoutes.get("/skins/:id", galleryLimit, optionalAuth, async (c) => {
  const row = await visibleSkin(c, c.req.param("id"));
  const p = c.get("principal");
  const [skin] = await present(c, [row], {
    showHidden: !!p && (p.admin || p.uuid === row.owner_uuid),
  });
  // The same for every guest; a signed-in answer carries `liked`.
  c.header("Vary", "Authorization");
  c.header("Cache-Control", p ? "private, no-store" : `public, max-age=${LIST_TTL}`);
  return c.json(skin);
});

/** Your own skins, hidden ones included. */
skinRoutes.get("/me/skins", requireAuth, async (c) => {
  const p = me(c);
  const rows = await c.env.DB.prepare(
    `SELECT s.*, p.name AS owner_name FROM skins s JOIN players p ON p.uuid = s.owner_uuid
     WHERE s.owner_uuid = ? ORDER BY s.created_at DESC, s.id DESC LIMIT ?`,
  )
    .bind(p.uuid, MAX_SKINS_PER_PLAYER)
    .all<SkinRow>();
  c.header("Cache-Control", "private, no-store");
  return c.json({ skins: await present(c, rows.results, { showHidden: true }) });
});

skinRoutes.post("/skins", requireAuth, async (c) => {
  const p = me(c);
  // Nothing goes in the gallery that nobody could take out again.
  if (!hasAdmins(c.env)) {
    console.warn("skins: an upload was refused because ADMIN_UUIDS names no moderator");
    throw new ApiError(
      503,
      "uploads_closed",
      "Sharing skins isn't open right now. You can still browse the gallery.",
    );
  }
  const body = await readBody(c);
  const name = visibleText(reqStr(body, "name", 40));
  if (!name) throw new ApiError(400, "bad_request", "Give the skin a name.");
  const model = str(body, "model", { optional: true, max: 10 }) ?? "classic";
  if (model !== "classic" && model !== "slim") {
    throw new ApiError(400, "bad_request", "model is classic or slim.");
  }
  const rawTags = body.tags ?? [];
  if (!Array.isArray(rawTags) || rawTags.some((t) => typeof t !== "string")) {
    throw new ApiError(400, "bad_request", '"tags" must be a list of words.');
  }
  const tags = [...new Set((rawTags as string[]).map(normalizeTag))].filter(Boolean);
  if (tags.length > MAX_TAGS) throw new ApiError(400, "bad_request", `At most ${MAX_TAGS} tags.`);
  if (!tags.every(validTag)) {
    throw new ApiError(
      400,
      "bad_request",
      "Tags are up to 20 lowercase letters, digits and dashes.",
    );
  }
  const pngB64 = reqStr(body, "png", 40_000);

  const banned = await c.env.DB.prepare("SELECT 1 AS ok FROM bans WHERE uuid = ? AND uploads = 1")
    .bind(p.uuid)
    .first();
  if (banned) {
    throw new ApiError(403, "upload_banned", "Your account can't share skins.");
  }
  await rateLimit(c.env, LIMITS.upload, p.uuid);
  await rateLimit(c.env, LIMITS.uploadIp, ipBucket(clientIp(c)));
  const count = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM skins WHERE owner_uuid = ?")
    .bind(p.uuid)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_SKINS_PER_PLAYER) {
    throw new ApiError(
      403,
      "quota",
      `You've shared ${MAX_SKINS_PER_PLAYER} skins. Delete some to share more.`,
    );
  }

  let clean: Awaited<ReturnType<typeof sanitizeSkin>>;
  try {
    clean = await sanitizeSkin(decodeBase64(pngB64));
  } catch (e) {
    if (e instanceof PngError) throw new ApiError(400, "invalid_skin", e.message);
    throw e;
  }
  // One skin per picture: the hash of the pixels as re-encoded here.
  const hash = hex(await sha256(clean.png));
  const duplicate = async () => {
    const existing = await c.env.DB.prepare("SELECT id FROM skins WHERE hash = ?")
      .bind(hash)
      .first<{ id: string }>();
    return existing
      ? new ApiError(409, "duplicate", "That skin is already in the gallery.", {
          "X-Skin-Id": existing.id,
        })
      : null;
  };
  const before = await duplicate();
  if (before) throw before;

  await c.env.SKINS.put(`skins/${hash}.png`, clean.png, {
    httpMetadata: { contentType: "image/png" },
  });
  const id = newId("skn");
  const t = now();
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO skins (id, hash, owner_uuid, name, model, width, height, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, hash, p.uuid, name, model, clean.image.width, clean.image.height, t),
      ...tags.map((tag) =>
        c.env.DB.prepare("INSERT INTO skin_tags (skin_id, tag) VALUES (?, ?)").bind(id, tag),
      ),
      auditStatement(c, { action: "skin.upload", uuid: p.uuid, target: id }),
    ]);
  } catch (e) {
    // The same picture uploaded at the same moment: the other upload won (and the picture
    // in R2 is the same bytes under the same name, so it stays).
    if (isConstraintError(e)) throw (await duplicate()) ?? e;
    throw e;
  }
  const row = (await loadSkin(c.env, id)) as SkinRow;
  const [skin] = await present(c, [row], { showHidden: true });
  return c.json(skin, 201);
});

skinRoutes.delete("/skins/:id", requireAuth, async (c) => {
  const p = me(c);
  const row = await loadSkin(c.env, c.req.param("id"));
  if (!row || (row.owner_uuid !== p.uuid && !p.admin)) {
    throw new ApiError(404, "not_found", "That skin isn't there any more.");
  }
  await removeSkin(c, row, p.uuid === row.owner_uuid ? "skin.delete" : "admin.remove", p.uuid);
  return c.json({ ok: true });
});

/** Deletes a skin's record, its picture and the cached copy of it. */
export async function removeSkin(
  c: Context<AppEnv>,
  row: { id: string; hash: string },
  action: string,
  by: string,
): Promise<void> {
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM skins WHERE id = ?").bind(row.id),
    auditStatement(c, { action, uuid: by, target: row.id }),
  ]);
  await c.env.SKINS.delete(`skins/${row.hash}.png`);
  await forgetTexture(c, row.hash);
}

/** The Workers cache key for a texture: its canonical URL on this host, with no query, so
 *  `?anything` can neither add entries nor dodge a purge. */
function textureCacheKey(origin: string, file: string): Request {
  return new Request(`${origin}/v1/textures/${file}`);
}

/** Drops a texture from the Workers cache (removed, or hidden by reports), under this
 *  request's host and API_URL's. The cache is per data centre, so this only reaches the one
 *  handling the request; the visibility check in GET /v1/textures is what stops every other
 *  copy from being served. */
export async function forgetTexture(c: Context<AppEnv>, hash: string): Promise<void> {
  const origins = new Set([new URL(c.req.url).origin, new URL(textureUrl(c.env, hash)).origin]);
  for (const origin of origins) {
    await caches.default.delete(textureCacheKey(origin, `${hash}.png`)).catch(() => false);
  }
}

async function setLike(c: Context<AppEnv>, like: boolean): Promise<Response> {
  const p = me(c);
  const row = await visibleSkin(c, c.req.param("id") as string);
  await rateLimit(c.env, LIMITS.like, p.uuid);
  const change = like
    ? c.env.DB.prepare(
        "INSERT INTO likes (skin_id, uuid, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
      ).bind(row.id, p.uuid, now())
    : c.env.DB.prepare("DELETE FROM likes WHERE skin_id = ? AND uuid = ?").bind(row.id, p.uuid);
  const [, , count] = await c.env.DB.batch<{ likes: number }>([
    change,
    c.env.DB.prepare(
      "UPDATE skins SET likes = (SELECT COUNT(*) FROM likes WHERE skin_id = ?) WHERE id = ?",
    ).bind(row.id, row.id),
    c.env.DB.prepare("SELECT likes FROM skins WHERE id = ?").bind(row.id),
  ]);
  return c.json({ liked: like, likes: count?.results[0]?.likes ?? 0 });
}

skinRoutes.post("/skins/:id/like", requireAuth, (c) => setLike(c, true));
skinRoutes.delete("/skins/:id/like", requireAuth, (c) => setLike(c, false));

/** Counts a download (once per address per skin a day) and returns the texture's address. */
skinRoutes.post("/skins/:id/download", optionalAuth, async (c) => {
  const row = await visibleSkin(c, c.req.param("id"));
  // Each skin's counter is a row per address; this caps how many one address can make.
  await rateLimit(c.env, LIMITS.download, ipBucket(clientIp(c)));
  if (await withinLimit(c.env, DOWNLOAD_COUNT, `${ipBucket(clientIp(c))}:${row.id}`)) {
    await c.env.DB.prepare("UPDATE skins SET downloads = downloads + 1 WHERE id = ?")
      .bind(row.id)
      .run();
  }
  return c.json({ texture: textureUrl(c.env, row.hash) });
});

skinRoutes.post("/skins/:id/report", requireAuth, async (c) => {
  const p = me(c);
  const row = await visibleSkin(c, c.req.param("id"));
  if (row.owner_uuid === p.uuid) {
    throw new ApiError(400, "bad_request", "You can delete your own skin instead.");
  }
  const body = await readBody(c);
  const reason = reqStr(body, "reason", 20);
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) {
    throw new ApiError(400, "bad_request", `reason is one of ${REPORT_REASONS.join(", ")}.`);
  }
  await rateLimit(c.env, LIMITS.report, p.uuid);
  const threshold = Math.max(1, Number.parseInt(c.env.REPORT_HIDE_THRESHOLD, 10) || 3);
  const results = await c.env.DB.batch<{ hidden: number; reports: number }>([
    c.env.DB.prepare(
      "INSERT INTO reports (skin_id, uuid, reason, at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING",
    ).bind(row.id, p.uuid, reason, now()),
    c.env.DB.prepare(
      `UPDATE skins SET reports = (SELECT COUNT(*) FROM reports WHERE skin_id = ?),
       hidden = CASE WHEN (SELECT COUNT(*) FROM reports WHERE skin_id = ?) >= ? THEN 1 ELSE hidden END
       WHERE id = ?`,
    ).bind(row.id, row.id, threshold, row.id),
    c.env.DB.prepare("SELECT hidden, reports FROM skins WHERE id = ?").bind(row.id),
  ]);
  const after = results[2]?.results[0];
  if (after?.hidden && !row.hidden) {
    await auditStatement(c, {
      action: "skin.autohide",
      target: row.id,
      detail: `${after.reports} reports`,
    }).run();
    await forgetTexture(c, row.hash);
  }
  return c.json({ ok: true });
});

/** A skin's picture by its hash: immutable, so cached for good here and in browsers. Any
 *  origin may read it (the launcher's 3D viewer draws it with WebGL, which needs CORS).
 *  Only while a skin in the gallery has it: a removed skin's picture is 404, and a hidden
 *  one's is shown only to its owner and admins (signed in, never cached). */
skinRoutes.get("/textures/:file", async (c, next) => {
  await limitAddress(c, c.env.TEXTURE_LIMIT);
  await next();
});
skinRoutes.get("/textures/:file", optionalAuth, async (c) => {
  const file = c.req.param("file");
  if (!/^[0-9a-f]{64}\.png$/.test(file)) {
    throw new ApiError(404, "not_found", "No such texture.");
  }
  const hash = file.slice(0, 64);
  // Checked before the cache, so a copy cached before a removal or a hide is never served.
  const skin = await c.env.DB.prepare("SELECT owner_uuid, hidden FROM skins WHERE hash = ?")
    .bind(hash)
    .first<{ owner_uuid: string; hidden: number }>();
  const p = c.get("principal");
  const privileged = !!skin && !!p && (p.admin || p.uuid === skin.owner_uuid);
  if (!skin || (skin.hidden && !privileged)) {
    throw new ApiError(404, "not_found", "No such texture.");
  }
  const headers = {
    "Content-Type": "image/png",
    "Access-Control-Allow-Origin": "*",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff",
    ETag: `"${hash}"`,
  };
  if (skin.hidden) {
    const obj = await c.env.SKINS.get(`skins/${file}`);
    if (!obj) throw new ApiError(404, "not_found", "No such texture.");
    return new Response(obj.body, {
      headers: { ...headers, "Cache-Control": "private, no-store", Vary: "Authorization" },
    });
  }
  const cache = caches.default;
  const key = textureCacheKey(new URL(c.req.url).origin, file);
  const hit = await cache.match(key);
  if (hit) return hit;
  const obj = await c.env.SKINS.get(`skins/${file}`);
  if (!obj) throw new ApiError(404, "not_found", "No such texture.");
  const res = new Response(obj.body, {
    headers: { ...headers, "Cache-Control": "public, max-age=31536000, immutable" },
  });
  c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
});
