#!/bin/sh
# Rebuild the resource pack and the mods, and copy the jars swoop-core ships
# (crates/swoop-core/src/compat/). Run after changing anything in packs/ or mods/.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
# The jars' version is Swoop's: Cargo.toml's [workspace.package] version.
version=$(sed -n 's/^version = "\(.*\)"$/\1/p' "$root/Cargo.toml" | head -n 1)
[ -n "$version" ] || { echo "No version in Cargo.toml" >&2; exit 1; }
# Every jar the launcher bundles must come out of this run (checked at the end).
started=$(mktemp)
trap 'rm -f "$started"' EXIT
python3 "$root/packs/swoop/tools/build.py"
# Release jars, as the checked-in ones are: dev-only code left out (mods/swoop-1.8.9/mod.gradle).
# SWOOP_MOD_DEV=1 keeps that code (the screenshot walks and benchmarks need it). Don't commit those.
release_flag="-Pswoop.release"
if [ "${SWOOP_MOD_DEV:-}" = 1 ]; then release_flag=""; fi
# The other Legacy Fabric versions, built from the 1.8.9 sources (docs/legacy-versions.md).
legacy="1.8 1.9.4 1.10.2 1.11.2 1.12.2 1.7.10"
legacy_tasks=""
for v in $legacy; do legacy_tasks="$legacy_tasks :swoop-$v:build"; done
# shellcheck disable=SC2086 # word lists, and an empty or one-flag release_flag
(cd "$root/mods" && JAVA_HOME=${JAVA_HOME:-$(/usr/libexec/java_home -v 21)} ./gradlew -q :swoop-1.8.9:build $legacy_tasks :swoop-agent:build :swoop-beacon:build "-Pmod_version=$version" $release_flag)
# 1.8.9 ships as Swoop Core + Swoop (split from one jar by
# mods/swoop-1.8.9/mod.gradle); the same jars run on 1.8.2-1.8.8.
for v in 1.8.9 $legacy; do
	cp "$root/mods/swoop-$v/build/split/swoop-core-$v.jar" "$root/crates/swoop-core/src/compat/swoop-core-$v.jar"
	cp "$root/mods/swoop-$v/build/split/swoop-$v.jar" "$root/crates/swoop-core/src/compat/swoop-$v.jar"
done
# The Forge 1.8.9 build of the same mods (mods/swoop-1.8.9/forge.gradle): Forge has no
# addMods, so the launcher keeps these copies in the instance's mods/.
cp "$root/mods/swoop-1.8.9/build/split/swoop-core-1.8.9-forge.jar" "$root/crates/swoop-core/src/compat/swoop-core-1.8.9-forge.jar"
cp "$root/mods/swoop-1.8.9/build/split/swoop-1.8.9-forge.jar" "$root/crates/swoop-core/src/compat/swoop-1.8.9-forge.jar"
# The Forge builds of the other legacy versions (same forge.gradle).
for v in $legacy; do
	cp "$root/mods/swoop-$v/build/split/swoop-core-$v-forge.jar" "$root/crates/swoop-core/src/compat/swoop-core-$v-forge.jar"
	cp "$root/mods/swoop-$v/build/split/swoop-$v-forge.jar" "$root/crates/swoop-core/src/compat/swoop-$v-forge.jar"
done
cp "$root/mods/swoop-agent/build/libs/swoop-agent-$version.jar" "$root/crates/swoop-core/src/compat/swoop-agent.jar"
# The server plugin the Host tab installs on Paper servers ("Client features").
cp "$root/mods/swoop-beacon/build/libs/swoop-beacon-$version.jar" "$root/crates/swoop-desktop/assets/swoop-beacon.jar"
# The Fabric server beacons for those servers (mods/beacon-fabric: its own Gradle 9.9 build on JDK 25).
(cd "$root/mods/beacon-fabric" && JAVA_HOME=${SWOOP_JDK25:-$(/usr/libexec/java_home -v 25)} ./gradlew -q build "-Pmod_version=$version")
for v in 26.4 26.3 26.2 1.21.11 1.20.1; do
	cp "$root/mods/beacon-fabric/fabric-$v/build/libs/swoop-beacon-fabric-$v-$version.jar" "$root/crates/swoop-desktop/assets/swoop-beacon-fabric-$v.jar"
