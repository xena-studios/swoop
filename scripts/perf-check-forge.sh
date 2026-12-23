#!/bin/bash
# Swoop's performance modules on Forge 1.17.1 and 1.20.3 to 26.4.1: pixel check against vanilla Forge, then
# the benchmark of vanilla Forge, the existing Forge performance mods and Swoop Core. Design
# and results: docs/perf.md ("Forge 1.17.1 and 1.20.3 to 26.4.1"). The Fabric 1.14/1.15
# counterpart is scripts/perf-check-modern.sh.
#
#   scripts/perf-check-forge.sh --game 1.21.11 [--runs N] [--configs V,MP,E,EMP] [--mods a,b]
#                               [--no-build] [--skip-pixels] [--skip-bench] [--rd 12] [--tag NAME]
#   scripts/perf-check-forge.sh --game 1.21.11 --walk [--with-core]   # settings walk, then culling in the town
#
# The scene is the 1.14/1.15 benchmark's town, built by this script on a vanilla dedicated server
# of the same version (offline, port 25650 + n, fixed seed; superflat for the pixel check) through
# the server console before the game joins. The game joins it straight from the launcher
# (`swoop-cli launch --server`), and the dev build of Swoop Core (ServerBench) pins the
# camera, waits for the town and measures. Every config carries that same dev jar; SWOOP_PERF
# turns its performance modules on or off.
#
# Configs (Forge from the launcher, Swoop's Java, memory and GC flags, 854x480, the same
# options.txt):
#   V    vanilla Forge (Swoop Core off) + the dev jar with every module off
#   MP   V with the performance modules on; MP-<module> with only that one on
#   E    V + the existing mods for this version (--mods: Modrinth slugs, or jar URLs)
#   EMP  E with the modules on as well (they stand aside where they overlap)
#   C    V + tr7zw's Entity Culling alone (Modrinth's build for this version), the modules off
#   P, PM  the Swoop pack as the launcher installs it, without and with the modules on
# The report compares every config with the first one listed.
#
# Never sends OS input; game windows open without focus (scripts/nofocus agent). Writes only under
# SWOOP_HOME (default .swoop-dev-perf-forge). One game at a time.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
game=""
runs=1
configs=V,MP
mods=""
build=1
pixels=1
bench=1
walk=0
with_core=0
rd=12
tag=run
timeout=900
limit=0.05
port_base=25650
while [ $# -gt 0 ]; do
	case "$1" in
		--game) game=$2; shift ;;
		--runs) runs=$2; shift ;;
		--configs) configs=$2; shift ;;
		--mods) mods=$2; shift ;;
		--no-build) build=0 ;;
		--skip-pixels) pixels=0 ;;
		--skip-bench) bench=0 ;;
		--walk) walk=1; pixels=0; bench=0 ;;
		--with-core) with_core=1 ;;
		--rd) rd=$2; shift ;;
		--tag) tag=$2; shift ;;
		--timeout) timeout=$2; shift ;;
		--port) port_base=$2; shift ;;
		*) echo "unknown option $1"; exit 2 ;;
	esac
	shift
done
case "$game" in
	1.17.1) node=1.17.1-forge; server_java=17 ;;
	1.20.3 | 1.20.4) node=1.20.4-forge; server_java=17 ;;
	1.20.6) node=1.20.6-forge; server_java=21 ;;
	1.21 | 1.21.1) node=1.21.1-forge; server_java=21 ;;
	1.21.3) node=1.21.3-forge; server_java=21 ;;
	1.21.4) node=1.21.4-forge; server_java=21 ;;
	1.21.5) node=1.21.5-forge; server_java=21 ;;
	1.21.6 | 1.21.7 | 1.21.8) node=1.21.8-forge; server_java=21 ;;
	1.21.9 | 1.21.10) node=1.21.10-forge; server_java=21 ;;
	1.21.11) node=1.21.11-forge; server_java=21 ;;
	26.1 | 26.1.1 | 26.1.2) node=26.1.2-forge; server_java=25 ;;
	26.2) node=26.2-forge; server_java=25 ;;
	26.3) node=26.3-forge; server_java=25 ;;
	26.4 | 26.4.1) node=26.4.1-forge; server_java=25 ;;
	*) echo "--game: a Forge version whose Swoop Core has the performance modules (1.17.1, 1.20.3 to 26.4.1)"; exit 2 ;;
