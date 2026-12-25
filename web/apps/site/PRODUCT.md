# Product

Product truth for swoopclient.com (this site). Facts come from the repository (the launcher in crates/ and web/apps/app, the
mod in mods/); anything not built yet is labelled on the page. Use the launcher's own names
for its screens: Play, Library, Discover, Wardrobe, Store, Host,
Friends, Settings; an instance's tabs are Overview, Mods & packs, Worlds, Servers and
Screenshots. "Profiles" are the in-game Right Shift menu's, not instances.

## Platform

web

## Users
- **Players** (most visitors): want one launcher for 1.8.9 PvP and modern versions that is
  fast, sets itself up and runs well on their computer, including Apple Silicon Macs.
- **Server owners:** want control over which client features their players use, and an easy
  way to get players onto the right version and mods. Many already host on Raptr.

## Product Purpose
Swoop is a free, open-source Minecraft launcher and client for macOS, Windows and Linux, made by
the team behind Raptr. The site's job is to get players to download it when 0.1 ships, and to show
server owners how Swoop works with their server.

## Positioning
An open-source Minecraft launcher (every version) and client (1.7.10 to 26.4), made by the team
behind Raptr. It's meant to work with servers: server owners will be able to turn features off,
and servers will be able to publish a client pack.

## Capabilities and Constraints
- Not released. Until a release with every download exists, the site shows "coming soon"
  (`latestRelease()` in src/data/release.ts).
- Working in development builds: installing and launching every version (releases from 1.3.1
  on Fabric, Legacy Fabric, Quilt, Forge, NeoForge or vanilla; older ones, Beta, Alpha and
  Classic as vanilla); natively on Apple Silicon (22 versions launched, rd-132211 to 26.4); managed Java (Azul Zulu); instances (New instance: Swoop,
  Vanilla, Import, Copy an instance; modpacks from Modrinth, CurseForge, FTB, ATLauncher and
  Technic; or a mod loader) with managed updates that keep the player's changes; the Swoop
  modpack on every loader from 1.7 (Swoop's mod on most versions from 1.8 to 26.4 on Fabric,
  Legacy Fabric, Quilt, Forge and NeoForge, Core only on 1.7.10; src/data/mods.json); Swoop Core; the Right Shift menu
  and profiles; Copy setup to another version; import from Prism, MultiMC, CurseForge,
  ATLauncher and the official launcher; Discover (Modrinth); join by address; Swoop
  Performance (the 1.8.9 renderer and performance modules, also a mod of its own); Friends
  (presence, chat, party invites; needs api.swoopclient.com); the Store, and cosmetics in the Wardrobe, on sample
  items; capes and wings in game on your own player and other Swoop players; Swoop Beacon for Paper/Spigot, Velocity, BungeeCord and Fabric
  (protocol v1, Lunar Apollo and Badlion compatible); crash notice with safety net.
  Known limitation: no narrator on 1.12.2 and older on Apple Silicon.
- Platforms: macOS Apple Silicon tested; Linux has had one headless run in Docker (x64 and
  arm64); Intel Macs and Windows not run yet. Say so.
- In development: Microsoft sign-in (waiting on Mojang's app approval), the Host tab (powered
  by Raptr; needs Raptr's Swoop release).
- In 0.1, and need Microsoft sign-in to use in full: Friends, the community skin gallery (browsing
  is open to everyone) and cosmetics. The Store is a preview, not for sale, until Tebex is set up.
- Performance numbers: from docs/perf.md and docs/bench-modern.md, with the machine and date
  they were measured on. Don't name the other launcher or modpack in a comparison on the site;
  the repository's benchmark notes name them.
- Name Raptr as the Host tab's engine only on Host-related copy, never in the client's own
  description ("made by the team behind Raptr" is fine).
- News (/news, /news.json, /news.xml): posts in src/content/news; the launcher shows the same
  posts from /news.json (docs/news.md in the repo root).
- Store (/store): a preview of the cosmetics store on sample data (assets/cosmetics/catalog.json,
  contract in docs/cosmetics.md, copied in at build by scripts/sync-cosmetics.mjs). Every store
  page says "Preview: nothing is for sale yet"; Buy buttons are present but off, with that
  reason beside them. Sample partners are made up and labelled. /cosmetics redirects here.
- Legal (/legal): trademark notice, Mojang update notes in the launcher (text loaded from
  Mojang's servers, © Mojang Studios; covers are Swoop's own screenshots), licences (AGPL-3.0 for Swoop; MPL-2.0 for the beacon
  plugin; MIT for the server protocol spec). The footer keeps the short not-official notice.
- Static Astro + Tailwind v4 + Starlight, no JS framework, minimal client JS.

## Brand Commitments
- Name: Swoop (Swoop Client where the context isn't obviously Minecraft). Tokens from
  @swoop/tokens: monotone (near-black and warm white, no brand colour), Epilogue for
  headlines, DM Sans and DM Mono, Pixelify Sans for small labels, chunky cards on a solid edge,
  the swoop mark.
- Other clients (Lunar Client, Badlion) are named only to say Swoop reads their server APIs;
  never their logos, colours or styling. No Mojang or Minecraft branding; the footer carries
  the "not an official Minecraft product" notice.
- Copy: write like a person, plainly and specifically, in short sentences. Headings name the
  section ("Features", "Supported versions", "For server owners", "Open source", "Download").
  No slogans or taglines, no clever two-part headlines, no "not X but Y", no em dashes for
  effect, no lists of three for rhythm. Say what isn't finished. The one exception is the
  hero, by the owner's choice: "The last Minecraft client you'll ever need."

## Evidence on Hand
- Launcher screenshots in public/launcher (the app on its fake backend, `?fake`, 1440×900 at
  2x); retake them when the launcher's look changes. The hero uses play-dark.webp.
- No testimonials, user counts, stars or benchmarks: don't invent any.

## Product Principles
- Every claim is true for today's builds, or labelled with its status.
- Show the product working (drawn from the app), don't describe it abstractly.
- Light and fast: no framework, little JS, accessible in both themes down to 320 px.
