//! JVM settings: garbage collector flags and how much memory to give the game.
//!
//! GC, measured with the 1.8.9 benchmark (`mods/swoop-1.8.9/.../mc/dev/Bench.java`; numbers in
//! `docs/jvm-tuning.md`):
//! - Java 8 (Minecraft 1.16.5 and older): the JVM's default, Parallel GC. Switching to G1 with the
//!   official launcher's tuning was no faster on 1.8.9 at 2 GB (median of 4 runs: 101.7 vs 89.7
//!   avg FPS, 27.1 vs 22.0 FPS 1% lows, 118 vs 164 ms in GC). The live set is small (~200 MB),
//!   so Parallel's young collections are short. `-XX:+ExplicitGCInvokesConcurrent` (with G1)
//!   was clearly worse: ~4x the GC time and ~60 MB more retained heap.
//! - Java 17+ (1.17 and newer): G1 is already the default; Swoop applies the tuning Mojang's own
//!   launcher passes (`-XX:+UnlockExperimentalVMOptions -XX:+UseG1GC -XX:G1NewSizePercent=20
//!   -XX:G1ReservePercent=20 -XX:MaxGCPauseMillis=50 -XX:G1HeapRegionSize=32M`), so players get
//!   the same JVM behaviour as the vanilla launcher. Not benchmarked here (the benchmark is 1.8.9
//!   only).
//! - Not used: Generational ZGC (Java 21+). No compressed object pointers, so the same world needs
//!   a bigger heap, and more GC threads compete with the game; nothing here shows it beating G1's
//!   50 ms pause goal at Minecraft's 2 to 8 GB heaps. Players can still choose it in custom JVM
//!   arguments, which turns Swoop's GC flags off.

use std::sync::OnceLock;

/// GC flags for `java_major` (see the module docs). Empty on Java 8, and when the player's own arguments choose a collector, since
/// passing two (`-XX:+UseG1GC` and `-XX:+UseZGC`) stops the JVM from starting.
pub fn gc_args(java_major: u32, custom: &[String]) -> Vec<String> {
    if java_major <= 8 || chooses_gc(custom) {
        return Vec::new();
    }
    [
        "-XX:+UnlockExperimentalVMOptions",
        "-XX:+UseG1GC",
        "-XX:G1NewSizePercent=20",
        "-XX:G1ReservePercent=20",
        "-XX:MaxGCPauseMillis=50",
        "-XX:G1HeapRegionSize=32M",
    ]
    .map(String::from)
    .into()
}

/// Whether the arguments pick a garbage collector (`-XX:+UseG1GC`, `-XX:+UseZGC`, …).
pub fn chooses_gc(args: &[String]) -> bool {
    args.iter()
        .any(|a| a.starts_with("-XX:+Use") && a.ends_with("GC"))
}

/// What the instance will run, for sizing memory.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Workload {
    /// Vanilla or a few mods on 1.12.2 and older (1.8.9 PvP).
    Legacy,
    /// Vanilla or a few mods on 1.13 and newer (Swoop Essentials included).
    Modern,
    /// A modpack with this many mods.
    Modpack { mods: usize },
}

impl Workload {
    pub fn for_game(game: &str, modpack_mods: Option<usize>) -> Self {
        match modpack_mods {
            Some(mods) if mods > 0 => Workload::Modpack { mods },
            _ if is_legacy(game) => Workload::Legacy,
            _ => Workload::Modern,
        }
    }
}

/// 1.12.2 and older ("1.8.9", "1.12.2"); snapshots and new-style versions ("26.4") count as modern.
fn is_legacy(game: &str) -> bool {
    let mut parts = game.split('.');
    match (
        parts.next().and_then(|p| p.parse::<u32>().ok()),
        parts.next().and_then(|p| p.parse::<u32>().ok()),
    ) {
        (Some(1), Some(minor)) => minor <= 12,
        _ => false,
    }
}

/// The sizes the launcher's memory slider stops at, in MB.
pub(crate) const STEPS: [u32; 9] = [1024, 1536, 2048, 3072, 4096, 6144, 8192, 12288, 16384];

/// The largest of them that's no more than `mb`.
pub(crate) fn step_down(mb: u32) -> u32 {
    STEPS
        .into_iter()
        .rev()
        .find(|s| *s <= mb)
        .unwrap_or(STEPS[0])
}

/// Memory advice for one instance, in MB.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub struct MemoryAdvice {
    /// What Swoop sets by default.
    pub recommended: u32,
    /// The most Swoop suggests on this computer: more starves the OS and the game's own
    /// off-heap memory (textures, native buffers), which is slower, not faster.
    pub max_safe: u32,
    /// Total RAM, 0 when unknown.
    pub system: u32,
}

