//! A game, or a command of the player's, and everything it started, as one thing to stop. A
//! wrapper command (a script, a profiler, GameMode) runs Java as a process of its own, which
//! outlives the wrapper when only the wrapper is killed. On Unix the game gets a process
//! group; on Windows, a Job Object. Neither ties the game to Swoop: if Swoop goes away, the
//! game keeps running.

use std::process::{ExitStatus, Output};
use std::time::Duration;
use tokio::process::{Child, Command};

pub struct Tree(imp::Tree);

impl Tree {
    /// Start `command` with its own tree.
    pub fn spawn(command: &mut Command) -> std::io::Result<(Child, Self)> {
        imp::prepare(command);
        let child = command.spawn()?;
        let tree = imp::Tree::of(&child);
        Ok((child, Self(tree)))
    }

    /// Stop everything in the tree, then wait for `child`, its first process.
    pub async fn kill(&self, child: &mut Child) -> Option<ExitStatus> {
        // Only while `child` hasn't been waited for: its number can't belong to anyone else.
        if child.id().is_some() {
            self.0.kill();
        }
        let _ = child.kill().await;
        child.wait().await.ok()
    }

    /// Wait for `child` in a terminal: Ctrl-C there, closing it, and a request to quit are
    /// passed on, since the terminal itself doesn't reach the tree. The game gets to save and
    /// exit; asked a second time, it's stopped.
    pub async fn wait(&self, child: &mut Child) -> std::io::Result<ExitStatus> {
        let mut signals = imp::Signals::listen()?;
        let mut asked = false;
        loop {
            tokio::select! {
                status = child.wait() => return status,
                signal = signals.next() => {
                    // `child` hasn't been waited for, as in `kill`.
                    if asked {
                        self.0.kill();
                    } else {
                        self.0.pass_on(signal);
                    }
                    asked = true;
                }
            }
        }
    }

    /// Stop everything in the tree when the result is dropped, unless it was
    /// [`StopOnDrop::finished`]. Drop it before the child.
    pub(crate) fn stop_on_drop(self) -> StopOnDrop {
        StopOnDrop(Some(self))
    }
}

pub(crate) struct StopOnDrop(Option<Tree>);

impl StopOnDrop {
    /// It ended by itself: there's nothing left to stop.
    pub(crate) fn finished(mut self) {
        self.0 = None;
    }
}

impl Drop for StopOnDrop {
    fn drop(&mut self) {
        if let Some(tree) = &self.0 {
            tree.0.kill();
        }
    }
}

/// What `command` printed (its output has to be piped), or `None` when it was still running
/// after `limit`. Stopped then, or by dropping this, means with everything it started.
pub(crate) async fn output(
    command: &mut Command,
    limit: Duration,
) -> std::io::Result<Option<Output>> {
    let (child, tree) = Tree::spawn(command.kill_on_drop(true))?;
    let output = child.wait_with_output();
    tokio::pin!(output);
    // Declared last, so it goes first: the child is still there when the tree is stopped.
    let running = tree.stop_on_drop();
    match tokio::time::timeout(limit, &mut output).await {
        Ok(done) => {
            running.finished();
            done.map(Some)
        }
        Err(_) => Ok(None),
    }
}

/// What a process is using right now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Usage {
    pub memory_mb: u64,
    /// Processor time used since it started, over all cores, in milliseconds.
    pub cpu_ms: u64,
}

/// `None` once it has ended, or where the system won't say.
pub fn usage(pid: u32) -> Option<Usage> {
    usage::of(pid)
}

/// Ends when Ctrl-C is pressed, the terminal closes or the system asks this process to quit.
pub async fn interrupted() -> std::io::Result<()> {
    imp::Signals::listen()?.next().await;
    Ok(())
}

#[cfg(target_os = "macos")]
mod usage {
    use super::Usage;

