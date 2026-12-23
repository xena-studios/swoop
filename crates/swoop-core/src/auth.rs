//! Accounts: offline accounts, and saved Microsoft accounts.
//!
//! Saved Microsoft accounts are listed in `$SWOOP_HOME/accounts.json` (name and UUID only);
//! each account's refresh token is in the OS keychain (secrets.rs, service
//! `com.swoopclient.accounts`, keyed by UUID). Minecraft access tokens are fetched fresh at
//! each launch and never stored. Files from before the keychain are migrated on load.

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

impl Account {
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
            access_token: "0".into(),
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
        Self::load_with(&Self::path(dirs), &*crate::secrets::store(dirs))
    }

    /// Save the list (no secrets) and each token to the keychain; tokens of accounts that
    /// were removed are deleted from the keychain.
    pub fn save(&self, dirs: &Dirs) -> Result<()> {
        self.save_with(&Self::path(dirs), &*crate::secrets::store(dirs))
    }

    pub fn load_with(path: &Path, secrets: &dyn crate::secrets::SecretStore) -> Result<Self> {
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

    pub fn save_with(&self, path: &Path, secrets: &dyn crate::secrets::SecretStore) -> Result<()> {
        let before = Self::load_from(path).unwrap_or_default();
        for old in &before.accounts {
            if !self.accounts.iter().any(|a| a.uuid == old.uuid) {
                secrets.delete(crate::secrets::ACCOUNTS, &old.uuid)?;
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
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let tmp = path.with_extension("json.part");
        let _ = std::fs::remove_file(&tmp);
        let mut opts = std::fs::OpenOptions::new();
        opts.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        {
            use std::io::Write;
            let mut f = opts.open(&tmp)?;
            f.write_all(&serde_json::to_vec_pretty(self)?)?;
            f.sync_all()?;
        }
        std::fs::rename(&tmp, path)?;
        Ok(())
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
        use crate::secrets::{ACCOUNTS, FileStore, SecretStore};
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
        store.save_with(&path, &secrets).unwrap();
        assert_eq!(
            secrets.get(ACCOUNTS, "aaa").unwrap(),
            None,
            "removed accounts' tokens are deleted"
        );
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
