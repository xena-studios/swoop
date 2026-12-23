"""Swoop UI for Minecraft 1.8.9 (pack_format 1).

Each function draws one texture at vanilla's size, with every element at the
coordinates the 1.8.9 GUI code reads it from.
"""

from draw import (
    SWOOP, SWOOP_DARK, SWOOP_DEEP, SWOOP_HI, ARROW, BOTTLE, CHECK, CLEAR, CROSS,
    EDGE, GEM, GHOST, INK, INSET, MUTED, OUTLINE, PANEL, PANEL_HI, PLUS, SLOT,
    WHITE, band, big_slot, card, drop, flame, glyph, grid, hline, new, px,
    player_inventory, rect, rrect, slot, vline, well, arrow,
)
from icons import draw_effects

DANGER = (251, 113, 140, 255)
OK = (107, 216, 138, 255)


def _label(img, y, x1=76):
    """Swoop pill behind the "Inventory" label the game draws at (8, y)."""
    band(img, 4, y - 2, x1, y + 9)


def _title(img, w, x0=4, x1=None, y0=3):
    band(img, x0, y0, (x1 if x1 is not None else w - 5), y0 + 12)


# ---------------------------------------------------------------- widgets
BTN = {
    "normal": dict(outline=OUTLINE, body=(44, 44, 44, 255), hi=(60, 60, 60, 255), edge=(18, 18, 18, 255)),
    "hover": dict(outline=SWOOP, body=(52, 52, 52, 255), hi=(70, 70, 70, 255), edge=SWOOP_DEEP),
    "disabled": dict(outline=(10, 10, 10, 255), body=(26, 26, 26, 255), hi=None, edge=(20, 20, 20, 255)),
}


def button(img, x, y, w, h, state):
    s = BTN[state]
    rrect(img, x, y, w, h, s["outline"], 3)
    rrect(img, x + 1, y + 1, w - 2, h - 2, s["edge"], 2)
    rrect(img, x + 1, y + 1, w - 2, h - 5, s["body"], 2)
    if s["hi"]:
        hline(img, x + 3, x + w - 4, y + 1, s["hi"])


GLOBE = [
    "..####..",
    ".#.##.#.",
    "#..##..#",
    "########",
    "#..##..#",
    ".#.##.#.",
    "..####..",
    "........",
]
LOCK_CLOSED = [
    "..####..",
    ".#....#.",
    ".#....#.",
    "########",
    "###..###",
    "###..###",
    "########",
    "########",
]
LOCK_OPEN = [
    "..####..",
    ".#....#.",
    "......#.",
    "########",
    "###..###",
    "###..###",
    "########",
    "########",
]


def widgets():
    img = new()
    # Hotbar: 9 cells of 20px inside a 1px frame; slightly see-through.
    rrect(img, 0, 0, 182, 22, (6, 6, 6, 235), 3)
    rrect(img, 1, 1, 180, 20, (22, 22, 22, 215), 2)
    for i in range(9):
        x = 1 + i * 20
        rrect(img, x + 1, 2, 18, 18, (14, 14, 14, 225), 2)
        hline(img, x + 3, x + 16, 19, (40, 40, 40, 230))
    # Selected hotbar slot: warm-white ring, 24x24, open in the middle.
    rrect(img, 0, 22, 24, 24, SWOOP, 3)
    rrect(img, 1, 23, 22, 22, SWOOP_DARK, 2)
    rrect(img, 2, 24, 20, 20, CLEAR, 2)
    for x, y in ((2, 24), (21, 24), (2, 43), (21, 43)):
        px(img, x, y, SWOOP_DARK)
    # Buttons (left and right halves are sliced at any width, so the middle is flat).
    button(img, 0, 46, 200, 20, "disabled")
    button(img, 0, 66, 200, 20, "normal")
    button(img, 0, 86, 200, 20, "hover")
    # Language button.
    for i, state in enumerate(("normal", "hover")):
        y = 106 + i * 20
        button(img, 0, y, 20, 20, state)
        glyph(img, 6, y + 4, GLOBE, {"#": SWOOP if state == "hover" else WHITE})
    # Difficulty lock: rows normal / hover / disabled, columns locked / unlocked.
    for col, art in ((0, LOCK_CLOSED), (20, LOCK_OPEN)):
        for row, state in enumerate(("normal", "hover", "disabled")):
            y = 146 + row * 20
            button(img, col, y, 20, 20, state)
            c = {"normal": WHITE, "hover": SWOOP, "disabled": MUTED}[state]
            glyph(img, col + 6, y + 4, art, {"#": c})
    return img


