"""What build.py checks before it writes anything: text stays readable, and the colours are
the launcher's.

The game picks the colour of its text, so each of those colours is checked against what the
pack draws under it: 4.5:1 or better.
"""

import json
import os

import build_189 as old
import build_modern as modern
import menus
import sheets
from draw import LABEL_TEXT, TOKENS, contrast

MIN = 4.5
BLACK, WHITE, YELLOW = (0, 0, 0), (255, 255, 255), (255, 255, 0)
TOAST_TITLE = (80, 0, 80)            # recipe and tutorial toasts
GREY_TEXT = (160, 160, 160)          # disabled buttons and hints
DESCRIPTION = (170, 170, 170)        # advancement descriptions
NOW_PLAYING = (211, 211, 211)
ROW = 8                              # a line of text, descenders included

INVENTORY = (8, 72, 50)              # "Inventory" and a pixel of room: x, y, width
CONTAINER = [(8, 6, 160), INVENTORY]

# (drawing, colour, the lines on it as (x, y, width))
TEXT = [
    (old.crafting_table, LABEL_TEXT, CONTAINER),
    (old.furnace, LABEL_TEXT, CONTAINER),
    (old.generic_54, LABEL_TEXT, [(8, 6, 160), (8, 128, 50)]),
    (old.dispenser, LABEL_TEXT, CONTAINER),
    (old.hopper, LABEL_TEXT, [(8, 6, 160), (8, 39, 50)]),
    (old.brewing_stand, LABEL_TEXT, CONTAINER),
    (old.enchanting_table, LABEL_TEXT, [(12, 5, 42), INVENTORY]),
    (old.anvil, LABEL_TEXT, [(60, 6, 100)]),
    (old.horse, LABEL_TEXT, CONTAINER),
    (old.villager, LABEL_TEXT, CONTAINER),
    (old.inventory, LABEL_TEXT, [(86, 16, 42)]),
    (old.tab_items, LABEL_TEXT, [(8, 6, 150)]),
    (old.tab_item_search, LABEL_TEXT, [(8, 6, 66)]),
    (modern.inventory, LABEL_TEXT, [(97, 6, 60)]),
    (lambda: modern.inventory(crafting_y=8), LABEL_TEXT, [(97, 8, 60)]),
    (modern.crafting_table, LABEL_TEXT, CONTAINER),
    (modern.furnace, LABEL_TEXT, CONTAINER),
    (modern.generic_54, LABEL_TEXT, [(8, 6, 160), (8, 128, 50)]),
    (modern.shulker_box, LABEL_TEXT, CONTAINER),
    (modern.brewing_stand, LABEL_TEXT, CONTAINER),
    (modern.enchanting_table, LABEL_TEXT, [(12, 5, 42), (8, 6, 42), INVENTORY]),
    (modern.anvil, LABEL_TEXT, [(60, 6, 100), INVENTORY]),
    (modern.horse, LABEL_TEXT, CONTAINER),
    (modern.villager, LABEL_TEXT, [(8, 6, 255), (107, 72, 70)]),
    (modern.legacy_smithing, LABEL_TEXT, [(60, 18, 100), INVENTORY]),
    (modern.smithing, LABEL_TEXT, [(44, 15, 70), INVENTORY]),
    (modern.grindstone, LABEL_TEXT, CONTAINER),
    (modern.stonecutter, LABEL_TEXT, [(8, 5, 160), INVENTORY]),
    (modern.crafter, LABEL_TEXT, CONTAINER),
    (modern.tab_items, LABEL_TEXT, [(8, 6, 150)]),
    (modern.tab_item_search, LABEL_TEXT, [(8, 6, 66)]),
    (sheets.loom, LABEL_TEXT, [(8, 4, 120), INVENTORY]),
    (sheets.cartography_table, LABEL_TEXT, [(8, 4, 160), INVENTORY]),
    (menus.advancements_window, LABEL_TEXT, [(8, 6, 230)]),
    (sheets.achievements, LABEL_TEXT, [(15, 5, 220)]),
    (menus.light_toast, TOAST_TITLE, [(30, 7, 125), (30, 12, 125)]),
    (menus.light_toast, BLACK, [(30, 18, 125)]),
    (menus.dark_toast, YELLOW, [(18, 7, 135), (30, 7, 125)]),
    (menus.dark_toast, WHITE, [(18, 18, 135), (30, 18, 125)]),
    (menus.dark_toast, NOW_PLAYING, [(30, 12, 125)]),
    (menus.book_page, BLACK, [(36, 18, 114), (36, 32, 114), (36, 150, 114)]),
    (lambda: menus.advancement_box("obtained"), WHITE, [(32, 9, 160)]),
    (lambda: menus.advancement_box("unobtained"), WHITE, [(32, 9, 160)]),
    (lambda: menus.advancement_box("title"), DESCRIPTION, [(5, 9, 190)]),
    (menus.popup, WHITE, [(10, 12, 210)]),
    (menus.popup, GREY_TEXT, [(10, 12, 210)]),
    (lambda: modern.button(200, 20, "normal"), WHITE, [(4, 6, 190)]),
    (lambda: modern.button(200, 20, "hover"), (255, 255, 160), [(4, 6, 190)]),
    (lambda: modern.button(200, 20, "disabled"), GREY_TEXT, [(4, 6, 190)]),
    (lambda: modern.text_field(False), (224, 224, 224), [(4, 6, 190)]),
    (lambda: modern.tab(False, False), WHITE, [(4, 8, 120)]),
    (lambda: modern.tab(True, False), WHITE, [(4, 8, 120)]),
    (lambda: menus.bundle_bar_fill(True), WHITE, [(1, 1, 4)]),
]


def check_text():
    """The worst contrast found; fails on anything under MIN or a line off the drawing."""
    worst = 99
    for draw, color, lines in TEXT:
        img = draw()
        for x, y, w in lines:
            for yy in range(y, min(y + ROW, img.height)):
                for xx in range(x, x + w):
                    under = img.getpixel((xx, yy))
                    ratio = contrast(color, under)
                    if yy == y + ROW - 1:            # only a "g" or "p" reaches the last row
                        assert under[3] > 200, f"{draw}: no backing at {xx},{yy}"
                        continue
                    assert under[3] > 200 and ratio >= MIN, (
                        f"{draw}: {color} on {under} at {xx},{yy} is {ratio:.1f}:1")
                    worst = min(worst, ratio)
    return worst


def check_tokens():
    """draw.py's colours against the launcher's dark theme."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        "..", "..", "..", "web", "packages", "tokens", "tokens.json")
    if not os.path.exists(path):        # the pack on its own, outside the repo
        return
    with open(path) as f:
        dark = json.load(f)["color"]["dark"]
    for name, value in TOKENS.items():
        assert dark[name].upper() == value, f"{name} is {dark[name]} in tokens.json, {value} in draw.py"
