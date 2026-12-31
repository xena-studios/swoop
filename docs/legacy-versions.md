# Swoop on the other legacy versions: status

The 1.8.9 mod (`mods/swoop-1.8.9`) builds for every legacy version from 1.7.10 to 1.12.2, on
Legacy Fabric and Forge. The same sources give two mods per version: Swoop Core
(`swoop_core`, with the [performance modules](#performance-modules)) and Swoop (`swoop`, needs
Core). Forge 1.8.9 is also in
[forge189-status.md](forge189-status.md); the Forge builds of the others are in
[Forge builds](#forge-builds).

| Version | Build (node) | Legacy Fabric | Forge | Checked in game |
|---|---|---|---|---|
| 1.7.10 | `swoop-1.7.10` | Core, Swoop | Core (without the performance modules), Swoop | Yes |
| 1.8, 1.8.1 | `swoop-1.8` | Core, Swoop | 1.8: Core, Swoop (no Forge for 1.8.1) | Yes |
| 1.8.2 to 1.8.9 | `swoop-1.8.9` | Core, Swoop | 1.8.8 and 1.8.9: Core, Swoop (no Forge for the others) | Yes |
| 1.9.4 | `swoop-1.9.4` | 1.9.4 (no Legacy Fabric for 1.9 to 1.9.3) | 1.9.4 (not Forge's 1.9 build) | Yes |
| 1.10, 1.10.2 | `swoop-1.10.2` | 1.10.2 (no Legacy Fabric for 1.10, 1.10.1) | 1.10 and 1.10.2 | Yes |
| 1.11, 1.11.2 | `swoop-1.11.2` | 1.11.2 (no Legacy Fabric for 1.11, 1.11.1) | 1.11 and 1.11.2 | Yes |
| 1.12, 1.12.1, 1.12.2 | `swoop-1.12.2` | 1.12.2 (no Legacy Fabric for 1.12, 1.12.1) | 1.12, 1.12.1 and 1.12.2 | Yes |
| 1.9 | — | Not supported by Legacy Fabric | Not supported (below) | — |
| 1.9.1 to 1.9.3, 1.10.1, 1.11.1 | — | Not supported by Legacy Fabric | No Forge builds | — |
| 1.13.2 | `mods/modern` (`1.13.2-fabric`, `1.13.2-forge`) | Core, Swoop (no performance modules: perf.md, "1.13.2") | Core, Swoop, with Swoop's Mixin loader | Yes |
| 1.3.1 to 1.6.4 | None | Out of scope | Out of scope | — |

Every built version has every feature: the HUD, menus and the title screen, PvP and visual
tweaks, 1.7 animations (1.7.10 animates that way already), waypoints, Better F3, 3D skin layers,
Swoop cosmetics and the offline skin, the Server API, profiles and the performance modules. Where
another mod matches or beats those (Forge 1.7.10), Core leaves them out and the Swoop pack has
that mod instead (docs/perf.md, "Against other mods").

### What Swoop Core carries

Core is for a player who adds Swoop to a modpack that already has its own features and tweaks.
It gives them their Swoop identity and nothing that changes the game for anyone else: settings
and the Right Shift menu, profiles, the Server API and its notices, the crash-safety session
file, "Other mods", the player's own Swoop cosmetics (cape and wings) and offline skin, and
the social side: other Swoop players' capes and wings, the Swoop badge in the tab list and on
name tags, friend toasts and accepting a friend's invite ([Swoop Core's social hooks](#swoop-cores-social-hooks)).
It also has the [performance modules](#performance-modules), which change nothing on screen.
Better F3, the HUD, menus, tweaks, waypoints, 3D skin layers and 1.7 animations stay in Swoop.
See docs/mod-v0.1.md for the split.

## Swoop Core's social hooks

The seven hooks of [core-social.md](core-social.md#hooks-each-versions-mod-adds) are in Swoop
Core on every version in the table above, on both loaders, from the shared sources
(`mc.social`, `swoop-social.mixins.json`). How each is done, and what's left, is in
[core-social.md](core-social.md#legacy-1710-to-1122-legacy-fabric-and-forge). By version:

- **The badge** draws through the font while the tab list or a badged player's name tag is drawn,
  so the same three mixins (the font, the living entity renderer's name tag method, the tab
  list) cover every version. The name tag method is `method_5782` on 1.7.10, `method_10256` on
  1.8 to 1.8.9 and `method_12462` from 1.9. Forge 1.8.9 and later call vanilla's tab list;
  Forge 1.7.10 draws its own (`ForgeBadgeTabMixin`, in `swoop-1.7.10/src/forge`, listed in that
  version's `swoop-social-forge.mixins.json`).
- **1.7.10's tab list** has names, not UUIDs, so its badges come from the players in the world
  and the friends list. A Swoop player out of view who isn't a friend gets no badge there.
- **Toasts** use the Server API's notice corner, so on 1.12 they sit below the game's own toasts.
- **Modules**: `badges` and `friendtoasts` (Swoop badges, Friend toasts), next to `cosmetics`;
  all on by default and blockable by a server. The invite key ("Accept friend invite", `J`) is
  in Controls under "Swoop".
- **The social walk** (`scripts/social-walk.sh`, `SWOOP_SOCIAL_SHOTS`) is the one Core dev
  driver 1.7.10 builds; `CoreDevShots` (the flat-world cosmetics walk) stays out there.

Checked 2026-12-22, arm64 Mac, `-Dapple.awt.UIElement=true`, one `SWOOP_HOME` with an instance
per client, Paper 1.8.8 with ViaVersion, ViaBackwards and ViaRewind (Paper 1.12.2 for 1.12.2) on
port 25610 and the stub on 25611:

| Check | Legacy Fabric | Forge |
|---|---|---|
| Social walk, two clients: the other player's cape and wings, the badge on the name tag and in the tab list (none for the observer, who turned it off), three friend toasts, `J`, the prompt, joining through the invite, a server's policy turning `cosmetics`, `badges` and `friendtoasts` off and on, and `Server(..)`/`Server(None)` at the bridge | 1.7.10, 1.8.9, 1.12.2 | 1.7.10, 1.8, 1.8.9, 1.12.2 |
| Core walk (`SWOOP_CORE_SHOTS`: Core loads with the social mixins, your own cape and wings in a flat world) | 1.8, 1.9.4, 1.10.2, 1.11.2 | 1.9.4, 1.10.2, 1.11.2 |

## Performance modules

The performance modules and the terrain renderer (`com.swoopclient.mc.perf`, docs/perf.md) are
part of Swoop Core, in a package of their own. From 2026-12-19 to 2026-12-23 they were a third
mod, Swoop Performance (`swoop_performance`), which is the name the checks below use.

- **Code.** `com/swoopclient/mc/perf/**` (modules, renderer, mixins and, in dev builds, the
  benchmark in `perf/dev`) and swoop-common's `common/render` (the renderer's pure parts). Mixin
  configs: `swoop-perf.mixins.json` and `swoop-render.mixins.json`.
- **Modules.** `Perf.register` adds them to Core's registry as ordinary modules in the Performance
  category: Right Shift → Mods → Performance, saved in `swoop.json`, part of profiles and crash
  safety. A server's policy can't turn them off, because they never change what a player sees.
- **Kept apart.** `SwoopCore.registerPerformance` starts them by class name, so a Core without them
  works the same. `checkSplit` and `checkForgeSplit` fail the build if anything else in Core or
  Swoop uses `mc/perf` or `common/render`, or if a Forge jar has them where it shouldn't (or not
  where it should).
- **OptiFine.** They have their own check (`perf.OptiFine`, with `PerfMixinPlugin`), and Swoop's
  zoom has its own too (`tweaks.OptiFine`), since Core runs without Swoop.
- **1.7.10.** Legacy Fabric has entity culling, less garbage and the renderer. perf.chunks isn't
  there: it trims 1.8's visibility search, which 1.7.10 doesn't have. Forge 1.7.10's Core has none
  of them (`ext.swoopForgePerf = false` in its `build.gradle`): Angelica and ArchaicFix do the same
  work there and more, so the Swoop pack adds those (docs/perf.md, "1.7.10").
- **1.8, 1.8.1 and 1.9.4 to 1.12.2.** On both loaders. 1.9 to 1.12 kept 1.8's terrain classes, vertex
  format and upload path, so the modules and the renderer apply with version comments in a few
  places (docs/perf.md, "1.9 to 1.12").
- **1.14.x and 1.15.x, and Forge 1.17.1 and 1.20.3 to 26.4.1.** From `mods/modern` (`src/perf`): no
  renderer. See [perf.md](perf.md#114-and-115).
- **Dev walk.** `SWOOP_PERF_SHOTS=1` (dev builds) opens the settings on Performance, saves
  `screenshots/perf-settings.png`, turns entity culling off and on and checks `swoop.json`.
  `scripts/perf-check.sh --alone` benchmarks Swoop Core without Swoop.

### Checked in game (2026-12-19)

Legacy Fabric 1.8.9 (Fabric Loader 0.20.1), arm64 Mac, `-Dapple.awt.UIElement=true`, a scratch
`SWOOP_HOME`. Forge 1.8.9 is in [forge189-status.md](forge189-status.md#swoop-performance-on-forge-189-2026-12-19).

| Check | Result |
|---|---|
| Swoop Performance alone | Fabric loads it with nothing of Swoop's; "Swoop Performance loaded (4 modules)". Its screen lists the four modules and the renderer's "Skip hidden faces"; the walk turns entity culling off and on, and `config/swoop-performance.json` follows. |
| Alone, `perf-check.sh --alone --skip-pixels` (town scene) | Off 82.0 FPS, 1% lows 54.8, 11.62 ms CPU and 588 KB per frame; on 461.0 FPS, 1% lows 141.4, 1.50 ms and 235 KB. |
| Alone + Legacy Mod Menu 1.1.0 | Mod Menu lists Swoop Performance with a settings button, and `ModMenu.getConfigScreen` opens its screen. (Legacy Mod Menu shows untranslated names and missing button textures without Legacy Fabric API; that's Mod Menu.) In two of five runs the screen went back to Mod Menu's list partway through, the way its Done button does; not seen again in three later runs, so most likely a stray click on the visible window. |
| All three, autoshot walk against Paper 1.8.8 + beacon | Fabric loads 7 mods (`swoop`, `swoop_core`, `swoop_performance`, ...). Right Shift opens Swoop's settings with a Performance chip under Mods (20 mods, as before). `Server turned off: [Zoom, Fullbright]`; the policy also named `perf.renderer`, which stays on (not server-blockable). All walk steps pass. |
| All three + Legacy Mod Menu | Mod Menu's button for Swoop Performance opens Swoop's settings on the Performance section, not a second screen. |

## 1.8.x: two builds

Legacy Fabric's intermediary names match across versions. Swoop's 1.8.9 jars only use names
that 1.8.8 also has, so they run on 1.8.8 unchanged. On 1.8.2 to 1.8.7, two calls differ:

- **The server brand in Better F3.** 1.8.8 added it. Before 1.8.8 the row is left out (the call
  is guarded).
- **The text renderer.** 1.8.7 lowercases with `Locale.ENGLISH`, and older versions use the
  default locale. `perf.memory` redirects both forms, with `require = 0` on each.

1.8 and 1.8.1 have their own build, `mods/swoop-1.8`: 1.8.2 changed the names Swoop uses in
the vertex builder, the debug screen and a few model and renderer methods, and the 1.8 jar lost
its generic signatures (raw lists, enums and the feature renderer interface). The two share their
names, so the 1.8 jars run on both (`swoop_minecraft` is `>=1.8 <=1.8.1`). As on 1.7.10, the
vertex builder and Better F3's frame times have stand-ins (`mc.compat.Tessellator`,
`BufferBuilder`, `VertexFormats` over 1.8's `startDrawing`/`addVertex` builder, and
`debug.FrameTimes`), swapped in by `swoopReplace`. The rest sits in `//? if <1.8.2` comments:
the scaled window, the hit result's type, the frame entry point (`method_9775(F)`), the held
item's model call, resource pack entries, clouds and the hitbox box. 1.8 has no menu blur, as on
1.7.10. Forge has a 1.8 build (11.14.4) and none for 1.8.1.

The Minecraft version that Swoop shows and sends to servers is now read from the game, so 1.8.8
says 1.8.8. It comes from Realms' version constant, read by reflection so javac can't inline it.

## How the other versions are built

Stonecutter, which `mods/modern` uses, needs a JDK 25 runtime since 0.10. The legacy build stays
on JDK 21, together with the Forge tooling and the beacons. So the legacy build uses a
small preprocessor in Stonecutter's comment syntax instead:
`mods/swoop-1.8.9/legacy-versions.gradle`.

- **One source tree.** `mods/swoop-1.8.9/src` is written for 1.8.9. Code that differs on
  another version sits in version comments:

  ```java
  //? if >=1.9 {
  /*player.swingHand(Hand.MAIN_HAND);
  *///?} else {
  player.swingHand();
  //?}
  ```

  Conditions use `>=`, `>`, `<=`, `<`, `=`. Conditions written next to each other must all
  hold, and `||` joins groups. A branch that doesn't apply is commented out, so it can't contain
  block comments, and conditions can't nest.
- **1.8.9 compiles `src/` as it is.** Its build (and the Forge build) runs
  `checkVersionComments`, which fails unless every comment is set for 1.8.9.
- **One project per other version.** Each is `mods/swoop-<version>`, with a short
  `build.gradle` and `gradle.properties`. The project renders `src/` for its version into
  `build/swoop-src`, lays its own `src/` over it (a file at the same path replaces the shared
  one), and leaves out the paths in `swoopExclude`. On 1.7.10 it also makes the text swaps in
  `swoopReplace`: imports of classes 1.7.10 doesn't have (GlStateManager, 1.8's vertex
  builder, MetricsData) point at Swoop's stand-ins, and a few names 1.7.10's yarn left unmapped
  (`client.player` is `field_3805` there) are renamed. Everything else comes from the shared `mods/swoop-1.8.9/mod.gradle`: the
  Core/Swoop split, `checkSplit`, the release checks and build flags.
- **Small helpers.** For calls that differ by version, shared code calls `mc.core.Mc` (item
  stacks, hands, text fields, the window, the camera entity, boxes, the look vector, the frame
  rate, a screen's buttons, FML's package) or `mc.dev.Shots` (dev drivers) instead of carrying a
  comment at every call site.
- **Per-version files.** These are the held-item mixin (1.9+ and 1.7.10), the mixin configs
  that list what the version has, 1.12.2's toast slots (`VanillaToasts` and two mixins), the
  stand-ins for 1.8 and 1.8.1 (see [1.8.x](#18x-two-builds)), and for 1.7.10: a payload
  mixin, a text field accessor, stand-ins for GlStateManager and 1.8's vertex builder (`mc.compat`: `Tessellator`,
  `BufferBuilder` and `VertexFormats` over 1.7.10's Tessellator), the frame times Better F3
  graphs (`debug.FrameTimes`), the hurt tint, Better F3's hook in the HUD (and in Forge's HUD),
  the wings' renderer hook, and Swoop Performance's adapter and hooks (`Terrain1710`,
  `Town1710` for the benchmark).
- **Core-only versions.** `ext.swoopCoreOnly` builds only the Core jar. No version uses it now
  (1.7.10 did until its full build).

Build one version with `./gradlew :swoop-1.12.2:build`. `scripts/sync-mods.sh` builds them all
and copies the jars into `crates/swoop-core/src/compat/`.

## Per version

- **1.9.4 to 1.12.2.** Most changes came with 1.9: hands, sounds, status effects, and the
  methods for the crosshair, keys and the mouse wheel. 1.11 changed item stacks (empty instead
  of null) and armour slots. 1.12 changed text fields and buttons, and replaced achievements with
  advancements. Server notices sit clear of the achievement popup on 1.9 to 1.11. On 1.12 they
  go below the game's own toasts (advancements, recipes, tutorial hints): `VanillaToastSlotMixin`
  notes which of the five 32-pixel slots vanilla draws each frame, and the notices start under
  the lowest one in use (1.12.2's `mc.serverapi.VanillaToasts`).
  - **3D skin layers and cosmetics** use the same mixins as 1.8.9. From 1.9 the player renderer
    draws the first-person sleeves itself (`SkinsPlayerArmMixin`), and the skull method takes one
    more float. Wings stand aside for an elytra, which wears the Swoop cape, as in vanilla.
  - **1.7 animations.** 1.9 took sword blocking away; servers (and ViaVersion on 1.8 servers)
    block with a shield in the off hand. While an off-hand shield is raised with a sword in the
    main hand, the sword shows 1.8's blocking pose with the swing kept, in first and third person,
    and the shield isn't drawn (`TweaksOld*Mixin`, listed only in the 1.9+ configs). The rod is
    held the 1.7 way, eating, drinking and drawing a bow keep the swing, and armour takes the hurt
    tint. The poses are drawn with 1.8's hand and item-model transforms and the item's own model
    without this version's first-person transform, so Forge (which applies those transforms its
    own way) and Legacy Fabric show the same picture as 1.8.9.
- **Forge 1.8.8, 1.10, 1.11, 1.12 and 1.12.1** run the 1.8.9, 1.10.2, 1.11.2 and 1.12.2 Forge jars: their
  SRG names match, and `forge_minecraft` in each version's `gradle.properties` widens
  `acceptedMinecraftVersions` (for example `[1.12,1.12.2]`). Forge 1.9 isn't covered: it moves a
  render section by `BlockPos` (1.9.4 by x, y, z), and Mixin 0.7 fails on a missing target even
  with `require = 0`, so one jar can't hook both. 1.9 was replaced by 1.9.4 within months.
- **1.12.2.** The custom crosshair replaces only the cross itself, so 1.12's attack indicator
  stays.
- **1.7.10.** Everything is built, with the 1.8 APIs 1.7.10 lacks shimmed rather than forked:
  - 1.8's vertex builder: `mc.compat.BufferBuilder` holds a vertex's parts until `next()` and
    hands them to 1.7.10's Tessellator in its order (texture, colour, normal, light, position).
  - The scaled window and text fields: `Mc.window` and the text field accessor. Screens' button
    lists are raw lists on 1.7.10 (`Mc.buttons`), and the confirm screens' parents implement
    1.7.10's callback interface.
  - `BlockPos`: 1.7.10's is a plain x/y/z holder, so Better F3 and the coordinates use whole
    numbers instead, and look light, biome and chunks up the 1.7.10 way.
  - The HUD hooks `render(FZII)`, the crosshair is the third texture that method draws, and on
    Forge the same hooks sit on `GuiIngameForge` (`func_73830_a`, `renderCrosshairs`,
    `renderHUDText`).
  - 1.7.10 makes its options before the entry points run. The key hooks load Swoop first
    (`SwoopMod.load()`), or the HUD's key class would set Swoop up half-initialised (it emptied
    `options.txt` once).
  - Tweaks: hit particles use 1.7.10's damage particle, the hit colour swaps the hurt tint's
    `glColor4f`, the held-item size and position wrap the hand's GL calls, and zoom, fog,
    fullbright, clear water and low fire use the same hooks as 1.8.9. 1.7 animations are left
    out: 1.7.10 already animates that way.
  - Better F3 has no MetricsData to read on 1.7.10, so a mixin keeps the frame times itself. The
    graph key is 1.7.10's profiler key (Shift + F3), since 1.7.10 has no Alt + F3. There's no
    reduced debug info or server brand on 1.7.10, so those rows are left out.
  - 3D skin layers: 1.7.10 skins are 64x32, so only the hat is drawn in 3D, and player heads
    draw no hat at all there. A 64x64 skin keeps its top half, as 1.7.10 does.
  - Cosmetics (Swoop Core): the cape comes through the same skin and cape getters as 1.8.9
    (1.7.10 also checks for the cape first), and the wings are drawn after the player's own
    extras, since 1.7.10 has no feature layers.
  - On Forge 1.7.10, FML's handshake waits on a latch that only FML's own join sets up. Swoop's
    joins (the title screen's server shortcuts and the dev drivers) set it up first
    (`Mc.prepareJoin`).
  - Menu blur is off on 1.7.10, and the plain dim overlay is shown instead.
- **1.13.2.** Built in `mods/modern` instead (nodes `1.13.2-fabric` for Legacy Fabric and
  `1.13.2-forge`). 1.13 moved to LWJGL 3, the new screen and input model and the flattened
  registries, which is what the modern code is written for: next to 1.14.4 it differs in a few
  dozen places, where from 1.8.9 most of the rendering, input and screen code would have needed
  its own version. Details, the names it compiles against and what was checked:
  [modern-status.md](modern-status.md#minecraft-1132).

## Resource pack

`packs/swoop/tools/build_legacy.py` reuses the 1.8.9 drawings with each version's `pack_format`.

| Pack | Versions | Format |
|---|---|---|
| `Swoop-1.7.10.zip` | 1.7.10 (no lapis slot in the enchanting table) | 1 |
| `Swoop-1.9.4.zip` | 1.9.4, 1.10.2 | 2 |
| `Swoop-1.12.2.zip` | 1.11.2, 1.12.2 | 3 |

Screens whose layout changed after 1.8.9 have their own drawings: the 1.9+ inventory with its
off-hand slot, the 1.9 brewing stand with fuel, the 1.11 horse screen and shulker box, and
1.12's recipe book, toasts and advancements. 1.7.10 has its one-slot enchanting table. What's
covered and checked is in [packs/swoop/README.md](../packs/swoop/README.md).

Only the full jar carries the pack. 1.7.10 has one now, so `Swoop-1.7.10.zip` ships in it.

## Launcher

- `COVERS` in `crates/swoop-core/build.rs`: the 1.8.9 Legacy Fabric jars cover 1.8.2 to 1.8.9,
  the 1.8 jars 1.8 and 1.8.1. A jar that isn't listed covers its own version. The Forge jars of
  1.10.2, 1.11.2 and 1.12.2 also cover Forge's earlier releases of the same version (1.10; 1.11;
  1.12 and 1.12.1).
- The legacy Forge jars' names in `mods/` start with `zz-`
  (`zz-swoop-core-1.12.2-forge-0.1.0.jar`). FML loads `mods/` in name order, and the first jar that has Mixin's classes decides which Mixin
  runs, so another mod's Mixin now goes first (see [The bundled Mixin](#the-bundled-mixin)).
  `swoop downloads` names the release files without the prefix.
- Each jar is a `Part`: Core or Full (Swoop). The full layer loads both, the Core layer ("Core
  only", modpack instances) loads Core, with its performance modules, and Off loads none.
- Swoop already in `mods/`: with Swoop or Swoop Core there (an imported standalone pack), the
  launcher adds none of its jars.
- Crash safety (`safety.rs`) turns a `perf.*` module off (and back on) like any other.
- `swoop_pack::buildable()`: adds packs for 1.8.8, 1.9.4, 1.10.2, 1.11.2, 1.12.2 and 1.7.10.
- `roles.json` (revision 5) has these Legacy Fabric profiles:

  | Versions | Pack contents |
  |---|---|
  | 1.8 to 1.8.9 | Swoop and Core, built-in performance |
  | 1.9.4, 1.10.2, 1.11.2 | Swoop and Core, built-in performance |
  | 1.12.2 | Swoop and Core, built-in performance, plus `phosphor-legacy` |
  | 1.7.10 | Swoop and Core, built-in performance |
  | Every other version | Neither |

  On Forge, 1.7.10's pack has Angelica and ArchaicFix in place of Core's performance modules, and
  1.12.2's keeps VintageFix. The built-in roles list 1.7.10, 1.8 to 1.8.9 and 1.9.4 to 1.12.2. `roles-verified.json` records Phosphor's builds
  (1.8.9 and 1.12.2, Fabric and Legacy Fabric).
- `scripts/perf-check.sh --game <1.8.x>` runs the pixel check on another 1.8 release. On macOS,
  the game window no longer becomes the active app (`-Dapple.awt.UIElement=true`).

## Verified in game

All runs were on an arm64 Mac through `target/debug/swoop-cli launch <v> --loader
legacy-fabric`. Each used its own `SWOOP_HOME` in a scratch folder, `-Dapple.awt.UIElement=true`,
and servers on ports from 26300 to 26599.

The `SWOOP_AUTOSHOT` driver runs the same steps on every version that has the full layer:

1. Saves the title screen, then joins the server.
2. Saves the inventory and the pause menu.
3. Opens the Swoop menu with a Right Shift press (sent through the game's key handling).
4. Switches to the Classic theme and turns the pack off.
5. Checks the key is in Controls.

| Version | Server | Result |
|---|---|---|
| 1.8.2, 1.8.3, 1.8.4, 1.8.5, 1.8.6, 1.8.7, 1.8.8 | Paper 1.8.8 + beacon | All steps pass on each version. Every version logs "Swoop loaded (33 modules)", `perf.renderer: region terrain drawing on`, and "Server turned off: [Zoom, Fullbright]". The title screen shows the version it runs on. |
| 1.8.8 pixel check | — | `perf-check.sh --game 1.8.8 --skip-bench`: entity culling, chunks and memory 0.000%, renderer 0.011% at worst, all on 0.011%. Passed. |
| 1.9.4, 1.10.2, 1.11.2 | Paper of the same version + beacon | All steps pass. "Swoop loaded (27 modules)", Server API as above. On 1.9.4, `SWOOP_HUD_AUTOSHOT` showed every HUD element in game (FPS, CPS, coordinates, armour, potions, combo, reach, ping), the HUD editor and the style picker. |
| 1.12.2 | Paper 1.12.2 + beacon | All steps pass. HUD shots as on 1.9.4. The Swoop 1.12.2 pack is applied. `swoop pack install 1.12.2` makes an instance with Phosphor 0.1.5, and it loads next to Swoop (7 mods) and passes the same steps. |
| 1.7.10 (2026-12-21, full build) | Paper 1.8.8 + beacon + ViaVersion 4.10.2, ViaBackwards 4.10.2 and ViaRewind 3.1.2; singleplayer for the skins and cosmetics walks | "Swoop loaded (29 modules)", "Server turned off: [Zoom, Fullbright]". Autoshot walk: all steps pass, the Swoop pack is turned on and `options.txt` is saved. HUD walk (`SWOOP_HUD_AUTOSHOT`): every element, the editor, the style picker and the four styles, the armour items. Tweaks walk: crosshair, toggle sprint, hitboxes, hit colour, particles, item size and position, low fire, clear water, no fog, fullbright (zoom is blocked by the server). Menus walk: title and pause layouts, the editor, Settings → Menus. Waypoints walk: beams and labels, the death waypoint, the list and edit screens in both themes. Better F3 walk: every layout, graphs, pins, vanilla. Cosmetics walk: the test cape and wings, back and side. Skins walk: the 3D hat; offline skin walk (`--skin`): your own player only. Server API check: the policy toast, a `/swoop notify` notice, everything forgotten after leaving. `swoop/session.json` is written. |
| 1.8.9, Legacy Fabric (final jars) | Paper 1.8.8 + beacon | All steps pass. 33 modules, renderer on. |
| 1.8.9, Forge 11.15.1.2318 (final jars) | Paper 1.8.8 + beacon | All steps pass. "Swoop Core loaded", "Swoop loaded (33 modules)", renderer on. |
| 1.8.9 pixel check (final jars) | — | `perf-check.sh --no-build --skip-bench`: entity culling, chunks and memory 0.000%, renderer 0.011% at worst, all on 0.011%. Passed. |

### 1.8, 1.8.1 and 1.9.4 to 1.12.2 on both loaders (2026-12-21)

Each walk used fresh settings, all three jars (Core, Swoop, Swoop Performance) unless it says
otherwise, and a Paper server on ports 25620 to 25624 (Paper 1.8.8 with ViaVersion, ViaBackwards
and ViaRewind for 1.8, 1.8.1 and Forge's 1.10, 1.11, 1.12 and 1.12.1). Forge is 11.14.4 (1.8),
11.15.1.2318 (1.8.9), 12.17.0.2317, 12.18.3.2511, 13.20.1.2588 and 14.23.5.2859, and for the
earlier releases Forge's last build of each.

| Check | Legacy Fabric | Forge |
|---|---|---|
| Autoshot walk (title, join, inventory, pause, Right Shift menu, Classic theme, Controls), Server API policy, `swoop/session.json` | 1.8, 1.8.1, 1.9.4, 1.10.2, 1.11.2, 1.12.2 | 1.8, 1.9.4, 1.10, 1.10.2, 1.11, 1.11.2, 1.12, 1.12.1, 1.12.2 |
| Swoop Core alone (`SWOOP_CORE_SHOTS`: menu, cape and wings in third person) | 1.8, 1.8.9, 1.9.4, 1.10.2, 1.11.2, 1.12.2 | 1.8.9, 1.9.4, 1.10.2, 1.11.2, 1.12.2 |
| Cosmetics walk (cape, wings, wings hidden under an elytra) | 1.8.9, 1.12.2 | — |
| 3D skin layers walk | 1.12.2 | 1.9.4 |
| Tweaks walk with 1.7 animations (block-hit, third person, rod, eating) | 1.9.4, 1.12.2 | 1.9.4, 1.10.2 |
| HUD walk | — | 1.10.2 |
| Better F3 walk (17 shots) | 1.9.4, 1.10.2, 1.11.2, 1.12.2 | 1.8.9, 1.12.2 |
| Waypoints walk | 1.9.4, 1.10.2, 1.11.2, 1.12.2 | 1.12.2 |
| Notices below 1.12's toasts (two game toasts and a notice at once) | 1.12.2 | 1.12.2 |
| Pixel check (`perf-check.sh --node <v>`) | 1.10.2, 1.12.2: 0.000 % for culling, chunks and memory, ≤ 0.011 % for the renderer and all on | — |
| Benchmark against other mods | 1.10.2, 1.12.2 | 1.8.9, 1.10.2, 1.12.2 (docs/perf.md, "Against other mods") |
| "Other mods" log line | — | 1.12.2 |

Forge's 1.9 build failed: it moves render sections by `BlockPos`, so Swoop Performance's 1.9.4
hook isn't there and Mixin 0.7 stops the game (see [Per version](#per-version)).

The mixin targets of every version were also checked without running the game. A small tool
read each mixin's target methods and injection points against that version's named Minecraft
jar, and none were missing. Remapping reported no unresolved names either. Release builds
(`-Pswoop.release`) of all versions pass `checkReleaseJar`, and `scripts/check-dev-hooks.sh`
passes.

## Forge builds

Every version above with a Legacy Fabric build also has a Forge build, made by the same
`mods/swoop-1.8.9/forge.gradle` as Forge 1.8.9 ([forge189-status.md](forge189-status.md)). The
version projects apply it after `legacy-versions.gradle` and `mod.gradle`, and `build` runs it.

| Node | Game version | Forge tested | Java | Jars | Mixin bundled | Checked in game | Performance mod tested |
|---|---|---|---|---|---|---|---|
| `swoop-1.12.2` | 1.12, 1.12.1, 1.12.2 | 14.23.5.2859 | 8 | Core, Swoop | 0.8.5 | Title, settings, autoshot walk (also on 1.12 and 1.12.1), menus, HUD, tweaks, Better F3, waypoints and toast walks, Server API, Forge server join, the Swoop pack | OptiFine HD U G5, Celeritas, Nothirium, VintageFix + Entity Culling (Swoop Performance stands aside for each, or for its one overlapping hook); JEI, MixinBooter, UniversalTweaks |
| `swoop-1.11.2` | 1.11, 1.11.2 | 13.20.1.2588 | 8 | Core, Swoop | 0.7.11 | Title, settings, autoshot walk (also on 1.11), menus, HUD and tweaks walks, Server API | Not tested: only FoamFix and OptiFine have 1.11.2 Forge builds |
| `swoop-1.10.2` | 1.10, 1.10.2 | 12.18.3.2511 | 8 | Core, Swoop | 0.7.11 | Title, settings, autoshot walk (also on 1.10), menus, HUD and tweaks walks, Server API | OptiFine HD U I5 (benchmark) |
| `swoop-1.9.4` | 1.9.4 | 12.17.0.2317 | 8 | Core, Swoop | 0.7.11 | Title, settings, autoshot walk, menus, HUD, skins and tweaks walks, Server API | — |
| `swoop-1.8` | 1.8 | 11.14.4.1563 | 8 | Core, Swoop | 0.7.11 | Autoshot walk, Server API through ViaRewind | — |
| `swoop-1.7.10` | 1.7.10 | 10.13.4.1614 | 8 | Core, Swoop (without the performance modules: [perf.md](perf.md#forge-1710-angelica-and-archaicfix-instead)) | 0.7.11 | Autoshot walk, HUD walk, tweaks walk, waypoints walk, Better F3 walk (Forge's own F3 hook), cosmetics walk, Server API through ViaRewind | Entity Culling 1.6.4 with UniMixins 0.3.2 (autoshot walk); Angelica 2.2.50 + ArchaicFix 0.8.2 (benchmark: Swoop Performance stands aside) |
| `swoop-1.8.9` | 1.8.9 | 11.15.1.2318 | 8 | Core, Swoop | 0.7.11 | Autoshot walk again after the `forge.gradle` change: 33 modules, Server API; Better F3 walk; Core alone | OptiFine HD U M5, PolyPatcher, Patcher + OptiFine (benchmark) |

### How the version builds differ from 1.8.9

- **Sources.** `forgeSources` takes the version's rendered sources (`build/swoop-src`), leaves
  out the Fabric entry points, lays `swoop-1.8.9/src/forge/java` over them, then the version's
  own `src/forge/java`, and renders the result for the version. The Forge files use version
  comments like the rest of `src/`, and `checkVersionComments` on 1.8.9 now covers them too.
  `swoopExclude` applies to the Forge files as well, so a Core-only version leaves out the full
  layer's Forge files. `swoopForgeExclude` leaves out Forge files a version doesn't need.
- **Mappings.** Each version remaps with its own MCP `joined.srg`
  (`de.oceanlabs.mcp:mcp:<version>:srg`) and its own Legacy Fabric yarn.
- **Mixin.** `forge_mixin` in the version's `gradle.properties` picks the Mixin bundled in both
  jars. Forge 1.12.2 ships ASM 5.2, which Mixin 0.8 runs on, and most 1.12.2 mixin mods use 0.8
  through MixinBooter, so 1.12.2 bundles Mixin 0.8.5. Forge 1.7.10 to 1.11.2 ship ASM 5.0.x, so
  those keep Mixin 0.7.11 (it carries its own ASM), as on 1.8.9. Mixin 0.8.5's ModLauncher
  classes are Java 16 classes; FML's mod scan drops a jar with a class it can't read, so they're
  left out, and `checkForgeSplit` fails on any class newer than Java 8.
- **The tweaker** registers its jar with Mixin through `ContainerHandleURI` on Mixin 0.8 and
  through the jar's URI on 0.7.
- **1.7.10's text field accessor.** Mixin 0.7.11 has no `@Mutable` on accessor methods, so
  `swoop-1.7.10/src/forge` has a variant without it. The game's classes are Java 6, where the
  JVM lets a class set its own final field, and the settings search field works.
- **`@Mod`.** Forge 1.7.10's annotation is `cpw.mods.fml.common.Mod` and has no `clientSideOnly`.
  Both mods now set `acceptableRemoteVersions = "*"` on every version (1.8.9 included), so any
  server, with or without Swoop, accepts the client. `acceptedMinecraftVersions` comes from a
  generated `ForgeTarget` constant.
- **`mcmod.info`** names the version, and the full jar's description lists what that version has.
- **Mixin configs.** The manifest lists only the configs the jar has (the version's own configs
  leave out perf and render on 1.9.4 to 1.12.2).

### The HUD on Forge (GuiIngameForge)

Forge replaces `GuiIngame.renderGameOverlay` (SRG `func_175180_a`, 1.7.10 `func_73830_a`) with
its own, which never calls vanilla's. As on 1.8.9:

- `ForgeHudMixin` draws Swoop's HUD at the end of Forge's method
  (full jar).
- `ForgeToastsMixin` draws the Server API notices there (Core jar, all versions, 1.7.10 too).

The crosshair differs by version. On 1.8.9, Forge has its own `renderCrosshairs(II)`, so Swoop
cancels it. From 1.9, Forge's `renderCrosshairs(float)` calls vanilla's crosshair and attack
indicator method (`method_12164`) itself, so the Forge variant of `TweaksInGameHudMixin` swaps
only the cross there with a plain `@Redirect`, and the attack indicator stays. That's the same
place the Legacy Fabric build hooks.

The MixinExtras mixins have plain-Mixin variants in `src/forge` (Forge's Mixin has no
MixinExtras). They now carry the same version comments as their `src/main` versions.

### Next to other mods on 1.12.2

FML loads jars from `mods/` in name order, and the first jar that has Mixin's classes decides
which Mixin runs. MixinBooter names its jar `!mixinbooter-<v>.jar` so it comes first. With it
installed, its Mixin (0.8.7, CleanroomMC's fork) runs Swoop's mixins too, and Swoop's own tweakers
still register both jars. MixinBooter logs a warning that Swoop "bundles its own Mixins"; nothing
fails. Without MixinBooter, Swoop's Mixin 0.8.5 runs. Swoop doesn't depend on MixinBooter, so it
runs in an instance without it.

Checked together on Forge 14.23.5.2859, against Paper 1.12.2 with the beacon:

| Mods | Result |
|---|---|
| Swoop + Core alone | Autoshot, menus, HUD and tweaks walks pass. FML loads 6 mods. |
| + MixinBooter 12.8, ConfigAnytime 3.0, JEI 4.24.0.1043, UniversalTweaks 1.21.0, VintageFix 0.7.2, Entity Culling 1.6.3 | FML loads 12 mods. Mixin 0.8.7 (MixinBooter's) runs. Autoshot walk passes; no mixin errors. |
| Core only (`swoop core <instance> on`) + MixinBooter, ConfigAnytime, JEI, UniversalTweaks | FML loads 9 mods, Swoop Core loads, the server join works. |
| + OptiFine 1.12.2 HD U G5 (+ JEI) | FML detects OptiFine and loads 7 mods. Autoshot and tweaks walks pass (crosshair, toggle sprint, hit colour, no fog, fullbright). |
| Swoop pack (`swoop pack install 1.12.2 --loader forge`): VintageFix, Entity Culling, MixinBooter | FML loads 9 mods; autoshot walk passes. |
| FoamFix 0.10.15 next to VintageFix | FML stops: VintageFix declares FoamFix incompatible (`roles.json` already lists the pair as a conflict). The Forge 1.12.2 pack has VintageFix and not FoamFix. |

OptiFine 1.12.2 can be downloaded automatically from optifine.net (the download page links the
file directly), so it was tested with the real jar. Swoop Performance and zoom stand aside for
it. Swoop Performance also stands aside for Celeritas, Nothirium and Vintagium (all its
mixins), Entity Culling (`perf.entityculling`) and VintageFix (the one `perf.memory` hook in the
section flood fill, where both mods redirect the same call); see docs/perf.md.

A Forge 1.12.2 server (14.23.5.2859, no Swoop) accepts the client: FML's handshake lists
`swoop` and `swoop_core` as client-side mods and the autoshot walk passes on it.

### The bundled Mixin

Each Forge jar bundles Mixin (0.7.11, or 0.8.5 on 1.12.2), because Forge before 1.13 has none.
Two changes make the order FML happens to load jars in matter less:

- **Swoop's jars load last.** The launcher names them `zz-...` in `mods/`, so a mod that ships
  its own Mixin (MixinBooter `!mixinbooter`, UniMixins `+unimixins`, MixinBootstrap
  `_MixinBootstrap`, GTNH Mixins `gtnhmixins`, or any other name) comes first and its Mixin runs.
  Swoop's runs only when nothing else has one. That fixes the GTNH Mixins case below, where
  Swoop's older Mixin used to win.
- **The tweakers work with either Mixin.** Each tweaker registers its jar through reflection: a
  container handle on Mixin 0.8, the jar's URI on 0.7. Before, each jar was compiled against the
  one API of the Mixin it bundles.

A player who copies the release jars into `mods/` by hand keeps their names
(`swoop-core-<v>-forge.jar`); with a mod whose Mixin is newer and sorts after `m`, renaming
Swoop's jars to start with `zz-` does the same.

### Next to other mixin mods on 1.7.10 to 1.11.2

The same name-order rule applies. These versions bundle Mixin 0.7.11 because Forge 1.7.10 to
1.11.2 ship ASM 5.0.x, and Mixin 0.8 needs ASM 5.2 (`ClassRemapper`): a 1.7.10 build with Mixin
0.8.5 stopped at launch with `NoClassDefFoundError: org/objectweb/asm/commons/ClassRemapper`.

- **UniMixins** (the usual Mixin provider on 1.7.10) names its jar `+unimixins-...`, so it comes
  first and its Mixin 0.8.7 runs Swoop Core's mixins. Swoop Core + UniMixins 0.3.1 + Entity
  Culling 1.6.4: FML loads 13 mods and the Core walk passes.
- **GTNH Mixins 2.x on its own** (without UniMixins) used to break: `swoop-core-...` came before
  `gtnhmixins-...`, Swoop's Mixin 0.7.11 loaded first, and GTNH Mixins failed with
  `NoSuchMethodError: IMixinService.getLogger`. With the launcher's `zz-` names, GTNH Mixins'
  jar comes first (see [The bundled Mixin](#the-bundled-mixin)); not run with GTNH Mixins
  again since.

### Launcher

- `compat.rs`: `ModsFolder(Forge)` rows for 1.12.2, 1.11.2, 1.10.2, 1.9.4, 1.8.9, 1.8 and 1.7.10
  (Core, Swoop and, except on 1.7.10, Swoop Performance), the 1.10.2 to 1.12.2 rows also on
  Forge's earlier releases. Every launch copies them into `mods/` as `zz-...`.
- `swoop_pack::buildable()`: Forge packs (`.mrpack`) for 1.12.2, 1.11.2, 1.10.2, 1.9.4 and 1.7.10.
  The Core switch works for these Forge instances.
- `roles.json`: Forge profiles for 1.12 to 1.12.2 (Swoop, Core and Swoop Performance, and
  VintageFix, which pulls in MixinBooter), 1.11 to 1.11.2, 1.9.4 to 1.10.2 and 1.8 to 1.8.9
  (Swoop, Core and Swoop Performance), and
  1.7.10 (Swoop and Core, Angelica and ArchaicFix; Angelica pulls in GTNHLib and UniMixins). They sit before the older "every Forge up to 1.12.2" profile.
- The launcher's Forge install (legacy installer format) works for all five versions:
  `swoop install <v> --loader forge` installs 10.13.4.1614, 12.17.0.2317, 12.18.3.2511,
  13.20.1.2588 and 14.23.5.2859, and each launches.
- `scripts/sync-mods.sh` and `release.yml` copy the Forge jars (`swoop-core-<v>-forge.jar`,
  `swoop-<v>-forge.jar` in the release, named by `swoop downloads`).

### Checks

- `./gradlew :swoop-<v>:build` runs `checkSplit` and `checkForgeSplit`; with `-Pswoop.release`
  also `checkReleaseJar` and the release part of `checkForgeSplit`. All six legacy projects pass
  both, and `scripts/check-dev-hooks.sh` passes.
- The mixin checker (`MixinCheck`) run over each Forge build's classes against the version's
  named game jar finds every target. The only misses are the two `@Pseudo` mixins on Forge's
  `GuiIngameForge`, which isn't in the vanilla jar; their SRG names were checked against each
  Forge jar by hand.
- The tweaks dev walk (`TweaksDevShots`) now skips modules a version doesn't have (1.7
  animations from 1.9 on) instead of failing.
- On Forge 1.7.10, FML's handshake waits on a latch that only FML's own join sets up. Swoop's
  own joins (the title screen's server shortcuts and the dev drivers) set it up first through
  `Mc.prepareJoin` (by reflection; nothing happens elsewhere).
- Forge 1.7.10 fixes found in the walks: the hitbox switch is static on 1.7.10 (the Forge
  variant's `@Shadow` failed to apply), and Forge 1.7.10 has no translation for the Mods button.
- All runs: arm64 Mac, the launcher's Java 8 (Zulu), `-Dapple.awt.UIElement=true`, each version's
  own `SWOOP_HOME` in a scratch folder, Paper of the same version with the beacon (1.7.10 and
  1.8.9: Paper 1.8.8 with the beacon and ViaVersion, ViaBackwards and ViaRewind). Every walk logs
  "Server turned off: [Zoom, Fullbright]" (1.7.10 Core: the zoom and fullbright policy arrives).

## Joins stuck on "Connecting" (fixed 2026-12-22)

1.12.2 walks sometimes hung on the connect screen while the server logged the player in, until
the server dropped them after 30 seconds (twice in about forty walks). The cause is the same
vanilla race as Forge 1.13.2's hung joins (docs/modern-status.md, "Joins stuck on
'Connecting'"): `ClientConnection.sendImmediately` turns auto read off from the thread that
sends, Netty clears the read interest in a task on the event loop, and if the connection's
`channelActive` runs between the channel being stored and that task, the channel never reads
again. On these versions packets wait in a queue until `channelActive` stores the channel, so the
window is the few instructions between that and setting the protocol, which is why it was rare.

It isn't Swoop's. With a test agent that widens only that window (a 200 ms sleep right after
`channelActive` stores the channel) and a join driver agent, a plain Legacy Fabric 1.12.2 client
with no Swoop jars hung 3 of 3 against a vanilla 1.12.2 server, plain Forge 1.12.2 2 of 2, and
Legacy Fabric with the old Swoop jars 2 of 2.

Fix: Swoop Core's `CoreConnectionAutoReadMixin` (every legacy version, 1.7.10 to 1.12.2, Legacy
Fabric and Forge) queues the off-thread "auto read off" on the event loop, ahead of the send that
turns auto read back on. With the same widened window, Legacy Fabric 1.12.2 joined 4 of 4 and
Forge 1.12.2 3 of 3.

`swoop/session.json` already listed every module on the legacy versions (Core registers
cosmetics and the social modules when its class loads); it is now also rewritten if a module
registers later, as on modern Forge. Checked on Forge and Legacy Fabric 1.12.2: 20 modules,
Swoop Performance's included.

Swoop Core's join path was checked too: the Server API hello and the social join report run
after the login (`ClientPlayNetworkHandler` join, on the client thread) and send through the
game's normal queue, so neither can hold the network thread during login.

## Known gaps

- **1.7.10: no menus walk on Forge.** The menus walk passed on Legacy Fabric; Forge uses the
  same screens, and its title screen and pause menu passed the autoshot walk.
- **1.7.10: the 3D layer is the hat only**, since 1.7.10 skins are 64x32. Player heads draw no
  hat on 1.7.10, so they get none in 3D either.
- **1.7.10: Better F3 has no reduced debug info, server brand or CPU name rows** (1.7.10 has
  none of them), and its graph key is Shift + F3 (the profiler key).
- **1.7.10: the server's profile hint and waypoints weren't driven.** The Paper beacon sends no
  waypoints (the proxy beacons do), and the hint only shows with a matching profile. Both are
  the shared Core code.
- **Forge: hand-copied jars keep the old load order.** The launcher's copies sort last
  ([The bundled Mixin](#the-bundled-mixin)); release jars copied into `mods/` by hand keep their
  names, so a mod with a newer Mixin and a later name can still lose the race to Swoop's.
- **Forge 1.9 isn't supported.** Its render sections move by `BlockPos`, so the 1.9.4 Forge
  jars don't run there (Mixin 0.7 fails on the missing target even with `require = 0`). Legacy
  Fabric has no 1.9 to 1.9.3, 1.10.1 or 1.11.1, and Forge has no builds for those.
- **Not every walk ran on every version and loader.** The table in
  [Verified in game](#verified-in-game) lists what did. The shared code is the same, but the
  1.8 builds had only the autoshot and Core walks, and Forge 1.11.2 only the walks listed in
  [Forge builds](#forge-builds).
- **The Server API was checked only with the Swoop protocol** (the beacon). The Badlion and Lunar
  Apollo code is the same shared code as 1.8.9, but no Badlion or Apollo server was available to
  test against.

