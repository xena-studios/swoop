# Version covers

One cover per Minecraft version family, for the launcher's version picker and library. Each
shows that update's signature content as a real gameplay screenshot taken in Swoop. There's no
Minecraft logo and no Mojang marketing art: these are gameplay screenshots, which Mojang's usage
guidelines allow, and Photon's licence allows published screenshots made with it.

Each is 1024×1024 WebP (under 150 KB), with a 16×16 `*.placeholder.webp` to show blurred while
it loads. `covers.json` lists them with each one's family and average colour. A family without a
cover (a new update) uses the nearest older family's; snapshots use `snapshots.webp`.

## How they were made

All of them in **Minecraft 26.4**, so the set matches: older updates' content still exists there.

- Fabric Loader 0.20.1, **Sodium 0.9.4**, **Iris 1.12.4** and the **Photon v1.4** shader pack
  (default settings).
- A local offline vanilla 26.4 server, seed **`1771007598`**, difficulty easy, monsters off;
  `gamerule advance_time false`, `gamerule advance_weather false`, `weather clear`.
- The player `CoverCam` in spectator mode, so no hand or hotbar; FOV 80, render distance 16,
  view bobbing off, chat hidden and a resource pack with a transparent crosshair (no HUD).
- Window 1440×1080, captured by its process without the title bar (`screencapture -l`); the
  centre 1080×1080 square, scaled to 1024. The window never took focus and got no input.
- The camera was placed from the server console (`tp CoverCam x y z yaw pitch`). Mobs were
  summoned with `NoAI:1b` so they hold still; every one is listed below.
- Daylight scenes are morning (`time set 1000`) or late afternoon (`time set 11000` to `12000`),
  lit from behind or the side. Caves, the Nether, the End and the strongholds have no sky, so
  they're lit with invisible `minecraft:light` blocks (a sparse grid in the open air around the
  scene) and the camera has night vision (`effect give CoverCam minecraft:night_vision infinite
  0 true`). Underwater scenes add conduit power, and the camera waits 25 s underwater so the
  water clears.
- Composition: the subject inside the centre square, the bottom fifth kept calm for the version
  label.

## Each cover

Locations come from `locate structure` / `locate biome` on this seed (from the origin unless
noted). Rotations are written `r<yaw>` or `r<yaw>/<pitch>`.

