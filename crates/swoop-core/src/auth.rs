//! Accounts: offline accounts, and saved Microsoft accounts.
//!
//! Saved Microsoft accounts are listed in `$SWOOP_HOME/accounts.json` (name and UUID only);
//! each account's refresh token is in the OS keychain (secrets.rs, service
//! `com.swoopclient.accounts`, keyed by UUID), and so is its Minecraft access token until it
//! runs out (`com.swoopclient.minecraft`, msa.rs). Files from before the keychain are migrated
//! on load. The app and the CLI can both be running: every change goes through
//! [`AccountStore::update`], which holds a file lock.

use crate::Dirs;
use anyhow::{Context, Result, ensure};
use md5::{Digest, Md5};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Clone)]
pub struct Account {
    pub name: String,
    /// UUID without dashes.
    pub uuid: String,
    pub access_token: String,
    /// "msa" for Microsoft accounts, "legacy" for offline.
    pub user_type: String,
}

/// Debug output never includes the access token (it ends up in logs and bug reports).
impl std::fmt::Debug for Account {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Account")
            .field("name", &self.name)
            .field("uuid", &self.uuid)
            .field("access_token", &"<hidden>")
            .field("user_type", &self.user_type)
            .finish()
    }
}

/// The access token of an account that isn't signed in to Minecraft's services.
pub(crate) const NO_TOKEN: &str = "0";

impl Account {
    /// Whether it can join online-mode servers: signed in, not playing offline.
    pub fn is_online(&self) -> bool {
        self.access_token != NO_TOKEN
    }

    /// Offline account. Joins singleplayer and offline-mode servers only.
    /// The UUID matches what servers compute: Java's
    /// `UUID.nameUUIDFromBytes("OfflinePlayer:" + name)`.
    pub fn offline(name: &str) -> Self {
        let mut hash: [u8; 16] = Md5::digest(format!("OfflinePlayer:{name}")).into();
        hash[6] = (hash[6] & 0x0f) | 0x30; // version 3
        hash[8] = (hash[8] & 0x3f) | 0x80; // IETF variant
        Self {
            name: name.to_string(),
            uuid: hex::encode(hash),
            access_token: NO_TOKEN.into(),
            user_type: "legacy".into(),
        }
    }

    /// The offline account to start the game with. Refused until an account that owns Minecraft
    /// has signed in on this computer (see [`can_play_offline`]).
    pub fn offline_to_play(dirs: &Dirs, name: &str) -> Result<Self> {
        ensure!(can_play_offline(dirs)?, "{SIGN_IN_FIRST}");
        Ok(Self::offline(name))
    }
}

/// The app looks for this text to offer a Sign in button (web/apps/app/src/lib/errors.tsx).
const SIGN_IN_FIRST: &str = "sign in first with the Microsoft account that owns Minecraft: Java \
     Edition; after that you can play offline too";

/// Whether the game may start with an offline name: a Microsoft account is signed in, which
/// msa.rs only saves once Minecraft's services confirm it owns the game. Development builds
/// skip the check, so the launcher can be tested without an account.
pub fn can_play_offline(dirs: &Dirs) -> Result<bool> {
    Ok(cfg!(debug_assertions) || AccountStore::load(dirs)?.has_owner())
}

/// A Microsoft account remembered between launches.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedAccount {
    pub name: String,
    pub uuid: String,
    /// Kept in the keychain; written to accounts.json only by `save_to` (tests, old files).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub refresh_token: String,
}

#[derive(Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct AccountStore {
    pub accounts: Vec<SavedAccount>,
}

impl AccountStore {
    pub fn path(dirs: &Dirs) -> PathBuf {
        dirs.root.join("accounts.json")
    }

    /// Load the list and fill in each refresh token from the keychain. A token still in the
    /// file (from before the keychain) is moved into the keychain and the file rewritten.
    pub fn load(dirs: &Dirs) -> Result<Self> {
        Self::load_locked(&Self::path(dirs), &*crate::secrets::store(dirs))
    }

    pub(crate) fn load_locked(
        path: &Path,
        secrets: &dyn crate::secrets::SecretStore,
    ) -> Result<Self> {
        // Only moving old tokens out of the file changes anything.
        let old = Self::load_from(path)?.has_owner();
        let _lock = old.then(|| crate::secrets::file_lock(path)).transpose()?;
        Self::load_with(path, secrets)
    }

    /// Change the saved accounts: read, `change`, write, with the app and the CLI taking turns.
    /// Saves the list (no secrets) and each token to the keychain; the tokens of accounts that
    /// were removed are deleted from it.
    pub fn update<T>(dirs: &Dirs, change: impl FnOnce(&mut Self) -> T) -> Result<T> {
        Self::update_with(&Self::path(dirs), &*crate::secrets::store(dirs), change)
    }

