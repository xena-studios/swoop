//! Mod loaders. Swoop's own family is Fabric: Legacy Fabric for 1.3.1 to 1.13.2 and
//! Fabric for 1.14 and newer (one metadata API, one code path). Quilt uses the same
//! profile format. Forge and NeoForge ship an installer instead; see `forge.rs`.

use crate::version::VersionJson;
use crate::{Dirs, Net};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Loader {
    Vanilla,
    Fabric,
    LegacyFabric,
    Quilt,
    Forge,
    NeoForge,
}

impl Loader {
    /// Every loader, in the order the creator shows them.
    pub const ALL: [Loader; 6] = [
        Loader::Fabric,
        Loader::LegacyFabric,
        Loader::Quilt,
        Loader::NeoForge,
        Loader::Forge,
        Loader::Vanilla,
    ];

    /// The Fabric-style meta server (profile JSON per game + loader version).
    fn meta(self) -> Option<&'static str> {
        match self {
            Loader::Fabric => Some("https://meta.fabricmc.net/v2"),
            Loader::LegacyFabric => Some("https://meta.legacyfabric.net/v2"),
            Loader::Quilt => Some("https://meta.quiltmc.org/v3"),
            Loader::Vanilla | Loader::Forge | Loader::NeoForge => None,
        }
    }

    pub fn slug(self) -> &'static str {
        match self {
            Loader::Vanilla => "vanilla",
            Loader::Fabric => "fabric",
            Loader::LegacyFabric => "legacy-fabric",
            Loader::Quilt => "quilt",
            Loader::Forge => "forge",
            Loader::NeoForge => "neoforge",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "vanilla" => Some(Loader::Vanilla),
            "fabric" => Some(Loader::Fabric),
            "legacy-fabric" | "legacyfabric" => Some(Loader::LegacyFabric),
            "quilt" => Some(Loader::Quilt),
            "forge" => Some(Loader::Forge),
            "neoforge" => Some(Loader::NeoForge),
            _ => None,
        }
    }

    /// Loads Fabric mods (and so Swoop's own mod and compat jars).
    pub fn is_fabric_like(self) -> bool {
        matches!(self, Loader::Fabric | Loader::LegacyFabric | Loader::Quilt)
    }

    /// Installed by running the loader's installer (`forge.rs`).
    pub fn is_forge_like(self) -> bool {
        matches!(self, Loader::Forge | Loader::NeoForge)
    }

    /// Pick the right Fabric flavour for a game version.
    pub async fn for_game(net: &Net, game: &str) -> Result<Self> {
        for loader in [Loader::Fabric, Loader::LegacyFabric] {
            if supports(net, loader, game).await? {
                return Ok(loader);
            }
        }
        bail!("no Fabric or Legacy Fabric build exists for Minecraft {game}")
    }
}

/// One loader version for a game version, as the creator lists them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LoaderBuild {
    /// What Swoop stores and installs (for Forge, the full Maven version).
    pub version: String,
    /// What the player sees ("47.4.28").
    pub label: String,
    pub stable: bool,
    /// Forge's "recommended" build, or the newest stable one for other loaders.
    pub recommended: bool,
}

#[derive(Deserialize)]
struct GameVersion {
    version: String,
}

#[derive(Deserialize)]
struct LoaderEntry {
    loader: LoaderVersion,
}

#[derive(Deserialize)]
struct LoaderVersion {
    version: String,
    /// Fabric's flag; Quilt has none (a pre-release has a `-beta` style suffix).
    stable: Option<bool>,
}

async fn supports(net: &Net, loader: Loader, game: &str) -> Result<bool> {
    let url = format!("{}/versions/game", loader.meta().unwrap());
    let games: Vec<GameVersion> = net.json(&url).await?;
    Ok(games.iter().any(|g| g.version == game))
}