| File | Scene | Commands |
|---|---|---|
| `26.4` | Ice cave with icicles and a frostbite | Ice caves near `-16 5 80`. Light blocks level 15, 6 apart, within 32 of `10 18 76`; night vision. `place feature minecraft:icicle_cluster 12 20 76`, `place feature minecraft:large_icicle 13 22 73`, `place feature minecraft:large_icicle 10 22 80`, `place feature minecraft:icicle_cluster 16 20 70`, `place feature minecraft:icicle_cluster 16 20 82`. `summon minecraft:frostbite 11.5 16 76.5 {NoAI:1b,Rotation:[90f,0f]}`. `tp CoverCam 6.5 15.8 76.5 270 4` |
| `26.3` | Abandoned camp in a dappled forest | `abandoned_camp_dappled_forest` at `-1696 ~ 1984`. `time set 11800`. `tp CoverCam -1702 96 1976 -40 13` |
| `26.2` | Sulfur cave with a sulfur cube | Sulfur caves near `80 5 -48`. Light blocks level 14, 6 apart, within 34 of `82 12 -55`; night vision. `summon minecraft:sulfur_cube 87.5 0 -44.5 {NoAI:1b,Size:2,Rotation:[20f,0f]}`. `tp CoverCam 87.5 2 -34 180 12` |
| `26.1` | Baby animals on a savanna | Savanna near `-1872 69 -1840`. `time set 11000`. Grass cleared with `fill -1884 70 -1870 -1871 71 -1857 air replace <short_grass, tall_grass, short_dry_grass, tall_dry_grass>`. Babies (`Age:-24000`, NoAI): cow `-1877.6 70 -1865.4` r70, sheep `-1876.9 70 -1863.6` r95 `Color:0`, pig `-1878.3 70 -1862.4` r125, chicken `-1879.2 70 -1864.4` r100, wolf `-1875.9 70 -1862.2` r115, armadillo `-1879.0 70 -1866.0` r60. `tp CoverCam -1882.2 69.2 -1864 -90 5` |
| `1.21` | Breeze over a trial spawner | Trial chambers at `-272 ~ 192`; night vision, lit by the chamber's copper bulbs. `summon minecraft:breeze -239.5 -22.6 189.5 {NoAI:1b,Rotation:[90f,0f]}`. `tp CoverCam -246.5 -22.4 189.5 270 6` |
| `1.20` | Camel and sniffer under a cherry tree | Cherry grove near `-1232 69 48`. `time set 1000`. `summon minecraft:camel -1255.5 126 38.5 {NoAI:1b,Rotation:[20f,0f]}`, `summon minecraft:sniffer -1254.5 125 45.5 {NoAI:1b,Rotation:[150f,0f]}`. `tp CoverCam -1244.5 125.2 42 90 3` |
| `1.19` | Warden at the ancient city portal | Ancient city at `896 ~ -272`. Light blocks level 12, 6 apart, within 28 of `895 -40 -262`; night vision. `summon minecraft:warden 895.5 -50 -262.2 {NoAI:1b,Rotation:[0f,0f]}`. `tp CoverCam 895.5 -50.4 -256.9 180 -17` |
| `1.18` | Snowy peak over a snowy taiga | Jagged peaks near `816 ~ -112`. `time set 11400`. `tp CoverCam 700 160 -112 -90 -2` |
| `1.17` | Axolotls in a lush cave | Lush cave near `465 -10 -270`. Light blocks level 14, 6 apart, within 30 of `462 0 -272`; night vision. Grass cleared with `fill 476 -12 -268 486 -8 -259 air replace minecraft:short_grass` (and `tall_grass`). Axolotls (NoAI): `Variant:0` at `485.5 -12 -262.6` r60, `Variant:3` at `484.4 -11 -261.2` r130, `Variant:2` at `485.6 -12 -264.2` r30. `tp CoverCam 489.5 -11.4 -262.6 90 14` |
| `1.16` | Piglins and a hoglin in a crimson forest | Crimson forest by the Nether origin; night vision. In the Nether (`execute in minecraft:the_nether run …`): `fill 33 69 -49 40 80 -41 air replace minecraft:weeping_vines` (and `weeping_vines_plant`, and `crimson_roots` up to y 72); NoAI with `IsImmuneToZombification:1b`: piglin with a golden sword `34.2 70 -45.6` r-60, piglin with a crossbow `33.4 70 -43.4` r-120, hoglin `30.5 71 -44.5` r-90. `tp CoverCam 38.6 69.7 -44.8 88 6` |
| `1.15` | Bees at a bee nest | Flower forest, bee nest at `1692 70 -1662`. `time set 1000`. Bees (NoAI): `1690.6 70.5 -1660.4` r-60, `1693.2 71.1 -1660.1` r50, `1693.9 69.4 -1659.8` r70, `1691.5 69.1 -1659.6` r-40. `tp CoverCam 1692.2 68.9 -1656.4 180 -3` |
| `1.14` | Pillagers and a ravager at an outpost | Pillager outpost at `-1792 ~ 880`. `time set 1000`. NoAI: ravager `-1775.5 79 873.5` r-90, pillagers holding crossbows `-1774.5 79 869.5` r-80 and `-1774.5 79 877.3` r-100, vindicator `-1777.2 79 867.6` r-70. `tp CoverCam -1767.5 79.2 873.5 90 -22` |
| `1.13` | Coral reef with a turtle and a dolphin | Warm ocean reef near `-2510 50 -1590`. `time set 5000`; conduit power and night vision. `fill -2560 30 -1660 -2470 61 -1530 sand replace magma_block` (no bubble columns). NoAI: turtle `-2511.5 53.5 -1597.5` r100/-10, dolphin `-2508.5 55.8 -1595.5` r120/-10, tropical fish `Variant` 65536, 50726144, 117506305 and 117899265 around `-2511 52 -1600`. `tp CoverCam -2510.8 52.2 -1602.5 0 -6` |
| `1.12` | Parrots on a jungle canopy | Jungle by the jungle temple at `-1984 ~ 3584`. `time set 11000`. Parrots (NoAI): `Variant:0` at `-1930.5 124 3581.5` r100, `1` at `-1931.3 124 3582.7` r60, `2` at `-1929.6 124 3583.4` r120, `3` at `-1930.8 124 3580.2` r80. `tp CoverCam -1933.8 123.0 3581.9 -90 7` |
| `1.11` | Woodland mansion over a dark forest | Mansion at `-7168 ~ -3536`. `time set 11500`. `tp CoverCam -7150 92 -3442 180 8` |
| `1.10` | Polar bears in the ice spikes | Ice spikes near `528 69 528`. `time set 11500`. `summon minecraft:polar_bear 469.3 64.2 528.5 {NoAI:1b,Rotation:[150f,0f]}`, `summon minecraft:polar_bear 472 64.2 527 {NoAI:1b,Age:-24000,Rotation:[200f,0f]}`. `tp CoverCam 470.5 64.9 520.5 0 -1` |
| `1.9` | End city | In the End, end city at `-944 ~ -1200`; night vision. `execute in minecraft:the_end run tp CoverCam -890 120 -1200 90 5` |
| `1.8` | Guardians at an ocean monument | Monument at `272 ~ 1120`. `time set 5000`; conduit power and night vision. NoAI: guardians `268.3 53.2 1152` r150/-5 and `275.2 55.8 1151` r215/8, elder guardian `271 60 1143` r165/5. `tp CoverCam 271.5 50 1158 180 -8` |
| `1.7` | Eroded badlands | Eroded badlands near `-2320 69 -2832`. `time set 11500`. `tp CoverCam -2290 90 -2800 -160 6` |
| `1.6` | Horses among sunflowers | Sunflower plains near `304 69 -1648`. `time set 1000`. Horses (NoAI): `Variant:2` at `362.5 65 -1655.5` r200, `Variant:1` at `361.5 66 -1650.5` r160, foal `Variant:257,Age:-24000` at `364.5 66 -1647.5` r150, `Variant:1024` at `360.5 67 -1645.5` r130. `tp CoverCam 372.5 67.4 -1650.5 90 5` |
| `1.5` | Small lit redstone build | The 26.1 savanna, `time set 12900`. `fill -1884 70 -1868 -1874 73 -1861 air`; `setblock` at y 70: `-1883 … -1864 redstone_block`, `-1882 … -1864 redstone_wire`, `-1881 … -1864 repeater[facing=west,delay=2]`, `-1880 … -1864 redstone_wire`, `-1879 … -1864 redstone_lamp`, `-1883 … -1866 dropper[facing=east]`, `-1882 … -1866 hopper[facing=down]{Items:[{Slot:0b,id:"minecraft:redstone",count:64}]}`, `-1881 … -1866 comparator[facing=west]`, `-1880 … -1866 redstone_wire`, `-1879 … -1866 redstone_lamp`, `-1877 … -1865 quartz_pillar`, `-1876 … -1863 daylight_detector`; then `setblock -1877 71 -1865 minecraft:quartz_pillar`, `setblock -1877 72 -1865 minecraft:redstone_lamp`, `setblock -1876 72 -1865 minecraft:redstone_torch`. `tp CoverCam -1879.8 72.4 -1859.2 180 24` |
| `1.4` | Witch at a swamp hut at nightfall | Swamp hut at `-5536 ~ 3792`. `time set 13200`. `summon minecraft:witch -5527.5 65 3795.5 {NoAI:1b,Rotation:[-90f,0f]}`, black cat (NoAI) at `-5525.6 63 3793.8` r-50, `setblock -5528 65 3794 minecraft:lantern`, light blocks: `-5523 66 3795` level 11, `-5519 65 3792` and `-5519 65 3799` level 9. `tp CoverCam -5518.5 66.2 3795.5 90 6` |
| `1.3` | Desert pyramid | `locate structure minecraft:desert_pyramid` from `-2700 0 -1600`: `-2864 ~ -1728`. `time set 11600`. `tp CoverCam -2854 77 -1693 180 12` |
| `1.2` | Iron golem and villagers at a village well | Plains village at `-3040 ~ -3104`. `time set 11300`. NoAI: `summon minecraft:iron_golem -3044.6 66 -3096.4 {NoAI:1b,Rotation:[15f,0f]}`, farmer villager `-3042.2 66 -3095.0` r50, librarian villager `-3038.4 66 -3099.8` r110. `tp CoverCam -3046.5 67.2 -3091.5 200 6` |
| `1.1` | Beach on a savanna coast at sunset | Beach near `-3488 64 -2624`. `time set 12000`. `tp CoverCam -3476 64.6 -2606 135 2` |
| `1.0` | Stronghold portal room, portal open | Stronghold at `864 ~ -1328`, frame at `866…870 21 -1366…-1362`. Eyes in all twelve frames (`setblock … minecraft:end_portal_frame[facing=<inward>,eye=true]`), `fill 867 21 -1365 869 21 -1363 minecraft:end_portal`. Light blocks level 12, 4 apart, within 8 of `868 22 -1362`; night vision. `tp CoverCam 868.5 22.5 -1356.2 180 28` |
| `snapshots` | Meadow hilltop at dusk | Meadow near `-624 69 -592`. `time set 12700`. `tp CoverCam -640 108 -600 -60 4` |

To add one for a new update, use the same setup and rules so the set stays consistent, add it
to `covers.json`, and list it here.
