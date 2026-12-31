//! Swoop's mod and modpack as downloads for other launchers (Prism, the Modrinth App,
//! CurseForge, the official launcher with a loader): which jars and packs exist for each
//! game version and loader, under the names a release attaches them with.
//!
//! Made from `compat.rs` (the jars) and `swoop_pack::buildable` (the packs), never by hand.
//! `swoop downloads --json` prints [`manifest`]; the site keeps a copy in
//! `web/apps/site/src/data/mods.json` (a test below fails when it's out of date) and the
//! release attaches it as `mods.json`. Release names carry no version, so
//! `releases/latest/download/<name>` always points at the newest build:
//!
//! - `swoop-core-<node>-<loader>.jar` and `swoop-<node>-<loader>.jar`: Swoop Core and Swoop,
//!   where `<node>` is the game version the jar was built for (it may cover a few patch
//!   releases) and `<loader>` is `fabric` (Fabric and Quilt), `legacy-fabric`, `forge` or
//!   `neoforge`;
//! - `swoop-pack-<game>-<loader>.mrpack` (or `.zip`, a Prism instance zip, for Legacy
//!   Fabric): the Swoop modpack, as `swoop pack build` writes it.

use crate::loader::compare_versions;
use crate::{Loader, compat, swoop_pack};
use serde::Serialize;
use std::cmp::Ordering;
use std::collections::BTreeMap;

/// The first game version Fabric (and Quilt) run on; older ones are Legacy Fabric's.
const FIRST_FABRIC: &str = "1.14";

/// The loader families the jars are built for, in the order the site offers them. Fabric's
/// jars also run on Quilt.
pub const FAMILIES: [&str; 4] = ["fabric", "forge", "neoforge", "legacy-fabric"];

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Manifest {
    /// Bumped when the shape changes.
    pub schema: u32,
    pub note: &'static str,
    /// One per game version and loader family, newest version first within a family.
    pub downloads: Vec<Download>,
    /// Every file a release attaches for these (jars, then packs), each once.
    pub assets: Vec<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Download {
    pub game: String,
    /// `fabric` (Fabric and Quilt), `legacy-fabric`, `forge` or `neoforge`.
    pub loader: &'static str,
    /// "full" (Swoop Core and Swoop) or "core" (Swoop Core only so far).
    pub layer: &'static str,
    pub jars: Jars,
    /// The Swoop modpack by loader slug (`fabric`, `quilt`, `legacy-fabric`, `forge`,
    /// `neoforge`), where one is built for this version.
    pub packs: BTreeMap<&'static str, String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Jars {
    /// Swoop Core.
    pub core: String,
    /// Swoop, which needs Swoop Core. Absent where only Swoop Core exists.
    pub full: Option<String>,
    /// Swoop's Mixin loader, which the others need on Forge 1.13.2 to 1.14.4 (Forge ships no
    /// Mixin there). Left out of the JSON elsewhere.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mixin: Option<String>,
}

/// One jar under its release name, with the bytes the launcher bundles.
#[derive(Debug, Clone, Copy)]
pub struct JarAsset {
    pub file: &'static str,
    pub jar: compat::Jar,
}

impl JarAsset {
    pub fn name(&self, family: &str) -> String {
        release_name(self.file, family)
    }
}

/// `swoop-core-1.21.10-0.1.0.jar` or `swoop-core-1.21.10-forge-0.1.0.jar` on `forge` →
/// `swoop-core-1.21.10-forge.jar`: the version goes, the loader family is always there. The
/// `zz-` the launcher puts in front of the legacy Forge jars in `mods/` (compat.rs) goes too.
fn release_name(file: &str, family: &str) -> String {
    let file = file.strip_prefix("zz-").unwrap_or(file);
    let version = concat!("-", env!("CARGO_PKG_VERSION"), ".jar");
    let stem = file.strip_suffix(version).unwrap_or(file);
    let stem = stem
        .strip_suffix("-neoforge")
        .or_else(|| stem.strip_suffix("-forge"))
        .unwrap_or(stem);
    format!("{stem}-{family}.jar")
}

/// The loaders a family's jars are loaded by, and whose packs are listed under it.
fn loaders(family: &str) -> &'static [Loader] {
    match family {
        "fabric" => &[Loader::Fabric, Loader::Quilt],
        "legacy-fabric" => &[Loader::LegacyFabric],
        "forge" => &[Loader::Forge],
        "neoforge" => &[Loader::NeoForge],
        _ => &[],
    }
}

