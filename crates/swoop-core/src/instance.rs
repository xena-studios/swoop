//! Instances: one folder per instance under `instances/`, holding the game
//! files (worlds, mods, options) plus an `instance.json` with its settings.

use crate::{Dirs, Loader};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

const FILE: &str = "instance.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Instance {
    pub name: String,
    pub game_version: String,
    /// "fabric", "legacy-fabric", "quilt", "forge", "neoforge" or "vanilla".
    pub loader: String,
    /// The loader's version; the default build when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub loader_version: Option<String>,
    pub memory_mb: u32,
    /// Unix seconds.
    pub created: u64,
    /// One of the app's pixel icons ("grass", "sword"…) or a small `data:image/png` the
    /// player uploaded.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    /// Extras chosen when it was made ("essentials", "shaders", "hud").
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub features: Vec<String>,
    /// The modpack it came from ("Name 1.2.0").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pack: Option<String>,
    /// The server it was made for, joined on Play.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server: Option<String>,
    /// Advanced: extra JVM arguments, added after Swoop's (see `LaunchOptions::extra_jvm_args`).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub jvm_args: Vec<String>,
    /// Where it came from: "swoop" (the Swoop modpack), "modrinth", "vanilla", "import" or
    /// "custom" (docs/instances.md).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    /// Which Swoop layer the launcher loads; see [`Instance::swoop_layer`] for the default.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub swoop: Option<crate::compat::SwoopLayer>,
    /// Group, notes, play time, launch overrides, account and modpack link (profile.rs).
    #[serde(flatten, default)]
    pub profile: crate::profile::Profile,
}

impl Instance {
    pub fn new(name: &str, game_version: &str, loader: Loader) -> Self {
        let created = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.as_secs());
        Self {
            name: name.trim().to_string(),
            game_version: game_version.to_string(),
            loader: loader_slug(loader).into(),
            loader_version: None,
            memory_mb: 2048,
            created,
            icon: None,
            features: Vec::new(),
            pack: None,
            server: None,
            jvm_args: Vec::new(),
            source: None,
            swoop: None,
            profile: Default::default(),
        }
    }

    /// The Swoop layer to load. Set explicitly by the Core switch; otherwise the Swoop modpack
    /// gets everything, a managed modpack gets Swoop Core only, and anything else gets what
    /// instances got before the switch existed (everything).
    pub fn swoop_layer(&self) -> crate::compat::SwoopLayer {
        use crate::compat::SwoopLayer;
        if self.source.as_deref() == Some("swoop") {
            return SwoopLayer::Full;
        }
        if let Some(layer) = self.swoop {
            return layer;
        }
        match self.source.as_deref() {
            Some("modrinth" | "import") => SwoopLayer::Core,
            _ if self.profile.modpack.is_some() => SwoopLayer::Core,
            _ => SwoopLayer::Full,
        }
    }

    pub fn loader(&self) -> Loader {
        Loader::parse(&self.loader).unwrap_or(Loader::Vanilla)
    }

    /// Whether the player or a modpack chose the loader's build, rather than Swoop.
    pub fn chose_loader_version(&self) -> bool {
        self.loader_version.is_some() && self.loader_version != self.profile.recommended_loader
    }

    pub fn dir(&self, dirs: &Dirs) -> PathBuf {
        dirs.instance(&self.name)
    }
}

pub fn loader_slug(loader: Loader) -> &'static str {
    loader.slug()
}

/// Folder names must be safe on every OS.
pub fn validate_name(name: &str) -> Result<()> {
    let name = name.trim();
    if name.is_empty() || name.len() > 64 {
        bail!("instance names must be 1 to 64 characters");
    }
    if name.starts_with('.')
        || name.chars().any(|c| {
            matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || c.is_control()
        })
    {
        bail!("instance names can't contain / \\ : * ? \" < > | or start with a dot");
    }
    Ok(())
}

