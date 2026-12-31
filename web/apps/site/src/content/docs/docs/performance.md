---
title: Performance
description: What Swoop does for frame rates on 1.8.9 and on modern versions, how it's checked, and the measured results.
---

| | Without Swoop | With Swoop |
| --- | --- | --- |
| 1.8.9, busy town | 84 FPS | 551 to 573 FPS |
| 1.8.9, open terrain | 131 FPS | 361 to 376 FPS |
| 1.15.2, busy town | 108 FPS | 221 FPS |

On modern versions Swoop installs the Sodium family, so frame rates are level with other Sodium packs. It [starts sooner and uses less memory](#compared-with-fabulously-optimized-in-prism) than the one we compared it with.

These were measured on one Apple Silicon Mac (M1 Pro) with nothing else heavy running, in a small 854×480 window, in December 2026. Your numbers depend on your computer; the comparison is what matters.

## 1.8.9

On 1.8.9 (Legacy Fabric and Forge), Swoop has its own performance modules, all on by default. 1.7.10 on Legacy Fabric and 1.8 to 1.12.2 on both loaders have them too; the numbers below are from 1.8.9. They're part of Swoop Core, so they also run in [other launchers](/docs/other-launchers/), with or without the rest of Swoop. You can switch each one in the Right Shift menu under **Mods → Performance**. Servers can't turn them off.

| Module | What it does |
| --- | --- |
| Entity culling | Skips drawing mobs, chests and other block entities hidden behind solid blocks. A background thread checks each one's line of sight from the camera. Players, named mobs and what you ride are always drawn. |
| Faster chunk handling | Caches work vanilla repeats every frame while the camera turns, and looks each chunk up once per frame instead of once per section. |
| Less garbage | Removes garbage vanilla makes every frame, which means fewer pauses for garbage collection. |
| Faster terrain drawing | Draws terrain from large shared buffers, one draw call per region and layer instead of one per chunk section, and skips faces that point away from the camera. Water, stained glass and ice keep vanilla's drawing. Needs OpenGL 1.5. |

With OptiFine installed (Forge 1.8.9), all four stand aside and OptiFine does the job.

### How it's checked

- **Pixel check.** A fixed scene is drawn with every module off, each module on by itself, and all on, from eight angles. A build fails if any run differs from "all off" in more than 0.05% of pixels. With every module on, the largest difference is 0.011%: single pixels on distant leaf edges.
- **Renderer lifecycle check.** Changing render distance, F3+A, reloading resources and switching the renderer off and on, in a real game: no OpenGL errors and no buffers left behind.

### Results

A town scene built to look like a server lobby: 99 closed houses with chests, villagers and armour stands, plus villagers in the streets. Render distance 12, fancy graphics, 854×480 window. Three runs with the modules on, compared with a run with them off.

| Town scene | Vanilla (modules off) | Swoop (all four on) |
| --- | --- | --- |
| Average FPS | 84 | 551 to 573 |
| 1% lows | 56 FPS | 178 to 180 FPS |
| Slowest frames (99th percentile) | 15.0 ms | 5.0 ms |
| CPU time per frame (game thread) | 11.0 ms | 1.2 ms |
| Memory allocated per frame | 594 KB | 231 KB |

| Open terrain, few entities | Vanilla | Swoop |
| --- | --- | --- |
| Average FPS | 131 | 361 to 376 |
| 1% lows | 80 FPS | 140 to 147 FPS |

Next to the mods people use for frame rates on Forge 1.8.9, in the same town. These were taken while the Mac was busy with other work, so the frame rates are lower than above; CPU time is the steadier number.

| Forge 1.8.9 | Average FPS | CPU time per frame |
| --- | --- | --- |
| Swoop | 147 | 3.5 ms |
| PolyPatcher | 98 | 7.4 ms |
| Patcher with OptiFine | 97 | 5.4 ms |
| OptiFine | 68 | 12.6 ms |
| Vanilla | 45 | 15.5 ms |

In open terrain there's less for entity culling to skip, so most of the gain there is the renderer. On PCs where the processor is the limit rather than the graphics card, the CPU time saved shows up even more in FPS.

How the benchmark works, and every run, is in [docs/perf.md](https://github.com/xena-studios/swoop/blob/main/docs/perf.md) in the repository.

## Modern versions

From 1.16, the [Swoop modpack](/docs/instances/#the-swoop-modpack) installs the Sodium family on Fabric and Quilt, Sodium's NeoForge builds on NeoForge from 1.21 (Embeddium before that), and Embeddium or Rubidium (with Oculus for shaders) on Forge 1.16.5 to 1.20.2. Dynamic FPS, which saves power while the game is in the background, comes with every loader that has a build.

Forge has no Sodium, and nothing like it on 1.17.1 or from 1.20.4. There Swoop uses its own entity culling, described [below](#114-and-115). Everywhere else from 1.16, Swoop's own mod leaves rendering alone.

1.14 and 1.15 have no Sodium or entity culling mod, so there Swoop has [its own performance modules](#114-and-115).

### Compared with Fabulously Optimized in Prism

Minecraft 26.4, the same town scene, 854×480, render distance 12, five runs of each, medians. The other column is Fabulously Optimized 16.0.0-alpha.2, started the way Prism Launcher starts it, with Prism's own Java and memory settings.

| | Swoop | Fabulously Optimized in Prism |
| --- | --- | --- |
| Average FPS (town) | 359 | 359 |
| 1% lows (town) | 122.5 FPS | 122.1 FPS |
| Average FPS (open terrain) | 356 | 353 |
| Start to title screen | 11.9 s | 13.8 s |
| Loading the world's chunks | 8.4 s | 9.3 s |
| Peak memory used | 947 MB | 1,323 MB |

In game, the two are level: both use the Sodium family, and this Mac's graphics card sets the frame rate. Swoop starts about 2 seconds sooner, loads chunks faster and peaks about 28% lower in memory. How the comparison is set up is in [docs/bench-modern.md](https://github.com/xena-studios/swoop/blob/main/docs/bench-modern.md).

### Compared with OneClient

A newer build on Minecraft 26.4.1, next to OneClient's modpack on the same Mac, with OneClient's own memory settings: the same scenes, six runs of each, medians.

| | Swoop | OneClient |
| --- | --- | --- |
| Average FPS (town) | 890 | 912 |
| 1% lows (town) | 402 FPS | 365 FPS |
| Average FPS (open terrain) | 733 | 545 |
| 1% lows (open terrain) | 384 FPS | 326 FPS |
| Peak memory used | 916 MB | 1,438 MB |
| Loading the world's chunks | 7.3 s | 6.7 s |

The town is level: runs of one client differ by more than those 2%. These frame rates are higher than in the table above because both clients include Slipstream, a mod that lifts a macOS display limit. It only does something on Macs.

### Lunar, Badlion and Dawn

We haven't measured these. The benchmark is a mod that builds the same scene and drives the camera in both clients, so a client has to be able to load it. If we find a fair way to measure them, the results will go here, whichever way they come out.

## 1.14 and 1.15

No Sodium, Embeddium or entity culling mod was made for 1.14 and 1.15, so Swoop Core has two performance modules there, on Fabric, Quilt and Forge, both on by default:

| Module | What it does |
| --- | --- |
| Entity culling | As on 1.8.9. Glowing mobs are always drawn too, since their outline shows through walls. |
| Faster chunk handling | Keeps two answers vanilla works out again every frame the camera turns: what the camera's own chunk section can see out of, and whether each section's neighbouring chunks are loaded. |

Pixel checks against vanilla from eight angles: 0.000% of pixels differ. Measured on 1.15.2 the same way as above (town scene, three runs each, Fabric):

| Town scene | Swoop pack without them | Swoop pack with them |
| --- | --- | --- |
| Average FPS | 108 | 221 |
| 1% lows | 40 FPS | 64 FPS |
| CPU time per frame (game thread) | 8.3 ms | 3.8 ms |
| Open terrain, average FPS | 179 | 239 |

## Java and memory

Swoop downloads the Java version each Minecraft version needs and suggests a memory amount for each instance. You can change the memory on the instance's page, and the Java arguments under **Advanced** there.
