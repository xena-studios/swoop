#!/bin/sh
# Two-player check of Swoop Core's social hooks on a modern node (docs/core-social.md): starts
# the launcher stand-in (scripts/modern-social-stub.py: the bridge and the cosmetics lookup), a second
# client in the background (`socialpeer`), then the main client's `social` walk, which captures
# the other player's cape, wings and badge, the tab list, friend toasts (held while playing, then
# shown in chat), the Friends page (a reply and an invite) and an invite accepted by clicking its toast.
#
#   scripts/modern-social-walk.sh <version> <host:port> <out-dir> [launch options, e.g. --instance A]
#
# PEER_INSTANCE: the second client's instance (required; its launch options are the main
# client's with --instance replaced). SHOTS: the capture script (default scripts/modern-shots.sh,
# same arguments). STUB_HTTP / STUB_BRIDGE: the stand-in's ports (default 25648 / 25649).
# MAIN_NAME / PEER_NAME: the offline player names (ModernTest / FriendTest); the server must let
# MAIN_NAME run /tp and /kick (op).
set -eu
version=$1 server=$2 out=$3; shift 3
root=$(cd "$(dirname "$0")/.." && pwd)
: "${PEER_INSTANCE:?set PEER_INSTANCE to the instance of the second client}"
shots=${SHOTS:-$root/scripts/modern-shots.sh}
http=${STUB_HTTP:-25648}
bport=${STUB_BRIDGE:-25649}
main=${MAIN_NAME:-ModernTest}
peer=${PEER_NAME:-FriendTest}
mkdir -p "$out"
uuid() { python3 -c 'import sys, uuid, hashlib
h = bytearray(hashlib.md5(("OfflinePlayer:" + sys.argv[1]).encode()).digest())
h[6] = h[6] & 0x0f | 0x30; h[8] = h[8] & 0x3f | 0x80
print(uuid.UUID(bytes=bytes(h)).hex)' "$1"; }
token=$(python3 -c 'import secrets; print(secrets.token_hex(16))')
stublog="$out/stub.log"
: > "$stublog"
python3 "$root/scripts/modern-social-stub.py" --http "$http" --bridge "$bport" --token "$token" --main "$(uuid "$main")" \
	--peer "$(uuid "$peer")" --peer-name "$peer" --server "$server" \
	--textures "$root/mods/swoop-common/src/test/resources/cosmetics" --log "$stublog" > /dev/null 2>&1 &
stub=$!
trap 'kill $stub 2>/dev/null || true' EXIT INT TERM

# The second client: the main client's launch options with its own instance.
peer_opts=""
skip=0
for a in "$@"; do
	if [ $skip = 1 ]; then skip=0; continue; fi
	if [ "$a" = --instance ]; then skip=1; continue; fi
	peer_opts="$peer_opts $a"
done
# shellcheck disable=SC2086 # options are single words
SHOT_NAME=$peer SHOT_LABEL=peer IDLE_LIMIT=900 SWOOP_SOCIAL_API="http://127.0.0.1:$http" SWOOP_SOCIAL_PEER=$peer \
	sh "$shots" "$version" "socialpeer:$server" "$out/peer" $peer_opts --instance "$PEER_INSTANCE" > "$out/peer.out" 2>&1 &
peerpid=$!
sleep "${PEER_HEAD_START:-25}"

SHOT_NAME=$main SWOOP_SOCIAL_API="http://127.0.0.1:$http" SWOOP_SOCIAL_BRIDGE="$bport:$token" SWOOP_SOCIAL_PEER=$peer \
	sh "$shots" "$version" "social:$server" "$out" "$@" || true

i=0
while kill -0 $peerpid 2>/dev/null && [ $i -lt 90 ]; do i=$((i + 1)); sleep 1; done
kill $peerpid 2>/dev/null || true

# What the launcher side saw: hello, the server joined, the replies and the invite from the Friends
# page, the invite accepted, the leave, the rejoin.
joins=$(grep -c "\"type\": \"server\", \"address\": \"$server\"" "$stublog" || true)
echo "stub: hello=$(grep -c '"type": "hello"' "$stublog" || true) server-joins=$joins" \
	"left=$(grep -c '"type": "server", "address": null' "$stublog" || true)" \
	"accept=$(grep -c '"type": "accept_invite"' "$stublog" || true) replies=$(grep -c '<- .*"type": "reply"' "$stublog" || true)" \
	"invites=$(grep -c '<- .*"type": "invite"' "$stublog" || true) lookups=$(grep -c '^.* lookup ' "$stublog" || true)" \
	"textures=$(grep -c ' texture ' "$stublog" || true)"
grep -a -h 'SWOOP-SOCIAL' "$out"/*.log 2>/dev/null | sed 's/.*SWOOP-SOCIAL /  /' || true
find "$out" -maxdepth 1 -name '*png*' -exec basename {} \; | sort | tr '\n' ' '; echo
