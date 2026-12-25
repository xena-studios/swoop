// The PlayerPresence objects through real WebSockets, as the launcher uses them.
import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { EMOTES_PER_MINUTE, SESSION_RECHECK } from "../src/presence/logic.ts";
import { presenceOf } from "../src/presence/object.ts";
import { BASE, signIn } from "./helpers/api.ts";
import { befriend, connect, until } from "./helpers/presence.ts";

describe("presence connections", () => {
  it("needs a session and a WebSocket upgrade", async () => {
    const guest = await exports.default.fetch(`${BASE}/v1/presence/connect`, {
      headers: { upgrade: "websocket" },
    });
    expect(guest.status).toBe(401);
    const a = await signIn();
    const plain = await a.get("/v1/presence/connect");
    expect(plain.status).toBe(426);
  });

  it("shows friends going online, into a game and offline", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    const la = await connect(a);
    const hello = await la.next("hello");
    expect(hello).toMatchObject({ messages: [], invites: [] });

    const lb = await connect(b);
    expect((await la.next("presence")).presence.state).toBe("online");
    // b's hello already has a's presence.
    expect((await lb.next("hello")).presence[a.uuid].state).toBe("online");

    lb.send({
      type: "status",
      state: "in_game",
      version: "1.8.9",
      loader: "legacy-fabric",
      server: "pvp.example.net",
    });
    const playing = await la.next("presence");
    expect(playing).toMatchObject({
      uuid: b.uuid,
      presence: {
        state: "in_game",
        version: "1.8.9",
        loader: "legacy-fabric",
        server: "pvp.example.net",
      },
    });
    const list = (await a.get("/v1/friends")).body;
    expect(list.friends[0].presence.server).toBe("pvp.example.net");
    expect(list.me.state).toBe("online");

    lb.ws.close(1000, "bye");
    expect((await la.next("presence")).presence.state).toBe("offline");
    la.ws.close(1000, "bye");
  });

  it("hides the server, or everything, as the player chooses", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    const la = await connect(a);
    await la.next("hello");
    await b.post("/v1/friends/settings", { showServer: false });
    // The settings change re-sends b (offline), then b connects.
    expect((await la.next("presence")).presence.state).toBe("offline");
    const lb = await connect(b);
    expect((await la.next("presence")).presence.state).toBe("online");
    lb.send({ type: "status", state: "in_game", version: "1.21.4", server: "secret.net" });
    const p = await la.next("presence");
    expect(p.presence).toMatchObject({ state: "in_game", version: "1.21.4" });
    expect(p.presence.server).toBeUndefined();
    await b.post("/v1/friends/settings", { appearOffline: true });
    expect((await la.next("presence")).presence.state).toBe("offline");
    la.ws.close();
    lb.ws.close();
  });

  it("passes emotes to friends in a game, up to a limit", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    const la = await connect(a);
    await la.next("hello");
    const lb = await connect(b);
    await lb.next("hello");
    la.send({ type: "status", state: "in_game" });
    lb.send({ type: "status", state: "in_game" });
    await until(async () => {
      const list = (await b.get("/v1/friends")).body;
      return list.friends[0].presence.state === "in_game" && list.me.state === "in_game";
    });
    for (let i = 0; i < EMOTES_PER_MINUTE + 5; i++) lb.send({ type: "emote", id: `e${i}` });
    expect(await la.next("emote")).toEqual({ type: "emote", uuid: b.uuid, id: "e0" });
    // Emotes past the limit are dropped, and don't use up the status budget.
    lb.send({ type: "status", state: "online" });
    await until(async () => (await b.get("/v1/friends")).body.me.state === "online");
    const got = () => la.frames.filter((f) => f.type === "emote").map((f) => f.id);
    await until(() => got().length >= EMOTES_PER_MINUTE);
    expect(got()).toHaveLength(EMOTES_PER_MINUTE);
    expect(got()).not.toContain(`e${EMOTES_PER_MINUTE}`);
    la.ws.close(1000, "bye");
    lb.ws.close(1000, "bye");
  });

  it("answers pings without waking the object", async () => {
    const a = await signIn();
    const la = await connect(a);
    la.send("ping");
    await la.next("pong");
    la.ws.close();
  });

  it("delivers messages live, and keeps them for later", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    // b is offline: the message waits.
    await a.post(`/v1/friends/${b.uuid}/messages`, { text: "are you on?" });
    const lb = await connect(b);
    const hello = await lb.next("hello");
    expect(hello.messages.map((m: { text: string }) => m.text)).toEqual(["are you on?"]);
    // Live now, and a's own launcher sees its sent copy.
    const la = await connect(a);
    await la.next("hello");
    await a.post(`/v1/friends/${b.uuid}/messages`, { text: "join me" });
    expect((await lb.next("message")).message).toMatchObject({ from: a.uuid, text: "join me" });
    expect((await la.next("message")).message).toMatchObject({ to: b.uuid, text: "join me" });
    la.ws.close();
    lb.ws.close();
  });

  it("delivers party invites, and kept ones on connect", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    await a.post(`/v1/friends/${b.uuid}/invite`, { server: "party.example.net" });
    const lb = await connect(b);
    expect((await lb.next("hello")).invites[0]).toMatchObject({
      from: a.uuid,
      server: "party.example.net",
    });
    await a.post(`/v1/friends/${b.uuid}/invite`, { link: "swoop://join/party.example.net" });
    expect((await lb.next("invite")).invite.link).toBe("swoop://join/party.example.net");
    lb.ws.close();
  });

  it("tells launchers when requests arrive and are accepted", async () => {
    const a = await signIn();
    const b = await signIn();
    const lb = await connect(b);
    await lb.next("hello");
    await a.post("/v1/friends/requests", { name: b.name });
    await lb.next("friends");
    const la = await connect(a);
    await la.next("hello");
    await b.post(`/v1/friends/${a.uuid}/accept`);
    await la.next("friends");
    // a learns b is online straight away.
    expect((await la.next("presence")).uuid).toBe(b.uuid);
    la.ws.close();
    lb.ws.close();
  });

  it("stops presence at a block", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    const la = await connect(a);
    await la.next("hello");
    const lb = await connect(b);
    await la.next("presence");
    await a.post(`/v1/friends/${b.uuid}/block`);
    await la.next("friends");
    const before = la.frames.filter((f) => f.type === "presence").length;
    lb.send({ type: "status", state: "in_game", version: "1.8.9" });
    // Give a stray update time to arrive (none should).
    await new Promise((r) => setTimeout(r, 100));
    expect(la.frames.filter((f) => f.type === "presence")).toHaveLength(before);
    expect((await a.get("/v1/friends")).body.friends).toEqual([]);
    la.ws.close();
    lb.ws.close();
  });

  it("closes the socket when its session signs out", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    const lb = await connect(b);
    await lb.next("hello");
    const la = await connect(a);
    await lb.next("presence");
    expect((await a.post("/v1/auth/signout")).status).toBe(200);
    await until(() => la.closed !== null);
    expect(la.closed?.code).toBe(4001);
    expect((await lb.next("presence")).presence.state).toBe("offline");
    lb.ws.close();
  });

  it("rechecks sessions from its alarm, so a launcher that only pings is still closed", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    const lb = await connect(b);
    await lb.next("hello");
    const la = await connect(a);
    await la.next("hello");
    await lb.next("presence");
    const stub = presenceOf(env, a.uuid);
    // While a socket is open, the alarm comes within a session-recheck interval.
    const alarm = await runInDurableObject(stub, (_o, state) => state.storage.getAlarm());
    expect(alarm).not.toBeNull();
    expect(alarm as number).toBeLessThanOrEqual(Date.now() + SESSION_RECHECK * 1000);

    // Pings keep the socket alive without waking the object.
    la.send("ping");
    await la.next("pong");
    // The session ends without the object hearing of it (expired, say).
    await env.DB.prepare("UPDATE sessions SET expires_at = 0 WHERE uuid = ?").bind(a.uuid).run();
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    await until(() => la.closed !== null);
    expect(la.closed?.code).toBe(4001);
    expect((await lb.next("presence")).presence.state).toBe("offline");
    // With no sockets left, the next alarm is only the prune, hours away.
    const after = await runInDurableObject(stub, (_o, state) => state.storage.getAlarm());
    expect(after as number).toBeGreaterThan(Date.now() + 3600 * 1000);

    // A live session's socket stays open through the alarm.
    expect(await runDurableObjectAlarm(presenceOf(env, b.uuid))).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(lb.closed).toBeNull();
    // ...and the next check is set.
    const next = await runInDurableObject(presenceOf(env, b.uuid), (_o, s) => s.storage.getAlarm());
    expect(next as number).toBeLessThanOrEqual(Date.now() + SESSION_RECHECK * 1000);
    lb.ws.close();
  });

  it("sign out everywhere closes every launcher", async () => {
    const one = await signIn({ uuid: "f".repeat(32), name: "Everywhere" });
    const two = await signIn({ uuid: "f".repeat(32), name: "Everywhere" });
    const l1 = await connect(one);
    const l2 = await connect(two);
    await one.post("/v1/auth/signout-all");
    await until(() => l1.closed !== null && l2.closed !== null);
    expect([l1.closed?.code, l2.closed?.code]).toEqual([4001, 4001]);
  });
});
