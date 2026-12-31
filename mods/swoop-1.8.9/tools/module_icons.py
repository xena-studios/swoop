#!/usr/bin/env python3
"""Draw Swoop's module icons: one original 16x16 pixel icon per module id, in one atlas.

    python3 mods/swoop-1.8.9/tools/module_icons.py

Writes src/main/resources/assets/swoop/textures/gui/module_icons.png (8 columns of 16x16 cells)
and module_icons.txt (the module ids in cell order). Icons are monotone, like the brand: soft grey
shapes with one part picked out in warm white, and a one-pixel dark shadow, so they read on
Swoop's dark cards and tint cleanly. Red, blue and green appear only where they mean something
(hearts, water, signal).
Every pixel is drawn here; nothing is copied from Minecraft.
"""
import math
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "main", "resources", "assets", "swoop", "textures", "gui")

W = (196, 190, 180, 255)   # soft grey (the shape)
M = (122, 117, 109, 255)   # mid grey
A = (243, 239, 231, 255)   # warm white (the part picked out)
S = (255, 255, 255, 255)   # white highlight
K = (20, 18, 15, 255)      # ink (eyes, holes)
R = (251, 113, 140, 255)   # red (hearts, danger)
B = (110, 170, 245, 255)   # blue (water)
G = (107, 216, 138, 255)   # green (signal)
SHADOW = (4, 4, 4, 200)


class Icon:
    def __init__(self):
        self.px = {}

    def p(self, x, y, c=W):
        if 0 <= x < 16 and 0 <= y < 16:
            self.px[(x, y)] = c

    def rect(self, x, y, w, h, c=W):
        for i in range(x, x + w):
            for j in range(y, y + h):
                self.p(i, j, c)

    def box(self, x, y, w, h, c=W):
        self.rect(x, y, w, 1, c)
        self.rect(x, y + h - 1, w, 1, c)
        self.rect(x, y, 1, h, c)
        self.rect(x + w - 1, y, 1, h, c)

    def line(self, x0, y0, x1, y1, c=W):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(n + 1):
            self.p(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), c)

    def circle(self, cx, cy, r, c=W, fill=False):
        for y in range(16):
            for x in range(16):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if (fill and d <= r) or (not fill and r - 0.75 <= d <= r + 0.25):
                    self.p(x, y, c)

    def text(self, s, x, y, c=W):
        """3x5 pixel digits/letters for the few icons that are words."""
        font = {
            "F": ["111", "100", "110", "100", "100"], "3": ["111", "001", "011", "001", "111"],
            "1": ["010", "110", "010", "010", "111"], "7": ["111", "001", "010", "010", "010"],
            ".": ["000", "000", "000", "000", "010"], "C": ["111", "100", "100", "100", "111"],
            "P": ["111", "101", "111", "100", "100"], "S": ["111", "100", "111", "001", "111"],
        }
        for ch in s:
            for j, row in enumerate(font[ch]):
                for i, b in enumerate(row):
                    if b == "1":
                        self.p(x + i, y + j, c)
            x += 4

    def image(self):
        img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        for (x, y), c in self.px.items():  # shadow first
            if (x + 1, y + 1) not in self.px and x + 1 < 16 and y + 1 < 16:
                img.putpixel((x + 1, y + 1), SHADOW)
        for (x, y), c in self.px.items():
            img.putpixel((x, y), c)
        return img


def icon(fn):
    i = Icon()
    fn(i)
    return i.image()


def fps(i):  # a gauge with a white needle
    i.circle(8, 9, 6.5)
    i.rect(2, 13, 12, 1, (0, 0, 0, 0))
    i.line(8, 9, 12, 5, A)
    i.p(8, 9, S)
    for x, y in [(3, 9), (4, 5), (8, 3), (12, 9)]:
        i.p(x, y, M)


def cps(i):  # a mouse with the left button lit
    i.box(4, 2, 8, 12)
    i.rect(5, 3, 3, 4, A)
    i.rect(8, 3, 1, 4, W)
    i.rect(5, 7, 6, 1, W)


def keystrokes(i):  # W A S D keys
    i.box(6, 2, 5, 5, A)
    for x in (1, 6, 11):
        i.box(x, 8, 5, 5)
    i.rect(8, 4, 1, 1, A)


