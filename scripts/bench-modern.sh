#!/bin/bash
# Modern (26.4 Fabric) benchmark: the Swoop pack against Fabulously Optimized as Prism launches
# it, with the same scene, settings and benchmark jar. Design and results: docs/bench-modern.md.
#
#   scripts/bench-modern.sh [--runs N] [--configs A,B,C] [--no-build] [--rd 12] [--tag NAME]
#                           [--game 26.4]
#
# Configs (all on Minecraft 26.4, Fabric Loader 0.20.1, 854x480 window, the same options.txt):
#   A  Swoop pack (Swoop + Swoop Core + roles.json performance set), launched the way Swoop
#      launches it (Swoop's Java, memory and GC flags).
#   B  Fabulously Optimized 16.0.0-alpha.2, launched with Prism's settings for the user's "26.4"
#      instance: Prism's Java binary, Prism's heap and JVM arguments (read from Prism's config,
#      read-only), no Swoop Core. Prism itself is not used (see the docs).
#   C  The same FO instance launched by Swoop (Swoop's Java, memory and GC flags), no Swoop Core.
#      B vs C isolates the launcher's JVM tuning; A vs C isolates the mod set.
#   O  The OneClient modpack (Polyfrost, Modrinth QhX1nx34) with OneClient's launcher's JVM flags and
#      default heap, on Swoop's Java. For 26.4.1: --game 26.4.1 --configs A,O.
#   O-name is an instance (a copy of OneClient with a mod taken out, say) launched the way O is.
#   A name with +new (M-slip+new) uses Swoop's jars from mods/modern/build/libs instead of the ones
#      the launcher bundles: an old and a new build side by side. Can be followed by +coh.
#   A name with +bare leaves Swoop and Swoop Core out: what the client itself costs.
#   A name with +coh (A+coh) is that config with -XX:+UseCompactObjectHeaders.
#   Any other name is an instance in SWOOP_HOME launched by Swoop, for trying a change (e.g. a
#   copy of "Swoop" with one more mod): --configs A,Swoop-plus-x
# Every run loads the dev-only swoop-bench jar (mods/modern/src/bench), which drives the scene and
# writes the JSON. Runs alternate configs and rotate the order each round.
#
# Never sends OS input; game windows open without focus (SDL hints + scripts/nofocus agent).
# Writes only under SWOOP_HOME (default .swoop-dev-bench); never writes to Prism's folder.
# Results: $SWOOP_HOME/bench/results/<tag>-<config>-<n>.json (+ .log), summary printed at the end.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
runs=3
configs=A,B,C
build=1
rd=12
tag=run
game=26.4
timeout=900
while [ $# -gt 0 ]; do
	case "$1" in
		--runs) runs=$2; shift ;;
		--configs) configs=$2; shift ;;
		--no-build) build=0 ;;
		--rd) rd=$2; shift ;;
		--tag) tag=$2; shift ;;
		--timeout) timeout=$2; shift ;;
		--game) game=$2; shift ;;
		*) echo "unknown option $1"; exit 2 ;;
	esac
	shift
done

export SWOOP_HOME=${SWOOP_HOME:-$root/.swoop-dev-bench}
cli=$root/target/debug/swoop-cli
bench=$SWOOP_HOME/bench
results=$bench/results
mkdir -p "$results"
prism=${PRISM_DIR:-$HOME/Library/Application Support/PrismLauncher}
prism_instance=${PRISM_INSTANCE:-26.4}
fo_url=https://cdn.modrinth.com/data/1KVo5zza/versions/E3pH7c0V/Fabulously.Optimized-v16.0.0-alpha.2-mr.1.mrpack

oneclient_url=https://cdn.modrinth.com/data/QhX1nx34/versions/uDQDaf4M/oneclient-26.4.1-fabric.mrpack
wants() { case ",$configs," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }

if [ "$build" = 1 ]; then
	echo "» Building the bench jar and the launcher"
	(cd "$root/mods/modern" && JAVA_HOME=${SWOOP_JDK25:-$(/usr/libexec/java_home -v 25)} ./gradlew -q :26.4.1-fabric:build)
	(cd "$root" && cargo build -q -p swoop-cli)
