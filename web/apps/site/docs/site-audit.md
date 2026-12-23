# Site audit: motion and polish pass (2026-12-17)

Guidance used: Emil Kowalski's skills (animate, choreograph, interrupt-ui, break-ui,
fix-layout-shift), Impeccable's craft floor, and taste-skill's checklist (written guidance
only; none of their scripts were run). Screenshots were taken with headless Chromium at
1440×900 and 390×844, dark and light, plus 320px stress tests.

## Findings before the pass

| # | Where | Finding | Source |
|---|---|---|---|
| 1 | Features | Nine same-size cards as the whole section: a template grid with no product picture. | Impeccable: refuse same-size card grids as page structure |
| 2 | Features, server owners | Out of date: the HUD, waypoints, the server API, Lunar/Badlion support and join by address now work, but the page called them planned or "none of this is built yet". | Accuracy |
| 3 | Hero | The join panel was a static picture with fake controls (a toggle and a Play button that did nothing). | taste-skill: working controls; software shows its own UI |
| 4 | Hero | Every hero item rose the same distance: a metronome stagger. | choreograph: vary treatment by role |
| 5 | Supported versions | Three short cards; the section was sparse. | taste-skill: nothing sparse |
| 6 | Open source | A two-line section on its own screen. | taste-skill: one section per screen, nothing sparse |
| 7 | Server owners | The config example used a made-up format that doesn't match the plugin. | Accuracy |
| 8 | Head | `theme-color` still used the old warm black (#0E0B07), not the tokens' #121212 / #F2F2F2. | Craft floor: browser surfaces from the palette |
| 9 | 320px | The page scrolled sideways by 13px: the header's Download button didn't fit. | break-ui, taste-skill (nothing past the screen at 320) |
| 10 | Page changes | Hard cuts between pages. | User request: smooth transitions |

## What changed

1. Features: a large HUD card with a live HUD preview (our own capture, each module in a
   different HUD style, keystrokes pressing) and a tall Apple Silicon card, then six short
   cards. All statuses and texts updated to what works today.
2. Join box: a real form. It plays itself once when it comes into view (types, presses
   Play, resolves the four rows in order, fills a Ready bar), and visitors can type their
   own address and run it again. Labelled a mockup.
3. Hero entrance re-cast: the name leads (largest rise), support follows with shrinking
   delays and smaller rises, the mark and small print fade, the backdrop settles.
4. Supported versions: a track of the 17 tested versions that lights up in order as the
   section scrolls (CSS scroll-driven, no JS). Wraps into a grid below 1024px.
5. Open source folded into the closing Download card.
6. Server owners: describes Swoop Beacon as it exists (Spigot and Paper 1.8.8 to latest),
   shows its real `modules.disabled` config and the notice players see.
7. `theme-color` from the tokens; header Download hidden below 360px (the hero has one).
8. Cross-document view transitions on every page, including the docs.
9. Download page: the mark fades, the OS cards follow the title in a short stagger.

## Checks after

- Build, `astro check` (0/0/0) and the docs link validator pass.
- CLS 0.0000 on the home page and ≤0.0002 on Download at every size and scheme.
- No horizontal scroll at 320px on home, download, legal and docs.
- Join box: worst-case input (a 60-character address, spaces only, RTL text and emoji)
  stays inside its box; a second Play mid-run restarts cleanly; typing mid-run stops it;
  keyboard only (Tab, type, Enter) works; reduced motion shows the final state at once.
- Version track verified at five scroll positions (unlit → partly lit → all lit).
- Home page JS: about 2.5 KB gzipped in total. The HUD picture is lazy-loaded.

## Open

- The HUD preview and the hero use two of our captures (about 380 KB together); a smaller
  encode for phones would help on slow connections.
- No Lighthouse run in this pass (no Lighthouse install here); CLS and JS weight were
  measured directly.
- Screenshots, frame strips and a scroll recording are in the agent's scratchpad, not in the
  repo.
