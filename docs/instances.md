# Instances and the Swoop modpack (final plan)

One model for everything the launcher runs. Supersedes the "starting points" addendum in
`ux-plan.md`; the rest of that plan still applies.

## The model

- **Everything is an instance** (the word Prism, the Modrinth App and MultiMC use): one folder
  with a Minecraft version, a loader, its mods, settings and worlds. Basic players mostly see
  them as cards ("PvP 1.8.9") with a Play button.
- **"Profiles" means something else in Swoop:** saved sets of in-game Swoop settings that switch
  per server (see "Profiles" below).
- **An instance comes from a source:**

| Source (as shown in "New instance") | What it is | Updates |
|---|---|---|
| **Swoop** (recommended) | The official **Swoop modpack** for a version; shortcuts for PvP 1.8.9 and Latest | Managed: "Update" follows new releases of the Swoop modpack |
| **Modpack** | A modpack from Modrinth, CurseForge, FTB, ATLauncher or Technic, browsed and searched in place (+ Swoop Core switch, on by default) | Managed: follows the pack's releases |
| **Vanilla** | Plain Minecraft | Game version only |
| **Import** | Prism, MultiMC, CurseForge, the official launcher, or a `.mrpack`/zip file | Managed if the source was a known pack, else not |
| **Mod loader** | Pick version + loader, add what you like | Not managed |

"Join a server", "Import from another launcher" and "Copy this setup…" all end in one of these. "New instance"
lists them all in three groups: Start with (Swoop, Vanilla, Import, Copy an instance), Modpack (each
site) and Mod loader.

An instance shows its own icon until you pick another: the modpack's picture, the Swoop bird, a
grass block for vanilla or the mod loader's mark.

## The Swoop modpack

- **Every loader:** Fabric, Quilt, NeoForge and Forge variants, chosen in the Swoop source's
  version picker (Fabric preselected). Performance per loader from the same data: Sodium family
  on Fabric/Quilt, Sodium's NeoForge builds on NeoForge, Embeddium + Oculus on Forge 1.16.5–1.20.1,
  Swoop's own modules on 1.8.9 (Legacy Fabric and Forge 1.8.9, both built from mods/swoop-1.8.9;
  with OptiFine on Forge, Swoop's performance modules and renderer stand aside). The other
  Legacy Fabric versions are in [legacy-versions.md](legacy-versions.md): Swoop's modules on
  1.8.2–1.8.8, Phosphor on 1.12.2, none on 1.9.4–1.11.2, Swoop Core only on 1.7.10.

