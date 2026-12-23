#!/bin/bash
# Swoop's performance modules on 1.14.4 and 1.15.2 (Fabric): pixel check against vanilla, then the
# benchmark of vanilla, Swoop Core and the Swoop pack. Design and results: docs/perf.md
# ("1.14 and 1.15"). The 1.8.9 counterpart is scripts/perf-check.sh, the 26.4 one bench-modern.sh.
#
#   scripts/perf-check-modern.sh [--game 1.15.2] [--runs N] [--configs V,MP,P,PM] [--no-build]
#                                [--skip-pixels] [--skip-bench] [--rd 12] [--tag NAME]
#
# Configs (all Fabric Loader 0.20.1, Swoop's Java, memory and GC flags, 854x480 window, the same
# options.txt, the same benchmark jar):
#   V   vanilla: a plain Fabric instance, no mods (Swoop Core off)
#   MP  V + Swoop Core (all performance modules on); MP-<module> with only that one on, e.g.
#       MP-entityculling, MP-chunks
#   (the report compares every config with the first one listed)
#   P   the Swoop pack as the launcher installs it (Swoop, Swoop Core, LazyDFU, Dynamic FPS),
#       with the performance modules off
#   PM  P with them on: what ships
#   PF  P + FastChest (1.15.2 only; the one existing mod on Modrinth for these versions that does
#       part of the same job: chests as static block models, which loses the lid animation)
#   Any other name is an instance in SWOOP_HOME, launched by Swoop as it is.
# The pixel check renders the town in a superflat world at 8 fixed angles (dev bench, shots mode)
# with V, then MP with each module alone and all on, and fails if any differs from V in more than
# 0.05 % of pixels (scripts/perf/compare.py). The benchmark never fails: read the numbers.
#
# Never sends OS input; game windows open without focus (scripts/nofocus agent). Writes only under
# SWOOP_HOME (default .swoop-dev-perf). One game at a time.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
game=1.15.2
runs=1
configs=V,MP,P,PM
build=1
pixels=1
bench=1
rd=12
tag=run
timeout=900
limit=0.05
while [ $# -gt 0 ]; do
	case "$1" in
		--game) game=$2; shift ;;
		--runs) runs=$2; shift ;;
		--configs) configs=$2; shift ;;
		--no-build) build=0 ;;
		--skip-pixels) pixels=0 ;;
		--skip-bench) bench=0 ;;
		--rd) rd=$2; shift ;;
		--tag) tag=$2; shift ;;
		--timeout) timeout=$2; shift ;;
		*) echo "unknown option $1"; exit 2 ;;
	esac
	shift
done
case "$game" in
	1.15.2) node=1.15.2-fabric ;;
	1.14.4 | 1.14.3 | 1.14.2 | 1.14.1) node=1.14.4-fabric ;;
	*) echo "The performance modules' Fabric builds cover 1.14.1-1.14.4 and 1.15.2"; exit 2 ;;
esac

export SWOOP_HOME=${SWOOP_HOME:-$root/.swoop-dev-perf}
cli=$root/target/debug/swoop-cli
work=$SWOOP_HOME/perf-$game
results=$work/results
shots=$work/shots
mkdir -p "$results" "$shots"

if [ "$build" = 1 ]; then
	echo "» Building $node (dev) and the launcher"
	(cd "$root/mods/modern" && JAVA_HOME=${SWOOP_JDK25:-$(/usr/libexec/java_home -v 25)} ./gradlew -q --max-workers=4 ":$node:build")
	(cd "$root" && cargo build -q -p swoop-cli)
fi
# Frozen copies: a rebuild during the runs must not change the jars between configs.
cp "$root/mods/modern/build/libs/swoop-bench-$node.jar" "$work/swoop-bench.jar"
cp "$root/mods/modern/build/libs/swoop-core-$node.jar" "$work/swoop-core.jar"
if [ ! -f "$SWOOP_HOME/libnofocus.dylib" ]; then
	"$root/scripts/nofocus/build.sh" "$SWOOP_HOME/libnofocus.dylib" > /dev/null
fi

