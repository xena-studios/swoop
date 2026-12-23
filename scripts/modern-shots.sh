#!/bin/sh
# Dev check for the modern Swoop mod: launch a version with the dev screenshot driver
# (SWOOP_MODERN_SHOTS) and capture the game's own window, by PID, each time the mod logs
# "SWOOP-SHOT <name>". macOS only (screencapture). Never sends input to any app.
#
#   scripts/modern-shots.sh <version> <menus|hud|api> <out-dir> [launch options, e.g. --server host:port --instance FO]
#
# SHOT_NAME is the offline player name (default ModernTest).
# SHOT_LABEL names the files (defaults to the version), for several instances of one version.
# JARS=core loads only Swoop Core (as a modpack profile would); JARS=standalone drops every
# launcher-added -Dfabric.addMods (-Dloader.addMods on Quilt) / -Dswoop.* argument (put the
# jars in the instance's mods/ first), like a plain Fabric launcher. Without the full mod there's no shot driver, so set
# RUN_SECONDS: the window is captured as "<label>-final" after that long and the game stopped.
#
# Needs SWOOP_HOME set (an isolated data dir), the instance already holding the mod jar, and
# target/debug/swoop-cli built.
set -eu
version=$1 mode=$2 out=$3; shift 3
label=${SHOT_LABEL:-$version}
root=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$out"
tool="$out/.winpid"
if [ ! -x "$tool" ]; then
	cat > "$out/.winpid.swift" <<'SWIFT'
import CoreGraphics
let pid = Int(CommandLine.arguments[1])!
let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as! [[String: Any]]
for w in list where (w[kCGWindowOwnerPID as String] as? Int) == pid && (w[kCGWindowLayer as String] as? Int) == 0 {
  if let id = w[kCGWindowNumber as String] as? Int { print(id); break }
}
SWIFT
	swiftc -O -o "$tool" "$out/.winpid.swift"
fi
args="$out/.args"
# The cosmetics and Core walks wear the test cape and wings: the launcher writes them into the
# game folder from SWOOP_TEST_COSMETICS (docs/cosmetics.md, "Checks").
case $mode in
	cosmetics* | core*)
		: "${SWOOP_TEST_COSMETICS:=$root/mods/swoop-common/src/test/resources/cosmetics}"
		export SWOOP_TEST_COSMETICS
		;;
esac
# --print-args writes install progress to stderr, so stdout is the command alone. Older CLI
# builds wrote it to stdout, redrawn with carriage returns: split those into lines too.
"$root/target/debug/swoop-cli" launch "$version" --name "${SHOT_NAME:-ModernTest}" --print-args "$@" | tr '\r' '\n' > "$args.raw"
# The command starts at the java binary.
start=$(grep -n '/bin/java$' "$args.raw" | head -1 | cut -d: -f1)
# With an older CLI the java line may still carry the end of a progress line ("  5/5 files"),
# whose "/" would otherwise be taken for the start of the path.
tail -n +"$start" "$args.raw" | sed -E '1s#^.* files/#/#; 1s#^[^/]*##' > "$args"
case ${JARS:-full} in
	core) sed -i '' -E "/^-D(fabric|loader).addMods=/s#[^=:]*/swoop-${version}[^:]*(:|$)##; /^-D(fabric|loader).addMods=/s#:\$##" "$args" ;;
	standalone) sed -i '' -E '/^-D(fabric|loader).addMods=/d; /^-Dswoop\./d' "$args" ;;
esac
grep -E '^-D(fabric|loader).addMods=|^-Dswoop\.' "$args" | sed 's#=.*/compat/#=…/compat/#' || true
java=$(head -1 "$args")
log="$out/$mode-$label.log"
gamedir=$(grep -A1 -x -- '--gameDir' "$args" | tail -1)
mkdir -p "$gamedir"
rm -f "$gamedir/swoop-shots.ack"
cd "$gamedir"
# One argument per line (arguments can contain spaces).
# The window must not take focus (keys typed into other apps would reach the game): SDL (26.x)
# reads these hints from the environment; on GLFW versions the dev build asks GLFW instead.
tail -n +2 "$args" | tr '\n' '\0' | SWOOP_MODERN_SHOTS=$mode SDL_MAC_BACKGROUND_APP=1 SDL_WINDOW_ACTIVATE_WHEN_SHOWN=0 \
	SDL_WINDOW_ACTIVATE_WHEN_RAISED=0 xargs -0 "$java" > "$log" 2>&1 &
pid=$!
seen=""
started=$(date +%s)
progress=$started
while kill -0 $pid 2>/dev/null; do
	# Stuck (a loader's warning screen, a failed join): capture what's showing and stop.
	if [ -z "${RUN_SECONDS:-}" ] && [ $(($(date +%s) - progress)) -ge "${IDLE_LIMIT:-300}" ]; then
		w=$("$tool" "$(pgrep -P $pid java || echo $pid)" || true)
		[ -n "$w" ] || w=$("$tool" $pid || true)
		[ -n "$w" ] && screencapture -x -o -l"$w" "$out/$label-stuck.png" && echo "stuck: captured $label-stuck"
		# xargs started the game: stop the game itself too, not only xargs.
		kill $(pgrep -P $pid java) $pid 2>/dev/null || true
		break
	fi
	if [ -n "${RUN_SECONDS:-}" ] && [ $(($(date +%s) - started)) -ge "$RUN_SECONDS" ]; then
		w=$("$tool" "$(pgrep -P $pid java || echo $pid)" || true)
		[ -n "$w" ] || w=$("$tool" $pid || true)
		[ -n "$w" ] && screencapture -x -o -l"$w" "$out/$label-final.png" && echo "captured $label-final"
		# xargs started the game: stop the game itself too, not only xargs.
		kill $(pgrep -P $pid java) $pid 2>/dev/null || true
		break
	fi
	# shellcheck disable=SC2013 # shot names are single words
	for name in $(grep -a -o 'SWOOP-SHOT [a-z0-9-]*' "$log" 2>/dev/null | awk '{print $2}'); do
		case " $seen " in *" $name "*) continue ;; esac
		seen="$seen $name"
		progress=$(date +%s)
		[ "$name" = "done" ] && continue
		sleep 0.4
		w=$("$tool" "$(pgrep -P $pid java || echo $pid)" || true)
		[ -n "$w" ] || w=$("$tool" $pid || true)
		[ -n "$w" ] && screencapture -x -o -l"$w" "$out/$label-$name.png" && echo "captured $label-$name"
		# The game holds each step until it sees this.
		printf '%s\n' "$name" > "$gamedir/swoop-shots.ack"
	done
	sleep 0.3
done
grep -a -E "Swoop loaded|Swoop Core loaded|ERROR|Exception" "$log" | head -20 || true
