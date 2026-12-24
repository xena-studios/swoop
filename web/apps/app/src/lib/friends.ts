// Friends: the list with presence, requests, messages, party invites and privacy. The
// commands are in crates/swoop-desktop/src/friends.rs (tokens never reach the web view);
// the API is web/apps/api (docs/swoop-api.md, "Friends"). Live news (presence, messages,
// invites) arrives as the desktop's `friends` event and lands in the query cache and the
// small store below. In a plain browser everything runs on lib/fake/friends.ts.

import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { type CloudError, isCloudError } from "./cloud";
import { friendsFake } from "./fake/lazy";
import { loaderLabel } from "./format";
import { inDesktop } from "./swoop";

export type PresenceState = "offline" | "online" | "in_game";

export interface Presence {
  state: PresenceState;
  version?: string;
  loader?: string;
  /** In game on a server, when they share it. */
  server?: string;
  /** Unix seconds this state began (0: never seen). */
  since: number;
}

export interface Friend {
  uuid: string;
  name: string;
  /** Friends since (unix seconds). */
  since: number;
  presence: Presence;
  /** The browser stand-in only: a skin to draw the head from (the app uses the UUID). */
  skin?: string;
}

export interface Person {
  uuid: string;
  name: string;
  since: number;
  skin?: string;
}

export interface FriendList {
  friends: Friend[];
  incoming: Person[];
  outgoing: Person[];
  blocked: Person[];
  /** What friends see of you. */
  me: Presence | null;
}

export type AllowRequests = "everyone" | "friends_of_friends" | "none";

export interface FriendSettings {
  allowRequests: AllowRequests;
  showServer: boolean;
  appearOffline: boolean;
}

export interface ChatMessage {
  id: string;
  from: string;
  to: string;
  text: string;
  at: number;
  delivered: boolean;
}

export interface PartyInvite {
  id: string;
  from: string;
  fromName: string;
  server?: string;
  /** An `swoop://join/…` link. */
  link?: string;
  at: number;
}

/** Who friends are for. */
export type FriendsMe =
  | { state: "signed_in"; uuid: string; name: string }
  /** A Microsoft account that hasn't signed in to Swoop yet. */
  | { state: "signed_out"; uuid: string; name: string }
  | { state: "offline" };

export type Connection = "connecting" | "connected" | "offline" | "signed_out" | "closed";

/** What the launcher reports about you. */
export type SelfStatus =
  | { state: "online" }
  | { state: "in_game"; version: string; loader: string; server?: string };

export type FriendAction = "accept" | "decline" | "cancel" | "remove" | "block" | "unblock";

/** The `friends` event (swoop_core::presence::PresenceEvent). */
export type FriendsEvent =
  | { kind: "connection"; state: Connection; retryIn?: number }
  | {
      kind: "hello";
      presence: Record<string, Presence>;
      messages: ChatMessage[];
      invites: PartyInvite[];
    }
  | { kind: "presence"; uuid: string; presence: Presence }
  | { kind: "message"; message: ChatMessage }
  | { kind: "invite"; invite: PartyInvite }
  | { kind: "friends_changed" }
  | { kind: "error"; code: string; message: string };

export interface FriendsCommands {
  friends_me: [Record<string, never>, FriendsMe];
  friends_list: [{ uuid: string }, FriendList];
  friends_add: [{ uuid: string; name: string }, { uuid: string; name: string; state: string }];
  friends_act: [{ uuid: string; friend: string; action: FriendAction }, null];
  friends_settings: [{ uuid: string }, FriendSettings];
  friends_set_settings: [{ uuid: string; settings: FriendSettings }, FriendSettings];
  friends_messages: [{ uuid: string; friend: string }, ChatMessage[]];
  friends_send: [{ uuid: string; friend: string; text: string }, ChatMessage];
  friends_invite: [{ uuid: string; friend: string }, PartyInvite];
  presence_state: [
    Record<string, never>,
    { uuid: string | null; connection: Connection; status: SelfStatus },
  ];
  presence_connect: [{ uuid: string }, null];
  presence_disconnect: [Record<string, never>, null];
  /** "Show me as a Swoop user": the badge other players' games show by your name. */
  swoop_badge: [{ uuid: string }, boolean];
  set_swoop_badge: [{ uuid: string; show: boolean }, boolean];
}

