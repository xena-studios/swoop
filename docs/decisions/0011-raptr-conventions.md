# 0011: Raptr's repo conventions

Status: accepted (2026-12-21)

## Context
Raptr and Swoop are run by the same team. Different habits in each repo cost attention
every time someone moves between them.

## Decision
Swoop follows Raptr's conventions unless Swoop's kind of project works better another
way:
- Conventional Commits, signed off under the DCO; Renovate with a 14-day minimum age for
  new dependency versions (pnpm, Renovate and `scripts/check-lock-age.mjs`); CodeQL and
  weekly audits; the same repo docs and templates.
- The same release safeguards: dry runs with a throwaway updater key, a required updater
  key for signed runs, notarised disk images and a check job before anything is drafted.
- Different on purpose: the mods' Java and Gradle are indented with tabs; their game
  versions are picked by hand, not by Renovate; CI is one workflow; there's no fuzzing yet.

## Consequences
CONTRIBUTING.md says how to work in both repos. A new difference from Raptr comes with its
reason here.
