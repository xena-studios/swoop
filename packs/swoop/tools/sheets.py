"""Sheets older versions read, put together from the drawings in menus.py and build_modern.py.

Before 1.20.2 the game cuts its sprites out of 256x256 sheets. Every position here is where
that code cuts; on the container sheets the panel itself stays where 1.20.2+ reads it, so
one file works for all of them.
"""

import build_189 as old
import build_modern as modern  # import this one first: it pulls in this file at its end
import menus
from draw import (
    CLEAR, CROSS, DANGER, DANGER_DEEP, GHOST, INK, MUTED, OUTLINE, PANEL, PLUS, SLOT, SLOT_LIP,
    SWOOP, SWOOP_DARK, SWOOP_DEEP, SWOOP_HI, WHITE, band, big_slot, card, glyph, grey, hline,
    label_band, new, player_inventory, px, rect, rrect, slot, title_band, vline, well,
)
from ghosts import ghost
from glyphs import FLAG, LOCK, MAG, SPEAKER, SPEAKER_OFF, centred, outlined, triangle


# ================================================================ loom and cartography table
def loom():
    img = new()
    card(img, 0, 0, 176, 166)
    for x, y in ((13, 26), (33, 26), (23, 45)):
        slot(img, x, y)
    well(img, 59, 12, 58, 58, r=2, fill=grey(14))
    rrect(img, 118, 12, 14, 58, OUTLINE, 1)
    rect(img, 119, 13, 12, 56, grey(14))
    title_band(img, y=4, x1=136)
    well(img, 140, 7, 22, 42)                   # the banner preview, x 141 to 161
    big_slot(img, 139, 53)
    label_band(img, 72)
    player_inventory(img, 8, 84)
    # Up to 1.20.1: slot hints, scroll knobs, the cross and the pattern buttons.
    for x, name in ((176, "banner"), (192, "dye"), (208, "banner_pattern")):
        img.alpha_composite(ghost(name), (x, 0))
    img.alpha_composite(modern.knob(True), (232, 0))
    img.alpha_composite(modern.knob(False), (244, 0))
    glyph(img, 178, 18, CROSS, {"#": DANGER})
    for y, kind in ((166, "normal"), (180, "selected"), (194, "hover")):
        img.alpha_composite(modern.loom_pattern(kind), (0, y))
    return img


def cartography_table():
    img = new()
    card(img, 0, 0, 176, 166)
    slot(img, 15, 15)
    slot(img, 15, 52)
    glyph(img, 20, 39, PLUS, {"#": MUTED})
    well(img, 65, 12, 70, 69, r=2, fill=grey(14))
    title_band(img, y=4)
    # A thin arrow, so the cross has room to sit over it.
    glyph(img, 40, 36, old.SMALL_ARROW, {"#": MUTED})
    big_slot(img, 141, 35)
    label_band(img, 72, x1=62)
    player_inventory(img, 8, 84)
    # Up to 1.20.1: the map sheets, the cross and the lock.
    img.alpha_composite(map_sheet("map"), (176, 0))
    img.alpha_composite(map_sheet("scaled"), (176, 66))
    img.alpha_composite(map_sheet("copy"), (176, 132))
    img.alpha_composite(modern.error_cross(), (226, 132))
    img.alpha_composite(map_lock(), (52, 214))
    return img


PAPER = (221, 214, 200, 255)
PAPER_EDGE = (150, 143, 131, 255)


def map_sheet(kind):
    """The sheet a map is drawn on: 66x66, or 50x66 for each of two copies."""
    w = 50 if kind == "copy" else 66
    img = new(w, 66)
    h = 50 if kind == "copy" else 66
    rrect(img, 0, 0, w, h, OUTLINE, 2)
    rrect(img, 1, 1, w - 2, h - 2, PAPER_EDGE, 1)
    rrect(img, 1, 1, w - 2, h - 3, PAPER, 1)
    if kind == "scaled":                        # the old map sits small in the middle
        rrect(img, 15, 15, 36, 36, PAPER_EDGE, 1)
        rect(img, 16, 16, 34, 34, grey(200))
        for x, y, dx, dy in ((8, 8, 1, 1), (57, 8, -1, 1), (8, 57, 1, -1), (57, 57, -1, -1)):
            for k in range(5):                  # arrows to the corners: it grows
                px(img, x + dx * k, y + dy * k, SWOOP_DEEP)
                px(img, x + dx * k, y, SWOOP_DEEP)
                px(img, x, y + dy * k, SWOOP_DEEP)
    return img


def map_lock():
    img = new(10, 14)
    outlined(img, 1, 1, LOCK, SWOOP)
    return img