type Cmd = keyof FriendsCommands;

async function call<C extends Cmd>(
  command: C,
  args: FriendsCommands[C][0],
): Promise<FriendsCommands[C][1]> {
  try {
    if (!inDesktop) return (await friendsFake.call(command, args)) as FriendsCommands[C][1];
    return await invoke<FriendsCommands[C][1]>(command, args);
  } catch (e) {
    if (isCloudError(e)) throw e;
    throw { code: "error", message: e instanceof Error ? e.message : String(e) } as CloudError;
  }
}

/** Typed calls; each rejects with a `CloudError`. */
export const friends = {
  me: () => call("friends_me", {}),
  list: (uuid: string) => call("friends_list", { uuid }),
  add: (uuid: string, name: string) => call("friends_add", { uuid, name }),
  act: (uuid: string, friend: string, action: FriendAction) =>
    call("friends_act", { uuid, friend, action }),
  settings: (uuid: string) => call("friends_settings", { uuid }),
  setSettings: (uuid: string, settings: FriendSettings) =>
    call("friends_set_settings", { uuid, settings }),
  messages: (uuid: string, friend: string) => call("friends_messages", { uuid, friend }),
  send: (uuid: string, friend: string, text: string) =>
    call("friends_send", { uuid, friend, text }),
  invite: (uuid: string, friend: string) => call("friends_invite", { uuid, friend }),
  presence: () => call("presence_state", {}),
  connect: (uuid: string) => call("presence_connect", { uuid }),
  disconnect: () => call("presence_disconnect", {}),
  badge: (uuid: string) => call("swoop_badge", { uuid }),
  setBadge: (uuid: string, show: boolean) => call("set_swoop_badge", { uuid, show }),
};

export const friendsQueries = {
  me: () => queryOptions({ queryKey: ["friends", "me"], queryFn: friends.me }),
  list: (uuid: string) =>
    queryOptions({ queryKey: ["friends", uuid, "list"], queryFn: () => friends.list(uuid) }),
  settings: (uuid: string) =>
    queryOptions({
      queryKey: ["friends", uuid, "settings"],
      queryFn: () => friends.settings(uuid),
    }),
  badge: (uuid: string) =>
    queryOptions({ queryKey: ["friends", uuid, "badge"], queryFn: () => friends.badge(uuid) }),
  messages: (uuid: string, friend: string) =>
    queryOptions({
      queryKey: ["friends", uuid, "messages", friend],
      queryFn: () => friends.messages(uuid, friend),
    }),
};

// --- Words ------------------------------------------------------------------------------------

/** "Playing 1.8.9 · pvp.example.net", "Playing 1.21.4 · Fabric", "Online", "Offline". */
export function statusLine(p: Presence | null | undefined): string {
  if (!p || p.state === "offline") return "Offline";
  if (p.state === "online") return "Online";
  const version = p.version ? `Playing ${p.version}` : "Playing";
  if (p.server) return `${version} · ${p.server}`;
  if (p.loader && p.loader !== "vanilla") {
    const label = (loaderLabel as Record<string, string>)[p.loader] ?? p.loader;
    return `${version} · ${label}`;
  }
  return version;
}

/** What you look like to friends, for the panel's header. */
export function selfLine(status: SelfStatus | undefined, settings?: FriendSettings): string {
  if (settings?.appearOffline) return "You appear offline";
  if (!status || status.state === "online") return "You're online";
  const server = status.server && settings?.showServer !== false ? ` · ${status.server}` : "";
  return `You're playing ${status.version}${server}`;
}

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