/// All instances, newest first. Folders without a readable `instance.json` are skipped.
pub fn list(dirs: &Dirs) -> Result<Vec<Instance>> {
    let root = dirs.root.join("instances");
    let Ok(entries) = std::fs::read_dir(&root) else {
        return Ok(Vec::new());
    };
    let mut out: Vec<Instance> = entries
        .flatten()
        .filter_map(|e| {
            let folder = e.file_name().to_str()?.to_string();
            let bytes = std::fs::read(e.path().join(FILE)).ok()?;
            Some(named_after(serde_json::from_slice(&bytes).ok()?, &folder))
        })
        .collect();
    out.sort_by(|a, b| b.created.cmp(&a.created).then(a.name.cmp(&b.name)));
    Ok(out)
}

pub fn get(dirs: &Dirs, name: &str) -> Result<Instance> {
    validate_name(name)?;
    let path = dirs.instance(name).join(FILE);
    let bytes = std::fs::read(&path).with_context(|| format!("no instance named {name}"))?;
    Ok(named_after(serde_json::from_slice(&bytes)?, name))
}

/// An instance is named after its folder, whatever its `instance.json` says: a file copied
/// in from elsewhere must not point Swoop (saving, deleting) at another instance's folder.
fn named_after(mut inst: Instance, folder: &str) -> Instance {
    inst.name = folder.to_string();
    inst
}

pub fn create(dirs: &Dirs, inst: &Instance) -> Result<()> {
    validate_name(&inst.name)?;
    let dir = inst.dir(dirs);
    if dir.join(FILE).exists() {
        bail!("an instance named {} already exists", inst.name);
    }
    save(dirs, inst)
}

pub fn save(dirs: &Dirs, inst: &Instance) -> Result<()> {
    validate_name(&inst.name)?;
    crate::net::write_atomic(
        &inst.dir(dirs).join(FILE),
        &serde_json::to_vec_pretty(inst)?,
    )
}

/// Deletes the instance folder, including its worlds.
pub fn delete(dirs: &Dirs, name: &str) -> Result<()> {
    validate_name(name)?;
    let dir = dirs.instance(name);
    if !dir.join(FILE).exists() {
        bail!("no instance named {name}");
    }
    std::fs::remove_dir_all(&dir)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip() {
        let root = std::env::temp_dir().join(format!("swoop-inst-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs { root: root.clone() };

        assert!(list(&dirs).unwrap().is_empty());
        let a = Instance::new("PvP 1.8.9", "1.8.9", Loader::LegacyFabric);
        create(&dirs, &a).unwrap();
        assert!(create(&dirs, &a).is_err(), "duplicate names are rejected");
        assert_eq!(get(&dirs, "PvP 1.8.9").unwrap(), a);
        assert_eq!(
            get(&dirs, "PvP 1.8.9").unwrap().loader(),
            Loader::LegacyFabric
        );
        assert_eq!(list(&dirs).unwrap().len(), 1);

        // An instance.json naming another instance still means this folder.
        let mut other = a.clone();
        other.name = "Victim".into();
        std::fs::write(
            dirs.instance("PvP 1.8.9").join(FILE),
            serde_json::to_vec(&other).unwrap(),
        )
        .unwrap();
        assert_eq!(get(&dirs, "PvP 1.8.9").unwrap().name, "PvP 1.8.9");
        assert_eq!(list(&dirs).unwrap()[0].name, "PvP 1.8.9");

        // Older instance.json files without the optional fields still load.
        let old = r#"{"name":"Old","game_version":"1.8.9","loader":"legacy-fabric","memory_mb":2048,"created":1}"#;
        let parsed: Instance = serde_json::from_str(old).unwrap();
        assert!(parsed.features.is_empty() && parsed.icon.is_none());

        delete(&dirs, "PvP 1.8.9").unwrap();
        assert!(list(&dirs).unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn get_stays_in_the_instances_folder() {
        let root = std::env::temp_dir().join(format!("swoop-inst-get-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs { root: root.clone() };
        let outside = Instance::new("x", "1.8.9", Loader::Vanilla);
        crate::net::write_atomic(&root.join(FILE), &serde_json::to_vec(&outside).unwrap()).unwrap();
        std::fs::create_dir_all(root.join("instances")).unwrap();
        assert!(get(&dirs, "..").is_err());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn names() {
        assert!(validate_name("Survival").is_ok());
        assert!(validate_name("../etc").is_err());
        assert!(validate_name("a/b").is_err());
        assert!(validate_name(".hidden").is_err());
        assert!(validate_name("  ").is_err());
    }
}
