import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../src/index.ts";
import { MAX_LOOKUP } from "../src/routes/cosmetics.ts";
import { Api, BASE, signIn } from "./helpers/api.ts";
import { addItem, asAdmin, freshItem, grantTo, texture } from "./helpers/cosmetics.ts";

/** A UUID no one has signed in with. */
let stranger = 0;
const strangerUuid = () => `5${(++stranger).toString(16).padStart(31, "0")}`;
const dashed = (u: string) =>
  `${u.slice(0, 8)}-${u.slice(8, 12)}-${u.slice(12, 16)}-${u.slice(16, 20)}-${u.slice(20)}`;

describe("cosmetics: items and textures", () => {
  it("lets admins add items with a texture, served for good", async () => {
    const admin = await asAdmin();
    const id = freshItem("cape");
    const made = await admin.post("/v1/admin/cosmetics", {
      id,
      kind: "cape",
      name: "Swoop",
      png: await texture(128, 64),
      paynowProduct: "900001",
    });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ id, kind: "cape", name: "Swoop", retired: false });
    expect(made.body.paynowProduct).toBe("900001");
    const url = new URL(made.body.texture);
    expect(url.pathname).toMatch(/^\/v1\/cosmetics\/assets\/[0-9a-f]{64}\.png$/);

    const pic = await new Api().get(url.pathname);
    expect(pic.status).toBe(200);
    expect(pic.headers.get("content-type")).toBe("image/png");
    expect(pic.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(pic.headers.get("access-control-allow-origin")).toBe("*");
    expect(pic.body.slice(0, 4)).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));

    // Changing the name keeps the texture; the catalog lists it.
    const renamed = await admin.post("/v1/admin/cosmetics", { id, name: "Swoop two" });
    expect(renamed.status).toBe(200);
    expect(renamed.body.texture).toBe(made.body.texture);
    const catalog = await new Api().get("/v1/cosmetics");
    expect(catalog.headers.get("cache-control")).toBe("public, max-age=300");
    expect(catalog.body.items.find((i: { id: string }) => i.id === id)).toMatchObject({
      name: "Swoop two",
      texture: made.body.texture,
    });
    expect(catalog.body.items[0].paynowProduct).toBeUndefined();

    // A new texture replaces the old one, which is no longer served.
    const swapped = await admin.post("/v1/admin/cosmetics", { id, png: await texture() });
    expect(swapped.body.texture).not.toBe(made.body.texture);
    expect((await new Api().get(url.pathname)).status).toBe(404);
    expect((await new Api().get("/v1/cosmetics/assets/nothing.png")).status).toBe(404);
  });

  it("refuses textures of the wrong shape and bad input", async () => {
    const admin = await asAdmin();
    const bad = await admin.post("/v1/admin/cosmetics", {
      id: freshItem(),
      kind: "cape",
      name: "Square",
      png: await texture(64, 64),
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe("invalid_texture");
    const junk = await admin.post("/v1/admin/cosmetics", {
      id: freshItem(),
      kind: "cape",
      name: "Junk",
      png: btoa("not a png at all"),
    });
    expect(junk.body.error).toBe("invalid_texture");
    // A hat may be square.
    const hat = await admin.post("/v1/admin/cosmetics", {
      id: freshItem("hat"),
      kind: "hat",
      name: "Hat",
      png: await texture(32, 32),
    });
    expect(hat.status).toBe(201);
    for (const body of [
      { id: "Not_Kebab", kind: "cape", name: "x" },
      { id: freshItem(), kind: "boots", name: "x" },
      { id: freshItem(), kind: "cape" },
      { id: freshItem("bundle"), kind: "bundle", name: "Empty" },
      { id: freshItem("bundle"), kind: "bundle", name: "Ghost", items: ["no-such-item"] },
    ]) {
      expect((await admin.post("/v1/admin/cosmetics", body)).status, JSON.stringify(body)).toBe(
        400,
      );
    }
    const cape = await addItem();
    expect((await admin.post("/v1/admin/cosmetics", { id: cape, kind: "wings" })).status).toBe(400);
    // Two items can't share a PayNow product.
    await addItem({ paynowProduct: "900100" });
    const clash = await admin.post("/v1/admin/cosmetics", {
      id: freshItem(),
      kind: "cape",
      name: "Clash",
      paynowProduct: "900100",
    });
    expect(clash.status).toBe(409);
  });

  it("keeps admin routes to admins", async () => {
    const player = await signIn();
    expect((await player.get("/v1/admin/cosmetics")).status).toBe(403);
    expect((await new Api().post("/v1/admin/cosmetics/grant", {})).status).toBe(401);
  });
});

