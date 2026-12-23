# Swoop UI resource pack

Restyles Minecraft's menus and containers to match Swoop: near-black cards with a
solid bottom edge, bevelled slots, chunky buttons, and warm white (`#F3EFE7`) as
the one bright colour. Like the rest of Swoop it's monotone, with no brand colour.
It's an ordinary resource pack, so it works with or without the Swoop mod, and
players who prefer another pack just don't enable it.

| | |
|---|---|
| ![inventory](docs/autoshot-inventory.png) | ![chest](docs/autoshot-chest.png) |
| ![creative](docs/autoshot-creative.png) | ![options](docs/autoshot-options.png) |

The in-game screenshots in `docs/` were taken before the move to warm white, so
they still show the old gold accent. The layout is unchanged; only the accent colour
and the `pack.png` mark differ. `dist/preview-<version>.png` shows the current textures.

## Build

```sh
python3 packs/swoop/tools/build.py            # every pack; needs Pillow
python3 packs/swoop/tools/build.py modern     # or just some: 1.8.9 / modern / 1.7.10 / 1.9.4 / 1.12.2
```

Writes, per pack (`1.8.9`, `modern`, and `1.7.10`, `1.9.4`, `1.12.2`, which are the
1.8.9 drawings for the other Legacy Fabric versions, `tools/build_legacy.py`):

- `packs/swoop/<version>/`: the unpacked pack
- `packs/swoop/dist/Swoop-<version>.zip`: the pack to install
- `packs/swoop/dist/preview-<version>.png`: every texture on one sheet, for review

## Original art only

Every pixel is drawn by `tools/`: shapes, bevels and small pixel glyphs written in
code (`draw.py`, `icons.py`). Nothing is read, copied or traced from Minecraft's
textures. What the pack does take from the game is *layout*: each texture has
vanilla's size and puts slots, arrows and sprites at the coordinates the game's GUI
code draws them from. The mark on `pack.png` (the
bird) is read from `assets/brand/swoop/swoop-pixel.svg`, drawn in warm white on a dark card.

## Design rules

- **Cards** (`draw.card`): 1px outline, `#202020` body, 1px top highlight, a 3px
  `#0E0E0E` bottom edge, pixel-stepped round corners.
- **Slots** (`draw.slot`): bevelled wells, dark top/left and light bottom/right, so
  slots placed edge to edge still read as separate cells. Output slots get a
  warm-white ring (`big_slot`, `accent=True`).
