import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_FRIENDS } from "../src/routes/friends.ts";
import { Api, type Json, signIn } from "./helpers/api.ts";
import { mojangDown, outbound, profiles } from "./helpers/mojang.ts";
import { befriend } from "./helpers/presence.ts";

afterEach(() => {
  mojangDown.status = null;
});

const names = (list: Json[]) => list.map((x: Json) => x.name);

describe("friend requests", () => {
  it("asks by Minecraft name through Mojang, and accepting makes friends", async () => {
    const ada = await signIn({ name: "Ada" });
    const bo = await signIn({ name: "Bo" });
    const before = outbound.length;
    const ask = await ada.post("/v1/friends/requests", { name: "bo" });
    expect(ask.status).toBe(201);
    expect(ask.body).toEqual({ uuid: bo.uuid, name: "Bo", state: "pending" });
    const asked = outbound.slice(before).map((u) => new URL(u));
    expect(asked.map((u) => `${u.host}${u.pathname}`)).toEqual([
      "api.mojang.com/users/profiles/minecraft/bo",
    ]);

    // Stored once, in UUID order.
    const row = await env.DB.prepare("SELECT * FROM friendships WHERE a_uuid = ? OR b_uuid = ?")
      .bind(ada.uuid, ada.uuid)
      .first<Json>();
    expect(row.a_uuid < row.b_uuid).toBe(true);
    expect(row.actor).toBe(ada.uuid);

    expect(names((await ada.get("/v1/friends")).body.outgoing)).toEqual(["Bo"]);
    expect(names((await bo.get("/v1/friends")).body.incoming)).toEqual(["Ada"]);

    expect((await bo.post(`/v1/friends/${ada.uuid}/accept`)).status).toBe(200);
    const list = (await ada.get("/v1/friends")).body;
    expect(names(list.friends)).toEqual(["Bo"]);
    expect(list.outgoing).toEqual([]);
    expect(list.friends[0].presence.state).toBe("offline");
    expect((await bo.get("/v1/friends")).body.friends[0].uuid).toBe(ada.uuid);
  });

  it("a request that races another for the same pair answers from the row that won", async () => {
    /** Runs `ask` with another request for the pair landing just before its insert. */
    const racing = async (
      actor: (a: Api, b: Api) => Api,
      ask: (a: Api, b: Api) => Promise<Json>,
    ) => {
      const a = await signIn();
      const b = await signIn();
      const prepare = env.DB.prepare.bind(env.DB);
      env.DB.prepare = ((sql: string) => {
        if (sql.startsWith("INSERT INTO friendships")) {
          env.DB.prepare = prepare;
          const stmt = prepare(sql);
          const [x, y] = [a.uuid, b.uuid].sort();
          return {
            bind: (...args: unknown[]) => ({
              run: async () => {
                await prepare(
                  "INSERT INTO friendships (a_uuid, b_uuid, state, actor, since) VALUES (?, ?, 'pending', ?, 1)",
                )
                  .bind(x, y, actor(a, b).uuid)
                  .run();
                return stmt.bind(...args).run();
              },
            }),
          };
        }
        return prepare(sql);
      }) as typeof env.DB.prepare;
      try {
        return { a, b, res: await ask(a, b) };
      } finally {
        env.DB.prepare = prepare;
      }
    };
    // The same player twice (a double click): one pending request.
    const twice = await racing(
      (a) => a,
      (a, b) => a.post("/v1/friends/requests", { uuid: b.uuid }),
    );
    expect(twice.res.status).toBe(200);
    expect(twice.res.body.state).toBe("pending");
    // Both asking each other at once: friends.
    const both = await racing(
      (_a, b) => b,
      (a, b) => a.post("/v1/friends/requests", { uuid: b.uuid }),
    );
    expect(both.res.status).toBe(200);
    expect(both.res.body.state).toBe("accepted");
    expect(names((await both.b.get("/v1/friends")).body.friends)).toEqual([both.a.name]);
  });

  it("asking someone who already asked you accepts them", async () => {
    const a = await signIn();
    const b = await signIn();
    await a.post("/v1/friends/requests", { name: b.name });
    const back = await b.post("/v1/friends/requests", { name: a.name });
    expect(back.body.state).toBe("accepted");
    expect(names((await a.get("/v1/friends")).body.friends)).toEqual([b.name]);
    const again = await a.post("/v1/friends/requests", { name: b.name });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("already_friends");
  });

  it("asking twice is the same request; by uuid works for players on Swoop", async () => {
    const a = await signIn();
    const b = await signIn();
    expect((await a.post("/v1/friends/requests", { uuid: b.uuid })).status).toBe(201);
    const twice = await a.post("/v1/friends/requests", { name: b.name });
    expect(twice.status).toBe(200);
    expect(twice.body.state).toBe("pending");
    const unknown = await a.post("/v1/friends/requests", { uuid: "e".repeat(32) });
    expect(unknown.body.error).toBe("not_on_swoop");
  });

  it("says who isn't a player, isn't on Swoop, or is you", async () => {
    const a = await signIn();
    const nobody = await a.post("/v1/friends/requests", { name: "NoSuchPlayer" });
    expect(nobody.status).toBe(404);
    expect(nobody.body.error).toBe("no_such_player");
    profiles.set("notonswoop", { uuid: "c".repeat(32), name: "NotOnSwoop" });
    const elsewhere = await a.post("/v1/friends/requests", { name: "NotOnSwoop" });
    expect(elsewhere.status).toBe(404);
    expect(elsewhere.body.error).toBe("not_on_swoop");
    expect((await a.post("/v1/friends/requests", { name: a.name })).body.error).toBe("self");
    expect((await a.post("/v1/friends/requests", { name: "has space" })).status).toBe(400);
    mojangDown.status = 500;
    expect((await a.post("/v1/friends/requests", { name: "Anyone" })).status).toBe(502);
  });

  it("declines quietly and cancels", async () => {
    const a = await signIn();
    const b = await signIn();
    await a.post("/v1/friends/requests", { name: b.name });
    expect((await b.post(`/v1/friends/${a.uuid}/decline`)).status).toBe(200);
    expect((await a.get("/v1/friends")).body.outgoing).toEqual([]);
    expect((await b.post(`/v1/friends/${a.uuid}/decline`)).status).toBe(404);

    await a.post("/v1/friends/requests", { name: b.name });
    // Only the asker cancels, only the other side accepts.
    expect((await b.post(`/v1/friends/${a.uuid}/cancel`)).status).toBe(404);
    expect((await a.post(`/v1/friends/${b.uuid}/accept`)).status).toBe(404);
    expect((await a.post(`/v1/friends/${b.uuid}/cancel`)).status).toBe(200);
    expect((await b.get("/v1/friends")).body.incoming).toEqual([]);
  });

  it("removes a friend", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    expect((await b.del(`/v1/friends/${a.uuid}`)).status).toBe(200);
    expect((await a.get("/v1/friends")).body.friends).toEqual([]);
    expect((await b.del(`/v1/friends/${a.uuid}`)).status).toBe(404);
  });

  it("checks player ids and needs a session", async () => {
    const a = await signIn();
    expect((await a.post("/v1/friends/not-a-uuid/accept")).status).toBe(400);
    expect((await a.post(`/v1/friends/${a.uuid}/block`)).body.error).toBe("self");
    const guest = new Api();
    expect((await guest.get("/v1/friends")).status).toBe(401);
    expect((await guest.post("/v1/friends/requests", { name: "x" })).status).toBe(401);
    expect((await guest.get("/v1/friends/settings")).status).toBe(401);
  });

  it("rate-limits requests per player", async () => {
    const a = await signIn();
    let last = 0;
    for (let i = 0; i < 31; i++) {
      last = (await a.post("/v1/friends/requests", { name: "NoSuchPlayer" })).status;
    }
    expect(last).toBe(429);
  });
});