describe("cosmetics: owning and wearing", () => {
  it("grants, equips by slot, unequips and revokes", async () => {
    const player = await signIn();
    const cape = await addItem({ png: true });
    const wings = await addItem({ kind: "wings" });
    const other = await addItem();

    expect((await player.get("/v1/me/cosmetics")).body).toEqual({
      owned: [],
      equipped: {},
      coins: 0,
    });
    const granted = await grantTo(player.uuid, [cape, wings]);
    expect(granted.status).toBe(200);
    expect(granted.body.granted).toEqual([cape, wings]);
    // Granting again is fine.
    expect((await grantTo(player.uuid, [cape])).status).toBe(200);

    const mine = await player.get("/v1/me/cosmetics");
    expect(mine.body.owned.map((o: { id: string }) => o.id).sort()).toEqual([cape, wings].sort());
    expect(mine.body.owned[0].source).toBe("admin");

    const worn = await player.post("/v1/me/cosmetics/equip", { item: cape });
    expect(worn.body.equipped).toEqual({ cape });
    await player.post("/v1/me/cosmetics/equip", { item: wings });
    const notOwned = await player.post("/v1/me/cosmetics/equip", { item: other });
    expect(notOwned.status).toBe(403);
    expect(notOwned.body.error).toBe("not_owned");
    const missing = await player.post("/v1/me/cosmetics/equip", { item: "cape-nope" });
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBe("no_such_item");

    const off = await player.post("/v1/me/cosmetics/unequip", { slot: "wings" });
    expect(off.body.equipped).toEqual({ cape });
    expect((await player.post("/v1/me/cosmetics/unequip", { slot: "boots" })).status).toBe(400);

    // Taking the cape back takes it off too.
    const admin = await asAdmin();
    const revoked = await admin.post("/v1/admin/cosmetics/revoke", {
      uuid: player.uuid,
      items: [cape],
    });
    expect(revoked.body.revoked).toEqual([cape]);
    expect((await player.get("/v1/me/cosmetics")).body.equipped).toEqual({});
    expect((await new Api().get("/v1/me/cosmetics")).status).toBe(401);
  });

  it("hands out a bundle's items, which can't be worn as a bundle", async () => {
    const player = await signIn();
    const cape = await addItem();
    const hat = await addItem({ kind: "hat" });
    const bundle = await addItem({ kind: "bundle", items: [cape, hat] });
    const catalog = await new Api().get("/v1/cosmetics");
    expect(catalog.body.items.find((i: { id: string }) => i.id === bundle).items).toEqual(
      [cape, hat].sort(),
    );

    const granted = await grantTo(player.uuid, [bundle]);
    expect(granted.body.granted.sort()).toEqual([bundle, cape, hat].sort());
    const owned = (await player.get("/v1/me/cosmetics")).body.owned.map(
      (o: { id: string }) => o.id,
    );
    expect(owned.sort()).toEqual([bundle, cape, hat].sort());
    const asBundle = await player.post("/v1/me/cosmetics/equip", { item: bundle });
    expect(asBundle.status).toBe(400);
    expect(asBundle.body.error).toBe("not_wearable");
    expect((await player.post("/v1/me/cosmetics/equip", { item: hat })).body.equipped).toEqual({
      hat,
    });
  });

  it("can't grant retired items or unknown ones", async () => {
    const admin = await asAdmin();
    const id = await addItem();
    await admin.post("/v1/admin/cosmetics", { id, retired: true });
    const res = await grantTo(strangerUuid(), [id]);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("retired");
    expect((await grantTo(strangerUuid(), ["cape-nope"])).status).toBe(404);
    expect((await grantTo("nope", [id])).status).toBe(400);
  });
});

