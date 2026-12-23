//! Performance and native-library switches for an instance (Instance settings → Advanced →
//! Performance), the ones Prism Launcher has: Feral GameMode, MangoHud, the discrete GPU, and
//! the system's own GLFW and OpenAL. They're Linux features; [`compose`] turns the switches
//! into a wrapper prefix, environment and JVM options for what this computer has ([`Host`]),
//! and says in words why any of them didn't apply.

use crate::profile::LaunchOverrides;
use std::path::{Path, PathBuf};

/// What this computer offers the switches. [`Host::detect`] fills it in; tests build their own.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Host {
    /// GameMode, MangoHud, PRIME offload and system libraries are Linux things.
    pub linux: bool,
    /// The NVIDIA driver is loaded (its PRIME offload variables would break other drivers).
    pub nvidia: bool,
    pub gamemoderun: Option<PathBuf>,
    pub mangohud: Option<PathBuf>,
    /// The system's `libglfw.so`.
    pub glfw: Option<PathBuf>,
    /// The system's `libopenal.so`.
    pub openal: Option<PathBuf>,
    /// The screen's usable size, for "Start maximised". Unknown from the CLI.
    pub screen: Option<(u32, u32)>,
}

impl Host {
    /// Look around this computer. Cheap: a few file checks, no processes.
    pub fn detect() -> Self {
        if !cfg!(target_os = "linux") {
            return Self::default();
        }
        Self {
            linux: true,
            nvidia: Path::new("/proc/driver/nvidia/version").exists(),
            gamemoderun: find_program("gamemoderun"),
            mangohud: find_program("mangohud"),
            glfw: find_library(&["libglfw.so.3", "libglfw.so"]),
            openal: find_library(&["libopenal.so.1", "libopenal.so"]),
            screen: None,
        }
    }
}

/// What the switches add to a launch.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Native {
    /// Programs the game runs through, outermost first, before the player's own wrapper.
    pub wrapper: Vec<String>,
    /// Set before the player's own variables, so theirs win.
    pub env: Vec<(String, String)>,
    /// JVM options, before the main class.
    pub jvm: Vec<String>,
    /// Switches that couldn't apply, in words for the log.
    pub notes: Vec<String>,
}

/// Turn an instance's switches into launch changes. `user_wrapper` is the player's own wrapper
/// command (a tool already in it isn't added twice); `lwjgl3` says whether this version uses
/// LWJGL 3 (Minecraft 1.13+), which is what reads the GLFW and OpenAL library options.
pub fn compose(o: &LaunchOverrides, host: &Host, user_wrapper: &[String], lwjgl3: bool) -> Native {
    let mut out = Native::default();
    let in_wrapper = |tool: &str| {
        user_wrapper.iter().any(|w| {
            Path::new(w)
                .file_name()
                .is_some_and(|n| n.to_string_lossy() == tool)
        })
    };
    let linux_only = |what: &str, notes: &mut Vec<String>| {
        notes.push(format!("{what} works on Linux only, so it's off here."));
    };

    if o.gamemode {
        if !host.linux {
            linux_only("GameMode", &mut out.notes);
        } else if in_wrapper("gamemoderun") {
            // Already in the player's wrapper.
        } else if let Some(p) = &host.gamemoderun {
            out.wrapper.push(path_str(p));
        } else {
            out.notes.push(
                "GameMode isn't installed (no gamemoderun found), so the game runs without it."
                    .into(),
            );
        }
    }
    if o.mangohud {
        if !host.linux {
            linux_only("MangoHud", &mut out.notes);
        } else if in_wrapper("mangohud") {
            // Already in the player's wrapper.
        } else if let Some(p) = &host.mangohud {
            out.wrapper.push(path_str(p));
        } else {
            out.notes.push(
                "MangoHud isn't installed (no mangohud found), so the game runs without it.".into(),
            );
        }
    }
    if o.discrete_gpu {
        if !host.linux {
            out.notes.push(
                "\"Use the discrete GPU\" only does something on Linux. On Windows pick the GPU in \
                 Settings → Display → Graphics; macOS switches by itself."
                    .into(),
            );
        } else {
            // Mesa's PRIME offload; NVIDIA's own when its driver is loaded (what prime-run sets).
            out.env.push(("DRI_PRIME".into(), "1".into()));
            if host.nvidia {
                for (k, v) in [
                    ("__NV_PRIME_RENDER_OFFLOAD", "1"),
                    ("__VK_LAYER_NV_optimus", "NVIDIA_only"),
                    ("__GLX_VENDOR_LIBRARY_NAME", "nvidia"),
                ] {
                    out.env.push((k.into(), v.into()));
                }
            }
        }
    }
    for (on, what, lib, prop) in [
        (o.system_glfw, "GLFW", &host.glfw, "org.lwjgl.glfw.libname"),
        (
            o.system_openal,
            "OpenAL",
            &host.openal,
            "org.lwjgl.openal.libname",
        ),
    ] {
        if !on {
            continue;
        }
        if !host.linux {
            linux_only(&format!("Using the system's {what}"), &mut out.notes);
        } else if !lwjgl3 {
            out.notes.push(format!(
                "Using the system's {what} needs Minecraft 1.13 or newer, so the game's own is used."
            ));
        } else if let Some(p) = lib {
            out.jvm.push(format!("-D{prop}={}", path_str(p)));
        } else {
            out.notes.push(format!(
                "No {what} library was found on this computer, so the game's own is used."
            ));
        }
    }
    out
}

