"""Swoop UI for modern Minecraft: one pack for 1.20.1 through 26.x.

How one zip serves every version:

- From 1.20.2 the GUI reads one file per sprite under `gui/sprites/`. Older
  clients never look there, so the sprites sit in the pack root.
- Container backgrounds (`gui/container/*.png`) keep the same panel layout from
  1.20.1 to 26.x; 1.20.1 also reads a few extra sprites from the spare area of
  the same sheet (to the right of or below the panel), which newer versions
  ignore. So one file per container works for both.
- The few sheets whose spare area means different things per version (loom,
  cartography table, recipe book) are only replaced for 1.20.2+, through the
  `swoop_modern` overlay. 1.20.1 keeps vanilla for those three.
- The system toast is stretched by the game itself until 1.21.3 and by nine-slice
  settings from 1.21.4: those settings are in the `swoop_1_21_4` overlay.

1.13 to 1.19.4 load the pack too and read only the base folder; a few extra
files there cover sheets they read from other paths (see the README's "Older
versions" section).

Layout (where a slot, label or sprite sits) comes from the game's GUI code and
the size of vanilla's files; every pixel here is drawn by this code.
"""

from draw import (
    SWOOP, SWOOP_DARK, SWOOP_DEEP, SWOOP_HI, CHECK, CLEAR, CROSS, EDGE, GHOST,
    INK, MUTED, OUTLINE, PANEL, PLUS, WHITE, arrow, band, big_slot, card, flame,
    glyph, grid, hline, new, px, player_inventory, rect, rrect, slot, vline, well,
)
import build_189 as old
from build_189 import BTN, DOWN_ARROW, BUBBLES, CHEVRON, GLOBE, LOCK_CLOSED, LOCK_OPEN, SMALL_ARROW
from ghosts import ART as GHOST_ART, LEGACY_ITEM_PATHS, ghost

DANGER = (251, 113, 140, 255)
OK = (107, 216, 138, 255)


def _title(img, x0=4, x1=171, y=6):
    """Swoop band behind a title the game draws in #404040 at text row y."""
    band(img, x0, y - 3, x1, y + 9)


def _label(img, y, x0=4, x1=76):
    band(img, x0, y - 2, x1, y + 9)


# ================================================================ widgets
def button(w, h, state, r=3):
    img = new(w, h)
    old.button(img, 0, 0, w, h, state)
    return img


def _icon_button(art, state, size=20):
    img = new(size, size)
    old.button(img, 0, 0, size, size, state)
    c = {"normal": WHITE, "hover": SWOOP, "disabled": MUTED}[state]
    glyph(img, (size - len(art[0])) // 2, (size - len(art) - 3) // 2 + 1, art, {"#": c})
    return img


def text_field(focused):
    img = new(200, 20)
    rrect(img, 0, 0, 200, 20, SWOOP if focused else (58, 58, 58, 255), 1)
    rect(img, 1, 1, 198, 18, (10, 10, 10, 255))
    return img


def slider_track(focused):
    img = new(200, 20)
    rrect(img, 0, 0, 200, 20, SWOOP if focused else OUTLINE, 1)
    rect(img, 1, 1, 198, 18, (20, 20, 20, 255))
    hline(img, 1, 198, 18, (30, 30, 30, 255))
    return img


def slider_handle(hover):
    img = new(8, 20)
    rrect(img, 0, 0, 8, 20, OUTLINE, 2)
    rrect(img, 1, 1, 6, 18, SWOOP_DEEP if hover else (20, 20, 20, 255), 1)
    rrect(img, 1, 1, 6, 15, SWOOP if hover else (78, 78, 78, 255), 1)
    hline(img, 2, 5, 1, SWOOP_HI if hover else (104, 104, 104, 255))
    return img


TICK = [  # 10 x 8
    "........##",
    ".......###",
    "......###.",
    "##...###..",
    "###.###...",
    ".#####....",
    "..###.....",
    "...#......",
]


def checkbox(selected, hover):
    img = new(20, 20)
    rrect(img, 0, 0, 20, 20, SWOOP if hover else OUTLINE, 3)
    rrect(img, 1, 1, 18, 18, (12, 12, 12, 255), 2)
    hline(img, 3, 16, 18, (40, 40, 40, 255))
    if selected:
        rrect(img, 3, 3, 14, 14, SWOOP, 2)
        glyph(img, 5, 6, TICK, {"#": INK})
    return img


def tab(selected, hover):
    """Tabs in the Create World screen: 130x24, nine-sliced, no bottom border."""
    img = new(130, 24)
    body = (40, 40, 40, 255) if selected else (22, 22, 22, 255)
    rrect(img, 0, 0, 130, 24, SWOOP if hover else OUTLINE, 3, bottom=False)
    rrect(img, 1, 1, 128, 23, body, 2, bottom=False)
    if selected:
        rrect(img, 3, 1, 124, 2, SWOOP, 1, bottom=False)
    return img


def cross_button(hover):
    img = new(14, 14)
    rrect(img, 0, 0, 14, 14, SWOOP if hover else OUTLINE, 2)
    rrect(img, 1, 1, 12, 12, (40, 40, 40, 255), 1)
    small = ["#.....#", ".#...#.", "..#.#..", "...#...", "..#.#..", ".#...#.", "#.....#"]
    glyph(img, 3, 3, small, {"#": SWOOP if hover else WHITE})
    return img


PAGE_ARROW = [  # 17 x 9, pointing right
    "...........#.....",
    "...........##....",
    "...........###...",
    "################.",
    "#################",
    "################.",
    "...........###...",
    "...........##....",
    "...........#.....",
]


def page_arrow(forward, hover):
    img = new(23, 13)
    art = PAGE_ARROW if forward else [r[::-1] for r in PAGE_ARROW]
    # No button behind it, so hover shows as muted to bright (the accent is white).
    glyph(img, 3, 2, art, {"#": SWOOP if hover else SWOOP_DARK})
    return img


def scroller():
    img = new(6, 32)
    rect(img, 0, 0, 6, 32, SWOOP_DARK)
    rect(img, 0, 0, 6, 31, SWOOP)
    vline(img, 0, 0, 31, SWOOP_HI)
    return img


def scroller_background():
    img = new(6, 32)
    rect(img, 0, 0, 6, 32, (14, 14, 14, 255))
    vline(img, 5, 0, 31, (34, 34, 34, 255))
    return img


# ================================================================ HUD
def _hotbar_cells(img, x0, y0, cells):
    for i in range(cells):
        x = x0 + i * 20
        rrect(img, x + 1, y0 + 1, 18, 18, (14, 14, 14, 225), 2)
        hline(img, x + 3, x + 16, y0 + 18, (40, 40, 40, 230))


def hotbar():
    img = new(182, 22)
    rrect(img, 0, 0, 182, 22, (6, 6, 6, 235), 3)
    rrect(img, 1, 1, 180, 20, (22, 22, 22, 215), 2)
    _hotbar_cells(img, 1, 1, 9)
    return img


def hotbar_selection(h=23):
    """Swoop ring around the selected hotbar cell (24x23 from 1.20.2, 24x24 before)."""
    img = new(24, h)
    rrect(img, 0, 0, 24, h, SWOOP, 3)
    rrect(img, 1, 1, 22, h - 2, SWOOP_DARK, 2)
    rrect(img, 2, 2, 20, h - 4, CLEAR, 2)
    for x, y in ((2, 2), (21, 2), (2, h - 3), (21, h - 3)):
        px(img, x, y, SWOOP_DARK)
    return img


def hotbar_offhand(right):
    img = new(29, 24)
    x = 7 if right else 0
    rrect(img, x, 1, 22, 22, (6, 6, 6, 235), 3)
    rrect(img, x + 1, 2, 20, 20, (22, 22, 22, 215), 2)
    rrect(img, x + 2, 3, 18, 18, (14, 14, 14, 225), 2)
    hline(img, x + 4, x + 17, 20, (40, 40, 40, 230))
    return img


DAGGER = [  # 12 x 14
    "..........##",
    ".........###",
    "........###.",
    ".......###..",
    "......###...",
    ".....###....",
    "....###.....",
    ".#.###......",
    "..###.......",
    "..##........",
    ".#..#.......",
    "#...........",
]


def attack_indicator(progress):
    img = new(18, 18)
    if not progress:
        rrect(img, 0, 1, 18, 17, (6, 6, 6, 220), 3)
        rrect(img, 1, 2, 16, 15, (22, 22, 22, 210), 2)
        glyph(img, 3, 3, DAGGER, {"#": (70, 70, 70, 255)})
    else:
        glyph(img, 3, 3, DAGGER, {"#": SWOOP})
    return img


# ================================================================ containers
def effect_card(img, x, y, w, h, ambient=False):
    card(img, x, y, w, h, r=3, edge_h=2,
         body=(26, 26, 26, 255) if ambient else PANEL,
         outline=SWOOP_DARK if ambient else OUTLINE)


def inventory(legacy=True):
    img = new()
    card(img, 0, 0, 176, 166)
    for i in range(4):
        slot(img, 8, 8 + i * 18)
    slot(img, 77, 62)
    well(img, 25, 7, 51, 72)
    band(img, 95, 3, 168, 15)                 # "Crafting" at (97, 6)
    grid(img, 98, 18, 2, 2)
    glyph(img, 136, 29, SMALL_ARROW, {"#": MUTED})
    slot(img, 154, 28, accent=True)
    player_inventory(img, 8, 84)
    if legacy:  # 1.20.1 effect cards: wide (0,166) 120x32 and narrow (0,198) 32x32
        effect_card(img, 0, 166, 120, 32)
        effect_card(img, 0, 198, 32, 32)
        # The HUD's effect cards (top right, 1.13 to 1.20.1): (141,166) and ambient (165,166).
        effect_card(img, 141, 166, 24, 24)
        effect_card(img, 165, 166, 24, 24, ambient=True)
    return img


def crafting_table():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img)
    grid(img, 30, 17, 3, 3)
    arrow(img, 90, 35, MUTED)
    big_slot(img, 120, 31)
    _label(img, 72)
    player_inventory(img, 8, 84)
    return img


