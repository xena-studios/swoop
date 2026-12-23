import { describe, expect, it } from "vitest";
import { ADMIN_UUID, Api, signIn, upload } from "./helpers/api.ts";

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
