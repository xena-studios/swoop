//! Install locks: one install of a Minecraft version at a time, across this process (two
//! instances of the same version starting together) and across processes (the app and the
//! CLI). Libraries and assets are shared, and Forge's installer steps share a work folder,
//! so two installs of the same version must not run side by side.
//!
//! Run locks: a game running from the app or the CLI holds one, so either can tell.

use crate::{Dirs, Event, Reporter};
use anyhow::{Context, Result};
use std::collections::HashMap;
use std::fs::{File, TryLockError};
use std::path::PathBuf;
use std::sync::{Arc, LazyLock, Mutex};

/// Held for the length of an install; dropping it lets the next one in.
pub struct InstallLock {
    // Field order matters: the file lock is released before the in-process one.
    _file: File,
    _guard: tokio::sync::OwnedMutexGuard<()>,
    _busy: Busy,
}

static LOCAL: LazyLock<Mutex<HashMap<PathBuf, Arc<tokio::sync::Mutex<()>>>>> =
    LazyLock::new(Default::default);

/// `<root>/locks/install-<game>.lock`, the game version with anything odd replaced.
fn lock_path(dirs: &Dirs, game: &str) -> PathBuf {
    let key: String = game
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '_'
            }
        })
        .collect();
    dirs.root.join("locks").join(format!("install-{key}.lock"))
}

/// Wait for any other install of `game` (in this process or another) and take the lock.
pub async fn install(dirs: &Dirs, game: &str, report: &Reporter) -> Result<InstallLock> {
    let path = lock_path(dirs, game);
    let local = LOCAL
        .lock()
        .unwrap()
        .entry(path.clone())
        .or_default()
        .clone();
    let guard = match local.clone().try_lock_owned() {
        Ok(g) => g,
        Err(_) => {
            report(Event::Stage(format!(
                "Waiting for another install of Minecraft {game}"
            )));
            local.lock_owned().await
        }
    };
    std::fs::create_dir_all(path.parent().unwrap())?;
    let file = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(&path)
        .with_context(|| format!("opening {}", path.display()))?;
    let file = match file.try_lock() {
        Ok(()) => file,
        Err(TryLockError::WouldBlock) => {
            // The app or the CLI is installing it: wait without holding up the runtime.
            report(Event::Stage(format!(
                "Waiting for another install of Minecraft {game}"
            )));
            tokio::task::spawn_blocking(move || file.lock().map(|()| file))
                .await?
                .with_context(|| format!("locking {}", path.display()))?
        }
        Err(TryLockError::Error(e)) => {
            return Err(e).with_context(|| format!("locking {}", path.display()));
        }
    };
    Ok(InstallLock {
        _file: file,
        _guard: guard,
        _busy: Busy::start(),
    })
}

static BUSY: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

/// Marks work that writes into Swoop's data folder (an install, an import) for as long as
/// it's held, so the folder isn't moved underneath it ([`data_in_use`]).
pub struct Busy(());

impl Busy {
    pub fn start() -> Self {
        BUSY.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        Self(())
    }
}

impl Drop for Busy {
    fn drop(&mut self) {
        BUSY.fetch_sub(1, std::sync::atomic::Ordering::SeqCst);
    }
}

/// Whether anything is using Swoop's data folder: an install or import in this process, or
/// an install or a game from the app or the CLI.
pub fn data_in_use(dirs: &Dirs) -> bool {
    if BUSY.load(std::sync::atomic::Ordering::SeqCst) > 0 {
        return true;
    }
    let Ok(entries) = std::fs::read_dir(dirs.root.join("locks")) else {
        return false;
    };
    entries.flatten().any(|e| {
        File::options()
            .write(true)
            .open(e.path())
            .is_ok_and(|f| matches!(f.try_lock(), Err(TryLockError::WouldBlock)))
    })
}

/// Held by the app or the CLI while an instance's game runs, so the other one can tell (and
/// not delete or rename it underneath the game). The OS lets go if the launcher dies.
pub struct RunLock {
    _file: File,
}

/// `<root>/locks/run-<hash of the name>.lock`: one per instance, any case.
fn run_path(dirs: &Dirs, name: &str) -> PathBuf {
    let key = crate::net::sha1_hex(name.trim().to_lowercase().as_bytes());
    dirs.root
        .join("locks")
        .join(format!("run-{}.lock", &key[..16]))
}

fn open_run(dirs: &Dirs, name: &str) -> Result<File> {
    let path = run_path(dirs, name);
    std::fs::create_dir_all(path.parent().unwrap())?;
    File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(&path)
        .with_context(|| format!("opening {}", path.display()))
}

/// Mark `name` as running. Fails when it already runs (from the app or the CLI).
pub fn running(dirs: &Dirs, name: &str) -> Result<RunLock> {
    let file = open_run(dirs, name)?;
    match file.try_lock() {
        Ok(()) => Ok(RunLock { _file: file }),
        Err(TryLockError::WouldBlock) => anyhow::bail!("{name} is already running"),
        Err(TryLockError::Error(e)) => Err(e).context("checking whether the game runs"),
    }
}

/// Whether `name`'s game runs, started by this app or the CLI.
pub fn is_running(dirs: &Dirs, name: &str) -> bool {
    let Ok(file) = open_run(dirs, name) else {
        return false;
    };
    matches!(file.try_lock(), Err(TryLockError::WouldBlock))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn running_games_are_seen_from_anywhere() {
        let root = std::env::temp_dir().join(format!("swoop-runlock-{}", std::process::id()));
        let dirs = Dirs { root: root.clone() };
        assert!(!is_running(&dirs, "Survival"));
        let held = running(&dirs, "Survival").unwrap();
        assert!(is_running(&dirs, "survival"));
        assert!(running(&dirs, "Survival").is_err());
        assert!(!is_running(&dirs, "Creative"));
        assert!(data_in_use(&dirs));
        drop(held);
        // A child another test is forking at this moment holds a copy of the lock's file
        // until it execs, so let go may take a moment.
        let free = (0..50).any(|_| {
            !is_running(&dirs, "Survival") || {
                std::thread::sleep(Duration::from_millis(20));
                false
            }
        });
        assert!(free);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[tokio::test]
    async fn one_install_of_a_version_at_a_time() {
        let root = std::env::temp_dir().join(format!("swoop-lock-{}", std::process::id()));
        let dirs = Dirs { root: root.clone() };
        let first = install(&dirs, "1.8.9", &crate::silent()).await.unwrap();
        // Another version isn't held up.
        let other = install(&dirs, "1.21.4", &crate::silent()).await.unwrap();
        drop(other);
        let dirs2 = dirs.clone();
        let second =
            tokio::spawn(
                async move { install(&dirs2, "1.8.9", &crate::silent()).await.map(|_| ()) },
            );
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert!(!second.is_finished());
        drop(first);
        tokio::time::timeout(Duration::from_secs(5), second)
            .await
            .unwrap()
            .unwrap()
            .unwrap();
        let _ = std::fs::remove_dir_all(&root);
    }
}
