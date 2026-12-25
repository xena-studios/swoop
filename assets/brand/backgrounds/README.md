# Launcher backgrounds

Our own in-game captures, taken with Swoop's launcher for the desktop app's background art.
There's no Minecraft logo and no Mojang marketing art: these are gameplay screenshots,
which Mojang's usage guidelines allow.

| File | Scene |
|---|---|
| `sunset-forest.webp` | Sunbeams over a forest at sunset |
| `golden-sea.webp` | Sun setting over the sea and a snowy shore |
| `autumn-valley.webp` | Autumn trees, snow and a frozen lake |
| `meadow-dawn.webp` | The sun rising behind trees |
| `village-day.webp` | A village by the water on a clear day |
| `snowy-village-night.webp` | A snowy village lit up at night |
| `snowy-peaks.webp` | Snowy peaks above the clouds |
| `quartz-temple.webp` | A white quartz temple on a snowy summit under a flat grey sky |
| `quartz-temple-night.webp` | The same temple at night, pale against a dark sky |
| `temple-ridge.webp` | A snowy ridge above valley fog, the temple on its crest |
| `temple-dawn.webp` | The temple's colonnade at dawn, a sea of fog behind |
| `sea-of-fog.webp` | A snowy spruce peak rising out of morning fog |
| `frozen-sea.webp` | Icebergs and floating ice on a frozen sea, overcast |
| `ice-spikes.webp` | Ice spikes around a frozen lake, overcast |
| `ice-spikes-night.webp` | The same ice spikes by moonlight |
| `ice-cave.webp` | A pale ice cave, softly lit |
| `cherry-hill.webp` | A cherry tree on a green hillside on a clear morning |
| `cherry-dusk.webp` | The same tree against the setting sun |
| `sunflower-meadow.webp` | Sunflowers in a meadow with autumn trees behind |
| `jungle-hills.webp` | Jungle trees and bamboo on a hill |
| `desert-temple.webp` | A desert pyramid among the dunes |
| `badlands.webp` | Eroded badlands, layered red rock |
| `coral-reef.webp` | A coral reef under beams of light |
| `lush-cave.webp` | A lush cave with glow berries |
| `ancient-city.webp` | An ancient city in the deep dark |
| `crimson-forest.webp` | A crimson forest in the Nether |
| `end-city.webp` | An End city on the outer islands |

Each is a 2560×1440 WebP (2400×1350 for the third set), with a 32×18 blurred `*.placeholder.webp`
to show while it loads.

`backgrounds.json` lists every scene for the launcher: its name, its `place` in the Wardrobe's
picker (`day`, `evening`, `below`, `beyond`), its average colour, and `dark` on the ones too dark for
light mode. The Wardrobe offers all of them. Behind the launcher only the ones that suit the
chosen accent play, in the order `web/apps/app/src/lib/accent.ts` gives; Monotone opens on the
quartz temple, at night in dark mode and by day in light mode.

## How they were made

- **Minecraft 26.4** with Fabric, **Sodium 0.9.4**, **Iris 1.12.4** and the **Photon v1.4**
  shader pack. Photon's licence explicitly allows "commercially published screenshots".
- A local offline vanilla 26.4 server, seed **`1771007598`**, the player in spectator mode,
  render distance 16, FOV 80, chat hidden and a transparent crosshair (no HUD).
- Window 2400×1350, captured without the title bar, scaled to 2560×1440.

The camera was placed from the server console (`time set`, then `tp`, or `spreadplayers`
to land on the surface before moving up):

| File | Commands |
|---|---|
| `sunset-forest` | `time set 12250`, `tp BrandTest 400 78 -624 90 2` |
| `golden-sea` | `time set 12500`, `tp BrandTest -1104 90 1072 135 6` |
| `autumn-valley` | `time set 11800`, `spreadplayers -1232 48 0 1 false BrandTest`, then `tp ~ ~9 ~ 100 8` |
| `meadow-dawn` | `time set 23300`, `spreadplayers -624 -592 0 1 false BrandTest`, then `tp ~ ~5 ~ -90 3` |
| `village-day` | `time set 11200`, `spreadplayers -272 -976 0 1 false BrandTest`, then `tp ~ ~16 ~ 90 22` |
| `snowy-village-night` | `time set 18000`, `spreadplayers -880 800 0 1 false BrandTest`, then `tp ~ ~14 ~ 0 25` |
| `snowy-peaks` | `time set 1500`, `tp BrandTest 816 215 -10 180 10` |

### The Swoop set

