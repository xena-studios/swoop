---
title: 1.8.9 runs natively on Apple Silicon
date: 2026-12-17T09:00:00Z
summary: In development builds, 1.8.9 runs on M-series Macs without Rosetta. Swoop downloads an arm64 Java 8 and the matching LWJGL for you.
image: /backgrounds/golden-sea.webp
tags: [launcher]
---

Minecraft 1.8.9 was built for Intel Macs, so on Apple Silicon it usually runs through Rosetta. Swoop sets up an arm64 build of Java 8 (Azul Zulu) and the arm64 LWJGL that Legacy Fabric ships, so the game runs natively.

The same goes for every other version we've tested: 17 of them, from 1.3.1 to 26.4. On 1.12.2 and older the narrator doesn't work on Apple Silicon.

Swoop isn't released yet. This works in development builds.
