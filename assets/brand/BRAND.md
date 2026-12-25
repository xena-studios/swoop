# Swoop brand

Swoop is monotone: near-black ink and warm white, with no brand colour. The mark is a
bird in the shape of an S. Cards and buttons stand on a solid bottom edge. It should feel calm and quick, and a
little like a game.

The values live in two places, and this file doesn't repeat them:

- **Colours, fonts, radii and spacing:** `web/packages/tokens/tokens.json` (see its README).
- **The website's design:** `web/apps/site/DESIGN.md`.

## The mark

A bird flying to the right, drawn as an S: a wing at the top right, a beak at the right, a tail
at the bottom left and one eye cut out of the curve. Every file is made from one script:

```sh
node assets/brand/swoop/swoop.mjs
```

| File | Use |
|---|---|
| `swoop/swoop.svg` | **The mark.** One colour (`currentColor`); the eye is see-through. |
| `swoop/swoop-tile.svg` | The app icon: the mark in warm white on an ink tile. |
| `swoop/swoop-pixel.svg` | 16×16 pixel version, drawn by hand, for in-game and other pixel-art places. |
| `swoop/icon-1024.png` | The app icon at 1024px (`swoop-tile.svg`, rendered), the source for `icons/`. |
| `icons/` | The desktop app's icons, made with `pnpm --dir web exec tauri icon ../assets/brand/swoop/icon-1024.png -o ../assets/brand/icons`. |
| `listings/` | The downloads' icons: the mark with a box below that says Client, Core, Modpack, UI or Beacon (`listings.mjs`). |
| `pixel-icons.json` → `logo` | The pixel mark as rows, in the text colour. The launcher's fallback icon and the Dock badge use it. |

- Change the shapes in `swoop.mjs`, not in the output files.
- The mark is one colour: the text colour where it sits (white on dark, ink on light). Don't
  give it a gradient, a shadow, an outline or a second colour, and don't mirror or redraw it. It only
  turns while it flies in (the launcher's splash, the title screen, the site's hero), and it
  always flies from the left, the way it faces.
- Scale the pixel version by whole numbers only (16, 32, 48px…) with nearest-neighbour
  filtering (`image-rendering: pixelated`).

Copies: the launcher inlines `swoop.svg` (`web/apps/app/src/components/brand.tsx`). The script
also writes the copies kept elsewhere: the site's (`web/apps/site/src/assets/brand/` and
`public/favicon.svg`), the launcher's splash (`web/apps/app/index.html`) and the pixel `logo`.

### In the Dock

While a game runs, its Dock icon is the instance's own pixel icon on a dark tile, with a small
badge in the bottom-right corner: a warm-white ring, an ink face and the pixel bird in
warm white (`crates/swoop-core/src/dock.rs`). The launcher itself keeps the app icon.

## The name and wordmark

- The wordmark is **"swoop" in lowercase**, set in Epilogue extra bold with tight tracking,
  beside the mark (`Wordmark` in the launcher, `Logo.astro` on the site). The interfaces set
  it as type. For other places there's the finished logo, `press/png/swoop-logo-on-dark-2048.png`
  and `-on-light-`: the organisation's GitHub profile links them, so don't move them.
- In running text write **Swoop**, never SWOOP. "Swoop Client" is fine where it isn't clear
  from context that it's Minecraft.

## Colour

All colours come from `tokens.json`. The mod copies the dark palette into
`mods/swoop-common/.../Brand.java` as ARGB ints, so keep the two in step.

- **Dark** (the default): near-black surfaces, warm-white text. **Light:** warm-white
  surfaces, ink text. Both switch with the system.
- **No brand colour.** `accent` is warm white in dark and ink in light. It marks the one main
  action on a screen, focus and what's live; never large fills or decoration.
- **Accent themes** (launcher only, Settings → Appearance): Monotone (the default), Sandstone,
  Gold, Copper, Coral, Cherry, Chorus, Amethyst, Lapis, Diamond, Jade and Moss, named after things
  in Minecraft. A theme sets only the accent variables, and each one passes the same contrast pairs
  as the tokens (`web/apps/app/src/lib/accent.ts`). They share one lightness and strength per mode
  so they sit equally well on the ink and warm white, and none is red or plain green, which mean
  "danger" and "ok". Each has its own background scenes (`scenes` there). The site stays monotone.
