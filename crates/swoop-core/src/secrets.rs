//! Sign-in secrets (Microsoft refresh tokens, Minecraft access tokens, Swoop API sessions) live in the OS keychain:
//! macOS Keychain, Windows Credential Manager, or the Secret Service on Linux. When there's
//! no keychain to use (a Linux box without a Secret Service), they fall back to an
//! owner-only file, `$SWOOP_HOME/secrets.json`, and Swoop says so once in its log.
//! No crypto of our own: the OS store protects them.

use crate::Dirs;
use anyhow::{Context, Result};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

/// Keychain service names, one per kind of secret.
pub const ACCOUNTS: &str = "com.swoopclient.accounts";
pub const CLOUD: &str = "com.swoopclient.cloud";
/// Each account's Minecraft access token, until it runs out (msa.rs).
pub const MINECRAFT: &str = "com.swoopclient.minecraft";

pub trait SecretStore: Send + Sync {
    fn get(&self, service: &str, key: &str) -> Result<Option<String>>;
    fn set(&self, service: &str, key: &str, value: &str) -> Result<()>;
    fn delete(&self, service: &str, key: &str) -> Result<()>;
}

/// The store to use: the OS keychain when it works, else the owner-only file.
pub fn store(dirs: &Dirs) -> Box<dyn SecretStore> {
    if std::env::var_os("SWOOP_SECRETS_FILE").is_none() && keychain_works() {
        return Box::new(Keychain);
    }
    static WARNED: std::sync::Once = std::sync::Once::new();
    WARNED.call_once(|| {
        eprintln!(
            "Swoop: no system keychain available; keeping sign-in secrets in {} (readable only by you)",
            FileStore::path(dirs).display()
        );
    });
    Box::new(FileStore::new(FileStore::path(dirs)))
}

#[cfg(any(target_os = "macos", windows, target_os = "linux"))]
fn keychain_works() -> bool {
    // Reading a key that doesn't exist answers NoEntry from a working keychain, and a
    // platform/access error from a missing one.
    match keyring::Entry::new(ACCOUNTS, "swoop-probe").and_then(|e| e.get_password()) {
        Ok(_) | Err(keyring::Error::NoEntry) => true,
        Err(_) => false,
    }
}

#[cfg(not(any(target_os = "macos", windows, target_os = "linux")))]
fn keychain_works() -> bool {
    false
}

/// The OS keychain.
pub struct Keychain;

#[cfg(any(target_os = "macos", windows, target_os = "linux"))]
impl SecretStore for Keychain {
    fn get(&self, service: &str, key: &str) -> Result<Option<String>> {
        let entry = keyring::Entry::new(service, key)?;
        let value = if service == MINECRAFT {
            entry
                .get_secret()
                .map(|b| String::from_utf8_lossy(&b).into_owned())
        } else {
            entry.get_password()
        };
        match value {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e).context("reading from the keychain"),
        }
    }
    fn set(&self, service: &str, key: &str, value: &str) -> Result<()> {
        let entry = keyring::Entry::new(service, key)?;
        // Windows keeps at most 2560 bytes, and stores a password as UTF-16: a Minecraft token
        // only fits as plain bytes.
        if service == MINECRAFT {
            entry.set_secret(value.as_bytes())
        } else {
            entry.set_password(value)
        }
        .context("saving to the keychain")
    }
    fn delete(&self, service: &str, key: &str) -> Result<()> {
        match keyring::Entry::new(service, key)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e).context("removing from the keychain"),
        }
    }
}

#[cfg(not(any(target_os = "macos", windows, target_os = "linux")))]
impl SecretStore for Keychain {
    fn get(&self, _: &str, _: &str) -> Result<Option<String>> {
        Ok(None)
    }
    fn set(&self, _: &str, _: &str, _: &str) -> Result<()> {
        anyhow::bail!("no keychain on this system")
    }
    fn delete(&self, _: &str, _: &str) -> Result<()> {
        Ok(())
    }
}

/// Fallback: `{ "<service>/<key>": "<secret>" }` in an owner-only file. Also the test store.
/// Changes take a file lock, so the app and the CLI don't undo each other's.
pub struct FileStore {
    path: PathBuf,
}

