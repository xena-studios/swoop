# Architecture

How Swoop fits together, and where to put new things. For what the launcher does, see the
[README](../README.md) and [PRODUCT.md](PRODUCT.md); for instances and the Swoop modpack,
[instances.md](instances.md).

Swoop is a Minecraft launcher with an in-game client. A Rust core installs and launches the
game; a Tauri app and a small CLI sit on top of it; the Swoop mods run inside the game; a
Cloudflare Worker provides the few online services.

## Crates

| Crate | Binary | Role |
|---|---|---|
| `crates/swoop-core` | none | The launcher engine, with no UI: versions, loaders, Java, installing and launching, instances and their content, modpacks, accounts, Swoop's API, and the jars Swoop adds to the game. |
| `crates/swoop-cli` | `swoop-cli` (calls itself `swoop`) | A command line over the core, used for testing and scripting. It does what the app does, without a window. |
| `crates/swoop-desktop` | `swoop-desktop` | The Tauri 2 app: holds an `AppState` (the `Dirs`, one `Net`, the running games) and exposes the core to the React app as commands and events. Ships as Swoop, bundled with Raptr's `raptr` as a sidecar for hosting. |

Keep logic in the core. The desktop app turns core calls into commands, reports progress
as events and decides window behaviour; the React app lays things out.

### `crates/swoop-core/src`

