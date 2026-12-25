// Cosmetics (docs/swoop-api.md, "Cosmetics"): the items the service can grant, what a
// signed-in player owns and wears, the public lookup the mod uses for other players, and the
// admin routes that add items and grant or take them back. Nothing is bought here: ownership
// comes from an admin or from PayNow's webhook (webhooks.ts). `/me/checkout` opens PayNow's page
// for an item.

import { type Context, Hono } from "hono";
import { me, requireAuth } from "../auth.ts";
import type { AppEnv, Env } from "../env.ts";
import { openCheckout, storeLive } from "../paynow.ts";
import { decodePng, encodePng, PngError } from "../png.ts";
import {
  ApiError,
  auditStatement,
  cachedJson,
  decodeBase64,
  hex,
  isConstraintError,
  LIMITS,
  limitAddress,
  newId,
  normUuid,
  now,
  rateLimit,
  readBody,
  reqStr,
  sha256,
  str,
  visibleText,
} from "../util.ts";

export const cosmeticRoutes = new Hono<AppEnv>();
/** Mounted under /v1/admin/cosmetics, behind admin.ts's requireAdmin. */
export const cosmeticAdminRoutes = new Hono<AppEnv>();

export const SLOTS = ["cape", "wings", "pet", "body", "hat", "emote"] as const;
export type Slot = (typeof SLOTS)[number];
export const KINDS = [...SLOTS, "bundle"] as const;
export type Kind = (typeof KINDS)[number];
/** Where an admin grant comes from (purchases are the webhook's, source `paynow`). */
export const ADMIN_SOURCES = ["admin", "event", "plan"];

/** UUIDs one lookup may ask for. */
export const MAX_LOOKUP = 64;
/** How long lookups are cached (here, in the Workers cache, and by clients). */
export const LOOKUP_TTL = 60;
/** How long the catalog is cached. */
const CATALOG_TTL = 300;
/** A cosmetic texture as uploaded. The request body is at most 64 KiB, and base64 makes a file
 *  a third bigger, so this is about as much as fits. */
export const MAX_COSMETIC_PNG = 46 * 1024;
/** Items one grant or revoke may name. */
const MAX_GRANT = 50;

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validId(id: string): boolean {
  return id.length <= 64 && ID_RE.test(id);
}

export function assetUrl(env: Env, hash: string): string {
  return `${env.API_URL.replace(/\/$/, "")}/v1/cosmetics/assets/${hash}.png`;
}

interface CosmeticRow {
  id: string;
  kind: Kind;
  name: string;
  asset_hash: string | null;
  paynow_product: string | null;
  retired: number;
  updated_at: number;
}

interface Item {
  id: string;
  kind: Kind;
  name: string;
  texture: string | null;
  items?: string[];
  retired: boolean;
  /** Whether a player can buy it now (`POST /v1/me/checkout`). */
  forSale: boolean;
}

async function bundleItems(env: Env, ids: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (ids.length === 0) return out;
  const rows = await env.DB.prepare(
    `SELECT bundle_id, item_id FROM cosmetic_bundle_items
     WHERE bundle_id IN (${ids.map(() => "?").join(", ")}) ORDER BY item_id`,
  )
    .bind(...ids)
    .all<{ bundle_id: string; item_id: string }>();
  for (const r of rows.results) out.set(r.bundle_id, [...(out.get(r.bundle_id) ?? []), r.item_id]);
  return out;
}

async function present(env: Env, rows: CosmeticRow[]): Promise<Item[]> {
  const live = rows.some((r) => r.paynow_product) && (await storeLive(env));
  const bundles = await bundleItems(
    env,
    rows.filter((r) => r.kind === "bundle").map((r) => r.id),
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    texture: r.asset_hash ? assetUrl(env, r.asset_hash) : null,
    ...(r.kind === "bundle" ? { items: bundles.get(r.id) ?? [] } : {}),
    retired: r.retired !== 0,
    forSale: live && r.paynow_product !== null && r.retired === 0,
  }));
}

