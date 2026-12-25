// What a PlayerPresence object does, without the Workers runtime: the object (./object.ts)
// wires this to its storage, its WebSockets and the other players' objects, and the tests
// drive it with in-memory stand-ins (test/presence-logic.test.ts).
//
// One object per player. It holds:
//   - `me`: whose object this is;
//   - `status`: what the player's launcher last reported (online, or in game with a version,
//     loader and maybe a server), while a launcher is connected;
//   - `presence:<friend>`: what each friend last showed us (fanned out by their object);
//   - `msg:<friend>`: the last 50 messages with that friend, 7 days at most, each marked
//     delivered once a launcher of ours has seen it;
//   - `invites`: party invites waiting for us, ten minutes each.

import { visibleText } from "../util.ts";

export type PresenceState = "offline" | "online" | "in_game";
export type AllowRequests = "everyone" | "friends_of_friends" | "none";

/** What the launcher reports about itself. */
export interface Status {
  state: "online" | "in_game";
  /** The game version, in game ("1.8.9"). */
  version?: string;
  /** The instance's loader ("fabric", "forge", "vanilla", …). */
  loader?: string;
  /** The server joined through the launcher, if any. Only shared when allowed. */
  server?: string;
}

/** What friends see. */
export interface Presence {
  state: PresenceState;
  version?: string;
  loader?: string;
  server?: string;
  /** Unix seconds this state began. */
  since: number;
}

export interface FriendSettings {
  allowRequests: AllowRequests;
  showServer: boolean;
  appearOffline: boolean;
}

export const DEFAULT_SETTINGS: FriendSettings = {
  allowRequests: "everyone",
  showServer: true,
  appearOffline: false,
};

export interface Message {
  id: string;
  from: string;
  to: string;
  text: string;
  /** Unix seconds. */
  at: number;
  /** Seen by a launcher of the recipient (always true on the sender's own copy). */
  delivered: boolean;
}

export interface Invite {
  id: string;
  from: string;
  fromName: string;
  /** A server address ("play.example.net:25566"). */
  server?: string;
  /** An `swoop://join/…` link (it may name a modpack). */
  link?: string;
  at: number;
}

/** Messages kept per friend, and for how long. */
export const MESSAGE_KEEP = 50;
export const MESSAGE_SECONDS = 7 * 86400;
/** A message's text, in characters. */
export const MESSAGE_MAX = 500;
/** An invite waits this long for a launcher to come online. */
export const INVITE_SECONDS = 600;
/** Status frames a launcher may send a minute (game start and stop are a handful). */
export const STATUS_PER_MINUTE = 20;
/** Emotes a launcher may send a minute; more are dropped without a word. */
export const EMOTES_PER_MINUTE = 20;
/** A socket's session is checked against D1 again after this long (seconds). */
export const SESSION_RECHECK = 600;

// --- Validation -----------------------------------------------------------------------------