| Module | What lives there |
|---|---|
| Installing | `install` (Minecraft plus a loader to files on disk: `install`, `install_version`, `install_instance`), `version` (Mojang's version JSON, OS rules, merging a loader profile onto vanilla, platform overrides from `overrides/`), `loader` (Fabric, Legacy Fabric, Quilt, Ornithe, Babric: builds and profiles), `liteloader`, `forge` (Forge and NeoForge installers, legacy and modern), `java` (managed Azul Zulu runtimes), `javas` (the Java manager: managed and found Javas), `net` (HTTP with retries, hashes, parallel downloads, atomic writes), `os`, `lock`. |
| Launching | `launch` (the command line, per-launch natives), `jvm` (GC flags and memory advice), `hooks` (per-instance overrides: Java, wrapper, env, pre-launch and post-exit commands, window size), `process` (a game or command with everything it started, as one thing to stop), `native` (Linux GameMode, MangoHud, GPU and system GLFW/OpenAL switches), `dock` (how a running game shows in the Dock, Cmd-Tab and title bar), `startup` (the watchdog for a game that hangs before its first frame), `safety` (the crash safety net that turns off a Swoop module that crashed). |
| Instances | `instance` (`instance.json`), `profile` (group, notes, play time, launch overrides, account, modpack link), `components` (the Version tab: extra libraries, jar mods, version patches), `gamefiles` (worlds, datapacks, screenshots, logs), `servers` (`servers.dat`), `nbt`, `options` (`options.txt` across versions), `trash` (deleting to the system's bin). |
| Content and packs | `content` (Modrinth mods, resource packs and shaders: planning, installing, updating), `libraries` (library mods named only in a jar's own metadata), `conflicts`, `roles` and `data/roles.json` (what well-known mods do and their equivalents per loader), `essentials` (Swoop Essentials: the performance mods per version and loader), `mrpack` (`.mrpack` install and managed updates), `modpacks/` (CurseForge, FTB, ATLauncher, Technic), `discover` (browsing sites other than Modrinth), `exchange` (importing from and exporting to other launchers), `carryover` (copying a setup to another version, and linked settings), `swoop_pack` (the Swoop modpack), `join` and `ping` (join by address). |
| Swoop's own jars | `compat` and `compat/` (the Swoop mods and the Java agent, embedded and added at launch), `downloads` (the same jars and packs as downloads for other launchers). |
| Accounts and online | `auth` (offline and saved Microsoft accounts), `msa` (Microsoft device-code sign-in), `secrets` (the OS keychain, or an owner-only file), `cloud` (Swoop's API: sign-in and the skin gallery), `friends`, `presence` (the presence WebSocket), `bridge` (the loopback socket between the launcher and a running game: friend events in, invite accepts and replies out; the server read from the game's log), `skins` (the Wardrobe), `cosmetics` (the catalog, syncing with the cosmetics service, buying). |
| Data folder | `paths` (`Dirs`), `prefs` (launcher-wide preferences, moving the data folder), `settings` (`settings.json` and the instance commands the player has allowed, shared by the app and the CLI). |

`lib.rs` re-exports the common entry points (`install`, `prepare`, `launch`, `Dirs`, `Net`,
`Loader`, `AccountStore`) and defines `Event` (`Stage` or `Progress`) and `Reporter`, the
callback every long-running call reports through.

### `crates/swoop-cli/src`

| Module | What lives there |
|---|---|
| `main.rs` | Argument parsing (clap) and the basic commands: `loaders`, `login`, `accounts`, `logout`, `install`, `launch` (with `--dry-run`), `ping`, `join`, `new`, `import`, `downloads`. |
| `power.rs` | `swoop instance`, `java`, `prefs` and `accounts switch`. |
| `mods.rs`, `modpack.rs`, `pack.rs` | Instance content, modpacks from every site, and the Swoop modpack and `swoop core <instance> on\|off`. |
| `carry.rs`, `components.rs`, `files.rs` | `carry`, `essentials` and `link`; the components editor; worlds and the server list. |

## The desktop app

| Where | What lives there |
|---|---|
| `crates/swoop-desktop/src/main.rs` | Startup, `AppState`, and the core commands: versions, instances, `play`, `stop`, `ping_server`, `join_server`, accounts. Every command is registered in its `generate_handler!` list. |
| Feature modules | `create` (the instance creator), `content`, `discover`, `modpacks`, `swoop_pack`, `carry`, `components`, `power` (the power-user layer: import/export, overrides, Java, preferences, the data folder, worlds, logs), `skins`, `cosmetics`, `cloud`, `friends`, `host`. Each is a thin layer over its core module. |
| Around the app | `runs` (what each instance is doing; every install goes through its `Work`, so it can be cancelled and always ends), `process` (stopping a game with everything it started), `approval` (the system dialog before an instance's own commands run), `runtime` (the window while a game runs, quitting while one runs, crash notices, game log backlogs), `updater` (Tauri's updater, stable and beta channels), `links` (`swoop://` links), `menu` (the macOS menu bar and Dock menu), `discord` (Rich Presence over Discord's local IPC), `logs` (turns old versions' log4j XML into text), `raw` (files as the raw request body). |
| `tauri.conf.json`, `capabilities/` | Window, CSP, bundle targets, the `swoop` deep-link scheme. `tauri.sidecar.json` adds `binaries/raptr` to a bundle. |
| `web/apps/app` | The React app (TanStack Router and Query, Tailwind): `router.tsx` and `routes/` (home, library, instance, creator, mods, carry, host, wardrobe, store, settings, …), `components/`, `lib/`. |
| `web/packages/tokens` | `@swoop/tokens`: colours, fonts, radii and spacing, shared by the app and the site. |

### Calling Rust from the app

`web/apps/app/src/lib/swoop.ts` is the app's door to Rust. Its `Commands` interface types
each command's arguments and result; `call(command, args)` invokes it, and `on(event,
handler)` listens to an event. A failure rejects with Rust's message (commands return
`Result<T, String>`). A `bytes` argument goes through `invokeBytes`: the file is the raw
request body and the other arguments travel URI-encoded in a `swoop-args` header
(`raw.rs`), so a large modpack never becomes a JSON array of numbers.

A command that touches the disk or starts a process is `async` or `command(async)`, never a
plain `command`: those run on the main thread and would freeze the window. One that reads,
changes and saves a file holds `one_at_a_time()` meanwhile.

**Closing and quitting.** Closing the window never ends anything: a game or an install
carries on, and Swoop quits by itself when an install ends with the window closed. Quitting
(the macOS menu) drops installs, but with a game running Swoop only goes out of sight, and
quits once the game closes. Opening its window again takes the quit back.

Feature libraries (`power.ts`, `content.ts`, `carry.ts`, `discover.ts`, `modpacks.ts`,
`friends.ts`, `skins.ts`, `cloud.ts`, `cosmetics.ts`) wrap their own commands the same
way. `queries.ts` holds the TanStack Query options for every read; `live.ts` keeps a small
store of what each instance is doing (installing, running, its log), fed by events, since
those values change too often for the query cache.

Events the desktop app emits: `progress` (an install's stage and counts), `game-state`
(`installing`, `running`, `stopped`, with the exit code), `game-log`, `game-crash`,
`instances-changed`, `content-progress`, `power-progress`, `carry-done`, `join-link` and
`launch-link` (a `swoop://` link is waiting; `take_join_link` and `take_launch_link` hand it
over, once), `app-update`, `friends` and `friends-self`, and
`raptr-closed`. Menu items that need a screen reach the page as a `swoop:menu` DOM event.

### Loading screens

Only Play is in the first file the window loads. `router.tsx` loads every other screen's code
when it's opened, and keeps the current screen (or the splash) up until it's there; once the
app has started, `preloadScreens` fetches them all in the background. What a screen's address
may carry is checked in `routes/search.ts`, apart from the screen itself.

### The fake backend

Outside Tauri (`pnpm app`), or with `?fake` in the URL, `call` and `on` go to fakes instead:
`lib/fake/app.ts` (a few instances, a pretend install and game log, servers, modpacks) and one
fake per feature beside it, named after the module it answers for (`lib/fake/power.ts` for
`lib/power.ts`); `lib/fake/gallery.ts` has their pictures. `lib/fake/lazy.ts` loads them on
first use. The desktop app's build leaves them out, and `?fake` does nothing there:
`VITE_FAKES` (vite.config.ts) is on in the dev server, in the tests, and in builds made with
`SWOOP_DEMO=1`, as the site's demo is. Every screen can be built and tested without Rust; a new
command needs an answer in the matching fake.

## Installing and launching

`install_instance` (`install.rs`) turns an instance's version and loader into an
`Installed`:

1. Take the install lock for that Minecraft version (`lock::install`).
2. Read the version JSON from Mojang's manifest (cached under `meta/`; for a version that's
   already there the manifest is asked for once a day). For Fabric, Legacy Fabric and Quilt,
   get the loader profile from its meta server (kept, since a build's profile doesn't change)
   and merge it onto vanilla (`version::merge`); for Forge and NeoForge, read the installer
   (`forge::prepare`). Then apply the instance's components.