def options_background():
    """Tiled menu background. The game darkens it to a quarter, so the base is
    mid-grey and lands near #121212 on screen, with a faint woven texture."""
    img = new(16, 16)
    base, a, b = (74, 74, 74, 255), (68, 68, 68, 255), (82, 82, 82, 255)
    for y in range(16):
        for x in range(16):
            c = base
            if (x + 2 * y) % 8 == 0:
                c = a
            elif (2 * x + y) % 11 == 0:
                c = b
            px(img, x, y, c)
    return img


# ---------------------------------------------------------------- containers
SMALL_ARROW = [  # 14 x 11
    "........#.....",
    "........##....",
    "........###...",
    "##############",
    "##############",
    "##############",
    "##############",
    "........###...",
    "........##....",
    "........#.....",
    "..............",
]


def inventory():
    img = new()
    card(img, 0, 0, 176, 166)
    for i in range(4):
        slot(img, 8, 8 + i * 18)
    well(img, 26, 7, 52, 72)
    band(img, 84, 14, 136, 24)              # "Crafting" at (86, 16)
    grid(img, 88, 26, 2, 2)
    glyph(img, 125, 38, SMALL_ARROW, {"#": MUTED})
    slot(img, 144, 36, accent=True)
    player_inventory(img, 8, 84)
    # Active-effect card and the effect icons.
    card(img, 0, 166, 120, 32, r=3, edge_h=2)
    draw_effects(img, 0, 198)
    return img


def crafting_table():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, 176)
    grid(img, 30, 17, 3, 3)
    arrow(img, 90, 35, MUTED)
    big_slot(img, 120, 31)
    _label(img, 72)
    player_inventory(img, 8, 84)
    return img


def furnace():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, 176)
    slot(img, 56, 17)
    slot(img, 56, 53)
    flame(img, 56, 36, GHOST, GHOST)
    arrow(img, 80, 35, MUTED)
    big_slot(img, 112, 31)
    _label(img, 72)
    player_inventory(img, 8, 84)
    # Progress sprites: burn time (filled from the bottom) and cook progress.
    flame(img, 176, 0, SWOOP, SWOOP_HI)
    arrow(img, 177, 15, SWOOP)
    return img


def generic_54():
    img = new()
    card(img, 0, 0, 176, 222)
    _title(img, 176)
    grid(img, 8, 18, 9, 6)
    # The chest screen joins rows 0..(17+18*rows) with rows 126..221 of this file.
    _label(img, 128)
    player_inventory(img, 8, 140)
    return img


def dispenser():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, 176)
    grid(img, 62, 17, 3, 3)
    _label(img, 72)
    player_inventory(img, 8, 84)
    return img


def hopper():
    img = new()
    card(img, 0, 0, 176, 133)
    _title(img, 176)
    grid(img, 44, 20, 5, 1)
    _label(img, 39)
    player_inventory(img, 8, 51)
    return img


DOWN_ARROW = [  # 9 x 28
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "..#####..",
    "#########",
    "#########",
    ".#######.",
    ".#######.",
    "..#####..",
    "..#####..",
    "...###...",
    "...###...",
    "....#....",
    "....#....",
]
BUBBLES = [  # 12 x 29
    ".....##.....",
    "....#..#....",
    ".....##.....",
    "............",
    "..##........",
    ".#..#.......",
    ".#..#...##..",
    "..##...#..#.",
    "........##..",
    "............",
    "....###.....",
    "...#...#....",
    "...#...#....",
    "....###.....",
    "............",
    ".##.....##..",
    "#..#...#..#.",
    "#..#...#..#.",
    ".##.....##..",
    "............",
    ".....###....",
    "....#...#...",
    "....#...#...",
    ".....###....",
    "............",
    "..###..###..",
    ".#...##...#.",
    ".#...##...#.",
    "..###..###..",
]


