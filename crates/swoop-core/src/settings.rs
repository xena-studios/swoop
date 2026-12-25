//! The launcher's own settings (`settings.json`) and the commands the player has allowed
//! instances to run (`approved-commands.json`), shared by the app and the CLI.
//!
//! A value this version doesn't know (a newer Swoop's update channel, a hand edit) falls
//! back to its default by itself and stays in the file until the player changes it. Changes
//! go through [`update`], one at a time across the app and the CLI.

use crate::Dirs;
use crate::instance::Instance;
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::fs::File;

const FILE: &str = "settings.json";
const RECENT_SERVERS: usize = 8;

/// Which update manifest the app follows.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Channel {
    #[default]
    Stable,
    Beta,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub offline_name: String,
    /// Saved Microsoft account to play as; offline when `None`.
    pub active_account: Option<String>,
    /// Servers joined from Swoop, newest first.
    pub recent_servers: Vec<String>,
    /// Discord presence is on unless turned off (so a missing key means on).
    pub discord_off: bool,
    /// Hide the server address from Discord presence.
    pub discord_hide_server: bool,
    /// Close the launcher window while a game runs, to give the game its memory (by default it
    /// stays, on the game's page).
    pub close_launcher: bool,
    pub update_channel: Channel,
    /// Settings → Appearance: "system" (empty), "dark" or "light". The page keeps its own copy
    /// to draw without a flash; this one colours the window before the page loads.
    pub theme: String,
}

impl Settings {
    fn from_map(raw: &Map<String, Value>) -> Self {
        let mut s: Settings = read_fields(raw);
        if s.offline_name.trim().is_empty() {
            s.offline_name = "Player".into();
        }
        s
    }

    /// Moves `address` to the front of the recent servers.
    pub fn remember_server(&mut self, address: &str) {
        self.recent_servers
            .retain(|a| !a.eq_ignore_ascii_case(address));
        self.recent_servers.insert(0, address.to_string());
        self.recent_servers.truncate(RECENT_SERVERS);
    }
}

/// The settings; defaults for whatever is missing or can't be read.
pub fn load(dirs: &Dirs) -> Settings {
    Settings::from_map(&load_map(dirs, FILE))
}

/// Read, change and save the settings, and return them (see [`update_file`]).
pub fn update(dirs: &Dirs, change: impl FnOnce(&mut Settings)) -> Result<Settings> {
    update_file(dirs, FILE, Settings::from_map, |s| {
        change(s);
        Ok(())
    })
}

// ---------- a file of settings (this one and prefs.json) ----------