// --- Granting -------------------------------------------------------------------------------

/** `ids` with each bundle's items added after it, without repeats. */
async function expand(env: Env, rows: CosmeticRow[]): Promise<string[]> {
  const bundles = await bundleItems(
    env,
    rows.filter((r) => r.kind === "bundle").map((r) => r.id),
  );
  const out = new Set<string>();
  for (const r of rows) {
    out.add(r.id);
    for (const inner of bundles.get(r.id) ?? []) out.add(inner);
  }
  return [...out];
}

export async function rowsFor(env: Env, ids: string[]): Promise<CosmeticRow[]> {
  if (ids.length === 0) return [];
  const rows = await env.DB.prepare(
    `SELECT * FROM cosmetics WHERE id IN (${ids.map(() => "?").join(", ")})`,
  )
    .bind(...ids)
    .all<CosmeticRow>();
  return rows.results;
}

/** Gives `uuid` the items (a bundle's items too). Owning one already keeps the first grant's
 *  source and ref. A payment that was refunded (even one whose refund arrived first) grants
 *  nothing: checked inside the insert, so a refund handled at the same moment can't slip past.
 *  Returns every id the player now owns from this grant. */
export async function grant(
  c: Context<AppEnv>,
  uuid: string,
  rows: CosmeticRow[],
  source: string,
  ref: string | null,
  by: string | null,
): Promise<string[]> {
  const ids = await expand(c.env, rows);
  if (ids.length === 0) return [];
  const t = now();
  await c.env.DB.batch([
    ...ids.map((id) =>
      c.env.DB.prepare(
        `INSERT INTO cosmetic_ownership (uuid, cosmetic_id, source, ref, granted_at)
         SELECT ?1, ?2, ?3, ?4, ?5
         WHERE NOT (?3 = 'paynow' AND EXISTS (SELECT 1 FROM refunded_payments WHERE ref = ?4))
         ON CONFLICT DO NOTHING`,
      ).bind(uuid, id, source, ref, t),
    ),
    auditStatement(c, {
      action: "cosmetics.grant",
      uuid: by,
      target: uuid,
      detail: `${source}${ref ? ` ${ref}` : ""}: ${ids.join(", ")}`,
    }),
  ]);
  return ids;
}

/** Takes off whatever `uuid` wears but no longer owns. */
function unequipUnowned(env: Env, uuid: string): D1PreparedStatement {
  return env.DB.prepare(
    `DELETE FROM cosmetic_equipped WHERE uuid = ? AND cosmetic_id NOT IN
     (SELECT cosmetic_id FROM cosmetic_ownership WHERE uuid = ?)`,
  ).bind(uuid, uuid);
}

/** Takes the items (and a bundle's items) back from `uuid`. Returns what was removed. */
export async function revoke(
  c: Context<AppEnv>,
  uuid: string,
  rows: CosmeticRow[],
  by: string | null,
): Promise<string[]> {
  const ids = await expand(c.env, rows);
  if (ids.length === 0) return [];
  const marks = ids.map(() => "?").join(", ");
  const owned = await c.env.DB.prepare(
    `SELECT cosmetic_id FROM cosmetic_ownership WHERE uuid = ? AND cosmetic_id IN (${marks})`,
  )
    .bind(uuid, ...ids)
    .all<{ cosmetic_id: string }>();
  const removed = owned.results.map((r) => r.cosmetic_id);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `DELETE FROM cosmetic_ownership WHERE uuid = ? AND cosmetic_id IN (${marks})`,
    ).bind(uuid, ...ids),
    unequipUnowned(c.env, uuid),
    auditStatement(c, {
      action: "cosmetics.revoke",
      uuid: by,
      target: uuid,
      detail: removed.join(", "),
    }),
  ]);
  await forgetPlayer(c, uuid);
  return removed;
}

