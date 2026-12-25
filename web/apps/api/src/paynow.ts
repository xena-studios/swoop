// PayNow (paynow.gg), the store's merchant of record: opening a checkout for a player through
// its Management API, whether the store is live, and checking its webhooks' signatures.

import type { Env } from "./env.ts";
import { ApiError, now } from "./util.ts";

export const PAYNOW_API = "https://api.paynow.gg/v1";
/** How long PayNow gets to answer one call. */
const TIMEOUT_MS = 8000;
/** A webhook older (or newer) than this is refused, so a captured one can't be sent again. */
export const TOLERANCE_MS = 5 * 60 * 1000;
/** How long the store's live or test state is remembered, in seconds. */
const LIVE_TTL = 60;

const down = () => new ApiError(502, "store_down", "The store isn't answering. Try again soon.");

/** The store's id and key, or 503 while it isn't set up. */
function account(env: Env): { store: string; key: string } {
  if (!env.PAYNOW_STORE_ID || !env.PAYNOW_API_KEY || !env.PAYNOW_WEBHOOK_SECRET) {
    throw new ApiError(503, "store_unavailable", "The store isn't set up yet.");
  }
  return { store: env.PAYNOW_STORE_ID, key: env.PAYNOW_API_KEY };
}

async function call(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw down();
  }
}

/** One Management API call. `null` for a 404. */
async function manage(env: Env, method: string, path: string, body?: unknown) {
  const { store, key } = account(env);
  const res = await call(`${PAYNOW_API}/stores/${store}${path}`, {
    method,
    headers: { Authorization: `APIKey ${key}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    console.error(`paynow: ${method} ${path.split("?")[0]} answered ${res.status}`);
    throw down();
  }
  return (await res.json()) as Record<string, unknown>;
}

let known: { store: string; live: boolean; at: number } | undefined;
/** Forgets the remembered live state (tests). */
export function forgetLive(): void {
  known = undefined;
}

/** Whether the store takes real payments. In PayNow's test mode anyone can pay with a test
 *  card, so nothing may be sold to players until this is true. False when it can't be told. */
export async function storeLive(env: Env): Promise<boolean> {
  const store = env.PAYNOW_STORE_ID;
  if (!store || !env.PAYNOW_API_KEY || !env.PAYNOW_WEBHOOK_SECRET) return false;
  if (known?.store === store && now() - known.at < LIVE_TTL) return known.live;
  try {
    const res = await call(`${PAYNOW_API}/store`, { headers: { "x-paynow-store-id": store } });
    if (!res.ok) return false;
    const live = ((await res.json()) as { live_mode?: unknown }).live_mode === true;
    known = { store, live, at: now() };
    return live;
  } catch {
    return false;
  }
}

const dashed = (u: string) =>
  `${u.slice(0, 8)}-${u.slice(8, 12)}-${u.slice(12, 16)}-${u.slice(16, 20)}-${u.slice(20)}`;

/** Opens a checkout for one product, for this player. `purchase` comes back in the order's
 *  webhook (the checkout's metadata, which only this key can set). Returns where to pay. */
export async function openCheckout(
  env: Env,
  player: { uuid: string; name: string },
  product: string,
  purchase: string,
  site: string,
): Promise<string> {
  account(env);
  const uuid = dashed(player.uuid);
  const customer =
    (await manage(env, "GET", `/customers/lookup?minecraft_uuid=${uuid}`)) ??
    (await manage(env, "POST", "/customers", { minecraft_uuid: uuid, name: player.name }));
  if (typeof customer?.id !== "string") throw down();
  const checkout = await manage(env, "POST", "/checkouts", {
    customer_id: customer.id,
    lines: [{ product_id: product, quantity: 1, subscription: false }],
    metadata: { purchase },
    return_url: `${site}/store/thanks/`,
    cancel_url: `${site}/store/`,
    auto_redirect: true,
  });
  // The launcher opens this in the player's browser: only ever PayNow's own pages.
  const url = typeof checkout?.url === "string" && URL.canParse(checkout.url) ? checkout.url : "";
  const { protocol, hostname } = url ? new URL(url) : { protocol: "", hostname: "" };
  if (protocol !== "https:" || !(hostname === "paynow.gg" || hostname.endsWith(".paynow.gg"))) {
    console.error("paynow: the checkout's address isn't PayNow's");
    throw down();
  }
  return url;
}

/** PayNow's signature: base64 HMAC-SHA256, keyed by the secret, of "<timestamp>.<body>". */
export async function paynowSignature(
  secret: string,
  timestamp: string,
  body: Uint8Array,
): Promise<string> {
  const mac = await crypto.subtle.sign("HMAC", await hmacKey(secret), signed(timestamp, body));
  return btoa(String.fromCharCode(...new Uint8Array(mac)));
}

/** Whether a webhook was signed by PayNow, just now. */
export async function verifyPaynow(
  secret: string,
  timestamp: string,
  signature: string,
  body: Uint8Array,
): Promise<boolean> {
  if (!/^\d{1,16}$/.test(timestamp)) return false;
  if (Math.abs(Date.now() - Number(timestamp)) > TOLERANCE_MS) return false;
  let given: Uint8Array;
  try {
    given = Uint8Array.from(atob(signature), (ch) => ch.charCodeAt(0));
  } catch {
    return false;
  }
  // Compares in constant time.
  return crypto.subtle.verify("HMAC", await hmacKey(secret), given, signed(timestamp, body));
}

function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function signed(timestamp: string, body: Uint8Array): Uint8Array {
  const head = new TextEncoder().encode(`${timestamp}.`);
  const out = new Uint8Array(head.length + body.length);
  out.set(head);
  out.set(body, head.length);
  return out;
}
