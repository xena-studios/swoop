---
title: Benchmark results on an idle machine
date: 2026-12-17T23:00:00Z
summary: On an idle machine, Swoop on 1.8.9 ran our town test at about 560 FPS against vanilla's 84. On 26.4 it matches a popular Sodium-based modpack in game, and starts faster with less memory.
link: /docs/performance/
tags: [in-game]
---

The earlier numbers were measured while other builds were running. These were measured on the same Apple Silicon Mac with nothing else heavy running, in development builds.

**1.8.9, town scene** (houses full of chests and villagers): vanilla averaged 84 FPS with 1% lows of 56. With Swoop's four performance modules on, three runs averaged 551 to 573 FPS with 1% lows of 178 to 180. In open terrain, 131 FPS became 361 to 376. The pixel check still passes: the picture is the same as vanilla's.

**26.4, against a popular Sodium-based modpack in another launcher** (five runs each): the same frame rate in game (359 FPS in both), which makes sense because both use the Sodium family and the graphics card is the limit. Swoop reached the title screen in 11.9 seconds against 13.8, loaded the world's chunks in 8.4 seconds against 9.3, and peaked at 947 MB of memory against 1,323 MB.

The full tables are on the [Performance](/docs/performance/) page. Swoop isn't released yet.
