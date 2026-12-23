# Modern benchmark: Swoop vs Prism + Fabulously Optimized (26.4)

The release gate (docs/RELEASE-0.1.md, Performance) says: *Swoop with Essentials is at least level
with Prism + Fabulously Optimized on the same machine and scene.* This is how that's measured, and
the preliminary result. The 1.8.9 benchmark it mirrors is in [perf.md](perf.md).

## Run it

```sh
# Clean run (machine idle: no other games, builds or agents). ~3.5 min per run, 15 runs ≈ 55 min.
scripts/bench-modern.sh --runs 5 --tag clean
# Re-summarise any set of runs:
python3 scripts/perf/report_modern.py .swoop-dev-bench/bench/results clean-A-1 clean-B-1 clean-C-1 ...
# Try a change against the pack (an instance in SWOOP_HOME, launched by Swoop):
swoop-cli instance copy Swoop Swoop-x && swoop-cli mods add Swoop-x <project>
scripts/bench-modern.sh --no-build --configs A,Swoop-x,B --runs 3 --tag x
```

`SWOOP_HOME` defaults to `.swoop-dev-bench`. The first run installs the Swoop pack for 26.4
(`swoop pack install 26.4`) and imports Fabulously Optimized 16.0.0-alpha.2 (Modrinth pack
`1KVo5zza`, version `E3pH7c0V`) with Swoop's `.mrpack` importer, Swoop Core off. Results:
`$SWOOP_HOME/bench/results/<tag>-<config>-<n>.json`, with the run's log and exact launch command
(`.log`, `.args`) next to it. Needs macOS (the scripts read Prism's macOS paths), Rust, JDK 25,
python3. It never sends OS input; the game windows open without focus (SDL hints plus the
`scripts/nofocus` agent), and only the script's own game processes are ever stopped.

## Configurations

All three run Minecraft 26.4, Fabric Loader 0.20.1, an 854×480 window (Prism's default size),
the same `options.txt`, and the same benchmark jar.

| | Mods | Launched like | Java | Heap | GC flags |
|---|---|---|---|---|---|
| **A** Swoop pack | Swoop + Swoop Core + the roles.json Fabric set (Sodium, Lithium, FerriteCore, ImmediatelyFast, Entity Culling, More Culling, Dynamic FPS; Fabric API and Cloth Config as dependencies; ModernFix has no 26.4 build) — 9 jars | Swoop (`swoop launch`) | Swoop's Zulu 25.0.5.1 | `-Xmx3072M` (Swoop's advice) | Mojang's G1 flags (docs/jvm-tuning.md) |
| **B** Prism + FO | FO 16.0.0-alpha.2, 38 jars (identical file list to the user's Prism instance) | Prism's settings for the user's `26.4` instance | Prism's own `java-runtime-epsilon` (Microsoft OpenJDK 25.0.1), the exact binary | `-Xms512m -Xmx4096m` | none (G1 by default) |
| **C** FO by Swoop | same FO instance as B | Swoop | Swoop's Zulu 25.0.5.1 | `-Xmx3072M` | Mojang's G1 flags |

A vs C isolates the mod set (same launcher); B vs C isolates the launcher's JVM settings (same mods).

More configurations, for `--configs` (with `--game 26.4.1`):

- **O**: Polyfrost's OneClient pack (Modrinth `QhX1nx34`) with OneClient's launcher's JVM flags and
  default heap, on Swoop's Java. **O-name**: an instance launched the same way (a copy of the pack
  with a mod taken out).
- **name+new**: Swoop's jars from `mods/modern/build/libs` instead of the ones the launcher bundles.
- **name+bare**: without Swoop and Swoop Core. **name+coh**: with compact object headers.

Benchmark switches (environment variables, dev builds only):

| Variable | What it does |
|---|---|
| `SWOOP_BENCH_AB=<name>` | Turns one Swoop change off for half a second at a time, in ABBA order, and logs the difference per view (`ab ...`). Whole runs differ by 3–5 %; this resolves about 0.5 %. Names: `nodepth`, `nomobs`, `nogroups`, `nobaked` |
| `SWOOP_BENCH_SHOTS=<dir>` | Saves a picture of every view |
| `SWOOP_BENCH_PASSES=1` | Logs the GPU passes of a few frames |
| `SWOOP_BENCH_MOBS=1` | Adds moving mobs of 24 kinds and compares every mob Swoop skips with the game's own answer |

### How B approximates Prism

Prism itself isn't driven (the user's Prism app and folder are never touched; its config is only
read). The script builds B's command from Swoop's own launch command for the FO instance and swaps
in what Prism would pass:

