// Cosmetics test helpers: an admin, unique item ids, textures, and PayNow webhook calls
// signed with the test secret (vitest.config.ts).
import { exports } from "cloudflare:workers";
import { paynowSignature } from "../../src/paynow.ts";
import { encodePng } from "../../src/png.ts";
import { ADMIN_UUID, type Api, BASE, b64, freshIp, type Res, signIn } from "./api.ts";

export const PAYNOW_SECRET = "test-paynow-secret";

let admin: Api | undefined;
export async function asAdmin(): Promise<Api> {
  admin ??= await signIn({ uuid: ADMIN_UUID, name: "Mod" });
  return admin;
}

let n = 0;
/** An item id no other test uses. */
export const freshItem = (prefix = "cape") => `${prefix}-t${++n}`;
let product = 5000;
export const freshProduct = () => String(++product);

let seed = 7;
/** A random texture of the given size, as base64. */
export async function texture(width = 64, height = 32): Promise<string> {
  const rgba = new Uint8Array(width * height * 4);
  let s = seed++ * 2654435761;
  for (let i = 0; i < rgba.length; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    rgba[i] = i % 4 === 3 ? 255 : s >>> 24;
  }
  return b64(await encodePng({ width, height, rgba }));
}

/** Adds an item as the admin; returns its id. */
export async function addItem(
  opts: {
    id?: string;
    kind?: string;
    png?: boolean;
    items?: string[];
    paynowProduct?: string;
  } = {},
): Promise<string> {
  const kind = opts.kind ?? "cape";
  const id = opts.id ?? freshItem(kind);
  const res = await (await asAdmin()).post("/v1/admin/cosmetics", {
    id,
    kind,
    name: `Item ${id}`,
    ...(opts.png ? { png: await texture() } : {}),
    ...(opts.items ? { items: opts.items } : {}),
    ...(opts.paynowProduct ? { paynowProduct: opts.paynowProduct } : {}),
  });
  if (res.status !== 201) throw new Error(`add item: ${res.status} ${JSON.stringify(res.body)}`);
  return id;
}

export async function grantTo(uuid: string, items: string[]): Promise<Res> {
  return (await asAdmin()).post("/v1/admin/cosmetics/grant", { uuid, items });
}

/** Sends the API a PayNow webhook, signed now (or as `opts` say instead). */
export async function paynow(
  body: unknown,
  opts: { signature?: string; at?: number; secret?: string } = {},
): Promise<Res> {
  const text = JSON.stringify(body);
  const at = String(opts.at ?? Date.now());
  const signature =
    opts.signature ??
    (await paynowSignature(opts.secret ?? PAYNOW_SECRET, at, new TextEncoder().encode(text)));
  const res = await exports.default.fetch(`${BASE}/v1/webhooks/paynow`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "paynow-signature": signature,
      "paynow-timestamp": at,
      "cf-connecting-ip": freshIp(),
    },
    body: text,
  });
  const type = res.headers.get("content-type") ?? "";
  return {
    status: res.status,
    body: type.includes("application/json") ? await res.json() : await res.text(),
    headers: res.headers,
  };
}
