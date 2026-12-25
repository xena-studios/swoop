# Swoop server protocol: join by address

A player types a server address into Swoop. Swoop pings the server, reads what
it needs to play there, installs it, and joins. Servers opt in by running the
**Swoop Beacon** plugin (`mods/swoop-beacon`), which Raptr can install for them.

_This specification is under the MIT licence ([server-protocol.LICENSE](server-protocol.LICENSE)):
any server, proxy or client may implement it._

## The `swoop` field

Swoop uses the normal Minecraft Server List Ping (the request the multiplayer
screen makes). The beacon adds one object to the status JSON:

```json
{
  "version": { "name": "Paper 1.8.8", "protocol": 47 },
  "players": { "max": 20, "online": 3 },
  "description": { "text": "A Raptr server" },
  "swoop": {
    "v": 1,
    "game": "1.8.9",
    "loader": "legacy-fabric",
    "pack": {
      "url": "https://cdn.example.net/packs/abc123.mrpack",
      "sha1": "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c"
    }
  }
}
```

| Key | Required | Meaning |
|---|---|---|
| `v` | yes | Format version. Currently `1`. Clients ignore fields they don't know. |
| `game` | no | Client Minecraft version to use. Lets a 1.8.8 server ask for the 1.8.9 client. |
| `loader` | no | `fabric`, `legacy-fabric` or `vanilla`. Defaults to the right Fabric for `game`. |
| `pack.url` | no | A [Modrinth `.mrpack`](https://support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack) with the server's client-side mods, configs and resource packs. |
| `pack.sha1` | with `url` | SHA-1 of the `.mrpack` file. Swoop refuses a pack that doesn't match. It also tells Swoop when the pack changed, so instances update before launch. |

Vanilla clients and other launchers ignore unknown keys in the status JSON, so
the field is invisible to everyone else.

## What Swoop does with it

1. **Ping.** Connects to `host:port`. If no port is given, it looks up the
   `_minecraft._tcp.<host>` SRV record first, like the vanilla client.
2. **Pick the version.** `swoop.game`, else the server's protocol number (47 →
   1.8.9, 340 → 1.12.2, …), else the version number in the server's version name.
3. **Pick the loader.** `swoop.loader`, else the Fabric flavour for that version
   (Legacy Fabric up to 1.13.2, Fabric from 1.14).
4. **Install the pack**, if there is one. Swoop shows what the pack contains and
   asks the player first, because a pack can contain code. Files are verified by
   hash. Files the previous version of the pack installed are removed on update;
   the player's own files are left alone. The pack and its files must be on `https`
   addresses; plain `http` works only on the local network, for an address the player
   typed (not a `swoop://join` link).
5. **Launch and join** the server.

Each server gets its own instance, named after its address, so worlds, settings
and mods from one server never leak into another.

## Without the beacon

Join by address still works for any server: Swoop reads the protocol number
and installs the matching Fabric version, just without a server pack.

## Running the beacon

`plugins/SwoopBeacon/config.yml`:

```yaml
# Client version Swoop should use. Empty = let Swoop pick from the server version.
game: "1.8.9"
# fabric, legacy-fabric or vanilla. Empty = automatic.
loader: ""
pack:
  # Public URL of the .mrpack with your client-side mods. Empty = no pack.
  url: ""
  # SHA-1 of the .mrpack (run `sha1sum pack.mrpack`). Required with url.
  sha1: ""
```

`/swoop reload` (permission `swoop.admin`) reloads the config without a restart.

The beacon works on Spigot and Paper from 1.8.8 to the latest version. It only
touches status pings: it watches the first packet of each connection, and on
status connections it adds the `swoop` field to the response. Login and play
traffic pass through untouched.

### Other platforms

| Platform | Jar | Config | Command |
|---|---|---|---|
| Spigot / Paper 1.8.8+ | `swoop-beacon` | `plugins/SwoopBeacon/config.yml` | `/swoop reload`, `/swoop notify <player\|*> <title> \| <text>` |
| Velocity 3.x | `swoop-beacon-velocity` | `plugins/swoop-beacon/config.json` | `/swoopproxy reload`, `/swoopproxy notify <player\|*> <title> \| <text>` |
| BungeeCord / Waterfall | `swoop-beacon-bungee` | `plugins/SwoopBeacon/config.json` | same as Velocity |
| Fabric server 26.4 | `swoop-beacon-fabric-26.4` (needs Fabric API) | `config/swoop-beacon.json` | `/swoop reload`, `/swoop notify <players> <title> \| <text>` |
| Fabric server 26.3, 26.2, 26.1.x | `swoop-beacon-fabric-26.3`, `-26.2`, `-26.1` (the 26.4 sources; need Fabric API) | `config/swoop-beacon.json` | same as 26.4 |
| Fabric server 1.21.11 | `swoop-beacon-fabric-1.21.11` (needs Fabric API) | `config/swoop-beacon.json` | same as 26.4 |
| Fabric server 1.21–1.21.10 | `swoop-beacon-fabric-1.21.1` (built on 1.21.1, checked on a 1.21.10 server; needs Fabric API; not offered by the app yet) | `config/swoop-beacon.json` | same as 26.4 |
| Fabric server 1.20.5–1.20.6 | `swoop-beacon-fabric-1.20.6` (needs Fabric API; not offered by the app yet) | `config/swoop-beacon.json` | same as 26.4 |
| Fabric server 1.20.2–1.20.4 | `swoop-beacon-fabric-1.20.4` (the 1.20.1 sources; checked on 1.20.4 and 1.20.2 servers; needs Fabric API; not offered by the app yet) | `config/swoop-beacon.json` | same as 26.4 |
| Fabric server 1.20.1 | `swoop-beacon-fabric-1.20.1` (needs Fabric API) | `config/swoop-beacon.json` | same as 26.4 |