3. Get the Java to run, alongside the files of step 4. The player's own is used as it is;
   Swoop's (`java::ensure`: Azul Zulu, checked against Azul's SHA-256, in
   `java/zulu-<major>/`) is only downloaded when it's the one that runs.
4. Download the client jar, the libraries (with Apple Silicon and Linux arm64 replacements
   from `version::platform_overrides` and `platform_additions`), the Log4Shell config and the
   assets, all checked by SHA-1, into the shared `versions/`, `libraries/` and `assets/`.
5. For Forge-style loaders, run the installer's processors, still holding the lock.

An instance without a loader build of its own gets the recommended one, and keeps it:
`loader_version` is saved in `instance.json` after the first install, along with
`recommended_loader`, which tells it apart from a build the player chose. Picking
"Recommended" in the Version tab clears it, and the next launch takes that day's build.

Mod loaders: Legacy Fabric for 1.3.1 to 1.13.2 and Fabric from 1.14 are Swoop's own
family; Quilt, Forge, NeoForge and vanilla are also supported (`loader.rs`). So are three for
old versions, without Swoop in game: Ornithe (1.14.4 and older), Babric (Beta 1.7.3) and
LiteLoader (1.8 to 1.12.2, `liteloader.rs`). An Ornithe mod only runs on the generation of
Ornithe's names it was built for, so Swoop reads that from the jars in `mods/`
(`loader::ornithe_generation`). Babric gets Java 17, which StationAPI needs.

Not supported, and why: Rift (the server with its Mixin build is gone), LiteLoader before 1.8
(so is its download server), BTA (a game of its own), and OptiFine as a loader (its download
page is the only source; its jar works as a Forge mod).

`launch::prepare` builds the command. Each launch extracts natives into a folder of its own,
`natives/<version>/run-<pid>-<time>-<n>`, so two games of one version (or the app and the
CLI) never extract over each other; `NativesGuard` removes it when the game exits, and
`clean_stale_natives` (at startup and before each launch) clears folders older than six
hours. Old versions with virtual or `map_to_resources` assets get them copied out.

The desktop's `start_game` (`main.rs`) does the rest: signs the account in
(`msa::account_to_play`, or offline), installs and syncs cosmetics, all at the same time, adds the instance's memory and JVM arguments
(`profile::memory_mb`, `profile::jvm_args`) and its Swoop layer, applies the overrides
(`power::prepare_launch`), spawns Java, streams its output as `game-log`, and on exit runs
the post-exit command, the crash safety net and the startup watchdog's verdict.

**Java selection** (`power::prepare_launch`, `hooks::resolve_java`): the instance's custom
Java path if set, else a managed Java of the major it names, else the player's default for
that major (`prefs.json` `java_defaults`), else Swoop's managed Zulu.

