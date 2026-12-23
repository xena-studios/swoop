# 0003: Hosting through Raptr

Status: accepted (2026-12-17)

## Context
Players want to host a server for friends from the launcher. Raptr already runs game
servers well: Java, backups, files, other machines. A second server host inside Swoop
would duplicate it and fight it over the same servers.

## Decision
- Swoop ships Raptr's `raptr` engine inside the app and uses Raptr's data folder, so a
  server made in Swoop is a Raptr server and the Raptr app shows it too.
- Swoop is a client of whichever engine owns that folder (the Raptr app or a
  `raptr serve`); when none does, it starts `raptr serve --guest swoop`, which hands its
  servers over when the Raptr app opens (Raptr's decision 0012, guest engines).
- Swoop talks to it only through Raptr's protocol (`web/packages/raptr-protocol`,
  vendored from Raptr at a pinned commit).
- "Powered by Raptr" appears only in the Host area, never in game or as Swoop branding,
  with Raptr's logo unchanged ([BRAND.md](../../assets/brand/BRAND.md#powered-by-raptr)).

## Consequences
Host stays small: anything more (backups, schedules, other machines) is "Open in Raptr".
Releases build `raptr` from a fixed Raptr commit (`RAPTR_REF`), and Raptr's protocol is
re-synced with `scripts/sync-raptr-protocol.sh` when it changes.
