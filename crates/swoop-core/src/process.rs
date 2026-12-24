//! A game and everything it started, as one thing to stop. A wrapper command (a script, a
//! profiler, GameMode) runs Java as a process of its own, which outlives the wrapper when
//! only the wrapper is killed. On Unix the game gets a process group; on Windows, a Job
//! Object. Neither ties the game to Swoop: if Swoop goes away, the game keeps running.

use tokio::process::{Child, Command};

pub(crate) struct Tree(imp::Tree);

impl Tree {
    /// Start `command` with its own tree.
    pub(crate) fn spawn(command: &mut Command) -> std::io::Result<(Child, Self)> {
        imp::prepare(command);
        let child = command.spawn()?;
        let tree = imp::Tree::of(&child);
        Ok((child, Self(tree)))
    }

    /// Stop everything in the tree, then wait for `child`, its first process.
    pub(crate) async fn kill(&self, child: &mut Child) -> Option<std::process::ExitStatus> {
        // Only while `child` hasn't been waited for: its number can't belong to anyone else.
        if child.id().is_some() {
            self.0.kill();
        }
        let _ = child.kill().await;
        child.wait().await.ok()
    }
}

#[cfg(unix)]
mod imp {
    use tokio::process::{Child, Command};

    pub(super) struct Tree(Option<libc::pid_t>);

    pub(super) fn prepare(command: &mut Command) {
        // A new group, with the child's own process id as its number.
        command.process_group(0);
    }

    impl Tree {
        pub(super) fn of(child: &Child) -> Self {
            Self(child.id().and_then(|id| id.try_into().ok()))
        }

        pub(super) fn kill(&self) {
            if let Some(group) = self.0.filter(|g| *g > 1) {
                // SAFETY: a plain system call, with no pointers.
                unsafe { libc::killpg(group, libc::SIGKILL) };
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

        pub(super) fn kill(&self) {
            if let Some(job) = &self.0 {
                // SAFETY: an open job handle, owned by `self`.
                unsafe { TerminateJobObject(job.as_raw_handle(), 1) };
            }
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::Tree;
    use std::process::Stdio;
    use std::time::Duration;
    use tokio::io::{AsyncBufReadExt, BufReader};
    use tokio::process::Command;

    /// A wrapper script that runs the game as a child of its own.
    #[tokio::test]
    async fn stopping_a_wrapper_stops_what_it_runs() {
        let mut command = Command::new("sh");
        command
            .args(["-c", "sleep 300 & echo $!; wait"])
            .stdout(Stdio::piped());
        let (mut child, tree) = Tree::spawn(&mut command).unwrap();
        let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
        let game: libc::pid_t = lines.next_line().await.unwrap().unwrap().parse().unwrap();
        // SAFETY: signal 0 only asks whether the process is there.
        let runs = || unsafe { libc::kill(game, 0) } == 0;
        assert!(runs());
        assert!(tree.kill(&mut child).await.is_some());
        // Whoever inherits it (init) takes a moment to clear it away.
        for _ in 0..100 {
            if !runs() {
                return;
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        panic!("the game outlived its wrapper");
    }
}