    pub(crate) fn update_with<T>(
        path: &Path,
        secrets: &dyn crate::secrets::SecretStore,
        change: impl FnOnce(&mut Self) -> T,
    ) -> Result<T> {
        let _lock = crate::secrets::file_lock(path)?;
        let mut store = Self::load_with(path, secrets)?;
        let out = change(&mut store);
        store.save_with(path, secrets)?;
        Ok(out)
    }

    fn load_with(path: &Path, secrets: &dyn crate::secrets::SecretStore) -> Result<Self> {
        let mut store = Self::load_from(path)?;
        let mut migrated = false;
        for a in &mut store.accounts {
            if a.refresh_token.is_empty() {
                a.refresh_token = secrets
                    .get(crate::secrets::ACCOUNTS, &a.uuid)?
                    .unwrap_or_default();
            } else {
                secrets.set(crate::secrets::ACCOUNTS, &a.uuid, &a.refresh_token)?;
                migrated = true;
            }
        }
        if migrated {
            store.without_secrets().save_to(path)?;
        }
        Ok(store)
    }

    fn save_with(&self, path: &Path, secrets: &dyn crate::secrets::SecretStore) -> Result<()> {
        let before = Self::load_from(path).unwrap_or_default();
        for old in &before.accounts {
            if !self.accounts.iter().any(|a| a.uuid == old.uuid) {
                secrets.delete(crate::secrets::ACCOUNTS, &old.uuid)?;
                secrets.delete(crate::secrets::MINECRAFT, &old.uuid)?;
            }
        }
        for a in &self.accounts {
            if !a.refresh_token.is_empty() {
                secrets.set(crate::secrets::ACCOUNTS, &a.uuid, &a.refresh_token)?;
            }
        }
        self.without_secrets().save_to(path)
    }

    fn without_secrets(&self) -> Self {
        Self {
            accounts: self
                .accounts
                .iter()
                .map(|a| SavedAccount {
                    refresh_token: String::new(),
                    ..a.clone()
                })
                .collect(),
        }
    }

