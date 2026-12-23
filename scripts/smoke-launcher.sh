#!/usr/bin/env bash
# Launcher smoke test, run by CI on every OS (and handy locally):
# install 1.8.9 and the latest release with swoop-cli, print the launch command
# (--dry-run: natives extracted, assets in place, nothing started), and check that
# the Java Swoop downloaded for each one runs on this machine.
#
# usage: scripts/smoke-launcher.sh <path to swoop-cli> [versions...]
# Set SWOOP_HOME to a throwaway folder; it defaults to a temp dir.
set -euo pipefail

cli=${1:?usage: smoke-launcher.sh <swoop-cli> [versions...]}
shift
export SWOOP_HOME=${SWOOP_HOME:-$(mktemp -d)}

if [ "$#" -gt 0 ]; then
  versions=("$@")
else
  latest=$(curl -fsSL https://piston-meta.mojang.com/mc/game/version_manifest_v2.json |
    python3 -c 'import json, sys; print(json.load(sys.stdin)["latest"]["release"])' | tr -d '\r')
  versions=(1.8.9 "$latest")
fi

for v in "${versions[@]}"; do
  echo "::group::Minecraft $v"
  "$cli" install "$v"
  cmd=$("$cli" launch "$v" --name Smoke --dry-run | tail -n 1)
  echo "$cmd"
  # Everything before the first option is the java binary, in quotes when the path needs them
  # (always on Windows, for its backslashes).
  java=${cmd%% -*}
  java=${java#\'}
  java=${java%\'}
  if [ ! -x "$java" ] && [ ! -x "$java.exe" ]; then
    echo "::error::Minecraft $v: the launch command doesn't start with a runnable java ($java)"
    exit 1
  fi
  "$java" -version
  case "$cmd" in
    *" -cp "*|*" -classpath "*) ;;
    *) echo "::error::Minecraft $v: no classpath in the launch command"; exit 1 ;;
  esac
  echo "::endgroup::"
done
echo "Smoke test passed for: ${versions[*]}"
