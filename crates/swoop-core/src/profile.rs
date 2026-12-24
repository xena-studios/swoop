//! The power-user side of an instance: its group, notes, play time, per-instance launch
//! overrides, the account it plays as, and where it came from. Stored flat in
//! `instance.json` next to the basics (see `Instance::profile`), every field optional, so
//! instances made before these existed still load.

use crate::Dirs;
use crate::instance::{self, Instance};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Profile {
    /// The library group it sits in ("Optimized Fabric"); ungrouped when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    /// Total time the game ran, in seconds.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub play_time_secs: u64,
    /// Unix seconds of the last launch.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_played: Option<u64>,
    /// Account to play as: a saved Microsoft account's name, or `offline:<name>`.
    /// The launcher's active account when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub account: Option<String>,
    /// Content (Modrinth project ids) "Update all" leaves alone.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pinned: Vec<String>,
    /// The loader build Swoop picked as the recommended one and keeps using (install.rs). While
    /// `loader_version` is the same, the player hasn't chosen a build themself.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recommended_loader: Option<String>,
    /// The Modrinth modpack it's managed by, so it can be updated.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub modpack: Option<ModpackLink>,
    #[serde(default, skip_serializing_if = "LaunchOverrides::is_empty")]
    pub launch: LaunchOverrides,
}

fn is_zero(n: &u64) -> bool {
    *n == 0
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ModpackLink {
    /// Where the pack comes from: "curseforge", "ftb", "atlauncher" or "technic"; Modrinth
    /// when absent (links made before other providers existed).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider: Option<String>,
    pub project_id: String,
    pub version_id: String,
    pub title: String,
    pub version_number: String,
}

/// Instance settings → Advanced. Everything here is off unless set.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct LaunchOverrides {
    /// A specific `java` binary instead of the one Swoop picks.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub java_path: Option<String>,
    /// A Swoop-managed Java major instead of the one the version asks for.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub java_major: Option<u32>,
    /// `-Xms` in MB.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub memory_min_mb: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window_width: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window_height: Option<u32>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub fullscreen: bool,
    /// Extra environment variables for the game.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub env: BTreeMap<String, String>,
    /// Runs the game through this command, e.g. `gamemoderun`, `prime-run`, `mangohud`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wrapper: Option<String>,
    /// Shell command run before launch; a failure stops the launch.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pre_launch: Option<String>,
    /// Shell command run after the game exits.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub post_exit: Option<String>,
    /// Run the game in this folder instead of the instance folder.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub game_dir: Option<String>,
    /// Name to use when this instance plays offline.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub offline_name: Option<String>,
    /// Open this world on start (Quick Play, 1.20+).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub world: Option<String>,
    /// Open the game window as large as the screen allows (ignored with fullscreen or a size).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub maximized: bool,
    /// Keep the launcher open while this instance runs (`Some(true)`), or close it
    /// (`Some(false)`); the launcher-wide setting when absent. It comes back when the game exits.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keep_launcher_open: Option<bool>,
    /// Open the instance's Console when it starts (keeps the launcher open unless told not to).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub show_console: bool,
    /// Linux: run through Feral GameMode's `gamemoderun` (native.rs).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub gamemode: bool,
    /// Linux: run through `mangohud`.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub mangohud: bool,
    /// Linux: PRIME offload to the discrete GPU.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub discrete_gpu: bool,
    /// Linux, 1.13+: the system's GLFW instead of the one LWJGL ships.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub system_glfw: bool,
    /// Linux, 1.13+: the system's OpenAL instead of the one LWJGL ships.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub system_openal: bool,
    /// Memory comes from Settings → Defaults instead of the instance's own `memory_mb`.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub default_memory: bool,
    /// JVM arguments come from Settings → Defaults instead of the instance's own `jvm_args`.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub default_jvm_args: bool,
}

impl LaunchOverrides {
    pub fn is_empty(&self) -> bool {
        self == &Self::default()
    }

    /// Whether running this instance runs commands of the player's own (they're asked once).
    pub fn runs_commands(&self) -> bool {
        self.wrapper.is_some() || self.pre_launch.is_some() || self.post_exit.is_some()
    }
}

/// The memory (MB) this instance starts with: Settings → Defaults when it uses the default and
/// one is set, else its own.
pub fn memory_mb(inst: &Instance, prefs: &crate::prefs::Prefs) -> u32 {
    match prefs.default_memory_mb {
        Some(mb) if inst.profile.launch.default_memory && mb > 0 => mb,
        _ => inst.memory_mb,
    }
}

/// The extra JVM arguments this instance starts with: Settings → Defaults when it uses the
/// default, else its own.
pub fn jvm_args(inst: &Instance, prefs: &crate::prefs::Prefs) -> Vec<String> {
    if inst.profile.launch.default_jvm_args {
        prefs.default_jvm_args.clone()
    } else {
        inst.jvm_args.clone()
    }
}

