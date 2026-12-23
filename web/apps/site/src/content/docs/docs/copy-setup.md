---
title: Copy setup to another version
description: Build the same setup on another Minecraft version (mods, settings, resource packs and Swoop's HUD) and see what happens to each item before anything is made.
---

**Copy setup** takes an instance you've tuned and builds the same setup on another Minecraft version or loader: mods, key bindings, video and sound settings, resource packs, shader packs, Swoop's HUD and menus, the server list and, if you want them, worlds. The instance you copy from isn't changed.

:::note[Development builds]
This works in development builds. It has been tried from 26.4 with Fabulously Optimized to 1.20.1, and to 1.12.2 (Legacy Fabric and Forge) and 1.8.9.
:::

## How to use it

1. On an instance's page, choose **Copy this setup** (or **Copy setup** in its settings). From **New instance**, **Copy an instance** under **Start with** starts the same way.
2. Under **Copy to**, pick the version, and the loader if you want a different one (**Best match** is the default).
3. Swoop shows a plan, grouped into settings, modpack, mods, resource packs, shader packs and worlds. Each item says what will happen to it.
4. Untick anything you don't want, name the new instance and press **Create with … items**.

## What happens to each item

| In the plan | Meaning |
| --- | --- |
| **Carried** | The same mod or file, in its build for the new version where it needs one. |
| **Converted** | Changed to the new version's format. Settings files changed a lot between versions (key names, graphics options, language codes), and Swoop translates them. |
| **Replaced** | The mod has no build for the new version, so Swoop picks a mod that does the same job and has a build there, checked on Modrinth for that exact version and loader. |
| **Not available** | Nothing suitable exists for the new version. The plan says why. |

If the instance came from a Modrinth modpack, the plan offers that modpack's newest build for the new version. When it's ticked, the pack brings its own mods, and only what you added yourself is copied one by one.

## Keep settings in sync

Turn on **Keep settings in sync** before creating, and the two instances stay linked: key bindings, video and sound settings and Swoop's HUD follow from one to the other each time a game closes. You can unlink them at any time in either instance's settings.

## Worlds

Worlds are copied only when you tick them. Opening a world in an older version than the one that saved it can damage it, so keep a backup if you copy a world down to an older version.
