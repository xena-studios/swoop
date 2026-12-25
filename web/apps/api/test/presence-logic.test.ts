// PresenceCore without the runtime: a Map for storage, a list of frames for sockets, and a
// directory of friends whose notifications are recorded.
import { describe, expect, it } from "vitest";
import {
  allowFrame,
  cleanText,
  DEFAULT_SETTINGS,
  type FriendSettings,
  MESSAGE_KEEP,
  MESSAGE_SECONDS,
  type Message,
  type Presence,
  PresenceCore,
  parseEmote,
  parseStatus,
  pruneMessages,
  type ServerFrame,
  validJoinLink,
  validServer,
  visiblePresence,
} from "../src/presence/logic.ts";

function rig(opts: { sockets?: number; friends?: string[]; settings?: FriendSettings } = {}) {
  const map = new Map<string, unknown>();
  const frames: ServerFrame[] = [];
  const emotes: { to: string; from: string; id: string }[] = [];
  const notified: { to: string; from: string; presence: Presence }[] = [];
  let clock = 1_000_000;
  const state = {
    sockets: opts.sockets ?? 1,
    friends: opts.friends ?? ["f1", "f2"],
    settings: opts.settings ?? { ...DEFAULT_SETTINGS },
  };
  const core = new PresenceCore(
    {
      get: async <T>(k: string) => structuredClone(map.get(k)) as T | undefined,
      put: async (k, v) => {
        map.set(k, structuredClone(v));
      },
      delete: async (k) => {
        map.delete(k);
      },
      list: async <T>(prefix: string) =>
        new Map([...map].filter(([k]) => k.startsWith(prefix)) as [string, T][]),
    },
    {
      send: (f) => {
        if (state.sockets === 0) return 0;
        frames.push(f);
        return state.sockets;
      },
      count: () => state.sockets,
    },
    {
      friends: async () => state.friends,
      settings: async () => state.settings,
      notify: async (to, from, presence) => {
        notified.push({ to, from, presence });
      },
      emote: async (to, from, id) => {
        emotes.push({ to, from, id });
      },
    },
    () => clock,
  );
  return {
    core,
    map,
    frames,
    notified,
    emotes,
    state,
    tick: (s: number) => {
      clock += s;
    },
    now: () => clock,
  };
}

const msg = (n: number, at: number, extra: Partial<Message> = {}): Message => ({
  id: `msg_${n}`,
  from: "f1",
  to: "me",
  text: `m${n}`,
  at,
  delivered: false,
  ...extra,
});

describe("what friends see", () => {
  it("hides the server unless shared, and everything when appearing offline", () => {
    const game = {
      state: "in_game",
      version: "1.8.9",
      loader: "fabric",
      server: "pvp.net",
    } as const;
    expect(visiblePresence(game, DEFAULT_SETTINGS, 5)).toEqual({
      state: "in_game",
      version: "1.8.9",
      loader: "fabric",
      server: "pvp.net",
      since: 5,
    });
    expect(visiblePresence(game, { ...DEFAULT_SETTINGS, showServer: false }, 5).server).toBe(
      undefined,
    );
    expect(visiblePresence(game, { ...DEFAULT_SETTINGS, appearOffline: true }, 5)).toEqual({
      state: "offline",
      since: 5,
    });
    expect(visiblePresence(null, DEFAULT_SETTINGS, 5).state).toBe("offline");
    expect(visiblePresence({ state: "online" }, DEFAULT_SETTINGS, 5).state).toBe("online");
  });

  it("reads status frames strictly", () => {
    expect(parseStatus({ type: "status", state: "online", server: "x" })).toEqual({
      state: "online",
    });
    expect(
      parseStatus({
        type: "status",
        state: "in_game",
        version: "1.8.9",
        loader: "legacy-fabric",
        server: "Play.Example.net:25565",
      }),
    ).toEqual({
      state: "in_game",
      version: "1.8.9",
      loader: "legacy-fabric",
      server: "Play.Example.net:25565",
    });
    // Junk fields are dropped, not trusted.
    expect(
      parseStatus({
        type: "status",
        state: "in_game",
        version: "<script>",
        loader: "Fabric!",
        server: "a b",
      }),
    ).toEqual({ state: "in_game" });
    expect(parseStatus({ type: "status", state: "away" })).toBeNull();
    expect(parseStatus({ type: "message" })).toBeNull();
    expect(parseStatus("status")).toBeNull();
  });

  it("checks addresses, links and text", () => {
    expect(validServer("pvp.example.net")).toBe("pvp.example.net");
    expect(validServer("1.2.3.4:25570")).toBe("1.2.3.4:25570");
    expect(validServer("[::1]:25565")).toBe("[::1]:25565");
    expect(validServer("localhost")).toBe("localhost");
    for (const bad of ["", "a b", "x.net:0", "x.net:70000", "-x.net", "x..net", 5]) {
      expect(validServer(bad)).toBeNull();
    }
    expect(validJoinLink("swoop://join/play.example.net")).not.toBeNull();
    expect(validJoinLink("swoop://join/a.net%3A25566?pack=modrinth%3AAbC123xy")).not.toBeNull();
    expect(validJoinLink("swoop://join/a b")).toBeNull();
    expect(validJoinLink("swoop://join/x.net?pack=curseforge:1")).toBeNull();
    expect(cleanText("  hi\u0000 \n there ")).toBe("hi \n there");
    expect(cleanText("a\u202eb\u200b")).toBe("ab");
    expect(cleanText("   ")).toBeNull();
    expect(cleanText("\u200b\u3164")).toBeNull();
    expect(cleanText("é".repeat(500))).toHaveLength(500);
    expect(cleanText("é".repeat(501))).toBeNull();
  });

  it("budgets frames per minute", () => {
    let budget = { window: 0, n: 0 };
    let ok = true;
    for (let i = 0; i < 21; i++) ({ ok, budget } = allowFrame(budget, 120));
    expect(ok).toBe(false);
    expect(allowFrame(budget, 180).ok).toBe(true);
  });
});

