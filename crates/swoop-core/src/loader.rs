//! Mod loaders. Swoop's own family is Fabric: Legacy Fabric for 1.3.1 to 1.13.2 and
//! Fabric for 1.14 and newer (one metadata API, one code path). Quilt uses the same
//! profile format, and so do two loaders for older versions: Ornithe (up to 1.14.4, Alpha
//! and Beta included) and Babric (Beta 1.7.3). LiteLoader is one jar on top of vanilla; see
//! `liteloader.rs`. Forge and NeoForge ship an installer instead; see `forge.rs`.

use crate::version::{JavaVersion, VersionJson};
use crate::{Dirs, Net};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Loader {
    Vanilla,
    Fabric,
    LegacyFabric,
    Quilt,
    Forge,
    NeoForge,
    Ornithe,
    Babric,
    LiteLoader,
}

impl Loader {
    /// Every loader, in the order the creator shows them.
    pub const ALL: [Loader; 9] = [
        Loader::Fabric,
        Loader::LegacyFabric,
        Loader::Quilt,
        Loader::NeoForge,
        Loader::Forge,
        Loader::Ornithe,
        Loader::Babric,
        Loader::LiteLoader,
        Loader::Vanilla,
    ];

    /// The Fabric-style meta server (profile JSON per game + loader version).
    fn meta(self) -> Option<&'static str> {
        match self {
            Loader::Fabric => Some("https://meta.fabricmc.net/v2"),
            Loader::LegacyFabric => Some("https://meta.legacyfabric.net/v2"),
            Loader::Quilt => Some("https://meta.quiltmc.org/v3"),
            Loader::Ornithe => Some("https://meta.ornithemc.net/v3"),
            Loader::Babric => Some("https://meta.babric.glass-launcher.net/v2"),
            Loader::Vanilla | Loader::Forge | Loader::NeoForge | Loader::LiteLoader => None,
        }
    }

    /// The path of the meta server's loader builds. Ornithe's serves Fabric's and Quilt's,
    /// for each generation of its names (see [`ornithe_generation`]).
    fn builds_path(self) -> &'static str {
        match self {
            Loader::Ornithe => "versions/gen2/fabric-loader",
            _ => "versions/loader",
        }
    }

    /// The name people know it by.
    pub fn name(self) -> &'static str {
        match self {
            Loader::Vanilla => "Vanilla",
            Loader::Fabric => "Fabric",
            Loader::LegacyFabric => "Legacy Fabric",
            Loader::Quilt => "Quilt",
            Loader::Forge => "Forge",
            Loader::NeoForge => "NeoForge",
            Loader::Ornithe => "Ornithe",
            Loader::Babric => "Babric",
            Loader::LiteLoader => "LiteLoader",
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
            Loader::Ornithe => "ornithe",
            Loader::Babric => "babric",
            Loader::LiteLoader => "liteloader",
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
            "ornithe" => Some(Loader::Ornithe),
            "babric" => Some(Loader::Babric),
            "liteloader" => Some(Loader::LiteLoader),
            _ => None,
        }
    }

    /// Loads Fabric mods (and so Swoop's own mod and compat jars). Not Ornithe or Babric:
    /// they run mods built for their own names for the game's code.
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

/// The one version Babric is for.
pub const BABRIC_GAME: &str = "b1.7.3";

