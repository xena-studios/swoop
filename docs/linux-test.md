# Linux test (first real run)

2026-12-17. The first time Swoop ran on Linux: the test suite, the CLI, the launcher smoke
test, real game launches to the title screen, and the desktop app bundle. Done in Docker
(OrbStack on an Apple Silicon Mac), so amd64 ran under Rosetta and the GPU was Mesa's
software renderer. This covers "does it build, install, launch and draw"; it is not the
manual test matrix in `docs/RELEASE-0.1.md` (no desktop session, sign-in, audio device or
real GPU).

## Setup

| | |
|---|---|
| Base image | `ubuntu:24.04` (24.04.5 LTS), one container per arch, removed afterwards |
| Kernel | 7.2.12 (OrbStack) |
| Rust | 1.100.0 via rustup (`rust-toolchain.toml`) |
| Node / pnpm | 24.24.0 / 12.6.0 (corepack) |
| Packages | Tauri v2 prerequisites (`libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev patchelf build-essential file`), plus `xvfb mesa-utils libgl1-mesa-dri x11-apps x11-xserver-utils` for the game runs |
| Display | `Xvfb :99 -screen 0 1280x720x24` |
| GL | Mesa 25.2.8, llvmpipe (LLVM 20.1.2), OpenGL 4.5 core/compat |
| Java (from Swoop) | Azul Zulu 8.0.514, 17.0.21, 25.0.5.1 (linux_x64 / linux_aarch64) |
| Screenshots | `xwd -root` inside the container, converted to PNG |

## Results

| Step | linux/amd64 | linux/arm64 |
|---|---|---|
| `pnpm install` + app build | **Fail** as checked in (`@raptr/protocol` points at a local path); Pass with the workaround below | Same |
| `cargo test --workspace` | Pass after one test fix (swoop-core 162, swoop-desktop 29, swoop-cli 1) | Pass after the same fix |
| `cargo build -p swoop-cli --release` | Pass | Pass |
| `scripts/smoke-launcher.sh` (1.8.9 + 26.4.1) | Pass | Pass |
| Swoop pack 1.8.9 (Legacy Fabric) to title screen | **Pass**, ~20 s after start | **Pass**, ~10 s |
| Swoop pack 26.4.1 (Fabric, Sodium) to title screen | **Pass** with `SDL_VIDEO_FORCE_EGL=1` (Xvfb only, see below) | **Fail** before the fix (no arm64 LWJGL natives); **Pass** after it, same Xvfb note |
| Swoop pack 1.20.1 (extra) | not run | **Fail**: pack misses Cloth Config (not Linux-specific, see gaps) |
| Desktop bundle (`pnpm tauri build --bundles deb,appimage`) | **Pass**: `.deb` 16.4 MiB, `.AppImage` 90.5 MiB, binary 30.5 MiB | not run |
| Desktop binary and AppImage start under Xvfb | **Pass**: Play screen draws, no crash in 30 s | not run |

Log markers seen: 1.8.9 `Swoop loaded (33 modules)`, `Created: 512x512 textures-atlas`,
`Sound engine started`; 26.4.1 `Swoop loaded (29 modules)`, `alongside: [Sodium, Dynamic FPS]`,
`Created: ... minecraft:textures/atlas/gui.png-atlas`. The game was still running at capture
and was stopped by the test.

## Fixed in this pass

- **`version::tests::bundled_overrides_parse` failed on every non-macOS host.** It checked the
  macOS arm64 overrides through `resolve()`, which answers for the host OS, and the
  `natives-osx`-only LWJGL 2 entry resolves to nothing on Linux/Windows. CI's Rust job would
  have been red on Linux and Windows. It now checks the bundled file directly.