esac

export SWOOP_HOME=${SWOOP_HOME:-$root/.swoop-dev-perf-forge}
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
# Frozen copy: a rebuild during the runs must not change the jar between configs.
cp "${PERF_JAR:-$root/mods/modern/build/libs/swoop-core-$node.jar}" "$work/swoop-core-dev.jar"
if [ ! -f "$SWOOP_HOME/libnofocus.dylib" ]; then
	"$root/scripts/nofocus/build.sh" "$SWOOP_HOME/libnofocus.dylib" > /dev/null
fi

# ------------------------------------------------------------------ the server

server_jar=$SWOOP_HOME/servers/$game/server.jar
if [ ! -f "$server_jar" ]; then
	echo "» Downloading the vanilla $game server"
	mkdir -p "$(dirname "$server_jar")"
	url=$(curl -fsSL https://piston-meta.mojang.com/mc/game/version_manifest_v2.json |
		python3 -c 'import json,sys; v=sys.argv[1]; print(next(x["url"] for x in json.load(sys.stdin)["versions"] if x["id"]==v))' "$game")
	url=$(curl -fsSL "$url" | python3 -c 'import json,sys; print(json.load(sys.stdin)["downloads"]["server"]["url"])')
	curl -fsSL -o "$server_jar.tmp" "$url"
	mv "$server_jar.tmp" "$server_jar"
fi
java_for_server=$(/usr/libexec/java_home -v "$server_java")/bin/java

# scene_commands: the town (as LegacyBench builds it), around x 0, z 0 on a stone floor at y 199;
# the glass block over the camera comes last and tells the game the town is complete.
scene_commands() {
	local bx=0 bz=0 y=200
	echo "forceload add -48 -48 47 47"
	echo "difficulty peaceful"
	# Game rule names before and after 1.21.11's rename; the unknown ones fail harmlessly.
	for r in "doDaylightCycle false" "doWeatherCycle false" "doMobSpawning false" "randomTickSpeed 0" "spawnRadius 0" \
		"advance_time false" "advance_weather false" "spawn_mobs false" "random_tick_speed 0" "respawn_radius 0" "spawn_radius 0"; do
		echo "gamerule $r"
	done
	echo "time set 6000"
	echo "weather clear"
	echo "setworldspawn 0 $((y + 13)) 0"
	echo "fill $((bx - 46)) $((y - 1)) $((bz - 46)) $((bx + 46)) $((y - 1)) $((bz + 46)) minecraft:stone"
	local i j x0 z0
	for i in $(seq 0 9); do
		for j in $(seq 0 9); do
			x0=$((bx - 45 + i * 9))
			z0=$((bz - 45 + j * 9))
			if [ $x0 -le $bx ] && [ $bx -le $((x0 + 6)) ] && [ $z0 -le $bz ] && [ $bz -le $((z0 + 6)) ]; then
				continue # the camera's own spot stays open
			fi
			echo "fill $x0 $y $z0 $((x0 + 6)) $((y + 4)) $((z0 + 6)) minecraft:stone hollow"
			for c in "1 1" "5 1" "1 5" "5 5"; do
				set -- $c
				echo "setblock $((x0 + $1)) $((y + 1)) $((z0 + $2)) minecraft:chest"
			done
			echo "summon minecraft:villager $((x0 + 3)) $((y + 1)) $((z0 + 2)) {NoAI:1b}"
			echo "summon minecraft:villager $((x0 + 3)) $((y + 1)) $((z0 + 4)) {NoAI:1b}"
			echo "summon minecraft:armor_stand $((x0 + 2)) $((y + 1)) $((z0 + 3)) {NoGravity:1b}"
			echo "summon minecraft:armor_stand $((x0 + 4)) $((y + 1)) $((z0 + 3)) {NoGravity:1b}"
		done
	done
	local k sx sz
	for k in $(seq 0 49); do
		sx=$((bx - 45 + (k % 10) * 9 + 7))
		sz=$((bz - 45 + (k / 10) * 18 + 3))
		echo "summon minecraft:villager $sx $y $sz {NoAI:1b}"
		echo "setblock $sx $y $((sz + 2)) minecraft:chest"
	done
	local colours=(white orange magenta light_blue yellow lime pink cyan) a gx gz
	for a in $(seq 0 7); do
		read -r gx gz < <(python3 -c 'import math,sys; a=int(sys.argv[1]); t=math.radians(a*45+90); print(round(-math.sin(t)*13), round(math.cos(t)*13))' "$a")
		echo "fill $((gx - 1)) $((y + 5)) $((gz - 1)) $((gx + 1)) $((y + 5)) $((gz + 1)) minecraft:glass"
		echo "fill $((gx - 1)) $((y + 6)) $((gz - 1)) $((gx + 1)) $((y + 7)) $((gz + 1)) minecraft:${colours[$a]}_stained_glass"
		echo "setblock $gx $((y + 6)) $gz minecraft:ice"
		echo "fill $((gx + 2)) $((y + 5)) $((gz - 1)) $((gx + 2)) $((y + 7)) $((gz + 1)) minecraft:oak_leaves[persistent=true]"
	done
	echo "setblock 0 $((y + 12)) 0 minecraft:glass"
	echo "say swoop-scene-built"
}