/// Loader versions for a game version, newest first. Empty when the loader has none.
pub async fn builds(net: &Net, loader: Loader, game: &str) -> Result<Vec<LoaderBuild>> {
    match loader {
        Loader::Vanilla => Ok(Vec::new()),
        Loader::Forge | Loader::NeoForge => crate::forge::builds(net, loader, game).await,
        _ => {
            let meta = loader.meta().unwrap();
            let list: Vec<LoaderEntry> =
                match net.json(&format!("{meta}/versions/loader/{game}")).await {
                    Ok(l) => l,
                    // The meta servers answer 400/404 for unknown game versions.
                    Err(e) if refused(&e) => return Ok(Vec::new()),
                    Err(e) => return Err(e),
                };
            let mut out: Vec<LoaderBuild> = list
                .into_iter()
                .map(|e| {
                    // Fabric flags only some releases; a version without a pre-release
                    // suffix ("-beta.3", "+build") is a release either way.
                    let stable =
                        e.loader.stable.unwrap_or(false) || !e.loader.version.contains(['-', '+']);
                    LoaderBuild {
                        label: e.loader.version.clone(),
                        version: e.loader.version,
                        stable,
                        recommended: false,
                    }
                })
                .collect();
            sort_newest_first(&mut out);
            mark_recommended(&mut out);
            Ok(out)
        }
    }
}

/// The server answered that there's nothing there (a 4xx), rather than not at all.
fn refused(e: &anyhow::Error) -> bool {
    e.chain()
        .filter_map(|c| c.downcast_ref::<reqwest::Error>())
        .any(|r| r.status().is_some_and(|s| s.is_client_error()))
}

/// The game versions a loader has builds for, newest first as its own list gives them.
pub async fn games(net: &Net, loader: Loader) -> Result<Vec<String>> {
    match loader {
        Loader::Vanilla => Ok(Vec::new()),
        Loader::Forge | Loader::NeoForge => crate::forge::games(net, loader).await,
        _ => {
            let url = format!("{}/versions/game", loader.meta().unwrap());
            let list: Vec<GameVersion> = net.json(&url).await?;
            Ok(list.into_iter().map(|g| g.version).collect())
        }
    }
}

/// The loaders that have at least one build for `game`, in `Loader::ALL` order.
pub async fn available(net: &Net, game: &str) -> Result<Vec<Loader>> {
    let mut out = Vec::new();
    for loader in Loader::ALL {
        let ok = match builds(net, loader, game).await {
            Ok(list) => loader == Loader::Vanilla || !list.is_empty(),
            // One meta server being down doesn't hide the other loaders.
            Err(_) if loader.meta().is_some() => false,
            Err(e) => return Err(e),
        };
        if ok {
            out.push(loader);
        }
    }
    Ok(out)
}

/// The version to install when none is chosen: the recommended build, else the newest
/// stable one, else the newest.
pub async fn default_build(net: &Net, loader: Loader, game: &str) -> Result<String> {
    let list = builds(net, loader, game).await?;
    pick_default(&list)
        .with_context(|| format!("{} has no builds for Minecraft {game}", loader.slug()))
}

pub fn pick_default(list: &[LoaderBuild]) -> Option<String> {
    list.iter()
        .find(|b| b.recommended)
        .or_else(|| list.iter().find(|b| b.stable))
        .or(list.first())
        .map(|b| b.version.clone())
}

pub(crate) fn sort_newest_first(list: &mut [LoaderBuild]) {
    list.sort_by(|a, b| compare_versions(&b.version, &a.version));
}

/// Without a recommended build, the newest stable one is recommended.
pub(crate) fn mark_recommended(list: &mut [LoaderBuild]) {
    if !list.iter().any(|b| b.recommended)
        && let Some(b) = list.iter_mut().find(|b| b.stable)
    {
        b.recommended = true;
    }
}

/// Numeric-aware version order: "0.30.2" > "0.24.0" > "0.20.0-beta.9"; a release beats
/// its own pre-releases.
pub fn compare_versions(a: &str, b: &str) -> Ordering {
    let split = |v: &str| -> (Vec<u64>, Option<String>) {
        let (core, pre) = match v.split_once('-') {
            Some((c, p)) => (c, Some(p.to_string())),
            None => (v, None),
        };
        let core = core.split('+').next().unwrap_or(core);
        (
            core.split('.').map(|p| p.parse().unwrap_or(0)).collect(),
            pre,
        )
    };
    let (ca, pa) = split(a);
    let (cb, pb) = split(b);
    ca.cmp(&cb).then_with(|| match (pa, pb) {
        (None, None) => Ordering::Equal,
        (None, Some(_)) => Ordering::Greater,
        (Some(_), None) => Ordering::Less,
        (Some(x), Some(y)) => {
            compare_versions(&x.replace(['-', '+'], "."), &y.replace(['-', '+'], "."))
        }
    })
}

