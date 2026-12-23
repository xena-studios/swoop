---
title: A new terrain renderer for 1.8.9
date: 2026-12-17T20:00:00Z
summary: Swoop now draws 1.8.9 terrain from large shared buffers, with far fewer draw calls. In our town test scene, all of Swoop's performance modules took 52.7 FPS to 250.6, measured on a busy development machine.
image: /backgrounds/sunset-forest.webp
link: /docs/performance/
tags: [in-game]
---

1.8.9 draws every 16-block piece of terrain with its own draw call, several times per frame. Swoop's renderer groups them into regions and draws each region's solid and cutout blocks in one call, skipping faces that point away from the camera. Water, stained glass and ice still use vanilla's drawing.

In our town scene (a server-lobby-like test world with houses full of chests and villagers), on an Apple Silicon Mac:

- All four performance modules against vanilla: 52.7 → 250.6 FPS on average, 1% lows 28.3 → 64.5.
- The renderer added to the other three modules: 102.8 → 250.6 FPS.

These were measured on a busy development machine, with other builds running at the same time. A clean benchmark on an idle machine comes before release.

Every build is checked against vanilla: the same scene from eight angles may differ in at most 0.05% of pixels. With the renderer, the largest difference is 0.012%.

The renderer is on by default on 1.8.9 (Legacy Fabric and Forge) and can be switched off in the Right Shift menu. With OptiFine installed, it stands aside. This is in development builds; Swoop isn't released yet.
