---
title: Server owners can turn Swoop features off
date: 2026-12-17T13:00:00Z
summary: Swoop Beacon lets a server turn off modules like zoom or fullbright, send notifications and add waypoints. Swoop also reads Lunar Client's Apollo and Badlion's mod API messages.
link: /docs/server-api/
tags: [server-owners]
---

Swoop Beacon is a small plugin. It runs on Spigot and Paper from 1.8.8 to the latest version, on Velocity and BungeeCord or Waterfall proxies, and as a Fabric server mod for 26.4 and 1.20.1. List the module ids you want off in its config, and Swoop players get a notice when they join.

If your server already sends Lunar Apollo or Badlion messages, Swoop follows those too. When more than one source turns something off, it stays off.

The beacon is MPL-2.0 licensed, and the protocol spec is MIT. The format is in the [server API docs](/docs/server-api/).