- **Java:** `JavaPath` from the instance's `instance.cfg` (`OverrideJavaLocation=true`): Prism's
  bundled `…/PrismLauncher/java/java-runtime-epsilon/bin/java`, run in place, read-only.
- **Heap and JVM arguments:** `MinMemAlloc`/`MaxMemAlloc`/`JvmArgs` from `instance.cfg` when it
  overrides them, else `prismlauncher.cfg`, else Prism's defaults. Neither file sets them, so Prism's
  defaults apply: `-Xms512m -Xmx4096m`, no extra arguments. That matches the command line Prism
  actually used for this instance (recorded by FO's Crash Assistant in the instance's logs):
  `-Duser.language=en -XX:StackShadowPages=32 -XX:+UnlockDiagnosticVMOptions -XX:-UseBASE64Intrinsics -Xms512m -Xmx4096m -Djava.library.path=…`.
- **Removed from Swoop's command:** Swoop's `-Xmx`, its G1 flags, `-Xdock:*`, `-Dswoop.*`; the
  launcher brand reads `PrismLauncher`. Mojang's own version arguments (`-XstartOnFirstThread`,
  `StackShadowPages`, the BASE64 intrinsic switch) stay, as Prism passes them too.
- **Differences left:** Prism starts the game through its own small Java entry point
  (`org.prismlauncher.EntryPoint`, which then calls Fabric's `KnotClient`); B calls `KnotClient`
  directly with Swoop's classpath (the same library files). Libraries, natives and assets come
  from Swoop's download of the same versions, not Prism's copies. Neither changes in-game work.
- **Mods:** Swoop's importer installs the same 38 files as the user's Prism instance (file names
  checked identical). FO's own config defaults (`config/modpack_defaults`) apply on first start
  as they do in Prism; the user's other edits in Prism's `config/` are not copied.

### Same settings everywhere

- `options.txt`: the user's own from the Prism instance (copied once to
  `$SWOOP_HOME/bench/options-base.txt`), with the benchmark's fixed values on top: render distance
  12 (`--rd`), unlimited frame rate, vsync off, windowed, no accessibility onboarding.
