//! Launcher-wide preferences that the core honours (`$SWOOP_HOME/prefs.json`): showing
//! advanced options, download concurrency, a proxy, the default Java per major version,
//! and moving the data folder.

use crate::{Dirs, Event, Reporter, settings};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

pub const DEFAULT_PARALLEL_DOWNLOADS: usize = 32;
const FILE: &str = "prefs.json";
/// In the default data folder, pointing at the data folder in use when it was moved.
const LOCATION_FILE: &str = "location.json";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Prefs {
    /// Show extra columns, menus and controls everywhere (off by default).
    #[serde(default)]
    pub show_advanced: bool,
    /// Downloads at once; Swoop's default when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parallel_downloads: Option<usize>,
    /// `http://host:port`, `https://…` or `socks5://…` for every request Swoop makes.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proxy: Option<String>,
    /// Java to use for each major version ("8" → path), instead of Swoop's own.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub java_defaults: BTreeMap<String, String>,
    /// Settings → "Add Swoop Core to new modpacks"; on when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub swoop_core_in_modpacks: Option<bool>,
    /// The startup watchdog's patience (`startup.rs`): seconds with nothing new in the game's
    /// log before its first frame. 0 turns it off; Swoop's default when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub startup_stall_secs: Option<u64>,
    /// Settings → Modpacks (advanced): the player's own CurseForge API key, used straight
    /// with CurseForge instead of Swoop's proxy (modpacks/curseforge.rs).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub curseforge_key: Option<String>,
    /// Settings → Defaults: memory (MB) for instances that use the default.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_memory_mb: Option<u32>,
    /// Settings → Defaults: extra JVM arguments for instances that use the default.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub default_jvm_args: Vec<String>,
}

impl Prefs {
    pub fn load(dirs: &Dirs) -> Self {
        settings::read_fields(&settings::load_map(dirs, FILE))
    }

    /// Read, change and save the preferences, and return them. Like `settings.json`: one
    /// change at a time across the app and the CLI, and a value that can't be read costs only
    /// itself and stays in the file.
    pub fn update(dirs: &Dirs, change: impl FnOnce(&mut Self) -> Result<()>) -> Result<Self> {
        settings::update_file(dirs, FILE, settings::read_fields, |p: &mut Self| {
            let proxy = p.proxy.clone();
            change(p)?;
            match &p.proxy {
                Some(new) if proxy.as_ref() != Some(new) => check_proxy(new),
                _ => Ok(()),
            }
        })
    }

    /// Whether new Modrinth/imported modpack instances get Swoop Core (on by default).
    pub fn core_in_modpacks(&self) -> bool {
        self.swoop_core_in_modpacks.unwrap_or(true)
    }

    pub fn startup_limits(&self) -> crate::startup::Limits {
        let mut l = crate::startup::Limits::default();
        if let Some(secs) = self.startup_stall_secs {
            l.stall = std::time::Duration::from_secs(secs);
        }
        l
    }

    pub fn parallel(&self) -> usize {
        self.parallel_downloads
            .filter(|n| (1..=128).contains(n))
            .unwrap_or(DEFAULT_PARALLEL_DOWNLOADS)
    }

    /// The player's chosen Java for a major version, if it still exists.
    pub fn java_for(&self, major: u32) -> Option<PathBuf> {
        self.java_defaults
            .get(&major.to_string())
            .map(PathBuf::from)
            .filter(|p| p.is_file())
    }
}

pub fn check_proxy(p: &str) -> Result<()> {
    let p = p.trim();
    if p.is_empty() {
        return Ok(());
    }
    let ok = ["http://", "https://", "socks5://", "socks5h://"]
        .iter()
        .any(|s| p.starts_with(s));
    if !ok || reqwest::Proxy::all(p).is_err() {
        bail!("a proxy looks like http://host:port, https://host:port or socks5://host:port");
    }
    Ok(())
}

// ---------- the data folder ----------

#[derive(Serialize, Deserialize)]
struct Location {
    path: String,
}

/// Where Swoop's data lives when no `SWOOP_HOME` is set: the default folder, unless it was
/// moved (then `location.json` in the default folder says where).
pub fn data_root(default: &Path) -> PathBuf {
    std::fs::read(default.join(LOCATION_FILE))
        .ok()
        .and_then(|b| serde_json::from_slice::<Location>(&b).ok())
        .map(|l| PathBuf::from(l.path))
        .filter(|p| p.is_dir())
        .unwrap_or_else(|| default.to_path_buf())
}

