//! What Swoop suggests changing about an instance so it runs well on this computer: memory,
//! Java, how far it draws, and what else is taking memory. Only settings that are clearly off
//! are named, so most instances have nothing to change.
//!
//! Memory is learned from the game itself. Java notes every collection in a small file
//! ([`log_args`]); when the game closes, [`learn`] keeps what it says about the size of the
//! heap and deletes the file.

use crate::instance::{self, Instance};
use crate::jvm::{self, MemoryAdvice, STEPS, Workload, step_down};
use crate::options::Options;
use crate::profile::{self, LaunchOverrides};
use crate::{Dirs, hooks, os};
use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::path::Path;

/// In the game folder. A name of its own: Java 8 refuses a path with a space in it, so it's
/// given relative to the game folder, where the game starts.
pub(crate) const LOG: &str = "logs/swoop-gc.log";

/// Starting up always collects a lot; what comes after it says how the game runs.
const WARM_UP_SECS: f64 = 90.0;
/// A game shorter than this says nothing.
const MIN_SECS: u64 = 5 * 60;
/// Of every 1000 ms, this many spent waiting for memory is felt as stutter.
const STRAINED_PERMILLE: u32 = 50;
/// The heap is too small when what the game keeps fills this much of it.
const FULL_PERCENT: u32 = 70;

/// How a game's memory held up the last time it ran long enough to tell.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MemoryRun {
    /// What it ran with.
    pub memory_mb: u32,
    /// Of every 1000 ms, how many it stood still to collect memory.
    pub paused_permille: u32,
    /// The most it kept after clearing out everything it could, when that happened.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kept_mb: Option<u32>,
}

impl MemoryRun {
    fn strained(&self) -> bool {
        self.paused_permille >= STRAINED_PERMILLE
            || self
                .kept_mb
                .is_some_and(|kept| kept * 100 >= self.memory_mb * FULL_PERCENT)
    }
}

/// The arguments that make Java note its collections, and the place for them. None when the
/// folder can't be made: a file Java can't open would stop the game from starting.
pub(crate) fn log_args(java_major: u32, game_dir: &Path, write: bool) -> Vec<String> {
    if write {
        let _ = std::fs::remove_file(game_dir.join(LOG));
        if std::fs::create_dir_all(game_dir.join("logs")).is_err() {
            return Vec::new();
        }
    }
    vec![if java_major <= 8 {
        format!("-Xloggc:{LOG}")
    } else {
        format!("-Xlog:gc:file={LOG}:uptime:filecount=0")
    }]
}

/// After a game that ran with `memory_mb`: keep what its memory did, on the instance.
pub fn learn(dirs: &Dirs, name: &str, memory_mb: u32, played_secs: u64) -> Result<()> {
    let mut inst = instance::get(dirs, name)?;
    let path = hooks::game_dir(&inst, dirs).join(LOG);
    let Ok(text) = std::fs::read(&path) else {
        return Ok(());
    };
    let _ = std::fs::remove_file(&path);
    if played_secs < MIN_SECS {
        return Ok(());
    }
    inst.profile.memory_run = Some(read_log(
        &String::from_utf8_lossy(&text),
        memory_mb,
        played_secs,
    ));
    instance::save(dirs, &inst)
}

fn read_log(text: &str, memory_mb: u32, played_secs: u64) -> MemoryRun {
    let mut paused_ms = 0.0;
    let mut kept: Option<f64> = None;
    for line in text.lines() {
        if uptime(line).is_none_or(|t| t < WARM_UP_SECS) {
            continue;
        }
        let old_full = line.contains("[Full GC");
        // Java 9 and newer name pauses; Java 8 only writes those.
        if line.contains("Pause ") || old_full || line.contains("[GC ") {
            paused_ms += pause_ms(line).unwrap_or(0.0);
        }
        if (old_full || line.contains("Pause Full"))
            && let Some(mb) = heap_after(line)
        {
            kept = Some(kept.map_or(mb, |k: f64| k.max(mb)));
        }
    }
    let secs = (played_secs as f64 - WARM_UP_SECS).max(1.0);
    MemoryRun {
        memory_mb,
        paused_permille: (paused_ms / secs).round().min(1000.0) as u32,
        kept_mb: kept.map(|mb| mb.round() as u32),
    }
}

