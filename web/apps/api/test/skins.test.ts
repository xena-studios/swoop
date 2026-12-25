import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { HOUSE_UUID } from "../src/house.ts";
import worker from "../src/index.ts";
import { encodePng } from "../src/png.ts";
import { LIMITS } from "../src/util.ts";
import { ADMIN_UUID, Api, BASE, b64, signIn, skinPng, upload } from "./helpers/api.ts";
import { chunk, png } from "./helpers/png.ts";
import { until } from "./helpers/presence.ts";

let tagN = 0;
/** A tag only this test uses, so lists from other tests don't mix in. */
const uniqueTag = () => `t${++tagN}-${Math.floor(Math.random() * 1e6)}`;

describe("uploading", () => {
  it("stores the Worker's re-encoding and serves it for good", async () => {
    const api = await signIn();
    const text = chunk("tEXt", new TextEncoder().encode("Comment\0secret"));
    const original = await skinPng();
    // Insert a text chunk after IHDR (8 + 25 bytes in).
    const withText = png(original.slice(8, 33), text, original.slice(33));
    const res = await upload(api, { png: withText, tags: ["Knight", "pvp"], model: "slim" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: "My skin",
      model: "slim",
      tags: ["knight", "pvp"],
      width: 64,
      height: 64,
      likes: 0,
      hidden: false,
    });
    expect(res.body.owner).toEqual({ uuid: api.uuid, name: api.name });
    const tex = await new Api().get(new URL(res.body.texture).pathname);
    expect(tex.status).toBe(200);
    expect(tex.headers.get("content-type")).toBe("image/png");
    expect(tex.headers.get("cache-control")).toContain("immutable");
    expect(tex.headers.get("access-control-allow-origin")).toBe("*");
    expect(new TextDecoder("latin1").decode(tex.body)).not.toContain("secret");
  });

  it("needs a signed-in account (offline players can only browse)", async () => {
    const guest = new Api();
    expect((await upload(guest)).status).toBe(401);
    expect((await guest.get("/v1/skins")).status).toBe(200);
  });

  it("refuses bad pictures and bad fields", async () => {
    const api = await signIn();
    const wrongSize = await encodePng({ width: 64, height: 16, rgba: new Uint8Array(64 * 16 * 4) });
    expect((await upload(api, { png: wrongSize })).body.error).toBe("invalid_skin");
    expect((await api.post("/v1/skins", { name: "x", png: "not base64!" })).status).toBe(400);
    expect((await upload(api, { tags: ["NOT A TAG"] })).status).toBe(400);
    expect((await upload(api, { tags: ["a", "b", "c", "d", "e", "f"] })).status).toBe(400);
    expect((await upload(api, { model: "huge" })).status).toBe(400);
    expect((await upload(api, { name: "   " })).status).toBe(400);
  });

  it("keeps one skin per picture", async () => {
    const a = await signIn();
    const b = await signIn();
    const pic = await skinPng();
    const first = await upload(a, { png: pic });
    const again = await upload(b, { png: pic });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("duplicate");
    expect(again.headers.get("x-skin-id")).toBe(first.body.id);
  });

  it("limits uploads per player a day", async () => {
    const api = await signIn();
    for (let i = 0; i < 20; i++) expect((await upload(api)).status).toBe(201);
    const over = await upload(api);
    expect(over.status).toBe(429);
    expect(over.headers.get("retry-after")).toBeTruthy();
  });

  it("lets the owner delete a skin and its picture", async () => {
    const owner = await signIn();
    const other = await signIn();
    const res = await upload(owner);
    const hash = new URL(res.body.texture).pathname.split("/").pop()?.replace(".png", "");
    expect((await other.del(`/v1/skins/${res.body.id}`)).status).toBe(404);
    expect((await owner.del(`/v1/skins/${res.body.id}`)).status).toBe(200);
    expect((await owner.get(`/v1/skins/${res.body.id}`)).status).toBe(404);
    expect(await env.SKINS.get(`skins/${hash}.png`)).toBeNull();
  });
});

