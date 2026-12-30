# Swoop 0.1

The plan for Swoop's first public release: what's in it, what isn't, what "ready" means, and the
order to get there. 0.1 is a **beta**: feature complete for its scope, stable enough for people
to play on every day, and honest about what's still missing.

## Status (updated by the coordinator)

| Milestone | State |
|---|---|
| M1 Finish in-flight work | Done |
| M2 Feature freeze and gaps | Coherence pass done; remaining gaps need a person or outside accounts (Microsoft sign-in, Windows/real Linux desktop, drag-and-drop, playit, signed updates) |
| M3 Hardening | Done: security review, accessibility pass, docs pass, clean benchmarks (1.8.9 ~6.5x vanilla in the town scene; 26.4 level with Prism + FO, faster start, less memory) |
| M4 Release candidate and beta | Blocked on the owner: see docs/OWNER-TODO.md |
| M5 0.1.0 | After M4 |

## What 0.1 is

Someone can download Swoop, sign in with Microsoft, and within a couple of minutes be playing
1.8.9 PvP or a modern version with good performance, their own HUD, and their friends' server,
on macOS, Windows or Linux. A power user can import their Prism setup and keep full control.
A server owner can host with Raptr or add Swoop Beacon to their own server.

## Scope

### In 0.1

**Launcher**
- Install and launch every version: releases from 1.3.1 on Fabric, Legacy Fabric, Quilt and
  vanilla, and older versions, Beta, Alpha and Classic as vanilla. Forge and NeoForge ship if they pass the test matrix; otherwise they ship marked
  "Experimental" (a setting) rather than hold the release.
