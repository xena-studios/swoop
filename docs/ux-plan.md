> **Naming update (2026-12-17):** the user-facing word stays **instances** (Prism, Modrinth App, MultiMC); **profiles** now means Swoop's in-game presets. Read "profile" below as "instance" where it refers to a launcher folder. See docs/instances.md.

# Swoop UX plan: simple first, powerful underneath

How Swoop's Lunar-style features, Modrinth-style discovery, Prism-style control and the Host
tab fit together without making the basic path harder. Based on walking the launcher as a
first-time and a power user (fake mode, headless browser) against docs/PRODUCT.md.

Screenshots of the current app: `scratchpad/ux/before/` (session scratchpad,
`…/de87d096-…/scratchpad/ux/before/01-home.png` to `13-instance.png`). Low-fi sketches of the
proposals: `scratchpad/ux/sketches.md`.

## 1. Walkthroughs

Clicks count presses from launching Swoop to the game starting (typing counts as one).
"Decisions" are questions the player has to answer or at least look at.

| Task | Today | Decisions shown | Jargon on the path | Proposed |
|---|---|---|---|---|
| a. Play PvP 1.8.9 (first run) | Create → Fresh → (1.8.9 preselected) Next → Create → Play: **5** | 6: start kind, version, loader, extras, name/icon, memory | instance, Legacy Fabric, Forge, Vanilla, loader, Swoop Essentials, HUD mods, 2.0 GB | "PvP 1.8.9" card → Play: **2** |
| b. Latest with good FPS | Create → Fresh → scroll up, pick 26.4 → Next → Create → Play: **6** (the picker opens on 1.8.9, scrolled mid-grid) | 6 | same, plus "Fabric", "Iris" | "Latest" card → Play: **2** |
| c. A modpack a friend uses | Create → Modpack → search → pick → Next → Create → Play: **7**; or Mods → Modpacks → Install → creator → … (two entry points that end differently) | 5 | modpack version list, loader, Modrinth | Discover → Modpacks → search → Install → Play: **4**; or the friend's `swoop://` link: **2** |
| d. Join a friend's server | Home: type → Join → confirm the pack list → game: **3** | 1 | "client pack" in the confirm (fine) | Keep. Same flow from an invite link. |
| e. Host for friends | Host → New server → kind → version → EULA → Create → Share → copy invite: **8** | 4 | Paper, Fabric, port, EULA | From a profile: "Host this for friends" (version and mods match automatically) → EULA → Share: **4**. Keep the Host tab for everything else. |
| f. Change skin | Wardrobe → add file or copy by name → Wear: **3** | 1 | none | Keep. Remove the duplicate skin card in Settings. |
| g. Import Prism FO, edit Java args | Not in the app yet (POWER agent); args: Library → profile → Advanced → field: **3** | — | Java arguments (fine here: power path) | Import lives in the first-run chooser and "+ New"; args stay under the profile's Advanced. |
| h. Copy setup to 1.12.2 | Not in the app yet (CARRYOVER agent) | — | — | Profile Overview → "Copy this setup to another version" → pick → review → Create: **4** |

### Dead ends and rough edges found

1. **Empty Home** says "Make your first instance: one Minecraft setup with its own worlds,
   mods and settings" and a Create button that drops a new player into a 3-step wizard
   (`routes/home.tsx:129`). The first decision a new player faces is an abstract one.
2. **The version picker opens scrolled to 1.8.9** in the middle of the grid with the header off
   screen (`before/04-creator-version.png`), and the loader segmented control (Legacy Fabric /
   Forge / Vanilla) is on the main path with a technical explanation.
3. **Essentials card on 1.8.9** reads "Coming soon: on for now, nothing to install yet": a
   toggle that does nothing, on the basic path (`before/05-creator-customize.png`).
4. **Three Join boxes**: Home, the creator's Join step, and the instance page. They behave
   slightly differently (the creator makes a new instance first).
5. **Two modpack flows**: creator → Modpack, and Mods → Modpacks → Install (which hands over
   to the creator). Same result, different paths.
6. **Skin in three places**: Wardrobe, Settings → Your skin, Home's account popover.
7. **The instance page opens on Console**, a power tool, with an empty log
   (`before/13-instance.png`). Overview information (last played, worlds, servers) has no
   home.
