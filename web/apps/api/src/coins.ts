// Swoop Coins (docs/swoop-api.md, "Coins"): a ledger per player, whose sum is the balance.
// Packs come from PayNow's webhook; buying an item takes its price. Each step is one D1 batch
// (a transaction) that checks and writes together, so two requests at once can't spend the
// same Coins and a webhook sent twice can't pay twice.

import type { Env } from "./env.ts";
import { newId, now } from "./util.ts";

export async function balance(env: Env, uuid: string): Promise<number> {
  const row = await env.DB.prepare(
    "SELECT COALESCE(SUM(amount), 0) AS n FROM coin_ledger WHERE uuid = ?",
  )
    .bind(uuid)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** Takes `price` Coins and gives `gives` (the item, and a bundle's items). False, with nothing
 *  changed, when the player hasn't got the Coins or owns all of it already. */
export async function spend(
  env: Env,
  uuid: string,
  item: string,
  price: number,
  gives: string[],
): Promise<boolean> {
  const id = newId("coin");
  const t = now();
  const marks = gives.map((_, i) => `?${i + 6}`).join(", ");
  const [paid] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO coin_ledger (id, uuid, amount, reason, ref, item, at)
       SELECT ?1, ?2, -?3, 'item', ?1, ?4, ?5
       WHERE (SELECT COALESCE(SUM(amount), 0) FROM coin_ledger WHERE uuid = ?2) >= ?3
         AND (SELECT COUNT(*) FROM cosmetic_ownership
              WHERE uuid = ?2 AND cosmetic_id IN (${marks})) < ${gives.length}`,
    ).bind(id, uuid, price, item, t, ...gives),
    ...gives.map((g) =>
      env.DB.prepare(
        `INSERT INTO cosmetic_ownership (uuid, cosmetic_id, source, ref, granted_at)
         SELECT ?1, ?2, 'coins', ?3, ?4 WHERE EXISTS (SELECT 1 FROM coin_ledger WHERE id = ?3)
         ON CONFLICT DO NOTHING`,
      ).bind(uuid, g, id, t),
    ),
  ]);
  return (paid?.meta.changes ?? 0) > 0;
}

/** Adds a paid pack's Coins, once per order, unless the order was refunded already. */
export async function creditPack(
  env: Env,
  purchase: { id: string; uuid: string; coins: number },
  order: string,
): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("UPDATE coin_purchases SET order_id = ? WHERE id = ?").bind(order, purchase.id),
    env.DB.prepare(
      `INSERT INTO coin_ledger (id, uuid, amount, reason, ref, at)
       SELECT ?1, ?2, ?3, 'pack', ?4, ?5
       WHERE NOT EXISTS (SELECT 1 FROM refunded_payments WHERE ref = ?4)
       ON CONFLICT DO NOTHING`,
    ).bind(newId("coin"), purchase.uuid, purchase.coins, order, now()),
  ]);
}

/** Takes a refunded pack's Coins back. When they were spent already, the items they bought go
 *  too, newest first, until the balance isn't below zero. Returns the player, if the order was
 *  a pack's. */
export async function refundPack(env: Env, order: string): Promise<string | null> {
  const pack = await env.DB.prepare(
    "SELECT uuid, amount FROM coin_ledger WHERE reason = 'pack' AND ref = ?",
  )
    .bind(order)
    .first<{ uuid: string; amount: number }>();
  if (!pack) return null;
  await env.DB.prepare(
    `INSERT INTO coin_ledger (id, uuid, amount, reason, ref, at)
     VALUES (?, ?, ?, 'refund', ?, ?) ON CONFLICT DO NOTHING`,
  )
    .bind(newId("coin"), pack.uuid, -pack.amount, order, now())
    .run();
  while ((await balance(env, pack.uuid)) < 0) {
    const [last] = await spent(env, pack.uuid);
    if (!last) break;
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO coin_ledger (id, uuid, amount, reason, ref, item, at)
         VALUES (?, ?, ?, 'returned', ?, ?, ?) ON CONFLICT DO NOTHING`,
      ).bind(newId("coin"), pack.uuid, last.price, last.id, last.item, now()),
      env.DB.prepare("DELETE FROM cosmetic_ownership WHERE source = 'coins' AND ref = ?").bind(
        last.id,
      ),
    ]);
  }
  return pack.uuid;
}

/** What a player bought with Coins and still has, newest first. */
export async function spent(
  env: Env,
  uuid: string,
): Promise<{ id: string; item: string; price: number }[]> {
  const rows = await env.DB.prepare(
    `SELECT id, item, -amount AS price FROM coin_ledger
     WHERE uuid = ? AND reason = 'item'
       AND id NOT IN (SELECT ref FROM coin_ledger WHERE reason = 'returned')
     ORDER BY at DESC, rowid DESC`,
  )
    .bind(uuid)
    .all<{ id: string; item: string; price: number }>();
  return rows.results;
}
