#!/bin/bash
# Swoop performance check (1.7.10 to 1.12.2; see --node and --game): one command for CI and releases.
#
#   scripts/perf-check.sh [--no-build] [--jar PATH] [--skip-bench] [--skip-pixels] [--runs N]
#                         [--threshold PCT] [--scene town|terrain] [--compare SPEC] [--lifecycle]
#                         [--only MODULES] [--node VERSION] [--game VERSION] [--loader forge]
#                         [--with JARS] [--alone]
#
# The jar under test is Swoop Core (swoop-core-<node>.jar, with the performance modules and the
# renderer; --node picks the build, mods/swoop-<node>, default 1.8.9). It runs next to Swoop
# from the same folder, as the launcher installs them, or with --alone on
# its own (as in another launcher's instance). --loader forge runs the Forge jars instead (copied
# into the instance's mods folder). --with adds other mods (comma-separated jars) to every run:
# with "--with <their jars> --skip-pixels", the "off" runs measure those mods against the same
# scene (docs/perf.md, "Against other mods").
#
# 1. Pixel check (the gate): renders the same fixed scene (seed, spot, time, weather, mobs,
#    chests on a superflat world; random ticks off, every chunk's light checks finished, each
#    angle shot twice and kept only when both frames match) with every perf module off, with each module on by itself, and with all of them on,
#    screenshots it at 8 angles, and fails if any run differs from "all off" by more than
#    PCT % of pixels (default 0.05). Optimisations must not change what's on screen.
# 2. Benchmark (report): all modules off vs on, N runs each (default 1), FPS, 1% lows, frame
#    times, chunk build time, startup, allocation rate and retained heap. Never fails the build;
#    frame rates on shared machines are noisy. See docs/perf.md.
#
# Needs a display (the game opens a window), Java 21 for Gradle, Rust, python3 + Pillow.
# Results: $SWOOP_HOME/instances/1.8.9/swoop-bench/ (default SWOOP_HOME: .swoop-dev-perfcheck).
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
build=1
bench=1
runs=1
threshold=0.05
pixels=1
scene=town
compare=
lifecycle=0
only=
built=
alone=0
offonly=0
# The build under test (mods/swoop-<node>), and the Minecraft version to run it on (the 1.8.9
# jars also cover 1.8.2-1.8.8; docs/legacy-versions.md).
node=
mc=
loader=legacy-fabric
with=
while [ $# -gt 0 ]; do
	case "$1" in
		--no-build) build=0 ;;
		--skip-bench) bench=0 ;;
		--skip-pixels) pixels=0 ;;
		--scene) scene=$2; shift ;;
		# Benchmark a third configuration too, e.g. "perf.entityculling,perf.chunks,perf.memory"
		# (the modules before perf.renderer) between "off" and "all on".
		--compare) compare=$2; shift ;;
		# Put perf.renderer through render distance changes, reloads and toggles; fails on GL
		# errors or buffers left behind (docs/perf.md).
		--lifecycle) lifecycle=1 ;;
		# Pixel-check only these modules (space or comma separated) plus "all".
		--only) only=$(echo "$2" | tr ',' ' '); shift ;;
		--game) mc=$2; shift ;;
		--node) node=$2; shift ;;
		--loader) loader=$2; shift ;;
		--with) with=$(echo "$2" | tr ',' ' '); shift ;;
		--runs) runs=$2; shift ;;
		--threshold) threshold=$2; shift ;;
		--jar) built=$2; build=0; shift ;;
		# Swoop Core by itself, without Swoop.
		--alone) alone=1 ;;
		# Benchmark only with the modules off (with --with: those mods by themselves).
		--off-only) offonly=1 ;;
		*) echo "unknown option $1"; exit 2 ;;
	esac
	shift
done

# The build: --node, or the one for --game (the 1.8.9 jars cover 1.8.2-1.8.9; default 1.8.9).
if [ -z "$node" ]; then
	case "${mc:-1.8.9}" in
		1.8.[2-9]) node=1.8.9 ;;
		*) node=${mc:-1.8.9} ;;
	esac
fi
mc=${mc:-$node}
suffix=
[ "$loader" = forge ] && suffix=-forge
export SWOOP_HOME=${SWOOP_HOME:-$root/.swoop-dev-perfcheck}
instance=$mc
[ "$loader" = forge ] && instance=$mc-forge
game=$SWOOP_HOME/instances/$instance
results=$game/swoop-bench
shots=$game/screenshots
name=PerfCheck

if [ "$build" = 1 ]; then
	echo "» Building the mod and the launcher"
	(cd "$root/mods" && JAVA_HOME=${JAVA_HOME:-$(/usr/libexec/java_home -v 21 2>/dev/null || echo "$JAVA_HOME")} ./gradlew -q ":swoop-$node:build")
	(cd "$root" && cargo build -q -p swoop-cli)
fi
# The mod is two jars: Swoop Core (the perf modules live here) and Swoop (left out with --alone).
built=${built:-$root/mods/swoop-$node/build/split/swoop-core-$node$suffix.jar}
built_full=$(dirname "$built")/swoop-$node$suffix.jar
cli=$root/target/debug/swoop-cli