fi
# Frozen copy: a rebuild during the runs must not change the jar between configs.
cp "$root/mods/modern/build/libs/swoop-bench-26.4.1-fabric.jar" "$bench/swoop-bench.jar"
mkdir -p "$bench/new"
cp "$root/mods/modern/build/libs/swoop-$game-fabric.jar" "$root/mods/modern/build/libs/swoop-core-$game-fabric.jar" "$bench/new/" 2>/dev/null || true
if [ ! -f "$bench/libnofocus.dylib" ]; then
	"$root/scripts/nofocus/build.sh" "$bench/libnofocus.dylib" > /dev/null
fi

# Instances (once): the Swoop pack, and FO imported from Modrinth with Swoop Core off.
if [ ! -d "$SWOOP_HOME/instances/Swoop" ]; then
	echo "» Installing the Swoop pack for $game"
	"$cli" pack install "$game" --name Swoop > /dev/null
fi
if wants B || wants C; then
	if [ ! -d "$SWOOP_HOME/instances/FO" ]; then
		echo "» Importing Fabulously Optimized 16.0.0-alpha.2"
		"$cli" import --yes --name FO "$fo_url" > /dev/null
	fi
	"$cli" core FO off > /dev/null
fi
if wants O; then
	if [ ! -d "$SWOOP_HOME/instances/OneClient" ]; then
		echo "» Importing OneClient for 26.4.1"
		"$cli" import --yes --name OneClient "$oneclient_url" > /dev/null
	fi
	"$cli" core OneClient off > /dev/null
fi

# Settings: the player's own options.txt from the Prism instance (copied, never modified there),
# with the benchmark's fixed values on top. Without Prism: FO's defaults, else the game's own.
base=$bench/options-base.txt
if [ ! -f "$base" ]; then
	if [ -f "$prism/instances/$prism_instance/minecraft/options.txt" ]; then
		cp "$prism/instances/$prism_instance/minecraft/options.txt" "$base"
	elif [ -f "$SWOOP_HOME/instances/FO/config/modpack_defaults/options.txt" ]; then
		cp "$SWOOP_HOME/instances/FO/config/modpack_defaults/options.txt" "$base"
	else
		: > "$base"
	fi
fi
options_for_run() {
	# Unlimited frame rate, no vsync, fixed render distance, windowed, muted; everything else as the player has it.
	grep -v -E '^(renderDistance|maxFps|enableVsync|fullscreen|overrideWidth|overrideHeight|onboardAccessibility|soundCategory_master):' "$base" || true
	printf 'renderDistance:%s\nmaxFps:260\nenableVsync:false\nfullscreen:false\noverrideWidth:0\noverrideHeight:0\nonboardAccessibility:false\nsoundCategory_master:0.0\n' "$rd"
}
# Dynamic FPS (in both packs) caps unfocused windows; the benchmark window is never focused, so
# make every state behave as focused play would.
dynamic_fps='{"idle":{"condition":"none"},"battery_tracker":{"notifications":false},"download_natives":false,"states":{"hovered":{"frame_rate_target":-1},"unfocused":{"frame_rate_target":-1},"invisible":{"frame_rate_target":-1},"unplugged":{"frame_rate_target":-1}}}'

# Prism's launch settings for the instance (instance.cfg overrides, else prismlauncher.cfg, else
# Prism's defaults), read-only.
cfg() { # cfg <file> <key>
	[ -f "$1" ] && grep -E "^$2=" "$1" | head -1 | cut -d= -f2- || true
}
prism_setting() { # prism_setting <key> <override flag> <default>
	local v=""
	if [ "$(cfg "$prism/instances/$prism_instance/instance.cfg" "$2")" = true ]; then
		v=$(cfg "$prism/instances/$prism_instance/instance.cfg" "$1")
	fi
	[ -n "$v" ] || v=$(cfg "$prism/prismlauncher.cfg" "$1")
	echo "${v:-$3}"
}
prism_java=$(prism_setting JavaPath OverrideJavaLocation "")
prism_min=$(prism_setting MinMemAlloc OverrideMemory 512)
prism_max=$(prism_setting MaxMemAlloc OverrideMemory 4096)
prism_jvm=$(prism_setting JvmArgs OverrideJavaArgs "")