def brewing_stand():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, 176)
    # Pipes from the ingredient to the three bottles.
    c = GHOST
    rect(img, 86, 35, 3, 8, c)
    rect(img, 62, 41, 51, 3, c)
    rect(img, 62, 41, 3, 5, c)
    rect(img, 109, 41, 3, 5, c)
    rect(img, 86, 41, 3, 12, c)
    slot(img, 79, 17)
    for x, y in ((56, 46), (79, 53), (102, 46)):
        slot(img, x, y)
        glyph(img, x + 3, y + 2, BOTTLE, {"#": GHOST})
    glyph(img, 97, 16, DOWN_ARROW, {"#": (34, 34, 34, 255)})
    _label(img, 72)
    player_inventory(img, 8, 84)
    glyph(img, 176, 0, DOWN_ARROW, {"#": SWOOP})
    glyph(img, 185, 0, BUBBLES, {"#": SWOOP_HI})
    return img


def enchanting_table():
    img = new()
    card(img, 0, 0, 176, 166)
    band(img, 4, 2, 56, 14)                  # title at (12, 5)
    well(img, 59, 13, 110, 58)
    slot(img, 15, 47)
    slot(img, 35, 47)
    glyph(img, 38, 50, GEM, {"#": GHOST})
    _label(img, 72, x1=58)
    player_inventory(img, 8, 84)
    # Option buttons, 108x19: normal (y 166), disabled (185), hover (204).
    for y, state in ((166, "normal"), (185, "disabled"), (204, "hover")):
        s = BTN[state]
        rrect(img, 0, y, 108, 19, s["outline"], 2)
        rrect(img, 1, y + 1, 106, 17, s["body"], 1)
        rrect(img, 1, y + 1, 18, 17, s["edge"], 1)   # icon column
        if s["hi"]:
            hline(img, 20, 105, y + 1, s["hi"])
    # Level cost icons, 16x16: enabled (y 223) and disabled (239), 1..3 pips.
    for i in range(3):
        for y, on in ((223, True), (239, False)):
            x0 = 16 * i
            fill = SWOOP if on else MUTED
            for p in range(i + 1):
                cx = x0 + 2 + p * 5 - (i * 5) // 2 + 4
                rrect(img, cx, y + 5, 5, 5, OUTLINE, 1)
                rect(img, cx + 1, y + 6, 3, 3, fill)
    return img


HAMMER = [
    "#####...",
    "#####...",
    "#####...",
    "..##....",
    "..##....",
    "..##....",
    "..##....",
    "........",
]


def anvil():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, 176)
    glyph(img, 9, 5, HAMMER, {"#": INK})
    slot(img, 27, 47)
    glyph(img, 53, 52, PLUS, {"#": MUTED})
    slot(img, 76, 47)
    arrow(img, 102, 48, MUTED)
    slot(img, 134, 47, accent=True)
    player_inventory(img, 8, 84)
    # Name field: enabled (y 166) and disabled (y 182), 110x16.
    well(img, 0, 166, 110, 16, fill=(12, 12, 12, 255))
    rrect(img, 0, 182, 110, 16, (24, 24, 24, 255), 2)
    # Can't-repair cross, drawn over the arrow.
    glyph(img, 176 + 7, 4, CROSS, {"#": DANGER})
    return img


