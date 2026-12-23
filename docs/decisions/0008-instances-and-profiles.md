# 0008: Instances, profiles and the Swoop modpack

Status: accepted (2026-12-17)

## Context
Launchers mean different things by "profile". Swoop needed one word for a game folder and
another for in-game presets.

## Decision
- An **instance** is a game folder with its version, loader, mods and settings.
- A **profile** is a set of in-game presets (HUD, modules), shared across instances and
  switched per server.
- Swoop is its own modpack per version, for every loader; an instance comes from the
  Swoop pack, any modpack (with Swoop Core on by default), vanilla, or custom.
- The mod is two jars from one codebase: Swoop Core (safe in any modpack: settings, the
  server protocol, skins) and Swoop (everything, depends on Core).

## Consequences
`docs/instances.md` has the full plan. The UI never says "profile" for an instance.