/// "[12.345s] …" (Java 9+) or "12.345: …" (Java 8), in seconds.
fn uptime(line: &str) -> Option<f64> {
    match line.strip_prefix('[') {
        Some(rest) => rest.split_once("s]")?.0.parse().ok(),
        None => line.split_once(": ")?.0.parse().ok(),
    }
}

/// How long the line's pause took: it ends in "4.790ms", or ", 0.0052623 secs]".
fn pause_ms(line: &str) -> Option<f64> {
    let line = line.trim_end();
    if let Some(l) = line.strip_suffix(" secs]") {
        return l
            .rsplit(' ')
            .next()?
            .parse::<f64>()
            .ok()
            .map(|s| s * 1000.0);
    }
    line.strip_suffix("ms")?.rsplit(' ').next()?.parse().ok()
}

/// The heap in use after a collection, in MB: "167M->91M(256M)", "88220K->88184K(261632K)".
fn heap_after(line: &str) -> Option<f64> {
    let after = line.rsplit_once("->")?.1;
    let end = after.find(|c: char| !c.is_ascii_digit() && c != '.')?;
    let n: f64 = after[..end].parse().ok()?;
    match after[end..].chars().next()? {
        'K' => Some(n / 1024.0),
        'M' => Some(n),
        'G' => Some(n * 1024.0),
        _ => None,
    }
}

/// This computer, as far as the suggestions care.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Computer {
    /// 0 when it can't be read.
    pub memory_mb: u64,
    pub cores: usize,
}

impl Computer {
    pub fn this() -> Self {
        Self {
            memory_mb: jvm::system_memory_mb(),
            cores: std::thread::available_parallelism().map_or(8, |n| n.get()),
        }
    }

    fn small(self) -> bool {
        (1..=8192).contains(&self.memory_mb) || self.cores <= 4
    }

    fn medium(self) -> bool {
        self.small() || (1..=16384).contains(&self.memory_mb) || self.cores <= 8
    }
}

/// Why the memory should change.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Why {
    /// The last game kept stopping to make room.
    Strained,
    /// Less than this kind of game usually needs, and it hasn't shown it does fine.
    Low,
    /// More than the computer can spare.
    High,
}

/// One thing to change. The launcher says it in words.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Suggestion {
    Memory {
        from: u32,
        to: u32,
        why: Why,
    },
    /// It needs more memory than the computer can spare. Nothing to press.
    OutOfRoom,
    /// The Java it's set to is made for another processor and runs translated.
    Java,
    RenderDistance {
        from: u32,
        to: u32,
    },
    SimulationDistance {
        from: u32,
        to: u32,
    },
    /// Fabulous graphics, the slowest kind.
    Graphics,
    /// Close the launcher while this plays.
    Launcher,
}

impl Suggestion {
    fn kind(&self) -> &'static str {
        match self {
            Self::Memory { .. } => "memory",
            Self::OutOfRoom => "out_of_room",
            Self::Java => "java",
            Self::RenderDistance { .. } => "render_distance",
            Self::SimulationDistance { .. } => "simulation_distance",
            Self::Graphics => "graphics",
            Self::Launcher => "launcher",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Report {
    pub memory: MemoryAdvice,
    pub cores: usize,
    pub suggestions: Vec<Suggestion>,
}

/// How much memory suits an instance on this computer, by its version and how many mods it has.
fn advice(inst: &Instance, game_dir: &Path, computer: Computer) -> MemoryAdvice {
    let mods = std::fs::read_dir(game_dir.join("mods"))
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "jar"))
        .count();
    // A handful of mods is still the plain game.
    let workload = Workload::for_game(&inst.game_version, (mods > 40).then_some(mods));
    jvm::advise(computer.memory_mb, workload)
}

fn step_up(mb: u32) -> Option<u32> {
    STEPS.into_iter().find(|s| *s > mb)
}

/// What to change about `inst`, most useful first.
pub async fn report(dirs: &Dirs, inst: &Instance) -> Report {
    let java_translated = match custom_java(&inst.profile.launch) {
        // Only an ARM computer runs another processor's Java, translated.
        Some(path) if os::is_arm64() => crate::javas::inspect(Path::new(path))
            .await
            .is_ok_and(|j| j.arch == "x86_64"),
        _ => false,
    };
    report_on(dirs, inst, Computer::this(), java_translated)
}

