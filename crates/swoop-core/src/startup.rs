//! Startup watchdog. A game that can't start its graphics doesn't always exit: 26.x tries
//! Vulkan, then OpenGL, and when both fail it shows "No supported graphics backend was found"
//! in a message box, which can sit forever where nobody can click it (a headless display, a
//! box that opened off screen), so the launcher waits and never shows a crash notice. This
//! follows `logs/latest.log` while the game starts and asks for it to be stopped when:
//! - the log shows a fatal graphics error (and the game hasn't exited by itself shortly
//!   after), or
//! - the log stops growing for a long time before the game has drawn anything.
//!
//! A slow start that keeps logging (software OpenGL, a big modpack) is never stopped, and the
//! watchdog is off once the game shows signs of a working window (sound engine, texture
//! atlases). Versions without `latest.log` (before 1.7) aren't watched for stalls.

use crate::process::Tree;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

/// The crash notice's text for a game that couldn't start its graphics.
pub const GRAPHICS_FAILED: &str = "The game couldn't start its graphics";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limits {
    /// No new log lines for this long before the first frame counts as stuck. Zero: never.
    pub stall: Duration,
    /// After a fatal graphics error, how long the game gets to exit by itself.
    pub fatal_grace: Duration,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            stall: Duration::from_secs(DEFAULT_STALL_SECS),
            fatal_grace: Duration::from_secs(15),
        }
    }
}

pub const DEFAULT_STALL_SECS: u64 = 600;

/// Lines that mean the game has a working window (it's past the point where it can hang
/// this way).
const STARTED: &[&str] = &["Sound engine started", "OpenAL initialized", "Stopping!"];

/// Lines after which the game can't start its graphics. 26.x logs one "Failed to create
/// backend …" per backend; both failing means none is left.
const FATAL: &[&str] = &[
    "No supported graphics backend was found",
    "WindowInitFailed",
    // GLFW (1.13–1.21): no usable OpenGL driver or version.
    "GLFW error 65542",
    "GLFW error 65543",
    // LWJGL 2 (1.12 and older).
    "Pixel format not accelerated",
];

