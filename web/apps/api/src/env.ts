import type { PlayerPresence } from "./presence/object.ts";

export interface Env {
  DB: D1Database;
  /** One PlayerPresence object per player, named by UUID: presence, messages, invites. */
  PRESENCE: DurableObjectNamespace<PlayerPresence>;
  /** Skin PNGs, keyed skins/<sha256>.png. Private: served through /v1/textures. */
  SKINS: R2Bucket;
  /** This service's public URL (https://api.swoopclient.com): texture links are made from it. */
  API_URL: string;
  /** More origins that get CORS, comma-separated (the launcher's and swoopclient.com's always
   *  do). */
  APP_ORIGIN: string;
  /** Minecraft UUIDs that may use /v1/admin, comma-separated: a secret (`wrangler secret put
   *  ADMIN_UUIDS`), so a deploy never changes it and it stays out of the repository. Without a
   *  valid one, nobody can share skins (`503 uploads_closed`). */
  ADMIN_UUIDS?: string;
  /** Reports from different players that hide a skin until reviewed (a whole number). */
  REPORT_HIDE_THRESHOLD: string;
  /** Swoop's CurseForge API key, a secret (`wrangler secret put CURSEFORGE_API_KEY`). Unset,
   *  /v1/curseforge answers 503 and the launcher falls back to its own routes. */
  CURSEFORGE_API_KEY?: string;
  /** Requests to /v1/curseforge per address (a Workers rate-limiting binding). */
  CURSEFORGE_LIMIT?: RateLimit;
  /** Calls from /v1/curseforge on to CurseForge (cache misses), for everyone together: one
   *  constant key. */
  CURSEFORGE_GLOBAL_LIMIT?: RateLimit;
  /** Requests to the public cosmetics lookup (/v1/players/…) per address. */
  PLAYERS_LIMIT?: RateLimit;
  /** Requests to the public gallery and cosmetics catalog per address. */
  GALLERY_LIMIT?: RateLimit;
  /** Requests for textures (skins and cosmetics) per address. */
  TEXTURE_LIMIT?: RateLimit;
  /** PayNow's store id (not a secret). */
  PAYNOW_STORE_ID?: string;
  /** A PayNow API key that can look up and create customers and open checkouts, a secret
   *  (`wrangler secret put PAYNOW_API_KEY`). */
  PAYNOW_API_KEY?: string;
  /** The signing secret of PayNow's webhook, a secret (`wrangler secret put
   *  PAYNOW_WEBHOOK_SECRET`). Without all three nothing can be bought. */
  PAYNOW_WEBHOOK_SECRET?: string;
}

/** Who a request is from: a signed-in Minecraft account. */
export interface Principal {
  uuid: string;
  name: string;
  /** The session's id (the token's hash), for signing out. */
  sessionId: string;
  admin: boolean;
}

export interface AppEnv {
  Bindings: Env;
  Variables: {
    /** Set by `optionalAuth`/`requireAuth` when a valid bearer token came with the request. */
    principal: Principal | undefined;
  };
}