describe("browsing", () => {
  it("lists newest first, pages with a cursor, and filters by tag and name", async () => {
    const api = await signIn();
    const tag = uniqueTag();
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await upload(api, { tags: [tag], name: `Page ${i}${i === 3 ? " dragon" : ""}` });
      ids.push(r.body.id);
      // Same-second uploads tie on time; the id breaks the tie consistently.
    }
    const guest = new Api();
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await guest.get(
        `/v1/skins?tag=${tag}&limit=2${cursor ? `&cursor=${cursor}` : ""}`,
      );
      expect(page.status).toBe(200);
      expect(page.headers.get("cache-control")).toContain("public");
      seen.push(...page.body.skins.map((s: { id: string }) => s.id));
      cursor = page.body.next;
    } while (cursor);
    expect(seen.sort()).toEqual([...ids].sort());
    expect(new Set(seen).size).toBe(5);
    const found = await guest.get(`/v1/skins?tag=${tag}&q=dragon`);
    expect(found.body.skins.map((s: { id: string }) => s.id)).toEqual([ids[3]]);
    expect((await guest.get("/v1/skins?cursor=garbage")).status).toBe(400);
    expect((await guest.get("/v1/skins?sort=random")).status).toBe(400);
  });

  it("sorts by likes (popular) and recent likes (trending)", async () => {
    const owner = await signIn();
    const tag = uniqueTag();
    const a = (await upload(owner, { tags: [tag] })).body.id;
    const b = (await upload(owner, { tags: [tag] })).body.id;
    const fans = await Promise.all([signIn(), signIn()]);
    for (const f of fans) await f.post(`/v1/skins/${b}/like`);
    await fans[0]?.post(`/v1/skins/${a}/like`);
    // a's like is old: it counts for popular but not trending.
    await env.DB.prepare("UPDATE likes SET at = 1 WHERE skin_id = ?").bind(a).run();
    await fans[1]?.post(`/v1/skins/${a}/like`);
    await env.DB.prepare("UPDATE likes SET at = 1 WHERE skin_id = ?").bind(a).run();
    const guest = new Api();
    const popular = await guest.get(`/v1/skins?tag=${tag}&sort=popular`);
    expect(popular.body.skins.map((s: { likes: number }) => s.likes)).toEqual([2, 2]);
    const trending = await guest.get(`/v1/skins?tag=${tag}&sort=trending`);
    expect(trending.body.skins[0].id).toBe(b);
  });

  it("likes and unlikes once per player, and shows `liked` to the signed-in", async () => {
    const owner = await signIn();
    const fan = await signIn();
    const id = (await upload(owner)).body.id;
    expect((await fan.post(`/v1/skins/${id}/like`)).body).toEqual({ liked: true, likes: 1 });
    expect((await fan.post(`/v1/skins/${id}/like`)).body.likes).toBe(1);
    const seen = await fan.get(`/v1/skins/${id}`);
    expect(seen.body.liked).toBe(true);
    expect(seen.headers.get("cache-control")).toContain("no-store");
    expect((await fan.del(`/v1/skins/${id}/like`)).body).toEqual({ liked: false, likes: 0 });
    expect((await new Api().post(`/v1/skins/${id}/like`)).status).toBe(401);
  });

  it("counts a download once per address a day", async () => {
    const owner = await signIn();
    const id = (await upload(owner)).body.id;
    const guest = new Api();
    const d = await guest.post(`/v1/skins/${id}/download`);
    expect(d.body.texture).toContain("/v1/textures/");
    await guest.post(`/v1/skins/${id}/download`);
    await new Api().post(`/v1/skins/${id}/download`);
    expect((await guest.get(`/v1/skins/${id}`)).body.downloads).toBe(2);
  });

  it("lists your own skins, hidden ones too", async () => {
    const owner = await signIn();
    const id = (await upload(owner)).body.id;
    await env.DB.prepare("UPDATE skins SET hidden = 1 WHERE id = ?").bind(id).run();
    const mine = await owner.get("/v1/me/skins");
    expect(mine.body.skins[0]).toMatchObject({ id, hidden: true });
    expect((await new Api().get("/v1/me/skins")).status).toBe(401);
  });

  it("limits download calls per address, and stops counting once over", async () => {
    const owner = await signIn();
    const id = (await upload(owner)).body.id;
    const guest = new Api();
    for (let i = 0; i < LIMITS.download.max; i++) {
      expect((await guest.post(`/v1/skins/${id}/download`)).status).toBe(200);
    }
    for (let i = 0; i < 3; i++) {
      const over = await guest.post(`/v1/skins/${id}/download`);
      expect(over.status).toBe(429);
      expect(over.headers.get("retry-after")).toBeTruthy();
    }
    // The window's count stopped at max + 1: going on past the limit writes nothing more.
    const row = await env.DB.prepare("SELECT count FROM rate_limits WHERE key = ?")
      .bind(`${LIMITS.download.bucket}:${guest.ip}`)
      .first<{ count: number }>();
    expect(row?.count).toBe(LIMITS.download.max + 1);
    expect((await new Api().post(`/v1/skins/${id}/download`)).status).toBe(200);
  });

  it("answers 409 when the same picture is shared at the same moment", async () => {
    const winner = await signIn();
    const loser = await signIn();
    // The other upload lands between this one's duplicate check and its insert: while its
    // picture goes to R2.
    const put = env.SKINS.put.bind(env.SKINS);
    env.SKINS.put = (async (key: string, ...rest: unknown[]) => {
      env.SKINS.put = put;
      const hash = key.replace(/^skins\/|\.png$/g, "");
      await env.DB.prepare(
        `INSERT INTO skins (id, hash, owner_uuid, name, model, width, height, created_at)
         VALUES ('skn_racewinner', ?, ?, 'First', 'classic', 64, 64, 1)`,
      )
        .bind(hash, winner.uuid)
        .run();
      return put(key, ...(rest as [ArrayBuffer]));
    }) as typeof env.SKINS.put;
    try {
      const res = await upload(loser);
      expect(res.status).toBe(409);
      expect(res.body.error).toBe("duplicate");
      expect(res.headers.get("x-skin-id")).toBe("skn_racewinner");
    } finally {
      env.SKINS.put = put;
    }
  });

  it("names nobody on Swoop's own skins, and nobody can befriend their owner", async () => {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO players (uuid, name, created_at, last_seen) VALUES (?, '', 1, 1)",
      ).bind(HOUSE_UUID),
      env.DB.prepare(
        `INSERT INTO skins (id, hash, owner_uuid, name, model, width, height, created_at)
         VALUES ('skn_house', 'house', ?, 'Plain Cookie', 'classic', 64, 64, 1)`,
      ).bind(HOUSE_UUID),
    ]);
    const list = await new Api().get(`/v1/skins?owner=${HOUSE_UUID}`);
    expect(list.body.skins).toMatchObject([{ id: "skn_house", owner: null }]);
    expect((await new Api().get("/v1/skins/skn_house")).body.owner).toBeNull();
    const player = await signIn();
    const request = await player.post("/v1/friends/requests", { uuid: HOUSE_UUID });
    expect(request.body.error).toBe("not_on_swoop");
  });

  it("only serves textures by a real hash", async () => {
    const guest = new Api();
    expect((await guest.get("/v1/textures/../secrets")).status).toBe(404);
    expect((await guest.get(`/v1/textures/${"0".repeat(64)}.png`)).status).toBe(404);
  });

  it("caches a texture under its URL without the query", async () => {
    const owner = await signIn();
    const texture = new URL((await upload(owner)).body.texture);
    const guest = new Api();
    expect((await guest.get(`${texture.pathname}?a=1`)).status).toBe(200);
    expect((await guest.get(`${texture.pathname}?b=2`)).status).toBe(200);
    await until(async () => !!(await caches.default.match(`${BASE}${texture.pathname}`)));
    expect(await caches.default.match(`${BASE}${texture.pathname}?a=1`)).toBeUndefined();
  });

  it("stops serving a texture once its skin is removed, cached copy included", async () => {
    const owner = await signIn();
    const res = await upload(owner);
    const path = new URL(res.body.texture).pathname;
    const guest = new Api();
    expect((await guest.get(path)).status).toBe(200);
    await until(async () => !!(await caches.default.match(`${BASE}${path}`)));
    expect((await owner.del(`/v1/skins/${res.body.id}`)).status).toBe(200);
    expect(await caches.default.match(`${BASE}${path}`)).toBeUndefined();
    expect((await guest.get(path)).status).toBe(404);
  });

  it("hides a reported skin's texture from everyone but its owner and admins", async () => {
    const owner = await signIn();
    const res = await upload(owner);
    const path = new URL(res.body.texture).pathname;
    const guest = new Api();
    expect((await guest.get(path)).status).toBe(200);
    await until(async () => !!(await caches.default.match(`${BASE}${path}`)));
    for (const r of [await signIn(), await signIn(), await signIn()]) {
      await r.post(`/v1/skins/${res.body.id}/report`, { reason: "inappropriate" });
    }
    expect(await caches.default.match(`${BASE}${path}`)).toBeUndefined();
    expect((await guest.get(path)).status).toBe(404);
    const own = await owner.get(path);
    expect(own.status).toBe(200);
    expect(own.headers.get("cache-control")).toBe("private, no-store");
    const admin = await signIn({ uuid: ADMIN_UUID, name: "Mod" });
    expect((await admin.get(path)).status).toBe(200);
    expect(await caches.default.match(`${BASE}${path}`)).toBeUndefined();
  });

  it("checks the skin before the cache, so a copy cached before a hide isn't served", async () => {
    const owner = await signIn();
    const res = await upload(owner);
    const path = new URL(res.body.texture).pathname;
    const guest = new Api();
    await guest.get(path);
    await until(async () => !!(await caches.default.match(`${BASE}${path}`)));
    // Hidden behind the route's back (as another data centre would see it: cache still full).
    await env.DB.prepare("UPDATE skins SET hidden = 1 WHERE id = ?").bind(res.body.id).run();
    expect((await guest.get(path)).status).toBe(404);
  });

  it("accepts a legacy 64×32 skin", async () => {
    const api = await signIn();
    const res = await api.post("/v1/skins", { name: "Old", png: b64(await skinPng(32)) });
    expect(res.status).toBe(201);
    expect(res.body.height).toBe(32);
  });
});

