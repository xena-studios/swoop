"""Whether two versions of a generated file hold the same thing, whatever their bytes.

Used by check-packs.py and compare-jars.py. The same sources give different bytes on another
machine: zlib compresses zips and PNGs differently, and Mixin writes a refmap's keys in the
order the compiler read the files. So a zip is compared by its entries, a PNG by its pixels
and a refmap by its values. Everything else must match byte for byte. PNGs need Pillow.
"""

import io
import json
import zipfile


def png_same(a, b):
    from PIL import Image

    ia, ib = Image.open(io.BytesIO(a)), Image.open(io.BytesIO(b))
    return ia.size == ib.size and ia.mode == ib.mode and ia.tobytes() == ib.tobytes()


def zip_same(a, b):
    za, zb = zipfile.ZipFile(io.BytesIO(a)), zipfile.ZipFile(io.BytesIO(b))
    if sorted(za.namelist()) != sorted(zb.namelist()):
        return False
    return all(same(n, za.read(n), zb.read(n)) for n in za.namelist())


def json_values(data):
    # Pairs rather than a dict, so a repeated key isn't lost.
    return json.loads(
        data, object_pairs_hook=lambda pairs: ("object", sorted(pairs, key=lambda p: p[0]))
    )


def same(name, a, b):
    if a == b:
        return True
    if name.endswith(".png"):
        return png_same(a, b)
    if name.endswith(".zip"):
        return zip_same(a, b)
    if name.endswith("refmap.json"):
        return json_values(a) == json_values(b)
    return False