/// A bigger heap isn't faster: collections touch more memory and the OS has less. These are
/// the sizes that comfortably hold each kind of game.
pub fn advise(system_mb: u64, workload: Workload) -> MemoryAdvice {
    let want: u32 = match workload {
        Workload::Legacy => 2048,
        Workload::Modern => 3072,
        Workload::Modpack { mods } if mods <= 60 => 4096,
        Workload::Modpack { mods } if mods <= 150 => 6144,
        Workload::Modpack { .. } => 8192,
    };
    if system_mb == 0 {
        return MemoryAdvice {
            recommended: want.min(4096),
            max_safe: 4096,
            system: 0,
        };
    }
    // Leave the OS at least 2 GB and never hand the game more than 60% of RAM.
    let max_safe = (system_mb.saturating_sub(2048))
        .min(system_mb * 6 / 10)
        .max(1024);
    let max_safe = round_down(max_safe as u32);
    MemoryAdvice {
        recommended: step_down(want.min(max_safe)),
        max_safe,
        system: system_mb.min(u32::MAX as u64) as u32,
    }
}

fn round_down(mb: u32) -> u32 {
    (mb / 512 * 512).max(1024)
}

/// Total physical memory in MB, or 0 if it can't be read. Cached.
pub fn system_memory_mb() -> u64 {
    static CACHE: OnceLock<u64> = OnceLock::new();
    *CACHE.get_or_init(|| read_system_memory().unwrap_or(0))
}

#[cfg(target_os = "macos")]
fn read_system_memory() -> Option<u64> {
    let out = std::process::Command::new("sysctl")
        .args(["-n", "hw.memsize"])
        .output()
        .ok()?;
    let bytes: u64 = String::from_utf8_lossy(&out.stdout).trim().parse().ok()?;
    Some(bytes / 1024 / 1024)
}

#[cfg(target_os = "linux")]
fn read_system_memory() -> Option<u64> {
    let info = std::fs::read_to_string("/proc/meminfo").ok()?;
    parse_meminfo(&info)
}

#[cfg(windows)]
fn read_system_memory() -> Option<u64> {
    let out = std::process::Command::new("powershell")
        .args([
            "-NoProfile",
            "-Command",
            "(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory",
        ])
        .output()
        .ok()?;
    let bytes: u64 = String::from_utf8_lossy(&out.stdout).trim().parse().ok()?;
    Some(bytes / 1024 / 1024)
}

#[cfg(not(any(target_os = "macos", target_os = "linux", windows)))]
fn read_system_memory() -> Option<u64> {
    None
}

#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn parse_meminfo(info: &str) -> Option<u64> {
    let line = info.lines().find(|l| l.starts_with("MemTotal:"))?;
    let kb: u64 = line.split_whitespace().nth(1)?.parse().ok()?;
    Some(kb / 1024)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn g1_unless_the_player_picks_a_collector() {
        assert!(
            gc_args(8, &[]).is_empty(),
            "Java 8 keeps its default collector"
        );
        let java21 = gc_args(21, &[]);
        assert!(java21.contains(&"-XX:+UseG1GC".to_string()));
        assert!(java21.contains(&"-XX:MaxGCPauseMillis=50".to_string()));
        assert!(gc_args(25, &["-XX:+UseZGC".into()]).is_empty());
        assert!(gc_args(17, &["-XX:+UseParallelGC".into()]).is_empty());
        assert!(!gc_args(17, &["-XX:+AlwaysPreTouch".into()]).is_empty());
    }

    #[test]
    fn workloads() {
        assert_eq!(Workload::for_game("1.8.9", None), Workload::Legacy);
        assert_eq!(Workload::for_game("1.12.2", None), Workload::Legacy);
        assert_eq!(Workload::for_game("1.13", None), Workload::Modern);
        assert_eq!(Workload::for_game("26.4", None), Workload::Modern);
        assert_eq!(Workload::for_game("24w14a", None), Workload::Modern);
        assert_eq!(
            Workload::for_game("1.20.1", Some(200)),
            Workload::Modpack { mods: 200 }
        );
        assert_eq!(Workload::for_game("1.20.1", Some(0)), Workload::Modern);
    }

    #[test]
    fn memory_fits_the_machine() {
        // 16 GB Mac: everything fits.
        assert_eq!(advise(16384, Workload::Legacy).recommended, 2048);
        assert_eq!(
            advise(16384, Workload::Modpack { mods: 200 }).recommended,
            8192
        );
        assert_eq!(
            advise(16384, Workload::Modpack { mods: 200 }).max_safe,
            9728
        );
        // 8 GB laptop: a big pack is capped at 60%.
        let a = advise(8192, Workload::Modpack { mods: 300 });
        assert_eq!(a.max_safe, 4608);
        assert_eq!(a.recommended, 4096, "a size the slider has");
        // 4 GB: OS keeps 2 GB.
        assert_eq!(advise(4096, Workload::Modern).recommended, 2048);
        // Unknown RAM: a cautious default.
        assert_eq!(advise(0, Workload::Modpack { mods: 300 }).recommended, 4096);
    }

    #[test]
    fn meminfo() {
        let s = "MemTotal:       16303428 kB\nMemFree:  100 kB\n";
        assert_eq!(parse_meminfo(s), Some(15921));
    }

    #[test]
    fn reads_this_machine() {
        // Every CI and dev machine has more than 1 GB.
        assert!(
            system_memory_mb() > 1024 || cfg!(not(any(target_os = "macos", target_os = "linux")))
        );
    }
}