# Instances (once): plain Fabric, and the Swoop pack.
vanilla="Vanilla-$game"
pack="Swoop-$game"
if [ ! -d "$SWOOP_HOME/instances/$vanilla" ]; then
	echo "» Making a plain Fabric $game instance"
	"$cli" new "$vanilla" "$game" --loader fabric > /dev/null
fi
"$cli" core "$vanilla" off > /dev/null
if [ ! -d "$SWOOP_HOME/instances/$pack" ]; then
	echo "» Installing the Swoop pack for $game"
	"$cli" pack install "$game" --loader fabric --name "$pack" > /dev/null
fi
if [[ ",$configs," == *",PF,"* ]] && [ ! -d "$SWOOP_HOME/instances/$pack-fastchest" ]; then
	echo "» Copying the pack and adding FastChest"
	"$cli" instance copy "$pack" "$pack-fastchest" > /dev/null
	"$cli" mods add "$pack-fastchest" fastchest > /dev/null
fi

options() {
	printf '%s\n' "version:2230" "renderDistance:$rd" "maxFps:260" "enableVsync:false" "fullscreen:false" \
		"fancyGraphics:true" "ao:2" "renderClouds:false" "guiScale:0" "particles:0" "entityShadows:true" \
		"mipmapLevels:4" "pauseOnLostFocus:false" "tutorialStep:none" "skipMultiplayerWarning:true" "lang:en_us" \
		"gamma:0.0" "fov:0.0" "bobView:true" "soundCategory_master:0.0"
}
# Dynamic FPS (in the pack) caps unfocused windows; the benchmark window is never focused.
dynamic_fps='{"idle":{"condition":"none"},"battery_tracker":{"notifications":false},"download_natives":false,"states":{"hovered":{"frame_rate_target":-1},"unfocused":{"frame_rate_target":-1},"invisible":{"frame_rate_target":-1}}}'

# launch_args <config>: the launch command, one item per line (java first), in $work/.args.
launch_args() {
	local inst core=0
	case "$1" in
		V) inst=$vanilla ;;
		MP | MP-*) inst=$vanilla; core=1 ;;
		P | PM) inst=$pack; core=1 ;;
		PF) inst=$pack-fastchest; core=1 ;;
		*) inst=$1 ;;
	esac
	"$cli" launch "$game" --instance "$inst" --name Bench --print-args | tr '\r' '\n' > "$work/.args.raw"
	local start
	start=$(grep -n '/bin/java$' "$work/.args.raw" | head -1 | cut -d: -f1)
	tail -n +"$start" "$work/.args.raw" | sed -E '1s#^.* files/#/#; 1s#^[^/]*##' > "$work/.args"
	# The launcher's own Swoop Core goes; the frozen dev copy is added where wanted.
	sed -i '' -E '/^-Dfabric.addMods=/s#[^=:]*/swoop-core-[^:]*(:|$)##; /^-Dfabric.addMods=/s#:$##; /^-Dfabric.addMods=$/d' "$work/.args"
	local add=$work/swoop-bench.jar
	[ "$core" = 1 ] && add="$add:$work/swoop-core.jar"
	if grep -q '^-Dfabric.addMods=' "$work/.args"; then
		sed -i '' "s#^-Dfabric.addMods=.*#&:$add#" "$work/.args"
	else
		sed -i '' "1a\\
-Dfabric.addMods=$add
" "$work/.args"
	fi
	printf '%s\n' --width 854 --height 480 >> "$work/.args"
	# BENCH_JVM_ARGS (space-separated) goes right after java, e.g. a JFR recording for profiling.
	if [ -n "${BENCH_JVM_ARGS:-}" ]; then
		{ head -1 "$work/.args"; for a in $BENCH_JVM_ARGS; do echo "$a"; done; tail -n +2 "$work/.args"; } > "$work/.args.x"
		mv "$work/.args.x" "$work/.args"
	fi
}

