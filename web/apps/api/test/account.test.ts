import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ADMIN_UUID, Api, type Json, signIn, upload } from "./helpers/api.ts";
import { addItem, grantTo } from "./helpers/cosmetics.ts";
import { befriend, connect, until } from "./helpers/presence.ts";

/** Every row in D1 that mentions `uuid`, by table (the audit log and rate limits aside). */
async function rowsAbout(uuid: string): Promise<string[]> {
  const columns: [string, string[]][] = [
    ["players", ["uuid"]],
    ["sessions", ["uuid"]],
    ["skins", ["owner_uuid"]],
    ["likes", ["uuid"]],
    ["reports", ["uuid"]],
    ["friendships", ["a_uuid", "b_uuid"]],
    ["friend_settings", ["uuid"]],
    ["cosmetic_ownership", ["uuid"]],
    ["cosmetic_equipped", ["uuid"]],
    ["kept_blocks", ["blocked", "blocker"]],
    ["bans", ["uuid"]],
  ];
  const out: string[] = [];
  for (const [table, cols] of columns) {
    for (const col of cols) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = ?`)
        .bind(uuid)
        .first<{ n: number }>();
      if (row?.n) out.push(`${table}.${col}`);
    }
  }
  return out;
}

describe("deleting an account", () => {
  it("removes everything about the player, here and in their friends' objects", async () => {
    const gone = await signIn();
    const friend = await signIn();
    const cape = await addItem();
    await grantTo(gone.uuid, [cape]);
    await gone.post("/v1/me/cosmetics/equip", { item: cape });
    await gone.post("/v1/me/settings", { showBadge: true });
    await gone.post("/v1/friends/settings", { showServer: false });
    const shared = (await upload(gone)).body;
    const theirs = (await upload(friend)).body;
    await gone.post(`/v1/skins/${theirs.id}/like`);
    await gone.post(`/v1/skins/${theirs.id}/report`, { reason: "spam" });
    await befriend(gone, friend);
    await gone.post(`/v1/friends/${friend.uuid}/messages`, { text: "hello" });
    await friend.post(`/v1/friends/${gone.uuid}/messages`, { text: "hi" });
    const live = await connect(gone);
    const key = `skins/${new URL(shared.texture).pathname.split("/").pop()}`;
    expect(await env.SKINS.head(key)).not.toBeNull();

    expect((await gone.req("DELETE", "/v1/me")).body).toEqual({ ok: true });

    expect(await rowsAbout(gone.uuid)).toEqual([]);
    expect((await gone.get("/v1/auth/me")).status).toBe(401);
    await until(() => live.closed !== null);
    expect(live.closed?.code).toBe(4001);
    expect(await env.SKINS.head(key)).toBeNull();
    expect((await new Api().get(new URL(shared.texture).pathname)).status).toBe(404);
    // Their like and report no longer count.
    const after = await env.DB.prepare("SELECT likes, reports FROM skins WHERE id = ?")
      .bind(theirs.id)
      .first();
    expect(after).toEqual({ likes: 0, reports: 0 });
    expect((await friend.get("/v1/friends")).body.friends).toEqual([]);
    const lookup = await new Api().get(`/v1/players/cosmetics?uuids=${gone.uuid}`);
    expect(lookup.body.players).toEqual({});

    // Signing in again starts from nothing, and no old conversation comes back.
    const again = await signIn({ uuid: gone.uuid, name: gone.name });
    await befriend(again, friend);
    for (const [who, other] of [
      [again, friend],
      [friend, again],
    ] as const) {
      expect((await who.get(`/v1/friends/${other.uuid}/messages`)).body.messages).toEqual([]);
    }
    expect((await again.get("/v1/me/cosmetics")).body).toEqual({
      owned: [],
      equipped: {},
      coins: 0,
    });
  });

  it("wipes a conversation with someone who's no longer a friend", async () => {
    const gone = await signIn();
    const former = await signIn();
    await befriend(gone, former);
    await gone.post(`/v1/friends/${former.uuid}/messages`, { text: "hello" });
    await former.req("DELETE", `/v1/friends/${gone.uuid}`);
    await gone.req("DELETE", "/v1/me");
    const again = await signIn({ uuid: gone.uuid, name: gone.name });
    await befriend(again, former);
    const kept = await former.get(`/v1/friends/${gone.uuid}/messages`);
    expect(kept.body.messages).toEqual([]);
  });

  it("keeps bans and other players' blocks, but not the player's own", async () => {
    const gone = await signIn();
    const blocker = await signIn();
    const both = await signIn();
    const mine = await signIn();
    await blocker.post(`/v1/friends/${gone.uuid}/block`);
    await both.post(`/v1/friends/${gone.uuid}/block`);
    await gone.post(`/v1/friends/${both.uuid}/block`);
    await gone.post(`/v1/friends/${mine.uuid}/block`);
    const admin = await signIn({ uuid: ADMIN_UUID, name: "Mod" });
    await admin.post(`/v1/admin/players/${gone.uuid}/ban`, { banned: true });

    await gone.req("DELETE", "/v1/me");
    expect(await rowsAbout(gone.uuid)).toEqual(["kept_blocks.blocked", "bans.uuid"]);

    const again = await signIn({ uuid: gone.uuid, name: gone.name });
    expect((await upload(again)).body.error).toBe("upload_banned");
    expect((await again.get("/v1/friends")).body.blocked).toEqual([]);
    for (const p of [blocker, both]) {
      const blocked = (await p.get("/v1/friends")).body.blocked;
      expect(blocked.map((b: Json) => b.uuid)).toEqual([gone.uuid]);
    }
    expect((await mine.get("/v1/friends")).body.blocked).toEqual([]);
  });

  it("forgets a kept block when the player who made it deletes their account", async () => {
    const gone = await signIn();
    const blocker = await signIn();
    await blocker.post(`/v1/friends/${gone.uuid}/block`);
    await gone.req("DELETE", "/v1/me");
    await blocker.req("DELETE", "/v1/me");
    expect(await rowsAbout(gone.uuid)).toEqual([]);
    expect(await rowsAbout(blocker.uuid)).toEqual([]);
  });

  it("needs a session; an admin can delete someone's account for them", async () => {
    expect((await new Api().req("DELETE", "/v1/me")).status).toBe(401);
    const player = await signIn();
    const path = `/v1/admin/players/${player.uuid}/delete`;
    expect((await player.post(path)).status).toBe(403);
    const admin = await signIn({ uuid: ADMIN_UUID, name: "Mod" });
    expect((await admin.post(path)).status).toBe(200);
    expect(await rowsAbout(player.uuid)).toEqual([]);
    expect((await player.get("/v1/auth/me")).status).toBe(401);
    expect((await admin.post(path)).status).toBe(404);
  });
});