8. **Mods browser defaults to "Show for: Every instance"**, so a 1.8.9 player browsing
   sees Sodium first and only learns it doesn't fit when adding it (`before/08-mods.png`).
9. **The rail is icons only**; Instances (grid) and Mods (blocks) look alike, and the tooltip
   only appears on hover.
10. **Wardrobe's placeholder cosmetics tab** has nothing in it for 0.1. (Later: the Store's owned items moved there as the Cosmetics tab.)
11. **Settings is one long page** mixing everyday (account), occasional (Discord, updates) and
    rare (artwork credits) things; there's no home for "Show advanced options" yet.

## 2. Information architecture

### One mental model: profiles

Every playable thing is a **profile**: a Minecraft version with its own mods, packs, worlds
and settings. A version, a modpack, a server's setup and an imported Prism instance all
become profiles; they only differ in how they were made.

**Word choice: "Profile".** Research summary:
- Mojang's launcher used "Profiles" for years and now says "Installations"; every Java player
  has seen one of the two. "Installations" is long and reads like a technical install step.
- CurseForge's app says "Profiles" (and "My Modpacks"); Lunar, Feather and Badlion mostly say
  "versions" because they only manage their own setups.
- Modrinth App and Prism say "Instances": precise, but it's a power-user word that new
  players have to learn.
- "Setup" is friendly but unusual as a noun in a library ("3 setups").

So the app says **profile** everywhere a player sees it. "Instance" stays in the CLI
(`swoop instance …`, with `swoop profile` as an alias), the data folder (`instances/`), and
docs for power users ("profiles, also called instances"). Accounts are always called
**accounts**, never profiles, to avoid the clash.

### Navigation (rail, top to bottom, with short labels under the icons)

| Rail | Name | What it holds |
|---|---|---|
| ⌂ | **Play** | Home: selected profile + Play, Join a server, recent servers, news. First run shows the chooser. |
| ▦ | **Library** | All profiles (covers, groups for power users). "+ New profile". |
| ✦ | **Discover** | Browse mods, resource packs, shaders, modpacks from Modrinth. Always "Adding to: <profile>". |
| ♟ | **Wardrobe** | Skins, capes, and Swoop cosmetics in its Cosmetics tab. |
| ⛁ | **Host** | Servers for friends, powered by Raptr. |
| ⚙ | Settings (bottom) | Accounts, game defaults, appearance, Discord, updates, advanced, about. |

Labels are 9–10px pixel-font text under each icon (the rail widens from 76 to about 84px);
this costs nothing and removes the "which grid icon is which" guessing.

### Discover vs a profile's content

- **Discover is for finding things.** It always targets one profile, shown as
  "Adding to: PvP 1.8.9 ▾", defaulting to the profile selected on Play. Results are filtered
  to what fits that profile ("Only what fits" on by default; off shows everything, greyed with
  the reason). Modpacks are the exception: "Install" makes a new profile.
- **A profile's "Mods & packs" tab is for managing** what's installed (toggle, update, remove),
  with an "Add more" button that opens Discover scoped to that profile.

### Where Host and Wardrobe fit

- **Wardrobe** stays a top-level item: skins are a player-level thing, not per profile. The
  account popover on Play shows the current skin with "Change skin" → Wardrobe; Settings links
  to it instead of repeating it.
- **Host** stays top-level for server management, but the common case starts from a profile:
  Overview → "Host this for friends" pre-fills the version and mods. "Powered by Raptr" stays on
  Host screens only.

### What "Show advanced options" reveals (Settings → Advanced, off by default)

Visible to everyone (one step deeper, never hidden for good): each profile's Settings → Advanced
(Java, arguments, memory), Logs from the profile ⋯ menu.

Turned on, it also shows:
- the mod loader choice and loader version in "+ New profile" (otherwise chosen silently),
- Logs and Settings tabs directly on the profile page, plus Worlds/Screenshots tools,
- library groups, list view, sort options, play-time column,
- extras toggles (Essentials, shaders, HUD) in the new-profile summary,
- the command palette hint, the Java manager and data-folder settings,
- version numbers of loaders/mods in lists.

## 3. First-run flow