**Locks** (`lock.rs`, files in `locks/`). `install-<version>.lock`: one install of a
Minecraft version at a time, in this process (an in-memory mutex) and across processes (a
file lock), because libraries, assets and Forge's work folder are shared.
`run-<hash>.lock`: held while an instance's game runs, from the app or the CLI, so neither
deletes or renames it underneath the other; the OS releases it if the launcher dies.
`data_in_use` checks both, with `Busy`, before the data folder is moved.

## Instances and content

An instance is a folder in `instances/<name>/` that is also the game directory (unless an
override points elsewhere: `hooks::game_dir`). `instance.json` holds the basics (version,
loader, memory, icon, `source`, the Swoop layer) with the `profile` fields flattened in;
every newer field is optional, so older instances still load.

- **Content.** `content.rs` installs from Modrinth with required dependencies, warns about
  conflicts (`conflicts.rs`) and adds library mods that only a jar's metadata names
  (`libraries.rs`). What Swoop installed is recorded in `swoop-content.json`; files dropped
  in by hand are matched to Modrinth by hash.
- **Modpacks.** Every site's pack becomes an `mrpack::Pack` (`modpacks/mod.rs`), and the
  `.mrpack` code installs and updates it, recording the managed pack in `.swoop-pack.json`
  so an update removes what the previous version installed and keeps the player's own files.
  CurseForge needs an API key: the player's own, else Swoop's proxy, else a key built into
  the release (`modpacks/curseforge.rs`, `Access`). A CurseForge mod that can't be fetched is
  listed for the player to download.
- **Imports and exports** (`exchange.rs`): Prism and MultiMC folders or zips, CurseForge app
  instances and modpack zips, ATLauncher instances and the official launcher's profiles.
  Exports are `.mrpack`, CurseForge zip or Prism zip. Other launchers' files are only read.
- **Carry-over** (`carryover.rs`): `plan` lists what happens to each mod and setting when a
  setup moves to another Minecraft version (carried, converted, replaced by a mod that does
  the same job, or left out), using `roles.json` and `options.rs`. Linked instances keep
  settings in sync (`linked-settings.json`).
- **Join by address** (`join.rs`, `ping.rs`): ping, pick version and loader from the
  server's `swoop` field or its protocol number, make a per-server instance, install the
  server's pack after the player confirms it, and launch. `join_server` checks the pack's
  SHA-1 against the one the player saw. For a `swoop://join` link the player first agrees to
  the address, then `inspect_join` asks the server and shows where its pack comes from, and
  only then is the pack downloaded (`plan_link`, which takes only `https`).
- **The Swoop modpack** (`swoop_pack.rs`): one pack per game version and loader, built
  from `roles.json` and Swoop's jars, installed like any managed `.mrpack`.

## The Swoop mods

`mods/` is one Gradle build for the legacy versions (`swoop-1.8.9`, and `swoop-1.7.10` to
`swoop-1.12.2` rendered from its sources), `swoop-common`, `swoop-agent` (a Java agent
that patches LWJGL for the arm64 GLFW on macOS) and the beacons. `mods/modern` (Stonecutter,
JDK 25) builds every node from 1.14.4 to 26.4.x for Fabric, Forge and NeoForge, and
`mods/beacon-fabric` the Fabric server beacons. Each version splits into **Swoop Core**
(`swoop_core`: settings, the server API and, where no other mod does that job, the
performance modules; safe in any modpack) and **Swoop** (`swoop`: HUD, menus, title screen).
The resource pack in `packs/swoop` is built by `packs/swoop/tools/build.py` and goes
inside the mod jar.

`scripts/sync-mods.sh` builds the pack and all of the mods, copies the client jars into
`crates/swoop-core/src/compat/` and the beacons into `crates/swoop-desktop/assets/`. Run it
after changing anything in `mods/` or `packs/`. The jars mostly hold the same files, so
`build.rs` stores each distinct piece once (131 MB of jars becomes about 17 MB) and
`compat.rs` joins the pieces back into the exact jar. `build.rs` also works out which game
version and loader each jar is for from its file name; its `COVERS` list has the jars that run
on more than their own version. At launch they're written to
`<data>/compat/` and added by JVM argument: `-Dfabric.addMods` (Quilt: `-Dloader.addMods`)
for Fabric-style loaders, `-javaagent` for the agent. Forge and NeoForge have no `addMods`,
so the launcher keeps copies in the instance's `mods/` (`sync_mods_folder`). Which jars load
follows the instance's `SwoopLayer`: `Full`, `Core` (managed modpacks by default) or `Off`.