/** Takes back everything one order gave (a refund or a lost chargeback), and remembers it so
 *  an `ON_ORDER_COMPLETED` that arrives later grants nothing. What the player also paid for in
 *  another order (the same item again, or in a bundle) stays theirs. */
export async function refund(c: Context<AppEnv>, ref: string): Promise<number> {
  const source = "paynow";
  await c.env.DB.prepare(
    "INSERT INTO refunded_payments (ref, at) VALUES (?, ?) ON CONFLICT DO NOTHING",
  )
    .bind(ref, now())
    .run();
  const rows = await c.env.DB.prepare(
    "SELECT uuid, cosmetic_id FROM cosmetic_ownership WHERE source = ? AND ref = ?",
  )
    .bind(source, ref)
    .all<{ uuid: string; cosmetic_id: string }>();
  const players = [...new Set(rows.results.map((r) => r.uuid))];
  if (players.length === 0) return 0;
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM cosmetic_ownership WHERE source = ? AND ref = ?").bind(
      source,
      ref,
    ),
    ...players.map((u) => unequipUnowned(c.env, u)),
    ...players.map((u) =>
      auditStatement(c, {
        action: "cosmetics.revoke",
        target: u,
        detail: `${source} ${ref}: ${rows.results
          .filter((r) => r.uuid === u)
          .map((r) => r.cosmetic_id)
          .join(", ")}`,
      }),
    ),
  ]);
  for (const u of players) {
    const kept = await c.env.DB.prepare(
      `SELECT cosmetic_id, order_id FROM purchases WHERE uuid = ? AND order_id IS NOT NULL
       AND order_id NOT IN (SELECT ref FROM refunded_payments)`,
    )
      .bind(u)
      .all<{ cosmetic_id: string; order_id: string }>();
    for (const k of kept.results) {
      await grant(c, u, await rowsFor(c.env, [k.cosmetic_id]), source, k.order_id, null);
    }
    await forgetPlayer(c, u);
  }
  return rows.results.length;
}

// --- The public catalog and textures -------------------------------------------------------

cosmeticRoutes.get("/cosmetics", async (c) => {
  await limitAddress(c, c.env.GALLERY_LIMIT);
  const rows = await c.env.DB.prepare("SELECT * FROM cosmetics ORDER BY id").all<CosmeticRow>();
  c.header("Cache-Control", `public, max-age=${CATALOG_TTL}`);
  return c.json({ items: await present(c.env, rows.results) });
});

/** A texture by its hash, while an item has it: immutable, cached for good, readable from
 *  any origin (the launcher's preview draws it with WebGL). */