0. **Signed out**: Play, the presets and Join lead to signing in before anything downloads, and
   say so ("Not signed in", "Sign in to play"). Browsing, the Wardrobe, settings and "Create
   instance" still work.
1. **Sign in** card on Play: "Sign in with Microsoft to play". Offline names are offered once an
   account that owns Minecraft has signed in. Skippable to look around; never a modal wall.
2. **"What do you want to play?"** (sketch 1):
   - **PvP 1.8.9**: 1.8.9, Swoop's mod and performance modules, Swoop pack.
   - **Latest**: newest release, Fabric + Swoop Essentials (Sodium family) + Swoop's mod.
   - **A modpack**: opens Discover → Modpacks (or paste a modpack/invite link).
   - **Join a server**: address or invite link → the existing join flow.
   - **Import from another launcher**: lists what Swoop found (Prism, MultiMC, Modrinth App,
     CurseForge, the official launcher); the player picks what to import.
   - "Something else? Pick any version →" opens the version grid.
3. **Ready to play**: the new profile appears on Play with the install-then-Play button
   already running. Defaults chosen silently: loader (Legacy Fabric ≤1.13.2, Fabric 1.14+),
   Essentials profile for that version, memory advice, Java runtime. A single "What did Swoop
   set up?" link explains them on demand.

## 4. Simplicity rules (every screen)

1. **One primary action per screen**, in gold, in the same place: Play (Home, profile),
   Create and play (new profile), Add (Discover), Join (join box), Start (Host server).
2. **Progressive disclosure**: anything a first-time player doesn't need sits under
   "Change", "Advanced" or the ⋯ menu, or appears with "Show advanced options".
3. **Consistent placement**: Play top-right on profile pages and bottom-left on Home (as now);
   Manage/⋯ next to Play; destructive actions only inside ⋯ or settings, always confirmed.
4. **No dead toggles**: if a choice does nothing on this version, don't show it (say what's
   built in instead: "Swoop's performance modules are built in on 1.8.9").
