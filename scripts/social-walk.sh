#!/bin/sh
# Swoop Core's social walk on a legacy version (docs/core-social.md, "Checking it"): two game
# clients on a local Paper server, with the launcher's bridge and a stub of the cosmetics lookup
# (crates/swoop-core/examples/social_stub.rs). The observer checks the subject's cape and wings,
# the badge on the name tag and in the tab list, friend toasts, and accepting an invite
# (mods/swoop-1.8.9/src/main/java/com/swoopclient/mc/core/dev/SocialDevShots.java), then
# leaves the server.
#
#   scripts/social-walk.sh <version> <loader> <server dir> <work dir>
#     e.g. scripts/social-walk.sh 1.8.9 legacy-fabric /tmp/srv188 /tmp/walk
#
# <server dir> holds a Paper jar named paper.jar that the clients can join (Paper 1.8.8 with
# ViaVersion, ViaBackwards and ViaRewind in plugins/ covers 1.7.10 to 1.12.2). Its world is
# replaced by a flat one. Build the dev jars and swoop-cli first (SWOOP_MOD_DEV=1 scripts/sync-mods.sh, then
# cargo build), and the stub (cargo build -p swoop-core --example social_stub).
#
# Environment: JAVA8 (the server's Java, default java), SOCIAL_PORT (25610), SOCIAL_HTTP_PORT
# (25611), SWOOP_CLI (target/debug/swoop-cli). Both games run in the background
# (-Dapple.awt.UIElement=true), as two instances in one SWOOP_HOME (<work dir>/home).
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
v=$1
loader=$2
srv=$(cd "$3" && pwd)
mkdir -p "$4"
work=$(cd "$4" && pwd)
port=${SOCIAL_PORT:-25610}
http=${SOCIAL_HTTP_PORT:-25611}
cli=${SWOOP_CLI:-$root/target/debug/swoop-cli}
stub=$root/target/debug/examples/social_stub
java8=${JAVA8:-java}
me=SocObserver
friend=SocSubject
home=$work/home
obs=social-observer-$v-$loader
sub=social-subject-$v-$loader
game=$home/instances/$obs
out=$work/out-$v-$loader
export SWOOP_HOME="$home"

offline_uuid() {
	python3 -c 'import hashlib,sys,uuid; b=bytearray(hashlib.md5(("OfflinePlayer:"+sys.argv[1]).encode()).digest()); b[6]=b[6]&15|48; b[8]=b[8]&63|128; print(uuid.UUID(bytes=bytes(b)))' "$1"
}
# swoop-cli stays up while its game runs (the game's output goes through it), so its PID
# says whether the game still runs. (A long Forge command line can hide the game folder from pgrep.)
launch() { # instance name spec; sets launched to swoop-cli's PID
	SWOOP_SOCIAL_SHOTS=$3 nohup "$cli" launch "$v" --loader "$loader" --instance "$1" --name "$2" \
		--jvm-arg=-Dapple.awt.UIElement=true --jvm-arg=-Dswoop.api=http://127.0.0.1:$http > "$work/$1.run.log" 2>&1 &
	launched=$!
}
game_running() { kill -0 "$1" 2>/dev/null; }
stop_game() { # cli PID: the game's Java is its child
	pkill -P "$1" 2>/dev/null || true
	kill "$1" 2>/dev/null || true
}

"$cli" install "$v" --loader "$loader" > "$work/install.log" 2>&1

# ---- the server: offline mode, flat, both players operators
cd "$srv"
rm -rf world world_nether world_the_end logs
echo "eula=true" > eula.txt
cat > server.properties <<EOF
server-port=$port
online-mode=false
level-type=FLAT
generate-structures=false
spawn-protection=0
spawn-monsters=false
spawn-animals=false
spawn-npcs=false
difficulty=0
gamemode=1
view-distance=4
motd=swoop social walk
EOF
cat > ops.json <<EOF
[
  {"uuid": "$(offline_uuid $me)", "name": "$me", "level": 4, "bypassesPlayerLimit": false},
  {"uuid": "$(offline_uuid $friend)", "name": "$friend", "level": 4, "bypassesPlayerLimit": false}
]
EOF
: > "$srv/console.in"
nohup sh -c "tail -f \"$srv/console.in\" | \"$java8\" -Xmx1G -jar \"$srv/paper.jar\" nogui" > "$work/server.log" 2>&1 &
n=0
until grep -q "Done (" "$work/server.log"; do
	n=$((n + 1)); [ $n -lt 180 ] || { echo "the server didn't start"; exit 1; }
	sleep 1
done
echo "server up on $port"

# ---- the launcher's side for the observer
mkdir -p "$game"
rm -rf "$game/screenshots" "$home/instances/$sub/screenshots"
"$stub" --game-dir "$game" --http-port "$http" --textures "$root/mods/swoop-common/src/test/resources/cosmetics" \
	--me $me --friend $friend --server "127.0.0.1:$port" --seconds 1200 > "$work/stub-$v-$loader.log" 2>&1 &
stub_pid=$!

# ---- the subject first, then the observer once the subject is in
launch "$sub" $friend "subject:127.0.0.1:$port"
sub_pid=$launched
n=0
until grep -q "$friend joined the game\|$friend\[" "$work/server.log"; do
	n=$((n + 1)); [ $n -lt 600 ] || { echo "the subject never joined"; break; }
	sleep 1
done
launch "$obs" $me "observer:127.0.0.1:$port"
obs_pid=$launched
sleep 30
n=0
while game_running $obs_pid; do
	n=$((n + 1)); [ $n -lt 600 ] || { echo "the observer still runs after 10 minutes; stopping it"; stop_game $obs_pid; break; }
	sleep 1
done

# ---- done: the server stops, and the subject quits by itself
echo stop >> "$srv/console.in"
n=0
while game_running $sub_pid; do
	n=$((n + 1)); [ $n -lt 90 ] || { stop_game $sub_pid; break; }
	sleep 1
done
kill $stub_pid 2>/dev/null || true
sleep 5 # the server saves and exits; then its console feeder goes too
pkill -f "tail -f $srv/console.in" 2>/dev/null || true
rm -f "$game/swoop/bridge.json"
mkdir -p "$out"
cp "$game"/screenshots/social-*.png "$out/" 2>/dev/null || true
cp "$game/logs/latest.log" "$out/observer.log" 2>/dev/null || true
cp "$home/instances/$sub/logs/latest.log" "$out/subject.log" 2>/dev/null || true
cp "$work/stub-$v-$loader.log" "$out/stub.log" 2>/dev/null || true
cp "$work/server.log" "$out/server.log" 2>/dev/null || true
echo "---- observer"
grep -h "social-shots\|Friend toast\|Accepting the invite\|(friend invite)" "$out/observer.log" || true
echo "---- bridge and lookup"
grep -h "request:\|event:\|hello\|lookup: GET /v1/players" "$out/stub.log" | head -40 || true
echo "---- saved in $out"
ls "$out"
