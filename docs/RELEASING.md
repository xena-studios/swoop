# Releasing Swoop

CI (`.github/workflows/ci.yml`) runs on every pull request and push to `main`. Releases
(`.github/workflows/release.yml`) run on a `v*` tag and make a **draft** GitHub release;
you publish it by hand.

## What a release contains

| Asset | What it is |
|---|---|
| `swoop-macos-arm64.dmg`, `swoop-macos-x64.dmg` | The app for Apple Silicon and Intel Macs |
| `swoop-windows-x64-setup.exe` | The Windows installer (per-user, NSIS) |
| `swoop-linux-x64.deb`, `swoop-linux-x64.AppImage` | Linux |
| `*.app.tar.gz` and `*.sig` | Updater bundles and signatures (a release needs the updater key) |
| `swoop-beacon.jar` | Swoop Beacon for Spigot/Paper 1.8.8 and newer (MPL-2.0, like every Beacon) |
| `swoop-beacon-velocity.jar`, `swoop-beacon-bungee.jar` | Swoop Beacon for Velocity 3.x, and for BungeeCord and Waterfall |
| `swoop-beacon-fabric-<version>.jar` | Swoop Beacon for Fabric servers (needs Fabric API), one per `mods/beacon-fabric/fabric-<version>` build: 1.16.5, 1.19.4, 1.20.1, 1.20.4, 1.20.6, 1.21.1, 1.21.11, 26.1 (built on 26.1.2, covers 26.1 to 26.1.2), 26.2, 26.3, 26.4 |
| `swoop-core-<node>-<loader>.jar`, `swoop-<node>-<loader>.jar` | Swoop Core and Swoop (needs Core) for other launchers, one pair per build: `<node>` is the game version the jar was built for (it may cover a few patch releases), `<loader>` is `fabric` (also runs on Quilt), `legacy-fabric`, `forge` or `neoforge`. Where only Core exists (1.7.10) there's only the Core jar. The app already includes all of them |
| `swoop-pack-<game>-<loader>.mrpack` | The Swoop modpack (Swoop, the performance mods and the settings) for every version and loader `swoop_pack::buildable()` lists; `.zip` (a Prism instance zip) for Legacy Fabric, which `.mrpack` can't describe |
| `mods.json` | The list of those jars and packs per game version and loader (`swoop downloads --json`) |
| `modpack-versions.json` | What each modpack's mods resolved to when the release was built (see "Modpack versions") |
| `THIRD-PARTY-NOTICES.txt` | Licences of everything the app bundles: npm packages and fonts, the Rust crates of Swoop and of `raptr`, and Mixin and ASM inside the legacy Forge jars (`.github/scripts/third-party-notices.mjs`) |
| `BUILD-INFO.txt`, `SHA256SUMS` | The Swoop and Raptr commits the release was built from, and checksums |

The download page (`web/apps/site/src/data/release.ts`) links to the five installers by
name and stays on "coming soon" until a release has all five. The release workflow fails
if one is missing.

### Mods and modpacks for other launchers

The download page's "For other launchers" section reads
`web/apps/site/src/data/mods.json`, a copy of `swoop downloads --json`. That command makes
the list from the jars swoop-core bundles (`crates/swoop-core/src/compat.rs`) and the packs
`swoop_pack::buildable()` lists, so a new jar or pack shows up by itself once the copy is
refreshed:

```sh
cargo run -q -p swoop-cli -- downloads --json > web/apps/site/src/data/mods.json
```

A test (`downloads::tests::site_copy_is_current`) and a CI step fail while the copy is out
of date. The page links to `releases/latest/download/<name>`, so the names carry no
version.

In the release workflow, the `downloads` job builds `swoop-cli`, checks the copy again,
writes the jars under their release names (`swoop downloads --jars out`), builds every
pack (`swoop pack build --all --out out`, which needs Modrinth) and checks that every file
`mods.json` lists is there. The `draft` job checks the same list against the assets
before making the release.

To make them locally: `scripts/sync-mods.sh`, then `cargo run -q -p swoop-cli --
downloads --jars dist/mods` and `scripts/build-swoop-packs.sh dist/mods`.

### Modpack versions

`swoop pack build --all` looks the packs' performance mods up on Modrinth when it runs, at
their newest versions for each game version. Two builds of the same commit can therefore
ship different mod versions. The release can't pin them without a code change (the pack
builder would need a lock file of Modrinth version IDs); until then the `downloads` job
records what each pack resolved to in `modpack-versions.json`
(`.github/scripts/modpack-versions.py`: the `.mrpack` index with hashes and download URLs,
and every jar in the Prism zips with its SHA-1 and SHA-512). To see what changed between two
releases, compare their `modpack-versions.json`.

