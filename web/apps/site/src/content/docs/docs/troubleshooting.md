---
title: Troubleshooting
description: What Swoop does when a game crashes, where the logs are, how to report a problem, and fixes for graphics and Apple Silicon issues.
---

## When the game crashes

When a game closes because of a crash, Swoop reads what it left behind (the crash report, a Java crash log, or the end of the game log) and shows a notice when you're back in the launcher.

- **If one Swoop feature caused it**, Swoop turns just that feature off so the next launch works, and the notice says "Swoop turned off … after a crash". Press **Turn back on** to try it again from the next launch.
- **Otherwise**, the notice says the instance crashed and that Swoop didn't change anything.

Either way, **Read the report** opens the crash report in Swoop, and **Show in folder** shows it in your file manager.

If an instance keeps crashing after you've added mods, the mod list in the crash report usually names the cause. Try removing the mod you added last from the instance's **Mods & packs** tab.

## "The game couldn't start its graphics"

Swoop watches a game while it starts. If the game can't start its graphics, Swoop stops it and shows this notice, so it doesn't sit on a black window:

- **"Neither Vulkan nor OpenGL works here"** (26.x) or **"no usable OpenGL driver was found"**: update your graphics drivers. On Linux, install your distribution's Mesa or the NVIDIA driver.
- **"The game stopped making progress while starting"**: the game's log was silent for 10 minutes before its first frame, so Swoop closed it. This also usually points at graphics drivers.

## Logs

- **Game logs**: on an instance's page, the **Logs** tab lists them (turn on **Settings → Show advanced options** to see it). From there you can upload a log to [mclo.gs](https://mclo.gs) to share it. Swoop asks first, because anyone with the link can read it, and logs can contain your username and folder names.
- **The live console** of a running game is on the instance's **Console** tab (also an advanced option).
- **The launcher's own logs** are in the `logs` folder inside Swoop's data folder (see the [FAQ](/docs/faq/#where-does-swoop-keep-my-files)). To open it, go to **Settings → Help → Show logs folder** (on macOS, also **Help → Show Logs Folder**).

## Report a problem

Go to **Settings → Help → Report a problem** (on macOS, also **Help → Report a Problem…**). Swoop copies a short summary to the clipboard (Swoop's version, your system, Java runtimes and instances, with your home folder shortened to `~` so your user name isn't in it) and opens [GitHub issues](https://github.com/xena-studios/swoop/issues). Paste it into a new issue with what happened.

Swoop never sends crash reports or logs anywhere by itself.

## Apple Silicon

- Every version Swoop supports runs natively, without Rosetta, with the Java Swoop downloads. If you chose a Java yourself for an instance, make sure it's an Apple Silicon (arm64) build.
- The narrator (text-to-speech) isn't available on 1.12.2 and older on Apple Silicon.
- A few old mods include native libraries built for Intel Macs only, and fail on Apple Silicon. A newer version of the mod usually fixes it.

## Swoop won't open the first time

Early builds may not be signed yet. The first time, open **System Settings → Privacy & Security** and press **Open Anyway**. On Windows, choose **More info → Run anyway**.

## Something else

Check the [FAQ](/docs/faq/), or open an issue on [GitHub](https://github.com/xena-studios/swoop/issues).