All of them add the same `swoop` status field and speak the same Server API
below. The proxy and Fabric configs are JSON:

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

`waypoints` are sent to each Swoop player after their policy. `servers` is for
proxies only: extra modules to turn off for players on that backend server, or,
with `"replace": true`, the full list for that server instead of the global one.

**On a network, run the beacon on the proxy.** The proxy answers status pings,
and it answers Swoop's `hello` itself and doesn't forward it to backends, so a
backend's beacon policy isn't used behind a proxy. The proxy sends the policy
again whenever a player switches servers. Server messages from a backend on
`swoop:main` (for example `notify` from a backend plugin) still pass through to
the player.

# Swoop server API (in-game)

_Like the rest of this spec, this section is MIT-licensed
([server-protocol.LICENSE](server-protocol.LICENSE)): any server, proxy or client may
implement it. The beacon plugin that implements it (`mods/swoop-beacon`) is
under the Mozilla Public License 2.0._

Once a player is in the game, the server can talk to Swoop over the plugin
channel **`swoop:main`**: turn Swoop modules off, show notifications and place
waypoints. Vanilla clients never register the channel, so they never see it.

## Wire format

One message per plugin message: a UTF-8 JSON object with a format version `v`
and a `type`. JSON rather than protobuf because Gson already ships with
Minecraft and with every Bukkit server (no new dependency on either side), the
messages are tiny and rare, and owners can read and write them by hand.

- Clients ignore messages with a `v` they don't support, an unknown `type`, or
  missing required fields, and ignore unknown fields. Servers do the same.
- Current version: `v: 1`. A new field is not a version change; a change that
  breaks old readers is.

## Handshake

1. After joining (and after every server switch behind a proxy), Swoop sends
   `REGISTER` with `swoop:main` (plus the Badlion and Apollo channels, below),
   so Bukkit servers will deliver plugin messages to it.
2. Swoop says hello on `swoop:main`:

```json
{"v":1,"type":"hello","swoop":"0.1","minecraft":"1.8.9","modules":["fps","zoom","fullbright"]}
```

`modules` lists the module ids this client has, so a server knows what it can
turn off.

3. The server answers with its `policy`, and may send the other messages at any
   time while the player is online.

## Server → client messages

| `type` | Fields | Effect |
|---|---|---|
| `policy` | `disabled`: array of module ids; `profile` (optional): a Swoop profile name to suggest | Turns those modules off until the player leaves. **Replaces** the previous `policy`. Ids the client doesn't have are ignored. `profile` (trimmed, at most 64 characters) switches the player to their profile with that name, unless one of their own rules picked a profile for this server; no matching profile, nothing happens. See [rshift-menu.md](rshift-menu.md#2-profiles). |
| `notify` | `title`, `text`, `seconds` (optional, default 5, clamped 1–30) | A toast in the top-right corner. |
| `waypoint.add` | `id`, `name` (optional), `x`, `y`, `z`, `color` (optional, `"#RRGGBB"`), `world` (optional) | Adds or replaces a waypoint. |
| `waypoint.remove` | `id` | Removes one. |
| `waypoint.clear` | none | Removes all of this server's waypoints. |

```json
{"v":1,"type":"policy","disabled":["zoom","fullbright"]}
{"v":1,"type":"policy","profile":"Bedwars","disabled":["zoom"]}
{"v":1,"type":"notify","title":"Welcome","text":"Arena opens in 5 minutes","seconds":6}
{"v":1,"type":"waypoint.add","id":"spawn","name":"Spawn","x":0,"y":64,"z":0,"color":"#F5A524"}
```

Everything a server sets (policy, waypoints) is forgotten when the player
disconnects or leaves the world.

### Module ids

