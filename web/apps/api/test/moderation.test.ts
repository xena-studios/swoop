import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../src/index.ts";
import { ADMIN_UUID, Api, BASE, type Json, signIn, upload } from "./helpers/api.ts";
import { befriend } from "./helpers/presence.ts";

describe("reports and moderation", () => {
  it("hides a skin after three players report it, until an admin restores it", async () => {
    const owner = await signIn();
    const id = (await upload(owner)).body.id;
    const reporters = [await signIn(), await signIn(), await signIn()];
    expect(
      (await reporters[0]?.post(`/v1/skins/${id}/report`, { reason: "inappropriate" }))?.status,
    ).toBe(200);
    // The same player twice counts once.
    await reporters[0]?.post(`/v1/skins/${id}/report`, { reason: "spam" });
    await reporters[1]?.post(`/v1/skins/${id}/report`, { reason: "stolen" });
    expect((await new Api().get(`/v1/skins/${id}`)).status).toBe(200);
    await reporters[2]?.post(`/v1/skins/${id}/report`, { reason: "inappropriate" });
    expect((await new Api().get(`/v1/skins/${id}`)).status).toBe(404);
    expect((await owner.get(`/v1/skins/${id}`)).body.hidden).toBe(true);

    const admin = await signIn({ uuid: ADMIN_UUID, name: "Mod" });
    expect((await admin.get("/v1/auth/me")).body.admin).toBe(true);
    const queue = await admin.get("/v1/admin/review");
    const entry = queue.body.skins.find((s: { id: string }) => s.id === id);
    expect(entry).toMatchObject({ reports: 3, reasons: { inappropriate: 2, stolen: 1 } });
    expect((await admin.post(`/v1/admin/skins/${id}/restore`)).status).toBe(200);
    expect((await new Api().get(`/v1/skins/${id}`)).status).toBe(200);
  });

  it("lets admins remove skins and stop a player's uploads", async () => {
    const owner = await signIn();
    const id = (await upload(owner)).body.id;
    const admin = await signIn({ uuid: ADMIN_UUID, name: "Mod" });
    expect((await admin.post(`/v1/admin/skins/${id}/remove`)).status).toBe(200);
    expect((await owner.get(`/v1/skins/${id}`)).status).toBe(404);
    expect((await admin.post(`/v1/admin/players/${owner.uuid}/ban`, { banned: true })).status).toBe(
      200,
    );
    const refused = await upload(owner);
    expect(refused.status).toBe(403);
    expect(refused.body.error).toBe("upload_banned");
    await admin.post(`/v1/admin/players/${owner.uuid}/ban`, { banned: false });
    expect((await upload(owner)).status).toBe(201);
  });

  it("lets admins ban an account from friends and messages, and lift it", async () => {
    const rude = await signIn();
    const friend = await signIn();
    const other = await signIn();
    await befriend(rude, friend);
    await other.post("/v1/friends/requests", { name: rude.name });
    const admin = await signIn({ uuid: ADMIN_UUID, name: "Mod" });
    const ban = (body: unknown, uuid = rude.uuid) =>
      admin.post(`/v1/admin/players/${uuid}/ban`, body);
    const dashed = rude.uuid.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-").toUpperCase();
    expect((await ban({ banned: true, scope: "friends" }, dashed)).status).toBe(200);

    const attempts = [
      ["/v1/friends/requests", { name: other.name }],
      [`/v1/friends/${other.uuid}/accept`, {}],
      [`/v1/friends/${friend.uuid}/messages`, { text: "hey" }],
      [`/v1/friends/${friend.uuid}/invite`, { server: "play.example.net" }],
    ] as const;
    for (const [path, body] of attempts) {
      const res = await rude.post(path, body);
      expect([res.status, res.body.error], path).toEqual([403, "friends_banned"]);
    }
    // The rest still works: the list, and sharing skins (another scope).
    expect((await rude.get("/v1/friends")).status).toBe(200);
    expect((await upload(rude)).status).toBe(201);

    await ban({ banned: true, scope: "uploads" });
    const listed = async () =>
      (await admin.get("/v1/admin/bans")).body.bans.find((b: Json) => b.uuid === rude.uuid);
    expect(await listed()).toMatchObject({ name: rude.name, uploads: true, friends: true });
    await ban({ banned: false, scope: "friends" });
    expect(await listed()).toMatchObject({ uploads: true, friends: false });
    const sent = await rude.post(`/v1/friends/${friend.uuid}/messages`, { text: "sorry" });
    expect(sent.status).toBe(201);
    await ban({ banned: false });
    expect(await listed()).toBeUndefined();

    expect((await ban({ banned: true, scope: "everything" })).status).toBe(400);
    expect((await ban({ banned: "yes" })).status).toBe(400);
    expect((await ban({ banned: true }, "nope")).status).toBe(400);
  });

  it("can ban an account before it signs in", async () => {
    const uuid = "c".repeat(32);
    const admin = await signIn({ uuid: ADMIN_UUID, name: "Mod" });
    expect((await admin.post(`/v1/admin/players/${uuid}/ban`, { banned: true })).status).toBe(200);
    const player = await signIn({ uuid, name: "Banned" });
    expect((await upload(player)).body.error).toBe("upload_banned");
  });

  it("refuses uploads while nobody can moderate, and keeps browsing open", async () => {
    const player = await signIn();
    const id = (await upload(player)).body.id;
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as never;
    for (const ADMIN_UUIDS of [undefined, "", " , ", "not-a-uuid"]) {
      const call = (method: string, path: string) =>
        worker.fetch(
          new Request(`${BASE}${path}`, {
            method,
            headers: { authorization: `Bearer ${player.token}`, "cf-connecting-ip": player.ip },
            body: method === "POST" ? "{}" : undefined,
          }),
          { ...env, ADMIN_UUIDS } as never,
          ctx,
        );
      const refused = await call("POST", "/v1/skins");
      expect(refused.status).toBe(503);
      expect(await refused.json()).toMatchObject({ error: "uploads_closed" });
      expect((await call("GET", `/v1/skins/${id}`)).status).toBe(200);
    }
  });

  it("keeps /v1/admin to admins, and own-skin reports out", async () => {
    const player = await signIn();
    expect((await player.get("/v1/admin/review")).status).toBe(403);
    expect((await new Api().get("/v1/admin/review")).status).toBe(401);
    const id = (await upload(player)).body.id;
    expect((await player.post(`/v1/skins/${id}/report`, { reason: "spam" })).status).toBe(400);
    const other = await signIn();
    expect((await other.post(`/v1/skins/${id}/report`, { reason: "boring" })).status).toBe(400);
  });
});
