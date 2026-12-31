---
title: Supported versions
description: Which Minecraft versions and mod loaders Swoop runs, where Swoop's in-game features are, and which systems it has been tested on.
---

The launcher plays every version of Minecraft. Swoop's in-game client runs on nearly every version from 1.7.10 to 26.4.1, with the same features on all of them apart from [a few differences](#what-differs-between-versions).

| Your version | What you get |
| --- | --- |
| 1.16 to 26.4 | The Swoop client, with the best performance mods for your loader |
| 1.14, 1.15 | The Swoop client, with Swoop's own performance modules |
| 1.13.2 | The Swoop client |
| 1.8 to 1.12.2 | The Swoop client, with Swoop's own renderer |
| 1.7.10 | The Swoop client, with Swoop's own renderer on Legacy Fabric, or Angelica on Forge |
| Everything older | Minecraft as it was, set up for you |

The rest of this page has the details, and says what has been tested.

## Minecraft versions and loaders

Swoop installs every version of Minecraft: releases, snapshots, Beta, Alpha and Classic. You can use any of these loaders where the loader itself supports the version:

| Loader | Versions | Notes |
| --- | --- | --- |
| [Fabric](https://fabricmc.net) | 1.14 and newer | The default for 1.14 and newer. |
| [Legacy Fabric](https://legacyfabric.net) | 1.3.1 to 1.13.2 | The default for older versions. |
| [Quilt](https://quiltmc.org) | Versions Quilt publishes builds for | Runs most Fabric mods. Quilt has no release for 26.4 yet, so Swoop doesn't offer it there. |
| [Forge](https://minecraftforge.net) | 1.5.2 and newer | Runs [Forge mods](/docs/mods/). Forge has no installer for older versions. Launched from 1.5.2 to 1.20.1 (see below). |
| [NeoForge](https://neoforged.net) | 1.20.1 and newer | On 1.20.1 it runs Forge mods too. |
| [Ornithe](https://ornithemc.net) | 1.14.4 and older, back to Alpha | For mods made for Ornithe. |
| [Babric](https://babric.github.io) | Beta 1.7.3 | For Beta mods, StationAPI included. |
| [LiteLoader](https://www.liteloader.com) | 1.8 to 1.12.2 | For `.litemod` mods. Not every version in between has a build. |
| Vanilla | Every version | No mod loader. |

Java comes from [Azul Zulu](https://www.azul.com/downloads/), which publishes every Java version Minecraft needs for every system, including Java 8 on Apple Silicon. Swoop downloads the one each version asks for and checks it against Azul's checksum.

Versions older than 1.3.1 (1.2.5 and earlier, Beta, Alpha and Classic) play as vanilla unless you pick Ornithe or Babric. Turn on **All versions** in the version picker to see Beta and Alpha.

## Where Swoop's in-game features are

Swoop's in-game mod comes in two parts: **Swoop Core** (settings, the Right Shift menu, profiles, the [server API](/docs/server-api/), and on some versions Swoop's [performance modules](/docs/performance/)) and **Swoop** (the HUD, menus, waypoints and tweaks). See [instances and modpacks](/docs/instances/) for how they're added.

| Loader | Swoop runs on | Versions it leaves out |
| --- | --- | --- |
| Fabric | 1.14 to 26.4.1 | None |
| Quilt | 1.14.4 to 26.3 | None |
| Legacy Fabric | 1.7.10 to 1.13.2 | None |
| Forge | 1.7.10 to 26.4.1 | 1.9, 1.15, 1.15.1, 1.16.3, 1.16.4 |
| NeoForge | 1.20.1 to 26.4.1 | 1.20.3, 1.21.6, 26.1, 26.1.1 |
| Ornithe, Babric, LiteLoader | The launcher only | |

That's every version each loader itself was made for: Legacy Fabric has nothing for 1.12.1, for example, and Forge nothing for 1.21.2. The ones left out have reasons. Swoop's renderer doesn't work with Forge's 1.9 builds, so use 1.9.4. Forge for 1.15 and 1.15.1 came without the part that loads Swoop's changes, so use 1.15.2. Forge for 1.16.3 and 1.16.4 doesn't start on a current Java 8. NeoForge only made early test builds for the four it's missing on.

On Forge 1.7.10 and 1.8, some old modpacks use builds from before 10.13.2.1307 and 11.14.0.1296. Those play without Swoop's mod.

Not every version in a range has its own build: a build covers the versions next to it that share its code (the 1.8.9 builds run on 1.8.2 to 1.8.9, for example). The [download page](/download/#other-launchers) lists every file.

What has been played in game, on macOS (Apple Silicon) unless it says otherwise:

- **1.8.9, Legacy Fabric:** in game. Title screen on Linux x64 and arm64.
- **1.8.9, Forge:** in game, including next to SkyHanni, NotEnoughUpdates and PolyPatcher.
- **1.20.1:** in game on Fabric and on Forge (with Embeddium); menus on Quilt.
- **26.4:** in game on Fabric and NeoForge, with Sodium. 26.4.1 to the title screen on Linux x64 and arm64.
- **The other builds:** each one is checked against its version's game files, and most have had Swoop's menus walked in game. [modern-status.md](https://github.com/xena-studios/swoop/blob/main/docs/modern-status.md) and [legacy-versions.md](https://github.com/xena-studios/swoop/blob/main/docs/legacy-versions.md) in the repository have the details.

On every other version and loader, the Swoop modpack still installs (from 1.7) and sets up performance mods, and Swoop tells you it isn't available for that version and loader yet.

## What differs between versions

The HUD, menus, profiles, waypoints, cosmetics, friends, server features and every other module are on all of the versions above, on every loader. These are the exceptions:

| Feature | Where it is | Why |
| --- | --- | --- |
| 1.7 Animations | 1.8 to 1.12.2 | 1.7.10 already looks that way, and from 1.13 most of what it brings back is gone from the game |
| Totem count | 1.11 and newer | Totems arrived in 1.11 |
| 3D Skin Layers | On 1.7.10, only the hat | Skins had no other outer layer yet |
| Hitboxes: line width | 1.7.10 to 1.12.2 | Newer versions choose the width themselves |
| Better F3 | A few rows and graphs come and go | It shows what each version's own F3 knows |
| Swoop resource pack | A few screens stay as they were before 1.19.4 | Those versions draw them in a way a resource pack can't change |

## Performance

The [Swoop modpack](/docs/instances/#the-swoop-modpack) uses the best performance mods each loader has. Where there are none, or where Swoop's own modules measured better, it uses those.

| Version | Fabric, Quilt, Legacy Fabric | Forge | NeoForge |
| --- | --- | --- | --- |
| 1.7.10 | Swoop's own, with its renderer | Angelica, ArchaicFix | |
| 1.8 to 1.12.2 | Swoop's own, with its renderer | The same | |
| 1.13.2 | None: nothing we tried made a difference | The same | |
| 1.14, 1.15 | Swoop's own | The same | |
| 1.16 to 1.20.2 | Sodium, Lithium and more | Embeddium or Rubidium and more; Swoop's own on 1.17.1 | Embeddium and more |
| 1.20.4, 1.20.6 | Sodium, Lithium and more | Swoop's own | Embeddium and more |
| 1.21 to 26.4.1 | Sodium, Lithium and more | Swoop's own | Sodium, Lithium and more |

Sodium has no Forge build, so on 1.20.4 and newer Fabric and NeoForge are the faster choices.

## Systems

| System | Status |
| --- | --- |
| macOS, Apple Silicon | Tested. Development builds run here every day. |
| macOS, Intel | Built, not tested yet. |
| Linux x64 and arm64 | One first run, headless in Docker on Ubuntu 24.04: the tests, 1.8.9 and 26.4.1 to the title screen, and the app's `.deb` and AppImage built and started. Not yet tried on a real desktop with a graphics card, sound or Wayland. |
| Windows 10 and 11 | Built, not run yet. |

0.1 ships for macOS (Apple Silicon and Intel), Windows x64 and Linux x64. Windows and Linux on ARM aren't part of 0.1.

## Versions launched so far

On Apple Silicon, with development builds, these have been launched to the title screen:

| Versions | Loader |
| --- | --- |
| 26.4, 1.21.1, 1.20.1, 1.19.4, 1.18.2, 1.17.1, 1.16.5, 1.15.2, 1.14.4 | Fabric |
| 1.13.2, 1.12.2, 1.8.9, 1.7.10, 1.6.4, 1.5.2, 1.4.7, 1.3.1 | Legacy Fabric |
| 1.2.5, 1.0, Beta 1.7.3, Alpha 1.2.6, Classic 0.30, rd-132211 | Vanilla (started and kept running; not played yet) |

Forge has been launched on 1.5.2, 1.6.1 to 1.6.4, 1.7.2, 1.7.10, 1.8, 1.8.9, 1.12.2, 1.13.2, 1.15.2, 1.16.5 and 1.20.1, NeoForge on 26.4, Quilt on 1.20.1, Ornithe on 1.8.9 and Beta 1.7.3, Babric on Beta 1.7.3, and LiteLoader on 1.8.9 and 1.12.2. Versions in between are expected to work and haven't each been launched.

## Apple Silicon

Every version runs natively on M-series Macs, without Rosetta:

- For 1.13.2 and older, Swoop uses Legacy Fabric's updated LWJGL, which has Apple Silicon libraries, with a native Java 8. It swaps a few old Intel-only libraries for current ones.
- 1.13 to 1.16 crash on Apple Silicon when they set the window icon. Swoop fixes that with a small Java agent, so it works on vanilla, Fabric and Forge alike.
- 1.5.2 and older drew with red and blue swapped and the picture too high in the window. The same agent gives them a proper window of their own.
- The narrator (text-to-speech) isn't available on 1.12.2 and older on Apple Silicon.

## 1.8.9

1.8.9 joins any 1.8.x server, since they all use the same protocol (most 1.8 servers run 1.8.8). It's the version with the most Swoop features, including Swoop's own [renderer](/docs/performance/).
