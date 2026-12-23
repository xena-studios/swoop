# 0007: Performance: our own renderer on 1.8, Sodium's family on modern

Status: accepted (2026-12-17)

## Context
On modern versions, the Sodium family of mods is already the best performance stack.
On 1.8.9, where PvP players live, nothing comparable exists.

## Decision
- 1.8.2 to 1.8.9: Swoop's own modules and renderer. The other old
  versions have none yet; the 1.12.2 pack adds Phosphor (`docs/legacy-versions.md`).
- 1.14 and newer: Sodium and its companions, chosen per version and loader by the Swoop
  modpack (Embeddium on Forge). The modern Swoop mod doesn't duplicate them.
- Defaults are measured, not guessed (`docs/perf.md`, `docs/bench-modern.md`).

## Consequences
The modern mod stays small and safe in any modpack. Performance work on 1.8 is Swoop's own
and benchmarked against vanilla.

## Update (2026-12-23)
The modules now cover every version where no other mod does the job as well (`docs/perf.md`,
"Which versions have them"). For a few days they were a mod of their own, Swoop Performance.
They're part of Swoop Core again: what's in them differs per version, and a third jar was one
more thing to explain and install. Their code stays in its own package (`mc.perf`), which the
rest of Core only starts by name.