# run <config> <label> [SWOOP_PERF] [mode]: one game, waits for it, copies its result.
run() {
	local config=$1 label=$2 perf_override=${3:-} mode=${4:-bench}
	launch_args "$config"
	local gamedir
	gamedir=$(grep -A1 -x -- '--gameDir' "$work/.args" | tail -1)
	options > "$gamedir/options.txt"
	mkdir -p "$gamedir/config"
	echo "$dynamic_fps" > "$gamedir/config/dynamic_fps.json"
	rm -rf "$gamedir/saves/swoop-bench" "$gamedir/swoop-bench/$label.json"
	rm -f "$gamedir"/screenshots/bench-"$label"-*.png
	cp "$work/.args" "$results/$label.args"
	local args=()
	while IFS= read -r line; do args+=("$line"); done < "$work/.args"
	local java=${args[0]}
	echo "  $label ($config${perf_override:+, SWOOP_PERF=$perf_override}) starting, load $(sysctl -n vm.loadavg | awk '{print $2}')"
	(cd "$gamedir" && if [ -n "$perf_override" ]; then export SWOOP_PERF=$perf_override; else unset SWOOP_PERF; fi &&
		SWOOP_BENCH=$label SWOOP_BENCH_CONFIG=$config SWOOP_BENCH_RD=$rd SWOOP_BENCH_MODE=$mode \
		exec "$java" "-agentpath:$SWOOP_HOME/libnofocus.dylib" "${args[@]:1}" > "$results/$label.log" 2>&1) &
	local pid=$! waited=0
	while kill -0 $pid 2>/dev/null; do
		sleep 2
		waited=$((waited + 2))
		if [ $waited -gt "$timeout" ]; then
			kill $pid 2>/dev/null || true
			echo "  $label timed out after ${timeout}s"
			return 1
		fi
	done
	if [ ! -f "$gamedir/swoop-bench/$label.json" ]; then
		echo "  $label produced no result; see $results/$label.log"
		return 1
	fi
	cp "$gamedir/swoop-bench/$label.json" "$results/$label.json"
	if [ "$mode" = shots ]; then
		cp "$gamedir"/screenshots/bench-"$label"-*.png "$shots/" 2>/dev/null || true
		python3 -c 'import json,sys; print("    shots:", json.load(open(sys.argv[1]))["shots"])' "$results/$label.json"
		return 0
	fi
	python3 - "$results/$label.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))
w, t = r.get("world") or {}, r.get("terrain") or {}
print(f"    town {w.get('avg_fps', 0):.0f} fps (1% {w.get('low1_fps', 0):.0f}, cpu {w.get('cpu_ms_frame', 0):.2f} ms/f) | "
      f"terrain {t.get('avg_fps', 0):.0f} fps | chunks {r['chunks_ms']} ms | startup {r['startup_ms']} ms | load {r['load_avg']}")
PY
}

failed=0
if [ "$pixels" = 1 ]; then
	echo "» Pixel check ($game): vanilla against Swoop Core, 8 angles, limit $limit %"
	base="$tag-px-V"
	run V "$base" "" shots || failed=1
	for only in perf.entityculling perf.chunks all; do
		label="$tag-px-${only#perf.}"
		ok=0
		for attempt in 1 2; do
			run MP "$label" "$only" shots || continue
			if python3 "$root/scripts/perf/compare.py" "$shots" "$base" "$label" "$limit"; then
				ok=1
				break
			fi
			echo "  $label differs; running it once more"
		done
		[ "$ok" = 1 ] || failed=1
	done
	[ "$failed" = 0 ] && echo "» Pixel check passed" || echo "✗ Pixel check failed (diff images in $shots)"
fi

if [ "$bench" = 1 ]; then
	IFS=, read -r -a list <<< "$configs"
	labels=()
	echo "» Benchmark ($game): configs ${list[*]}, $runs round(s), render distance $rd (results in $results)"
	for n in $(seq 1 "$runs"); do
		k=${#list[@]}
		for i in $(seq 0 $((k - 1))); do
			c=${list[$(((i + n - 1) % k))]}
			label="$tag-$c-$n"
			only=""
			case "$c" in MP-*) only="perf.${c#MP-}" ;; P | PF) only=none ;; MP | PM) only=all ;; esac
			run "$c" "$label" "$only" || true
			labels+=("$label")
		done
	done
	python3 "$root/scripts/perf/report_modern.py" --base "${list[0]}" "$results" "${labels[@]}"
fi
exit $failed