def _tier(img, x, y, n):
    """Beacon tier marker: a little stepped pyramid, n steps tall."""
    steps = n + 1
    top = y - steps * 2
    for step in range(steps):
        w = 4 + step * 4
        rect(img, x - w // 2, top + step * 4, w, 4, SWOOP if step % 2 == 0 else SWOOP_DARK)


def beacon():
    img = new()
    card(img, 0, 0, 230, 219)
    well(img, 9, 6, 106, 93, r=3)
    well(img, 117, 6, 104, 93, r=3)
    _tier(img, 27, 33, 1)
    _tier(img, 27, 58, 2)
    _tier(img, 27, 83, 3)
    _tier(img, 167, 33, 4)
    rrect(img, 38, 105, 90, 24, (26, 26, 26, 255), 3)
    slot(img, 136, 110, accent=True)
    player_inventory(img, 36, 137)
    # Power buttons, 22x22 at y 219: normal, selected, disabled, hover.
    for i, (outline, body, edge) in enumerate((
        (OUTLINE, (44, 44, 44, 255), (18, 18, 18, 255)),
        (SWOOP, SWOOP_DEEP, (40, 37, 33, 255)),
        ((10, 10, 10, 255), (24, 24, 24, 255), (20, 20, 20, 255)),
        (SWOOP, (56, 56, 56, 255), SWOOP_DEEP),
    )):
        x = i * 22
        rrect(img, x, 219, 22, 22, outline, 3)
        rrect(img, x + 1, 220, 20, 20, edge, 2)
        rrect(img, x + 1, 220, 20, 17, body, 2)
    glyph(img, 92, 224, CHECK, {"#": OK})
    glyph(img, 114, 223, CROSS, {"#": DANGER})
    return img


def horse():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, 176)
    slot(img, 8, 18)
    well(img, 25, 17, 54, 54)
    _label(img, 72)
    player_inventory(img, 8, 84)
    # Chest grid (90x54 at y 166) and armour slot (18x18 at y 220) sprites.
    for r in range(3):
        for c in range(5):
            slot(img, 1 + c * 18, 167 + r * 18)
    slot(img, 1, 221)
    return img


CHEVRON = [
    "#....",
    "##...",
    "###..",
    "####.",
    "#####",
    "####.",
    "###..",
    "##...",
    "#....",
]


def villager():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, 176)
    arrow(img, 86, 24, GHOST)
    slot(img, 36, 53)
    slot(img, 62, 53)
    arrow(img, 86, 54, MUTED)
    big_slot(img, 116, 50)
    _label(img, 72)
    player_inventory(img, 8, 84)
    # Trade page buttons, 12x19: columns normal/hover/disabled, rows next/previous.
    for col, state in enumerate(("normal", "hover", "disabled")):
        for row in range(2):
            x, y = 176 + col * 12, row * 19
            button(img, x, y, 12, 19, state)
            c = {"normal": WHITE, "hover": SWOOP, "disabled": MUTED}[state]
            art = CHEVRON if row == 0 else [r[::-1] for r in CHEVRON]
            glyph(img, x + 4, y + 4, art, {"#": c})
    glyph(img, 212 + 7, 4, CROSS, {"#": DANGER})
    return img


# ---------------------------------------------------------------- creative
def _creative_panel(title_to=None, search=False):
    img = new()
    card(img, 0, 0, 195, 136)
    if title_to:
        band(img, 4, 4, title_to, 15)
    grid(img, 9, 18, 9, 5)
    grid(img, 9, 112, 9, 1)
    well(img, 174, 17, 14, 112, r=2)
    if search:
        well(img, 80, 4, 90, 12, fill=(10, 10, 10, 255))
    return img


def tab_items():
    return _creative_panel(title_to=170)


def tab_item_search():
    return _creative_panel(title_to=76, search=True)


def tab_inventory():
    img = new()
    card(img, 0, 0, 195, 136)
    for x, y in ((9, 6), (9, 33), (63, 6), (63, 33)):
        slot(img, x, y)
    well(img, 27, 5, 34, 45)
    grid(img, 9, 54, 9, 3)
    grid(img, 9, 112, 9, 1)
    slot(img, 173, 112)
    glyph(img, 175, 114, CROSS, {"#": (120, 50, 60, 255)})
    return img


