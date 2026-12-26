//! Swoop launcher core: everything needed to install and launch Minecraft,
//! with no UI. The Tauri app and the CLI are thin layers over this crate.

pub mod auth;
pub mod bridge;
pub mod carryover;
pub mod cloud;
pub mod compat;
pub mod components;
pub mod conflicts;
pub mod content;
pub mod cosmetics;
pub mod discover;
pub mod dock;
pub mod downloads;
pub mod essentials;
pub mod exchange;
pub mod forge;
pub mod friends;
pub mod gamefiles;
pub mod hooks;
pub mod install;
pub mod instance;
pub mod java;
pub mod javas;
pub mod join;
pub mod jvm;
pub mod launch;
pub mod libraries;
pub mod liteloader;
pub mod loader;
pub mod lock;
pub mod modpacks;
pub mod mrpack;
pub mod msa;
pub mod native;
pub mod nbt;
pub mod net;
pub mod options;
pub mod os;
pub mod paths;
pub mod ping;
pub mod prefs;
pub mod presence;
pub mod process;
pub mod profile;
pub mod roles;
pub mod safety;
pub mod secrets;
pub mod servers;
pub mod settings;
pub mod skins;
pub mod startup;
pub mod stats;
pub mod swoop_pack;
pub mod trash;
pub mod tune;
pub mod version;

pub use auth::{Account, AccountStore, SavedAccount};
pub use install::{Installed, install, install_instance, install_version};
pub use launch::{LaunchCommand, LaunchOptions, launch, prepare};
pub use loader::Loader;
pub use net::Net;
pub use paths::Dirs;

use std::sync::Arc;

/// Progress events, so a UI can show what's happening.
#[derive(Debug, Clone)]
pub enum Event {
    Stage(String),
    Progress { done: usize, total: usize },
}

/// Cheap, cloneable progress callback.
pub type Reporter = Arc<dyn Fn(Event) + Send + Sync>;

pub fn silent() -> Reporter {
    Arc::new(|_| {})
}