def armor(i):  # a chestplate
    i.rect(3, 3, 3, 2)
    i.rect(10, 3, 3, 2)
    i.rect(3, 5, 10, 2)
    i.rect(4, 7, 8, 6)
    i.rect(7, 3, 2, 2, (0, 0, 0, 0))
    i.rect(7, 8, 2, 4, A)


def potions(i):  # a bottle with white liquid
    i.rect(7, 1, 2, 3)
    i.rect(6, 1, 4, 1, M)
    i.circle(8, 10, 4.6, fill=True)
    i.circle(8, 10, 3.2, A, fill=True)
    i.p(6, 8, S)


def coords(i):  # a map pin over the ground
    i.rect(6, 2, 4, 1, A)
    i.rect(5, 3, 6, 4, A)
    i.rect(6, 7, 4, 2, A)
    i.rect(7, 9, 2, 2, A)
    i.rect(7, 4, 2, 2, K)
    i.rect(2, 13, 12, 1, M)


def ping(i):  # signal bars
    for n, (x, h) in enumerate([(2, 3), (6, 6), (10, 9)]):
        i.rect(x, 14 - h, 3, h, G if n < 2 else W)


def clock(i):
    i.circle(8, 8, 6.5)
    i.line(8, 8, 8, 4, A)
    i.line(8, 8, 11, 8)


def combo(i):  # two crossed swords
    i.line(3, 3, 12, 12)
    i.line(12, 3, 3, 12, A)
    i.rect(2, 11, 3, 1, M)
    i.rect(11, 11, 3, 1, M)


def reach(i):  # a ruler with an arrow
    i.box(1, 9, 14, 5)
    for x in range(3, 14, 3):
        i.rect(x, 9, 1, 2)
    i.line(2, 5, 13, 5, A)
    i.p(12, 4, A)
    i.p(12, 6, A)


def crosshair(i):
    i.rect(7, 1, 2, 5)
    i.rect(7, 10, 2, 5)
    i.rect(1, 7, 5, 2)
    i.rect(10, 7, 5, 2)
    i.rect(7, 7, 2, 2, A)


def zoom(i):  # magnifier
    i.circle(6.5, 6.5, 4.5)
    i.circle(6.5, 6.5, 3.2, (243, 239, 231, 110), fill=True)
    i.line(10, 10, 14, 14, A)
    i.line(10, 11, 13, 14, A)


def fullbright(i):  # a sun
    i.circle(8, 8, 3.2, A, fill=True)
    for a in range(8):
        r = a * math.pi / 4
        i.p(round(8 + math.cos(r) * 6) - 1, round(8 + math.sin(r) * 6) - 1, S)


def hitboxes(i):  # a figure inside a box
    i.box(2, 1, 12, 14, A)
    i.rect(6, 3, 4, 4)
    i.rect(5, 8, 6, 5)


def hitcolor(i):  # a heart
    i.rect(3, 4, 4, 3, R)
    i.rect(9, 4, 4, 3, R)
    i.rect(2, 5, 12, 3, R)
    i.rect(3, 8, 10, 2, R)
    i.rect(5, 10, 6, 2, R)
    i.rect(7, 12, 2, 1, R)
    i.p(4, 5, W)


def itemmodel(i):  # a sword, held
    i.line(4, 12, 12, 4)
    i.line(5, 12, 12, 5)
    i.rect(3, 10, 4, 1, A)
    i.rect(4, 9, 1, 4, A)
    i.p(2, 13, M)


def lowfire(i):  # a small flame low down
    i.rect(5, 10, 6, 4, A)
    i.rect(6, 8, 4, 2, A)
    i.rect(7, 6, 2, 2, S)
    i.rect(7, 11, 2, 2, S)
    i.rect(2, 14, 12, 1, M)


def particles(i):  # sparkles
    for (x, y, c) in [(4, 4, A), (11, 6, W), (6, 11, S), (12, 12, A)]:
        i.p(x, y, c)
        i.p(x - 1, y, c)
        i.p(x + 1, y, c)
        i.p(x, y - 1, c)
        i.p(x, y + 1, c)


def clearwater(i):  # a droplet
    i.circle(8, 10, 4.4, B, fill=True)
    i.line(8, 2, 5, 8, B)
    i.line(8, 2, 11, 8, B)
    i.rect(7, 4, 2, 4, B)
    i.p(6, 9, W)