echo "» Installing Minecraft $mc into $SWOOP_HOME"
"$cli" install "$mc" --loader "$loader" > /dev/null
# The launcher's exact command (one item per line: arguments can contain spaces), with the
# mod jar under test swapped in. Progress lines come first; the command starts at the java binary.
cmd=()
while IFS= read -r line; do cmd+=("$line"); done < <("$cli" launch "$mc" --loader "$loader" --name "$name" --instance "$instance" --print-args | sed -n '/\/bin\/java\(\.exe\)\{0,1\}$/,$p')
[ ${#cmd[@]} -gt 1 ] || { echo "✗ Could not get the launch command from swoop-cli"; exit 1; }
java=${cmd[0]}
args=("${cmd[@]:1}")
# macOS: the game window never becomes the active app (it can't catch anyone's keys or clicks).
[ "$(uname)" = Darwin ] && args=(-Dapple.awt.UIElement=true "${args[@]}")
for i in "${!args[@]}"; do
	case "${args[$i]}" in -Dfabric.addMods=*)
		# Keep the launcher's other injected mods; replace its copies of Swoop's jars with ours.
		mods=${args[$i]#-Dfabric.addMods=}
		kept=$(echo "$mods" | tr ':' '\n' | grep -Ev '/swoop-(core-)?[0-9][0-9.]*-' | paste -sd: - || true)
		if [ "$alone" = 0 ] && [ -f "$built_full" ]; then
			kept="${kept:+$kept:}@FULL@"
		fi
		for w in $with; do kept="${kept:+$kept:}$w"; done
		args[$i]="-Dfabric.addMods=${kept:+$kept:}@JAR@" ;;
	esac
done
mkdir -p "$results" "$shots"
# Test a frozen copy: a rebuild during the check must not change the jar between runs.
jar=$results/swoop-core-under-test.jar
full=$results/swoop-under-test.jar
cp "$built" "$jar"
[ -f "$built_full" ] && cp "$built_full" "$full"
# No tutorial hints (1.12's toasts would show in the shots; older versions ignore the line).
touch "$game/options.txt"
grep -v '^tutorialStep:' "$game/options.txt" > "$game/options.txt.new" || true
echo "tutorialStep:none" >> "$game/options.txt.new"
mv "$game/options.txt.new" "$game/options.txt"
# Forge has no addMods: the jars under test (and --with mods) go in the instance's mods folder.
if [ "$loader" = forge ]; then
	mkdir -p "$game/mods"
	rm -f "$game"/mods/*.jar # the check's own instance: only this run's jars
	cp "$jar" "$game/mods/swoop-core-under-test.jar"
	if [ "$alone" = 0 ]; then
		cp "$full" "$game/mods/swoop-under-test.jar"
	fi
	for w in $with; do cp "$w" "$game/mods/"; done
fi

# run <label> <perf modules> <mode: shots|full>
run() {
	local label=$1 perf=$2 mode=$3
	rm -f "$results/$label.json" "$shots"/bench-"$label"-*.png
	local run_args=("${args[@]//@JAR@/$jar}")
	run_args=("${run_args[@]//@FULL@/$full}")
	(cd "$game" && SWOOP_BENCH=$label SWOOP_PERF=$perf SWOOP_BENCH_MODE=$mode SWOOP_BENCH_SCENE=$scene "$java" "${run_args[@]}" > "$results/$label.log" 2>&1) &
	local pid=$! waited=0
	while kill -0 $pid 2>/dev/null; do
		sleep 1
		waited=$((waited + 1))
		if [ $waited -gt 600 ]; then kill $pid; echo "  $label timed out"; return 1; fi
	done
	if [ ! -f "$results/$label.json" ]; then
		echo "  $label produced no result; see $results/$label.log"
		return 1
	fi
	# Each angle is shot twice and must match; an angle that never settled makes the run useless.
	if [ "$mode" = shots ] && grep -q "UNSTABLE" "$results/$label.log"; then
		echo "  $label: the scene kept changing at some angle; see $results/$label.log"
		return 1
	fi
}

failed=0
if [ "$pixels" = 1 ]; then
echo "» Pixel check (limit $threshold% of pixels, $scene scene)"
run px-none none shots || { echo "✗ The baseline run failed"; exit 1; }
modules=$(cat "$results/modules.txt")
all=$(echo $modules | tr ' ' ',')
for spec in ${only:-$modules} all; do
	perf=$spec
	[ "$spec" = all ] && perf=$all
	# One retry: on a desktop the game window can catch someone's clicks or keys mid-run.
	ok=0
	for attempt in 1 2; do
		if run "px-$spec" "$perf" shots && python3 "$root/scripts/perf/compare.py" "$shots" px-none "px-$spec" "$threshold"; then
			ok=1
			break
		fi
		[ $attempt = 1 ] && echo "  retrying px-$spec once"
	done
	[ $ok = 1 ] || failed=1
done
fi

if [ "$lifecycle" = 1 ]; then
	echo "» Renderer lifecycle"
	if run lifecycle all lifecycle && grep -q "lifecycle PASS" "$results/lifecycle.log"; then
		grep -o "lifecycle [^]]*" "$results/lifecycle.log" | sed 's/^/  /'
	else
		grep -o "lifecycle [^]]*" "$results/lifecycle.log" | sed 's/^/  /'
		echo "✗ Renderer lifecycle failed"
		failed=1
	fi
fi

if [ "$bench" = 1 ]; then
	all=${all:-all}
	echo "» Benchmark ($runs run(s) each, $scene scene)"
	labels=()
	for n in $(seq 1 "$runs"); do
		run "bench-off-$n" none full || true
		if [ -n "$compare" ]; then
			run "bench-cmp-$n" "$compare" full || true
			labels+=("bench-cmp-$n")
		fi
		if [ "$offonly" = 0 ]; then
			run "bench-on-$n" "$all" full || true
			labels+=("bench-on-$n")
		fi
	done
	python3 "$root/scripts/perf/report.py" "$results" bench-off-1 ${labels[@]+"${labels[@]}"}
fi

if [ "$failed" = 1 ]; then
	echo "✗ Pixel check failed: a perf module changes what's on screen (diff images in $shots)"
	exit 1
fi
echo "✓ Pixel check passed"
