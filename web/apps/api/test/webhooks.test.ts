import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { cleanup } from "../src/cleanup.ts";
import worker from "../src/index.ts";
import { forgetLive } from "../src/paynow.ts";
import { Api, BASE, signIn } from "./helpers/api.ts";
import { addItem, asAdmin, freshProduct, grantTo, paynow } from "./helpers/cosmetics.ts";
import { paynowApi } from "./helpers/paynow.ts";

const STORE = "411486491630370816";
let n = 0;
const fresh = () => `${++n}${Date.now()}`;

/** ON_ORDER_COMPLETED (the fields the API reads, and some it doesn't). */
const order = (id: string, purchase: string, products: string[], more = {}) => ({
  event_type: "ON_ORDER_COMPLETED",
  event_id: fresh(),
  body: {
    id,
    store_id: STORE,
    status: "completed",
    total_amount: 299,
    billing_email: "ada@example.com",
    customer: { id: "1", minecraft: { id: "0".repeat(32), name: "SomeoneElse" } },
    checkout_id: "900",
    checkout: { id: "900", metadata: { purchase } },
    lines: products.map((product_id) => ({ product_id, quantity: 1 })),
    ...more,
  },
});
const refunded = (order_id: string) => ({
  event_type: "ON_REFUND",
  event_id: fresh(),
  body: { id: fresh(), store_id: STORE, order_id, status: "completed" },
});
const chargeback = (order_id: string, transition: string) => ({
  event_type: "ON_CHARGEBACK_LIFECYCLE",
  event_id: fresh(),
  body: { id: fresh(), store_id: STORE, order_id, transition },
});

/** Opens a checkout for `item`; returns the purchase id PayNow was given. */
async function checkout(player: Api, item: string): Promise<string> {
  const res = await player.post("/v1/me/checkout", { item });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return paynowApi.checkouts.at(-1)?.metadata.purchase as string;
}
const owned = async (player: Api): Promise<string[]> =>
  (await player.get("/v1/me/cosmetics")).body.owned.map((o: { id: string }) => o.id).sort();

async function forSale(opts: Parameters<typeof addItem>[0] = {}) {
  const product = freshProduct();
  return { product, id: await addItem({ ...opts, paynowProduct: product }) };
}

beforeEach(() => {
  paynowApi.reset();
  forgetLive();
});

describe("checkout", () => {
  it("opens PayNow's page for the signed-in player, with the server's key and product", async () => {
    const player = await signIn();
    const cape = await forSale();
    const res = await player.post("/v1/me/checkout", { item: cape.id, price: 1, uuid: "x" });
    expect(res.body).toEqual({ url: "https://checkout.paynow.gg/?token=t" });
    expect(paynowApi.keys.every((k) => k === "APIKey test-paynow-key")).toBe(true);
    expect([...paynowApi.customers.keys()].map((u) => u.replaceAll("-", ""))).toEqual([
      player.uuid,
    ]);
    expect(paynowApi.checkouts[0]).toMatchObject({
      lines: [{ product_id: cape.product, quantity: 1 }],
      return_url: "https://swoopclient.com/store/thanks/",
    });
    // Nothing is theirs until it's paid.
    expect(await owned(player)).toEqual([]);
    // The customer is found again, not made twice.
    await checkout(player, cape.id);
    expect(paynowApi.customers.size).toBe(1);
  });

  it("needs a signed-in player and an item that's for sale and not owned", async () => {
    const player = await signIn();
    const cape = await forSale();
    expect((await new Api().post("/v1/me/checkout", { item: cape.id })).status).toBe(401);
    expect((await player.post("/v1/me/checkout", { item: "no-such" })).status).toBe(404);
    const free = await addItem();
    expect((await player.post("/v1/me/checkout", { item: free })).body.error).toBe("not_for_sale");
    await grantTo(player.uuid, [cape.id]);
    expect((await player.post("/v1/me/checkout", { item: cape.id })).status).toBe(409);
    await (await asAdmin()).post("/v1/admin/cosmetics", { id: cape.id, retired: true });
    expect((await player.post("/v1/me/checkout", { item: cape.id })).body.error).toBe(
      "not_for_sale",
    );
  });

  it("opens for whoever has a Minecraft name, without signing in", async () => {
    const player = await signIn();
    const cape = await forSale();
    const name = (await player.get("/v1/auth/me")).body.name as string;
    const web = new Api();
    const res = await web.post("/v1/checkout", { item: cape.id, username: name });
    expect(res.body).toEqual({ url: "https://checkout.paynow.gg/?token=t" });
    const purchase = paynowApi.checkouts.at(-1)?.metadata.purchase as string;
    await paynow(order(fresh(), purchase, [cape.product]));
    expect(await owned(player)).toEqual([cape.id]);
    expect((await web.post("/v1/checkout", { item: cape.id, username: name })).status).toBe(409);
    for (const username of ["Nobody_Has_This", "../x", "a b"]) {
      const none = await web.post("/v1/checkout", { item: cape.id, username });
      expect([none.status, none.body.error], username).toEqual([404, "no_such_player"]);
    }
    expect((await web.post("/v1/checkout", { item: cape.id })).status).toBe(400);
  });

  it("says when PayNow is down, and never sends the player anywhere else", async () => {
    const player = await signIn();
    const cape = await forSale();
    for (const url of [
      "https://paynow.gg.evil.example/",
      "https://evilpaynow.gg/",
      "http://checkout.paynow.gg/",
      "javascript:alert(1)",
    ]) {
      paynowApi.checkoutUrl = url;
      expect((await player.post("/v1/me/checkout", { item: cape.id })).status, url).toBe(502);
    }
    paynowApi.down = 500;
    expect((await player.post("/v1/me/checkout", { item: cape.id })).body.error).toBe("store_down");
  });

  it("lists what's for sale", async () => {
    const cape = await forSale();
    const other = await addItem();
    const items = (await new Api().get("/v1/cosmetics")).body.items;
    expect(
      [cape.id, other].map((id) => items.find((i: { id: string }) => i.id === id).forSale),
    ).toEqual([true, false]);
  });
});