/// Whether a launch's classpath has LWJGL 3 (it has GLFW; LWJGL 2 doesn't).
pub fn uses_lwjgl3(args: &[String]) -> bool {
    args.iter().any(|a| a.contains("lwjgl-glfw"))
}

fn find_program(name: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path)
        .map(|d| d.join(name))
        .find(|p| p.is_file())
}

const LIB_DIRS: &[&str] = &[
    "/usr/lib/x86_64-linux-gnu",
    "/usr/lib/aarch64-linux-gnu",
    "/usr/lib64",
    "/usr/lib",
    "/usr/local/lib",
    "/run/current-system/sw/lib",
];

fn find_library(names: &[&str]) -> Option<PathBuf> {
    LIB_DIRS
        .iter()
        .flat_map(|d| names.iter().map(move |n| Path::new(d).join(n)))
        .find(|p| p.exists())
}

fn path_str(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn linux() -> Host {
        Host {
            linux: true,
            nvidia: false,
            gamemoderun: Some("/usr/bin/gamemoderun".into()),
            mangohud: Some("/usr/bin/mangohud".into()),
            glfw: Some("/usr/lib/libglfw.so.3".into()),
            openal: Some("/usr/lib/libopenal.so.1".into()),
            screen: None,
        }
    }

    fn all_on() -> LaunchOverrides {
        LaunchOverrides {
            gamemode: true,
            mangohud: true,
            discrete_gpu: true,
            system_glfw: true,
            system_openal: true,
            ..Default::default()
        }
    }

    #[test]
    fn off_adds_nothing() {
        assert_eq!(
            compose(&LaunchOverrides::default(), &linux(), &[], true),
            Native::default()
        );
    }

    #[test]
    fn linux_with_everything() {
        let n = compose(&all_on(), &linux(), &[], true);
        assert_eq!(n.wrapper, ["/usr/bin/gamemoderun", "/usr/bin/mangohud"]);
        assert_eq!(n.env, [("DRI_PRIME".to_string(), "1".to_string())]);
        assert_eq!(
            n.jvm,
            [
                "-Dorg.lwjgl.glfw.libname=/usr/lib/libglfw.so.3",
                "-Dorg.lwjgl.openal.libname=/usr/lib/libopenal.so.1"
            ]
        );
        assert!(n.notes.is_empty());

        let nvidia = Host {
            nvidia: true,
            ..linux()
        };
        let n = compose(&all_on(), &nvidia, &[], true);
        assert!(
            n.env
                .iter()
                .any(|(k, v)| k == "__GLX_VENDOR_LIBRARY_NAME" && v == "nvidia")
        );
    }

    #[test]
    fn missing_tools_and_old_versions_are_noted() {
        let bare = Host {
            linux: true,
            ..Default::default()
        };
        let n = compose(&all_on(), &bare, &[], true);
        assert!(n.wrapper.is_empty() && n.jvm.is_empty());
        assert_eq!(n.notes.len(), 4, "{:?}", n.notes);
        // LWJGL 2 (1.12 and older) can't load the system's libraries this way.
        let n = compose(&all_on(), &linux(), &[], false);
        assert!(n.jvm.is_empty());
        assert_eq!(n.notes.len(), 2);
    }

    #[test]
    fn not_twice_when_already_in_the_wrapper() {
        let user = vec!["/usr/bin/gamemoderun".to_string(), "nice".to_string()];
        let n = compose(&all_on(), &linux(), &user, true);
        assert_eq!(n.wrapper, ["/usr/bin/mangohud"]);
    }

    #[test]
    fn other_systems_explain() {
        let n = compose(&all_on(), &Host::default(), &[], true);
        assert!(n.wrapper.is_empty() && n.env.is_empty() && n.jvm.is_empty());
        assert_eq!(n.notes.len(), 5);
        assert!(n.notes.iter().all(|m| m.contains("Linux")));
    }

    #[test]
    fn lwjgl_version_from_classpath() {
        assert!(uses_lwjgl3(&[
            "-cp".into(),
            "/l/org/lwjgl/lwjgl-glfw/3.3.3/lwjgl-glfw-3.3.3.jar:/x.jar".into()
        ]));
        assert!(!uses_lwjgl3(&[
            "-cp".into(),
            "/l/org/lwjgl/lwjgl/lwjgl/2.9.4/lwjgl-2.9.4.jar".into()
        ]));
    }
}
