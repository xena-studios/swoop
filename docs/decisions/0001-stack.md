# 0001: Stack, from scratch and shaped like Raptr

Status: accepted (2026-12-17)

## Context
Swoop needed a launcher and an in-game client. Forking an existing open-source launcher
(the Modrinth App was the closest) would have brought its architecture, its brand and its
upstream with it. Xena Studios already runs Raptr, with a stack the team knows.

## Decision
- Built from scratch, no fork.
- The same shape as Raptr: a Rust engine with no UI (`swoop-core`), a CLI over it
  (`swoop-cli`), a Tauri 2 shell (`swoop-desktop`) and a React interface (`web/apps/app`:
  Vite, TanStack Router and Query, Tailwind 4, Biome), with the site in Astro + Starlight
  and the API on Cloudflare Workers (Hono, D1, R2), as Raptr Cloud.
- The in-game client is Java mods in `mods/` (Gradle), one codebase per game era.
- Anything that differs from Raptr needs a reason ([0011](0011-raptr-conventions.md)).

## Consequences
The team moves between the two repos without relearning tools. Logic lives in the core, so
the CLI can do everything the app can. The mods are the one part with their own toolchain
(JDK 21 and 25, Loom), kept in step with the launcher by `scripts/sync-mods.sh`.
