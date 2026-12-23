---
title: The Right Shift menu and profiles
sidebar:
  label: Right Shift menu and profiles
description: Swoop's in-game menu, edit mode for the HUD, and profiles that save your Swoop settings and switch them per server.
---

Press **Right Shift** in game to open Swoop. You can change the key in **Controls** ("Open Swoop settings").

:::note[Development builds]
This is in development builds, on every version that has Swoop Core. See [supported versions](/docs/supported-versions/#where-swoops-in-game-features-are).
:::

## What Right Shift opens

| Where you are | Right Shift opens |
| --- | --- |
| In a world, with full Swoop | **Edit mode**: the HUD editor over the live game |
| In a world, with Swoop Core only | The **panel** |
| On the title screen or the pause menu | The panel, over that screen |

Pressing Right Shift again closes it. Escape steps back one level, then closes.

## Edit mode

The world keeps running behind edit mode, blurred and dimmed a little. Drag HUD elements to move them, scroll over one to resize it, and right-click it for its settings.

The bar at the bottom has **Mods**, your current profile, **Settings**, **Style**, **Reset** and **Done**. It moves out of the way of HUD elements: to the top of the screen if that's clear, otherwise just above them. The profile button opens a quick switcher with every profile, **No profile** and **Manage profiles…**.

## The panel

The panel has four sections down the side, each with a count:

- **Mods**: modules that aren't HUD elements, filtered by **All**, **PvP**, **Visual**, **Performance** and **Quality of life**.
- **HUD**: the HUD elements.
- **Profiles**: see below.
- **Preferences**: the style (Swoop, like the launcher; Pixel, chunky with the pixel font; or Minecraft, vanilla menus for resource packs), menu layouts, and settings such as Interface and HUD style.

Each module is a card with an on/off switch. The gear opens its settings, and the star pins it to the front of every list. The search box at the top looks through module names, descriptions and setting names; typing anywhere in the panel goes to it.

A module a server has turned off shows a lock and the server's reason. A module another mod already provides (Zoomify for zoom, for example) says "Provided by" that mod and has no switch.

### Keys

| Key | In the panel |
| --- | --- |
| Tab, Shift+Tab | Next or previous section |
| Arrow keys | Move between cards |
| Enter | Open the card's settings |
| Space | Turn the card on or off |
| Escape, Backspace | Back |

In edit mode, the arrow keys nudge the selected element by one pixel.

**Reduce motion** (Preferences → Interface) turns off every animation in the menu.

## Profiles

A **profile** is a saved set of Swoop settings: which modules are on and their settings, HUD positions and styles, the crosshair, the style and the menu layouts. Profiles are different from [instances](/docs/instances/), which are whole Minecraft setups.

Profiles are stored once for you and shared by every instance, so a HUD you set up on 1.8.9 follows you to 26.4. Modules a version doesn't have are kept in the profile and left alone there.

### Making and using profiles

In the panel's **Profiles** section:

- **New profile** saves your current settings under a name.
- **Use** switches to a profile. **Use none** keeps your current settings and stops following a profile.
- **Duplicate**, **Export** (to the clipboard) and **Import from clipboard** let you copy and share setups. Exports leave out your server rules.
- **Delete** asks first.

While a profile is in use, changes you make are saved into it.

### Switching by server

Each profile can list the servers it's for. When you join, Swoop picks the first match:

1. The profile marked **Singleplayer**, in singleplayer.
2. A profile whose server list matches the address. `*.example.net` matches the domain and every subdomain, `*` matches everywhere, and anything else must match exactly. Case and port don't matter.
3. A profile the server suggests (below), if you have one with that name.
4. Your **Default** profile.
5. Otherwise nothing changes.

When you leave, the profile you had before comes back. Each switch shows a short notice with the reason, such as "For mc.example.net" or "Suggested by this server".

### Suggestions from servers

A server running [Swoop Beacon](/docs/beacon/) can suggest a profile by name (`profile: "Bedwars"` in its config). It's only a hint: nothing happens when you have no profile with that name, and your own server rules always win.