cosmeticRoutes.get("/cosmetics/assets/:file", async (c) => {
  const file = c.req.param("file");
  if (!/^[0-9a-f]{64}\.png$/.test(file)) throw new ApiError(404, "not_found", "No such texture.");
  await limitAddress(c, c.env.TEXTURE_LIMIT);
  const hash = file.slice(0, 64);
  // Checked before the cache, so a texture no item uses any more isn't served from it.
  const used = await c.env.DB.prepare("SELECT 1 AS x FROM cosmetics WHERE asset_hash = ? LIMIT 1")
    .bind(hash)
    .first();
  if (!used) throw new ApiError(404, "not_found", "No such texture.");
  const cache = caches.default;
  const key = new Request(`${new URL(c.req.url).origin}/v1/cosmetics/assets/${file}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  const obj = await c.env.SKINS.get(`cosmetics/${file}`);
  if (!obj) throw new ApiError(404, "not_found", "No such texture.");
  const res = new Response(obj.body, {
    headers: {
      "Content-Type": "image/png",
      "Access-Control-Allow-Origin": "*",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: `"${hash}"`,
    },
  });
  c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
});

// --- Your own -------------------------------------------------------------------------------

async function equippedOf(env: Env, uuid: string): Promise<Record<string, string>> {
  const rows = await env.DB.prepare(
    "SELECT slot, cosmetic_id FROM cosmetic_equipped WHERE uuid = ? ORDER BY slot",
  )
    .bind(uuid)
    .all<{ slot: string; cosmetic_id: string }>();
  return Object.fromEntries(rows.results.map((r) => [r.slot, r.cosmetic_id]));
}

cosmeticRoutes.get("/me/cosmetics", requireAuth, async (c) => {
  const p = me(c);
  const owned = await c.env.DB.prepare(
    `SELECT cosmetic_id, source, granted_at FROM cosmetic_ownership WHERE uuid = ?
     ORDER BY granted_at, cosmetic_id`,
  )
    .bind(p.uuid)
    .all<{ cosmetic_id: string; source: string; granted_at: number }>();
  return c.json({
    owned: owned.results.map((r) => ({
      id: r.cosmetic_id,
      source: r.source,
      granted: r.granted_at,
    })),
    equipped: await equippedOf(c.env, p.uuid),
  });
});

cosmeticRoutes.post("/me/cosmetics/equip", requireAuth, async (c) => {
  const p = me(c);
  const body = await readBody(c);
  const id = reqStr(body, "item", 64);
  await rateLimit(c.env, LIMITS.cosmetics, p.uuid);
  const item = await c.env.DB.prepare("SELECT id, kind, name FROM cosmetics WHERE id = ?")
    .bind(id)
    .first<{ id: string; kind: Kind; name: string }>();
  if (!item) throw new ApiError(404, "no_such_item", "There's no such cosmetic.");
  if (item.kind === "bundle") {
    throw new ApiError(400, "not_wearable", `${item.name} is a bundle: wear what's inside it.`);
  }
  const owned = await c.env.DB.prepare(
    "SELECT 1 AS x FROM cosmetic_ownership WHERE uuid = ? AND cosmetic_id = ?",
  )
    .bind(p.uuid, id)
    .first();
  if (!owned) throw new ApiError(403, "not_owned", `You don't own ${item.name}.`);
  await c.env.DB.prepare(
    `INSERT INTO cosmetic_equipped (uuid, slot, cosmetic_id) VALUES (?, ?, ?)
     ON CONFLICT (uuid, slot) DO UPDATE SET cosmetic_id = excluded.cosmetic_id`,
  )
    .bind(p.uuid, item.kind, id)
    .run();
  await forgetPlayer(c, p.uuid);
  return c.json({ equipped: await equippedOf(c.env, p.uuid) });
});

cosmeticRoutes.post("/me/cosmetics/unequip", requireAuth, async (c) => {
  const p = me(c);
  const body = await readBody(c);
  const slot = reqStr(body, "slot", 10);
  if (!(SLOTS as readonly string[]).includes(slot)) {
    throw new ApiError(400, "bad_request", `slot is one of ${SLOTS.join(", ")}.`);
  }
  await rateLimit(c.env, LIMITS.cosmetics, p.uuid);
  await c.env.DB.prepare("DELETE FROM cosmetic_equipped WHERE uuid = ? AND slot = ?")
    .bind(p.uuid, slot)
    .run();
  await forgetPlayer(c, p.uuid);
  return c.json({ equipped: await equippedOf(c.env, p.uuid) });
});

// --- Buying ----------------------------------------------------------------------------------

/** Where a finished or cancelled checkout goes back to. */
const SITE = "https://swoopclient.com";

/** Opens PayNow's checkout for one item, for the signed-in player: `{ url }`. The price is
 *  PayNow's, never the caller's. The item is theirs once PayNow says it's paid. */
