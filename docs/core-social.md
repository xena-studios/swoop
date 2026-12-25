# Swoop Core in game: cosmetics, badges and friends

Swoop Core is what a player adds to a modpack that already has its own features: their
Swoop cosmetics, other Swoop players' cosmetics, a small badge next to Swoop players'
names, and friend toasts with invites they can accept from inside the game. This file says
what Core shows, how the game gets it, and the exact hooks each version's mod adds. The
version-independent code is in `mods/swoop-common` (`com.swoopclient.common.social` and
`com.swoopclient.common.cosmetics`), with no Minecraft imports; each version's mod only
draws and wires.

## What Core shows

| What | Where it comes from | Shown when |
|---|---|---|
| Your own cosmetics | `<game dir>/swoop/cosmetics.json`, written by the launcher before launch ([cosmetics.md](cosmetics.md)) | The Cosmetics module is on and the server's policy allows `cosmetics`. |
| Other players' cosmetics | The public lookup, `GET /v1/players/cosmetics` ([swoop-api.md](swoop-api.md), "Cosmetics") | Same as above. Only for players in view. |
| The Swoop badge | The same lookup (`badge`), and your friends list | Next to the name in the tab list and above the head. Only for players who turned on "Show me as a Swoop user" in the launcher, and your friends. |
| Friend toasts | The launcher, over the bridge below | A friend comes online, joins a server, sends a message, or invites you. Only with the launcher running and signed in. |
| Accepting an invite | The game asks the launcher over the bridge; the launcher checks the invite | A click on the toast (or Join on the Friends page, or the accept key if the player set one) connects the game to the friend's server. |
| The Friends page | The friends list and messages from the bridge | In Swoop's panel (Right Shift → Friends): who's online and where, Invite to this server, a reply to the last message. |
| Emotes | You pick one from the wheel; friends' come from the launcher, over the bridge | On your own player, and on friends in view, while the Cosmetics module and its "Show emotes" are on. See [Emotes](#emotes). |

Without the launcher (Core in another launcher), the bridge isn't there: cosmetics and
badges still work through the public lookup, your emotes show only to you, and friend toasts don't
appear. Offline the
lookups fail quietly and nothing is drawn for other players.

### Settings

Everything is on by default except being shown as a Swoop user, with one plain switch each on the
main path:

