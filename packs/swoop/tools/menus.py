"""The menus outside containers: toasts, advancements, lists, friends, statistics, books.

One function per drawing. From 1.20.2 the game reads most of these as single sprites;
sheets.py puts the same drawings where older versions look for them.
"""

import build_189 as old
from draw import (
    CLEAR, DANGER, DANGER_DEEP, EDGE, GHOST, INK, MUTED, OK, OUTLINE, PANEL, PANEL_HI, SLOT,
    SLOT_LIP, SWOOP, SWOOP_DARK, SWOOP_DEEP, SWOOP_HI, WARN, WHITE, band, card, glyph, grey,
    hline, new, px, rect, rrect, slot, vline, well,
)
from glyphs import (
    BANG, BUBBLE, BUG, FLAG, GLOBE, HEAD, HEADS, MAG, PENCIL, PERSON, PLAYER_LIST, SMALL_CHECK, SMALL_CROSS,
    SMALL_PLUS, SORT_AZ, SORT_ONLINE, SPEAKER, SPEAKER_OFF, STAT, TUTORIAL, WARN_SIGN, centred,
    outlined, triangle,
)

STATE_INK = {"normal": WHITE, "hover": SWOOP, "disabled": MUTED}


def _sprite(w, h, fn):
    img = new(w, h)
    fn(img)
    return img


def icon_button(art, state, size=20, color=None):
    """A square button with a glyph centred on its face (the edge below isn't face)."""
    img = new(size, size)
    old.button(img, 0, 0, size, size, state)
    c = MUTED if state == "disabled" else (color or STATE_INK[state])
    centred(img, art, 0, 1, size, size - 4, {"#": c, "o": INK})
    return img


def icon(art, w, h, c=WHITE, second=SWOOP_DARK):
    return _sprite(w, h, lambda i: centred(i, art, 0, 0, w, h, {"#": c, "o": second}))


# ---------------------------------------------------------------- toasts
def light_toast():
    """Recipe and tutorial toasts: the game writes on them in dark purple and black."""
    def f(i):
        card(i, 0, 0, 160, 32, r=4, body=SWOOP, edge=SWOOP_DARK, hi=SWOOP_HI)
    return _sprite(160, 32, f)


def dark_toast(h=32, bar=True):
    """Toasts with yellow, white or grey text."""
    def f(i):
        card(i, 0, 0, 160, h, r=4, edge_h=3)
        if bar:
            rrect(i, 3, 5, 2, h - 12, SWOOP, 0)
    return _sprite(160, h, f)


def tutorial_icon(name):
    return _sprite(20, 20, lambda i: centred(i, TUTORIAL[name], 0, 0, 20, 20, {"#": INK, "o": SWOOP_DARK}))


# ---------------------------------------------------------------- advancements
def advancements_window():
    """252x140; the map of advancements shows through the hole at (9,18), 234x113."""
    img = new()
    card(img, 0, 0, 252, 140)
    band(img, 5, 4, 246, 14)                    # title at (8, 6)
    rrect(img, 8, 17, 236, 115, OUTLINE, 1)
    rect(img, 9, 18, 234, 113, CLEAR)
    hline(img, 9, 242, 131, SLOT_LIP)
    return img


def advancement_tab(side, selected, place):
    """Tabs around the window: 28x32 above and below, 32x28 left and right. They're drawn
    over the window by 4 px; the selected one joins it, the others stop at its border.
    `place` is 'first', 'middle' or 'last' (first and last can sit flush with a corner)."""
    upright = side in ("above", "below")
    w, h = (28, 32) if upright else (32, 28)
    body = PANEL if selected else grey(22)
    img = new(32, 32)
    # Drawn as a tab above the window, then turned.
    rrect(img, 0, 0 if selected else 2, 28, 32, OUTLINE, 3, bottom=False)
    rrect(img, 1, 1 if selected else 3, 26, 31, body, 2, bottom=False)
    if selected:
        rrect(img, 3, 1, 22, 2, SWOOP, 0)
        rect(img, 0, 28, 28, 4, body)
        if place == "first":
            vline(img, 0, 28, 31, OUTLINE)
        if place == "last":
            vline(img, 27, 28, 31, OUTLINE)
    else:
        hline(img, 3, 24, 3, grey(36))
        rect(img, 0, 28, 32, 4, CLEAR)
    if side == "below":
        img = img.transpose(FLIP_V).crop((0, 0, 32, 32))
    elif side in ("left", "right"):
        img = img.crop((0, 0, 28, 32)).transpose(TRANSPOSE)
        if side == "right":
            img = img.transpose(FLIP_H)
    return img.crop((0, 0, w, h))


