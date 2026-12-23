// GET /v1/presence/connect: the launcher's WebSocket to its player's PlayerPresence object
// (docs/swoop-api.md, "Presence"). Authenticated here with the bearer session; the object
// gets the player's UUID and the session's id (to close it on sign-out), never the token.

import { Hono } from "hono";
import { me, requireAuth } from "../auth.ts";
import type { AppEnv } from "../env.ts";
import { presenceOf } from "../presence/object.ts";
import { ApiError, LIMITS, rateLimit } from "../util.ts";

export const presenceRoutes = new Hono<AppEnv>();

presenceRoutes.get("/connect", requireAuth, async (c) => {
  const p = me(c);
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
    throw new ApiError(426, "upgrade_required", "Connect with a WebSocket.");
  }
  await rateLimit(c.env, LIMITS.presence, p.uuid);
  return presenceOf(c.env, p.uuid).fetch(
    new Request("https://presence.internal/connect", {
      headers: { upgrade: "websocket", "x-swoop-uuid": p.uuid, "x-swoop-session": p.sessionId },
    }),
  );
});