describe("PresenceCore", () => {
  it("goes online on connect, fans out changes once, and offline when the last launcher goes", async () => {
    const r = rig();
    await r.core.setMe("me");
    await r.core.connected();
    expect(r.frames[0]).toMatchObject({ type: "hello", messages: [], invites: [] });
    expect(r.notified.map((n) => [n.to, n.presence.state])).toEqual([
      ["f1", "online"],
      ["f2", "online"],
    ]);

    await r.core.setStatus({ state: "in_game", version: "1.8.9", server: "pvp.net" });
    expect(r.notified.slice(2).map((n) => n.presence)).toEqual([
      { state: "in_game", version: "1.8.9", server: "pvp.net", since: r.now() },
      { state: "in_game", version: "1.8.9", server: "pvp.net", since: r.now() },
    ]);
    // The same status again tells nobody.
    await r.core.setStatus({ state: "in_game", version: "1.8.9", server: "pvp.net" });
    expect(r.notified).toHaveLength(4);

    // A second launcher closing leaves us online.
    r.state.sockets = 1;
    await r.core.disconnected({});
    expect(r.notified).toHaveLength(4);
    r.state.sockets = 0;
    await r.core.disconnected({});
    expect(r.notified.slice(4).map((n) => n.presence.state)).toEqual(["offline", "offline"]);
  });

  it("re-sends to everyone when settings change, and to new friends", async () => {
    const r = rig();
    await r.core.setMe("me");
    await r.core.connected();
    await r.core.setStatus({ state: "in_game", version: "1.8.9", server: "pvp.net" });
    r.notified.length = 0;
    r.state.settings = { ...DEFAULT_SETTINGS, showServer: false };
    await r.core.broadcast(true);
    expect(r.notified.map((n) => n.presence.server)).toEqual([undefined, undefined]);

    r.notified.length = 0;
    r.state.friends = ["f1", "f2", "f3"];
    await r.core.friendsChanged();
    expect(r.frames.at(-1)).toEqual({ type: "friends" });
    expect(r.notified.map((n) => n.to)).toEqual(["f3"]);
  });

  it("appearing offline shows offline even while playing", async () => {
    const r = rig({ settings: { ...DEFAULT_SETTINGS, appearOffline: true } });
    await r.core.setMe("me");
    await r.core.connected();
    await r.core.setStatus({ state: "in_game", version: "1.21" });
    expect(new Set(r.notified.map((n) => n.presence.state))).toEqual(new Set(["offline"]));
  });

  it("keeps friends' presence and forgets it, and stale entries of non-friends", async () => {
    const r = rig({ sockets: 0 });
    await r.core.setMe("me");
    await r.core.friendPresence("f1", { state: "online", since: 1 });
    await r.core.friendPresence("gone", { state: "online", since: 1 });
    expect(Object.keys(await r.core.friendsPresence()).sort()).toEqual(["f1", "gone"]);
    r.state.sockets = 1;
    await r.core.connected();
    expect(r.frames.at(0)).toMatchObject({ presence: { f1: { state: "online" } } });
    expect(Object.keys(await r.core.friendsPresence())).toEqual(["f1"]);
    await r.core.forget("f1", false);
    expect(await r.core.friendsPresence()).toEqual({});
  });

  it("shows emotes to friends in a game, and keeps none", async () => {
    const r = rig({ friends: ["f1", "f2", "f3"] });
    await r.core.setMe("me");
    await r.core.friendPresence("f1", { state: "in_game", since: 1 });
    await r.core.friendPresence("f2", { state: "online", since: 1 });
    await r.core.friendPresence("stranger", { state: "in_game", since: 1 });
    await r.core.setStatus({ state: "online" });
    await r.core.emote("wave");
    expect(r.emotes).toEqual([]);
    await r.core.setStatus({ state: "in_game" });
    await r.core.emote("wave");
    expect(r.emotes).toEqual([{ to: "f1", from: "me", id: "wave" }]);
    r.state.settings = { ...DEFAULT_SETTINGS, appearOffline: true };
    await r.core.emote("wave");
    expect(r.emotes).toHaveLength(1);
    r.core.friendEmote("f1", "clap");
    expect(r.frames.at(-1)).toEqual({ type: "emote", uuid: "f1", id: "clap" });
    expect([...r.map.keys()].filter((k) => k.includes("emote"))).toEqual([]);
  });

  it("reads emote frames strictly", () => {
    expect(parseEmote({ type: "emote", id: "wave" })).toBe("wave");
    expect(parseEmote({ type: "emote", id: "Wave!" })).toBeNull();
    expect(parseEmote({ type: "emote", id: "a".repeat(33) })).toBeNull();
    expect(parseEmote({ type: "status", id: "wave" })).toBeNull();
    expect(parseEmote(null)).toBeNull();
  });

  it("keeps messages for an offline player and hands them over on connect", async () => {
    const r = rig({ sockets: 0 });
    await r.core.setMe("me");
    await r.core.deliver(msg(1, r.now()));
    await r.core.deliver(msg(2, r.now() + 1));
    r.state.sockets = 1;
    await r.core.connected();
    const hello = r.frames[0] as Extract<ServerFrame, { type: "hello" }>;
    expect(hello.messages.map((m) => m.text)).toEqual(["m1", "m2"]);
    // Delivered now: the next connect doesn't repeat them.
    r.frames.length = 0;
    await r.core.disconnected(null);
    await r.core.connected();
    expect((r.frames[0] as Extract<ServerFrame, { type: "hello" }>).messages).toEqual([]);
    expect((await r.core.history("f1")).map((m) => m.text)).toEqual(["m1", "m2"]);
  });

  it("pushes messages to a connected launcher, and keeps the sender's copy", async () => {
    const r = rig();
    await r.core.setMe("me");
    await r.core.deliver(msg(1, r.now()));
    expect(r.frames.at(-1)).toMatchObject({ type: "message", message: { text: "m1" } });
    await r.core.sent({ ...msg(2, r.now()), from: "me", to: "f1" });
    const history = await r.core.history("f1");
    expect(history.map((m) => [m.text, m.delivered])).toEqual([
      ["m1", true],
      ["m2", true],
    ]);
  });

  it("keeps the last 50 messages a friend, for 7 days", async () => {
    const t = 10_000_000;
    const list = Array.from({ length: 60 }, (_, i) => msg(i, t - 100 + i));
    const kept = pruneMessages(list, t);
    expect(kept).toHaveLength(MESSAGE_KEEP);
    expect(kept[0]?.text).toBe("m10");
    expect(
      pruneMessages([msg(1, t - MESSAGE_SECONDS - 1), msg(2, t)], t).map((m) => m.text),
    ).toEqual(["m2"]);

    const r = rig({ sockets: 0 });
    await r.core.setMe("me");
    for (let i = 0; i < 55; i++) await r.core.deliver(msg(i, r.now()));
    expect(await r.core.history("f1")).toHaveLength(50);
    expect(await r.core.prune()).toBe(true);
    r.tick(MESSAGE_SECONDS + 1);
    expect(await r.core.prune()).toBe(false);
    expect(r.map.has("msg:f1")).toBe(false);
  });

  it("forgetting drops undelivered messages and invites; a block drops the conversation", async () => {
    const r = rig({ sockets: 0 });
    await r.core.setMe("me");
    await r.core.deliver(msg(1, r.now()));
    await r.core.history("f1"); // seen
    await r.core.deliver(msg(2, r.now()));
    await r.core.invite({ id: "inv_1", from: "f1", fromName: "F", server: "x.net", at: r.now() });
    await r.core.forget("f1", false);
    expect((await r.core.history("f1")).map((m) => m.text)).toEqual(["m1"]);
    expect(r.map.get("invites")).toEqual([]);
    await r.core.forget("f1", true);
    expect(await r.core.history("f1")).toEqual([]);
  });

  it("keeps invites ten minutes for a launcher that isn't connected", async () => {
    const r = rig({ sockets: 0 });
    await r.core.setMe("me");
    await r.core.invite({ id: "inv_1", from: "f1", fromName: "F", server: "x.net", at: r.now() });
    r.tick(601);
    await r.core.invite({ id: "inv_2", from: "f2", fromName: "G", server: "y.net", at: r.now() });
    r.state.sockets = 1;
    await r.core.connected();
    expect(
      (r.frames[0] as Extract<ServerFrame, { type: "hello" }>).invites.map((i) => i.id),
    ).toEqual(["inv_2"]);
  });

  it("clears a status left behind by an evicted object", async () => {
    const r = rig();
    await r.core.setMe("me");
    await r.core.connected();
    r.notified.length = 0;
    r.state.sockets = 0;
    await r.core.reconcile();
    expect(r.notified.map((n) => n.presence.state)).toEqual(["offline", "offline"]);
    r.notified.length = 0;
    await r.core.reconcile();
    expect(r.notified).toEqual([]);
  });
});
