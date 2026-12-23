---
title: Swoop's first run on Linux
date: 2026-12-17T19:00:00Z
summary: Swoop ran on Linux for the first time, headless on Ubuntu 24.04 for x64 and ARM. The Swoop modpack reached the title screen on 1.8.9 and 26.4.1, and the app's .deb and AppImage built and started.
link: /docs/supported-versions/
tags: [launcher]
---

The run was in Docker on Ubuntu 24.04, with a virtual display and software graphics. The launcher's tests passed, and the Swoop modpack reached the title screen on 1.8.9 (Legacy Fabric) and 26.4.1 (Fabric with Sodium) on both x64 and ARM. The desktop app built as a `.deb` and an AppImage and opened its Play screen.

The run found bugs, which are fixed: 26.4.1 couldn't start on Linux ARM (Swoop now adds LWJGL's ARM libraries), Swoop could pick a Java build that doesn't start on most distributions, and a game that couldn't start its graphics would hang instead of showing a notice.

It wasn't a test on a real desktop. Sound, a real graphics card, Wayland, Fedora and Microsoft sign-in are still to be tried, and Windows hasn't been run yet. This is a development build; Swoop isn't released yet.
