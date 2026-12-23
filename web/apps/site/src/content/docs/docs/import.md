---
title: Import from Prism and other launchers
description: Bring instances into Swoop from Prism Launcher, MultiMC, CurseForge, ATLauncher, the official launcher or a modpack file, and export them again.
---

Swoop copies instances from other launchers. It only reads their files, so the other launcher keeps working as before.

:::note[Development builds]
Import and export work in development builds. Swoop isn't released yet.
:::

## What Swoop can import

| From | What comes across |
| --- | --- |
| **Prism Launcher** and **MultiMC** | Instance folders and exported zips: version, loader, mods, worlds, settings, and Prism's Modrinth-managed packs (which stay managed in Swoop). Also groups, Java, memory, JVM arguments, launch commands, window size, notes and play time. |
| **CurseForge** | Instances from the CurseForge app, with their mods. From a CurseForge modpack zip, the files in the pack come across; its mods need CurseForge's own API to download, so Swoop lists them for you to add instead. |
| **ATLauncher** | Instances. |
| **The official launcher** | Your profiles, with worlds, resource packs, shader packs, screenshots, the server list and options. |
| **A `.mrpack` file** | A Modrinth modpack, installed as a managed instance. |

## How to import

- On first run, and in the library, Swoop looks in each launcher's usual folder and offers to import what it finds.
- **Import** in the library, or **New instance → Import**, lists those launchers' instances. Tick the ones you want.
- To import from somewhere else, choose **From a file or folder** and pick a Prism, MultiMC or CurseForge `.zip`, or an instance folder.
- Drag a `.mrpack` onto Swoop's window to make an instance from it.

Swoop checks every mod it imports against Modrinth by its hash, so mods that came from Modrinth can be updated from the **Mods & packs** tab afterwards.

### Launch commands

Prism and MultiMC instances can carry wrapper, pre-launch and post-exit commands. Swoop copies them, but asks you before running any of them the first time, and again whenever they change.

## Export

From an instance's **…** menu, choose **Export…** and pick what to include:

- **Modrinth pack (`.mrpack`)**: mods from Modrinth are linked, everything else is included as files.
- **Prism / MultiMC zip**: for importing into Prism or MultiMC.

## Where Swoop keeps instances

Every instance is a folder under `instances` in Swoop's data folder. See the [FAQ](/docs/faq/#where-does-swoop-keep-my-files) for where that is on your system.