- Status colours (`ok`, `warn`, `danger`) are for status only, and a status is always spelled
  out in words too (`[ RUNNING ]`), never shown by colour alone.
- Colour in pictures comes from our own in-game captures, not from the interface.

## Type

All four are SIL OFL 1.1, self-hosted from Fontsource by `@swoop/tokens`.

- **Epilogue** (`font-display`): headlines, extra bold, tight tracking.
- **DM Sans** (`font-sans`): everything you read and press.
- **DM Mono** (`font-mono`): code, addresses, versions and logs.
- **Pixelify Sans** (`font-pixel`): only small labels, kickers and status chips.

In-game, the Swoop style draws these fonts from baked glyph atlases; the Pixel and Minecraft
styles use Minecraft's font (see In-game below). `fonts/` holds the files the older brand art was
drawn with; the interfaces don't load them.

## Shapes

- **Cards:** `raised` fill, large radius (`radius-xl`), no border, and a solid `edge` strip
  underneath (6px on the site). No blur shadows.
- **Buttons:** the same idea, smaller: `radius-md`, solid fills, a 4px edge underneath that the
  press sinks into. The main action uses the accent with `on-accent` text; others use `muted`.
- In-game, corners are stepped to the pixel grid.

## Voice

Short, plain and friendly. Say what something does; don't oversell, and don't use slogans.

- **Do:** "Pick a version. Press Play." "Type a server address and Swoop sets up the rest."
- **Don't:** "The ultimate next-gen PvP experience!!!"
- Say what isn't finished ("In development", "Coming soon").

## In-game

The mod has three interface styles, picked in the Right Shift menu under Preferences:

- **Swoop** (the default) matches the launcher: DM Sans, Epilogue and Pixelify from glyph atlases baked at build time, rounded panels, the vector mark and the lowercase wordmark. It never uses Mojang art, the game's font included.
- **Pixel** is the chunky look in Swoop's colours, with pixel edges. It uses Minecraft's font on purpose: that's what makes it look like the game. Panels, colours and the mark are still Swoop's own.
- **Minecraft** is fully vanilla: the game's own textures, font and widgets, so resource packs restyle it.

The HUD has four styles: Panel (follows the interface style), Box, Text and Badge.

Colours come from `tokens.json`: `mods/swoop-common/tools/brand_tokens.py` writes `Brand.java`, and `BrandTokensTest` fails if they drift. The mark, wordmark, mod and window icons come from `assets/brand/swoop`, rendered by `mods/swoop-1.8.9/tools/brand_textures.py`. The resource pack (`packs/swoop`) uses the same palette. Swoop's own screens never use Minecraft's logo, panorama or other Mojang art.

## Powered by Raptr

"Powered by Raptr" is **only for places where Swoop hosts servers through Raptr**: the
launcher's Host area and the screens that lead to it. It does not appear in the game, on the
title or loading screens, or as general Swoop branding.

- It's built in the page (`routes/host.tsx`): "Powered by" as a `pixel-label` in Swoop's
  type, above Raptr's logo for the theme (`third-party/raptr-logo-on-light.svg` and
  `-on-dark.svg`, copied byte for byte from Raptr's press kit, `assets/brand/press/svg/`).
  Don't recolour, redraw or re-export Raptr's logo; when Raptr's changes, copy the new files.
- Only Raptr's full logo is used. Its claw R and app icon are Raptr's own (Raptr's
  docs/BRAND.md, "Using the Raptr name and logo").
- Keep "Powered by" and the logo together, in that order.

## Pictures

`backgrounds/` and `covers/` hold our own in-game captures (WebP, with blurred placeholders);
their READMEs say how they were made. Put text on them only over a dark scrim.

## Don'ts

- Don't use Minecraft's logo, Mojang art, or other clients' branding.
- Don't add a brand colour to the interface; colour belongs to the player's accent theme and to
  pictures.
- Don't scale pixel art by fractions or smooth it.