describe("the gallery's public reads", () => {
  it("rate limits them per address, lists and textures apart", async () => {
    const seen: string[] = [];
    const limiter = (name: string, success: boolean) => ({
      limit: async ({ key }: { key: string }) => {
        seen.push(`${name} ${key}`);
        return { success };
      },
    });
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as never;
    const call = (path: string, ok: boolean) =>
      worker.fetch(
        new Request(`${BASE}${path}`, { headers: { "cf-connecting-ip": "2001:db8:1:2:3:4:5:6" } }),
        {
          ...env,
          GALLERY_LIMIT: limiter("gallery", ok),
          TEXTURE_LIMIT: limiter("texture", ok),
        } as never,
        ctx,
      );
    const file = `${"0".repeat(64)}.png`;
    for (const [path, name, status] of [
      ["/v1/skins", "gallery", 200],
      ["/v1/skins/skn_none", "gallery", 404],
      ["/v1/cosmetics", "gallery", 200],
      [`/v1/textures/${file}`, "texture", 404],
      [`/v1/cosmetics/assets/${file}`, "texture", 404],
    ] as const) {
      expect((await call(path, true)).status, path).toBe(status);
      const refused = await call(path, false);
      expect(refused.status, path).toBe(429);
      expect(refused.headers.get("retry-after")).toBe("60");
      expect(seen.splice(0), path).toEqual(Array(2).fill(`${name} 2001:db8:1:2::/64`));
    }
  });

  it("caches a guest's page under the query as understood, never a signed-in one", async () => {
    const api = await signIn();
    const tag = uniqueTag();
    await upload(api, { tags: [tag], name: "First" });
    const ids = async (who: Api, query: string) =>
      (await who.get(`/v1/skins?${query}`)).body.skins.map((s: { name: string }) => s.name);
    const guest = new Api();
    const first = await guest.get(`/v1/skins?tag=${tag}&q=IR`);
    expect(first.headers.get("cache-control")).toBe("public, max-age=30");
    expect(first.headers.get("vary")).toContain("Authorization");
    // Something the API doesn't do itself, to tell a cached answer from a fresh one.
    await env.DB.prepare("UPDATE skins SET name = 'Birch' WHERE name = 'First'").run();
    for (const same of [
      `q=ir&tag=${tag.toUpperCase()}`,
      `tag=${tag}&q=%20ir&sort=newest&limit=24&cachebust=1`,
    ]) {
      expect(await ids(guest, same), same).toEqual(["First"]);
    }
    expect(await ids(guest, `tag=${tag}&q=ir&limit=5`)).toEqual(["Birch"]);
    expect(await ids(api, `tag=${tag}&q=IR`)).toEqual(["Birch"]);
    const signedIn = await api.get(`/v1/skins?tag=${tag}`);
    expect(signedIn.headers.get("cache-control")).toBe("private, no-store");
  });

  it("pages through ties without skipping or repeating, in every order", async () => {
    const api = await signIn();
    const tag = uniqueTag();
    const all: string[] = [];
    for (let i = 0; i < 5; i++) all.push((await upload(api, { tags: [tag] })).body.id);
    await env.DB.prepare("UPDATE skins SET created_at = 1000 WHERE owner_uuid = ?")
      .bind(api.uuid)
      .run();
    await api.post(`/v1/skins/${all[2]}/like`);
    for (const sort of ["newest", "popular", "trending"]) {
      const got: string[] = [];
      let cursor = "";
      do {
        const page = (await new Api().get(`/v1/skins?tag=${tag}&sort=${sort}&limit=2${cursor}`))
          .body;
        got.push(...page.skins.map((s: { id: string }) => s.id));
        cursor = page.next ? `&cursor=${page.next}` : "";
      } while (cursor);
      expect([...got].sort(), sort).toEqual([...all].sort());
      if (sort !== "newest") expect(got[0], sort).toBe(all[2]);
    }
  });

  it("answers 400 to broken base64, and drops invisible characters from names", async () => {
    const api = await signIn();
    const bad = await api.post("/v1/skins", { name: "x", png: "AAAAA" });
    expect([bad.status, bad.body.error]).toEqual([400, "bad_request"]);
    expect((await upload(api, { name: "\u202eKnight\u200b" })).body.name).toBe("Knight");
    expect((await upload(api, { name: "\u200b\u3164" })).status).toBe(400);
  });
});
