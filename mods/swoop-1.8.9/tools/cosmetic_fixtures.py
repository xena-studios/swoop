#!/usr/bin/env python3
"""Draw the test cape and wings the in-game cosmetics walks wear.

    python3 mods/swoop-1.8.9/tools/cosmetic_fixtures.py

Writes mods/swoop-common/src/test/resources/cosmetics/: cape-test.png (64x32, Minecraft's cape
layout), wings-test.png (64x32: the left wing's outside at (0,0), its inside at (32,0); see
docs/cosmetics.md) and cosmetics.json (both equipped, as the launcher writes it). Test art only,
made to show orientation at a glance: the cape's outside is striped with a light top band, its
inside plain; the wing's outside is pale blue-white with dark tips, its inside a warm grey, and
the root (at the spine) carries a darker strip. Every pixel is drawn here. The real cosmetic art
lives in assets/cosmetics/.
"""
import json
import math
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "swoop-common", "src", "test", "resources", "cosmetics")


def cape():
    img = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    px = img.load()
    teal = (28, 132, 140, 255)
    teal_dark = (18, 90, 98, 255)
    band = (236, 236, 228, 255)
    inside = (54, 58, 64, 255)
    edge = (20, 70, 76, 255)

    def rect(x0, y0, w, h, c):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                px[x, y] = c

    # Outside (seen from behind): diagonal stripes, a light band at the top, a dot low on the left.
    for y in range(1, 17):
        for x in range(1, 11):
            px[x, y] = teal if (x + y) % 4 < 2 else teal_dark
    rect(1, 1, 10, 2, band)
    rect(2, 13, 2, 2, band)
    # Inside, top and bottom, sides.
    rect(12, 1, 10, 16, inside)
    rect(1, 0, 10, 1, edge)
    rect(11, 0, 10, 1, edge)
    rect(0, 1, 1, 16, edge)
    rect(11, 1, 1, 16, edge)
    # Elytra part of the layout (22..45), so an elytra worn over it isn't blank.
    for y in range(0, 22):
        for x in range(22, 46):
            px[x, y] = teal if (x + y) % 4 < 2 else teal_dark
    return img


def wing_edges(s):
    """Top and bottom row of span column s (0 at the root): an arm rising to the wrist, then
    long feathers sweeping out and down to the tip, their ends scalloped."""
    top = 5 - 0.25 * s if s < 16 else 1 + (s - 16) * 0.75
    bottom = 13 + 13 * math.sin(math.pi * (s + 3) / 38)
    # A notch between feathers every 4 columns.
    phase = (s % 4) / 3.0
    bottom -= 2.5 * (1 - abs(phase * 2 - 1))
    return top, min(bottom, 31)


def wing_mask(s, y):
    top, bottom = wing_edges(s)
    return top <= y <= bottom


def wings():
    img = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    px = img.load()
    for y in range(32):
        for s in range(32):
            if not wing_mask(s, y):
                continue
            t = s / 31
            # Outside: pale blue-white, darker toward the tip; a dark strip at the root.
            shade = int(232 - 70 * t)
            out = (shade - 20, shade - 6, 255, 255)
            if s < 2:
                out = (60, 70, 110, 255)
            top, bottom = wing_edges(s)
            if y > top + 5 and s % 4 == 3:
                out = (out[0] - 50, out[1] - 50, out[2] - 60, 255)  # feather lines
            elif y <= top + 1:
                out = (250, 250, 255, 255)  # the arm's light edge
            # Inside: warm grey, plain.
            g = int(150 - 40 * t)
            ins = (g + 30, g + 14, g, 255)
            if s < 2:
                ins = (90, 70, 60, 255)
            px[31 - s, y] = out  # outside: root on the right
            px[32 + s, y] = ins  # inside: root on the left
    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    cape().save(os.path.join(OUT, "cape-test.png"))
    wings().save(os.path.join(OUT, "wings-test.png"))
    doc = {
        "version": 1,
        "player": "00000000000000000000000000000000",
        "equipped": {"cape": "cape-test", "wings": "wings-test"},
        "textures": {"cape-test": "cosmetics/cape-test.png", "wings-test": "cosmetics/wings-test.png"},
    }
    with open(os.path.join(OUT, "cosmetics.json"), "w") as f:
        json.dump(doc, f, indent=2)
        f.write("\n")
    print("fixtures ->", os.path.normpath(OUT))


if __name__ == "__main__":
    main()