- **Linux arm64 couldn't start 1.19+.** Mojang ships LWJGL 3 natives for x64 Linux only
  (`natives-linux`; 26.4.1's `3.4.3-mojang` has no arm64 jar at all), so the game died with
  `Failed to locate library: liblwjgl.so`. `version::platform_additions` now adds LWJGL's own
  `natives-linux-arm64` jar of the same release from Maven Central (`3.4.3-mojang` ->
  `3.4.3`) next to every `natives-linux` LWJGL 3.3+ jar, on Linux arm64 only. LWJGL picks
  the jar for the running arch, and 26.4.1 reaches the title screen on arm64 with no other
  change. Unit test: `linux_arm64_natives_from_maven_central`.
- **Java on Linux could come from a CRaC or musl build.** Azul's search answers with the CRaC
  JRE first for Linux aarch64 tarballs (Swoop installed `zulu25...-ca-crac-jre`), and with a
  **musl** JRE first for Linux x64 tarballs (only avoided today because a x64 `.zip` exists
  and is asked for first; a musl Java won't start on glibc distros). The query now asks for
  `crac_supported=false` everywhere and `lib_c_type=glibc` on Linux (checked against the API
  for Java 8/17/21/25 on Linux, macOS and Windows; arm64 now gets `zulu25.38.201-ca-jre`).
  Unit test: `package_query_asks_for_plain_glibc_builds_on_linux`.

## Found, not fixed (added to the gap list in `docs/RELEASE-0.1.md`)

- **`pnpm install` fails on any machine but the author's.** `web/apps/app/package.json` has
  `"@raptr/protocol": "file:../../../../../../Projects/raptr/web/packages/protocol"`, a
  path to a local Raptr checkout (`ERR_PNPM_FS_PACKLIST_IO ... /Projects/raptr/web/packages/protocol`).
  CI's web, rust, a11y and bundle jobs will all fail at `pnpm install`. Worked around here by
  copying that folder (Raptr `fa3bf20b`) to `/Projects/raptr/web/packages/protocol` in
  the container. Needs a real source: vendored into `web/packages`, a git dependency, or a
  published package.
- **Swoop pack 1.20.1 doesn't start.** `swoop-cli pack plan 1.20.1` lists More Culling
  `1.20.1-0.24.6` but not Cloth Config, and Fabric refuses to load: `Mod 'More Culling'
  (moreculling) 1.20.1-0.24.6 requires version 11.0.99 or later of cloth-config, which is
  missing!` Not Linux-specific (same pack on every OS). *Fixed since: mods' own metadata is
  read for required libraries (`libraries.rs`); the pack now has Cloth Config.*
- **26.x hangs when no render backend starts** (see "26.x and Xvfb" below). *Fixed since:
  the launcher's startup watchdog (`startup.rs`) stops it and shows a crash notice.*
- **Linux arm64 for LWJGL 2 vanilla/Forge and for 1.13–1.18** (LWJGL 3.1/3.2) isn't handled; only
  Legacy Fabric 1.8.9 and LWJGL 3.3+ were made to work. Linux on ARM is out of 0.1's scope.

## Notes per area

**1.8.9 on arm64.** Works out of the box: Legacy Fabric's `lwjgl-platform 2.9.4+legacyfabric.18`
natives jar carries `liblwjgl-linux-aarch64.so` and `libopenal-aarch64.so`, and Zulu 8 exists for
linux/aarch64. With `ALSOFT_DRIVERS=null` the bundled aarch64 OpenAL initialises
(`OpenAL initialized.`), so sound should work on a real arm64 desktop. Vanilla or Forge 1.8.9
on arm64 would not: Mojang's `2.9.4-nightly` natives are x86 only, and the LWJGL 2 override
Swoop applies on Apple Silicon is macOS-only.

**Sound.** Both arches log `Could not locate OpenAL library` / `Error starting SoundSystem`
in the container. That's the missing audio device (no PulseAudio/ALSA device in Docker), not
a library problem: forcing OpenAL Soft's null backend makes it start. Not checked with a
real sound card.

**26.x and Xvfb.** 26.4.1 tries Vulkan, then OpenGL through SDL3. Vulkan: the game skips CPU
devices (lavapipe), so `No Vulkan capable devices`. OpenGL: SDL3's GLX path fails with
`Couldn't find matching GLX visual`; Xvfb's GLX offers no sRGB-capable visual at all, which
the game appears to ask for. `SDL_VIDEO_FORCE_EGL=1` (EGL on X11) works on both arches. Real
drivers (Mesa radeonsi/iris, NVIDIA) expose sRGB visuals, so this is expected to be a
headless-only issue, but it's unverified on real hardware. When both backends fail, the game
does not exit: it sat for 10 minutes until killed, so the launcher's crash notice never
appears (gap list).

**Desktop app.** Release build, `.deb` (depends on `libwebkit2gtk-4.1-0, libgtk-3-0`) and
AppImage all build; AppImage bundling needs `APPIMAGE_EXTRACT_AND_RUN=1` inside Docker (no
FUSE). Both the binary and the AppImage start under Xvfb with `dbus-run-session`, draw the
Play screen ("What do you want to play?", news loaded) and fall back to
`$SWOOP_HOME/secrets.json` with the documented one-line notice when there's no Secret
Service. Harmless warnings: AT-SPI bus missing, DRI3 missing (Xvfb), and from the AppImage
`GStreamer element appsink not found`. Without a window manager the window came up 840 px
wide instead of the configured 1120; not checked under a real desktop. The bundle was built
without the `raptr` sidecar (`tauri.sidecar.json`), so the Host tab wasn't exercised.

**Environment quirks (not Swoop bugs).** `pnpm tauri build` runs `beforeBuildCommand` from
`crates/`, outside `web/`, so corepack picks the newest pnpm and then refuses the
`packageManager: pnpm@12.6.0` pin (`ERR_PNPM_BAD_PM_VERSION`). CI installs pnpm with
`pnpm/action-setup`, so it isn't affected; locally, `corepack install -g pnpm@12.6.0` fixes it.

## What wasn't tested

Microsoft sign-in, joining a server, the Host tab, deep links (`swoop://`), the `.deb` installed
with `dpkg` into a desktop session, Fedora, real GPUs, Wayland, audio output, the desktop app on
arm64, versions other than 1.8.9, 1.20.1 and 26.4.1.

## Reproducing

The scripts used are small: an Ubuntu 24.04 image with the packages above and rustup; inside
it, copy the repo (tracked files only), `pnpm install && pnpm --filter @swoop/tokens build &&
pnpm --filter @swoop/app build` in `web/`, `cargo test --workspace --locked`,
`cargo build -p swoop-cli --release`, `scripts/smoke-launcher.sh target/release/swoop-cli`,
then with `Xvfb :99` running and `DISPLAY=:99 LIBGL_ALWAYS_SOFTWARE=1`:
`swoop-cli pack install 1.8.9 && swoop-cli instance play "Swoop 1.8.9" --yes` (and the same for
26.4.1 with `SDL_VIDEO_FORCE_EGL=1`), screenshot with `xwd -root`.