/// Move all of Swoop's data to `to` (which must be empty or missing), then point the
/// default folder at it. Copies first and deletes the old files only once everything
/// copied, so an interrupted move loses nothing. `default` is the OS default folder.
pub fn move_data(from: &Path, to: &Path, default: &Path, report: &Reporter) -> Result<()> {
    // Compared as real paths: `..`, symlinks and a different spelling of the same folder
    // mustn't slip past the checks below.
    let (from, to, default) = (&resolve(from), &resolve(to), &resolve(default));
    if to.starts_with(from) {
        bail!("the new folder can't be inside the current one");
    }
    if from.starts_with(to) && to != default {
        bail!("the new folder can't contain the current one");
    }
    if to.exists() && std::fs::read_dir(to)?.next().is_some() && to != default {
        bail!("{} isn't empty; pick an empty or new folder", to.display());
    }
    let files = count_files(from);
    report(Event::Stage("Moving Swoop's data".into()));
    let done = std::sync::atomic::AtomicUsize::new(0);
    copy_with_progress(from, to, &|| {
        let n = done.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1;
        if n.is_multiple_of(64) || n == files {
            report(Event::Progress {
                done: n,
                total: files,
            });
        }
    })?;
    // Point the default folder at the new place (or clear the pointer when moving back).
    if to == default {
        let _ = std::fs::remove_file(default.join(LOCATION_FILE));
    } else {
        std::fs::create_dir_all(default)?;
        crate::net::write_atomic(
            &default.join(LOCATION_FILE),
            &serde_json::to_vec(&Location {
                path: to.to_string_lossy().into_owned(),
            })?,
        )?;
    }
    // Now remove the old copy (keeping the pointer if the old place is the default).
    for entry in std::fs::read_dir(from)?.flatten() {
        if from == default && entry.file_name() == LOCATION_FILE {
            continue;
        }
        let p = entry.path();
        let _ = if p.is_dir() {
            std::fs::remove_dir_all(&p)
        } else {
            std::fs::remove_file(&p)
        };
    }
    if from != default {
        let _ = std::fs::remove_dir(from);
    }
    Ok(())
}

/// `path` with symlinks and `.`/`..` resolved. A folder that doesn't exist yet is resolved
/// through its nearest existing parent.
fn resolve(path: &Path) -> PathBuf {
    if let Ok(p) = path.canonicalize() {
        return p;
    }
    match (path.parent(), path.file_name()) {
        (Some(parent), Some(name)) if parent != path => resolve(parent).join(name),
        _ => std::path::absolute(path).unwrap_or_else(|_| path.to_path_buf()),
    }
}

fn count_files(dir: &Path) -> usize {
    let mut n = 0;
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            match e.file_type() {
                Ok(t) if t.is_dir() => stack.push(e.path()),
                Ok(t) if t.is_file() => n += 1,
                _ => {}
            }
        }
    }
    n
}

