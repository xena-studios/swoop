# @swoop/api

Swoop's API at `api.swoopclient.com`: signing in with a Minecraft account (proven with the
key Mojang gives each player, so Swoop never sees their Mojang token) and the community skin
gallery, and friends: requests, presence, direct messages and party invites, and a CurseForge
proxy so players don't need a CurseForge API key, and cosmetics: what each player owns and
wears, granted by admins and PayNow's webhook. AGPL-3.0, and
self-hostable on your own Cloudflare account.

- Cloudflare Workers + Hono; D1 for players, sessions, skins, likes and reports; R2 for the
  skin pictures (private, served through the Worker and cached for good by hash).
- A `PlayerPresence` Durable Object per player (WebSocket Hibernation) for presence, messages
  and party invites.
- The contract and the deploy checklist:
  [docs/swoop-api.md](../../../docs/swoop-api.md).
- The launcher's client: `crates/swoop-core/src/cloud.rs`, the desktop commands in
  `crates/swoop-desktop/src/cloud.rs`, and the TypeScript types in
  `web/apps/app/src/lib/cloud.ts`.

```sh
pnpm --filter @swoop/api test    # vitest in the Workers runtime (miniflare): D1, R2, a stand-in Mojang
pnpm --filter @swoop/api check   # TypeScript
pnpm --filter @swoop/api build   # bundle with wrangler (dry run, nothing deployed)
pnpm api                         # the API on http://localhost:8787 (copy .dev.vars.example to .dev.vars)
```

Point the launcher at a local API with `SWOOP_API_URL=http://localhost:8787`.

| Path                       | What                                                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`             | the Worker: CORS, errors, health, the hourly cleanup                                                                    |
| `src/auth.ts`              | sessions (bearer tokens)                                                                                                |
| `src/mojang.ts`            | checking a player's Mojang certificate and their signature                                                              |
| `src/players.ts`           | looking a Minecraft name or UUID up with PlayerDB                                                                       |
| `src/routes/auth.ts`       | challenge, verify, me, sign out                                                                                         |
| `src/routes/skins.ts`      | the gallery: list, get, upload, like, download, report, delete, textures                                                |
| `src/routes/account.ts`    | deleting an account                                                                                                     |
| `src/routes/friends.ts`    | friends: the list, requests, blocking, privacy, messages, invites                                                       |
| `src/routes/presence.ts`   | the launcher's presence WebSocket, handed to its player's object                                                        |
| `src/presence/`            | `PlayerPresence` (object.ts) and its logic without the runtime (logic.ts)                                               |
| `src/routes/admin.ts`      | moderation for `ADMIN_UUIDS`: the review queue, restore, remove, bans, deletion                                         |
| `src/routes/cosmetics.ts`  | cosmetics: catalog, textures, owning and wearing, the public lookup, admin grants                                       |
| `src/routes/webhooks.ts`   | PayNow's webhook: grants on payment, takes back on refund                                                               |
| `src/routes/curseforge.ts` | the CurseForge proxy: read-only calls with Swoop's key, cached and rate limited                                         |
| `src/png.ts`               | a strict PNG reader and writer: every stored skin is the Worker's own re-encoding                                       |
| `migrations/`              | D1 schema (`0001_v0_1.sql`, `0002_friends.sql`, `0003_cosmetics.sql`, `0004_privacy_moderation.sql`, `0005_paynow.sql`) |
