#!/bin/sh
# The mods have test-only hooks (screenshots, benchmarks, protocol checks) that do
# nothing unless a SWOOP_* environment variable is set; release builds ship them inert.
# This keeps that list closed: every System.getenv(...) in the mods must be one of the
# variables below, each of which only turns a dev hook on. Add new ones here on purpose.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)

known="SWOOP_AUTOSHOT SWOOP_HUD_AUTOSHOT SWOOP_TWEAKS_AUTOSHOT SWOOP_WAYPOINT_SHOTS SWOOP_SERVERAPI_CHECK SWOOP_PERF SWOOP_BENCH SWOOP_BENCH_MODE SWOOP_BENCH_SCENE SWOOP_MOTION_SHOTS SWOOP_SAFETY_CRASH SWOOP_F3_SHOTS SWOOP_SKINS_SHOTS SWOOP_MENUS_SHOTS SWOOP_RSHIFT_SHOTS SWOOP_MODERN_SHOTS SWOOP_LISTING_AT SWOOP_POLISH_SHOTS SWOOP_BENCH_CONFIG SWOOP_BENCH_RD SWOOP_BENCH_FPS_LIMIT SWOOP_BENCH_AB SWOOP_BENCH_MOBS SWOOP_BENCH_PASSES SWOOP_BENCH_SHOTS SWOOP_HUD_PIXELS SWOOP_BENCH_HUD SWOOP_SHOTS_NOTIFY SWOOP_COSMETICS_SHOTS SWOOP_PERF_SHOTS SWOOP_GALLERY SWOOP_CORE_SHOTS SWOOP_SOCIAL_SHOTS SWOOP_SOCIAL_PEER SWOOP_SOCIAL_API SWOOP_SOCIAL_BRIDGE SWOOP_BENCH_FRAMES SWOOP_BENCH_JFR"

# Every tracked Java file in the mods except tests, wherever its source folder is.
sources() {
  (cd "$root" && git ls-files -z -- 'mods/*.java' ':!mods/*/src/test/*' | xargs -0 grep "$@" || true)
}

found=$(sources -hoE 'System\.getenv\("[A-Za-z0-9_]+"\)' |
  sed -E 's/System\.getenv\("([^"]+)"\)/\1/' | sort -u)
# Any other way of reading the environment (a variable name, getenv() with no argument)
# can't be checked this way, so it's not allowed.
dynamic=$(sources -nE 'System\.getenv\((\)|[^")])')

status=0
# Finding none would mean the search broke, not that there are no hooks.
[ -n "$found" ] || { echo "No dev hooks found: the search in this script is broken."; exit 1; }
for name in $found; do
  case " $known " in
    *" $name "*) ;;
    *) echo "Unknown environment variable in the mods: $name (add it to scripts/check-dev-hooks.sh if it's a dev hook)"; status=1 ;;
  esac
done
if [ -n "$dynamic" ]; then
  echo "System.getenv with a non-literal name (only string literals can be checked):"
  echo "$dynamic"
  status=1
fi
[ "$status" -eq 0 ] && echo "Dev hooks: $(printf '%s\n' "$found" | grep -c .) known SWOOP_* variables, nothing else."
exit "$status"