cosmeticRoutes.post("/me/checkout", requireAuth, async (c) => {
  const p = me(c);
  const body = await readBody(c);
  const id = reqStr(body, "item", 64);
  await rateLimit(c.env, LIMITS.checkout, p.uuid);
  const row = (await rowsFor(c.env, [id]))[0];
  if (!row) throw new ApiError(404, "no_such_item", "There's no such cosmetic.");
  if (!row.paynow_product || row.retired) {
    throw new ApiError(400, "not_for_sale", `${row.name} isn't for sale.`);
  }
  // In PayNow's test mode a test card pays for anything: only admins may try it.
  if (!p.admin && !(await storeLive(c.env))) {
    throw new ApiError(403, "store_closed", "The store isn't open yet.");
  }
  const gives = await expand(c.env, [row]);
  const owned = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM cosmetic_ownership WHERE uuid = ? AND cosmetic_id IN
     (${gives.map(() => "?").join(", ")})`,
  )
    .bind(p.uuid, ...gives)
    .first<{ n: number }>();
  if (owned?.n === gives.length) {
    throw new ApiError(409, "already_owned", `You already own ${row.name}.`);
  }
  const purchase = newId("buy");
  await c.env.DB.prepare(
    "INSERT INTO purchases (id, uuid, cosmetic_id, product, created_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(purchase, p.uuid, id, row.paynow_product, now())
    .run();
  return c.json({ url: await openCheckout(c.env, p, row.paynow_product, purchase, SITE) });
});

async function settingsOf(env: Env, uuid: string): Promise<{ showBadge: boolean }> {
  const row = await env.DB.prepare("SELECT badge FROM players WHERE uuid = ?")
    .bind(uuid)
    .first<{ badge: number }>();
  return { showBadge: row?.badge === 1 };
}

cosmeticRoutes.get("/me/settings", requireAuth, async (c) => {
  return c.json(await settingsOf(c.env, me(c).uuid));
});

cosmeticRoutes.post("/me/settings", requireAuth, async (c) => {
  const p = me(c);
  const body = await readBody(c);
  if (body.showBadge !== undefined) {
    if (typeof body.showBadge !== "boolean") {
      throw new ApiError(400, "bad_request", '"showBadge" must be true or false.');
    }
    await rateLimit(c.env, LIMITS.cosmetics, p.uuid);
    await c.env.DB.prepare("UPDATE players SET badge = ? WHERE uuid = ?")
      .bind(body.showBadge ? 1 : 0, p.uuid)
      .run();
    await forgetPlayer(c, p.uuid);
  }
  return c.json(await settingsOf(c.env, p.uuid));
});

// --- Other players: the public lookup --------------------------------------------------------

interface PlayerView {
  badge: boolean;
  equipped: Record<string, string>;
}

interface Lookup {
  players: Record<string, PlayerView>;
  items: Record<string, { kind: Kind; texture: string | null }>;
}

/** What each player wears (only items they still own) and who shows the badge, for sorted
 *  UUIDs. Anyone may ask, so a player who shows neither isn't listed: the answer is the same as
 *  for someone who has never used Swoop. */
async function lookup(env: Env, uuids: string[]): Promise<Lookup> {
  const marks = uuids.map(() => "?").join(", ");
  const [players, worn] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare(`SELECT uuid FROM players WHERE badge = 1 AND uuid IN (${marks})`).bind(
      ...uuids,
    ),
    env.DB.prepare(
      `SELECT e.uuid, e.slot, e.cosmetic_id, c.kind, c.asset_hash FROM cosmetic_equipped e
       JOIN cosmetics c ON c.id = e.cosmetic_id
       JOIN cosmetic_ownership o ON o.uuid = e.uuid AND o.cosmetic_id = e.cosmetic_id
       WHERE e.uuid IN (${marks}) ORDER BY e.uuid, e.slot`,
    ).bind(...uuids),
  ]);
  const badges = new Set((players?.results ?? []).map((r) => r.uuid as string));
  const out: Lookup = { players: {}, items: {} };
  const wornRows = (worn?.results ?? []) as {
    uuid: string;
    slot: string;
    cosmetic_id: string;
    kind: Kind;
    asset_hash: string | null;
  }[];
  for (const uuid of uuids) {
    const mine = wornRows.filter((r) => r.uuid === uuid);
    if (!badges.has(uuid) && mine.length === 0) continue;
    out.players[uuid] = {
      badge: badges.has(uuid),
      equipped: Object.fromEntries(mine.map((r) => [r.slot, r.cosmetic_id])),
    };
  }
  for (const r of [...wornRows].sort((a, b) => a.cosmetic_id.localeCompare(b.cosmetic_id))) {
    out.items[r.cosmetic_id] = {
      kind: r.kind,
      texture: r.asset_hash ? assetUrl(env, r.asset_hash) : null,
    };
  }
  return out;
}

/** The Workers cache key for one player's lookup on this host. */
function playerKey(origin: string, uuid: string): Request {
  return new Request(`${origin}/v1/players/${uuid}/cosmetics`);
}

/** Drops a player's single lookup from this data centre's cache after they change something.
 *  Batched lookups, and other data centres, catch up within LOOKUP_TTL. */
export async function forgetPlayer(c: Context<AppEnv>, uuid: string): Promise<void> {
  const origins = new Set([new URL(c.req.url).origin, new URL(c.env.API_URL).origin]);
  for (const origin of origins) {
    await caches.default.delete(playerKey(origin, uuid)).catch(() => false);
  }
}

/** Any page may read these answers: no credentials are involved. */
const PUBLIC = { "Access-Control-Allow-Origin": "*" };

cosmeticRoutes.get("/players/cosmetics", async (c) => {
  await limitAddress(c, c.env.PLAYERS_LIMIT);
  const raw = (c.req.query("uuids") ?? "").split(",").filter((s) => s.trim() !== "");
  if (raw.length === 0) throw new ApiError(400, "bad_request", '"uuids" is required.');
  const set = new Set<string>();
  for (const s of raw) {
    const u = normUuid(s.trim());
    if (!u) throw new ApiError(400, "bad_request", "uuids are Minecraft UUIDs.");
    set.add(u);
  }
  if (set.size > MAX_LOOKUP) {
    throw new ApiError(400, "bad_request", `At most ${MAX_LOOKUP} UUIDs at a time.`);
  }
  const uuids = [...set].sort();
  const key = new Request(
    `${new URL(c.req.url).origin}/v1/players/cosmetics?uuids=${uuids.join(",")}`,
  );
  return cachedJson(c, key, LOOKUP_TTL, () => lookup(c.env, uuids), PUBLIC);
});

cosmeticRoutes.get("/players/:uuid/cosmetics", async (c) => {
  await limitAddress(c, c.env.PLAYERS_LIMIT);
  const uuid = normUuid(c.req.param("uuid"));
  if (!uuid) throw new ApiError(400, "bad_request", "That isn't a Minecraft UUID.");
  const one = async () => {
    const found = await lookup(c.env, [uuid]);
    const player = found.players[uuid] ?? { badge: false, equipped: {} };
    return { uuid, ...player, items: found.items };
  };
  return cachedJson(c, playerKey(new URL(c.req.url).origin, uuid), LOOKUP_TTL, one, PUBLIC);
});

// --- Admins ---------------------------------------------------------------------------------

/** Whether a texture is the right shape for the kind: capes and wings are 2:1 (64x32 up to
 *  1024x512, in steps of 64), anything else up to 256x256. */
export function textureFits(kind: Kind, width: number, height: number): boolean {
  if (kind === "cape" || kind === "wings") {
    return width === height * 2 && width % 64 === 0 && width >= 64 && width <= 1024;
  }
  return width >= 1 && height >= 1 && width <= 256 && height <= 256;
}

/** Checks and re-encodes an uploaded texture; returns its hash, stored in R2. */
async function storeTexture(env: Env, kind: Kind, b64: string): Promise<string> {
  let png: Uint8Array;
  try {
    const image = await decodePng(decodeBase64(b64), {
      maxBytes: MAX_COSMETIC_PNG,
      tooBig: "The texture is too big.",
      fits: (w, h) => textureFits(kind, w, h),
      wrongSize:
        kind === "cape" || kind === "wings"
          ? "Cape and wings textures are 2:1, from 64x32 to 1024x512."
          : "Textures are at most 256x256.",
    });
    png = await encodePng(image);
  } catch (e) {
    if (e instanceof PngError) throw new ApiError(400, "invalid_texture", e.message);
    throw e;
  }
  const hash = hex(await sha256(png));
  await env.SKINS.put(`cosmetics/${hash}.png`, png, {
    httpMetadata: { contentType: "image/png" },
  });
  return hash;
}

cosmeticAdminRoutes.get("/", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM cosmetic_ownership o WHERE o.cosmetic_id = c.id) AS owners
     FROM cosmetics c ORDER BY c.id`,
  ).all<CosmeticRow & { owners: number }>();
  const items = await present(c.env, rows.results);
  return c.json({
    items: items.map((item, i) => ({
      ...item,
      paynowProduct: rows.results[i]?.paynow_product ?? null,
      owners: rows.results[i]?.owners ?? 0,
    })),
  });
});

