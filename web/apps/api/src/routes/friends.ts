// Friends (docs/swoop-api.md, "Friends"). D1 holds who is friends with whom (one row per
// pair, in UUID order) and each player's privacy settings; presence, messages and party
// invites go through the players' PlayerPresence objects (src/presence/).
//
//   GET    /v1/friends                     the list: friends with presence, requests, blocked
//   POST   /v1/friends/requests {name}     ask someone by Minecraft name (or {uuid})
//   POST   /v1/friends/:uuid/accept        accept their request
//   POST   /v1/friends/:uuid/decline       decline it (they aren't told)
//   POST   /v1/friends/:uuid/cancel        withdraw your own request
//   DELETE /v1/friends/:uuid               stop being friends
//   POST   /v1/friends/:uuid/block         block (ends any friendship or request)
//   POST   /v1/friends/:uuid/unblock
//   GET    /v1/friends/:uuid/messages      the last 50 messages, 7 days at most
//   POST   /v1/friends/:uuid/messages {text}
//   POST   /v1/friends/:uuid/invite {server?, link?}
//   GET    /v1/friends/settings, POST /v1/friends/settings {allowRequests?, showServer?, appearOffline?}

import { type Context, Hono } from "hono";
import { me, requireAuth } from "../auth.ts";
import type { AppEnv, Env, Principal } from "../env.ts";
import {
  cleanText,
  type FriendSettings,
  type Invite,
  type Message,
  type Presence,
  validJoinLink,
  validServer,
} from "../presence/logic.ts";
import { presenceOf, settingsOf } from "../presence/object.ts";
import { ApiError, isConstraintError, LIMITS, newId, now, rateLimit, readBody } from "../util.ts";

/** PlayerDB: Mojang refuses its own name lookup to Cloudflare Workers. */
export const PROFILE_URL = "https://playerdb.co/api/player/minecraft/";
/** Friends and your own outstanding requests, together. */
export const MAX_FRIENDS = 300;

const UUID_RE = /^[0-9a-f]{32}$/;
const NAME_RE = /^[A-Za-z0-9_]{1,16}$/;

type State = "pending" | "accepted" | "blocked";
interface Row {
  a_uuid: string;
  b_uuid: string;
  state: State;
  actor: string;
  since: number;
}

/** The pair in storage order. */
export function pair(x: string, y: string): [string, string] {
  return x < y ? [x, y] : [y, x];
}

async function rowFor(env: Env, x: string, y: string): Promise<Row | null> {
  const [a, b] = pair(x, y);
  return env.DB.prepare("SELECT * FROM friendships WHERE a_uuid = ? AND b_uuid = ?")
    .bind(a, b)
    .first<Row>();
}

function target(c: Context<AppEnv>): string {
  const uuid = (c.req.param("uuid") ?? "").toLowerCase().replace(/-/g, "");
  if (!UUID_RE.test(uuid)) throw new ApiError(400, "bad_request", "That isn't a player id.");
  if (uuid === me(c).uuid) throw new ApiError(400, "self", "That's you.");
  return uuid;
}

/** Tells a player's object something; a failure there never fails the request (the
 *  launcher refreshes the list anyway). */
