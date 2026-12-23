# 0002: Licences and contributions

Status: accepted (2026-12-17; the plugin's licence changed 2026-12-19; DCO 2026-12-21)

## Context
Swoop is open source like Raptr. Its parts have different audiences: the launcher and mods
are a product; the server plugin is something server owners build into their own plugins;
the server protocol should be implementable by anyone.

## Decision
- The launcher, the engine, the site, the API and the mods: **AGPL-3.0**, as Raptr.
- The server plugin (`mods/swoop-beacon*`, `mods/beacon-core`, `mods/beacon-fabric`):
  **MPL-2.0**, so servers can build it into their own plugins while changes to its own
  files stay open.
- The server protocol spec (`docs/server-protocol.md`): **MIT**, so any server, proxy or
  client can implement it.
- Contributions under the [DCO](https://developercertificate.org/), no CLA, as Raptr
  (CONTRIBUTING.md).

## Consequences
Installers and jars carry their licence files and THIRD-PARTY-NOTICES.txt. The brand (name,
mark) isn't covered by the code licences.
