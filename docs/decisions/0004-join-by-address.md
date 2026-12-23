# 0004: Join by address, with the server in control

Status: accepted (2026-12-17)

## Context
Joining a modded server means finding its version, loader and mods first. Servers also
want to turn client features off (minimaps on competitive servers, say), the way some
clients' server APIs allow.

## Decision
- A server opts in by running Swoop Beacon, which adds a `swoop` object to the normal
  Server List Ping: the game version, the loader and a `.mrpack` with its checksum.
- Swoop pings an address, installs what the server asks for into an instance of its own,
  and joins. `swoop://join/<address>` links do the same from a browser.
- While connected, the beacon can turn features off and send notifications and waypoints,
  within limits the client enforces.
- The spec is public and MIT ([0002](0002-licences.md), `docs/server-protocol.md`).

## Consequences
A server needs no Swoop account or listing to work with Swoop. Everything a server sends
is untrusted: the client caps sizes, depth and rates, and checks every download.