/// A loader version goes into file names and URLs, and packs name them: letters, digits and
/// a few separators only.
pub fn check_version(version: &str) -> Result<()> {
    let ok = version.len() <= 128
        && version
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._-+".contains(c))
        && crate::paths::plain_name(version);
    if !ok {
        bail!("\"{version}\" isn't a loader version");
    }
    Ok(())
}

/// The loader's launch profile for `game` (Fabric-style loaders only), using the newest
/// stable loader or `loader_version` if given. `None` for vanilla, Forge and NeoForge.
pub async fn profile(
    net: &Net,
    dirs: &Dirs,
    loader: Loader,
    game: &str,
    loader_version: Option<&str>,
) -> Result<Option<VersionJson>> {
    let Some(meta) = loader.meta() else {
        return Ok(None);
    };
    let version = match loader_version {
        Some(v) => v.to_string(),
        None => default_build(net, loader, game).await?,
    };
    check_version(&version)?;
    if !crate::paths::plain_name(game) {
        bail!("\"{game}\" isn't a Minecraft version");
    }
    let url = format!("{meta}/versions/loader/{game}/{version}/profile/json");
    let cache = dirs
        .meta()
        .join("loaders")
        .join(format!("{}-{game}-{version}.json", loader.slug()));
    Ok(Some(net.json_once(&url, &cache).await?))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn b(v: &str, stable: bool) -> LoaderBuild {
        LoaderBuild {
            version: v.into(),
            label: v.into(),
            stable,
            recommended: false,
        }
    }

    #[test]
    fn version_order() {
        assert_eq!(compare_versions("0.30.2", "0.24.0"), Ordering::Greater);
        assert_eq!(
            compare_versions("0.24.0", "0.20.0-beta.9"),
            Ordering::Greater
        );
        assert_eq!(
            compare_versions("0.20.0", "0.20.0-beta.9"),
            Ordering::Greater
        );
        assert_eq!(
            compare_versions("0.20.0-beta.10", "0.20.0-beta.9"),
            Ordering::Greater
        );
        assert_eq!(compare_versions("21.4.150", "21.4.99"), Ordering::Greater);
        assert_eq!(
            compare_versions("26.4.0.34-beta", "26.4.0.4-beta"),
            Ordering::Greater
        );
    }

    #[test]
    fn defaults_prefer_recommended_then_stable() {
        let mut list = vec![
            b("0.20.0-beta.9", false),
            b("0.24.0", true),
            b("0.31.0-beta.6", false),
        ];
        sort_newest_first(&mut list);
        assert_eq!(list[0].version, "0.31.0-beta.6");
        mark_recommended(&mut list);
        assert_eq!(pick_default(&list).as_deref(), Some("0.24.0"));
        let only_betas = vec![b("1.0-beta", false)];
        assert_eq!(pick_default(&only_betas).as_deref(), Some("1.0-beta"));
    }

    #[test]
    fn versions_are_plain() {
        for ok in [
            "0.20.0-beta.9",
            "1.8.9-11.15.1.2318-1.8.9",
            "1.7.10_pre4-10.12.2.1149-prerelease",
            "0.25w14craftmine.3-beta",
            "0.16.0+build.1",
        ] {
            assert!(check_version(ok).is_ok(), "{ok}");
        }
        for bad in ["", "..", "../x", "a/b", "a\\b", "1.0?x", "1.0 ", "C:x"] {
            assert!(check_version(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn slugs_round_trip() {
        for l in Loader::ALL {
            assert_eq!(Loader::parse(l.slug()), Some(l));
        }
    }
}