/// A settings file as it is; empty when it's missing or can't be read.
pub(crate) fn load_map(dirs: &Dirs, file: &str) -> Map<String, Value> {
    std::fs::read(dirs.root.join(file))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

/// Each field read by itself, so one that can't be read costs only that field.
pub(crate) fn read_fields<T: DeserializeOwned + Default>(raw: &Map<String, Value>) -> T {
    let good: Map<String, Value> = raw
        .iter()
        .filter(|(k, v)| {
            let one = Map::from_iter([((*k).clone(), (*v).clone())]);
            serde_json::from_value::<T>(Value::Object(one)).is_ok()
        })
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect();
    serde_json::from_value(Value::Object(good)).unwrap_or_default()
}

fn to_map<T: Serialize>(settings: &T) -> Result<Map<String, Value>> {
    match serde_json::to_value(settings)? {
        Value::Object(m) => Ok(m),
        _ => anyhow::bail!("settings aren't an object"),
    }
}

/// Read, change and save a settings file, one at a time across the app and the CLI. Only what
/// `change` changed is written; everything else in the file stays as it was, and so does the
/// whole file when `change` fails. A file that can't be read at all is kept as `<file>.bad`.
pub(crate) fn update_file<T: Serialize>(
    dirs: &Dirs,
    file: &str,
    read: impl FnOnce(&Map<String, Value>) -> T,
    change: impl FnOnce(&mut T) -> Result<()>,
) -> Result<T> {
    let _lock = lock(dirs)?;
    let path = dirs.root.join(file);
    let (mut raw, bad) = match std::fs::read(&path) {
        Ok(bytes) => match serde_json::from_slice(&bytes) {
            Ok(raw) => (raw, false),
            Err(_) => (Map::new(), true),
        },
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => (Map::new(), false),
        Err(e) => return Err(e).with_context(|| format!("reading {file}")),
    };
    let mut settings = read(&raw);
    let before = to_map(&settings)?;
    change(&mut settings)?;
    let after = to_map(&settings)?;
    // A setting that was cleared may not be written at all.
    for key in before.keys().filter(|k| !after.contains_key(*k)) {
        raw.remove(key);
    }
    for (key, value) in after {
        if before.get(&key) != Some(&value) {
            raw.insert(key, value);
        }
    }
    if bad {
        std::fs::rename(&path, dirs.root.join(format!("{file}.bad")))
            .with_context(|| format!("keeping the unreadable {file}"))?;
    }
    crate::net::write_atomic(&path, &serde_json::to_vec_pretty(&raw)?)?;
    Ok(settings)
}

/// Held while one of these files is read, changed and saved, by this process or another. The
/// OS lets go if the process dies.
fn lock(dirs: &Dirs) -> Result<File> {
    crate::secrets::file_lock(&dirs.root.join("locks").join("settings"))
}

// ---------- instances' own commands ----------

/// The commands the player approved, per instance.
pub(crate) const APPROVED_COMMANDS: &str = "approved-commands.json";

#[derive(Default, Serialize, Deserialize)]
struct Approvals {
    /// instance name -> fingerprint of the commands the player approved.
    #[serde(default)]
    approved: BTreeMap<String, String>,
}

fn approvals(dirs: &Dirs) -> Approvals {
    std::fs::read(dirs.root.join(APPROVED_COMMANDS))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

fn fingerprint(inst: &Instance) -> String {
    let o = &inst.profile.launch;
    let text = format!(
        "{}\u{0}{}\u{0}{}",
        o.wrapper.as_deref().unwrap_or(""),
        o.pre_launch.as_deref().unwrap_or(""),
        o.post_exit.as_deref().unwrap_or("")
    );
    crate::net::sha1_hex(text.as_bytes())
}

/// The commands of its own an instance runs, with what each is for.
pub fn commands(inst: &Instance) -> Vec<(&'static str, &str)> {
    let o = &inst.profile.launch;
    [
        ("Runs the game through", &o.wrapper),
        ("Before launch", &o.pre_launch),
        ("After the game exits", &o.post_exit),
    ]
    .into_iter()
    .filter_map(|(what, c)| Some((what, c.as_deref()?.trim())))
    .filter(|(_, c)| !c.is_empty())
    .collect()
}

/// Whether the player has allowed exactly the commands this instance runs (or it runs none).
pub fn commands_approved(dirs: &Dirs, inst: &Instance) -> bool {
    commands(inst).is_empty()
        || approvals(dirs).approved.get(&inst.name) == Some(&fingerprint(inst))
}

/// The player allowed this instance's commands, as they are now.
pub fn approve_commands(dirs: &Dirs, inst: &Instance) -> Result<()> {
    let _lock = lock(dirs)?;
    let mut a = approvals(dirs);
    a.approved.insert(inst.name.clone(), fingerprint(inst));
    save_approvals(dirs, &a)
}

/// Move an instance's approval to its new name, or drop it (`to: None`).
pub(crate) fn rename_approval(dirs: &Dirs, from: &str, to: Option<&str>) -> Result<()> {
    let _lock = lock(dirs)?;
    let mut a = approvals(dirs);
    let Some(approved) = a.approved.remove(from) else {
        return Ok(());
    };
    if let Some(to) = to {
        a.approved.insert(to.to_string(), approved);
    }
    save_approvals(dirs, &a)
}

fn save_approvals(dirs: &Dirs, a: &Approvals) -> Result<()> {
    let path = dirs.root.join(APPROVED_COMMANDS);
    crate::net::write_atomic(&path, &serde_json::to_vec_pretty(a)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Loader;

    fn temp(tag: &str) -> Dirs {
        let root =
            std::env::temp_dir().join(format!("swoop-settings-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).unwrap();
        Dirs { root }
    }

    fn on_disk(dirs: &Dirs) -> Value {
        serde_json::from_slice(&std::fs::read(dirs.root.join(FILE)).unwrap()).unwrap()
    }

    #[test]
    fn a_value_it_does_not_know_costs_nothing_else() {
        let dirs = temp("unknown");
        std::fs::write(
            dirs.root.join(FILE),
            r#"{"offline_name":"Alex","active_account":"Steve","update_channel":"nightly",
                "recent_servers":7,"from_the_future":{"a":1}}"#,
        )
        .unwrap();
        let s = load(&dirs);
        assert_eq!(s.offline_name, "Alex");
        assert_eq!(s.active_account.as_deref(), Some("Steve"));
        assert_eq!(s.update_channel, Channel::Stable);
        assert!(s.recent_servers.is_empty());

        // Changing something else keeps what this version couldn't read.
        update(&dirs, |s| s.theme = "dark".into()).unwrap();
        let v = on_disk(&dirs);
        assert_eq!(v["theme"], "dark");
        assert_eq!(v["active_account"], "Steve");
        assert_eq!(v["update_channel"], "nightly");
        assert_eq!(v["from_the_future"]["a"], 1);
        update(&dirs, |s| s.update_channel = Channel::Beta).unwrap();
        assert_eq!(on_disk(&dirs)["update_channel"], "beta");
        assert!(!dirs.root.join("settings.json.bad").exists());
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn an_unreadable_file_is_kept() {
        let dirs = temp("bad");
        std::fs::write(dirs.root.join(FILE), "{\"offline_name\": \"Al").unwrap();
        assert_eq!(load(&dirs).offline_name, "Player");
        assert!(dirs.root.join(FILE).exists(), "reading changes nothing");
        update(&dirs, |s| s.discord_off = true).unwrap();
        assert!(load(&dirs).discord_off);
        assert_eq!(
            std::fs::read_to_string(dirs.root.join("settings.json.bad")).unwrap(),
            "{\"offline_name\": \"Al"
        );
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn changes_at_the_same_time_are_all_kept() {
        let dirs = temp("race");
        std::thread::scope(|scope| {
            for i in 0..8 {
                let dirs = &dirs;
                scope.spawn(move || {
                    update(dirs, |s| s.recent_servers.push(format!("s{i}.net"))).unwrap();
                });
            }
        });
        assert_eq!(load(&dirs).recent_servers.len(), 8);
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn recent_servers_dedupe_and_cap() {
        let mut s = Settings {
            recent_servers: vec!["a.net".into(), "b.net".into()],
            ..Settings::default()
        };
        s.remember_server("B.net");
        assert_eq!(s.recent_servers, ["B.net", "a.net"]);
        for i in 0..20 {
            s.remember_server(&format!("s{i}.net"));
        }
        assert_eq!(s.recent_servers.len(), RECENT_SERVERS);
        assert_eq!(s.recent_servers[0], "s19.net");
    }

    #[test]
    fn commands_need_approval_once_per_change() {
        let dirs = temp("approve");
        let mut inst = Instance::new("A", "26.4", Loader::Fabric);
        assert!(commands_approved(&dirs, &inst), "nothing to approve");
        inst.profile.launch.pre_launch = Some("echo hi".into());
        assert_eq!(commands(&inst), [("Before launch", "echo hi")]);
        assert!(!commands_approved(&dirs, &inst));
        approve_commands(&dirs, &inst).unwrap();
        assert!(commands_approved(&dirs, &inst));
        inst.profile.launch.pre_launch = Some("echo bye".into());
        assert!(
            !commands_approved(&dirs, &inst),
            "a changed command asks again"
        );
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn approvals_and_renames_at_the_same_time_are_all_kept() {
        let dirs = temp("approve-race");
        let inst = |name: String| {
            let mut i = Instance::new(&name, "26.4", Loader::Fabric);
            i.profile.launch.pre_launch = Some("echo hi".into());
            i
        };
        for i in 0..8 {
            approve_commands(&dirs, &inst(format!("old{i}"))).unwrap();
        }
        std::thread::scope(|scope| {
            for i in 0..8 {
                let (dirs, inst) = (&dirs, &inst);
                scope.spawn(move || {
                    let (old, new) = (format!("old{i}"), format!("moved{i}"));
                    rename_approval(dirs, &old, Some(&new)).unwrap();
                });
                scope.spawn(move || approve_commands(dirs, &inst(format!("new{i}"))).unwrap());
            }
        });
        for i in 0..8 {
            assert!(commands_approved(&dirs, &inst(format!("moved{i}"))));
            assert!(commands_approved(&dirs, &inst(format!("new{i}"))));
            assert!(!commands_approved(&dirs, &inst(format!("old{i}"))));
        }
        let _ = std::fs::remove_dir_all(&dirs.root);
    }
}