/// Instances that have been played, most recent first (the Dock and Game menus list them).
pub fn recent(dirs: &Dirs, limit: usize) -> Vec<Instance> {
    let mut list: Vec<Instance> = instance::list(dirs)
        .unwrap_or_default()
        .into_iter()
        .filter(|i| i.profile.last_played.is_some())
        .collect();
    list.sort_by_key(|i| std::cmp::Reverse(i.profile.last_played));
    list.truncate(limit);
    list
}

pub fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

/// Record a play session: adds to the total and sets "last played". Reads the instance
/// fresh, so changes made while the game ran aren't lost.
pub fn record_session(dirs: &Dirs, name: &str, started: u64, ended: u64) -> Result<Instance> {
    let mut inst = instance::get(dirs, name)?;
    inst.profile.play_time_secs += ended.saturating_sub(started);
    inst.profile.last_played = Some(started);
    instance::save(dirs, &inst)?;
    Ok(inst)
}

/// Copy an instance (worlds, mods, settings) under a new name. Play time starts over.
pub fn duplicate(dirs: &Dirs, from: &str, to: &str) -> Result<Instance> {
    instance::validate_name(to)?;
    let src = instance::get(dirs, from)?;
    let dst_dir = dirs.instance(to.trim());
    if dst_dir.exists() {
        bail!("an instance named {} already exists", to.trim());
    }
    copy_tree(&src.dir(dirs), &dst_dir, &|_| true)?;
    let mut inst = src;
    inst.name = to.trim().to_string();
    inst.created = now_secs();
    inst.profile.play_time_secs = 0;
    inst.profile.last_played = None;
    instance::save(dirs, &inst)?;
    Ok(inst)
}

/// Rename an instance and its folder.
pub fn rename(dirs: &Dirs, from: &str, to: &str) -> Result<Instance> {
    instance::validate_name(to)?;
    let to = to.trim();
    let mut inst = instance::get(dirs, from)?;
    if from == to {
        return Ok(inst);
    }
    let dst = dirs.instance(to);
    // Case-only renames are the same folder on macOS and Windows.
    if dst.exists() && !from.eq_ignore_ascii_case(to) {
        bail!("an instance named {to} already exists");
    }
    std::fs::rename(dirs.instance(from), &dst).context("renaming the instance folder")?;
    inst.name = to.to_string();
    instance::save(dirs, &inst)?;
    // What's kept by name outside the folder follows it.
    crate::carryover::rename_in_links(dirs, from, to)?;
    rename_approval(dirs, from, Some(to))?;
    Ok(inst)
}

/// After an instance is deleted: drop what was kept about it by name outside its folder
/// (its linked-settings group, its approved commands), so a new instance that takes the
/// name starts clean.
pub fn forget(dirs: &Dirs, name: &str) -> Result<()> {
    crate::carryover::unlink(dirs, name)?;
    rename_approval(dirs, name, None)
}

/// The commands the player approved per instance (the app's `approve_commands`).
pub const APPROVED_COMMANDS: &str = "approved-commands.json";

/// Move an instance's approval to its new name, or drop it (`to: None`).
fn rename_approval(dirs: &Dirs, from: &str, to: Option<&str>) -> Result<()> {
    let path = dirs.root.join(APPROVED_COMMANDS);
    let Ok(bytes) = std::fs::read(&path) else {
        return Ok(());
    };
    let Ok(mut v) = serde_json::from_slice::<serde_json::Value>(&bytes) else {
        return Ok(());
    };
    let Some(map) = v.get_mut("approved").and_then(|a| a.as_object_mut()) else {
        return Ok(());
    };
    let Some(fp) = map.remove(from) else {
        return Ok(());
    };
    if let Some(to) = to {
        map.insert(to.to_string(), fp);
    }
    crate::net::write_atomic(&path, &serde_json::to_vec_pretty(&v)?)
}