/// The loader stopped the start itself and shows its own window about it (Fabric's "mod
/// resolution failed" window): leave it alone.
const LOADER_STOPPED: &[&str] = &[
    "Incompatible mods found",
    "Mod resolution failed",
    "Mod resolution encountered",
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verdict {
    /// Still starting, nothing wrong yet.
    Waiting,
    /// Started (or the loader took over): stop watching.
    Done,
    /// Stop the game; the reason for the crash notice.
    Stop(String),
}

/// What the log has shown so far. Pure: fed text and elapsed times, so it's testable.
#[derive(Debug, Clone, Default)]
pub struct Startup {
    limits: Limits,
    done: bool,
    vulkan_failed: bool,
    opengl_failed: bool,
    /// When a fatal line was seen, and what it said.
    fatal: Option<(Duration, String)>,
    /// When the log last grew; None until the log exists.
    last_progress: Option<Duration>,
}

impl Startup {
    pub fn new(limits: Limits) -> Self {
        Self {
            limits,
            ..Self::default()
        }
    }

    /// New log text that appeared at `at` (time since launch). Empty text is no progress.
    pub fn feed(&mut self, text: &str, at: Duration) {
        if text.is_empty() {
            return;
        }
        self.last_progress = Some(at);
        for line in text.lines() {
            if STARTED.iter().any(|m| line.contains(m))
                || (line.contains("Created: ") && line.contains("atlas"))
                || LOADER_STOPPED.iter().any(|m| line.contains(m))
            {
                self.done = true;
            }
            if line.contains("Failed to create backend Vulkan") {
                self.vulkan_failed = true;
            }
            if line.contains("Failed to create backend OpenGL") {
                self.opengl_failed = true;
            }
            if self.fatal.is_none() {
                if let Some(m) = FATAL.iter().find(|m| line.contains(*m)) {
                    self.fatal = Some((at, detail(m)));
                } else if self.vulkan_failed && self.opengl_failed {
                    self.fatal = Some((at, detail("No supported graphics backend was found")));
                }
            }
        }
    }

    /// What to do at `now` (time since launch).
    pub fn check(&self, now: Duration) -> Verdict {
        // A window that works after all (an error a fallback recovered from) wins.
        if self.done {
            return Verdict::Done;
        }
        if let Some((at, why)) = &self.fatal {
            return if now.saturating_sub(*at) >= self.limits.fatal_grace {
                Verdict::Stop(why.clone())
            } else {
                Verdict::Waiting
            };
        }
        match self.last_progress {
            Some(at)
                if !self.limits.stall.is_zero() && now.saturating_sub(at) >= self.limits.stall =>
            {
                let secs = self.limits.stall.as_secs();
                let quiet = if secs < 120 {
                    format!("{secs} seconds")
                } else {
                    format!("{} minutes", secs.div_ceil(60))
                };
                Verdict::Stop(format!(
                    "The game stopped making progress while starting (nothing new in its log for \
                     {quiet}), so Swoop closed it. If this keeps happening, check that your \
                     graphics drivers are up to date"
                ))
            }
            _ => Verdict::Waiting,
        }
    }
}

/// The crash notice for a fatal graphics line.
fn detail(marker: &str) -> String {
    let what = if marker.contains("backend") || marker.contains("WindowInitFailed") {
        "neither Vulkan nor OpenGL works here"
    } else {
        "no usable OpenGL driver was found"
    };
    format!("{GRAPHICS_FAILED} ({what}). Updating your graphics drivers usually fixes this")
}

/// Whether a finished game's log shows it couldn't start its graphics (26.x exits with code
/// 0 when it can't show its error box); the notice text then.
pub fn graphics_failure(log: &str) -> Option<String> {
    let mut s = Startup::new(Limits::default());
    s.feed(log, Duration::ZERO);
    if s.done {
        return None;
    }
    s.fatal.map(|(_, why)| why)
}

/// Follow `<game_dir>/logs/latest.log` from now on. Resolves only when the game should be
/// stopped (with the reason for the crash notice); stays pending once the game has started.
pub async fn watch(game_dir: PathBuf, limits: Limits) -> String {
    let log = game_dir.join("logs/latest.log");
    let launched = Instant::now();
    let since = SystemTime::now();
    let mut state = Startup::new(limits);
    let mut offset = 0u64;
    loop {
        tokio::time::sleep(Duration::from_secs(2)).await;
        let now = launched.elapsed();
        let text = read_new(&log, since, &mut offset);
        state.feed(&text, now);
        match state.check(now) {
            Verdict::Waiting => {}
            Verdict::Done => return std::future::pending().await,
            Verdict::Stop(why) => return why,
        }
    }
}

/// Text appended to `log` since the last call; nothing while the file is the previous run's
/// (the game rotates it when it starts).
fn read_new(log: &Path, since: SystemTime, offset: &mut u64) -> String {
    use std::io::{Read, Seek, SeekFrom};
    let Ok(meta) = std::fs::metadata(log) else {
        return String::new();
    };
    if meta
        .modified()
        .is_ok_and(|m| m + Duration::from_secs(2) < since)
    {
        return String::new();
    }
    if meta.len() < *offset {
        *offset = 0;
    }
    let Ok(mut f) = std::fs::File::open(log) else {
        return String::new();
    };
    // At most 4 MiB a poll: a runaway log can't fill memory.
    let mut buf = Vec::new();
    if f.seek(SeekFrom::Start(*offset)).is_err()
        || f.take(4 * 1024 * 1024).read_to_end(&mut buf).is_err()
    {
        return String::new();
    }
    *offset += buf.len() as u64;
    String::from_utf8_lossy(&buf).into_owned()
}

/// Wait for a game started from the command line, stopping it, with everything it started, if it
/// hangs at startup. Returns its exit code and, when the
/// watchdog stopped it, why.
pub async fn wait(
    child: &mut tokio::process::Child,
    tree: &Tree,
    game_dir: &Path,
    limits: Limits,
) -> std::io::Result<(Option<i32>, Option<String>)> {
    tokio::select! {
        status = tree.wait(child) => Ok((status?.code(), None)),
        why = watch(game_dir.to_path_buf(), limits) => {
            let status = tree.kill(child).await;
            Ok((status.and_then(|s| s.code()), Some(why)))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(secs: u64) -> Duration {
        Duration::from_secs(secs)
    }

    fn limits() -> Limits {
        Limits {
            stall: s(600),
            fatal_grace: s(15),
        }
    }

    /// 26.4.1's own lines when neither backend starts (seen with SDL's dummy video driver;
    /// on Xvfb the error box then waits forever).
    const NO_BACKEND: &str = "\
[17:39:01] [Render thread/INFO]: Backend library: LWJGL version 3.4.3+4
[17:39:01] [Render thread/ERROR]: Failed to create backend Vulkan
com.mojang.renderpearl.api.device.BackendCreationException: Vulkan is not supported: No Vulkan capable devices
[17:39:01] [Render thread/ERROR]: Failed to create backend OpenGL
com.mojang.renderpearl.api.device.BackendCreationException: OpenGL is not supported: Couldn't find matching GLX visual
";

    #[test]
    fn both_backends_failing_stops_after_the_grace() {
        let mut st = Startup::new(limits());
        st.feed(NO_BACKEND, s(20));
        assert_eq!(st.check(s(25)), Verdict::Waiting, "time to exit by itself");
        match st.check(s(35)) {
            Verdict::Stop(why) => {
                assert!(why.starts_with(GRAPHICS_FAILED), "{why}");
                assert!(why.contains("neither Vulkan nor OpenGL"));
            }
            v => panic!("{v:?}"),
        }
    }

    #[test]
    fn one_backend_failing_is_fine() {
        // Vulkan fails, OpenGL works: the game carries on.
        let mut st = Startup::new(limits());
        st.feed(
            "[x] [Render thread/ERROR]: Failed to create backend Vulkan\n",
            s(10),
        );
        assert_eq!(st.check(s(60)), Verdict::Waiting);
        st.feed(
            "[x] [Render thread/INFO]: Created: 1024x512x4 minecraft:textures/atlas/blocks.png-atlas\n",
            s(70),
        );
        assert_eq!(st.check(s(5000)), Verdict::Done);
    }

    #[test]
    fn the_final_message_alone_is_fatal() {
        let mut st = Startup::new(limits());
        st.feed("com.mojang.blaze3d.platform.Window$WindowInitFailed: No supported graphics backend was found.\n", s(5));
        assert!(matches!(st.check(s(20)), Verdict::Stop(_)));
        assert!(
            graphics_failure("Failed to create window: \nNo supported graphics backend was found.")
                .is_some()
        );
        assert!(graphics_failure("[x] Sound engine started\n").is_none());
        // A GLFW error the game got past (it went on to start) isn't a failure.
        assert!(graphics_failure("GLFW error 65543\n[x] Sound engine started\n").is_none());
    }

    #[test]
    fn slow_but_progressing_is_never_stopped() {
        let mut st = Startup::new(limits());
        // A log line every 5 minutes for an hour: always under the stall limit.
        for minute in (0..60).step_by(5) {
            st.feed("[x] [Worker/INFO]: still loading\n", s(minute * 60));
            assert_eq!(st.check(s(minute * 60 + 299)), Verdict::Waiting);
        }
    }

    #[test]
    fn a_stalled_log_is_stopped_but_not_before_it_exists() {
        let mut st = Startup::new(limits());
        // No log yet (old versions never write one): never a stall.
        assert_eq!(st.check(s(10_000)), Verdict::Waiting);
        st.feed("[x] [main/INFO]: Loading 76 mods\n", s(10));
        assert_eq!(st.check(s(609)), Verdict::Waiting);
        match st.check(s(610)) {
            Verdict::Stop(why) => assert!(why.contains("10 minutes"), "{why}"),
            v => panic!("{v:?}"),
        }
        // Zero turns the stall check off.
        let mut off = Startup::new(Limits {
            stall: Duration::ZERO,
            ..limits()
        });
        off.feed("[x] line\n", s(1));
        assert_eq!(off.check(s(100_000)), Verdict::Waiting);
    }

    #[test]
    fn started_or_loader_window_disarms() {
        for line in [
            "[x] [Render thread/INFO]: Sound engine started",
            "[x] [main/ERROR]: Incompatible mods found!",
        ] {
            let mut st = Startup::new(limits());
            st.feed(line, s(1));
            assert_eq!(st.check(s(100_000)), Verdict::Done, "{line}");
        }
    }

    #[test]
    fn reads_only_this_runs_log() {
        let dir = std::env::temp_dir().join(format!("swoop-startup-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("logs")).unwrap();
        let log = dir.join("logs/latest.log");
        let since = SystemTime::now();
        let mut off = 0;
        assert_eq!(read_new(&log, since, &mut off), "");
        std::fs::write(&log, "a\n").unwrap();
        assert_eq!(read_new(&log, since, &mut off), "a\n");
        std::fs::write(&log, "a\nb\n").unwrap();
        assert_eq!(read_new(&log, since, &mut off), "b\n");
        // Rotated: starts over.
        std::fs::write(&log, "c\n").unwrap();
        assert_eq!(read_new(&log, since, &mut off), "c\n");
        // A log from long before this launch is ignored.
        let later = SystemTime::now() + Duration::from_secs(60);
        let mut off = 0;
        assert_eq!(read_new(&log, later, &mut off), "");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
