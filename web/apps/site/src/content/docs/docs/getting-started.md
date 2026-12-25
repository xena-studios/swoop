---
title: Install Swoop and play
sidebar:
  label: Install and play
description: Download Swoop, sign in and start your first game.
---

## 1. Install

Download Swoop for your system from the [download page](/download/) and open it. If your system warns you about an unsigned early build:

- **macOS:** open **System Settings → Privacy & Security** and press **Open Anyway**.
- **Windows:** choose **More info → Run anyway**.

## 2. Sign in

Swoop shows a short code. Enter it on Microsoft's page with the account that owns Minecraft: Java Edition. You stay signed in, and the account's tokens are kept in your system's keychain.

:::note[Waiting on Mojang]
Sign-in is built and waiting on Mojang's approval of Swoop's app. Until then only development builds can start the game, with an offline name.
:::

## 3. Play

While you sign in, Swoop downloads the newest Minecraft with the Swoop modpack: the mod loader, performance mods, Swoop itself and the Java it needs. The first download of a version is about 100 to 300 MB. When it's done, press **Play**.

In game, press **Right Shift** to open Swoop's menu.

## What next

| You want to | Go to |
| --- | --- |
| Play another version, such as 1.8.9 | [Instances and modpacks](/docs/instances/) |
| Add mods | [Forge and Fabric mods](/docs/mods/) |
| Bring your instances from another launcher | [Import and export](/docs/import/) |
| Join a server | [Join a server](/docs/servers/) |
| Move the HUD or turn modules on | [Right Shift menu and profiles](/docs/profiles/) |

## Build from source

You need Rust, Node 24 with pnpm, and JDK 21 (JDK 25 for the modern mods).

```sh
git clone https://github.com/xena-studios/swoop
cd swoop/web
pnpm install
pnpm desktop
```

There's also a command line that works without the launcher:

```sh
cargo run -p swoop-cli -- launch 1.8.9
```
