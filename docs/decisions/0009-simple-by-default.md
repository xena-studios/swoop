# 0009: Simple by default, powerful one step deeper

Status: accepted (2026-12-17)

## Context
Swoop is for players who just want to play and for people who want full control. Most
launchers serve one and bury the other in options.

## Decision
- The first screen is Play. Nothing on the main path asks about Java, loaders, memory or
  arguments.
- Power features sit one step deeper (an Advanced section, a "More" menu, instance
  settings), each with a good default and a one-line explanation. There's no switch that turns
  advanced options on (removed 2026-12-24): what's rare is tucked under a menu or section where it
  belongs, not hidden until a setting is found.
- Few options that make sense, not a long list of switches. Plain words, no slogans.

## Consequences
`docs/PRODUCT.md` holds the rules every screen follows. A new setting needs a reason to
exist and a default that works for most players.
