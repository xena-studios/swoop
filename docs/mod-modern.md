# The Swoop mods on modern Minecraft

`mods/modern` builds Swoop for modern versions from one source tree with
[Stonecutter](https://stonecutter.kikugie.dev): every **Minecraft version × loader** node gives
**two mods**. The 1.8.9 mod stays its own project (`mods/swoop-1.8.9`); both share
`mods/swoop-common`.

| Node | Loader | Status |
|---|---|---|
| `26.4.1-fabric` | Fabric (and Quilt; also runs on 26.4) | Fully verified (see `docs/modern-status.md`) |
| `26.3-fabric`, `26.2-fabric` | Fabric, Quilt | Verified in game (`docs/modern-status.md`, "Fabric versions by node") |
| `26.1.2-fabric` | Fabric, Quilt; runs on 26.1–26.1.2 | Verified in game |
| `1.21.11-fabric` | Fabric, Quilt | Verified in game |
| `1.21.10-fabric` | Fabric, Quilt; runs on 1.21.9–1.21.10 | Verified in game |
| `1.21.8-fabric` | Fabric, Quilt; runs on 1.21.6–1.21.8 | Verified in game |
| `1.21.5-fabric`, `1.21.4-fabric` | Fabric, Quilt | Verified in game |
| `1.21.3-fabric` | Fabric, Quilt; runs on 1.21.2–1.21.3 | Verified in game |
| `1.21.1-fabric` | Fabric, Quilt; runs on 1.21–1.21.1 | Verified in game |
| `1.20.6-fabric` | Fabric, Quilt; runs on 1.20.5–1.20.6 | Verified in game |
| `1.20.4-fabric` | Fabric, Quilt; runs on 1.20.3–1.20.4 | Verified in game |
| `1.20.2-fabric` | Fabric, Quilt | Verified in game |
| `1.20.1-fabric` | Fabric, Quilt | Fully verified |
| `26.4-neoforge` | NeoForge 26.4.0 and 26.4.1 (betas) | Verified in game (`docs/modern-status.md`) |
| `26.3-neoforge` to `1.20.2-neoforge` (13 nodes) | NeoForge 20.2 to 26.3; some cover two versions (1.21.9–1.21.10, 1.21.7–1.21.8, 1.21.2–1.21.3, 1.21–1.21.1, 1.20.5–1.20.6) | Verified in game, with Sodium or Embeddium (`docs/modern-status.md`, "NeoForge versions by node") |
| `1.20.1-forge` | Forge 47.x | Verified in game, with Embeddium (`docs/modern-status.md`) |
| `<mc>-forge` for 1.13.2 to 26.4.1 | Forge, one node per version line (24 in all, 1.19.3 included); several run on their neighbouring patch releases too (`1.14.4-forge` on 1.14.2 and 1.14.3) | Verified in game; see `docs/modern-status.md`, "Forge versions by node". 1.13.2 and 1.14.4 come with Swoop's Mixin loader |
| `1.19.4-fabric` | Fabric, Quilt | Verified in game, with Sodium + Iris (see `docs/modern-status.md`, "Fabric versions by node") |
| `1.19.3-fabric` | Fabric, Quilt | Verified in game |
| `1.19.2-fabric` | Fabric, Quilt; runs on 1.19 to 1.19.2 | Verified in game, with Sodium + Iris |
| `1.18.2-fabric` | Fabric, Quilt; runs on 1.18 to 1.18.2 | Verified in game, with Sodium + Iris |
| `1.17.1-fabric` | Fabric, Quilt; runs on 1.17 and 1.17.1 | Verified in game, with Sodium + Iris |
| `1.16.5-fabric` | Fabric, Quilt; runs on 1.16 to 1.16.5 (Java 8) | Verified in game, with Sodium + Iris |
| `1.15.2-fabric` | Fabric, Quilt; runs on 1.15 to 1.15.2 (Java 8) | Verified in game |
| `1.14.4-fabric` | Fabric, Quilt; runs on 1.14 to 1.14.4 (Java 8) | Verified in game |
| `1.13.2-fabric` | Legacy Fabric 1.13.2 (Java 8), on Swoop's own Mojang-style names | Verified in game (`docs/modern-status.md`, "Minecraft 1.13.2") |

More nodes are a line in `settings.gradle.kts` plus `versions/<node>/gradle.properties` and the
`//? if` fixes the compiler asks for.

## Swoop Core and Swoop

| Mod | Id | What it is | Who gets it |
|---|---|---|---|
| **Swoop Core** | `swoop_core` | The player's Swoop identity, for modpacks that bring their own features: config (`swoop.json`), the Right Shift panel and profiles (docs/rshift-menu.md; also the mod list's Config button: Mod Menu on Fabric, the mods screen on NeoForge/Forge), the Server API (`swoop:main`, Badlion and Lunar Apollo compatibility), server notices and blocked states, the "Other mods" hand-over, the crash-safety session file, Swoop cosmetics (cape and wings) and the Wardrobe's offline skin, and the social side: other Swoop players' cape and wings, Swoop badges, friend toasts and invites (docs/core-social.md). A few small mixins (tick, options, join/leave, plugin messages, the player's skin and cape, the wings layer, the badge in the tab list and on name tags); no HUD, menus, title screen, tweaks or gameplay changes. | Every profile, including "Modpack" profiles; safe in any modpack |
| **Swoop** | `swoop` | The Swoop experience: HUD and its editor, the 4 HUD styles, title and pause screens and menu layouts, vanilla's buttons in the Swoop and Pixel styles, the Swoop resource pack, tweaks, waypoints, Better F3, 3D skin layers. Needs Swoop Core. | "Swoop" profiles |

- Core exposes what the full mod plugs into (`mc.core.SwoopCore`): the module registry, config,
  keys (`addKey`), ticks (`onTick`), "options are ready" (`onOptionsReady`) and `Features` (the
  HUD editor and menu screens the settings screen links to; null with Core alone, and those
  parts are hidden). The same split will be applied to 1.8.9: the API has no modern-only types
  except `Screen`/`Options`.
- One `swoop.json` for both, written by Core. Core keeps the saved values of modules it doesn't
  have, so switching a profile between Modpack and Swoop keeps every setting.
- The split is by path from one compiled jar (`swoop.gradle.kts`): Swoop gets `mc` (top level),
  `mc.hud`, `mc.menus`, `mc.tweaks`, `mc.waypoints`, `mc.debug`, `mc.skins`, `mc.mixin`,
  `mc.loader`, `mc.dev` and the pack; Core gets the rest (including `mc.cosmetics`).
  `checkSplit` fails the build if Core references a full-mod class or a package is in both jars
  (NeoForge and Forge load mods as Java modules, which can't share packages).

## Build

```sh
cd mods/modern
JAVA_HOME=$(/usr/libexec/java_home -v 25) ./gradlew build          # dev jars, every node
JAVA_HOME=$(/usr/libexec/java_home -v 25) ./gradlew build -Pswoop.release   # release jars
JAVA_HOME=$(/usr/libexec/java_home -v 25) ./gradlew :26.4-neoforge:build    # one node
```

- Its own Gradle build (Gradle 9.9, JDK 25 runtime; the 1.20.1 and older nodes compile with a
  JDK 17 toolchain, with `--release 16` for 1.17 and `--release 8` for 1.14 to 1.16), like
  `mods/beacon-fabric`.
- Each node has its own build script, `build.<loader>.gradle.kts`, which applies the loader
  plugin and then the shared `swoop.gradle.kts` (sources, resources, mixin lists, the split,
  the checks):
  - Fabric: `dev.kikugie.loom-back-compat` picks `fabric-loom-remap` with Mojang mappings before
    26.x and the unobfuscated `fabric-loom` from 26.x. No Fabric API: plain Fabric (and Quilt)
    instances work.
  - NeoForge: ModDevGradle (`net.neoforged.moddev`). NeoForge 20.2 has no ModDevGradle
    bundle, so `1.20.2-neoforge` compiles against vanilla from NeoForm plus NeoForge's and
    FML's jars (`deps.neoform` in its `gradle.properties`).
  - Forge 1.17.1 to 1.20.1: ModDevGradle Legacy (`net.neoforged.moddev.legacyforge`): the jar is
    reobfuscated to SRG and the mixins carry a refmap from the Mixin annotation processor.
  - Forge 1.15.2, 1.16.5 and 1.20.2 to 26.4.1: `build.forge-loom.gradle.kts`. ModDevGradle
    Legacy only handles 1.17 to 1.20.1 and ForgeGradle doesn't run on Gradle 9, so Loom (as for
    the Fabric nodes) provides the game with Mojang names and Forge's jars are put on the
    compile classpath. Where Forge runs with SRG names (1.15.2, 1.16.5, 1.20.2, 1.20.4) a small
    build tool (`src/forgeTools`, tiny-remapper + MCPConfig's mappings) remaps Forge's API jar
    to Mojang names to compile against and the finished jar to SRG, Mixin annotations included
    (no refmap). From 1.20.6 Forge runs with Mojang names and the jar ships as built.
  - 1.13.2 (`1.13.2-fabric`, `1.13.2-forge`): no official mappings exist, so Loom gets
    `mappings/com/swoopclient/mojang-names/` (1.14.4's Mojang names matched onto 1.13.2 by
    `scripts/mojang-names-1.13.py`) and Legacy Fabric's intermediary (`mojang-names.gradle.kts`).
  - Forge 1.13.2 and 1.14.4 ship no Mixin: those nodes also build `swoop-mixin-<mc>-forge.jar`,
    Swoop's Mixin loader (`mixin-loader.gradle.kts`, `src/mixinLoader`; docs/modern-status.md,
    "Mixin on Forge 1.13.2 to 1.14.4"), which goes into `mods/` next to the two mods.
  - No Architectury API or other runtime dependency (the Mixin loader is Swoop's own).
- `swoop-common` is compiled into each Core jar as a source directory (it stays Java 8).
- Jars land in `mods/modern/build/libs/swoop-core-<mc>-<loader>.jar` and
  `swoop-<mc>-<loader>.jar`. `scripts/sync-mods.sh` copies the Fabric ones into
  `crates/swoop-core/src/compat/`, and `compat.rs` injects them at launch (`-Dfabric.addMods`;
  on Quilt `-Dloader.addMods`, Quilt Loader's own) for Fabric and Quilt instances (both for Swoop profiles, Core only for Modpack profiles). The
  NeoForge and Forge jars are for modpacks (CI uploads them all).
- Release builds follow the same rule as 1.8.9 (`docs/RELEASING.md`, "Dev hooks"):
  `com.swoopclient.mc.dev` is left out and `checkReleaseJar` fails if any of it remains.

## Layout

`src/main/java` is loader-agnostic Minecraft code; `src/loader/<loader>/java` is the thin layer
per loader (entrypoints, the config-screen hook, keys, payload registration, the HUD hook).
Stonecutter runs its version comments in both (`swoop.gradle.kts` gives the loader folder
relative to the node, which Stonecutter maps back to the root's `src/`), so one NeoForge layer
serves NeoForge 20.2 to 26.4;
`src/main/metadata/<loader>/{core,full}` holds each mod's `fabric.mod.json` /
`neoforge.mods.toml` / `mods.toml`.

| Package | What's there |
|---|---|
| `mc.core` (Core) | `SwoopCore` (registry, config, hooks), `Features`, `Integrations`, generated `BuildFlags`. |
| `mc.core.loader` (Core, per loader) | `LoaderImpl` (config dir, `isModLoaded`, how keys and channels are registered) and Core's entrypoint (`SwoopCoreFabric` + `ModMenuEntry`, `SwoopCoreNeoForge`, `SwoopCoreForge`). |
| `mc.core.mixin` (Core) | Tick, options (keys on Fabric; "options ready" everywhere), join/leave, plugin messages (Fabric: codec hooks on 26.x). |
| `mc.platform` (Core) | **Every version difference lives here**, behind `//? if >=26` blocks: `Mc` (screens, window, input, key bindings, biome names), `Gfx` (2D drawing: 26.x's `GuiGraphicsExtractor` vs 1.20.1's `GuiGraphics`), `SwoopScreen` (render vs extractRenderState, and 1.21.9+'s input-event records), `Effects`, `Sounds`, `Payloads`, `VanillaToast`. |
| `mc.gui` (Core) | Swoop's drawing primitives (`Draw`) and the interface styles' painters (`UiStyle`: button faces, switches, sliders, tabs, status chips, panels, cards, colours for Swoop, Pixel and Minecraft), buttons, the text box, the Right Shift panel (`SwoopSettingsScreen`), `Blur` (26.x's menu blur), `ModuleIcons` (the 1.8.9 atlas, copied in by the build), `MenuKey`, theme, backdrop, `PixelArt` (the mark and wordmark drawn as pixel runs from the PNGs in the jar, so no texture registration is needed on any version or loader). |
| `mc.social` (Core) | `Social` (Swoop Core's social hooks: the bridge and the cosmetics lookup through `common.social.SwoopSocial`, friend toasts, the invite key and prompt, the server reported to the launcher; modules `friendtoasts` and `badges`) and `Badges` (the badge by names). docs/core-social.md. |
| `mc.core` profiles (Core) | `Profiles`: the shared profiles file (`-Dswoop.profiles`, else `config/swoop-profiles.json`), switching with a toast, picking on join (rules, server hint, default), restoring on leave. |
| `mc.serverapi` (Core) | The Server API client and its notices (through the game's toast list). |
| `mc` (Swoop) | `SwoopMod` (registers the full mod with Core), the Swoop pack. |
| `mc.loader` (Swoop, per loader) | The full mod's entrypoint and HUD hook (Fabric: `HudMixin`; NeoForge: a HUD layer above all; Forge: its post-overlay event up to 1.20.4, `HudMixin` from 1.20.6). |
| `mc.hud` (Swoop) | The HUD, its 4 styles (Panel, Box, Text, Badge; per element "Customise this element"), edit mode (the HUD editor with the Mods / profile / Settings bar) and the 10 modules, ported from 1.8.9. |
| `mc.menus` (Swoop) | Title screen, pause menu and loading overlay restyled in place (`MenuRestyle`: vanilla's and other mods' widgets laid out by the player's preset, Swoop faces and backgrounds), `VanillaButtons` (vanilla's other text buttons and sliders painted through `UiStyle` in the Swoop and Pixel styles, from `AbstractButtonMixin` and, from 1.19.4, `AbstractSliderButtonMixin`), the layout editor, backgrounds, shortcuts, preset thumbnails. |
| `mc.tweaks` (Swoop) | Zoom, crosshair, hit colour, low fire, hit particles, clear water, no fog, fullbright, hitboxes, held item, toggle sprint (vanilla's toggles). |
| `mc.waypoints` (Swoop) | Waypoints (own + Server API), list and edit screens, drawn with the HUD by projection. |
| `mc.debug` (Swoop) | Better F3 (vanilla's lines in Swoop's look). |
| `mc.skins` (Swoop) | 3D skin layers. |
| `mc.cosmetics` (Core) | Swoop cosmetics (`Cosmetics`, `WingsLayer`: cape and wings on your own player, on every node; docs/cosmetics.md) and the Wardrobe's offline skin (`LocalSkin`). Their mixins (`LocalSkinMixin`, `CosmeticsLayerMixin`, `LivingEntityRendererInvoker`) are in `mc.core.mixin`. |
| `mc.mixin` (Swoop) | The HUD draw (Fabric) and mouse buttons (CPS). |
| `mc.core.dev` (Core) | `CoreShots` (`SWOOP_MODERN_SHOTS=core:<server>`, with Swoop Core alone: the Right Shift panel, Profiles, Quality of life and the Cosmetics page over the title screen, then the world, the Server API's policy and waypoints, and the cape and wings) and `SocialShots` (`social:<server>` and `socialpeer:<server>`, the two-player walk run by `scripts/modern-social-walk.sh`), dev builds only; release builds leave it out like `mc.dev`. |
| `mc.dev` (Swoop) | `DevShots` (`SWOOP_MODERN_SHOTS=menus|hud|api|layouts:<server>|tweaks:<server>|waypoints:<server>|skins:<server>|rshift:<server>|polish:<server>|fit:<server>|cosmetics:<server>|gallery|modlist`; Core's own walk is `core:<server>`, below; `SWOOP_GALLERY` alone also runs `gallery` (`GalleryShots`: the `GalleryScreen` in every style, Preferences, Mods, the title screen and vanilla's Options at GUI scale 2 and 3 in a 1280x720 window); `modlist` is Forge only: the mods screen's Config button), dev builds only. |

Loader notes worth knowing:

- Plugin messages: on Fabric 26.x vanilla turns unknown channels into `DiscardedPayload`, so
  Core's mixins keep Swoop's bytes and write Swoop's payloads directly (Fabric API may own the
  codec for `minecraft:register`). NeoForge rejects unregistered payloads, so Core registers
  each Swoop channel as an optional payload and NeoForge sends `minecraft:register` itself
  (NeoForge 20.2: an event channel per Swoop channel; 20.4: Core adds its play channels to
  NeoForge's own register payload on join; details in `docs/modern-status.md`, "NeoForge
  versions by node").
  Forge up to 1.20.1, like Fabric 1.20.1, passes raw payloads through; Forge 1.20.2-1.20.4
  hands unknown payloads to no one, so Core registers a Forge event channel per Swoop channel
  there; from 1.20.5 Forge
  decodes channels it doesn't know with vanilla's codec, so Core keeps Swoop's with the same
  mixins as Fabric.
- Forge's HUD: from 1.14 to 1.20.4 Forge draws the HUD with its own Gui, and Swoop draws from
  its post-overlay event (`RenderGameOverlayEvent.Post`, from 1.19 `RenderGuiEvent.Post`) and
  takes F3's text from its debug-text event. From 1.20.6 Forge draws through vanilla's `Gui`
  again (returning early from `render`): Swoop uses Fabric's `HudMixin`, after any return.
- Forge's entrypoints change with almost every era (extension points, key registration, event
  bus 7 from 1.21.6, constructor context from 26.4), so they live in `src/main` under
  `mc.core.loader.forge` and `mc.loader.forge` with version comments; other loaders leave them out.
- Keys: Fabric adds Swoop's keys to the options list (no Fabric API); NeoForge and Forge use
  `RegisterKeyMappingsEvent` (Forge before 1.19: `ClientRegistry` at client setup).
- Some loaders build the game's options before mods load: `SwoopCore.onOptionsReady` runs late
  hooks at once, and the "Other mods" check runs again on the first tick.

Version notes worth knowing:

- 26.3 moved input to SDL: use `InputConstants.KEY_*`, never GLFW constants.
- 1.21.11 renamed `ResourceLocation` to `Identifier`; 26.1 renamed `GuiGraphics` to
  `GuiGraphicsExtractor` and `render*` to `extract*`; 26.2 moved the screen, overlay, toasts and
  HUD to `Minecraft.gui` (`gui.screen()`, `gui.setScreen`, `gui.hud`); 26.4 brought `GuiPipeline`
  and dropped the mouse arguments from `extractRenderState`. `Mc` has helpers for these.
- Where the shapes change between the other Fabric nodes (`//? if` cut-offs): 1.20.2 (payload
  records and the configuration phase, GUI sprites, `Screen.render` draws the background,
  `PlayerSkin`), 1.20.5 (stream-codec payloads, `Holder<MobEffect>`), 1.21.2 (entity render
  states, new fog, `ToastManager`, render-type blits), 1.21.5 (render pipelines, GPU textures),
  1.21.6 (deferred GUI render state, 2D poses, strata and blur), 1.21.9 (input-event records,
  key categories, debug entries, submitted entity drawing).
- Before 1.21.9 vanilla's loading-overlay draw method also advances the progress, finishes the
  reload and removes the overlay; where Swoop replaces that method it does the same.
- Retained HUD drawing (`Gfx.retain`) is 26.4 only; older versions draw directly.
- Item stacks can't be made on 26.x until a world's registries are loaded (the HUD editor's
  armour preview shows a stand-in on the title screen).

Older versions (the nodes below 1.20.1) are written as `//? if <1.20`-style branches after
the 26.x ones, and Gfx and the render mixins have one branch per drawing era:

| Versions | How 2D drawing works | Notes |
|---|---|---|
| 1.19.4 | `PoseStack` + static `GuiComponent` helpers, shaders | `LogoRenderer` exists; `StringWidget` titles |
| 1.17 to 1.19.3 | `PoseStack` + `GuiComponent`, shaders | Before 1.19.3 widgets keep their position in public fields and buttons are made with a constructor (`platform.Widgets`); Mojang's own matrix classes before 1.19.3 (no JOML); options are fields before 1.19 (`platform.Opts`); `TextComponent` before 1.19 (`Mc.text`) |
| 1.16 | `PoseStack` + `GuiComponent`, fixed-function GL (`RenderSystem.color4f`, texture binding) | Java 8; log4j (no slf4j before 1.17); no `InputConstants.KEY_*` (`platform.Keys`) |
| 1.14, 1.15 | No graphics object: GUI code draws through the GL matrix stack (`Gfx.GL` marks an active frame) | Labels are strings (translation keys matched by text); Mod Menu's older API (`src/loader/fabric-legacy`); 1.14 also has no `PoseStack` in entity rendering and uses `GlStateManager` |
| 1.13 | As 1.14 | `//? if <1.14` inside the 1.14 branches: one widget class (no `Button`), no camera object, no loading overlay, title-less screens, float blits; no Mod Menu. The title and pause screen mixins don't extend `Screen` below 1.15 (`ScreenInvoker`), for Forge's Mixin loading |

- Before 1.20 the jar's pack (pack_format 15) would be dropped as incompatible: `BuiltinPack`
  rewrites its `pack.mcmeta` to the running version's format and leaves out the two sheets
  whose layout differs there (smithing before 1.19.4, creative tabs before 1.19.3).
- Before 1.19.4 the toast list stacks toasts in fixed 32-pixel slots: Swoop's notices fit one
  slot there (title and one line).
- Before 1.19.3 menus draw their own title text: the pause menu's is hidden where Swoop's logo
  takes its place (`MenuRestyle.hidesTitle`).
- Mixins whose target class doesn't exist on a node are left out of its mixin list
  (`mixinSince` in `swoop.gradle.kts`); the class still compiles there.

## Performance: Sodium, not Swoop

From 1.16 Swoop does not add its own renderer, culling or performance modules (except on the Forge
versions below).
Speed comes from Sodium and the "Swoop Essentials" set the launcher installs (Lithium,
FerriteCore, ImmediatelyFast, EntityCulling, ModernFix, MoreCulling, Dynamic FPS). Any later
Swoop addition has to be small and benchmarked on its own against that stack.

On Macs the Fabric and Quilt packs from 1.16, the NeoForge ones from 1.21 and Forge 1.20.1's also
get Slipstream where it has a build (`mac_only` in `roles.json`): macOS otherwise holds the game to
the display's refresh rate even with vsync off. Forge 1.7.10 goes without: Slipstream's build for
it needs Java 17, and the game runs on Java 8.

Swoop's own additions, 26.4 and up only: `LateDepthClear`, `MobsOutOfView`, F3 that keeps what
didn't change (`KeptDebugLines`, `KeptDebugGroups`) and `BakedVertices`. What each gains:
[bench-modern.md](bench-modern.md), "OneClient".

Hooks that only change how things look are in mixin configs of their own that aren't required:
`swoop_cosmetics.mixins.json` (Core: cape, wings, offline skin, badges, clickable toasts) and
`swoop_skins.mixins.json` (Swoop: 3D skins); on the legacy versions `swoop-cosmetics`,
`swoop-social` and `swoop-skins`. When one doesn't fit because another mod changed the same code,
the game starts without it and the log gets one line (`core.OptionalMixins`). Dev builds stop
instead, and `scripts/modern-mixincheck.sh` checks these like every other mixin. Everything else,
the Server API above all, stays required.

1.14.x and 1.15.2 have none of that set, so Swoop Core on the 1.14.4 and 1.15.2 nodes (Fabric and
Forge) also has the performance modules (entity culling and perf.chunks), from `src/perf`.
`swoop.gradle.kts` adds them on every node that needs them (`perfNode`), with their own mixin
config (`swoop-perf.mixins.json`); `SwoopCore` starts them by name, and `checkSplit` fails if
anything else in Core uses them or if a node has them that shouldn't. Measurements and the cutoff
per loader: docs/perf.md, "1.14 and 1.15".

Forge has no Sodium-family mod on 1.17.1 or from 1.20.3, so Core on the Forge nodes there
has them too (`perfNode` takes Forge 1.17.x and 1.20.3+): entity culling on every one, and
perf.chunks on 1.17.1 only (its hooks exist up to 1.17; from 1.18 the visibility search runs off
the client thread). The version differences sit in `src/perf` as version comments (`PerfMc` for
the small API moves, the block entity hook switching to `tryExtractRenderState` from 1.21.10), and `swoop.gradle.kts` lists the mixins per
version (`perfMixins`). They're there because they beat or match the existing Forge
mods (docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1"). Their dev
builds carry the Forge benchmark (`perf/dev/ServerBench`, driven by `scripts/perf-check-forge.sh`)
and the settings walk (`perf/dev/PerfWalk`).

## Other mods

Swoop hands a job to another mod instead of doing it twice. `Integrations.java` holds the
table: when one of these mods is loaded, the matching Swoop module stays off and settings
read "Provided by <mod>" (the player's switch is kept, so removing the mod brings Swoop's
back). Quality of life → "Other mods" lists what was found.

| Mod (id) | What Swoop does |
|---|---|
| Zoomify (`zoomify`), Ok Zoomer (`ok_zoomer`), Logical Zoom (`logical_zoom`) | Zoom is left to them |
| BetterF3 (`betterf3`) | Better F3 is left to it |
| 3D Skin Layers (`skinlayers3d`) | 3D skin layers are left to it |
| Xaero's Minimap (`xaerominimap`), JourneyMap (`journeymap`) | Waypoints are left to them |
| Sodium, Iris, Dynamic FPS, Debugify | Works alongside (Swoop has no overlapping module) |
| Mod Menu (`modmenu`), Main Menu Credits (`main_menu_credits`) | Works alongside. Swoop's title screen (when ported) must keep Mod Menu's button and the credits line |
| Controlify (`controlify`) | Works alongside. Swoop's own screens don't have controller navigation yet |

Modules that aren't ported yet (zoom, Better F3, 3D skins, waypoints) pick up their entry when
they arrive: the table matches by module id.

Tested with Fabulously Optimized 16.0.0-alpha.2 (26.4), which carries all of the above except
the zoom alternatives, BetterF3, 3D Skin Layers and the minimaps.

## Without the Swoop launcher

Swoop also ships as a modpack for Prism, the Modrinth App and CurseForge, so the mod never
relies on the launcher: it installs its own resource pack from the jar (`BuiltinPack`,
`SwoopPack`), reads no launcher system properties yet, and assumes no crash-safety or compat
injection. Anything added later that reads a launcher property (`swoop.instanceName`, the
offline skin, ...) must treat it as optional, with a fallback such as the window title
"Minecraft <version> · Swoop".

## Checking it

`scripts/modern-shots.sh <version> <walk> <out-dir> [launch options]` launches the version with
the dev driver and captures the game's own window (by PID) at each step. It never sends input to
any app, and opens the game window without focus (SDL hints on 26.x; GLFW hints in dev builds on
1.20.1 and older), so keys typed into other apps never reach a check.

The `listing:host:port` walk takes the pictures for Swoop's pages on Modrinth (`ListingShots`). It
needs you opped on a server with a normal generated world, and `SWOOP_LISTING_AT="x z yaw pitch"` for
where to stand. The game saves its own screenshots, without the window, as
`screenshots/listing-*.png` in the instance (1.21.5 and later). Start from a new instance so Swoop
looks as it does on a first launch. On a server whose Swoop Beacon turns modules off, it takes Beacon's
two pictures instead.

`scripts/modern-refcheck.sh <node> <game version>...` checks a Fabric node's jars against other
game versions without starting them (what's missing there: members, mixin targets, shadows,
injector signatures, `@At` calls). It's how the older nodes' patch-release ranges were chosen.

`scripts/modern-mixincheck.sh <node>` checks a built Fabric node's mixins against its own
Mojang-named game jar: target classes and methods, `@Inject` handler parameters, `INVOKE`/`FIELD`
points and their ordinals, `@Shadow`s, accessors and invokers. It needs a JDK 25 `java` (`JAVA=`)
and exits non-zero on any mismatch. Run it on every node before a release.

A node's jar runs on every release in its `mod.mc_dep` range (the 1.16.5 jar on 1.16 to 1.16.5),
and a hook with `require = 0` can be written for another release there. When such a hook misses
the node's own game, the check tries it again on the other releases in the range (Mojang's client
jar remapped to intermediary, against the node's remapped jar; downloaded once into
`$GRADLE_USER_HOME/caches/swoop-mixincheck`) and passes if it applies on at least one, saying
which: `PauseScreenMixin: Redirect swoop$oldTitle (require=0) is for 1.16, 1.16.1, not 1.16.5`.
A `require = 0` hook that applies nowhere in the range fails. Hooks that Stonecutter comments
leave out aren't compiled on the node, and mixins that `mixinSince`/`mixinBefore` leave out aren't
in its mixin list, so neither is checked there.

## Status

| Feature | 26.4.x | 1.20.1 |
|---|---|---|
| Core: init, config, key bindings, settings screen (Swoop, Pixel and Minecraft styles), Reduce motion | Verified in game | Verified in game |
| HUD: 10 modules, 4 styles, HUD editor and style picker | Verified in game | Verified in game |
| Launcher ships the jars (`compat.rs`) | Done | Done |
| Server API (swoop:main, Badlion, Lunar Apollo), toasts, blocked states | Verified in game | Verified in game |
| Title screen, menu layouts and editor, pause menu, loading overlay, window branding, built-in Swoop pack | Verified in game | Verified in game |
| Waypoints, tweaks, Better F3, 3D skin layers, crash-safety session | Verified in game | Verified in game |

The Fabric nodes for 1.20.2–26.3 were checked with the same walks (per version in
docs/modern-status.md, "Fabric versions by node").

Versions below 1.20.1 (1.13.2 to 1.19.4, Fabric and Quilt; Legacy Fabric for 1.13.2): every
feature above. 1.13.2 and 1.14.x have their own code for Hit Colour (the GL tint), 3D skin layers
(GL cubes) and Toggle Sprint (Swoop holds the keys; they have no vanilla toggles). Details per node in the same section of
docs/modern-status.md. Swoop cosmetics and the offline skin are on every node and loader.

Per loader and what's left: docs/modern-status.md.