- Dynamic FPS is in both packs and caps unfocused windows (FO's default: 30 FPS unfocused). The
  benchmark window is never focused, so every config gets a `dynamic_fps.json` with every state
  uncapped: what focused play sees.
- Vanilla's AFK frame cap (`inactivityFpsLimit: afk`) is kept off by the bench reporting input
  every tick (no real input is sent).

## The benchmark jar

`mods/modern/src/bench` → `swoop-bench-26.4.1-fabric.jar`. A separate tiny mod rather than a hook
in Swoop Core, so that **the exact same code measures every configuration**: B and C are FO
without any Swoop mod, and putting the driver in Core would have meant adding Core (its mixins,
tick work and Server API) to the FO side. It uses only Minecraft and Mixin (two injections:
`Minecraft.runTick` head for frame times and `tick` tail for the driver; `GameRenderer.render` head
to re-pin the camera), no Swoop classes (`checkBench` fails the build if it does), and does nothing
unless `SWOOP_BENCH` is set. It is compiled only by dev builds of the 26.4.1 Fabric node:
`-Pswoop.release` leaves its sources out, and `checkReleaseJar` fails if any of it reaches a release
jar. The 1.14.4 and 1.15.2 Fabric nodes build their own copy from `src/benchLegacy` (same scene,
phases and JSON, plus a pixel-check mode) for the performance modules' benchmark,
`scripts/perf-check-modern.sh` (docs/perf.md, "1.14 and 1.15").

**Scene.** Fixed-seed (`8198910`) normal world, peaceful, commands on. A floating town is built by
commands at y 200 above the world spawn (spawn is in a giant spruce taiga): a 93×93 stone platform
with 99 closed 7×5×7 stone houses, each holding 4 chests, 2 villagers (no AI) and 2 armour stands
(396 chests and 396 mobs behind walls), plus 50 villagers and 50 chests in the open on the streets,
and glass, stained glass, ice and leaves on the roofs around the camera. Time 6000, clear weather,
no time or weather change, no random ticks, no mob spawning.

**Camera.** Spectator, pinned every frame at the start of the frame and again right before the
frame renders, first person, mouse never grabbed, any screen that opens is closed.

**Phases.**

| Phase | What | Number |
|---|---|---|
| startup | JVM start → title screen with no loading overlay | `startup_ms` |
| chunks | join → every chunk within 10 of the camera present and the renderer (Sodium's override of `hasRenderedAllSections`) idle, stable 2 s | `chunks_ms` |
| settle | before each view: two fast turns (5 s each) so every direction gets built, then the renderer idle for 2 s | not measured |
| **world** | 30 s, one full turn, 9 blocks above the roofs, pitch 20°: entities and block entities, most behind walls | `world` |
| **terrain** | 20 s, 30 blocks above the generated ground under the town, pitch 15°: forest to the horizon | `terrain` |
| **gui** | 20 s, town view, F3 open and a chat line every 10 ticks | `gui` |
| heap | two `System.gc()` at the end | `retained_heap_mb`; `peak_heap_mb` is the highest used heap seen during the measured phases |

Per phase: average FPS, **1 % lows** (average FPS of the slowest 1 % of frames), p50/p99/max
frame time, **client (render) thread CPU ms per frame**, whole-process CPU ms per frame (every
thread, integrated server included), client-thread allocation per frame and per second,
all-thread allocation rate, GC count and time. Plus Java vendor/version, JVM arguments, max heap,
mod count and the 1-minute load average at the start of the world phase and at the end.

## Noise

The machine (Apple M1 Pro, 10 cores, 32 GB) is shared with other agents building and running
games, so these numbers are **preliminary**. As on 1.8.9: configs alternate within each round and
the order rotates every round (A B C, B C A, C A B); the load average is recorded per run;
client-thread CPU ms per frame and 1 % lows are the primary numbers (they move least with load);
FPS is compared only between runs at similar load. The game renders through Vulkan (MoltenVK) on
this Mac and frames are mostly GPU/presentation-bound in this scene (client thread ~1 ms of a
~2.7 ms frame), so CPU differences show up in CPU time before they show up in FPS.

## Clean results (2026-12-17, 5 rounds, load 4.2–8.5)

`scripts/bench-modern.sh --runs 5 --tag clean`, after the HUD allocation fix. Medians, change vs B.

| View | | FPS | 1% low | p99 ms | CPU ms/f | KB/frame |
|---|---|---|---|---|---|---|
| Town | A | 359.4 (+0%) | 122.5 (+0%) | 6.95 (-1%) | 0.82 (+2%) | 120 (+18%) |
| Town | B | 359.2 | 122.1 | 7.04 | 0.80 | 101 |
| Town | C | 357.1 (-1%) | 127.1 (+4%) | 6.88 (-2%) | 0.79 (-2%) | 102 (+1%) |
| Terrain | A | 355.5 (+1%) | 121.6 (-1%) | 7.10 (+1%) | 0.66 (+1%) | 51 (-1%) |
| Terrain | B | 353.1 | 123.1 | 7.01 | 0.66 | 52 |
| F3 + chat | A | 368.8 (+1%) | 109.0 (-5%) | 7.05 (+4%) | 1.32 (-6%) | 644 (-8%) |
| F3 + chat | B | 366.9 | 114.5 | 6.81 | 1.41 | 703 |

Load: A starts in 11.9 s (B 13.8 s, C 14.4 s), chunks 8.4 s (B 9.3 s), peak heap 947 MB (B 1,323 MB).

**Conclusion:** in game Swoop and Prism + FO are level (GPU-bound here); the preliminary run's
+9–14% 1% lows for A did not hold up. Swoop wins on startup, chunk loading and peak memory. The
0.1 gate ("at least level") passes.

## OneClient (2026-12-23, 26.4.1, Apple M1 Pro)

`scripts/bench-modern.sh --no-build --game 26.4.1 --configs M-slip+new,O --runs 6 --tag f3final`
(M-slip: the Swoop pack at revision 8, HUD on). Medians of six alternating runs:

| View | | Average FPS | 1 % lows | p99 ms |
|---|---|---|---|---|
| Town | Swoop | 890 (−2 %) | 402 (+10 %) | 1.95 |
| | OneClient | 912 | 365 | 2.35 |
| Terrain | Swoop | 733 (+34 %) | 384 (+18 %) | 2.24 |
| | OneClient | 545 | 326 | 2.79 |
| F3 + chat | Swoop | 795 (+2 %) | 360 (+22 %) | 2.12 |
| | OneClient | 779 | 295 | 2.62 |

Peak heap 916 MB against 1,438 MB. Chunks 7.3 s against 6.7 s (each varies between 3 and 8 s).
Average FPS in the town and in F3 is level: runs of one client differ by more than those 2 %. One
Mac only; nothing is known about other graphics cards.

What the difference is made of:

- **Slipstream** (Fabric and Quilt packs from 1.16, NeoForge from 1.21, Forge 1.20.1; Macs only): without it macOS holds every frame for
  the display and Swoop stays at 120 FPS here. OneClient has the same mod.
- **`LateDepthClear`** (26.4 and up): the clear of the main depth buffer waits for the next pass that
  uses depth and becomes that pass's load operation, instead of a pass of its own. 5.0–5.6 % in the
  town, 1.2–3.6 % on terrain, 2.8–3.6 % in F3. Off with Iris.
- **`MobsOutOfView`** (26.4 and up): one sphere test before the game's full visibility check of a mob.
  1.5 % in the town, 1.4 % in F3. Of 53.9 million checks 34.9 million were skipped, none wrongly.
- **F3** (26.4 and up): the entries write their lines once per 50 ms (`KeptDebugLines`), and a group is
  handed over as it was until it says something else (`KeptDebugGroups`, 2.8 %). Before the second
  one F3 was 12 % behind OneClient (`--tag final`).
- **`BakedVertices`** (26.4 and up): text that stays is copied into the vertex buffer in one piece. 0.7, 0.8
  and 1.2 % in F3 in three runs, nothing measurable elsewhere.

`HudPixelCheck` finds no difference in the HUD or F3 with all of this on; the stray pixels it counts are
in the lowest rows, where the horizon shimmers.

Tried and left out: C2ME with ScalableLux (chunks 38 % faster in one batch, 11 % in the next; alpha
builds that change world generation), Gnetum, compact object headers and keeping chat lines
(0.5 % ± 0.5) had no clear gain. OneClient's lead in the town came from Polydium, whose licence
(PolyForm Shield) rules out bundling it or working from its code. The changes above come from the
game's own code and Swoop's.

## Preliminary results (2026-12-17)

`scripts/bench-modern.sh --runs 3 --tag p1`: 9 runs, alternating, render distance 12, load average
5.4–13.1 at the start of the measured phases (median 7.5). Medians per config, change against B:

| View | Config | Avg FPS | 1 % lows | p99 frame | Client CPU ms/frame | Process CPU ms/frame | Client KB/frame |
|---|---|---|---|---|---|---|---|
| Town (world) | **A** Swoop pack | 353.5 (−4 %) | **130.4 (+14 %)** | **6.78 ms (−10 %)** | 0.88 (−1 %) | 3.44 (−3 %) | 203 (+102 %) |
| | **B** Prism + FO | 366.5 | 114.0 | 7.55 ms | 0.89 | 3.54 | 101 |
| | **C** FO by Swoop | 353.8 (−3 %) | 122.2 (+7 %) | 7.09 ms (−6 %) | 0.82 (−8 %) | 3.41 (−4 %) | 105 |
| Terrain | **A** | 356.8 (−4 %) | **123.4 (+9 %)** | **6.99 ms (−11 %)** | 0.71 (−4 %) | 3.29 (−2 %) | 134 (+164 %) |
| | **B** | 370.4 | 113.5 | 7.87 ms | 0.74 | 3.34 | 51 |
| | **C** | 347.2 (−6 %) | 121.7 (+7 %) | 7.36 ms (−6 %) | 0.67 (−10 %) | 3.18 (−5 %) | 52 |
| F3 + chat (gui) | **A** | 361.8 (0 %) | 116.1 (+3 %) | 6.83 ms (−3 %) | 1.32 (−5 %) | 4.61 (0 %) | 648 (−8 %) |
| | **B** | 362.7 | 112.5 | 7.04 ms | 1.40 | 4.59 | 704 |
| | **C** | 367.5 (+1 %) | 124.3 (+10 %) | 6.51 ms (−8 %) | 1.42 (+2 %) | 4.67 (+2 %) | 666 |

| Config | Startup (JVM → title) | Chunks (join → built) | Retained heap | Peak heap | Mods loaded (incl. nested) |
|---|---|---|---|---|---|
| A | **11.95 s** | 8.4 s | 480 MB | 916 MB | 67 |
| B | 13.93 s | 7.8 s | 474 MB | 1081 MB | 132 |
| C | 14.34 s | 8.8 s | 469 MB | 1253 MB | 132 |

One run is an outlier and is left in: C-1 ran at load 13.1 (terrain 132 FPS, 1 % lows 21). Without
it C's medians move toward B's, not away.

**Reading.** On this machine and scene, **the Swoop pack is level with Prism + FO**: client and
process CPU per frame are the same within 1–5 %, 1 % lows and p99 frame times are better in every
view (+3 to +14 %, −3 to −11 %), average FPS is within 4 % (inside the run-to-run spread: A's own
town runs span 350–368, B's 350–376), and startup is 2 s faster (fewer mods). Frames here are
GPU/presentation-bound (client thread ~0.9 ms of a ~2.8 ms frame), so the frame rate mostly
reflects the GPU work, which is the same Sodium in every config. The gate's "at least level" holds
on the primary numbers; confirm with the clean run before the release notes quote it.

**Launcher tuning (B vs C, same 38 mods).** Swoop's launch (Zulu 25.0.5.1, 3 GB, Mojang's G1
flags) gave better 1 % lows (+7 to +10 %) and p99 (−6 to −8 %) and 6–10 % less client CPU in the
world views than Prism's (Microsoft 25.0.1, `-Xms512m -Xmx4096m`, default G1), with the same
average FPS. Nothing to change in the JVM tuning.

## Where Swoop was behind, and why

Only one number was: **client-thread allocation per frame was about twice FO's** (203 vs 101 KB in
the town, 134 vs 51 KB on terrain; the F3 view is equal). Investigated with JFR allocation sampling
(`BENCH_JVM_ARGS=-XX:StartFlightRecording=...`) and by measuring variants of the pack
(`--configs A,Swoop-core,Swoop-mvus,Swoop-ixeris --runs 2 --tag x1`, load 6.8–9.4):

| Variant of the Swoop pack | Town KB/frame | Terrain KB/frame | Town FPS | Town 1 % lows | Town client CPU | Startup | Retained heap |
|---|---|---|---|---|---|---|---|
| A as shipped (before the HUD fix) | 199 | 133 | 366.5 | 117.0 | 1.04 ms | 12.07 s | 480 MB |
| Swoop Core only (no HUD, menus, tweaks) | **115** | **48** | 383.9 | 104.3 | 0.97 ms | 12.45 s | 480 MB |
| + ModernFix-mVUS (FO's ModernFix port) | 200 | 136 | 359.0 | 96.3 | 1.31 ms | 12.78 s | **430 MB** |
| + Ixeris (FO's threaded event polling) | 233 | 165 | 385.0 | 97.8 | 1.04 ms | 12.06 s | 480 MB |

- **The extra allocation was Swoop's own HUD**, not a missing performance mod: with Swoop Core
  only the pack allocates what FO does. A second JFR profile put 89 % of it under one call,
  `Gfx.fill`: every HUD rectangle (a rounded panel is 5–10 of them, a capsule row one per pixel
  row, the keystrokes ~70) was its own GUI element with a matrix copy and two sets of bounds; the
  rest was text (bidi reordering, a render state and laid-out glyphs per string) and Swoop's own
  strings, arrays and lists. **Fixed** (below).
- **ModernFix:** roles.json's `modernfix` (`nmDcB62a`) stops at 1.21.1, so the pack has none on
  26.4 ("No Fabric build for Minecraft 26.4"); FO ships the unofficial port **ModernFix-mVUS**
  (`TjSm1wrD`). Measured: 50 MB less retained heap, but slower startup (+0.7 s), slower chunk
  loading and more client CPU in the town. No proven win: **not added** to roles.json.
- **Ixeris:** no FPS, 1 % low or CPU win here (more allocation, worse GUI phase): **not added**.
  It targets input latency and event-polling stalls, which this benchmark doesn't measure.
- **JVM tuning:** see B vs C above; no change.

`roles.json` `extras` stays empty: nothing measured here is a proven win.

### The HUD fix (2026-12-17)

What Swoop draws every frame (HUD, waypoint labels, notices) is now kept from frame to frame:

- **Text** is rebuilt only when its inputs change (`common.hud.TextSlot`: FPS when the counter
  changes, coordinates when the block changes, the biome when the block or level changes, the clock
  once a second, durations once a second); the same `String` comes back otherwise, so its width
  (`common.hud.WidthCache`), joined forms ("X: ", `common.hud.JoinCache`) and layout (each
  element's size, its `Style`) are reused. Rows, lists and key-state arrays are reused; no
  `String.format`, boxing or iterators per frame.
- **26.x drawing** (`Gfx.retain`/`release` around the HUD and each notice): the n-th string of the
  region reuses last frame's `GuiTextRenderState` (bidi order and laid-out glyphs) when the string,
  place, colour, pose and clip are the same, and its glyphs go to the game as one element (same
  calls, matrix and texture as vanilla's per-glyph elements, placed by the text's own bounds, so it
  lands in the same layer). Consecutive rectangles go as one element with exactly vanilla's
  vertices. Any other draw ends the run first, so layering is unchanged; nothing is kept across a
  resource reload or font change. 1.20.1 draws immediately, so only the text caching applies there.
- **Same picture:** a dev check (`SWOOP_HUD_PIXELS=<dir>`, `mc.dev.HudPixelCheck`) opens the
  benchmark's saved world, gives the player armour and effects, adds a waypoint and, for all 7 HUD
  styles × 4 label positions, captures a frame drawn plain, one drawn retained and another plain.
  All 28 cases: **0 pixels differ** (pixels that moved between the two plain frames left out); a
  control case with retained text one colour level off is caught (5,558 pixels).

`--configs A,Swoop-old,Swoop-core --runs 3 --tag after` (Swoop-old: a copy of the Swoop instance
with the previous jars in its `mods/`), alternating, load 4.5–7.2. Medians:

| View | Config | KB/frame | Client CPU ms/frame | Avg FPS | 1 % lows |
|---|---|---|---|---|---|
| Town (world) | A before (Swoop-old) | 202 | 0.88 | 358.2 | 120.9 |
| | **A after** | **116 (−43 %)** | **0.81** | 355.6 | 121.3 |
| | Swoop Core only | 112 | 0.78 | 357.2 | 123.4 |
| Terrain | A before | 134 | 0.71 | 356.3 | 118.1 |
| | **A after** | **51 (−62 %)** | **0.65** | 351.2 | 117.2 |
| | Swoop Core only | 46 | 0.62 | 352.5 | 120.7 |
| F3 + chat (gui) | A before / after / Core | 646 / 644 / 654 | 1.34 / 1.31 / 1.34 | | |

The full pack is now within **4 % (town) and 11 % (terrain)** of Swoop Core alone, i.e. level with
FO's 101 / 51 KB, and the HUD's client CPU fell by ~0.07 ms per frame. What's left is vanilla's
own per-glyph cost (a matrix, a texture setup and a callback per glyph when the GUI is drawn) for
the HUD's ~150 glyphs.

## Next

- The clean run when the machine is idle: `scripts/bench-modern.sh --runs 5 --tag clean` (A, B, C;
  ~55 min). Then quote its medians in the release notes for the gate.
- A larger window (1920×1080) and render distance 16 would make the GPU share bigger; the CPU
  numbers would stay comparable. Not run yet.