    /// Memory as Activity Monitor counts it.
    pub(super) fn of(pid: u32) -> Option<Usage> {
        let pid = pid.try_into().ok()?;
        // SAFETY: plain numbers, for which all zeroes is a value.
        let mut info: libc::rusage_info_v4 = unsafe { std::mem::zeroed() };
        // SAFETY: `info` is the struct this flavour fills in, and outlives the call.
        let failed = unsafe {
            libc::proc_pid_rusage(
                pid,
                libc::RUSAGE_INFO_V4,
                (&raw mut info).cast::<libc::rusage_info_t>(),
            )
        };
        if failed != 0 {
            return None;
        }
        let ticks = u128::from(info.ri_user_time) + u128::from(info.ri_system_time);
        let (numer, denom) = timebase();
        Some(Usage {
            memory_mb: info.ri_phys_footprint / 1024 / 1024,
            cpu_ms: (ticks * u128::from(numer) / u128::from(denom) / 1_000_000) as u64,
        })
    }

    /// The system counts processor time in ticks of its own clock: 1 ns on Intel, 125/3 ns on
    /// Apple silicon.
    fn timebase() -> (u32, u32) {
        #[repr(C)]
        struct Timebase {
            numer: u32,
            denom: u32,
        }
        unsafe extern "C" {
            fn mach_timebase_info(info: *mut Timebase) -> libc::c_int;
        }
        let mut base = Timebase { numer: 0, denom: 0 };
        // SAFETY: `base` has the layout of the system's struct and outlives the call.
        let failed = unsafe { mach_timebase_info(&raw mut base) };
        if failed != 0 || base.denom == 0 {
            return (1, 1);
        }
        (base.numer, base.denom)
    }
}

#[cfg(target_os = "linux")]
mod usage {
    use super::Usage;

    pub(super) fn of(pid: u32) -> Option<Usage> {
        let status = std::fs::read_to_string(format!("/proc/{pid}/status")).ok()?;
        let kb: u64 = status
            .lines()
            .find_map(|l| l.strip_prefix("VmRSS:"))?
            .split_whitespace()
            .next()?
            .parse()
            .ok()?;
        let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
        // The name, in brackets, can hold spaces and brackets; the numbers follow it. User and
        // system time are fields 14 and 15, and the first one after the name is 3.
        let mut fields = stat[stat.rfind(')')? + 1..].split_whitespace().skip(11);
        let user: u64 = fields.next()?.parse().ok()?;
        let system: u64 = fields.next()?.parse().ok()?;
        // SAFETY: a plain system call, with no pointers.
        let per_second = u64::try_from(unsafe { libc::sysconf(libc::_SC_CLK_TCK) }).ok()?;
        Some(Usage {
            memory_mb: kb / 1024,
            cpu_ms: (user + system) * 1000 / per_second.max(1),
        })
    }
}

#[cfg(windows)]
mod usage {
    use super::Usage;
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use windows_sys::Win32::Foundation::FILETIME;
    use windows_sys::Win32::System::ProcessStatus::{
        K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS,
    };
    use windows_sys::Win32::System::Threading::{
        GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
    };

    pub(super) fn of(pid: u32) -> Option<Usage> {
        // SAFETY: a plain system call, with no pointers.
        let process = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        if process.is_null() {
            return None;
        }
        // SAFETY: a handle this just opened, owned by nobody else.
        let process = unsafe { OwnedHandle::from_raw_handle(process) };
        let size = size_of::<PROCESS_MEMORY_COUNTERS>() as u32;
        // SAFETY: plain numbers, for which all zeroes is a value.
        let mut memory: PROCESS_MEMORY_COUNTERS = unsafe { std::mem::zeroed() };
        memory.cb = size;
        // SAFETY: the handle is open, and `memory` is as big as `size` says.
        if unsafe { K32GetProcessMemoryInfo(process.as_raw_handle(), &raw mut memory, size) } == 0 {
            return None;
        }
        let zero = FILETIME {
            dwLowDateTime: 0,
            dwHighDateTime: 0,
        };
        let (mut made, mut ended, mut kernel, mut user) = (zero, zero, zero, zero);
        // SAFETY: the handle is open, and the four times outlive the call.
        let told = unsafe {
            GetProcessTimes(
                process.as_raw_handle(),
                &raw mut made,
                &raw mut ended,
                &raw mut kernel,
                &raw mut user,
            )
        };
        if told == 0 {
            return None;
        }
        // In units of 100 ns.
        let ticks = |t: FILETIME| (u64::from(t.dwHighDateTime) << 32) | u64::from(t.dwLowDateTime);
        Some(Usage {
            memory_mb: memory.WorkingSetSize as u64 / 1024 / 1024,
            cpu_ms: (ticks(kernel) + ticks(user)) / 10_000,
        })
    }
}