def nofog(i):  # a cloud, crossed out
    i.rect(3, 7, 10, 4, M)
    i.circle(6, 7, 2.5, M, fill=True)
    i.circle(10, 6, 3, M, fill=True)
    i.line(2, 13, 14, 2, A)


def oldanimations(i):  # "1.7"
    i.text("1.7", 2, 5, A)
    i.rect(2, 12, 12, 1, M)


def togglesprint(i):  # a forward arrow with speed lines
    i.line(6, 3, 12, 8, A)
    i.line(6, 13, 12, 8, A)
    i.rect(1, 6, 4, 1)
    i.rect(2, 9, 4, 1)
    i.rect(1, 12, 3, 1, M)


def waypoints(i):  # a beacon beam over a block
    i.rect(7, 1, 2, 9, A)
    i.rect(6, 1, 1, 9, S)
    i.box(4, 10, 8, 5)


def skins3d(i):  # a cube head
    i.rect(4, 4, 8, 8, A)
    i.line(4, 4, 7, 1)
    i.line(12, 4, 15, 1)
    i.rect(7, 1, 8, 1)
    i.rect(14, 1, 1, 8)
    i.line(12, 12, 15, 9)
    i.rect(6, 7, 1, 1, K)
    i.rect(9, 7, 1, 1, K)


def entityculling(i):  # an eye behind a wall
    i.rect(4, 5, 8, 1)
    i.rect(2, 6, 2, 1)
    i.rect(12, 6, 2, 1)
    i.rect(1, 7, 1, 2)
    i.rect(14, 7, 1, 2)
    i.rect(2, 9, 2, 1)
    i.rect(12, 9, 2, 1)
    i.rect(4, 10, 8, 1)
    i.rect(7, 6, 3, 4, A)
    i.rect(9, 3, 2, 10, M)


def chunks(i):  # a grid of chunks with one lit
    for x in (2, 7, 12):
        i.rect(x, 2, 1, 12, M)
    for y in (2, 7, 12):
        i.rect(2, y, 11, 1, M)
    i.rect(8, 8, 4, 4, A)


def memory(i):  # a chip
    i.box(4, 4, 8, 8)
    i.rect(6, 6, 4, 4, A)
    for k in (5, 8, 11):
        i.p(k, 2)
        i.p(k, 13)
        i.p(2, k)
        i.p(13, k)


def renderer(i):  # terrain with a fast arrow
    i.line(1, 13, 5, 8, M)
    i.line(5, 8, 8, 11, M)
    i.line(8, 11, 13, 5, M)
    i.rect(1, 14, 14, 1, M)
    i.line(4, 4, 11, 4, A)
    i.p(10, 3, A)
    i.p(10, 5, A)


def betterf3(i):
    i.text("F3", 4, 3, A)
    i.rect(3, 10, 10, 1, M)
    i.rect(3, 12, 7, 1, M)


def hudstyle(i):  # a palette
    i.circle(8, 8, 6, M, fill=True)
    i.circle(10, 10, 1.6, (0, 0, 0, 0), fill=True)
    for (x, y, c) in [(5, 5, A), (8, 4, R), (11, 6, B), (5, 9, G)]:
        i.rect(x, y, 2, 2, c)


def interface(i):  # a window
    i.box(1, 2, 14, 12)
    i.rect(1, 2, 14, 3)
    i.p(3, 3, A)
    i.p(5, 3, M)
    i.rect(3, 7, 6, 1, A)
    i.rect(3, 9, 9, 1, M)


def menus(i):  # stacked buttons
    i.rect(3, 3, 10, 3, A)
    i.box(3, 7, 10, 3)
    i.box(3, 11, 10, 3)


def cosmetics(i):  # a cape, flaring out from its collar
    i.rect(5, 2, 6, 2, W)
    for y in range(4, 14):
        half = 3 + (y - 4) * 0.45
        i.rect(round(8 - half), y, round(2 * half), 1, A)
    i.line(6, 6, 5, 12, S)
    i.line(9, 6, 10, 12, S)


def badges(i):  # a name plate with a small swoop in front
    i.rect(1, 5, 14, 7, M)
    i.circle(4.5, 8.5, 2.6, A, fill=True)
    i.p(3, 7, S)
    i.rect(8, 8, 5, 1, W)


