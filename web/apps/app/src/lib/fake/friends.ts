// The browser stand-in for friends (lib/friends.ts): six friends in different states, a
// request each way, a conversation, an invite waiting, and a friend who answers. Flags:
// `?offline` is an offline account (the "needs a Microsoft account" note), `?signedout` a
// Microsoft account not signed in to Swoop yet, `?ingame` you on a server (so "Invite to
// my server" shows).

import type {
  ChatMessage,
  Friend,
  FriendList,
  FriendSettings,
  FriendsCommands,
  FriendsEvent,
  FriendsMe,
  PartyInvite,
  Person,
  Presence,
  SelfStatus,
} from "../friends";
import { character } from "./skins";

const flag = (name: string) =>
  typeof location !== "undefined" && new URLSearchParams(location.search).has(name);

const ME = "5e1f0c3b7a2d4e6f8a9b0c1d2e3f4a5b";
const now = () => Math.floor(Date.now() / 1000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hex = (n: number) => n.toString(16).padStart(32, "a");

/** Original stand-in skins (lib/fake/skins.ts draws them), one per friend. */
const LOOKS: [string, string, string, string, string, string][] = [
  ["#8d5a3b", "#111111", "#1d1d2b", "#20202a", "#3a4d7a", "#1b2442"],
  ["#f6d2b8", "#e07aa0", "#ffffff", "#c45a84", "#f7b7cf", "#e07aa0"],
  ["#e0ac69", "#2b2b2b", "#2f7a3e", "#24402a", "#7bc96f", "#2f7a3e"],
  ["#d9a066", "#3b2414", "#5a3a1a", "#3a3a3a", "#f5a524", "#c97f0e"],
  ["#c68642", "#6b4a2b", "#d6b98c", "#8a6b45", "#e8d3a8", "#a07c4a"],
  ["#f1c27d", "#b5651d", "#7b1fa2", "#311b92", "#ab47bc", "#6a1b9a"],
  ["#ffdbac", "#4a2c1a", "#b33a3a", "#3a2a2a", "#e57373", "#8e2424"],
  ["#a66b4f", "#d8d8d8", "#455a64", "#263238", "#90a4ae", "#37474f"],
];
const skin = (i: number) => {
  const look = LOOKS[i % LOOKS.length] as (typeof LOOKS)[number];
  return character(...look) || undefined;
};

const t0 = now();
const game = (version: string, loader: string, server?: string, mins = 20): Presence => ({
  state: "in_game",
  version,
  loader,
  ...(server ? { server } : {}),
  since: t0 - mins * 60,
});

let list: FriendList = {
  friends: [
    {
      uuid: hex(1),
      name: "Rook",
      since: t0 - 86400 * 40,
      presence: game("1.8.9", "legacy-fabric", "pvp.example.net", 34),
    },
    {
      uuid: hex(2),
      name: "Ana_C",
      since: t0 - 86400 * 12,
      presence: game("1.21.4", "fabric", undefined, 8),
    },
    {
      uuid: hex(3),
      name: "Builder_Bea",
      since: t0 - 86400 * 90,
      presence: game("1.20.1", "forge", "play.blockcraft.net", 75),
    },
    {
      uuid: hex(4),
      name: "Fern",
      since: t0 - 86400 * 3,
      presence: { state: "online", since: t0 - 300 },
    },
    {
      uuid: hex(5),
      name: "Dune",
      since: t0 - 86400 * 200,
      presence: { state: "offline", since: t0 - 3 * 3600 },
    },
    {
      uuid: hex(6),
      name: "Iris_V",
      since: t0 - 86400 * 21,
      presence: { state: "offline", since: t0 - 2 * 86400 },
    },
  ].map((f, i) => ({ ...f, skin: skin(i) })) as Friend[],
  incoming: [{ uuid: hex(7), name: "Moss_Walker", since: t0 - 1800, skin: skin(6) }],
  outgoing: [{ uuid: hex(8), name: "Kestrel", since: t0 - 86400, skin: skin(7) }],
  blocked: [],
  me: { state: "online", since: t0 },
};

let settings: FriendSettings = {
  allowRequests: "everyone",
  showServer: true,
  appearOffline: false,
};
/** "Show me as a Swoop user" (off until turned on, as on the API). */
let showBadge = false;
let self: SelfStatus = flag("ingame")
  ? { state: "in_game", version: "1.8.9", loader: "legacy-fabric", server: "my.server.net" }
  : { state: "online" };

const message = (from: string, to: string, text: string, minsAgo: number): ChatMessage => ({
  id: `msg_${Math.random().toString(36).slice(2)}`,
  from,
  to,
  text,
  at: t0 - minsAgo * 60,
  delivered: true,
});
const ROOK = hex(1);
const conversations: Record<string, ChatMessage[]> = {
  [ROOK]: [
    message(ROOK, ME, "you on tonight?", 52),
    message(ME, ROOK, "yeah after dinner", 50),
    message(ROOK, ME, "bridge duels on pvp.example.net, same as last time", 49),
    message(ME, ROOK, "bring the good pearls", 48),
  ],
  [hex(4)]: [message(hex(4), ME, "thanks for the build tips!", 60 * 26)],
};
/** Waiting for the hello: one new message from Rook, and Bea's invite. */
const waiting: ChatMessage[] = [
  { ...message(ROOK, ME, "queue is short right now, jump in", 2), delivered: false },
];
const waitingInvites: PartyInvite[] = [
  {
    id: "inv_fake1",
    from: hex(3),
    fromName: "Builder_Bea",
    server: "play.blockcraft.net",
    link: "swoop://join/play.blockcraft.net",
    at: t0 - 90,
  },
];

const convo = (uuid: string): ChatMessage[] => {
  conversations[uuid] = conversations[uuid] ?? [];
  return conversations[uuid];
};

const REPLIES = ["omw", "give me 2 min", "nice", "sure, send an invite", "gg"];

type Handler = (e: FriendsEvent) => void;
const handlers = new Set<Handler>();
const selfHandlers = new Set<(s: SelfStatus) => void>();
const emit = (e: FriendsEvent) => {
  for (const h of handlers) h(e);
};

/** The Swoop account was deleted (lib/fake/cloud.ts). */
let deleted = false;
export const forgetAccount = () => {
  deleted = true;
};
const meState = (): FriendsMe =>
  flag("offline")
    ? { state: "offline" }
    : deleted || flag("signedout")
      ? { state: "signed_out", uuid: ME, name: "Steve_Builds" }
      : { state: "signed_in", uuid: ME, name: "Steve_Builds" };

const err = (code: string, message: string) => ({ code, message });
const find = (uuid: string) => list.friends.find((f) => f.uuid === uuid);
const person = (uuid: string): Person | undefined =>
  [...list.friends, ...list.incoming, ...list.outgoing, ...list.blocked].find(
    (p) => p.uuid === uuid,
  );
const drop = (uuid: string) => {
  list = {
    ...list,
    friends: list.friends.filter((f) => f.uuid !== uuid),
    incoming: list.incoming.filter((f) => f.uuid !== uuid),
    outgoing: list.outgoing.filter((f) => f.uuid !== uuid),
  };
};

let names = 20;

export const friendsFake = {
  async call<C extends keyof FriendsCommands>(
    command: C,
    args: FriendsCommands[C][0],
  ): Promise<FriendsCommands[C][1]> {
    await sleep(120);
    const a = args as Record<string, unknown>;
    const out = (v: unknown) => v as FriendsCommands[C][1];
    switch (command) {
      case "friends_me":
        return out(meState());
      case "friends_list":
        return out(structuredClone(list));
      case "friends_add": {
        const name = String(a.name ?? "").trim();
        if (!/^[A-Za-z0-9_]{1,16}$/.test(name))
          throw err("bad_request", "That isn't a Minecraft name.");
        if (/^no/i.test(name))
          throw err("no_such_player", `No Minecraft account is called ${name}.`);
        if (list.friends.some((f) => f.name.toLowerCase() === name.toLowerCase()))
          throw err("already_friends", `You're already friends with ${name}.`);
        const incoming = list.incoming.find((p) => p.name.toLowerCase() === name.toLowerCase());
        if (incoming) {
          drop(incoming.uuid);
          list.friends.push({
            ...incoming,
            since: now(),
            presence: { state: "online", since: now() },
          });
          return out({ uuid: incoming.uuid, name: incoming.name, state: "accepted" });
        }
        const p: Person = { uuid: hex(++names), name, since: now(), skin: skin(names) };
        list.outgoing.push(p);
        return out({ uuid: p.uuid, name, state: "pending" });
      }
      case "friends_act": {
        const uuid = String(a.friend);
        const who = person(uuid);
        switch (a.action) {
          case "accept": {
            const p = list.incoming.find((x) => x.uuid === uuid);
            if (!p) throw err("no_request", "There's no request to accept.");
            drop(uuid);
            list.friends.push({ ...p, since: now(), presence: { state: "online", since: now() } });
            break;
          }
          case "decline":
          case "cancel":
          case "remove":
            drop(uuid);
            break;
          case "block":
            drop(uuid);
            if (who && !list.blocked.some((b) => b.uuid === uuid))
              list.blocked.push({ uuid, name: who.name, since: now(), skin: who.skin });
            delete conversations[uuid];
            break;
          case "unblock":
            list.blocked = list.blocked.filter((b) => b.uuid !== uuid);
            break;
        }
        return out(null);
      }
      case "friends_settings":
        return out({ ...settings });
      case "friends_set_settings":
        settings = { ...(a.settings as FriendSettings) };
        list.me = settings.appearOffline
          ? { state: "offline", since: now() }
          : { state: "online", since: now() };
        return out({ ...settings });
      case "swoop_badge":
        return out(showBadge);
      case "set_swoop_badge":
        showBadge = Boolean(a.show);
        return out(showBadge);
      case "friends_messages":
        return out([...(conversations[String(a.friend)] ?? [])]);
      case "friends_send": {
        const friend = String(a.friend);
        const f = find(friend);
        if (!f) throw err("not_friends", "You aren't friends with that player.");
        const m: ChatMessage = {
          id: `msg_${Date.now()}`,
          from: ME,
          to: friend,
          text: String(a.text).trim(),
          at: now(),
          delivered: true,
        };
        convo(friend).push(m);
        if (f.presence.state !== "offline") {
          setTimeout(() => {
            const reply: ChatMessage = {
              id: `msg_${Date.now()}r`,
              from: friend,
              to: ME,
              text: REPLIES[Math.floor(Math.random() * REPLIES.length)] as string,
              at: now(),
              delivered: true,
            };
            convo(friend).push(reply);
            emit({ kind: "message", message: reply });
          }, 1800);
        }
        return out(m);
      }
      case "friends_invite": {
        if (self.state !== "in_game" || !self.server)
          throw err("error", "Join a server through Swoop first.");
        return out({
          id: `inv_${Date.now()}`,
          from: ME,
          fromName: "Steve_Builds",
          server: self.server,
          link: `swoop://join/${self.server}`,
          at: now(),
        } satisfies PartyInvite);
      }
      case "presence_state":
        return out({ uuid: ME, connection: "connected", status: self });
      case "presence_connect": {
        setTimeout(() => {
          emit({ kind: "connection", state: "connected" });
          const messages = waiting.splice(0);
          for (const m of messages) convo(m.from).push({ ...m, delivered: true });
          emit({ kind: "hello", presence: {}, messages, invites: waitingInvites.splice(0) });
        }, 200);
        return out(null);
      }
      case "presence_disconnect":
        return out(null);
    }
    return out(null);
  },
  on(handler: Handler) {
    handlers.add(handler);
    return () => {
      handlers.delete(handler);
    };
  },
  onSelf(handler: (s: SelfStatus) => void) {
    selfHandlers.add(handler);
    return () => {
      selfHandlers.delete(handler);
    };
  },
  /** For tests: what you're doing, as the desktop would report it. */
  setSelf(s: SelfStatus) {
    self = s;
    for (const h of selfHandlers) h(s);
  },
};
