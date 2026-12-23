# @swoop/tokens

Swoop's design tokens: **one file, [`tokens.json`](tokens.json)**, for colours (dark by
default, light when asked), fonts, radii and spacing. The launcher (`web/apps/app`) and the
site (`web/apps/site`) both read from it.

```sh
pnpm --filter @swoop/tokens build   # regenerate css/ from tokens.json
pnpm --filter @swoop/tokens check   # fail if css/ is stale or a colour pair is below its contrast minimum
```

| Output | What |
|---|---|
| `css/tokens.css` | CSS variables (`--swoop-bg`, `--swoop-accent`, `--swoop-font-sans`, …). Dark by default; light when the system is light (`prefers-color-scheme`) or a page sets `data-theme="light"`. |
| `css/tailwind.css` | A Tailwind v4 `@theme` mapping utilities (`bg-bg`, `text-accent`, `font-mono`, `rounded-md`, …) onto those variables. Tailwind's default palette is cleared. |
| `fonts.css` | Epilogue (headlines), DM Sans (body and buttons), DM Mono (code and addresses) and Pixelify Sans (small labels), Latin and Latin Extended, self-hosted from @fontsource (SIL OFL). |

The generated CSS is committed, so apps work without building this package first.

## Rules
- **Monotone.** No brand colour: `accent` is warm white in dark and ink in light, and a
  launcher theme may set a colour. It means the action or what's live, never decoration.
- State is always spelled out (`[ RUNNING ]`), never carried by colour alone.
- **Look:** near-black or warm-white surfaces, chunky cards (`radius-xl`, 24px) and
  buttons standing on a solid darker bottom edge (`edge`, e.g.
  `box-shadow: 0 6px 0 var(--swoop-edge)`) that a press drops. Text on accent fills uses
  `on-accent`.
- Epilogue (`font-display`) for headlines; DM Sans for body, card titles and buttons; DM Mono
  (`font-mono`) for addresses, versions and logs; Pixelify Sans (`font-pixel`) only for small
  labels and status chips.
- Every pair in `contrast.pairs` is checked against WCAG 2 in both themes on `check`.