server_pid=""
server_fd=""
# start_server <flat|normal>: a fresh world each time this script runs, the town built, then kept
# running for every game of that kind.
start_server() {
	local kind=$1 port
	[ "$kind" = flat ] && port=$((port_base + 1)) || port=$port_base
	local dir=$work/server-$kind
	stop_server
	rm -rf "$dir"
	mkdir -p "$dir"
	echo "eula=true" > "$dir/eula.txt"
	local level_type=normal
	if [ "$kind" = flat ]; then
		case "$game" in 1.17.1) level_type=flat ;; *) level_type=minecraft:flat ;; esac
	else
		case "$game" in 1.17.1) level_type=default ;; *) level_type=minecraft:normal ;; esac
	fi
	cat > "$dir/server.properties" <<EOF
server-port=$port
server-ip=127.0.0.1
online-mode=false
white-list=false
enforce-whitelist=false
enforce-secure-profile=false
level-seed=8198910
level-type=$level_type
gamemode=spectator
force-gamemode=true
difficulty=peaceful
spawn-monsters=false
spawn-animals=false
# (no spawn-npcs=false: before 1.21.11 it removes the villagers the scene summons)
spawn-protection=0
view-distance=$rd
simulation-distance=8
max-tick-time=-1
motd=Swoop benchmark
sync-chunk-writes=false
EOF
	rm -f "$dir/in"
	mkfifo "$dir/in"
	echo "  server ($kind, port $port) starting"
	(cd "$dir" && exec "$java_for_server" -Xmx2G -jar "$server_jar" nogui < "$dir/in" > "$dir/out.log" 2>&1) &
	server_pid=$!
	exec 7>"$dir/in"
	server_fd=7
	local waited=0
	until grep -q 'Done (' "$dir/out.log" 2>/dev/null; do
		sleep 1
		waited=$((waited + 1))
		if [ $waited -gt 300 ] || ! kill -0 "$server_pid" 2>/dev/null; then
			echo "  the server didn't start; see $dir/out.log"
			exit 1
		fi
	done
	scene_commands >&7
	waited=0
	until grep -q 'swoop-scene-built' "$dir/out.log" 2>/dev/null; do
		sleep 1
		waited=$((waited + 1))
		[ $waited -gt 300 ] && { echo "  the scene was never built; see $dir/out.log"; exit 1; }
	done
	server_port=$port
	echo "  server ready ($(grep -c 'Unknown or incomplete\|Incorrect argument' "$dir/out.log" || true) commands this version doesn't know)"
}

