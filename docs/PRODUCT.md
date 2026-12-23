# Swoop: product principles

Swoop is three things at once: as easy as Lunar for someone who just wants to play, as nice to
browse as Modrinth, and as capable as Prism Launcher for people who want control.

## Simple by default, powerful on demand

- **The first screen is Play.** A new player picks a version (or a server) and plays. Nothing on
  the main path asks about Java, loaders, memory or arguments; Swoop picks good defaults.
- **Power lives one step deeper, never in the way.** Advanced settings sit behind an "Advanced"
  section on the screen they belong to, or in an instance's settings, not on the main path.
- **"Show advanced options"** (Settings, off by default) reveals extra columns, menus and
  controls everywhere at once, for people who always want them.
- **Nothing is hidden for good.** Every default can be changed, and every change can be undone
  or reset to Swoop's default.
- **Defaults are measured, not guessed** (memory advice, JVM flags, performance modules).

## Who it's for

| Player | What they need | Where it lives |
|---|---|---|
| New or casual | Play a version or join a friend in one click | Home, Join box, invite links |
| PvP | 1.8.9 that's fast and has the HUD they expect | Swoop mod, HUD editor, performance modules |
| Modded | Modpacks and mods that just install | Mods, creator, `.mrpack` import |
| Power user | Full control over instances, Java, launch, files | Instance settings → Advanced, "Show advanced options", the `swoop` CLI |
| Server owner | Host for friends, control client features | Host tab (Powered by Raptr), Swoop Beacon |

## Rules for anyone building UI

- Plain words; headings name things; no slogans.
- A power feature gets a sensible default and a one-line explanation.
- Anything destructive confirms first, and says what will happen.
- The CLI can do everything the app can, for scripting.
