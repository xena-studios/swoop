# Swoop Beacon

Server-side plugins that tell Swoop Client what it needs to join a server (the `swoop`
field in status pings) and talk to Swoop players in game (the Server API on the
`swoop:main` channel: turn Swoop modules off, show notifications, add waypoints).
The protocol is in [docs/server-protocol.md](../../docs/server-protocol.md).

Licensed under the Mozilla Public License 2.0 (see `LICENSE`): servers can build it into their
own plugins, and changes to the plugin's own files have to stay open. The protocol itself is
under the MIT licence, so any server, proxy or client may implement it.

## Platforms

| Folder | Runs on | Build |
|---|---|---|
| `swoop-beacon` | Spigot and Paper 1.8.8 to latest | `cd mods && ./gradlew :swoop-beacon:build` |
| `swoop-beacon-velocity` | Velocity 3.x | `cd mods && ./gradlew :swoop-beacon-velocity:build` |
| `swoop-beacon-bungee` | BungeeCord and Waterfall | `cd mods && ./gradlew :swoop-beacon-bungee:build` |
| `beacon-fabric/fabric-26.4` | Fabric servers on 26.4 (with Fabric API) | `cd mods/beacon-fabric && ./gradlew :fabric-26.4:build` |
| `beacon-fabric/fabric-1.20.1` | Fabric servers on 1.20.1 (with Fabric API) | `cd mods/beacon-fabric && ./gradlew :fabric-1.20.1:build` |
| `beacon-core` | Shared by all of them | Bundled into each jar |

The main `mods/` build runs Gradle on JDK 21. `mods/beacon-fabric` is its own build because
Loom for Minecraft 26.x needs Gradle 9.9 and a JDK 25 Gradle runtime:
`JAVA_HOME=$(/usr/libexec/java_home -v 25) ./gradlew build`.

## How the status field gets in

Every platform uses the same Netty handler (`StatusRewriter` in beacon-core). It sits first
in each new connection's pipeline, reads the handshake, and on status connections adds the
`swoop` field to the response before removing itself. Login and play traffic never pass
through it. The listening channels are found by what the server object holds rather than by
class or field names (`ChannelInjector`), so one jar works across versions:

- Paper and Fabric: the Minecraft server's list of listening `ChannelFuture`s.
- Velocity and BungeeCord: any `ServerChannel` reachable from the proxy object. The proxies
  bind after plugins start, so the beacon looks for a minute and logs if it can't find one.

## Behind a proxy

Run the beacon on the proxy. It answers status pings and Swoop's `hello`, sends the policy
for the player's current backend (global `modules.disabled` plus the `servers` entry for that
backend), and sends it again on every server switch. See the config example in the protocol
doc.