fn custom_java(o: &LaunchOverrides) -> Option<&str> {
    o.java_path
        .as_deref()
        .map(str::trim)
        .filter(|p| !p.is_empty())
}

fn report_on(dirs: &Dirs, inst: &Instance, computer: Computer, java_translated: bool) -> Report {
    let game_dir = hooks::game_dir(inst, dirs);
    let mut memory = advice(inst, &game_dir, computer);
    let current = profile::memory_mb(inst, &crate::prefs::Prefs::load(dirs));
    let run = inst.profile.memory_run.as_ref();
    let change = memory_change(current, memory, run);
    // The memory slider's suggestion says the same as this list: what the game showed it
    // needs, over the usual amount.
    match change {
        Some(Suggestion::Memory { to, .. }) => memory.recommended = to,
        Some(_) => memory.recommended = current,
        None if run.is_some_and(|r| r.memory_mb == current) => memory.recommended = current,
        None => {}
    }
    let mut out = Vec::from_iter(change);
    if java_translated {
        out.push(Suggestion::Java);
    }
    let options = std::fs::read_to_string(game_dir.join("options.txt")).unwrap_or_default();
    out.extend(options_changes(&Options::parse(&options), computer));
    let launcher_stays = inst
        .profile
        .launch
        .keep_launcher_open
        .unwrap_or(!crate::settings::load(dirs).close_launcher);
    if (1..=8192).contains(&computer.memory_mb) && launcher_stays {
        out.push(Suggestion::Launcher);
    }
    Report {
        memory,
        cores: computer.cores,
        suggestions: out,
    }
}

fn memory_change(
    current: u32,
    advice: MemoryAdvice,
    run: Option<&MemoryRun>,
) -> Option<Suggestion> {
    let to = |to: u32, why: Why| {
        Some(Suggestion::Memory {
            from: current,
            to,
            why,
        })
    };
    if advice.system > 0 && current > advice.max_safe {
        return to(step_down(advice.max_safe), Why::High);
    }
    // Only what it did with the memory it has now.
    let run = run.filter(|r| r.memory_mb == current);
    if run.is_some_and(MemoryRun::strained) {
        return match step_up(current).filter(|s| *s <= advice.max_safe) {
            Some(next) => to(next.max(advice.recommended), Why::Strained),
            None => Some(Suggestion::OutOfRoom),
        };
    }
    if run.is_none() && current < advice.recommended {
        return to(advice.recommended, Why::Low);
    }
    None
}

/// Settings in the game's own options that ask too much of this computer. Ones it doesn't have
/// (another version, or not started yet) are left alone.
fn options_changes(o: &Options, computer: Computer) -> Vec<Suggestion> {
    let number = |key: &str| o.get(key).and_then(|v| v.parse::<u32>().ok());
    // (more than this is too much, what to set instead)
    let (render, simulation) = if computer.small() {
        (Some((12, 10)), Some((8, 6)))
    } else if computer.medium() {
        (Some((20, 16)), Some((14, 12)))
    } else {
        (None, None)
    };
    let mut out = Vec::new();
    if let (Some(from), Some((max, to))) = (number("renderDistance"), render)
        && from > max
    {
        out.push(Suggestion::RenderDistance { from, to });
    }
    if let (Some(from), Some((max, to))) = (number("simulationDistance"), simulation)
        && from > max
    {
        out.push(Suggestion::SimulationDistance { from, to });
    }
    let fabulous =
        o.get("graphicsMode") == Some("2") || o.get("graphicsPreset") == Some("\"fabulous\"");
    if fabulous && computer.medium() {
        out.push(Suggestion::Graphics);
    }
    out
}

/// Make the named changes, as they stand now. The game must be closed: it writes its options
/// when it exits.
pub async fn apply(dirs: &Dirs, name: &str, kinds: &[String]) -> Result<Instance> {
    let inst = instance::get(dirs, name)?;
    let found = report(dirs, &inst).await.suggestions;
    apply_these(dirs, inst, found, kinds)
}