# ================================================================ recipe book
def recipe_book():
    """The 147x166 panel at (1,1), and up to 1.20.1 every sprite of the book around it."""
    img = new()
    card(img, 1, 1, 147, 166)
    well(img, 24, 11, 84, 16, fill=grey(10))            # search box
    rrect(img, 10, 30, 129, 104, OUTLINE, 2)            # five by four recipes from (12, 32)
    rect(img, 11, 31, 127, 102, grey(16))
    paste = img.alpha_composite
    for i, hover in enumerate((False, True)):
        for x, on in ((152, False), (180, True)):
            paste(modern.recipe_filter(on, hover, False), (x, 41 + 18 * i))
            paste(modern.recipe_filter(on, hover, True), (x, 182 + 18 * i))
        for x, off in ((152, False), (178, True)):
            paste(modern.crafting_overlay(off, hover), (x, 78 + 26 * i))
            paste(modern.crafting_overlay(off, hover), (x, 130 + 26 * i))
        paste(modern.recipe_page(True, hover), (1, 208 + 18 * i))
        paste(modern.recipe_page(False, hover), (14, 208 + 18 * i))
    paste(modern.recipe_tab(False), (153, 2))
    paste(modern.recipe_tab(True), (188, 2))
    for y, many in ((206, ""), (231, "many_")):
        paste(modern.recipe_slot(many + "craftable"), (29, y))
        paste(modern.recipe_slot(many + "uncraftable"), (54, y))
    paste(modern.overlay_recipe(), (82, 208))
    return img


# ================================================================ toasts and advancements
def toasts():
    """1.12 to 1.20.1: advancement, recipe, system and tutorial toasts, then the pictures."""
    img = new()
    img.alpha_composite(menus.dark_toast(32), (0, 0))
    img.alpha_composite(menus.light_toast(), (0, 32))
    img.alpha_composite(menus.dark_toast(32, bar=False), (0, 64))
    img.alpha_composite(menus.light_toast(), (0, 96))
    for name, x, y in (("movement_keys", 0, 0), ("mouse", 1, 0), ("tree", 2, 0), ("recipe_book", 0, 1),
                       ("wooden_planks", 1, 1), ("social", 2, 1), ("right_click", 3, 1)):
        img.alpha_composite(menus.tutorial_icon(name), (176 + 20 * x, 20 * y))
    return img


def advancement_tabs():
    img = new()
    for side, x0, y0, w, h in (("above", 0, 0, 28, 32), ("below", 84, 0, 28, 32),
                               ("left", 0, 64, 32, 28), ("right", 96, 64, 32, 28)):
        for col, place in enumerate(("first", "middle", "last")):
            for row, sel in enumerate((False, True)):
                img.alpha_composite(menus.advancement_tab(side, sel, place), (x0 + col * w, y0 + row * h))
    return img


def advancement_widgets():
    img = new()
    for i, kind in enumerate(("obtained", "unobtained", "title")):
        img.alpha_composite(menus.advancement_box(kind), (0, 26 * i))
    for col, kind in enumerate(("task", "challenge", "goal")):
        for row, got in enumerate((True, False)):
            img.alpha_composite(menus.advancement_frame(kind, got), (26 * col, 128 + 26 * row))
    return img


# ================================================================ lists
def server_selection():
    return _arrows({0: ("right", "right"), 64: ("down", "bottom-left"), 96: ("up", "top-left")})


def resource_packs():
    return _arrows({0: ("right", None), 32: ("left", "left"), 64: ("down", "bottom-right"),
                    96: ("up", "top-right")})


def world_selection():
    img = _arrows({0: ("right", None)})
    for row, hover in enumerate((False, True)):
        for x, kind in ((32, "marked"), (64, "warning"), (96, "error")):
            img.alpha_composite(menus.world_mark(kind, hover), (x, 32 * row))
    return img


def _arrows(columns):
    img = new()
    for row, hover in enumerate((False, True)):
        for x, (kind, half) in columns.items():
            img.alpha_composite(menus.list_arrow(kind, hover, half), (x, 32 * row))
    return img


# ================================================================ statistics, switcher, social
def stats_icons():
    img = new(128, 128)
    img.alpha_composite(menus.stat_header(True), (0, 0))        # behind items, and pressed headers
    img.alpha_composite(menus.stat_header(False), (0, 18))
    img.alpha_composite(menus.stat_sort(True), (18, 0))
    img.alpha_composite(menus.stat_sort(False), (36, 0))
    for i, name in enumerate(("crafted", "used", "mined", "broken", "picked_up", "dropped")):
        img.alpha_composite(menus.stat_icon(name), (18 * (i + 1), 18))
    return img


def gamemode_switcher(slots=True):
    img = new(128, 128)
    menus.switcher_panel(img, 0, 0)
    if slots:
        img.alpha_composite(menus.switcher_slot(False), (0, 75))
        img.alpha_composite(menus.switcher_slot(True), (26, 75))
    return img


def social_interactions():
    img = new()
    img.alpha_composite(menus.popup(), (1, 1))
    centred(img, MAG, 243, 1, 12, 12, {"#": SWOOP_DARK})
    for i, state in enumerate(("normal", "hover")):
        img.alpha_composite(menus.icon_button(SPEAKER, state), (0, 38 + 20 * i))
        img.alpha_composite(menus.icon_button(SPEAKER_OFF, state, color=DANGER), (20, 38 + 20 * i))
    return img


