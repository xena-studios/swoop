// PlayerPresence: one Durable Object per player (named by their UUID), holding the player's
// launcher connections with WebSocket Hibernation, so an idle connection costs nothing. The
// behaviour is PresenceCore (./logic.ts); this file wires it to the runtime: storage, the
// sockets, D1 and the friends' own objects.
//
// The Worker authenticates `GET /v1/presence/connect` with the session token and forwards
// the upgrade here with the player's UUID and session id (never the token). Everything else
// arrives as RPC from the Worker's routes or from friends' objects.

import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.ts";
import {
  allowFrame,
  DEFAULT_SETTINGS,
  type Directory,
  EMOTES_PER_MINUTE,
  type FriendSettings,
  type Invite,
  type Message,
  type Presence,
  PresenceCore,
  parseEmote,
  parseStatus,
  SESSION_RECHECK,
  type ServerFrame,
  type Sockets,
  type Store,
} from "./logic.ts";

/** What each socket carries through hibernation. */
interface Attachment {
  uuid: string;
  session: string;
  /** When the session was last found valid in D1 (unix seconds). */
  checked: number;
  budget: { window: number; n: number };
  /** Emotes have their own budget, so they never hold up a status. */
  emotes?: { window: number; n: number };
}

/** Close codes the launcher acts on: 4001 means signed out (don't reconnect). */
export const CLOSE_SIGNED_OUT = 4001;
export const CLOSE_REPLACED = 4002;

const now = () => Math.floor(Date.now() / 1000);

/** Storage key (outside PresenceCore's) for when the next prune is due, in ms. */
const PRUNE_AT = "alarm:pruneAt";
const PRUNE_EVERY_MS = 6 * 3600 * 1000;

export async function friendsOf(db: D1Database, uuid: string): Promise<string[]> {
  const rows = await db
    .prepare(
      `SELECT CASE WHEN a_uuid = ?1 THEN b_uuid ELSE a_uuid END AS other FROM friendships
       WHERE (a_uuid = ?1 OR b_uuid = ?1) AND state = 'accepted'`,
    )
    .bind(uuid)
    .all<{ other: string }>();
  return rows.results.map((r) => r.other);
}

export async function settingsOf(db: D1Database, uuid: string): Promise<FriendSettings> {
  const row = await db
    .prepare(
      "SELECT allow_requests, show_server, appear_offline FROM friend_settings WHERE uuid = ?",
    )
    .bind(uuid)
    .first<{ allow_requests: string; show_server: number; appear_offline: number }>();
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    allowRequests: row.allow_requests as FriendSettings["allowRequests"],
    showServer: row.show_server === 1,
    appearOffline: row.appear_offline === 1,
  };
}

/** The object for a player. */
export function presenceOf(env: Env, uuid: string): DurableObjectStub<PlayerPresence> {
  return env.PRESENCE.get(env.PRESENCE.idFromName(uuid));
}

