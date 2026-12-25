// Who a request is from. Sign-in proves a Minecraft account with the key Mojang gives each player
// (mojang.ts). The player's Mojang access token goes only to Mojang, never here
// (docs/swoop-api.md, "Signing in").

import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Principal } from "./env.ts";
import { ApiError, hashSecret, isAdmin, now } from "./util.ts";

/** A challenge lasts two minutes; a session thirty days. */
export const CHALLENGE_SECONDS = 120;
export const SESSION_SECONDS = 30 * 86400;
/** A session's last_seen is written at most this often (seconds). */
const TOUCH_EVERY = 3600;
/** Bearer tokens look like `swp_<43 base64url characters>`. */
export const TOKEN_PREFIX = "swp_";
/** `amb_` is the prefix before 0.1's release. Sessions last 30 days, so it can go once every
 *  one of those has expired (30 days after the first deploy that issues `swp_`). */
const BEARER_RE = /^Bearer ((?:swp|amb)_[A-Za-z0-9_-]{43})$/;

/** The bearer token's session, if any; refuses an Authorization header that's present but
 *  unknown, expired or malformed (so a stale token never silently browses as a guest). */
async function principalFor(c: Context<AppEnv>): Promise<Principal | undefined> {
  const header = c.req.header("authorization");
  if (!header) return undefined;
  const m = BEARER_RE.exec(header);
  if (!m) throw new ApiError(401, "unauthorized", "Sign in again.");
  const id = await hashSecret(m[1] as string);
  const t = now();
  const row = await c.env.DB.prepare(
    `SELECT s.uuid, s.last_seen, p.name FROM sessions s JOIN players p ON p.uuid = s.uuid
     WHERE s.id = ? AND s.expires_at > ?`,
  )
    .bind(id, t)
    .first<{ uuid: string; last_seen: number; name: string }>();
  if (!row) throw new ApiError(401, "unauthorized", "Sign in again.");
  if (t - row.last_seen > TOUCH_EVERY) {
    await c.env.DB.prepare("UPDATE sessions SET last_seen = ? WHERE id = ?").bind(t, id).run();
  }
  return { uuid: row.uuid, name: row.name, sessionId: id, admin: isAdmin(c.env, row.uuid) };
}

/** Reads the bearer token if there is one; guests may continue. */
export const optionalAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("principal", await principalFor(c));
  await next();
};

/** Needs a signed-in Minecraft account (offline accounts can't sign in, so they can't write). */
export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const p = await principalFor(c);
  if (!p) throw new ApiError(401, "unauthorized", "Sign in with a Microsoft account first.");
  c.set("principal", p);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const p = await principalFor(c);
  if (!p) throw new ApiError(401, "unauthorized", "Sign in with a Microsoft account first.");
  if (!p.admin) throw new ApiError(403, "forbidden", "That's for Swoop's moderators.");
  c.set("principal", p);
  await next();
};

/** The principal a `requireAuth` route runs with. */
export function me(c: Context<AppEnv>): Principal {
  const p = c.get("principal");
  if (!p) throw new ApiError(401, "unauthorized", "Sign in with a Microsoft account first.");
  return p;
}
