# Modern Swoop mod: status

"Swoop Performance" in the tables is Swoop's performance modules, a mod of their own from
2026-12-19 to 2026-12-23 and part of Swoop Core since ([perf.md](perf.md)).

Working notes for `mods/modern` (Fabric and Quilt 1.14 to 26.4.1, Legacy Fabric 1.13.2, NeoForge 1.20.1 to 26.4.1 (1.20.1 with the Forge jar), Forge 1.13.2 to 26.4.1; Stonecutter). Design and rules are in
[mod-modern.md](mod-modern.md). Updated after each milestone.

## Done and verified

| Step | What | Verified |
|---|---|---|
| Setup | Stonecutter 0.10.1 + loom-back-compat 0.4.3 build in `mods/modern` (Gradle 9.9, JDK 25); nodes 1.20.1 and 26.4.1; swoop-common compiled in as source; BuildFlags/`checkReleaseJar` like 1.8.9; no Fabric API dependency | `./gradlew build` builds both jars |
| 1. Core | Init, config (same swoop.json), keys (Right Shift settings, HUD editor key) in Controls, settings screen in Swoop and Classic themes, Reduce motion (Interface module), Swoop pixel mark drawn without textures | In game on 26.4.1, 26.4 (Sodium/Iris) and 1.20.1: settings (HUD and Quality of life tabs), Classic theme |
| 2. HUD | 10 modules, 7 styles, style picker, HUD editor | In world on 26.4.1 and 1.20.1 (vanilla servers): coords, keystrokes, armour durability, potions with icons, combo/reach, ping. Editor and style picker on both |
| 6. Launcher | `compat.rs` injects the jars for 26.4 / 26.4.1 and 1.20 / 1.20.1 (now also every version 1.20.2–26.3, one row pair per node) on Fabric-style loaders (Fabric, Quilt; not Forge/NeoForge/vanilla); `scripts/sync-mods.sh` builds and copies them; tests in compat.rs; `swoop_pack::buildable()` builds a pack for every version the table covers | `swoop-cli launch 26.4 --dry-run` shows `-Dfabric.addMods=…swoop-26.4.1-0.1.0.jar`; the 26.4 runs load it from there |
| Standalone | The mod installs its own resource pack from the jar and turns it on once (`BuiltinPack`, `SwoopPack`); reads no launcher properties | Pack installed and enabled on first run in every instance |
| Other mods | `Integrations`: hands jobs to Zoomify/Ok Zoomer/BetterF3/3D Skin Layers/minimaps (module reads "Provided by …"), notes Sodium, Iris, Mod Menu, Main Menu Credits, Dynamic FPS, Debugify, Controlify; "Other mods" note under Quality of life | Fabulously Optimized 16.0.0-alpha.2 (132 mods) loads with Swoop to the title screen; Mod Menu's button and the FO credits line are intact; "Other mods" lists them |
| Sodium stack | 26.4 instance with Sodium, Iris, Lithium, FerriteCore, ImmediatelyFast, EntityCulling, MoreCulling, Dynamic FPS and Complementary Reimagined on | Loads and joins a 26.4 server; settings and editor render under Sodium |
| CI | `ci.yml` and `release.yml`: JDK 25 + 21, `SWOOP_JDK25` for sync-mods (builds mods/modern and mods/beacon-fabric), artifacts include their jars | actionlint and shellcheck pass |

