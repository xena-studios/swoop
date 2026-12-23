#!/usr/bin/env python3
"""Build the Swoop UI resource packs: `python3 packs/swoop/tools/build.py`.

For each pack it writes the unpacked pack to packs/swoop/<name>/, a zip to
packs/swoop/dist/Swoop-<name>.zip, and a contact sheet of every texture to
packs/swoop/dist/preview-<name>.png. Needs Pillow.

Packs:
- 1.8.9: Minecraft 1.8.9 (pack_format 1).
- 1.7.10, 1.9.4, 1.12.2: the 1.8.9 pack for the other Legacy Fabric versions
  (build_legacy.py).
- modern: one pack for 1.20.1 through 26.x (root files, plus the swoop_modern
  overlay for 1.20.2+ and swoop_1_21_4 for 1.21.4+).
"""

import json
import os
import shutil
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import build_189  # noqa: E402
import build_legacy  # noqa: E402
import build_modern  # noqa: E402
from draw import LABEL_TEXT, SWOOP, contrast  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")

PACKS = {
    "1.8.9": build_189,
    "modern": build_modern,
    # 1.7.10 and 1.9.4 to 1.12.2 (the other Legacy Fabric versions): see build_legacy.
    **build_legacy.PACKS,
}


def _write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def build(name, mod):
    out = os.path.join(ROOT, name)
    shutil.rmtree(out, ignore_errors=True)  # no stale files from older builds
    files = {}

    def textures(base, table, meta):
        for rel, fn in table.items():
            arc = os.path.join(base, "assets", "minecraft", "textures", rel)
            path = os.path.join(out, arc)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            fn().save(path, optimize=True)
            files[arc] = path
            if rel in meta:
                _write_json(path + ".mcmeta", meta[rel])
                files[arc + ".mcmeta"] = path + ".mcmeta"

    meta = getattr(mod, "META", {})
    textures("", mod.TEXTURES, meta)
    for directory, table in getattr(mod, "OVERLAYS", {}).items():
        textures(directory, table, {**meta, **getattr(mod, "OVERLAY_META", {}).get(directory, {})})

    _write_json(os.path.join(out, "pack.mcmeta"), mod.MCMETA)
    files["pack.mcmeta"] = os.path.join(out, "pack.mcmeta")
    icon = os.path.join(out, "pack.png")
    mod.pack_png().save(icon, optimize=True)
    files["pack.png"] = icon

    os.makedirs(DIST, exist_ok=True)
    zpath = os.path.join(DIST, f"Swoop-{name}.zip")
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for arc in sorted(files):
            info = zipfile.ZipInfo(arc.replace(os.sep, "/"), date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            with open(files[arc], "rb") as fh:
                z.writestr(info, fh.read())
    preview(name, mod)
    return zpath, len([f for f in files if f.endswith(".png")])


def preview(name, mod):
    """A 2x contact sheet of every texture on a mid-grey background, for review."""
    tables = [mod.TEXTURES] + list(getattr(mod, "OVERLAYS", {}).values())
    imgs = [fn() for t in tables for fn in t.values()]
    big = [i for i in imgs if i.width > 64 or i.height > 64]
    small = [i for i in imgs if i.width <= 64 and i.height <= 64]
    cols, cell = 4, 512 + 24
    rows = (len(big) + cols - 1) // cols
    scols, scell = 16, 136
    srows = (len(small) + scols - 1) // scols
    sheet = Image.new("RGBA", (max(cols * cell, scols * scell), rows * cell + srows * scell), (90, 90, 110, 255))
    for i, img in enumerate(big):
        b = img.resize((img.width * 2, img.height * 2), Image.NEAREST)
        sheet.alpha_composite(b, ((i % cols) * cell + 12, (i // cols) * cell + 12))
    for i, img in enumerate(small):
        b = img.resize((img.width * 2, img.height * 2), Image.NEAREST)
        sheet.alpha_composite(b, ((i % scols) * scell + 4, rows * cell + (i // scols) * scell + 4))
    sheet.save(os.path.join(DIST, f"preview-{name}.png"))


def main():
    ratio = contrast(LABEL_TEXT, SWOOP)
    assert ratio >= 4.5, f"label contrast too low: {ratio:.2f}"
    only = sys.argv[1:]
    for name, mod in PACKS.items():
        if only and name not in only:
            continue
        zpath, n = build(name, mod)
        print(f"{name}: {zpath}  ({n} textures, label contrast {ratio:.1f}:1)")


if __name__ == "__main__":
    main()