done
# One build for 26.1–26.1.2, which the app offers for any 26.1.x server.
cp "$root/mods/beacon-fabric/fabric-26.1.2/build/libs/swoop-beacon-fabric-26.1.2-$version.jar" "$root/crates/swoop-desktop/assets/swoop-beacon-fabric-26.1.jar"
# The Swoop mod for modern versions (mods/modern: Stonecutter, its own Gradle 9.9 build on JDK 25).
(cd "$root/mods/modern" && JAVA_HOME=${SWOOP_JDK25:-$(/usr/libexec/java_home -v 25)} ./gradlew -q build "-Pmod.version=$version" $release_flag)
# Every Fabric node (crates/swoop-core/build.rs lists the game versions each covers).
for v in 26.4.1 26.3 26.2 26.1.2 1.21.11 1.21.10 1.21.8 1.21.5 1.21.4 1.21.3 1.21.1 1.20.6 1.20.4 1.20.2 1.20.1 \
	1.19.4 1.19.3 1.19.2 1.18.2 1.17.1 1.16.5 1.15.2 1.14.4 1.13.2; do
	# Two mods per version: Swoop Core (swoop_core) and the full Swoop layer (swoop). The
	# launcher adds the Fabric builds by argument (Fabric, Quilt).
	cp "$root/mods/modern/build/libs/swoop-core-$v-fabric.jar" "$root/crates/swoop-core/src/compat/swoop-core-$v.jar"
	cp "$root/mods/modern/build/libs/swoop-$v-fabric.jar" "$root/crates/swoop-core/src/compat/swoop-$v.jar"
done
# NeoForge and Forge have no addMods: the launcher keeps these copies in the instance's mods/.
for node in 26.4-neoforge 1.20.1-forge; do
	cp "$root/mods/modern/build/libs/swoop-core-$node.jar" "$root/crates/swoop-core/src/compat/swoop-core-$node.jar"
	cp "$root/mods/modern/build/libs/swoop-$node.jar" "$root/crates/swoop-core/src/compat/swoop-$node.jar"
done
# The other modern Forge nodes (docs/modern-status.md, "Forge versions by node"), also copied
# into mods/ by the launcher.
for v in 26.4.1 26.3 26.2 26.1.2 1.21.11 1.21.10 1.21.8 1.21.5 1.21.4 1.21.3 1.21.1 1.20.6 1.20.4 1.20.2 \
	1.19.4 1.19.3 1.19.2 1.18.2 1.17.1 1.16.5 1.15.2 1.14.4 1.13.2; do
	cp "$root/mods/modern/build/libs/swoop-core-$v-forge.jar" "$root/crates/swoop-core/src/compat/swoop-core-$v-forge.jar"
	cp "$root/mods/modern/build/libs/swoop-$v-forge.jar" "$root/crates/swoop-core/src/compat/swoop-$v-forge.jar"
done
# Forge 1.13.2 to 1.14.4 ship no Mixin: Swoop's Mixin loader goes with them (mods/modern/mixin-loader.gradle.kts).
for v in 1.14.4 1.13.2; do
	cp "$root/mods/modern/build/libs/swoop-mixin-$v-forge.jar" "$root/crates/swoop-core/src/compat/swoop-mixin-$v-forge.jar"
done
# The other NeoForge nodes (1.20.2 to 26.3; crates/swoop-core/build.rs lists the game versions each covers).
for v in 26.3 26.2 26.1.2 1.21.11 1.21.10 1.21.8 1.21.5 1.21.4 1.21.3 1.21.1 1.20.6 1.20.4 1.20.2; do
	cp "$root/mods/modern/build/libs/swoop-core-$v-neoforge.jar" "$root/crates/swoop-core/src/compat/swoop-core-$v-neoforge.jar"
	cp "$root/mods/modern/build/libs/swoop-$v-neoforge.jar" "$root/crates/swoop-core/src/compat/swoop-$v-neoforge.jar"
done
stale=""
for jar in "$root"/crates/swoop-core/src/compat/*.jar; do
	[ "$jar" -nt "$started" ] || stale="$stale $(basename "$jar")"
done
if [ -n "$stale" ]; then
	echo "Not copied by this run (add them above):$stale" >&2
	exit 1
fi
echo "Synced mods into crates/swoop-core/src/compat/ and the beacons into crates/swoop-desktop/assets/"