### What's inside the app

Every desktop build contains:

- the mods and Beacon jars built from the tagged commit. The `mods` job removes the
  checked-in copies in `crates/swoop-core/src/compat/` and `crates/swoop-desktop/assets/`,
  runs `scripts/sync-mods.sh`, and fails if any checked-in jar wasn't
  rebuilt; the `desktop` job removes them again and takes them from the `mods` job's
  artifacts (`swoop-core-compat`, `desktop-assets`). The checked-in jars are for local
  builds only, and CI fails when their contents differ from a fresh build
  (`scripts/compare-jars.py`): after changing `mods/`, run `scripts/sync-mods.sh` and commit
  the jars;
- `raptr`, the engine behind the Host tab, built with `--locked` from `xena-studios/raptr` at
  the commit in `RAPTR_REF`;
- `LICENSE` (as `LICENSE.txt`) and `THIRD-PARTY-NOTICES.txt`.

The resource packs in `packs/swoop/` (`dist/` and the unpacked packs) are committed too, and
CI fails when they differ from `python3 packs/swoop/tools/build.py`
(`scripts/check-packs.py`).

## Cutting a release

1. Run `node scripts/version.mjs <version>`, which writes it everywhere it's needed (Cargo.toml
   decides; CI fails when another file differs), then `scripts/sync-mods.sh`, and commit both
   together. The workflow refuses a tag that doesn't match.
2. Write the notes in `docs/releases/v<version>.md` (`docs/releases/README.md`). The draft
   uses it, and the workflow fails on a tag without it.
3. Check that the `RAPTR_REF` variable is the Raptr commit to ship (a full SHA).
4. Tag and push: `git tag v0.1.0 && git push origin v0.1.0`. A tag with a hyphen
   (`v0.2.0-beta.1`) becomes a pre-release.
5. Approve the run: the `desktop` job waits for a reviewer of the `release` environment,
   since it's the only job that gets the signing secrets.
6. Check the draft: download the installers, open each on its OS, launch 1.8.9 and the
   latest release once.
7. Publish the draft. The `updater` job then points `stable.json` (releases) and
   `beta.json` (everything) on the `updater` release at it, unless they already point at a newer
   version.

A manual run of the workflow (Actions → Release → Run workflow) is a dry run, as in Raptr:
it builds everything with a throwaway updater key and runs every check a release gets
(the `check` job: each download, each updater signature, the update manifest, the
checksums), with no environment and no release. Its builds are for checking, not for
installing. Ticking **signed** uses the real keys instead (the `release` environment, so
it only runs from a `v*` tag); it still drafts nothing.

On macOS, with the notarisation secrets, the disk image is notarised and stapled too, and
Gatekeeper checks it and the app before anything is attached.

Once the release is out, publish its news post: `web/apps/site/src/content/news/swoop-0-1.md` is
written and waiting. Check its lists against what shipped, set `date`, remove `draft`, then build
and deploy the site. The docs' "not released yet" banner goes by itself on that build.

## Settings to create in the GitHub repo

Under Settings → Secrets and variables → Actions, except the signing secrets, which belong
to the `release` environment (Settings → Environments → `release`): required reviewers, and
deployment tags limited to `v*`. Environment secrets are only given to jobs that use the
environment, and the workflow uses it only for signed runs. A signed run needs the updater
key (`TAURI_SIGNING_PRIVATE_KEY` and `SWOOP_UPDATER_PUBKEY`) and fails without it: an app
that can't update itself would be stuck on its version. A full release also needs Apple and
Windows signing, and fails without them. A version with a hyphen (`v0.1.0-beta.1`) may go out
without: unsigned on Windows and ad-hoc signed on macOS, with a warning in the run. Setting only
some of a platform's secrets always fails.

### Variables (not secret)

