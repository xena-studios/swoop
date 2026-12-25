# Swoop's API

`api.swoopclient.com`, built from `web/apps/api`: a Cloudflare Worker (Hono, D1, R2). It
holds what Swoop needs a server for: who a player is, the community skin gallery, friends
(presence, messages and party invites), and a CurseForge proxy so players don't need a
CurseForge API key, and cosmetics: what each player owns and wears.

Everything is under `/v1`. Answers are JSON; errors are `{ "error": "<code>", "message":
"<a sentence for people>" }` with a matching HTTP status. Rate limits answer 429 with
`Retry-After`. Responses are `Cache-Control: no-store` unless a route says otherwise.

## Signing in

Players sign in with their Minecraft account, proven with the key pair Mojang gives each
signed-in player (the "player certificate" the game signs chat with). Mojang signs the public
half together with the player's UUID, so the API can check it without asking Mojang, whose
session server refuses Cloudflare Workers. The player's Minecraft access token goes to Mojang
only, and the private key stays in the launcher.

1. `POST /v1/auth/challenge` → `{ "challenge": "<64 hex>", "expiresIn": 120 }`. Single use,
   two minutes.
2. The launcher gets the certificate from Mojang:
   `POST https://api.minecraftservices.com/player/certificates` with the Minecraft token as the
   bearer. It signs the text below with the private key (RSA PKCS#1 v1.5, SHA-256), its five
   lines joined by `\n`:

   ```
   Swoop sign-in
   api.swoopclient.com
   <challenge>
   <uuid, 32 lowercase hex>
   end of Swoop sign-in
   ```
3. `POST /v1/auth/verify { "challenge", "uuid", "publicKey", "publicKeySignature", "expiresAt",
   "signature" }`: the public key as base64 DER, Mojang's `publicKeySignatureV2` and `expiresAt`
   as they came, and the signature from 2 as base64. The API checks that Mojang signed this key
   for this UUID, that it hasn't expired, and that the key signed the text, then answers
   `{ "token": "swp_…", "uuid", "name", "expiresAt" }`.

- Mojang's public keys (`playerCertificateKeys` at
  `https://api.minecraftservices.com/publickeys`) are in `src/mojang.ts`. If Mojang replaces
  them, sign-in answers `401 certificate_invalid` until that list is updated.
- The certificate doesn't say what the player is called, so the API asks PlayerDB
  (`playerdb.co`) by UUID, and falls back to the name it knew. A player it has never seen gets
  `502 lookup_unavailable` when PlayerDB is down.
- `token` is a bearer token (`Authorization: Bearer swp_…`), 256 random bits. D1 stores only
  its SHA-256. Sessions last 30 days. Tokens from before 0.1 start with `amb_` and work until
  they expire; `src/auth.ts` can stop taking them 30 days after `swp_` is first deployed.
- The challenge is taken before anything is checked, so a failed or repeated verify needs a new
  one: `400 challenge_expired`.
- `GET /v1/auth/me` → `{ "signedIn": false }` for guests, else `{ "signedIn": true, "uuid",
  "name", "admin" }`. A token that's present but unknown or expired is `401` (never silently a
  guest).
- `POST /v1/auth/signout` ends this session; `POST /v1/auth/signout-all` ends every session
  of the account.
- Offline accounts have no Mojang token, so they can't sign in: they browse the gallery as
  guests and can't upload, like or report.
- In the launcher, `swoop_core::cloud::Cloud::sign_in` does steps 1 to 3 for a saved
  Microsoft account (refreshing its Minecraft login first); the session token is kept in
  the OS keychain and never handed to the web view; `$SWOOP_HOME/cloud.json` lists the sessions
  without their tokens.

### Deleting an account

`DELETE /v1/me` (signed in, no body) deletes the player's Swoop account and answers
`{ "ok": true }`. The launcher asks first (Settings → Friends and privacy → "Delete my Swoop
account"), because nothing brings it back, then forgets its session token. Their Minecraft account isn't touched.

Deleted straight away: the profile (UUID, name, when they joined and were last here), every
session (open launchers get `4001`), shared skins with their pictures, likes and reports they
made, friends and requests, both sides' copies of their messages, waiting invites, presence,
friend and badge settings, and cosmetics they own or wear, **bought ones too**.

What stays, and why:

- a ban (`bans`: the UUID, what it covers and when), so deleting an account doesn't lift it;
- other players' blocks against them (`kept_blocks`), so a blocked player can't come back as a
  stranger. They apply again if the player signs in again, and go when the player who blocked
  them deletes their own account. The deleted player's own blocks go;
- audit rows, until they're 90 days old, and rate-limit counts, until their window ends (a day
  at most);
- the ids of refunded payments (`refunded_payments`), which don't name a player.

Signing in again makes a new, empty account. If a step fails the answer is `500` and the player
is still signed in: ask again. An admin does the same for someone who writes to
support@swoopclient.com with `POST /v1/admin/players/:uuid/delete`; check that the person who
wrote owns the account first.

### Why not cookies

