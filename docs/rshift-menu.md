# The Right Shift menu

What Right Shift opens in game, and the profiles behind it. Built first in the 1.8.9 mod
(`mods/swoop-1.8.9`); the modern mod (`mods/modern`) follows this spec. The layout is our own;
the shape is the one players know from Lunar Client and OneConfig: edit mode over the live game,
then a panel of mod cards with search, categories and favourites.

## 1. Right Shift

| State | Right Shift does |
|---|---|
| In a world, no screen open, full Swoop | **Edit mode**: the HUD editor over the live game |
| In a world, Swoop Core only (no HUD) | The **panel**, straight away |
| No world (title screen), or a pause-type screen | The panel, over that screen |
| Edit mode open | Leaves edit mode |
| Panel open | Closes (back to edit mode when opened from it) |

Escape steps back first (module page → grid, then clears the search), then closes. The binding is "Open Swoop settings" in
Controls (default Right Shift); every path goes through `SwoopCore.openMenu`.

### Edit mode

- The world stays live behind it, blurred (Swoop and Pixel styles, Interface → "Blur the world
  behind menus", on by default) and lightly dimmed (0.22 alpha with blur, 0.33 without). Minecraft
  style: no blur, no dim.
- HUD elements drag, scroll to resize, right-click for their settings (the existing HUD editor).
- Bottom bar, sliding up on open: **Mods · <profile> · Settings ‖ Style · Reset ‖ Done**.
  - It never hides a HUD element: with elements under it, it moves to the top edge if that's
    clear, else just above them (lower half); with no clear place it stays and draws those
    elements over itself (they take the click there). It settles when a drag ends.
  - Mods → panel, Mods section. Settings → panel, Settings section.
  - The middle button is the **quick profile switcher**: it shows the active profile's name
    ("Profiles" when none) and opens a popup above the bar (below it at the top) listing every profile (active one
    marked), "No profile", and "Manage profiles..." (panel, Profiles section).

### The panel

Laid out like the launcher: a dark rail of sections with an icon over each name, then the page
with its title, search and buttons in one row, and cards below.

```
┌────────┬─────────────────────────────────────────────────┐
│   ◆    │ Mods   (⌕ Search mods and settings) [Edit HUD] [Done]
│ ┌────┐ │ [All] [PvP] [Visual] [Performance] [QoL]        │
│ │ ▦  │ │ ┌─────────────────────┐ ┌─────────────────────┐ │
│ │Mods│ │ │ ▣ Zoom        ★  🔒 │ │ ▣ Entity culling [●]│ │
│ └────┘ │ │ Disabled by server  │ │ Skips drawing mobs, │ │
│  HUD   │ │ (...)               │ │ chests...           │ │
│Profiles│ └─────────────────────┘ └─────────────────────┘ │
│Friends │ ┌─────────────────────┐ ┌─────────────────────┐ │
│Settings│ │ ...                 │ │ ...                 │ │
└────────┴─────────────────────────────────────────────────┘
```

- **Size**: up to 520 × 320 GUI pixels, never closer than 8 to the window's edge.
- **Rail** (`UiStyle.rail`, 56 wide): Mods, HUD, Profiles, Friends, Settings, the active one on
  the accent. Friends shows how many are online (with the launcher). Sections with nothing in
  them are hidden (Core alone shows Profiles, Friends and Settings). In a window too low for
  names the rail keeps only the icons. The Menus setting "Settings tabs" moves the sections to a
  row along the top.
- **Header**: the page's title, search, "Edit HUD" (full Swoop only) and Done. A narrow window
  drops the title so search keeps its room.
- **Mods**: every switchable module that isn't a HUD element; **category chips** (All, PvP,
  Visual, Performance, Quality of life) filter it, on a second row when they don't fit one.
  **HUD**: the HUD elements. **Settings**: a **Style** row of three cards (below), the
  title-screen and pause-menu layouts (presets Classic, Centred, Sidebar, Dock, Compact, each
  with a live thumbnail and "Edit layout"), then the always-on modules (groups of settings such
  as Interface, HUD style, Menus).