def advancement_box(kind):
    """The name box beside an advancement (white text), nine-sliced from 200x26."""
    outline, body, hi = {
        "obtained": (SWOOP, SWOOP_DEEP, (116, 109, 99, 255)),
        "unobtained": (OUTLINE, grey(40), grey(58)),
        "title": (OUTLINE, grey(18), None),
    }[kind]

    def f(i):
        rrect(i, 0, 0, 200, 26, OUTLINE, 3)
        rrect(i, 1, 1, 198, 24, outline if kind == "obtained" else grey(60), 2)
        rrect(i, 2, 2, 196, 22, body, 1)
        if hi:
            hline(i, 4, 195, 2, hi)
    return _sprite(200, 26, f)


def advancement_frame(kind, obtained):
    """26x26 frames: square for a task, round for a goal, notched for a challenge."""
    rim = SWOOP if obtained else grey(74)
    body = SWOOP_DEEP if obtained else grey(30)

    def f(i):
        if kind == "challenge":
            rrect(i, 0, 0, 26, 26, OUTLINE, 0)
            rrect(i, 1, 1, 24, 24, rim, 0)
            for x, y in ((0, 11), (24, 11), (11, 0), (11, 24)):    # a notch in each side
                rect(i, x, y, 2 if x in (0, 24) else 4, 4 if x in (0, 24) else 2, CLEAR)
            rrect(i, 3, 3, 20, 20, body, 1)
        else:
            r = 5 if kind == "goal" else 2
            rrect(i, 0, 0, 26, 26, OUTLINE, r)
            rrect(i, 1, 1, 24, 24, rim, r)
            rrect(i, 3, 3, 20, 20, body, r)
    return _sprite(26, 26, f)


