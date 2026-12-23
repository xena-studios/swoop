import { describe, expect, it } from "vitest";
import { groupMessages } from "@/components/friends/chat";
import {
  applyEvent,
  type ChatMessage,
  type Friend,
  type FriendList,
  friends,
  getLive,
  groupFriends,
  inviteTarget,
  parseJoinLink,
  selfLine,
  setLive,
  statusLine,
} from "./friends";

const friend = (name: string, state: Friend["presence"]["state"]): Friend => ({
  uuid: name,
  name,
  since: 0,
  presence: { state, since: 0 },
});

describe("words", () => {
  it("says what a friend is doing", () => {
    expect(statusLine({ state: "offline", since: 0 })).toBe("Offline");
    expect(statusLine({ state: "online", since: 0 })).toBe("Online");
    expect(
      statusLine({ state: "in_game", version: "1.8.9", server: "pvp.example.net", since: 0 }),
    ).toBe("Playing 1.8.9 · pvp.example.net");
    expect(statusLine({ state: "in_game", version: "1.21.4", loader: "fabric", since: 0 })).toBe(
      "Playing 1.21.4 · Fabric",
    );
    expect(statusLine({ state: "in_game", version: "1.21.4", loader: "vanilla", since: 0 })).toBe(
      "Playing 1.21.4",
    );
  });

  it("says what friends see of you", () => {
    expect(selfLine({ state: "online" })).toBe("You're online");
    const playing = {
      state: "in_game",
      version: "1.8.9",
      loader: "fabric",
      server: "a.net",
    } as const;
    expect(selfLine(playing)).toBe("You're playing 1.8.9 · a.net");
    expect(
      selfLine(playing, { allowRequests: "everyone", showServer: false, appearOffline: false }),
    ).toBe("You're playing 1.8.9");
    expect(
      selfLine(playing, { allowRequests: "everyone", showServer: true, appearOffline: true }),
    ).toBe("You appear offline");
  });

  it("groups in game, online, offline, by name", () => {
    const g = groupFriends([
      friend("zed", "online"),
      friend("Bo", "in_game"),
      friend("amy", "online"),
      friend("Cy", "offline"),
    ]);
    expect(g.in_game.map((f) => f.name)).toEqual(["Bo"]);
    expect(g.online.map((f) => f.name)).toEqual(["amy", "zed"]);
    expect(g.offline.map((f) => f.name)).toEqual(["Cy"]);
  });

  it("reads swoop://join links like the launcher", () => {
    expect(parseJoinLink("swoop://join/play.example.net")).toEqual({
      address: "play.example.net",
      pack: null,
    });
    expect(parseJoinLink("swoop://join/a.net%3A25566?pack=modrinth%3AAbC123xy")).toEqual({
      address: "a.net:25566",
      pack: "modrinth:AbC123xy",
    });
    expect(parseJoinLink("https://evil.example")).toBeNull();
    expect(parseJoinLink("swoop://join/a%20b")).toBeNull();
    expect(inviteTarget({ id: "i", from: "f", fromName: "F", server: "x.net", at: 0 })).toEqual({
      address: "x.net",
      pack: null,
    });
  });
});