# launch_args <config>: the launch command, one item per line (java first).
launch_args() {
	local inst=${1%%+*}
	case "$inst" in A) inst=Swoop ;; B | C) inst=FO ;; O) inst=OneClient ;; esac
	"$cli" launch "$game" --instance "$inst" --name Bench --print-args | tr '\r' '\n' > "$bench/.args.raw"
	local start
	start=$(grep -n '/bin/java$' "$bench/.args.raw" | head -1 | cut -d: -f1)
	tail -n +"$start" "$bench/.args.raw" | sed -E '1s#^.* files/#/#; 1s#^[^/]*##' > "$bench/.args"
	if [ "$1" = B ]; then
		# Prism: its Java, its heap, no GC flags (G1 by default), no Swoop properties. Mojang's own
		# JVM arguments for the version (-XstartOnFirstThread, StackShadowPages, ...) stay: Prism passes them too.
		[ -x "$prism_java" ] || { echo "✗ Prism's Java not found ($prism_java)"; exit 1; }
		{
			echo "$prism_java"
			echo "-Duser.language=en"
			echo "-Xms${prism_min}m"
			echo "-Xmx${prism_max}m"
			for a in $prism_jvm; do echo "$a"; done
			tail -n +2 "$bench/.args" | grep -v -E '^-Xm[sx]|^-Xdock:|^-Dswoop\.|^-Dapple\.awt|^-XX:\+UnlockExperimentalVMOptions$|^-XX:\+UseG1GC$|^-XX:G1|^-XX:MaxGCPauseMillis' |
				sed -e 's/^-Dminecraft.launcher.brand=.*/-Dminecraft.launcher.brand=PrismLauncher/'
		} > "$bench/.args.b"
		mv "$bench/.args.b" "$bench/.args"
	fi
	if [[ "$1" = O || "$1" = O-* ]]; then
		# OneClient's launcher (oneclient_mc/src/arguments.rs, 2.16.0) on Java 25: G1, or ZGC only from
		# 12 cores with an 8 GB heap. The heap is its default for 16 GB and more.
		{
			head -1 "$bench/.args"
			printf '%s\n' -Xms512M -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=50 \
				-XX:+ExplicitGCInvokesConcurrent -XX:+UseCompactObjectHeaders \
				--add-modules=jdk.incubator.vector "-Xmx${ONECLIENT_HEAP:-4096}M"
			tail -n +2 "$bench/.args" | grep -v -E '^-Xm[sx]|^-XX:\+UnlockExperimentalVMOptions$|^-XX:\+UseG1GC$|^-XX:G1|^-XX:MaxGCPauseMillis'
		} > "$bench/.args.o"
		mv "$bench/.args.o" "$bench/.args"
	fi
	case "$1" in
		*+new*) sed -i '' -E "s#[^:=]*/compat/(swoop(-core)?-$game)-[^:/]*\.jar#$bench/new/\1-fabric.jar#g" "$bench/.args" ;;
	esac
	case "$1" in
		*+bare*) sed -i '' '/^-Dfabric.addMods=/d' "$bench/.args" ;;
	esac
	case "$1" in
		*+coh) sed -i '' '1a\
-XX:+UseCompactObjectHeaders
' "$bench/.args" ;;
	esac
	# The bench jar next to whatever the launcher injects.
	if grep -q '^-Dfabric.addMods=' "$bench/.args"; then
		sed -i '' "s#^-Dfabric.addMods=.*#&:$bench/swoop-bench.jar#" "$bench/.args"
	else
		sed -i '' "1a\\