# ---------------------------------------------------------------- lists (servers, worlds, packs)
def list_arrow(kind, hover, half=None):
    """A 32x32 overlay on a list row's picture. `half` puts it in the half or quarter
    of the picture that the click belongs to."""
    c = SWOOP if hover else SWOOP_DARK
    x, y, w, h = {None: (0, 0, 32, 32), "left": (0, 0, 16, 32), "right": (16, 0, 16, 32),
                  "top-left": (0, 0, 16, 16), "bottom-left": (0, 16, 16, 16),
                  "top-right": (16, 0, 16, 16), "bottom-right": (16, 16, 16, 16)}[half]
    art = triangle(kind, 6 if kind in ("up", "down") else 8)

    def f(i):
        outlined(i, x + (w - len(art[0])) // 2, y + (h - len(art)) // 2, art, c)
    return _sprite(32, 32, f)


def world_mark(kind, hover):
    """World list: 'marked' is the join arrow of a world from another version; warning
    and error sit in the corner, since the game can draw them over an arrow."""
    def f(i):
        if kind == "marked":
            art = triangle("right", 8)
            outlined(i, 12, 8, art, DANGER if hover else (201, 92, 104, 255))
        elif kind == "warning":
            outlined(i, 17, 18, WARN_SIGN, {"#": WARN if hover else (200, 168, 74, 255), "o": INK})
        else:
            outlined(i, 20, 20, SMALL_CROSS, DANGER if hover else (201, 92, 104, 255))
    return _sprite(32, 32, f)


# ---------------------------------------------------------------- popups, friends, social
def popup(w=236, h=34):
    return _sprite(w, h, lambda i: card(i, 0, 0, w, h, r=4))


def popup_dark():
    return _sprite(236, 34, lambda i: card(i, 0, 0, 236, 34, r=4, body=grey(18), hi=grey(30)))


def flat(w, h, c):
    return _sprite(w, h, lambda i: rect(i, 0, 0, w, h, c))


def friends_tab(selected, hover):
    def f(i):
        rrect(i, 0, 0, 200, 20, SWOOP if hover else OUTLINE, 3, bottom=False)
        rrect(i, 1, 1, 198, 19, grey(44) if selected else grey(22), 2, bottom=False)
        if selected:
            rrect(i, 3, 1, 194, 2, SWOOP, 0)
    return _sprite(200, 20, f)


def presence(kind):
    """Who can see that you're online: a full, a half or an empty dot."""
    def f(i):
        rrect(i, 3, 3, 10, 10, WHITE, 3)
        if kind != "all":
            rrect(i, 5, 5, 6, 6, CLEAR, 1)
        if kind == "limited":
            rect(i, 5, 5, 3, 6, WHITE)
    return _sprite(16, 16, f)


def answer(yes, hover):
    """Accept and decline, 18x18."""
    art, c = (SMALL_CHECK, OK) if yes else (SMALL_CROSS, DANGER)

    def f(i):
        old.button(i, 0, 0, 18, 18, "hover" if hover else "normal")
        centred(i, art, 0, 1, 18, 14, {"#": c})
    return _sprite(18, 18, f)


# ---------------------------------------------------------------- game mode switcher
def switcher_panel(img, x, y):
    card(img, x, y, 125, 75, r=4)


def switcher_slot(selected):
    def f(i):
        if selected:
            rrect(i, 0, 0, 26, 26, SWOOP, 3)
            rrect(i, 2, 2, 22, 22, CLEAR, 1)
        else:
            rrect(i, 1, 1, 24, 24, OUTLINE, 2)
            rrect(i, 2, 2, 22, 22, SLOT, 1)
            hline(i, 4, 21, 24, SLOT_LIP)
    return _sprite(26, 26, f)


# ---------------------------------------------------------------- statistics, 18x18
def stat_header(pressed=False):
    def f(i):
        if pressed:
            slot(i, 1, 1)
        else:
            old.button(i, 0, 0, 18, 18, "normal")
    return _sprite(18, 18, f)


def stat_icon(name):
    return _sprite(18, 18, lambda i: centred(i, STAT[name], 0, 1, 19, 14, {"#": WHITE}))


def stat_sort(up):
    """The sort mark, drawn on top of the header: small, in its corner."""
    return _sprite(18, 18, lambda i: outlined(i, 11, 12, triangle("up" if up else "down", 3), SWOOP))


# ---------------------------------------------------------------- books
def book_page():
    """The page of a written book (192x192 at the sheet's corner). The game writes on it in
    black, so it's a warm-white sheet on a dark cover. Text runs from x 36 to 150."""
    img = new(192, 192)
    card(img, 15, 0, 156, 187, r=5, edge_h=4)
    rrect(img, 21, 5, 144, 173, SWOOP_DARK, 2)
    rrect(img, 21, 5, 144, 171, SWOOP, 2)
    hline(img, 24, 161, 5, SWOOP_HI)
    for y in range(8, 173):                     # the fold, a soft shadow by the spine
        px(img, 21, y, (214, 208, 197, 255))
        px(img, 22, y, (228, 223, 213, 255))
    return img


# ---------------------------------------------------------------- bundles
def bundle_bar_border():
    def f(i):
        rrect(i, 0, 0, 12, 12, SLOT_LIP, 1)
        rrect(i, 1, 1, 10, 10, OUTLINE, 0)
        rect(i, 2, 2, 8, 8, CLEAR)
    return _sprite(12, 12, f)


def bundle_bar_fill(full):
    def f(i):
        rect(i, 0, 0, 6, 6, DANGER_DEEP if full else SWOOP_DARK)
        hline(i, 0, 5, 0, (150, 62, 76, 255) if full else SWOOP)
    return _sprite(6, 6, f)


def bundle_slot():
    def f(i):
        rrect(i, 2, 2, 20, 20, SLOT_LIP, 2)
        rrect(i, 3, 3, 18, 18, SLOT, 1)
    return _sprite(24, 24, f)


# ---------------------------------------------------------------- sprites from 1.20.2 on
def _sprites():
    t = {
        "toast/recipe": light_toast,
        "toast/tutorial": light_toast,
        "toast/now_playing": lambda: dark_toast(bar=False),
        "friends/toast_background": lambda: dark_toast(bar=False),
        "hud/effect_background": lambda: hud_effect(False),
        "hud/effect_background_ambient": lambda: hud_effect(True),
        "advancements/box_obtained": lambda: advancement_box("obtained"),
        "advancements/box_unobtained": lambda: advancement_box("unobtained"),
        "advancements/title_box": lambda: advancement_box("title"),
        "popup/background": popup,
        "friends/background": popup,
        "social_interactions/background": popup,
        "friends/background_dark": popup_dark,
        "friends/background_light": lambda: flat(16, 16, grey(44)),
        "friends/list_separator_top": lambda: flat(32, 2, grey(60)),
        "friends/tab": lambda: friends_tab(False, False),
        "friends/tab_highlighted": lambda: friends_tab(False, True),
        "friends/tab_selected": lambda: friends_tab(True, False),
        "friends/tab_focused": lambda: friends_tab(True, True),
        "friends/friends": lambda: icon(HEADS, 16, 16),
        "friends/profile": lambda: icon(HEAD, 16, 16, SWOOP_DARK),
        "friends/profile_highlighted": lambda: icon(HEAD, 16, 16, SWOOP),
        "friends/send_request": lambda: icon(SMALL_PLUS, 15, 15),
        "friends/cancel": lambda: icon(SMALL_CROSS, 16, 16),
        "friends/sort_alphabetical": lambda: icon(SORT_AZ, 16, 16),
        "friends/sort_presence": lambda: icon(SORT_ONLINE, 16, 16),
        "dialog/warning_button": lambda: icon_button(WARN_SIGN, "normal", color=WARN),
        "dialog/warning_button_highlighted": lambda: icon_button(WARN_SIGN, "hover", color=WARN),
        "dialog/warning_button_disabled": lambda: icon_button(WARN_SIGN, "disabled"),
        "gamemode_switcher/slot": lambda: switcher_slot(False),
        "gamemode_switcher/selection": lambda: switcher_slot(True),
        "container/bundle/bundle_progressbar_border": bundle_bar_border,
        "container/bundle/bundle_progressbar_fill": lambda: bundle_bar_fill(False),
        "container/bundle/bundle_progressbar_full": lambda: bundle_bar_fill(True),
        "container/bundle/slot_background": bundle_slot,
        "icon/language": lambda: _sprite(15, 15, lambda i: glyph(i, 2, 1, GLOBE, {"#": WHITE})),
        "icon/accessibility": lambda: _sprite(15, 15, lambda i: glyph(i, 2, 2, PERSON, {"#": WHITE})),
        "icon/draft_report": lambda: icon(PENCIL, 15, 15, WARN),
        "icon/checkmark": lambda: icon(SMALL_CHECK, 9, 8, OK),
        "icon/search": lambda: icon(MAG, 12, 12, SWOOP_DARK),
        "pause_menu/other_players": lambda: icon(PLAYER_LIST, 16, 16),
        "pause_menu/feedback": lambda: icon(BUBBLE, 20, 20),
        "pause_menu/bug": lambda: icon(BUG, 13, 13),
        "statistics/header": lambda: stat_header(False),
        "statistics/sort_up": lambda: stat_sort(True),
        "statistics/sort_down": lambda: stat_sort(False),
    }
    for name in ("movement_keys", "mouse", "right_click", "tree", "recipe_book", "wooden_planks"):
        t[f"toast/{name}"] = lambda n=name: tutorial_icon(n)
    for kind in ("all", "limited", "none"):
        t[f"friends/presence_{kind}"] = lambda k=kind: presence(k)
    for side, places in (("above", ("left", "middle", "right")), ("below", ("left", "middle", "right")),
                         ("left", ("top", "middle", "bottom")), ("right", ("top", "middle", "bottom"))):
        for place, order in zip(places, ("first", "middle", "last")):
            for sel in (False, True):
                t[f"advancements/tab_{side}_{place}{'_selected' if sel else ''}"] = (
                    lambda a=side, s=sel, o=order: advancement_tab(a, s, o))
    for kind in ("task", "goal", "challenge"):
        for got in (True, False):
            t[f"advancements/{kind}_frame_{'' if got else 'un'}obtained"] = (
                lambda k=kind, g=got: advancement_frame(k, g))
    for hov in (False, True):
        end = "_highlighted" if hov else ""
        for name, kind, half in (("join", "right", "right"), ("move_up", "up", "top-left"),
                                 ("move_down", "down", "bottom-left")):
            t[f"server_list/{name}{end}"] = lambda k=kind, a=half, h=hov: list_arrow(k, h, a)
        for name, kind, half in (("select", "right", None), ("unselect", "left", "left"),
                                 ("move_up", "up", "top-right"), ("move_down", "down", "bottom-right")):
            t[f"transferable_list/{name}{end}"] = lambda k=kind, a=half, h=hov: list_arrow(k, h, a)
        t[f"world_list/join{end}"] = lambda h=hov: list_arrow("right", h)
        for name, kind in (("marked_join", "marked"), ("warning", "warning"), ("error", "error")):
            t[f"world_list/{name}{end}"] = lambda k=kind, h=hov: world_mark(k, h)
        for folder in ("friends", "pending_invite"):
            t[f"{folder}/accept{end}"] = lambda h=hov: answer(True, h)
            t[f"{folder}/reject{end}"] = lambda h=hov: answer(False, h)
        state = "hover" if hov else "normal"
        t[f"social_interactions/mute_button{end}"] = lambda s=state: icon_button(SPEAKER, s)
        t[f"social_interactions/unmute_button{end}"] = lambda s=state: icon_button(SPEAKER_OFF, s, color=DANGER)
        t[f"social_interactions/report_button{end}"] = lambda s=state: icon_button(FLAG, s)
    t["social_interactions/report_button_disabled"] = lambda: icon_button(FLAG, "disabled")
    for name, art in (("block_mined", "mined"), ("item_broken", "broken"), ("item_crafted", "crafted"),
                      ("item_used", "used"), ("item_picked_up", "picked_up"), ("item_dropped", "dropped")):
        t[f"statistics/{name}"] = lambda a=art: stat_icon(a)
    return {f"gui/sprites/{k}.png": v for k, v in t.items()}


def hud_effect(ambient):
    """The 24x24 card behind an effect icon in the corner of the screen."""
    return _sprite(24, 24, lambda i: card(i, 0, 0, 24, 24, r=3, edge_h=2,
                                          body=grey(26) if ambient else PANEL,
                                          outline=SWOOP_DARK if ambient else OUTLINE))


def _transposes():
    from PIL import Image
    t = Image.Transpose
    return t.FLIP_TOP_BOTTOM, t.FLIP_LEFT_RIGHT, t.TRANSPOSE


FLIP_V, FLIP_H, TRANSPOSE = _transposes()

SPRITES = _sprites()

_CARD = {"left": 5, "top": 5, "right": 5, "bottom": 6}
_TAB = {"left": 3, "top": 3, "right": 3, "bottom": 1}


def _nine(w, h, border):
    return {"gui": {"scaling": {"type": "nine_slice", "width": w, "height": h, "border": border}}}


META = {f"gui/sprites/{k}.png": v for k, v in {
    "toast/tutorial": _nine(160, 32, _CARD),
    "toast/now_playing": _nine(160, 32, _CARD),
    "friends/toast_background": _nine(160, 32, _CARD),
    "popup/background": _nine(236, 34, _CARD),
    "friends/background": _nine(236, 34, _CARD),
    "social_interactions/background": _nine(236, 34, _CARD),
    "friends/background_dark": _nine(236, 34, _CARD),
    "friends/tab": _nine(200, 20, _TAB),
    "friends/tab_highlighted": _nine(200, 20, _TAB),
    "friends/tab_selected": _nine(200, 20, _TAB),
    "friends/tab_focused": _nine(200, 20, _TAB),
    "advancements/box_obtained": _nine(200, 26, 10),
    "advancements/box_unobtained": _nine(200, 26, 10),
    "advancements/title_box": _nine(200, 26, 10),
    "container/bundle/bundle_progressbar_border": _nine(12, 12, 2),
    "container/bundle/bundle_progressbar_fill": _nine(6, 6, 1),
    "container/bundle/bundle_progressbar_full": _nine(6, 6, 1),
    "container/bundle/slot_background": _nine(24, 24, 4),
}.items()}
