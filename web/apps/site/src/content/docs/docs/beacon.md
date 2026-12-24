---
title: "For server owners: Swoop Beacon"
sidebar:
  label: Swoop Beacon
description: Install Swoop Beacon on Paper, Spigot, Velocity, BungeeCord or a Fabric server, and configure what Swoop players get on your server.
---

Swoop Beacon is a small plugin for your server. With it, you can:

- tell Swoop which Minecraft version, loader and client pack to use when a player types your address;
- turn Swoop modules off for your players;
- send Swoop players notifications and waypoints;
- suggest a Swoop [profile](/docs/profiles/).

Players without Swoop see nothing different. Without the beacon, Swoop still joins your server: it reads the version from the server's ping, but can't install a pack or follow your rules.

:::note[Not released yet]
Swoop Beacon is built and tested against development builds of Swoop. From 0.1, the jars for every platform in the table below (Paper and Spigot, Velocity, BungeeCord and Fabric) are attached to each of Swoop's [GitHub releases](https://github.com/xena-studios/swoop/releases).
:::

## Platforms

| Platform | Jar | Config file |
| --- | --- | --- |
| Paper and Spigot, 1.8.8 to the newest | `swoop-beacon` | `plugins/SwoopBeacon/config.yml` |
| Velocity 3.x | `swoop-beacon-velocity` | `plugins/swoop-beacon/config.json` |
| BungeeCord and Waterfall | `swoop-beacon-bungee` | `plugins/SwoopBeacon/config.json` |
| Fabric server, 26.4 | `swoop-beacon-fabric-26.4` (needs Fabric API) | `config/swoop-beacon.json` |
| Fabric server, 26.3, 26.2 or 26.1.x | `swoop-beacon-fabric-26.3`, `-26.2` or `-26.1` (needs Fabric API) | `config/swoop-beacon.json` |
| Fabric server, 1.21.11 | `swoop-beacon-fabric-1.21.11` (needs Fabric API) | `config/swoop-beacon.json` |
| Fabric server, 1.20.1 | `swoop-beacon-fabric-1.20.1` (needs Fabric API) | `config/swoop-beacon.json` |

There's no beacon for Forge or NeoForge servers yet. Swoop players join them normally, without a policy or pack.

## Install

1. Put the jar for your platform in the server's `plugins` folder (Paper, Spigot, Velocity, BungeeCord) or `mods` folder (Fabric, with Fabric API next to it).
2. Start the server once. The beacon writes its config file with everything empty.
3. Edit the config, then run `/swoop reload` (or `/swoopproxy reload` on a proxy). No restart needed.

The commands need the `swoop.admin` permission on Paper, Spigot, Velocity and BungeeCord (operators have it on Paper and Spigot), and operator level 2 on Fabric.

**On a network, install the beacon on the proxy.** The proxy answers status pings and answers Swoop's hello itself, so a backend's beacon isn't used behind a proxy. Messages a backend plugin sends on Swoop's channel still reach the player.

## Configure on Paper and Spigot

`plugins/SwoopBeacon/config.yml`:

```yaml
# Client Minecraft version Swoop should use, e.g. "1.8.9".
# Empty = Swoop picks from the server's version.
game: "1.8.9"

# fabric, legacy-fabric or vanilla. Empty = automatic.
loader: ""

pack:
  # Public URL of a Modrinth .mrpack with your client-side mods, configs and
  # resource packs. Empty = no pack.
  url: ""
  # SHA-1 of the .mrpack file (`sha1sum pack.mrpack`). Required with url.
  sha1: ""

modules:
  # Swoop modules your players can't use here, by id.
  disabled: [zoom, fullbright]

# An Swoop profile to suggest to players here, by name. Empty = none.
profile: ""
```

## Configure on Velocity, BungeeCord and Fabric

The same settings in JSON, plus waypoints and, on proxies, per-server rules:

```json
{
  "game": "1.8.9",
  "loader": "",
  "pack": {"url": "", "sha1": ""},
  "modules": {"disabled": ["zoom"]},
  "profile": "",
  "waypoints": [{"id": "spawn", "name": "Spawn", "x": 0, "y": 64, "z": 0, "color": "#F5A524"}],
  "servers": {"pvp": {"modules": {"disabled": ["hitboxes"]}, "replace": false}}
}
```

- `waypoints` are sent to each Swoop player after they join.
- `servers` (proxies only): extra modules to turn off for players on that backend server. With `"replace": true`, that list is used instead of the global one. The proxy sends the policy again each time a player switches servers.

## What each setting does

| Setting | Effect |
| --- | --- |
| `game` | The client version Swoop uses. Lets a 1.8.8 server ask for the 1.8.9 client. |
| `loader` | `fabric`, `legacy-fabric` or `vanilla`. Empty picks the right Fabric for the version. |
| `pack.url`, `pack.sha1` | A [Modrinth `.mrpack`](https://support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack) with your client-side mods, configs and resource packs, and its SHA-1. Swoop refuses a pack whose hash doesn't match, and updates players' copies when the hash changes. The URL must be `https://` (plain `http://` only works on a local network). |
| `modules.disabled` | Module ids to turn off. Players see them locked as "Disabled by server", and a notice lists them when they join. See the [module ids](/docs/server-api/#module-ids). |
| `profile` | An Swoop profile name to suggest. Players who have a profile with that name switch to it, unless their own rules pick another. |

Swoop always shows players what a pack contains and asks before installing it, because mods are code.

## Commands

| Command | Does |
| --- | --- |
| `/swoop reload` | Reads the config again and sends the new policy to everyone online. |
| `/swoop notify <player\|*> <title> \| <text>` | Shows Swoop players a notice in the top-right corner. |

On Velocity and BungeeCord the command is `/swoopproxy`. On Fabric, `<players>` takes the usual target selectors.

## Hosting on Raptr

If you host with [Raptr](https://raptr.dev), the Host tab in Swoop (powered by Raptr) can make servers for you and players can join them with an invite link. It's in development and needs a Raptr release with Swoop support.

## The protocol

The beacon is an implementation of Swoop's server protocol, version 1. Everything it sends is described on the [server API](/docs/server-api/) page, and the full spec is [docs/server-protocol.md](https://github.com/xena-studios/swoop/blob/main/docs/server-protocol.md) in the repository. The spec is MIT-licensed, so any server, proxy or client can implement it; the beacon itself is MPL-2.0.