async function tell(what: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (e) {
    console.error(`presence ${what} failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const notFriends = () => new ApiError(404, "not_friends", "You aren't friends with that player.");

/** A moderator can stop an account from sending requests, messages and invites. */
async function notBanned(env: Env, uuid: string): Promise<void> {
  const row = await env.DB.prepare("SELECT 1 AS ok FROM bans WHERE uuid = ? AND friends = 1")
    .bind(uuid)
    .first();
  if (row) {
    throw new ApiError(
      403,
      "friends_banned",
      "Your account can't send friend requests, messages or invites.",
    );
  }
}

const friendLimit = () =>
  new ApiError(403, "friend_limit", `You can have up to ${MAX_FRIENDS} friends.`);

async function requireFriends(env: Env, p: Principal, other: string): Promise<void> {
  const row = await rowFor(env, p.uuid, other);
  if (row?.state !== "accepted") throw notFriends();
}

/** Asks PlayerDB who has `name` now. Null when nobody does. */
export async function lookupName(name: string): Promise<{ uuid: string; name: string } | null> {
  const down = () =>
    new ApiError(
      502,
      "lookup_unavailable",
      "Player names can't be looked up right now. Try again.",
    );
  type Answer = { code?: unknown; data?: { player?: { raw_id?: unknown; username?: unknown } } };
  let body: Answer | null;
  try {
    const res = await fetch(`${PROFILE_URL}${encodeURIComponent(name)}`, {
      headers: { "User-Agent": "minecraft-name-lookup" },
      signal: AbortSignal.timeout(10_000),
    });
    body = (await res.json()) as Answer | null;
  } catch {
    throw down();
  }
  if (body?.code === "minecraft.invalid_username") return null;
  const player = body?.data?.player;
  const uuid = typeof player?.raw_id === "string" ? player.raw_id.toLowerCase() : "";
  // The name has to be the one asked for: it's who gets what's bought.
  if (
    body?.code !== "player.found" ||
    !UUID_RE.test(uuid) ||
    typeof player?.username !== "string" ||
    player.username.toLowerCase() !== name.toLowerCase()
  ) {
    throw down();
  }
  return { uuid, name: player.username };
}

/** Whether x and y have a friend in common. */
async function shareAFriend(env: Env, x: string, y: string): Promise<boolean> {
  const row = await env.DB.prepare(
    `WITH fx AS (
       SELECT CASE WHEN a_uuid = ?1 THEN b_uuid ELSE a_uuid END AS f FROM friendships
       WHERE (a_uuid = ?1 OR b_uuid = ?1) AND state = 'accepted'),
     fy AS (
       SELECT CASE WHEN a_uuid = ?2 THEN b_uuid ELSE a_uuid END AS f FROM friendships
       WHERE (a_uuid = ?2 OR b_uuid = ?2) AND state = 'accepted')
     SELECT 1 AS ok FROM fx JOIN fy ON fx.f = fy.f LIMIT 1`,
  )
    .bind(x, y)
    .first();
  return row !== null;
}

export const friendRoutes = new Hono<AppEnv>();
friendRoutes.use("*", requireAuth);

// --- The list ---------------------------------------------------------------------------------

friendRoutes.get("/", async (c) => {
  const p = me(c);
  const rows = await c.env.DB.prepare(
    `SELECT f.state, f.actor, f.since, pl.uuid, pl.name FROM friendships f
     JOIN players pl ON pl.uuid = CASE WHEN f.a_uuid = ?1 THEN f.b_uuid ELSE f.a_uuid END
     WHERE f.a_uuid = ?1 OR f.b_uuid = ?1
     ORDER BY pl.name COLLATE NOCASE`,
  )
    .bind(p.uuid)
    .all<{ state: State; actor: string; since: number; uuid: string; name: string }>();
  const own = presenceOf(c.env, p.uuid);
  let presence: Record<string, Presence> = {};
  let mine: Presence | null = null;
  try {
    [presence, mine] = await Promise.all([own.friendsPresence(p.uuid), own.presence(p.uuid)]);
  } catch (e) {
    console.error(`presence read failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  const offline = (since: number): Presence => ({ state: "offline", since });
  const out = {
    friends: [] as { uuid: string; name: string; since: number; presence: Presence }[],
    incoming: [] as { uuid: string; name: string; since: number }[],
    outgoing: [] as { uuid: string; name: string; since: number }[],
    blocked: [] as { uuid: string; name: string; since: number }[],
    me: mine,
  };
  for (const r of rows.results) {
    const who = { uuid: r.uuid, name: r.name, since: r.since };
    if (r.state === "accepted") {
      out.friends.push({ ...who, presence: presence[r.uuid] ?? offline(0) });
    } else if (r.state === "pending") {
      (r.actor === p.uuid ? out.outgoing : out.incoming).push(who);
    } else if (r.actor === p.uuid || r.actor === "both") {
      // Someone who blocked you isn't listed at all.
      out.blocked.push(who);
    }
  }
  return c.json(out);
});

// --- Settings (before /:uuid so "settings" isn't read as a player) ---------------------------

friendRoutes.get("/settings", async (c) => c.json(await settingsOf(c.env.DB, me(c).uuid)));

friendRoutes.post("/settings", async (c) => {
  const p = me(c);
  await rateLimit(c.env, LIMITS.friends, p.uuid);
  const body = await readBody(c);
  const next: FriendSettings = await settingsOf(c.env.DB, p.uuid);
  if (body.allowRequests !== undefined) {
    if (!["everyone", "friends_of_friends", "none"].includes(body.allowRequests as string)) {
      throw new ApiError(
        400,
        "bad_request",
        '"allowRequests" is "everyone", "friends_of_friends" or "none".',
      );
    }
    next.allowRequests = body.allowRequests as FriendSettings["allowRequests"];
  }
  for (const key of ["showServer", "appearOffline"] as const) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== "boolean") {
      throw new ApiError(400, "bad_request", `"${key}" must be true or false.`);
    }
    next[key] = body[key];
  }
  await c.env.DB.prepare(
    `INSERT INTO friend_settings (uuid, allow_requests, show_server, appear_offline, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (uuid) DO UPDATE SET allow_requests = excluded.allow_requests,
       show_server = excluded.show_server, appear_offline = excluded.appear_offline,
       updated_at = excluded.updated_at`,
  )
    .bind(p.uuid, next.allowRequests, next.showServer ? 1 : 0, next.appearOffline ? 1 : 0, now())
    .run();
  await tell("settings", () => presenceOf(c.env, p.uuid).settingsChanged(p.uuid));
  return c.json(next);
});

