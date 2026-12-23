#!/usr/bin/env python3
"""Draw the mods' brand textures from the bird in assets/brand/swoop.

    python3 mods/swoop-1.8.9/tools/brand_textures.py

Reads the mark (its outline and its 16x16 pixel version) from assets/brand/swoop, so the
in-game art and the vector mark stay the same shape, and writes, for both mods/swoop-1.8.9 and
mods/modern (src/main/resources/assets/swoop/):

    textures/gui/mark.png       the 16x16 pixel mark, 8x, in warm white, cut-outs clear
    textures/gui/wordmark.png   "SWOOP" in 7x10 pixel capitals (43x10), 8x
    textures/gui/swoop.png      the smooth mark (128px, white, cut-outs clear), for the Swoop theme
    icon.png                    the mod icon (256px), from assets/brand/swoop/icon-1024.png
    icons/icon_16x16.png        the window icon: the mark on an ink tile
    icons/icon_32x32.png        (1.8.9 only)

Run assets/brand/swoop/swoop.mjs first after changing the mark.
"""
import os
import re
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
BRAND = os.path.join(ROOT, "assets", "brand", "swoop")
OUTS = [
    os.path.join(ROOT, "mods", "swoop-1.8.9", "src", "main", "resources", "assets", "swoop"),
    os.path.join(ROOT, "mods", "modern", "src", "main", "resources", "assets", "swoop"),
]

# web/packages/tokens/tokens.json, dark.
WHITE = (0xF3, 0xEF, 0xE7, 255)  # text / accent
INK = (0x14, 0x12, 0x0F, 255)  # on-accent
EDGE = (0x04, 0x04, 0x04, 255)  # the solid bottom edge
CLEAR = (0, 0, 0, 0)


def outline():
    """The mark's outline from swoop.mjs as polygons (even-odd), in a SIZE x SIZE box."""
    src = open(os.path.join(BRAND, "swoop.mjs"), encoding="utf-8").read()
    size = float(re.search(r"const SIZE = (\d+);", src).group(1))
    d = re.search(r'const PATH =\s*"([^"]+)"', src).group(1)
    polys, pts, here = [], [], (0.0, 0.0)
    for cmd, args in re.findall(r"([A-Za-z])([^A-Za-z]*)", d):
        n = [float(v) for v in re.findall(r"-?[\d.]+", args)]
        if cmd == "Z":
            polys.append(pts)
            pts = []
        elif cmd == "H":
            for x in n:
                here = (x, here[1])
                pts.append(here)
        elif cmd in "MLCQ":
            step = {"M": 2, "L": 2, "C": 6, "Q": 4}[cmd]
            for i in range(0, len(n), step):
                ctrl = [here] + [(n[k], n[k + 1]) for k in range(i, i + step, 2)]
                pts += curve(ctrl)
                here = ctrl[-1]
        else:
            sys.exit("brand_textures: swoop.mjs uses the path command " + cmd)
    return size, polys


def curve(ctrl, steps=16):
    """Points along a Bezier curve (or a line or a move), without its start."""
    if len(ctrl) == 2:
        return [ctrl[1]]
    out = []
    for i in range(1, steps + 1):
        t, p = i / steps, ctrl
        while len(p) > 1:
            p = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(p, p[1:])]
        out.append(p[0])
    return out


def pixel_mask():
    """The 16x16 mark, as swoop.mjs wrote it."""
    svg = open(os.path.join(BRAND, "swoop-pixel.svg"), encoding="utf-8").read()
    on = {(int(x), int(y)) for x, y in re.findall(r'<rect x="(\d+)" y="(\d+)"', svg)}
    if not on:
        sys.exit("brand_textures: no pixels in swoop-pixel.svg; run swoop.mjs first")
    return [[(x, y) in on for x in range(16)] for y in range(16)]


def scaled(img, k):
    return img.resize((img.width * k, img.height * k), Image.NEAREST)


def mark(mask):
    img = Image.new("RGBA", (16, 16), CLEAR)
    for y, row in enumerate(mask):
        for x, v in enumerate(row):
            if v:
                img.putpixel((x, y), WHITE)
    return scaled(img, 8)


# 7x10 capitals: '#' face, 'd' the edge under a bar or stem.
LETTERS = {
    "S": [".#####.", "#######", "##ddd##", "##...dd", "######.", "d######", ".dddd##", "#######", "######d", "dddddd."],
    "W": ["##...##", "##...##", "##...##", "##...##", "##.#.##", "#######", "#######", "###d###", "##d.d##", "dd...dd"],
    "O": [".#####.", "#######", "##ddd##", "##...##", "##...##", "##...##", "##...##", "#######", "d#####d", ".ddddd."],
    "P": ["######.", "#######", "##ddd##", "##...##", "#######", "######d", "##dddd.", "##.....", "##.....", "dd....."],
}


def wordmark(text="SWOOP", gap=2):
    width = sum(len(LETTERS[c][0]) for c in text) + gap * (len(text) - 1)
    img = Image.new("RGBA", (width, 10), CLEAR)
    x = 0
    for c in text:
        for y, row in enumerate(LETTERS[c]):
            for i, ch in enumerate(row):
                if ch != ".":
                    img.putpixel((x + i, y), WHITE if ch == "#" else EDGE)
        x += len(LETTERS[c][0]) + gap
    return scaled(img, 8)


def smooth_mark(size=128, ss=8):
    """The vector mark, anti-aliased: drawn at ss times the size, then scaled down."""
    from PIL import ImageChops, ImageDraw
    box, polys = outline()
    n = size * ss
    mask = Image.new("1", (n, n), 0)
    for p in polys:  # even-odd: each outline flips what's inside it
        one = Image.new("1", (n, n), 0)
        ImageDraw.Draw(one).polygon([(x * n / box, y * n / box) for x, y in p], fill=1)
        mask = ImageChops.logical_xor(mask, one)
    img = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    img.putalpha(mask.convert("L").resize((size, size), Image.LANCZOS))
    return img


def window_icon(size):
    """The mark on an ink tile with stepped corners, for the game window."""
    img = Image.new("RGBA", (size, size), INK)
    step = max(1, size // 16)
    for y in range(size):
        for x in range(size):
            # Stepped (two-step) corners, like the in-game panels.
            dx = min(x, size - 1 - x)
            dy = min(y, size - 1 - y)
            if dx + dy < 2 * step and dx < 2 * step and dy < 2 * step and not (dx >= step and dy >= step):
                img.putpixel((x, y), CLEAR)
    inner = size * 7 // 8
    art = smooth_mark(inner)
    white = Image.new("RGBA", art.size, WHITE)
    white.putalpha(art.getchannel("A"))
    off = (size - inner) // 2
    img.alpha_composite(white, (off, off))
    return img


def main():
    mask = pixel_mask()
    icon = Image.open(os.path.join(BRAND, "icon-1024.png")).convert("RGBA").resize((256, 256), Image.LANCZOS)
    outs = {
        "textures/gui/mark.png": mark(mask),
        "textures/gui/wordmark.png": wordmark(),
        "textures/gui/swoop.png": smooth_mark(),
        "icon.png": icon,
    }
    legacy = {
        "icons/icon_16x16.png": window_icon(16),
        "icons/icon_32x32.png": window_icon(32),
    }
    for n, out in enumerate(OUTS):
        files = dict(outs, **legacy) if n == 0 else outs
        for rel, img in files.items():
            path = os.path.join(out, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            img.save(path, optimize=True)
    print("brand textures -> " + ", ".join(os.path.relpath(o, ROOT) for o in OUTS))


if __name__ == "__main__":
    main()