/** In game first, then online, then offline; by name within each. */
export function groupFriends(list: Friend[]): Record<PresenceState, Friend[]> {
  const out: Record<PresenceState, Friend[]> = { in_game: [], online: [], offline: [] };
  for (const f of list) out[f.presence.state].push(f);
  for (const k of Object.keys(out) as PresenceState[]) out[k].sort(byName);
  return out;
}

/** `swoop://join/<address>[?pack=modrinth:<id>]` → its address and pack (links.rs `parse`). */
export function parseJoinLink(link: string): { address: string; pack: string | null } | null {
  const m = /^swoop:\/\/join\/([^?#/]+)\/?(?:\?pack=(modrinth(?::|%3A)[A-Za-z0-9]{1,32}))?$/.exec(
    link.trim(),
  );
  if (!m) return null;
  try {
    const address = decodeURIComponent(m[1] as string);
    if (!/^[A-Za-z0-9.\-:[\]]{1,260}$/.test(address)) return null;
    return { address, pack: m[2] ? decodeURIComponent(m[2]) : null };
  } catch {
    return null;
  }
}

/** Where an invite takes you: its link's address (and pack), or its server. */
export function inviteTarget(i: PartyInvite): { address: string; pack: string | null } | null {
  if (i.link) {
    const parsed = parseJoinLink(i.link);
    if (parsed) return parsed;
  }
  return i.server ? { address: i.server, pack: null } : null;
}

/** "now", "5 min", "2 h", "3 d": how long ago, short. */
export function ago(at: number, now = Date.now() / 1000): string {
  const s = Math.max(0, now - at);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}

// --- Live state: the connection, unread messages, invites, the panel ------------------------

export interface FriendsLive {
  connection: Connection;
  self: SelfStatus;
  /** Unread messages per friend. */
  unread: Record<string, number>;
  invites: PartyInvite[];
  /** The panel, and the friend whose chat is open in it. */
  open: boolean;
  chat: string | null;
}

/** `?friends` opens the panel at start (screenshots, checks); `?friends=<name>` a chat. */
const startParam =
  typeof location !== "undefined" ? new URLSearchParams(location.search).get("friends") : null;

let live: FriendsLive = {
  connection: "closed",
  self: { state: "online" },
  unread: {},
  invites: [],
  open: startParam !== null,
  chat: null,
};
const listeners = new Set<() => void>();
export function setLive(change: (prev: FriendsLive) => FriendsLive) {
  live = change(live);
  for (const l of listeners) l();
}
export function getLive(): FriendsLive {
  return live;
}
/** The chat `?friends=<name>` asked for, once the list knows who that is. */
export const startChat = startParam && startParam !== "" ? startParam : null;

export function useFriendsLive(): FriendsLive {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => live,
  );
}

export const friendsPanel = {
  open: (chat: string | null = null) =>
    setLive((s) => ({
      ...s,
      open: true,
      chat,
      unread: chat ? { ...s.unread, [chat]: 0 } : s.unread,
    })),
  close: () => setLive((s) => ({ ...s, open: false })),
  toggle: () => setLive((s) => ({ ...s, open: !s.open })),
  chat: (friend: string | null) =>
    setLive((s) => ({
      ...s,
      chat: friend,
      unread: friend ? { ...s.unread, [friend]: 0 } : s.unread,
    })),
  dismissInvite: (id: string) =>
    setLive((s) => ({ ...s, invites: s.invites.filter((i) => i.id !== id) })),
};