// --- Requests ---------------------------------------------------------------------------------

friendRoutes.post("/requests", async (c) => {
  const p = me(c);
  await rateLimit(c.env, LIMITS.friendRequest, p.uuid);
  await notBanned(c.env, p.uuid);
  const body = await readBody(c);
  let other: { uuid: string; name: string } | null;
  if (typeof body.uuid === "string") {
    const uuid = body.uuid.toLowerCase().replace(/-/g, "");
    if (!UUID_RE.test(uuid)) throw new ApiError(400, "bad_request", "That isn't a player id.");
    const row = await c.env.DB.prepare("SELECT uuid, name FROM players WHERE uuid = ?")
      .bind(uuid)
      .first<{ uuid: string; name: string }>();
    if (!row) throw new ApiError(404, "not_on_swoop", "That player hasn't used Swoop yet.");
    other = row;
  } else {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!NAME_RE.test(name)) throw new ApiError(400, "bad_request", "That isn't a Minecraft name.");
    other = await lookupName(name);
    if (!other)
      throw new ApiError(404, "no_such_player", `No Minecraft account is called ${name}.`);
  }
  if (other.uuid === p.uuid) throw new ApiError(400, "self", "That's you.");
  const known = await c.env.DB.prepare("SELECT name FROM players WHERE uuid = ?")
    .bind(other.uuid)
    .first<{ name: string }>();
  if (!known) {
    throw new ApiError(
      404,
      "not_on_swoop",
      `${other.name} hasn't signed in to Swoop yet. Friends need Swoop on both sides.`,
    );
  }
  const name = known.name;
  const refused = () => new ApiError(403, "not_accepting", `${name} isn't taking friend requests.`);

  const otherUuid = other.uuid;
  /** The answer when the pair already has a row (or null when it has none). */
  const answerExisting = async (): Promise<Response | null> => {
    const existing = await rowFor(c.env, p.uuid, otherUuid);
    if (!existing) return null;
    if (existing.state === "accepted") {
      throw new ApiError(409, "already_friends", `You're already friends with ${name}.`);
    }
    if (existing.state === "blocked") {
      if (existing.actor === otherUuid) throw refused();
      throw new ApiError(409, "blocked", `You blocked ${name}. Unblock them first.`);
    }
    if (existing.actor === p.uuid) {
      return c.json({ uuid: otherUuid, name, state: "pending" });
    }
    // They already asked you: asking back is accepting.
    await accept(c, p, otherUuid);
    return c.json({ uuid: otherUuid, name, state: "accepted" });
  };
  const answered = await answerExisting();
  if (answered) return answered;

  const settings = await settingsOf(c.env.DB, other.uuid);
  if (settings.allowRequests === "none") throw refused();
  if (
    settings.allowRequests === "friends_of_friends" &&
    !(await shareAFriend(c.env, p.uuid, other.uuid))
  ) {
    throw refused();
  }
  const count = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM friendships WHERE (a_uuid = ?1 OR b_uuid = ?1)
     AND (state = 'accepted' OR (state = 'pending' AND actor = ?1))`,
  )
    .bind(p.uuid)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_FRIENDS) {
    throw friendLimit();
  }
  const [a, b] = pair(p.uuid, other.uuid);
  try {
    await c.env.DB.prepare(
      "INSERT INTO friendships (a_uuid, b_uuid, state, actor, since) VALUES (?, ?, 'pending', ?, ?)",
    )
      .bind(a, b, p.uuid, now())
      .run();
  } catch (e) {
    // A row for the pair appeared since the check (a double click, or both asking each
    // other at once): answer from it as if it had been there.
    if (!isConstraintError(e)) throw e;
    const answer = await answerExisting();
    if (!answer) throw e;
    return answer;
  }
  await tell("request", () => presenceOf(c.env, other.uuid).friendsChanged(other.uuid));
  return c.json({ uuid: other.uuid, name, state: "pending" }, 201);
});

/** Accepts `other`'s request, unless that takes `p` past MAX_FRIENDS (counted in the update, so
 *  several accepts at once can't either). It already counts for the one who asked. */
async function accept(c: Context<AppEnv>, p: Principal, other: string): Promise<void> {
  const [a, b] = pair(p.uuid, other);
  const res = await c.env.DB.prepare(
    `UPDATE friendships SET state = 'accepted', since = ? WHERE a_uuid = ? AND b_uuid = ?
     AND state = 'pending' AND actor = ?
     AND (SELECT COUNT(*) FROM friendships WHERE (a_uuid = ? OR b_uuid = ?)
          AND (state = 'accepted' OR (state = 'pending' AND actor = ?))) < ?`,
  )
    .bind(now(), a, b, other, p.uuid, p.uuid, p.uuid, MAX_FRIENDS)
    .run();
  if (!res.meta.changes) {
    const row = await rowFor(c.env, p.uuid, other);
    if (row?.state === "pending" && row.actor === other) throw friendLimit();
    throw new ApiError(404, "no_request", "There's no request to accept.");
  }
  // Each object now fans out to the other, so both see each other's presence right away.
  await tell("accept", () => presenceOf(c.env, p.uuid).friendsChanged(p.uuid));
  await tell("accept", () => presenceOf(c.env, other).friendsChanged(other));
}

friendRoutes.post("/:uuid/accept", async (c) => {
  const p = me(c);
  const other = target(c);
  await rateLimit(c.env, LIMITS.friends, p.uuid);
  await notBanned(c.env, p.uuid);
  await accept(c, p, other);
  return c.json({ ok: true });
});

/** Their request goes away; they aren't told. */
friendRoutes.post("/:uuid/decline", async (c) => {
  const p = me(c);
  const other = target(c);
  await rateLimit(c.env, LIMITS.friends, p.uuid);
  const [a, b] = pair(p.uuid, other);
  const res = await c.env.DB.prepare(
    "DELETE FROM friendships WHERE a_uuid = ? AND b_uuid = ? AND state = 'pending' AND actor = ?",
  )
    .bind(a, b, other)
    .run();
  if (!res.meta.changes) throw new ApiError(404, "no_request", "There's no request to decline.");
  await tell("decline", () => presenceOf(c.env, p.uuid).friendsChanged(p.uuid));
  return c.json({ ok: true });
});

friendRoutes.post("/:uuid/cancel", async (c) => {
  const p = me(c);
  const other = target(c);
  await rateLimit(c.env, LIMITS.friends, p.uuid);
  const [a, b] = pair(p.uuid, other);
  const res = await c.env.DB.prepare(
    "DELETE FROM friendships WHERE a_uuid = ? AND b_uuid = ? AND state = 'pending' AND actor = ?",
  )
    .bind(a, b, p.uuid)
    .run();
  if (!res.meta.changes) throw new ApiError(404, "no_request", "There's no request to cancel.");
  await tell("cancel", () => presenceOf(c.env, other).friendsChanged(other));
  return c.json({ ok: true });
});

friendRoutes.delete("/:uuid", async (c) => {
  const p = me(c);
  const other = target(c);
  await rateLimit(c.env, LIMITS.friends, p.uuid);
  const [a, b] = pair(p.uuid, other);
  const res = await c.env.DB.prepare(
    "DELETE FROM friendships WHERE a_uuid = ? AND b_uuid = ? AND state = 'accepted'",
  )
    .bind(a, b)
    .run();
  if (!res.meta.changes) throw notFriends();
  await tell("remove", () => presenceOf(c.env, p.uuid).forget(p.uuid, other, false));
  await tell("remove", () => presenceOf(c.env, other).forget(other, p.uuid, false));
  return c.json({ ok: true });
});

// --- Blocking ---------------------------------------------------------------------------------

friendRoutes.post("/:uuid/block", async (c) => {
  const p = me(c);
  const other = target(c);
  await rateLimit(c.env, LIMITS.friends, p.uuid);
  const exists = await c.env.DB.prepare("SELECT 1 AS ok FROM players WHERE uuid = ?")
    .bind(other)
    .first();
  if (!exists) throw new ApiError(404, "not_found", "No such player.");
  const row = await rowFor(c.env, p.uuid, other);
  const actor =
    row?.state === "blocked" && row.actor !== p.uuid && row.actor !== "both"
      ? "both"
      : row?.state === "blocked"
        ? row.actor
        : p.uuid;
  const [a, b] = pair(p.uuid, other);
  await c.env.DB.prepare(
    `INSERT INTO friendships (a_uuid, b_uuid, state, actor, since) VALUES (?, ?, 'blocked', ?, ?)
     ON CONFLICT (a_uuid, b_uuid) DO UPDATE SET state = 'blocked', actor = excluded.actor,
       since = excluded.since`,
  )
    .bind(a, b, actor, now())
    .run();
  // Nothing of theirs reaches you any more, and they stop seeing you.
  await tell("block", () => presenceOf(c.env, p.uuid).forget(p.uuid, other, true));
  await tell("block", () => presenceOf(c.env, other).forget(other, p.uuid, false));
  return c.json({ ok: true });
});

friendRoutes.post("/:uuid/unblock", async (c) => {
  const p = me(c);
  const other = target(c);
  await rateLimit(c.env, LIMITS.friends, p.uuid);
  const row = await rowFor(c.env, p.uuid, other);
  if (row?.state !== "blocked" || (row.actor !== p.uuid && row.actor !== "both")) {
    throw new ApiError(404, "not_blocked", "That player isn't blocked.");
  }
  const [a, b] = pair(p.uuid, other);
  if (row.actor === "both") {
    await c.env.DB.prepare("UPDATE friendships SET actor = ? WHERE a_uuid = ? AND b_uuid = ?")
      .bind(other, a, b)
      .run();
  } else {
    await c.env.DB.prepare("DELETE FROM friendships WHERE a_uuid = ? AND b_uuid = ?")
      .bind(a, b)
      .run();
  }
  await tell("unblock", () => presenceOf(c.env, p.uuid).friendsChanged(p.uuid));
  return c.json({ ok: true });
});

// --- Messages and invites -----------------------------------------------------------------------

friendRoutes.get("/:uuid/messages", async (c) => {
  const p = me(c);
  const other = target(c);
  await requireFriends(c.env, p, other);
  const messages = await presenceOf(c.env, p.uuid).history(p.uuid, other);
  return c.json({ messages });
});

friendRoutes.post("/:uuid/messages", async (c) => {
  const p = me(c);
  const other = target(c);
  await rateLimit(c.env, LIMITS.message, p.uuid);
  await notBanned(c.env, p.uuid);
  const body = await readBody(c);
  const text = cleanText(body.text);
  if (!text) {
    throw new ApiError(400, "bad_request", "A message is 1 to 500 characters.");
  }
  await requireFriends(c.env, p, other);
  const message: Message = {
    id: newId("msg"),
    from: p.uuid,
    to: other,
    text,
    at: now(),
    delivered: false,
  };
  await presenceOf(c.env, other).deliver(message);
  await tell("sent", () => presenceOf(c.env, p.uuid).sent(message));
  return c.json({ message: { ...message, delivered: true } }, 201);
});

friendRoutes.post("/:uuid/invite", async (c) => {
  const p = me(c);
  const other = target(c);
  await rateLimit(c.env, LIMITS.invite, p.uuid);
  await notBanned(c.env, p.uuid);
  const body = await readBody(c);
  const server = body.server === undefined ? undefined : validServer(body.server);
  const link = body.link === undefined ? undefined : validJoinLink(body.link);
  if (server === null || link === null || (!server && !link)) {
    throw new ApiError(
      400,
      "bad_request",
      "An invite needs a server address or a swoop://join link.",
    );
  }
  await requireFriends(c.env, p, other);
  const invite: Invite = {
    id: newId("inv"),
    from: p.uuid,
    fromName: p.name,
    ...(server ? { server } : {}),
    ...(link ? { link } : {}),
    at: now(),
  };
  await presenceOf(c.env, other).invite(invite);
  return c.json({ invite });
});