def furnace():
    """Furnace, blast furnace and smoker share a layout. 1.20.1 reads the flame
    from (176,0) and the arrow from (176,14) of the same sheet."""
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img)
    slot(img, 56, 17)
    slot(img, 56, 53)
    flame(img, 57, 37, GHOST, GHOST)
    arrow(img, 80, 35, MUTED)
    big_slot(img, 112, 31)
    _label(img, 72)
    player_inventory(img, 8, 84)
    flame(img, 176, 0, SWOOP, SWOOP_HI)
    arrow(img, 177, 15, SWOOP)
    return img


def generic_54():
    """Chests of any size: the game shows the top (17 + rows*18) px, then the
    last 96 px (from y 126) for the player inventory."""
    img = new()
    card(img, 0, 0, 176, 222)
    _title(img)
    grid(img, 8, 18, 9, 6)
    _label(img, 128)
    player_inventory(img, 8, 140)
    return img


def shulker_box():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img)
    grid(img, 8, 18, 9, 3)
    _label(img, 72)
    player_inventory(img, 8, 84)
    return img


def dispenser():
    return old.dispenser()


def hopper():
    return old.hopper()


def brewing_stand():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img)
    c = GHOST
    # Fuel slot, ingredient and the three bottles, joined by pipes.
    slot(img, 17, 17)
    slot(img, 79, 17)
    for x, y in ((56, 51), (79, 58), (102, 51)):
        slot(img, x, y)
    rect(img, 86, 36, 3, 21, c)
    rect(img, 62, 46, 51, 3, c)
    rect(img, 62, 46, 3, 4, c)
    rect(img, 110, 46, 3, 4, c)
    # Fuel gauge track at (60, 44), 18x4.
    rrect(img, 59, 43, 20, 6, OUTLINE, 1)
    rect(img, 60, 44, 18, 4, (14, 14, 14, 255))
    glyph(img, 97, 16, DOWN_ARROW, {"#": (34, 34, 34, 255)})
    _label(img, 72)
    player_inventory(img, 8, 84)
    # 1.20.1 sprites: brew progress (176,0), bubbles (185,0), fuel (176,29).
    glyph(img, 176, 0, DOWN_ARROW, {"#": SWOOP})
    glyph(img, 185, 0, BUBBLES, {"#": SWOOP_HI})
    rect(img, 176, 29, 18, 4, SWOOP)
    hline(img, 176, 193, 29, SWOOP_HI)
    return img


def enchanting_table():
    img = old.enchanting_table()
    # No lapis outline on the panel: modern clients draw their own hint there.
    rect(img, 34, 46, 18, 18, CLEAR)
    slot(img, 35, 47)
    band(img, 4, 3, 57, 15)
    return img


def anvil():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img)
    rrect(img, 57, 18, 114, 20, (12, 12, 12, 255), 2)   # behind the name field at (59, 20)
    slot(img, 27, 47)
    glyph(img, 53, 52, PLUS, {"#": MUTED})
    slot(img, 76, 47)
    arrow(img, 102, 48, MUTED)
    slot(img, 134, 47, accent=True)
    _label(img, 72)
    player_inventory(img, 8, 84)
    # 1.20.1 sprites: name field (0,166) / disabled (0,182), error (176,0) 28x21.
    rrect(img, 0, 166, 110, 16, (58, 58, 58, 255), 1)
    rect(img, 1, 167, 108, 14, (10, 10, 10, 255))
    rrect(img, 0, 182, 110, 16, (24, 24, 24, 255), 1)
    glyph(img, 176 + 7, 4, CROSS, {"#": DANGER})
    return img


def beacon():
    return old.beacon()


def horse():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img)
    well(img, 25, 17, 54, 54)
    _label(img, 72)
    player_inventory(img, 8, 84)
    # 1.20.1 sprites: chest grid (0,166) 90x54, slot backgrounds at y 220.
    for r in range(3):
        for c in range(5):
            slot(img, 1 + c * 18, 167 + r * 18)
    for x in (0, 18, 36):
        slot(img, x + 1, 221)
    return img