fn copy_with_progress(from: &Path, to: &Path, tick: &dyn Fn()) -> Result<()> {
    let mut stack = vec![from.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let rel = dir.strip_prefix(from).unwrap_or(Path::new(""));
        std::fs::create_dir_all(to.join(rel))?;
        for e in std::fs::read_dir(&dir)?.flatten() {
            let p = e.path();
            let rel = p.strip_prefix(from).unwrap_or(&p);
            if rel == Path::new(LOCATION_FILE) {
                continue;
            }
            let t = e.file_type()?;
            if t.is_dir() {
                stack.push(p);
            } else if t.is_file() {
                std::fs::copy(&p, to.join(rel))
                    .with_context(|| format!("copying {}", p.display()))?;
                tick();
            } else if t.is_symlink() {
                #[cfg(unix)]
                if let Ok(target) = std::fs::read_link(&p) {
                    let _ = std::os::unix::fs::symlink(target, to.join(rel));
                }
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prefs_round_trip_and_limits() {
        let root = std::env::temp_dir().join(format!("swoop-prefs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs { root: root.clone() };
        assert_eq!(Prefs::load(&dirs), Prefs::default());
        assert_eq!(Prefs::default().parallel(), DEFAULT_PARALLEL_DOWNLOADS);
        let p = Prefs::update(&dirs, |p| {
            p.show_advanced = true;
            p.parallel_downloads = Some(4);
            Ok(())
        })
        .unwrap();
        assert_eq!(Prefs::load(&dirs), p);
        assert_eq!(p.parallel(), 4);
        let set = |n, proxy: &str| {
            Prefs::update(&dirs, |p| {
                p.parallel_downloads = Some(n);
                p.proxy = Some(proxy.into());
                Ok(())
            })
        };
        assert!(set(8, "ftp://nope").is_err());
        assert_eq!(Prefs::load(&dirs), p, "nothing of it is saved");
        let p = set(0, "socks5://127.0.0.1:1080").unwrap();
        assert_eq!(p.parallel(), DEFAULT_PARALLEL_DOWNLOADS);
        assert_eq!(Prefs::load(&dirs), p);
        // Cleared is gone from the file, not written as empty.
        Prefs::update(&dirs, |p| {
            p.proxy = None;
            Ok(())
        })
        .unwrap();
        let text = std::fs::read_to_string(root.join(FILE)).unwrap();
        assert!(!text.contains("proxy"), "{text}");
        assert_eq!(Prefs::load(&dirs).proxy, None);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_bad_value_costs_only_itself() {
        let dirs = Dirs {
            root: crate::net::tests::temp("prefs-bad"),
        };
        let file = dirs.root.join(FILE);
        std::fs::write(
            &file,
            r#"{"parallel_downloads":"many","proxy":"http://p:1","java_defaults":{"8":"/j"},"later":1}"#,
        )
        .unwrap();
        let p = Prefs::load(&dirs);
        assert_eq!(p.parallel_downloads, None);
        assert_eq!(p.proxy.as_deref(), Some("http://p:1"));
        assert_eq!(p.java_defaults["8"], "/j");
        let advanced = |p: &mut Prefs| {
            p.show_advanced = true;
            Ok(())
        };
        Prefs::update(&dirs, advanced).unwrap();
        let v: serde_json::Value = serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
        assert_eq!(v["parallel_downloads"], "many");
        assert_eq!(
            (&v["later"], &v["show_advanced"]),
            (&1.into(), &true.into())
        );

        std::fs::write(&file, "{\"proxy\": ").unwrap();
        assert_eq!(Prefs::load(&dirs), Prefs::default());
        Prefs::update(&dirs, advanced).unwrap();
        assert!(Prefs::load(&dirs).show_advanced);
        let kept = std::fs::read_to_string(dirs.root.join("prefs.json.bad")).unwrap();
        assert_eq!(kept, "{\"proxy\": ");
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    /// The app and the CLI changing different things at once keep each other's.
    #[test]
    fn changes_at_the_same_time_are_all_kept() {
        let dirs = Dirs {
            root: crate::net::tests::temp("prefs-race"),
        };
        std::thread::scope(|scope| {
            for i in 0..8 {
                let dirs = &dirs;
                scope.spawn(move || {
                    Prefs::update(dirs, |p| {
                        p.java_defaults.insert(i.to_string(), "/j".into());
                        Ok(())
                    })
                    .unwrap();
                });
            }
        });
        assert_eq!(Prefs::load(&dirs).java_defaults.len(), 8);
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn moving_data_and_back() {
        let base = std::env::temp_dir().join(format!("swoop-move-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let default = base.join("Swoop");
        let elsewhere = base.join("Games/Swoop");
        std::fs::create_dir_all(default.join("instances/A/saves")).unwrap();
        std::fs::write(default.join("instances/A/saves/level.dat"), b"x").unwrap();
        std::fs::write(default.join("prefs.json"), b"{}").unwrap();
        let quiet = crate::silent();

        move_data(&default, &elsewhere, &default, &quiet).unwrap();
        // Stored as the real path (the temp folder may sit behind a symlink).
        assert_eq!(data_root(&default), elsewhere.canonicalize().unwrap());
        assert!(elsewhere.join("instances/A/saves/level.dat").is_file());
        assert!(!default.join("instances").exists(), "old copy removed");
        assert!(move_data(&elsewhere, &elsewhere.join("inner"), &default, &quiet).is_err());
        // The same check through `..`.
        std::fs::create_dir_all(base.join("Games/Other")).unwrap();
        let sneaky = base.join("Games/Other/../Swoop/inner");
        assert!(move_data(&elsewhere, &sneaky, &default, &quiet).is_err());

        move_data(&elsewhere, &default, &default, &quiet).unwrap();
        assert_eq!(data_root(&default), default);
        assert!(default.join("instances/A/saves/level.dat").is_file());
        let _ = std::fs::remove_dir_all(&base);
    }
}