/// Swoop's jars for `game` in a loader family, if it has any there.
fn jars(game: &str, family: &str) -> Vec<compat::SwoopJar> {
    let legacy = compare_versions(game, FIRST_FABRIC) == Ordering::Less;
    let fabric_like = matches!(family, "fabric" | "legacy-fabric");
    if fabric_like && legacy != (family == "legacy-fabric") {
        return Vec::new();
    }
    compat::swoop_jars(game, loaders(family)[0])
}

/// Every download, from the bundled jars and the buildable packs.
pub fn manifest() -> Manifest {
    let buildable = swoop_pack::buildable();
    let mut downloads = Vec::new();
    let mut jar_assets: Vec<String> = Vec::new();
    let mut pack_assets: Vec<String> = Vec::new();
    for family in FAMILIES {
        let mut games = compat::swoop_games();
        games.sort_by(|a, b| compare_versions(b, a));
        for game in games {
            let found = jars(game, family);
            let Some(core) = found.iter().find(|j| j.part == compat::Part::Core) else {
                continue;
            };
            let full = found.iter().find(|j| j.part == compat::Part::Full);
            let mixin = found.iter().find(|j| j.part == compat::Part::MixinLoader);
            let jars = Jars {
                core: release_name(core.file, family),
                full: full.map(|j| release_name(j.file, family)),
                mixin: mixin.map(|j| release_name(j.file, family)),
            };
            let mut packs = BTreeMap::new();
            for &loader in loaders(family) {
                if buildable.contains(&(game.to_string(), loader)) {
                    packs.insert(loader.slug(), swoop_pack::file_name(game, loader));
                }
            }
            for name in std::iter::once(&jars.core)
                .chain(&jars.full)
                .chain(&jars.mixin)
            {
                if !jar_assets.contains(name) {
                    jar_assets.push(name.clone());
                }
            }
            pack_assets.extend(packs.values().cloned());
            downloads.push(Download {
                game: game.to_string(),
                loader: family,
                layer: if full.is_some() { "full" } else { "core" },
                jars,
                packs,
            });
        }
    }
    jar_assets.sort();
    pack_assets.sort();
    pack_assets.dedup();
    Manifest {
        schema: 3,
        note: "Made by `swoop downloads --json` from the jars the launcher bundles; don't edit by hand. Files are release assets: https://github.com/xena-studios/swoop/releases/latest/download/<name>. The fabric jars also run on Quilt.",
        downloads,
        assets: jar_assets.into_iter().chain(pack_assets).collect(),
    }
}

/// [`manifest`] as the JSON `swoop downloads --json` prints (pretty, ending in a newline).
pub fn manifest_json() -> String {
    let mut s = serde_json::to_string_pretty(&manifest()).expect("plain data");
    s.push('\n');
    s
}