- Microsoft sign-in (needs Mojang's approval: see Blockers), offline names once an account
  that owns the game has signed in, several accounts.
- Instance creator, library with covers, groups, instance settings with an Advanced section,
  Java manager. A setup screen the first time Swoop opens (account, then Java and Minecraft).
- Mods browser and per-instance content, `.mrpack` import and export, import from Prism, MultiMC,
  CurseForge and the official launcher.
- Instances from the Swoop modpack, any modpack, vanilla or custom (docs/instances.md); the Swoop
  pack per version (Sodium family on modern, Swoop's own on 1.8.9); Swoop Core switch.
- Ornithe, Babric and LiteLoader for old versions.
- A Playing page while the game runs, Stats, and memory and settings suggested for the computer.
- Copy setup to another version.
- Join by address, `swoop://join` invite links, recent servers.
- Host tab powered by Raptr: create, share, console, files, players, backups, client features.
- Wardrobe (signing in with Microsoft signs in to Swoop): skin library, skin editor, Microsoft skin and cape changes, 3D viewer.
- Wardrobe cosmetics, and the community gallery for sharing skins (moderated: `ADMIN_UUIDS` must
  be set before uploads open).
- Store: the Winter Collection, bought through PayNow in the browser or with Swoop Coins.
- Friends: requests, who's online, messages and party invites.
- News, Discord presence, crash notice with safety net, in-app updates, macOS menus and About.

**Swoop mod**
- 1.8.9 (as Swoop Core + Swoop, like modern): everything built so far (HUD and editor with styles, Better F3, PvP and visual tweaks,
  menus and layouts, waypoints, Server API with Lunar and Badlion support, 3D skin layers,
  themes, the Swoop resource pack, performance modules including the new renderer if it passes
  its gates).
- The Swoop modpack on Fabric and Quilt; NeoForge, modern Forge and Forge 1.8.9 variants ship in
  0.1 if they pass the gates, otherwise in 0.1.x (the mod is built multi-loader from one codebase).
  Forge 1.8.9 is built and verified with SkyHanni, NotEnoughUpdates and Patcher
  (docs/forge189-status.md). With OptiFine installed, Swoop's performance modules and renderer
  stand aside.
- Profiles: saved sets of Swoop settings, switched manually or automatically per server, shared
  across instances (docs/instances.md).
- 1.7.10 (Legacy Fabric and Forge 10.13.4.1614): the same Swoop Core and Swoop as 1.8.9, less 1.7
  animations (1.7.10 animates that way) and with the hat as the only 3D skin layer (1.7.10 skins
  are 64x32). Swoop's performance modules on Legacy Fabric; the Forge pack adds Angelica and ArchaicFix
  instead (docs/legacy-versions.md, docs/perf.md).
- 26.4 and 1.20.1: settings, HUD and editor, Better F3, Server API, menus, waypoints, the tweaks
  that apply, 3D skin layers, the modern Swoop pack. Works alongside Fabulously Optimized.

- Cosmetics, the Swoop badge, and friends in game (docs/cosmetics.md, docs/core-social.md).

**Servers**
- Swoop Beacon for Paper/Spigot (1.8.8 to latest), Velocity, BungeeCord/Waterfall, and Fabric
  (26.1 to 26.4, 1.21.11 and 1.20.1, plus the other `mods/beacon-fabric` builds). The release
  workflow attaches every one (docs/RELEASING.md). Server protocol v1 frozen and documented
  (MIT, `docs/server-protocol.LICENSE`).

**Web**
- swoopclient.com live: home, download, docs, news, privacy, legal.

### Stretch for 0.1 (ships if ready, otherwise 0.1.x)

- Publishing the Swoop modpack on Modrinth (the pack itself is in 0.1: it's what Swoop profiles install).
- Published benchmark against Prism + Fabulously Optimized and other clients.

### Not in 0.1

- The renderer on versions other than 1.8.9.
- Windows on ARM and Linux on ARM builds.

## What "ready" means (release gates)

Every gate must pass for the release candidate.

| Area | Gate |
|---|---|
| Build | CI green on macOS (arm64 and x64), Windows x64 and Linux x64: Rust fmt/clippy/tests, web checks and builds, Gradle builds and tests, the dev-hook check, the launcher smoke tests. |
| Platforms | The manual test matrix below passes on macOS 13+ (Apple Silicon and Intel), Windows 10 and 11, Ubuntu 24.04 and Fedora 40. |
| Stability | No known crash on the main paths. Two weeks of closed beta with no crash or data-loss bug left open. |
| Performance | 1.8.9: Swoop's modules beat vanilla on the benchmark at every run, and the pixel check passes. Modern: Swoop with Essentials is at least level with Prism + Fabulously Optimized on the same machine and scene. Launcher idle memory measured and published in the notes. |
| Security | OS keychain for account tokens. Every `swoop://` link and every server pack confirms before installing. Pre-launch and wrapper commands confirm on first use. Third-party skills/scripts not shipped. Dependency audit (cargo-deny, pnpm audit) clean or justified: both run in CI (`pnpm audit --prod` blocking; the development-only `ws` advisory under wrangler/miniflare is reported only). Releases build from lock files, Raptr from a pinned commit, signing only on `v*` tags behind the `release` environment. |
| Privacy | No telemetry. Privacy page matches what the app actually contacts. Diagnostics strip usernames. |
| Legal | Licences in the repo and installers (AGPL-3.0 `LICENSE` and `THIRD-PARTY-NOTICES.txt` in every installer; MPL-2.0 beacon; MIT protocol in `docs/server-protocol.LICENSE`), third-party notices generated (npm packages, fonts, Swoop's and raptr's crates, Mixin and ASM in the Forge jars), Mojang trademark notice and artwork credit in the app and site, Mojang art loaded at runtime only. |
| Signing | macOS signed and notarized, Windows signed, updater key set and an update tested from 0.1.0-rc.1 to rc.2. |
| Docs | Getting started, supported versions, server owners (Beacon + protocol), FAQ, releasing, all matching what ships. |
| Copy | Plain wording everywhere (no slogans), every status label honest. |

### Manual test matrix

On each platform: fresh install → Microsoft sign-in → create 1.8.9 → play and join a test
server → HUD edit → create 26.4 with Essentials → install a mod from the browser → import a
`.mrpack` → copy setup 26.4 → 1.20.1 → host a Paper server and join it from a second machine via
an invite link → update the app → uninstall leaves no stray processes.

## Blockers outside the code

The steps for each are in `docs/OWNER-TODO.md` (same order).

| Blocker | Owner | Needed for |
|---|---|---|
| CI variables and secrets that wait on the rows below | Zachary | Release builds |
| Signing secrets in the GitHub `release` environment | Zachary | Signed release builds |
| Updater signing key, generated outside the repo (`~/.tauri/swoop-updater.key`) | Zachary | In-app updates |
| Apple Developer ID + notarization, Windows signing | Zachary | Installers that don't trip OS warnings |
| Mojang approval of the Azure app ID | Zachary (form submitted 2026-12-23, waiting on Mojang) | Microsoft sign-in, skins, online-mode servers |
| `ADMIN_UUIDS` for the API (the site and API are live since 2026-12-23) | Zachary | Gallery uploads, and reviewing reports |
| CurseForge API key, then `wrangler secret put CURSEFORGE_API_KEY` after the API deploy | Zachary | CurseForge search and installs through Swoop's proxy |
| Manual test matrix on every platform (above) | A person per platform | The Platforms gate |
| Modrinth account/token | Zachary | Standalone modpack (stretch) |

## Milestones

### M1: Finish what's in flight
The work running now: 1.8.9 renderer, modern Swoop mod (26.4, 1.20.1), Forge/NeoForge/Quilt,
Prism-level power features, copy setup and Essentials profiles. Then the queued items that 0.1
needs: the modern benchmark against Prism + Fabulously Optimized.

Exit: each item merged on `main` with its tests passing and its report's "not verified" list
either verified or moved into M2's gap list.

### M2: Feature freeze and gaps
No new features. First, the **coherence pass** from `docs/ux-plan.md`: one navigation, one word
for instances, a first-run flow, jargon off the basic paths, overlapping
features merged. Then: Close the known gaps (current list below), turn on CI in the real repo, and
run the matrix on Windows and Linux for the first time.

Known gaps to close (from the agents' reports):
- (Done) Account tokens in the OS keychain instead of `accounts.json` (`keyring`, with a 0600-file
  fallback where no keychain exists).
- Microsoft sign-in, skin and cape changes end to end (after Mojang approval).
- Windows and Linux: first real runs of the launcher, mod, Host tab and installers. Linux
  has had a first headless run in Docker (docs/linux-test.md): tests, smoke, 1.8.9 and 26.4.1
  Swoop packs to the title screen on amd64 and arm64, `.deb`/AppImage build and start. Still
  open from it:
  - (Done) Swoop pack 1.20.1 lacked Cloth Config, which More Culling 0.24.6 requires only in
    its `fabric.mod.json`. Libraries mods require in their own metadata (`fabric.mod.json`,
    `quilt.mod.json`, `mods.toml`) are now added wherever Swoop installs mods
    (`libraries.rs`): the planner reads each mod's jar (cached, hash-checked), so `mods add`,
    Essentials, carry-over and Swoop pack generation include them, and `.mrpack` installs
    add what a pack forgot. The 1.20.1 pack (in the launcher and as `.mrpack`) now has
    Cloth Config 11.1.165 and reaches the title screen (macOS).
  - (Done) 26.x hanging when neither Vulkan nor OpenGL can start: a launcher-side startup
    watchdog (`startup.rs`, desktop app and CLI) follows `logs/latest.log` and stops the game
    when both backends failed (or "No supported graphics backend was found") and it hasn't
    exited 15 s later, or when the log is silent for 10 minutes before the first frame
    (`startup_stall_secs` in prefs.json, 0 = off); the crash notice says "The game couldn't
    start its graphics…". 26.x exiting with code 0 after that error now shows the notice too.
    Checked with the real 26.4.1 messages (SDL's dummy driver on macOS, where the game exits)
    and a stand-in hung process; the Xvfb hang itself wasn't re-run.
  - Still to do by hand: a real desktop (GPU, audio, Wayland), Fedora, sign-in, Host tab with
    the sidecar, installing the `.deb`, the app's 840 px window width under Xvfb.
- Drag-and-drop in the packaged app (needs a person: it's OS input). Deep links in the packaged
  app are done on macOS (docs/packaged-qa.md); Windows and Linux register them at install,
  still unchecked.
- Host: playit linking, and "Open in Raptr" while the Raptr app already runs (it brings the
  window forward, so it wasn't run unattended). Done on macOS with packaged apps
  (docs/packaged-qa.md): the Raptr app handoff and "Open in Raptr" from Swoop's engine
  (after fixing a race where Swoop restarted its own engine before the app's was up), a
  server from a Modrinth modpack, kick/op with a player online.
- (Done, Raptr branch `ba12a252`, `d5ffdea0`, rebuilt on Raptr's `main`) The Raptr app getting stuck on "Raptr is still
  starting" during a handoff race, and kicked players lingering in the list. Note for review:
  Raptr.app now runs as a client of a plain `raptr serve` instead of quitting.
- (Done) The offline local skin in game. The modern mod had no offline skin at all; it now has
  one (`mc.skins.LocalSkin` + `LocalSkinMixin`, 26.x and 1.20.1, every loader). Checked with
  classic and slim test skins on 1.8.9 Legacy Fabric and Forge (flat world, a client-side player
  alongside) and Fabric 26.4 and 1.20.1 (local vanilla servers, a second offline client alongside,
  plus a mannequin on 26.4): third person front and back, first-person arm, inventory; only your
  own player wears it. `swoop launch --skin <ID|PNG|none> [--slim]` picks it from the CLI, and
  offline CLI launches now pass the Wardrobe's choice like the app. Walks:
  `SWOOP_SKINS_SHOTS=local` (1.8.9), `SWOOP_MODERN_SHOTS=localskin:<host:port>` (modern).
  (Also done: 3D hats on player heads, placed, worn or
  held, on Fabric and Forge 1.8.9. The tab list stays flat on purpose: 1.8.9 draws its heads as
  8×8 icons facing the screen, where a 3D hat would look exactly like the flat one.)
- (Done) Modrinth: pick a specific mod version in the app.
- Resource pack on 1.13–1.19.4: checked in 1.13.2, 1.16.5 and 1.19.4 (packs/swoop/README.md,
  "Older versions"). Villager, 1.19.4 smithing, effect cards and the accessibility button fixed;
  left as documented: 1.13 effect icons, 1.16–1.19.3 smithing table and pre-1.19.3 creative tabs
  (same file paths as 1.20.1 with another layout, so one zip can't serve both), loom and
  cartography table stay vanilla. **Moved to 0.1.x** (a separate legacy pack zip if players ask).
- Quilt on the newest version only once Quilt publishes a build for it (the creator already hides
  loaders without builds).
- Install-and-restart of an update with the real key and the GitHub manifests (first signed
  release candidate). Done locally with packaged builds and a throwaway key
  (docs/packaged-qa.md): rc1 downloads, checks, installs rc2 and restarts, and waits while a
  game runs. The release workflow now passes the public key Tauri needs to sign the bundles.

Exit: gap list empty or each item explicitly moved to 0.1.x.

### M3: Hardening
Security review of deep links, pack installs, hooks, file APIs and the Raptr proxy. Performance
pass with the machine idle (the clean benchmark). Accessibility pass (keyboard, focus, contrast,
reduced motion) on the launcher and site. Copy pass. Docs pass. Crash report triage tooling.

Exit: every release gate passes except Stability (which needs the beta).

### M4: Release candidate and closed beta
Signed `0.1.0-rc.1` to a closed group (friends, Raptr users, a few PvP and modded players).
Feedback through "Report a problem" and a Discord channel. Fix, ship rc.2+ through the updater
(which also tests updating). Two weeks with no open crash or data-loss bug.

Exit: all release gates pass.

### M5: 0.1.0
Tag, release workflow, site download live, news post, Modrinth pages (if the modpack ships),
announcement in Raptr's channels. Watch crash reports for the first days and ship 0.1.1 fast if
needed.

## After 0.1

0.2 candidates: any Swoop pack loader variant that slipped from 0.1 (Forge 1.8.9 matters for
Hypixel Skyblock and Forge PvP players: NotEnoughUpdates, SkyHanni, Skytils, Patcher); friends and presence (Durable Objects), the community gallery if it slipped,
Swoop features on NeoForge, more modern versions (1.21.x, 1.16.5), the renderer on 1.12.2,
cosmetics in the Wardrobe.