fn apply_these(
    dirs: &Dirs,
    mut inst: Instance,
    found: Vec<Suggestion>,
    kinds: &[String],
) -> Result<Instance> {
    let path = hooks::game_dir(&inst, dirs).join("options.txt");
    let mut options = Options::parse(&std::fs::read_to_string(&path).unwrap_or_default());
    let before = options.clone();
    for s in found {
        if !kinds.iter().any(|k| k == s.kind()) {
            continue;
        }
        match s {
            Suggestion::Memory { to, .. } => {
                inst.memory_mb = to;
                inst.profile.launch.default_memory = false;
            }
            Suggestion::OutOfRoom => {}
            Suggestion::Java => inst.profile.launch.java_path = None,
            Suggestion::RenderDistance { to, .. } => options.set("renderDistance", to.to_string()),
            Suggestion::SimulationDistance { to, .. } => {
                options.set("simulationDistance", to.to_string());
            }
            Suggestion::Graphics => {
                if options.get("graphicsMode").is_some() {
                    options.set("graphicsMode", "1".into());
                }
                if options.get("graphicsPreset").is_some() {
                    // The parts of the preset are written one by one next to it.
                    options.set("graphicsPreset", "\"custom\"".into());
                    options.set("improvedTransparency", "false".into());
                }
            }
            Suggestion::Launcher => inst.profile.launch.keep_launcher_open = Some(false),
        }
    }
    if options != before {
        crate::net::write_atomic(&path, options.write().as_bytes())?;
    }
    instance::save(dirs, &inst)?;
    Ok(inst)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Loader;

    const BIG: Computer = Computer {
        memory_mb: 32768,
        cores: 12,
    };
    const SMALL: Computer = Computer {
        memory_mb: 8192,
        cores: 8,
    };

    fn run(memory_mb: u32, paused_permille: u32, kept_mb: Option<u32>) -> MemoryRun {
        MemoryRun {
            memory_mb,
            paused_permille,
            kept_mb,
        }
    }

    #[test]
    fn reads_what_java_writes() {
        // Java 25 and Java 8, copied from real files.
        let new = "[0.027s] Using G1\n\
            [30.1s] GC(0) Pause Full (System.gc()) 1900M->1800M(2048M) 900.0ms\n\
            [100.5s] GC(150) Pause Young (Normal) (G1 Evacuation Pause) 240M->91M(256M) 500.5ms\n\
            [101.0s] GC(151) Concurrent Mark Cycle 700.0ms\n\
            [200.059s] GC(152) Pause Full (System.gc()) 167M->91M(256M) 499.5ms\n";
        let r = read_log(new, 256, 190);
        assert_eq!(
            r,
            run(256, 10, Some(91)),
            "start-up and background work don't count"
        );
        let old = "OpenJDK 64-Bit Server VM (25.514-b01) for bsd-aarch64\n\
            Memory: 16k page, physical 33554432k(3517648k free)\n\n\
            92.102: [GC (Allocation Failure)  174124K->88220K(261632K), 0.0500000 secs]\n\
            93.108: [Full GC (System.gc())  88220K->88184K(261632K), 0.0500000 secs]\n";
        assert_eq!(read_log(old, 256, 100), run(256, 10, Some(86)));
        // ZGC: nothing to wait for.
        let z = "[120.0s] GC(341) Major Collection (System.gc()) 138M(54%)->94M(37%) 0.002s\n";
        assert_eq!(read_log(z, 256, 190), run(256, 0, None));
        assert_eq!(read_log("", 256, 190), run(256, 0, None));
    }

    #[test]
    fn memory_follows_how_the_game_ran() {
        let a = jvm::advise(32768, Workload::Modern);
        let change = |current, r: Option<MemoryRun>| memory_change(current, a, r.as_ref());
        assert_eq!(change(3072, None), None);
        assert_eq!(change(4096, None), None, "more than needed isn't wrong");
        let more = |from, to, why| Some(Suggestion::Memory { from, to, why });
        assert_eq!(change(2048, None), more(2048, 3072, Why::Low));
        assert_eq!(
            change(2048, Some(run(2048, 4, Some(700)))),
            None,
            "it ran fine with less"
        );
        assert_eq!(
            change(3072, Some(run(3072, 80, None))),
            more(3072, 4096, Why::Strained)
        );
        assert_eq!(
            change(3072, Some(run(3072, 5, Some(2500)))),
            more(3072, 4096, Why::Strained)
        );
        assert_eq!(
            change(4096, Some(run(3072, 80, None))),
            None,
            "what it did with another size says nothing about this one"
        );
        assert_eq!(change(24576, None), more(24576, 16384, Why::High));
        let small = jvm::advise(8192, Workload::Modern);
        assert_eq!(
            memory_change(4096, small, Some(&run(4096, 90, None))),
            Some(Suggestion::OutOfRoom)
        );
        // A computer whose memory can't be read: nothing is too much.
        let unknown = jvm::advise(0, Workload::Modern);
        assert_eq!(memory_change(8192, unknown, None), None);
    }

    #[test]
    fn options_only_where_they_ask_too_much() {
        let o = Options::parse("renderDistance:24\nsimulationDistance:16\ngraphicsMode:2\n");
        assert!(options_changes(&o, BIG).is_empty());
        assert_eq!(
            options_changes(&o, SMALL),
            [
                Suggestion::RenderDistance { from: 24, to: 10 },
                Suggestion::SimulationDistance { from: 16, to: 6 },
                Suggestion::Graphics,
            ]
        );
        assert!(options_changes(&Options::parse("renderDistance:12\n"), SMALL).is_empty());
        assert!(options_changes(&Options::default(), SMALL).is_empty());
    }

    #[test]
    fn applies_only_what_was_picked() {
        let root = std::env::temp_dir().join(format!("swoop-tune-{}", std::process::id()));
        let dirs = Dirs { root: root.clone() };
        let mut inst = Instance::new("A", "26.4", Loader::Fabric);
        inst.memory_mb = 16384;
        inst.profile.launch.default_memory = true;
        instance::create(&dirs, &inst).unwrap();
        let options = hooks::game_dir(&inst, &dirs).join("options.txt");
        std::fs::write(
            &options,
            "fov:0.0\nrenderDistance:32\ngraphicsPreset:\"fabulous\"\nimprovedTransparency:true\n",
        )
        .unwrap();
        let found = report_on(&dirs, &inst, SMALL, true).suggestions;
        let kinds: Vec<_> = found.iter().map(Suggestion::kind).collect();
        assert_eq!(
            kinds,
            ["memory", "java", "render_distance", "graphics", "launcher"]
        );
        let after = apply_these(
            &dirs,
            inst.clone(),
            found.clone(),
            &["memory".into(), "graphics".into()],
        )
        .unwrap();
        assert_eq!(after.memory_mb, 4096);
        assert!(!after.profile.launch.default_memory);
        assert_eq!(after.profile.launch.keep_launcher_open, None);
        assert_eq!(
            std::fs::read_to_string(&options).unwrap(),
            "fov:0.0\nrenderDistance:32\ngraphicsPreset:\"custom\"\nimprovedTransparency:false\n"
        );
        let all: Vec<String> = kinds.iter().map(|k| k.to_string()).collect();
        let done = apply_these(&dirs, after, found, &all).unwrap();
        assert!(report_on(&dirs, &done, SMALL, false).suggestions.is_empty());

        // After a game: its log is read once, and only when it ran long enough.
        let log = hooks::game_dir(&done, &dirs).join(LOG);
        std::fs::create_dir_all(log.parent().unwrap()).unwrap();
        let line = "[400.0s] GC(9) Pause Full (G1 Compaction Pause) 4000M->3900M(4096M) 900.0ms\n";
        std::fs::write(&log, line).unwrap();
        learn(&dirs, "A", 4096, 60).unwrap();
        assert!(!log.exists());
        assert_eq!(instance::get(&dirs, "A").unwrap().profile.memory_run, None);
        std::fs::write(&log, line).unwrap();
        learn(&dirs, "A", 4096, 600).unwrap();
        let inst = instance::get(&dirs, "A").unwrap();
        assert!(inst.profile.memory_run.as_ref().unwrap().strained());
        assert_eq!(
            report_on(&dirs, &inst, SMALL, false).suggestions,
            [Suggestion::OutOfRoom]
        );
        let _ = std::fs::remove_dir_all(root);
    }
}
