# Swoop UI resource pack

Restyles Minecraft's menus and containers to match Swoop: near-black cards with a
solid bottom edge, bevelled slots, chunky buttons, and warm white (`#F3EFE7`) as
the one bright colour. Like the rest of Swoop it's monotone, with no brand colour.
It's an ordinary resource pack, so it works with or without the Swoop mod, and
players who prefer another pack just don't enable it.

| 26.4 | 26.4 |
|---|---|
| ![inventory](docs/26.4-inventory.png) | ![creative](docs/26.4-creative.png) |
| ![recipe book](docs/26.4-recipebook.png) | ![villager](docs/26.4-villager.png) |
| ![brewing stand](docs/26.4-brewing.png) | ![pause menu](docs/26.4-pause.png) |
| ![server list](docs/26.4-servers.png) | ![toasts](docs/26.4-toasts.png) |
| **1.20.1** | **1.20.1** |
| ![inventory](docs/1.20.1-inventory.png) | ![loom](docs/1.20.1-loom.png) |
| **1.8.9** | **1.8.9** |
| ![inventory](docs/1.8.9-inventory.png) | ![enchanting table](docs/1.8.9-enchanting.png) |

More are in `docs/`, all taken in the game at GUI scale 2.
`dist/preview-<version>.png` shows every texture of a pack on one sheet.

## Build

```sh
python3 packs/swoop/tools/build.py            # every pack; needs Pillow
python3 packs/swoop/tools/build.py modern     # or just some: 1.8.9 / modern / 1.7.10 / 1.9.4 / 1.12.2
```

Writes, per pack:

- `packs/swoop/<version>/`: the unpacked pack
- `packs/swoop/dist/Swoop-<version>.zip`: the pack to install
- `packs/swoop/dist/preview-<version>.png`: every texture on one sheet, for review

All of it is committed, and `scripts/check-packs.py` checks that it matches a rebuild. The
mod jars carry copies of the zips: run `scripts/sync-mods.sh` to refresh those.

| File in `tools/` | What it draws |
|---|---|
| `draw.py` | Colours, cards, slots, bands, arrows |
| `build_189.py` | The 1.8.9 sheets |
| `build_legacy.py` | What differs in 1.7.10, 1.9.4 and 1.12.2 |
| `build_modern.py` | Widgets, HUD and containers for 1.20.1 to 26.4 |
| `menus.py` | Toasts, advancements, lists, friends, statistics, books |
| `sheets.py` | The same drawings on the sheets that older versions cut up |
| `icons.py`, `glyphs.py`, `ghosts.py` | Effect icons, small symbols, slot hints |
| `checks.py` | The text and colour checks below |

## Original art only

Every pixel is drawn by `tools/`: shapes, bevels and small pixel glyphs written in
code. Nothing is read, copied or traced from Minecraft's textures or from another pack.
What the pack does take from the game is *layout*: each texture has vanilla's size and
puts slots, arrows and sprites at the coordinates the game's GUI code draws them from.
The mark on `pack.png` (the bird) is read from `assets/brand/swoop/swoop-pixel.svg`,
drawn in warm white on a dark card.

## Design rules

- **Colours** are the launcher's dark tokens (`web/packages/tokens/tokens.json`): cards
  `#23211E`, slots `#181715`, edges `#0D0C0B`, warm white `#F3EFE7`, and the launcher's
  green, yellow and red for status. In-between shades are warm greys from one ramp
  (`draw.grey`).
- **Cards** (`draw.card`): 1px outline, 1px top highlight, a 3px solid bottom edge,
  pixel-stepped round corners.
- **Slots** (`draw.slot`): bevelled wells, dark top/left and light bottom/right, so
  slots placed edge to edge still read as separate cells. Output slots get a
  warm-white ring.
- **Labels**: the game draws container titles and "Inventory" in a fixed `#404040`, which
  a pack can't change. Every such label sits on a warm-white band. Title bands run the
  width of the card, "Inventory" bands stop after the word, and both keep clear of the
  card's edge and the slots. Labels the game draws light (the beacon's) sit on dark wells.
- **Buttons**: dark with a solid bottom edge; hover adds a warm-white outline; disabled is
  flat. The middle is flat so the game can slice buttons to any width.
- **Toasts**: the game writes on recipe and tutorial toasts in dark purple and black, so
  those are light cards. The others are dark.
- **Warm white is the accent.** It marks label bands, the selected hotbar slot, output
  slots, progress, the selected tab and scroll knobs.

`build.py` stops if a line of text would have less than 4.5:1 contrast with what's drawn
under it (the lowest is 6.1:1), or if a colour no longer matches the launcher's tokens.
The lines and their colours are listed in `tools/checks.py`; add new screens there.

## What's covered

| | 1.7.10 | 1.8.9 | 1.9.4, 1.12.2 | 1.20.1 | 26.4 |
|---|---|---|---|---|---|
| Hotbar, buttons, options background | ✅ | ✅ | ✅ | ✅ | ✅ |
| Containers, inventory, creative | ✅ | ✅ | ✅ | ✅ | ✅ |
| Armour slot hints | ✅ | ✅ | ✅ | ✅ | ✅ |
| Effect icons | ✅ | ✅ | ✅ | vanilla | vanilla |
| Achievements or advancements | ✅ | ✅ | ✅ | ✅ | ✅ |
| Statistics, books, resource pack list | ✅ | ✅ | ✅ | ✅ | ✅ |
| Server list | vanilla | ✅ | ✅ | ✅ | ✅ |
| Recipe book, toasts | (none) | (none) | ✅ 1.12.2 | ✅ | ✅ |
| Loom, cartography table | (none) | (none) | (none) | ✅ | ✅ |
| Friends, crafter, nautilus, bundles | (none) | (none) | (none) | (none) | ✅ |

