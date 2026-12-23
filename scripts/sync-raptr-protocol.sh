#!/bin/sh
# Copy Raptr's @raptr/protocol (TypeScript client + generated types) into
# web/packages/raptr-protocol. Swoop vendors it so the web workspace installs anywhere
# (CI, other machines) without a local Raptr checkout. Run after Raptr's protocol changes:
#   scripts/sync-raptr-protocol.sh [path to a Raptr checkout]   (default ../raptr)
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
raptr=${1:-"$root/../raptr"}
src="$raptr/web/packages/protocol"
dest="$root/web/packages/raptr-protocol"
[ -d "$src/src" ] || { echo "No Raptr protocol package at $src" >&2; exit 1; }
rm -rf "$dest/src"
mkdir -p "$dest"
cp -R "$src/src" "$dest/src"
cp "$src/README.md" "$dest/README.md"
commit=$(git -C "$raptr" rev-parse --short HEAD 2>/dev/null || echo unknown)
branch=$(git -C "$raptr" rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)
cat > "$dest/VENDORED.md" <<MD
# Vendored from Raptr

Copied from Raptr's \`web/packages/protocol\` (branch \`$branch\`, commit \`$commit\`) by
\`scripts/sync-raptr-protocol.sh\`. Don't edit \`src/\` here: change it in Raptr and re-run the
script. Raptr is AGPL-3.0 like Swoop (both by Xena Studios).
MD
echo "Synced @raptr/protocol from $branch@$commit"
