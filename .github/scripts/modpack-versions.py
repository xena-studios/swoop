#!/usr/bin/env python3
"""What every Swoop modpack in a folder resolved to, as JSON on stdout.

    python3 modpack-versions.py <folder with swoop-pack-*.mrpack / *.zip>

`swoop pack build --all` looks the packs' mods up on Modrinth when it runs, so two releases
built from the same commit can contain different mod versions. The release attaches this
record (modpack-versions.json) so anyone can see, and rebuild, exactly what shipped:
  - .mrpack: its modrinth.index.json dependencies (game, loader) and files (path, hashes,
    download URLs);
  - .zip (Prism instance, Legacy Fabric): its mmc-pack.json components, and every jar inside
    with its SHA-1 and SHA-512.
"""

import hashlib
import json
import os
import sys
import zipfile


def jar_files(z):
    out = []
    for info in sorted(z.infolist(), key=lambda i: i.filename):
        if info.filename.endswith(".jar"):
            data = z.read(info)
            out.append(
                {
                    "path": info.filename,
                    "size": len(data),
                    "sha1": hashlib.sha1(data).hexdigest(),
                    "sha512": hashlib.sha512(data).hexdigest(),
                }
            )
    return out


def describe(path):
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        entry = {"file": os.path.basename(path)}
        if "modrinth.index.json" in names:
            index = json.loads(z.read("modrinth.index.json"))
            entry["dependencies"] = index.get("dependencies", {})
            entry["files"] = [
                {
                    "path": f.get("path"),
                    "hashes": f.get("hashes", {}),
                    "downloads": f.get("downloads", []),
                }
                for f in index.get("files", [])
            ]
        mmc = next((n for n in names if n.endswith("mmc-pack.json")), None)
        if mmc:
            components = json.loads(z.read(mmc)).get("components", [])
            entry["components"] = [
                {"uid": c.get("uid"), "version": c.get("version")} for c in components
            ]
        jars = jar_files(z)
        if jars:
            entry["jars"] = jars
        return entry


def main(folder):
    packs = sorted(
        f
        for f in os.listdir(folder)
        if f.startswith("swoop-pack-") and f.endswith((".mrpack", ".zip"))
    )
    if not packs:
        sys.exit(f"no swoop-pack-*.mrpack or .zip in {folder}")
    json.dump(
        {"packs": [describe(os.path.join(folder, p)) for p in packs]},
        sys.stdout,
        indent=2,
    )
    sys.stdout.write("\n")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__.strip())
    main(sys.argv[1])