def villager():
    """Merchant screen (512x256 sheet, 276x166 panel), as 1.20.2+ read it from
    villager.png. 1.13 reads a 256x256 villager.png with the old layout, so this
    one ships in the overlay and the base folder carries the 1.13 sheet."""
    img = new(512, 256)
    card(img, 0, 0, 276, 166)
    band(img, 4, 3, 271, 15)                   # "Trades" and the title, both at y 6
    well(img, 4, 17, 97, 144, r=3)              # trade list
    rrect(img, 93, 17, 8, 144, OUTLINE, 1)
    rect(img, 94, 18, 6, 142, (14, 14, 14, 255))
    slot(img, 136, 37)
    slot(img, 162, 37)
    arrow(img, 186, 35, MUTED)
    big_slot(img, 216, 33)
    band(img, 105, 70, 180, 81)                 # "Inventory" at (107, 72)
    player_inventory(img, 108, 84)
    return img


def villager2():
    """1.14 to 1.20.1 villager2.png: the same panel, plus the sprites those
    versions read from the spare area of the sheet."""
    img = villager()
    img.alpha_composite(strikethrough(), (0, 176))                 # discount
    img.alpha_composite(villager_trade_arrow(False), (15, 171))
    img.alpha_composite(villager_trade_arrow(True), (25, 171))
    img.alpha_composite(xp_bar("result"), (0, 181))                # read from v 182, 3 high
    img.alpha_composite(xp_bar("background"), (0, 186))
    img.alpha_composite(xp_bar("current"), (0, 191))
    img.alpha_composite(knob(True, 6, 27), (0, 199))
    img.alpha_composite(knob(False, 6, 27), (6, 199))
    img.alpha_composite(error_cross(), (311, 0))                    # out of stock, at (182,35)
    return img


def legacy_smithing():
    """The 1.16 to 1.19.3 smithing table (two inputs, like the anvil), which
    1.19.4 reads from legacy_smithing.png. 1.16 to 1.19.3 read smithing.png,
    which here has the 1.20 layout."""
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, x0=57, y=18)                    # title at (60, 18)
    slot(img, 27, 47)
    glyph(img, 53, 52, PLUS, {"#": MUTED})
    slot(img, 76, 47)
    arrow(img, 102, 48, MUTED)
    slot(img, 134, 47, accent=True)
    _label(img, 72)
    player_inventory(img, 8, 84)
    glyph(img, 176 + 7, 4, CROSS, {"#": DANGER})   # error (176,0), drawn at (99,45)
    return img


def grindstone():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img)
    slot(img, 49, 19)
    slot(img, 49, 40)
    glyph(img, 70, 34, PLUS, {"#": GHOST})
    arrow(img, 94, 33, MUTED)
    slot(img, 129, 34, accent=True)
    _label(img, 72)
    player_inventory(img, 8, 84)
    glyph(img, 176 + 7, 4, CROSS, {"#": DANGER})           # 1.20.1 error (176,0)
    return img


def stonecutter():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, y=5)
    slot(img, 20, 33)
    well(img, 51, 13, 66, 56, r=2, fill=(14, 14, 14, 255))  # recipe grid
    rrect(img, 118, 14, 14, 56, OUTLINE, 1)                # scroll track
    rect(img, 119, 15, 12, 54, (14, 14, 14, 255))
    big_slot(img, 139, 29)
    _label(img, 72)
    player_inventory(img, 8, 84)
    # 1.20.1 sprites: recipe buttons at (0,166/184/202) 16x18; scroller (176,0)/(188,0).
    for y, kind in ((166, "normal"), (184, "selected"), (202, "hover")):
        _recipe_button(img, 0, y, kind)
    _knob(img, 176, 0, True)
    _knob(img, 188, 0, False)
    return img


def _recipe_button(img, x, y, kind):
    outline = {"normal": OUTLINE, "selected": SWOOP, "hover": SWOOP_DARK}[kind]
    body = {"normal": (36, 36, 36, 255), "selected": SWOOP_DEEP, "hover": (50, 50, 50, 255)}[kind]
    rrect(img, x, y, 16, 18, outline, 2)
    rrect(img, x + 1, y + 1, 14, 16, (16, 16, 16, 255), 1)
    rrect(img, x + 1, y + 1, 14, 14, body, 1)


def _knob(img, x, y, enabled, w=12, h=15):
    if enabled:
        rrect(img, x, y, w, h, SWOOP_DARK, 2)
        rrect(img, x, y, w, h - 1, SWOOP, 2)
        for gy in (5, 7, 9):
            hline(img, x + 3, x + w - 4, y + gy, SWOOP_DEEP)
    else:
        rrect(img, x, y, w, h, (30, 30, 30, 255), 2)
        rrect(img, x, y, w, h - 1, (52, 52, 52, 255), 2)


def smithing():
    img = new()
    card(img, 0, 0, 176, 166)
    band(img, 42, 12, 117, 24)                  # title at (44, 15), stops before the preview
    for x in (8, 26, 44):
        slot(img, x, 48)
    arrow(img, 66, 49, MUTED)
    slot(img, 98, 48, accent=True)
    well(img, 120, 8, 50, 70)                    # armour stand preview
    _label(img, 72)
    player_inventory(img, 8, 84)
    glyph(img, 176 + 7, 4, CROSS, {"#": DANGER})    # 1.20.1 error (176,0)
    return img


def crafter():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img)
    grid(img, 26, 17, 3, 3)
    arrow(img, 98, 35, MUTED)
    slot(img, 134, 35, accent=True)
    _label(img, 72)
    player_inventory(img, 8, 84)
    return img


def loom():
    """26.x loom (overlay only: 1.20.1 keeps sprites in this sheet)."""
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, y=4)
    slot(img, 13, 26)
    slot(img, 33, 26)
    slot(img, 23, 45)
    well(img, 59, 12, 58, 58, r=2, fill=(14, 14, 14, 255))
    rrect(img, 118, 12, 14, 58, OUTLINE, 1)
    rect(img, 119, 13, 12, 56, (14, 14, 14, 255))
    well(img, 140, 7, 22, 42)
    big_slot(img, 139, 53)
    _label(img, 72)
    player_inventory(img, 8, 84)
    return img


def cartography_table():
    img = new()
    card(img, 0, 0, 176, 166)
    _title(img, y=4)
    slot(img, 15, 15)
    slot(img, 15, 52)
    glyph(img, 17, 36, PLUS, {"#": GHOST})
    well(img, 65, 12, 70, 70, r=3, fill=(14, 14, 14, 255))
    big_slot(img, 141, 35)
    _label(img, 72)
    player_inventory(img, 8, 84)
    return img


def recipe_book_panel():
    """26.x recipe book background: a 147x166 card at (1,1)."""
    img = new()
    card(img, 1, 1, 147, 166)
    well(img, 24, 11, 84, 16, fill=(10, 10, 10, 255))     # search box
    well(img, 9, 30, 131, 110, r=3, fill=(16, 16, 16, 255))
    return img


