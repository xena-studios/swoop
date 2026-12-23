#!/usr/bin/env python3
"""Check that the generated resource packs in packs/swoop match what's committed.

    python3 packs/swoop/tools/build.py && python3 scripts/check-packs.py

build.py writes the unpacked packs (packs/swoop/<name>/) and dist/ (the zips and preview
sheets); all of it is committed. This compares the working tree after a rebuild with HEAD:
the same files, and the same contents. Files whose bytes differ are compared by content
(a zip by its entries, a PNG by its pixels), so a different zlib on another machine isn't a
difference. Needs Pillow. Exits 1 and lists what differs.
"""

import io
import os
import subprocess
import sys
import zipfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS = "packs/swoop"
# What build.py writes: dist/ and one folder per pack. Sources (tools/, docs/, modern/
# overrides kept by hand, README) aren't generated.
GENERATED = ("dist",)


def git(*args):
    return subprocess.run(
        ["git", *args], cwd=ROOT, check=True, capture_output=True
    ).stdout


def generated_dirs():
    sys.path.insert(0, os.path.join(ROOT, PACKS, "tools"))
    import build  # noqa: E402  (packs/swoop/tools/build.py: PACKS names the folders)

    return [f"{PACKS}/{d}" for d in (*GENERATED, *build.PACKS)]


def png_same(a, b):
    ia, ib = Image.open(io.BytesIO(a)), Image.open(io.BytesIO(b))
    return ia.size == ib.size and ia.mode == ib.mode and ia.tobytes() == ib.tobytes()


def same(name, a, b):
    if a == b:
        return True
    if name.endswith(".png"):
        return png_same(a, b)
    if name.endswith(".zip"):
        za, zb = zipfile.ZipFile(io.BytesIO(a)), zipfile.ZipFile(io.BytesIO(b))
        if sorted(za.namelist()) != sorted(zb.namelist()):
            return False
        return all(same(n, za.read(n), zb.read(n)) for n in za.namelist())
    return False


def main():
    dirs = generated_dirs()
    tracked = set(git("ls-files", "-z", "--", *dirs).decode().split("\0")) - {""}
    untracked = set(
        git("ls-files", "-z", "--others", "--exclude-standard", "--", *dirs).decode().split("\0")
    ) - {""}
    problems = [f"{p}: new (not committed)" for p in sorted(untracked)]
    for path in sorted(tracked):
        full = os.path.join(ROOT, path)
        if not os.path.exists(full):
            problems.append(f"{path}: committed, but the build no longer makes it")
            continue
        with open(full, "rb") as f:
            now = f.read()
        if not same(path, git("show", f"HEAD:{path}"), now):
            problems.append(f"{path}: changed")
    if problems:
        print("packs/swoop doesn't match a fresh build:")
        for p in problems:
            print(f"  {p}")
        print("Run python3 packs/swoop/tools/build.py and commit what it writes.")
        return 1
    print(f"packs/swoop matches a fresh build ({len(tracked)} files).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