def tabs():
    """28x32 tabs: columns are tab positions, rows are top / top selected /
    bottom / bottom selected. Unselected tabs are drawn behind the panel and
    the selected one in front, merging into it."""
    img = new()
    for col in range(6):
        x = col * 28
        left_flush, right_flush = col == 0, col == 5
        # Top, unselected: a darker tab, its last 4 rows hidden by the panel.
        rrect(img, x, 2, 28, 30, OUTLINE, 3, bottom=False)
        rrect(img, x + 1, 3, 26, 29, (22, 22, 22, 255), 2, bottom=False)
        hline(img, x + 3, x + 24, 3, (34, 34, 34, 255))
        # Top, selected: panel colour, merging into the panel below.
        y = 32
        rrect(img, x, y, 28, 32, OUTLINE, 3, bottom=False)
        rrect(img, x + 1, y + 1, 26, 31, PANEL, 2, bottom=False)
        rrect(img, x + 3, y + 1, 22, 2, SWOOP, 1, bottom=False)
        if left_flush:
            vline(img, x, y + 28, y + 31, OUTLINE)
        if right_flush:
            vline(img, x + 27, y + 28, y + 31, OUTLINE)
        if not left_flush:
            rect(img, x, y + 29, 1, 3, PANEL)
        if not right_flush:
            rect(img, x + 27, y + 29, 1, 3, PANEL)
        # Bottom, unselected (first 4 rows hidden by the panel).
        y = 64
        rrect(img, x, y, 28, 30, OUTLINE, 3, top=False)
        rrect(img, x + 1, y, 26, 29, (22, 22, 22, 255), 2, top=False)
        # Bottom, selected: joins the panel's bottom edge.
        y = 96
        rrect(img, x, y, 28, 32, OUTLINE, 3, top=False)
        rrect(img, x + 1, y, 26, 31, EDGE, 2, top=False)
        rrect(img, x + 1, y + 4, 26, 24, PANEL, 2, top=False)
        rrect(img, x + 3, y + 26, 22, 2, SWOOP, 1, top=False)
        if not left_flush:
            rect(img, x, y, 1, 4, EDGE)
        if not right_flush:
            rect(img, x + 27, y, 1, 4, EDGE)
    # Scroll knob: enabled (232, 0) and disabled (244, 0), 12x15.
    rrect(img, 232, 0, 12, 15, SWOOP_DARK, 2)
    rrect(img, 232, 0, 12, 14, SWOOP, 2)
    for gy in (5, 7, 9):
        hline(img, 235, 240, gy, SWOOP_DEEP)
    rrect(img, 244, 0, 12, 15, (30, 30, 30, 255), 2)
    rrect(img, 244, 0, 12, 14, (52, 52, 52, 255), 2)
    return img


def pack_png():
    img = new(128, 128)
    card(img, 0, 0, 128, 128, r=5, edge_h=6, body=(28, 28, 28, 255))
    drop(img, 16, 12, 6)
    return img


TEXTURES = {
    "gui/widgets.png": widgets,
    "gui/options_background.png": options_background,
    "gui/container/inventory.png": inventory,
    "gui/container/crafting_table.png": crafting_table,
    "gui/container/furnace.png": furnace,
    "gui/container/generic_54.png": generic_54,
    "gui/container/dispenser.png": dispenser,
    "gui/container/hopper.png": hopper,
    "gui/container/brewing_stand.png": brewing_stand,
    "gui/container/enchanting_table.png": enchanting_table,
    "gui/container/anvil.png": anvil,
    "gui/container/beacon.png": beacon,
    "gui/container/horse.png": horse,
    "gui/container/villager.png": villager,
    "gui/container/creative_inventory/tabs.png": tabs,
    "gui/container/creative_inventory/tab_items.png": tab_items,
    "gui/container/creative_inventory/tab_item_search.png": tab_item_search,
    "gui/container/creative_inventory/tab_inventory.png": tab_inventory,
}

MCMETA = {"pack": {"pack_format": 1, "description": "§fSwoop UI§r · 1.8.9"}}
