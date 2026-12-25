//! What the Stats screen counts: every time a game was played (`sessions.jsonl` in Swoop's
//! folder, one line each), and what Minecraft itself keeps about the player in each
//! singleplayer world. It all stays on this computer.

use crate::{Dirs, hooks, instance};
use anyhow::Result;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::io::Write;
use std::path::Path;

const FILE: &str = "sessions.jsonl";

/// One time a game was played, in unix seconds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Session {
    pub instance: String,
    pub start: u64,
    pub end: u64,
}

fn lock(dirs: &Dirs) -> Result<std::fs::File> {
    crate::secrets::file_lock(&dirs.root.join("locks").join("sessions"))
}

/// Note a session. One that took no time (or a clock that went backwards) isn't one.
pub(crate) fn add_session(dirs: &Dirs, instance: &str, start: u64, end: u64) -> Result<()> {
    if end <= start {
        return Ok(());
    }
    let mut line = serde_json::to_string(&Session {
        instance: instance.to_string(),
        start,
        end,
    })?;
    line.push('\n');
    let _lock = lock(dirs)?;
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dirs.root.join(FILE))?
        .write_all(line.as_bytes())?;
    Ok(())
}

/// Every session, oldest first. A line that can't be read costs only that line.
pub fn sessions(dirs: &Dirs) -> Vec<Session> {
    let text = std::fs::read(dirs.root.join(FILE)).unwrap_or_default();
    let mut out: Vec<Session> = String::from_utf8_lossy(&text)
        .lines()
        .filter_map(|l| serde_json::from_str(l).ok())
        .filter(|s: &Session| s.end > s.start)
        .collect();
    out.sort_by_key(|s| s.start);
    out
}

/// A renamed instance keeps its history.
pub(crate) fn rename(dirs: &Dirs, from: &str, to: &str) -> Result<()> {
    let _lock = lock(dirs)?;
    let mut all = sessions(dirs);
    if !all.iter().any(|s| s.instance == from) {
        return Ok(());
    }
    let mut text = String::new();
    for s in &mut all {
        if s.instance == from {
            s.instance = to.to_string();
        }
        text.push_str(&serde_json::to_string(s)?);
        text.push('\n');
    }
    crate::net::write_atomic(&dirs.root.join(FILE), text.as_bytes())
}

/// The player's own counts, added up over every singleplayer world of every instance.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct WorldTotals {
    /// Worlds that had any.
    pub worlds: u64,
    pub blocks_mined: u64,
    pub mobs_killed: u64,
    pub deaths: u64,
    pub jumps: u64,
    /// Every way of getting around but falling, in metres.
    pub distance_m: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct Counts {
    /// Ticks played, to tell the owner of a world from its guests.
    ticks: u64,
    mined: u64,
    kills: u64,
    deaths: u64,
    jumps: u64,
    cm: u64,
}

pub fn world_totals(dirs: &Dirs) -> WorldTotals {
    let mut seen: Vec<(std::ffi::OsString, Counts)> = Vec::new();
    for inst in instance::list(dirs).unwrap_or_default() {
        let saves = hooks::game_dir(&inst, dirs).join("saves");
        for world in std::fs::read_dir(saves).into_iter().flatten().flatten() {
            let Some(counts) = world_counts(&world.path()) else {
                continue;
            };
            let one = (world.file_name(), counts);
            // The same world with the same counts is a copy (a duplicated instance).
            if !seen.contains(&one) {
                seen.push(one);
            }
        }
    }
    let mut out = WorldTotals::default();
    let mut cm = 0;
    for (_, c) in seen {
        out.worlds += 1;
        out.blocks_mined += c.mined;
        out.mobs_killed += c.kills;
        out.deaths += c.deaths;
        out.jumps += c.jumps;
        cm += c.cm;
    }
    out.distance_m = cm / 100;
    out
}

/// A world's counts for whoever played it longest: its owner, not a friend who visited.
fn world_counts(world: &Path) -> Option<Counts> {
    // 26.1 moved them.
    ["players/stats", "stats"]
        .iter()
        .flat_map(|d| std::fs::read_dir(world.join(d)).into_iter().flatten())
        .flatten()
        .filter(|f| f.path().extension().is_some_and(|e| e == "json"))
        .filter_map(|f| serde_json::from_slice(&std::fs::read(f.path()).ok()?).ok())
        .map(|v| counts(&v))
        .max_by_key(|c| c.ticks)
}

