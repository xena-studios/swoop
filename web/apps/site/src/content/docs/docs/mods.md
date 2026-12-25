---
title: Forge and Fabric mods
description: Play Forge mods and Fabric mods from one launcher, with Swoop in game on both. How to pick a loader, add mods and keep them updated.
---

Swoop runs both Forge and Fabric, along with NeoForge, Quilt and Legacy Fabric. You can keep a Forge instance and a Fabric instance side by side, and Swoop's own in-game client works on each.

A mod is made for one loader, and an instance has one loader. So a Forge mod goes in a Forge instance and a Fabric mod in a Fabric one. Swoop installs the loader for you and only offers mods that run on it.

## Which loader do I need?

If you have a mod in mind, use the loader its page names. Otherwise:

| You want to play | Loader |
| --- | --- |
| The newest versions with performance mods | Fabric (what Swoop picks) |
| 1.8.9 mods such as SkyHanni or NotEnoughUpdates | Forge |
| 1.8.9 with only Swoop | Legacy Fabric (what Swoop picks) |
| Large content modpacks | Whatever the pack uses; Swoop sets it up |

To choose it yourself, use the **Mod loader** list in the version step of **New instance**. Quilt also runs most Fabric mods.

## Add mods

- **From Discover:** search Modrinth, choose a mod and the instance. The mods it depends on are added too. Instances it can't run on are greyed out with the reason.
- **From a file:** drag a `.jar` onto the window, or use the instance's **Mods & packs** tab.
- **As a modpack:** choose **New instance → Modpack**. See [instances and modpacks](/docs/instances/).

Resource packs and shaders are added the same way.

## Update, turn off and remove

Everything in an instance is listed under **Mods & packs**. Each mod has a switch, and those from Modrinth can be updated there. Files you added yourself are recognised by their hash when Modrinth has them.

Swoop warns you before adding a mod that does the same job as one you have, such as OptiFine next to Sodium.

## Swoop next to other mods

When another mod already does something Swoop does, Swoop leaves it to that mod and the menu says who provides it. With OptiFine on Forge 1.8.9, for example, Swoop's performance modules turn themselves off.

Swoop has been played on Forge 1.8.9 next to SkyHanni, NotEnoughUpdates and PolyPatcher, and on Fabric and NeoForge 26.4 with Sodium. [Supported versions](/docs/supported-versions/) lists where Swoop's client runs.

## The same mods on another version

[Copy setup](/docs/copy-setup/) rebuilds an instance on another version or loader. Where a mod has no build there, it looks for one that does the same job.