**The server protocol** ([server-protocol.md](server-protocol.md), MIT): servers advertise
their client setup in a `swoop` field of the status ping (game, loader, pack with SHA-1),
and talk to Swoop in game over the `swoop:main` plugin channel. The **Swoop Beacon**
implements it: `swoop-beacon` (Paper), `swoop-beacon-velocity`, `swoop-beacon-bungee`
and `beacon-fabric`, sharing `beacon-core` (all MPL-2.0). The desktop app embeds the Paper
and Fabric beacons (`host::beacon_plugin`, `beacon_fabric_mod`) so the Host screen can
install them.

## Host: Raptr as a guest engine

Swoop hosts servers with Raptr's engine. `scripts/sync-raptr.sh` builds `raptr` from a
Raptr checkout into `crates/swoop-desktop/binaries/raptr-<target triple>`, and bundles carry
it as a sidecar. `host.rs` finds it (`raptr_bin`: `SWOOP_RAPTR_BIN`, beside the executable,
or the dev copy) and connects through `raptr proxy`, which joins stdin and stdout to the
control socket of whoever owns Raptr's data folder. If nobody does, it starts
`raptr serve --guest swoop`, detached, logging to `<data>/logs/raptr-guest.log`. If the
Raptr app opens later, the guest hands its servers over and exits; `raptr-closed` fires and
the page reconnects.

The Rust side only carries lines (`raptr_connect` with a Tauri channel, `raptr_send`). The
page speaks the protocol itself: `web/apps/app/src/lib/raptr.ts` runs `@raptr/protocol`'s
`LineTransport` and `RaptrClient`, and uses the package's `FakeEngine` outside Tauri.
Nothing connects until the Host screen asks. `web/packages/raptr-protocol` is a vendored
copy of Raptr's `web/packages/protocol`: don't edit it here; run
`scripts/sync-raptr-protocol.sh` after it changes in Raptr.

## Online services

