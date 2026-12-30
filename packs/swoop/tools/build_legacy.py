"""The packs for the Legacy Fabric versions: 1.7.10, 1.8.9, and 1.9.4 to 1.12.2.

The 1.8.9 drawings (build_189.py), each with its version's pack_format. Screens whose layout changed after
1.8.9 (the off-hand slot, the brewing stand's fuel, shulker boxes, the 1.12 recipe book)
use the modern pack's drawings, which already have those layouts.
"""

from types import SimpleNamespace

import build_modern as modern
import build_189 as old
import sheets
from draw import card, label_band, new, player_inventory, rect, slot, title_band
from ghosts import ghost
from icons import draw_effects


def widgets_19():
    """1.9+ reads the off-hand slot frames from widgets.png."""
    img = old.widgets()
    img.alpha_composite(modern.hotbar_offhand(False), (24, 22))
    img.alpha_composite(modern.hotbar_offhand(True), (53, 22))
    return img


def inventory_19():
    """The off-hand inventory, with the effect card, the HUD's two effect cards and the
    icons, which 1.13 moved out of this file."""
    img = modern.inventory(legacy=False, crafting_y=8)
    modern.effect_card(img, 0, 166, 120, 32)
    modern.effect_card(img, 141, 166, 24, 24)
    modern.effect_card(img, 165, 166, 24, 24, ambient=True)
    draw_effects(img, 0, 198, since_19=True)
    return img


def _with_recipe_button(img, x, y):
    """1.12's recipe book button, which 1.13 moved to a file of its own."""
    img.alpha_composite(modern.recipe_button(False), (x, y))
    img.alpha_composite(modern.recipe_button(True), (x, y + 19))
    return img


def enchanting_table_17():
    """1.7: one slot in the middle, no lapis and no level icons."""
    img = old.enchanting_table()
    fresh = new(50, 24)
    card(fresh, -20, -20, 200, 200)             # plain panel over the two slots
    img.paste(fresh.crop((0, 0, 46, 24)), (10, 44))
    slot(img, 25, 47)
    rect(img, 0, 223, 48, 32, (0, 0, 0, 0))
    return img


_MENUS = {
    **sheets.LISTS,
    "gui/achievement/achievement_background.png": sheets.achievements,
    **{f"items/empty_armor_slot_{n}.png": (lambda n=n: ghost(n))
       for n in ("helmet", "chestplate", "leggings", "boots")},
}


def _pack(fmt, label, changes, leave_out=()):
    textures = {k: v for k, v in {**old.TEXTURES, **_MENUS, **changes}.items() if k not in leave_out}
    return SimpleNamespace(
        TEXTURES=textures,
        MCMETA={"pack": {"pack_format": fmt, "description": "§fSwoop UI§r · " + label}},
        pack_png=old.pack_png,
    )


_FROM_19 = {
    "items/empty_armor_slot_shield.png": lambda: ghost("shield"),
    "gui/widgets.png": widgets_19,
    "gui/world_selection.png": sheets.world_selection,
    "gui/container/inventory.png": inventory_19,
    "gui/container/creative_inventory/tab_inventory.png": modern.tab_inventory,
    "gui/container/brewing_stand.png": modern.brewing_stand,
}
_FROM_111 = {
    "gui/container/horse.png": modern.horse,                # llamas
    "gui/container/shulker_box.png": modern.shulker_box,
}
_FROM_112 = {
    **sheets.SINCE_112,
    "gui/container/inventory.png": lambda: _with_recipe_button(inventory_19(), 178, 0),
    "gui/container/crafting_table.png": lambda: _with_recipe_button(old.crafting_table(), 0, 168),
}

PACKS = {
    "1.8.9": _pack(1, "1.8.9", {}),
    "1.7.10": _pack(1, "1.7.10", {"gui/container/enchanting_table.png": enchanting_table_17},
                    leave_out=("gui/server_selection.png",)),
    "1.9.4": _pack(2, "1.9.4 to 1.10.2", _FROM_19),
    # 1.11.2 still has achievements and 1.12 has advancements, so this pack has both.
    "1.12.2": _pack(3, "1.11.2 to 1.12.2", {**_FROM_19, **_FROM_111, **_FROM_112}),
}
