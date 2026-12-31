---
title: FAQ
description: Common questions about Swoop.
---

## Is Swoop free?

Yes, and open source. The launcher, the in-game mod and the server plugin are developed in the open on [GitHub](https://github.com/xena-studios/swoop).

## How does Swoop make money?

Only from cosmetics: the capes and wings in the [store](/store/). They change how you look and nothing else. Swoop has no ads.

## Is it out yet?

No. Swoop 0.1 is being finished. Until then you can [build it from source](/docs/getting-started/#build-from-source).

## Will I get banned for using it?

Swoop has no cheats. It adds performance improvements, HUD overlays and visual and quality-of-life tweaks. Servers can turn individual Swoop modules off with [Swoop Beacon](/docs/beacon/), and Swoop also follows the Lunar and Badlion server plugins many servers already run. Every server sets its own rules, though, so check a server's rules on allowed clients and mods.

## Is Swoop an official Minecraft product?

No. Swoop is made by Xena Studios, the team behind [Raptr](https://raptr.dev). It isn't an official Minecraft product, and it isn't affiliated with Mojang, Microsoft or any other client.

## Do I need to buy Minecraft?

Yes. You sign in with the Microsoft account that owns Minecraft: Java Edition. Once you've signed in, you can play offline too. Microsoft sign-in is waiting on Mojang's approval for Swoop's app; until then, only development builds can start the game, with an offline name.

## Which versions does it support?

The launcher plays every version of Minecraft, from Classic to the newest, with Fabric, Legacy Fabric, Quilt, Forge or NeoForge wherever they run, and Ornithe, Babric and LiteLoader for old versions. Swoop's own mods run on most versions from 1.7.10 to 26.4: Swoop Core on 1.7.10, and the full in-game client (HUD, menus, profiles) from 1.8. See [supported versions](/docs/supported-versions/) for what's been tested.

## Does it run on Apple Silicon?

Yes, natively, without Rosetta. The narrator (text-to-speech) is unavailable on 1.12.2 and older on Apple Silicon.

## Does it run on Windows and Linux?

It's built for both. Linux has had a first test run (headless, in Docker); Windows hasn't been run yet. Both are tested before 0.1 ships.

## Can I use Forge and Fabric mods?

Yes, both. Each instance has one loader, so you can keep a Forge instance and a Fabric instance side by side with Swoop on each. See [Forge and Fabric mods](/docs/mods/).

## Can I use my own mods and modpacks?

Yes. Add mods, resource packs and shaders from Modrinth in **Discover**, drop files onto the window, install modpacks from Modrinth, FTB, ATLauncher or Technic (CurseForge too, through Swoop's server once its CurseForge access is live, or now with your own CurseForge key in **Settings**), or [import](/docs/import/) from Prism, MultiMC, CurseForge, ATLauncher or the official launcher. See [instances and modpacks](/docs/instances/).

## Can I use Swoop with Sodium, Fabulously Optimized or OptiFine?

Sodium and its family are part of the Swoop modpack on modern versions, and Swoop runs alongside Fabulously Optimized. On Forge 1.8.9, Swoop's performance modules step aside when OptiFine is installed.

## What's the difference between an instance and a profile?

An [instance](/docs/instances/) is a whole Minecraft setup: version, loader, mods and worlds. A [profile](/docs/profiles/) is a saved set of Swoop's in-game settings, such as your HUD layout, shared by all your instances and switched per server.

## Where does Swoop keep my files?

In one folder:

- **macOS:** `~/Library/Application Support/Swoop`
- **Windows:** `%APPDATA%\Swoop`
- **Linux:** `~/.local/share/Swoop`

Each instance's worlds, mods and settings are under `instances/<name>`. You can move the whole folder to another drive in **Settings → Downloads and storage**.

## Does Swoop collect data about me?

Swoop has no analytics or telemetry, and no ads. Signing in with Microsoft also gives you a Swoop account for friends, community skins and cosmetics, and our service keeps what those need, such as your Minecraft name, your friends and the skins you share. The [privacy policy](/legal/privacy/) lists all of it, how long it's kept, how to have it deleted, and every other service the app connects to.

## How do I report a skin or a player?

For a skin, open it in **Wardrobe → Community** and choose **Report**. To stop someone's messages, block them in **Friends**. For anything else, email [support@swoopclient.com](mailto:support@swoopclient.com). The [content rules](/legal/rules/) say what isn't allowed.

## Something isn't working

See [troubleshooting](/docs/troubleshooting/).
