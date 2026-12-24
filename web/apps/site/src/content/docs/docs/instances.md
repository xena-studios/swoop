---
title: Instances and modpacks
description: Where an instance comes from, what the Swoop modpack contains on each loader, how managed updates keep your changes, and Swoop Core.
---

An **instance** is one Minecraft setup: a version, a mod loader, its mods, settings and worlds, in a folder of its own. Nothing in one instance affects another.

:::note[Development builds]
Swoop isn't released yet. This page describes today's development builds.
:::

## Where an instance comes from

Press **New instance** and pick where it starts from. You choose between **Swoop**, **A modpack**, **Vanilla** and **Import**. With **Settings → Show advanced options** on, the list also has each modpack site, the mod loaders and copying one of your instances:

| Source | What you get | Updates |
| --- | --- | --- |
| **Swoop** | The Swoop modpack for the version you pick (1.7 and newer). **Quick start** above the cards has two shortcuts: **PvP 1.8.9** and **Latest**. | Managed: follows new releases of the Swoop modpack. |
| **Vanilla** | Plain Minecraft, no mods. | You pick the game version. |
| **Import** | Instances from Prism Launcher, MultiMC, CurseForge, ATLauncher or the official launcher, or a `.mrpack` or `.zip` file. See [import](/docs/import/). | Managed when it came from a known modpack, otherwise not. |
| **Copy an instance** | The same setup on another version. See [Copy setup](/docs/copy-setup/). | Like the instance it came from. |
| **Modpack** | A modpack from Modrinth, FTB, ATLauncher or Technic, searched and browsed inside Swoop. CurseForge packs aren't available in Swoop yet, unless you add your own CurseForge key in **Settings**. | Managed: follows the pack's releases. |
| **Mod loader** | Fabric, Quilt, NeoForge or Forge on the version you pick, and you add what you like. | Not managed. |

**Join a server** also ends in a new instance of one of these kinds.

## The Swoop modpack

The Swoop modpack is one pack per Minecraft version and loader, from 1.7 on. It contains:

- Swoop and Swoop Core, where they're built for that version and loader (see [supported versions](/docs/supported-versions/#where-swoops-in-game-features-are)).
- The performance mods Swoop has checked for that version and loader.
- The Swoop resource pack and Swoop's default settings.

Swoop uses Fabric for 1.14 and newer and Legacy Fabric for older versions. With **Settings → Show advanced options** on, the version step also lets you pick Quilt, NeoForge or Forge where they have a build for that version. What each loader gets for performance:

| Loader | Performance |
| --- | --- |
| Fabric and Quilt | The Sodium family (Sodium and the mods that go with it) |
| NeoForge | Sodium's NeoForge builds from 1.21, Embeddium on 1.20.2 to 1.20.6 |
| Forge 1.16.5 to 1.20.2 | Embeddium, or Rubidium where Embeddium has no build, with Oculus for shaders |
| Legacy Fabric 1.8.9 and Forge 1.8.9 | Swoop's own [performance modules and renderer](/docs/performance/#189), in Swoop Core |

With OptiFine installed on Forge 1.8.9, Swoop's performance modules and renderer turn themselves off and leave the job to OptiFine. Adding a mod that does the same job as one already there (OptiFine or Embeddium next to Sodium, for example) shows a warning first.

The same pack can also be built as a standalone file for other launchers: a `.mrpack` for modern versions, and a Prism instance zip for Legacy Fabric 1.8.9, which `.mrpack` can't describe. It isn't published on Modrinth yet.

## Changing a managed instance

Swoop and Modrinth instances are ordinary instances. Add mods, resource packs and shaders from **Discover**, from the instance's **Mods & packs** tab, or by dragging files onto the window.

When the pack has an update, the instance's page says so, lists what changed and offers **Update**. Updating keeps your changes:

- Mods and files you added stay, and so do your settings.
- Anything from the pack that you removed isn't added back by later updates.
- If a later pack version includes a mod you added yourself, you end up with one copy.

The **Mods & packs** tab marks each item **From** and the pack's name, or **Added by you**.

## Swoop Core in other instances

**Swoop Core** is the light part of Swoop: its settings, the [Right Shift menu and profiles](/docs/profiles/), and the [server API](/docs/server-api/). It also shows your Swoop cape and wings and your offline Wardrobe skin. None of it changes gameplay.

- Modpack, imported and mod-loader instances have a **Swoop Core** switch on the instance's page wherever Core is built for their version and loader (see [supported versions](/docs/supported-versions/#where-swoops-in-game-features-are)), Forge and NeoForge included. It takes effect at the next launch. New modpack instances get it by default; turn that off in **Settings → Game → Modpacks → Add Swoop Core to new modpacks**.
- Vanilla instances never get it.
- Swoop instances always have Core, because Swoop needs it. You can still turn single Swoop modules off in game.

The launcher adds Swoop's jars when the game starts, so they always match the launcher's version and never end up in your own mod list twice. On Forge and NeoForge, which can't load mods from outside the `mods` folder, the launcher keeps its own copies there and removes them when they're no longer wanted. A standalone Swoop pack carries the jars in `mods/` itself; Swoop sees them and doesn't add a second copy.

## Performance mods in a mod-loader instance

An instance started from a mod loader can add the version's performance mods from its page (**Performance mods**). It uses the same list as the Swoop modpack and never adds a mod the instance already has.