    pub fn load_from(path: &Path) -> Result<Self> {
        match std::fs::read(path) {
            Ok(bytes) => serde_json::from_slice(&bytes)
                .with_context(|| format!("reading {}", path.display())),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Self::default()),
            Err(e) => Err(e).with_context(|| format!("reading {}", path.display())),
        }
    }

    /// Atomic write, readable by the owner only.
    pub fn save_to(&self, path: &Path) -> Result<()> {
        crate::secrets::write_private(path, &serde_json::to_vec_pretty(self)?)
    }

    /// Whether an account that owns Minecraft is signed in. A name without its token doesn't
    /// count: anyone can write one into accounts.json.
    fn has_owner(&self) -> bool {
        self.accounts.iter().any(|a| !a.refresh_token.is_empty())
    }

    /// Add or replace (matched by UUID, so renamed accounts update in place).
    pub fn upsert(&mut self, account: SavedAccount) {
        match self.accounts.iter_mut().find(|a| a.uuid == account.uuid) {
            Some(existing) => *existing = account,
            None => self.accounts.push(account),
        }
    }

    /// Find by name (case-insensitive) or UUID.
    pub fn find(&self, name_or_uuid: &str) -> Option<&SavedAccount> {
        self.accounts.iter().find(|a| {
            a.name.eq_ignore_ascii_case(name_or_uuid) || a.uuid.eq_ignore_ascii_case(name_or_uuid)
        })
    }

    pub fn remove(&mut self, name_or_uuid: &str) -> bool {
        let before = self.accounts.len();
        self.accounts.retain(|a| {
            !(a.name.eq_ignore_ascii_case(name_or_uuid)
                || a.uuid.eq_ignore_ascii_case(name_or_uuid))
        });
        self.accounts.len() != before
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn debug_hides_the_token() {
        let mut a = Account::offline("Steve");
        a.access_token = "secret-token".into();
        assert!(!format!("{a:?}").contains("secret-token"));
    }

    #[test]
    fn offline_uuid_matches_java() {
        // UUID.nameUUIDFromBytes("OfflinePlayer:Notch".getBytes(UTF_8))
        assert_eq!(
            Account::offline("Notch").uuid,
            "b50ad385829d3141a2167e7d7539ba7f"
        );
    }

    #[test]
    fn offline_play_needs_a_signed_in_owner() {
        let mut store = AccountStore::default();
        assert!(!store.has_owner());
        let mut steve = SavedAccount {
            name: "Steve".into(),
            uuid: "aaa".into(),
            refresh_token: String::new(),
        };
        store.upsert(steve.clone());
        assert!(!store.has_owner(), "listed, but not signed in");
        steve.refresh_token = "token".into();
        store.upsert(steve);
        assert!(store.has_owner());
        store.remove("Steve");
        assert!(!store.has_owner());
    }

    /// The check itself, in the kind of build it applies to: `cargo test --release`.
    #[test]
    #[cfg(not(debug_assertions))]
    fn release_builds_refuse_offline_play_without_an_owner() {
        let root = std::env::temp_dir().join(format!("swoop-owner-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let e = Account::offline_to_play(&Dirs { root }, "Steve").unwrap_err();
        assert_eq!(e.to_string(), SIGN_IN_FIRST);
    }

    #[test]
    fn tokens_live_in_the_secret_store() {
        use crate::secrets::{ACCOUNTS, FileStore, MINECRAFT, SecretStore};
        let dir = std::env::temp_dir().join(format!("swoop-keychain-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("accounts.json");
        let secrets = FileStore::new(dir.join("mock-keychain.json"));

        // An accounts.json from before the keychain, with the token in it.
        std::fs::write(
            &path,
            r#"{"accounts":[{"name":"Steve","uuid":"aaa","refresh_token":"old-token"}]}"#,
        )
        .unwrap();
        let store = AccountStore::load_with(&path, &secrets).unwrap();
        assert_eq!(store.accounts[0].refresh_token, "old-token");
        assert_eq!(
            secrets.get(ACCOUNTS, "aaa").unwrap().as_deref(),
            Some("old-token")
        );
        let on_disk = std::fs::read_to_string(&path).unwrap();
        assert!(
            !on_disk.contains("old-token"),
            "migrated out of the file: {on_disk}"
        );
        assert!(on_disk.contains("Steve"));

        // Loading again fills it from the store.
        assert_eq!(AccountStore::load_with(&path, &secrets).unwrap(), store);

        // Saving with a new token and a removed account.
        let mut store = store;
        store.upsert(SavedAccount {
            name: "Alex".into(),
            uuid: "bbb".into(),
            refresh_token: "t2".into(),
        });
        store.save_with(&path, &secrets).unwrap();
        assert!(!std::fs::read_to_string(&path).unwrap().contains("t2"));
        assert_eq!(secrets.get(ACCOUNTS, "bbb").unwrap().as_deref(), Some("t2"));
        store.remove("Steve");
        secrets.set(MINECRAFT, "aaa", "1 mc-token").unwrap();
        secrets.set(MINECRAFT, "bbb", "1 mc-token").unwrap();
        store.save_with(&path, &secrets).unwrap();
        for service in [ACCOUNTS, MINECRAFT] {
            assert_eq!(
                secrets.get(service, "aaa").unwrap(),
                None,
                "removed accounts' tokens are deleted"
            );
            assert!(secrets.get(service, "bbb").unwrap().is_some());
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Changes made at the same time (the app and the CLI) all stay, tokens too.
    #[test]
    fn updates_dont_undo_each_other() {
        use crate::secrets::FileStore;
        let dir = crate::net::tests::temp("accounts-race");
        let path = dir.join("accounts.json");
        let secrets = || FileStore::new(dir.join("secrets.json"));
        std::thread::scope(|s| {
            for t in 0..4 {
                let (path, secrets) = (&path, &secrets);
                s.spawn(move || {
                    for i in 0..5 {
                        let id = format!("{t}-{i}");
                        AccountStore::update_with(path, &secrets(), |store| {
                            store.upsert(SavedAccount {
                                name: id.clone(),
                                uuid: id.clone(),
                                refresh_token: id,
                            });
                        })
                        .unwrap();
                    }
                });
            }
        });
        let store = AccountStore::load_with(&path, &secrets()).unwrap();
        assert_eq!(store.accounts.len(), 20);
        assert!(store.accounts.iter().all(|a| a.refresh_token == a.uuid));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn store_round_trip() {
        let dir = std::env::temp_dir().join(format!("swoop-accounts-test-{}", std::process::id()));
        let path = dir.join("accounts.json");
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(
            AccountStore::load_from(&path).unwrap(),
            AccountStore::default()
        );

        let mut store = AccountStore::default();
        store.upsert(SavedAccount {
            name: "Steve".into(),
            uuid: "aaa".into(),
            refresh_token: "r1".into(),
        });
        store.upsert(SavedAccount {
            name: "Alex".into(),
            uuid: "bbb".into(),
            refresh_token: "r2".into(),
        });
        // Rename + rotated token for the same UUID replaces the entry.
        store.upsert(SavedAccount {
            name: "Steve2".into(),
            uuid: "aaa".into(),
            refresh_token: "r3".into(),
        });
        store.save_to(&path).unwrap();

        let loaded = AccountStore::load_from(&path).unwrap();
        assert_eq!(loaded, store);
        assert_eq!(loaded.accounts.len(), 2);
        assert_eq!(loaded.find("steve2").unwrap().refresh_token, "r3");
        assert!(loaded.find("Steve").is_none());

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(&path).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }

        let mut loaded = loaded;
        assert!(loaded.remove("ALEX"));
        assert!(!loaded.remove("nobody"));
        assert_eq!(loaded.accounts.len(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
