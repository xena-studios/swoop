# Security review (0.1, M3)

Reviewed 2026-12-17: launcher core, desktop shell and web view, CLI, the Swoop API (spot check),
the beacons and the mod's Server API parsing, CI and release workflows. Severity is for a player
using Swoop normally; "accepted" items say why.

## Threat model in one paragraph

Untrusted inputs are: Minecraft servers (status ping, the beacon's `swoop` field and pack, Server
API messages), web pages and other apps (they can open `swoop://` links), files the player is
handed (modpacks, Prism/CurseForge zips, skins), and the network (Modrinth, Mojang, Azul). A mod
runs with the player's full permissions, so installing any modpack is trusting its code; Swoop's
job is to make sure nothing gets installed or run that the player didn't see and agree to, and
that nothing escapes the folders it was meant for.

## Findings

| # | Severity | Where | What | Status |
|---|---|---|---|---|
| 1 | **High** | `swoop-desktop` `join_server` | The join flow showed the server's pack (mods are code) and asked first, but `join_server` asked the server again and installed whatever it advertised then. A server could advertise nothing while the player checked, then a pack on join, and its mods would install without being shown. | **Fixed**: the app sends the hash of the pack the player confirmed (`confirmedPack`); `join_server` refuses a pack that isn't that one (or already installed in that instance). Test: `joins_install_only_the_confirmed_pack`. |
| 2 | **Medium** | `swoop-desktop` `links.rs`, `power-overlays.tsx` | Any web page or app could open `swoop://launch/<instance>`, which started the game immediately. | **Fixed**: Swoop's own "Create shortcut" links carry a random per-install key (`launch-key`, owner-only); links without it only open the instance page and the player presses Play. Tests: `launch_links`, `launch_key_is_stable_and_random`. |
| 3 | **Medium** | `swoop-core` `mrpack.rs` | Pack downloads and the pack itself could be plain `http://` from anywhere (hashes were checked, but the pack's own list of hashes could be swapped in transit). | **Fixed**: `https://` only, except `http://` to this computer or the local network (a friend's LAN server). Test: `download_urls`. |
| 4 | **Medium** | `swoop-core` `net.rs` | Every download was read fully into memory with no limit; a hostile server (pack URL) could send an endless body. | **Fixed**: bodies are read in chunks with a 1 GB cap (and the advertised length checked first). |
| 5 | **Medium** | `swoop-core` `mrpack.rs` `extract_overrides`, `exchange.rs` imports | Pack "overrides" had no size limit (zip bomb) and could replace Swoop's own files in the instance (`instance.json` holds launch options). The names were compared case-sensitively, so on macOS and Windows `INSTANCE.JSON` still replaced `instance.json`; and a CurseForge zip picked in Import went through an older copy of the import that trusted the manifest's `overrides` path. | **Fixed**: real bytes read are capped (512 MB per file, 2 GB total, independent of the zip's size fields); `instance.json`, `swoop-content.json`, `.swoop-pack.json` can't be replaced in any letter case, by packs or by imports from other launchers; an instance is always named after its folder, whatever its `instance.json` says; CurseForge zips in Import install through `modpacks::curseforge::from_zip` like the creator (every path checked to stay inside the instance). Tests: `swoop_files_are_protected`, `free_names_fit_and_swoop_files_stay`, `round_trip` (instance.rs). |
| 6 | Low | `swoop-core` `exchange.rs` `unzip_safe` | The 8 GB unzip limit trusted the zip's declared sizes. | **Fixed**: counts bytes actually written. |
| 7 | Low | `swoop-core` `auth.rs`, `swoop-cli` | `Account`'s `Debug` printed the Minecraft access token; `--dry-run` printed it in the command (people paste that into bug reports), and only after `--accessToken`, missing old versions' `--session token:<token>:<uuid>` and bare token arguments. `swoop instance play --dry-run` didn't hide it at all. | **Fixed**: `Debug` shows `<hidden>`; both dry runs hide the token wherever it appears in an argument (`launch::redact`), and don't sign in at all: a saved account is shown with a stand-in token (`msa::saved_for_preview`). Dry runs also write nothing (no natives, mods or options). `--print-args`, for scripts, keeps the real token. Tests: `debug_hides_the_token`, `redacts_the_token_everywhere`. |
| 5b | Medium | `swoop-core` `modpacks/` | Modpacks from CurseForge, FTB, ATLauncher and Technic add downloads named by those sites, archives Swoop unpacks (Technic, ATLauncher "extract"), and files the player supplies. | **By design**: every file is checked by SHA-1 or MD5 from the site; downloads must be https (Technic Solder servers too); unpacked paths must stay inside the folder and are size-capped (4 GB); a pack can't replace `instance.json`/`swoop-content.json`/`.swoop-pack.json` (left out); ids in URLs are checked (`check_id`). Mods an author forbids other apps to download are never fetched. |
| 8 | Low | Imports | A Prism/CurseForge/ATLauncher zip can carry JVM arguments (e.g. `-javaagent:`) and a Java path. | **Accepted**: equivalent to the mods in the same zip, which already run as code; Java paths are kept only if the file already exists on this computer. Wrapper, pre-launch and post-exit commands from imports still need the player's OK (fingerprinted per instance), so a command can't run unseen. |
| 9 | Low | `swoop-core` `java.rs` | Runtime archives may contain symlinks, which are recreated. A package Azul gave no SHA-256 for was installed unchecked. | **Fixed / accepted**: a package without a SHA-256 from Azul is refused, so every runtime is checked against Azul's hash before it's unpacked; the symlinks are then accepted, as they come from Azul's own archive. |
| 10 | Low | Server API (`swoop-common` `serverapi`) | A server can send many waypoints or long notification text. | **Accepted**: only the server you're on, which can already flood you in game; parsing is bounds-checked (protobuf reader checks every length; malformed messages are dropped). |
| 11 | Info | Beacon `StatusRewriter` | Reviewed: handshake parsing checks lengths (host ≤ 1024, packet length ≤ readable), catches malformed frames and passes them through untouched; buffers are released on every path. | No change. |
| 12 | Info | Swoop API sign-in | Reviewed: single-use, expiring challenges (stored hashed); usernames validated; parameters URL-encoded; session tokens hashed at rest. A Minecraft server can't replay a player's join into a Swoop sign-in, because the client mixes its own secret into the server hash. | No change. |
| 13 | Info | Tauri | Capabilities are `core:default` plus window drag/minimise/maximise/close; CSP has no `unsafe-eval`, `connect-src` limited to IPC, Mojang's feed and swoopclient.com; `open_url` is https-only; folder/reveal commands resolve inside instance or data folders; `SWOOP_DEV_*` hooks and the updater's endpoint/key overrides are `#[cfg(debug_assertions)]`; updates are signature-checked. | No change. `style-src 'unsafe-inline'` accepted (styles only). |
| 14 | Info | Secrets | Microsoft refresh tokens and the Swoop session token are in the OS keychain (0600 file fallback); the Minecraft token only goes to Mojang/Microsoft endpoints and the game process (on its command line, as every launcher does). Diagnostics strip usernames. | No change. |
| 15 | Info | CI/release | Workflows default to `contents: read`; only the release draft job gets `contents: write`; triggers are `pull_request` (not `_target`), so forks get no secrets; third-party actions are pinned by SHA, first-party `actions/*` by major tag (same policy as Raptr). | No change. |

## Out of scope / noted

- `web/apps/app/e2e/` (untracked, another agent's work in progress) is picked up by Vitest and
  fails there ("Playwright Test did not expect test() to be called here"); its config should
  exclude `e2e/`.