#[cfg(not(any(target_os = "macos", target_os = "linux", windows)))]
mod usage {
    pub(super) fn of(_pid: u32) -> Option<super::Usage> {
        None
    }
}

#[cfg(test)]
mod usage_tests {
    use super::usage;

    #[test]
    fn this_process_uses_memory_and_time() {
        let before = usage(std::process::id()).expect("this process is running");
        assert!(before.memory_mb > 0 && before.memory_mb < 100_000);
        // Busy for a while: the time used goes up by about as much.
        let start = std::time::Instant::now();
        let mut n = 0u64;
        while start.elapsed().as_millis() < 300 {
            n = std::hint::black_box(n.wrapping_mul(31).wrapping_add(7));
        }
        let used = usage(std::process::id()).unwrap().cpu_ms - before.cpu_ms;
        assert!(used >= 50, "only {used} ms");
        assert!(used < 60_000, "{used} ms is in the wrong unit");
    }

    #[test]
    fn a_process_that_is_not_there_uses_nothing() {
        assert_eq!(usage(u32::MAX - 1), None);
    }
}

#[cfg(unix)]
mod imp {
    use tokio::process::{Child, Command};
    use tokio::signal::unix::{Signal, SignalKind, signal};

    pub(super) struct Tree(Option<libc::pid_t>);

    pub(super) struct Signals([Signal; 3]);

    impl Signals {
        pub(super) fn listen() -> std::io::Result<Self> {
            Ok(Self([
                signal(SignalKind::interrupt())?,
                signal(SignalKind::terminate())?,
                signal(SignalKind::hangup())?,
            ]))
        }

        /// The next one's number.
        pub(super) async fn next(&mut self) -> libc::c_int {
            let [interrupt, terminate, hangup] = &mut self.0;
            tokio::select! {
                _ = interrupt.recv() => libc::SIGINT,
                _ = terminate.recv() => libc::SIGTERM,
                _ = hangup.recv() => libc::SIGHUP,
            }
        }
    }

    pub(super) fn prepare(command: &mut Command) {
        // A new group, with the child's own process id as its number.
        command.process_group(0);
    }

    impl Tree {
        pub(super) fn of(child: &Child) -> Self {
            Self(child.id().and_then(|id| id.try_into().ok()))
        }

        pub(super) fn kill(&self) {
            self.pass_on(libc::SIGKILL);
        }

        pub(super) fn pass_on(&self, signal: libc::c_int) {
            if let Some(group) = self.0.filter(|g| *g > 1) {
                // SAFETY: a plain system call, with no pointers.
                unsafe { libc::killpg(group, signal) };
            }
        }
    }
}