def friendtoasts(i):  # a note in the corner with a person on it
    i.box(1, 3, 14, 10)
    i.circle(5, 7, 1.6, A, fill=True)
    i.rect(3, 9, 5, 2, A)
    i.rect(9, 6, 4, 1, W)
    i.rect(9, 9, 3, 1, M)


def compass(i):
    i.circle(8, 8, 6.5)
    i.line(8, 8, 10, 3, R)
    i.line(8, 8, 5, 12, A)
    i.line(9, 8, 10, 4, R)


def ram(i):  # a memory stick
    i.rect(1, 4, 14, 6)
    for x in (3, 7, 11):
        i.rect(x, 5, 2, 3, A)
    for x in range(2, 14, 2):
        i.p(x, 11, M)


def session(i):  # an hourglass
    i.rect(3, 1, 10, 2)
    i.rect(3, 13, 10, 2)
    i.line(4, 3, 7, 7)
    i.line(11, 3, 8, 7)
    i.line(7, 8, 4, 12)
    i.line(8, 8, 11, 12)
    i.rect(6, 4, 4, 2, A)
    i.rect(5, 11, 6, 2, A)


def stopwatch(i):
    i.rect(6, 0, 4, 1, A)
    i.rect(7, 1, 2, 2)
    i.circle(8, 9, 5.7)
    i.line(8, 9, 10, 6, A)
    i.p(13, 3, A)


def server(i):  # a rack with its lights on
    for y in (2, 6, 10):
        i.box(2, y, 12, 4)
        i.p(4, y + 1, G)
        i.p(4, y + 2, G)
        i.rect(8, y + 1, 4, 1, M)


def online(i):  # two people
    i.circle(11, 5, 2.2, M, fill=True)
    i.rect(9, 9, 5, 5, M)
    i.circle(6, 5, 2.6, A, fill=True)
    i.rect(2, 9, 8, 5, A)


def worldtime(i):  # the sun coming up
    i.circle(8, 10, 4, A, fill=True)
    i.rect(0, 11, 16, 5, (0, 0, 0, 0))
    i.rect(1, 11, 14, 1)
    i.rect(3, 13, 10, 1, M)
    for x, y in [(8, 3), (3, 5), (12, 5), (1, 8), (14, 8)]:
        i.p(x, y, A)


def day(i):  # a calendar page
    i.box(2, 3, 12, 11)
    i.rect(2, 3, 12, 3)
    i.rect(4, 1, 2, 3, M)
    i.rect(10, 1, 2, 3, M)
    i.rect(7, 8, 3, 3, A)


def light(i):  # a torch
    i.rect(7, 7, 2, 8, M)
    i.rect(6, 4, 4, 3, A)
    i.rect(7, 2, 2, 2, S)
    for x, y in [(3, 3), (12, 3), (3, 7), (12, 7)]:
        i.p(x, y, A)


def speed(i):  # a double arrow
    for x in (2, 7):
        c = A if x == 7 else W
        for k in range(2):
            i.line(x + k, 3, x + k + 5, 8, c)
            i.line(x + k, 13, x + k + 5, 8, c)


def rotation(i):  # a turning arrow
    i.circle(8, 8, 5.5)
    i.rect(8, 1, 7, 6, (0, 0, 0, 0))
    i.rect(8, 2, 2, 2)
    i.line(10, 0, 13, 3, A)
    i.line(10, 6, 13, 3, A)
    i.rect(10, 2, 3, 3, A)
    i.rect(7, 7, 2, 2, A)


def nethercoords(i):  # a portal frame
    i.rect(3, 1, 10, 14, M)
    i.rect(5, 3, 6, 10, A)
    i.line(6, 11, 9, 5, W)


def saturation(i):  # a drumstick
    i.circle(9.5, 6.5, 4.4, W, fill=True)
    i.circle(10, 6, 2.6, A, fill=True)
    i.line(6, 10, 3, 13)
    i.line(5, 10, 3, 12)
    i.p(2, 13, A)
    i.p(3, 14, A)


def xp(i):  # an experience orb
    i.circle(8, 8, 5.5, G, fill=True)
    i.circle(8, 8, 3, A, fill=True)
    i.p(5, 5, S)


def arrows(i):
    i.line(3, 12, 12, 3)
    i.rect(9, 2, 5, 1, A)
    i.rect(13, 2, 1, 5, A)
    i.rect(11, 3, 2, 2, A)
    i.rect(1, 11, 2, 1, M)
    i.rect(4, 13, 1, 2, M)
    i.p(2, 13, M)