impl FileStore {
    pub fn path(dirs: &Dirs) -> PathBuf {
        dirs.root.join("secrets.json")
    }

    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    fn read(&self) -> BTreeMap<String, String> {
        std::fs::read(&self.path)
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default()
    }

    fn write(&self, map: &BTreeMap<String, String>) -> Result<()> {
        write_private(&self.path, &serde_json::to_vec_pretty(map)?)
    }
}

impl SecretStore for FileStore {
    fn get(&self, service: &str, key: &str) -> Result<Option<String>> {
        Ok(self.read().get(&format!("{service}/{key}")).cloned())
    }
    fn set(&self, service: &str, key: &str, value: &str) -> Result<()> {
        let _lock = file_lock(&self.path)?;
        let mut m = self.read();
        m.insert(format!("{service}/{key}"), value.to_string());
        self.write(&m)
    }
    fn delete(&self, service: &str, key: &str) -> Result<()> {
        let _lock = file_lock(&self.path)?;
        let mut m = self.read();
        if m.remove(&format!("{service}/{key}")).is_some() {
            self.write(&m)?;
        }
        Ok(())
    }
}

/// Held while `path` is read, changed and written back, by the app or the CLI: the other one
/// waits. The lock is a file next to it, `<name>.lock`; dropping the result lets go.
pub(crate) fn file_lock(path: &Path) -> Result<std::fs::File> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let lock = path.with_extension("lock");
    let file = std::fs::File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(&lock)
        .with_context(|| format!("opening {}", lock.display()))?;
    file.lock()
        .with_context(|| format!("locking {}", lock.display()))?;
    Ok(file)
}

/// Atomic write, readable by the owner only.
pub fn write_private(path: &Path, bytes: &[u8]) -> Result<()> {
    use std::io::Write;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = crate::net::unique_sibling(path, "part");
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let written = opts.open(&tmp).and_then(|mut f| {
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        std::fs::rename(&tmp, path)
    });
    if let Err(e) = written {
        let _ = std::fs::remove_file(&tmp);
        return Err(e).with_context(|| format!("writing {}", path.display()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Talks to the real keychain: `cargo test -p swoop-core real_keychain -- --ignored`.
    /// Creates `com.swoopclient.accounts` / `swoop-selftest` and removes it again.
    #[cfg(any(target_os = "macos", windows, target_os = "linux"))]
    #[test]
    #[ignore]
    fn real_keychain() {
        assert!(keychain_works(), "no keychain available");
        let k = Keychain;
        k.set(ACCOUNTS, "swoop-selftest", "secret-value").unwrap();
        assert_eq!(
            k.get(ACCOUNTS, "swoop-selftest").unwrap().as_deref(),
            Some("secret-value")
        );
        if std::env::var_os("SWOOP_KEEP_SELFTEST").is_none() {
            k.delete(ACCOUNTS, "swoop-selftest").unwrap();
            assert_eq!(k.get(ACCOUNTS, "swoop-selftest").unwrap(), None);
        }
    }

    #[test]
    fn file_store() {
        let path = std::env::temp_dir().join(format!("swoop-secrets-{}.json", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let s = FileStore::new(path.clone());
        assert_eq!(s.get(ACCOUNTS, "u1").unwrap(), None);
        s.set(ACCOUNTS, "u1", "tok").unwrap();
        s.set(CLOUD, "u1", "other").unwrap();
        assert_eq!(s.get(ACCOUNTS, "u1").unwrap().as_deref(), Some("tok"));
        assert_eq!(s.get(CLOUD, "u1").unwrap().as_deref(), Some("other"));
        s.delete(ACCOUNTS, "u1").unwrap();
        assert_eq!(s.get(ACCOUNTS, "u1").unwrap(), None);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_file(path.with_extension("lock"));
    }

    /// Two stores on one file (the app and the CLI) changing it at once keep each other's keys.
    #[test]
    fn file_store_changes_dont_undo_each_other() {
        let dir = crate::net::tests::temp("secrets-race");
        let path = dir.join("secrets.json");
        std::thread::scope(|s| {
            for t in 0..4 {
                let path = path.clone();
                s.spawn(move || {
                    let store = FileStore::new(path);
                    for i in 0..10 {
                        store.set(ACCOUNTS, &format!("{t}-{i}"), "x").unwrap();
                    }
                });
            }
        });
        assert_eq!(FileStore::new(path).read().len(), 40);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
