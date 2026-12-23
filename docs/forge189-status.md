# Forge 1.8.9 build of the 1.8.9 mod: status

The 1.8.9 mod (`mods/swoop-1.8.9`) builds for Legacy Fabric and for Forge 1.8.9 from the same
sources. Both loaders get the same two mods: Swoop Core (`swoop_core`, with the performance modules
and the renderer; [legacy-versions.md](legacy-versions.md#performance-modules)) and Swoop
(`swoop`, needs Core).

The same `forge.gradle` now also builds Forge 1.12.2, 1.11.2, 1.10.2, 1.9.4 and 1.7.10 from the
version projects. Those are covered in
[legacy-versions.md](legacy-versions.md#forge-builds).

## How it's built

`mods/swoop-1.8.9/forge.gradle` (applied by `build.gradle`; `build` runs it).

1. **Sources.** `forgeSources` copies `src/main/java` without the Fabric entry points
   (`core/fabric`, `fabric`) and lays `src/forge/java` over it. A file in `src/forge/java` with the
   same path replaces the main one. `src/forgeStubs` has a compile-only `@Mod`.
2. **Compile.** Compiled with yarn names against the same Minecraft as the Fabric build. Mixin
   0.7.11 goes first on the classpath, because that's the version Forge 1.8.9 mods ship.
3. **Remap.** `remapForgeJar` runs tiny-remapper 0.15 with its Mixin extension, from yarn to
   MCP/SRG. It uses Loom's yarn mappings and MCP's `joined.srg`, merged by mapping-io (the tool is
   in `src/forgeTools`). Mixin targets, `@Shadow`s and accessors are rewritten in place, so there's
   no refmap.
4. **Split.** The jar is split by the same path lists as the Fabric split. Each jar shades Mixin
   0.7.11 and has its own LaunchWrapper tweaker. The tweaker queues `MixinTweaker`, then
   registers its jar as a Mixin container, so its `MixinConfigs` load and FML loads the jar as a
   mod (`ForceLoadAsMod`). The output is `build/split/swoop-core-1.8.9-forge.jar`
   and `build/split/swoop-1.8.9-forge.jar`.
5. **Check.** `checkForgeSplit` runs the same checks as `checkSplit` and `checkReleaseJar`, and also fails on:
   - any Fabric or MixinExtras reference;
   - leftover yarn class names;
   - a missing `mcmod.info` or bundled `MixinTweaker`.

There are no runtime libraries beyond Mixin, and the build needs no ForgeGradle. `swoop-common`
only gained things (`MenuLayout.modListButton`).

## Forge-only code (`src/forge`)

| What | Why |
|---|---|
| `@Mod` classes `SwoopCoreForge` and `SwoopForge`; init mixins at the start of `Minecraft.startGame` | Entry points. Core is set to priority 900 and Swoop to 1100, so Core starts first. |
| `ForgeHudMixin` and `ForgeToastsMixin` on `GuiIngameForge.renderGameOverlay`; crosshair via `renderCrosshairs` | Forge replaces vanilla's HUD render method, so the vanilla hooks never run. |
| Plain-Mixin variants of the 8 MixinExtras mixins (tweaks, skins) | Mixin 0.7.11 has no MixinExtras. Zoom mouse speed and fullbright put the option value in place for the length of the method instead of using `@Redirect`, so NotEnoughUpdates' redirect of the same read still applies. |
| Key-registration mixins that inject at the end of `GameSettings.<init>` and then `loadOptions()` | Mixin 0.7 can only inject into constructors at RETURN. |
| `PerfMixinPlugin` using Mixin 0.7's `ClassNode` | ASM is relocated in Mixin 0.7. |
| Vanilla splash mixin left out | Forge draws its own loading screen (`SplashProgress`). |

Shared code (`mc.core.Platform`) finds the game and config folders and the loader without
loader classes. On Forge, the Swoop title screen has a **Mods** button, which opens FML's
mod list. The Swoop pause menu keeps Forge's "Mod Options".

## OptiFine

OptiFine is detected by resource (`optifine/OptiFineForgeTweaker.class`), by the performance modules
(`perf.OptiFine`) and by Swoop's zoom (`tweaks.OptiFine`) separately.

When OptiFine is present:
- The perf and render mixin configs skip their mixins (`PerfMixinPlugin`).
- Entity culling, chunks, memory and the renderer show "provided by OptiFine" and stay off.
- Zoom stands aside too.
- The log says: `OptiFine is installed: Swoop's performance modules and renderer stand aside`.

Checked with a stand-in OptiFine tweaker jar, and later with the real OptiFine 1.8.9 HD U M5
(optifine.net's download page links the jar directly, so it can be fetched automatically): FML
loads 5 mods, the log says OptiFine is installed, Swoop loads with 33 modules, the Server API
works against the Paper 1.8.8 beacon, and the autoshot walk passes with no mixin errors.

## Launcher

- `compat.rs` treats both jars as `ModsFolder(Forge)` mods for 1.8.9. Every launch copies
  them into `mods/` (`sync_mods_folder`) and records them in `swoop-content.json` as
  `source: "swoop"`: both with the full layer, Core with Core only.
  Forge's `mcmod.info` counts as Swoop when looking for Swoop already in `mods/`.
- `roles.json` has a Forge 1.8.9 profile: Swoop + Core, performance built in (no Modrinth
  performance mods), and `.mrpack` as the standalone artifact. `swoop pack build --all` includes it.
- The Core switch works for Forge 1.8.9 instances (`swoop core <instance> on`).
- `scripts/sync-mods.sh` copies the jars into `crates/swoop-core/src/compat/`. `release.yml` also
  publishes them as `swoop-core-1.8.9-forge.jar` and `swoop-1.8.9-forge.jar`
  (`swoop downloads`).

## Verified in game

All runs used Forge 11.15.1.2318 on an arm64 Mac, with `SWOOP_HOME=.swoop-dev-forge189` and the
player name Forge189Test.

| Check | Result |
|---|---|
| Swoop pack, Forge 1.8.9 (`swoop pack install 1.8.9 --loader forge`) | The launcher copies both jars into `mods/`. FML loads 5 mods. The log shows "Swoop Core loaded" and "Swoop loaded (33 modules)", and the Swoop resource pack is turned on. The Swoop title screen shows the Mods button. |
| In world | HUD (FPS, CPS, coords, keystrokes), Swoop hotbar, Swoop pause menu |
| Server API | Against the Paper 1.8.8 beacon: `Server turned off: [Zoom, Fullbright]` |
| Renderer | `perf.renderer: region terrain drawing on`. The pixel check (town scene, none against perf.renderer) differs by 3.13% at worst. Legacy Fabric differs by 3.12% at worst at the same angles, so the Forge adapter matches Fabric. Both are over the 0.05% limit, so the overrun is in the shared renderer (translucent glass behind leaves), not the Forge build. |
| Skyblock set + Core only: SkyHanni 6.0.0, NotEnoughUpdates 2.6.0, PolyPatcher 1.10.4 (+ OneConfig, Hypixel Mod API) | FML loads 10 mods. Only `swoop-core-1.8.9-forge` is in `mods/`. No Swoop errors. |
| Same Skyblock set + full Swoop | FML loads 11 mods. HUD shows in world. Server API works. No mixin conflicts involving Swoop. The only conflicts are NEU against SkyHanni. |
| OptiFine stand-in, then real OptiFine 1.8.9 HD U M5 | See above |
| Legacy Fabric 1.8.9 | `:swoop-1.8.9:build` passes, including `checkSplit` and the release checks. The current Fabric jars load (Swoop and Core) and the Server API works against the beacon. |
| Release build | `./gradlew :swoop-1.8.9:build -Pswoop.release` passes. There are no `mc/dev` classes in either Forge jar. |

## Swoop Performance on Forge 1.8.9 (2026-12-19)

The performance modules were a mod of their own then; they're part of Swoop Core since 2026-12-23.

Forge 11.15.1.2318, arm64 Mac, the launcher's Java 8, `-Dapple.awt.UIElement=true` (the window
never became the active app), a scratch `SWOOP_HOME`, Paper 1.8.8 with the beacon (policy: zoom,
fullbright and `perf.renderer` off).

| Check | Result |
|---|---|
| Swoop Performance alone | FML loads it (4 mods with mcp, FML and Forge); "Swoop Performance loaded (4 modules)". FML's mod list shows it with the Config button on; the button's factory (`PerformanceGuiFactory`) opens its own screen; the dev walk turns entity culling off and on there and `swoop-performance.json` follows. |
| Alone, bench town scene | Off 79.9 FPS, 1% lows 50.7, 11.66 ms CPU per frame; on 375.9 FPS, 1% lows 152.6, 1.86 ms. |
| Alone + SkyHanni 6.0.0, NotEnoughUpdates 2.6.0, PolyPatcher 1.10.4 (+ OneConfig, Hypixel Mod API) | FML loads 9 mods. Settings walk as above. No mixin conflicts involving Swoop Performance (only NEU, SkyHanni and Patcher among themselves). Bench: off 124.9 FPS, on 405.3 FPS, renderer on. |
| Alone + real OptiFine 1.8.9 HD U M5 | "OptiFine is installed: Swoop Performance's modules and renderer stand aside", no mixin errors. |
| All three (launcher's full layer) | The launcher puts all three in `mods/`. Autoshot walk passes: "Swoop loaded (34 modules)", Right Shift opens Swoop's settings, `Server turned off: [Zoom, Fullbright]` (the policy's `perf.renderer` has no effect, as documented), renderer on. Swoop's settings show Mods → Performance with the four modules, and the Config button opens that. |

## Known gaps

- Real OptiFine was only checked with the autoshot walk (no pixel check or benchmark next to it).
- Forge's lighting differs from Legacy Fabric's at about 30% of pixels in the bench scene, even
  with Swoop's performance modules off. That comes from Forge's light pipeline, not Swoop. The
  pixel check compares within one loader.
- Only one Forge build has been tried: 11.15.1.2318, the launcher's default.