stop_server() {
	if [ -n "$server_pid" ] && kill -0 "$server_pid" 2>/dev/null; then
		echo "stop" >&7 || true
		local waited=0
		while kill -0 "$server_pid" 2>/dev/null && [ $waited -lt 60 ]; do sleep 1; waited=$((waited + 1)); done
		kill "$server_pid" 2>/dev/null || true
	fi
	if [ -n "$server_fd" ]; then
		exec 7>&- || true
	fi
	server_pid=""
	server_fd=""
}
trap stop_server EXIT

# ------------------------------------------------------------------ the game

vanilla="Vanilla-forge-$game"
existing="Mods-forge-$game"
culling="Culling-forge-$game"
pack="Swoop-forge-$game"
if [ ! -d "$SWOOP_HOME/instances/$vanilla" ]; then
	echo "» Making a plain Forge $game instance"
	"$cli" new "$vanilla" "$game" --loader forge > /dev/null
fi
"$cli" core "$vanilla" off > /dev/null
if [[ ",$configs," == *",E,"* || ",$configs," == *",EMP,"* ]]; then
	if [ -z "$mods" ]; then
		echo "--mods: the existing mods to compare with (Modrinth slugs or jar URLs)"
		exit 2
	fi
	echo "» Instance with the existing mods: $mods"
	rm -rf "$SWOOP_HOME/instances/$existing"
	"$cli" instance copy "$vanilla" "$existing" > /dev/null
	"$cli" core "$existing" off > /dev/null
	mkdir -p "$SWOOP_HOME/instances/$existing/mods"
	IFS=, read -r -a mod_list <<< "$mods"
	for m in "${mod_list[@]}"; do
		case "$m" in
			http*) (cd "$SWOOP_HOME/instances/$existing/mods" && curl -fsSL -O "$m") ;;
			*) "$cli" mods add "$existing" "$m" > /dev/null ;;
		esac
	done
	ls "$SWOOP_HOME/instances/$existing/mods"
fi
if [[ ",$configs," == *",C,"* ]] && [ ! -d "$SWOOP_HOME/instances/$culling" ]; then
	echo "» Instance with Entity Culling alone"
	"$cli" instance copy "$vanilla" "$culling" > /dev/null
	"$cli" core "$culling" off > /dev/null
	"$cli" mods add "$culling" entityculling > /dev/null
fi
if [[ ",$configs," == *",P,"* || ",$configs," == *",PM,"* || "$with_core" = 1 ]] && [ ! -d "$SWOOP_HOME/instances/$pack" ]; then
	echo "» Installing the Swoop pack for Forge $game"
	"$cli" pack install "$game" --loader forge --name "$pack" > /dev/null
fi

options() {
	printf '%s\n' "renderDistance:$rd" "simulationDistance:8" "maxFps:260" "enableVsync:false" "fullscreen:false" \
		"graphicsMode:1" "ao:true" "renderClouds:\"false\"" "guiScale:0" "particles:0" "entityShadows:true" \
		"mipmapLevels:4" "pauseOnLostFocus:false" "tutorialStep:none" "skipMultiplayerWarning:true" "joinedFirstServer:true" \
		"onboardAccessibility:false" "narrator:0" "lang:en_us" "gamma:0.0" "fov:0.0" "bobView:true" "soundCategory_master:0.0"
	# BENCH_OPTIONS: more options.txt lines, separated by "|" (e.g. 'preferredGraphicsBackend:"opengl"').
	if [ -n "${BENCH_OPTIONS:-}" ]; then
		printf '%s\n' "$BENCH_OPTIONS" | tr '|' '\n'
	fi
}

