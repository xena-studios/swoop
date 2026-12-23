#!/bin/sh
# Build the `raptr` engine Swoop ships for hosting (the Host tab) and put it where the
# desktop app finds it: crates/swoop-desktop/binaries/raptr-<target triple>, Tauri's
# sidecar name. Bundles add it with `--config crates/swoop-desktop/tauri.sidecar.json`.
#
# RAPTR_SRC is a checkout of xena-studios/raptr with guest engines (decision 0012);
# default: ../raptr, next to this repo. Builds with --locked: the
# checkout's Cargo.lock decides every dependency (release.yml pins the commit, RAPTR_REF).
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
src=${RAPTR_SRC:-$root/../raptr}
target=${TARGET:-$(rustc -vV | sed -n 's/^host: //p')}
ext=""
case "$target" in *windows*) ext=".exe" ;; esac
if [ -n "${TARGET:-}" ]; then
  (cd "$src" && cargo build --locked --release -p raptr-cli --target "$target")
  built="$src/target/$target/release/raptr$ext"
else
  (cd "$src" && cargo build --locked --release -p raptr-cli)
  built="$src/target/release/raptr$ext"
fi
mkdir -p "$root/crates/swoop-desktop/binaries"
cp "$built" "$root/crates/swoop-desktop/binaries/raptr-$target$ext"
echo "raptr -> crates/swoop-desktop/binaries/raptr-$target$ext"
