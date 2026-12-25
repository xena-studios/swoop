// Swoop's API (api.swoopclient.com): signing in with a Minecraft account, proven by the key
// Mojang gives each player, and the community skin gallery. Hono on Cloudflare Workers, D1 for the
// records and R2 for skin pictures, and friends: D1 for who is friends with whom, and one
// PlayerPresence Durable Object per player for presence, messages and party invites
// (docs/swoop-api.md). A CurseForge proxy, so players needn't bring an API key, and
// cosmetics: what each player owns and wears, granted by admins and PayNow's webhook.
import { Hono } from "hono";
import { cors } from "hono/cors";
import { cleanup } from "./cleanup.ts";
import type { AppEnv, Env } from "./env.ts";
import { accountRoutes } from "./routes/account.ts";
import { adminRoutes } from "./routes/admin.ts";
import { authRoutes } from "./routes/auth.ts";
import { cosmeticRoutes } from "./routes/cosmetics.ts";
import { curseforgeRoutes } from "./routes/curseforge.ts";
import { friendRoutes } from "./routes/friends.ts";
import { presenceRoutes } from "./routes/presence.ts";
import { skinRoutes } from "./routes/skins.ts";
import { webhookRoutes } from "./routes/webhooks.ts";
import { ApiError, allowedOrigins } from "./util.ts";

const app = new Hono<AppEnv>();

// Nothing the Worker answers is to be read as another type (an error as HTML, a picture as
// a script).
app.use("*", async (c, next) => {
  await next();
  // A WebSocket upgrade (/v1/presence/connect) goes back untouched: rewriting its headers
  // would copy the response and lose the socket.
  if (c.res.status === 101) return;
  c.header("X-Content-Type-Options", "nosniff");
});

// The launcher's web view and swoopclient.com get CORS (plus APP_ORIGIN's, for development).
// Requests authenticate with a bearer token, never a cookie, so a cross-site page can't make
// a signed-in request on someone's behalf: no CSRF header is needed (unlike Raptr Cloud,
// which signs browsers in with a cookie). The launcher itself calls from Rust, without CORS.
app.use("/v1/*", async (c, next) => {
  const handler = cors({
    origin: (origin) => (allowedOrigins(c.env).includes(origin) ? origin : null),
    credentials: false,
    allowMethods: ["GET", "POST", "DELETE"],
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: ["Retry-After", "X-Skin-Id", "X-Swoop-Cache", "X-Swoop-Proxy", "ETag"],
    maxAge: 600,
  });
  return handler(c, next);
});

app.use("/v1/*", async (c, next) => {
  await next();
  if (c.res.status === 101) return;
  // Nothing is cached unless a route says so (guest lists, textures).
  if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");
});

app.get("/health", (c) => c.json({ ok: true, service: "swoop-api" }));
app.get("/v1/health", (c) => c.json({ ok: true, service: "swoop-api" }));

app.route("/v1/auth", authRoutes);
app.route("/v1", accountRoutes);
app.route("/v1", skinRoutes);
app.route("/v1", cosmeticRoutes);
app.route("/v1/webhooks", webhookRoutes);
app.route("/v1/admin", adminRoutes);
app.route("/v1/friends", friendRoutes);
app.route("/v1/presence", presenceRoutes);
app.route("/v1/curseforge", curseforgeRoutes);

app.notFound((c) => c.json({ error: "not_found", message: "No such endpoint." }, 404));

app.onError((err, c) => {
  if (err instanceof ApiError) {
    for (const [k, v] of Object.entries(err.headers)) c.header(k, v);
    c.header("Cache-Control", "no-store");
    return c.json({ error: err.code, message: err.message }, err.status);
  }
  console.error(err);
  return c.json({ error: "internal", message: "Something went wrong on our side." }, 500);
});

// The Durable Object class must be exported from the entry module.
export { PlayerPresence } from "./presence/object.ts";

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(cleanup(env));
  },
} satisfies ExportedHandler<Env>;