/// Every jar under its release name, each once, for `swoop downloads --jars`.
pub fn jar_assets() -> Vec<(String, JarAsset)> {
    let mut out: Vec<(String, JarAsset)> = Vec::new();
    for family in FAMILIES {
        for game in compat::swoop_games() {
            for j in jars(game, family) {
                let name = release_name(j.file, family);
                if !out.iter().any(|(n, _)| *n == name) {
                    out.push((
                        name,
                        JarAsset {
                            file: j.file,
                            jar: j.jar,
                        },
                    ));
                }
            }
        }
    }
    out.sort_by(|a, b| a.0.cmp(&b.0));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_names_drop_the_version_and_name_the_loader() {
        assert_eq!(
            release_name(
                concat!(
                    "zz-swoop-core-1.8.9-forge-",
                    env!("CARGO_PKG_VERSION"),
                    ".jar"
                ),
                "forge"
            ),
            "swoop-core-1.8.9-forge.jar"
        );
        assert_eq!(
            release_name(
                concat!("swoop-core-1.21.10-", env!("CARGO_PKG_VERSION"), ".jar"),
                "fabric"
            ),
            "swoop-core-1.21.10-fabric.jar"
        );
        assert_eq!(
            release_name(
                concat!("swoop-1.20.1-forge-", env!("CARGO_PKG_VERSION"), ".jar"),
                "forge"
            ),
            "swoop-1.20.1-forge.jar"
        );
        assert_eq!(
            release_name(
                concat!(
                    "swoop-core-26.4-neoforge-",
                    env!("CARGO_PKG_VERSION"),
                    ".jar"
                ),
                "neoforge"
            ),
            "swoop-core-26.4-neoforge.jar"
        );
        assert_eq!(
            release_name(
                concat!("swoop-1.8.9-", env!("CARGO_PKG_VERSION"), ".jar"),
                "legacy-fabric"
            ),
            "swoop-1.8.9-legacy-fabric.jar"
        );
    }

    #[test]
    fn covers_the_shipped_jars_and_packs() {
        let m = manifest();
        let find = |game: &str, loader: &str| {
            m.downloads
                .iter()
                .find(|d| d.game == game && d.loader == loader)
                .cloned()
        };
        let d = find("1.21.9", "fabric").unwrap();
        assert_eq!(d.layer, "full");
        assert_eq!(d.jars.core, "swoop-core-1.21.10-fabric.jar");
        assert_eq!(d.jars.full.as_deref(), Some("swoop-1.21.10-fabric.jar"));
        assert_eq!(d.packs["fabric"], "swoop-pack-1.21.9-fabric.mrpack");
        assert_eq!(d.packs["quilt"], "swoop-pack-1.21.9-quilt.mrpack");
        // Legacy Fabric: a Prism zip, and the 1.8.9 jars on 1.8.8 too.
        let d = find("1.8.8", "legacy-fabric").unwrap();
        assert_eq!(d.jars.core, "swoop-core-1.8.9-legacy-fabric.jar");
        assert_eq!(
            d.packs["legacy-fabric"],
            "swoop-pack-1.8.8-legacy-fabric.zip"
        );
        assert!(find("1.8.9", "fabric").is_none(), "no Fabric on 1.8.9");
        let d = find("1.8.9", "forge").unwrap();
        assert_eq!(d.jars.full.as_deref(), Some("swoop-1.8.9-forge.jar"));
        assert!(find("1.20.1", "legacy-fabric").is_none());
        // 1.7.10: Swoop and Core on both.
        let d = find("1.7.10", "forge").unwrap();
        assert!(d.jars.full.is_some());
        assert_eq!(d.packs["forge"], "swoop-pack-1.7.10-forge.mrpack");
        assert!(find("1.7.10", "legacy-fabric").unwrap().jars.full.is_some());
        // NeoForge and Forge.
        assert!(find("26.4", "neoforge").is_some());
        assert!(find("1.20.3", "neoforge").is_none());
        // Forge's build, under the loader the player is looking for.
        assert_eq!(
            find("1.20.1", "neoforge").unwrap().jars.core,
            "swoop-core-1.20.1-neoforge.jar"
        );
        assert_eq!(
            find("26.4", "forge").unwrap().jars.core,
            "swoop-core-26.4.1-forge.jar"
        );
        // A version with jars but no pack of its own (older nodes get one pack each).
        let d = find("1.19.1", "fabric").unwrap();
        assert!(d.packs.is_empty());

        // Every buildable pack is listed, and every listed file is an asset, once.
        for (game, loader) in swoop_pack::buildable() {
            let name = swoop_pack::file_name(&game, loader);
            assert!(m.assets.contains(&name), "{name}");
        }
        let mut sorted = m.assets.clone();
        sorted.sort();
        sorted.dedup();
        assert_eq!(sorted.len(), m.assets.len(), "assets are unique");
        let jars: Vec<String> = jar_assets().into_iter().map(|(n, _)| n).collect();
        for d in &m.downloads {
            assert!(jars.contains(&d.jars.core));
            if let Some(f) = &d.jars.full {
                assert!(jars.contains(f), "{f}");
            }
            for p in d.packs.values() {
                assert!(m.assets.contains(p));
            }
        }
        assert!(jars.iter().all(|j| m.assets.contains(j)));
    }

    /// The site's copy (web/apps/site/src/data/mods.json) must match. To update it:
    /// `cargo run -q -p swoop-cli -- downloads --json > web/apps/site/src/data/mods.json`.
    #[test]
    fn site_copy_is_current() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../web/apps/site/src/data/mods.json"
        );
        let committed = std::fs::read_to_string(path).unwrap_or_default();
        assert!(
            committed.replace("\r\n", "\n") == manifest_json(),
            "web/apps/site/src/data/mods.json is out of date. Run:\n  cargo run -q -p swoop-cli -- downloads --json > web/apps/site/src/data/mods.json"
        );
    }
}