# launch_args <config>: the launch command, one item per line (java first), in $work/.args.
launch_args() {
	local inst
	case "$1" in
		V | MP | MP-*) inst=$vanilla ;;
		E | EMP) inst=$existing ;;
		C) inst=$culling ;;
		P | PM) inst=$pack ;;
		*) inst=$1 ;;
	esac
	# Not the launcher's: with a Swoop Core of the player's own there, it would add none of its jars.
	rm -f "$SWOOP_HOME/instances/$inst/mods/zz-swoop-core-dev.jar"
	"$cli" launch "$game" --loader forge --instance "$inst" --name Bench --server "127.0.0.1:$server_port" --print-args |
		tr '\r' '\n' > "$work/.args.raw"
	local start
	start=$(grep -n '/bin/java$' "$work/.args.raw" | head -1 | cut -d: -f1)
	tail -n +"$start" "$work/.args.raw" | sed -E '1s#^.* files/#/#; 1s#^[^/]*##' > "$work/.args"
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
	mkdir -p "$gamedir/mods" "$gamedir/config"
	# The Swoop Core the launcher put in mods/ goes; the frozen dev copy takes its place.
	rm -f "$gamedir"/mods/*swoop-core*.jar
	cp "$work/swoop-core-dev.jar" "$gamedir/mods/zz-swoop-core-dev.jar"
	options > "$gamedir/options.txt"
	rm -rf "$gamedir/swoop-bench/$label.json"
	rm -f "$gamedir"/screenshots/bench-"$label"-*.png
	cp "$work/.args" "$results/$label.args"
	local args=()
	while IFS= read -r line; do args+=("$line"); done < "$work/.args"
	local java=${args[0]}
	echo "  $label ($config${perf_override:+, SWOOP_PERF=$perf_override}) starting, load $(sysctl -n vm.loadavg | awk '{print $2}')"
	# BENCH_WRAP (space-separated): a command the game runs under, e.g. "taskpolicy -c utility" to
	# keep it on the efficiency cores and make a GPU-bound version CPU-bound.
	local wrap=()
	[ -n "${BENCH_WRAP:-}" ] && read -r -a wrap <<< "$BENCH_WRAP"
	(cd "$gamedir" && export SWOOP_PERF=$perf_override &&
		SWOOP_BENCH=$label SWOOP_BENCH_CONFIG=$config SWOOP_BENCH_RD=$rd SWOOP_BENCH_MODE=$mode \
		exec ${wrap[@]+"${wrap[@]}"} "$java" "-agentpath:$SWOOP_HOME/libnofocus.dylib" "${args[@]:1}" > "$results/$label.log" 2>&1) &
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
		# Frames of an angle that was still changing are kept apart (compare.py reads the rest).
		mkdir -p "$shots/unstable"
		mv "$shots"/bench-"$label"-*-try*.png "$shots/unstable/" 2>/dev/null || true
		python3 -c 'import json,sys; print("    shots:", json.load(open(sys.argv[1]))["shots"])' "$results/$label.json"
		return 0
	fi
	python3 - "$results/$label.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))
w, t = r.get("world") or {}, r.get("terrain") or {}
print(f"    town {w.get('avg_fps', 0):.0f} fps (1% {w.get('low1_fps', 0):.0f}, cpu {w.get('cpu_ms_frame', 0):.2f} ms/f) | "
      f"terrain {t.get('avg_fps', 0):.0f} fps (cpu {t.get('cpu_ms_frame', 0):.2f}) | chunks {r['chunks_ms']} ms | load {r['load_avg']}")
PY
}

# walk <instance> <SWOOP_PERF_SHOTS value> [server]: the settings walk or the in-world check.
walk_run() {
	local inst=$1 what=$2 label=walk-$2-$1
	rm -f "$SWOOP_HOME/instances/$inst/mods/zz-swoop-core-dev.jar"
	if [ "$what" = world ]; then
		"$cli" launch "$game" --loader forge --instance "$inst" --name Bench --server "127.0.0.1:$server_port" --print-args | tr '\r' '\n' > "$work/.args.raw"
	else
		"$cli" launch "$game" --loader forge --instance "$inst" --name Bench --print-args | tr '\r' '\n' > "$work/.args.raw"
	fi
	local start
	start=$(grep -n '/bin/java$' "$work/.args.raw" | head -1 | cut -d: -f1)
	tail -n +"$start" "$work/.args.raw" | sed -E '1s#^.* files/#/#; 1s#^[^/]*##' > "$work/.args"
	local gamedir
	gamedir=$(grep -A1 -x -- '--gameDir' "$work/.args" | tail -1)
	mkdir -p "$gamedir/mods"
	rm -f "$gamedir"/mods/*swoop-core*.jar
	cp "$work/swoop-core-dev.jar" "$gamedir/mods/zz-swoop-core-dev.jar"
	[ -f "$gamedir/options.txt" ] || options > "$gamedir/options.txt"
	local args=()
	while IFS= read -r line; do args+=("$line"); done < "$work/.args"
	echo "  $label starting"
	(cd "$gamedir" && unset SWOOP_PERF && SWOOP_PERF_SHOTS=$what \
		exec "${args[0]}" "-agentpath:$SWOOP_HOME/libnofocus.dylib" "${args[@]:1}" > "$results/$label.log" 2>&1) &
	local pid=$! waited=0
	while kill -0 $pid 2>/dev/null; do
		sleep 2
		waited=$((waited + 2))
		[ $waited -gt "$timeout" ] && { kill $pid 2>/dev/null || true; echo "  $label timed out"; break; }
	done
	grep -a -E '\[perfshots\]|Swoop Core loaded|Entity Culling is installed|Mixin apply failed|InvalidMixin|Exception' "$results/$label.log" | head -20 || true
	mkdir -p "$shots/$label"
	cp "$gamedir"/screenshots/perf-*.png "$shots/$label/" 2>/dev/null || true
	rm -f "$gamedir"/screenshots/perf-*.png
}

failed=0
if [ "$walk" = 1 ]; then
	echo "» Settings walk and culling in the town ($game)"
	walk_run "$vanilla" 1
	if [ "$with_core" = 1 ]; then
		walk_run "$pack" 1
	fi
	start_server normal
	walk_run "$vanilla" world
	stop_server
	exit 0
fi

if [ "$pixels" = 1 ]; then
	echo "» Pixel check ($game): vanilla Forge against Swoop Core, 8 angles, limit $limit %"
	start_server flat
	base="$tag-px-V"
	run V "$base" none shots || failed=1
	for only in perf.entityculling ${PIXEL_MODULES:-} all; do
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
	stop_server
fi

if [ "$bench" = 1 ]; then
	start_server normal
	IFS=, read -r -a list <<< "$configs"
	labels=()
	echo "» Benchmark ($game): configs ${list[*]}, $runs round(s), render distance $rd (results in $results)"
	for n in $(seq 1 "$runs"); do
		k=${#list[@]}
		for i in $(seq 0 $((k - 1))); do
			c=${list[$(((i + n - 1) % k))]}
			label="$tag-$c-$n"
			case "$c" in
				V | E | P | C) only=none ;;
				MP-*) only="perf.${c#MP-}" ;;
				*) only=all ;;
			esac
			run "$c" "$label" "$only" || true
			labels+=("$label")
		done
	done
	stop_server
	python3 "$root/scripts/perf/report_modern.py" --base "${list[0]}" "$results" "${labels[@]}"
fi
exit $failed
