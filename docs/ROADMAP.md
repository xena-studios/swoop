# Swoop roadmap

What's being built, what's queued, and what each queued item waits on. Updated as agents finish.
The plan for the first release (scope, gates, milestones) is in [RELEASE-0.1.md](RELEASE-0.1.md).

## In progress

| Work | Area |
|---|---|
| Swoop for modern versions (26.4 and 1.20.1, Stonecutter): Swoop Core + Swoop on Fabric/Quilt, NeoForge and Forge. Done: core, settings, HUD + editor, Server API, the Core/Swoop split, all four loaders in game, launcher-managed jars on NeoForge/Forge. Next: title/pause/menu layouts, waypoints, tweaks, Better F3, 3D skins, session writer (`docs/modern-status.md`) | `mods/modern`, `mods/swoop-common` |

## Queued

| Work | Starts when |
|---|---|
| Beat Prism + Fabulously Optimized on modern: modern benchmark harness (same seed/scene), Swoop vs Prism+FO on the same machine, Swoop Essentials at least FO's performance set plus measured extras, launcher-side tuning | the modern mod port lands |
| Profiles (in-game presets, auto-switch per server, shared across instances) in swoop-common + both mods | the Core split (modern) settles |
| Instance sources in the launcher: Swoop pack / Modpack (+ Swoop Core switch) / Vanilla / Custom (docs/instances.md) | the coherence pass |
| Clean benchmark run with the machine idle, then benchmarks against other clients published on the site | the renderer lands |
| In-app updates (`tauri-plugin-updater`) wired to the release manifests | the Host and app polish work finish |
| CI/release: build `mods/beacon-fabric` (Gradle 9.9, JDK 25) and attach the Velocity, Bungee and Fabric beacon jars | the Stonecutter move (it unifies the Gradle setup) |
| Live test of policy/notify/waypoints on Fabric servers | a modern Swoop client exists (Stonecutter) |

## Waiting on someone else

| Work | Waiting on |
|---|---|
| Microsoft sign-in, end to end | Mojang approving the Azure app ID |
| Publishing the repo, CI runs, signed releases | creating the GitHub repo and signing secrets |
| Deploying the Swoop API and the site | a Cloudflare account, D1/R2 resources and the swoopclient.com domain |

## Done

1.8.9 mod split into Swoop Core + Swoop (two jars, checkSplit, Core alone verified in game against the Paper beacon); Forge 1.8.9 build of the same two mods from the same sources, with the Forge 1.8.9 Swoop pack and Core switch, verified with SkyHanni, NEU and Patcher (docs/forge189-status.md); Swoop modpack generator (Swoop instances, standalone .mrpack/Prism zip, Core switch, add performance mods), Prism-level power features with keychain secrets; Copy setup to another version (tested 26.4 FO -> 1.20.1, 1.12.2 Legacy Fabric and Forge, 1.8.9) and Essentials profiles from roles.json; 1.8.9 region terrain renderer (town 53 -> 251 FPS with all perf modules vs vanilla), loader-agnostic GLFW Java agent; Loader-agnostic Java agent for the 1.13–1.16 window-icon crash on Apple Silicon (vanilla, Fabric and Forge 1.13.2/1.15.2/1.16.5 verified; replaces the Fabric-only compat mod); Forge (1.8.9 to 1.20.1 tested), NeoForge and Quilt instances incl. modpacks; cargo deny and pnpm audit clean; 1.8.9 performance modules with benchmark and pixel check, skin editor and community gallery, 3D skins and Wardrobe, cargo fmt; Runtime UI (crash notice, keep launcher open, JVM args, memory advice, log backlog), Host Fabric beacon and Stop hosting, Better F3, menu layouts, modern resource pack, shared news, Swoop API (local), Mods browser, macOS identity and menus, Raptr arm64 Java fix; JVM tuning, crash safety net and hiding the launcher while playing; Beacon for Velocity, BungeeCord/Waterfall and Fabric 26.4/1.20.1, in-game motion pass, desktop app polish, dev hooks moved behind BuildFlags.DEV, PvP and visual tweaks, website polish and animations, CI and release pipeline (the work before the first public commit).
