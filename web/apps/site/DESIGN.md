# Design: swoopclient.com

The marketing pages (everything outside /docs) in Swoop's design system: the old Swoop style
(near-black surfaces, chunky cards and buttons on a solid bottom edge, pixel labels) in Swoop's
monotone colours, with a page layout and motion in the spirit of getinkling.dev (big type,
scroll scenes, self-playing demos, a floating pill header). Product truth lives in PRODUCT.md;
values live in @swoop/tokens (web/packages/tokens), which this file never restates as hex.
Shared pieces are in src/styles/site.css and src/components.

## World
- **Monotone.** Dark first (near-black ink, warm-white text), light when the system is light
  (warm white, ink text). There is no brand colour: `accent` is warm white in dark and
  ink in light. Colour comes only from our own in-game captures. The launcher lets players pick
  an accent theme; the site stays monotone.
- **Type:** Epilogue (`--swoop-font-display`, weight 800, tracking -0.05em) for every headline, in one
  colour; `.soft` (muted) is only for a count or unit beside a name. DM Sans
  for everything you read and press. DM Mono for code and addresses. Pixelify Sans
  (`--swoop-font-pixel`) only for small labels, kickers and status chips (`.kicker`, `.chip`).
  No serif, no italics in headlines.
- **Cards:** `radius-xl` on `raised`, no border, a solid 6px `edge` underneath (`.card`).
- **Buttons:** DM Sans bold, `radius-md`, solid fills, a 4px edge underneath that the press
  sinks into. `.btn-primary` is the accent (white on dark, ink on light).
- **Icons:** Lucide, as in the launcher (`Icon.astro`, `src/data/icons.ts`), always beside words;
  `.icon-box` puts one in a soft square.
- **States are spelled out:** `[ WORKING ]`, `[ IN DEVELOPMENT ]` (`.chip`), never colour alone.
- **The mark:** a bird in the shape of an S (assets/brand/swoop). `Mark.astro` inlines it in
  `currentColor`; `Logo.astro` puts the lowercase wordmark "swoop" in Epilogue beside it;
  `Bird.astro` is the large one, and can swoop in once on load. The XENA mark
  (`XenaMark.astro`) ends the footer, linking to xenastudios.co.
- **Pictures:** our own in-game captures (`public/backgrounds`, `public/covers`, from
  assets/brand), 2560 wide with a `-1280` copy for phones and small places. Product moments are the launcher itself (a screenshot, and the live demo at
  /demo built from web/apps/app on its fake backend) or HTML mocks of its screens. Mock data
  is plainly made up (`*.example.*`). No Minecraft logos, nothing from other clients.

## Layout
- **Header:** fixed. Over the home hero it's a full-width bar in the page's colours; after
  80px of scroll it gathers into a centred ink pill. Other pages get the pill from the start.
- **Home, in order:** hero (capture behind a big centred headline, one paragraph, two
  buttons, the status line; the launcher window rising from the bottom with the bird hovering
  over it) → the version browser (a strip of captures, the chosen one large with what it runs on) → performance (measured, both numbers counting up) → Forge
  and Fabric (an instance of each) → feature tiles
  (captures with a piece of UI rising from the bottom; `/features/` has the rest: picture tiles, then the searchable module grid) → the band (stepped edges, `--band`): the live launcher and the open-source cards →
  questions → download card → footer (stepped top edge, same band colour).
- **Sections:** one idea each, headline first, `.lede` under it. Even vertical padding.

## Store
- `/store/` and below use `layouts/Store.astro`: the preview notice, then a row of pill links
  (each kind with its own pixel icon), then the page. Items stand on a **stage** (`.st-stage`:
  a soft light from above on the darkest colours, a faint 12px dot grid, a floor shadow); item
  cards (`.st-card`) put the stage on a raised card with the name, kind and the price in dollars
  and Coins. The featured collection sits on a capture like a news banner, its items on glass
  plinths. The kinds are a bento: capes big, emotes and bundles wide.
- The art is pixel art from assets/cosmetics/art.mjs, always `image-rendering: pixelated`.
  Item art may carry colour; the store's own chrome stays monotone.
- Capes, wings and cape-and-wings sets get a 3D preview (skinview3d and `@swoop/wings3d`, loaded
  only on their pages, on a plain default skin); everything else shows its icon. Reduced motion: the player stands still.

## Type scale
`h-huge` clamp(3.5rem, 13vw, 11rem) · `h-display` clamp(2.75rem, 8vw, 6.5rem) ·
`h-page` clamp(2.4rem, 6vw, 4.25rem) · `h-section` clamp(2.2rem, 5.4vw, 4.5rem) ·
`.lede` up to 1.25rem, max 38rem · body 1.0625rem · functional text never under 11px.

## Motion
One easing (`--ease-out-quint`), transform and opacity only, except the header's width and
padding. Reduced motion shows every end state and stops every loop.

- **Hero entrance, once:** the headline lines rise in turn, the paragraph and buttons follow,
  the capture settles from 1.05, the launcher window rises, and the bird swoops in from the
  upper left, dips and rises into its place over the window.
- **Version browser:** the first time it's seen it goes through the years on seven stops to the
  newest; touching it stops that. A picture wipes in (420ms) from the side its version is on.
- **Feature tiles:** the piece of UI comes up out of the tile's bottom edge as it scrolls in.
- **Features page:** pointing at a module's card plays what the module does, once (keys press,
  fog clears, a sword swings). Choosing a kind slides the cards that stay to their new places
  (280ms); typing in the search filters at once.
- **Questions:** the answer opens to its height, in browsers that can.
- **Live launcher:** loads only near the viewport; tours a few screens every 4.2s until
  clicked, then it's the visitor's.
- **Hover and press:** colour steps, the photo in a tile eases to 1.03, buttons sink onto
  their edge, arrows nudge 3px; pointer devices only.
- **Page to page:** a 220ms cross-document view transition; the header stays still.

## Floor
WCAG 2.1 AA in both themes, headings in order, no horizontal scroll from 320px, prose measure
about 62ch, small client JS (header, OS detection, the two demos, the notices).
