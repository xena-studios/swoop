#!/bin/sh
# Write the standalone Swoop modpack for every version and loader Swoop's jars cover
# (a .mrpack, or a Prism instance zip for Legacy Fabric) into dist/packs/, under their release
# names (swoop-pack-<game>-<loader>.mrpack; `swoop downloads --json` lists them).
# Uses the jars already in crates/swoop-core/src/compat (run scripts/sync-mods.sh first).
# Needs network: the pack's performance mods are looked up on Modrinth.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-"$root/dist/packs"}
cd "$root"
cargo run --quiet --release -p swoop-cli -- pack build --all --out "$out"
ls -l "$out"
