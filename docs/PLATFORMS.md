# Platforms

Swoop runs on macOS, Windows and Linux, laid out as Raptr's PLATFORMS.md is. The launcher
engine (`swoop-core`) is the same everywhere; what differs is how each OS ships Java and
the game's native libraries.

**Windows and Linux are early in 0.1.** CI builds and tests them, and Linux has had one real
run in containers ([linux-test.md](linux-test.md)), but the app hasn't been used on real
Windows machines or a Linux desktop yet ([OWNER-TODO](OWNER-TODO.md), "Things only a person
can check").

## At a glance

| | macOS 12.3+ | Windows 10 / 11 | Linux x64 |
|---|---|---|---|
| Installer | `.dmg` (Apple Silicon and Intel) | `.exe` (NSIS, per user, no admin) | `.deb`, `.AppImage` |
| Every Minecraft version | ✓, natively on Apple Silicon | ✓ | ✓ |
| Swoop's mods (1.7.10 and newer) | ✓ | ✓ | ✓ |
| Host (Raptr's engine inside the app) | ✓ | ✓ | ✓ |
| `swoop://` invite links | ✓ | ✓ | ✓ |

Linux on arm64 works for Legacy Fabric 1.8.9 and for versions on LWJGL 3.3+ (1.19 and
newer); other versions there are outside 0.1 ([linux-test.md](linux-test.md)).

## Where your data lives

| OS | Folder |
|---|---|
| macOS | `~/Library/Application Support/Swoop` |
| Windows | `%APPDATA%\Swoop` |
| Linux | `$XDG_DATA_HOME/Swoop` (usually `~/.local/share/Swoop`) |

`SWOOP_HOME` overrides it on every OS. Settings → Storage can move
the data folder elsewhere. On Windows the app itself is installed per user by
Tauri's installer; data has its own folder, so updating or uninstalling the app never
touches it.

## Requirements

**Everywhere**
- Nothing to install for Minecraft: Swoop downloads the Java each version needs (Azul Zulu,
  into `java/zulu-<major>` in the data folder) and checks it against its checksum. A Java
  you installed yourself can be picked per instance.
- A Microsoft account that owns Minecraft: Java Edition, for online play.

**macOS**
- Apple Silicon runs every version natively, old ones included: Swoop swaps in arm64 LWJGL
  natives where Mojang's are Intel-only. A small Java agent (`mods/swoop-agent`) fixes what
  that leaves: the window icon crash on 1.13 to 1.16, and the swapped colours and shifted
  picture up to 1.5.2, which drew inside a Java window.
- Releases are signed with a Developer ID and notarised, the app and the `.dmg` both
  (release.yml checks them with Gatekeeper). Builds without the Developer ID, such as dry
  runs and local builds, are ad-hoc signed: their first open needs System Settings →
  Privacy & Security → Open Anyway. "Damaged" means quarantined:
  `xattr -cr /Applications/Swoop.app`.

**Windows**
- WebView2 comes with Windows 10 and 11.
- Unsigned builds trigger SmartScreen ("More info" → "Run anyway").
- Hosting: Windows Defender Firewall asks the first time a server listens on a port; allow
  it on private networks so friends on your network can join.

**Linux**
- WebKitGTK 4.1 and GTK 3, X11 or Wayland. The `.deb` pulls them in; the AppImage bundles
  them and needs `libfuse2` (or run it with `--appimage-extract-and-run`).
- Without a Secret Service (GNOME Keyring, KWallet), sign-in tokens fall back to
  `secrets.json` in the data folder, readable only by you; the app says so once.
- Minecraft 26.x needs working Vulkan or OpenGL drivers.

## Building from source

The same everywhere: [CONTRIBUTING.md](../CONTRIBUTING.md#setup) has the setup per OS.
Installers: `pnpm --dir web tauri build`; the release workflow's builds are described in
[RELEASING.md](RELEASING.md).
