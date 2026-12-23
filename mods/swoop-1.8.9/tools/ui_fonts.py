#!/usr/bin/env python3
"""Make the fonts Swoop's in-game screens use, from the same packages the launcher uses.

    pnpm --dir web install
    python3 -m pip install fonttools brotli
    python3 mods/swoop-1.8.9/tools/ui_fonts.py [path/to/web/node_modules]

Java can't pick a weight out of a variable font, so this pins each one at the weight the
launcher sets (web/packages/tokens) and writes plain TrueType files, Latin only, to
mods/swoop-1.8.9/tools/fonts/. They aren't shipped: font_atlases.py bakes the glyph atlases
both mods draw from. The licences go into each mod's assets/swoop/fonts/.

    dmsans-medium.ttf, dmsans-semibold.ttf   body text, buttons
    epilogue-extrabold.ttf                    headings, the "swoop" wordmark
    pixelifysans-medium.ttf                   small labels and kickers

All three families are under the SIL Open Font License; their licence texts are copied next
to the fonts (OFL-*.txt).
"""
import glob
import os
import shutil
import sys

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
TTF_OUT = os.path.join(HERE, "fonts")
OUTS = [
    os.path.join(ROOT, "mods", "swoop-1.8.9", "src", "main", "resources", "assets", "swoop", "fonts"),
    os.path.join(ROOT, "mods", "modern", "src", "main", "resources", "assets", "swoop", "fonts"),
]

# (output, package, woff2 file, axis values, licence name)
FONTS = [
    ("dmsans-medium.ttf", "dm-sans", "dm-sans-latin-wght-normal.woff2", {"wght": 500}, "DMSans"),
    ("dmsans-semibold.ttf", "dm-sans", "dm-sans-latin-wght-normal.woff2", {"wght": 600}, "DMSans"),
    ("epilogue-extrabold.ttf", "epilogue", "epilogue-latin-wght-normal.woff2", {"wght": 800}, "Epilogue"),
    ("pixelifysans-medium.ttf", "pixelify-sans", "pixelify-sans-latin-wght-normal.woff2", {"wght": 500}, "PixelifySans"),
]


def package(modules, name):
    hits = glob.glob(os.path.join(modules, ".pnpm", "@fontsource-variable+%s@*" % name, "node_modules", "@fontsource-variable", name))
    hits += glob.glob(os.path.join(modules, "@fontsource-variable", name))
    if not hits:
        sys.exit("ui_fonts: @fontsource-variable/%s isn't installed under %s (run pnpm install in web/)" % (name, modules))
    return sorted(hits)[-1]


def main():
    modules = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "web", "node_modules")
    for out in OUTS + [TTF_OUT]:
        os.makedirs(out, exist_ok=True)
    for name, pkg, woff2, axes, lic in FONTS:
        src = package(modules, pkg)
        font = TTFont(os.path.join(src, "files", woff2))
        font = instancer.instantiateVariableFont(font, axes)
        font.flavor = None
        font.save(os.path.join(TTF_OUT, name))
        for out in OUTS:
            shutil.copyfile(os.path.join(src, "LICENSE"), os.path.join(out, "OFL-%s.txt" % lic))
        print(name)


if __name__ == "__main__":
    main()
