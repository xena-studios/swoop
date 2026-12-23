"""Swoop UI for the other Legacy Fabric versions (1.7.10, 1.9.4 to 1.12.2).

The same drawings as the 1.8.9 pack (build_189), with that version's pack_format, and only
the textures whose layout that version still reads at 1.8.9's coordinates. Textures that
moved (the 1.9+ inventory with its off-hand slot, the 1.9 brewing stand, the 1.11 horse
screen) keep the game's own, rather than drawing parts in the wrong places.
"""

from types import SimpleNamespace

import build_189 as old
from build_modern import hotbar_offhand

# 1.9+ reads the off-hand slot frames from widgets.png.
def widgets_19():
    img = old.widgets()
    img.alpha_composite(hotbar_offhand(False), (24, 22))
    img.alpha_composite(hotbar_offhand(True), (53, 22))
    return img


def _pack(fmt, label, leave_out, widgets=old.widgets):
    textures = {k: v for k, v in old.TEXTURES.items() if k not in leave_out}
    textures["gui/widgets.png"] = widgets
    return SimpleNamespace(
        TEXTURES=textures,
        MCMETA={"pack": {"pack_format": fmt, "description": "§fSwoop UI§r · " + label}},
        pack_png=old.pack_png,
    )


# Changed after 1.8.9 (left to the game).
_AFTER_19 = {
    "gui/container/inventory.png",  # off-hand slot (1.9), recipe book (1.12)
    "gui/container/creative_inventory/tab_inventory.png",  # off-hand slot (1.9)
    "gui/container/brewing_stand.png",  # blaze powder fuel (1.9)
    "gui/container/horse.png",  # llama inventory (1.11)
}

PACKS = {
    # 1.7.10: no lapis slot in the enchanting table yet.
    "1.7.10": _pack(1, "1.7.10", {"gui/container/enchanting_table.png"}),
    "1.9.4": _pack(2, "1.9.4 to 1.10.2", _AFTER_19, widgets_19),
    "1.12.2": _pack(3, "1.11.2 to 1.12.2", _AFTER_19, widgets_19),
}
