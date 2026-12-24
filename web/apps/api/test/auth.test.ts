import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "../src/cleanup.ts";
import { hashSecret, now } from "../src/util.ts";
import { Api, signIn } from "./helpers/api.ts";
import { join, mojangDown, outbound } from "./helpers/mojang.ts";

afterEach(() => {
  mojangDown.status = null;
});

describe("signing in with Mojang's session handshake", () => {
  it("issues a session for the account Mojang confirms", async () => {
    const api = new Api();
    const ch = await api.post("/v1/auth/challenge");
    expect(ch.status).toBe(200);
    expect(ch.body.serverId).toMatch(/^[0-9a-f]{40}$/);
    join(ch.body.serverId, { uuid: "0123456789abcdef0123456789abcdef", name: "Notch" });
    const v = await api.post("/v1/auth/verify", { username: "Notch", serverId: ch.body.serverId });
    expect(v.status).toBe(200);
    expect(v.body.uuid).toBe("0123456789abcdef0123456789abcdef");
    expect(v.body.name).toBe("Notch");
    expect(v.body.token).toMatch(/^swp_[A-Za-z0-9_-]{43}$/);
    // Only the token's hash is stored.
    const stored = await env.DB.prepare("SELECT id FROM sessions WHERE uuid = ?")
      .bind(v.body.uuid)
      .first<{ id: string }>();
    expect(stored?.id).toBe(await hashSecret(v.body.token));
    expect(stored?.id).not.toBe(v.body.token);

    api.token = v.body.token;
    const meRes = await api.get("/v1/auth/me");
    expect(meRes.body).toEqual({ signedIn: true, uuid: v.body.uuid, name: "Notch", admin: false });
  });

  it("asks Mojang with the username and serverId only", async () => {
    const before = outbound.length;
    await signIn({ name: "Steve" });
    const asked = outbound.slice(before).map((u) => new URL(u));
    expect(asked).toHaveLength(1);
    expect(asked[0]?.pathname).toBe("/session/minecraft/hasJoined");
    expect([...(asked[0]?.searchParams.keys() ?? [])].sort()).toEqual(["serverId", "username"]);
  });

  it("refuses when Mojang says the player didn't join", async () => {
    const api = new Api();
    const ch = await api.post("/v1/auth/challenge");
    const v = await api.post("/v1/auth/verify", { username: "Alex", serverId: ch.body.serverId });
    expect(v.status).toBe(401);
    expect(v.body.error).toBe("not_joined");
  });

  it("takes each challenge once", async () => {
    const api = new Api();
    const ch = await api.post("/v1/auth/challenge");
    join(ch.body.serverId, { uuid: "a".repeat(32), name: "Once" });
    expect(
      (await api.post("/v1/auth/verify", { username: "Once", serverId: ch.body.serverId })).status,
    ).toBe(200);
    const again = await api.post("/v1/auth/verify", {
      username: "Once",
      serverId: ch.body.serverId,
    });
    expect(again.status).toBe(400);
    expect(again.body.error).toBe("challenge_expired");
  });

  it("refuses a made-up challenge and a bad name", async () => {
    const api = new Api();
    const made = await api.post("/v1/auth/verify", { username: "Bob", serverId: "f".repeat(40) });
    expect(made.body.error).toBe("challenge_expired");
    const bad = await api.post("/v1/auth/verify", { username: "no spaces!", serverId: "x" });
    expect(bad.status).toBe(400);
  });

  it("says so when Mojang is down", async () => {
    const api = new Api();
    const ch = await api.post("/v1/auth/challenge");
    mojangDown.status = 503;
    const v = await api.post("/v1/auth/verify", { username: "Down", serverId: ch.body.serverId });
    expect(v.status).toBe(502);
    expect(v.body.error).toBe("mojang_unavailable");
  });

  it("rate-limits sign-in per address", async () => {
    const api = new Api();
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await api.post("/v1/auth/challenge")).status;
    expect(last).toBe(429);
  });
});

describe("sessions", () => {
  it("treats a missing token as a guest and a bad one as signed out", async () => {
    const guest = new Api();
    expect((await guest.get("/v1/auth/me")).body).toEqual({ signedIn: false });
    const bad = await guest.req("GET", "/v1/auth/me", undefined, {
      authorization: "Bearer amb_nope",
    });
    expect(bad.status).toBe(401);
    const unknown = await guest.req("GET", "/v1/auth/me", undefined, {
      authorization: `Bearer amb_${"A".repeat(43)}`,
    });
    expect(unknown.status).toBe(401);
  });

  it("still takes a token with the old prefix until it expires", async () => {
    const api = await signIn();
    const old = `amb_${"B".repeat(43)}`;
    const add = (expires: number) =>
      env.DB.prepare(
        "INSERT OR REPLACE INTO sessions (id, uuid, created_at, expires_at, last_seen) VALUES (?, ?, 1, ?, ?)",
      )
        .bind(hashedOld, api.uuid, expires, now())
        .run();
    const hashedOld = await hashSecret(old);
    const guest = new Api();
    guest.token = old;
    await add(now() + 100);
    expect((await guest.get("/v1/auth/me")).body.uuid).toBe(api.uuid);
    await add(now() - 1);
    expect((await guest.get("/v1/auth/me")).status).toBe(401);
  });

  it("signs out one session, or all of them", async () => {
    const a = await signIn({ uuid: "b".repeat(32), name: "Twice" });
    const b = await signIn({ uuid: "b".repeat(32), name: "Twice" });
    expect((await a.post("/v1/auth/signout")).status).toBe(200);
    expect((await a.get("/v1/auth/me")).status).toBe(401);
    expect((await b.get("/v1/auth/me")).body.signedIn).toBe(true);
    const c = await signIn({ uuid: "b".repeat(32), name: "Twice" });
    expect((await c.post("/v1/auth/signout-all")).status).toBe(200);
    expect((await b.get("/v1/auth/me")).status).toBe(401);
    expect((await c.get("/v1/auth/me")).status).toBe(401);
  });

  it("expires sessions and challenges, and the cleanup drops them", async () => {
    const api = await signIn();
    await env.DB.prepare("UPDATE sessions SET expires_at = 1 WHERE uuid = ?").bind(api.uuid).run();
    expect((await api.get("/v1/auth/me")).status).toBe(401);
    await new Api().post("/v1/auth/challenge");
    await env.DB.prepare("UPDATE challenges SET expires_at = 1").run();
    await cleanup(env);
    const left = await env.DB.prepare(
      "SELECT (SELECT COUNT(*) FROM sessions WHERE expires_at = 1) + (SELECT COUNT(*) FROM challenges) AS n",
    ).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});
