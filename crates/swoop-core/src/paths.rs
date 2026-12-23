use anyhow::{Context, Result};
use std::path::PathBuf;

/// Swoop's data directory layout. Shared files (libraries, assets, Java)
/// are stored once and reused by every instance.
#[derive(Debug, Clone)]
pub struct Dirs {
    pub root: PathBuf,
}

impl Dirs {
    /// `$SWOOP_HOME`, or the OS data dir (e.g. `~/Library/Application Support/Swoop`).
    pub fn from_env() -> Result<Self> {
        let root = match std::env::var_os("SWOOP_HOME") {
            Some(p) => PathBuf::from(p),
            // The default folder, unless the player moved Swoop's data (prefs.rs).
            None => crate::prefs::data_root(&Self::default_root()?),
        };
        Ok(Self { root })
    }

    /// The OS default data folder (`~/Library/Application Support/Swoop` on macOS).
    pub fn default_root() -> Result<PathBuf> {
        Ok(dirs::data_dir()
            .context("no data directory on this OS")?
            .join("Swoop"))
    }

    pub fn meta(&self) -> PathBuf {
        self.root.join("meta")
    }
    pub fn libraries(&self) -> PathBuf {
        self.root.join("libraries")
    }
    pub fn assets(&self) -> PathBuf {
        self.root.join("assets")
    }
    pub fn versions(&self) -> PathBuf {
        self.root.join("versions")
    }
    pub fn java(&self) -> PathBuf {
        self.root.join("java")
    }
    pub fn natives(&self, version_id: &str) -> PathBuf {
        self.root.join("natives").join(version_id)
    }
    pub fn instance(&self, name: &str) -> PathBuf {
        self.root.join("instances").join(name)
    }
}

/// `path` as a relative path made only of plain names (no root, drive, `.` or `..`), for
/// names that come from downloaded files and archives. Both `/` and `\` separate parts.
pub fn normal_rel(path: &str) -> Option<PathBuf> {
    use std::path::{Component, Path};
    let mut out = PathBuf::new();
    for part in path.split(['/', '\\']) {
        let mut comps = Path::new(part).components();
        match (comps.next(), comps.next()) {
            (Some(Component::Normal(_)), None) => out.push(part),
            _ => return None,
        }
    }
    (!out.as_os_str().is_empty()).then_some(out)
}

/// A SHA-1 written as 40 hex digits, the only form a download hash may take.
pub fn is_sha1_hex(hash: &str) -> bool {
    hash.len() == 40 && hash.bytes().all(|b| b.is_ascii_hexdigit())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normal_rel_keeps_only_plain_names() {
        assert_eq!(
            normal_rel("minecraft/sounds/a.ogg"),
            Some(PathBuf::from("minecraft/sounds/a.ogg"))
        );
        for bad in [
            "",
            "../x",
            "a/../b",
            "/etc/passwd",
            "a//b",
            "./a",
            "a\\..\\b",
            "a/",
            "..",
        ] {
            assert_eq!(normal_rel(bad), None, "{bad}");
        }
    }

    #[test]
    fn sha1_hex_shape() {
        assert!(is_sha1_hex("da39a3ee5e6b4b0d3255bfef95601890afd80709"));
        assert!(!is_sha1_hex("da"));
        assert!(!is_sha1_hex("zz39a3ee5e6b4b0d3255bfef95601890afd80709"));
        assert!(!is_sha1_hex("é9a3ee5e6b4b0d3255bfef95601890afd807090"));
    }
}
