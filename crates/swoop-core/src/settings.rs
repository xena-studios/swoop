//! The launcher's own settings (`settings.json`) and the commands the player has allowed
//! instances to run (`approved-commands.json`), shared by the app and the CLI.
//!
//! A value this version doesn't know (a newer Swoop's update channel, a hand edit) falls
//! back to its default by itself and stays in the file until the player changes it. Changes
//! go through [`update`], one at a time across the app and the CLI.

use crate::instance::Instance;
use crate::{Dirs, profile};
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::fs::File;
use std::path::PathBuf;

const FILE: &str = "settings.json";
/// Where a settings file that can't be read is kept when a new one replaces it.
const BAD_FILE: &str = "settings.json.bad";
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
    /// Keep the launcher window open while a game runs (by default it closes to free memory).
    pub keep_launcher_open: bool,
    pub update_channel: Channel,
    /// Settings → Appearance: "system" (empty), "dark" or "light". The page keeps its own copy
    /// to draw without a flash; this one colours the window before the page loads.
    pub theme: String,
}

impl Settings {
    /// Each field read by itself, so one that can't be read costs only that field.
    fn from_map(raw: &Map<String, Value>) -> Self {
        let good: Map<String, Value> = raw
            .iter()
            .filter(|(k, v)| {
                let one = Map::from_iter([((*k).clone(), (*v).clone())]);
                serde_json::from_value::<Settings>(Value::Object(one)).is_ok()
            })
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect();
        let mut s: Settings = serde_json::from_value(Value::Object(good)).unwrap_or_default();
        if s.offline_name.trim().is_empty() {
            s.offline_name = "Player".into();
        }
        s
    }

    fn to_map(&self) -> Result<Map<String, Value>> {
        match serde_json::to_value(self)? {
            Value::Object(m) => Ok(m),
            _ => anyhow::bail!("settings aren't an object"),
        }
    }

    /// Moves `address` to the front of the recent servers.
    pub fn remember_server(&mut self, address: &str) {
        self.recent_servers
            .retain(|a| !a.eq_ignore_ascii_case(address));
        self.recent_servers.insert(0, address.to_string());
        self.recent_servers.truncate(RECENT_SERVERS);
    }
}

fn path(dirs: &Dirs) -> PathBuf {
    dirs.root.join(FILE)
}

fn parse(bytes: &[u8]) -> Option<Map<String, Value>> {
    serde_json::from_slice(bytes).ok()
}

/// The settings; defaults for whatever is missing or can't be read.
pub fn load(dirs: &Dirs) -> Settings {
    let raw = std::fs::read(path(dirs)).ok().and_then(|b| parse(&b));
    Settings::from_map(&raw.unwrap_or_default())
}

/// Read, change and save the settings, and return them. Only what `change` changed is
/// written; everything else in the file stays as it was. A file that isn't settings at all
/// is kept as `settings.json.bad`.
pub fn update(dirs: &Dirs, change: impl FnOnce(&mut Settings)) -> Result<Settings> {
    let _lock = lock(dirs)?;
    let file = path(dirs);
    let mut raw = match std::fs::read(&file) {
        Ok(bytes) => match parse(&bytes) {
            Some(raw) => raw,
            None => {
                std::fs::rename(&file, dirs.root.join(BAD_FILE))
                    .context("keeping the unreadable settings.json")?;
                Map::new()
            }
        },
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Map::new(),
        Err(e) => return Err(e).context("reading settings.json"),
    };
    let mut settings = Settings::from_map(&raw);
    let before = settings.to_map()?;
    change(&mut settings);
    for (key, value) in settings.to_map()? {
        if before.get(&key) != Some(&value) {
            raw.insert(key, value);
        }
    }
    crate::net::write_atomic(&file, &serde_json::to_vec_pretty(&raw)?)?;
    Ok(settings)
}

/// Held while either file is read, changed and saved, by this process or another. The OS
/// lets go if the process dies.
fn lock(dirs: &Dirs) -> Result<File> {
    let path = dirs.root.join("locks").join("settings.lock");
    std::fs::create_dir_all(dirs.root.join("locks"))?;
    let file = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(&path)
        .with_context(|| format!("opening {}", path.display()))?;
    file.lock()
        .with_context(|| format!("locking {}", path.display()))?;
    Ok(file)
}

// ---------- instances' own commands ----------

#[derive(Default, Serialize, Deserialize)]
struct Approvals {
    /// instance name -> fingerprint of the commands the player approved.
    #[serde(default)]
    approved: BTreeMap<String, String>,
}

fn approvals(dirs: &Dirs) -> Approvals {
    std::fs::read(dirs.root.join(profile::APPROVED_COMMANDS))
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
    crate::net::write_atomic(
        &dirs.root.join(profile::APPROVED_COMMANDS),
        &serde_json::to_vec_pretty(&a)?,
    )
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
        serde_json::from_slice(&std::fs::read(path(dirs)).unwrap()).unwrap()
    }

    #[test]
    fn a_value_it_does_not_know_costs_nothing_else() {
        let dirs = temp("unknown");
        std::fs::write(
            path(&dirs),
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
        assert!(!dirs.root.join(BAD_FILE).exists());
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn an_unreadable_file_is_kept() {
        let dirs = temp("bad");
        std::fs::write(path(&dirs), "{\"offline_name\": \"Al").unwrap();
        assert_eq!(load(&dirs).offline_name, "Player");
        assert!(path(&dirs).exists(), "reading changes nothing");
        update(&dirs, |s| s.discord_off = true).unwrap();
        assert!(load(&dirs).discord_off);
        assert_eq!(
            std::fs::read_to_string(dirs.root.join(BAD_FILE)).unwrap(),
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
}
