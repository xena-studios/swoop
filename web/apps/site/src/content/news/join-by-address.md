---
title: Join a server by its address
date: 2026-12-17T11:00:00Z
summary: Type a server's address and Swoop works out the version, loader and mods it needs, shows you the files, then installs them and joins.
tags: [launcher, server-owners]
---

Swoop pings the server first. If the server runs Swoop Beacon, it can tell Swoop which Minecraft version, mod loader and client pack to use. Without it, Swoop reads the version from the server's ping.

A client pack can contain code, so Swoop lists the files and asks before installing anything. When the server changes its pack, Swoop removes the old pack's files and leaves your own alone.

This works in development builds, from the join box on Play and from the command line.