/** Adds or changes an item. */
cosmeticAdminRoutes.post("/", async (c) => {
  const p = me(c);
  const body = await readBody(c);
  const id = reqStr(body, "id", 64);
  if (!validId(id)) throw new ApiError(400, "bad_request", "Item ids are kebab-case.");
  const existing = (await rowsFor(c.env, [id]))[0];
  const kindIn = str(body, "kind", { max: 10, optional: !!existing });
  if (kindIn !== undefined && !(KINDS as readonly string[]).includes(kindIn)) {
    throw new ApiError(400, "bad_request", `kind is one of ${KINDS.join(", ")}.`);
  }
  if (existing && kindIn !== undefined && kindIn !== existing.kind) {
    throw new ApiError(400, "bad_request", "An item's kind can't change.");
  }
  const kind = (existing?.kind ?? kindIn) as Kind;
  const rawName = str(body, "name", { max: 60, optional: !!existing });
  const name = rawName === undefined ? undefined : visibleText(rawName);
  if (name !== undefined && name === "") throw new ApiError(400, "bad_request", '"name" is empty.');

  let paynowProduct: string | null | undefined;
  if (body.paynowProduct !== undefined) {
    const v = body.paynowProduct;
    if (v !== null && !(typeof v === "string" && /^\d{1,20}$/.test(v))) {
      throw new ApiError(400, "bad_request", '"paynowProduct" is a product id or null.');
    }
    paynowProduct = v as string | null;
  }
  let retired: number | undefined;
  if (body.retired !== undefined) {
    if (typeof body.retired !== "boolean") {
      throw new ApiError(400, "bad_request", '"retired" must be true or false.');
    }
    retired = body.retired ? 1 : 0;
  }

  let inner: string[] | undefined;
  if (body.items !== undefined) {
    if (kind !== "bundle") throw new ApiError(400, "bad_request", "Only bundles have items.");
    if (
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      body.items.length > MAX_GRANT ||
      !body.items.every((x) => typeof x === "string")
    ) {
      throw new ApiError(400, "bad_request", `"items" lists 1 to ${MAX_GRANT} item ids.`);
    }
    inner = [...new Set(body.items as string[])];
    const found = await rowsFor(c.env, inner);
    for (const i of inner) {
      const row = found.find((r) => r.id === i);
      if (!row) throw new ApiError(400, "bad_request", `There's no item ${i}.`);
      if (row.kind === "bundle") throw new ApiError(400, "bad_request", "Bundles can't nest.");
    }
  } else if (!existing && kind === "bundle") {
    throw new ApiError(400, "bad_request", "A bundle needs its items.");
  }

  let hash: string | null | undefined;
  if (body.png !== undefined && body.png !== null) {
    if (kind === "bundle") throw new ApiError(400, "bad_request", "Bundles have no texture.");
    hash = await storeTexture(c.env, kind, reqStr(body, "png", 70_000));
  }

  const t = now();
  const statements: D1PreparedStatement[] = [];
  if (existing) {
    statements.push(
      c.env.DB.prepare(
        `UPDATE cosmetics SET name = ?, asset_hash = ?, paynow_product = ?, retired = ?,
         updated_at = ? WHERE id = ?`,
      ).bind(
        name ?? existing.name,
        hash === undefined ? existing.asset_hash : hash,
        paynowProduct === undefined ? existing.paynow_product : paynowProduct,
        retired ?? existing.retired,
        t,
        id,
      ),
    );
  } else {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO cosmetics (id, kind, name, asset_hash, paynow_product, retired, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, kind, name, hash ?? null, paynowProduct ?? null, retired ?? 0, t),
    );
  }
  if (inner) {
    statements.push(
      c.env.DB.prepare("DELETE FROM cosmetic_bundle_items WHERE bundle_id = ?").bind(id),
      ...inner.map((i) =>
        c.env.DB.prepare(
          "INSERT INTO cosmetic_bundle_items (bundle_id, item_id) VALUES (?, ?)",
        ).bind(id, i),
      ),
    );
  }
  statements.push(
    auditStatement(c, { action: "admin.cosmetic", uuid: p.uuid, target: id, detail: kind }),
  );
  try {
    await c.env.DB.batch(statements);
  } catch (e) {
    if (isConstraintError(e)) {
      throw new ApiError(409, "conflict", "Another item has that PayNow product.");
    }
    throw e;
  }
  // The old texture goes once no item uses it.
  const old = existing?.asset_hash;
  if (old && hash !== undefined && hash !== old) {
    const still = await c.env.DB.prepare(
      "SELECT 1 AS x FROM cosmetics WHERE asset_hash = ? LIMIT 1",
    )
      .bind(old)
      .first();
    if (!still) await c.env.SKINS.delete(`cosmetics/${old}.png`);
  }
  const row = (await rowsFor(c.env, [id]))[0] as CosmeticRow;
  const [item] = await present(c.env, [row]);
  return c.json({ ...item, paynowProduct: row.paynow_product }, existing ? 200 : 201);
});