- **Cards** (2 columns, 3 when the list is ≥420 px wide, 1 below 250): the 16×16 icon in a tile that lights up
  while the module is on, the name, the switch, and the description under them (wrapped, up to
  three lines; the grid is as tall as its longest needs). Module rows (Settings, search results,
  the list view) wrap their description to two lines; a module's own page shows all of it. A
  module's settings open inside its own card.
  - **Favourites**: the star pins a module to the front of every list it's in. It shows on
    favourites and on the card under the pointer or the keyboard. Stored in
    `swoop.json` → `panel.favourites` (a list of module ids).
  - **Blocked by the server**: muted name and icon, the server's reason in red where the
    description goes, a lock in place of the switch. The page shows the whole reason, wrapped.
  - **Provided by another mod**: "Provided by <mod>" in place of the description, no switch.
- **Module page**: clicking a card opens its settings with a breadcrumb
  (`‹ Mods / PvP / Zoom`); clicking it, Escape or Backspace goes back.
- **Search** (top, always there) covers module names, descriptions and setting names across
  every section. A match is a substring or, for queries of 3+ characters, the letters in order
  ("zom" finds Zoom). Matching modules show expanded, so a setting match is visible at once.
- **"Edit HUD"** opens edit mode. The key binding in Controls has the same name (a key bound under
  its old name, "Edit HUD layout", is kept: `common.KeyRenames` renames the line in options.txt
  before the game reads it).
- **Profiles**: a profile's state shows as chips, as in the launcher: `[ IN USE ]`, `[ DEFAULT ]`
  beside its name, and its switches as "Singleplayer `[ ON ]`" / "Default `[ OFF ]`".

### Styles

Settings → Style has three cards; picking one redraws the panel in it at once. Stored as
`ui.theme` in swoop.json (`swoop`, `pixel`, `classic`).

| Style | What it looks like |
| --- | --- |
| **Swoop** (default) | Like the launcher: DM Sans, Epilogue and Pixelify from atlases baked at build time, smooth rounded panels and buttons. |
| **Pixel** | The same screens, chunky: Minecraft's font and stepped corners, in Swoop's monotone colours. |
| **Minecraft** (stored as `classic`) | Vanilla's widgets and colours, so a resource pack's GUI shows. |

Swoop and Pixel share every screen and layout; only the painting differs, and it all goes
through `gui/UiStyle` (button faces, switches, sliders, tabs, chips, the rail, titles, panels,
cards, tiles, colours) and `Draw.rounded` (smooth or stepped). Colours are the launcher's dark
tokens (`common.Brand`, checked against `tokens.json` by a test), plus two steps above `MUTED`
for controls under the pointer. The Minecraft style keeps a column of vanilla buttons in place
of the rail. In those two styles vanilla's own text buttons and sliders
(Options, Video Settings, Multiplayer...) are painted by the same `UiStyle` painter: on 1.8.9
`ButtonWidgetMixin` (exactly `ButtonWidget`, `OptionButtonWidget` and `OptionSliderWidget`), on
modern `menus/VanillaButtons` from `AbstractButtonMixin` and `AbstractSliderButtonMixin` (vanilla's
classes only, with a label; icon buttons, checkboxes and other mods' widgets draw themselves).

### Type

In the Swoop style: **DM Sans** Medium for running text and SemiBold for names and buttons, both 9
GUI pixels; **Epilogue** for page titles (16) and the wordmark; **Pixelify Sans** only for the
rail's names and status chips, always asked for by the caller. Baked at GUI scales 1 to 4 and 6 so
text lands on whole screen pixels at the scales people play at, and spaced by the fonts' true
advances. Pixel and Minecraft styles use Minecraft's own font throughout.

### The HUD

Four styles, picked in edit mode's **Style** picker or under HUD style: **Panel** (the default:
follows the interface style; a box in the Minecraft style), **Box**, **Text** and **Badge**. Each
has Show label, Background opacity (Panel and Box) and Colour (Accent, Chroma or Custom). Every
element follows the HUD style until its **Customise this element** switch is on (in its settings,
or in the picker), which gives it its own set. Saved configs migrate: the old seven styles become
the nearest of the four, and the old "Use HUD style" (`style.shared`) becomes the opposite
`style.custom`.

### Icons

