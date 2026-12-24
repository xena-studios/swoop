// Signing in with a Minecraft account (docs/swoop-api.md, "Signing in"):
//   1. POST /v1/auth/challenge → { serverId }
//   2. the launcher POSTs to sessionserver.mojang.com/session/minecraft/join with the player's
//      access token, profile id and that serverId (Mojang only; Swoop never sees the token)
//   3. POST /v1/auth/verify { username, serverId } → we ask Mojang `hasJoined`, then issue a
//      session: { token, uuid, name, expiresAt }

import { Hono } from "hono";
import {
  CHALLENGE_SECONDS,
  hasJoined,
  me,
  optionalAuth,
  requireAuth,
  SESSION_SECONDS,
  TOKEN_PREFIX,
} from "../auth.ts";
import type { AppEnv, Env } from "../env.ts";
import { presenceOf } from "../presence/object.ts";
import {
  ApiError,
  auditStatement,
  clientIp,
  hashSecret,
  hex,
  ipBucket,
  LIMITS,
  newSecret,
  now,
  randomBytes,
  rateLimit,
  readBody,
  reqStr,
} from "../util.ts";

export const authRoutes = new Hono<AppEnv>();

authRoutes.post("/challenge", async (c) => {
  await rateLimit(c.env, LIMITS.auth, ipBucket(clientIp(c)));
  // 160 random bits as hex: the shape of the server id a real Minecraft server sends.
  const serverId = hex(randomBytes(20));
  await c.env.DB.prepare("INSERT INTO challenges (id, expires_at) VALUES (?, ?)")
    .bind(await hashSecret(serverId), now() + CHALLENGE_SECONDS)
    .run();
  return c.json({ serverId, expiresIn: CHALLENGE_SECONDS });
});

authRoutes.post("/verify", async (c) => {
  await rateLimit(c.env, LIMITS.auth, ipBucket(clientIp(c)));
  const body = await readBody(c);
  const username = reqStr(body, "username", 16);
  const serverId = reqStr(body, "serverId", 64);
  if (!/^[A-Za-z0-9_]{1,16}$/.test(username)) {
    throw new ApiError(400, "bad_request", "That isn't a Minecraft name.");
  }
  // Single use: taken before Mojang is asked, so a retry needs a new challenge.
  const taken = await c.env.DB.prepare(
    "DELETE FROM challenges WHERE id = ? AND expires_at > ? RETURNING id",
  )
    .bind(await hashSecret(serverId), now())
    .first();
  if (!taken)
    throw new ApiError(400, "challenge_expired", "That sign-in took too long. Try again.");

  const profile = await hasJoined(username, serverId);
  if (!profile) {
    throw new ApiError(401, "not_joined", "Mojang couldn't confirm this account. Try again.");
  }

  const token = newSecret(TOKEN_PREFIX);
  const t = now();
  const expiresAt = t + SESSION_SECONDS;
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO players (uuid, name, created_at, last_seen) VALUES (?, ?, ?, ?)
       ON CONFLICT (uuid) DO UPDATE SET name = excluded.name, last_seen = excluded.last_seen`,
    ).bind(profile.uuid, profile.name, t, t),
    c.env.DB.prepare(
      "INSERT INTO sessions (id, uuid, created_at, expires_at, last_seen) VALUES (?, ?, ?, ?, ?)",
    ).bind(await hashSecret(token), profile.uuid, t, expiresAt, t),
    // Back after deleting the account: whoever had blocked them still does.
    c.env.DB.prepare(
      `INSERT INTO friendships (a_uuid, b_uuid, state, actor, since)
       SELECT MIN(blocked, blocker), MAX(blocked, blocker), 'blocked', blocker, since
       FROM kept_blocks WHERE blocked = ? ON CONFLICT DO NOTHING`,
    ).bind(profile.uuid),
    c.env.DB.prepare("DELETE FROM kept_blocks WHERE blocked = ?").bind(profile.uuid),
    auditStatement(c, { action: "auth.signin", uuid: profile.uuid }),
  ]);
  return c.json({ token, uuid: profile.uuid, name: profile.name, expiresAt });
});

/** The signed-in player, or `{ signedIn: false }` for guests. */
authRoutes.get("/me", optionalAuth, (c) => {
  const p = c.get("principal");
  if (!p) return c.json({ signedIn: false });
  return c.json({ signedIn: true, uuid: p.uuid, name: p.name, admin: p.admin });
});

/** Ends this session. */
authRoutes.post("/signout", requireAuth, async (c) => {
  const p = me(c);
  await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(p.sessionId).run();
  await closePresence(c.env, p.uuid, p.sessionId);
  return c.json({ ok: true });
});

/** Ends every session of this account (a lost or shared computer). */
authRoutes.post("/signout-all", requireAuth, async (c) => {
  const p = me(c);
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM sessions WHERE uuid = ?").bind(p.uuid),
    auditStatement(c, { action: "auth.signout_all", uuid: p.uuid }),
  ]);
  await closePresence(c.env, p.uuid, null);
  return c.json({ ok: true });
});

/** A session that ends closes its presence sockets (null: every socket of the account). */
async function closePresence(env: Env, uuid: string, session: string | null): Promise<void> {
  try {
    await presenceOf(env, uuid).closeSessions(session);
  } catch (e) {
    console.error(`closing presence failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