/** `{ uuid, items }` from a grant or revoke body, with the items' rows. */
async function target(
  c: Context<AppEnv>,
): Promise<{ uuid: string; rows: CosmeticRow[]; body: Record<string, unknown> }> {
  const body = await readBody(c);
  const uuid = normUuid(body.uuid);
  if (!uuid) throw new ApiError(400, "bad_request", '"uuid" is a Minecraft UUID.');
  const items = body.items;
  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > MAX_GRANT ||
    !items.every((x) => typeof x === "string")
  ) {
    throw new ApiError(400, "bad_request", `"items" lists 1 to ${MAX_GRANT} item ids.`);
  }
  const ids = [...new Set(items as string[])];
  const rows = await rowsFor(c.env, ids);
  for (const id of ids) {
    if (!rows.some((r) => r.id === id)) {
      throw new ApiError(404, "no_such_item", `There's no item ${id}.`);
    }
  }
  return { uuid, rows, body };
}

cosmeticAdminRoutes.post("/grant", async (c) => {
  const p = me(c);
  const { uuid, rows, body } = await target(c);
  const source = str(body, "source", { max: 10, optional: true }) ?? "admin";
  if (!ADMIN_SOURCES.includes(source)) {
    throw new ApiError(400, "bad_request", "source is admin, event or plan.");
  }
  const ref = str(body, "ref", { max: 100, optional: true }) ?? null;
  const retired = rows.find((r) => r.retired);
  if (retired) throw new ApiError(400, "retired", `${retired.name} is retired.`);
  return c.json({ granted: await grant(c, uuid, rows, source, ref, p.uuid) });
});

cosmeticAdminRoutes.post("/revoke", async (c) => {
  const p = me(c);
  const { uuid, rows } = await target(c);
  return c.json({ revoked: await revoke(c, uuid, rows, p.uuid) });
});
