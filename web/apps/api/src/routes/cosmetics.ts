// Cosmetics (docs/swoop-api.md, "Cosmetics"): the items the service can grant, what a
// signed-in player owns and wears, the public lookup the mod uses for other players, and the
// admin routes that add items and grant or take them back. `/me/checkout` opens PayNow's page for
// an item or a pack of Coins; what's paid there comes from PayNow's webhook (webhooks.ts).
// `/me/cosmetics/buy` spends Coins.

import { type Context, Hono } from "hono";
import { me, requireAuth } from "../auth.ts";
import { balance, refundPack, spend, spent } from "../coins.ts";
import type { AppEnv, Env } from "../env.ts";
import { openCheckout, storeReady } from "../paynow.ts";
import { lookupPlayer } from "../players.ts";
import { decodePng, encodePng, PngError } from "../png.ts";
import {
  ApiError,
  auditStatement,
  cachedJson,
  clientIp,
  decodeBase64,
  hex,
  ipBucket,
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
  /** The price in Coins, or null: not for Coins. */
  coins: number | null;
  retired: number;
  updated_at: number;
}

interface CoinPack {
  id: string;
  coins: number;
  paynow_product: string | null;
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
  /** Its price in Coins (`POST /v1/me/cosmetics/buy`), or null. */
  coins: number | null;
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
  const live = rows.some((r) => r.paynow_product) && storeReady(env);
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
    coins: r.retired === 0 ? r.coins : null,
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
  const buyer = await refundPack(c.env, ref);
  if (buyer) {
    await giveBack(c, buyer);
    await audited(c, "coins.refund", buyer, ref);
    return 0;
  }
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
  for (const u of players) await giveBack(c, u);
  return rows.results.length;
}

/** After taking something back: what `uuid` also paid for some other way (the same item in
 *  another order, in a bundle, or with Coins) is theirs again, and anything they no longer own
 *  comes off. */
async function giveBack(c: Context<AppEnv>, uuid: string): Promise<void> {
  const kept = await c.env.DB.prepare(
    `SELECT cosmetic_id, order_id FROM purchases WHERE uuid = ? AND order_id IS NOT NULL
     AND order_id NOT IN (SELECT ref FROM refunded_payments)`,
  )
    .bind(uuid)
    .all<{ cosmetic_id: string; order_id: string }>();
  for (const k of kept.results) {
    await grant(c, uuid, await rowsFor(c.env, [k.cosmetic_id]), "paynow", k.order_id, null);
  }
  for (const s of await spent(c.env, uuid)) {
    await grant(c, uuid, await rowsFor(c.env, [s.item]), "coins", s.id, null);
  }
  await unequipUnowned(c.env, uuid).run();
  await forgetPlayer(c, uuid);
}

async function audited(c: Context<AppEnv>, action: string, target: string, detail: string) {
  await auditStatement(c, { action, target, detail }).run();
}

// --- The public catalog and textures -------------------------------------------------------