/** Applies one event to the cache and the store. Exported for tests. */
export function applyEvent(
  event: FriendsEvent,
  me: string,
  cache: {
    get: <T>(key: unknown[]) => T | undefined;
    set: <T>(key: unknown[], update: (prev: T | undefined) => T | undefined) => void;
    invalidate: (key: unknown[]) => void;
  },
): void {
  const listKey = ["friends", me, "list"];
  const setPresence = (uuid: string, presence: Presence) =>
    cache.set<FriendList>(listKey, (prev) =>
      prev
        ? {
            ...prev,
            friends: prev.friends.map((f) => (f.uuid === uuid ? { ...f, presence } : f)),
          }
        : prev,
    );
  const addMessage = (m: ChatMessage) => {
    const peer = m.from === me ? m.to : m.from;
    cache.set<ChatMessage[]>(["friends", me, "messages", peer], (prev) =>
      prev && !prev.some((x) => x.id === m.id) ? [...prev, m] : prev,
    );
    if (m.from !== me) {
      setLive((s) =>
        s.open && s.chat === peer
          ? s
          : { ...s, unread: { ...s.unread, [peer]: (s.unread[peer] ?? 0) + 1 } },
      );
    }
  };
  switch (event.kind) {
    case "connection":
      setLive((s) => ({ ...s, connection: event.state }));
      return;
    case "hello":
      for (const [uuid, p] of Object.entries(event.presence)) setPresence(uuid, p);
      for (const m of event.messages) addMessage(m);
      if (event.invites.length) {
        setLive((s) => ({ ...s, invites: [...s.invites, ...event.invites].slice(-10) }));
      }
      return;
    case "presence": {
      const known = cache.get<FriendList>(listKey)?.friends.some((f) => f.uuid === event.uuid);
      if (known) setPresence(event.uuid, event.presence);
      else cache.invalidate(listKey);
      return;
    }
    case "message":
      addMessage(event.message);
      return;
    case "invite":
      setLive((s) => ({
        ...s,
        invites: [...s.invites.filter((i) => i.from !== event.invite.from), event.invite],
      }));
      return;
    case "friends_changed":
      cache.invalidate(listKey);
      return;
    case "error":
      return;
  }
}

/** Keeps the presence connection up for the signed-in account and feeds its events into the
 *  cache. Mounted once (the friends panel). `onEvent` sees each event too, with a way to name
 *  a friend (for toasts). */
export function useFriendsConnection(
  onEvent?: (e: FriendsEvent, nameOf: (uuid: string) => string | undefined) => void,
): FriendsMe | undefined {
  const client = useQueryClient();
  const me = useQuery(friendsQueries.me());
  const eventRef = useRef(onEvent);
  eventRef.current = onEvent;
  const uuid = me.data?.state === "signed_in" ? me.data.uuid : null;

  useEffect(() => {
    if (!uuid) return;
    let stopped = false;
    const stops: (() => void)[] = [];
    const cache = {
      get: <T>(key: unknown[]) => client.getQueryData<T>(key),
      set: <T>(key: unknown[], update: (prev: T | undefined) => T | undefined) =>
        client.setQueryData<T>(key, update),
      invalidate: (key: unknown[]) => void client.invalidateQueries({ queryKey: key }),
    };
    const nameOf = (friend: string) =>
      client
        .getQueryData<FriendList>(["friends", uuid, "list"])
        ?.friends.find((f) => f.uuid === friend)?.name;
    const handle = (e: FriendsEvent) => {
      applyEvent(e, uuid, cache);
      eventRef.current?.(e, nameOf);
      if (e.kind === "connection" && e.state === "signed_out") {
        void client.invalidateQueries({ queryKey: ["friends", "me"] });
        void client.invalidateQueries({ queryKey: ["cloud", "sessions"] });
      }
    };
    const onSelf = (s: SelfStatus) => setLive((prev) => ({ ...prev, self: s }));
    const subscribe = inDesktop
      ? Promise.all([
          listen<FriendsEvent>("friends", (e) => handle(e.payload)),
          listen<SelfStatus>("friends-self", (e) => onSelf(e.payload)),
        ])
      : Promise.all([friendsFake.on(handle), friendsFake.onSelf(onSelf)]);
    void subscribe.then((u) => {
      if (stopped) for (const f of u) f();
      else stops.push(...u);
    });
    void friends
      .presence()
      .then((p) => setLive((s) => ({ ...s, self: p.status, connection: p.connection })))
      .catch(() => {});
    void friends.connect(uuid).catch(() => setLive((s) => ({ ...s, connection: "offline" })));
    return () => {
      stopped = true;
      for (const f of stops) f();
    };
  }, [uuid, client]);

  return me.data;
}
