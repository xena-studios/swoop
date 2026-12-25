// PayNow's webhook (docs/swoop-api.md, "Buying"): players pay on PayNow's checkout, and PayNow
// tells the API. Every call is signed. A completed order grants the item or Coins its checkout was
// opened for, to the player it was opened for (the `purchases` row); a refund or a lost
// chargeback takes back what that order gave.

import { Hono } from "hono";
import { creditPack } from "../coins.ts";
import type { AppEnv } from "../env.ts";
import { storeLive, verifyPaynow } from "../paynow.ts";
import { ApiError, isAdmin, now, readBytes } from "../util.ts";
import { grant, refund, rowsFor } from "./cosmetics.ts";

export const webhookRoutes = new Hono<AppEnv>();

/** Webhook bodies over this are refused. */
export const MAX_WEBHOOK_BODY = 256 * 1024;

interface PaynowWebhook {
  event_type?: unknown;
  event_id?: unknown;
  body?: {
    id?: unknown;
    order_id?: unknown;
    store_id?: unknown;
    status?: unknown;
    transition?: unknown;
    checkout?: { metadata?: { purchase?: unknown } | null } | null;
    lines?: { product_id?: unknown }[];
  };
}

const text = (v: unknown): string => (typeof v === "string" ? v.slice(0, 100) : "");

webhookRoutes.post("/paynow", async (c) => {
  const secret = c.env.PAYNOW_WEBHOOK_SECRET;
  if (!secret) {
    throw new ApiError(503, "store_unavailable", "The store isn't set up yet.");
  }
  const raw = await readBytes(c, MAX_WEBHOOK_BODY);
  const signature = (c.req.header("paynow-signature") ?? "").trim();
  const timestamp = (c.req.header("paynow-timestamp") ?? "").trim();
  if (!(await verifyPaynow(secret, timestamp, signature, raw))) {
    throw new ApiError(401, "bad_signature", "The signature doesn't match.");
  }
  let hook: PaynowWebhook;
  try {
    hook = JSON.parse(new TextDecoder().decode(raw)) as PaynowWebhook;
  } catch {
    throw new ApiError(400, "bad_request", "The request body isn't valid JSON.");
  }
  if (typeof hook !== "object" || hook === null) {
    throw new ApiError(400, "bad_request", "The request body must be a JSON object.");
  }
  const id = text(hook.event_id);
  if (!id) throw new ApiError(400, "bad_request", "The webhook has no id.");
  const seen = await c.env.DB.prepare("SELECT 1 AS x FROM webhook_events WHERE id = ?")
    .bind(id)
    .first();
  if (seen) return c.json({ ok: true, duplicate: true });

  const body = hook.body ?? {};
  const type = text(hook.event_type);
  if (body.store_id !== c.env.PAYNOW_STORE_ID) {
    console.warn(`paynow: ${type} from another store; ignored`);
  } else if (type === "ON_ORDER_COMPLETED") {
    await completed(c, body);
  } else if (
    type === "ON_REFUND" ||
    (type === "ON_CHARGEBACK_LIFECYCLE" && body.transition === "lost")
  ) {
    const order = text(body.order_id);
    if (order) await refund(c, order);
  }
  // Anything else is acknowledged so PayNow doesn't retry it.

  await c.env.DB.prepare(
    "INSERT INTO webhook_events (id, received_at) VALUES (?, ?) ON CONFLICT DO NOTHING",
  )
    .bind(id, now())
    .run();
  return c.json({ ok: true });
});

/** Grants what a paid order's checkout was opened for. */
async function completed(
  c: Parameters<typeof grant>[0],
  body: NonNullable<PaynowWebhook["body"]>,
): Promise<void> {
  const order = text(body.id);
  const purchase = text(body.checkout?.metadata?.purchase);
  type Bought = { uuid: string; product: string; order_id: string | null };
  const item = await c.env.DB.prepare(
    "SELECT uuid, cosmetic_id, product, order_id FROM purchases WHERE id = ?",
  )
    .bind(purchase)
    .first<Bought & { cosmetic_id: string }>();
  const pack = item
    ? null
    : await c.env.DB.prepare(
        "SELECT uuid, pack_id, coins, product, order_id FROM coin_purchases WHERE id = ?",
      )
        .bind(purchase)
        .first<Bought & { pack_id: string; coins: number }>();
  const row = item ?? pack;
  const products = (Array.isArray(body.lines) ? body.lines : []).map((l) => l?.product_id);
  if (!order || body.status !== "completed") {
    console.warn(`paynow: order ${order || "?"} isn't completed; nothing granted`);
  } else if (!row) {
    console.warn(`paynow: order ${order} wasn't opened here; nothing granted`);
  } else if (row.order_id !== null && row.order_id !== order) {
    console.warn(`paynow: order ${order} reuses a paid checkout; nothing granted`);
  } else if (!products.includes(row.product)) {
    console.warn(
      `paynow: order ${order} isn't for ${item?.cosmetic_id ?? pack?.pack_id}; nothing granted`,
    );
  } else if (!isAdmin(c.env, row.uuid) && !(await storeLive(c.env))) {
    console.warn(`paynow: order ${order} was made in test mode; nothing granted`);
  } else if (pack) {
    await creditPack(c.env, { id: purchase, uuid: pack.uuid, coins: pack.coins }, order);
  } else if (item) {
    await c.env.DB.prepare("UPDATE purchases SET order_id = ? WHERE id = ?")
      .bind(order, purchase)
      .run();
    // Paid for, so granted even if the item was retired since. `grant` gives nothing for an
    // order already refunded.
    await grant(c, item.uuid, await rowsFor(c.env, [item.cosmetic_id]), "paynow", order, null);
  }
}
