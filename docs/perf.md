# Swoop performance on the legacy versions

What Swoop does to make 1.8.9 (and 1.7.10, 1.8 and 1.9.4 to 1.12.2) faster, how it's measured,
how it compares with the other performance mods for each version, where frame time still goes,
and what to attack next. Code: `mods/swoop-1.8.9/src/main/java/com/swoopclient/mc/perf/`
(modules) and `…/mc/perf/dev/Bench.java` (benchmark, dev builds only). The modules are part of
Swoop Core where nothing else matches them ([Against other mods](#against-other-mods); 1.7.10 in
[1.7.10](#1710)).

**Swoop Performance** below is these modules. From 2026-12-19 to 2026-12-23 they were a mod of
their own with that name, its own jar, settings file (`swoop-performance.json`) and screen; the
measurements and game checks from those days keep it. The modules and the renderer didn't change when they moved.

Modern versions (26.4, Swoop pack vs Prism + Fabulously Optimized): [bench-modern.md](bench-modern.md).
1.14.x and 1.15.x: [1.14 and 1.15](#114-and-115); on Forge 1.17.1 and 1.20.3
to 26.4.1: [Forge 1.17.1 and 1.20.3 to 26.4.1](#forge-1171-and-1203-to-2641). Which versions have
them at all: [Which versions have them](#which-versions-have-them).

## Run it

```sh
scripts/perf-check.sh                 # build, pixel check (gate), benchmark (report)
scripts/perf-check.sh --no-build --runs 3
scripts/perf-check.sh --skip-bench    # pixel check only (~1 min per run, 5 runs)
scripts/perf-check.sh --jar path.jar  # test a specific Swoop Core jar instead of building
scripts/perf-check.sh --alone --skip-pixels   # Swoop Core on its own, without Swoop
scripts/perf-check.sh --only perf.renderer --lifecycle            # pixel-check one module, then the renderer lifecycle
scripts/perf-check.sh --skip-pixels --scene terrain --compare perf.entityculling,perf.chunks,perf.memory
scripts/perf-check.sh --game 1.8.8 --skip-bench   # the same jars on another 1.8 release (docs/legacy-versions.md)
scripts/perf-check.sh --node 1.12.2                # another version's build (mods/swoop-1.12.2)
scripts/perf-check.sh --node 1.12.2 --loader forge --skip-pixels   # its Forge jars
scripts/perf-check.sh --node 1.12.2 --loader forge --skip-pixels --off-only --with a.jar,b.jar
                                                   # other mods by themselves, on the same scene
scripts/perf-check.sh --game 1.7.10               # the 1.7.10 jars (see 1.7.10 below)
```

- **Pixel check (fails the build):** renders the same fixed scene with every perf module off,
  each module on by itself, and all on, takes HUD-free screenshots at 8 yaw angles, and fails
  if any run differs from "all off" in more than 0.05 % of pixels (a pixel counts as different
  when a channel moves by more than 2). Diff images are written next to the screenshots. A
  failing module is re-run once before the check fails: on a desktop the game window can grab
  focus and catch someone's keys or clicks (the benchmark also closes any screen that opens and
  pins the camera every frame).
- The jar under test is copied first, so rebuilding during a check can't swap it mid-run. The
  launch command comes from `swoop-cli launch --print-args` (one item per line; arguments can
  contain spaces). Every non-performance Swoop module is switched off for these runs (not
  saved), before the world loads, so only the perf modules are compared.
- **Benchmark (report only):** all modules off vs on. Frame rates on a shared machine are noisy
  (see "Noise" below), so it never fails the build; read the numbers, ideally with `--runs 3`.
- Needs a display (the game opens a window): a macOS runner, or Linux with Xvfb + Mesa.
  Requires Java 21 (Gradle), Rust, python3 with Pillow.
- Under the hood: `SWOOP_BENCH=<label>` makes a dev build run the benchmark and quit;
  `SWOOP_BENCH_MODE=shots` only takes the screenshots; `SWOOP_PERF=a,b|all|none` overrides the
  player's module settings. All three are read only in `com.swoopclient.mc.dev`, which release
  builds leave out.

## The scene

Fixed-seed **superflat** world (`8198910`), built by commands around the world spawn: a 93×93 stone
platform at y=99 with 99 closed 7×5×7 stone houses, each holding 4 chests, 2 villagers and 2
armour stands (396 chests, 396 mobs behind walls), plus 50 villagers on the open streets. The
camera is pinned in spectator mode at y=108 above the centre, pitch 20° down, turning a full
circle every 30 s. Render distance 12, fancy graphics, no clouds, vsync off, unlimited FPS,
854×480 window.

Phases: startup (JVM start → title screen), chunks (join → no pending chunk builds for 2 s),
100-tick warm-up, **world** (30 s), **gui** (20 s more with F3 open and chat filling up: text
heavy), then the 8 screenshots and a forced GC for the retained heap.

Since `perf.renderer`, the roofs around the camera also carry one group per shot angle of glass,
stained glass, ice and (non-decaying) leaves, so the pixel check covers cutout and translucent
blocks. No water: its animated texture would differ between runs.

`--scene terrain` skips the build and uses normal terrain generation: the camera sits at y 132
above the world spawn, pitch 12°, turning over the generated landscape, where terrain drawing is
most of the frame. (Not used by the pixel check: see the lessons below.)

This town scene is deliberately what servers look like (lobbies and towns full of NPCs and chests
behind walls). Open fields with no entities gain much less from entity culling.

## Modules

| Module | What it does | Default |
|---|---|---|
| `perf.entityculling` | A background thread casts rays from the camera to every mob and block entity within 128 blocks (box centre + 8 corners, through a per-pass snapshot of the chunk grid). If every ray hits an opaque full block, the target isn't drawn. Never culled: players (name tags show through walls), named mobs, what you ride, very close targets. | on |
| `perf.chunks` | Caches the camera section's open-faces flood fill for the rest of the tick (vanilla redoes it every frame the camera turns: a 4,096-block flood fill plus allocation), and looks each chunk column up once per frame while drawing entities (vanilla: once per visible 16-block section, thousands of hash lookups a frame). | on |
| `perf.memory` | Removes per-frame garbage: a shared `Direction` array in the terrain search and the section flood fill (vanilla copies it on every call), and no whole-string lowercasing per § code when drawing text. | on |
| `perf.renderer` | Region-based terrain drawing (below; 1.8 to 1.12.2, modern versions use Sodium): solid and cutout terrain from region vertex buffers with one multi-draw per region and layer, back-facing face groups skipped, one-corner frustum test. Setting `faceCulling` ("Skip hidden faces"). Needs OpenGL 1.5. | on |

Tried and dropped: **more chunk-building threads** (4 instead of vanilla's 2, with matching
upload buffers): chunk build time stayed at 3.4–3.6 s in every configuration, since building
isn't the bottleneck in this scene (the integrated server generating and sending chunks is), and
each extra buffer costs ~10 MB of direct memory.

Not built: `perf.fastfont`, `perf.batching`, `perf.startup`. Text is ~4 % of frame time even in
the F3 + chat phase, and startup time varies by several seconds run to run with disk caches, so
neither could show a gain here. See the hotspots below for where the time really is.

## perf.renderer: region terrain drawing

Code: `mods/swoop-1.8.9/.../mc/perf/render/` (`RegionRenderer`, `Region`, `Page`, `Slot`, mixins in
`render/mixin`, config `swoop-render.mixins.json`); the pure parts (`QuadFacing`, `RunAllocator`)
are in `swoop-common/.../common/render` with unit tests.

- **Uploads.** Vanilla builds each 16³ section off-thread into one `BufferBuilder` per layer and
  uploads it on the client thread as a display list (or a VBO with the "Use VBOs" option). For
  the solid and cutout layers, `ChunkUploadMixin` takes that upload instead: the quads are
  grouped by facing, positions are moved into **region space** (8×4×8 sections, 128×64×128
  blocks) with vanilla's per-section `1.000001` scale baked in, and the result is written into
  the region's buffer for that layer with `glBufferSubData`.
- **Buffers.** Each region and layer has fixed-size pages (64k vertices, 1.75 MB; bigger for a
  section that doesn't fit). A page is a `RunAllocator`: first fit, freed runs merge with their
  neighbours, and a full page just means a new page, so nothing is ever read back from the GPU
  (OpenGL 2.1 on macOS has no buffer-to-buffer copy). Empty pages and regions are deleted.
- **Drawing.** Vanilla's render manager still collects the visible sections (same list, same
  order, nearest first). `Listed/VboChunkRenderManagerMixin` then walks that list once, queues
  each section's slice into its page, joins ranges that touch, and per region does one matrix
  translate, one vertex pointer setup per page and one `glMultiDrawArrays(GL_QUADS, …)`. Vanilla:
  a push, translate, model-matrix multiply and draw call per section per layer.
- **Face groups.** Within a slice, quads are stored in seven groups (down, up, north, south,
  west, east, other), each with the furthest plane its quads lie on. A group whose plane the
  camera is behind can only show back faces, which GL culls anyway, so it's left out of the
  draw. Diagonal, bent or degenerate quads go in "other" and are always drawn. Skipped only
  while GL is actually culling back faces (checked once per layer).
- **Frustum.** `BaseFrustumMixin` tests one corner per plane (the one furthest along its normal)
  with vanilla's exact expression instead of all eight: same answer, a sixth of the work, for
  every section and entity visibility test.
- **Translucent layer stays vanilla.** Water, stained glass and ice are sorted back to front per
  section and re-uploaded as the camera moves; the order between sections matters there, so they
  keep vanilla's per-section path.
- **Lifecycle.** Toggling the module reloads the renderer so every section rebuilds through the
  matching path. Everything is dropped on renderer reload (render distance, F3+A, resource
  reload) and world change; a section that moves or is deleted frees its slices; a rebuild that
  leaves a layer empty frees it. `scripts/perf-check.sh --lifecycle` runs all of those in a real
  game and fails on GL errors or buffers left behind.
- **Scope.** Swoop's own renderer runs on 1.8 to 1.12.2 (1.7.10 has its own adapter,
  `Terrain1710`); modern versions use Sodium.
- **1.9 to 1.12.** The port turned out smaller than planned: 1.9 to 1.12 kept 1.8's terrain
  classes, the 28-byte block vertex format, the `1.000001` section scale, the per-layer render
  lists and the upload path, so `Terrain189` and the mixins serve them with version comments in
  two hooks: the section move takes x, y, z (and is called for every section on every grid
  update, so only a real move frees its slices; Forge's 1.9.0 build still moves by `BlockPos`,
  so the 1.9.4 Forge jars don't run there), and the upload takes the section's distance.
  Entity culling asks block states for opacity (`method_11734`, 1.8's `isFullCube`), since 1.9's sections are
  palette-backed, and riders and vehicles are lists. The benchmark summons with 1.11's entity
  ids, waits until the scene's last block has reached the client (1.12's integrated server sends
  the built town well after the chunks), and asks 1.9+ to search for visible sections again while
  it waits (the camera is pinned, so nothing else triggers it). The original plan:

  | Part | Files | Port? |
  |---|---|---|
  | Region buffers, paging, face groups, multi-draw, lifecycle bookkeeping | `RegionRenderer`, `Region`, `Page`, `Slot`, `RegionSlots` (LWJGL 2 + `GlStateManager`, no game types) | Reused as is |
  | Quad facing, free-run allocator | `swoop-common/.../common/render/QuadFacing`, `RunAllocator` | Reused as is |
  | Adapter: game types to core calls (section position, `BufferBuilder` data, layer index, empty-layer flags, renderer reload, "arrays already enabled") | `Terrain189` | Rewrite as `Terrain1122` |
  | Hooks: upload, per-layer draw, section move/delete/rebuild, frame start, reload/world change, frustum | `render/mixin/*` | Rewrite against 1.12.2's classes (`ChunkRenderDispatcher.uploadChunk`, `VboRenderList`/`RenderList.renderChunkLayer`, `RenderChunk.setPosition`/`deleteGlResources`/`setCompiledChunk`, `RenderGlobal.setupTerrain`/`loadRenderers`/`setWorldAndLoadRenderers`, `Frustum`), in 1.12.2's yarn names |
  | Benchmark and lifecycle check | `mc/perf/dev/Bench`, `RenderLifecycle` | Port with the game hooks |

  Things to check on 1.12.2: the block vertex format is still 28 bytes (position, colour, uv,
  lightmap) and quads; sections keep the same `1.000001` model-matrix scale; the translucent
  layer index (`BlockRenderLayer.TRANSLUCENT`); 1.12.2 already renders terrain with VBOs by
  default, so the "arrays already enabled" flag will usually be true.
- **Not done (next):** the visibility search itself (`setupTerrain`'s BFS still allocates a
  `ChunkInfo` + `EnumSet` per visible section every frame the camera turns), and allocation-free
  section meshing. See the hotspots list.

## Clean run (2026-12-17, load 2.6–3.4)

`scripts/perf-check.sh --runs 3` then `--skip-pixels --scene terrain --runs 3`, nothing else heavy
running. Pixel check passed (all modules on: max 0.011%).

| Scene | Run | CPU ms/f | FPS | 1% low | p99 ms | KB/frame |
|---|---|---|---|---|---|---|
| Town | off | 11.04 | 83.9 | 55.7 | 15.0 | 594 |
| Town | on 1–3 | 1.17–1.23 | 550.5–572.6 | 178.0–180.2 | 5.0–5.1 | 231–233 |
| Terrain | off | 6.70 | 130.7 | 79.6 | 11.7 | 577 |
| Terrain | on 1–3 | 1.94–2.02 | 361.3–375.5 | 140.1–147.3 | 6.0–6.1 | 232–234 |

## Results

Measured on an Apple Silicon Mac (854×480 window, render distance 12) while other agents were
building and running games, so the load average sat between 9 and 86. **Client-thread CPU time
per frame** and **allocation per frame** are the steadiest numbers under that noise; FPS is
compared only between runs taken at similar load.

| Config | CPU ms / frame | Allocation / frame | Notes |
|---|---|---|---|
| All modules off (3 runs) | 17.9 – 20.9 (avg 19.5) | 671 – 730 KB | |
| `perf.entityculling` only | 8.1 (**−59 %**) | 456 KB | |
| `perf.chunks` only | 15.8 (−19 %) | 543 KB (−26 %) | |
| `perf.memory` only | 18.4 (−6 %) | 580 KB (−21 %) | |
| All on (3 runs) | 8.4 – 10.9 (**−52 %**) | 261 – 293 KB (**−60 %**) | |

FPS, same-load pairs:

| Pair (load) | Avg FPS | 1 % lows | p99 frame |
|---|---|---|---|
| off-1 (21) → all-1 (18.5) | 35.2 → **78.8 (+124 %)** | 9.7 → 23.0 (+137 %) | 73.6 → 36.6 ms |
| base-e (9.1) → cull-e (11.5) | 57.3 → **89.6 (+56 %)** | 12.0 → 23.5 (+96 %) | 64.6 → 29.3 ms |
| base-e (9.1) → culling + chunks (10.8) | 57.3 → 85.0 (+48 %) | 12.0 → 21.3 | 64.6 → 34.1 ms |

### perf.renderer

Same machine and method (shared and noisy: pairs compared at similar load; client-thread CPU
time per frame and allocation per frame first). "Before" is the three earlier modules on
(`--compare perf.entityculling,perf.chunks,perf.memory`), "after" adds `perf.renderer`.

| Scene, run (load before → after) | CPU ms / frame | Avg FPS | 1 % lows | p99 frame | KB / frame |
|---|---|---|---|---|---|
| Town, final jar (11.2 → 10.8) | 8.39 → **2.82 (−66 %)** | 102.8 → **250.6 (+144 %)** | 24.6 → **64.5** | 24.5 → **10.2 ms** | 243 → 197 |
| Town, earlier build, run 1 (25.1 → 24.9) | 9.91 → 3.59 (−64 %) | 70.4 → 147.8 (+110 %) | 23.5 → 32.0 | 33.8 → 24.6 ms | 272 → 231 |
| Town, earlier build, run 2 (41.2 → 31.4) | 8.73 → 2.66 (−70 %) | 93.8 → 229.2 (+144 %) | 31.5 → 47.3 | 24.2 → 16.1 ms | 259 → 197 |
| Terrain (12.1 → 13.7) | 8.95 → **3.73 (−58 %)** | 93.9 → **182.3 (+94 %)** | 35.9 → **42.8** | 21.8 → **17.0 ms** | 264 → 295 |

All four modules against all off, town, final jar: 18.45 → 2.82 ms CPU per frame, 52.7 → 250.6
FPS (×4.8), 1 % lows 28.3 → 64.5, allocation 655 → 197 KB per frame. The terrain scene (no
houses, camera at y 132 looking over the generated landscape, `--scene terrain`) has no hidden
entities, so the earlier modules barely move it (all off: 8.57 ms, 101 FPS at load 8.5) and the
whole gain there is the renderer. One terrain run of the "before" configuration quit at the title
screen right after starting (the window received a quit; `perf.renderer` was off in that run),
so the terrain row is the second pair. The "earlier build" town rows are from the build without
the one-corner frustum test.

Pixel check with `perf.renderer` (8 angles, town scene with glass, stained glass, ice and leaves
added on the roofs): ≤ 0.012 % of pixels with the final jar (an earlier build: ≤ 0.027 %). The
differences are single pixels on distant leaf edges where overlapping cutout faces at equal depth
now draw in a different order. Lifecycle check (`--lifecycle`): no GL errors after render
distance 12 → 6 → 12, F3+A, a resource reload, and the module off and on; 0 buffers left with it
off; the same 12 regions / 38 buffers rebuilt each time.

GPU memory: the region buffers held 66 MB for 12 regions at render distance 12 in the town scene
(38 pages of 1.75 MB; pages are allocated whole). Vanilla's display lists live in driver memory
that can't be measured from here, so this isn't a like-for-like comparison; smaller pages would
cut the unused tail if memory matters.

### Earlier modules

Pixel check (8 angles, all off vs on): `perf.entityculling` ≤ 0.022 %, `perf.chunks` 0.000 %,
`perf.memory` ≤ 0.001 %, all on 0.000 % of pixels: nothing visible changes.

On this Mac the GPU limits the frame rate (see the profile below), so CPU savings from
`perf.chunks` and `perf.memory` show up mostly as CPU time, allocation and steadier frame
times rather than average FPS; on the CPU-bound PCs most 1.8.9 players use they turn into FPS.
Chunk-build time (`chunks_ms`) couldn't be compared: under this load it was dominated by the
integrated server generating and sending chunks (20–124 s), not by the client.

### The HUD's own allocation (2026-12-17)

The HUD, Better F3's pinned lines, keystrokes/CPS, notices and waypoint labels now rebuild their
text only when what they show changes (shared with the modern mod in `swoop-common`'s
`common.hud`: `TextSlot`, `JoinCache`, `Rows`, `ClockText`, `Decimal` for `%.Nf` without
`String.format`, same text in every locale), reuse their lists, arrays and styles, and work out
an element's size when its text, style or font changes. The scaled window (`Draw.window`) is no
longer made every frame, notices keep their wrapped lines, and F3 section titles are upper-cased
once. On 26.x the same change also retains the drawing (docs/bench-modern.md, "The HUD fix");
1.8.9 draws immediately, so its HUD allocated far less to begin with.

`SWOOP_BENCH_HUD=1` (dev only) keeps the HUD elements on in the benchmark (normally every
non-perf module is off) and, in the shots, on screen without the FPS counter and clock.
`SWOOP_BENCH_HUD=1 scripts/perf-check.sh --skip-pixels --jar <jar>`, previous jar (with the same
hook) and the new one alternating, 2 runs each, town scene, all perf modules on, load 3.2–3.5:

| Jar | KB / frame (both runs) | CPU ms / frame | Avg FPS |
|---|---|---|---|
| Before | 239, 239 | 1.33, 1.35 | 491.8, 494.3 |
| After | **233, 233 (−6 KB)** | 1.37, 1.35 | 485.7, 487.4 |

The full check (`scripts/perf-check.sh --jar <new jar>`, HUD off as always) still passes: every
module 0.000 %, `perf.renderer` and all on ≤ 0.011 % of pixels; all on 1.18 ms CPU and 290 KB
per frame against 11.55 ms / 588 KB all off.

Same picture: `SWOOP_BENCH_HUD=1 scripts/perf-check.sh --skip-bench --only perf.memory`, once
with each jar, gives the pixel check's 8 angles × 2 runs with the HUD on screen (coordinates,
facing, biome, CPS, keystrokes): **all 16 shots identical** between the jars, 0 pixels differ.

## Against other mods

Swoop Performance ships for a version and loader only where no other mod does its job as well.
To check, each version's best-known performance mods were run on the same town scene with
`perf-check.sh --off-only --with <their jars>` (their mods, Swoop Performance off), next to
Swoop Performance alone. Candidates came from Modrinth, CurseForge and GitHub. All runs: arm64
Mac, 854×480, render distance 12, Java 8, a shared machine (load 9 to 25). Frame rates swing a
lot under that load, so **client-thread CPU time per frame** decides; FPS is listed as measured.

| Version, loader | Run (load) | CPU ms / frame | Avg FPS | 1 % lows |
|---|---|---|---|---|
| Forge 1.12.2 | Vanilla (10.6 to 24.5) | 10.6 – 11.9 | 54 – 81 | 11 – 26 |
| | **Swoop Performance** (9.0 to 21.7, 5 runs) | **1.6 – 3.5** | **116 – 398** | 12 – 64 |
| | VintageFix 0.7.2 + Entity Culling 1.6.3 (13.7, 16.3) | 3.3 – 3.6 | 118 – 215 | 18 – 63 |
| | VintageFix + Entity Culling + Swoop Performance (12.3 to 21.9) | 2.1 – 3.0 | 172 – 351 | 23 – 85 |
| | VintageFix alone (12.1) | 10.9 | 80 | 21 |
| | VintageFix + Swoop Performance (17.9) | 3.0 | 115 | 14 |
| | Celeritas 2.6.0 dev build (13.8) | 8.5 – 9.8 | 89 – 101 | 30 – 53 |
| | Nothirium 0.4.9 beta (20.4, 24.0) | 10.1 – 11.9 | 27 – 57 | 7 – 11 |
| | OptiFine HD U G5 (18.1) | 11.0 | 53 | 11 |
| Forge 1.10.2 | Vanilla (20.1) | 13.2 | 34 | 8 |
| | **Swoop Performance** (22.0) | **3.0** | **140** | 18 |
| | OptiFine HD U I5 (20.7) | 11.8 | 42 | 8 |
| Forge 1.8.9 | Vanilla (18.2) | 15.5 | 45 | 10 |
| | **Swoop Performance** (21.4) | **3.5** | **147** | 20 |
| | PolyPatcher 1.10.4 (10.9) | 7.4 | 98 | 22 |
| | Patcher + OptiFine HD U M5 (11.2) | 5.4 | 97 | 11 |
| | OptiFine HD U M5 (14.3) | 12.6 | 68 | 17 |
| | Entity Culling 1.5.0 (10.4) | 14.2 | 64 | 18 |
| Legacy Fabric 1.12.2 | Vanilla | 11.7 | 69 | — |
| | **Swoop Performance** | **2.4** | **180** | — |
| | FPS Plus Ver-D (9.4) | 11.1 | 80 | 33 |
| Legacy Fabric 1.10.2 | Vanilla (22.6) | 14.8 | 18 | 3 |
| | **Swoop Performance** (18.9) | **2.7** | **175** | 20 |
| Legacy Fabric 1.8.9 | Swoop Performance | see [Results](#results) | | |
| | FPS Plus Ver-D (12.2) | 14.3 | 62 | 17 |

Not measured: the Nothirium and Entity Culling ports for Forge 1.8.9 crashed at start (they need
meldexun's asmutil, which isn't published with them); a first Celeritas run and a first
VintageFix + Entity Culling run crashed until Swoop Performance learned to stand aside for them
(below). Phosphor (lighting) and FoamFix (memory, loading) don't overlap with the four modules.

**What stands aside.** Next to OptiFine, Angelica, Celeritas, Nothirium or Vintagium (their own
terrain renderers), Swoop Performance applies none of its mixins. Next to Entity Culling,
`perf.entityculling` is off. Next to VintageFix, `perf.memory` leaves out its one hook in the
section flood fill (both mods redirect the same call there, which Mixin refuses). The pixel check
with VintageFix and Entity Culling installed passes (all on: 0.024 % at worst).

**Decision per version and loader.**

| Version | Legacy Fabric | Forge |
|---|---|---|
| 1.7.10 | Swoop Performance (no other mod) | Angelica and ArchaicFix (legacy-versions.md, "Swoop Performance") |
| 1.8, 1.8.1 | Swoop Performance (no other mod) | 1.8: Swoop Performance (Patcher and Entity Culling are 1.8.9 only) |
| 1.8.2 to 1.8.9 | Swoop Performance; FPS Plus changes nothing measurable | 1.8.9: Swoop Performance: half the CPU time of PolyPatcher, two thirds of Patcher + OptiFine's |
| 1.9.4 | Swoop Performance (no other mod) | Swoop Performance; only OptiFine exists, measured on 1.10.2 |
| 1.10.2, 1.11.2 | Swoop Performance (no other mod) | Swoop Performance: a quarter of OptiFine's CPU time on 1.10.2 |
| 1.12.2 | Swoop Performance; FPS Plus changes nothing measurable; Phosphor stays in the pack for lighting | Swoop Performance: a third less CPU time than VintageFix + Entity Culling, about a quarter of Celeritas's. The pack keeps VintageFix (loading and memory) and drops Entity Culling |

Celeritas would also be hard to ship: it has no release on Modrinth or CurseForge, only CI builds,
and needs MixinBooter.

## Where the frame time goes (profile)

Java Flight Recorder on the benchmark with entity culling on (`settings=profile`), client thread
(on macOS it's named `main`). Names are yarn 1.8.9 build 604.

Native time (GL driver), client thread:

| Share | What |
|---|---|
| 63 % | `glCallList` from `WorldRenderer.renderLayer` → `ListedChunkRenderManager`: drawing terrain display lists |
| 19 % | `Display.swapBuffers` (presenting the frame; includes waiting on the GPU) |
| 5 % | `Display.processMessages` |
| 2 % | `glDrawArrays` (entities, GUI), 2 % `glTexSubImage2D` (animated textures) |

Java time, client thread (inclusive):

| Share | What |
|---|---|
| 32 % | `WorldRenderer.setupTerrain`: the chunk-visibility BFS, redone every frame the camera turns; 21 % self |
| 23 % | `WorldRenderer.renderEntities` (with culling on); ~15 % of all client Java time was chunk-column hash lookups here, now cached by `perf.chunks` |
| 17 % | `LongObjectStorage.get` (chunk lookups), mostly from the two above |
| 7 % | `BitSet` growth in `ChunkOcclusionDataBuilder.getOpenFaces` (camera section flood fill), now cached per tick |
| 7 % | `BaseFrustum.isInFrustum` / `CullingCameraView.isBoxInFrustum` |

Allocation, client thread: 20 % `Direction.values()` copies (terrain BFS + flood fill), ~24 %
the BFS's `LinkedList`/`EnumSet`/`ChunkInfo` objects, ~4 % text formatting lowercasing,
~6 % texture uploads (animated textures, `int[]` mip levels).

## Biggest remaining hotspots

1. ~~**Terrain draw submission (~60 % of client time, native).**~~ Done by `perf.renderer` for
   solid and cutout terrain (translucent still per section). 1.8.9 draws every visible
   section × render layer with a separate display list (`glCallList`), with GL state changes in
   between. A Sodium-style renderer would build sections into a few large region buffers (VBO
   per region, multi-draw), cull faces per section direction (no back-facing quads), and
   submit per layer per region instead of per section. This is the big one.
2. **`setupTerrain` BFS (~30 % of client Java).** Rebuilt from scratch whenever the camera
   rotates; allocates a `ChunkInfo` + `EnumSet` per visible section and uses a `LinkedList`
   queue. A rewrite can keep the graph search but with flat arrays, reuse across frames, and
   only re-run frustum tests (not the whole search) when only the camera angle changed.
3. **Frustum tests:** one-corner test done (`perf.renderer`); region-level culling before the
   per-section test is still open.
4. **Chunk building** (off-thread, but limits how fast the world appears): `chunks_ms` is the
   benchmark number to watch. Section meshing with no per-block allocation, plus the face
   culling above, would cut it.
5. `swapBuffers` (~19 %) is mostly the GPU finishing the frame; it drops as 1. drops.

## 1.7.10

Swoop Performance has a 1.7.10 build (`mods/swoop-1.7.10`, the same sources through version
comments; docs/legacy-versions.md). It has entity culling, less garbage (the same text renderer
fix: 1.7.10 lowercases the whole string per § code too) and the region renderer. It has no
perf.chunks: 1.8's visibility search, which that module trims, doesn't exist on 1.7.10.

- **The renderer on 1.7.10** (`Terrain1710`, hooks in `swoop-1.7.10/src/main/java/.../perf/render/mixin`).
  1.7.10 builds each section on the client thread, straight into one display list per pass
  (0: solid and cutout together, 1: translucent), through the shared Tessellator. While a
  section's pass 0 compiles, the Tessellator's draw is replaced: its quads (32-byte vertices:
  position, uv, colour, normal, light) go into the section's region buffers and the Tessellator
  is emptied the way its draw would. When the world renderer has collected the visible sections
  for pass 0, they're drawn from the regions in place of 1.7.10's display lists. Pass 1 keeps
  1.7.10's own path. `RegionRenderer`, `Region`, `Page`, `Slot` and the common parts are the
  1.8.9 code; only the stride and the attribute offsets differ (version comments).
- **The benchmark on 1.7.10.** 1.7.10 has no `/fill`, no spectator mode, no armour stands and no
  NoAI, so `perf/dev/Town1710` builds the same layout on the server thread instead (1.7.10's
  integrated server has no task queue; a dev-only hook runs the work at the start of its tick).
  Villagers stand still with no movement speed; the streets have minecarts instead of
  villagers (a villager in the open turns its head), and so do the houses instead of armour
  stands. The camera flies in creative mode instead of spectator. The town stands near the
  origin: 1.7.10 puts a superflat spawn hundreds of blocks out, where float rounding in the two
  drawing paths moved texels by a pixel (up to 0.104 % of pixels at x 837). "Terrain ready" waits
  for the sections in view: 1.7.10 builds far sections two a frame, those in view first, and
  its debug line doesn't count them.
- Run it with `scripts/perf-check.sh --game 1.7.10`.

### Checked (2026-12-21, Legacy Fabric 1.7.10, Fabric Loader 0.20.1)

arm64 Mac, `-Dapple.awt.UIElement=true`, load average 12 to 23 (other agents' games and builds
running). Town scene.

| Check | Result |
|---|---|
| Pixel check | Entity culling and memory 0.000 %, renderer 0.021 % at worst (0.001 % to 0.021 % by angle), all on 0.021 %. Passed. |
| Benchmark, all off | 14.70 ms CPU per frame, 24.3 FPS, 1 % lows 6.8, p99 127.8 ms, 160 KB per frame (load 23.1) |
| Benchmark, all on | 1.71 ms CPU per frame, 298.5 FPS, 1 % lows 51.9, p99 12.2 ms, 26 KB per frame (load 18.6) |

### Forge 1.7.10: Angelica and ArchaicFix instead

The rule for Swoop Performance is to ship only where no existing mod matches it. Forge 1.7.10 has
Angelica (GTNewHorizons: Celeritas terrain, batched entities, its own font renderer) and
ArchaicFix. The same benchmark ran on Forge 10.13.4.1614 with each set, on the same machine and
scene (load 17.8 to 22.2). Swoop Performance's Forge jar is in each run for the benchmark
itself; with Angelica installed it stands aside (as it does for OptiFine) and only the benchmark's
hooks apply.

| Mods | CPU ms / frame | Avg FPS | 1 % lows | p99 frame | F3 + chat phase FPS |
|---|---|---|---|---|---|
| Nothing else (perf modules off) | 11.19 | 48.2 | 10.8 | 72.8 ms | 44.3 |
| Entity Culling 1.6.4 + UniMixins 0.3.2 | 4.80 | 104.6 | 20.3 | 38.2 ms | 69.3 |
| Swoop Performance (all on), run 1 / 2 | 2.32 / 2.03 | 135.4 / 183.2 | 13.4 / 15.1 | 53.7 / 49.4 ms | 125.8 / 101.9 |
| Angelica 2.2.50 + ArchaicFix 0.8.2 (+ GTNHLib 0.12.15, UniMixins 0.3.2), run 1 / 2 | 1.95 / 1.96 | 215.5 / 192.6 | 16.5 / 12.8 | 36.9 / 45.1 ms | 133.9 / 162.0 |

Angelica and ArchaicFix beat or match Swoop Performance on every number but one 1 % low, and do
more (shaders, dynamic lights, connected textures). So the launcher doesn't ship the Forge 1.7.10
Swoop Performance jar (it's still built, and passes its split checks), and the Forge 1.7.10
Swoop pack adds Angelica and ArchaicFix (`roles.json`, revision 5). Legacy Fabric 1.7.10 has no
such mod, so Swoop Performance ships there. Angelica runs on this Mac on Java 8 with 1.7.10's
LWJGL 2. Its terrain building isn't counted by the benchmark's "terrain ready" check, so those
runs continued after the 2-minute wait (`chunks_ms` -1).

## Making the pixel check deterministic (lessons)

Each of these produced false failures before it was fixed; keep them if you change the harness.

- **Wait for chunks to arrive, not just to build.** On a loaded machine the integrated server is
  slow to send chunks; "nothing pending" in the chunk builder was true only because nothing had
  arrived, and shots came out as empty sky. Ready now means every chunk column within 10 chunks
  of the camera is loaded *and* nothing is pending; each shot also waits for that at its angle.
- **Anchor to the world spawn.** 1.8.9 scatters players around it at random.
- **Pin the camera every frame and again right before the world renders** (after mouse look),
  force first person and the player as camera entity, and keep the game unfocused (it never
  grabs the mouse, so mouse moves can't turn the camera and nobody's cursor gets captured).
- **Close any screen** that opens: the window can take focus while someone types elsewhere.
- **Other Swoop modules off before the world loads:** some reload the renderer when toggled.
- **No clouds** (they drift), **HUD hidden** for the shots, tutorial toast suppressed.
- **Freeze the jar under test**; another build replaced it mid-check once and a run crashed.
- **Superflat world for the town scene.** 1.8.9 decorates normal terrain (trees, snow, lakes)
  in whatever order chunks happen to generate, so the horizon of a freshly generated world
  differed from run to run (0.1–1.3 % "diffs" on distant trees, blamed on whichever module was
  under test). Copying one saved world into every run was tried and dropped: the integrated
  server didn't reliably write the built chunks before quitting, and the copy showed an
  unfinished town next to an animated river.
- **Finish every chunk's light checks before measuring or shooting.** 1.8.9 rechecks each
  chunk's light in the background after it arrives, 8 of 4096 checks per tick (`World` ticks
  `Chunk.method_3923`), so for ~25 s smooth-lighting shades keep changing and sections get
  rebuilt; shots taken at different moments differed by up to 3 % around glass and leaves (the
  SPLIT189/FORGE189 failures). The bench now runs the checks to the end for every chunk within 13
  chunks of the camera, each tick of the settle and shot phases.
- **Random ticks off** (`randomTickSpeed 0`): grass spreading or ice melting would change the
  scene between runs.
- **Every angle is shot twice, 20 ticks apart, and kept only if both frames match** (no channel
  moves by more than 2); an angle that's still changing is held and re-shot, up to 8 times, and a
  run whose scene never settled fails instead of producing a misleading diff. Unstable pairs are
  kept as `bench-<label>-<yaw>-try<n>-a/b.png` for diagnosis.
- **Not a renderer bug:** with the above, `perf.renderer` alone and `perf.chunks` alone each come
  out identical run after run (0.000 % for chunks, entity culling and memory; ≤ 0.012 % for the
  renderer, single pixels on distant leaf edges), with every angle stable on the first try.
- LWJGL 2 sometimes crashes in AppKit while the window closes on macOS (`hs_err` in
  `objc_msgSend` on the "AppKit Thread"). It happens after results are written and isn't related
  to Swoop.

## Noise

Other games and builds running on the same machine move results a lot: a run at load average
22 scored 57 FPS where a quiet run scored 75 with the same settings. The benchmark records the
load average in every result; compare runs taken under similar load, interleave configurations
(`off, on, off, on`), and use several runs.

## 1.13.2: no Swoop Performance (2026-12-21)

The rule: Swoop Performance ships on a version only where it beats the best existing
performance mod there, or where none exists. 1.13.2 has no Sodium, but it isn't empty:

| Mod | Loader | What it does |
|---|---|---|
| OptiFine 1.13.2 HD U G5, through Legacy OptiFabric 2.3.6 | Legacy Fabric | Renderer, culling, settings |
| Tritium 0.1.0 | Legacy Fabric and Forge | Rendering and tick tweaks (mixins) |
| FPS Plus (Ver-D) | Legacy Fabric | Faster sin/cos tables |
| OptaMod 1.0 | Forge | Entity render distance, singleplayer tick culling |

Searched on Modrinth (category "optimization", game version 1.13.2), the projects' GitHub pages
and optifine.net. CurseForge's search needs an API key, so it wasn't searched.

Swoop Performance itself doesn't exist for 1.13.2: its modules and renderer hook 1.8's chunk
renderer, which 1.13 replaced. To decide whether porting it is worth it, the existing mods were
measured next to Swoop and Swoop Core (`SWOOP_MODERN_SHOTS=fps`, `dev/FpsShots` in mods/modern:
a default-terrain world with seed `swoop` on a local server, spectator at (0, 100, 0) looking
north-west and down, render distance 8, no frame cap, vsync off, 15 s to load chunks, then the
frame rate sampled every second for 30 s; arm64 Mac, Java 8, two runs each):

| Loader | Mods | Average FPS (runs) | Lowest sample |
|---|---|---|---|
| Legacy Fabric 1.13.2 | Swoop + Core | 361, 352 | 273, 303 |
| Legacy Fabric 1.13.2 | + Tritium | 397, 354 | 324, 272 |
| Legacy Fabric 1.13.2 | + OptiFine G5 (Legacy OptiFabric) | 328, 374 | 213, 301 |
| Forge 1.13.2 (25.0.223) | Swoop + Core + Mixin loader | 280, 316 | 228, 248 |
| Forge 1.13.2 (25.0.223) | + Tritium | 279, 284 | 220, 211 |

None of them moves the frame rate beyond run-to-run noise in this scene. So:

- **Swoop Performance isn't built for 1.13.2.** Something already exists on both loaders, and
  nothing measured gives a port of the 1.8 renderer a target to beat. If a heavier scene shows a
  win for OptiFine or Tritium, that's the number a port would have to beat first.
- **The Swoop pack for 1.13.2 adds no performance mods** (`roles.json`, revision 3): none made a
  measurable difference.
- Found on the way: OptiFine G5 (Legacy OptiFabric) and Tritium run next to Swoop on 1.13.2, and
  Tritium's Forge build loads through Swoop's Mixin loader (Forge 1.13.2 has no Mixin of its own;
  docs/modern-status.md, "Mixin on Forge 1.13.2 to 1.14.4").

## 1.14 and 1.15

Swoop Core has the modules on 1.14 to 1.14.4 and 1.15 to 1.15.2 on Fabric and Quilt, and on
1.14.2 to 1.14.4 and 1.15.2 on Forge. They're built in `mods/modern` from `src/perf`
(docs/mod-modern.md), as ordinary Swoop modules under Mods → Performance, and stand aside when
OptiFine (or OptiFabric) is installed.

### Other mods for these versions

The rule: ship Swoop Performance only where no existing mod does the same job, or where it wins
against the best one. Searched Modrinth (optimisation category, every 1.14.x and 1.15.x version,
Fabric and Forge) and the GitHub releases of the usual projects, 2026-12-21:

| Mod | 1.14 / 1.15 | Same job? |
|---|---|---|
| Sodium, Lithium, FerriteCore, Starlight, ImmediatelyFast, ModernFix, More Culling | None (Sodium from 1.16.3) | — |
| Entity Culling (tr7zw) | None (1.8.9, 1.12.2, then 1.16.5+) | Would be; doesn't exist here |
| Rubidium, Embeddium (Forge) | None (from 1.16.5) | — |
| Phosphor | 1.15.2 Fabric (GitHub only) | No: lighting engine, not drawing |
| FastChest | 1.15.x Fabric | Partly: chests as static block models (loses the lid animation, changes what you see) |
| LazyDFU, Dynamic FPS | Both, Fabric | No: startup and background frame rate (already in the Swoop pack) |
| FPS Boost (Forge) | 1.14.4, 1.15.2 | No: gameplay switches (no rain, clear-lag, fewer entities) |
| OptiFine (OptiFabric on Fabric) | Yes | Yes, but closed and replaces the renderer: Swoop Performance stands aside when it's there |

CurseForge needs an API key to search, so it wasn't searched mechanically; none of the
well-known CurseForge performance mods (BetterFPS, FoamFix, VanillaFix) has a 1.14 or 1.15 build.
So nothing does entity culling or the chunk bookkeeping below on these versions, and FastChest is
the one mod that overlaps; it's in the benchmark as config PF.

### Modules

| Module | 1.14 / 1.15 | Default |
|---|---|---|
| `perf.entityculling` | Same method as 1.8.9 (rays from the camera through a snapshot of the block grid on a background thread). Hooks: `EntityRenderDispatcher.shouldRender`, `BlockEntityRenderDispatcher.render`. Never culled, besides 1.8.9's list: glowing entities (their outline shows through walls). Banners and beds use a box that covers what they draw outside their block; beacon beams, end gateways, structure block outlines and moving pistons are never culled. The thread only traces when the tick or the camera position changed (where it looks doesn't matter for what walls hide). | on |
| `perf.chunks` | The visibility search (`LevelRenderer.setupRender`) reruns every frame the camera turns. Two things in it are kept for the rest of the tick: the camera section's open faces (`getVisibleDirections`: 4,096 block reads and a flood fill, as on 1.8.9), and each section's "are my four neighbouring chunk columns loaded" check (`hasAllNeighbors`: four chunk lookups each time the search reaches the section from a side). | on |

Not ported:

- **`perf.memory`.** Its two 1.8.9 fixes don't apply: 1.14 and 1.15 already keep one copy of
  `Direction.values()` (`LevelRenderer.DIRECTIONS`, `VisGraph.DIRECTIONS`), and their font code
  doesn't lowercase whole strings.
- **`perf.renderer`.** On 1.8.9 drawing terrain display lists was 63 % of the client thread's
  native time. On 1.15.2 terrain is drawn from vertex buffers, and the profile below puts
  `LevelRenderer.renderChunkLayer` (every terrain draw call, solid, cutout and translucent) at
  5 % of the client thread in the town and 11 % over open terrain, against 32 % and 57 % for the
  visibility search. A region renderer could win at most that 5–11 %, for a large port (new
  upload and draw hooks, a 32-byte vertex format with normals, and Forge's patches on top); the
  same CPU went to `perf.chunks` instead. Not built.

### Where the frame time goes (1.15.2, vanilla)

Java Flight Recorder (`settings=profile`) on a vanilla run of the benchmark
(`BENCH_JVM_ARGS="-XX:StartFlightRecording=settings=profile,filename=v.jfr"`), client thread
(`main` on macOS), samples in each measured phase. Names are Mojang's.

| Share (inclusive) | Town | Terrain |
|---|---|---|
| `LevelRenderer.setupRender` (visibility search) | 32 % | 57 % |
| … of which `RenderChunk.hasAllNeighbors` → `Level.getChunk` | 23 % | 34 % |
| … of which `getVisibleDirections` (camera section flood fill) | — | 12 % |
| Entities (`LevelRenderer.renderEntity`, mostly villager models) | 30 % | — |
| Block entities (`BlockEntityRenderDispatcher.render`, chests) | 10 % | — |
| `LevelRenderer.renderChunkLayer` (terrain draws) | 5 % | 11 % |
| `glfwSwapBuffers` | 7 % | 15 % |

### Benchmark

`scripts/perf-check-modern.sh` (Fabric, 1.15.2 by default, `--game 1.14.4`): the 26.4 benchmark's
scene and phases (docs/bench-modern.md: town at y 200 in a fixed-seed world, 30 s turning over the
town, 20 s over generated terrain, 20 s with F3 and chat), by a benchmark jar built from
`src/benchLegacy` (dev builds of the 1.14.4 and 1.15.2 Fabric nodes; no Swoop classes, so it
measures every configuration the same way). Render distance 12, fancy graphics, no clouds, vsync
off, unlimited FPS, 854×480. Swoop's launch (Zulu 8, `-Xmx3072M`, Mojang's G1 flags) for all.

| Config | Mods |
|---|---|
| V | Vanilla: Fabric Loader 0.20.1, nothing else |
| MP | V + Swoop Performance |
| MP-entityculling, MP-chunks | V + Swoop Performance with one module on |
| P | The Swoop pack as the launcher installs it (Swoop, Swoop Core, LazyDFU, Dynamic FPS), without Swoop Performance |
| PM | P + Swoop Performance: what ships |
| PF | P + FastChest 1.2 |

The pixel check (`SWOOP_BENCH_MODE=shots`) builds the same town in a superflat world (normal
terrain decorates in whatever order chunks generate), shoots 8 angles twice 20 ticks apart (kept
once both frames match), and compares V with MP for each module alone and all on; more than
0.05 % of pixels differing fails it (`scripts/perf/compare.py`, as on 1.8.9).

#### 1.15.2 (2026-12-21, load 11–22)

Pixel check: every module alone and all on, 8 angles, **0.000 %** of pixels differ from vanilla.

3 rounds, configs alternating and the order rotating; medians, change against V. Other agents
were building and running games, so FPS moves with load; client-thread CPU per frame and
allocation are the steadier numbers.

| View | Config | FPS | 1 % low | p99 ms | CPU ms/f | KB/frame |
|---|---|---|---|---|---|---|
| Town | V | 110.6 | 40.3 | 19.25 | 8.01 | 1,650 |
| | **MP** | **272.4 (+146 %)** | **68.0 (+69 %)** | **9.59 (−50 %)** | **3.00 (−63 %)** | **290 (−82 %)** |
| | P | 107.5 (−3 %) | 39.9 | 18.42 | 8.29 | 1,737 |
| | **PM** | **221.4 (+100 %)** | **63.6 (+58 %)** | **11.24** | **3.75 (−53 %)** | **375** |
| | PF | 110.7 (0 %) | 47.2 | 17.49 | 7.89 (−1 %) | 1,464 |
| Terrain | V | 205.6 | 60.3 | 14.56 | 3.62 | 228 |
| | **MP** | **277.1 (+35 %)** | **87.2 (+45 %)** | **8.51** | **2.91 (−20 %)** | 228 |
| | P | 178.5 (−13 %) | 55.4 | 15.20 | 4.11 | 317 |
| | **PM** | **238.6 (+16 %)** | **74.3 (+23 %)** | **9.31** | **3.38 (−6 %)** | 307 |
| | PF | 217.5 (+6 %) | 63.3 | 9.44 | 3.91 | 315 |
| F3 + chat | V | 95.0 | 38.7 | 19.91 | 9.13 | 1,854 |
| | **MP** | **201.6 (+112 %)** | **53.6** | **10.91** | **4.21 (−54 %)** | **481** |
| | P | 95.5 | 33.8 | 21.18 | 8.91 | 1,872 |
| | **PM** | **191.3 (+101 %)** | **48.9** | **11.28** | **4.41 (−52 %)** | **477** |
| | PF | 107.7 (+13 %) | 41.5 | 17.73 | 8.59 | 1,593 |

What ships against what players have today (PM against P): town ×2.06 FPS (107.5 → 221.4),
terrain +34 % (178.5 → 238.6), F3 + chat ×2.0, client CPU per frame −55 % in the town. FastChest
(PF against P) moved the town 3 % and allocation 16 %: in this scene the chests cost less than the
villagers behind walls and the visibility search, which it doesn't touch. Startup and chunk loading
weren't changed by any config beyond the run-to-run spread (startup 10.9–13.7 s, chunks 5.7–16 s).

Each module on its own (`--configs V,MP-entityculling,MP-chunks --runs 2`, load 13–24), medians,
change against V:

| View | Module | FPS | 1 % low | p99 ms | CPU ms/f | KB/frame |
|---|---|---|---|---|---|---|
| Town | V | 104.8 | 40.2 | 20.74 | 8.06 | 1,666 |
| | `perf.entityculling` | 249.3 (+138 %) | 74.0 (+84 %) | 9.10 | 3.32 (−59 %) | 289 (−83 %) |
| | `perf.chunks` | 119.5 (+14 %) | 57.0 (+41 %) | 14.26 | 7.37 (−9 %) | 1,654 |
| Terrain | V | 207.3 | 59.2 | 14.14 | 3.51 | 230 |
| | `perf.entityculling` | 281.7 (+36 %) | 106.7 (+80 %) | 7.25 | 2.98 (−15 %) | 226 |
| | `perf.chunks` | 309.9 (+49 %) | 100.2 (+69 %) | 7.71 | 2.66 (−24 %) | 219 |

Both stay. Entity culling also helps the terrain view: the camera there is under the floating
town, whose 446 mobs and 446 chests are within 128 blocks and hidden by its floor. The first
build of the culling thread traced every 4 ms whether or not anything had changed; in the one run
taken with it, the terrain view used 55 % more whole-process CPU per frame than vanilla, hence the "only when the tick or
the camera position changed" rule.

#### 1.14.4 (2026-12-21, load 15–23)

Pixel check: every module alone and all on, 8 angles, **0.000 %**.

2 rounds, medians, change against V:

| View | Config | FPS | 1 % low | p99 ms | CPU ms/f | KB/frame |
|---|---|---|---|---|---|---|
| Town | V | 55.7 | 33.2 | 27.15 | 16.86 | 219 |
| | **MP** | **361.9 (×6.5)** | **108.7 (×3.3)** | **7.15** | **2.13 (−87 %)** | **81** |
| | P | 50.5 | 28.6 | 30.58 | 18.01 | 298 |
| | **PM** | **252.6 (×4.5)** | **56.5 (+70 %)** | **12.62** | **2.86 (−83 %)** | **153** |
| Terrain | V | 326.2 | 100.4 | 8.66 | 2.39 | 65 |
| | MP | 386.9 (+19 %) | 80.8 (−20 %) | 7.63 | 1.87 (−22 %) | 59 |
| | P | 240.4 | 62.2 | 11.78 | 3.11 | 136 |
| | PM | 276.5 (+15 % vs P) | 66.2 (+6 % vs P) | 10.72 | 2.60 (−16 % vs P) | 130 |
| F3 + chat | V | 52.8 | 27.6 | 26.27 | 17.94 | 348 |
| | **MP** | **251.0 (×4.8)** | **62.5** | **9.19** | **3.05 (−83 %)** | **210** |
| | P | 50.1 | 26.1 | 31.00 | 18.30 | 349 |
| | **PM** | **231.8 (×4.6)** | **56.6** | **11.64** | **3.19 (−83 %)** | **202** |

1.14 draws every chest and mob part by part, each with its own GL matrix changes and draw calls
(1.15 batches them into shared buffers), so
hiding the ones behind walls is worth far more than on 1.15: PM against P is ×5 in the town.

Each module on its own. A first set (`--configs V,MP-entityculling,MP-chunks,MP --runs 2`, load
19–23) showed entity culling alone costing the terrain view 13 % FPS and 22 % more process CPU:
under the town, its culling thread traced all 446 mobs and 446 chests every tick although the game
wouldn't draw most of them at that distance anyway. The thread now skips anything past the game's
own draw distance for it (`Entity.shouldRenderAtSqrDistance`, `BlockEntity.getViewDistance`) and
just marks it visible. Again with that build (`--configs V,MP-entityculling,MP --runs 2`, load
11–17; the `perf.chunks` row is from the first set, whose code didn't change):

| View | Config | FPS | 1 % low | p99 ms | CPU ms/f | KB/frame |
|---|---|---|---|---|---|---|
| Town | V | 59.5 | 32.6 | 25.16 | 15.85 | 213 |
| | `perf.entityculling` | 289.9 (×4.9) | 79.8 (+145 %) | 7.06 | 2.79 (−82 %) | 87 |
| | `perf.chunks` (first set, V 53.9) | 53.3 (−1 %) | 29.2 (+5 %) | 29.01 | 17.08 (+1 %) | 215 |
| | both (MP) | 360.6 (×6.1) | 79.1 (+142 %) | 9.36 | 2.16 (−86 %) | 82 |
| Terrain | V | 343.7 | 94.1 | 6.88 | 2.27 | 64 |
| | `perf.entityculling` | 330.8 (−4 %) | 102.9 (+9 %) | 6.34 | 2.49 (+10 %) | 65 |
| | `perf.chunks` (first set, V 308.6) | 295.0 (−4 %) | 67.7 (−24 %) | 10.77 | 2.28 (−8 %) | 61 |
| | both (MP) | 430.1 (+25 %) | 108.5 (+15 %) | 6.46 | 1.80 (−21 %) | 59 |

On 1.14 the town's cost is nearly all entity drawing, so `perf.chunks` alone doesn't show there,
and over terrain each module alone is within the noise of this shared machine while both together
gain 25 %. Both stay on 1.14 too: `perf.chunks` cuts client CPU over terrain on both versions,
and on 1.15 it's +49 % FPS there on its own. The pixel check was run again with this build:
0.000 % for every module.

1.15.2's tables above are from the build before this change. The final build against vanilla on
1.15.2 (`--configs V,MP`, 4 runs each, load 12–24): pixel check 0.000 % for every module; town
113.1 → 287.1 FPS (+154 %), 1 % lows 48.3 → 74.0, client CPU 7.78 → 2.81 ms per frame (−64 %);
terrain 252.7 → 305.5 FPS (+21 %), CPU 3.23 → 2.75 ms (−15 %); F3 + chat 101.2 → 207.5 FPS.

### Checked in game (2026-12-21)

`SWOOP_PERF_SHOTS=1` (dev builds) is the same settings walk as on 1.8.9 (title screen, then the
settings the way the player opens them, `screenshots/perf-*.png`, on its own screen entity
culling off and on with the config file checked); `SWOOP_PERF_SHOTS=world` then opens a
superflat world with a villager and a chest in a closed stone box and a villager in the open,
and logs which are culled. Static checks: `scripts/modern-mixincheck.sh` on both Fabric nodes
(OK), `scripts/modern-refcheck.sh` (the Swoop Performance jars load on 1.14.1–1.14.4, 1.14 and
1.15.1 too; Swoop's own jars run there now as well, but Swoop Performance isn't offered on 1.14,
1.15 or 1.15.1 until it's walked there), release builds
(`checkReleaseJar`, `checkPerformanceSplit` and `checkSplit` on all three nodes).

| Setup | Result |
|---|---|
| Fabric 1.15.2, Swoop Performance alone | "Swoop Performance loaded (2 modules)"; its screen; culling off and on, the file follows |
| + Mod Menu 1.10.7 | Mod Menu lists it with a settings button; `ModMenu.getConfigScreen` opens its screen |
| Fabric 1.15.2, Swoop pack (launcher adds all three jars) | "its 2 modules are in Swoop's settings"; the walk lands on Swoop's settings, Mods → Performance; `swoop-performance.json` written, nothing in `swoop.json`. Swoop's `menus` walk (`scripts/modern-shots.sh`) passes with it |
| Quilt 1.15.2 (`-Dloader.addMods`) | Same as the pack; in the world the boxed villager and chest are culled, the open villager isn't |
| Fabric 1.14.4, alone and in the Swoop pack | Same, both; world: boxed villager and chest culled, open villager drawn |
| Forge 1.15.2 with Swoop (launcher copies the jars to `mods/`) | Forge's mod list shows Swoop Performance; its Config button opens Swoop's settings on Performance |
| Forge 1.15.2, Swoop Performance alone (by hand in `mods/`, Swoop off) | Config button opens its own screen; mixins applied; world: boxed villager and chest culled, open villager drawn |
| Forge 1.14.4, 1.14.3, 1.14.2 with Swoop (launcher copies Core, Swoop, the Mixin loader and Swoop Performance to `mods/`) | Forge's mod list (`GuiModList` on Forge 28) and its Config button open Swoop's settings on Performance; mixins applied; world: boxed villager and chest culled, open villager drawn, on all three |
| Forge 1.14.4, Swoop Performance and the Mixin loader alone (by hand, Swoop off) | Config button opens its own screen; culling off and on, the file follows; mixins applied; world as above. Without the loader jar: loads, but no mixins apply |

## Forge 1.17.1 and 1.20.3 to 26.4.1

Forge has no Sodium-family renderer on 1.17.1 or from 1.20.3 (Rubidium and Embeddium stop at
1.20.2, Sodium has no Forge builds). Swoop Performance is built for every Forge node there
(`perfNode` in `mods/modern/swoop.gradle.kts`, the same `src/perf` sources with version comments)
and ships on every one of them: **1.17.1 and 1.20.3 to 26.4.1**. On 1.20.4 to 1.21.10 tr7zw's
Entity Culling has Forge builds and lands on about the same client-thread time, but its thread costs
up to 47 % more process CPU; the same frame time for less CPU counts as Swoop Performance doing the
job better (decided 2026-12-22, [1.20.4 to 1.21.10](#1204-to-12110-swoop-performance-instead-of-entity-culling-2026-12-22)).

### Other mods for these versions

Searched 2026-12-22: Modrinth (optimisation category, Forge, each version), the projects' GitHub
releases, and the CurseForge files pages of the mods named below.

| Mod | Forge builds on these versions | Kind |
|---|---|---|
| Embeddium, Rubidium, Sodium | None (Embeddium to 1.20.2, Rubidium to 1.20.1) | Renderer |
| Entity Culling (tr7zw) | 1.17.1 (1.5.0, 2022), 1.20.4, 1.20.6, 1.21.1, 1.21.3, 1.21.4, 1.21.5, 1.21.6–1.21.8, 1.21.9–1.21.10 (1.12.3). Not 1.20.3 (its 1.20.4 jar asks for 1.20.4 exactly), not 1.21.11 or 26.x (NeoForge and Fabric only). Its 1.21.10 jar declares `[1.21.9,)` but crashes on Forge 1.21.11 at start (a mixin into `DebugScreenEntries` finds no target) | Frame rate: entity and block entity culling |
| ImmediatelyFast | 1.20.3/1.20.4 (1.5.6), 1.20.6 (1.3.0), 1.21.1 (1.6.15), 1.21.3 (1.7.2), 1.21.4 (1.8.8). None from 1.21.5 | Frame rate: batches immediate-mode drawing (HUD, text, signs) |
| BadOptimizations | 1.19.1 to 1.20.4 | Frame rate (small): lightmap and sky colour caching, skips idle debug renderers |
| ModernFix | None (Forge to 1.20.2; NeoForge after) | Load time and memory |
| FerriteCore | 1.17.1 (3.1.0 beta, CurseForge only); none from 1.20.2 (NeoForge after) | Memory |
| Memory Leak Fix | 1.17 to 1.20.4 (its 1.17+ jar crashes Forge 1.17.1 at start: a mixin into `Biome` finds no target) | Memory |
| More Culling | No Forge builds | Frame rate: block culling |
| Starlight (Forge) | 1.17.1 | Lighting engine (not measured: no client frame-time target here) |
| FastChest Revived | Every version | Draws chests as plain blocks, which changes what you see (lid animation gone): not compared |
| Smooth Boot, lazyyyyy | Some | Load time |
| Immersive Optimization, Potatoptimize | Some (1.20.1, 1.21.1, 1.21.11; 1.21.11, 26.1–26.3) | Entity ticking, server-side patches; Potatoptimize says it doesn't keep vanilla parity |
| ThreatenGL, GLA, GPUBooster | Many | OpenGL context and maths tweaks, not a culling or bookkeeping job |

### Where the frame time goes

Java Flight Recorder on vanilla Forge (config V) during the benchmark's town phase
(`SWOOP_BENCH_JFR=<dir> scripts/perf-check-forge.sh`, one recording per measured phase;
`scripts/perf/jfr_hot.py <file> [--names <srg map>]` prints inclusive and self shares; Forge 1.17.1
and 1.20.4 run with SRG method names, mapped back to Mojang's for this table). Client thread
("Render thread"), share of samples:

| Version | Biggest costs (inclusive) |
|---|---|
| 1.17.1 | The visibility search (`LevelRenderer.setupRender`) 42 %, of which finding each section's neighbour by position (`getRelativeFrom` → `ViewArea.getRenderChunkAt`) 10 %; block entities 19 %; entities 16 %. 1.17 still runs that search on the client thread every frame the camera turns. With entity culling on, the search is 56 % of what's left |
| 1.20.4 | Entities 61 % and block entities 15 % (building their models on the CPU: `ModelPart.compile` 63 %); terrain draws 3 % |
| 1.21.1 | Block entities 23 %, entities 14 % (`ModelPart.compile` 24 %); walking the visible sections for ones to rebuild (`compileSections`) 12 %; sky and fog colour (216 biome lookups each per frame) 12 % |
| 1.21.11 | Entity and block entity models 75 % (`ModelPart.compile` 56 %) |
| 26.4.1 | Model building 47 % (`ModelFeatureRenderer.prepareModel`), extracting render state 21 % |

In a town the largest single cost on every era is drawing mobs and chests nobody can see, which
entity culling removes. From 1.18 the visibility search runs off the client thread, so perf.chunks
(1.14 to 1.17) has nothing to do there. Also tried or looked at:

- **The light check in `compileSections` (1.20.2 to 1.21.1).** A first profile (taken while four
  corner chunk columns never arrived) put the light engine's lookup for sections waiting to rebuild
  at 9–19 %. A per-tick cache of that answer was built and measured: no gain beyond the spread
  (1.20.4: −2 % client CPU, 1.21.1: +3 %), and with the full scene the lookup is under 2 %. Dropped.
- **Sky and fog colour sampling (to 1.21.10).** 5–12 % of the client thread on 1.20.4 and 1.21.1.
  BadOptimizations caches the sky colour on Forge up to 1.20.4; not built here (a follow-up if a
  module is wanted there).

### Modules

| Module | Forge versions | What it does | Default |
|---|---|---|---|
| `perf.entityculling` | 1.17.1, 1.20.3 to 26.4.1 | As on 1.14 and 1.15 (rays from the camera on a background thread through a snapshot of the block grid). Hooks: `EntityRenderDispatcher.shouldRender` (26.3 adds the partial tick), `BlockEntityRenderDispatcher.render` up to 1.21.9 and `tryExtractRenderState` from 1.21.10 (returning no state skips the block entity). Block entities are collected from the chunks within the rays' reach (1.17 keeps them per chunk), a quarter of the rows each tick (all of them when the camera enters another chunk). Never culled, besides 1.15's list: test instance outlines (1.21.5+). Stands aside when tr7zw's Entity Culling is installed | on |
| `perf.chunks` | 1.17.1 only | 1.15's per-tick neighbour-columns check (`hasAllNeighbors`), and each section remembers its six neighbours for the visibility search until the view area moves a section (vanilla finds them by position, a division and two modulos each, every frame the camera turns). The distance and height checks still run each time | on |

Next to OptiFine it applies none of its mixins; next to Entity Culling its
culling stands aside ("Provided by Entity Culling").

### Benchmark

`scripts/perf-check-forge.sh --game <v>`: the 1.14/1.15 town (houses with chests, villagers and
armour stands behind walls, villagers and chests in the streets, glass, ice and leaves on the
roofs), built through the console of a vanilla dedicated server of the same version (offline,
port 25650, seed 8198910; a superflat copy on 25651 for the pixel check), which the game joins from
the launcher (`swoop-cli launch --server`). The dev build of Swoop Performance (`ServerBench`)
pins the camera over the town, waits for the chunks and the town, and measures the same phases and
JSON as the other benchmarks: 30 s turning over the town, 20 s over generated terrain, 20 s with F3
and chat. Every config carries that dev jar; `SWOOP_PERF` turns its modules on or off, so V is
vanilla Forge with Swoop Performance's hooks loaded and every module off. Render distance 12,
854×480, Swoop's Java and flags for each version. Configs:

| Config | Mods |
|---|---|
| V | Vanilla Forge, Swoop Performance off |
| MP | V with Swoop Performance on (MP-&lt;module&gt;: one module) |
| C | V + Entity Culling (Modrinth's build for the version) |
| E | V + the existing mods for the version (below) |
| EMP | E + Swoop Performance on (its culling stands aside for Entity Culling) |

arm64 Mac, other agents' builds and games running (load 2.6 to 8), 2 rounds with the configs
alternating; medians. Client-thread CPU per frame decides; FPS as measured.

Each phase's results also say what the slow frames are: the mean time of frames that run a client
tick and of those that don't, the share of the slowest 1 % that ran one (`low1_tick_share`), and
Swoop Performance's own time in its tick hook (`mod_tick_us`, p99, worst).
`SWOOP_BENCH_FRAMES=<dir>` writes every frame (time, ticks run in it) to a CSV.
`BENCH_WRAP="taskpolicy -c background"` with `BENCH_JVM_ARGS=-XX:ActiveProcessorCount=2` holds the
game to this Mac's two efficiency cores (a CPU-bound run), and `BENCH_OPTIONS` adds options.txt
lines (`maxFps:200` for a frame cap).

Pixel check (8 angles, vanilla against each module alone and all on, superflat town): **0.000 %**
of pixels on every version measured (1.17.1 with `perf.chunks` too, 1.20.4, 1.21.1, 1.21.11,
26.4.1; again with the four-tick block entity scan on 1.20.4, 1.21.1, 1.21.8, 1.21.11, 26.4.1 and
1.17.1).

#### 1.17.1 (E: Entity Culling 1.5.0; Memory Leak Fix crashed at start, FerriteCore is CurseForge-only and a memory mod)

| View | Config | FPS | 1 % low | CPU ms/f | process ms/f | KB/frame |
|---|---|---|---|---|---|---|
| Town | V | 109.6 | 23.9 | 8.48 | 15.96 | 1,387 |
| | E (Entity Culling) | 111.8 (+2 %) | 27.5 | 8.27 (−3 %) | 15.67 | 1,375 |
| | **MP** | **198.2 (+81 %)** | **42.1 (+76 %)** | **4.53 (−47 %)** | **9.28** | **678** |
| | MP-entityculling | 192.1 (+75 %) | 58.0 | 4.66 (−45 %) | 9.47 | 366 |
| | MP-chunks | 116.8 (+7 %) | 35.9 | 7.74 (−9 %) | 14.92 | 1,624 |
| Terrain | V | 180.3 | 103.1 | 4.87 | 8.30 | 289 |
| | E | 187.8 (+4 %) | 110.2 | 4.72 (−3 %) | 7.98 | 258 |
| | MP | 212.9 (+18 %) | 106.8 | 4.24 (−13 %) | 7.29 | 511 |
| | MP-chunks | 208.1 (+15 %) | 109.7 | 4.33 (−11 %) | 7.37 | 512 |
| F3 + chat | V | 99.3 | 57.9 | 9.29 | 16.07 | 1,578 |
| | E | 100.3 (+1 %) | 56.9 | 9.20 (−1 %) | 16.10 | 1,567 |
| | **MP** | **159.9 (+61 %)** | **77.2** | **5.55 (−40 %)** | **10.69** | **895** |

Entity Culling 1.5.0 changes nothing measurable on Forge 1.17.1. Swoop Performance's culling halves
the client thread's work in the town, and perf.chunks takes another 9–11 % off in the town and over
terrain on its own. **Ships on 1.17.1 with both modules; the pack leaves Entity Culling out.**

#### 1.20.4 (E: Entity Culling 1.12.3, ImmediatelyFast 1.5.6, BadOptimizations 2.1.0)

| View | Config | FPS | 1 % low | CPU ms/f | process ms/f | KB/frame |
|---|---|---|---|---|---|---|
| Town | V | 113.1 | 32.3 | 8.20 | 14.95 | 1,167 |
| | C (Entity Culling) | 260.1 (+130 %) | 82.9 | 3.31 (−60 %) | 8.11 | 168 |
| | E | 289.1 (+156 %) | 81.0 | 3.01 (−63 %) | 7.28 | 142 |
| | EMP | 305.4 (+170 %) | 86.6 | 2.85 (−65 %) | 6.96 | 146 |
| | MP | 261.1 (+131 %) | 75.2 | 3.32 (−59 %) | 6.87 | 166 |
| Terrain | V | 226.2 | 99.3 | 3.84 | 6.69 | 128 |
| | C | 231.5 | 103.4 | 3.73 | 8.80 (+32 %) | 76 |
| | MP | 236.4 | 101.0 | 3.68 | 6.67 (−0 %) | 115 |
| F3 + chat | V | 79.8 | 47.8 | 9.66 | 18.54 | 1,535 |
| | C | 121.1 (+52 %) | 75.5 | 5.11 (−47 %) | 14.23 | 523 |
| | E | 124.3 (+56 %) | 74.1 | 4.94 (−49 %) | 13.75 | 566 |
| | MP | 126.3 (+58 %) | 77.8 | 4.85 (−50 %) | 11.25 | 528 |

Swoop Performance's culling and Entity Culling land on the same client-thread time (3.32 against
3.31 ms in the town). EMP is E with Swoop Performance standing aside (only its culling exists
here), so E against EMP is the run-to-run spread (about 5 %). Entity Culling's own thread costs more
process CPU (+32 % over vanilla on the terrain view, where Swoop Performance's thread idles).
ImmediatelyFast and BadOptimizations together take 9 % more off the town (E against C).

#### 1.21.1 (E: Entity Culling 1.12.3, ImmediatelyFast 1.6.15)

| View | Config | FPS | 1 % low | CPU ms/f | process ms/f | KB/frame |
|---|---|---|---|---|---|---|
| Town | V | 159.6 | 53.7 | 5.54 | 7.97 | 1,104 |
| | C (Entity Culling) | 270.4 (+69 %) | 79.7 | 3.20 (−42 %) | 5.90 | 177 |
| | E | 268.6 (+68 %) | 79.1 | 3.23 (−42 %) | 5.97 | 177 |
| | MP | 292.6 (+83 %) | 85.2 | 2.94 (−47 %) | 4.28 | 159 |
| Terrain | V | 255.9 | 105.5 | 3.39 | 3.98 | 134 |
| | C | 257.4 | 108.9 | 3.39 | 5.85 (+47 %) | 84 |
| | MP | 265.8 | 108.6 | 3.29 | 4.05 (+2 %) | 107 |
| F3 + chat | V | 114.6 | 67.8 | 6.33 | 8.43 | 1,370 |
| | C | 143.7 (+25 %) | 88.1 | 3.88 (−39 %) | 8.10 | 429 |
| | E | 148.6 (+30 %) | 88.8 | 3.68 (−42 %) | 7.80 | 344 |
| | MP | 160.9 (+41 %) | 92.2 | 3.59 (−43 %) | 5.61 | 413 |

Here Swoop Performance's culling is 8 % lighter on the client thread in the town and a quarter
lighter on process CPU, which is about the run-to-run spread on the client thread (E against EMP on
1.20.4). On this first pass the pack kept Entity Culling on 1.20.4 to 1.21.10; the second pass
below changed that.

#### 1.20.4 to 1.21.10: Swoop Performance instead of Entity Culling (2026-12-22)

The two do the culling job about as well on the client thread, and Entity Culling's thread keeps
tracing while nothing moves (+32 % to +47 % process CPU over vanilla on the terrain view, where
Swoop Performance's thread idles). The same frame time for less CPU (battery, heat, room for other
apps) counts as Swoop Performance doing the job better, so **it ships on 1.20.4 to 1.21.10 too**
(every Forge node: 1.20.4 for 1.20.3 and 1.20.4, 1.20.6, 1.21.1 for 1.21 and 1.21.1, 1.21.3, 1.21.4,
1.21.5, 1.21.8 for 1.21.6 to 1.21.8, 1.21.10 for 1.21.9 and 1.21.10). The Swoop pack (roles.json
revision 7) drops Entity Culling there and keeps ImmediatelyFast where it has a build (to 1.21.4),
which batches immediate-mode drawing, a different job. A player who adds Entity Culling still gets
its culling: Swoop Performance's stands aside ("Provided by Entity Culling").

Measured again with the four-tick block entity scan (26.4.1 below), vanilla (V), Entity Culling
1.12.3 alone (C) and Swoop Performance (MP), 2 rounds, medians, load 3.3 to 6.6:

| Version | View | Config | FPS | 1 % low | CPU ms/f | process ms/f | KB/frame |
|---|---|---|---|---|---|---|---|
| 1.20.4 | Town | V | 138.3 | 92.8 | 6.31 | 10.92 | 1,100 |
| | | C | 268.3 (+94 %) | 135.9 | 3.21 (−49 %) | 6.87 | 172 |
| | | **MP** | **299.1 (+116 %)** | 133.3 | **2.91 (−54 %)** | **5.32** | **163** |
| | Terrain | V | 238.4 | 106.0 | 3.64 | 6.11 | 123 |
| | | C | 240.4 | 111.7 | 3.57 | 8.17 (+34 %) | 84 |
| | | MP | 248.1 | 106.9 | 3.51 | 6.17 (+1 %) | 118 |
| | F3 + chat | V | 95.9 | 67.9 | 7.87 | 14.00 | 1,469 |
| | | C | 128.9 | 89.9 | 5.00 | 12.85 | 526 |
| | | **MP** | **135.4** | **91.5** | **4.72** | **9.93** | 524 |
| 1.21.1 | Town | V | 155.9 | 97.3 | 5.58 | 6.77 | 1,078 |
| | | C | 282.9 (+81 %) | 140.8 | 3.04 (−46 %) | 4.99 | 170 |
| | | **MP** | **313.1 (+101 %)** | 135.1 | **2.73 (−51 %)** | **3.52** | **153** |
| | Terrain | V | 261.0 | 113.8 | 3.31 | 3.85 | 132 |
| | | C | 260.9 | 114.8 | 3.31 | 5.67 (+47 %) | 83 |
| | | MP | 268.9 | 112.8 | 3.19 | 3.95 (+3 %) | 106 |
| | F3 + chat | V | 117.4 | 75.9 | 6.27 | 7.98 | 1,343 |
| | | C | 156.7 | 94.2 | 3.80 | 7.63 | 427 |
| | | **MP** | **184.8** | **99.3** | **3.45** | **5.13** | **403** |
| 1.21.8 | Town | V | 64.9 | 48.3 | 14.23 | 18.13 | 764 |
| | | C | 304.6 (+369 %) | 140.7 | 2.83 (−80 %) | 4.88 | 305 |
| | | **MP** | **364.2 (+461 %)** | **144.3** | **2.34 (−84 %)** | **3.18** | **231** |
| | Terrain | V | 281.2 | 80.7 | 3.04 | 3.86 | 309 |
| | | C | 288.4 | 116.2 | 2.98 | 5.24 (+36 %) | 292 |
| | | MP | 296.5 | 117.5 | 2.86 | 3.70 (−4 %) | 305 |
| | F3 + chat | V | 58.0 | 39.5 | 15.91 | 21.26 | 1,268 |
| | | C | 183.2 | 104.3 | 4.11 | 8.01 | 842 |
| | | **MP** | **199.9** | **107.2** | **3.60** | **5.69** | **750** |

Swoop Performance is 9 to 17 % lighter on the client thread than Entity Culling in the town and
uses 23 to 35 % less process CPU there; over terrain Entity Culling adds a third to a half to
vanilla's process CPU and Swoop Performance nothing. The town's 1 % lows are within Swoop
Performance's run-to-run spread of Entity Culling's (1.20.4: 154 and 113 against 136 and 136;
1.21.1: 147 and 123 against 139 and 142; 1.21.8 higher). On these OpenGL versions the slowest 1 %
are frames that run a client tick (76 to 100 % of them), and those frames take the same time with
either mod (1.20.4: 5.8 to 6.2 ms against 6.3 ms); Swoop Performance's tick hook is 55 to 61 µs of
that. 1.21.6 to 1.21.8 vanilla is slow in the town (14 ms of client thread per frame, against 5.6 on
1.21.1), and both culling mods take most of it away. The pixel check passes on all three (0.000 %).

The first pass of these runs (kept in the results as `b1-*`) had no villagers on 1.17.1 to 1.21.1:
the benchmark server's `spawn-npcs=false` removes summoned villagers on servers before 1.21.11, so
only chests and armour stands were behind the walls. It led to the same decisions; the tables above
are the second pass, with the full town.

#### 1.21.11 (no existing mod: Entity Culling's 1.21.10 jar crashes on Forge 1.21.11)

| View | Config | FPS | 1 % low | p99 ms | CPU ms/f | process ms/f | KB/frame |
|---|---|---|---|---|---|---|---|
| Town | V | 241.4 | 131.1 | 6.96 | 3.74 | 4.62 | 530 |
| | **MP** | **415.2 (+72 %)** | **190.7 (+45 %)** | **4.89** | **2.09 (−44 %)** | **2.80** | **171** |
| Terrain | V | 319.0 | 141.8 | 6.20 | 2.77 | 3.33 | 232 |
| | MP | 329.8 (+3 %) | 145.3 | 5.99 | 2.68 (−3 %) | 3.44 | 230 |
| F3 + chat | V | 199.9 | 108.9 | 8.22 | 4.55 | 5.95 | 892 |
| | **MP** | **304.6 (+52 %)** | **137.7** | **6.19** | **2.90 (−36 %)** | **4.11** | **528** |

**Ships on 1.21.11.**

#### 26.4.1 (no existing mod)

The first run (below, "first pass") had Swoop Performance's 1 % lows lower than vanilla's in the
town (137 against 161) while every config sat at the same ~360 FPS. Looked into on 2026-12-22 with
the frame log (`SWOOP_BENCH_FRAMES`: every frame's time and whether a client tick ran in it), Java
Flight Recorder and `-Xlog:gc`.

**What the slow frames are.** 26.4 draws through Vulkan here (MoltenVK). Uncapped, the slowest 1 %
of frames take 8.2 to 9.5 ms in both configs, one refresh of this Mac's 120 Hz display: the client
thread is blocked in `vkQueueSubmit2KHR` until the GPU and the display give back a swapchain image
(387 of 417 of its native samples in a recording of Swoop Performance's town phase, the same call
in vanilla's). Almost none of them run a client tick (0 to 10 of the 77 to 120 slowest per phase),
so neither Swoop Performance's tick work nor its culling thread is in them. GC isn't either: with
Swoop Performance the young collections are a quarter as many, and the two longer pauses seen in
one 30 s phase (a 16.8 ms G1 Remark and a 12.4 ms mixed collection, parts of the old-generation
cycle both configs run every few seconds) are 2 frames out of 8,483. With its client thread doing a
third of vanilla's work, Swoop Performance reaches that wait more often, and that is all the
difference: at the same frame rate the time a frame waits for the display is spread over fewer
frames in vanilla. While the window is on the display in sync (which this Mac does on and off, in
either config) every frame is 8.3 ms and every config shows 120 FPS.

**CPU-bound.** The same benchmark with the game held to the two efficiency cores
(`BENCH_WRAP="taskpolicy -c background"`, `BENCH_JVM_ARGS=-XX:ActiveProcessorCount=2`), 2 rounds,
medians:

| View | Config | FPS | 1 % low | p99 ms | CPU ms/f | process ms/f |
|---|---|---|---|---|---|---|
| Town | V | 40.1 | 8.7 | 113.6 | 13.66 | 25.93 |
| | **MP** | **107.4 (+168 %)** | **20.5 (+136 %)** | **40.9** | **5.22 (−62 %)** | **11.29** |
| Terrain | V | 110.6 | 15.8 | 40.0 | 5.47 | 9.95 |
| | MP | 121.5 (+10 %) | 23.6 (+50 %) | 33.3 | 5.03 (−8 %) | 9.34 |
| F3 + chat | V | 34.8 | 6.5 | 126.2 | 16.51 | 25.95 |
| | **MP** | **79.3 (+128 %)** | **16.1 (+148 %)** | **45.1** | **8.06 (−51 %)** | **14.30** |

Here the slowest 1 % are the frames that run a client tick (all but a few of them, in both
configs), and Swoop Performance's lows are two to two and a half times vanilla's. (A second round
was thrown away: something else took the efficiency cores halfway through, and both configs' own
CPU time per frame doubled on the same work.)

**Fixed: the block entity scan.** Since the tick frames decide the lows once the CPU is the limit,
the module's own tick work counts directly. Half of it was collecting the block entities within the
rays' reach: all 19 × 19 chunks around the camera, every tick. It now rescans a quarter of the rows
per tick and keeps the rest (all of them when the camera enters another chunk or the world changes;
a block entity placed meanwhile is drawn until it's traced, up to 4 ticks later). Measured in game
(the benchmark now times the module's tick hook), A = every row every tick, B = the change, 2 rounds
each, town: **160 → 73 µs per tick** (p99 214 → 117 µs, worst 234–282 → 123–124 µs), about the
same in the other phases (one 1.7 ms tick in one F3 phase); frame rate and lows within the spread (A 102–112, B 102–115 FPS 1 % lows, all at
~390 FPS). The pixel check passes with it.

**After the fix**, uncapped (every run and phase at 380–400 FPS), 3 rounds, medians (range):

| View | Config | FPS | 1 % low | p99 ms | CPU ms/f | process ms/f | KB/frame |
|---|---|---|---|---|---|---|---|
| Town | V | 376.9 | 112.1 (97–118) | 7.67 | 1.78 | 2.69 | 419 |
| | **MP** | **398.3 (+6 %)** | 109.9 (109–113) | 8.59 | **0.61 (−66 %)** | **1.58 (−41 %)** | **104** |
| Terrain | V | 386.2 | 108.2 (105–113) | 8.43 | 0.81 | 1.45 | 179 |
| | MP | 388.0 | 105.7 (106–110) | 8.47 | 0.69 (−14 %) | 1.56 | 180 |
| F3 + chat | V | 354.4 | 117.5 (109–121) | 6.87 | 2.40 | 3.78 | 988 |
| | **MP** | **388.3 (+10 %)** | 107.7 (105–112) | 8.17 | **1.10 (−54 %)** | **2.38 (−37 %)** | **514** |

In the town and over terrain the 1 % lows are within the spread of vanilla's; with F3 and chat
open they are 8 % lower, and those frames are the display waits above (≥ 8.2 ms, 1 to 10 of the 77
slowest with a tick). That part can't be fixed in Swoop Performance short of giving the client
thread more to do.

The same check where Swoop Performance also ships, after the fix, 2 rounds, medians: on
**1.21.11** the 1 % lows are 182.4 against vanilla's 132.3 in the town (+38 %), 147.8 against 148.1
over terrain and 145.6 against 117.4 with F3 and chat; on **1.17.1** 106.7 against 77.2, 107.8
against 103.7 and 86.7 against 61.4. Both draw through OpenGL, where the slowest 1 % are mostly
frames that run a tick (95 to 100 % on 1.17.1, half to four fifths on 1.21.11), and Swoop
Performance's tick frames are the faster ones (1.17.1 town: 7.9 against 10.7 to 11.0 ms; 1.21.11:
4.4 to 4.9 against 5.8 to 6.1 ms). Its tick hook takes about 48 µs on 1.17.1 and 55 to 65 µs on
1.21.11. The pixel check passes on both (1.17.1 with `perf.chunks` too).

**Ships on 26.x**: more frames per second, a third of the client thread's work
and 40 % less process CPU when the GPU or display is the limit, and two to two and a half times the
1 % lows when the CPU is.

First pass (before the fix, the display limiting every config to ~360 FPS):

| View | Config | FPS | 1 % low | p99 ms | CPU ms/f | process ms/f | KB/frame |
|---|---|---|---|---|---|---|---|
| Town | V | 358.6 | 161.2 | 4.86 | 1.85 | 2.92 | 450 |
| | MP | 360.9 | 137.4 | 5.95 | 0.70 | 1.75 | 124 |
| Terrain | V | 361.5 | 165.0 | 5.85 | 0.83 | 1.53 | 182 |
| | MP | 362.3 | 163.2 | 5.89 | 0.73 | 1.69 | 181 |
| F3 + chat | V | 357.4 | 190.4 | 4.42 | 2.37 | 3.84 | 959 |
| | MP | 361.2 | 163.1 | 5.52 | 1.13 | 2.48 | 515 |

1.20.3 runs the 1.20.4 node's jar (Entity Culling has no 1.20.3 build). 26.1 to 26.3 run their own
nodes with the same module (the settings walk and the world check passed on each; not benchmarked
separately).

### Checked in game

`scripts/perf-check-forge.sh --game <v> --walk --with-core` on each shipped version (dev builds,
2026-12-22): the settings walk alone (Forge's mod list, then the Config button: Swoop
Performance's own screen; entity culling switched off and on, `config/swoop-performance.json`
follows) and in the Swoop pack (the Config button opens Swoop's settings, Core logs "its N
modules are in Swoop's settings"), then a world check against the benchmark's server from the
camera spot over the town.

| Version (node) | Alone | With Swoop | In the town |
|---|---|---|---|
| 1.17.1 | Its screen, both modules; culling off and on, file follows | Swoop's settings, 2 modules | Villagers in houses 198/198 culled, in the streets 45/50; chests in houses 396/396, in the streets 45/50 |
| 1.20.3 (1.20.4 node) | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.20.4 | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.20.6 | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.21.1 | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.21.3 | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.21.4 | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.21.5 | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.21.8 (1.21.6 to 1.21.8 node) | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.21.10 (1.21.9 and 1.21.10 node) | Its screen; culling off and on | Swoop's settings, 1 module | Same |
| 1.21.11 | Its screen; culling off and on | Swoop's settings | Same |
| 26.1.2 | Its screen; culling off and on | Swoop's settings | Same |
| 26.2 | Its screen; culling off and on | Swoop's settings | Same |
| 26.3 | Its screen; culling off and on | Swoop's settings | Same |
| 26.4.1 | Its screen; culling off and on | Swoop's settings | Same |

The five culled street villagers and chests are the ones houses hide from the camera's height; the
pixel check shows nothing on screen changes. Forge 26.x logs a warning for the `supported_formats`
key in the jar's `pack.mcmeta` (the same file Swoop Core and Swoop carry); it doesn't stop the
mod loading. Release builds of the shipped nodes pass `checkReleaseJar`, `checkSplit` and
`checkPerformanceSplit`. The 1.14/1.15 sources changed with this port (shared files with version
comments); 1.15.2 Fabric's pixel check still passes with them (`scripts/perf-check-modern.sh
--skip-bench`, every module 0.000 %). After merging Swoop Core's social hooks every shipped jar
was rebuilt from the merged sources (dev builds, like the rest of `compat/`), the 1.14.x and 1.15.2
ones included; with them the pixel check passed again on Fabric 1.15.2 and 1.14.4 (0.000 %), the
settings walk and world check passed in the Swoop pack and alone on both, and
`scripts/perf-check-forge.sh --game 1.21.11 --walk --with-core` passed as above.

The 1.20.4 to 1.21.10 rows were walked when Swoop Performance replaced Entity Culling there
(2026-12-22), with the four-tick block entity scan. The Swoop packs the launcher installed had
Swoop Performance, ImmediatelyFast on 1.20.4 to 1.21.4 (1.5.6, 1.3.0, 1.6.15, 1.7.2, 1.8.8) and no
Entity Culling; in the benchmark's C runs Swoop Performance logged "Entity Culling is installed:
Swoop Performance's entity culling stands aside" on 1.20.4, 1.21.1 and 1.21.8. The scan change is
in code 1.14 and 1.15 don't compile (`//? if >=1.17`), and release builds of every Swoop
Performance node, those included, pass `checkReleaseJar`, `checkSplit` and `checkPerformanceSplit`.

## Which versions have them

Swoop Performance ships only where no existing mod does its job, or where it measurably beats
the best one. From these versions on, other mods do the job, and the launcher's Swoop pack
installs them instead (`roles.json`):

| Loader | Who does the job | Swoop Performance |
|---|---|---|
| Fabric, Quilt | Sodium from 1.16.3 (with Lithium, FerriteCore, Entity Culling, More Culling and the rest of the 1.16+ set) | 1.7.10 to 1.12.2 (Legacy Fabric; not 1.13.2), 1.14 to 1.15.2. Not from 1.16 |
| NeoForge | Embeddium up to 1.20.6, Sodium from 1.21 | Never |
| Forge | Embeddium on 1.16.5, 1.18.2, 1.19.2, 1.20.1 and 1.20.2, Rubidium on 1.19, 1.19.1, 1.19.3 and 1.19.4 only; Angelica on 1.7.10 | 1.8, 1.8.9, 1.9.4 to 1.12.2 (with Forge's 1.10, 1.11, 1.12 and 1.12.1), 1.14.2–1.14.4, 1.15.2, 1.17.1, 1.20.3 to 1.21.11, 26.1 to 26.4.1 (with ImmediatelyFast where it has a build, to 1.21.4) |

Forge has no Sodium-family renderer on 1.17.1 or on 1.20.3 and later. Swoop Performance was
profiled and measured there ([Forge 1.17.1 and 1.20.3 to 26.4.1](#forge-1171-and-1203-to-2641)):
it ships on 1.17.1 (where Entity Culling's old build changed nothing), on 1.20.4 to 1.21.10 (the
same frame time as Entity Culling for less CPU), and on 1.20.3, 1.21.11 and 26.x (where Entity
Culling has no Forge build). Next to a player's own Entity Culling its culling stands aside.
1.16.1 Fabric (before Sodium's first 1.16.3 build) gets nothing.

On 1.7.10 to 1.12.2 the details are in [Against other mods](#against-other-mods) and
[1.7.10](#1710); 1.13.2 gets none ([1.13.2](#1132-no-swoop-performance-2026-12-21)).

Forge 1.14.2 to 1.14.4 (Forge 26, 27, 28) ship no Mixin. Swoop's Mixin loader
(`swoop-mixin-1.14.4-forge.jar`, docs/modern-status.md, "Mixin on Forge 1.13.2 to 1.14.4") starts
it and reads the `MixinConfigs` of every jar in `mods/`, Swoop Core's included. The launcher
keeps the loader whenever any of Swoop's parts loads. In another launcher, Swoop Core needs the
loader jar next to it. The download page lists the loader with the Forge 1.14.4 jars.
