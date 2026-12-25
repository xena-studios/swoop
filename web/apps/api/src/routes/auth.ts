// Signing in with a Minecraft account (docs/swoop-api.md, "Signing in"):
//   1. POST /v1/auth/challenge → { challenge }
//   2. the launcher gets the player's certificate from Mojang (with their access token, which
//      Swoop never sees) and signs the challenge with its key
//   3. POST /v1/auth/verify with the certificate and that signature → we check both, then issue
//      a session: { token, uuid, name, expiresAt }

import { Hono } from "hono";
import {
  CHALLENGE_SECONDS,
  me,
  optionalAuth,
  requireAuth,
  SESSION_SECONDS,
  TOKEN_PREFIX,
} from "../auth.ts";
import type { AppEnv, Env } from "../env.ts";
import { certified, proofMessage, verify } from "../mojang.ts";
import { lookupPlayer } from "../players.ts";
import { presenceOf } from "../presence/object.ts";
import {
  ApiError,
  auditStatement,
  clientIp,
  decodeBase64,
  hashSecret,
  hex,
  ipBucket,
  LIMITS,
  newSecret,
  normUuid,
  now,
  randomBytes,
  rateLimit,
  readBody,
  reqStr,
} from "../util.ts";

export const authRoutes = new Hono<AppEnv>();

authRoutes.post("/challenge", async (c) => {
  await rateLimit(c.env, LIMITS.auth, ipBucket(clientIp(c)));
  const challenge = hex(randomBytes(32));
  await c.env.DB.prepare("INSERT INTO challenges (id, expires_at) VALUES (?, ?)")
    .bind(await hashSecret(challenge), now() + CHALLENGE_SECONDS)
    .run();
  return c.json({ challenge, expiresIn: CHALLENGE_SECONDS });
});

authRoutes.post("/verify", async (c) => {
  await rateLimit(c.env, LIMITS.auth, ipBucket(clientIp(c)));
  const body = await readBody(c);
  const challenge = reqStr(body, "challenge", 64);
  const uuid = normUuid(body.uuid);
  if (!uuid) throw new ApiError(400, "bad_request", "That isn't a player id.");
  // Real ones are 294 and 512 bytes; Mojang signs nothing but RSA keys of 2048 bits.
  const publicKey = decodeBase64(reqStr(body, "publicKey", 1024));
  const certificate = {
    publicKey,
    signature: decodeBase64(reqStr(body, "publicKeySignature", 1024)),
    expiresAt: millis(reqStr(body, "expiresAt", 40)),
  };
  const signature = decodeBase64(reqStr(body, "signature", 1024));
  // Single use: taken before anything is checked, so a retry needs a new challenge.
  const taken = await c.env.DB.prepare(
    "DELETE FROM challenges WHERE id = ? AND expires_at > ? RETURNING id",
  )
    .bind(await hashSecret(challenge), now())
    .first();
  if (!taken)
    throw new ApiError(400, "challenge_expired", "That sign-in took too long. Try again.");
  if (
    !(await certified(uuid, certificate)) ||
    !(await verify("SHA-256", publicKey, signature, proofMessage(challenge, uuid)))
  ) {
    throw new ApiError(
      401,
      "certificate_invalid",
      "This Minecraft account couldn't be confirmed. Try again.",
    );
  }
  const profile = { uuid, name: await currentName(c.env, uuid) };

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

/** Mojang's expiry time, down to the millisecond (it sends more digits), as it was signed. */
function millis(iso: string): number {
  const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(iso);
  const at = m ? Date.parse(`${m[1]}.${(m[2] ?? "").padEnd(3, "0").slice(0, 3)}Z`) : Number.NaN;
  if (Number.isNaN(at)) throw new ApiError(400, "bad_request", "expiresAt isn't a time.");
  return at;
}

/** What the player is called now: the certificate doesn't say. The name we knew does when it
 *  can't be looked up. */
async function currentName(env: Env, uuid: string): Promise<string> {
  try {
    const player = await lookupPlayer(uuid);
    if (player?.uuid === uuid) return player.name;
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
  }
  const known = await env.DB.prepare("SELECT name FROM players WHERE uuid = ?")
    .bind(uuid)
    .first<{ name: string }>();
  if (known) return known.name;
  throw new ApiError(502, "lookup_unavailable", "Your player name can't be looked up. Try again.");
}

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
