#!/usr/bin/env python3
"""Bake the Swoop style's glyph atlases, from the fonts tools/ui_fonts.py made (tools/fonts/):

    python3 mods/swoop-1.8.9/tools/font_atlases.py          # writes them
    python3 mods/swoop-1.8.9/tools/font_atlases.py --check  # fails if they're out of date

Writes, under assets/swoop/fonts/baked/ in both mods/swoop-1.8.9 and mods/modern, one atlas
per face and pixel size: <face>-<px>.png (white glyphs, coverage in alpha) and <face>-<px>.txt (one line per
glyph: code x y w h xoff yoff advance; offsets from the pen on the baseline, in pixels).

Sizes: body text (DM Sans, Pixelify) is 9 GUI pixels, baked at GUI scales 1 to 4 and 6 so it
lands texel for texel on the screen; headings (Epilogue) are baked for the panel's 16-pixel title
at scales 1 to 4 and at two sizes for the wordmark, plain ASCII only (they're all Swoop's own
words). Sizes in between scale with linear filtering. Glyphs are spaced by the font's true
advances, not the whole pixels hinting rounds them to, so words are as tight as the launcher's;
the pixel face keeps whole pixels. Figures stay proportional: the Latin subset of DM Sans the
launcher uses has no tabular figures, and spacing narrow digits out to the widest leaves gaps. Nothing is rasterised at run time, on any version: the same
atlases draw the same text on 1.7.10 and on 26.x (whose own TrueType fonts would need a
resource pack to reach the game).
"""
import io
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
SRC = os.path.join(HERE, "fonts")
OUTS = [os.path.join(ROOT, "mods", tree, "src", "main", "resources", "assets", "swoop", "fonts", "baked")
        for tree in ("swoop-1.8.9", "modern")]

BODY_PX = [9, 18, 27, 36, 54]
FACES = [
    ("body", "dmsans-medium.ttf", BODY_PX),
    ("strong", "dmsans-semibold.ttf", BODY_PX),
    ("label", "pixelifysans-medium.ttf", BODY_PX),
    ("heading", "epilogue-extrabold.ttf", [16, 32, 48, 64, 80, 120]),
]

CHARS = "".join(chr(c) for c in range(32, 127)) + "".join(chr(c) for c in range(160, 256)) + \
    "‘’“”–—•…←→↑↓€™−"


ASCII = "".join(chr(c) for c in range(32, 127))
# Big enough that hinting no longer rounds an advance noticeably.
TRUE_PX = 2000


def bake(ttf, px, tabular, chars=CHARS, whole=False):
    font = ImageFont.truetype(os.path.join(SRC, ttf), px)
    true = ImageFont.truetype(os.path.join(SRC, ttf), TRUE_PX)
    width = 512 if px <= 27 else 1024
    pad = 2
    x = y = pad
    row = 0
    glyphs = []
    for ch in chars:
        if font.getmask(ch).getbbox() is None and ch != " ":
            # Not in the font (or blank): skip, except space.
            if ch.strip():
                continue
        adv = font.getlength(ch) if whole else true.getlength(ch) * px / TRUE_PX
        l, t, r, b = font.getbbox(ch, anchor="ls")
        w, h = max(0, r - l), max(0, b - t)
        if w and h:
            if x + w + pad > width:
                x = pad
                y += row + pad
                row = 0
            glyphs.append([ord(ch), x, y, w, h, l, t, adv])
            x += w + pad
            row = max(row, h)
        else:
            glyphs.append([ord(ch), 0, 0, 0, 0, 0, 0, adv])
    if tabular:
        # Tabular figures by spacing: every digit as wide as the widest, centred. Off for now
        # (see the module docstring); kept for a font with true tabular forms.
        digits = [g for g in glyphs if chr(g[0]).isdigit()]
        widest = max(g[7] for g in digits)
        for g in digits:
            shift = (widest - g[7]) / 2
            g[5] = int(round(g[5] + shift))
            g[7] = widest
    height = 1
    while height < y + row + pad:
        height *= 2
    mask = Image.new("L", (width, height), 0)
    d = ImageDraw.Draw(mask)
    for code, gx, gy, w, h, l, t, adv in glyphs:
        if w:
            d.text((gx - l, gy - t), chr(code), font=font, fill=255, anchor="ls")
    img = Image.new("RGBA", (width, height), (255, 255, 255, 0))
    img.putalpha(mask)
    png = io.BytesIO()
    img.save(png, format="PNG", optimize=True)
    txt = "".join("%d %d %d %d %d %d %d %.3f\n" % tuple(g) for g in glyphs)
    return png.getvalue(), txt.encode()


def main():
    check = "--check" in sys.argv
    stale = []
    want = {}
    for name, ttf, sizes in FACES:
        for px in sizes:
            png, txt = bake(ttf, px, False, ASCII if name == "heading" else CHARS, name == "label")
            want["%s-%d.png" % (name, px)] = png
            want["%s-%d.txt" % (name, px)] = txt
    for out in OUTS:
        have = os.listdir(out) if os.path.isdir(out) else []
        for f, data in want.items():
            path = os.path.join(out, f)
            old = open(path, "rb").read() if os.path.exists(path) else None
            same = old is not None and (old == data if f.endswith(".txt") else
                    Image.open(io.BytesIO(old)).tobytes() == Image.open(io.BytesIO(data)).tobytes())
            if not same:
                stale.append(os.path.relpath(path, ROOT))
                if not check:
                    os.makedirs(out, exist_ok=True)
                    open(path, "wb").write(data)
        for f in have:
            if f not in want:
                stale.append(os.path.relpath(os.path.join(out, f), ROOT))
                if not check:
                    os.remove(os.path.join(out, f))
    if check:
        if stale:
            sys.exit("font atlases out of date (run mods/swoop-1.8.9/tools/font_atlases.py): " + ", ".join(stale))
        print("font atlases up to date")
    else:
        print("%d atlases in %d trees (%d files written)" % (len(want) // 2, len(OUTS), len(stale)))


if __name__ == "__main__":
    main()
