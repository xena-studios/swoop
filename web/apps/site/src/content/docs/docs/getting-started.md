---
title: Getting started
description: Install Swoop, choose what to play, launch Minecraft and join a server.
---

:::caution[Coming soon]
Swoop 0.1 hasn't been released. Until it is, you can [build it from source](#build-from-source).
:::

## Install

1. Download Swoop for your system from the [download page](/download/).
2. Open it. On an early, unsigned build: on macOS, open **System Settings → Privacy & Security** and press **Open Anyway** the first time; on Windows, choose **More info → Run anyway**.

See [supported versions](/docs/supported-versions/#systems) for which systems have been tested so far.

## Sign in

Swoop signs in with the Microsoft account you use for Minecraft. It shows a short code, you enter it on Microsoft's sign-in page, and Swoop stays signed in between launches. Account tokens are kept in your system's keychain. Once an account that owns Minecraft is signed in, you can also play with an offline name (**Settings → Play as**), in singleplayer and on offline-mode servers.

:::note[Sign-in: waiting on Mojang]
Microsoft sign-in is built and waiting on Mojang's approval for Swoop's app. Until then, only development builds can start the game, with an offline name.
:::

## Choose what to play

The first time you open Swoop, it asks what you want to play:

- **PvP 1.8.9**: the Swoop modpack on 1.8.9, with Swoop's HUD and performance modules.
- **Latest**: the newest Minecraft with Swoop and performance mods.
- **A modpack**: any modpack from Modrinth.
- **Join a server**: type an address and Swoop matches the server's version and mods.
- **Import**: bring in instances from Prism, MultiMC, CurseForge or the official launcher.

Each choice makes an **instance**: one Minecraft setup with its own version, mods, settings and worlds. Later, **New instance** offers the same sources and more; see [instances and modpacks](/docs/instances/).

Swoop picks the mod loader, downloads the game and the right Java, and checks every file. The first launch of a version downloads about 100 to 300 MB. Later launches start straight away, and instances of the same version share their game files.

You can look around, browse mods and set up instances before signing in. Playing needs an account, so **Play** takes you to signing in first.

## Play

Press **Play**. While the game downloads, the same button cancels it. The launcher hides while you play and comes back when the game closes (you can keep it open in **Settings → While you play**).

In game, press **Right Shift** to open Swoop: move your HUD, turn modules on and off, and save [profiles](/docs/profiles/).

## Join a server

Type a server address in **Join a server** and press Play. Swoop pings the server, picks the version and loader, and joins.

Servers running [Swoop Beacon](/docs/beacon/) can also ask for a client pack of mods and resource packs. Swoop shows you every file in the pack and asks before installing it, because mods are code. Each server gets its own instance, so one server's mods never end up in another.

Servers can also share `swoop://join/…` invite links, which open the same confirmation.

## Add mods

**Discover** searches Modrinth for mods, resource packs and shaders, and adds them to an instance with their required dependencies. Each instance's **Mods & packs** tab lists what's installed, with switches, updates and removal.

## Build from source

You need Rust, Node 24 with pnpm, and JDK 21 (JDK 25 for the modern mods).

```sh
git clone https://github.com/xena-studios/swoop
cd swoop/web
pnpm install
pnpm desktop
```

Swoop also has a small command line, which works without the launcher:

```sh
cargo run -p swoop-cli -- launch 1.8.9
```