The panel's own icons (sections, search, star, lock) are one-colour bitmaps in `common.Glyph`,
drawn in the colour of the text beside them. Module icons: original 16×16 pixel art, one per module, generated by `mods/swoop-1.8.9/tools/module_icons.py`
into `assets/swoop/textures/gui/module_icons.png` (8 columns) and `module_icons.txt` (ids in cell
order). Modules without an icon get their initial on a rounded tile. The modern mod uses the same
atlas and index file. No Mojang art.

## 2. Profiles

A **profile** is a named overlay of Swoop settings. (Launcher folders are *instances*; profiles
live inside the game.)

### Model (`swoop-common`, `com.swoopclient.common.profiles`, Minecraft-free, Java 8)

```json
{
  "version": 1,
  "active": "pvp",
  "default": "everyday",
  "profiles": [
    {
      "id": "pvp",
      "name": "PvP",
      "modules": {"zoom": {"enabled": false, "settings": {"fov": 4}}, "fps": {"enabled": true, "settings": {"x": 0.01}}},
      "theme": "swoop",
      "menus": {},
      "servers": ["*.hypixel.net", "play.example.net"],
      "singleplayer": false
    }
  ]
}
```

- `modules` holds every module's `enabled` and its settings, which covers HUD positions
  (`x`, `y`, `scale` are settings), HUD styles and the crosshair. `theme` and `menus` (the menu
  layout section of `swoop.json`) complete it.
- **Capture** writes the game's current values into a profile; entries for modules this game
  doesn't have are kept, so one file serves 1.8.9 and modern.
- **Apply** sets those values (absent modules untouched) and records `active`. "No profile"
  leaves the current values in place and clears `active`.
- While a profile is active, every settings save also captures into it, so edits stick to the
  profile in use.
- `ProfileStore`: `create` (captures the current settings), `duplicate` (without servers or
  singleplayer), `rename` (names unique, ignoring case), `delete`, `setServers`,
  `setSingleplayer` (one profile at a time), `setDefault`, `export` / `importJson`, `save`
  (atomic: temp file, then rename). A broken file reads as no profiles.
- **Export** is the profile without `servers`/`singleplayer`, plus `"swoopProfile": 1`; it goes
  to the clipboard. **Import** takes it from the clipboard and gives it a unique name and id.

### Where it's stored

One file per player, shared by every instance: the launcher passes
`-Dswoop.profiles=<SWOOP_HOME>/profiles.json`. Without it (the mod on its own), the file is
`<gameDir>/config/swoop-profiles.json`.

### Which profile is used (`ProfileRules.pick`)

On joining a world, first match wins:

1. **Singleplayer**: the profile marked "Singleplayer".
2. **The player's server rules**: patterns are `*` (anywhere), `*.example.net` (the domain and
   every subdomain) or an exact host. Case and port are ignored.
3. **The server's suggestion** (below), matched by profile name or id, ignoring case.
4. **The default** profile.
5. Otherwise nothing changes.

An automatic switch remembers what was in use before; leaving the world puts it back. A
suggestion that arrives after a player rule matched is ignored. Every switch shows a toast:
"Profile: <name>" with why ("For mc.example.net", "Suggested by this server", "Your default
profile", "Switched by you").

### Server suggestion

The `policy` message may carry `"profile": "<name>"` (trimmed, at most 64 characters); see
[server-protocol.md](server-protocol.md). Beacons set it with `profile:` in their config. It is
only a hint: nothing happens when the player has no profile by that name, and the player's own
rules win.

### Profiles page

"New profile" (captures the current settings, then asks for a name), "Import from clipboard",
"Use none". Each profile is a card: the name (click to rename; "In use" or "Default" badge),
where it's used (click to edit server patterns, comma-separated), and buttons that wrap to a
second row when narrow: **Use**, Singleplayer on/off, Default on/off, Duplicate, Export, Delete
(asks "Delete?" first).

### Friends page

Swoop Core's one Friends screen ([core-social.md](core-social.md#the-friends-page)): an invite
whose toast is still up (**Join**), the last message a friend sent with a one-line reply
(**Send**, or Enter), and the friends who are online with where they are, each with **Invite**
(to the server the game is on). Without the launcher, signed out of Swoop, or on a server that
turned off `friendtoasts`, it says so in one line instead. Clicking a friend's toast (other than
an invite) and the "Open friends" key (none by default) open the panel here.