/// Both of Minecraft's formats: groups of `minecraft:` names since 1.13, and flat `stat.` names
/// before it.
fn counts(file: &Value) -> Counts {
    let mut c = Counts::default();
    if let Some(groups) = file.get("stats").and_then(Value::as_object) {
        let entries = |group: &str| {
            groups
                .get(group)
                .and_then(Value::as_object)
                .into_iter()
                .flatten()
                .filter_map(|(k, v)| Some((k.strip_prefix("minecraft:").unwrap_or(k), v.as_u64()?)))
        };
        c.mined = entries("minecraft:mined").map(|(_, n)| n).sum();
        for (name, n) in entries("minecraft:custom") {
            match name {
                // Named "one minute" until 1.17, and always in ticks.
                "play_time" | "play_one_minute" => c.ticks = n,
                "mob_kills" => c.kills = n,
                "deaths" => c.deaths = n,
                "jump" => c.jumps = n,
                "fall_one_cm" => {}
                _ if name.ends_with("_one_cm") => c.cm += n,
                _ => {}
            }
        }
        return c;
    }
    for (name, n) in file.as_object().into_iter().flatten() {
        let (Some(name), Some(n)) = (name.strip_prefix("stat."), n.as_u64()) else {
            continue;
        };
        match name {
            "playOneMinute" => c.ticks = n,
            "mobKills" => c.kills = n,
            "deaths" => c.deaths = n,
            "jump" => c.jumps = n,
            "fallOneCm" => {}
            _ if name.ends_with("OneCm") => c.cm += n,
            _ if name.starts_with("mineBlock.") => c.mined += n,
            _ => {}
        }
    }
    c
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Loader, instance::Instance};

    fn temp(tag: &str) -> Dirs {
        Dirs {
            root: crate::net::tests::temp(&format!("stats-{tag}")),
        }
    }

    #[test]
    fn sessions_are_kept_and_follow_a_rename() {
        let dirs = temp("sessions");
        instance::create(&dirs, &Instance::new("A", "1.8.9", Loader::LegacyFabric)).unwrap();
        assert!(sessions(&dirs).is_empty());
        crate::profile::record_session(&dirs, "A", 1_000, 1_090).unwrap();
        crate::profile::record_session(&dirs, "A", 5_000, 4_000).unwrap();
        // Another line cut short by a power cut.
        let file = dirs.root.join(FILE);
        let mut text = std::fs::read_to_string(&file).unwrap();
        text.push_str("{\"instance\":\"A\",\"sta\n");
        std::fs::write(&file, text).unwrap();
        add_session(&dirs, "B", 500, 600).unwrap();
        crate::profile::rename(&dirs, "A", "New").unwrap();
        let all = sessions(&dirs);
        assert_eq!(
            all.iter()
                .map(|s| (s.instance.as_str(), s.start, s.end))
                .collect::<Vec<_>>(),
            [("B", 500, 600), ("New", 1_000, 1_090)]
        );
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn worlds_add_up_in_every_format() {
        let dirs = temp("worlds");
        for (name, version) in [("New", "1.21.4"), ("Old", "1.8.9"), ("Newest", "26.4")] {
            instance::create(&dirs, &Instance::new(name, version, Loader::Vanilla)).unwrap();
        }
        let put = |path: &str, text: &str| {
            let path = dirs.root.join("instances").join(path);
            crate::net::write_atomic(&path, text.as_bytes()).unwrap();
        };
        let modern = r#"{"stats":{"minecraft:custom":{"minecraft:play_time":900,
            "minecraft:mob_kills":3,"minecraft:deaths":1,"minecraft:jump":10,
            "minecraft:walk_one_cm":15000,"minecraft:sprint_one_cm":5000,
            "minecraft:fall_one_cm":99999},
            "minecraft:mined":{"minecraft:stone":40,"minecraft:dirt":2}},"DataVersion":4189}"#;
        put("New/saves/Home/stats/me.json", modern);
        // A friend who dropped by.
        put(
            "New/saves/Home/stats/guest.json",
            r#"{"stats":{"minecraft:custom":{"minecraft:play_time":5,"minecraft:deaths":50}}}"#,
        );
        // The same world, copied with its instance.
        put("Newest/saves/Home/stats/me.json", modern);
        put(
            "Newest/saves/Two/players/stats/me.json",
            r#"{"stats":{"minecraft:mined":{"minecraft:stone":1}}}"#,
        );
        put(
            "Old/saves/Old/stats/me.json",
            r#"{"stat.playOneMinute":100,"stat.mobKills":2,"stat.deaths":4,"stat.jump":5,
            "stat.walkOneCm":1000,"stat.fallOneCm":70,"stat.mineBlock.minecraft.stone":7,
            "achievement.exploreAllBiomes":{"value":0,"progress":["Plains"]}}"#,
        );
        put("Old/saves/Broken/stats/me.json", "not json");
        assert_eq!(
            world_totals(&dirs),
            WorldTotals {
                worlds: 3,
                blocks_mined: 50,
                mobs_killed: 5,
                deaths: 5,
                jumps: 15,
                distance_m: 210,
            }
        );
        let _ = std::fs::remove_dir_all(&dirs.root);
    }
}