/// Copy a folder tree, skipping entries `keep` rejects (given the path relative to `from`).
/// Symlinks are skipped: an instance never needs them, and following them could escape.
pub fn copy_tree(from: &Path, to: &Path, keep: &dyn Fn(&Path) -> bool) -> Result<u64> {
    let mut copied = 0;
    let mut stack = vec![from.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let rel = dir.strip_prefix(from).unwrap_or(Path::new(""));
        std::fs::create_dir_all(to.join(rel))?;
        for entry in std::fs::read_dir(&dir)
            .with_context(|| format!("reading {}", dir.display()))?
            .flatten()
        {
            let path = entry.path();
            let rel = path.strip_prefix(from).unwrap_or(&path).to_path_buf();
            if !keep(&rel) {
                continue;
            }
            let ft = entry.file_type()?;
            if ft.is_dir() {
                stack.push(path);
            } else if ft.is_file() {
                std::fs::copy(&path, to.join(&rel))
                    .with_context(|| format!("copying {}", path.display()))?;
                copied += 1;
            }
        }
    }
    Ok(copied)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Loader;

    fn temp(tag: &str) -> Dirs {
        let root = std::env::temp_dir().join(format!("swoop-profile-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        Dirs { root }
    }

    #[test]
    fn play_time_adds_up() {
        let dirs = temp("play");
        instance::create(&dirs, &Instance::new("A", "1.8.9", Loader::LegacyFabric)).unwrap();
        record_session(&dirs, "A", 1_000, 1_090).unwrap();
        let inst = record_session(&dirs, "A", 2_000, 2_030).unwrap();
        assert_eq!(inst.profile.play_time_secs, 120);
        assert_eq!(inst.profile.last_played, Some(2_000));
        // A clock that went backwards adds nothing.
        let inst = record_session(&dirs, "A", 5_000, 4_000).unwrap();
        assert_eq!(inst.profile.play_time_secs, 120);
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn duplicate_and_rename() {
        let dirs = temp("dup");
        let mut a = Instance::new("A", "26.4", Loader::Fabric);
        a.profile.group = Some("Mine".into());
        a.profile.play_time_secs = 50;
        instance::create(&dirs, &a).unwrap();
        std::fs::create_dir_all(dirs.instance("A").join("saves/World")).unwrap();
        std::fs::write(dirs.instance("A").join("saves/World/level.dat"), b"x").unwrap();

        let b = duplicate(&dirs, "A", "B").unwrap();
        assert_eq!(b.profile.group.as_deref(), Some("Mine"));
        assert_eq!(b.profile.play_time_secs, 0);
        assert!(dirs.instance("B").join("saves/World/level.dat").is_file());
        assert!(duplicate(&dirs, "A", "B").is_err(), "names stay unique");

        // Linked settings and approved commands follow a rename and go on delete.
        let sync: crate::carryover::Sync =
            serde_json::from_str("{}").expect("Sync has defaults for every field");
        crate::carryover::link_instances(&dirs, "A", "B", &sync).unwrap();
        std::fs::write(
            dirs.root.join(APPROVED_COMMANDS),
            r#"{"approved":{"B":"fp","A":"fa"}}"#,
        )
        .unwrap();

        let c = rename(&dirs, "B", "C").unwrap();
        assert_eq!(c.name, "C");
        assert_eq!(
            crate::carryover::link_of(&dirs, "C").unwrap().instances,
            ["A", "C"]
        );
        assert!(crate::carryover::link_of(&dirs, "B").is_none());
        let approved = std::fs::read_to_string(dirs.root.join(APPROVED_COMMANDS)).unwrap();
        assert!(approved.contains("\"C\"") && !approved.contains("\"B\""));
        forget(&dirs, "C").unwrap();
        assert!(crate::carryover::link_of(&dirs, "A").is_none());
        let approved = std::fs::read_to_string(dirs.root.join(APPROVED_COMMANDS)).unwrap();
        assert!(!approved.contains("\"C\"") && approved.contains("\"A\""));
        assert!(!dirs.instance("B").exists());
        assert_eq!(instance::get(&dirs, "C").unwrap().name, "C");
        assert!(rename(&dirs, "C", "A").is_err());
        assert!(rename(&dirs, "C", "../x").is_err());
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn defaults_apply_only_when_chosen() {
        let mut inst = Instance::new("A", "1.8.9", Loader::LegacyFabric);
        inst.memory_mb = 3072;
        inst.jvm_args = vec!["-Down=1".into()];
        let mut prefs = crate::prefs::Prefs::default();
        assert_eq!(memory_mb(&inst, &prefs), 3072);
        prefs.default_memory_mb = Some(6144);
        prefs.default_jvm_args = vec!["-Dglobal=1".into()];
        // Existing instances keep their own until they choose the default.
        assert_eq!(memory_mb(&inst, &prefs), 3072);
        assert_eq!(jvm_args(&inst, &prefs), ["-Down=1"]);
        inst.profile.launch.default_memory = true;
        inst.profile.launch.default_jvm_args = true;
        assert_eq!(memory_mb(&inst, &prefs), 6144);
        assert_eq!(jvm_args(&inst, &prefs), ["-Dglobal=1"]);
        // A default that was cleared falls back to the instance's own.
        prefs.default_memory_mb = None;
        assert_eq!(memory_mb(&inst, &prefs), 3072);
    }

    #[test]
    fn recent_is_newest_played_first() {
        let dirs = temp("recent");
        for (name, played) in [("A", Some(10)), ("B", None), ("C", Some(30))] {
            let mut i = Instance::new(name, "1.8.9", Loader::LegacyFabric);
            i.profile.last_played = played;
            instance::create(&dirs, &i).unwrap();
        }
        let names: Vec<_> = recent(&dirs, 5).into_iter().map(|i| i.name).collect();
        assert_eq!(names, ["C", "A"]);
        assert_eq!(recent(&dirs, 1).len(), 1);
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn old_instances_load_with_empty_profile() {
        let old = r#"{"name":"Old","game_version":"1.8.9","loader":"legacy-fabric","memory_mb":2048,"created":1}"#;
        let inst: Instance = serde_json::from_str(old).unwrap();
        assert_eq!(inst.profile, Profile::default());
        // And an empty profile writes nothing extra.
        let json = serde_json::to_string(&inst).unwrap();
        assert!(!json.contains("launch") && !json.contains("play_time"));
    }
}