-Dfabric.addMods=$bench/swoop-bench.jar
" "$bench/.args"
	fi
	printf '%s\n' --width 854 --height 480 >> "$bench/.args"
	# BENCH_JVM_ARGS (space-separated) goes right after java, e.g. a JFR recording for profiling.
	if [ -n "${BENCH_JVM_ARGS:-}" ]; then
		{ head -1 "$bench/.args"; for a in $BENCH_JVM_ARGS; do echo "$a"; done; tail -n +2 "$bench/.args"; } > "$bench/.args.x"
		mv "$bench/.args.x" "$bench/.args"
	fi
}

# run <config> <label>
run() {
	local config=$1 label=$2
	launch_args "$config"
	local gamedir
	gamedir=$(grep -A1 -x -- '--gameDir' "$bench/.args" | tail -1)
	options_for_run > "$gamedir/options.txt"
	mkdir -p "$gamedir/config"
	echo "$dynamic_fps" > "$gamedir/config/dynamic_fps.json"
	# Polydium makes 260 a real limit (1500 is its unlimited) and keeps the setting in its own file.
	local fps_limit=260
	if compgen -G "$gamedir/mods/polydium-*.jar" > /dev/null; then
		fps_limit=1500
		echo unlimited > "$gamedir/config/fpslimit.txt"
	fi
	rm -rf "$gamedir/saves/swoop-bench" "$gamedir/swoop-bench/$label.json"
	cp "$bench/.args" "$results/$label.args"
	local args=()
	while IFS= read -r line; do args+=("$line"); done < "$bench/.args"
	local java=${args[0]}
	local load
	load=$(sysctl -n vm.loadavg | awk '{print $2}')
	echo "  $label ($config) starting, load $load"
	# BENCH_WRAP (space-separated): a command the game runs under. "taskpolicy -c background" keeps it
	# on the efficiency cores, which makes the scene CPU-bound: closer to a slow PC than to this Mac.
	local wrap=()
	[ -n "${BENCH_WRAP:-}" ] && read -r -a wrap <<< "$BENCH_WRAP"
	(cd "$gamedir" && SWOOP_BENCH=$label SWOOP_BENCH_CONFIG=$config SWOOP_BENCH_RD=$rd SWOOP_BENCH_FPS_LIMIT=$fps_limit \
		SDL_MAC_BACKGROUND_APP=1 SDL_WINDOW_ACTIVATE_WHEN_SHOWN=0 SDL_WINDOW_ACTIVATE_WHEN_RAISED=0 \
		exec ${wrap[@]+"${wrap[@]}"} "$java" "-agentpath:$bench/libnofocus.dylib" "${args[@]:1}" > "$results/$label.log" 2>&1) &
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
	python3 - "$results/$label.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))
w, t = r.get("world") or {}, r.get("terrain") or {}
print(f"    town {w.get('avg_fps', 0):.0f} fps (1% {w.get('low1_fps', 0):.0f}, cpu {w.get('cpu_ms_frame', 0):.2f} ms/f) | "
      f"terrain {t.get('avg_fps', 0):.0f} fps | chunks {r['chunks_ms']} ms | startup {r['startup_ms']} ms | load {r['load_avg']}")
PY
}

IFS=, read -r -a list <<< "$configs"
# A sleeping display holds frames back; keep it on while this script runs (macOS).
if command -v caffeinate > /dev/null; then caffeinate -d -i -w $$ & fi
labels=()
echo "» Benchmark: configs ${list[*]}, $runs round(s), render distance $rd (results in $results)"
wants B && echo "  Prism settings for B: java $prism_java, -Xms${prism_min}m -Xmx${prism_max}m${prism_jvm:+, $prism_jvm}" || true
for n in $(seq 1 "$runs"); do
	# Rotate the order each round (A B C, B C A, C A B) so no config always runs first.
	k=${#list[@]}
	for i in $(seq 0 $((k - 1))); do
		c=${list[$(((i + n - 1) % k))]}
		label="$tag-$c-$n"
		run "$c" "$label" || true
		labels+=("$label")
	done
done
base_config=${list[0]}
wants B && base_config=B
python3 "$root/scripts/perf/report_modern.py" --base "$base_config" "$results" "${labels[@]}"