describe("PayNow webhook", () => {
  it("refuses a bad, missing, foreign or old signature", async () => {
    const hook = order("1", "x", []);
    expect((await paynow(hook, { signature: btoa("0".repeat(32)) })).status).toBe(401);
    expect((await paynow(hook, { signature: "" })).status).toBe(401);
    expect((await paynow(hook, { signature: "%%%" })).status).toBe(401);
    expect((await paynow(hook, { secret: "guess" })).status).toBe(401);
    expect((await paynow(hook, { at: Date.now() - 6 * 60_000 })).status).toBe(401);
    expect((await paynow(hook, { at: Date.now() + 6 * 60_000 })).status).toBe(401);
  });

  it("grants a paid bundle once, to whoever it was opened for, and takes it back", async () => {
    const player = await signIn();
    const cape = await addItem();
    const wings = await addItem({ kind: "wings" });
    const set = await forSale({ kind: "bundle", items: [cape, wings] });
    const id = fresh();
    const hook = order(id, await checkout(player, set.id), [set.product]);
    expect((await paynow(hook)).body).toEqual({ ok: true });
    expect(await owned(player)).toEqual([set.id, cape, wings].sort());
    expect((await paynow(hook)).body).toEqual({ ok: true, duplicate: true });

    await player.post("/v1/me/cosmetics/equip", { item: cape });
    const gift = await addItem({ kind: "hat" });
    await grantTo(player.uuid, [gift]);
    await paynow(refunded(id));
    expect(await owned(player)).toEqual([gift]);
    expect((await player.get("/v1/me/cosmetics")).body.equipped).toEqual({});
  });

  it("grants nothing for orders it didn't open, other products, other stores or unpaid ones", async () => {
    const player = await signIn();
    const cheap = await forSale();
    const dear = await forSale();
    const purchase = await checkout(player, dear.id);
    for (const hook of [
      order(fresh(), "buy_guess", [dear.product]),
      order(fresh(), purchase, [cheap.product]),
      order(fresh(), purchase, [dear.product], { store_id: "1" }),
      order(fresh(), purchase, [dear.product], { status: "created" }),
      order(fresh(), purchase, [dear.product], { checkout: null }),
    ]) {
      expect((await paynow(hook)).status).toBe(200);
    }
    expect(await owned(player)).toEqual([]);
    await paynow(order(fresh(), purchase, [dear.product]));
    expect(await owned(player)).toEqual([dear.id]);
  });

  it("gives players nothing for test mode orders, and asks again when it can't tell", async () => {
    const cape = await forSale();
    const player = await signIn();
    const mod = await asAdmin();
    paynowApi.live = false;
    await paynow(order(fresh(), await checkout(player, cape.id), [cape.product]));
    expect(await owned(player)).toEqual([]);
    await paynow(order(fresh(), await checkout(mod, cape.id), [cape.product]));
    expect(await owned(mod)).toContain(cape.id);
    paynowApi.live = true;
    const hook = order(fresh(), await checkout(player, cape.id), [cape.product]);
    paynowApi.down = 500;
    expect((await paynow(hook)).status).toBe(502);
    paynowApi.down = null;
    await paynow(hook);
    expect(await owned(player)).toEqual([cape.id]);
  });

  it("takes items back after a lost chargeback, not an open or won one", async () => {
    const player = await signIn();
    const cape = await forSale();
    const id = fresh();
    await paynow(order(id, await checkout(player, cape.id), [cape.product]));
    await paynow(chargeback(id, "opened"));
    await paynow(chargeback(id, "won"));
    expect(await owned(player)).toEqual([cape.id]);
    await paynow(chargeback(id, "lost"));
    expect(await owned(player)).toEqual([]);
  });

  it("grants nothing for an order whose refund arrived first", async () => {
    const player = await signIn();
    const cape = await forSale();
    const id = fresh();
    const purchase = await checkout(player, cape.id);
    await paynow(refunded(id));
    await paynow(order(id, purchase, [cape.product]));
    expect(await owned(player)).toEqual([]);
    // Buying it again is fine; paying the old checkout again isn't.
    await paynow(order(fresh(), purchase, [cape.product]));
    expect(await owned(player)).toEqual([]);
    await paynow(order(fresh(), await checkout(player, cape.id), [cape.product]));
    expect(await owned(player)).toEqual([cape.id]);
  });

  it("keeps what another order also paid for when one is refunded", async () => {
    const player = await signIn();
    const cape = await forSale();
    const wings = await addItem({ kind: "wings" });
    const set = await forSale({ kind: "bundle", items: [cape.id, wings] });
    const first = fresh();
    await paynow(order(first, await checkout(player, cape.id), [cape.product]));
    await paynow(order(fresh(), await checkout(player, set.id), [set.product]));
    await paynow(refunded(first));
    expect(await owned(player)).toEqual([cape.id, set.id, wings].sort());
  });

  it("gives an item once when two checkouts for it are paid, and either can be refunded", async () => {
    for (const refund of [0, 1]) {
      const player = await signIn();
      const cape = await forSale();
      // Both opened before either is paid; after that no more can be.
      const open = [await checkout(player, cape.id), await checkout(player, cape.id)];
      const ids = [fresh(), fresh()] as const;
      for (const i of [0, 1]) {
        const paid = order(ids[i] as string, open[i] as string, [cape.product]);
        await paynow(paid);
        // The same message again, and a new message about the same order.
        await paynow(paid);
        await paynow({ ...paid, event_id: fresh() });
      }
      expect(await owned(player)).toEqual([cape.id]);
      expect((await player.post("/v1/me/checkout", { item: cape.id })).status).toBe(409);
      // One payment back: the other still pays for it. Both back: it goes.
      await paynow(refunded(ids[refund] as string));
      expect(await owned(player)).toEqual([cape.id]);
      await paynow(refunded(ids[1 - refund] as string));
      expect(await owned(player)).toEqual([]);
    }
  });

  it("drops checkouts nobody paid for after 30 days, and keeps paid ones", async () => {
    const player = await signIn();
    const cape = await forSale();
    const paid = await checkout(player, cape.id);
    const unpaid = await checkout(player, cape.id);
    await paynow(order(fresh(), paid, [cape.product]));
    await env.DB.prepare("UPDATE purchases SET created_at = 1 WHERE uuid = ?")
      .bind(player.uuid)
      .run();
    await cleanup(env as never);
    const left = await env.DB.prepare("SELECT id FROM purchases WHERE id IN (?, ?)")
      .bind(paid, unpaid)
      .all<{ id: string }>();
    expect(left.results).toEqual([{ id: paid }]);
  });

  it("is off without the secrets, and refuses big bodies", async () => {
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as never;
    const off = await worker.fetch(
      new Request(`${BASE}/v1/webhooks/paynow`, { method: "POST", body: "{}" }),
      { ...env, PAYNOW_WEBHOOK_SECRET: undefined } as never,
      ctx,
    );
    expect(off.status).toBe(503);
    expect((await paynow({ pad: "a".repeat(270 * 1024) })).status).toBe(413);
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
      new Request(`${BASE}/v1/webhooks/paynow`, { method: "POST", body }),
      env as never,
      ctx,
    );
    expect(res.status).toBe(413);
    expect(sent).toBeLessThan(25);
  });
});