- **One pack per supported version**, generated from one data file (the Essentials profiles, now
  the pack's definition): Swoop + Swoop Core, the version's performance set (Sodium family on
  modern, Swoop's built-in modules on 1.8.9), the Swoop resource pack, and default settings.
  On Fabric/Quilt 1.14 and 1.15, which Sodium and its family don't cover, the set is LazyDFU and
  Dynamic FPS. The Fabric versions with Swoop jars are the ones `compat.rs` lists; below 1.20
  those are 1.14.1 to 1.14.4, 1.15.2, 1.16.2 to 1.16.5, 1.17 and 1.17.1, 1.18.2 and 1.19 to
  1.19.4 (docs/modern-status.md says why the others are left out).
- **The same artifact** is the launcher's Swoop instance and the standalone modpack people install
  in Prism or the Modrinth App (`.mrpack` for modern; a Prism instance zip for 1.8.9, since
  `.mrpack` can't describe Legacy Fabric). Publishing it waits for the owner's Modrinth account.
- **Pack updates** ship with Swoop releases (and can ship on their own); the launcher shows
  "Update available" on Swoop instances like any managed pack, keeps the player's own added mods and
  settings, and lists what changed.

## Changing a managed instance

Swoop and Modrinth instances are normal instances: add mods, resource packs and shaders through
Discover, the Content tab or drag-and-drop. Pack updates respect the player's changes:

- Added items are kept; settings are kept.
- Items the player removed from the pack aren't re-added by later updates.
- An item the player added that a later pack version includes is kept once (no duplicates).
- An update that fails or is stopped while downloading leaves the instance as it was; trying
  again carries on with what was already downloaded.
- Adding something that conflicts (e.g. OptiFine or Embeddium next to Sodium) warns first.
- The Content tab marks each item "From <pack>" or "Added by you".

## The Version tab (components)

An instance page has a Version tab (under "More"), like Prism's: Minecraft, LWJGL
and the loader (change its build, or switch loader with a warning that mods won't carry over),
plus the instance's own extra libraries (Maven coordinates + https repository, or a local jar),
jar mods (laid over the game jar, for old versions) and version JSON patches, each movable and
switchable, and "Revert to default". They live in `<instance>/components/` and are applied in
one place (`components.rs`, called from `install::install_instance`). A patch is data only:
a fixed set of keys, checked; nothing in it is run, and JVM options that run programs are
refused.

Only the player adds these: a modpack or an import that brings a `components/` folder has it
left out. On a managed instance, pack updates never touch `components/`; they do set the loader
and its version back to the pack's, and the tab says so.

CLI: `swoop instance components <name> list|add-library|add-jar-mod|add-patch|remove|move|switch|revert`,
`swoop instance set <name> --loader <l> --loader-version <v>`.

## Modpacks from other sites

The modpack step has a site switch (Modrinth first, then CurseForge, FTB, ATLauncher, Technic;
`?provider=` preselects one). Every site goes through swoop-core `modpacks/` (search → versions →
resolve into an `mrpack::Pack` → the `.mrpack` install/update machinery), so the rules above hold
for all of them. An instance's `source` stays `"modrinth"` (a managed modpack); its
`modpack.provider` says which site (absent = Modrinth).

- **FTB:** FTB's public API; files with URLs and SHA-1s. Files only CurseForge has go through
  CurseForge when it can be reached, else are listed for the player.
- **Technic:** the Platform API and Solder. Each mod zip is unpacked and its files installed like
  pack files; `bin/modpack.jar` (or `bin/version.json`) only tells Swoop which Forge build to
  install the normal way. Updates follow the recommended build.
- **ATLauncher:** the public pack list and each version's `Configs.json`/`Configs.zip`. Optional
  mods follow the pack's defaults; the ones it leaves off are installed turned off, so the
  player can turn them on in the Content tab.
- **CurseForge:** CurseForge's API needs a key, which players never have to bring: Swoop asks
  through its own proxy (`/v1/curseforge` on Swoop's API, docs/swoop-api.md), falls back to a
  key built in by release builds (`SWOOP_CURSEFORGE_KEY`) only while the proxy is down, and
  uses the player's own key instead when they enter one (Settings → Modpacks, an advanced
  option). When none of these answers, a CurseForge zip still installs: the overrides go in and
  the mods are listed. Files whose authors forbid other apps
  (`allowModDistribution: false`) are never downloaded by Swoop: the instance page lists them with
  links, then "Look in Downloads" or "Pick the files" puts them in place. Play waits until they're
  there.

CLI: `swoop modpack search|versions|install|zip|status|update|manual`.

## Swoop Core in other instances

- **Swoop Core** (lightweight: settings, Server API, skins, Discord, future cosmetics and friends;
  no gameplay or rendering changes) is offered for Modpack and Custom instances wherever Core is
  built for the version and loader (`swoop_availability`).
- Per instance switch, on by default for new Modpack instances (Settings → "Add Swoop Core to new
  modpacks"), easy off. Vanilla never gets it. Forge/NeoForge get it where Core is built for them (Forge 1.8.9 and
  1.20.1, NeoForge 1.20.2 to 26.4 except 1.20.3, 1.21.6, 26.1 and 26.1.1).
- A Swoop instance can't turn Core off (Swoop depends on it); it can turn off individual Swoop
  modules in game as usual.

## Custom instances and "performance mods"

Custom instances can add the version's performance set with one button ("Add performance mods"),
from the same data as the Swoop modpack; it never adds anything an instance already has.

## What this replaces

- The separate "Swoop Essentials" feature on Swoop instances: it's now just part of the Swoop pack.
  Its data stays the single source for the pack definition and "Add performance mods".
- The "Swoop as a standalone modpack" roadmap item: it's the same pack, generated once.

## Work

1. Swoop pack definition + generator (`.mrpack` / Prism zip per version) from the Essentials data;
   install Swoop instances from it; managed updates. (After the Carry-over and Power work.)
2. Launcher: instance sources, the source chooser in the creator, Core switch, "Add
   performance mods", "Update" for managed profiles (coherence pass).
3. Mod: Swoop Core + Swoop split (modern now; 1.8.9 after the renderer).

## Profiles (in-game Swoop presets)

A profile is a saved set of Swoop settings: HUD layout and styles, which modules are on, crosshair,
theme, menu layout. Lunar-style.

- Create, duplicate, rename, delete in Swoop settings; a quick switcher in game.
- Auto-switch rules: by server address pattern (`*.hypixel.net`), singleplayer, or a default.
- A server can suggest a profile through the Server API (a hint only; the player's rules win).
- Stored once for the player (shared across instances, so a HUD follows from 1.8.9 to 26.4);
  modules a version doesn't have stay off there. Instance-only settings stay per instance.
- Import/export as a small file to share setups.
- Lives in Swoop Core's config model (Minecraft-free, in swoop-common) so 1.8.9 and modern share it.
- Built on 1.8.9; file format, rules and UI: [rshift-menu.md](rshift-menu.md#2-profiles). The
  launcher passes the shared file as `-Dswoop.profiles=<SWOOP_HOME>/profiles.json`.

## Commands (desktop ↔ core contract)

Instance fields (`instance.json`, all optional for older instances):
- `source`: `"swoop" | "modrinth" | "vanilla" | "import" | "custom"`.
- `swoop`: `"full" | "core" | "off"`: which Swoop layer the launcher loads. When absent:
  `swoop` source → full; a managed Modrinth/imported pack → core; anything else → full
  (how instances behaved before this field existed).

Tauri commands (crates/swoop-desktop/src/swoop_pack.rs):

| Command | Args | Returns |
|---|---|---|
| `swoop_pack_plan` | `{ game, loader }` | `SwoopPackPlan`: `{ game, loader, revision, swoop: { core, full, note? }, mods: [{ title, version, state }], resource_pack?, artifact }` |
| `swoop_availability` | `{ game, loader }` | `{ core, full, note? }`: whether Swoop/Core exist for that version and loader (compat.rs's table, no network); `note` is e.g. "Swoop isn't available for NeoForge 1.21.1 yet". The instance page and creator take their copy from it |
| `swoop_pack_install` | `{ name, game, loader, icon?, memory_mb? }` | the new `Instance`; progress via the usual `progress` event (`instance` = name) |
| `swoop_pack_status` | `{ instance }` | `{ managed, revision, installed_revision?, update_available, changes: [string] }` |
| `swoop_pack_update` | `{ instance }` | `{ problems: [string] }` (progress events as above) |
| `swoop_core_set` | `{ instance, on }` | the updated `Instance` (sets `swoop` to `core`/`off`; refused for `source: "swoop"`) |
| `swoop_core_default` / `set_swoop_core_default` | — / `{ on }` | bool: Settings → "Add Swoop Core to new modpacks" (on by default) |
| `performance_mods_add` | `{ instance }` | `{ added: [string], problems: [string] }` (never adds what's there) |

CLI: `swoop pack plan|install|status|update|build`, `swoop core <instance> on|off`.

### Why Swoop and Swoop Core are loaded by the launcher, not copied into `mods/`

The launcher already adds Swoop's jars at launch (`-Dfabric.addMods`, `-Dloader.addMods` on
Quilt; like the 1.8.9 mod since day one). Keeping that for every source means: the jars always match the launcher's
version (no stale copies), switching Core on/off is instant and can't leave files behind,
pack updates and the player's own `mods/` folder never see them, and a mod list can't end up
with two copies. Standalone packs (`swoop pack build`), used without the launcher, carry the
jars in `mods/` instead; if such a pack is imported back, the launcher sees Swoop already in
`mods/` and doesn't add a second copy.

NeoForge and Forge have no `addMods`, so there the launcher keeps its copies of Swoop's
NeoForge/Forge jars in `mods/` (`compat::sync_mods_folder`, run at every launch): it writes
the ones the instance's `swoop` layer needs, refreshes them when the launcher's copy changes,
and deletes them when the layer no longer wants them (Core off, or full → core). They're
recorded in `swoop-content.json` with `source: "swoop"` (ids `swoop:swoop_core`,
`swoop:swoop`), so they're told apart from the player's mods; a Swoop jar the launcher didn't
put there (a standalone pack) still wins and nothing is added next to it.

## An instance's worlds, servers, console and crash reports

What the instance screen has beyond mods (Prism/MultiMC parity). Core: `gamefiles.rs`,
`servers.rs`, `nbt.rs`, `safety::read_report`; app: `instance-files.tsx`, `servers-tab.tsx`,
`console.tsx`, `crash-report.tsx`.

- **Worlds:** name, game mode, last version, size; opened, the seed (copy), export as .zip and
  datapacks. Rename writes only `Data.LevelName` in level.dat: `nbt.rs` reads and writes NBT
  losslessly (order and modified-UTF-8 bytes kept), tested byte-for-byte on real level.dat files
  from 1.8.9, 1.16.5 and 26.4.1 (`gamefiles/testdata`). The seed is `RandomSeed` (≤1.15),
  `WorldGenSettings.seed` (1.16–1.21) or `data/minecraft/world_gen_settings.dat` (26.x). Add from
  .zip takes the shallowest folder with a level.dat, and refuses the whole zip if any entry could
  land outside it (`..`, absolute paths, drive letters, links); it unpacks into a hidden folder
  first and caps the total at 16 GB.
- **Servers:** `servers.dat` (uncompressed NBT). Add, edit, remove, reorder and Play. Each change
  names the entry by place and address and is refused if the file changed since; tags Swoop
  doesn't know survive; `servers.dat_old` keeps the previous list. Not while the game runs (it
  saves its own copy).
- **Console** (advanced): search with match navigation, level filter, auto-pause on scroll-up with
  "Jump to latest", copy, clear, wrap. Keeps 100,000 lines and draws only those on screen.
- **Crash reports:** from the crash notice ("Read the report") and Logs; crash-reports/*.txt and
  JVM `hs_err_pid*.log`. Shows the likely cause in plain words, marks the lines to read first,
  copy, share to mclo.gs (same consent as logs), show in folder.

CLI: `swoop worlds list|rename|import|export|backup <instance> …`,
`swoop servers list|add|remove|rename|edit|move <instance> …`.