Same pipeline, with the covers' camera (`CoverCam`) and world: weather clear, `advance_time` and
`advance_weather` off. The window never took focus: the client ran with the `scripts/nofocus`
agent and `-Dapple.awt.UIElement=true`, and got no input. Photon's clouds drift in real time even
with time frozen, so each scene was captured a few times and the calmest sky kept. Night and cave
shots give the camera night vision (`effect give CoverCam minecraft:night_vision infinite 0 true`);
the others clear it.

The temple is built on the jagged-peaks plateau near `852 175 -100` (seed `swoopclient`). With
the camera nearby so the chunks are loaded:

```
fill 838 176 -118 866 205 -82 air
fill 843 160 -113 861 175 -86 stone keep
fill 843 176 -113 861 176 -86 smooth_quartz
fill 844 177 -112 860 177 -87 smooth_quartz
fill 845 178 -111 859 178 -88 smooth_quartz
fill 849 179 -104 855 186 -95 quartz_bricks hollow
fill 851 179 -95 853 183 -95 air
# columns, on the outer ring of x 846..858 step 3, z -110..-89 step 3:
#   setblock X 179 Z chiseled_quartz_block, fill X 180 Z X 185 Z quartz_pillar,
#   setblock X 186 Z chiseled_quartz_block
fill 845 187 -111 859 187 -88 quartz_bricks
fill 844 188 -112 860 188 -87 smooth_quartz
# roof, for k = 0..3 at y = 189+k, x0 = 845+2k, x1 = 859-2k:
#   fill x0 y -112 x1 y -87 smooth_quartz
#   fill x0 y -112 x0 y -87 smooth_quartz_stairs[facing=east]
#   fill x1 y -112 x1 y -87 smooth_quartz_stairs[facing=west]
fill 852 193 -112 852 193 -87 smooth_quartz_slab
```

Goats and dropped items around it were removed with `kill @e[type=minecraft:goat]` and
`kill @e[type=minecraft:item]`.

| File | Commands |
|---|---|
| `quartz-temple` | `time set 2500`, `tp CoverCam 852 180 -56 180 -11` |
| `quartz-temple-night` | `time set 18000`, night vision, `tp CoverCam 852 180 -56 180 -11` |
| `temple-ridge` | `time set 2500`, `tp CoverCam 760 176 -20 200 6` |
| `temple-dawn` | `time set 500`, `tp CoverCam 826 188 -118 -90 6` |
| `sea-of-fog` | `time set 500`, `tp CoverCam 826 188 -118 90 10` |
| `frozen-sea` | Frozen ocean (`locate biome minecraft:frozen_ocean`, `96 ~ 672`). `time set 6000`, `tp CoverCam 175 76 700 20 6` |
| `ice-spikes` | Ice spikes (`locate biome minecraft:ice_spikes`, `544 ~ 512`). `time set 6000`, `tp CoverCam 530 67 600 100 -3` |
| `ice-spikes-night` | `time set 18000`, night vision, `tp CoverCam 530 67 600 100 -3` |
| `ice-cave` | The ice caves from the `26.4` cover (`-16 5 80`, already lit with level-15 light blocks), night vision. `execute at CoverCam run kill @e[type=!minecraft:player,distance=..60]`, `tp CoverCam 0 17 76 -90 8` |

### The third set (scenes for the accents)

Minecraft 26.4.1 with Sodium 0.9.4, Iris 1.12.5 and Photon v1.4, on the seed `1771007598`, at the
covers' places without their mobs. Window 2400×1350, `CoverCam` in spectator mode.

| File | Commands |
|---|---|
| `cherry-hill` | `time set 1000`, `tp CoverCam -1244.5 127 42 90 3` |
| `cherry-dusk` | `time set 12300`, same place |
| `sunflower-meadow` | `time set 1000`, `tp CoverCam 372.5 69 -1650.5 90 4` |
| `jungle-hills` | `time set 11000`, `tp CoverCam -1940 128 3582 -90 6` |
| `desert-temple` | `time set 11600`, `tp CoverCam -2854 77 -1693 180 6` |
| `badlands` | `time set 11500`, `tp CoverCam -2290 90 -2800 -160 6` |
| `coral-reef` | `time set 5000`, night vision and conduit power, wait 25 s, `tp CoverCam -2510.8 52.2 -1602.5 0 -6` |
| `lush-cave` | Night vision, `tp CoverCam 489.5 -9 -262.6 90 4` |
| `ancient-city` | Night vision, `tp CoverCam 895.5 -44 -245 180 4` |
| `crimson-forest` | Nether, night vision, `tp CoverCam 34 76 -30 215 10` |
| `end-city` | The End, night vision, `tp CoverCam -880 126 -1150 128 6` |

To add more, use the same setup so the set stays consistent.