Requests authenticate with the bearer token, never a cookie, so a page on another site can't
make a signed-in request on someone's behalf. That's why there's no CSRF header here (Raptr
Cloud has one because browsers sign in to it with a cookie). CORS goes to the launcher's web
view (`tauri://localhost`, `http(s)://tauri.localhost`), `https://swoopclient.com`,
`https://www.swoopclient.com` and anything in `APP_ORIGIN`, without credentials. The launcher
calls from Rust anyway.

## Skins

A skin is a 64×64 PNG (or the old 64×32) shared by a signed-in player, with a name (1 to 40
characters), a model (`classic` or `slim`) and up to five tags (lowercase letters, digits and
dashes, up to 20 characters).

```json
{
  "id": "skn_…", "name": "Swoop knight", "model": "slim", "tags": ["knight", "pvp"],
  "width": 64, "height": 64, "owner": { "uuid": "…", "name": "Ada" },
  "created": 1797500000, "likes": 42, "downloads": 120,
  "texture": "https://api.swoopclient.com/v1/textures/<sha256>.png",
  "liked": true,      // signed-in requests only
  "hidden": false     // your own skins and admins only
}
```

`owner` is null for Swoop's own skins (`assets/skins/community`), which
`node web/apps/api/scripts/skins.mjs --remote` puts in the gallery. In D1 they belong to the UUID of
32 zeros, which nobody can sign in as.

