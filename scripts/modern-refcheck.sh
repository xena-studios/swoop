#!/bin/sh
# Check a mods/modern Fabric node's two jars against Minecraft versions without starting them:
#
#   scripts/modern-refcheck.sh <node mc> <game version>...    e.g. 1.16.5 1.16.2 1.16.3 1.16.4
#
# For each version it builds the intermediary-named client jar (Mojang's client + Fabric's
# intermediary mappings, remapped with the tiny-remapper Loom already downloaded) into
# mods/modern/build/refcheck/, then runs scripts/modern-refcheck.py on
# mods/modern/build/libs/swoop{-core,}-<node>-fabric.jar. Build the node first.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
node=$1
shift
out="$root/mods/modern/build/refcheck"
mkdir -p "$out"
m2=${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2/files-2.1
pick() { find "$m2/$1" -name "$2" 2>/dev/null | grep -v sources | sort | tail -1; }
cp="$(pick net.fabricmc/tiny-remapper 'tiny-remapper-*.jar'):$(pick net.fabricmc/mapping-io 'mapping-io-*.jar')"
for a in asm asm-commons asm-tree asm-analysis asm-util; do
	cp="$cp:$(pick org.ow2.asm/$a "$a-9.*.jar")"
done
java=${JAVA:-java}
for v in "$@"; do
	jar="$out/$v.jar"
	if [ ! -f "$jar" ]; then
		work="$out/work-$v"
		mkdir -p "$work"
		url=$(curl -sf https://piston-meta.mojang.com/mc/game/version_manifest_v2.json |
			python3 -c "import json,sys; print([x['url'] for x in json.load(sys.stdin)['versions'] if x['id']=='$v'][0])")
		client=$(curl -sf "$url" | python3 -c "import json,sys; print(json.load(sys.stdin)['downloads']['client']['url'])")
		curl -sfL -o "$work/client.jar" "$client"
		curl -sfL -o "$work/intermediary.jar" "https://maven.fabricmc.net/net/fabricmc/intermediary/$v/intermediary-$v-v2.jar"
		(cd "$work" && unzip -qo intermediary.jar mappings/mappings.tiny)
		"$java" -cp "$cp" net.fabricmc.tinyremapper.Main "$work/client.jar" "$jar" "$work/mappings/mappings.tiny" official intermediary > "$work/remap.log" 2>&1
	fi
	echo "== swoop $node on $v"
	python3 "$root/scripts/modern-refcheck.py" "$jar" \
		"$root/mods/modern/build/libs/swoop-core-$node-fabric.jar" "$root/mods/modern/build/libs/swoop-$node-fabric.jar"
done