cosmeticRoutes.get("/cosmetics", async (c) => {
  await limitAddress(c, c.env.GALLERY_LIMIT);
  const rows = await c.env.DB.prepare("SELECT * FROM cosmetics ORDER BY id").all<CosmeticRow>();
  const packs = await c.env.DB.prepare("SELECT * FROM coin_packs ORDER BY coins").all<CoinPack>();
  const live = packs.results.length > 0 && storeReady(c.env);
  c.header("Cache-Control", `public, max-age=${CATALOG_TTL}`);
  return c.json({
    items: await present(c.env, rows.results),
    coinPacks: packs.results.map((k) => ({
      id: k.id,
      coins: k.coins,
      forSale: live && k.paynow_product !== null,
    })),
  });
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

async function mine(env: Env, uuid: string) {
  const owned = await env.DB.prepare(
    `SELECT cosmetic_id, source, granted_at FROM cosmetic_ownership WHERE uuid = ?
     ORDER BY granted_at, cosmetic_id`,
  )
    .bind(uuid)
    .all<{ cosmetic_id: string; source: string; granted_at: number }>();
  return {
    owned: owned.results.map((r) => ({
      id: r.cosmetic_id,
      source: r.source,
      granted: r.granted_at,
    })),
    equipped: await equippedOf(env, uuid),
    coins: await balance(env, uuid),
  };
}

cosmeticRoutes.get("/me/cosmetics", requireAuth, async (c) =>
  c.json(await mine(c.env, me(c).uuid)),
);

/** Buys an item with Coins, for the price the service has. Answers like `GET /me/cosmetics`. */
cosmeticRoutes.post("/me/cosmetics/buy", requireAuth, async (c) => {
  const p = me(c);
  const body = await readBody(c);
  const id = reqStr(body, "item", 64);
  await rateLimit(c.env, LIMITS.cosmetics, p.uuid);
  const row = (await rowsFor(c.env, [id]))[0];
  if (!row) throw new ApiError(404, "no_such_item", "There's no such cosmetic.");
  if (row.coins === null || row.retired) {
    throw new ApiError(400, "not_for_sale", `${row.name} can't be bought with Coins.`);
  }
  const gives = await expand(c.env, [row]);
  if (!(await spend(c.env, p.uuid, id, row.coins, gives))) {
    await refuseOwned(c.env, p, row.name, gives);
    throw new ApiError(402, "not_enough_coins", `${row.name} costs ${row.coins} Coins.`);
  }
  await audited(c, "coins.buy", p.uuid, `${id} for ${row.coins}`);
  return c.json(await mine(c.env, p.uuid));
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

/** 409 when everything `gives` lists is owned already. */
async function refuseOwned(
  env: Env,
  player: { uuid: string; name: string },
  name: string,
  gives: string[],
) {
  const owned = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM cosmetic_ownership WHERE uuid = ? AND cosmetic_id IN
     (${gives.map(() => "?").join(", ")})`,
  )
    .bind(player.uuid, ...gives)
    .first<{ n: number }>();
  if (owned?.n === gives.length) {
    throw new ApiError(409, "already_owned", `${player.name} already owns ${name}.`);
  }
}

/** Opens PayNow's checkout for one item (`item`) or a pack of Coins (`pack`), for `player`:
 *  `{ url }`. The price is PayNow's, never the caller's. It's theirs once PayNow says it's paid. */
async function checkout(
  c: Context<AppEnv>,
  player: { uuid: string; name: string },
  body: Record<string, unknown>,
) {
  let product: string;
  let purchase: string;
  if (body.pack !== undefined) {
    const pack = await c.env.DB.prepare("SELECT * FROM coin_packs WHERE id = ?")
      .bind(reqStr(body, "pack", 64))
      .first<CoinPack>();
    if (!pack) throw new ApiError(404, "no_such_item", "There's no such pack of Coins.");
    if (!pack.paynow_product) throw new ApiError(400, "not_for_sale", "That pack isn't for sale.");
    product = pack.paynow_product;
    purchase = newId("coins");
    await c.env.DB.prepare(
      `INSERT INTO coin_purchases (id, uuid, pack_id, coins, product, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(purchase, player.uuid, pack.id, pack.coins, product, now())
      .run();
  } else {
    const id = reqStr(body, "item", 64);
    const row = (await rowsFor(c.env, [id]))[0];
    if (!row) throw new ApiError(404, "no_such_item", "There's no such cosmetic.");
    if (!row.paynow_product || row.retired) {
      throw new ApiError(400, "not_for_sale", `${row.name} isn't for sale.`);
    }
    await refuseOwned(c.env, player, row.name, await expand(c.env, [row]));
    product = row.paynow_product;
    purchase = newId("buy");
    await c.env.DB.prepare(
      "INSERT INTO purchases (id, uuid, cosmetic_id, product, created_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(purchase, player.uuid, id, product, now())
      .run();
  }
  return c.json({ url: await openCheckout(c.env, player, product, purchase, SITE) });
}

/** The launcher's Buy button: for the signed-in player. */
cosmeticRoutes.post("/me/checkout", requireAuth, async (c) => {
  const p = me(c);
  const body = await readBody(c);
  await rateLimit(c.env, LIMITS.checkout, p.uuid);
  return checkout(c, p, body);
});

/** The website's: for whoever has the Minecraft name typed in, so it can be a present. */
cosmeticRoutes.post("/checkout", async (c) => {
  const body = await readBody(c);
  const name = reqStr(body, "username", 16);
  await rateLimit(c.env, LIMITS.checkout, ipBucket(clientIp(c)));
  const player = /^[A-Za-z0-9_]{1,16}$/.test(name) ? await lookupPlayer(name) : null;
  if (!player) {
    throw new ApiError(404, "no_such_player", "There's no Minecraft account with that name.");
  }
  return checkout(c, player, body);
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
  let coins: number | null | undefined;
  if (body.coins !== undefined) {
    const v = body.coins;
    if (v !== null && !(typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 1_000_000)) {
      throw new ApiError(400, "bad_request", '"coins" is a whole number of Coins or null.');
    }
    coins = v as number | null;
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
        `UPDATE cosmetics SET name = ?, asset_hash = ?, paynow_product = ?, coins = ?, retired = ?,
         updated_at = ? WHERE id = ?`,
      ).bind(
        name ?? existing.name,
        hash === undefined ? existing.asset_hash : hash,
        paynowProduct === undefined ? existing.paynow_product : paynowProduct,
        coins === undefined ? existing.coins : coins,
        retired ?? existing.retired,
        t,
        id,
      ),
    );
  } else {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO cosmetics (id, kind, name, asset_hash, paynow_product, coins, retired, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, kind, name, hash ?? null, paynowProduct ?? null, coins ?? null, retired ?? 0, t),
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
