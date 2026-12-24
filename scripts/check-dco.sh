#!/usr/bin/env bash
# Fails if any commit in <base>..<head> lacks a Signed-off-by line matching its author.
# Commits by the bots this repo uses are exempt: a bot can't certify the DCO, and its changes
# are reviewed by whoever merges them. Add a bot here by its exact author.
# Usage: scripts/check-dco.sh <base> <head>
set -euo pipefail

base=$1
head=$2
fail=0

# On its own line, so a range git can't read fails the check: inside the loop it would pass.
commits=$(git rev-list --no-merges "$base..$head")
for sha in $commits; do
  author=$(git show -s --format='%an <%ae>' "$sha")
  case "$author" in
    "renovate[bot] <29139614+renovate[bot]@users.noreply.github.com>" | \
      "github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>")
      echo "bot commit, no sign-off needed: $(git show -s --format='%h %an' "$sha")"
      continue
      ;;
  esac
  if ! grep -qxF "Signed-off-by: $author" <<< "$(git show -s --format='%B' "$sha")"; then
    echo "missing sign-off: $(git show -s --format='%h %s' "$sha") (expected: Signed-off-by: $author)"
    fail=1
  fi
done

if [ "$fail" -ne 0 ]; then
  echo "Fix with: git rebase --signoff $base"
  exit 1
fi
echo "dco ok"