describe("blocking", () => {
  it("ends the friendship, hides you from them and refuses their requests", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    expect((await a.post(`/v1/friends/${b.uuid}/block`)).status).toBe(200);
    const mine = (await a.get("/v1/friends")).body;
    expect(mine.friends).toEqual([]);
    expect(names(mine.blocked)).toEqual([b.name]);
    // The blocked player sees nothing at all, and can't ask again.
    const theirs = (await b.get("/v1/friends")).body;
    expect([theirs.friends, theirs.blocked, theirs.incoming]).toEqual([[], [], []]);
    const ask = await b.post("/v1/friends/requests", { name: a.name });
    expect(ask.status).toBe(403);
    expect(ask.body.error).toBe("not_accepting");
    // Asking someone you blocked says to unblock first.
    expect((await a.post("/v1/friends/requests", { name: b.name })).body.error).toBe("blocked");

    expect((await b.post(`/v1/friends/${a.uuid}/unblock`)).status).toBe(404);
    expect((await a.post(`/v1/friends/${b.uuid}/unblock`)).status).toBe(200);
    expect((await a.get("/v1/friends")).body.blocked).toEqual([]);
    expect((await b.post("/v1/friends/requests", { name: a.name })).status).toBe(201);
  });

  it("keeps a block from each side until both unblock", async () => {
    const a = await signIn();
    const b = await signIn();
    await a.post(`/v1/friends/${b.uuid}/block`);
    await b.post(`/v1/friends/${a.uuid}/block`);
    await a.post(`/v1/friends/${b.uuid}/unblock`);
    expect(names((await b.get("/v1/friends")).body.blocked)).toEqual([a.name]);
    expect((await a.post("/v1/friends/requests", { name: b.name })).status).toBe(403);
    await b.post(`/v1/friends/${a.uuid}/unblock`);
    expect((await a.post("/v1/friends/requests", { name: b.name })).status).toBe(201);
  });

  it("blocks someone who isn't a friend, and not someone unknown", async () => {
    const a = await signIn();
    const b = await signIn();
    await b.post("/v1/friends/requests", { name: a.name });
    expect((await a.post(`/v1/friends/${b.uuid}/block`)).status).toBe(200);
    expect((await a.get("/v1/friends")).body.incoming).toEqual([]);
    expect((await a.post(`/v1/friends/${"d".repeat(32)}/block`)).status).toBe(404);
  });
});