def report_button():
    img = new(64, 64)
    for i, state in enumerate(("normal", "hover", "disabled")):
        img.alpha_composite(menus.icon_button(FLAG, state), (0, 20 * i))
    return img


def tab_button():
    """1.19.4 to 1.20.1 tabs of the Create World screen, 130x24 each."""
    img = new()
    for i, (selected, hover) in enumerate(((True, False), (True, True), (False, False), (False, True))):
        img.alpha_composite(modern.tab(selected, hover), (0, 24 * i))
    return img


def light_dirt_background():
    """Behind the Create World screen in 1.19.4 to 1.20.1, drawn as it is (not darkened)."""
    img = old.options_background()
    return img.point([round(v * 0.3) for v in range(256)] * 3 + list(range(256)))


# ================================================================ books and bundles
def book():
    """The page, and up to 1.20.1 its arrows below: next (0,192), previous (0,205), hover to the right."""
    img = new()
    img.alpha_composite(menus.book_page(), (0, 0))
    for row, forward in enumerate((True, False)):
        for col, hover in enumerate((False, True)):
            img.alpha_composite(modern.page_arrow(forward, hover), (23 * col, 192 + 13 * row))
    return img


def bundle():
    """1.17 to 1.20.1: 18x20 cells inside a bundle's tooltip, and its one-pixel frame."""
    img = new(128, 128)
    for y, full in ((0, False), (40, True)):
        rrect(img, 0, y, 18, 20, SLOT, 0)
        rect(img, 1, y + 1, 16, 17, grey(28) if not full else (58, 28, 34, 255))
    vline(img, 0, 18, 37, SLOT_LIP)
    hline(img, 0, 17, 20, SLOT_LIP)
    hline(img, 0, 17, 60, SLOT_LIP)
    return img


# ================================================================ before 1.12
def achievements():
    """1.7 to 1.11: the 256x202 window (the map shows at (16,17), 224x155), the frames, the
    toast and the small arrows between achievements."""
    img = new()
    card(img, 0, 0, 256, 202, r=5)
    band(img, 12, 3, 243, 13)                   # title at (15, 5)
    rrect(img, 15, 16, 226, 157, OUTLINE, 1)
    rect(img, 16, 17, 224, 155, CLEAR)
    hline(img, 16, 239, 172, SLOT_LIP)
    img.alpha_composite(menus.advancement_frame("task", True), (0, 202))
    img.alpha_composite(menus.advancement_frame("challenge", True), (26, 202))
    img.alpha_composite(menus.dark_toast(32), (96, 202))
    for x, y, way in ((107, 234, "left"), (114, 234, "right"), (96, 234, "down"), (96, 241, "up")):
        w, h = (7, 11) if way in ("left", "right") else (11, 7)
        centred(img, triangle(way, 6), x, y, w, h, {"#": SWOOP_DARK})
    return img


# ================================================================ tables
# 1.12 and later keep these from version to version; 1.20.2+ reads the panels only.
SINCE_112 = {
    "gui/recipe_book.png": recipe_book,
    "gui/toasts.png": toasts,
    "gui/advancements/window.png": menus.advancements_window,
    "gui/advancements/tabs.png": advancement_tabs,
    "gui/advancements/widgets.png": advancement_widgets,
}
LISTS = {
    "gui/server_selection.png": server_selection,
    "gui/resource_packs.png": resource_packs,
    "gui/container/stats_icons.png": stats_icons,
    "gui/book.png": book,
}
TEXTURES = {
    **SINCE_112,
    **LISTS,
    "gui/world_selection.png": world_selection,
    "gui/container/loom.png": loom,
    "gui/container/cartography_table.png": cartography_table,
    "gui/container/nautilus.png": modern.horse,                 # 26.x, the horse's layout
    "gui/container/gamemode_switcher.png": gamemode_switcher,
    "gui/container/bundle.png": bundle,
    "gui/social_interactions.png": social_interactions,
    "gui/report_button.png": report_button,
    "gui/checkmark.png": menus.SPRITES["gui/sprites/icon/checkmark.png"],
    "gui/tab_button.png": tab_button,
    "gui/light_dirt_background.png": light_dirt_background,
    "gui/tab_header_background.png": lambda: modern.menu_background(190),
    "gui/sprites/container/cartography_table/map.png": lambda: map_sheet("map"),
    "gui/sprites/container/cartography_table/scaled_map.png": lambda: map_sheet("scaled"),
    "gui/sprites/container/cartography_table/duplicated_map.png": lambda: map_sheet("copy"),
    "gui/sprites/container/cartography_table/locked.png": map_lock,
    "gui/sprites/container/cartography_table/error.png": modern.error_cross,
    "gui/sprites/container/crafter/powered_redstone.png": lambda: redstone_arrow(True),
    "gui/sprites/container/crafter/unpowered_redstone.png": lambda: redstone_arrow(False),
    "gui/sprites/widget/preedit.png": lambda: modern.text_field(False),
}


def redstone_arrow(on):
    img = new(16, 16)
    centred(img, old.SMALL_ARROW, 0, 0, 16, 16, {"#": DANGER if on else MUTED})
    return img
