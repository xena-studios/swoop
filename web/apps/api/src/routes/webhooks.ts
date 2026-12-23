// Tebex's webhook (docs/swoop-api.md, "Granting: admins and the store"): purchases happen on
// Tebex's checkout, and Tebex tells the API what was bought. Every call is signed with the
// webhook's secret; a completed payment grants the items whose Tebex package was bought, a
// refund or a lost dispute takes back what that payment gave.

import { Hono } from "hono";
import type { AppEnv } from "../env.ts";
import { ApiError, hex, now, sha256 } from "../util.ts";
import { grant, normUuid, revokeRef, rowsForPackages } from "./cosmetics.ts";

export const webhookRoutes = new Hono<AppEnv>();

/** Webhook bodies over this are refused. */
export const MAX_WEBHOOK_BODY = 64 * 1024;

/** Tebex's signature: hex HMAC-SHA256, keyed by the secret, of the body's hex SHA-256. */
export async function tebexSignature(secret: string, body: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = hex(await sha256(body));
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(digest));
  return hex(new Uint8Array(mac));
}

/** Compares without stopping at the first difference. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

interface TebexWebhook {
  id?: unknown;
  type?: unknown;
  subject?: {
    transaction_id?: unknown;
    customer?: { username?: { id?: unknown; username?: unknown } };
    products?: { id?: unknown }[];
  };
}

webhookRoutes.post("/tebex", async (c) => {
  const secret = c.env.TEBEX_WEBHOOK_SECRET;
  if (!secret) {
    throw new ApiError(503, "store_unavailable", "The store isn't set up yet.");
  }
  if (Number(c.req.header("content-length") ?? "0") > MAX_WEBHOOK_BODY) {
    throw new ApiError(413, "payload_too_large", "That request is too big.");
  }
  const raw = new Uint8Array(await c.req.arrayBuffer());
  if (raw.length > MAX_WEBHOOK_BODY) {
    throw new ApiError(413, "payload_too_large", "That request is too big.");
  }
  const given = (c.req.header("x-signature") ?? "").trim().toLowerCase();
  if (!given || !sameText(given, await tebexSignature(secret, raw))) {
    throw new ApiError(401, "bad_signature", "The signature doesn't match.");
  }
  let hook: TebexWebhook;
  try {
    hook = JSON.parse(new TextDecoder().decode(raw)) as TebexWebhook;
  } catch {
    throw new ApiError(400, "bad_request", "The request body isn't valid JSON.");
  }
  if (typeof hook !== "object" || hook === null) {
    throw new ApiError(400, "bad_request", "The request body must be a JSON object.");
  }
  const id = typeof hook.id === "string" || typeof hook.id === "number" ? String(hook.id) : "";
  const type = typeof hook.type === "string" ? hook.type : "";

  // How Tebex confirms the endpoint: answer with the webhook's id.
  if (type === "validation.webhook") return c.json({ id: hook.id });
  if (!id) throw new ApiError(400, "bad_request", "The webhook has no id.");

  const seen = await c.env.DB.prepare("SELECT 1 AS x FROM webhook_events WHERE id = ?")
    .bind(id)
    .first();
  if (seen) return c.json({ ok: true, duplicate: true });

  const subject = hook.subject ?? {};
  const transaction =
    typeof subject.transaction_id === "string" ? subject.transaction_id.slice(0, 100) : null;

  if (type === "payment.completed") {
    const uuid = normUuid(subject.customer?.username?.id);
    if (!uuid || !transaction) {
      console.warn(`tebex: payment ${transaction ?? "?"} without a buyer UUID; nothing granted`);
    } else {
      const packages = (Array.isArray(subject.products) ? subject.products : [])
        .map((p) => p?.id)
        .filter((p): p is number => typeof p === "number" && Number.isSafeInteger(p));
      const rows = await rowsForPackages(c.env, [...new Set(packages)]);
      for (const p of packages) {
        if (!rows.some((r) => r.tebex_package === p)) {
          console.warn(`tebex: package ${p} in payment ${transaction} names no item; skipped`);
        }
      }
      // Paid for, so granted even if the item was retired since.
      await grant(c, uuid, rows, "tebex", transaction, null);
    }
  } else if (type === "payment.refunded" || type === "payment.dispute.lost") {
    if (transaction) await revokeRef(c, "tebex", transaction);
  }
  // Other types are acknowledged so Tebex doesn't retry them.

  await c.env.DB.prepare(
    "INSERT INTO webhook_events (id, received_at) VALUES (?, ?) ON CONFLICT DO NOTHING",
  )
    .bind(id, now())
    .run();
  return c.json({ ok: true });
});
