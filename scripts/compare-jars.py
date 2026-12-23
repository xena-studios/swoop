#!/usr/bin/env python3
"""Compare two folders of jars by what's inside them, not by their bytes.

    python3 scripts/compare-jars.py <checked-in folder> <fresh build folder> [...more pairs]

Each pair must hold the same jar names, and each jar the same files with the same contents
(CRC-32 of every entry; directory entries and timestamps are ignored). CI runs it on the jars
checked into crates/swoop-core/src/compat and crates/swoop-desktop/assets against a fresh
`scripts/sync-mods.sh`, so a change to mods/ that wasn't synced fails the build. Exits 1 and
lists what differs.
"""

import os
import sys
import zipfile


def entries(path):
    with zipfile.ZipFile(path) as z:
        return {i.filename: (i.CRC, i.file_size) for i in z.infolist() if not i.is_dir()}


def jars(folder):
    return {f for f in os.listdir(folder) if f.endswith(".jar")}


def compare(old_dir, new_dir):
    problems = []
    old, new = jars(old_dir), jars(new_dir)
    for name in sorted(old - new):
        problems.append(f"{old_dir}/{name}: checked in, but the build no longer makes it")
    for name in sorted(new - old):
        problems.append(f"{new_dir}/{name}: built, but not checked in")
    for name in sorted(old & new):
        a = entries(os.path.join(old_dir, name))
        b = entries(os.path.join(new_dir, name))
        changed = sorted(e for e in a.keys() & b.keys() if a[e] != b[e])
        gone = sorted(a.keys() - b.keys())
        added = sorted(b.keys() - a.keys())
        if changed or gone or added:
            detail = []
            for label, items in (("changed", changed), ("removed", gone), ("added", added)):
                if items:
                    more = f" and {len(items) - 3} more" if len(items) > 3 else ""
                    detail.append(f"{label} {', '.join(items[:3])}{more}")
            problems.append(f"{new_dir}/{name}: {'; '.join(detail)}")
    return problems


def main(args):
    if not args or len(args) % 2:
        sys.exit(__doc__.strip())
    problems = []
    for i in range(0, len(args), 2):
        problems += compare(args[i], args[i + 1])
    if problems:
        print("The checked-in jars don't match a fresh build:")
        for p in problems:
            print(f"  {p}")
        print("Run scripts/sync-mods.sh and commit the jars it writes.")
        return 1
    print("The checked-in jars match the fresh build.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
