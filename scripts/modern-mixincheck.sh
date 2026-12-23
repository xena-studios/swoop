#!/bin/sh
# Static check of a built mods/modern Fabric node's mixins against that version's Mojang-named
# game jar (the one Loom cached): target classes and methods, @Inject handler signatures,
# INVOKE/FIELD injection points and their ordinals, @Shadow members, accessors and invokers.
# Only the mixins listed in the node's *.mixins.json are checked.
#
# A hook with require = 0 that doesn't apply to the node's game is checked again against the
# other releases in the node's mod.mc_dep range (its jar runs on all of them), and must apply on
# at least one. Their client jars and Fabric's intermediary names for them are downloaded once
# into $GRADLE_USER_HOME/caches/swoop-mixincheck.
#
#   scripts/modern-mixincheck.sh <node>      e.g. 26.3-fabric   (build the node first)
#
# Needs a JDK 25 `java` (set JAVA=...). Exits non-zero when something doesn't match.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
node=$1
v=${node%-*}
modern="$root/mods/modern"
[ -d "$modern/versions/$node/build/classes/java/main" ] || { echo "$node isn't built: run ./gradlew :$node:build in mods/modern first." >&2; exit 2; }
gradle=${GRADLE_USER_HOME:-$HOME/.gradle}
base="$gradle/caches/fabric-loom/minecraftMaven/net/minecraft"
jar=$(ls "$base/minecraft-merged-deobf/$v/minecraft-merged-deobf-$v.jar" 2>/dev/null || true)
if [ -z "$jar" ]; then
	for f in "$base"/minecraft-merged/"$v"-loom.mappings*/*.jar; do
		case $f in *sources*) ;; *) [ -f "$f" ] && jar=$f && break ;; esac
	done
fi
if [ -z "$jar" ]; then
	# 1.13.2: Swoop's own Mojang-style names (mods/modern/mappings, scripts/mojang-names-1.13.py).
	for f in "$base"/minecraft-merged-intermediary-*/"$v"-com.swoopclient.mojang-names*/*.jar; do
		case $f in *sources*|*-intermediary/*) ;; *) [ -f "$f" ] && jar=$f ;; esac
	done
fi
[ -n "$jar" ] || { echo "No Loom game jar for $v: build $node first." >&2; exit 2; }
m2="$gradle/caches/modules-2/files-2.1"
pick() { find "$m2/$1" -name "$2" 2>/dev/null | grep -v sources | sort | tail -1; }
cp="$(pick org.ow2.asm/asm 'asm-9.*.jar'):$(pick org.ow2.asm/asm-tree 'asm-tree-9.*.jar'):$(pick org.ow2.asm/asm-commons 'asm-commons-9.*.jar')"
# The game versions this node's jar runs on, and that jar remapped to intermediary names.
range=$(sed -n 's/^mod\.mc_dep=//p' "$modern/versions/$node/gradle.properties")
[ -n "$range" ] || range=$v
remapped=$(find "$modern/versions/$node/build/libs" -maxdepth 1 -name 'swoop-modern-*.jar' ! -name '*-sources*' ! -name '*-dev*' 2>/dev/null | sort | head -1 || true)
"${JAVA:-java}" -cp "$cp" "$root/scripts/MixinCheck.java" \
	"$modern/versions/$node/build/classes/java/main" "$jar" "$modern/versions/$node/build/resources/main" \
	--game "$v" --range "$range" --remapped "${remapped:-none}" \
	--manifest "$gradle/caches/fabric-loom/mojang_versions_manifest.json" --cache "$gradle/caches/swoop-mixincheck"
