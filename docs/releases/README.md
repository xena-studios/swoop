# Release notes

One file per release, named after its tag: `v0.1.0.md`, `v0.1.0-rc.1.md`. The release
workflow (`.github/workflows/release.yml`) uses it as the GitHub release's description, and
**fails on a tag without one** (or with an empty one), before anything is built.

Write it in the commit you tag, in plain language (no slogans):

1. What changed for players.
2. What changed for server owners (Swoop Beacon, the server protocol).
3. Known problems, if any.

The workflow adds a line at the end with the Swoop and Raptr commits the release was built
from; `BUILD-INFO.txt` and `modpack-versions.json` in the release carry the details.

A template:

```markdown
## For players

- …

## For server owners

- …

## Known problems

- …
```