`Swoop-1.9.4.zip` is also for 1.10.2, and `Swoop-1.12.2.zip` for 1.11.2.

### Left vanilla on purpose

- Hearts, hunger, armour, the crosshair, and the XP, jump and boss bars: players read
  these at a glance.
- Signal bars, Realms and spectator icons, the locator bar, signs and the demo screen.
- The block patterns behind advancements, and the picture on the empty friends list.
- Effect icons from 1.13 on.

### What a pack can't change

- Up to 1.20.1 the game draws tooltips and the slot highlight itself, so they keep
  vanilla's purple border and flat white.
- In 1.7.10 to 1.12.2 a slider's knob is cut out of the button texture, so it's as dark
  as a button.

## Modern versions (1.20.1 to 26.4)

`dist/Swoop-modern.zip` is one pack for every version from 1.20.1 to 26.4.

- **Sprites** (`textures/gui/sprites/`) are what 1.20.2 and newer read, one file each. The
  `.png.mcmeta` files next to them set nine-slice borders that cover the rounded corners
  and the solid bottom edge, so buttons stretch without distorting. 1.20.1 never reads
  this folder.
- **Container backgrounds** (`gui/container/*.png`): the panel sits at the same
  coordinates from 1.20.1 to 26.4. 1.20.1 also cuts its sprites (flames, arrows, buttons,
  scroll knobs) out of the spare area of the same sheet, which newer versions ignore, so
  each sheet carries both.
- **Sheets only 1.20.1 and older read**: `widgets.png`, `slider.png`, `checkbox.png`,
  `toasts.png`, `recipe_button.png`, creative `tabs.png`, `villager2.png`, the advancement,
  server, world and resource pack lists, and the slot hints in `textures/item/`.
- **Overlay `swoop_modern`** (pack formats 18 to 104) holds only the 1.20.2+ merchant sheet
  (`villager.png`), because 1.13 reads that path with its old layout.
- **Overlay `swoop_1_21_4`** (pack formats 46 to 104) holds the system toast's nine-slice
  settings. 1.20.2 to 1.21.3 cut that toast into pieces themselves, and with the settings
  they would draw the whole toast into every piece.
- **Pre-1.20.1 extras**: `villager.png` in the 1.13 layout and `legacy_smithing.png`
  (1.19.4's two-input smithing table).

`pack.mcmeta` declares `pack_format` 15 (1.20.1), `supported_formats` and
`min_format`/`max_format` 15 to 104, and the two overlays, so 1.20.1, 1.20.2 to 1.21.8 and
1.21.9+ each read the fields they understand.

## Older versions (1.13 to 1.19.4)

The modern zip isn't made for these, but they load it and read the base folder, which is
the 1.20.1 layer. Most of those sheets have the same layout from 1.13 to 1.20.1.

The Swoop mod for these versions installs the zip with `pack_format` set to the running
version's, so the game doesn't warn about it, and leaves out the sheets marked ❌ below, so
those screens show vanilla's.

| Screen | 1.13.2 | 1.16.5 | 1.19.4 |
|---|---|---|---|
| Buttons, hotbar, chests, crafting, furnaces, enchanting, brewing, beacon panel | ✅ | ✅ | ✅ |
| Anvil | ⚠️ empty "Inventory" band (1.13 draws no label there) | ✅ | ✅ |
| Villager | ✅ (old one-trade layout) | ✅ | ✅ |
| Stonecutter, grindstone | (none) | ✅ | ✅ |
| Loom, cartography table | (none) | ✅ | not checked |
| Recipe book, toasts, advancements | not checked | ✅ | not checked |
| Smithing table | (none) | ❌ 1.20 layout on a two-slot screen | ✅ |
| Effect icons, beacon power icons | ❌ blank | ✅ | ✅ |
| Creative tabs | ❌ misaligned | ❌ misaligned | ✅ same sheet as 1.20.1 |

One zip can't fix the ❌ rows, because the same file has another layout in 1.20.1:

- **Effect icons (1.13)** come from a grid in `inventory.png` where 1.20.1 has its narrow
  effect card.
- **Smithing table (1.16 to 1.19.3)** reads two inputs from `smithing.png`, 1.20.1 three.
- **Creative tabs (1.13 to 1.19.2)** are six 28px tabs a row, later seven 26px ones.

| 1.16.5 | 1.16.5 |
|---|---|
| ![loom](docs/1.16.5-loom.png) | ![cartography table](docs/1.16.5-cartography.png) |

## How it was checked

Throwaway test mods (kept outside the repo) opened the screens in real clients with the
pack turned on, filled some slots and progress bars, and saved screenshots from inside the
game. The windows stayed in the background.

- **26.4.1**: every container, creative, recipe book, advancements, statistics, options,
  packs, friends, a book, the game mode switcher, create world, pause, title, server and
  world lists, toasts, popups.
- **1.20.1**: the same where it exists, except the game mode switcher, video settings, and
  the server and world lists.
- **1.16.5**: containers, recipe book, toasts, advancements and menus.
- **1.8.9**: all containers and main menus. **1.12.2, 1.9.4**: the screens that differ from
  1.8.9. **1.7.10**: title, inventory, enchanting, achievements, options and packs.
- GUI scale 2 everywhere, and scale 3 in 26.4.1 and 1.8.9.
- The Swoop mod for 26.4.1 installed the pack from its jar and turned it on (title and
  world creation screens).

1.13.2 and 1.19.4 were last opened with an earlier version of the pack; the layouts in the
table are from that run. Not opened: 1.20.2 to 26.3, 1.10.2 and 1.11.2, the music toast,
bundles with items in them, player report buttons, the cartography table with a real map,
and the warning marks in the world list.