# ---------------------------------------------------------------- creative
def _creative_panel(title_to=None, search=False):
    img = new()
    card(img, 0, 0, 195, 136)
    if title_to:
        band(img, 4, 3, title_to, 15)
    grid(img, 9, 18, 9, 5)
    grid(img, 9, 112, 9, 1)
    rrect(img, 174, 17, 14, 112, OUTLINE, 2)
    rect(img, 175, 18, 12, 110, (14, 14, 14, 255))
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
    for x, y in ((54, 6), (54, 33), (108, 6), (108, 33)):
        slot(img, x, y)
    slot(img, 35, 20)
    well(img, 72, 5, 34, 45)
    grid(img, 9, 54, 9, 3)
    grid(img, 9, 112, 9, 1)
    slot(img, 173, 112)
    glyph(img, 175, 114, CROSS, {"#": (120, 50, 60, 255)})
    return img


def _tab(top, selected, left_flush, right_flush):
    """One creative tab, 26x32. Selected tabs are drawn over the panel and merge
    into it; unselected ones sit behind it."""
    img = new(26, 32)
    if top:
        if selected:
            rrect(img, 0, 0, 26, 32, OUTLINE, 3, bottom=False)
            rrect(img, 1, 1, 24, 31, PANEL, 2, bottom=False)
            rrect(img, 3, 1, 20, 2, SWOOP, 1, bottom=False)
            if not left_flush:
                rect(img, 0, 29, 1, 3, PANEL)
            if not right_flush:
                rect(img, 25, 29, 1, 3, PANEL)
        else:
            rrect(img, 0, 2, 26, 30, OUTLINE, 3, bottom=False)
            rrect(img, 1, 3, 24, 29, (22, 22, 22, 255), 2, bottom=False)
            hline(img, 3, 22, 3, (34, 34, 34, 255))
    else:
        if selected:
            rrect(img, 0, 0, 26, 32, OUTLINE, 3, top=False)
            rrect(img, 1, 0, 24, 31, EDGE, 2, top=False)
            rrect(img, 1, 4, 24, 24, PANEL, 2, top=False)
            rrect(img, 3, 26, 20, 2, SWOOP, 1, top=False)
            if not left_flush:
                rect(img, 0, 0, 1, 4, EDGE)
            if not right_flush:
                rect(img, 25, 0, 1, 4, EDGE)
        else:
            rrect(img, 0, 0, 26, 30, OUTLINE, 3, top=False)
            rrect(img, 1, 0, 24, 29, (22, 22, 22, 255), 2, top=False)
    return img


def creative_tabs_sheet():
    """1.20.1 tabs.png: 26px columns, rows top / top selected / bottom /
    bottom selected; scroll knob at (232,0) and (244,0)."""
    img = new()
    for col in range(8):
        lf, rf = col == 0, col == 6
        for row, (top, sel) in enumerate(((True, False), (True, True), (False, False), (False, True))):
            img.alpha_composite(_tab(top, sel, lf, rf), (col * 26, row * 32))
    _knob(img, 232, 0, True)
    _knob(img, 244, 0, False)
    return img


# ================================================================ modern sprites
def _sprite(w, h, fn):
    img = new(w, h)
    fn(img)
    return img


def furnace_lit():
    return _sprite(14, 14, lambda i: flame(i, 0, 0, SWOOP, SWOOP_HI))


def furnace_burn():
    return _sprite(24, 16, lambda i: arrow(i, 1, 0, SWOOP))


def brew_progress():
    return _sprite(9, 28, lambda i: glyph(i, 0, 0, DOWN_ARROW, {"#": SWOOP}))


def bubbles():
    return _sprite(12, 29, lambda i: glyph(i, 0, 0, BUBBLES, {"#": SWOOP_HI}))


def fuel_length():
    def f(i):
        rect(i, 0, 0, 18, 4, SWOOP)
        hline(i, 0, 17, 0, SWOOP_HI)
    return _sprite(18, 4, f)


def enchantment_slot(state):
    def f(i):
        s = BTN[state]
        rrect(i, 0, 0, 108, 19, s["outline"], 2)
        rrect(i, 1, 1, 106, 17, s["body"], 1)
        rrect(i, 1, 1, 18, 17, s["edge"], 1)
        if s["hi"]:
            hline(i, 20, 105, 1, s["hi"])
    return _sprite(108, 19, f)


def enchant_level(n, enabled):
    def f(i):
        fill = SWOOP if enabled else MUTED
        for p in range(n):
            cx = 2 + p * 5 - ((n - 1) * 5) // 2 + 4
            rrect(i, cx, 5, 5, 5, OUTLINE, 1)
            rect(i, cx + 1, 6, 3, 3, fill)
    return _sprite(16, 16, f)


def anvil_field(enabled):
    def f(i):
        if enabled:
            rrect(i, 0, 0, 110, 16, (58, 58, 58, 255), 1)
            rect(i, 1, 1, 108, 14, (10, 10, 10, 255))
        else:
            rrect(i, 0, 0, 110, 16, (24, 24, 24, 255), 1)
    return _sprite(110, 16, f)