def helditems(i):  # a pile of blocks
    i.box(5, 2, 6, 6, A)
    i.box(1, 8, 7, 6)
    i.box(8, 8, 7, 6)
    i.rect(7, 4, 2, 2, A)


def totems(i):  # a little figure with its arms out
    i.rect(5, 1, 6, 5, A)
    i.p(6, 3, K)
    i.p(9, 3, K)
    i.rect(2, 6, 12, 2)
    i.rect(5, 8, 6, 4, A)
    i.rect(6, 12, 4, 3)


def freeslots(i):  # inventory slots, one taken
    for y in (2, 8):
        for x in (2, 8):
            i.box(x, y, 6, 6)
    i.rect(4, 4, 2, 2, A)


def lowfps(i):  # a frame rate that dips
    i.line(1, 5, 4, 5)
    i.line(5, 6, 6, 10)
    i.rect(6, 11, 3, 3, A)
    i.line(9, 10, 10, 6)
    i.line(11, 5, 14, 5)


def frametime(i):  # one frame, measured
    i.box(2, 2, 12, 8)
    i.rect(4, 4, 8, 4, M)
    i.rect(2, 13, 12, 1, A)
    i.rect(2, 12, 1, 3, A)
    i.rect(13, 12, 1, 3, A)


def tps(i):  # a server with its pulse
    i.box(1, 1, 14, 5)
    i.p(3, 3, G)
    i.p(5, 3, G)
    i.line(1, 11, 5, 11, A)
    i.line(6, 10, 7, 8, A)
    i.line(8, 9, 9, 13, A)
    i.line(10, 12, 11, 11, A)
    i.line(12, 11, 14, 11, A)


ICONS = [
    ("fps", fps), ("cps", cps), ("keystrokes", keystrokes), ("armor", armor),
    ("potions", potions), ("coords", coords), ("ping", ping), ("clock", clock),
    ("combo", combo), ("reach", reach), ("crosshair", crosshair), ("zoom", zoom),
    ("fullbright", fullbright), ("hitboxes", hitboxes), ("hitcolor", hitcolor), ("itemmodel", itemmodel),
    ("lowfire", lowfire), ("particles", particles), ("clearwater", clearwater), ("nofog", nofog),
    ("oldanimations", oldanimations), ("togglesprint", togglesprint), ("waypoints", waypoints), ("skins3d", skins3d),
    ("perf.entityculling", entityculling), ("perf.chunks", chunks), ("perf.memory", memory), ("perf.renderer", renderer),
    ("betterf3", betterf3), ("sprintstatus", togglesprint), ("hudstyle", hudstyle), ("interface", interface),
    ("menus", menus), ("cosmetics", cosmetics), ("badges", badges), ("friendtoasts", friendtoasts),
    ("compass", compass), ("memory", ram), ("session", session), ("stopwatch", stopwatch),
    ("server", server), ("online", online), ("worldtime", worldtime), ("day", day),
    ("light", light), ("speed", speed), ("rotation", rotation), ("nethercoords", nethercoords),
    ("saturation", saturation), ("xp", xp), ("arrows", arrows), ("helditems", helditems),
    ("totems", totems), ("freeslots", freeslots),
    ("lowfps", lowfps), ("frametime", frametime), ("tps", tps),
]


def main():
    cols = 8
    rows = (len(ICONS) + cols - 1) // cols
    atlas = Image.new("RGBA", (cols * 16, rows * 16), (0, 0, 0, 0))
    for n, (_, fn) in enumerate(ICONS):
        atlas.paste(icon(fn), ((n % cols) * 16, (n // cols) * 16))
    os.makedirs(OUT, exist_ok=True)
    atlas.save(os.path.join(OUT, "module_icons.png"))
    with open(os.path.join(OUT, "module_icons.txt"), "w") as f:
        f.write("\n".join(i for i, _ in ICONS) + "\n")
    preview = atlas.resize((atlas.width * 6, atlas.height * 6), Image.NEAREST)
    bg = Image.new("RGBA", preview.size, (28, 28, 28, 255))
    bg.alpha_composite(preview)
    bg.save(os.path.join(HERE, "module_icons_preview.png"))
    print(f"{len(ICONS)} icons -> {OUT}")


if __name__ == "__main__":
    main()