5. **Words**: profile, mods, packs, version, server, skin. Not on the basic path: instance,
   loader, Fabric/Legacy Fabric/Forge (except as a small tag), JVM, Essentials (say "performance
   mods"), .mrpack (say "modpack file"), Modrinth (say "from Modrinth" once, as a source credit).
6. **Empty states teach the next step** with one button ("No profiles yet" → the chooser;
   "Nothing installed" → "Browse mods").
7. **Errors say what happened and what to do**, in one sentence, with a button when there's a
   fix ("This server needs a Microsoft account. Sign in" rather than a status code).

### Merge, demote, rename, remove

| Item | Action |
|---|---|
| Creator start cards (Fresh / Modpack / Join / Import) | **Merge** into the first-run chooser; "+ New profile" opens the same chooser. |
| Creator Join step | **Remove**; Join uses the one join flow (Home box / invite link), which creates the profile. |
| Creator Modpack step | **Remove**; modpacks come from Discover → Modpacks (one path). |
| Creator Customize step | **Merge** into one summary with "Change ▾"; extras and memory move to Advanced. |
| Loader segmented control | **Demote** to Advanced; default chosen silently. |
| Essentials card text on 1.8.9 | **Replace** with "Built into Swoop on this version" (CARRYOVER is making this profile-driven). |
| Instances → Profiles; Mods → Discover; Home → Play | **Rename** in the UI. |
| Instance page Console tab first | **Demote**: Overview first; Logs is advanced. |
| Instance page Join card | **Keep**, moved into Overview with recent servers for that profile. |
| Settings → Your skin card | **Remove** (link to Wardrobe). |
| Wardrobe placeholder cosmetics tab | **Hide** until cosmetics exist. |
| Memory slider in the creator | **Remove** (memory advice is automatic; change it in profile Advanced). |
| Settings page | **Split** into sections: Account, Game, Appearance, Discord, Updates, Advanced, About. |

## 5. Implementation list

"Coherence pass" = do before the 0.1 feature freeze ends (M2). "After 0.1" = later.

| # | Change | Files | When |
|---|---|---|---|
| 1 | Rail: labels under icons, order Play / Library / Discover / Wardrobe / Host, renamed tooltips | `components/rail.tsx`, `styles.css` | Coherence pass |
| 2 | Rename user-facing "instance" → "profile", "Mods" → "Discover", "Home" → "Play" (routes can stay `/instances`, `/mods`) | `routes/library.tsx`, `routes/creator.tsx`, `routes/instance.tsx`, `routes/home.tsx`, `routes/mods.tsx`, `components/instance-card.tsx`, `lib/menu.ts` (menu labels), `crates/swoop-desktop/src/menu.rs` (View menu) | Coherence pass |
| 3 | First-run chooser on empty Play, reused by "+ New profile" (5 cards + "Pick any version") | `routes/home.tsx` (empty branch at :129), new `components/start-chooser.tsx`, `routes/creator.tsx` (start step replaced) | Coherence pass |
| 4 | Quick presets create profiles with silent defaults (PvP 1.8.9, Latest) and land on Play with install running | `routes/creator.tsx` (`create` mutation reuse), `lib/queries.ts` | Coherence pass |
| 5 | New-profile summary screen: one "Create and play"; loader/extras/memory under "Change ▾" (or always shown with advanced options) | `routes/creator.tsx` (version + customize steps) | Coherence pass |
| 6 | Version picker opens at the top on the newest release; 1.8.9 keeps its "PvP classic" badge | `routes/creator.tsx` (scroll restore) | Coherence pass |
| 7 | Remove creator Join and Modpack steps; route to the join flow and Discover → Modpacks | `routes/creator.tsx`, `router.tsx` (step list), `routes/mods.tsx` | Coherence pass |
| 8 | Discover: "Adding to: <profile>" defaulting to the selected profile; "Only what fits" on by default | `routes/mods.tsx`, `lib/selected.ts` | Coherence pass |
| 9 | Profile page: Overview tab first (last played, play time, recent servers + Join, "Copy this setup…", "Host this for friends"); Logs advanced | `routes/instance.tsx`, `components/content-tab.tsx` | Coherence pass |
| 10 | "Show advanced options" setting and a `useAdvanced()` hook gating the items in section 2 | `routes/settings.tsx`, new `lib/advanced.ts`, call sites above | Coherence pass |
| 11 | Settings split into sections with a left index; remove the skin card; Wardrobe link | `routes/settings.tsx` | Coherence pass |
| 12 | Hide the Wardrobe's placeholder cosmetics tab for 0.1 | `routes/wardrobe.tsx` | Coherence pass |
| 13 | Error copy pass: map common failures (offline on online-mode server, no Java, download failed, server unreachable) to one sentence + fix button | `lib/swoop.ts` (error mapping), `components/join.tsx`, `components/play-button.tsx` | Coherence pass |
| 14 | "What did Swoop set up?" explainer popover on new profiles | `routes/instance.tsx` | Coherence pass |
| 15 | "Host this for friends" from a profile, pre-filled | `routes/instance.tsx`, `routes/host-new.tsx` | After 0.1 if Host's create flow needs more than pre-filling |
| 16 | Library groups/list view/sort only with advanced options (POWER agent builds them) | `routes/library.tsx` | Coherence pass (gate only) |
| 17 | CLI alias `swoop profile` → `swoop instance` | `crates/swoop-cli/src/main.rs` | After 0.1 |
| 18 | Onboarding tooltips for the HUD editor on first game launch | `mods/*` | After 0.1 |

Coordination: POWER (library, instance management, import, advanced settings) and CARRYOVER
(copy setup, Essentials text) are editing these screens now; items 3, 5, 9, 10, 11 and 16
should land after they finish, as one coherence pass, so the screens are reshaped once.

## Addendum: starting points and Swoop Core (decided 2026-12-17; superseded by docs/instances.md)

Creating a profile starts from one of three bases, shown as the first question after "What do you
want to play?" picks a version or pack:

| Start from | Gets | Notes |
|---|---|---|
| **Swoop** (recommended) | Swoop mod (full) + Swoop Core + Essentials + Swoop pack | Default for PvP 1.8.9 and Latest presets |
| **Modpack** | The pack exactly as made + **Swoop Core** | "Add Swoop Core to this modpack" on by default, one-line explanation, easy off; never forced |
| **Vanilla** | No mods | Pure Minecraft |

Join a server and Import stay as separate entry points. After creation every profile can be
customised and copied ("Copy this setup…").

The mod ships as two jars from one codebase: **Swoop Core** (settings, Server API, skins, Discord,
future cosmetics and friends; no gameplay or rendering changes, no title screen, minimal mixins:
safe in any modpack) and **Swoop** (the full feature layer, depends on Core). Switching a profile's
base keeps its Swoop settings.

Toggles for Swoop Core and Swoop:
- Per profile, any time: **Swoop Core** on/off for Modpack profiles, and **Swoop** (full) on/off for
  Swoop profiles (turning it off leaves Core unless that's switched off too). Shown in the profile's
  Overview with one line on what each does; takes effect next launch; settings are kept either way.
- At creation: the same switches on the summary screen.
- Settings → "Add Swoop Core to new modpacks" (on by default) sets the default for new Modpack
  profiles.
- Turning Core off on a server that sends Swoop's Server API simply means the server's Swoop
  features don't apply to that player; nothing breaks.

## After the coherence pass (2026-12-17)

Walked again in fake mode, headless (`scratchpad/coherence/walk.mjs`, screenshots in
`scratchpad/coherence/after/01-first-run.png` … `15-wardrobe.png`). Clicks count presses from
the screen named to the game starting (typing counts as one).

| Task | Before | After | Notes |
|---|---|---|---|
| a. PvP 1.8.9, first run | 5 | **1** | "PvP 1.8.9" card on Play installs the Swoop pack and plays; the card shows the install's progress. The preview's fake backend stops after installing, so the script measured 2 there. |
| b. Latest, first run | 6 | **1** | Same, with the newest release. (2 in the preview, as above.) |
| c. A modpack | 7 | **5** | Library → New instance → Modrinth → pick → Next → Create and play. The modpack card on Play goes straight to the Modrinth step (4). |
| d. Join a server | 3 | **2** | Unchanged flow; the Join box is now also focusable from the menu and the first-run card. |
| Any version (Swoop) | 5 | **3** | New instance → Swoop → Next (newest release preselected) → Create and play. |

What changed:
- Rail with labels: Play · Library · Discover · Wardrobe · Host (View menu matches, ⌘1–⌘5).
- First run on Play: "What do you want to play?" (PvP 1.8.9, Latest, A modpack, Join a server,
  Import, "Pick any version").
- New instance: four choices (Swoop, A modpack, Vanilla, Import) and the quick-start chips. With
  "Show advanced options" on, the same question lists every source: each modpack site, each mod
  loader, and copying one of your instances. The Join and old Fresh/Customize steps are gone;
  one summary ("What Swoop sets up", "Create and play", "Change ▾" for icon, memory and, on Custom,
  extras). Swoop instances install the Swoop pack (`swoop_pack_install`); Modrinth packs get the
  "Add Swoop Core" switch.
- Loader choice only for Custom, or for Swoop with advanced options on.
- Discover always shows "Adding to: <instance>", filtered to what fits; modpacks aren't scoped.
- Instance page opens on Overview (last played, play time, where it came from, Swoop pack update,
  Swoop Core switch, performance mods for Custom, Join with recent servers, Copy this setup, Host
  this for friends). Console and Logs tabs and the launch overrides card need advanced options.
  Editing an instance shows its name, icon, version and memory; everything else, Java arguments
  included, is in one "Advanced" section there.
- Library sort, list view and groups need advanced options; otherwise the poster grid by last played.
- Settings in sections (Account, Game, Discord and updates, Advanced); the skin card is a link to
  the Wardrobe; "Add Swoop Core to new modpacks"; the Java manager, offline names, default memory,
  Java arguments, download limits, the proxy, the data and log folders and the command line need
  advanced options.
- The Wardrobe's placeholder cosmetics tab hidden until cosmetics exist.
- Errors for Play and Join: one sentence with a fix button (`lib/errors.tsx`), the original below.
- Words: "Performance mods" instead of "Swoop Essentials" on cards and the creator.

Not done here: the "What did Swoop set up?" explainer on new instances (the summary screen covers
it before creating), pre-filling Host from an instance (it opens Host's "from an instance" step),
and the Discover → Modpacks route from Play's modpack card (it uses the creator's Modrinth step,
which keeps the Swoop Core switch in one place).