describe("live events", () => {
  const rig = () => {
    const store = new Map<string, unknown>();
    const invalidated: string[] = [];
    const k = (key: unknown[]) => JSON.stringify(key);
    return {
      store,
      invalidated,
      cache: {
        get: <T>(key: unknown[]) => store.get(k(key)) as T | undefined,
        set: <T>(key: unknown[], update: (prev: T | undefined) => T | undefined) =>
          store.set(k(key), update(store.get(k(key)) as T | undefined)),
        invalidate: (key: unknown[]) => invalidated.push(k(key)),
      },
      key: k,
    };
  };
  const list: FriendList = {
    friends: [friend("bo", "offline")],
    incoming: [],
    outgoing: [],
    blocked: [],
    me: null,
  };
  const msg = (from: string, to: string, id: string): ChatMessage => ({
    id,
    from,
    to,
    text: id,
    at: 1,
    delivered: true,
  });

  it("updates presence, and refetches the list for someone new", () => {
    const r = rig();
    r.store.set(r.key(["friends", "me", "list"]), list);
    applyEvent(
      { kind: "presence", uuid: "bo", presence: { state: "online", since: 2 } },
      "me",
      r.cache,
    );
    expect(
      (r.store.get(r.key(["friends", "me", "list"])) as FriendList).friends[0]?.presence.state,
    ).toBe("online");
    applyEvent(
      { kind: "presence", uuid: "new", presence: { state: "online", since: 2 } },
      "me",
      r.cache,
    );
    applyEvent({ kind: "friends_changed" }, "me", r.cache);
    expect(r.invalidated).toHaveLength(2);
  });

  it("adds messages once, and counts unread unless that chat is open", () => {
    const r = rig();
    setLive((s) => ({ ...s, open: false, chat: null, unread: {} }));
    r.store.set(r.key(["friends", "me", "messages", "bo"]), []);
    applyEvent({ kind: "message", message: msg("bo", "me", "m1") }, "me", r.cache);
    applyEvent({ kind: "message", message: msg("bo", "me", "m1") }, "me", r.cache);
    applyEvent({ kind: "message", message: msg("me", "bo", "m2") }, "me", r.cache);
    expect(
      (r.store.get(r.key(["friends", "me", "messages", "bo"])) as ChatMessage[]).map((m) => m.id),
    ).toEqual(["m1", "m2"]);
    expect(getLive().unread.bo).toBe(2);
    setLive((s) => ({ ...s, open: true, chat: "bo", unread: {} }));
    applyEvent({ kind: "message", message: msg("bo", "me", "m3") }, "me", r.cache);
    expect(getLive().unread.bo).toBeUndefined();
  });

  it("keeps one invite per friend", () => {
    const r = rig();
    setLive((s) => ({ ...s, invites: [] }));
    const inv = (id: string) => ({ id, from: "bo", fromName: "Bo", server: "x.net", at: 1 });
    applyEvent({ kind: "invite", invite: inv("i1") }, "me", r.cache);
    applyEvent({ kind: "invite", invite: inv("i2") }, "me", r.cache);
    expect(getLive().invites.map((i) => i.id)).toEqual(["i2"]);
  });
});

describe("chat", () => {
  it("groups runs of messages from one side", () => {
    const at = Math.floor(Date.now() / 1000);
    const m = (id: string, from: string, t: number): ChatMessage => ({
      id,
      from,
      to: "x",
      text: id,
      at: at + t,
      delivered: true,
    });
    const g = groupMessages([
      m("a", "bo", 0),
      m("b", "bo", 30),
      m("c", "me", 40),
      m("d", "me", 900),
    ]);
    expect(g.map((x) => x.messages.map((y) => y.id))).toEqual([["a", "b"], ["c"], ["d"]]);
    expect(g[0]?.day).toBe("Today");
    expect(g[1]?.day).toBeNull();
  });
});

describe("the stand-in", () => {
  it("has friends in every state, and requests both ways", async () => {
    const me = await friends.me();
    expect(me.state).toBe("signed_in");
    if (me.state !== "signed_in") return;
    const list = await friends.list(me.uuid);
    const g = groupFriends(list.friends);
    expect([g.in_game.length > 0, g.online.length > 0, g.offline.length > 0]).toEqual([
      true,
      true,
      true,
    ]);
    expect(list.incoming.length).toBeGreaterThan(0);
    expect(list.outgoing.length).toBeGreaterThan(0);
    await friends.add(me.uuid, "Newfriend");
    expect((await friends.list(me.uuid)).outgoing.map((p) => p.name)).toContain("Newfriend");
    await expect(friends.add(me.uuid, "NoSuchName")).rejects.toMatchObject({
      code: "no_such_player",
    });
  });
});