def error_cross(w=28, h=21):
    return _sprite(w, h, lambda i: glyph(i, (w - 13) // 2, (h - 13) // 2, CROSS, {"#": DANGER}))


def beacon_button(kind):
    outline, body, edge = {
        "normal": (OUTLINE, (44, 44, 44, 255), (18, 18, 18, 255)),
        "selected": (SWOOP, SWOOP_DEEP, (40, 37, 33, 255)),
        "disabled": ((10, 10, 10, 255), (24, 24, 24, 255), (20, 20, 20, 255)),
        "hover": (SWOOP, (56, 56, 56, 255), SWOOP_DEEP),
    }[kind]

    def f(i):
        rrect(i, 0, 0, 22, 22, outline, 3)
        rrect(i, 1, 1, 20, 20, edge, 2)
        rrect(i, 1, 1, 20, 17, body, 2)
    return _sprite(22, 22, f)


def beacon_mark(ok):
    return _sprite(18, 18, lambda i: glyph(i, 2, 3, CHECK if ok else CROSS, {"#": OK if ok else DANGER}))


def chest_slots():
    def f(i):
        for r in range(3):
            for c in range(5):
                slot(i, 1 + c * 18, 1 + r * 18)
    return _sprite(90, 54, f)


def slot_sprite():
    return _sprite(18, 18, lambda i: slot(i, 1, 1))


def disabled_slot():
    def f(i):
        slot(i, 1, 1)
        for k in range(2, 16):
            px(i, k, k, (90, 40, 48, 255))
            px(i, k, 17 - k, (90, 40, 48, 255))
    return _sprite(18, 18, f)


def slot_highlight(front):
    def f(i):
        if front:
            rrect(i, 3, 3, 18, 18, SWOOP, 2)
            rrect(i, 4, 4, 16, 16, CLEAR, 1)
        else:
            rect(i, 4, 4, 16, 16, SWOOP[:3] + (44,))
    return _sprite(24, 24, f)


def effect_background(ambient):
    return _sprite(32, 32, lambda i: effect_card(i, 0, 0, 32, 32, ambient))


def creative_tab(top, selected, pos):
    return _tab(top, selected, pos == 1, pos == 7)


def stonecutter_recipe(kind):
    return _sprite(16, 18, lambda i: _recipe_button(i, 0, 0, kind))


def knob(enabled, w=12, h=15):
    return _sprite(w, h, lambda i: _knob(i, 0, 0, enabled, w, h))


def loom_pattern(kind):
    def f(i):
        outline = {"normal": OUTLINE, "selected": SWOOP, "hover": SWOOP_DARK}[kind]
        rrect(i, 0, 0, 14, 14, outline, 2)
        rrect(i, 1, 1, 12, 12, SWOOP_DEEP if kind == "selected" else (36, 36, 36, 255), 1)
    return _sprite(14, 14, f)


def villager_trade_arrow(out_of_stock):
    art = ["....#.....", "....##....", "#########.", "##########", "#########.", "....##....", "....#....."]
    return _sprite(10, 9, lambda i: glyph(i, 0, 1, art, {"#": (90, 60, 64, 255) if out_of_stock else WHITE}))


def xp_bar(kind):
    def f(i):
        if kind == "background":
            rrect(i, 0, 0, 102, 5, OUTLINE, 1)
            rect(i, 1, 1, 100, 3, (14, 14, 14, 255))
        elif kind == "current":
            rect(i, 1, 1, 100, 3, OK)
            hline(i, 1, 100, 1, (150, 236, 170, 255))
        else:
            rect(i, 1, 1, 100, 3, SWOOP)
    return _sprite(102, 5, f)


def strikethrough():
    return _sprite(9, 2, lambda i: rect(i, 0, 0, 9, 2, DANGER))


# ---------------------------------------------------------------- recipe book
BOOK = [  # 14 x 12
    ".#####..#####.",
    "#.....##.....#",
    "#.###.##.###.#",
    "#.....##.....#",
    "#.###.##.###.#",
    "#.....##.....#",
    "#.###.##.###.#",
    "#.....##.....#",
    "#.....##.....#",
    ".#####..#####.",
    "..............",
    "..............",
]


def recipe_button(hover):
    def f(i):
        old.button(i, 0, 0, 20, 18, "hover" if hover else "normal")
        glyph(i, 3, 3, BOOK, {"#": SWOOP if hover else WHITE})
    return _sprite(20, 18, f)


def recipe_tab(selected):
    """Side tab left of the recipe book: 35x27 (selected reaches 5px further)."""
    w = 35 if selected else 30

    def f(i):
        rrect(i, 0, 0, w, 26, OUTLINE, 3)
        rrect(i, 1, 1, w - 1, 24, PANEL if selected else (24, 24, 24, 255), 2)
        if selected:
            rrect(i, 1, 4, 2, 18, SWOOP, 1)
    return _sprite(35, 27, f)


def recipe_page(forward, hover):
    def f(i):
        art = CHEVRON if forward else [r[::-1] for r in CHEVRON]
        glyph(i, 4, 4, art, {"#": SWOOP if hover else SWOOP_DARK})  # muted to bright
    return _sprite(12, 17, f)


FIRE = ["..#..", ".###.", "#####", "#####", ".###."]


def recipe_filter(enabled, hover, furnace_kind):
    def f(i):
        rrect(i, 0, 0, 26, 16, SWOOP if hover else OUTLINE, 3)
        rrect(i, 1, 1, 24, 14, SWOOP_DEEP if enabled else (30, 30, 30, 255), 2)
        # Toggle knob: right when on.
        x = 14 if enabled else 3
        rrect(i, x, 3, 9, 10, SWOOP if enabled else (70, 70, 70, 255), 2)
        if furnace_kind:
            glyph(i, x + 2, 5, FIRE, {"#": INK if enabled else (34, 34, 34, 255)})
    return _sprite(26, 16, f)


def recipe_slot(kind):
    """25x25 result buttons in the book: craftable, uncraftable, and 'many' (stacked)."""
    craftable = "uncraftable" not in kind
    many = kind.startswith("many")

    def f(i):
        if many:
            rrect(i, 2, 0, 23, 23, (10, 10, 10, 255), 3)
        rrect(i, 0, 2 if many else 0, 25 - (2 if many else 0), 25 - (2 if many else 0) if many else 25,
              SWOOP_DARK if craftable else (110, 40, 52, 255), 3)
        x0, y0 = 0, 2 if many else 0
        size = 23 if many else 25
        rrect(i, x0 + 1, y0 + 1, size - 2, size - 2, (28, 28, 28, 255) if craftable else (44, 20, 26, 255), 2)
    return _sprite(25, 25, f)


def recipe_slot_highlight(front):
    def f(i):
        if front:
            rrect(i, 0, 0, 25, 25, SWOOP, 3)
            rrect(i, 1, 1, 23, 23, CLEAR, 2)
        else:
            rrect(i, 1, 1, 23, 23, SWOOP[:3] + (60,), 2)
    return _sprite(25, 25, f)


def overlay_recipe():
    return _sprite(32, 32, lambda i: card(i, 0, 0, 32, 32, r=3, edge_h=2))


def crafting_overlay(disabled, hover):
    def f(i):
        rrect(i, 0, 0, 24, 24, SWOOP if hover else OUTLINE, 3)
        rrect(i, 1, 1, 22, 22, (44, 20, 26, 255) if disabled else (36, 36, 36, 255), 2)
    return _sprite(24, 24, f)


# ---------------------------------------------------------------- toasts, tooltip, menus
def toast(h):
    """Advancement and system toasts (their text is yellow/white, so dark works)."""
    def f(i):
        card(i, 0, 0, 160, h, r=4, edge_h=3)
        rrect(i, 2, 2, 3, h - 7, SWOOP, 1)
    return _sprite(160, h, f)


def tooltip_background():
    def f(i):
        rrect(i, 8, 8, 84, 84, (12, 12, 12, 240), 2)
    return _sprite(100, 100, f)


def tooltip_frame():
    def f(i):
        rrect(i, 9, 9, 82, 82, SWOOP[:3] + (170,), 2)
        rrect(i, 10, 10, 80, 80, CLEAR, 1)
    return _sprite(100, 100, f)


def menu_background(alpha):
    img = new(16, 16)
    for y in range(16):
        for x in range(16):
            v = 8 if (x + 2 * y) % 8 else 14
            px(img, x, y, (v, v, v, alpha))
    return img


def separator(header):
    img = new(32, 2)
    hline(img, 0, 31, 0 if header else 1, SWOOP[:3] + (150,))
    hline(img, 0, 31, 1 if header else 0, (0, 0, 0, 160))
    return img


# ================================================================ legacy (1.20.1) sheets
def legacy_widgets():
    """1.20.1 widgets.png: hotbar, selection, off-hand cells, buttons (rows 46/66/86,
    nine-sliced 20px sides x 4px top/bottom), language and lock buttons."""
    img = new()
    rrect(img, 0, 0, 182, 22, (6, 6, 6, 235), 3)
    rrect(img, 1, 1, 180, 20, (22, 22, 22, 215), 2)
    _hotbar_cells(img, 1, 1, 9)
    img.alpha_composite(hotbar_selection(24), (0, 22))
    img.alpha_composite(hotbar_offhand(False), (24, 22))
    img.alpha_composite(hotbar_offhand(True), (53, 22))
    old.button(img, 0, 46, 200, 20, "disabled")
    old.button(img, 0, 66, 200, 20, "normal")
    old.button(img, 0, 86, 200, 20, "hover")
    for i, state in enumerate(("normal", "hover")):
        y = 106 + i * 20
        old.button(img, 0, y, 20, 20, state)
        glyph(img, 6, y + 4, GLOBE, {"#": SWOOP if state == "hover" else WHITE})
    for col, art in ((0, LOCK_CLOSED), (20, LOCK_OPEN)):
        for row, state in enumerate(("normal", "hover", "disabled")):
            y = 146 + row * 20
            old.button(img, col, y, 20, 20, state)
            c = {"normal": WHITE, "hover": SWOOP, "disabled": MUTED}[state]
            glyph(img, col + 6, y + 4, art, {"#": c})
    return img


def legacy_slider():
    """1.20.1 slider.png: track (0,0) / focused (0,20); handle strip (0,40) / hover (0,60)."""
    img = new()
    img.alpha_composite(slider_track(False), (0, 0))
    img.alpha_composite(slider_track(True), (0, 20))
    for y, hover in ((40, False), (60, True)):
        strip = new(200, 20)
        h = slider_handle(hover)
        # The game slices an 8px handle out of this 200px strip (20px sides).
        strip.alpha_composite(h.crop((0, 0, 4, 20)), (0, 0))
        for x in range(4, 196):
            strip.alpha_composite(h.crop((4, 0, 5, 20)), (x, 0))
        strip.alpha_composite(h.crop((4, 0, 8, 20)), (196, 0))
        img.alpha_composite(strip, (0, y))
    return img


PERSON = [  # 11 x 10, the accessibility button's figure
    "....###....",
    "....###....",
    "...........",
    ".#########.",
    ".....#.....",
    ".....#.....",
    ".....#.....",
    "....#.#....",
    "...#...#...",
    "...#...#...",
]


def legacy_accessibility():
    """1.16 to 1.20.1 accessibility.png (32x64): the title screen's 20x20
    button, normal at (0,0), hover (0,20), disabled (0,40)."""
    img = new(32, 64)
    for y, state in ((0, "normal"), (20, "hover"), (40, "disabled")):
        old.button(img, 0, y, 20, 20, state)
        glyph(img, 4, y + 4, PERSON, {"#": {"normal": WHITE, "hover": SWOOP, "disabled": MUTED}[state]})
    return img


def legacy_recipe_button():
    """1.20.1 recipe_button.png: normal at (0,0), hover at (0,19), 20x18 each."""
    img = new()
    img.alpha_composite(recipe_button(False), (0, 0))
    img.alpha_composite(recipe_button(True), (0, 19))
    return img


def legacy_checkbox():
    img = new(64, 64)
    for sel in (False, True):
        for hov in (False, True):
            img.alpha_composite(checkbox(sel, hov), (20 if hov else 0, 20 if sel else 0))
    return img


# ================================================================ tables
TEXTURES = {
    # Shared container backgrounds (panel identical 1.20.1 to 26.x).
    "gui/container/inventory.png": inventory,
    "gui/container/crafting_table.png": crafting_table,
    "gui/container/furnace.png": furnace,
    "gui/container/blast_furnace.png": furnace,
    "gui/container/smoker.png": furnace,
    "gui/container/generic_54.png": generic_54,
    "gui/container/shulker_box.png": shulker_box,
    "gui/container/dispenser.png": dispenser,
    "gui/container/hopper.png": hopper,
    "gui/container/brewing_stand.png": brewing_stand,
    "gui/container/enchanting_table.png": enchanting_table,
    "gui/container/anvil.png": anvil,
    "gui/container/beacon.png": beacon,
    "gui/container/horse.png": horse,
    "gui/container/grindstone.png": grindstone,
    "gui/container/stonecutter.png": stonecutter,
    "gui/container/smithing.png": smithing,
    "gui/container/crafter.png": crafter,
    "gui/container/villager.png": old.villager,          # 1.13 (same layout as 1.8.9)
    "gui/container/villager2.png": villager2,            # 1.14 to 1.20.1
    "gui/container/legacy_smithing.png": legacy_smithing,  # 1.19.4
    "gui/container/creative_inventory/tab_items.png": tab_items,
    "gui/container/creative_inventory/tab_item_search.png": tab_item_search,
    "gui/container/creative_inventory/tab_inventory.png": tab_inventory,
    # 1.20.1 sheets (newer versions don't read these paths).
    "gui/widgets.png": legacy_widgets,
    "gui/slider.png": legacy_slider,
    "gui/checkbox.png": legacy_checkbox,
    "gui/recipe_button.png": legacy_recipe_button,
    "gui/accessibility.png": legacy_accessibility,     # 1.16 to 1.20.1
    "gui/options_background.png": old.options_background,
    "gui/container/creative_inventory/tabs.png": creative_tabs_sheet,
    # 1.20.2+ sprites.
    "gui/sprites/widget/button.png": lambda: button(200, 20, "normal"),
    "gui/sprites/widget/button_highlighted.png": lambda: button(200, 20, "hover"),
    "gui/sprites/widget/button_disabled.png": lambda: button(200, 20, "disabled"),
    "gui/sprites/widget/text_field.png": lambda: text_field(False),
    "gui/sprites/widget/text_field_highlighted.png": lambda: text_field(True),
    "gui/sprites/widget/slider.png": lambda: slider_track(False),
    "gui/sprites/widget/slider_highlighted.png": lambda: slider_track(True),
    "gui/sprites/widget/slider_handle.png": lambda: slider_handle(False),
    "gui/sprites/widget/slider_handle_highlighted.png": lambda: slider_handle(True),
    "gui/sprites/widget/checkbox.png": lambda: checkbox(False, False),
    "gui/sprites/widget/checkbox_highlighted.png": lambda: checkbox(False, True),
    "gui/sprites/widget/checkbox_selected.png": lambda: checkbox(True, False),
    "gui/sprites/widget/checkbox_selected_highlighted.png": lambda: checkbox(True, True),
    "gui/sprites/widget/tab.png": lambda: tab(False, False),
    "gui/sprites/widget/tab_highlighted.png": lambda: tab(False, True),
    "gui/sprites/widget/tab_selected.png": lambda: tab(True, False),
    "gui/sprites/widget/tab_selected_highlighted.png": lambda: tab(True, True),
    "gui/sprites/widget/locked_button.png": lambda: _icon_button(LOCK_CLOSED, "normal"),
    "gui/sprites/widget/locked_button_highlighted.png": lambda: _icon_button(LOCK_CLOSED, "hover"),
    "gui/sprites/widget/locked_button_disabled.png": lambda: _icon_button(LOCK_CLOSED, "disabled"),
    "gui/sprites/widget/unlocked_button.png": lambda: _icon_button(LOCK_OPEN, "normal"),
    "gui/sprites/widget/unlocked_button_highlighted.png": lambda: _icon_button(LOCK_OPEN, "hover"),
    "gui/sprites/widget/unlocked_button_disabled.png": lambda: _icon_button(LOCK_OPEN, "disabled"),
    "gui/sprites/widget/cross_button.png": lambda: cross_button(False),
    "gui/sprites/widget/cross_button_highlighted.png": lambda: cross_button(True),
    "gui/sprites/widget/page_forward.png": lambda: page_arrow(True, False),
    "gui/sprites/widget/page_forward_highlighted.png": lambda: page_arrow(True, True),
    "gui/sprites/widget/page_backward.png": lambda: page_arrow(False, False),
    "gui/sprites/widget/page_backward_highlighted.png": lambda: page_arrow(False, True),
    "gui/sprites/widget/scroller.png": scroller,
    "gui/sprites/widget/scroller_background.png": scroller_background,
    "gui/sprites/hud/hotbar.png": hotbar,
    "gui/sprites/hud/hotbar_selection.png": hotbar_selection,
    "gui/sprites/hud/hotbar_offhand_left.png": lambda: hotbar_offhand(False),
    "gui/sprites/hud/hotbar_offhand_right.png": lambda: hotbar_offhand(True),
    "gui/sprites/hud/hotbar_attack_indicator_background.png": lambda: attack_indicator(False),
    "gui/sprites/hud/hotbar_attack_indicator_progress.png": lambda: attack_indicator(True),
    "gui/sprites/container/slot.png": slot_sprite,
    "gui/sprites/container/slot_highlight_back.png": lambda: slot_highlight(False),
    "gui/sprites/container/slot_highlight_front.png": lambda: slot_highlight(True),
    "gui/sprites/container/inventory/effect_background.png": lambda: effect_background(False),
    "gui/sprites/container/inventory/effect_background_ambient.png": lambda: effect_background(True),
    "gui/sprites/container/furnace/lit_progress.png": furnace_lit,
    "gui/sprites/container/furnace/burn_progress.png": furnace_burn,
    "gui/sprites/container/blast_furnace/lit_progress.png": furnace_lit,
    "gui/sprites/container/blast_furnace/burn_progress.png": furnace_burn,
    "gui/sprites/container/smoker/lit_progress.png": furnace_lit,
    "gui/sprites/container/smoker/burn_progress.png": furnace_burn,
    "gui/sprites/container/brewing_stand/brew_progress.png": brew_progress,
    "gui/sprites/container/brewing_stand/bubbles.png": bubbles,
    "gui/sprites/container/brewing_stand/fuel_length.png": fuel_length,
    "gui/sprites/container/enchanting_table/enchantment_slot.png": lambda: enchantment_slot("normal"),
    "gui/sprites/container/enchanting_table/enchantment_slot_highlighted.png": lambda: enchantment_slot("hover"),
    "gui/sprites/container/enchanting_table/enchantment_slot_disabled.png": lambda: enchantment_slot("disabled"),
    "gui/sprites/container/anvil/text_field.png": lambda: anvil_field(True),
    "gui/sprites/container/anvil/text_field_disabled.png": lambda: anvil_field(False),
    "gui/sprites/container/anvil/error.png": error_cross,
    "gui/sprites/container/grindstone/error.png": error_cross,
    "gui/sprites/container/smithing/error.png": error_cross,
    "gui/sprites/container/loom/error.png": lambda: error_cross(26, 26),
    "gui/sprites/container/villager/out_of_stock.png": error_cross,
    "gui/sprites/container/beacon/button.png": lambda: beacon_button("normal"),
    "gui/sprites/container/beacon/button_highlighted.png": lambda: beacon_button("hover"),
    "gui/sprites/container/beacon/button_selected.png": lambda: beacon_button("selected"),
    "gui/sprites/container/beacon/button_disabled.png": lambda: beacon_button("disabled"),
    "gui/sprites/container/beacon/confirm.png": lambda: beacon_mark(True),
    "gui/sprites/container/beacon/cancel.png": lambda: beacon_mark(False),
    "gui/sprites/container/horse/chest_slots.png": chest_slots,
    "gui/sprites/container/crafter/disabled_slot.png": disabled_slot,
    "gui/sprites/container/stonecutter/recipe.png": lambda: stonecutter_recipe("normal"),
    "gui/sprites/container/stonecutter/recipe_highlighted.png": lambda: stonecutter_recipe("hover"),
    "gui/sprites/container/stonecutter/recipe_selected.png": lambda: stonecutter_recipe("selected"),
    "gui/sprites/container/stonecutter/scroller.png": lambda: knob(True),
    "gui/sprites/container/stonecutter/scroller_disabled.png": lambda: knob(False),
    "gui/sprites/container/loom/pattern.png": lambda: loom_pattern("normal"),
    "gui/sprites/container/loom/pattern_highlighted.png": lambda: loom_pattern("hover"),
    "gui/sprites/container/loom/pattern_selected.png": lambda: loom_pattern("selected"),
    "gui/sprites/container/loom/scroller.png": lambda: knob(True),
    "gui/sprites/container/loom/scroller_disabled.png": lambda: knob(False),
    "gui/sprites/container/creative_inventory/scroller.png": lambda: knob(True),
    "gui/sprites/container/creative_inventory/scroller_disabled.png": lambda: knob(False),
    "gui/sprites/container/villager/scroller.png": lambda: knob(True, 6, 27),
    "gui/sprites/container/villager/scroller_disabled.png": lambda: knob(False, 6, 27),
    "gui/sprites/container/villager/trade_arrow.png": lambda: villager_trade_arrow(False),
    "gui/sprites/container/villager/trade_arrow_out_of_stock.png": lambda: villager_trade_arrow(True),
    "gui/sprites/container/villager/experience_bar_background.png": lambda: xp_bar("background"),
    "gui/sprites/container/villager/experience_bar_current.png": lambda: xp_bar("current"),
    "gui/sprites/container/villager/experience_bar_result.png": lambda: xp_bar("result"),
    "gui/sprites/container/villager/discount_strikethrough.png": strikethrough,
    "gui/sprites/recipe_book/button.png": lambda: recipe_button(False),
    "gui/sprites/recipe_book/button_highlighted.png": lambda: recipe_button(True),
    "gui/sprites/recipe_book/tab.png": lambda: recipe_tab(False),
    "gui/sprites/recipe_book/tab_selected.png": lambda: recipe_tab(True),
    "gui/sprites/recipe_book/page_forward.png": lambda: recipe_page(True, False),
    "gui/sprites/recipe_book/page_forward_highlighted.png": lambda: recipe_page(True, True),
    "gui/sprites/recipe_book/page_backward.png": lambda: recipe_page(False, False),
    "gui/sprites/recipe_book/page_backward_highlighted.png": lambda: recipe_page(False, True),
    "gui/sprites/recipe_book/overlay_recipe.png": overlay_recipe,
    "gui/sprites/recipe_book/slot_highlight_back.png": lambda: recipe_slot_highlight(False),
    "gui/sprites/recipe_book/slot_highlight_front.png": lambda: recipe_slot_highlight(True),
    "gui/sprites/toast/advancement.png": lambda: toast(32),
    "gui/sprites/toast/system.png": lambda: toast(64),
    "gui/sprites/tooltip/background.png": tooltip_background,
    "gui/sprites/tooltip/frame.png": tooltip_frame,
    "gui/menu_background.png": lambda: menu_background(150),
    "gui/menu_list_background.png": lambda: menu_background(190),
    "gui/inworld_menu_background.png": lambda: menu_background(120),
    "gui/inworld_menu_list_background.png": lambda: menu_background(170),
    "gui/header_separator.png": lambda: separator(True),
    "gui/footer_separator.png": lambda: separator(False),
    "gui/inworld_header_separator.png": lambda: separator(True),
    "gui/inworld_footer_separator.png": lambda: separator(False),
}

for _pos in range(1, 8):
    for _top in (True, False):
        for _sel in (True, False):
            _name = f"tab_{'top' if _top else 'bottom'}_{'selected' if _sel else 'unselected'}_{_pos}"
            TEXTURES[f"gui/sprites/container/creative_inventory/{_name}.png"] = (
                lambda t=_top, s=_sel, p=_pos: creative_tab(t, s, p))

for _lvl in (1, 2, 3):
    TEXTURES[f"gui/sprites/container/enchanting_table/level_{_lvl}.png"] = lambda n=_lvl: enchant_level(n, True)
    TEXTURES[f"gui/sprites/container/enchanting_table/level_{_lvl}_disabled.png"] = lambda n=_lvl: enchant_level(n, False)

for _en in (True, False):
    for _hv in (True, False):
        for _fk in (True, False):
            _n = f"{'furnace_' if _fk else ''}filter_{'enabled' if _en else 'disabled'}{'_highlighted' if _hv else ''}"
            TEXTURES[f"gui/sprites/recipe_book/{_n}.png"] = lambda e=_en, h=_hv, k=_fk: recipe_filter(e, h, k)
        _o = f"overlay{'_disabled' if not _en else ''}{'_highlighted' if _hv else ''}"
        for _kind in ("crafting", "furnace"):
            TEXTURES[f"gui/sprites/recipe_book/{_kind}_{_o}.png"] = lambda d=not _en, h=_hv: crafting_overlay(d, h)

for _k in ("slot_craftable", "slot_uncraftable", "slot_many_craftable", "slot_many_uncraftable"):
    TEXTURES[f"gui/sprites/recipe_book/{_k}.png"] = lambda k=_k[5:]: recipe_slot(k)

for _name in GHOST_ART:
    TEXTURES[f"gui/sprites/container/slot/{_name}.png"] = lambda n=_name: ghost(n)
for _path, _name in LEGACY_ITEM_PATHS.items():
    TEXTURES[_path] = lambda n=_name: ghost(n)

# Sheets whose spare area means something else in 1.20.1, and villager.png,
# which 1.13 reads with another layout: modern clients only.
OVERLAYS = {
    "swoop_modern": {
        "gui/container/loom.png": loom,
        "gui/container/cartography_table.png": cartography_table,
        "gui/recipe_book.png": recipe_book_panel,
        "gui/container/villager.png": villager,
    },
    "swoop_1_21_4": {
        "gui/sprites/toast/system.png": lambda: toast(64),
    },
}


def _nine(w, h, border, **extra):
    s = {"type": "nine_slice", "width": w, "height": h, "border": border}
    s.update(extra)
    return {"gui": {"scaling": s}}


# Nine-slice settings for the sprites the game stretches. Borders cover the
# rounded corners and the solid bottom edge so they never stretch.
META = {
    "gui/sprites/widget/button.png": _nine(200, 20, {"left": 3, "top": 3, "right": 3, "bottom": 4}),
    "gui/sprites/widget/button_highlighted.png": _nine(200, 20, {"left": 3, "top": 3, "right": 3, "bottom": 4}),
    "gui/sprites/widget/button_disabled.png": _nine(200, 20, {"left": 3, "top": 3, "right": 3, "bottom": 4}),
    "gui/sprites/widget/text_field.png": _nine(200, 20, 2),
    "gui/sprites/widget/text_field_highlighted.png": _nine(200, 20, 2),
    "gui/sprites/widget/slider.png": _nine(200, 20, 2),
    "gui/sprites/widget/slider_highlighted.png": _nine(200, 20, 2),
    "gui/sprites/widget/slider_handle.png": _nine(8, 20, {"left": 2, "top": 2, "right": 2, "bottom": 4}),
    "gui/sprites/widget/slider_handle_highlighted.png": _nine(8, 20, {"left": 2, "top": 2, "right": 2, "bottom": 4}),
    "gui/sprites/widget/tab.png": _nine(130, 24, {"left": 3, "top": 3, "right": 3, "bottom": 0}),
    "gui/sprites/widget/tab_highlighted.png": _nine(130, 24, {"left": 3, "top": 3, "right": 3, "bottom": 0}),
    "gui/sprites/widget/tab_selected.png": _nine(130, 24, {"left": 3, "top": 3, "right": 3, "bottom": 0}),
    "gui/sprites/widget/tab_selected_highlighted.png": _nine(130, 24, {"left": 3, "top": 3, "right": 3, "bottom": 0}),
    "gui/sprites/widget/scroller.png": _nine(6, 32, 1),
    "gui/sprites/widget/scroller_background.png": _nine(6, 32, 1),
    "gui/sprites/container/slot_highlight_back.png": _nine(24, 24, 4),
    "gui/sprites/container/slot_highlight_front.png": _nine(24, 24, 4),
    "gui/sprites/container/inventory/effect_background.png": _nine(32, 32, {"left": 4, "top": 4, "right": 4, "bottom": 5}),
    "gui/sprites/container/inventory/effect_background_ambient.png": _nine(32, 32, {"left": 4, "top": 4, "right": 4, "bottom": 5}),
    "gui/sprites/recipe_book/overlay_recipe.png": _nine(32, 32, {"left": 4, "top": 4, "right": 4, "bottom": 5}),
    "gui/sprites/tooltip/background.png": _nine(100, 100, 9),
    "gui/sprites/tooltip/frame.png": _nine(100, 100, 10, stretch_inner=True),
}

# Nine-slice settings only an overlay has. Until 1.21.3 the game cuts the system toast into pieces
# itself, and with these settings it would draw the whole toast into every piece.
OVERLAY_META = {
    "swoop_1_21_4": {
        "gui/sprites/toast/system.png": _nine(160, 64, {"left": 17, "top": 30, "right": 4, "bottom": 5}),
    },
}


def _overlay(directory, first):
    return {
        "formats": {"min_inclusive": first, "max_inclusive": LATEST},
        "min_format": first,
        "max_format": LATEST,
        "directory": directory,
    }


# One pack for 1.20.1 (format 15) through 26.x. Old clients read pack_format;
# 1.20.2+ read supported_formats and overlays; 1.21.9+ read min/max_format.
# Formats below 15 (1.13 to 1.19.4) load with an "older version" note.
LATEST = 104
MCMETA = {
    "pack": {
        "pack_format": 15,
        "supported_formats": {"min_inclusive": 15, "max_inclusive": LATEST},
        "min_format": 15,
        "max_format": LATEST,
        "description": "§fSwoop UI§r · 1.20.1 to 26.4",
    },
    "overlays": {
        "entries": [
            _overlay("swoop_modern", 18),  # 1.20.2
            _overlay("swoop_1_21_4", 46),  # 1.21.4
        ]
    },
}


def pack_png():
    return old.pack_png()