describe("cosmetics: the public lookup", () => {
  it("answers a batch in canonical order, with badges and what each wears", async () => {
    const ada = await signIn();
    const quiet = await signIn();
    const cape = await addItem({ png: true });
    await grantTo(ada.uuid, [cape]);
    await ada.post("/v1/me/cosmetics/equip", { item: cape });
    await grantTo(quiet.uuid, [cape]);
    await quiet.post("/v1/me/cosmetics/equip", { item: cape });
    // The badge is off until the player turns it on; what they wear shows either way.
    expect((await quiet.get("/v1/me/settings")).body).toEqual({ showBadge: false });
    expect((await ada.post("/v1/me/settings", { showBadge: true })).body).toEqual({
      showBadge: true,
    });
    expect((await quiet.post("/v1/me/settings", { showBadge: "no" })).status).toBe(400);
    const nobody = strangerUuid();

    const query = [dashed(quiet.uuid).toUpperCase(), nobody, ada.uuid, ada.uuid].join(",");
    const res = await new Api().get(`/v1/players/cosmetics?uuids=${query}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=60");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.body.players).toEqual({
      [ada.uuid]: { badge: true, equipped: { cape } },
      [quiet.uuid]: { badge: false, equipped: { cape } },
    });
    expect(Object.keys(res.body.players)).toEqual([ada.uuid, quiet.uuid].sort());
    expect(res.body.items[cape].kind).toBe("cape");
    expect(res.body.items[cape].texture).toMatch(/\/v1\/cosmetics\/assets\/[0-9a-f]{64}\.png$/);

    // The same set in another order is the same answer.
    const again = await new Api().get(
      `/v1/players/cosmetics?uuids=${[ada.uuid, nobody, quiet.uuid].join(",")}`,
    );
    expect(again.headers.get("etag")).toBe(res.headers.get("etag"));

    // The badge alone is enough to be listed.
    const plain = await signIn();
    await plain.post("/v1/me/settings", { showBadge: true });
    const one = await new Api().get(`/v1/players/${dashed(plain.uuid)}/cosmetics`);
    expect(one.body).toEqual({ uuid: plain.uuid, badge: true, equipped: {}, items: {} });
  });

  it("answers the same for a player who shows nothing as for one who isn't on Swoop", async () => {
    const never = await signIn();
    const optedOut = await signIn();
    await optedOut.post("/v1/me/settings", { showBadge: true });
    await optedOut.post("/v1/me/settings", { showBadge: false });
    const nobody = strangerUuid();
    const all = [never.uuid, optedOut.uuid, nobody];
    const batch = await new Api().get(`/v1/players/cosmetics?uuids=${all.join(",")}`);
    expect(batch.body).toEqual({ players: {}, items: {} });
    for (const uuid of all) {
      const one = await new Api().get(`/v1/players/${uuid}/cosmetics`);
      expect(one.body).toEqual({ uuid, badge: false, equipped: {}, items: {} });
    }
  });

  it("leaves out items no longer owned", async () => {
    const player = await signIn();
    const cape = await addItem();
    await grantTo(player.uuid, [cape]);
    await player.post("/v1/me/cosmetics/equip", { item: cape });
    // Owned rows removed behind the API's back: the lookup checks ownership anyway.
    await env.DB.prepare("DELETE FROM cosmetic_ownership WHERE uuid = ?").bind(player.uuid).run();
    const res = await new Api().get(`/v1/players/cosmetics?uuids=${player.uuid}`);
    expect(res.body.players).toEqual({});
    expect(res.body.items).toEqual({});
  });

  it("answers 304 to a matching If-None-Match", async () => {
    const player = await signIn();
    const path = `/v1/players/cosmetics?uuids=${player.uuid},${strangerUuid()}`;
    const first = await new Api().get(path);
    const etag = first.headers.get("etag");
    expect(etag).toMatch(/^"[A-Za-z0-9_-]+"$/);
    const api = new Api();
    const cached = await api.req("GET", path, undefined, { "if-none-match": etag as string });
    expect(cached.status).toBe(304);
    expect(cached.headers.get("etag")).toBe(etag);
    expect(cached.body).toBe("");
    const stale = await api.req("GET", path, undefined, { "if-none-match": '"other"' });
    expect(stale.status).toBe(200);
  });

  it("refuses too many or malformed UUIDs", async () => {
    const many = Array.from({ length: MAX_LOOKUP + 1 }, () => strangerUuid()).join(",");
    expect((await new Api().get(`/v1/players/cosmetics?uuids=${many}`)).status).toBe(400);
    const exactly = Array.from({ length: MAX_LOOKUP }, () => strangerUuid()).join(",");
    expect((await new Api().get(`/v1/players/cosmetics?uuids=${exactly}`)).status).toBe(200);
    expect((await new Api().get("/v1/players/cosmetics?uuids=Notch")).status).toBe(400);
    expect((await new Api().get("/v1/players/cosmetics")).status).toBe(400);
    expect((await new Api().get("/v1/players/nope/cosmetics")).status).toBe(400);
  });

  it("rate limits lookups per address", async () => {
    let allow = true;
    const keys: string[] = [];
    const limiter = {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success: allow };
      },
    };
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as never;
    const call = () =>
      worker.fetch(
        new Request(`${BASE}/v1/players/cosmetics?uuids=${strangerUuid()}`, {
          headers: { "cf-connecting-ip": "2001:db8:1:2:3:4:5:6" },
        }),
        { ...env, PLAYERS_LIMIT: limiter } as never,
        ctx,
      );
    expect((await call()).status).toBe(200);
    allow = false;
    const refused = await call();
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("60");
    expect(((await refused.json()) as { error: string }).error).toBe("rate_limited");
    expect(new Set(keys)).toEqual(new Set(["2001:db8:1:2::/64"]));
  });
});