describe("privacy settings", () => {
  it("has defaults, takes partial changes and checks them", async () => {
    const a = await signIn();
    expect((await a.get("/v1/friends/settings")).body).toEqual({
      allowRequests: "everyone",
      showServer: true,
      appearOffline: false,
    });
    const set = await a.post("/v1/friends/settings", { showServer: false });
    expect(set.body).toEqual({
      allowRequests: "everyone",
      showServer: false,
      appearOffline: false,
    });
    await a.post("/v1/friends/settings", { appearOffline: true });
    expect((await a.get("/v1/friends/settings")).body).toEqual({
      allowRequests: "everyone",
      showServer: false,
      appearOffline: true,
    });
    expect((await a.post("/v1/friends/settings", { allowRequests: "anyone" })).status).toBe(400);
    expect((await a.post("/v1/friends/settings", { showServer: "no" })).status).toBe(400);
  });

  it("'no one' refuses requests; 'friends of friends' needs a friend in common", async () => {
    const a = await signIn();
    const b = await signIn();
    const c = await signIn();
    await c.post("/v1/friends/settings", { allowRequests: "none" });
    expect((await a.post("/v1/friends/requests", { name: c.name })).body.error).toBe(
      "not_accepting",
    );
    await c.post("/v1/friends/settings", { allowRequests: "friends_of_friends" });
    expect((await a.post("/v1/friends/requests", { name: c.name })).status).toBe(403);
    await befriend(a, b);
    // c asks b (c's own setting is about requests to c).
    await befriend(c, b);
    expect((await a.post("/v1/friends/requests", { name: c.name })).status).toBe(201);
  });
});

