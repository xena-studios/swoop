---
title: Use Swoop in another launcher
description: Play with Swoop in Prism Launcher, the Modrinth App, CurseForge or the official launcher, with the Swoop modpack or the Swoop mod jars.
---

You don't need Swoop's launcher to play with Swoop. The [download page](/download/#other-launchers) has two things for other launchers, for each loader and Minecraft version Swoop is built for:

- **The Swoop modpack**: a new instance with Swoop and the performance mods Swoop picks for that version. It's a `.mrpack` file, or a Prism instance `.zip` for Legacy Fabric.
- **The Swoop mod**: two jars, Swoop Core and Swoop, to add to an instance you already have. On a few versions only Swoop Core exists so far.

:::note[Not released yet]
These files arrive with Swoop 0.1. Until then the download page lists them without links.
:::

## Pick the right files

Choose the loader your instance uses (Fabric and Quilt share the same jars) and its Minecraft version. The page only offers combinations that exist, and its full list shows every file. [Supported versions](/docs/supported-versions/) has the same versions for Swoop's launcher.

One jar often covers a few patch releases, so the file name can show a nearby version: the 1.21.10 jar also runs on 1.21.9.

## Import the modpack

- **Prism Launcher** (and MultiMC): **Add Instance → Import**, then choose the `.mrpack` or `.zip`.
- **Modrinth App**: the **+** button → **From file**, then choose the `.mrpack`. The Modrinth App can't import the Legacy Fabric `.zip`; use Prism for those versions.

The launcher installs Minecraft, the loader and the mods for you.

## Add the mod to an instance

1. Download both jars, Swoop Core and Swoop, for your loader and version. Swoop needs Swoop Core; it needs no other mods. Swoop Core also runs on its own: it has Swoop's settings and, on [the versions that have them](/docs/performance/), the performance modules, without the HUD and menus.
2. Put them in the instance's `mods` folder:
   - **Prism Launcher**: right-click the instance → **Folder**, then open `minecraft/mods` (or `.minecraft/mods`).
   - **Modrinth App**: open the instance, then **⋯ → Open folder**, then `mods`.
   - **CurseForge**: right-click the instance → **Open Folder**, then `mods`.
   - **Official launcher**: install the loader with its installer first (Fabric, Quilt, Legacy Fabric, Forge or NeoForge), then use the `mods` folder in your Minecraft folder (`%appdata%\.minecraft` on Windows, `~/Library/Application Support/minecraft` on macOS, `~/.minecraft` on Linux).
3. Start the game with that loader.

Where only Swoop Core exists (1.7.10), you get Swoop's settings and the [Server API](/docs/server-api/), but not the HUD or menus yet.

## What's different from Swoop's launcher

- **Updates:** other launchers don't update Swoop. Download the files again when a new version is out.
- **Platform fixes:** Swoop's launcher adds a few fixes outside the mod, like Apple Silicon support for old versions. Other launchers have their own.