- **Labels**: in 1.8.9 the game draws container titles and "Inventory" in a fixed
  `#404040`, which a pack can't change. Every such label sits on a warm-white band,
  and `build.py` checks that pairing is at least 4.5:1 (it's 9.0:1). Labels the game
  draws light (the beacon's) sit on dark wells instead.
- **Buttons**: dark with a solid bottom edge; hover adds a warm-white outline (the
  game's hover text is pale yellow, so the button itself stays dark); disabled is flat.
  Arrows drawn without a button behind them (page arrows) go from muted `#A8A196` to
  warm white on hover, since the accent and the text are the same colour. The
  middle is flat so the game can slice buttons to any width.
- **Warm white is the accent** (`draw.SWOOP`, the tokens' dark `accent`), with warm
  greys for its shades (`SWOOP_DARK` `#A8A196`, `SWOOP_DEEP` `#5C564E`) and ink
  `#14120F` for glyphs drawn on it. It marks label bands, the selected hotbar slot,
  output slots, progress fills, the selected creative tab and the scroll knob. Nothing
  else. Status colours (the red cross, the green tick, effect icons) keep their colour.

## 1.8.9 (pack_format 1): what's covered

`gui/widgets.png` (hotbar, selection, buttons, language and lock buttons),
`gui/options_background.png`, and `gui/container/`: inventory (with status effect
card and original effect icons), crafting table, furnace, chest (`generic_54`),
dispenser, hopper, brewing stand, enchanting table, anvil, beacon, horse, villager,
and the creative tabs and panels.

Left as vanilla on purpose: `gui/icons.png` (hearts, hunger, armour, crosshair:
gameplay-critical and recognisable), `gui/book.png`, the achievement toast, stats
icons, the world-type preset images, and `gui/title/*` (the Swoop mod draws its own
title screen). Unused Realms sprites in `widgets.png` are left transparent.

### How it was verified

A throwaway test mod (not shipped, not in `mods/`) opened every screen in a running
1.8.9 client connected to a local offline Paper 1.8.8 server, filled a few slots and
progress bars, and saved a screenshot of each from inside the game. The
screenshots in `docs/` come from that run.

## Modern versions (1.20.1 to 26.4)

`dist/Swoop-modern.zip` is one pack for every version from 1.20.1 to 26.4.

| 26.4 | 26.4 |
|---|---|
| ![inventory](docs/modern-26.4-inventory.png) | ![chest](docs/modern-26.4-chest.png) |
| ![creative](docs/modern-26.4-creative.png) | ![options](docs/modern-26.4-options.png) |
| **1.20.1** | **1.20.1** |
| ![crafting](docs/modern-1.20.1-crafting.png) | ![stonecutter](docs/modern-1.20.1-stonecutter.png) |

### How one zip covers both layouts

- **Sprites** (`textures/gui/sprites/**`, read from 1.20.2): buttons, text fields,
  sliders, checkboxes, tabs, lock and page buttons, scrollers; the hotbar, selection,
  off-hand cells and attack indicator; slot, hover highlight, effect cards; furnace,
  brewing, enchanting, anvil, beacon, horse, crafter, stonecutter, loom and villager
  sprites; the 28 creative tab sprites; the recipe book's buttons, tabs, filters and
  result slots; advancement and system toasts; the tooltip; slot hints (helmet,
  potion, ingot and so on, redrawn light so they show on dark slots). 1.20.1 never
  reads this folder.
- **Container backgrounds** (`gui/container/*.png`): the panel sits at the same
  coordinates from 1.20.1 to 26.4. 1.20.1 also reads a few sprites from the spare
  area of the same sheet (furnace flame and arrow, brewing arrow and bubbles,
  enchanting buttons, anvil field, beacon buttons, stonecutter buttons, horse slots),
  which newer versions ignore, so each sheet carries both.
- **1.20.1-only sheets**: `widgets.png`, `slider.png`, `checkbox.png`,
  `recipe_button.png`, `accessibility.png`, `options_background.png`, creative
  `tabs.png`, `villager2.png` (the merchant panel plus its trade arrows, XP bars,
  scroller and out-of-stock cross), and the armour and tool slot hints in
  `textures/item/`. `inventory.png` also carries the HUD's two 24x24 effect cards
  at (141,166) and (165,166), which 1.20.1 and older draw behind effect icons.
- **Overlay `swoop_modern`** (pack formats 18 to 104): the loom, cartography table
  and recipe book panels, and the 1.20.2+ merchant sheet (`villager.png`). The
  first three hold sprites at spots this pack doesn't map in 1.20.1, so 1.20.1
  keeps vanilla for those. `villager.png` is in the overlay because 1.13 reads that
  path with its old 256x256 layout: the base folder holds a 1.13 sheet instead.
- **Overlay `swoop_1_21_4`** (pack formats 46 to 104): the system toast with its nine-slice
  settings. 1.20.2 to 1.21.3 cut that toast into pieces themselves, and with the settings
  they would draw the whole toast into every piece.
- **Pre-1.20.1 extras** (ignored by 1.20.1+): `villager.png` in the old layout
  (1.13) and `legacy_smithing.png` (1.19.4's two-input smithing table). See
  [Older versions](#older-versions-113-to-1194).
- **Menus** (1.20.5+): `menu_background`, list backgrounds and the header and footer
  separators, in near-black with a warm-white line.

`pack.mcmeta` declares `pack_format` 15 (1.20.1), `supported_formats` and
`min_format`/`max_format` 15 to 104, and the overlays for 18 to 104 and 46 to 104, so 1.20.1,
1.20.2 to 1.21.8 and 1.21.9+ each read the fields they understand. The nine-slice
borders in the `.png.mcmeta` files cover each sprite's rounded corners and solid
bottom edge, so buttons stretch to any width without distorting.

### How it was verified

A throwaway Fabric test mod (kept outside the repo) loaded a flat test world in a
real 26.4 client and a real 1.20.1 client with the pack enabled, opened each screen
from inside the game and saved a screenshot: HUD, survival inventory, creative,
options, large and small chest, crafting table, furnace, brewing stand, enchanting
table, anvil, stonecutter, loom, smithing table, grindstone, hopper and (26.4)
cartography table. Both clients listed the pack as compatible (no "made for an older
version" note). Screenshots above are from that run. The 1.20.1 villager, beacon,
HUD effect cards and accessibility button were checked later in the older-versions
run below.

| 1.20.1 | 1.20.1 |
|---|---|
| ![villager](docs/modern-1.20.1-villager.png) | ![effects](docs/modern-1.20.1-effects.png) |

### Not covered yet

- 1.20.1: loom, cartography table, recipe book panel and the toasts sheet stay
  vanilla.
- Both: tutorial, recipe and music toasts (their dark text needs a light card),
  map images in the cartography table, effect icons, hearts and hunger.
- 1.13 to 1.19.4: see [Older versions](#older-versions-113-to-1194).
- 26.4's villager and beacon screens weren't opened in a test run.

## Older versions (1.13 to 1.19.4)

The modern zip isn't made for these, but they load it: 1.13.2, 1.16.5 and 1.19.4
list it as made for a newer version and keep it enabled once you confirm. They only
read `pack_format` and the base folder (no overlays, no `supported_formats`), and
they never look at `gui/sprites/`, so what they get is the 1.20.1 layer: the sheets
under `gui/` and `gui/container/`. Most of those have the same layout from 1.13 to
1.20.1, so most screens come out right.

The Swoop mod for 1.13.2 to 1.19.4 (mods/modern) installs the zip with `pack_format` set to
the running version's, so the game takes it without the "made for a newer version" note,
and leaves out the sheets marked ❌ below for that version (smithing before 1.19.4,
creative tabs before 1.19.3, and on 1.13.2 `gui/container/inventory.png`, so 1.13's effect
icons come back): those screens show vanilla's.

| Screen | 1.13.2 | 1.16.5 | 1.19.4 |
|---|---|---|---|
| Title screen buttons, hotbar | ✅ | ✅ | ✅ |
| Accessibility button (title) | (none) | ✅ | ✅ |
| Small and large chest, shulker box, hopper, dispenser | ✅ | ✅ | ✅ |
| Crafting table, furnace (and blast furnace, smoker) | ✅ | ✅ | ✅ |
| Enchanting table, brewing stand, beacon panel | ✅ | ✅ | ✅ |
| Anvil | ⚠️ empty "Inventory" band (1.13 draws no label there) | ✅ | ✅ |
| Villager | ✅ (old one-trade layout) | ✅ | ✅ |
| Stonecutter, grindstone | (none) | ✅ | ✅ |
| Smithing table | (none) | ❌ 1.20 layout on a two-slot screen | ✅ (`legacy_smithing.png`) |
| Loom, cartography table | (none) | vanilla | vanilla |
| HUD effect cards | ⚠️ cards show, icons don't | ✅ | ✅ |
| Effect icons (HUD), beacon power icons | ❌ blank (beacon's not seen: the test beacon had no levels) | ✅ | ✅ |
| Creative tabs (not seen in game) | ❌ misaligned | ❌ misaligned | ✅ same sheet as 1.20.1 |
| Recipe and advancement toasts | vanilla | vanilla | vanilla |

Why the ❌ rows can't be fixed in one zip:

- **Effect icons (1.13)**: 1.13 reads effect icons (HUD, inventory, beacon buttons)
  from an 18px grid at (0,198) of `gui/container/inventory.png`. 1.20.1 puts its
  narrow effect card in the same spot, and both read the base folder.
- **Smithing table (1.16 to 1.19.3)**: these read the two-input layout from
  `smithing.png`, the path 1.20.1 reads its three-input layout from. 1.19.4 reads
  `legacy_smithing.png`, so it's covered.
- **Creative tabs (1.13 to 1.19.2)**: `creative_inventory/tabs.png` holds six 28px
  tabs per row before 1.19.3 and seven 26px tabs after, in the same rows. Expected
  from the sheet layout; the creative inventory can't be opened from a server, so
  it wasn't seen in game.

Not checked: survival inventory, creative inventory and options screen (a server
can't open them, and an unfocused window never gets the focus-lost event that opens
the pause menu). The survival inventory's background is the same file as 1.20.1's.

| 1.13.2 | 1.13.2 | 1.13.2 |
|---|---|---|
| ![title](docs/legacy-1.13.2-title.png) | ![villager](docs/legacy-1.13.2-villager.png) | ![effects: cards, no icons](docs/legacy-1.13.2-effects.png) |
| ![chest](docs/legacy-1.13.2-chest54.png) | ![enchanting](docs/legacy-1.13.2-enchanting.png) | ![anvil: empty label band](docs/legacy-1.13.2-anvil.png) |
| **1.16.5** | **1.16.5** | **1.16.5** |
| ![title](docs/legacy-1.16.5-title.png) | ![villager](docs/legacy-1.16.5-villager.png) | ![smithing: wrong layout](docs/legacy-1.16.5-smithing.png) |
| ![chest](docs/legacy-1.16.5-chest27.png) | ![furnace](docs/legacy-1.16.5-furnace.png) | ![loom: vanilla](docs/legacy-1.16.5-loom.png) |
| **1.19.4** | **1.19.4** | **1.19.4** |
| ![title](docs/legacy-1.19.4-title.png) | ![smithing](docs/legacy-1.19.4-smithing.png) | ![villager](docs/legacy-1.19.4-villager.png) |
| ![crafting](docs/legacy-1.19.4-crafting.png) | ![brewing](docs/legacy-1.19.4-brewing.png) | ![stonecutter](docs/legacy-1.19.4-stonecutter.png) |

### How it was checked

Vanilla 1.13.2, 1.16.5 and 1.19.4 clients (and 1.20.1, for the sheets that changed)
joined a local offline Paper server for the same version with a flat world. A
throwaway Bukkit plugin (outside the repo) opened one screen after another with a
few items in the slots, and each client window was captured by window id. The
windows stayed in the background throughout. 1.16.5 greys out Multiplayer, and
ignores `--server`, when it can't check the account's privileges; pointing the
authlib hosts (`-Dminecraft.api.*.host`) at an unreachable address makes it fall
back to offline mode, where joining works.