HUD: `cps`, `keystrokes`, `armor`, `potions`, `coords`, `ping`, `combo`,
`reach`, `compass`, `server`, `online`, `worldtime`, `day`, `light`, `speed`, `rotation`, `nethercoords`, `saturation`, `xp`, `arrows`, `helditems`, `totems`, `freeslots`. PvP and visual: `togglesprint`, `zoom`, `crosshair`, `hitcolor`,
`lowfire`, `particles`, `clearwater`, `nofog`, `fullbright`, `hitboxes`,
`itemmodel`. Other: `waypoints`, `cosmetics` (Swoop capes and wings;
docs/cosmetics.md), `badges`, `friendtoasts` (docs/core-social.md).

`fps`, `clock`, `memory`, `session`, `stopwatch`, `oldanimations` and the performance modules (`perf.*`) can't be
turned off by servers: a `policy` naming them has no effect.

`freelook` and `minimap` are reserved. Swoop has no such module yet, so naming
them does nothing today, but the ids are taken and a server may already list
them: the modules will follow its policy if they're ever added.

Turning off `coords` turns off `nethercoords` too.

Swoop shows blocked modules as "Disabled by server" in its
settings, and a toast on join lists what the server turned off.

### Hidden coordinates

Where the server sets the `reducedDebugInfo` game rule, Swoop hides the same things
vanilla's F3 does (1.8 and later): the Coordinates, Nether coordinates, Compass, Rotation and Light level elements, distances on waypoints, and
the coordinates in the waypoint screens. The waypoints themselves still show.

## Compatibility with Badlion and Lunar

Servers that already run Badlion's or Lunar's server plugins don't need to
change anything: Swoop understands their "turn this mod off" messages too.
Everything is merged, and **the strictest rule wins**: a module stays off if
any source turns it off.

| Source | Channel | What Swoop reads |
|---|---|---|
| [Badlion Client Mod API](https://github.com/BadlionClient/BadlionClientModAPI) (MIT) | `badlion:modapi` (also `badlion:mods`, `BLC\|M`) | Its config JSON, sent on join: `modsDisallowed` entries with `"disabled": true`. Per-feature `extra_data` and the CPS limits have no Swoop equivalent. |
| [Lunar Apollo](https://github.com/LunarClient/Apollo) (MIT) | `lunar:apollo` (protobuf `Any`), `apollo:json` (Apollo's "lightweight JSON") | `ConfigurableSettings` for `apollo_module: "mod_setting"` with `"<mod>.enabled": false` (or `null`/`true` to lift it), alone or inside `OverrideConfigurableSettingsMessage`; the older `lunar_client_mod` + `enable` form; and `DisplayNotificationMessage` (shown as a toast). |

Swoop registers `lunar:apollo` so Apollo servers send it their messages;
Apollo will therefore count Swoop players as Apollo clients.

Mod names map to Swoop ids like this (others are ignored, and the ids a server
can't turn off, above, stay on):

| Swoop id | Badlion mod | Lunar mod |
|---|---|---|
| `zoom` | Zoom | zoom |
| `freelook` | Perspective | freelook |
| `minimap` | MiniMap | minimap |
| `waypoints` | Waypoints | waypoints |
| `hitboxes` | Hitboxes | hitbox |
| `fps` | FPS | fps |
| `cps` | CPS | cps |
| `keystrokes` | Keystrokes | keystrokes |
| `armor` | Armor Status | armorstatus |
| `potions` | Potion Status | potion-effects |
| `coords` | Coordinates | coordinates |
| `ping` | Ping | ping |
| `clock` | Clock | clock |
| `combo` | Combo Counter | combo |
| `reach` | Reach Display | reach-display |
| `crosshair` | Crosshair | crosshair |
| `hitcolor` | Hit Color | hit-color |
| `oldanimations` | Animations | one-seven-visuals |
| `particles` | Particles | particle-changer |
| `nofog` | Fog Customizer | fog |
| `fullbright` | Fullbright | lighting |
| `togglesprint` | ToggleSprint | toggle-sneak |
| `itemmodel` | Item Size | none |
| `speed` | none | momentum |
| `day` | none | day-counter |
| `server` | none | server-address |
| `compass` | none | direction-hud |
| `saturation` | none | saturation |
| `helditems` | none | item-counter |
| `rotation` | none | view-angles |

## With the beacon

In `plugins/SwoopBeacon/config.yml`:

```yaml
modules:
  # Swoop modules players can't use on this server.
  disabled: [zoom, fullbright]
```

To suggest a Swoop profile (players who have one by that name switch to it,
unless their own rules say otherwise):

```yaml
profile: "Bedwars"
```

The beacon sends this `policy` to every Swoop player when they say hello, and
again to everyone online after `/swoop reload`.
`/swoop notify <player|*> <title> | <text>` shows Swoop players a toast.