| Name | Value |
|---|---|
| `RAPTR_REF` | The `xena-studios/raptr` commit to build `raptr` from: a full 40-character SHA (the release workflow refuses anything else, so a moved branch can't change a rebuild). Now `fa17ade670ac5e55098674571d987fdf15beb88d` (Raptr #167, which added guest engines); later, the commit of a Raptr release or merge Swoop should ship. CI's installer builds use it too. |
| `SWOOP_MSA_CLIENT_ID` | Swoop's Azure app (client) ID for Microsoft sign-in, once Mojang approves it. |
| `SWOOP_UPDATER_PUBKEY` | The updater public key (base64, from `tauri signer generate`). |
| `AZURE_SIGNING_ENDPOINT`, `AZURE_SIGNING_ACCOUNT`, `AZURE_SIGNING_PROFILE` | Azure Trusted Signing, for Windows. |

### Secrets

| Name | What for |
|---|---|
| `RAPTR_CHECKOUT_TOKEN` | Only if `xena-studios/raptr` is private: a read-only token for it (repository secret: CI's installer builds use it too). |
| `SWOOP_CURSEFORGE_KEY` | Optional. Swoop's CurseForge API key (console.curseforge.com), built into release builds as a fallback only: the launcher reaches CurseForge through Swoop's API (`/v1/curseforge`, which holds the key as the Worker secret `CURSEFORGE_API_KEY`) and uses this built-in key only when that can't be reached or answers 503. Without either, CurseForge zips still install with their mods listed to download, and players can enter their own key (Settings → Modpacks, an advanced option). |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | `release` environment. Signs the updater bundles. Keep a copy offline: losing it means existing installs can't update. |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` | `release` environment, like the rest below. The Developer ID Application certificate (.p12, base64) and its password. |
| `APPLE_SIGNING_IDENTITY` | e.g. `Developer ID Application: Xena Studios (TEAMID)` |
| `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | Notarisation: the Apple ID, an app-specific password, the team ID. |
| `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` | The app registration allowed to use Azure Trusted Signing. |
| `WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD` | Instead of Azure: a .pfx (base64) and its password. |

Windows signing is `.github/scripts/sign-windows.ps1` (Azure Trusted Signing first, else
the .pfx), the same as Raptr's.

## In-app updates

`crates/swoop-desktop/src/updater.rs`, with Tauri's updater (the same plugin and version as
Raptr):

- **Where it looks:** `stable.json` or `beta.json` on the `updater` release
  (`https://github.com/xena-studios/swoop/releases/download/updater/<channel>.json`), the
  manifests the `updater` job writes. Settings → Updates picks the channel (stable by
  default; saved as `update_channel` in `settings.json`).
- **The key:** the build reads `SWOOP_UPDATER_PUBKEY` at compile time (`option_env!`); the
  release workflow passes `vars.SWOOP_UPDATER_PUBKEY` to the build step. Builds without it
  (local and CI builds) don't check, and Settings says "This build of Swoop can't update
  itself" with a link to the releases page. The variable must be the public half of the key
  in `TAURI_SIGNING_PRIVATE_KEY`, or every download fails its signature check.
- **When:** about 20 seconds after start, then every 6 hours, and on "Check now" (Settings)
  or Swoop → Check for Updates…. A newer version downloads in the background and is checked
  against the key before it's kept. Nothing downloads while a game runs: it waits, or starts
  again, when the last game closes.
- **Offered:** only versions newer than the running one; stable never offers pre-releases,
  and switching from beta back to stable never downgrades.
- **Installing:** "Restart now" (banner or Settings) installs and restarts. While a game
  runs it waits, and restarts when the last game closes. Otherwise the update installs when
  Swoop quits (skipped if a game is still running then).
- **Testing locally (debug builds only):** `SWOOP_UPDATER_ENDPOINT=<manifest URL>` and
  `SWOOP_UPDATER_PUBKEY=<public key>` at run time point a debug build at a test server
  (plain `http://` is allowed in debug builds), and `SWOOP_UPDATER_FIRST_CHECK_SECS=1`
  checks straight away. Make a throwaway key with `pnpm exec tauri signer generate --ci -p ""
  -w <path>` and sign a test bundle with `pnpm exec tauri signer sign -k "$(cat <key>)" -p ""
  <bundle>`; never commit the private key. The log prints
  `updater: Swoop <version> downloaded and checked`, or why not. To have Tauri make and
  sign the updater bundle itself (`"createUpdaterArtifacts": true` with
  `TAURI_SIGNING_PRIVATE_KEY` set), the config also needs the public key in
  `plugins.updater.pubkey` (Tauri checks the new signature against it, and the build fails
  on the empty one in `tauri.conf.json`); the release workflow passes
  `SWOOP_UPDATER_PUBKEY` there. A full run on a packaged app (rc1 → rc2, and a running game
  holding the restart back) is in [packaged-qa.md](packaged-qa.md).

## IDs Swoop uses

| What | ID | Where it lives |
|---|---|---|
| Discord application "Swoop Client" (team Xena Studios) | `1583153624652193977` | `crates/swoop-desktop/src/discord.rs` (public, not a secret). Rich Presence art key: `swoop`. |
| Microsoft / Azure app for sign-in | `20949e08-3335-4840-aa11-dae30d791404` ("Swoop Client", public, not a secret) | `SWOOP_MSA_CLIENT_ID`, to be set once Mojang approves the app (https://aka.ms/mce-reviewappid). |
| Bundle identifier | `com.swoopclient.desktop` | `crates/swoop-desktop/tauri.conf.json` |
| Deep-link scheme | `swoop://` | same file |

## Dependencies

- **Lock files:** every Cargo build in CI and releases uses `--locked` (the desktop build
  runs `cargo fetch --locked` first and checks `Cargo.lock` didn't change), `raptr` is built
  `--locked` from its own `Cargo.lock`, and every `pnpm install` uses `--frozen-lockfile`.
- **Audits:** `cargo deny check` (`deny.toml`) and `pnpm audit --prod` fail CI; the full
  `pnpm audit` (development tools too) is reported only.
- **Actions** from GitHub are pinned to commit SHAs (the version in a comment).
- **Gradle:** each wrapper checks its download (`distributionSha256Sum`), CI checks the wrapper
  jars against the ones Gradle published, and every plugin and library is an exact version (a
  snapshot is named by its build).
- **Provenance:** each file in a release is attested. Check one with
  `gh attestation verify <file> --repo xena-studios/swoop`.
- **Updates** come from Renovate (`renovate.json`, set up as in Raptr): Cargo, npm and
  GitHub Actions, plus the mods' JUnit and Gradle wrapper. A version opens a pull request
  only once it's 14 days old; security fixes come at once, labelled `security-fix`.
- **The two-week rule:** pnpm refuses package versions under 14 days old
  (`minimumReleaseAge` in `web/pnpm-workspace.yaml`), and on pull requests
  `scripts/check-lock-age.mjs` fails when `Cargo.lock` or `pnpm-lock.yaml` adds one
  (the `security-fix` label turns that into a warning). `audit.yml` runs `cargo deny` and
  `pnpm audit` weekly, and `codeql.yml` scans the Rust, web and Java code and the workflows.

## Raptr protocol

`web/packages/raptr-protocol` is a vendored copy of Raptr's `@raptr/protocol` (see its
`VENDORED.md`). After Raptr's protocol changes, run `scripts/sync-raptr-protocol.sh` and commit.

## Known gaps before the first public release

- **The desktop app's dev hooks** (`SWOOP_DEV_ROUTE`, `SWOOP_DEV_EVAL` and its
  `dev_report` command, which prints `SWOOP-DEV <line>` to stderr, `SWOOP_DEV_BACKGROUND`,
  and `SWOOP_RAPTR_APP` for a Raptr.app outside `/Applications`) are compiled only into
  debug builds (`#[cfg(debug_assertions)]`); release builds don't contain them.
- **Windows and Linux** haven't been tried by hand yet. CI's smoke job installs 1.8.9 and
  the latest release on each OS and checks the downloaded Java runs. Linux has had one
  headless run in Docker (docs/linux-test.md: both Swoop packs reach the title screen on
  amd64 and arm64, the `.deb` and AppImage build and start), but nobody has played on a
  real Linux desktop or on Windows.

## Dev hooks

The 1.8.9 mod has test-only code: screenshot drivers (`SWOOP_*AUTOSHOT`, `SWOOP_*SHOTS`),
protocol checks (`SWOOP_SERVERAPI_CHECK`), the benchmark (`SWOOP_BENCH`) and the crash-safety test trigger (`SWOOP_SAFETY_CRASH`). None of it
belongs in a player's jar. The convention:

1. Dev-only classes live in `com.swoopclient.mc.dev`, or `com.swoopclient.mc.perf.dev` for the performance modules (mixins never do).
2. Normal code calls them only behind `if (BuildFlags.DEV) { … }`, using
   `com.swoopclient.mc.core.BuildFlags` on 1.8.9 (Swoop Core's package, so both jars can use it), which Gradle generates. `DEV` is `true` in normal
   builds and `false` with `-Pswoop.release`. Because it's a compile-time constant, javac
   removes those calls from release builds, so nothing references the dev classes.
3. A release build (`./gradlew build -Pswoop.release`, or `scripts/sync-mods.sh`
   without `SWOOP_MOD_DEV=1`) leaves `com/swoopclient/mc/dev/` and `com/swoopclient/mc/perf/dev/` out of the jars, and
   `checkReleaseJar` (and `checkForgeSplit` for the Forge jars) fails if any dev class, or any class reading an
   `SWOOP_*SHOT*`/`*CHECK`/`*BENCH`/`*CRASH` variable, is still in it.

`scripts/check-dev-hooks.sh` (run by CI) keeps the list of environment variables the mod
reads closed, so a new one is a deliberate change.

Still to move, with their owners: `mc/DevHooks`, `mc/hud/HudDevShots`,
`mc/tweaks/TweaksDevShots`, `mc/waypoints/WaypointDevHooks`,
`mc/serverapi/ServerApiDevCheck`, `mc/gui/MotionDevShots`, and the `SWOOP_SAFETY_CRASH` read in `mc/safety/Session`.
