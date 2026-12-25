# Swoop mod v0.1: plan and ownership

The v0.1 feature set (no cosmetics for now) for the 1.8.9 mod (`mods/swoop-1.8.9` + `mods/swoop-common`), built by
several agents at once in the same tree. Read this before touching the mod. The modern-version
mod (26.4.x, 1.20.1) is described in [mod-modern.md](mod-modern.md).

## Swoop Core and Swoop (two jars)

Like the modern mod, the 1.8.9 mod builds as two Fabric mods from one Gradle project
(`mods/swoop-1.8.9/build.gradle` splits the remapped jar by path):

| Mod | Id | Jar | What's in it |
|---|---|---|---|
| **Swoop Core** | `swoop_core` | `build/split/swoop-core-1.8.9.jar` | `mc.core` (entrypoint `SwoopCore`: config and `swoop.json`, the module registry, Right Shift, ticks, `Features`, `Integrations`: the "Other mods" note and hand-over), `mc.gui` (settings screen, theme, buttons, drawing, window title/icon), `mc.serverapi` (Server API with Badlion and Lunar Apollo, toasts, blocked states), `mc.safety` (crash-safety session file), `mc.cosmetics` (Swoop cosmetics and the Wardrobe's offline skin), `mc.perf` (the performance modules and the renderer, docs/perf.md), and `swoop-common`. Mixins: `swoop-core`, `swoop-serverapi`, `swoop-safety`, `swoop-cosmetics`, `swoop-perf`, `swoop-render`. No HUD, menus, title screen, tweaks or Better F3: safe in any modpack. |
| **Swoop** | `swoop` | `build/split/swoop-1.8.9.jar` | `mc` (entrypoint `SwoopMod`, the Swoop pack), `mc.hud`, `mc.menus` (incl. the Swoop title screen and splash), `mc.mixin`, `mc.tweaks`, `mc.waypoints`, `mc.debug` (Better F3), `mc.skins` (3D skin layers), `mc.dev`. Depends on `swoop_core`. |

- The full mod registers its modules, keys (`SwoopCore.addKey`), ticks (`SwoopCore.onTick`) and
  `Features` (HUD/menu editors, menu presets, the Swoop title screen, the pack) with Core. Core's
  screens hide those parts when `SwoopCore.features()` is null.
- One `swoop.json`, written by Core; it keeps entries for modules that aren't installed, so a
  profile can switch between Core alone and full Swoop without losing settings.
- **What goes in Core.** Core is for players who drop Swoop into a modpack that already has
  its own features and tweaks. It gives them their Swoop identity and nothing that changes how
  the game plays or looks for anyone else: settings, profiles, the Server API, notices, the
  session file, the player's own Swoop cosmetics (cape and wings) and offline skin, and the
  social side: other Swoop players' cosmetics, Swoop badges, friend toasts and invites (clicked
  to accept), and the Friends page in the panel (who's online, invite them, reply)
  ([core-social.md](core-social.md); on the legacy versions too). Better F3, the HUD, menus, tweaks, waypoints, 3D skin
  layers and 1.7 animations stay in Swoop.
- **Other mods.** As on the modern versions, Core checks on the first tick which other mods are
  loaded (Fabric's or FML's mod list) and lists them under Quality of life → "Other mods". A mod
  that does one of Swoop's jobs takes it over and the module reads "Provided by <mod>": 3D Skin
  Layers (3D skin layers), Xaero's Minimap, JourneyMap and VoxelMap (waypoints), OptiFine (zoom).
  Mods Swoop simply works next to (Entity Culling, Patcher, VintageFix, FoamFix, Phosphor,
  Celeritas, Nothirium, JEI, Mod Menu) are listed as such.
- `checkSplit` (part of `build`) fails if a Core class references a full-mod class or a package
  ends up in both jars. `BuildFlags` lives in `mc.core`; dev-only code stays in `mc.dev` (full
  jar) and `mc.core.dev` (Core's own, `CoreDevShots`), and release builds leave both out and
  check every jar.
- `SWOOP_CORE_SHOTS=1` (dev builds, `mc.core.dev.CoreDevShots`) checks Core by itself: it
  opens a flat world, wears the test cape and wings and saves `screenshots/core-1-cosmetics-back.png`.
- **Forge 1.8.9** builds the same two mods from the same sources (`forge.gradle`):
  `swoop-core-1.8.9-forge.jar` and `swoop-1.8.9-forge.jar`, remapped to SRG names, with
  Mixin 0.7.11 shaded in and `checkForgeSplit` in place of `checkSplit`. Code that must differ
  on Forge goes in `src/forge/java` at the same path (an overlay). Keep both copies in step.
  Shared code must not use Fabric API or MixinExtras directly (use `mc.core.Platform`). See
  `docs/forge189-status.md`.
- **Other Legacy Fabric versions** (1.8.2 to 1.8.8 run the 1.8.9 jars; 1.9.4 to 1.12.2 and
  1.7.10 build from the same `src/` through version comments): see `docs/legacy-versions.md`.
  Code that differs by version goes in a version comment or in `mc.core.Mc`, and each version's
  build must stay green (`./gradlew build` builds them all).
- New code: decide which jar it belongs in first, by this rule. Swoop Core is for players who
  drop Swoop into a modpack that already has its own features and tweaks: Core gives them their
  Swoop identity and nothing else. That is the settings, profiles, the Server API, toasts, the
  session file, Swoop cosmetics (cape, wings) with the Wardrobe's offline skin, and the
  friends and social features (`mc.social`), plus the performance modules (`mc.perf`), which change
  nothing a player sees. Everything else (HUD, menus, tweaks, waypoints, Better F3, 3D skin
  layers) goes in Swoop.
- On modern versions (`mods/modern`) cosmetics and the offline skin are in Core
  (`mc.cosmetics`, with `LocalSkinMixin` and the wings layer's mixins in `mc.core.mixin`); Better
  F3 and 3D skin layers stay in Swoop. They keep standing aside for dedicated mods
  (`Integrations`). On 1.8.9 they're still in the Swoop jar.

## Who owns what

| Area | Owner | Java package (under `com.swoopclient`) | Mixin config |
|---|---|---|---|
| Module + settings framework, HUD editor, HUD modules, settings screen | HUD | `common` (existing `Module`, `Modules`), `common.settings`, `mc.hud`, `mc.gui` | `swoop.mixins.json` (existing) |
| PvP + visual tweaks | TWEAKS | `mc.tweaks` | `swoop-tweaks.mixins.json` |
| 1.8.9 performance + benchmark | PERF | `mc.perf` | `swoop-perf.mixins.json` |
| Server API v1 (Swoop protocol, Lunar Apollo + Badlion compat), beacon plugin side | SERVERAPI | `common.serverapi`, `mc.serverapi` (+ `mods/swoop-beacon`) | `swoop-serverapi.mixins.json` |
| Waypoints (mod) + Discord Rich Presence (launcher) | SOCIAL | `mc.waypoints` (+ `crates/swoop-desktop`, `crates/swoop-core`) | `swoop-waypoints.mixins.json` |

Shared files (`SwoopMod.java`, `fabric.mod.json`, `ModulesTest`, `build.gradle`): **only add lines**
(register your mixin config, your modules, your init call), never restructure them. Re-read the file
right before editing; keep the edit to a few lines.

## The framework (HUD builds it first; others use it)

- `Module`: id, name, category (`HUD`, `PVP`, `VISUAL`, `PERFORMANCE`, `QOL`), enabled, server-blockable flag,
  and typed settings (`BoolSetting`, `NumberSetting` (slider with min/max/step), `ColorSetting`,
  `EnumSetting`, `KeySetting`). Settings persist in `config/swoop.json`.
- `Modules` registry: `register(Module)`; server policy blocks by module id (strictest wins).
- The settings screen lists every registered module by category with its settings, generically.
  Other owners just register modules; they don't build UI. Right Shift opens edit mode, then the
  panel of module cards; give a module an icon in `tools/module_icons.py` (spec: [rshift-menu.md](rshift-menu.md)).
- Until HUD lands the framework, build your internals behind a plain boolean and wire into the
  framework once `common/settings/` exists (check before integrating).

### Framework API (landed)

```java
import com.swoopclient.common.*;            // Module, Modules, Category, ServerPolicy
import com.swoopclient.common.settings.*;   // BoolSetting, NumberSetting, ColorSetting, EnumSetting, KeySetting

Module zoom = SwoopMod.MODULES.register(
    new Module("zoom", "Zoom", Category.PVP, true).describe("Hold to zoom in."));
NumberSetting factor = zoom.add(new NumberSetting("factor", "Zoom level", 4, 2, 10, 0.5).suffix("x"));
KeySetting key = zoom.add(new KeySetting("key", "Key", Keyboard.KEY_C));
BoolSetting smooth = zoom.add(new BoolSetting("smooth", "Smooth camera", true));
if (zoom.isActive() && factor.getFloat() > 2) { ... }
```

- Modules are **server-blockable by default**; call `.notServerBlockable()` for ones a server must
  not touch (perf.*, `oldanimations`, `fps`, `clock`).
- Settings added after `register` still get their saved values, and modules registered after the
  config loaded do too, so register from your own class's static init whenever it runs.
- `SwoopMod.saveConfig()` after changing a value outside the settings screen.
- `.hide()` keeps a setting out of the settings screen (still saved).

- `.visibleWhen(() -> other.isOn())` lists a setting only while it applies; `Module.alwaysOn()` makes a
  settings-only group (no on/off switch).
- HUD elements extend `mc.hud.HudModule` (or `TextHudModule` for a labelled value) and draw through
  `HudPainter`, so they get the 4 HUD styles (Panel, Box, Text, Badge), the shared "HUD style" and
  the per-element "Customise this element" switch with no extra work.
- One labelled value ("Light 7") is a line in `common.hud.InfoElement` and a case in `InfoReader`;
  each mod's `GameInfo` answers what they ask of the game. The same for every version.
- Keep options few: a setting earns its place when players actually change it. Prefer a good
  default (Keystrokes' pressed text picks dark or light from the pressed colour; armour is always
  coloured by durability; a combo always resets after 2 s).
- Draw with `gui/UiStyle` (buttons, switches, sliders, tabs, chips, panels, cards, the colours)
  rather than branching on the style in a screen: the Swoop, Pixel and Minecraft styles are
  decided there and in `Draw`. Statuses are spelled out as chips, as in the launcher
  (`UiStyle.chip("In use", ...)` draws `[ IN USE ]`).

## Module ids (stable: the server API and configs use them)

HUD: `fps`, `cps`, `keystrokes`, `armor`, `potions`, `coords`, `ping`, `clock`, `combo`, `reach`,
`compass`, `memory`, `session`, `stopwatch`, `server`, `online`, `worldtime`, `day`, `light`, `speed`, `rotation`, `nethercoords`, `saturation`, `xp`, `arrows`, `helditems`, `totems`, `freeslots`.
TWEAKS: `togglesprint`, `zoom`, `crosshair`, `oldanimations`, `hitcolor`, `lowfire`, `particles`,
`clearwater`, `nofog`, `fullbright`, `hitboxes`, `itemmodel`.
PERF: `perf.entityculling`, `perf.fastfont`, `perf.batching`, `perf.chunks`, `perf.memory`, `perf.startup`.
SOCIAL: `waypoints`.
SWOOP CORE: `cosmetics` (yours and other players'), `badges` (Swoop badges), `friendtoasts` (Friend
toasts, accepting invites and the Friends page; one setting, "Hide friend toasts while playing",
off by default). All three server-blockable and on by default
([core-social.md](core-social.md#module-ids)). Two key bindings under "Swoop" in Controls, both
with no key by default: "Accept friend invite" (clicking the toast is the main way) and "Open
friends".
Server-blockable by default: `zoom`, `fullbright`, `waypoints`, `hitboxes`, `reach`, `combo`, `oldanimations` is NOT blockable.

## Rules

- **No cheats**: nothing that gives information or control a vanilla player can't have (no reach changes,
  autoclicking, ESP, x-ray). When in doubt, make it server-blockable.
- Build: `cd mods && JAVA_HOME=$(/usr/libexec/java_home -v 21) ./gradlew :swoop-1.8.9:build`. If it
  fails in someone else's package, wait ~60s and retry; don't fix their code.
- After a green build, run `scripts/sync-mods.sh` so the launcher ships your changes.
  It builds release jars; for the dev hooks below, run it with `SWOOP_MOD_DEV=1` and don't commit those jars.
- Verify in a real game with your own `SWOOP_HOME=$PWD/.swoop-dev-<you>` and `--name <You>Test`;
  drive the game from inside (the `DevHooks` autoshot approach, `SWOOP_AUTOSHOT`), never with
  keystrokes or clicks that could reach other apps. Only kill your own processes.
- Keep test windows in the background: on macOS add `-Dapple.awt.UIElement=true` to the 1.8.9
  (LWJGL 2) Java command and the window never becomes the active app; for GLFW versions there's
  `scripts/nofocus/` (a JVM agent library). `SWOOP_POLISH_SHOTS=1` (`mc/dev/PolishDevShots`)
  is a template for input from inside the game: key presses through `KeyBinding.setKeyPressed`
  and wheel or click events put in LWJGL's own mouse queue, so the game's input loop handles them.
- Don't commit.

## Motion (GAME-POLISH)

- `com.swoopclient.common.motion`: `Ease` (strong ease-out `(0.23,1,0.32,1)` and ease-in-out `(0.77,0,0.175,1)`, table-sampled, no ease-in), `Tween` (interruptible: retargeting starts from the current value), `Spring` (critically damped, frame-rate independent), `Motion` (durations, the clock, Reduce motion). All allocation-free per frame.
- Reduce motion: the `interface` module (Quality of life → Interface → Reduce motion). When on, every `Tween`/`Spring`/`Motion.progress` finishes instantly and screen transitions are skipped.
- Fading: wrap a group in `Draw.pushAlpha(a)`/`Draw.popAlpha()` and draw text with `Draw.text(...)` so it fades too.
- Screen changes crossfade automatically in the Swoop and Pixel styles (`gui/ScreenTransition`); call `ScreenTransition.markBack()` before a Back/Done `setScreen` if the target isn't the screen you came from. Chat and container screens always cut instantly. New Swoop screens can use `gui/Entrance` for the panel rise.
- Captures: `SWOOP_MOTION_SHOTS=1` runs `mc/dev/MotionDevShots` (dev builds only) and saves 60 fps frame sequences to `screenshots/motion-*.png`.
- Gallery: `SWOOP_GALLERY=1` (dev builds only, `mc/dev/GalleryDevShots`) opens `GalleryScreen`, every shared piece of the interface (buttons, vanilla's button and slider as Swoop paints them, switches, sliders, tabs, chips, a panel and card, the HUD in its four styles) in each style at GUI scale 2 and 3, plus Preferences, the Mods grid, the title screen and vanilla's Options, and saves `screenshots/gallery-*.png`. Launch at 1280x720 (`--width 1280 --height 720`) so GUI scale 3 is the narrow 426x240 case.