| Method and path | Who | What |
|---|---|---|
| `GET /v1/skins?sort=&tag=&q=&owner=&cursor=&limit=` | anyone | A page: `{ skins, next }`. `sort` is `newest` (default), `popular` (all-time likes) or `trending` (likes in the last 7 days). `q` matches names; `owner` is a UUID. `limit` 1 to 60 (24). `next` is the cursor for the following page, or null. |
| `GET /v1/skins/:id` | anyone | One skin. Hidden skins are 404 except to their owner and admins. |
| `GET /v1/me/skins` | signed in | Your skins, hidden ones included, newest first. |
| `POST /v1/skins` `{ name, model, tags, png }` | signed in | Shares a skin; `png` is the file in base64 (`400` if it isn't). Control and invisible characters are dropped from `name`. `201` with the skin. `503 uploads_closed` while `ADMIN_UUIDS` names nobody: no one could remove it again. |
| `DELETE /v1/skins/:id` | owner, admin | Deletes it and its picture. |
| `POST` / `DELETE /v1/skins/:id/like` | signed in | `{ liked, likes }`. Once per player. |
| `POST /v1/skins/:id/download` | anyone | Counts a download (once per address per skin a day) and answers `{ texture }`. 120 calls an hour per address. |
| `POST /v1/skins/:id/report` `{ reason }` | signed in | `inappropriate`, `stolen`, `spam` or `other`. Once per player; not your own skin. |
| `GET /v1/textures/<sha256>.png` | anyone | The picture, while a skin in the gallery has it. A hidden skin's picture is 404 except to its owner and admins (signed in, `Cache-Control: private, no-store`); a deleted one's is 404. |

### Pictures

Uploads are at most 24 KiB. The Worker reads them strictly (`src/png.ts`): 8 bits per channel,
not interlaced, valid chunk checksums, no unknown critical chunks, pixel data that inflates to
exactly the right length (no inflation bombs), and nothing after the end. Anything else is
`400 invalid_skin`. It then writes its own PNG from the pixels (8-bit RGBA, only
IHDR/IDAT/IEND), so text chunks, colour profiles, trailing bytes and anything else the file
carried never reach storage. The SHA-256 of that re-encoding is the skin's identity: the same
picture twice is `409 duplicate`, with the existing skin's id in `X-Skin-Id`.

Pictures live in a private R2 bucket under `skins/<sha256>.png`, served by
`/v1/textures/<sha256>.png` with `Cache-Control: public, max-age=31536000, immutable` (and
the Workers cache), `Access-Control-Allow-Origin: *` (the launcher's 3D viewer draws them with
WebGL, which needs CORS) and `Content-Security-Policy: default-src 'none'; sandbox`. The
Workers cache keys a picture by its URL without the query string. Every request first checks
D1 that a visible skin has the hash, so a picture stops being served the moment its skin is
deleted or hidden by reports, in every data centre; deleting or hiding also drops the cached
copy (`caches.default.delete`, which reaches only the data centre that handled it). Browsers
that already have a picture keep it, since it's marked immutable.

Guest lists and skins are cacheable for 30 seconds (`Vary: Authorization`); signed-in ones
carry `liked`, so they aren't. Guest lists are also kept in the Workers cache for those 30
seconds, keyed by the query as the API understands it (order, case of a search, unknown
parameters and spelled-out defaults make no difference), so a skin that was just shared,
hidden or removed can take that long to change in a guest's list. Its page and its picture
change at once.

### Limits and moderation

- Uploads: 20 a day per player, 60 a day per address (IPv4, or IPv6 /64), at most 200 shared
  skins per player (`403 quota`). Likes: 300 an hour per player. Reports: 30 a day per player.
  Download calls: 120 an hour per address. Sign-in: 30 challenges or verifies per address per
  10 minutes. These limits are counted in D1 (`rate_limits`, one row per key and window); once
  a window is over its limit its count stops changing, so further calls cost no writes.
- Reading: 120 requests a minute per address to `/v1/skins`, `/v1/skins/:id` and
  `/v1/cosmetics` together (`GALLERY_LIMIT`), and 1,200 to skin and cosmetic textures
  (`TEXTURE_LIMIT`), cache hits included. These are Workers rate-limiting bindings, counted per
  Cloudflare location.
- The same picture shared twice at the same moment: one upload wins, the other gets `409
  duplicate` like any duplicate.
- Reports from `REPORT_HIDE_THRESHOLD` different players (3) hide a skin from everyone but its
  owner and admins until an admin looks.
- The content rules players see are on the website, at `/legal/rules/`.
- Admins are the UUIDs in the `ADMIN_UUIDS` secret (comma-separated, dashes or not). It's a
  secret rather than a var so that a deploy can't empty it. While it holds no valid UUID, nobody
  can share skins:
  - `GET /v1/admin/review`: hidden skins with their report reasons;
  - `POST /v1/admin/skins/:id/restore`: back in the gallery; earlier reports are cleared;
  - `POST /v1/admin/skins/:id/remove`: deleted with its picture;
  - `POST /v1/admin/players/:uuid/ban { "banned": true|false, "scope"? }`: bans an account or
    lifts the ban. `scope` is `uploads` (sharing skins: `403 upload_banned`), `friends` (friend
    requests, accepting them, messages and invites: `403 friends_banned`) or `all`, the default.
    Browsing, likes, the friends list and blocking still work. The account needn't exist;
  - `GET /v1/admin/bans`: `{ bans: [{ uuid, name, uploads, friends, at }] }`, newest first, 500
    at most (`name` is null for an account that's gone);
  - `POST /v1/admin/players/:uuid/delete`: deletes an account on request ("Deleting an account").
- Sign-ins, uploads, deletions (accounts too), automatic hides and admin actions go to an audit table kept
  90 days, with the address cut to its /24 (or /64), never stored whole.
- An hourly cron drops expired challenges and sessions, finished rate-limit windows and old
  audit rows.

## Friends

A player is their Minecraft UUID, proven as above; every call carries the same
bearer session. Offline accounts can't sign in, so they can't have friends (the launcher says
so). D1 holds who is friends with whom; presence, direct messages and party invites go through
one `PlayerPresence` Durable Object per player (`src/presence/`).

**Tables** (`migrations/0002_friends.sql`):

- `friendships (a_uuid, b_uuid, state, actor, since)`: one row per pair, stored in UUID order
  (`a_uuid < b_uuid`). `pending`: `actor` asked. `accepted`: friends since `since`.
  `blocked`: `actor` blocked the other (`both` when each did); a block replaces any
  friendship or request.
- `friend_settings (uuid, allow_requests, show_server, appear_offline)`: `allow_requests` is
  `everyone` (the default), `friends_of_friends` (someone you share a friend with) or `none`.
  No row means the defaults.

`bans` and `kept_blocks` (`migrations/0004_privacy_moderation.sql`) are described under "Limits
and moderation" and "Deleting an account".

**Routes**, all signed in:

| Method and path | What |
|---|---|
| `GET /v1/friends` | `{ friends: [{ uuid, name, since, presence }], incoming, outgoing, blocked, me }`. `incoming`/`outgoing`/`blocked` are `[{ uuid, name, since }]`; `me` is your own presence as friends see it. Someone who blocked you isn't listed at all. |
| `POST /v1/friends/requests { name }` (or `{ uuid }`) | Asks a player. The name goes to PlayerDB (`playerdb.co`) for the UUID, since Mojang refuses its own lookup to Cloudflare Workers; they must have signed in to Swoop once (`404 not_on_swoop`). `201 { uuid, name, state: "pending" }`; asking again is `200` with the same; asking someone who already asked you accepts them (`state: "accepted"`). Errors: `no_such_player`, `already_friends`, `blocked` (you blocked them), `not_accepting` (their settings, or they blocked you: the same answer, so a block isn't revealed), `friend_limit` (300 friends and outgoing requests), `self`, `502 lookup_unavailable`. |
| `POST /v1/friends/:uuid/accept` | Their request. Both objects then exchange presence. `friend_limit` if it would take you past 300. |
| `POST /v1/friends/:uuid/decline` | Their request goes away; they aren't told. |
| `POST /v1/friends/:uuid/cancel` | Your own request. |
| `DELETE /v1/friends/:uuid` | Stop being friends. |
| `POST /v1/friends/:uuid/block` | Anyone who has used Swoop. Ends a friendship or request, drops their presence, invites and your conversation with them, and stops them seeing yours. |
| `POST /v1/friends/:uuid/unblock` | |
| `GET /v1/friends/:uuid/messages` | `{ messages }`, oldest first: the last 50 with that friend, 7 days at most. Friends only. |
| `POST /v1/friends/:uuid/messages { text }` | 1 to 500 characters (control and invisible characters dropped, line breaks kept). `201 { message }`: `{ id, from, to, text, at, delivered }`. Friends only (`404 not_friends`). |
| `POST /v1/friends/:uuid/invite { server?, link? }` | A party invite: a server address and/or an `swoop://join/…` link. Friends only. Kept ten minutes for a launcher that isn't connected. |
| `GET /v1/friends/settings`, `POST /v1/friends/settings { allowRequests?, showServer?, appearOffline? }` | Privacy; a POST changes only what it names and answers the whole set. |

Limits: requests 30 an hour, other friend actions 120 per 10 minutes, messages 30 a minute,
invites 20 per 10 minutes, presence connections 60 per 10 minutes, all per player.

### Presence

`GET /v1/presence/connect` with `Authorization: Bearer swp_…` and a WebSocket upgrade (`426`
without one, `401` without a session). The Worker checks the session and hands the socket to
the player's object with the UUID and the session's id, never the token. The object uses
WebSocket Hibernation, so an idle launcher costs nothing; `ping` is answered `pong` without
waking it.

- The launcher sends `{ "type": "status", "state": "online" }` or `{ "type": "status",
  "state": "in_game", "version": "1.8.9", "loader": "legacy-fabric", "server": "…" }` on
  connect and whenever it changes (game launch and exit, and the game joining or leaving a
  server: read from the game's log, or reported by the mod over the bridge). At most 20 a
  minute.
- It sends `{ "type": "emote", "id": "wave" }` when the player plays an emote in game. Friends who
  are in a game get `emote { uuid, id }`. Nothing is stored, someone appearing offline sends
  none, and past 20 a minute they're dropped.
- Friends see `{ state: "offline" | "online" | "in_game", version?, loader?, server?, since }`.
  The server only if the player shares it (`showServer`); everything as offline with
  `appearOffline`, or once the last launcher disconnects. Changes fan out to accepted
  friends' objects, which store them and push them to their own launchers.
- The object sends: `hello` on connect (`{ presence: { <uuid>: … }, messages, invites }`:
  every friend's presence, and messages and invites that waited), `presence { uuid,
  presence }`, `message { message }` (including your own sent copy, for your other launchers),
  `invite { invite }`, `friends` (the list changed: fetch it again), and `error`.
- Messages are kept per pair in both players' objects (50 each, 7 days, pruned by an alarm);
  ones that arrive while you're offline are marked undelivered until the next `hello`.
- `signout` closes that session's sockets with code `4001`, `signout-all` all of them. The
  object also checks its sockets' sessions in D1 every 10 minutes from its alarm while any
  socket is open (`ping` doesn't wake it, so the alarm is what reaches a quiet launcher),
  and again on a message more than 10 minutes after the last check; a session that has
  ended or expired gets `4001`. The same alarm prunes old messages and invites. The launcher
  doesn't reconnect after `4001` or a `401`. Blocking stops presence and delivery at once.

In the launcher: `swoop_core::friends` (the routes) and `swoop_core::presence` (the socket,
reconnecting with backoff from 1 s to a minute, ±20%); the desktop commands are in
`crates/swoop-desktop/src/friends.rs` and send the web view `friends` and `friends-self`
events; the app's Friends sheet is `web/apps/app/src/components/friends/`.

### Friends in game

The launcher passes friend events to the running game, and the game's replies back out, over a
loopback socket of its own per game (`swoop_core::bridge`). The game never gets the session
token: everything it asks for (accepting an invite, replying to a message) goes out through
the launcher's REST calls above. The protocol and what each version's mod hooks up are in
[core-social.md](core-social.md).

## CurseForge

CurseForge's API needs an API key. Rather than ship Swoop's key inside every launcher, the
launcher asks `/v1/curseforge/*` and the Worker adds the key (the `CURSEFORGE_API_KEY`
secret) and forwards the call to `https://api.curseforge.com/v1/*`. No sign-in is needed.
The code is `src/routes/curseforge.ts`.

Only the read-only calls the launcher makes are forwarded; anything else is `404`:

| Route | CurseForge call | Cached for |
| --- | --- | --- |
| `GET /v1/curseforge/mods/search` | search (`gameId=432` only) | 10 minutes |
| `GET /v1/curseforge/categories` | categories (`gameId=432` only) | 10 minutes |
| `GET /v1/curseforge/mods/:modId` | a project | 30 minutes |
| `GET /v1/curseforge/mods/:modId/description` | its description | 30 minutes |
| `GET /v1/curseforge/mods/:modId/files` | its files | 30 minutes |
| `GET /v1/curseforge/mods/:modId/files/:fileId` | one file | 30 minutes |
| `GET /v1/curseforge/mods/:modId/files/:fileId/changelog` | its changelog | a day |
| `POST /v1/curseforge/mods` `{modIds, filterPcOnly?}` | several projects | 30 minutes |
| `POST /v1/curseforge/mods/files` `{fileIds}` | several files | 30 minutes |
| `POST /v1/curseforge/fingerprints/432` `{fingerprints}` | match files (export) | 30 minutes |

- **What's forwarded.** Only the query parameters CurseForge documents for each call, each
  once, checked (numbers, `asc`/`desc`, `true`/`false`, text up to 100 characters, JSON lists
  of up to 10). Unknown parameters are dropped; a malformed one is `400`. `pageSize` is capped
  at 50 and `index` at 10,000. Bodies are rebuilt from the documented fields only: at most
  32 KiB and 2,000 ids. The client's headers are never forwarded; the Worker sends only the
  key, `Accept: application/json`, `Content-Type` for a body, and
  `User-Agent: swoop-api (+https://swoopclient.com)`.
- **Caching.** Replies go in the Workers Cache (`caches.default`), keyed by the normalised
  upstream URL (parameters sorted) and, for a POST, the SHA-256 of its rebuilt body. Answers
  carry `Cache-Control: public, max-age=<seconds>` and `X-Swoop-Cache: hit` or `miss`.
  Errors are never cached.
- **Minecraft only.** Search and categories must ask for `gameId=432`. Projects and files
  fetched by id are checked against CurseForge's `gameId` in the answer: `GET
  /mods/:modId` and `GET /mods/:modId/files/:fileId` are `404` for another game's, and `GET
  /mods/:modId/files`, `POST /mods` and `POST /mods/files` leave other games' entries out of
  `data` (the rest of the answer, `pagination` included, is as CurseForge sent it). An answer
  without the documented `data` is `502 upstream_error`. Descriptions and changelogs are
  text without a game id, so they aren't checked.
- **Rate limits.** 120 requests a minute per address (IPv6 by its /64), cache hits included,
  through the `CURSEFORGE_LIMIT` rate-limiting binding; over it: `429 rate_limited` with
  `Retry-After`. Calls that miss the cache, the ones that reach CurseForge with Swoop's key,
  also count against `CURSEFORGE_GLOBAL_LIMIT`: 600 a minute under one constant key, so many
  addresses together can't use up the key's allowance; over it: `429 busy` with
  `Retry-After: 60`, and a warning in the Worker's logs. Workers rate limits are counted per
  Cloudflare location, so the cap is per location rather than worldwide.
- **Errors.** Without the secret: `503 curseforge_unavailable`, which tells the launcher to use
  its own fallback. CurseForge refusing the key (`401`/`403`): `502 upstream_refused`; its
  `429`: `429 upstream_rate_limited` with its `Retry-After` (else 60); other failures: `502
  upstream_error` or `upstream_unreachable`; no answer within 8 seconds: `504
  upstream_timeout`. `400` and `404` keep their status. CurseForge's own error bodies are
  never passed on, and the key is never logged or returned. CurseForge answering `401`,
  `403` or `429` is logged as a warning (`curseforge: CurseForge answered <status> for
  <method> <path>`), so a refused or throttled key shows up in the Worker's logs.
- Every reply from these routes, errors included, carries `X-Swoop-Proxy: curseforge`, so the
  launcher can tell them from anything else answering at the address (an older deploy, a
  captive portal).

Downloads don't come through here: file links point at CurseForge's CDN, which needs no key,
and files whose authors don't allow other apps (`allowModDistribution: false`, or no
`downloadUrl`) are still only linked, never fetched.

In the launcher (`swoop_core::modpacks::curseforge`), every call goes through one function
that picks the route, in this order:

1. The player's own key (Settings → Modpacks → Use your own CurseForge key), or
   `SWOOP_CURSEFORGE_KEY` in the environment for development: straight to CurseForge.
2. This proxy, at `SWOOP_API_URL` (default `https://api.swoopclient.com`) plus
   `/v1/curseforge`. A 10-second limit per call.
3. A key built into the release (`SWOOP_CURSEFORGE_KEY` at compile time), straight to
   CurseForge, only when the proxy can't be reached, answers `503`, or isn't this proxy. The
   launcher then skips the proxy for 5 minutes.
4. Otherwise the app says why: "CurseForge isn't available in Swoop yet" when this proxy
   answered `503` (no key set), or that CurseForge can't be reached right now, with a retry.

## Cosmetics

What each player owns and wears, keyed by Minecraft UUID like everything else here. The
catalog's ids are the ones in `assets/cosmetics/catalog.json` ([cosmetics.md](cosmetics.md));
the service holds the items that can be granted, who owns what, and what each player has
equipped. Ownership is granted by an admin, or by PayNow's webhook once a checkout this service
opened has been paid ("Buying" below).

**Tables** (`migrations/0003_cosmetics.sql`, `0005_paynow.sql`, `0006_coins.sql`):

- `cosmetics (id, kind, name, asset_hash, paynow_product, coins, retired, updated_at)`: `kind` is a
  slot (`cape`, `wings`, `pet`, `body`, `hat`, `emote`) or `bundle`. `asset_hash` is the
  SHA-256 of the texture as the Worker re-encoded it, stored in R2 under
  `cosmetics/<sha256>.png` (the skins bucket, its own prefix), or null for items without one.
  `paynow_product` is the PayNow product that sells it, or null: not for sale. `coins` is the
  price in Coins, or null: not for Coins. A `retired` item can't be granted any
  more; players who own it keep it.
- `cosmetic_bundle_items (bundle_id, item_id)`: what a bundle hands out.
- `cosmetic_ownership (uuid, cosmetic_id, source, ref, granted_at)`: `source` is `admin`,
  `event`, `plan`, `paynow` or `coins`; `ref` is the PayNow order's id (for `coins`, the ledger row; or an event's name), so a
  refund takes back exactly what that order gave. A UUID can own things before it has ever
  signed in (an admin's grant).
- `cosmetic_equipped (uuid, slot, cosmetic_id)`: one item per slot.
- `players.badge` (`migrations/0004_privacy_moderation.sql`): whether other players' games may
  show this player as a Swoop user (0, the default). `players.show_badge`, which was on by
  default, isn't read any more.
- `purchases (id, uuid, cosmetic_id, product, order_id, created_at)` (0005): the checkouts this
  service opened, who each is for and what it buys. `order_id` is set once it's paid; unpaid
  ones go after 30 days, and all of a player's go with their account.
- `refunded_payments (ref, at)` (0004): PayNow orders that were refunded or lost to a
  chargeback.
- `coin_packs (id, coins, paynow_product)` (0006): the packs, bonus included.
- `coin_purchases` (0006): checkouts opened for a pack, like `purchases`.
- `coin_ledger (id, uuid, amount, reason, ref, item, at)` (0006): every change to a player's
  Coins; the balance is the sum. `reason` is `pack`, `refund`, `item` or `returned`.
- `webhook_events (id, received_at)`: PayNow webhook ids already handled, kept 30 days.

**Item**, as the routes describe it:

```json
{ "id": "cape-alabaster", "kind": "cape", "name": "Swoop",
  "texture": "https://api.swoopclient.com/v1/cosmetics/assets/<sha256>.png",  // or null
  "items": ["cape-alabaster", "hat-cap"],   // bundles only
  "retired": false,
  "forSale": true,                          // a player can buy it now
  "coins": 299 }                            // its price in Coins, or null
```

### Routes

| Method and path | Who | What |
|---|---|---|
| `GET /v1/cosmetics` | anyone | `{ items, coinPacks }`: every item the service knows, and the packs of Coins as `{ id, coins, forSale }`. Cacheable for 5 minutes. |
| `GET /v1/cosmetics/assets/<sha256>.png` | anyone | A texture, while an item has it. Served like skin pictures: `public, max-age=31536000, immutable`, CORS `*`, `Content-Security-Policy: default-src 'none'; sandbox`. |
| `GET /v1/me/cosmetics` | signed in | `{ owned: [{ id, source, granted }], equipped: { <slot>: <id> }, coins }`. Bundles are listed with the items inside them. |
| `POST /v1/me/cosmetics/equip { item }` | signed in | Wears an owned item in its slot, replacing what was there. `{ equipped }`. Errors: `404 no_such_item`, `403 not_owned`, `400 not_wearable` (a bundle). |
| `POST /v1/me/cosmetics/unequip { slot }` | signed in | Empties a slot. `{ equipped }`. |
| `POST /v1/me/checkout { item }` or `{ pack }` | signed in | Opens PayNow's checkout for one item or a pack of Coins: `{ url }` ("Buying" below). |
| `POST /v1/checkout { username, item }` or `{ username, pack }` | anyone | The same for whoever has that Minecraft name (the website's Buy buttons; it can be a present). `404 no_such_player`. |
| `POST /v1/me/cosmetics/buy { item }` | signed in | Buys an item with Coins ("Coins" below). Answers like `GET /v1/me/cosmetics`. |
| `GET /v1/me/settings`, `POST /v1/me/settings { showBadge }` | signed in | `{ showBadge }`: whether other players' games may show you as a Swoop user; `false` until the player turns it on. A POST without `showBadge` answers the current setting. |
| `GET /v1/players/cosmetics?uuids=<uuid>,<uuid>,…` | anyone | Other players' cosmetics and badges, 1 to 64 UUIDs (see below). |
| `GET /v1/players/:uuid/cosmetics` | anyone | The same for one player: `{ uuid, badge, equipped, items }`. A player who shows nothing, or whom Swoop doesn't know, gets `badge: false` and empty maps (still `200`, still cacheable). |

Equip, unequip and changing `showBadge` count against `cosmetics`: 120 per 10 minutes per
player.

### Other players: the public lookup

The mod in each game asks for the players it can see, in batches:

```
GET /v1/players/cosmetics?uuids=069a79f444e94726a5befca90e38aaf5,853c80ef3c3749fdaa49938b674adae6
```

```json
{
  "players": {
    "069a79f444e94726a5befca90e38aaf5": { "badge": true, "equipped": { "cape": "cape-alabaster" } }
  },
  "items": {
    "cape-alabaster": { "kind": "cape", "texture": "https://api.swoopclient.com/v1/cosmetics/assets/<sha256>.png" }
  }
}
```

- UUIDs with or without dashes, any case; at most 64 (`400 bad_request` past that, or for
  anything that isn't a UUID). The Worker lower-cases, drops dashes and duplicates, and sorts
  them, so the same set always makes the same answer; clients should send them that way too, so
  caches line up.
- A player is listed when they turned the badge on ("Show me as a Swoop user") or wear
  something. Everyone else is left out, whether they have never used Swoop or just don't show
  it: anyone can call this, so it mustn't tell who uses Swoop unless they chose to show it.
  That's why the badge is off until a player turns it on, and why an answer for signed-in
  callers only wouldn't help (anyone can sign in, and the game never has the token). Wearing a
  cosmetic is showing it. `equipped`
  holds only items the player still owns. `items` describes every item named in `equipped`.
- `Cache-Control: public, max-age=60` and an `ETag` (the first 27 characters of the body's
  base64url SHA-256). A request with a matching `If-None-Match` gets `304` with no body.
  Answers are kept in the Workers cache for 60 seconds, keyed by the sorted list. Equipping,
  unequipping, changing `showBadge` or a revoke drops that player's single lookup from the
  cache (in the data centre that handled the change); batched answers catch up within the
  60 seconds.
- `PLAYERS_LIMIT` (a Workers rate-limiting binding): 300 requests a minute per address (IPv6
  by its /64), cache hits included. Over it: `429 rate_limited` with `Retry-After: 60`.
- CORS `*`: no credentials are involved.

### Granting: admins and the store

Admins (`ADMIN_UUIDS`):

| Method and path | What |
|---|---|
| `GET /v1/admin/cosmetics` | Every item with `paynowProduct` and `owners` (how many players own it). |
| `POST /v1/admin/cosmetics { id, kind, name, png?, items?, paynowProduct?, coins?, retired? }` | Adds or changes an item, answering it with `paynowProduct`. `id` is kebab-case (up to 64 characters) and matches the catalog. `png` is the texture in base64: a cape or wings texture is 2:1 (64x32, or a larger multiple up to 1024x512), anything else up to 256x256; at most 46 KiB (so the base64 fits the 64 KiB request limit). It's read strictly and re-encoded like a skin (`src/png.ts`); a replaced texture is removed from R2 when no other item uses it. `items` lists a bundle's items, which can't be bundles. An item's `kind` can't change (`400`); two items can't share a `paynowProduct` (`409 conflict`). `201` when new, `200` when changed. |
| `POST /v1/admin/cosmetics/grant { uuid, items, source?, ref? }` | Gives a player items (a bundle gives what's in it too). `source` is `admin` (the default), `event` or `plan`. Owning something already is fine and keeps the first grant's source and ref. `{ granted }`. Retired items: `400 retired`. |
| `POST /v1/admin/cosmetics/revoke { uuid, items }` | Takes them back; anything equipped from them comes off. `{ revoked }`. |

Grants and revokes go to the audit table.

#### Buying

Players pay on PayNow's checkout (PayNow is the merchant of record). Two routes are involved, and
both answer `503 store_unavailable` until PayNow is set up ("Deploying", step 5).

**Opening a checkout** (`POST /v1/me/checkout`, or `/v1/checkout` from the website). In the
launcher it's for the signed-in player; on the website, for the player whose name was typed in,
looked up with PlayerDB. The service makes a PayNow checkout for that player and the
`paynowProduct`, stores a `purchases` (or `coin_purchases`) row for it, and answers `{ url }`:
always an https page of paynow.gg. The price is the one set in PayNow and is never sent by the
caller. Errors: `404 no_such_item`, `400 not_for_sale`, `409 already_owned`, `502 store_down`, `502
lookup_unavailable`. 20 per hour per player, or per address on the website.

**The webhook** (`POST /v1/webhooks/paynow`):

- Every call is checked first: `PayNow-Signature` must be the base64 HMAC-SHA256, keyed by the
  secret, of `<PayNow-Timestamp>.<raw body>`, and the timestamp within 5 minutes of now. Anything
  else is `401 bad_signature`. Bodies over 256 KiB are `413`.
- Each `event_id` is handled once; a repeat gets `200 { ok: true, duplicate: true }`. The id is
  recorded after the work is done, so a retry after a failure is handled again; granting and
  taking back are safe to repeat.
- `ON_ORDER_COMPLETED` grants the item of the `purchases` row named in the checkout's metadata, to
  that row's player, with source `paynow` and `ref` the order's id. It grants nothing unless the
  order is completed, comes from our store, contains that row's product, and the row hasn't been
  paid by another order. An order that didn't start at the service grants nothing. In PayNow's test
  mode, where orders complete without real money, only admins are given anything; when PayNow can't
  say which mode it's in, the webhook fails and is sent again. Retired
  items are still granted (they were paid for).
- `ON_REFUND` and `ON_CHARGEBACK_LIFECYCLE` with the transition `lost` take back what that order
  gave (it comes off if equipped), except what another order of the player's also paid for. The
  order is remembered: webhooks can arrive in any order, so an `ON_ORDER_COMPLETED` for it that
  comes later grants nothing.
- Other types are acknowledged with `200` and ignored, so PayNow doesn't retry them.

#### Coins

Packs are bought like items; the webhook adds the pack's Coins to the ledger once per order.
`POST /v1/me/cosmetics/buy` takes the item's `coins` and grants it (source `coins`) in one
transaction that checks the balance, so requests at the same time can't spend the same Coins.
Errors: `404 no_such_item`, `400 not_for_sale`, `402 not_enough_coins`, `409 already_owned`.

A refund or lost chargeback of a pack takes its Coins back. If they were spent, what they bought
goes too, newest first, each returning its price, until the balance isn't below zero.

### In the launcher

`swoop_core::cosmetics` (`sync`, `set_equipped`, `Remote`) and the `Cloud` calls beside them.
With the active Microsoft account signed in to Swoop, the Locker lists what the service says
it owns and equips through the API; the answer is kept in
`$SWOOP_HOME/cosmetics/remote/<uuid>.json`, and textures the build doesn't carry are fetched
into `cosmetics/assets/<sha256>.png` (checked against the hash). Each launch brings the copy up
to date while it signs in and installs, waits at most 400 ms more for it, and writes
`swoop/cosmetics.json` from the copy.
Offline players, accounts not signed in, and signed-in accounts never synced wear nothing.
Buying is `Cloud::checkout` and `Cloud::buy_with_coins` ([cosmetics.md](cosmetics.md), "Buying in
the launcher"). The "Show me as a Swoop user" switch (Settings → Friends and privacy) is
`showBadge`.

## Deploying

The production API has been live since 2026-12-23. Nothing in the repo deploys it: after a change,
run step 4 if there are new migrations, then `wrangler deploy`, in that order (migrations only
add, so the Worker that's live keeps working in between). To set one up from nothing:

1. A Cloudflare account with Workers (the Paid plan if traffic outgrows the free limits),
   logged in with `wrangler login`, or a CI token with Workers, D1 and R2 edit rights.
2. `wrangler d1 create swoop-api`, and put the id it prints into `wrangler.jsonc`
   (`d1_databases[0].database_id`).
3. `wrangler r2 bucket create swoop-skins`. It stays private.
4. `wrangler d1 migrations apply swoop-api --remote`. The `PlayerPresence` Durable Object
   needs nothing created by hand: the first `wrangler deploy` makes it from the binding and
   the `v1-presence` migration in `wrangler.jsonc`.
5. Set the vars in `wrangler.jsonc`: `API_URL` (the public URL), and `REPORT_HIDE_THRESHOLD` if
   3 isn't right.
   Optional: `wrangler secret put CURSEFORGE_API_KEY` with Swoop's CurseForge key (from
   console.curseforge.com) to turn on `/v1/curseforge`; until then it answers `503`. The
   `CURSEFORGE_LIMIT` and `CURSEFORGE_GLOBAL_LIMIT` rate limiters are made on deploy from
   `wrangler.jsonc`, and so are `PLAYERS_LIMIT` (the public cosmetics lookup), `GALLERY_LIMIT` and `TEXTURE_LIMIT`. For the store,
   set the var `PAYNOW_STORE_ID`, then `wrangler secret put PAYNOW_API_KEY` (an API key that
   can read and make customers and make checkouts, nothing more: `customer_read`,
   `customer_create`, `order_create`) and
   `wrangler secret put PAYNOW_WEBHOOK_SECRET` (PayNow → Webhooks). Point the webhook at
   `https://api.swoopclient.com/v1/webhooks/paynow` with Order Completed, Refund Completed and
   Chargeback Lifecycle; until all three are set the store's routes answer `503`. Items and packs are added with
   `node web/apps/api/scripts/cosmetics.mjs --remote`, which reads `assets/cosmetics/catalog.json` and
   the PayNow product ids in `paynow.json`; single items with `POST /v1/admin/cosmetics`.
6. `pnpm --filter @swoop/api exec wrangler deploy`, then attach `api.swoopclient.com` to the
   `swoop-api` Worker by hand (Workers → swoop-api → Domains). The zone must be on the same
   Cloudflare account.
7. `pnpm --filter @swoop/api exec wrangler secret put ADMIN_UUIDS`, with your moderators'
   Minecraft UUIDs, comma-separated. Until then nobody can share skins. After the first deploy
   without the old `ADMIN_UUIDS` var, not before: Cloudflare refuses a secret with the name of a
   var. Deploys leave secrets as they are, so this is done once.
8. The launcher uses `https://api.swoopclient.com` by default; `SWOOP_API_URL` overrides it
   for development.

Self-hosting is the same with your own names and domain.
