"""Drawing primitives and the Swoop UI look, shared by every pack version.

Everything here is drawn from scratch: shapes, bevels and small pixel-art glyphs
written out below. No texture from Minecraft is read, copied or traced; the
layouts (where a slot or an arrow sits) come from the game's own GUI code, which
places its textures at fixed coordinates.
"""

from PIL import Image

# ---------------------------------------------------------------- palette
# The launcher's dark tokens (web/packages/tokens/tokens.json), which the mod's menu uses
# too. build.py checks these against that file, so the three can't drift apart.
TOKENS = {
    "bg": "#0D0C0B",
    "raised": "#181715",
    "muted": "#23211E",
    "text": "#F3EFE7",
    "text-muted": "#A8A196",
    "accent": "#F3EFE7",
    "accent-strong": "#FFFFFF",
    "on-accent": "#14120F",
    "ok": "#5BD98A",
    "warn": "#F2C94C",
    "danger": "#FF6B7F",
}


def _token(name):
    h = TOKENS[name][1:]
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def grey(v, a=255):
    """A grey of the launcher's family: slightly warm, like its surfaces.
    grey(23) is `raised` and grey(33) is `muted`, exactly."""
    return (v + round(v / 20), v, v - round(v / 12), a)


OUTLINE = grey(7)
PANEL = _token("muted")            # card body
PANEL_HI = grey(46)                # 1px top highlight on cards
EDGE = _token("bg")                # the solid "3D" bottom edge
INSET = grey(18)                   # wells, previews, text fields
INSET_RIM = grey(54)
SLOT = _token("raised")
SLOT_SHADE = grey(9)
SLOT_LIP = grey(60)
MUTED = grey(82)                   # empty arrows, plus signs, disabled glyphs
GHOST = grey(56)                   # shapes that only hint at what goes there
# The accent. Swoop is monotone (tokens: dark `accent` is the text colour,
# warm white), so the accent is warm white and its shades are warm greys.
SWOOP = _token("accent")
SWOOP_HI = _token("accent-strong")  # top highlights
SWOOP_DARK = _token("text-muted")  # bottom edges and inner rings
SWOOP_DEEP = (92, 86, 78, 255)     # #5C564E: selected fills, grip lines
INK = _token("on-accent")          # dark glyphs drawn on the accent
WHITE = (240, 236, 228, 255)
OK = _token("ok")
WARN = _token("warn")
DANGER = _token("danger")
DANGER_DEEP = (110, 40, 52, 255)   # fills behind white text
CLEAR = (0, 0, 0, 0)

# Text the game draws in a fixed #404040 on container panels can't be
# recoloured by a pack in 1.8.9, so every such label sits on a warm-white band:
# contrast(#404040, #F3EFE7) is about 9:1.
LABEL_TEXT = (64, 64, 64)


def contrast(a, b):
    def lum(c):
        def ch(v):
            v /= 255
            return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2])
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


# Pixels cut from each end of the first rows to round a corner, by radius.
CUTS = {0: [], 1: [1], 2: [2, 1], 3: [3, 1, 1], 4: [4, 2, 1, 1], 5: [5, 3, 2, 1, 1]}


def new(w=256, h=256):
    return Image.new("RGBA", (w, h), CLEAR)


def px(img, x, y, c):
    if 0 <= x < img.width and 0 <= y < img.height:
        img.putpixel((x, y), c)


def hline(img, x0, x1, y, c):
    for x in range(x0, x1 + 1):
        px(img, x, y, c)


def vline(img, x, y0, y1, c):
    for y in range(y0, y1 + 1):
        px(img, x, y, c)


def rect(img, x, y, w, h, c):
    for yy in range(y, y + h):
        hline(img, x, x + w - 1, yy, c)