#[cfg(windows)]
mod imp {
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use tokio::process::{Child, Command};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, TerminateJobObject,
    };

    pub(super) struct Signals(tokio::signal::windows::CtrlC);

    impl Signals {
        pub(super) fn listen() -> std::io::Result<Self> {
            tokio::signal::windows::ctrl_c().map(Self)
        }

        pub(super) async fn next(&mut self) {
            self.0.recv().await;
        }
    }

    /// `None` when Windows wouldn't make the job; then only the child itself is stopped.
    pub(super) struct Tree(Option<OwnedHandle>);

    pub(super) fn prepare(_command: &mut Command) {}

    impl Tree {
        /// What the child starts from now on joins the job with it.
        pub(super) fn of(child: &Child) -> Self {
            let Some(process) = child.raw_handle() else {
                return Self(None);
            };
            // SAFETY: both pointers may be null (default security, no name).
            let job = unsafe { CreateJobObjectW(std::ptr::null(), std::ptr::null()) };
            if job.is_null() {
                return Self(None);
            }
            // SAFETY: a handle this just made, owned by nobody else.
            let job = unsafe { OwnedHandle::from_raw_handle(job) };
            // SAFETY: both handles are open: `job` is owned here and `child` holds `process`.
            let added = unsafe { AssignProcessToJobObject(job.as_raw_handle(), process) };
            Self((added != 0).then_some(job))
        }

        /// Windows tells everything in the console about Ctrl-C itself.
        pub(super) fn pass_on(&self, _signal: ()) {}

        pub(super) fn kill(&self) {
            if let Some(job) = &self.0 {
                // SAFETY: an open job handle, owned by `self`.
                unsafe { TerminateJobObject(job.as_raw_handle(), 1) };
            }
        }
    }
}

#[cfg(all(test, unix))]
pub(crate) mod tests {
    use super::Tree;
    use std::process::Stdio;
    use std::time::Duration;
    use tokio::io::{AsyncBufReadExt, BufReader};
    use tokio::process::{Child, Command};

    pub(crate) fn runs(pid: libc::pid_t) -> bool {
        // SAFETY: signal 0 only asks whether the process is there.
        unsafe { libc::kill(pid, 0) == 0 }
    }

    /// Whether it's gone; whoever inherits it (init) takes a moment to clear it away.
    pub(crate) async fn gone(pid: libc::pid_t) -> bool {
        for _ in 0..100 {
            if !runs(pid) {
                return true;
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        false
    }

    /// A wrapper script that runs the game as a child of its own, and the game's number.
    async fn wrapped() -> (Child, Tree, libc::pid_t) {
        let mut command = Command::new("sh");
        command
            .args(["-c", "sleep 300 & echo $!; wait"])
            .stdout(Stdio::piped());
        let (mut child, tree) = Tree::spawn(&mut command).unwrap();
        let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
        let game = lines.next_line().await.unwrap().unwrap().parse().unwrap();
        assert!(runs(game));
        (child, tree, game)
    }

    #[tokio::test]
    async fn stopping_a_wrapper_stops_what_it_runs() {
        let (mut child, tree, game) = wrapped().await;
        assert!(tree.kill(&mut child).await.is_some());
        assert!(gone(game).await, "the game outlived its wrapper");
    }

    /// The startup watchdog gives up on a hung game: the game goes, not only its wrapper.
    #[tokio::test]
    async fn a_hung_start_is_stopped_whole() {
        let (mut child, tree, game) = wrapped().await;
        let limits = crate::startup::Limits {
            stall: Duration::from_secs(1),
            fatal_grace: Duration::from_secs(1),
        };
        // Its log starts, then says nothing more.
        let dir = crate::net::tests::temp("process-hung");
        crate::net::write_atomic(&dir.join("logs/latest.log"), b"starting\n").unwrap();
        let (_, why) = crate::startup::wait(&mut child, &tree, &dir, limits)
            .await
            .unwrap();
        assert!(why.is_some());
        assert!(gone(game).await, "the game outlived its wrapper");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn a_signal_reaches_the_whole_tree() {
        let (mut child, tree, game) = wrapped().await;
        tree.0.pass_on(libc::SIGTERM);
        assert!(!child.wait().await.unwrap().success());
        assert!(gone(game).await);
    }

    /// A Java that never answers doesn't stay behind.
    #[tokio::test]
    async fn output_gives_up_on_the_whole_tree() {
        let dir = crate::net::tests::temp("process-output");
        let mut command = Command::new("sh");
        command
            .args(["-c", "sleep 300 & echo $! > pid; wait"])
            .current_dir(&dir)
            .stdout(Stdio::piped());
        let out = super::output(&mut command, Duration::from_secs(2)).await;
        assert!(out.unwrap().is_none());
        let pid = std::fs::read_to_string(dir.join("pid")).unwrap();
        assert!(gone(pid.trim().parse().unwrap()).await);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