| 3. Server API | `swoop:main` + Badlion/Apollo channels without Fabric API (codec hooks on 26.x; raw payloads on 1.20.1), hello on join, policy, notify, waypoints; notices go through the game's own toast list (stack with vanilla toasts); blocked modules read "Disabled by server" | Live against `mods/beacon-fabric` (Fabric servers, 26.4 and 1.20.1): policy turned off Keystrokes and Reach, `/swoop notify` toast, 2 waypoints received; on 26.4 with Fabric API + Sodium + Iris on the client too (fixed a `minecraft:register` encode crash there) |
| Core / Swoop split | Two mods from one build: **Swoop Core** (`swoop_core`: config, settings screen via Right Shift or Mod Menu's Config button, Server API, toasts, "Other mods"; 7 small mixins, no HUD/menus/title) and **Swoop** (`swoop`: HUD + editor, menu layouts, pack; depends on Core). `checkSplit` fails the build if Core references full-mod classes. One `swoop.json`; Core keeps entries of modules it doesn't have, so switching profiles keeps settings. `compat.rs`: both jars for Swoop profiles, `jvm_args_with(.., false)` for Core only | FO + both: menus walk OK (133 mods). FO + Core alone (132 mods): loads, joins the beacon server, gets the notification, no Swoop HUD. Server API walks pass on 26.4 and 1.20.1 with both jars |
| Split change | The owner's rule: Swoop Core is the player's Swoop identity for modpacks that bring their own features. Cosmetics (`Cosmetics`, `WingsLayer`) and the offline skin (`LocalSkin`) moved to Core (`mc.cosmetics`; `LocalSkinMixin`, `CosmeticsLayerMixin`, `LivingEntityRendererInvoker` in `mc.core.mixin`), registered by `SwoopCore.init`; texture upload through Core's `DynamicTextures`. Better F3 and 3D skin layers stay in Swoop. `checkSplit` unchanged in rule (Core may not reference `mc.skins`, `mc.debug` and the other full-mod packages). The launcher needs no change: Core-only profiles already load `swoop-core-*` and get the cosmetics file and `-Dswoop.localSkin` | Every node builds and passes `checkSplit`; `cosmetics` walk on Fabric 26.4.1 with both jars unchanged (15 shots) |
| Menus: corner and other mods' buttons | On Forge and NeoForge the title screen's Sidebar column and Dock keep clear of the loader's version lines at the bottom left (`MenuGeometry.compute`'s kept corner, `LoaderImpl.titleCornerLines`). In the layout editor other mods' buttons (Mods, Realms when a mod adds it, ...) are listed with Swoop's and can be moved and hidden: the first move adopts them into the saved layout (`MenuLayout.adopt`, ids `btn-<label key>`), which keeps their place while that mod is installed | `MenuLayoutTest` (adopt + save round trip; no button in the kept corner at 427x240 to 427x360). `layouts` on NeoForge 26.4: Quit sits above "NeoForge 26.4.0.34-beta" in Sidebar, the Dock clears it |
| Core social | Swoop Core's seven social hooks on every node (docs/core-social.md, "Modern"): other players' cape and wings from the lookup, the Swoop badge in the tab list and on name tags, friend toasts in the game's toast list, the invite key with a Join / Not now prompt, and the server reported to the launcher's bridge on joining and leaving. Modules `friendtoasts` and `badges` (server-blockable, on by default). `Mc.entities()` on 1.13 now reads the loaded entities (it read the lightning list) | `scripts/modern-social-walk.sh` (two clients, stand-ins for the bridge and the lookup): all steps on Fabric 26.4.1, 1.21.11, 1.20.1, 1.16.5, 1.14.4, 1.13.2; NeoForge 26.4, 1.21.1; Forge 26.3, 1.20.1, 1.14.4. `core` walk on Fabric 26.2, 1.21.5, 1.19.4, 1.17.1, 1.15.2, NeoForge 1.20.4, Forge 1.21.8, 1.16.5. Release build of every node; mixin check on every Fabric node |
| Core alone | Walk `core:<host:port>` (`mc.core.dev.CoreShots`, in Core, left out of release jars): the panel over the title screen with only Core's modules (Interface, Other mods, Cosmetics), Profiles, Quality of life, the Cosmetics page; then on the server the policy and waypoints, the world, and the cape and wings from the front and the back; `session.json` reads `stopped` after | Fabric 26.4.1 (plain server) and 1.20.1 (beacon: `waypoints=2`), Core jar only: `modules=[interface othermods cosmetics]`, cape and wings drawn; on every NeoForge and Forge node in the full walks below |
| 4. Menus | Title screen and pause menu **restyled in place** (`mc.menus.MenuRestyle` + `TitleScreenMixin`, `PauseScreenMixin`, `PanoramaMixin`, `LogoRendererMixin`, `SplashRendererMixin`, `AbstractButtonMixin`): vanilla and other mods build their widgets, Swoop lays those same widgets out by the player's layout (presets Classic/Swoop/Sidebar/Dock/Compact, from `swoop-common` `MenuGeometry`), draws its background, panel, logo and button faces, and clicks stay vanilla's. Unknown buttons (Realms, Mod Menu, Forge/NeoForge Mods) join the layout above Quit/Disconnect; small icon buttons keep their look in a corner row; Classic keeps vanilla's positions (Swoop's button joins the icon row). Layout editor (`MenuEditorScreen`: drag + snap, reorder, hide, shortcuts, logo, panel width, backgrounds Swoop/World/Solid/Picture; last-world capture when pausing). Loading overlay in Swoop's look (`LoadingOverlayMixin`). Classic theme: vanilla screens plus Swoop's icon button. All in the `swoop` jar | Walk `SWOOP_MODERN_SHOTS=layouts:<host:port>` (`dev/LayoutShots`): every title preset, editor + drag, Classic theme, reload overlay, then every pause preset on a server. Passed on Fabric 26.4 and 1.20.1, NeoForge 26.4 + Sodium 0.9.4, Forge 1.20.1 + Embeddium 0.3.31 (vanilla servers). Fixed on the way: NeoForge refused Swoop's hello on servers without the channel and **disconnected the player** (`Payloads.send` now skips it) |
| 5a. Tweaks | `mc.tweaks` (Swoop jar): Zoom (Zoom key in Controls, scroll, smooth, slower mouse; left to Zoomify/Ok Zoomer/Logical Zoom), Crosshair (5 styles, drawn where vanilla's would be; attack indicator stays vanilla's), Hit Colour (rewrites the overlay texture live), Low Fire, Hit Particles (multipliers, on every hit), Clear Water (overlay + thinner fog), No Fog, Fullbright (gamma past 100% only while the lightmap is built), Hitboxes (vanilla's F3+B boxes switched by the module, coloured by type), Held Item, Toggle Sprint (drives vanilla's Sprint/Sneak: Toggle options both ways, plus a "Toggle Sprint status" HUD element). No Sodium overlap; 1.7 animations not ported | Walk `SWOOP_MODERN_SHOTS=tweaks:<host:port>` (`dev/TweaksShots`, player opped): every tweak off/on on Fabric 26.4 and 1.20.1. Seen: crosshair, fullbright, coloured hitboxes, held item, zoom, blue hit tint, 5x crits, low fire, no water overlay, status HUD; vanilla toggle option set (`SWOOP-TWEAKS togglesprint ... vanillaSprint=true`). No Fog not visibly different in the shots (render distance change didn't apply in the walk). The fire overlay shows dark squares under MoltenVK in vanilla too |
| 5b. Waypoints | `mc.waypoints` (Swoop jar): module, keys in Controls (B add, M list), death waypoints, `config/swoop-waypoints.json` (the shared `WaypointStore`), server waypoints from Core's Server API shown alongside (a server block hides only the player's own), list and edit screens. Drawn with the HUD by projecting each waypoint from the camera (zoom included), so it's the same on vanilla, Sodium and Iris; shows through terrain as on 1.8.9. Left to Xaero's Minimap / JourneyMap | Walk `SWOOP_MODERN_SHOTS=waypoints:<host:port>` against the Fabric beacon servers: Home (own) + Spawn and Tower (server) in the world, list and edit screens, on Fabric 26.4 and 1.20.1 (`SWOOP-WAYPOINTS ... all=[Home, Spawn, Tower]`) |
| 5c. Better F3 | `mc.debug.BetterF3` (Swoop jar): vanilla still produces every line, so reduced debug info hides exactly what vanilla hides. 26.x: vanilla's own groups recoloured (gold titles, dark panels, muted names). 1.20.1: vanilla's lines as Swoop panels split at its blank lines, "Name: value" coloured. Left to the BetterF3 mod | `f3-swoop`, `f3-vanilla`, `f3-reduced` shots on all four loaders (in the waypoints walk) |
| 5d. 3D skin layers | `mc.skins.Skins3D` (Swoop jar, not Core): outer layers built as cubes once per skin (shared `SkinVoxels`, off the render thread) and drawn in place of the flat layer parts with their pose, light and overlay; flat beyond "3D up to" (12 blocks) and while a skin loads. Skins come from the game's skin cache (downloaded) or resources (built-in). Left to 3D Skin Layers | Visible on Fabric 26.4 / 1.20.1, NeoForge, Forge (`*-skins-3d.png`). **Cost**, 49 mannequins within 12 blocks, uncapped: Fabric 26.4 331 → 259 FPS (~0.8 ms/frame, ~6.2k quads, 0.19 ms CPU in Swoop); NeoForge + Sodium 325 → 336 (noise). Not measured on 1.20.1 (no player-model entity to spawn on a vanilla server) |
| 5e. Offline skin | `mc.cosmetics.LocalSkin` + `LocalSkinMixin` (Swoop Core since the split change below; was the Swoop jar): the Wardrobe's "Wear offline" skin (`-Dswoop.localSkin`, `-Dswoop.localSkinSlim`, offline accounts only) on your own player: `getSkin()` on 26.x, `getSkinTextureLocation()`/`getModelName()` on 1.20.1, so the world, inventory and first-person arm use it (3D layers read its pixels too, not yet checked with an outer-layer skin); nobody else's skin changes | Walk `localskin:<host:port>` (+ a second client with `localskin-other:<host:port>` as OtherTest) on Fabric 26.4 and 1.20.1, classic and slim: front/back/first person/inventory, `SWOOP-LOCALSKIN` logs every player's skin |
| 5f. Swoop cosmetics | `mc.cosmetics.Cosmetics` + `WingsLayer` (Swoop Core since the split change below; was the Swoop jar): the cape and wings from `<game dir>/swoop/cosmetics.json` on your own player (docs/cosmetics.md). The cape goes through `LocalSkinMixin` (one hook for both, so neither hides the other) into the game's own cape layer; the wings are a player render layer (`CosmeticsLayerMixin`). Re-read once a second and when a screen opens. Server policy id `cosmetics`. On every node (the wings layer has four eras: avatar submit nodes from 1.21.9, render states 1.21.2 to 1.21.8, entity layers with a PoseStack 1.15 to 1.21.1, GL layers on 1.14) | Walk `cosmetics:<host:port>` (`dev/CosmeticsShots`) on every Fabric, NeoForge and Forge node (see "Walks per node" below), against offline Fabric servers: cape only, wings only, both, sneaking (folded), sprinting and flying (faster beat), wings off while flying, Cape skin part off, elytra (wings hidden), "Show my cosmetics" off, from the back and the side. On 26.4.1 against the beacon with `cosmetics` disabled: "Server turned off: [Cosmetics]" and nothing drawn |
| 7. Right Shift menu + profiles | docs/rshift-menu.md ported (checklist there). **Core**: the panel (`gui.SwoopSettingsScreen`: sidebar with counts, search over modules and settings, chips, favourites, cards with the shared module icons, module pages with breadcrumb, locks, "Provided by", Preferences with theme and menu layouts, Profiles page), `core.Profiles` over `common.profiles` (shared file from `-Dswoop.profiles`, else `config/swoop-profiles.json`; player rules, server hint, default; restore on leave; edits captured into the active profile), `SwoopCore.openMenu`, a key hook so Right Shift works over the title screen, the pause menu and Swoop's menus (`KeyboardMixin`, `gui.MenuKey`), `gui.Blur` (26.x's own menu blur at the player's strength; 1.20.1 dims only). **Swoop**: edit mode (`hud.HudEditorScreen`: bar with Mods, profile switcher, Settings, Style, Reset, Done; slides up; hint line placed off the HUD, fades after 4 s) | Walk `SWOOP_MODERN_SHOTS=rshift:<host:port>` (`dev/RShiftShots`) on Fabric 26.4 and 1.20.1 (Fabric beacons with `"profile": "Building"`), NeoForge 26.4 + Sodium and Forge 1.20.1 + Embeddium: panel over the title (Right Shift), chip + favourite, search "zom", Zoom's page, Escape back, Tab to HUD, Settings, Profiles, arrow-key focus, Classic; on the server the hint switched to Building, edit mode blurred (26.x), switcher, Mods → panel over the world, a switch in the panel (toast above the panel), Right Shift back to edit mode and out; the player's rule beats the hint; leaving restores "none"; an edit while a profile is active is captured into it. NeoForge read the launcher's `-Dswoop.profiles` file |
| Polish | No Fog on 26.x (open air is `ATMOSPHERIC` there: the check never matched); Better F3 on Forge draws Forge's debug-text lists itself (other mods' lines included) and right panels move below left ones they would cover (Embeddium's lines); 3D skin layers store each skin's mesh ready to draw and merge continuing faces | Walk `polish:<host:port>` (`dev/PolishShots`): No Fog visible on all four loaders (render distance 2, flat world), blue hit tint on NeoForge + Sodium, Better F3 on Forge + Embeddium without overlap. Skins walk on Fabric 26.4, 49 mannequins: Swoop's CPU time 279 / 188 → 116 / 123 µs per frame; frame rates within noise; same picture |
| Fit | Swoop notices are never wider than the screen (long words cut) and sit in their own toast slots: 26.x placed any toast taller than 32 by its own height (`Toast.yPos`), so a tall one lower in the stack landed over the next or past the bottom (Swoop's `VanillaToast.yPos`, and `ToastSlotMixin` in Core for vanilla's and other mods' toasts that don't place themselves). Swoop's Potion effects element replaces vanilla's effect icons while it's on (`HudEffectsMixin`). Toggle Sprint status defaults to the left column between Coordinates and Keystrokes (Keystrokes 0.58 → 0.64), clear of hotbar, chat and the edit-mode bar. Edit mode: the bar moves off HUD elements (top edge if clear, else just above them), otherwise draws them over itself and lets them take the click; "Blocked by server" fits inside its element | Walk `fit:<host:port>` (`dev/FitShots`) on Fabric 26.4 and 1.20.1: notices + a tall vanilla toast at 854x480 (GUI auto, 2), 640x480 (GUI 320x240), 1920x1080 (auto, 2), all inside the screen and in their slots; HUD defaults at 854x480 and 1024x768; edit mode with the bar raised, at the top, and drawn under elements. Release build passes on all four nodes |
| NeoForge / Forge servers | No Swoop beacon exists for NeoForge or Forge servers | NeoForge 26.4 client on a NeoForge 26.4.0.34 server and Forge 1.20.1 client on a Forge 47.4.28 server: joins clean, no Swoop toasts or policy, no profile hint (active stays as it was), no errors on either side; the rshift walk passes on both |
| Crash safety | Swoop Core writes `<game>/swoop/session.json` ("running" with the modules on, "stopped" on a clean exit), the launcher's safety-net contract from 1.8.9. On Forge and NeoForge the first write (when options exist) came before the mods were constructed, so it listed only `interface` and `othermods`; a module registered after a write now marks the file stale and the next client tick writes it again (`Session.refresh`) | `stopped` after every clean walk exit on 26.4 and 1.20.1. 2026-12-22, after the refresh: all 17 modules (Core's `cosmetics`, `friendtoasts`, `badges` and the full mod's) on NeoForge 26.4, Forge 1.20.1 and Forge 1.13.2 |

Profiles are built (step 7 above): a profile is a named overlay of `SwoopConfig`'s module values,
theme and menus (`common.profiles`, shared with 1.8.9).

## Walks per node (December 2026)

After the Core split, cosmetics on every node and the new patch releases, every NeoForge and
Forge node was walked with the full set, every Fabric node with `cosmetics` and `core` (their
other walks are in "Fabric versions by node" below), and each newly covered patch release with
`layouts` on its neighbour's jar. Each walk ran with the node's own jars in its own instance
against an offline Fabric server of the same game version; the server carried Swoop Beacon
(Keystrokes and Reach off, the `Building` hint, Spawn and Tower) wherever a beacon build exists
for that version, so `waypoints`, `rshift` and `api` there saw the server's side live. ✓ is a
walk that ran to its end with every step captured; blank wasn't run in this pass.

- `core` is Swoop Core alone (`JARS=core`): only Interface, Other mods and Cosmetics registered,
  the cape and wings drawn; with a beacon, its waypoints and policy arrive (`SWOOP-CORE api ...
  waypoints=2`). After the pass, `session.json` read `stopped` in all 87 instances whose last game
  ended cleanly, and `running` in the one stopped by the walk script (the Forge 1.16.5 `api` walk),
  as the launcher's safety net expects.
- `api` (`SWOOP-API blocked=[keystrokes reach] waypoints=2`) ran where the game can join by
  `--server`; Forge 1.16.5 shows Multiplayer greyed out for offline accounts and ignores it (as
  Fabric 1.16.5 without Fabric API does), so there the Server API was seen through `waypoints`
  and `rshift` (—). Nodes with no beacon build for their version (1.19.3, 1.19.2, 1.18.2, 1.17.1,
  1.15.2) ran against plain servers.
- ✗ (Forge): Forge 1.16.3 and 1.16.4 don't start on today's Java 8; ✗ (no Mixin): Forge 1.15 and
  1.15.1 ship no Mixin. Neither is offered Swoop.
- After merging the 1.13.2 nodes, Forge 1.14.4 with Swoop's Mixin loader and Swoop Performance
  into this work, the places where the two met were walked again with the rebuilt jars: `layouts`
  and `cosmetics` on `1.13.2-fabric`, `1.13.2-forge` and `1.14.4-forge`, `tweaks` on
  `1.13.2-fabric` (the hurt tint and Toggle Sprint now on 1.13.2), `core` on `1.14.4-fabric` (Core
  alone found Swoop Performance's modules too), and `layouts` on `26.4.1-fabric` and
  `1.20.1-forge`. The 1.13.2 rows above list only that pass; their earlier walks are in
  "Minecraft 1.13.2".
- Reruns: three walks failed first for reasons outside Swoop and passed on a second run (a test
  server whose world was damaged, a 1.20.1 login timeout, and shared game files being rewritten
  by another installer mid-walk on Forge 1.20.6).

| Node | Game | layouts | tweaks | waypoints | rshift | skins | fit | cosmetics | core | api |
|---|---|---|---|---|---|---|---|---|---|---|
| `26.4.1-fabric` | 26.4.1 |  |  |  |  |  |  | ✓ | ✓ |  |
| `26.3-fabric` | 26.3 |  |  |  |  |  |  | ✓ | ✓ |  |
| `26.2-fabric` | 26.2 |  |  |  |  |  |  | ✓ | ✓ |  |
| `26.1.2-fabric` | 26.1.2 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.21.11-fabric` | 1.21.11 |  |  |  |  |  |  |  | ✓ |  |
| `1.21.10-fabric` | 1.21.10 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.21.8-fabric` | 1.21.8 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.21.5-fabric` | 1.21.5 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.21.4-fabric` | 1.21.4 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.21.3-fabric` | 1.21.3 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.21.1-fabric` | 1.21.1 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.20.6-fabric` | 1.20.6 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.20.4-fabric` | 1.20.4 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.20.2-fabric` | 1.20.2 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.20.1-fabric` | 1.20.1 |  |  |  |  |  |  |  | ✓ |  |
| `1.19.4-fabric` | 1.19.4 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.19.3-fabric` | 1.19.3 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.19.2-fabric` | 1.19.2 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.18.2-fabric` | 1.18 | ✓ |  |  |  |  |  | ✓ |  |  |
| `1.18.2-fabric` | 1.18.2 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.18.2-fabric` | 1.18.1 | ✓ |  |  |  |  |  | ✓ |  |  |
| `1.17.1-fabric` | 1.17.1 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.16.5-fabric` | 1.16 | ✓ |  |  |  |  |  |  |  |  |
| `1.16.5-fabric` | 1.16.5 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.16.5-fabric` | 1.16.1 | ✓ |  |  |  |  |  |  |  |  |
| `1.15.2-fabric` | 1.15 | ✓ |  |  |  |  |  | ✓ |  |  |
| `1.15.2-fabric` | 1.15.2 |  |  |  |  |  |  | ✓ | ✓ |  |
| `1.15.2-fabric` | 1.15.1 | ✓ |  |  |  |  |  | ✓ |  |  |
| `1.14.4-fabric` | 1.14 | ✓ |  |  |  |  |  | ✓ |  |  |
| `1.14.4-fabric` | 1.14.4 | ✓ | ✓ |  |  | ✓ |  | ✓ | ✓ |  |
| `1.13.2-fabric` | 1.13.2 | ✓ | ✓ |  |  |  |  | ✓ |  |  |
| `26.4-neoforge` | 26.4 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `26.4-neoforge` | 26.4.1 | ✓ |  |  |  |  |  | ✓ |  |  |
| `26.3-neoforge` | 26.3 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `26.2-neoforge` | 26.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `26.1.2-neoforge` | 26.1.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.11-neoforge` | 1.21.11 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.10-neoforge` | 1.21.10 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.8-neoforge` | 1.21.8 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.5-neoforge` | 1.21.5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.4-neoforge` | 1.21.4 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.3-neoforge` | 1.21.3 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.1-neoforge` | 1.21.1 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.20.6-neoforge` | 1.20.6 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.20.4-neoforge` | 1.20.4 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.20.2-neoforge` | 1.20.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `26.4.1-forge` | 26.4 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ |
| `26.4.1-forge` | 26.4.1 |  |  |  |  |  |  | ✓ |  |  |
| `26.3-forge` | 26.3 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `26.2-forge` | 26.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `26.1.2-forge` | 26.1 | ✓ |  |  |  |  |  |  |  |  |
| `26.1.2-forge` | 26.1.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `26.1.2-forge` | 26.1.1 | ✓ |  |  |  |  |  |  |  |  |
| `1.21.1-forge` | 1.21 | ✓ |  |  |  |  |  |  |  |  |
| `1.21.11-forge` | 1.21.11 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.10-forge` | 1.21.10 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.10-forge` | 1.21.9 | ✓ |  |  |  |  |  |  |  |  |
| `1.21.8-forge` | 1.21.8 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.8-forge` | 1.21.7 | ✓ |  |  |  |  |  |  |  |  |
| `1.21.8-forge` | 1.21.6 | ✓ |  |  |  |  |  |  |  |  |
| `1.21.5-forge` | 1.21.5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.4-forge` | 1.21.4 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.3-forge` | 1.21.3 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.21.1-forge` | 1.21.1 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.20.6-forge` | 1.20.6 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.20.4-forge` | 1.20.4 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.20.4-forge` | 1.20.3 | ✓ |  |  |  |  |  |  |  |  |
| `1.20.2-forge` | 1.20.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.20.1-forge` | 1.20.1 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.19.2-forge` | 1.19 | ✓ |  |  |  |  |  |  |  |  |
| `1.19.4-forge` | 1.19.4 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `1.19.3-forge` | 1.19.3 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `1.19.2-forge` | 1.19.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `1.19.2-forge` | 1.19.1 | ✓ |  |  |  |  |  |  |  |  |
| `1.18.2-forge` | 1.18 | ✓ |  |  |  |  |  |  |  |  |
| `1.18.2-forge` | 1.18.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `1.18.2-forge` | 1.18.1 | ✓ |  |  |  |  |  |  |  |  |
| `1.17.1-forge` | 1.17.1 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `1.16.5-forge` | 1.16.5 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| `1.16.5-forge` | 1.16.4 | ✗ (Forge) |  |  |  |  |  |  |  |  |
| `1.16.5-forge` | 1.16.3 | ✗ (Forge) |  |  |  |  |  |  |  |  |
| `1.16.5-forge` | 1.16.2 | ✓ |  |  |  |  |  |  |  |  |
| `1.16.5-forge` | 1.16.1 | ✓ |  |  |  |  |  |  |  |  |
| `1.15.2-forge` | 1.15 | ✗ (no Mixin) |  |  |  |  |  |  |  |  |
| `1.15.2-forge` | 1.15.2 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `1.15.2-forge` | 1.15.1 | ✗ (no Mixin) |  |  |  |  |  |  |  |  |
| `1.14.4-forge` | 1.14.4 | ✓ |  |  |  |  |  | ✓ |  |  |
| `1.13.2-forge` | 1.13.2 | ✓ |  |  |  |  |  | ✓ |  |  |

## Structure (multi-loader)

One shared code set, thin loader layers, Stonecutter nodes `<minecraft>-<loader>`, each with
its own build script (`build.fabric|neoforge|forge.gradle.kts`) plus the shared
`swoop.gradle.kts`; two jars per node (`swoop-core-<mc>-<loader>.jar`, `swoop-<mc>-<loader>.jar`).
No Architectury API. Details in [mod-modern.md](mod-modern.md).

| Loader | Node | Build | In game |
|---|---|---|---|
| Fabric | 26.4.1 (runs on 26.4), 1.20.1; and every other node from 1.14.4 (runs on 1.14) to 26.3 (23 Fabric nodes in all, see "Fabric versions by node") | ✓ | Fully verified (steps 1–3 above), also standalone: jars in `mods/`, no `-Dswoop.*` / `-Dfabric.addMods` (26.4.1 menus walk passes, pack installed by the mod) |
| Legacy Fabric | 1.13.2 (see "Minecraft 1.13.2") | ✓ | menus, layouts, tweaks, waypoints (+ F3), rshift, cosmetics and Server API live against the Paper beacon; jars added by the launcher (`-Dfabric.addMods`) or from `mods/` |
| Quilt | Fabric jars | ✓ | Quilt Loader 0.30 on 1.20.1 (Quilt has no 26.4): menus walk passes, pack on first run. Quilt 0.30.2 on 26.3 and 1.21.11 (layouts walk), and 1.19.2, 1.16.5 and 1.14.4 (menus walk). The launcher passes Swoop's jars to Quilt with `-Dloader.addMods` (Quilt ignores `-Dfabric.addMods`) |
| NeoForge | 26.4 (26.4.0.34-beta; also runs on 26.4.1, 26.4.1.4-beta); and 13 more nodes from 1.20.2 to 26.3 (see "NeoForge versions by node") | ✓ | With Sodium (neoforge 0.9.4): title screen, settings (Swoop + Classic), HUD editor and style picker; Swoop pack on first run; "Other mods" lists Sodium. In world on the Fabric beacon server: HUD, policy (Keystrokes/Reach off), notification toast, 2 waypoints; jars put in `mods/` by the launcher |
| Forge | 1.20.1 (47.4.29, ModDevGradle Legacy, SRG + refmap); and 23 more nodes from 1.13.2 to 26.4.1 (see "Forge versions by node"; 1.13.2 and 1.14.4 with Swoop's Mixin loader) | ✓ | Every node from 1.15.2 walked with the full set, 1.13.2 and 1.14.4 with the walks in their rows (see "Walks per node"); with Embeddium 0.3.31 on 1.20.1 earlier. Server API live on 1.14.4, 1.16.5, 1.19.4, 1.20.4, 1.21.1, 1.21.11 and 26.3 |

Steps 4 and 5 on every loader: the walks `layouts`, `tweaks`, `waypoints` (+ F3) and `skins`
(`SWOOP_MODERN_SHOTS=<walk>:<host:port>`, `dev/*Shots`) pass on Fabric 26.4 and 1.20.1, NeoForge
26.4 + Sodium 0.9.4 and Forge 1.20.1 + Embeddium 0.3.31, and `layouts` + `tweaks` on
Fabulously Optimized 16.0.0-alpha.2 (133 mods: Mod Menu's button kept, Zoom handed to Zoomify).
Release builds (`-Pswoop.release`) pass `checkReleaseJar` on every node. Forge fixes found on the
way: Forge's Mixin 0.8.5 can't inject mid-constructor (Fabric-only `OptionsKeysMixin`), and
Forge 1.20.1 wants a `pack.mcmeta` in each mod jar.

## Fabric versions by node (1.14.1 to 26.3)

Besides 26.4.1 and 1.20.1, 21 more Fabric nodes (Quilt runs the same jars) cover every stable
Fabric version from 1.14.1 to 26.3 except those in "Not covered" below. Same two jars per node,
same features (except the modules left out on 1.14.x, below). The 1.20.2–26.3 nodes branch off
above the 1.20.1 code (`//? if >=1.20.2`-style cut-offs), the 1.14.4–1.19.4 nodes below it
(`//? if <1.20`-style), and the platform helpers (`Opts`, `Keys`, `Widgets`, `Mc`, `Gfx`'s
per-era drawing; see mod-modern.md, "Version notes") hide most of the differences.

For 1.20.2–26.3 a node covers several versions only where its jar loaded and passed the
`layouts` walk on each. Every node builds, passes `checkSplit`, the release build (`checkReleaseJar`) and a static
check of every mixin against that version's game jar (targets, injection points, ordinals,
handler signatures). Walks ran against offline Fabric servers on a flat world; "Server API" means
live against a beacon server (`mods/beacon-fabric`: Keystrokes and Reach turned off, the
`/swoop notify` toast, Spawn and Tower waypoints, `"profile": "Building"`), all of which arrived
(`SWOOP-API blocked=[keystrokes reach] waypoints=2`).

| Node | Game versions | Java | Checked in game | Sodium / Iris | Server API |
|---|---|---|---|---|---|
| `26.3-fabric` | 26.3 | 25 | layouts, tweaks, rshift, waypoints (+ F3), skins, fit; Quilt 0.30.2 layouts | Sodium 0.9.4 + Iris 1.12.3 | Live (beacon 26.3) |
| `26.2-fabric` | 26.2 | 25 | layouts, tweaks, rshift, waypoints, skins | Sodium 0.9.2 + Iris 1.11.4 | Live (beacon 26.2) |
| `26.1.2-fabric` | 26.1, 26.1.1, 26.1.2 | 25 | layouts on all three; tweaks, rshift, waypoints, skins on 26.1.2 | Sodium 0.9.2 + Iris 1.11.4 (26.1.2) | Live (beacon 26.1.2) |
| `1.21.11-fabric` | 1.21.11 | 21 | layouts, tweaks, rshift, waypoints, skins; Quilt layouts | Sodium 0.8.15 + Iris 1.10.8 | Live (beacon 1.21.11) |
| `1.21.10-fabric` | 1.21.9, 1.21.10 | 21 | layouts on both; tweaks, rshift on 1.21.10 | Sodium 0.7.3 + Iris 1.9.7 on both | Live on 1.21.10 (beacon 1.21.1 build) |
| `1.21.8-fabric` | 1.21.6, 1.21.7, 1.21.8 | 21 | layouts on all three; tweaks, rshift, waypoints, skins on 1.21.8 | Sodium 0.7.3 + Iris 1.9.6 on 1.21.8 and 1.21.6 | Live on 1.21.8 |
| `1.21.5-fabric` | 1.21.5 | 21 | layouts, tweaks, rshift, waypoints, skins | Sodium 0.6.13 + Iris 1.8.11 | Live |
| `1.21.4-fabric` | 1.21.4 | 21 | layouts, tweaks, rshift, waypoints, skins | Sodium 0.6.13 + Iris 1.8.8 | Live |
| `1.21.3-fabric` | 1.21.2, 1.21.3 | 21 | layouts on both; tweaks, rshift, waypoints, skins on 1.21.3 | Sodium 0.6.2 + Iris 1.8.1 on both | Live on 1.21.3 |
| `1.21.1-fabric` | 1.21, 1.21.1 | 21 | layouts on both; tweaks, rshift, waypoints, skins on 1.21.1 | Sodium 0.8.15 + Iris 1.8.14-beta.1 (1.21.1), Sodium 0.6.13 + Iris 1.8.8 (1.21) | Live on 1.21.1 |
| `1.20.6-fabric` | 1.20.5, 1.20.6 | 21 | layouts on both; tweaks, rshift, waypoints, skins on 1.20.6 | Sodium 0.5.11 + Iris 1.7.2 (1.20.6), Sodium 0.5.8 + Iris 1.7.0 (1.20.5) | Live on 1.20.6 (beacon 1.20.6) |
| `1.20.4-fabric` | 1.20.3, 1.20.4 | 17 | layouts on both; tweaks, rshift, waypoints, skins on 1.20.4 | Sodium 0.5.8 + Iris 1.7.2 on both | Live on 1.20.4 (beacon 1.20.4) |
| `1.20.2-fabric` | 1.20.2 | 17 | layouts, tweaks, rshift, waypoints, skins | Sodium 0.5.5 + Iris 1.6.14 | Live (beacon 1.20.4 build) |
| `1.19.4-fabric` | 1.19.4 | 17 | `menus`, `layouts`, `tweaks`, `waypoints` (+ F3), `rshift`, `skins`, `fit`, `polish`; `api`, `waypoints`, `rshift` against the 1.19.4 Fabric beacon; `menus` + `tweaks` with Sodium 0.4.10, Iris 1.6.11 and the rest of the Swoop pack (76 mods) | with the Swoop pack, see walks | Live (beacon 1.19.4) |
| `1.19.3-fabric` | 1.19.3 | 17 | `menus`, `layouts`, `tweaks` (the pause menu's buttons sit in a grid widget on 1.19.3; Swoop looks inside it) | — | — |
| `1.19.2-fabric` | 1.19 to 1.19.2 | 17 | `menus`, `layouts`, `tweaks` on 1.19.2; `menus` on 1.19 and 1.19.1; `menus` + `tweaks` with the Swoop pack (Sodium 0.4.4, Iris); Quilt: `menus` | with the Swoop pack, see walks | — |
| `1.18.2-fabric` | 1.18 to 1.18.2 | 17 | `layouts`, `tweaks`; `menus` + `tweaks` with the Swoop pack (Sodium, Iris) | with the Swoop pack, see walks | — |
| `1.17.1-fabric` | 1.17, 1.17.1 | 16 | `layouts`, `tweaks` on 1.17.1; `menus` on 1.17; `tweaks` with the Swoop pack (Sodium 0.3.4, Iris 1.2.7) | with the Swoop pack, see walks | — |
| `1.16.5-fabric` | 1.16 to 1.16.5 | 8 | `menus`, `layouts`, `tweaks` on 1.16.5; `menus` on 1.16.2, 1.16.3, 1.16.4; `waypoints` (+ F3) and `rshift` against the 1.16.5 Fabric beacon; `menus` + `tweaks` with the Swoop pack (Sodium 0.2.0, Iris 1.4.5); Quilt: `menus`; own skin offline (`localskin`) | with the Swoop pack, see walks | Live (beacon 1.16.5) |
| `1.15.2-fabric` | 1.15 to 1.15.2 | 8 | `menus`, `layouts`, `tweaks`, `skins`; Swoop Performance (docs/perf.md, 1.15.2 only): its settings walk alone, with Mod Menu, in the Swoop pack and on Quilt, `menus` again with it | Swoop Performance (no Sodium for 1.14–1.15) | — |
| `1.14.4-fabric` | 1.14 to 1.14.4 | 8 | `menus`, `layouts`, `tweaks` on 1.14.4; `menus` on 1.14.1, 1.14.2, 1.14.3; `localskin`; Quilt: `menus`. Walked again (`layouts`, `tweaks` on 1.14.4) after the title and pause screen mixins stopped extending `Screen` below 1.15; Swoop Performance (1.14.1 to 1.14.4): its settings walk alone and in the Swoop pack | Swoop Performance (no Sodium for 1.14–1.15) | — |
| `1.13.2-fabric` | 1.13.2 (Legacy Fabric) | 8 | `menus`, `layouts`, `tweaks`, `waypoints` (+ F3), `rshift`, `hud`, `cosmetics`; see "Minecraft 1.13.2" | none measured a win (docs/perf.md, "1.13.2") | Live (Paper 1.13.2 + beacon) |

The two ports were done side by side and merged (the 1.20.2–26.3 branches above the 1.20.1 code,
the 1.14.4–1.19.4 ones below it). After the merge every node was built normally and with
`-Pswoop.release` (`checkSplit`, `checkReleaseJar`), every Fabric node's mixins were checked
against its game jar (targets, injection points, ordinals, handler signatures), the 1.14.4–1.21.11
nodes also with `scripts/modern-refcheck.sh` against every patch release they claim, and each
node's Stonecutter output was compared with what its own branch had produced. In game: `layouts`
on every Fabric node, NeoForge 26.4 and Forge 1.20.1, and `tweaks` on 26.4.1, 1.21.11, 1.20.1,
1.19.4, 1.16.5 and 1.14.4, all passing and matching the earlier shots. The comparison caught two
blocks git had merged cleanly that gave older nodes the newer code (the waypoint dimension name
on 1.14.4 and 1.15.2, and `Gfx`'s `GuiGraphics` import below 1.20); both were fixed.

### 1.20.2 to 26.3

What the walks showed, on every node unless noted: the title screen in every preset, the layout
editor and its drag, the Classic theme, Swoop's loading overlay, every pause preset in a world;
the Right Shift panel over the title screen and the world (search, a module page, Settings,
Profiles, Classic, edit mode with the profile switcher, the server's profile hint and the
player's rule winning over it); the HUD in the world; tweaks (fullbright, coloured hitboxes,
custom crosshair, zoom, held item, 5x crits, clear water, low fire, the Toggle Sprint status with
vanilla's toggle set); waypoints (Home plus the server's Spawn and Tower in the world, list and
edit screens) and Better F3 (Swoop, vanilla and reduced); 3D skin layers on the player's own
model (26.x also with 49 mannequins: about 6k quads and 0.3–0.4 ms of Swoop CPU per frame; there's
no mannequin entity before 1.21.9). 26.3's `fit` walk: notices and a tall vanilla toast stay in
their slots at 854x480, 640x480 and full size.

The four earlier nodes were rebuilt from the same source and walked again afterwards: Fabric
26.4.1 (layouts, Server API, tweaks, rshift on a 26.4.1 beacon server) and 26.4 (layouts),
NeoForge 26.4 (layouts, Server API on the Fabric 26.4 beacon), Fabric 1.20.1 (layouts, Server
API, tweaks, rshift; layouts with Sodium 0.5.13 + Iris 1.7.6) and Forge 1.20.1 (layouts, Server
API). All passed. A 26.4.1 client can't join a 26.4 server (and 1.21.6 can't join 1.21.8): use a
server of the client's own protocol for in-world walks.

Found and fixed on the way:

- **Quilt didn't load Swoop at all**: Quilt Loader 0.30 reads only `-Dloader.addMods`, not
  `-Dfabric.addMods` (seen on 26.3: four mods loaded). The launcher now passes Swoop's jars to
  Quilt with `-Dloader.addMods` (the older-versions port found and fixed the same thing; the
  merge kept that one implementation, which passes only Quilt's property).
- **Sodium 0.5 crashed the game at start** (1.20.1–1.20.6): the dev-only window focus hints were
  set from a `@Redirect` of `glfwCreateWindow`, which Sodium 0.5 redirects too. `WindowMixin` now
  redirects `glfwDefaultWindowHints` instead (an injection there fails on Forge's Mixin, which
  can't inject mid-constructor).
- Before 26.4 (and down to 1.20.2), vanilla's loading-overlay draw method also advances the
  progress, finishes the reload and removes the overlay; Swoop's replacement does the same (the
  first 26.3 walk sat on the title screen with the overlay still up).
- 1.21.2–1.21.5 and 1.20.2+: `Screen.render` draws the background after Swoop's content, which
  covered Swoop's own screens; Swoop now draws the background first and skips the second call.
- 1.20.2–1.20.4: vanilla's packet reader dropped payloads on unknown channels; Core keeps Swoop's
  channels and `minecraft:register` (`PayloadCodecMixin` on `readPayload`).
- Fog: 1.21.9–1.21.11 send fog values to the GPU inside `setupFog`, so No Fog and Clear Water edit
  them as they're passed on; 1.21.2–1.21.5 replace the returned values; up to 1.21.1 through
  `RenderSystem` as on 1.20.1.

Version gaps that remain (not regressions):

- Retained HUD drawing (`Gfx.retain`) is 26.4 only; older versions draw the HUD directly.
- Menu blur behind Swoop's screens from 1.21.2 (vanilla's blur); below that the world is only
  dimmed, though vanilla 1.20.5–1.21.1 has a blur Swoop could use. On 1.21.3/1.21.4 the dim
  shows Swoop's title screen faintly behind the Classic-theme panel.
- Hitbox colours on 1.21.9–1.21.10 set the box colour but not its alpha.
- The tweaks walk's `damage` command prints "Target is invulnerable to the given damage type"
  on 1.20.2+ (the golem's hit invulnerability); the hit tint shows in the particles shot. No Fog
  still looks like vanilla in the walk's shots (render distance), as on 26.4.
- Beacon builds for 1.21.1 (runs on 1.21–1.21.10), 1.20.6 and 1.20.4 exist for these checks but
  the app's Host screen doesn't offer them yet (it offers 26.4, 26.3, 26.2, 26.1.x, 1.21.11,
  1.20.1).

### 1.14.1 to 1.19.4

The eight nodes below 1.20.1. Their differences live in `//? if <1.20`-style branches below
the 1.20.1 code and in the platform helpers.

Seen in those walks: the restyled title screen in every preset and the layout editor, the
pause menu in every preset (its old title text hidden under Swoop's logo), the loading
overlay, the Right Shift panel (Swoop and Classic themes) and HUD editor, the HUD in world,
every tweak (crosshair, fullbright, coloured hitboxes, held item, zoom, hit tint, 5x crits,
low fire, no water overlay, toggle sprint status), Better F3, waypoints in the world, list and
edit screens. Server API on 1.19.4 and 1.16.5 (`mods/beacon-fabric` builds for both now):
policy turned off Keystrokes and Reach ("Disabled by server", "Blocked" in edit mode), the
`/swoop notify` toast, the server's Spawn and Tower waypoints, and the server's profile hint
(`Building`) switching the profile. The built-in pack is installed and turned on with the
running version's pack format (no "made for a newer version" note). Release builds pass
`checkSplit` and `checkReleaseJar` on every node. After the port the existing nodes were walked
again: 26.4.1 and 1.20.1 Fabric `layouts` + `tweaks`, NeoForge 26.4 and Forge 1.20.1 `layouts`.

Each node's jars were also checked against every patch release it claims, and the ones it
doesn't, with `scripts/modern-refcheck.sh` (members, mixin targets, shadows, injector
signatures and `@At` calls against that version's intermediary jar).

1.14.x has every module too, with code of its own where 1.14 differs:

| Module | On 1.14 | Seen |
|---|---|---|
| Hit Colour | 1.14 tints hurt mobs with GL state, not an overlay texture: `HitColourGlMixin` (listed before 1.15 only) changes the four values vanilla puts in its tint buffer | Blue tint on the golem in the `tweaks` walk on 1.14.4 |
| 3D Skin Layers | Entity models draw with GL: `Skins3DMixin` hooks `ModelPart.render(float)` and `Skins3D.renderGl` draws the same cubes through the Tesselator after `translateTo` | `skins` walk on 1.14.4 with an offline skin that has a hat (`--skin`): 3D and flat differ |
| Toggle Sprint and its HUD status | 1.14 has no vanilla Sprint/Sneak toggles: a tap of Sprint or Sneak makes Swoop hold the key (`KeyHoldMixin` on `KeyMapping.isDown`, listed before 1.15 only); a second tap lets go | `tweaks` walk on 1.14.4: "Sprint toggled" in the status element after a tap |
| Swoop wings | GL layer (`WingsLayer`'s 1.14 era) | `cosmetics` walk on 1.14.4 and 1.14 |

Smaller differences: before 1.19.4 Server API notices fit one 32-pixel toast slot (title and
one line; the game stacks toasts in fixed slots there). Before 1.19.4 the smithing sheet and
before 1.19.3 the creative tabs sheet of the Swoop pack are left out (their layout differs),
so those screens show vanilla's. The Swoop pack for 1.14 and 1.15 has no Sodium family (no
builds): LazyDFU and Dynamic FPS, plus Swoop Performance next to Swoop (docs/perf.md, "1.14 and 1.15").

The patch releases that had no jar now run their neighbour's, each walked in game (`layouts`,
and `cosmetics` where noted): 1.14 (1.14.4 jar: the pause screen's flag is read by reflection
where it exists), 1.15 and 1.15.1 (1.15.2 jar: the window is named on the first tick, and texture
registration, which returns a value there, is found by its parameters), 1.16.1 (1.16.5 jar:
FormattedText pause title in intermediary names, the biome through the static registries, no
frame capture for the last-world background), 1.16 (the same), 1.18 and 1.18.1 (1.18.2 jar:
biome and RegistryAccess by reflection, no copyright widget there). `cosmetics` passed on 1.14,
1.15, 1.15.1, 1.18 and 1.18.1. (The first 1.14 and 1.16 joins timed out because the test servers'
worlds were damaged; with fresh worlds both joined.)

## NeoForge versions by node (1.20.2 to 26.3)

Besides 26.4, 13 NeoForge nodes, one per NeoForge line, built from the same source as the
Fabric nodes of the same versions (the Minecraft code is shared; only `src/loader/neoforge`
differs). Same two jars per node; the launcher copies them into `mods/` of NeoForge instances
(`compat.rs`). A node covers several versions (`COVERS` in `crates/swoop-core/build.rs`) only where its jar loaded and passed the
`layouts` walk on each. Every node builds, passes `checkSplit` and the release build
(`checkReleaseJar`), and its mixins were checked statically against the game NeoForge's
installer produced for every version it covers (the patched client, so NeoForge's own patches
are included). Walks ran with the NeoForge client against offline Fabric servers (flat world);
"Server API" is live against the Fabric beacon (Keystrokes and Reach turned off, the
`/swoop notify` toast, Spawn and Tower waypoints: `SWOOP-API blocked=[keystrokes reach]
waypoints=2`).

| Node | Game versions | NeoForge | Java | Checked in game | Performance mod | Server API |
|---|---|---|---|---|---|---|
| `26.3-neoforge` | 26.3 | 26.3.0.119 | 25 | layouts, tweaks | Sodium 0.9.4 (layouts) | Live (beacon 26.3) |
| `26.2-neoforge` | 26.2 | 26.2.0.95 | 25 | layouts | Sodium 0.9.4 | Live (beacon 26.2) |
| `26.1.2-neoforge` | 26.1.2 | 26.1.2.130 | 25 | layouts, tweaks | Sodium 0.9.4 | Live (beacon 26.1.2) |
| `1.21.11-neoforge` | 1.21.11 | 21.11.48 | 21 | layouts, tweaks | Sodium 0.8.15 | Live (beacon 1.21.11) |
| `1.21.10-neoforge` | 1.21.9, 1.21.10 | 21.9.16-beta, 21.10.64 | 21 | layouts on both | Sodium 0.7.3 (1.21.10) | Live on 1.21.10 (beacon 1.21.1 build) |
| `1.21.8-neoforge` | 1.21.7, 1.21.8 | 21.7.25-beta, 21.8.57 | 21 | layouts on both; tweaks on 1.21.8 | Sodium 0.7.3 (1.21.8) | Live on 1.21.8 |
| `1.21.5-neoforge` | 1.21.5 | 21.5.101 | 21 | layouts | Sodium 0.6.13 | Live |
| `1.21.4-neoforge` | 1.21.4 | 21.4.161 | 21 | layouts | Sodium 0.6.13 | Live |
| `1.21.3-neoforge` | 1.21.2, 1.21.3 | 21.2.1-beta, 21.3.100 | 21 | layouts on both | Sodium 0.6.13 (1.21.3) | Live on 1.21.3 |
| `1.21.1-neoforge` | 1.21, 1.21.1 | 21.0.167, 21.1.268 | 21 | layouts on both; tweaks on 1.21.1 | Sodium 0.8.15 (1.21.1) | Live on 1.21.1 |
| `1.20.6-neoforge` | 1.20.5, 1.20.6 | 20.5.21-beta, 20.6.144 | 21 | layouts on both | Embeddium 0.3.20 (1.20.6) | Live on 1.20.6 |
| `1.20.4-neoforge` | 1.20.4 | 20.4.253 | 17 | layouts, tweaks, menus | Embeddium 0.3.25 | Live (beacon 1.20.4) |
| `1.20.2-neoforge` | 1.20.2 | 20.2.93 | 17 | layouts, tweaks, menus | Embeddium 0.2.12 | Live (beacon 1.20.4 build) |

1.20.1 has no node of its own: NeoForge there (47.1.x) is a continuation of Forge 47 that runs
Forge's mods, so the launcher gives it the `1.20.1-forge` jars. Checked with NeoForge 47.1.106 and
the Swoop pack: title screen, and the HUD on a server.

The performance mod is the newest NeoForge build Modrinth has for that version (Sodium's own
NeoForge builds from 1.21; Embeddium before), walked with `layouts` in its own instance.

The NeoForge layer per era (`src/loader/neoforge`, which now takes Stonecutter version comments
like `src/main`: `swoop.gradle.kts` passes it relative to the node):

| NeoForge | HUD | Config button | Swoop's channels |
|---|---|---|---|
| 20.2 (1.20.2) | `RegisterGuiOverlaysEvent` | `ConfigScreenHandler.ConfigScreenFactory` | Forge-style event channels (`NetworkRegistry.ChannelBuilder`, any version accepted); NeoForge sends `minecraft:register` for them |
| 20.4 | same | same | `RegisterPayloadHandlerEvent`, a registrar per namespace, optional `play` payloads (handlers moved to the client thread). On a server without NeoForge, NeoForge registers only its configuration channels, so Core sends Swoop's play channels in NeoForge's own `MinecraftRegisterPayload` on join (`LoaderImpl.registerPlayChannels`) |
| 20.5 to 21.5 | `RegisterGuiLayersEvent` | `IConfigScreenFactory` | `RegisterPayloadHandlersEvent`, optional `playBidirectional` with a `DirectionalPayloadHandler` |
| 21.7 to 26.3 | same (`GuiLayer`) | same | `playBidirectional(type, codec, server, client)` |
| 26.4 | `RegisterHudLayersEvent` | same | same |

Up to 20.4 the `@Mod` annotation has no `dist`, so the entrypoints take the `Dist` and do
nothing on a server. Other differences found on the way:

- NeoForge 20.4 and older read `META-INF/mods.toml` (not `neoforge.mods.toml`), want a
  `pack.mcmeta` in each mod jar (as Forge 1.20.1 does; a loading warning otherwise), and 20.2
  reads `mandatory` instead of `type` in dependencies (the 20.x jars carry both; 20.4 reads
  `mandatory` only when `type` is missing). `swoop.gradle.kts` does this for those nodes.
- NeoForge 20.2 and 20.4 replace `ClientPacketListener.handleCustomPayload(payload)`, which
  Core's `ServerApiMixin` hooked; the static check against their patched clients caught it, and
  that hook is left out there (Swoop's channels reach Core through NeoForge).
- NeoForge 20.2 has no ModDevGradle bundle (its maven artifacts predate it): the node compiles
  against vanilla 1.20.2 from NeoForm plus NeoForge's, FML's and the event bus's jars
  (`deps.neoform` and friends in its `gradle.properties`); its mixins are checked against the
  installer's patched client like the others.
- F3: NeoForge 20.x to 21.8 fire their debug-text event and then call vanilla's `renderLines`,
  so Better F3's hook works as on Fabric (no Forge-style handling needed).

Not covered:

- **26.4.1** is covered by the 26.4 jar now that NeoForge has a build (26.4.1.4-beta):
  `layouts` and `cosmetics` pass.
- **26.1 and 26.1.1**: NeoForge has only betas (26.1.0.19, 26.1.1.15), whose bundled
  MixinExtras 0.5.3 crashes on any `@Redirect` compiled against the newer Mixin (a
  `ClassCastException` in its redirect wrapper, at the first toast). 26.1.2 (MixinExtras 0.5.5)
  is fine.
- **1.21.6**: NeoForge has only betas (21.6.20) with the older payload API (one handler,
  `DirectionalPayloadHandler`), which 21.7 removed; the 1.21.8 jar stops at mod loading there.
  A node of its own would cover it.
- **1.20.3**: NeoForge has only betas (20.3.8), still with 20.2's networking (no
  `RegisterPayloadHandlerEvent`); the 1.20.4 jar stops at mod loading there.
- **1.20.1**: NeoForge 47.1 still uses Forge's packages (`net.minecraftforge`); not tried with
  the Forge 1.20.1 jars, and no NeoForge build of its own.

## Forge versions by node (1.15.2 to 26.4.1)

Besides 1.20.1, 21 more Forge nodes, one per Forge line people play (1.19.3 added in December 2026), built from the same source
as the Fabric nodes of the same versions. Same two jars per node; the launcher copies them into
`mods/` of Forge instances (`compat.rs`), and `swoop_pack::buildable()` builds a Swoop pack for
each. Most nodes claim only the version they were walked on, and their `mods.toml` range is that
one version. Two cover a pair of versions, and their range and the launcher (`COVERS` in `crates/swoop-core/build.rs`) say so:
`26.4.1-forge` declares `[26.4,26.5)` and is offered for 26.4 and 26.4.1, and `1.20.1-forge`
declares `[1.20,1.20.2)` and is offered for 1.20 and 1.20.1 (the "Game versions" column below).
Every node builds, passes `checkSplit` and the release build (`checkReleaseJar`), and its mixins
were checked statically: the ModDevGradle nodes against Forge's patched game, the Loom nodes
against vanilla's (Forge's own patches there are covered by the walks, which fail on any
mixin that doesn't apply). Walks ran with the Forge client against offline Fabric servers (flat
world); "Server API" is live against the Fabric beacon (`SWOOP-API blocked=[keystrokes reach]
waypoints=2`, the server's Spawn and Tower waypoints, the `Building` profile hint). `modlist`
opens Swoop's settings through the config screen Swoop Core registers with Forge, as the mods
screen's Config button does.

| Node | Game versions | Forge | Java | Build | Checked in game | Performance mod | Server API |
|---|---|---|---|---|---|---|---|
| `26.4.1-forge` | 26.4, 26.4.1 | 67.0.8, 68.0.1 | 25 | Loom | layouts on both; modlist on 26.4; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town (26.4.1) | Swoop Performance (entity culling; no Embeddium or Entity Culling build; docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1") | — |
| `26.3-forge` | 26.3 | 66.1.13 | 25 | Loom | layouts, tweaks, waypoints (+ F3); Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town | Swoop Performance (entity culling; no Embeddium or Entity Culling build; docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1") | Live (beacon 26.3) |
| `26.2-forge` | 26.2 | 65.1.10 | 25 | Loom | layouts; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town | Swoop Performance (entity culling; no Embeddium or Entity Culling build; docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1") | — |
| `26.1.2-forge` | 26.1 to 26.1.2 | 62.0.9, 63.0.2, 64.1.8 | 25 | Loom | layouts; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town (26.1.2) | Swoop Performance (entity culling; no Embeddium or Entity Culling build; docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1") | — |
| `1.21.11-forge` | 1.21.11 | 61.2.6 | 21 | Loom | layouts; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town | Swoop Performance (entity culling; no Embeddium or Entity Culling build; docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1") | Live (beacon 1.21.11) |
| `1.21.10-forge` | 1.21.9, 1.21.10 | 59.0.5, 60.1.18 | 21 | Loom | layouts; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town (1.21.10) | Swoop Performance (entity culling; Entity Culling's frame time for less CPU, docs/perf.md) | — |
| `1.21.8-forge` | 1.21.6 to 1.21.8 | 56.0.9, 57.0.3, 58.1.26 | 21 | Loom | layouts, tweaks, modlist; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town (1.21.8) | Swoop Performance (entity culling; Entity Culling's frame time for less CPU, docs/perf.md) | — |
| `1.21.5-forge` | 1.21.5 | 55.1.18 | 21 | Loom | layouts; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town | Swoop Performance (entity culling; Entity Culling's frame time for less CPU, docs/perf.md) | — |
| `1.21.4-forge` | 1.21.4 | 54.1.22 | 21 | Loom | layouts; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town | Swoop Performance (entity culling; Entity Culling's frame time for less CPU, docs/perf.md) + ImmediatelyFast | — |
| `1.21.3-forge` | 1.21.3 | 53.1.16 | 21 | Loom | layouts; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town | Swoop Performance (entity culling; Entity Culling's frame time for less CPU, docs/perf.md) + ImmediatelyFast | — |
| `1.21.1-forge` | 1.21, 1.21.1 | 51.0.33, 52.1.22 | 21 | Loom | layouts; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town (1.21.1) | Swoop Performance (entity culling; Entity Culling's frame time for less CPU, docs/perf.md) + ImmediatelyFast | Live (beacon 1.21.1) |
| `1.20.6-forge` | 1.20.6 | 50.2.17 | 21 | Loom | layouts, tweaks; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town | Swoop Performance (entity culling; Entity Culling's frame time for less CPU, docs/perf.md) + ImmediatelyFast | — |
| `1.20.4-forge` | 1.20.3, 1.20.4 | 49.0.2, 49.2.13 | 17 | Loom + SRG | layouts, rshift; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town (1.20.3 and 1.20.4) | Swoop Performance (entity culling; Entity Culling's frame time for less CPU, docs/perf.md) + ImmediatelyFast | Live (beacon 1.20.4) |
| `1.20.2-forge` | 1.20.2 | 48.1.0 | 17 | Loom + SRG | layouts | Embeddium 0.2.10 (layouts) | — |
| `1.20.1-forge` | 1.20, 1.20.1 | 47.4.29 | 17 | MDG Legacy | layouts, modlist (again after the entrypoints moved) | Embeddium 0.3.31 (earlier) | Live (earlier) |
| `1.19.4-forge` | 1.19.4 | 45.4.5 | 17 | MDG Legacy | layouts, rshift, waypoints (+ F3) | Rubidium 0.6.4 (layouts) | Live (beacon 1.19.4) |
| `1.19.3-forge` | 1.19.3 | 44.1.23 | 17 | MDG Legacy | layouts, cosmetics (new node) | none | — |
| `1.19.2-forge` | 1.19 to 1.19.2 | 41.1.0, 42.0.9, 43.5.2 | 17 | MDG Legacy | layouts, tweaks, modlist | Embeddium 0.3.18.1 (layouts) | — |
| `1.18.2-forge` | 1.18 to 1.18.2 | 38.0.17, 39.1.2, 40.3.12 | 17 | MDG Legacy | layouts, tweaks, modlist | Embeddium 0.3.18 (layouts) | — |
| `1.17.1-forge` | 1.17.1 | 37.1.1 | 16 | MDG Legacy | layouts, modlist; Swoop Performance (docs/perf.md): Config button alone and with Swoop, culling in the benchmark town | Swoop Performance (entity culling and chunk handling; beat Entity Culling 1.5.0, docs/perf.md) | — |
| `1.16.5-forge` | 1.16.1, 1.16.2, 1.16.5 | 32.0.108, 33.0.61, 36.2.42 | 8 | Loom + SRG | layouts, tweaks, rshift, waypoints (+ F3), modlist; also through the launcher's own copy in `mods/` | Embeddium 0.3.18 (layouts) | Live: server waypoints and profile hint (rshift, waypoints walks) |
| `1.15.2-forge` | 1.15.2 | 31.2.57 | 8 | Loom + SRG | layouts, modlist; Swoop Performance: Config button alone and with Swoop, culling in a world | Swoop Performance (no Sodium port) | — |
| `1.14.4-forge` | 1.14.2, 1.14.3, 1.14.4 | 26.0.63, 27.0.60, 28.2.26 | 8 | Loom + SRG, Swoop's Mixin loader | 1.14.4: menus, layouts, tweaks, waypoints (+ F3), rshift, modlist, cosmetics, with Swoop's loader and (earlier) with MixinBootstrap 1.1.0; menus on 1.14.2 and 1.14.3; Swoop Performance on all three: Config button with Swoop, culling in a world; alone (with the loader) on 1.14.4 | Swoop Performance (no Sodium port) | Live (Paper 1.14.4 + beacon: policy, `/swoop notify` toast, `Building` hint) |
| `1.13.2-forge` | 1.13.2 | 25.0.223 | 8 | Loom + SRG on Swoop's 1.13.2 names, Swoop's Mixin loader | menus, layouts, tweaks, waypoints (+ F3), rshift, modlist, cosmetics (Forge 1.13.2 server); Core alone joins | Tritium 0.1.0 (fps walk; no measurable win) | Live on the Paper beacon until Forge's own timeout (below) |

After merging the NeoForge and legacy Forge ports, the Forge jars were rebuilt and walked
again: `layouts` on 1.16.5, 1.19.2, 1.21.8 and 26.3, Server API on 1.20.4 and 26.3, all passing.

"—" means no beacon walk on that node; those joins went to plain servers without errors.
OptiFine can't be fetched automatically, so it wasn't tried. Forge has no Embeddium/Rubidium
builds on Modrinth after 1.20.2 (Embeddium moved to NeoForge), so the newer nodes ran without
a performance mod. Swoop Performance now covers Forge 1.17.1 and 1.20.3 to 26.x; on 1.20.4 to
1.21.10, where tr7zw's Entity Culling has Forge builds, it gets the same frame time for less CPU, so
the Swoop pack leaves Entity Culling out and keeps ImmediatelyFast up to 1.21.4 (docs/perf.md,
"Forge 1.17.1 and 1.20.3 to 26.4.1"; Swoop Performance's culling stands aside if a player adds
Entity Culling). The settings walk and world check
(`scripts/perf-check-forge.sh --game <v> --walk --with-core`) passed on each shipped node: its own
screen from the Config button with culling switched off and on (the file follows), Swoop's
settings on Performance with Swoop Core, and in the benchmark town 198 of 198 villagers and 396 of
396 chests inside the houses culled.

How the nodes are built (`docs/mod-modern.md`, "Build"): ModDevGradle Legacy handles only
Forge 1.17 to 1.20.1, and ForgeGradle doesn't run on Gradle 9, so the other nodes use
`build.forge-loom.gradle.kts`: Loom provides the game with Mojang names, Forge's jars go on the
compile classpath, and for the versions Forge runs with SRG names (1.15.2, 1.16.5, 1.20.2,
1.20.4) `src/forgeTools` remaps Forge's API jar to Mojang names and the finished jar to SRG
with tiny-remapper (Mixin annotations included, so no refmap), from MCPConfig's mappings.

The Forge layer per era (`mc.core.loader.forge.SwoopCoreForge`, `mc.loader.forge.SwoopForge`,
in `src/main` so Stonecutter's version comments apply):

| Forge | HUD | Config button | Keys | Swoop's channels |
|---|---|---|---|---|
| 1.15, 1.16 | `RenderGameOverlayEvent.Post` (type `ALL`); F3 text from `RenderGameOverlayEvent.Text` | `ExtensionPoint.CONFIGGUIFACTORY` | `ClientRegistry` at client setup | vanilla packets (raw payloads), as on Fabric |
| 1.17, 1.18 | same | `ConfigGuiHandler.ConfigGuiFactory` | same | same |
| 1.19 to 1.20.1 | `RenderGuiEvent.Post`; F3 from `CustomizeGuiOverlayEvent.DebugText` | `ConfigScreenHandler.ConfigScreenFactory` | `RegisterKeyMappingsEvent` | same |
| 1.20.2, 1.20.4 | same | same | same | Forge event channels, any version accepted (`ChannelBuilder`) |
| 1.20.6 to 1.21.5 | vanilla's `Gui` (Fabric's `HudMixin`, after Forge's early return) | same | same | vanilla's codec hooks, as on Fabric |
| 1.21.6 to 1.21.11 | same | same | same, through event bus 7's per-event bus | same |
| 26.x | same | same | `RegisterKeyMappingsEvent.BUS`; 26.4 passes the loading context to the constructor | same |

Found and fixed on the way:

- Forge 1.17 and 1.18 add a `setupFog` overload with the partial tick that does the work (No
  Fog and Clear Water target it there).
- Forge 1.17 has no slf4j: Swoop logs through log4j there (the walks saw nothing at first).
- Forge 1.20.2 to 1.20.4 keep unknown payloads in their own payload type and crash on any
  other (the first beacon joins disconnected with a `NullPointerException`); Swoop's channels
  are Forge event channels there. From 1.20.5 Forge decodes unknown channels with vanilla's
  codec, so Fabric's payload mixins work unchanged.
- From 1.17 Forge keeps Mojang class names at run time (only members are SRG): the remap keeps
  them (TSRG2's `net/minecraft/src/C_*` names stopped 1.20.2 at mod loading).
- Forge's Mixin doesn't know every compatibility level: `JAVA_17` on 1.20.6 (Mixin 0.8.5),
  `JAVA_21` on 26.x (0.8.7); `mod.mixin_java` per node.
- 26.x: `ModList.isLoaded` throws until Forge has indexed the mods (treated as not loaded; the
  "Other mods" check runs again later).
- The mod jars' `pack.mcmeta` declares the node's format plus a range (`supported_formats`,
  `min_format`/`max_format`) so the newer pack rules accept it.

Not covered:

- The other patch releases with a Forge line now run their neighbour's jar (`mods.toml`
  ranges, `COVERS` in `build.rs`), each passing `layouts` with the newest Forge build of that line:
  26.1 (62.0.9) and 26.1.1 (63.0.2) on 26.1.2's, 1.21.9 (59.0.5) on 1.21.10's, 1.21.6 (56.0.9)
  and 1.21.7 (57.0.3) on 1.21.8's, 1.21 (51.0.33) on 1.21.1's, 1.20.3 (49.0.2) on 1.20.4's,
  1.19 (41.1.0) and 1.19.1 (42.0.9) on 1.19.2's, 1.18 (38.0.17) and 1.18.1 (39.1.2) on
  1.18.2's, 1.16.1 (32.0.108) and 1.16.2 (33.0.61) on 1.16.5's, 1.14.2 and 1.14.3 on 1.14.4's.
  1.19.3 has a node of its own (`1.19.3-forge`, MDG Legacy; `layouts` and `cosmetics`). Found
  on the way: Forge 1.18 and 1.18.1 have no slf4j (Swoop logs through log4j on Forge before
  1.19), 1.18.1's `RegistryAccess` is a class (an interface from 1.18.2), and the first 1.20.3
  builds don't pass `libraryDirectory` to Forge's bootstrap (the launcher now adds it).
- No Forge build: 1.21.2, 1.20.5, 1.14, 1.14.1, 1.13 and 1.13.1.
- **1.16.3 and 1.16.4**: Forge 34.1.42 and 35.1.37 don't start on today's Java 8 (a
  `NoSuchMethodError` for `sun.security.util.ManifestEntryVerifier` before any mod loads); not
  Swoop's. Forge 1.16.1's and 1.16.2's newest builds do start.
- **1.15 and 1.15.1**: Forge 29.0.4 and 30.0.51 ship no Mixin (it arrived in 1.15.2's 31.2
  builds), so no jar is offered there. Swoop's own Mixin loader (below, made for 1.13.2 and
  1.14.4) might cover them; not tried yet.
- Better F3 next to another mod's F3 lines (Embeddium) was checked on 1.20.1 only. From 1.20.6
  Better F3's vanilla hook works on Forge as on Fabric (seen on 26.3).

## Mixin on Forge 1.13.2 to 1.14.4

Forge 1.13.2 (ModLauncher 2.1.5) and 1.14.2 to 1.14.4 (ModLauncher 3.0.2 and 4.1.0) ship no
Mixin, and Mixin's own ModLauncher service needs ModLauncher 4 or later. What was tried:

- **MixinBootstrap 1.1.0** (Mixin 0.8.4) on 1.14.4: Swoop's configs failed to prepare
  (`MixinTargetAlreadyLoadedException` for `Screen`). The cause: on ModLauncher 4 every class
  Mixin reads (a mixin's parents, the mixin class itself) goes through ModLauncher's whole
  transformer chain with the reason "classloading", so Mixin counts it as loaded, and Forge's
  event bus transformer really loads the superclass of each class it sees. `PauseScreenMixin` and
  `TitleScreenMixin` extend `Screen`, so `Screen` was "loaded" before `ScreenMixin` was prepared.
  Below 1.15 those two mixins now don't extend `Screen` (they add buttons through
  `ScreenInvoker`), and `ScreenMixin` is prepared first. With that, MixinBootstrap runs Swoop
  on 1.14.4 (menus and every in-world walk passed). It doesn't run on 1.14.2 or 1.14.3
  ("Mixin is not compatible with ModLauncher v3.0.2"; it needs Forge 28.1.45 or later), nor on
  1.13.2.
- **Swoop's own Mixin loader** (what ships): `swoop-mixin-<mc>-forge.jar`, built by
  `mods/modern/mixin-loader.gradle.kts` from `src/mixinLoader` on the nodes with
  `deps.mixin_loader`. It holds Mixin 0.8.5 (plus ASM 6.2's util and analysis parts, which Forge
  lacks and Mixin needs) and a ModLauncher service FML finds in `mods/` by its service file:
  - it puts its own jar on the system class path (Java 8), so game classes and Mixin share one
    copy of Mixin's classes;
  - it starts Mixin with `SwoopMixinService` (Mixin's ModLauncher service, accepted on
    ModLauncher 2 and reading mixin configs and classes straight from the jars in `mods/`);
  - it registers `SwoopMixinPlugin` as ModLauncher's "mixin" launch plugin through the
    ModLauncher 2 API (no "reason" argument; ModLauncher 3 and 4 still call it). Mixin reads
    other classes as plain bytes from the jars and class path, so a read is never a load and
    no other transformer runs on a mixin class;
  - it adds the `MixinConfigs` of every jar in `mods/`, so another mod's mixins load too
    (Tritium's Forge 1.13.2 build did).

  When another Mixin service is present (MixinBootstrap), the loader stands aside and that one
  loads Swoop's configs. The loader isn't a mod (no `mods.toml`): FML loads it as a ModLauncher service only, and the
  1.13.2 and 1.14.x logs show no warning about it. `checkMixinLoader` fails the build on a class
  newer than Java 8 or a missing service file.
- **Shading Mixin into Swoop Core**: FML 1.14 doesn't load a jar with a ModLauncher service as a
  mod, so the loader has to be its own jar anyway.

The launcher puts the loader in `mods/` with Core and Swoop on these versions (compat.rs,
`Part::MixinLoader`, kept with either layer), and the Forge packs carry it.

A jar for Forge 1.14.4 (or 1.13.2) needs nothing more than its `MixinConfigs` manifest
attribute: the loader reads it from every jar in `mods/`, and the launcher keeps the loader whenever any of Swoop's parts loads.

## Minecraft 1.13.2

Built as two `mods/modern` nodes, `1.13.2-fabric` (Legacy Fabric) and `1.13.2-forge`, not in the
legacy line (`mods/swoop-1.8.9` through `legacy-versions.gradle`).

**Why mods/modern.** 1.13 is the version the modern code starts from: LWJGL 3 and GLFW, the
`Screen`/widget/`GuiEventListener` input model, `Window`, brigadier commands, the flattened
registries, toasts, the same HUD and fog setup as 1.14. Next to 1.14.4 it differs in a few dozen
places (one `Button` class instead of `AbstractWidget` subclasses, no camera object, title-less
screens, float blits, no loading overlay). The 1.8.9 sources would have needed most of their
rendering, input and screen code written again. In mods/modern the 1.13.2 differences are
`//? if <1.14` branches inside the 1.14 ones, mostly in the platform helpers (`Widgets`, `Mc`,
`Gfx`, `SwoopScreen`), and the shared HUD, menus, tweaks, waypoints, panel, profiles and Server
API code is the same as 1.14.4's.

**Names.** 1.13.2 has no official mappings, and the shared sources are written in Mojang's
names. `scripts/mojang-names-1.13.py` makes them: each 1.13.2 class, field and method gets the
1.14.4 Mojang name of the same thing, matched through Ornithe's Calamus intermediary (gen2, one
name per class or member across versions). 3,542 of 4,027 classes, 13,574 of 16,703 methods and
13,014 of 14,542 fields match; the rest keep their Legacy Yarn name (Legacy Fabric's 1.13.2
Yarn), or the intermediary where Yarn has none. Overrides take their declaration's name, so
remapping stays consistent. The intermediary column is Legacy Fabric's, which Legacy Fabric runs
with. The jar lives in `mods/modern/mappings` as `com.swoopclient:mojang-names:1.13.2-<n>` (bump
`<n>` when it's made again; Loom caches by it), and `mojang-names.gradle.kts` hands it and Legacy
Fabric's intermediary URL to Loom. The Forge node remaps to SRG with MCPConfig 1.13.2 like the
other Loom Forge nodes. `scripts/modern-mixincheck.sh` finds the node's game jar too.

**1.13 in the code** (`//? if <1.14`):

| Area | 1.13.2 |
|---|---|
| Buttons | One widget class: Swoop's buttons are `AbstractWidget`s with `onPress` overridden; every widget that isn't a slider counts as a button (`Widgets.isButton`); widgets have no focus |
| Screens | No title component; scrolling has no position (Swoop uses the pointer's) |
| Camera | No camera object: waypoints project from the camera entity's eyes between ticks (first person) and `GameRenderer.getFov(float, boolean)`; fog reads the fluid at the eyes |
| Fog | No Fog as on 1.14; Clear Water thins 1.13's exponential water fog (its mode can't be set from outside) |
| Drawing | Float blits for the crosshair, the title's edition strip and the panorama overlay (skipped while Swoop draws the title background); effect icons from the inventory sheet's 18 px grid |
| Minecraft | No loading overlay (1.13 reloads in place); `submit` for client-thread work; `destroy` on exit; the options constructor named in full (1.13 has two) |
| Pause menu | Always the full menu (no `showPauseMenu` flag) |
| Pack | The built-in pack leaves out `gui/container/inventory.png` (1.13's effect icons sit in it) |
| Mod Menu | None for 1.13.2: no Mod Menu entry is built |

Hit Colour, 3D Skin Layers and Toggle Sprint use 1.14's code (the GL tint through
`HitColourGlMixin`, GL cubes, Swoop holding the keys through `KeyHoldMixin`); the 3D layers'
pose hook (`PlayerModelMixin`) has a 1.13 branch, since 1.13's models aren't generic, take the
entity last and have no camera object (the distance is to the camera entity). Swoop cosmetics
are on, in Swoop Core as everywhere: the cape through `LocalSkinMixin`, the wings as a layer
that keeps its own renderer (1.13's `RenderLayer` is an interface). Walked on both loaders
(`cosmetics`, `layouts`; `tweaks` on Legacy Fabric: blue hurt tint, "Sprint toggled"), 29
modules on Legacy Fabric.

**Checked in game** (arm64 Mac, Java 8, scratch `SWOOP_HOME`, servers on ports 25630 to 25639):

| Loader | Walks | Against |
|---|---|---|
| Legacy Fabric 0.20.1 | `menus`, `layouts`, `tweaks` (crosshair, fullbright, hitboxes, zoom, held item, low fire, water, fog), `waypoints` (+ Better F3: Swoop, vanilla, reduced), `rshift` (panel, search, Settings, Profiles, edit mode, the `Building` hint), `hud`, `api` (`SWOOP-API blocked=[keystrokes reach]`, the `/swoop notify` toast) | Paper 1.13.2 + beacon (offline, flat) |
| Forge 25.0.223 | `menus`, `modlist`, `layouts`, `tweaks` (iron golem's coloured hitbox and hurt tint), `waypoints` (+ F3), `rshift`; Core alone joins | Forge 1.13.2 server (flat); `rshift` also against Paper 1.13.2 + beacon |
| Both | launcher: `swoop-cli launch 1.13.2 --loader legacy-fabric` adds both jars; `--loader forge` copies Core, Swoop and the Mixin loader into `mods/` | |

Release builds (`-Pswoop.release`) pass `checkSplit` and `checkReleaseJar` on both nodes, and
the static mixin check passes on `1.13.2-fabric`. 1.13 and 1.13.1 aren't covered: Legacy Fabric has
no intermediary for them and Forge no builds.

### Joins stuck on "Connecting" (Forge 1.13.2; fixed 2026-12-22)

A join from the title screen or the server list sat on "Connecting" until it timed out. The
server sent its first login message (Forge's mod list) and never got an answer, because the
client never read anything after sending its login start. **It's Forge 1.13.2's, not Swoop's**:
a join driver loaded as a Java agent (no Swoop jars, no Swoop arguments; only the launcher's
macOS `glfwSetWindowIcon` agent, without which the game doesn't start on arm64) hung on 3 of 3
first joins, then 3 of 3 again, against a Forge 1.13.2 server on 25630. With Swoop before the
fix, the `waypoints` walk hung on every first join (4 of 4).

Cause: vanilla `Connection.sendPacket` (1.7.10 to 1.20.1) turns the channel's auto read off
when it sends a packet of another protocol, from whichever thread sends it. The handshake and
the login start go out from the "Server Connector" thread. Netty clears the read interest for
that in a task queued on the event loop. If the connection's activation (`channelActive`) runs
after those two sends but before that task, it turns auto read on and asks for a read, the task
then clears the read interest, and the later protocol switches see auto read already on and
never ask again: nothing is read for the rest of the connection. Forge 1.13.2 runs its
handshake setup in `channelActive` between storing the channel and setting the protocol, which
on a session's first join (classes still loading) holds that window open for about 20 ms, so the
first join nearly always lost. `--server` joins and retries happened to miss it. The debug log
shows it: "Disabled auto read" twice from Server Connector before "Enabled auto read" from the
Netty thread, then no `IN:` packet.

Fix: Swoop Core's `ConnectionAutoReadMixin` (1.13.2 to 1.20.1; `mixinBefore` 1.20.2, which
rewrote this code; not on Forge 1.14.4 to 1.19.4, whose own patch already queues the switch, so
the hook found nothing to change there and stopped the game) queues that off-thread "auto read off" on the event loop instead, ahead of the
send that switches the protocol and turns auto read back on, so the order always holds. Proof:
the agent driver with Swoop joined 8 of 8 first joins (the debug log shows the same race order,
then the server's packets arriving), and the `waypoints` walk passed 3 of 3 with no retry. The
walks' 15 s retry is gone. Legacy versions get the same fix (docs/legacy-versions.md).

Forge 1.13.2 itself: it can't stay on a server without Forge (Paper, vanilla: "Timed out" after
about 30 s, with or without Swoop; long enough for the Server API to arrive, as the `rshift`
walk saw against the Paper beacon). Its beta warning sits over Swoop's logo on the title screen.

## Walk tooling (2026-12-22)

- `scripts/modern-shots.sh` failed on the first launch of a fresh install: the install progress
  ("…/5 files", carriage-return redraws) ran into the java path on stdout, and the parser took the
  first "/" of "5/5" for the start of the path. `swoop-cli launch --print-args` now writes install
  progress to stderr, and the scripts (`modern-shots.sh`, `bench-modern.sh`,
  `perf-check-modern.sh`) strip a progress prefix from older builds' output. Checked with a fresh
  `SWOOP_HOME`: NeoForge 26.4's first launch ran the `menus` walk (10 shots).
- The cosmetics and Core walks no longer need the test textures copied in after the game starts:
  `modern-shots.sh` sets `SWOOP_TEST_COSMETICS`, and the launcher writes the test cape and wings
  into the game folder (docs/cosmetics.md, "Checks"). The `cosmetics` walk on Forge 1.13.2 passed
  on a new instance (15 shots, cape and wings drawn).
- `scripts/modern-mixincheck.sh` understands version ranges (docs/mod-modern.md): clean on all 24
  Fabric nodes, 1.16.5 included.

## Open issues

- In-world HUD verified under FO and under Sodium + Iris with Complementary active (26.4).
- 1.20.1 menus walk: once the HUD editor was replaced by the settings screen mid-walk (a stray
  click on the editor's Modules button?); the walk now reopens the editor. Re-check.
- Checks used to bring the game window to the front, so keys typed into other apps reached the
  game (the likely cause of the stray screen changes above). `scripts/modern-shots.sh` now opens
  it in the background: SDL hints on 26.x, GLFW focus-on-show off in dev builds on 1.20.1
  (`WindowMixin`, only while `SWOOP_MODERN_SHOTS` is set).
- 3D skin layers: vertices are still sent every frame (now from a ready-to-draw mesh). A GPU
  buffer per skin would cut the rest, but it means drawing outside the entity pipeline on every
  loader (and under Sodium/Iris); not worth it at today's cost.
- 1.20.1 joins to `localhost` timed out twice in login (Fabric and Forge servers, IPv6 `::1`);
  `127.0.0.1` and later retries joined at once. Walks use `127.0.0.1` for 1.20.1. Possibly the
  auto-read race in "Joins stuck on Connecting" below (1.20.1 has the same code, and Core now
  guards it); not reproduced, so not confirmed.
- Edit mode's bar covers HUD elements placed at the very bottom (Toggle Sprint status), as on
  1.8.9.
- Controlify logs "mixin not found" for its own optional Sodium/Iris compat mixins under FO;
  not Swoop's, still to confirm against FO without Swoop.
- Older versions: the 1.16.5 game with only Swoop (no Fabric API) shows Multiplayer greyed out
  for offline accounts and ignores `--server`, so the `api` walk can't join there; the walks that
  join through Swoop's own server shortcut (`layouts`, `waypoints`, `rshift`) do. With the Swoop
  pack (Fabric API, Sodium, ...) Multiplayer is enabled. Not Swoop's, as far as seen.
- Older versions, Java 8 on macOS (1.14 to 1.16): AWT's native library, which reading a PNG
  needs, hangs the game under Quilt if it first loads in a frame, and under Fabric if it loads at
  mod start. `SwoopCore.warmUpImages` loads it at start on Quilt only. Found by trial, not
  understood; an earlier one-off 1.15.2 hang on first start was probably this.
- Older versions: the dev walks' command helper (`Mc.command`) doesn't link on 1.19 itself
  (`commandUnsigned` arrived in 1.19.1), so only `menus` ran there; players are unaffected (dev
  builds only).
- Older versions: the 1.17.1 Swoop pack crashed once on its very first start (FerriteCore 3
  wants `config/` to exist); `swoop_pack` now creates it, later starts were fine.
- Older versions: Hit Colour's tint wasn't seen in the 1.17.1 particles shot with Sodium 0.3.4
  (it is without Sodium, and with Sodium on 1.16.5, 1.18.2 and 1.19.x).
- Older versions: the Server API was checked live on 1.19.4 and 1.16.5 only on Fabric (the other
  nodes share their code paths: payloads are raw on every version before 1.20.2); on NeoForge and
  Forge it was checked on every node with a beacon build (see "Walks per node").
- Test servers: a damaged world on the 1.14, 1.16 and 1.18.2 test servers made joins time out
  (or the server stop while starting); deleting the world fixed it. Walks can't tell this from a
  client problem, so a timed-out join is worth one rerun on a fresh world.
- The first Forge 1.20.3 builds (49.0.x) need `-DlibraryDirectory`, which their version JSON
  doesn't declare: the launcher adds it for Forge's bootstrap (`launch.rs`).

- 1.13.2 waypoints project from the camera entity's eyes, so in third person they sit where the
  first-person camera would be.
- 1.13.2 has no Mod Menu, so Swoop Core registers no config button there (Right Shift opens the
  panel).
- 1.13.2 and Forge 1.14.4: the offline skin (`localskin` walk), `fit` and `polish` walks weren't
  run; their mixins pass the static check on `1.13.2-fabric`.

## Remaining, in order

5. Release-build check of every node in CI (`release.yml` runs sync-mods with the release flag;
   passes locally). A Swoop beacon for NeoForge / Forge servers (clients join those cleanly).

Launcher: NeoForge/Forge instances get Swoop's jars in `mods/` (`compat::sync_mods_folder`,
managed as `source: "swoop"` entries in `swoop-content.json`, removed when the layer drops
them); see docs/instances.md.