describe("Coins", () => {
  /** A pack on the service; returns its product. */
  async function pack(id: string, coins: number): Promise<string> {
    const product = freshProduct();
    await env.DB.prepare("INSERT INTO coin_packs (id, coins, paynow_product) VALUES (?, ?, ?)")
      .bind(id, coins, product)
      .run();
    return product;
  }
  async function buyPack(player: Api, id: string, product: string): Promise<string> {
    expect((await player.post("/v1/me/checkout", { pack: id })).status).toBe(200);
    const purchase = paynowApi.checkouts.at(-1)?.metadata.purchase as string;
    const orderId = fresh();
    await paynow(order(orderId, purchase, [product]));
    await paynow(order(orderId, purchase, [product]));
    return orderId;
  }
  async function priced(coins: number, opts: Parameters<typeof addItem>[0] = {}) {
    const id = await addItem(opts);
    const res = await (await asAdmin()).post("/v1/admin/cosmetics", { id, coins });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return id;
  }
  const coins = async (player: Api) => (await player.get("/v1/me/cosmetics")).body.coins as number;
  const buy = (player: Api, item: string) => player.post("/v1/me/cosmetics/buy", { item });

  it("credits a paid pack once, and spends it on items at the service's price", async () => {
    const player = await signIn();
    const product = await pack("p-once", 500);
    const cape = await priced(299);
    const dear = await priced(300);
    expect((await buy(player, cape)).body.error).toBe("not_enough_coins");
    await buyPack(player, "p-once", product);
    expect(await coins(player)).toBe(500);
    const res = await buy(player, cape);
    expect([res.status, res.body.coins]).toEqual([200, 201]);
    expect(await owned(player)).toEqual([cape]);
    expect((await buy(player, cape)).status).toBe(409);
    expect((await buy(player, dear)).status).toBe(402);
    expect((await buy(player, await addItem())).body.error).toBe("not_for_sale");
    expect((await new Api().post("/v1/me/cosmetics/buy", { item: cape })).status).toBe(401);
    expect(await coins(player)).toBe(201);
  });

  it("can't spend the same Coins twice at once", async () => {
    const player = await signIn();
    await buyPack(player, "p-race", await pack("p-race", 300));
    const items = await Promise.all([priced(299), priced(299), priced(299)]);
    const all = await Promise.all(items.map((i) => buy(player, i)));
    expect(all.map((r) => r.status).sort()).toEqual([200, 402, 402]);
    expect(await coins(player)).toBe(1);
    expect(await owned(player)).toHaveLength(1);
  });

  it("takes a refunded pack back, and what it bought when that's spent, newest first", async () => {
    const player = await signIn();
    const first = await buyPack(player, "p-a", await pack("p-a", 500));
    await buyPack(player, "p-b", await pack("p-b", 501));
    const wings = await addItem({ kind: "wings" });
    const cape = await priced(300);
    const set = await priced(600, { kind: "bundle", items: [cape, wings] });
    await buy(player, cape);
    await buy(player, set);
    expect(await coins(player)).toBe(101);
    await player.post("/v1/me/cosmetics/equip", { item: wings });
    await paynow(refunded(first));
    await paynow(refunded(first));
    // The set goes; the cape was bought on its own first, so it stays.
    expect(await owned(player)).toEqual([cape]);
    expect(await coins(player)).toBe(201);
    expect((await player.get("/v1/me/cosmetics")).body.equipped).toEqual({});
  });

  it("credits nothing for a pack refunded before it was credited", async () => {
    const player = await signIn();
    const product = await pack("p-late", 500);
    await player.post("/v1/me/checkout", { pack: "p-late" });
    const purchase = paynowApi.checkouts.at(-1)?.metadata.purchase as string;
    const id = fresh();
    await paynow(refunded(id));
    await paynow(order(id, purchase, [product]));
    expect(await coins(player)).toBe(0);
  });

  it("lists the packs", async () => {
    await pack("p-list", 7);
    const packs = (await new Api().get("/v1/cosmetics")).body.coinPacks;
    expect(packs).toContainEqual({ id: "p-list", coins: 7, forSale: true });
    const player = await signIn();
    expect((await player.post("/v1/me/checkout", { pack: "nope" })).status).toBe(404);
  });
});
