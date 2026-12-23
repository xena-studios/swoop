# 0005: Naming

Status: accepted (2026-12-23)

## Context
The client needed its own short name and look before the first release, while a rename is
still cheap: nothing has been published under any name.

## Decision
- **Swoop Client**, at swoopclient.com, in `xena-studios/swoop`. A monotone brand (so the
  launcher can have themes) with a bird in the shape of an S as its mark.
- In code: `swoop-*` crates, `SWOOP_*` variables, `com.swoopclient` for Java, the app id
  `com.swoopclient.desktop`, the `swoop://` link scheme.

## Consequences
There are no aliases or migrations for other names: nobody has a build with one. A later
rename would need both.