- **Launcher**, Settings → Friends and privacy: "Show me as a Swoop user" (the badge, off until
  the player turns it on, kept on Swoop's servers, shown when signed in) and "Discord presence". "Show server in Discord"
  sits under Advanced.
- **In game**, in Swoop Core: the existing Cosmetics module ("Show my cosmetics", which also
  covers other players'), one "Swoop badges" switch and one "Friend toasts" switch. The Friend
  toasts page has one more setting, "Hide friend toasts while playing" (off by default): toasts
  wait while the player is in a world with no pause menu, chat or Swoop panel open, and show
  once one opens (at most five wait; presence toasts are dropped first). There is no setting
  for where toasts sit: they use the corner the game's own toasts use.

These hooks belong to Swoop Core (`swoop_core`), not to the full Swoop mod, so a player who
adds only Core to a modpack gets all of it. The full Swoop mod adds nothing separate here.

### Module ids

Servers turn these off through the Server API's policy like any other module. Every version uses
the same ids, all on by default and all server-blockable:

| Id | Name | What it covers |
|---|---|---|
| `cosmetics` | Cosmetics | Your own cosmetics and other players' (hook 3); "Show my cosmetics" covers both. Also emotes, with their own switch, "Show emotes". |
| `badges` | Swoop badges | The badge in the tab list and on name tags (hook 4). |
| `friendtoasts` | Friend toasts | Friend toasts, accepting invites and the Friends page (hooks 5 and 6). Toasts that arrive while it's off (or blocked) are dropped, not kept for later. Switched off by the player, the Friends page still works; blocked by a server, the page only says so, and invite toasts already up can't be accepted. |

Three key bindings in Controls under "Swoop". "Emotes" opens the wheel: H with the full Swoop mod, no
key by default with Core alone. "Accept friend invite" and "Open friends" have no key by default. Every free letter is some popular mod's (`J` is JourneyMap's), so clicking the
toast is the main way to accept; a player who wants a key picks one.

## Discord

The launcher shows Rich Presence by itself, for every game version and without mod code
(`crates/swoop-desktop/src/discord.rs`): "Minecraft 1.8.9 · <instance>" and, when the game is
on a server, "On <server>". The server comes from the game's log ("Connecting to <host>,
<port>", which every version writes), from joining through the launcher, and from hook 7
below. If Discord isn't running, nothing happens.

## The bridge

One loopback socket per running game, made by the launcher (`swoop_core::bridge`). It
carries friend events in, and the game's requests out. The game never gets the Swoop session
token: every request it makes is carried out by the launcher's own REST calls.

### Finding it

Before launch, the launcher listens on `127.0.0.1` on a free port and writes
`<game dir>/swoop/bridge.json` (owner-only on Unix):

```json
{ "version": 1, "port": 51234, "token": "<32 hex characters>",
  "api": "https://api.swoopclient.com", "player": "<uuid without dashes>" }
```

- `token` is made for this launch only. It isn't the Swoop session; it only proves that the
  connecting process can read the game folder.
- `api` is the Swoop API the launcher uses (`SWOOP_API_URL` in development). The mod's
  public lookups use it too; without a bridge file they use `https://api.swoopclient.com`.
- The file is removed when the game exits. A file left by a launcher that crashed points at a
  closed port; the mod's connection simply fails and it tries again later.

### Protocol

Lines of UTF-8 JSON, one object per line, each at most 64 KiB. Unknown `type`s and fields are
ignored on both sides. The game connects, and its first line must be `hello` with the right
token within 5 seconds, or the launcher closes the connection.

The game sends:

| Line | What the launcher does |
|---|---|
| `{"type":"hello","token":"…","protocol":1,"client":"swoop-core 0.1.0 (1.8.9)"}` | Answers `welcome`. |
| `{"type":"ping"}` | Answers `{"type":"pong"}`. |
| `{"type":"server","address":"pvp.example.net"}` (or `"address":null`) | The game joined (or left) a server. Used for Discord presence, what friends see (when the player shares it) and invites. |
| `{"type":"accept_invite","ref":"7","id":"inv_…"}` | Checks the invite is one it received and less than ten minutes old, then answers `{"type":"join","ref":"7","server":"pvp.example.net"}`. The mod connects the game to that server. |
| `{"type":"reply","ref":"8","to":"<uuid>","text":"on my way"}` | Sends the message (`POST /v1/friends/:uuid/messages`). |
| `{"type":"invite","ref":"9","to":"<uuid>"}` | Invites that friend to the server the game is on. |
| `{"type":"emote","id":"wave"}` | The player played an emote. Passed on to friends who are in a game; nothing is answered. |

Requests with a `ref` are answered with `{"type":"result","ref":"8","ok":true}` or
`{"type":"result","ref":"8","ok":false,"error":"A sentence for the player."}` (an
`accept_invite` that works is answered with `join` instead).

The launcher sends:

| Line | When |
|---|---|
| `{"type":"welcome","protocol":1,"me":{"uuid":"…","name":"Ada"},"friends":[{"uuid":"…","name":"Rook","state":"in_game","server":"pvp.example.net"}]}` | After `hello`. `me` is null when the player isn't signed in to Swoop; `friends` is then empty. |
| `{"type":"friends","friends":[…]}` | The friends list changed (same shape as in `welcome`). |
| `{"type":"presence","uuid":"…","name":"Rook","state":"online","version":"1.8.9","server":null}` | A friend's presence changed. `state` is `offline`, `online` or `in_game`. |
| `{"type":"message","id":"msg_…","from":"<uuid>","name":"Rook","text":"you on?","at":1797500000}` | A friend sent a message. Your own messages aren't passed on. |
| `{"type":"invite","id":"inv_…","from":"<uuid>","name":"Rook","server":"pvp.example.net","at":1797500000}` | A friend invited you. |
| `{"type":"emote","uuid":"<uuid>","id":"wave"}` | A friend played an emote. Only friends' are passed on, and the mod ignores ids it doesn't know. |
| `{"type":"signed_out"}` | The player signed out of Swoop; the friends list is now empty. |

## The Java side (`mods/swoop-common`)

Java 8, Gson 2.2.4, no Minecraft imports. All network work happens on daemon threads; the
methods a mod calls from the render or client thread only read what's already there and never
block.

- `com.swoopclient.common.social.SwoopSocial` is the one object a mod holds:
  - `SwoopSocial.start(File gameDir, String client)`: reads `swoop/bridge.json` if it's
    there, starts the bridge client and the cosmetics client. `client` is sent in `hello`
    (`"swoop-core 0.1.0 (1.8.9)"`).
  - `tick(long nowMs)`: once a client tick. Applies what arrived from the bridge (friends,
    presence, messages, invites) and turns it into toasts.
  - `seen(Collection<UUID> uuids, long nowMs)`: the players in view (the world's players
    first, then the tab list). Unknown or stale ones are looked up in batches. At most 512
    players are kept; past that, the ones seen longest ago are forgotten.
  - `seeNobody()`: cosmetics and badges are both off (by the player or the server), so nobody
    is looked up and what's known is forgotten.
  - `cosmetics(UUID uuid)`: a `PlayerCosmetics` (`badge()`, `equipped(slot)`), null while
    the lookup hasn't answered, or `PlayerCosmetics.NONE` once it answered without listing the
    player.
  - `texture(String itemId)`: the texture file on disk (`<game dir>/swoop/cache/cosmetics/
    <sha256>.png`, checked against its hash), or null while it downloads.
  - `badge(UUID uuid)`: whether to draw the Swoop badge for this player. If the lookup
    lists the player, its `badge` decides (so an opt-out holds for friends too).
    Otherwise your friends get it and nobody else does. That includes you: the badge is off
    until you turn it on.
  - `nextToast()`: the next `Toast` to show, or null. A `Toast` has `kind()` (`ONLINE`,
    `JOINED`, `MESSAGE`, `INVITE`, or `NOTICE` for the mod's own messages), `title()`,
    `body()`, `friendUuid()`, `inviteId()` and `durationMs()`.
  - `notice(String title, String body)`: queues a `NOTICE` toast (an invite that couldn't be
    accepted, say).
  - `acceptInvite(String inviteId, JoinHandler handler)`: asks the launcher; `handler.join(server)`
    or `handler.failed(message)` runs on the bridge thread (or at once on the caller's thread
    when there's no launcher), so always hand it to the client thread.
  - `reply(String friendUuid, String text, BridgeClient.Result result)` and
    `invite(String friendUuid, BridgeClient.Result result)`: a reply to a message, and an
    invite to the server the game is on; `result.done(ok, error)` runs like the join handler.
  - `friends()`: the friends list as the launcher last sent it: `all()`, `online()` (in a game
    first, then by name), `get(uuid)`, `me()` and `lastMessage()` (the last message a friend
    sent: `from()`, `name()`, `text()`). `Friend.where()` says where a friend is in words.
  - `emotes()`: who is playing which emote (below), and `emote(you, emote, now)`: plays yours and
    tells friends; false when it's too soon after the last one.
  - `reportServer(String address)`: the server the game joined, or null when it leaves.
  - `generation()`: goes up whenever cosmetics data or a texture changes, so a mod can reload
    textures only then.
  - `stop()`: on shutdown.
- `com.swoopclient.common.cosmetics.RemoteCosmetics`: the lookup client, on its own daemon
  thread. Batches of up to 64 sorted UUIDs, at most one request a second, answers kept 5
  minutes, each batch's `ETag` kept and sent back as `If-None-Match`. Players not seen for 30
  minutes are forgotten. Textures are fetched once, only from the API's own address, and kept
  on disk by hash. After a failure (offline, 429, 5xx) it waits a minute (longer when a 429's
  `Retry-After` says so, up to 10 minutes) before trying again, without logging each failure.
- `com.swoopclient.common.social.BridgeClient`: connects to the launcher, reconnects every
  5 seconds while `bridge.json` exists, sends nothing but `hello` until `welcome`, and pings
  after 30 seconds of quiet. A request waiting when the connection drops fails with a message.
- `com.swoopclient.common.social.BadgeIcon`: the badge's 8x8 pixels (`argb()`), so every
  version draws the same mark.
- `com.swoopclient.common.social.FriendToasts`: which events become toasts. A friend coming
  online, joining a server (when they share it), a message and an invite. At most one presence
  toast per friend a minute, nothing from the `welcome` snapshot, at most 5 waiting (presence
  toasts are dropped first). Invites stay 30 seconds, the rest 5. `inviteLine(server, cursor, key)`
  is the line under an invite's title on every version.

## Hooks each version's mod adds

Each hook is a small call into `SwoopSocial`; the drawing is the version's own. Mods that
don't have a hook yet simply don't show that part.

1. **Start and stop.** In client init: `social = SwoopSocial.start(gameDir, "swoop-core <mod
   version> (<mc version>)")`. On shutdown: `social.stop()`.
2. **Tick.** Every client tick: `social.tick(System.currentTimeMillis())`, then
   `social.seen(uuids, now)` with the UUIDs of the players in the world and in the tab list
   (not every tick is needed; once a second is plenty). While cosmetics and badges are both
   off, call `social.seeNobody()` instead.
3. **Other players' cosmetics.** In the cape and wings layers (where your own cosmetics are
   drawn today), for players other than you: `social.cosmetics(uuid)`; for each slot the mod
   draws, `social.texture(itemId)`, loaded into a texture once per file and released when
   `generation()` moves on and the file is no longer used. Skip players whose texture is null.
   Respect the Cosmetics module's switch and the server policy (`cosmetics`) as for your own.
4. **The badge.** In the tab list, before the player's name, and in the name tag above
   players' heads: if `social.badge(uuid)`, draw the badge (`BadgeIcon.argb()`, 8x8 at the
   name's height, uploaded once as a texture) and shift the name by
   `BadgeIcon.nameOffset()`. Don't change the name text itself (servers and other mods read
   it).
5. **Friend toasts.** Every frame on the HUD: show `social.nextToast()` in a corner, one at a
   time, for `toast.durationMs()`. On by default, with one switch ("Friend toasts") in
   Swoop Core's settings and "Hide friend toasts while playing" on its page (above). Held
   while the HUD is hidden. An invite's line says how to take it
   (`FriendToasts.inviteLine`): "Click to join <server>" when a screen with a pointer is open,
   "Press <key> to join <server>" when the accept key is set, else "Open chat and click to join
   <server>". Clicking any other friend toast opens the Friends page.
6. **Accepting an invite.** While an invite toast shows, a left click on it in any screen with a
   pointer (chat, the pause menu, an inventory; the toast takes the click, the screen doesn't see
   it), Join on the Friends page, or the accept key opens a prompt (Join / Not now); Join calls
   `social.acceptInvite(toast.inviteId(), handler)`. On `join(server)`, on the client thread:
   leave the current world or server and connect to `server` (the version's own connect screen).
   On `failed(message)`, show it with `social.notice("Couldn't join", message)`. In a world
   without a screen there is no pointer, so the toast tells the player to open chat.
7. **Reporting the server.** When the game connects to a server: `social.reportServer(address)`
   (as typed in the server list); when it disconnects or opens a singleplayer world:
   `social.reportServer(null)`.

8. **Emotes.** The key opens the wheel; picking one calls `social.emote(you, emote, now)`. Every
   client tick, while `emotes()` isn't empty, `emotes().at(uuid, x, y, z, now)` for the world's
   players. After the game has posed a player's model, `emotes().pose(uuid, now, angles)` changes
   its head, arm and leg angles.

### Emotes

Eight, free, the same on every version: Wave, Clap, Point, Facepalm, Shrug, Cheer, Salute and
Dance (`com.swoopclient.common.emote`). The wheel (`cosmetics.EmoteScreen`) takes a click or the
keys 1 to 8, and the game goes on behind it. They only change how the model is drawn: nothing is
sent to the server, so nothing about how you move or fight changes, and **only friends on Swoop see
them**, through the launcher. Players without Swoop see you standing still.

An emote eases in and out, and ends early once its player moves. From first person, yours turns the
camera to face you and back again when it ends. The pose goes on the game's two-legged model
(`EmotePoseMixin`), so armour, held items and 3D skin layers move with it.

Checked in game with two players on one server (the walks below), 2026-12-24: Fabric 26.4.1, and 1.8.9
and 1.7.10 on Legacy Fabric and Forge. On Forge 1.20.1 only the start and the key were checked.

### The Friends page

One small page in Swoop's panel (Right Shift → Friends; also a friend toast's click and the
"Open friends" key), the same on every version (`friendsPage` in each `SwoopSettingsScreen`):

- an invite whose toast is still up, with **Join** (the prompt above);
- the last message a friend sent while the game ran (`Friends.lastMessage()`), with one line to
  answer it: **Send** or Enter calls `social.reply(from, text, result)`;
- the friends who are online (`Friends.online()`: in a game first, then by name) with where they
  are (`Friend.where()`: "On pvp.example.net", "In a game", "In the launcher"), each with
  **Invite** while the game is on a server they aren't on: `social.invite(uuid, result)`.

What the last reply or invite did ("Sent to Rook.", "Invited Rook to pvp.example.net.", or the
launcher's error) shows above the list. Without the launcher, signed out of Swoop, or on a
server that blocked `friendtoasts`, the page says so in one line and shows nothing else.

The launcher also reads "Connecting to <host>, <port>" from the game log for every version,
so Discord and friends see the server even without hook 7; the hook adds leaving the server,
which the log doesn't show.

## Status by version

### Modern: 1.13.2 to 26.4.1 (Fabric and Quilt, NeoForge, Forge)

All eight hooks are in Swoop Core on every node of `mods/modern` (`com.swoopclient.mc.social`,
its mixins in `swoop_cosmetics.mixins.json`), from one source tree with version comments:

| Hook | Where |
|---|---|
| 1. Start and stop | `Social` starts `SwoopSocial` on the first client tick (`"swoop-core 0.1 (<version>)"`); `MinecraftMixin` stops it on exit. |
| 2. Tick | `Social.tick`: `social.tick` every tick, `seen` once a second with the world's players and the tab list, or `seeNobody` while cosmetics and badges are both off. |
| 3. Other players' cosmetics | `Cosmetics.capeFor` and `wingsFor` answer for other players from the lookup, through the same cape hook (`LocalSkinMixin`) and `WingsLayer` as your own. Each texture file is loaded once (`swoop:dynamic/swoop_<slot>_<hash>`) and freed when the lookup's data moves on and nobody in view wears it; each player gets their own wing beat. |
| 4. The badge | While the tab list draws, and on Swoop players' name tags, the drawn name gets a 9-pixel space in front (a bold space and a space, so the game's own layout makes room) and the badge is drawn in it where the game draws the text (`Badges`, `TabBadgeMixin`, `NameTagMarkMixin`, `NameTagDrawMixin`). The name itself isn't changed; a scoreboard line under the name gets no badge. Five drawing eras: 26.x's and 1.21.9's submitted name tags (custom geometry with the name tag's transform), 1.15 to 1.21.8's buffers, 1.13 and 1.14's GL. |
| 5. Friend toasts | Core's notices (`serverapi.Toasts`): up to three at once in the game's toast list through `VanillaToast`, with its slot rules (one line under the title before 1.19.4). Held while the HUD is hidden (F1), and while playing with "Hide friend toasts while playing" on. |
| 6. Accepting an invite | While an invite toast is up (30 seconds), a click on it with a screen open (`ToastClickMixin` on the mouse handler; `VanillaToast` records where the game drew each Swoop toast from the transform in use, `Gfx.origin()`), Join on the Friends page, or the accept key (none by default) opens the game's yes/no screen ("Join Rook on pvp.example.net?", Join / Not now). Join asks the launcher; on `join` the game leaves the world (`Mc.leaveWorld`) and opens its connect screen (`Mc.connect`); a failure becomes a "Couldn't join" toast. |
| 7. Reporting the server | `ServerApiClient.onJoin` reports the address as typed (null in singleplayer); leaving is seen on the tick the world goes away, since the game doesn't always tell the connection's listener when the player quits. |
| 8. Emotes | `cosmetics.Emoting` (the key, the tick, the camera) and `cosmetics.EmoteScreen`; `core.mixin.EmotePoseMixin` at the end of `HumanoidModel.setupAnim`. |

