# Launcher UI audit

An audit of the desktop launcher (`web/apps/app`) against the skills in `.claude/skills`:
Emil Kowalski's motion skills (`review-animations` standards, `interrupt-ui`, `choreograph`,
`fix-layout-shift`, `break-ui`), Impeccable's craft floor and critique rubric, and the taste
skill's consistency checks. Screens were captured in fake mode at 1280×800 and 900×600.
The Host screens are being built separately and weren't audited.

Status: **fixed** means changed in this pass; **open** means noted but left.

## P0: things that look broken or block a task

| # | Finding | Where | Status |
|---|---|---|---|
| 1 | Below 1024px wide, Home hides the whole right column, so **Join a server disappears**. The main way to play on a server is gone at small window sizes. | `routes/home.tsx` aside `max-lg:hidden` | fixed: the join card moves into the main column |
| 2 | Disabled gold buttons render at 45–60% opacity, which turns gold into a muddy brown ("Join", "Saved", Play while installing). It reads as a broken colour, not "not available yet". | `ui/button.tsx`, `input-action.tsx` | fixed: disabled buttons go to the muted surface with muted text |
| 3 | Play while installing is a disabled gold button plus a separate progress bar below it. Two things show one state, and the button gives no progress itself. | home, library detail, instance page | fixed: one `PlayButton` that becomes the progress bar |

## P1: motion

| # | Finding | Standard | Status |
|---|---|---|---|
| 4 | No route transitions. Screens swap instantly, so going from a library card to its instance page loses where you came from. | spatial consistency | fixed: View Transitions with a shared cover between the library card and the instance page, and a short fade for rail navigation |
| 5 | Creator steps use a `key`ed keyframe (`animate-in … slide-in-from-bottom`), which restarts on every change and doesn't say forward or back. | interrupt-ui: keyframes restart from zero | fixed: direction-aware slide via view-transition types (forward slides left, back slides right) |
| 6 | The rail's active state jumps between items. | state indication | fixed: one indicator that slides between items (transform only) |
| 7 | Grids pop in all at once on first load. | choreograph: one entrance per container, 30–80ms stagger | fixed: one staggered rise on first mount only (not on search/filter) |
| 8 | Install percentage jumps in whole steps; the label swaps with no transition. | tween numbers that change continuously | fixed: tweened percent, stacked labels that cross-fade with no width change |
| 9 | Toasts use a hairline border and soft shadow: the only surface in the app that isn't chunky. | taste: one system | fixed: chunky toast, enters from the right with a strong ease-out |
| 10 | Backdrop: the next picture can start fading in before it has loaded (the blurred placeholder flashes), the ken-burns move is the same direction every time, and it keeps cycling while the window is hidden. | performance, polish | fixed: preload before switching, three push-in directions, pause while hidden |
| 11 | Cover zoom on hover isn't gated to real hover devices. | Standards: gate hover motion | fixed |
| 12 | Built-in Tailwind easings (`ease-out`) are too weak for the chunky press and lift. | Standards: strong custom curves | fixed: `--ease-out` / `--ease-in-out` from the standards used for every authored transition |

## P2: layout shift and loading

| # | Finding | Status |
|---|---|---|
| 13 | Home renders an empty 160px block while instances load, then the panel pops in. | fixed: a skeleton the same size as the real panel |
| 14 | Library shows nothing while loading, then the grid appears. | fixed: skeleton posters in the same grid |
| 15 | Play button text changes width between "Play", "Installing" and "Stop". | fixed: labels stacked in one grid cell, width set by the widest |

## P3: consistency and craft

| # | Finding | Status |
|---|---|---|
| 16 | The instance page header shows the small pixel icon while the library shows covers, so the same instance looks different in two places. | fixed: the header shows the cover (and it's the shared element) |
| 17 | Rail and account chip have a press state; poster play buttons, recent-server rows and the creator's start cards are inconsistent (some sink, some don't). | fixed: chunky surfaces sink onto their edge; flat ones (rail items, play icons, server rows) scale down slightly |
| 18 | The empty console is a large black box with one line of text. | open: fine for now, becomes useful when the game runs |
| 19 | Settings content is left-aligned at a fixed width, leaving the right half empty on wide windows. | open: acceptable for a settings list |
| 20 | Reduced motion: the global rule only stops movement; view transitions are pseudo-elements the `*` selector doesn't reach. | fixed: explicit reduced-motion rule for `::view-transition-*` (cross-fade only) |

## Stress tests (break-ui)

Run with a worst-case fake data set (`?fake&worst`): a 70-character instance name, an
unbroken name with no spaces, 40 instances, a server address of 60 characters, a failed
cover image, and a slow (3s) instance list.

| Case | Result |
|---|---|
| Long and unbroken instance names | Truncate on cards, detail panel, instance header and the Home selector |
| 40 instances | Grid scrolls; stagger is capped so the last card isn't late |
| Long server address | Truncates in the recent list and the join field |
| Failed cover | Falls back to Swoop's own art (existing behaviour, re-checked) |
| Slow instance list | Skeletons hold the layout. Measured layout shift (CLS) while the list loads: 0.000 with normal data, 0.006 with 40 instances (was 0.067 before the detail panel and the "New instance" tile were held back during loading) |
| 900×600 window | Join card in the main column; library detail panel hidden, play on each card |

## Checked in a browser

Headless Chromium, fake mode. Recordings in the session scratchpad (`polish/video/*.webm`).

- **Library → instance:** the cover morphs from the grid card into the page header while the
  rest cross-fades; the rail doesn't move.
- **Rail:** the gold block slides 300ms ease-in-out between items and starts on press.
  Sampled every frame: it travels the whole distance on screen.
- **Creator:** steps slide forward and back; the old step leaves in 160ms so the two don't
  overlap for long.
- **Play:** Play → Installing (the button fills, its label turns dark where the fill has
  reached) → Stop with a breathing dot → Play, at one fixed width. Pressing it while it installs
  cancels, after the first half second so a double click doesn't.

## Notes

- In fake mode (`?fake` before the `#`), hash history appends `?fake` to the hash's search,
  so a hand-typed `#/instances/new?step=version` arrives as `step: "version?fake"` and opens
  the first step. (Fixed since: `router.tsx`'s own hash history leaves the page's query out.)
- View transitions need Safari 18 / WebView2 (Chromium 111+). Older macOS web views swap
  screens without the transition; everything else (presses, the rail, Play, toasts) works
  everywhere.