`web/apps/api` is Swoop's API (`api.swoopclient.com`): Hono on Cloudflare Workers, with D1
for records, R2 for skin pictures and a `PlayerPresence` Durable Object per player. Its
routes (`src/routes/`) are `auth`, `skins`, `friends`, `presence`, `cosmetics` (ownership,
equipping, the public lookup of other players' cosmetics and badges), `webhooks` (PayNow),
`curseforge` (a rate-limited proxy that adds Swoop's key) and `admin`; `cleanup.ts` runs
hourly. The
contract is [swoop-api.md](swoop-api.md).

Signing in uses the key pair Mojang gives each player: the API hands out a challenge, the
launcher signs it with that key, and the API checks the signature and Mojang's on the key, so
the Minecraft token never reaches Swoop's API (`cloud.rs`). Requests carry a bearer token, never
a cookie. The launcher calls the API from Rust; session tokens stay there and the web view
only sees who is signed in.

`web/apps/site` is the website (Astro and Starlight): home, download, changelog, news, store
and legal pages, and docs. `src/data/mods.json` is a copy of `swoop downloads --json`
(`downloads.rs`); a test fails when it's out of date.

## The data folder

`paths::Dirs`. `$SWOOP_HOME` if set; else the OS data folder plus `Swoop`
(`~/Library/Application Support/Swoop` on macOS, `%APPDATA%\Swoop` on Windows,
`~/.local/share/Swoop` on Linux), unless the player moved it in Settings, in which case
`location.json` in the default folder points at the new one (`prefs::data_root`,
`prefs::move_data`). Shared files are stored once and used by every instance.

```
instances/<name>/      an instance: game files, instance.json, swoop-content.json,
                       .swoop-pack.json, .swoop-update/ (a pack's files while they
                       download), components/ (components.json, libraries/,
                       jarmods/), config/swoop*.json, swoop/ (session.json, cosmetics.json,
                       bridge.json while the game runs, cache/cosmetics/ for other players')
versions/ libraries/ assets/   Minecraft's shared files (assets: indexes/, objects/,
                       virtual/, log_configs/)
meta/                  cached metadata: version_manifest_v2.json, versions/, loaders/
java/zulu-<major>/     managed Java runtimes
natives/<version>/run-*/   one launch's natives, removed when it exits
compat/                Swoop's jars and the agent, written at launch
locks/                 install-<version>.lock, run-<hash>.lock, settings.lock
packs/<sha1>.mrpack    servers' packs, cached by hash
cache/                 built jar mods, ATLauncher's pack list, files picked by hand
settings.json          the desktop app's settings (offline name, active account, recent
                       servers, Discord, theme, update channel); one that couldn't be read is
                       kept as settings.json.bad
prefs.json             core preferences (downloads, proxy, Java per major,
                       default memory and JVM arguments, CurseForge key)
accounts.json          saved Microsoft accounts: name and UUID only
offline-accounts.json  saved offline names
cloud.json             Swoop API sessions, without their tokens
secrets.json           only without a system keychain: the tokens, owner-only
approved-commands.json instances' own commands the player has allowed
linked-settings.json   instances that keep settings in sync
profiles.json          the in-game Swoop profiles, shared by every instance
skins/                 the Wardrobe's library
cosmetics/             remote/<uuid>.json (what the service says a signed-in account
                       owns and wears), assets/<sha256>.png
icon/instances/        Dock icons drawn for running instances
launch-key             this install's key for swoop:// launch shortcuts
logs/                  the launcher's logs, diagnostics.txt, raptr-guest.log
```

**Secrets** (`secrets.rs`). Microsoft refresh tokens and Swoop API session tokens live in
the OS keychain (services `com.swoopclient.accounts` and `com.swoopclient.cloud`, keyed by
UUID). Without one (Linux with no Secret Service), or with `SWOOP_SECRETS_FILE` set, they go
in the owner-only `secrets.json`. So does each account's Minecraft access token, with the time
it runs out (`com.swoopclient.minecraft`): a launch uses it while 12 of its 24 hours are left,
and otherwise refreshes the sign-in. Removing an account deletes its tokens, and so does a
refresh Microsoft turns down.

**Playing without a connection** (`msa::account_to_play`). When a refresh gets no answer at
all, a saved account still starts the game, under its own name and UUID and with no token, so
only singleplayer and offline-mode servers work. A refused sign-in or an error from the
service doesn't start the game.

### Versions and migrations

The data folder has no format number. Changes stay readable by being additive: new fields in
`instance.json` (and the flattened `profile`), `prefs.json` and `settings.json` are optional
with defaults. In `prefs.json` and `settings.json` a value that can't be read falls back by
itself and stays in the file, and a file that can't be read at all is kept as `<file>.bad`
(`settings::update_file`). The migrations that exist run on load or at startup:

- **Tokens into the keychain** (`auth.rs`, `cloud.rs`). A refresh token or session token
  still in `accounts.json` or `cloud.json` is moved to the keychain on load, and the file is
  saved without it.
- **Natives layout.** `clean_stale_natives` removes natives extracted straight into
  `natives/<version>/` by builds before per-launch folders.

## Where to add things

| To add | Do this |
|---|---|
| A core feature | Logic in the module that owns the data in `crates/swoop-core/src` (a new module goes in `lib.rs`). Report long work through a `Reporter`. |
| A desktop command | A `#[tauri::command]` in the matching `crates/swoop-desktop/src` module, registered in `generate_handler!` in `main.rs`; its types in `Commands` in `lib/swoop.ts` (or the feature's `lib/*.ts`), and an answer in the matching fake. |
| An event | `app.emit` in Rust, its payload type in `Events` in `lib/swoop.ts`, and the fake's `emit` if screens rely on it. |
| A screen | A file in `web/apps/app/src/routes/` and a route in `router.tsx`; reads go through `lib/queries.ts`. |
| A CLI command | A variant of `Cmd` in `crates/swoop-cli/src/main.rs`, or a subcommand in the module for its group. |
| A modpack site | A module in `modpacks/` that turns a pack version into an `mrpack::Pack`, wired into `modpacks/mod.rs` and, for browsing, `discover.rs`. |
| A role or Essentials mod | `crates/swoop-core/src/data/roles.json`, then `scripts/verify-roles.py` to check it against Modrinth and refresh `roles-verified.json`. |
| A Swoop mod version | A node in `mods/modern` (or a legacy folder), copied by `scripts/sync-mods.sh`. If it runs on more than its own version, a row in `COVERS` (`crates/swoop-core/build.rs`). |
| A setting stored on disk | An optional field with a default in `prefs.rs` (core) or `Settings` in the desktop's `main.rs` (app only), so older files still load. |
| An API route | A file in `web/apps/api/src/routes/`, mounted in `src/index.ts`, and documented in [swoop-api.md](swoop-api.md). |