export class PlayerPresence extends DurableObject<Env> {
  private core: PresenceCore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // "ping" → "pong" without waking the object: the launcher's keep-alive.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    const storage = ctx.storage;
    const store: Store = {
      get: (k) => storage.get(k),
      put: (k, v) => storage.put(k, v),
      delete: async (k) => {
        await storage.delete(k);
      },
      list: (prefix) => storage.list({ prefix }),
    };
    const sockets: Sockets = {
      send: (frame: ServerFrame, except?: unknown) => {
        const text = JSON.stringify(frame);
        let n = 0;
        for (const ws of this.open(except)) {
          try {
            ws.send(text);
            n++;
          } catch {
            // Closing as we speak; its close handler runs next.
          }
        }
        return n;
      },
      count: (except?: unknown) => this.open(except).length,
    };
    const dir: Directory = {
      friends: (uuid) => friendsOf(env.DB, uuid),
      settings: (uuid) => settingsOf(env.DB, uuid),
      notify: async (friend, from, presence) => {
        await presenceOf(env, friend).friendPresence(from, presence);
      },
      emote: async (friend, from, id) => {
        await presenceOf(env, friend).friendEmote(from, id);
      },
    };
    this.core = new PresenceCore(store, sockets, dir);
  }

  private open(except?: unknown): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === 1);
  }

  /** The upgrade, forwarded by the Worker after it checked the session. */
  override async fetch(request: Request): Promise<Response> {
    const uuid = request.headers.get("x-swoop-uuid") ?? "";
    const session = request.headers.get("x-swoop-session") ?? "";
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket" || !uuid || !session) {
      return new Response("expected a WebSocket", { status: 426 });
    }
    await this.core.setMe(uuid);
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    // Tagged by session, so signing out closes exactly that session's sockets.
    this.ctx.acceptWebSocket(server, [session]);
    server.serializeAttachment({
      uuid,
      session,
      checked: now(),
      budget: { window: 0, n: 0 },
    } satisfies Attachment);
    await this.core.connected();
    await this.schedulePrune();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    // Sent just before the account was deleted.
    if (ws.readyState !== 1) return;
    const att = ws.deserializeAttachment() as Attachment;
    const t = now();
    if (t - att.checked > SESSION_RECHECK) {
      const alive = await this.env.DB.prepare(
        "SELECT 1 AS ok FROM sessions WHERE id = ? AND expires_at > ?",
      )
        .bind(att.session, t)
        .first();
      if (!alive) {
        ws.close(CLOSE_SIGNED_OUT, "signed out");
        await this.core.disconnected(ws);
        return;
      }
      att.checked = t;
    }
    let frame: unknown;
    try {
      frame = JSON.parse(typeof data === "string" ? data : new TextDecoder().decode(data));
    } catch {
      frame = null;
    }
    const emote = parseEmote(frame);
    if (emote) {
      const allowed = allowFrame(att.emotes ?? { window: 0, n: 0 }, t, EMOTES_PER_MINUTE);
      att.emotes = allowed.budget;
      ws.serializeAttachment(att);
      if (allowed.ok) await this.core.emote(emote);
      return;
    }
    const allowed = allowFrame(att.budget, t);
    att.budget = allowed.budget;
    ws.serializeAttachment(att);
    if (!allowed.ok) {
      ws.send(
        JSON.stringify({
          type: "error",
          error: "rate_limited",
          message: "Too many updates. Wait a little.",
        } satisfies ServerFrame),
      );
      return;
    }
    const status = parseStatus(frame);
    if (status) await this.core.setStatus(status);
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, "bye");
    } catch {
      // Already closed.
    }
    await this.core.disconnected(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.core.disconnected(ws);
  }

  /** One alarm does two jobs: while sockets are open, it checks their sessions every
   *  SESSION_RECHECK (keep-alive pings are answered without waking the object, so a quiet
   *  launcher would otherwise never be rechecked); and when a prune is due, it prunes old
   *  messages and invites. */
  override async alarm(): Promise<void> {
    await this.recheckSessions();
    const pruneAt = await this.ctx.storage.get<number>(PRUNE_AT);
    if (pruneAt !== undefined && pruneAt <= Date.now()) {
      await this.ctx.storage.delete(PRUNE_AT);
      await this.core.reconcile();
      if (await this.core.prune()) await this.schedulePrune(true);
    }
    await this.arm(true);
  }

  /** Closes sockets whose session has ended (signed out elsewhere, or expired). */
  private async recheckSessions(): Promise<void> {
    const sockets = this.open();
    if (!sockets.length) return;
    const t = now();
    const ids = [
      ...new Set(sockets.map((ws) => (ws.deserializeAttachment() as Attachment).session)),
    ];
    const alive = await this.env.DB.prepare(
      `SELECT id FROM sessions WHERE id IN (${ids.map(() => "?").join(", ")}) AND expires_at > ?`,
    )
      .bind(...ids, t)
      .all<{ id: string }>();
    const live = new Set(alive.results.map((r) => r.id));
    let closed = 0;
    for (const ws of sockets) {
      const att = ws.deserializeAttachment() as Attachment;
      if (live.has(att.session)) {
        att.checked = t;
        ws.serializeAttachment(att);
        continue;
      }
      try {
        ws.close(CLOSE_SIGNED_OUT, "signed out");
      } catch {
        // Already closing.
      }
      closed++;
    }
    if (closed) await this.core.disconnected(null);
  }

  /** Wants a prune within 6 hours (`force`: 6 hours from now, even if one is due sooner). */
  private async schedulePrune(force = false): Promise<void> {
    const at = await this.ctx.storage.get<number>(PRUNE_AT);
    if (force || at === undefined)
      await this.ctx.storage.put(PRUNE_AT, Date.now() + PRUNE_EVERY_MS);
    await this.arm();
  }

  /** Sets the alarm for whichever comes first: the next session check (while sockets are
   *  open) or the next prune. `replace`: from inside alarm(), where the old one has fired. */
  private async arm(replace = false): Promise<void> {
    const pruneAt = await this.ctx.storage.get<number>(PRUNE_AT);
    const recheckAt = this.open().length ? Date.now() + SESSION_RECHECK * 1000 : undefined;
    const next = Math.min(
      pruneAt ?? Number.POSITIVE_INFINITY,
      recheckAt ?? Number.POSITIVE_INFINITY,
    );
    if (!Number.isFinite(next)) {
      if (replace) await this.ctx.storage.deleteAlarm();
      return;
    }
    const current = replace ? null : await this.ctx.storage.getAlarm();
    if (current === null || next < current) await this.ctx.storage.setAlarm(next);
  }

  // --- RPC: from the Worker's routes and from friends' objects ----------------------------

  async friendPresence(from: string, presence: Presence): Promise<void> {
    await this.core.friendPresence(from, presence);
  }

  async friendEmote(from: string, id: string): Promise<void> {
    this.core.friendEmote(from, id);
  }

  async friendsPresence(uuid: string): Promise<Record<string, Presence>> {
    await this.core.setMe(uuid);
    await this.core.reconcile();
    return this.core.friendsPresence();
  }

  /** This player's own presence, as friends see it. */
  async presence(uuid: string): Promise<Presence> {
    await this.core.setMe(uuid);
    await this.core.reconcile();
    return this.core.presence();
  }

  async deliver(message: Message): Promise<void> {
    await this.core.deliver(message);
    await this.schedulePrune();
  }

  async sent(message: Message): Promise<void> {
    await this.core.setMe(message.from);
    await this.core.sent(message);
    await this.schedulePrune();
  }

  async history(uuid: string, peer: string): Promise<Message[]> {
    await this.core.setMe(uuid);
    return this.core.history(peer);
  }

  async invite(invite: Invite): Promise<void> {
    await this.core.invite(invite);
    await this.schedulePrune();
  }

  async forget(uuid: string, peer: string, wipe: boolean): Promise<void> {
    await this.core.setMe(uuid);
    await this.core.forget(peer, wipe);
  }

  async peers(): Promise<string[]> {
    return this.core.peers();
  }

  /** The account is being deleted: signs its launchers out and empties this object. */
  async erase(): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(CLOSE_SIGNED_OUT, "signed out");
      } catch {
        // Already closing.
      }
    }
    await this.ctx.storage.deleteAll();
  }

  async friendsChanged(uuid: string): Promise<void> {
    await this.core.setMe(uuid);
    await this.core.reconcile();
    await this.core.friendsChanged();
  }

  /** Privacy settings changed: friends see the new version of us. */
  async settingsChanged(uuid: string): Promise<void> {
    await this.core.setMe(uuid);
    await this.core.broadcast(true);
  }

  /** Signing out: closes that session's sockets (or every socket, for sign out everywhere). */
  async closeSessions(session: string | null): Promise<number> {
    const sockets = session ? this.ctx.getWebSockets(session) : this.ctx.getWebSockets();
    for (const ws of sockets) {
      try {
        ws.close(CLOSE_SIGNED_OUT, "signed out");
      } catch {
        // Already closing.
      }
    }
    // Closed sockets aren't open any more: with none left, friends see us offline.
    if (sockets.length) await this.core.disconnected(null);
    return sockets.length;
  }
}