const VERSION_RE = /^[A-Za-z0-9._+-]{1,32}$/;
const LOADER_RE = /^[a-z-]{1,20}$/;
/** A host name or address with an optional port: what a player types into Join. */
const SERVER_RE =
  /^(?=.{1,253}(:\d{1,5})?$)[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*(:\d{1,5})?$|^\[[0-9a-fA-F:]{2,39}\](:\d{1,5})?$/;

export function validServer(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const t = s.trim();
  if (!SERVER_RE.test(t)) return null;
  const port = /:(\d+)$/.exec(t)?.[1];
  if (port && (Number(port) < 1 || Number(port) > 65535)) return null;
  return t;
}

/** `swoop://join/<address>[?pack=modrinth:<id>]`, as the launcher makes them (links.rs). */
export function validJoinLink(s: unknown): string | null {
  if (typeof s !== "string" || s.length > 300) return null;
  const m = /^swoop:\/\/join\/([^?#/]+)\/?(\?pack=modrinth(?::|%3A)[A-Za-z0-9]{1,32})?$/.exec(
    s.trim(),
  );
  if (!m) return null;
  let address: string;
  try {
    address = decodeURIComponent(m[1] as string);
  } catch {
    return null;
  }
  return validServer(address) ? s.trim() : null;
}

/** A status frame from the launcher, checked; null when it isn't one. */
export function parseStatus(raw: unknown): Status | null {
  if (typeof raw !== "object" || raw === null) return null;
  const f = raw as Record<string, unknown>;
  if (f.type !== "status") return null;
  if (f.state === "online") return { state: "online" };
  if (f.state !== "in_game") return null;
  const out: Status = { state: "in_game" };
  if (typeof f.version === "string" && VERSION_RE.test(f.version)) out.version = f.version;
  if (typeof f.loader === "string" && LOADER_RE.test(f.loader)) out.loader = f.loader;
  const server = f.server === undefined || f.server === null ? null : validServer(f.server);
  if (server) out.server = server;
  return out;
}

const EMOTE_RE = /^[a-z0-9-]{1,32}$/;

/** The emote's id in a launcher's emote frame, checked; null when it isn't one. */
export function parseEmote(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) return null;
  const f = raw as Record<string, unknown>;
  return f.type === "emote" && typeof f.id === "string" && EMOTE_RE.test(f.id) ? f.id : null;
}

/** A message's text: trimmed, not empty, at most MESSAGE_MAX characters, no control or
 *  invisible characters but newlines. */
export function cleanText(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const t = visibleText(s, true);
  if (!t || [...t].length > MESSAGE_MAX) return null;
  return t;
}

// --- What friends see -----------------------------------------------------------------------

/** What friends see of a player: offline without a launcher or when appearing offline; the
 *  server only when the player shares it. */
export function visiblePresence(
  status: Status | null,
  settings: FriendSettings,
  since: number,
): Presence {
  if (!status || settings.appearOffline) return { state: "offline", since };
  if (status.state === "online") return { state: "online", since };
  const p: Presence = { state: "in_game", since };
  if (status.version) p.version = status.version;
  if (status.loader) p.loader = status.loader;
  if (status.server && settings.showServer) p.server = status.server;
  return p;
}

export function samePresence(a: Presence | undefined, b: Presence): boolean {
  return (
    !!a &&
    a.state === b.state &&
    a.version === b.version &&
    a.loader === b.loader &&
    a.server === b.server
  );
}

// --- History --------------------------------------------------------------------------------

/** Drops messages past seven days, and all but the newest MESSAGE_KEEP. */
export function pruneMessages(list: Message[], now: number): Message[] {
  return list.filter((m) => m.at > now - MESSAGE_SECONDS).slice(-MESSAGE_KEEP);
}

export function pruneInvites(list: Invite[], now: number): Invite[] {
  return list.filter((i) => i.at > now - INVITE_SECONDS);
}

/** A per-socket frame budget: `{ window, n }` in the socket's attachment. */
export function allowFrame(
  budget: { window: number; n: number },
  now: number,
  max = STATUS_PER_MINUTE,
): { ok: boolean; budget: { window: number; n: number } } {
  const window = Math.floor(now / 60) * 60;
  const n = budget.window === window ? budget.n + 1 : 1;
  return { ok: n <= max, budget: { window, n } };
}

// --- The object's behaviour -----------------------------------------------------------------

/** The object's storage (Durable Object storage, or a Map in tests). */
export interface Store {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  list<T>(prefix: string): Promise<Map<string, T>>;
}

/** The launchers connected to this object. */
export interface Sockets {
  /** Sends a frame to every connected launcher (but `except`); how many got it. */
  send(frame: ServerFrame, except?: unknown): number;
  count(except?: unknown): number;
}

/** Everything outside this object: D1 and the other players' objects. */
export interface Directory {
  friends(uuid: string): Promise<string[]>;
  settings(uuid: string): Promise<FriendSettings>;
  /** Tells `friend`'s object what `from` now looks like. */
  notify(friend: string, from: string, presence: Presence): Promise<void>;
  /** Tells `friend`'s object that `from` played an emote. */
  emote(friend: string, from: string, id: string): Promise<void>;
}

/** Frames the object sends a launcher. */
export type ServerFrame =
  | {
      type: "hello";
      presence: Record<string, Presence>;
      messages: Message[];
      invites: Invite[];
    }
  | { type: "presence"; uuid: string; presence: Presence }
  | { type: "message"; message: Message }
  | { type: "invite"; invite: Invite }
  | { type: "emote"; uuid: string; id: string }
  | { type: "friends" }
  | { type: "error"; error: string; message: string };

export class PresenceCore {
  constructor(
    private store: Store,
    private sockets: Sockets,
    private dir: Directory,
    private now: () => number = () => Math.floor(Date.now() / 1000),
  ) {}

  async me(): Promise<string | undefined> {
    return this.store.get<string>("me");
  }

  async setMe(uuid: string): Promise<void> {
    if ((await this.me()) !== uuid) await this.store.put("me", uuid);
  }

  /** A launcher connected: catch it up, and tell friends we're online if we weren't. */
  async connected(): Promise<void> {
    const t = this.now();
    const friends = new Set(await this.dir.friends((await this.me()) as string));
    const stored = await this.store.list<Presence>("presence:");
    const presence: Record<string, Presence> = {};
    for (const [key, p] of stored) {
      const uuid = key.slice("presence:".length);
      if (friends.has(uuid)) presence[uuid] = p;
      else await this.store.delete(key);
    }
    const messages: Message[] = [];
    for (const [key, list] of await this.store.list<Message[]>("msg:")) {
      const kept = pruneMessages(list, t);
      const waiting = kept.filter((m) => !m.delivered);
      messages.push(...waiting);
      if (waiting.length || kept.length !== list.length) {
        await this.store.put(
          key,
          kept.map((m) => ({ ...m, delivered: true })),
        );
      }
    }
    const invites = pruneInvites((await this.store.get<Invite[]>("invites")) ?? [], t);
    await this.store.delete("invites");
    messages.sort((a, b) => a.at - b.at);
    this.sockets.send({ type: "hello", presence, messages, invites });
    if (!(await this.store.get<Status>("status"))) {
      await this.setStatus({ state: "online" });
    }
  }

  /** After the object wakes: a status left behind by a launcher that's gone without a close
   *  (the object was evicted) is cleared, so friends don't see us online forever. */
  async reconcile(): Promise<void> {
    if (this.sockets.count() === 0 && (await this.store.get<Status>("status"))) {
      await this.disconnected(null);
    }
  }

  /** The launcher reported a new status. */
  async setStatus(status: Status): Promise<void> {
    const before = await this.store.get<Status>("status");
    await this.store.put("status", status);
    if (!before || JSON.stringify(before) !== JSON.stringify(status)) {
      await this.store.put("since", this.now());
    }
    await this.broadcast();
  }

  /** A launcher went away; with none left, we're offline. */
  async disconnected(socket: unknown): Promise<void> {
    if (this.sockets.count(socket) > 0) return;
    // The account was deleted (its object is empty): nothing to record or tell anyone.
    if (!(await this.me())) return;
    await this.store.delete("status");
    await this.store.put("since", this.now());
    await this.broadcast();
  }

  /** What friends should see of us now. */
  async presence(): Promise<Presence> {
    const me = (await this.me()) as string;
    const status = (await this.store.get<Status>("status")) ?? null;
    const since = (await this.store.get<number>("since")) ?? this.now();
    return visiblePresence(status, await this.dir.settings(me), since);
  }

  /** Tells every friend's object what we look like (after a change, a new friend, or a
   *  settings change). Skips friends who already have it. */
  async broadcast(force = false): Promise<void> {
    const me = await this.me();
    if (!me) return;
    const p = await this.presence();
    const sent = (await this.store.get<Record<string, Presence>>("sent")) ?? {};
    const friends = await this.dir.friends(me);
    const next: Record<string, Presence> = {};
    await Promise.all(
      friends.map(async (f) => {
        next[f] = p;
        if (!force && samePresence(sent[f], p)) return;
        try {
          await this.dir.notify(f, me, p);
        } catch {
          // Their object is unreachable for now; the next change tries again.
          delete next[f];
        }
      }),
    );
    await this.store.put("sent", next);
  }

  /** A friend's object says what they look like now. */
  async friendPresence(from: string, presence: Presence): Promise<void> {
    await this.store.put(`presence:${from}`, presence);
    this.sockets.send({ type: "presence", uuid: from, presence });
  }

  /** Our player played an emote: friends who are in a game see it. Nothing is kept, and
   *  friends don't hear from someone who appears offline. */
  async emote(id: string): Promise<void> {
    const me = await this.me();
    if (!me || (await this.presence()).state !== "in_game") return;
    const seen = await this.friendsPresence();
    const friends = await this.dir.friends(me);
    await Promise.allSettled(
      friends.filter((f) => seen[f]?.state === "in_game").map((f) => this.dir.emote(f, me, id)),
    );
  }

  /** A friend played an emote. */
  friendEmote(from: string, id: string): void {
    this.sockets.send({ type: "emote", uuid: from, id });
  }

  /** Friends' presence as this object knows it, for the list route. */
  async friendsPresence(): Promise<Record<string, Presence>> {
    const out: Record<string, Presence> = {};
    for (const [key, p] of await this.store.list<Presence>("presence:")) {
      out[key.slice("presence:".length)] = p;
    }
    return out;
  }

  /** A message to us from a friend: pushed to our launchers, or kept until one connects. */
  async deliver(message: Message): Promise<void> {
    const delivered = this.sockets.send({ type: "message", message }) > 0;
    await this.append(message.from, { ...message, delivered });
  }

  /** Our own copy of a message we sent (and our other launchers see it too). */
  async sent(message: Message): Promise<void> {
    const mine = { ...message, delivered: true };
    this.sockets.send({ type: "message", message: mine });
    await this.append(message.to, mine);
  }

  private async append(peer: string, message: Message): Promise<void> {
    const key = `msg:${peer}`;
    const list = (await this.store.get<Message[]>(key)) ?? [];
    list.push(message);
    await this.store.put(key, pruneMessages(list, this.now()));
  }

  /** The conversation with `peer`, oldest first; marks it delivered. */
  async history(peer: string): Promise<Message[]> {
    const key = `msg:${peer}`;
    const list = pruneMessages((await this.store.get<Message[]>(key)) ?? [], this.now());
    const out = list.map((m) => ({ ...m, delivered: true }));
    if (list.length) await this.store.put(key, out);
    else await this.store.delete(key);
    return out;
  }

  /** A party invite: pushed, or kept ten minutes. */
  async invite(invite: Invite): Promise<void> {
    if (this.sockets.send({ type: "invite", invite }) > 0) return;
    const list = pruneInvites((await this.store.get<Invite[]>("invites")) ?? [], this.now());
    list.push(invite);
    await this.store.put("invites", list.slice(-20));
  }

  /** Someone is no longer a friend: forget what they showed us and anything of theirs
   *  still waiting. `wipe` (a block) also drops the conversation. */
  async forget(peer: string, wipe: boolean): Promise<void> {
    await this.store.delete(`presence:${peer}`);
    const invites = (await this.store.get<Invite[]>("invites")) ?? [];
    const kept = invites.filter((i) => i.from !== peer);
    if (kept.length !== invites.length) await this.store.put("invites", kept);
    const key = `msg:${peer}`;
    if (wipe) await this.store.delete(key);
    else {
      const list = (await this.store.get<Message[]>(key)) ?? [];
      const seen = list.filter((m) => m.delivered);
      if (seen.length !== list.length) await this.store.put(key, seen);
    }
    const sent = (await this.store.get<Record<string, Presence>>("sent")) ?? {};
    if (peer in sent) {
      delete sent[peer];
      await this.store.put("sent", sent);
    }
    this.sockets.send({ type: "friends" });
  }

  /** Everyone there's a conversation with, friends or not. */
  async peers(): Promise<string[]> {
    const lists = await this.store.list<Message[]>("msg:");
    return [...lists.keys()].map((key) => key.slice("msg:".length));
  }

  /** The friends list changed (a request, an accept): launchers refresh it, and new friends
   *  hear what we look like. */
  async friendsChanged(): Promise<void> {
    this.sockets.send({ type: "friends" });
    await this.broadcast();
  }

  /** Drops messages past seven days and expired invites; true while anything is left that
   *  will need pruning later. */
  async prune(): Promise<boolean> {
    const t = this.now();
    let left = false;
    for (const [key, list] of await this.store.list<Message[]>("msg:")) {
      const kept = pruneMessages(list, t);
      if (kept.length === 0) await this.store.delete(key);
      else {
        left = true;
        if (kept.length !== list.length) await this.store.put(key, kept);
      }
    }
    const invites = pruneInvites((await this.store.get<Invite[]>("invites")) ?? [], t);
    if (invites.length) {
      left = true;
      await this.store.put("invites", invites);
    } else await this.store.delete("invites");
    return left;
  }
}
