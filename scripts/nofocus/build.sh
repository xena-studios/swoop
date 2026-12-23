#!/bin/sh
# Builds libnofocus.dylib (arm64 + x86_64) next to this script. See nofocus.m.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out=${1:-$here/libnofocus.dylib}
clang -dynamiclib -fobjc-arc -arch arm64 -arch x86_64 -framework AppKit -O2 -Wall -o "$out" "$here/nofocus.m"
echo "$out"
