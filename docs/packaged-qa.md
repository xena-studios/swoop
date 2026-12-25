# Packaged-app checks (macOS)

The M2 gaps that need a packaged app rather than `cargo run`: deep links, in-app updates,
the Raptr app handoff and the Host tab end to end. Run 2026-12-17 on macOS 27.0.1, Apple
Silicon, unsigned (ad-hoc) bundles. Nothing was installed in `/Applications`, and nothing
touched the person's own Swoop or Raptr data.

## Setup

| What | How |
|---|---|
| Release bundle | `pnpm tauri build --bundles app --config '{"bundle":{"externalBin":["binaries/raptr"],"macOS":{"signingIdentity":"-"}}}'` after `scripts/sync-raptr.sh` (raptr at `fa3bf20b`). Ad-hoc signed; `Contents/MacOS/raptr` sits next to `swoop-desktop`. |
| Debug bundles (rc1, rc2) | The same with `--debug` and `"version":"0.1.0-rc.1"` / `"0.1.0-rc.2"`; rc2 also `"createUpdaterArtifacts":true`, `plugins.updater.pubkey` and a throwaway key in `TAURI_SIGNING_PRIVATE_KEY` (kept outside the repo, deleted after). Debug bundles have the `SWOOP_DEV_*` hooks, so they can be driven without touching the mouse or keyboard. |
| Raptr.app | `pnpm tauri build --bundles app` in `../raptr/web`, ad-hoc signed. |
| Isolation | `SWOOP_HOME` and `RAPTR_HOME` in a scratch folder for every run; apps opened with `open -g` or as background processes (`SWOOP_DEV_BACKGROUND=1`); screenshots only of the test windows (`screencapture -l <window id>`); processes stopped by PID. |
| Driving | `SWOOP_DEV_EVAL` runs a script in the window that calls the same Tauri commands the screens call (`raptr_connect`/`raptr_send` with Raptr's JSON-RPC, `modrinth_search`, `open_raptr_app`, `play`, `app_update_*`), and reports through the debug-only `dev_report` command (`SWOOP-DEV <line>` on stderr). |
| Player | An offline-mode bot client (mineflayer, username `QABot`), not a game window. |
| "A game" | An instance whose wrapper command is a script that just sleeps: Swoop sees a running game, no window opens. |

## Results

| Check | Result |
|---|---|
| **Deep links register** | Launching the release bundle registers `swoop:` with LaunchServices (`claimed schemes: swoop:`), and `open "swoop://…"` reaches it. Not from a temporary folder: macOS marks apps under `/private/tmp` `in-temp-dir` and never binds URL schemes to them, so the bundle was run from a normal folder for this check. Unregistered afterwards (`lsregister -u`); no `swoop:` handler left. |
| **`swoop://join/localhost:25565?pack=modrinth:eWQqjLQT`** | Opens the join confirmation over the running app: version 1.21.11 Fabric, players, ping, the pack's name and every file it installs, "Mods are programs…", Cancel / Install & join. Nothing installs without the click. |
| **`swoop://launch/Fake%20Game`** (no key) | Opens the instance page; no game starts. |
| **`swoop://launch/…?key=<wrong>`** | Same: instance page, no game. Creates `launch-key` (0600) on first use. |
| **`swoop://launch/…?key=<this install's key>`** | Plays straight away (the game process starts, the launcher shows its Playing tab, or closes when Settings → Game says so, as for any game). |
| **Update: download and check** | rc1 on the beta channel fetches the local `beta.json`, downloads `Swoop.app.tar.gz`, checks its signature: `updater: Swoop 0.1.0-rc.2 downloaded and checked`, status `ready: true`. |
| **Update: a running game holds the restart** | With the game running, "Restart now" (`app_update_restart`) answers `restartPending: true`; 20 s later rc1 is still running and the bundle is still rc1. |
| **Update: install and restart** | When the game ends, rc1 installs rc2 over its own bundle (the binary now matches rc2's, signature valid, `CFBundleShortVersionString` 0.1.0-rc.2) and starts again as rc2. With no game, "Restart now" does the same at once. |
| **Host: guest engine** | `raptr_connect` starts `raptr serve --guest swoop` from the bundle's sidecar; hello says `guest: "swoop"`, `window: false`. |
| **Host: Paper server** | `create_server` (Paper 1.21.11) installs and runs on 25565. |
| **Raptr app handoff + "Open in Raptr"** | "Open in Raptr" (`open_raptr_app`) opens Raptr.app with Swoop's `RAPTR_HOME`; the app takes the folder over ("took the data folder over from a guest engine (1 server(s) to start again)"), the guest exits, Swoop's connection drops and reconnects to the app (`guest: null`, `window: true`), and the server goes `starting` → `running` under the app. The app's window lists it running. Failed before the fixes below. |
| **Host: server from a Modrinth modpack** | Swoop's modpack search finds the pack, `modrinth_pack_versions` lists its versions, `create_server { modpack }` installs it (recipe `minecraft-fabric`, `modpack` recorded on the server), and it runs. Two packs tried first don't run as servers on their own: UltraBoost ships a client-only mod as server-required (crashes on start), OptiFlow's map mods make vanilla clients get refused (removed through the Files calls, then fine). Those are the packs, not Swoop or Raptr. |
| **Players tab with a player online** | QABot joins (offline mode, set in `server.properties` through `write_file`); `players_list` shows it; `player_action op` → "Made QABot a server operator" (the bot sees the message); `player_action kick` → "Kicked QABot: Kicked by an operator", and the bot is disconnected. |

## Bugs found and fixed

1. **Swoop took the servers back from the Raptr app** (`host.rs`, `raptr.ts`). After the
   handoff, the Host screen reconnects at once; the Raptr app's engine needs a moment to
   start, so Swoop found nobody, started its own guest engine again and took the data folder
   back. The app was left on "Raptr is still starting" and the server stayed with Swoop.
   Now a reconnect after a drop (`raptr_connect { afterDrop: true }`) waits up to 20 s for
   another engine to answer before starting Swoop's. Test:
   `a_drop_gives_the_raptr_app_time_to_take_over`.
2. **"Open in Raptr" ignored `RAPTR_HOME`** (`host.rs`). `open -a` starts apps without the
   caller's environment, so with `RAPTR_HOME` set the app opened its default folder and
   never took Swoop's servers over. It's passed with `open --env` now. Test:
   `raptr_opens_with_swoop_s_data_folder`.
3. **Release builds with the updater key would fail** (`release.yml`). With
   `createUpdaterArtifacts` Tauri checks each new signature against
   `plugins.updater.pubkey`, which is empty in `tauri.conf.json`: "failed to decode pubkey:
   Missing comment in public key". The workflow now passes `SWOOP_UPDATER_PUBKEY` there,
   and fails early if the private key is set without it.
4. **Background test runs took focus after a game** (`runtime.rs`, debug builds only). The
   launcher window comes back when a game ends, and the new window ignored
   `SWOOP_DEV_BACKGROUND` and focused itself.

Test hooks added (debug builds only): `dev_report`, and `SWOOP_RAPTR_APP` to point
"Open in Raptr" at a Raptr.app outside `/Applications`; with `SWOOP_DEV_BACKGROUND` it
opens Raptr with `open -g`.

## Left open

- **Raptr side** (not fixed here): the app stays on "Raptr is still starting" when another
  engine takes the folder right after its take-over (should say why or retry); `players_list`
  still lists a kicked player for a few seconds.
- **Not run:** drag-and-drop (OS input); "Open in Raptr" while the Raptr app already runs
  (`show_window` brings it forward); playit; the update with the real key over `https`
  from GitHub's manifests; Windows and Linux.
- **Noted:** `op <name>` for a player who isn't online, on an offline-mode server, ops the
  Mojang account of that name (vanilla behaviour). Two Paper/Fabric servers in different
  Raptr data folders both default to 25565; the second fails with a clear message.