The Friends page is in both panels (`gui.SwoopSettingsScreen`, the Friends section). Toasts sit
in the game's toast list, so there is no placement setting. Forge 1.13.2 was only built and
statically checked: it can't stay on a server without Forge, so the walk can't run there.

Checked with `scripts/modern-social-walk.sh`, 2026-12-22 (Swoop Core alone, offline Fabric
servers of the same version, Paper for 1.13.2). Every run below reached its end with all seven
captures, and the stand-in saw `hello`, the server on joining, `accept_invite`, `null` on
leaving and the server again on rejoining:

| Node | Social walk |
|---|---|
| `26.4.1-fabric`, `1.21.11-fabric`, `1.20.1-fabric`, `1.16.5-fabric`, `1.14.4-fabric`, `1.13.2-fabric` (Legacy Fabric) | All steps |
| `26.4-neoforge` (NeoForge 26.4.0.34-beta), `1.21.1-neoforge` (21.1.268) | All steps |
| `26.3-forge` (66.1.13), `1.20.1-forge` (47.4.29), `1.14.4-forge` (28.2.26, with Swoop's Mixin loader) | All steps |

With the click to accept, the held toasts and the Friends page (2026-12-22), the walk below
passed on `26.4.1-fabric`, `1.20.1-fabric`, `1.14.4-fabric`, `26.4-neoforge` and `1.20.1-forge`:
toasts held while playing, shown once chat opened, the Friends page with the friend on the
server and their message, the stand-in saw both replies and the invite from the page, the click
on the invite's toast opened the prompt, and Join moved the game. The other nodes were built
(dev and release) and, on Fabric, statically checked.

The `core` walk (Swoop Core alone: the modules list now ends `friendtoasts badges`, own cape and
wings drawn) passed on `26.2-fabric`, `1.21.5-fabric`, `1.19.4-fabric`, `1.17.1-fabric`,
`1.15.2-fabric`, `1.20.4-neoforge`, `1.21.8-forge` and `1.16.5-forge`. Every node builds in dev and
release form (`checkSplit`, `checkReleaseJar`, `checkPerformanceSplit`, `checkMixinLoader`), and
`scripts/modern-mixincheck.sh` passes on every Fabric node (1.16.5 reported the full mod's
`PauseScreenMixin` redirect, `require=0`, until the check learned version ranges; see
docs/mod-modern.md).

#### Checking it (modern)

`scripts/modern-social-walk.sh <version> <host:port> <out-dir> [launch options]` with
`PEER_INSTANCE` set: it starts `scripts/modern-social-stub.py` (a stand-in for the launcher's
bridge on port 25649 and for `GET /v1/players/cosmetics` with its textures on port 25648;
`STUB_BRIDGE` and `STUB_HTTP` move them), the
second client (`FriendTest`, walk `socialpeer:`, no bridge, lookup through `-Dswoop.api`) in the
background, then the main client (`ModernTest`, walk `social:`, `mc.core.dev.SocialShots`, dev
builds only), which writes the bridge file before Core's social client starts, as the launcher
would. The stand-in lists `FriendTest` with the badge, the test cape and the test wings, and
`ModernTest` with the badge turned off. The main client:

1. joins, pulls `FriendTest` in front of it with `/tp` and saves `social-front` (the badge on the
   name tag, the wings) and `social-back` (cape and wings);
2. holds Tab and saves `social-tab` (`FriendTest` with the badge, `ModernTest` without: the opt-out
   holds for the local player too);
3. turns "Hide friend toasts while playing" on and sends a reply the stand-in reads as a
   trigger: `FriendTest` joins a server and sends a message. Nothing shows while playing; it
   opens chat and the toasts come in (`social-toast`);
4. opens the Friends page as a click on the message toast does (`social-friends`: `FriendTest`
   on the server, their message with the reply line), sends the reply `walk:invite` from the page
   (the stand-in's trigger for an invite back to this server) and invites `FriendTest` from it;
5. opens chat and clicks the invite's toast (`social-invite`), as the mouse hook passes the click
   on; the prompt opens (`social-prompt`); it answers Join, leaves and rejoins the invite's server
   (`social-joined`);
6. stands `FriendTest` beside it, opens the emote wheel (`social-emotes`) and dances; the stand-in's
   friend answers with the same emote, so both dance (`social-dance`, `social-dance-later`). Once it's
   over the view is back in first person (`social-dance-over`). It kicks `FriendTest` and quits.

### Legacy: 1.7.10 to 1.12.2 (Legacy Fabric and Forge)

All eight hooks are in Swoop Core on every legacy version and loader, built from
`mods/swoop-1.8.9/src` (`com.swoopclient.mc.social`, mixin config `swoop-social.mixins.json`,
plus a Forge 1.7.10 mixin in `mods/swoop-1.7.10/src/forge`):

| Hook | Where |
|---|---|
| 1. Start and stop | `SwoopCore.init` starts `Social` (`SwoopSocial.start(gameDir, "swoop-core 0.1 (<version>)")`); a shutdown hook stops it. |
| 2. Tick | `SwoopCore.tick`: `social.tick` every tick, `seen` once a second with the world's players and the tab list, or `seeNobody` while cosmetics and badges are both off (1.7.10: the world's players; its tab list has names only). |
| 3. Other players' cosmetics | `Cosmetics.capeFor` and `wingsFor` answer for other players from the lookup, through the same cape getter and wings layer as your own. Each texture file is loaded once and released when its file changes or nobody wore it for a minute; each player gets their own wing beat. |
| 4. The badge | While the tab list or a badged player's name tag is drawn, that exact name text is measured 9 pixels wider and drawn 9 pixels to the right, with the badge in front (`Badges`, `SocialFontMixin` on the font, `SocialNameTagMixin`, `SocialTabMixin`). The text itself isn't changed, and a scoreboard line drawn with the name gets no badge. Forge 1.7.10 draws its own tab list (`ForgeBadgeTabMixin`). |
| 5. Friend toasts | `Toasts.show`, the Server API's notice corner: up to three at once, top right, below 1.12's own toasts. Drawn with the HUD, so hidden with it (F1), and over any open screen. Held while playing with "Hide friend toasts while playing" on. |
| 6. Accepting an invite | While an invite toast is up (30 seconds), a click on it in any screen (`SocialScreenMixin` on the screens' mouse input; `Toasts` keeps where it drew each toast), Join on the Friends page, or the accept key (none by default) opens a prompt ("Join them on <server>? You'll leave the world you're in.", Join / Not now). Join asks the launcher; on `join` the game leaves the world and opens its connect screen; a failure becomes a "Couldn't join" toast. |
| 7. Reporting the server | `ServerApiClient.onJoin` reports the address as typed (null in singleplayer), `onDisconnect` reports null. |
| 8. Emotes | `cosmetics.Emoting` (the key, the tick, the camera) and `cosmetics.EmoteScreen`; `cosmetics.mixin.EmotePoseMixin` at the end of `BiPedModel.setAngles`. Core finds out whether the full mod is there from its `swoop.mixins.json`, as Forge makes the options, keys included, before it lists the mods. |

The Friends page is in the panel (`gui.SwoopSettingsScreen`, the Friends section). There is no
setting for where toasts sit.

Checked with `scripts/social-walk.sh` (below), 2026-12-22. The walk with the click to accept, the
held toasts and the Friends page passed on 1.8.9 and 1.12.2 on both loaders and on 1.7.10 on
Legacy Fabric; the rest of the table is from the walk before those, and every legacy jar was
built again with them (`checkSplit`, `checkForgeSplit`, `checkReleaseJar`, `MixinCheck`):

| Version | Legacy Fabric | Forge |
|---|---|---|
| 1.8.9 | Social walk: all steps | Social walk: all steps |
| 1.12.2 | Social walk: all steps | Social walk: all steps |
| 1.7.10 | Social walk: all steps | Social walk: all steps |
| 1.8 | Core walk | Social walk: all steps |
| 1.9.4, 1.10.2, 1.11.2 | Core walk | Core walk |

#### Checking it (legacy)

`scripts/social-walk.sh <version> <loader> <server dir> <work dir>` runs the walk: a Paper
server on port 25610 (offline mode, flat, both players operators), the launcher's side from
`crates/swoop-core/examples/social_stub.rs` (the real `Bridge` for the observer's game folder,
plus a stub of `GET /v1/players/cosmetics` and its textures on port 25611), and two clients in the
background, `SocSubject` and `SocObserver`, each driven by `SWOOP_SOCIAL_SHOTS`
(`mc.core.dev.SocialDevShots`, dev builds only). The stub lists the subject with the badge, the
test cape and the test wings, and the observer with the badge turned off. The observer:

1. finds the subject and puts both players in place with `/tp`;
2. waits for the subject's cape and wings from the lookup and saves `social-1-back`;
3. checks the badges (the subject's on, its own off) and saves the name tag (`social-2-nametag`)
   and a side view (`social-3-side`);
4. holds Tab and saves `social-4-tablist`;
5. turns "Hide friend toasts while playing" on, opens the Friends page (`social-5a-friends`: the
   subject online in the launcher, with Invite) and invites the subject from it; the stub plays
   the subject as a friend: they join the server, send a message, then invite back. It closes
   the page, checks nothing showed while playing, opens chat, and the three toasts come in
   (`social-5-toasts`);
6. clicks the invite's toast (as the screens' mouse hook passes the click on) and saves the prompt
   (`social-6-prompt`), answers Join, leaves the server and joins the invite's (`social-7-joined`);
7. opens the Friends page again (`social-8-friends`: the subject on the server, their message
   with the reply line), sends "on my way" from it (`social-9-replied`);
8. opens the emote wheel (`social-10-emotes`) and dances, and the stub's friend joins in
   (`social-11-dance`, `social-12-dance-later`), then leaves and quits.

Between 4 and 5 it also feeds the Server API the policy message a server sends, turning off
`cosmetics`, `badges` and `friendtoasts`: the cape, wings and badges go, the "This server turned
off" notice names all three (`social-4b-blocked`), and they come back when the policy is lifted.

"Core walk" above is `SWOOP_CORE_SHOTS` with Swoop Core alone: Core loads with the social
mixins and wears your own test cape and wings in a flat world. It doesn't check the badge, toasts
or invites on those versions; they run the same shared code as the walked ones.

The stub's log shows every request the game made: `Server(Some(..))` on joining, `Invite`,
`AcceptInvite`, `Reply`, and `Server(None)` on leaving.
