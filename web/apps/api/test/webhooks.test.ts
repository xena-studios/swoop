import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../src/index.ts";
import { BASE, signIn } from "./helpers/api.ts";
import { addItem, freshPackage, grantTo, tebex } from "./helpers/cosmetics.ts";

let hooks = 0;
const hookId = () => `wh-${++hooks}-${Date.now()}`;
let txns = 0;
const txn = () => `tbx-${++txns}-${Date.now()}`;

/** Tebex's payment.completed (the fields the API reads, and some it doesn't). */
function payment(type: string, transaction: string, uuid: string, packages: number[]) {
  return {
    id: hookId(),
    type,
    date: "2026-12-21T12:00:00+00:00",
    subject: {
      transaction_id: transaction,
      status: { id: 1, description: "Complete" },
      price: { amount: 4.99, currency: "USD" },
      customer: {
        first_name: "Ada",
        email: "ada@example.com",
        username: {
          id: `${uuid.slice(0, 8)}-${uuid.slice(8, 12)}-${uuid.slice(12, 16)}-${uuid.slice(16, 20)}-${uuid.slice(20)}`,
          username: "Ada",
        },
      },
      products: packages.map((id) => ({ id, name: `Package ${id}`, quantity: 1 })),
    },
  };
}

describe("Tebex webhook", () => {
  it("answers Tebex's validation with the webhook id", async () => {
    const res = await tebex({ id: "val-1", type: "validation.webhook", subject: {} });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: "val-1" });
  });

  it("refuses a bad or missing signature", async () => {
    const body = { id: hookId(), type: "validation.webhook" };
    expect((await tebex(body, "00".repeat(32))).status).toBe(401);
    expect((await tebex(body, "")).status).toBe(401);
  });

  it("grants bought items once, skips unknown packages, and takes them back on a refund", async () => {
    const player = await signIn();
    const pkg = freshPackage();
    const cape = await addItem({ tebexPackage: pkg });
    const hat = await addItem({ kind: "hat" });
    const bundlePkg = freshPackage();
    const bundle = await addItem({ kind: "bundle", items: [hat], tebexPackage: bundlePkg });
    const t = txn();

    const hook = payment("payment.completed", t, player.uuid, [pkg, bundlePkg, 424242]);
    expect((await tebex(hook)).body).toEqual({ ok: true });
    const owned = (await player.get("/v1/me/cosmetics")).body.owned;
    expect(owned.map((o: { id: string }) => o.id).sort()).toEqual([bundle, cape, hat].sort());
    expect(owned.every((o: { source: string }) => o.source === "tebex")).toBe(true);
    // The same webhook again does nothing more.
    expect((await tebex(hook)).body).toEqual({ ok: true, duplicate: true });

    await player.post("/v1/me/cosmetics/equip", { item: cape });
    // An admin grant of something else isn't touched by the refund.
    const other = await addItem({ kind: "wings" });
    await grantTo(player.uuid, [other]);

    const refund = payment("payment.refunded", t, player.uuid, [pkg]);
    expect((await tebex(refund)).status).toBe(200);
    const after = (await player.get("/v1/me/cosmetics")).body;
    expect(after.owned.map((o: { id: string }) => o.id)).toEqual([other]);
    expect(after.equipped).toEqual({});
  });

  it("takes items back after a lost dispute, and ignores other types", async () => {
    const player = await signIn();
    const pkg = freshPackage();
    const cape = await addItem({ tebexPackage: pkg });
    const t = txn();
    await tebex(payment("payment.completed", t, player.uuid, [pkg]));
    expect(
      (await player.get("/v1/me/cosmetics")).body.owned.map((o: { id: string }) => o.id),
    ).toEqual([cape]);
    expect((await tebex(payment("payment.dispute.opened", t, player.uuid, [pkg]))).status).toBe(
      200,
    );
    expect((await player.get("/v1/me/cosmetics")).body.owned).toHaveLength(1);
    await tebex(payment("payment.dispute.lost", t, player.uuid, [pkg]));
    expect((await player.get("/v1/me/cosmetics")).body.owned).toEqual([]);
  });

  it("grants nothing for a payment whose refund arrived first", async () => {
    const player = await signIn();
    const pkg = freshPackage();
    await addItem({ tebexPackage: pkg });
    const t = txn();
    expect((await tebex(payment("payment.refunded", t, player.uuid, [pkg]))).status).toBe(200);
    expect((await tebex(payment("payment.completed", t, player.uuid, [pkg]))).status).toBe(200);
    expect((await player.get("/v1/me/cosmetics")).body.owned).toEqual([]);
    // Another payment for the same thing is fine.
    await tebex(payment("payment.completed", txn(), player.uuid, [pkg]));
    expect((await player.get("/v1/me/cosmetics")).body.owned).toHaveLength(1);
  });

  it("grants to a buyer who hasn't signed in to Swoop yet", async () => {
    const pkg = freshPackage();
    const cape = await addItem({ tebexPackage: pkg });
    const uuid = "7".repeat(32);
    await tebex(payment("payment.completed", txn(), uuid, [pkg]));
    const row = await env.DB.prepare(
      "SELECT source FROM cosmetic_ownership WHERE uuid = ? AND cosmetic_id = ?",
    )
      .bind(uuid, cape)
      .first<{ source: string }>();
    expect(row?.source).toBe("tebex");
    // Once they sign in, it's theirs.
    const player = await signIn({ uuid, name: "Buyer" });
    expect((await player.post("/v1/me/cosmetics/equip", { item: cape })).status).toBe(200);
  });

  it("is off without the secret, and refuses big bodies", async () => {
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as never;
    const off = await worker.fetch(
      new Request(`${BASE}/v1/webhooks/tebex`, { method: "POST", body: "{}" }),
      { ...env, TEBEX_WEBHOOK_SECRET: undefined } as never,
      ctx,
    );
    expect(off.status).toBe(503);
    const big = await tebex({ id: hookId(), type: "x", pad: "a".repeat(70 * 1024) });
    expect(big.status).toBe(413);
  });

  it("stops reading a body without a length once it's too big", async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent++;
        if (sent > 100) controller.close();
        else controller.enqueue(new Uint8Array(16 * 1024));
      },
    });
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as never;
    const res = await worker.fetch(
      new Request(`${BASE}/v1/webhooks/tebex`, { method: "POST", body }),
      env as never,
      ctx,
    );
    expect(res.status).toBe(413);
    expect(sent).toBeLessThan(10);
  });
});