/// "Fabric" as other launchers and packs write it, which covers its versions for older games.
pub fn fabric_for(game: &str) -> Loader {
    let mut p = game.split('.').map(|x| x.parse::<u32>().unwrap_or(0));
    if game == BABRIC_GAME {
        Loader::Babric
    } else if p.next() == Some(1) && p.next().is_some_and(|minor| minor <= 13) {
        Loader::LegacyFabric
    } else {
        Loader::Fabric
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
        Loader::LiteLoader => Ok(crate::liteloader::builds(game)),
        // One version: no need to ask the server about the others.
        Loader::Babric if game != BABRIC_GAME => Ok(Vec::new()),
        // Its server lists builds for any version it's asked about.
        Loader::Ornithe if !supports(net, loader, game).await? => Ok(Vec::new()),
        _ => {
            let path = loader.builds_path();
            let meta = loader.meta().unwrap();
            let list: Vec<LoaderEntry> = match net.json(&format!("{meta}/{path}/{game}")).await {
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
            // Quilt lists every build for every game, but a game newer than its last release has
            // no profile for it, and Fabric API there wants a newer Fabric than Quilt stands in
            // for. Not offered until Quilt's release runs it.
            if loader == Loader::Quilt
                && let Some(b) = out.iter().find(|b| b.recommended)
            {
                let url = format!("{meta}/{path}/{game}/{}/profile/json", b.version);
                if net.bytes(&url).await.is_err_and(|e| refused(&e)) {
                    return Ok(Vec::new());
                }
            }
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
        Loader::LiteLoader => Ok(crate::liteloader::games()),
        _ => {
            let url = format!("{}/versions/game", loader.meta().unwrap());
            let list: Vec<GameVersion> = net.json(&url).await?;
            Ok(list.into_iter().map(|g| g.version).collect())
        }
    }
}

/// The loaders that have at least one build for `game`, in `Loader::ALL` order.
pub async fn available(net: &Net, game: &str) -> Result<Vec<Loader>> {
    let found = futures::future::join_all(Loader::ALL.map(|l| builds(net, l, game))).await;
    let mut out = Vec::new();
    for (loader, found) in Loader::ALL.into_iter().zip(found) {
        let ok = match found {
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

/// Every loader with builds for `game`, in `Loader::ALL` order. One that can't be reached is
/// left out.
pub async fn choices(net: &Net, game: &str) -> Vec<(Loader, Vec<LoaderBuild>)> {
    let found = futures::future::join_all(Loader::ALL.map(|l| builds(net, l, game))).await;
    Loader::ALL
        .into_iter()
        .zip(found)
        .filter_map(|(l, list)| Some((l, list.ok().filter(|b| !b.is_empty())?)))
        .collect()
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

/// Which generation of Ornithe's names for the game's code the mods in `dir` were built for.
/// A mod only runs on its own, and says which it is in its manifest (the first ones say
/// nothing). Most are 2 now; 1 only when every mod that says is older.
pub fn ornithe_generation(dir: &Path) -> u8 {
    let Ok(mods) = std::fs::read_dir(dir.join("mods")) else {
        return 2;
    };
    let mut older = false;
    for path in mods.flatten().map(|e| e.path()) {
        if !path.extension().is_some_and(|x| x == "jar") {
            continue;
        }
        match jar_generation(&path) {
            Some(1) => older = true,
            Some(_) => return 2,
            None => {}
        }
    }
    if older { 1 } else { 2 }
}

/// `None` for a file that isn't an Ornithe mod, or one that doesn't use the game's code.
fn jar_generation(jar: &Path) -> Option<u8> {
    use std::io::Read;
    let mut zip = zip::ZipArchive::new(std::fs::File::open(jar).ok()?).ok()?;
    let mut manifest = String::new();
    zip.by_name("META-INF/MANIFEST.MF")
        .ok()?
        .take(256 * 1024)
        .read_to_string(&mut manifest)
        .ok()?;
    let value = |key: &str| {
        manifest
            .lines()
            .find_map(|l| l.strip_prefix(key)?.strip_prefix(": "))
            .map(str::trim)
    };
    match value("Calamus-Generation") {
        Some(n) => n.parse().ok(),
        None => (value("Fabric-Mapping-Namespace") == Some("intermediary")).then_some(1),
    }
}

/// The loader's launch profile for `game`, using the newest stable loader or
/// `loader_version` if given; `dir` is the instance's folder. `None` for vanilla, Forge and
/// NeoForge.
pub async fn profile(
    net: &Net,
    dirs: &Dirs,
    loader: Loader,
    game: &str,
    loader_version: Option<&str>,
    dir: Option<&Path>,
) -> Result<Option<VersionJson>> {
    if loader == Loader::LiteLoader {
        return crate::liteloader::profile(game).map(Some);
    }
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
    let mut path = loader.builds_path();
    let mut name = format!("{}-{game}-{version}", loader.slug());
    if loader == Loader::Ornithe && dir.is_some_and(|d| ornithe_generation(d) == 1) {
        path = "versions/gen1/fabric-loader";
        name.push_str("-gen1");
    }
    let url = format!("{meta}/{path}/{game}/{version}/profile/json");
    let cache = dirs.meta().join("loaders").join(format!("{name}.json"));
    let mut profile: VersionJson = net.json_once(&url, &cache).await?;
    if loader == Loader::Babric {
        // Beta runs on Java 8, but StationAPI, which most of its mods need, is made for 17.
        profile.java_version = Some(JavaVersion { major_version: 17 });
    }
    Ok(Some(profile))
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
    fn fabric_means_the_one_for_the_game() {
        for (game, loader) in [
            ("b1.7.3", Loader::Babric),
            ("1.8.9", Loader::LegacyFabric),
            ("1.14", Loader::Fabric),
            ("26.4", Loader::Fabric),
        ] {
            assert_eq!(fabric_for(game), loader, "{game}");
        }
    }

    #[test]
    fn ornithe_follows_its_mods() {
        use std::io::Write;
        let dir = std::env::temp_dir().join(format!("swoop-ornithe-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        let add = |name: &str, manifest: &str| {
            let f = std::fs::File::create(dir.join("mods").join(name)).unwrap();
            let mut z = zip::ZipWriter::new(f);
            z.start_file(
                "META-INF/MANIFEST.MF",
                zip::write::SimpleFileOptions::default(),
            )
            .unwrap();
            z.write_all(manifest.as_bytes()).unwrap();
            z.finish().unwrap();
        };
        assert_eq!(ornithe_generation(&dir), 2, "no mods");
        add("kotlin.jar", "Manifest-Version: 1.0\r\n");
        assert_eq!(ornithe_generation(&dir), 2, "a library any game runs");
        add("first.jar", "Fabric-Mapping-Namespace: intermediary\r\n");
        assert_eq!(ornithe_generation(&dir), 1);
        add("second.jar", "Calamus-Generation: 1\r\n");
        assert_eq!(ornithe_generation(&dir), 1);
        add("new.jar", "Calamus-Generation: 2\r\n");
        assert_eq!(ornithe_generation(&dir), 2);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn slugs_round_trip() {
        for l in Loader::ALL {
            assert_eq!(Loader::parse(l.slug()), Some(l));
        }
    }
}
