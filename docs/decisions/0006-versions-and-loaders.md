# 0006: Every version, and where Swoop's own mods run

Status: accepted (2026-12-17; every version since 2026-12-21)

## Context
Players use everything from 1.8.9 PvP to the newest release, and some want the oldest
betas and alphas. Swoop's own mods can't reach every version: the oldest have no mod
loader worth building on.

## Decision
- The launcher plays every version Mojang lists, alphas and betas included. Old ones run
  as vanilla.
- Swoop's mods run on 1.7.10 and newer: Legacy Fabric (and Forge) up to 1.12.2, the
  modern mod on Fabric, Quilt, Forge and NeoForge from 1.14. A few versions in between
  have no build yet (1.8, 1.8.1, 1.13.2: `docs/legacy-versions.md`).
- Java comes from Azul Zulu, which has Java 8 for Apple Silicon, so every version runs
  natively there.

## Consequences
Copy says "every version of Minecraft" for the launcher and "1.7.10 and newer" for the
mods, never one number for both.