def rrect(img, x, y, w, h, c, r=2, top=True, bottom=True):
    """Filled rectangle with pixel-stepped round corners."""
    cuts = CUTS[min(r, 5)]
    for row in range(h):
        cut = 0
        if top and row < len(cuts):
            cut = cuts[row]
        if bottom and (h - 1 - row) < len(cuts):
            cut = max(cut, cuts[h - 1 - row])
        hline(img, x + cut, x + w - 1 - cut, y + row, c)


def card(img, x, y, w, h, r=4, body=PANEL, edge=EDGE, outline=OUTLINE, edge_h=3, hi=PANEL_HI):
    """The Swoop card: outline, body, top highlight and a solid bottom edge."""
    rrect(img, x, y, w, h, outline, r)
    rrect(img, x + 1, y + 1, w - 2, h - 2, edge, max(r - 1, 0))
    rrect(img, x + 1, y + 1, w - 2, h - 2 - edge_h, body, max(r - 1, 0))
    if hi:
        cut = CUTS[max(r - 1, 0)]
        c0 = cut[0] if cut else 0
        hline(img, x + 1 + c0 + 1, x + w - 3 - c0, y + 1, hi)


def band(img, x0, y0, x1, y1, r=2):
    """Swoop label band (behind text the game draws in #404040)."""
    rrect(img, x0, y0, x1 - x0 + 1, y1 - y0 + 1, SWOOP_DARK, r)
    rrect(img, x0, y0, x1 - x0 + 1, y1 - y0, SWOOP, r)
    hline(img, x0 + r + 1, x1 - r - 1, y0, SWOOP_HI)


def title_band(img, y=6, x0=5, x1=170):
    """The band behind a title whose text starts on row y. The slots below start 11 rows
    further down, so one row of panel stays between the two."""
    band(img, x0, y - 2, x1, y + 8)


def label_band(img, y, x0=5, x1=76):
    """The band behind "Inventory" on row y: a row tighter on top, where slots end close."""
    band(img, x0, y - 1, x1, y + 8)


def well(img, x, y, w, h, r=2, fill=INSET):
    """A recessed area: previews, lists, text fields."""
    rrect(img, x, y, w, h, OUTLINE, r)
    rrect(img, x + 1, y + 1, w - 2, h - 2, fill, max(r - 1, 0))
    hline(img, x + r, x + w - 1 - r, y + h - 1, INSET_RIM)


def slot(img, ix, iy, size=16, accent=False):
    """An item slot. (ix, iy) is where the game draws the 16x16 item.

    Bevelled like a well: dark top/left, light bottom/right, so slots placed
    edge to edge (18px apart) still read as separate cells."""
    x, y, s = ix - 1, iy - 1, size + 2
    if accent:
        rrect(img, x - 1, y - 1, s + 2, s + 2, SWOOP, 2)
    rrect(img, x, y, s, s, SLOT_SHADE, 1)
    vline(img, x + s - 1, y + 1, y + s - 1, SLOT_LIP)
    hline(img, x + 1, x + s - 1, y + s - 1, SLOT_LIP)
    px(img, x + s - 1, y + s - 1, SLOT_LIP if not accent else SWOOP)
    rect(img, x + 1, y + 1, size, size, SLOT)


def big_slot(img, ix, iy):
    """Output slot: the game draws the item centred in a 24x24 box at (ix, iy)."""
    x, y = ix - 1, iy - 1
    rrect(img, x, y, 26, 26, SWOOP, 3)
    rrect(img, x + 1, y + 1, 24, 24, SWOOP_DARK, 2)
    rrect(img, x + 2, y + 2, 22, 22, SLOT, 2)
    hline(img, x + 4, x + 21, y + 23, SLOT_LIP)


def grid(img, x, y, cols, rows, step=18):
    for r in range(rows):
        for c in range(cols):
            slot(img, x + c * step, y + r * step)


def player_inventory(img, x, y, gap=4):
    """Three rows plus the hotbar, as every container lays them out."""
    grid(img, x, y, 9, 3)
    grid(img, x, y + 54 + gap, 9, 1)


