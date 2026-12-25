---
title: Server API
description: "How servers talk to Swoop (protocol version 1): the status field for join by address, the swoop:main channel, module ids, and other clients' server plugins (Lunar and Badlion)."
---

This page describes Swoop's server protocol, version 1: what a server can tell Swoop before a player joins, and what it can send while they play. To set it up on your server, install [Swoop Beacon](/docs/beacon/). The full spec is [docs/server-protocol.md](https://github.com/xena-studios/swoop/blob/main/docs/server-protocol.md) in the repository. The spec is MIT-licensed and the beacon is MPL-2.0.

:::note[Version 1, before release]
Development builds of Swoop and the beacons speak version 1. Swoop isn't released yet. Adding a field doesn't change the version; a change that would break old readers would make it version 2.
:::

## Before joining: the status field

When a player types your address, Swoop pings the server the way the multiplayer screen does. The beacon adds a `swoop` object to the status reply, which vanilla clients and other launchers ignore:

```json
"swoop": {
  "v": 1,
  "game": "1.8.9",
  "loader": "legacy-fabric",
  "pack": {
    "url": "https://cdn.example.net/packs/abc123.mrpack",
    "sha1": "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c"
  }
}
```

Swoop then picks the version (`game`, else the server's protocol number, else the version in its name), picks the loader, shows the player what the pack contains and asks, installs it, and joins. Each server gets its own instance, named after its address. Without the field, Swoop still joins with the matching Fabric version and no pack.

## While playing: the `swoop:main` channel

After joining, Swoop registers the plugin channel `swoop:main` and says hello with its version and the module ids it has:

```json
{"v":1,"type":"hello","swoop":"0.1","minecraft":"1.8.9","modules":["fps","zoom","fullbright"]}
```

Each message is a UTF-8 JSON object with `v` and `type`. Both sides ignore messages they don't understand and fields they don't know. Vanilla clients never register the channel, so they never see it.

### Messages from the server

| `type` | Fields | Effect |
| --- | --- | --- |
| `policy` | `disabled`: module ids; `profile` (optional) | Turns those modules off until the player leaves. Replaces the previous policy. `profile` suggests a Swoop [profile](/docs/profiles/) by name (64 characters at most). |
| `notify` | `title`, `text`, `seconds` (optional, 1 to 30, default 5) | A notice in the top-right corner. |
| `waypoint.add` | `id`, `name`, `x`, `y`, `z`, `color` (`"#RRGGBB"`), `world` (all but `id` and the coordinates optional) | Adds or replaces a waypoint. |
| `waypoint.remove` | `id` | Removes one. |
| `waypoint.clear` | none | Removes all of this server's waypoints. |

```json
{"v":1,"type":"policy","profile":"Bedwars","disabled":["zoom"]}
{"v":1,"type":"notify","title":"Welcome","text":"Arena opens in 5 minutes","seconds":6}
```

Everything a server sets is forgotten when the player leaves.

### Module ids

| Group | Ids |
| --- | --- |
| HUD | `cps`, `keystrokes`, `armor`, `potions`, `coords`, `ping`, `combo`, `reach`, `compass`, `server`, `online`, `worldtime`, `day`, `light`, `speed`, `rotation`, `nethercoords`, `saturation`, `xp`, `arrows`, `helditems`, `totems`, `freeslots` |
| PvP and visual | `togglesprint`, `zoom`, `crosshair`, `hitcolor`, `lowfire`, `particles`, `clearwater`, `nofog`, `fullbright`, `hitboxes`, `itemmodel` |
| Other | `waypoints`, `cosmetics`, `badges`, `friendtoasts` |

Servers can't turn off `fps`, `clock`, `memory`, `session`, `stopwatch`, `oldanimations` or the performance modules (`perf.*`); a policy naming them has no effect. Turning off `coords` also turns off `nethercoords`. Ids a client doesn't have are ignored. `freelook` and `minimap` are reserved: Swoop doesn't have these modules, but would follow your policy if they were added.

Where a server sets the `reducedDebugInfo` game rule, Swoop hides coordinates and waypoint distances too.

## Other clients' server plugins

Servers that already run Badlion's or Lunar's server plugins don't need to change anything. Swoop reads their "turn this off" messages too, and merges everything: a module stays off if any source turns it off.

| Source | Channel | What Swoop reads |
| --- | --- | --- |
| [Badlion Client Mod API](https://github.com/BadlionClient/BadlionClientModAPI) | `badlion:modapi` (also `badlion:mods`, `BLC\|M`) | `modsDisallowed` entries with `"disabled": true` |
| [Lunar Apollo](https://github.com/LunarClient/Apollo) | `lunar:apollo`, `apollo:json` | Mod settings with `"<mod>.enabled": false`, and notifications (shown as a notice) |

Swoop registers `lunar:apollo` so Apollo servers send it their messages, which means Apollo counts Swoop players as Apollo clients. Their mod names map to Swoop's ids (Badlion's "Perspective" and Lunar's "freelook" are `freelook`, for example); the spec has the full table.