## 3. Keyboard

| Key | Edit mode | Panel |
|---|---|---|
| Right Shift | close | close (when the search is empty) |
| Escape | close the switcher or style picker, else close | back (page → grid), clear search, else close |
| Backspace | | back (when the search is empty) |
| Tab / Shift+Tab | | next / previous section |
| Arrows | nudge the selected element 1 px | move the card focus |
| Enter | | open the focused card |
| Space | | switch the focused card on/off |
| Typing | | goes to search |

## 4. Motion

All on the shared motion clock (`common.motion`), Swoop and Pixel styles; the Minecraft style cuts instantly.
**Reduce motion** (Interface) makes every one of these instant.

| What | How |
|---|---|
| Opening the menu | Dim fades in; edit mode's bar slides up 30 px with `Ease.out`, `Motion.MEDIUM` |
| Screen changes (edit mode ↔ panel, close) | `ScreenTransition`: the old frame fades out, sliding 14 px the way you go |
| Cards | Rise 6 px and fade in, 22 ms apart (first 12 cards), `Motion.MEDIUM` |
| Section / chip / page change | The list slides 12 px in from the side you're going, cards stagger again |
| Switches | Knob and fill animate (`Motion.SMALL`); the module's icon tile lights up with them |
| Sections | The accent highlight glides to the picked one (`Motion.MEDIUM`); names change colour at its edge |
| Hover / focus | Card background eases (`Motion.HOVER`); focus is a 1 px accent ring that follows the card's corners |
| Scrolling | Wheel input sets a target; the list eases to it (`Motion.MEDIUM`) |

## 5. Blur

Vanilla's GPU post shader (`shaders/post/blur.json`) through `GameRenderer.loadShader`. It is
loaded only when the current screen asks for it (`Blur.Wanted`), there's a world, the style is
Swoop or Pixel, the setting is on and no other post shader is active (Super Secret Settings, spectator
shaders and other mods are never replaced). HUD and menus draw after it, so they stay sharp. If
loading fails it is not tried again that session. Measured in a 1.8.9 game (Apple Silicon,
854×480, frames timed over 300 frames): no difference above noise; world alone 109 fps, panel
with blur 109, without 114, edit mode with blur 111 (a second run: 87 / 96 / 85 / 85).

## 6. Modern mod checklist

Ported in `mods/modern` (Swoop Core: `mc.gui.SwoopSettingsScreen`, `mc.core.Profiles`,
`mc.gui.Blur`, `mc.gui.ModuleIcons`, `mc.core.mixin.KeyboardMixin`; Swoop: edit mode in
`mc.hud.HudEditorScreen`). Checked with `SWOOP_MODERN_SHOTS=rshift:<server>` (`dev/RShiftShots`)
on Fabric 26.4 and 1.20.1, NeoForge 26.4 + Sodium and Forge 1.20.1 + Embeddium.

- [x] `SwoopCore.openMenu` equivalent: edit mode with the full mod, panel with Core alone. Key
      bindings don't fire while a screen is open on modern versions, so a Core key hook gives
      Right Shift to the title screen, the pause menu and Swoop's own menus (`gui.MenuKey`).
- [x] Panel sections, chips, cards, favourites (`panel.favourites`), module pages, breadcrumb.
- [x] Search across modules and settings with the same matching.
- [x] Icons from the shared atlas and index (the build copies them from the 1.8.9 mod; drawn as
      pixel runs, so Core needs no texture registration on any loader).
- [x] Profiles through `common.profiles` (no copy of the model), same file, same system property
      (`-Dswoop.profiles` seen on NeoForge from the launcher; `config/swoop-profiles.json` when
      the mod runs on its own).
- [x] `profile` hint from `ServerApi.setProfileHintListener`; `onJoin` / `onLeave` as above.
- [x] Blur with the version's own blur: 26.x's menu blur at the player's "Menu Background Blur"
      strength (0 turns it off). 1.20.1 has no menu blur, so it only dims (vanilla's old post
      shader turned the world black there).
- [x] Keyboard table, motion table, Reduce motion, Minecraft style. Screen-to-screen motion is the
      modern mod's own (each screen's entrance; no crossfade of the old frame).