# ---------------------------------------------------------------- glyphs
def glyph(img, x, y, art, colors):
    """Draw pixel art from rows of characters; '.' is transparent."""
    for j, row in enumerate(art):
        for i, ch in enumerate(row):
            if ch != "." and ch != " ":
                px(img, x + i, y + j, colors[ch])


ARROW = [  # 22 x 15, pointing right
    "..............#.......",
    "..............##......",
    "..............###.....",
    "..............####....",
    "..............#####...",
    "######################",
    "######################",
    "######################",
    "######################",
    "######################",
    "..............#####...",
    "..............####....",
    "..............###.....",
    "..............##......",
    "..............#.......",
]


def arrow(img, x, y, c):
    """22x15 arrow with its top-left at (x, y)."""
    glyph(img, x, y, ARROW, {"#": c})


FLAME = [  # 14 x 14
    "......#.......",
    "......##......",
    ".....###......",
    ".....####.....",
    "....#####..#..",
    "...######.##..",
    "...#########..",
    "..##########..",
    "..####oo####..",
    ".####oooo####.",
    ".####oooo####.",
    ".####oooo####.",
    "..####oo####..",
    "...########...",
]


def flame(img, x, y, outer, inner):
    glyph(img, x, y, FLAME, {"#": outer, "o": inner})


PLUS = [
    "..##..",
    "..##..",
    "######",
    "######",
    "..##..",
    "..##..",
]

CROSS = [  # 13 x 13
    "##.........##",
    "###.......###",
    ".###.....###.",
    "..###...###..",
    "...###.###...",
    "....#####....",
    ".....###.....",
    "....#####....",
    "...###.###...",
    "..###...###..",
    ".###.....###.",
    "###.......###",
    "##.........##",
]

CHECK = [  # 13 x 11
    "...........##",
    "..........###",
    ".........###.",
    "........###..",
    "##.....###...",
    "###...###....",
    ".###.###.....",
    "..#####......",
    "...###.......",
    "....#........",
    ".............",
]

GEM = [  # 10 x 10, lapis slot ghost
    "...####...",
    "..######..",
    ".########.",
    "##########",
    "##########",
    ".########.",
    "..######..",
    "...####...",
    "....##....",
    "..........",
]

BOTTLE = [  # 10 x 13, potion slot ghost
    "...####...",
    "...#..#...",
    "....##....",
    "....##....",
    "...####...",
    "..######..",
    ".########.",
    ".########.",
    ".########.",
    ".########.",
    ".########.",
    "..######..",
    "..........",
]

MARK = [  # the Swoop mark, 16 x 16: assets/brand/swoop/swoop-pixel.svg
    "...............#",
    ".............###",
    ".....##########.",
    "...###########..",
    "..##..#######...",
    ".##...####......",
    ".######....##...",
    ".####....#####..",
    "..##############",
    "...######.####..",
    "....###..####...",
    ".......######...",
    "...#########....",
    "..#########.....",
    ".###.####.......",
    "##..............",
]


def _mark_rows():
    """The mark's rows, read from the brand kit's 16x16 SVG when present (so the
    pack follows it), else the copy above. Its eye is a hole."""
    import os
    import re
    svg = os.path.join(os.path.dirname(__file__), "..", "..", "..", "assets", "brand", "swoop", "swoop-pixel.svg")
    try:
        text = open(svg).read()
    except OSError:
        return MARK
    grid = [["."] * 16 for _ in range(16)]
    found = False
    for m in re.finditer(r'<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"', text):
        x, y, w, h = (int(v) for v in m.groups())
        for yy in range(y, min(y + h, 16)):
            for xx in range(x, min(x + w, 16)):
                grid[yy][xx] = "#"
                found = True
    return ["".join(r) for r in grid] if found else MARK


def drop(img, x, y, scale=1, c=SWOOP):
    """The Swoop mark (16x16 grid) at the given scale, in one colour."""
    for j, row in enumerate(_mark_rows()):
        for i, ch in enumerate(row):
            if ch == "#":
                rect(img, x + i * scale, y + j * scale, scale, scale, c)