describe("messages and invites", () => {
  it("only between friends, with a length limit", async () => {
    const a = await signIn();
    const b = await signIn();
    const sendIt = await a.post(`/v1/friends/${b.uuid}/messages`, { text: "hi" });
    expect(sendIt.status).toBe(404);
    expect(sendIt.body.error).toBe("not_friends");
    await befriend(a, b);
    const sent = await a.post(`/v1/friends/${b.uuid}/messages`, { text: "  hello\u0007 there " });
    expect(sent.status).toBe(201);
    expect(sent.body.message).toMatchObject({ from: a.uuid, to: b.uuid, text: "hello there" });
    expect((await a.post(`/v1/friends/${b.uuid}/messages`, { text: "" })).status).toBe(400);
    expect((await a.post(`/v1/friends/${b.uuid}/messages`, { text: "x".repeat(501) })).status).toBe(
      400,
    );
    const history = (await b.get(`/v1/friends/${a.uuid}/messages`)).body.messages;
    expect(history.map((m: Json) => m.text)).toEqual(["hello there"]);
    expect((await a.get(`/v1/friends/${b.uuid}/messages`)).body.messages).toHaveLength(1);
  });

  it("stops at blocking", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    await b.post(`/v1/friends/${a.uuid}/messages`, { text: "before" });
    await a.post(`/v1/friends/${b.uuid}/block`);
    expect((await b.post(`/v1/friends/${a.uuid}/messages`, { text: "after" })).status).toBe(404);
    expect((await a.get(`/v1/friends/${b.uuid}/messages`)).status).toBe(404);
    // Unblocked and friends again: what they sent before the block is gone.
    await a.post(`/v1/friends/${b.uuid}/unblock`);
    await befriend(a, b);
    expect((await a.get(`/v1/friends/${b.uuid}/messages`)).body.messages).toEqual([]);
  });

  it("rate-limits messages", async () => {
    const a = await signIn();
    const b = await signIn();
    await befriend(a, b);
    let last = 0;
    for (let i = 0; i < 31; i++) {
      last = (await a.post(`/v1/friends/${b.uuid}/messages`, { text: `n${i}` })).status;
    }
    expect(last).toBe(429);
  });

  it("invites with a server address or a swoop://join link", async () => {
    const a = await signIn();
    const b = await signIn();
    expect(
      (await a.post(`/v1/friends/${b.uuid}/invite`, { server: "pvp.example.net" })).status,
    ).toBe(404);
    await befriend(a, b);
    const inv = await a.post(`/v1/friends/${b.uuid}/invite`, { server: "pvp.example.net:25566" });
    expect(inv.status).toBe(200);
    expect(inv.body.invite).toMatchObject({
      from: a.uuid,
      fromName: a.name,
      server: "pvp.example.net:25566",
    });
    const link = await a.post(`/v1/friends/${b.uuid}/invite`, {
      link: "swoop://join/joe.playit.gg:4821?pack=modrinth:AbC123xy",
    });
    expect(link.status).toBe(200);
    for (const bad of [
      {},
      { server: "not a server" },
      { link: "https://evil.example" },
      { link: "swoop://launch/x" },
      { server: "a.net:99999" },
    ]) {
      expect((await a.post(`/v1/friends/${b.uuid}/invite`, bad)).status).toBe(400);
    }
  });
});

describe("the friend cap", () => {
  it("counts when accepting too, and lets go once there's room", async () => {
    const full = await signIn();
    const asker = await signIn();
    const others = Array.from(
      { length: MAX_FRIENDS },
      (_, i) => `f${i.toString(16).padStart(31, "0")}`,
    );
    await env.DB.batch(
      others.flatMap((uuid) => [
        env.DB.prepare(
          "INSERT INTO players (uuid, name, created_at, last_seen) VALUES (?, 'x', 0, 0)",
        ).bind(uuid),
        env.DB.prepare(
          "INSERT INTO friendships (a_uuid, b_uuid, state, actor, since) VALUES (?, ?, 'accepted', ?, 0)",
        ).bind(...[full.uuid, uuid].sort(), uuid),
      ]),
    );
    expect((await asker.post("/v1/friends/requests", { name: full.name })).status).toBe(201);
    const refused = await full.post(`/v1/friends/${asker.uuid}/accept`);
    expect([refused.status, refused.body.error]).toEqual([403, "friend_limit"]);
    // Asking back is accepting: the same cap.
    const back = await full.post("/v1/friends/requests", { name: asker.name });
    expect(back.body.error).toBe("friend_limit");
    expect((await full.get("/v1/friends")).body.incoming).toHaveLength(1);

    await env.DB.prepare("DELETE FROM players WHERE uuid = ?").bind(others[0]).run();
    expect((await full.post(`/v1/friends/${asker.uuid}/accept`)).status).toBe(200);
  });
});
