//! Jars Swoop ships inside the launcher and adds at launch: the Swoop client mod for the
//! versions it supports (Swoop Core and Swoop), and a tiny Java agent for platform bugs (any
//! loader). Rebuild them with `scripts/sync-mods.sh`, which copies the jars into `src/compat/`.

use crate::version::Library;
use crate::{Dirs, Loader};
use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// Which Swoop layer an instance loads (see docs/instances.md).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SwoopLayer {
    /// Swoop Core and the full Swoop layer (HUD, menus, title screen, pack).
    #[default]
    Full,
    /// Swoop Core only: safe in any modpack.
    Core,
    /// Neither (platform fixes like the GLFW agent still load).
    Off,
}

// build.rs makes these from src/compat: every distinct piece of the jars once, and `MODS`, what
// each jar is for. Each version ships as two mods (docs/legacy-versions.md for 1.7.10 to 1.12.2,
// docs/modern-status.md for the rest): Swoop Core, safe in any modpack, and Swoop, which needs
// it. A new jar is picked up by its name; `COVERS` in build.rs lists the ones that run on more
// than their own version.
static PIECES: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/jars.bin"));
include!(concat!(env!("OUT_DIR"), "/jars.rs"));

/// A bundled jar: the ranges of `PIECES` that make it up.
#[derive(Debug, Clone, Copy)]
pub struct Jar(&'static [(u32, u32)]);

impl Jar {
    /// The jar, exactly as it was built.
    pub fn bytes(self) -> Vec<u8> {
        let pieces: Vec<&[u8]> = self
            .0
            .iter()
            .map(|&(from, to)| &PIECES[from as usize..to as usize])
            .collect();
        pieces.concat()
    }
}

struct CompatMod {
    file: &'static str,
    jar: Jar,
    when: When,
    kind: Kind,
    /// Which of Swoop's mods this jar is (the agent counts as Core: it always loads).
    part: Part,
}

/// Which of Swoop's mods a jar is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Part {
    /// Swoop Core (`swoop_core`): settings and the Server API (on modern versions also the
    /// player's cosmetics and offline skin, which don't change gameplay), and the performance
    /// modules on the versions where no better mod does that job (docs/perf.md); safe in any
    /// modpack. Loads with either layer.
    Core,
    /// Swoop (`swoop`): HUD, menus, title screen, tweaks, the pack. Only with the full layer.
    Full,
    /// Swoop's Mixin loader (Forge 1.13.2 to 1.14.4, which ship no Mixin): not a mod but a
    /// ModLauncher service that starts Mixin for the others. Loads whenever any of them does.
    MixinLoader,
}

impl Part {
    /// The mod id in the jar's `fabric.mod.json` or `mcmod.info`.
    pub fn mod_id(self) -> &'static str {
        match self {
            Part::Core => "swoop_core",
            Part::Full => "swoop",
            Part::MixinLoader => "swoop_mixin",
        }
    }

    pub fn title(self) -> &'static str {
        match self {
            Part::Core => "Swoop Core",
            Part::Full => "Swoop",
            Part::MixinLoader => "Swoop Mixin loader",
        }
    }

    /// Whether a layer loads this part: Full loads everything, Core everything but Swoop, Off
    /// nothing.
    pub fn in_layer(self, layer: SwoopLayer) -> bool {
        match layer {
            SwoopLayer::Full => true,
            SwoopLayer::Core => self != Part::Full,
            SwoopLayer::Off => false,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    /// A Fabric mod, loaded with `-Dfabric.addMods` (Fabric, Legacy Fabric; Quilt's
    /// `-Dloader.addMods`).
    FabricMod,
    /// A mod for this Forge-style loader, which has no `addMods`: the launcher keeps a copy in
    /// the instance's `mods/` (see [`sync_mods_folder`]).
    ModsFolder(Loader),
    /// A Java agent, loaded with `-javaagent` (every loader, vanilla included).
    Agent,
}

enum When {
    /// Any of these libraries (group:artifact) was swapped by a platform override.
    Replaced(&'static [&'static str]),
    /// Any of these game versions (one jar can cover a version's patch releases).
    Games(&'static [&'static str]),
}

/// JVM args that load the jars this launch needs (writing them to disk), given the game
/// version and the libraries before and after platform overrides. Fabric mods only on
/// Fabric-style loaders (`-Dfabric.addMods`; Quilt's own `-Dloader.addMods` on Quilt); agents on
/// every loader. Loads the full Swoop layer; see [`jvm_args_with`] for Swoop Core alone.
pub fn jvm_args(
    dirs: &Dirs,
    loader: Loader,
    game: &str,
    original: &[Library],
    patched: &[Library],
) -> Result<Vec<String>> {
    jvm_args_with(dirs, loader, game, original, patched, true)
}

/// Like [`jvm_args`]; with `swoop_full` false only Swoop Core loads (no HUD, menus or
/// title screen), for modpack-style profiles.
pub fn jvm_args_with(
    dirs: &Dirs,
    loader: Loader,
    game: &str,
    original: &[Library],
    patched: &[Library],
    swoop_full: bool,
) -> Result<Vec<String>> {
    let layer = if swoop_full {
        SwoopLayer::Full
    } else {
        SwoopLayer::Core
    };
    jvm_args_for(dirs, loader, game, original, patched, layer)
}

/// The JVM args for one Swoop layer.
pub fn jvm_args_for(
    dirs: &Dirs,
    loader: Loader,
    game: &str,
    original: &[Library],
    patched: &[Library],
    layer: SwoopLayer,
) -> Result<Vec<String>> {
    let mut mods = Vec::new();
    let mut args = Vec::new();
    for m in needed(game, original, patched) {
        if matches!(m.kind, Kind::ModsFolder(_)) {
            continue; // not a JVM arg: see sync_mods_folder
        }
        if m.kind == Kind::FabricMod && !loader.is_fabric_like() {
            continue;
        }
        if m.kind == Kind::FabricMod && !m.part.in_layer(layer) {
            continue;
        }
        let path = dirs.root.join("compat").join(m.file);
        let bytes = m.jar.bytes();
        if std::fs::read(&path).ok().as_ref() != Some(&bytes) {
            crate::net::write_atomic(&path, &bytes)?;
        }
        match m.kind {
            Kind::Agent => args.push(format!("-javaagent:{}", path.to_string_lossy())),
            Kind::FabricMod => mods.push(path),
            Kind::ModsFolder(_) => {}
        }
    }
    if !mods.is_empty() {
        // Quilt Loader reads its own property; it ignores Fabric's.
        let property = if loader == Loader::Quilt {
            "loader.addMods"
        } else {
            "fabric.addMods"
        };
        args.push(format!("-D{property}={}", join_paths(&mods)));
    }
    Ok(args)
}

/// One of Swoop's own mod jars bundled with the launcher.
#[derive(Debug, Clone, Copy)]
pub struct SwoopJar {
    pub file: &'static str,
    pub jar: Jar,
    /// Which of Swoop's mods it is.
    pub part: Part,
}

/// Every game version some bundled Swoop jar is built for, in table order (no duplicates).
pub fn swoop_games() -> Vec<&'static str> {
    let mut out: Vec<&'static str> = Vec::new();
    for m in MODS {
        let games: &[&'static str] = match &m.when {
            When::Games(list) => list,
            When::Replaced(_) => &[],
        };
        for g in games {
            if !out.contains(g) {
                out.push(g);
            }
        }
    }
    out
}

/// Swoop's mod jars for a game version on a loader (empty when Swoop isn't built for it).
pub fn swoop_jars(game: &str, loader: Loader) -> Vec<SwoopJar> {
    needed(game, &[], &[])
        .filter(|m| match m.kind {
            Kind::FabricMod => loader.is_fabric_like(),
            // NeoForge for 1.20.1 runs Forge's mods.
            Kind::ModsFolder(l) => {
                l == loader
                    || (l == Loader::Forge
                        && loader == Loader::NeoForge
                        && game == crate::forge::NEOFORGE_AS_FORGE)
            }
            Kind::Agent => false,
        })
        .map(|m| SwoopJar {
            file: m.file,
            jar: m.jar,
            part: m.part,
        })
        .collect()
}

/// Swoop's mods already in `mods/` that the launcher didn't put there, by part.
fn parts_in_mods(game_dir: &Path, managed: &[String]) -> Vec<Part> {
    let mut out = Vec::new();
    for e in std::fs::read_dir(game_dir.join("mods"))
        .into_iter()
        .flatten()
        .flatten()
    {
        let name = e.file_name().to_string_lossy().into_owned();
        if !name.ends_with(".jar") || managed.contains(&name) {
            continue;
        }
        for part in swoop_parts(&e.path()) {
            if !out.contains(&part) {
                out.push(part);
            }
        }
    }
    out
}

/// The JVM args for a launch, given the ones [`jvm_args_for`] made and what's in `mods/`: with
/// Swoop or Swoop Core already there (an imported standalone Swoop pack), none of Swoop's
/// jars are added (`off`).
pub fn args_for_mods(args: &[String], off: &[String], game_dir: &Path) -> Vec<String> {
    // Nothing to leave out (Forge-style loaders, whose jars `sync_mods_folder` checks for, or
    // Swoop turned off): don't open every jar in `mods/` to find that out.
    if args != off && swoop_in_mods(game_dir) {
        off
    } else {
        args
    }
    .to_vec()
}

/// Whether an instance's `mods/` folder already has Swoop or Swoop Core (a standalone Swoop
/// pack imported back): then the launcher doesn't add a second copy of any of its jars.
pub fn swoop_in_mods(game_dir: &Path) -> bool {
    !parts_in_mods(game_dir, &[]).is_empty()
}

fn part_of_id(id: &str) -> Option<Part> {
    [Part::Core, Part::Full]
        .into_iter()
        .find(|p| p.mod_id() == id)
}

/// Which of Swoop's mods a jar holds (by its `fabric.mod.json`, `mcmod.info` or `mods.toml`).
fn swoop_parts(path: &Path) -> Vec<Part> {
    use std::io::Read;
    let Ok(file) = std::fs::File::open(path) else {
        return Vec::new();
    };
    let Ok(mut zip) = zip::ZipArchive::new(file) else {
        return Vec::new();
    };
    let mut text = String::new();
    if let Ok(mut entry) = zip.by_name("fabric.mod.json") {
        if entry.read_to_string(&mut text).is_err() {
            return Vec::new();
        }
        return serde_json::from_str::<serde_json::Value>(&text)
            .ok()
            .and_then(|v| v["id"].as_str().and_then(part_of_id))
            .into_iter()
            .collect();
    }
    // Forge 1.8.9: mcmod.info is a JSON list of mods.
    if let Ok(mut entry) = zip.by_name("mcmod.info") {
        if entry.read_to_string(&mut text).is_err() {
            return Vec::new();
        }
        return serde_json::from_str::<serde_json::Value>(&text)
            .ok()
            .and_then(|v| v.as_array().cloned())
            .map(|mods| {
                mods.iter()
                    .filter_map(|m| m["modid"].as_str().and_then(part_of_id))
                    .collect()
            })
            .unwrap_or_default();
    }
    for toml in ["META-INF/neoforge.mods.toml", "META-INF/mods.toml"] {
        if let Ok(mut entry) = zip.by_name(toml) {
            if entry.read_to_string(&mut text).is_err() {
                return Vec::new();
            }
            return [Part::Core, Part::Full]
                .into_iter()
                .filter(|p| text.contains(&format!("modId = \"{}\"", p.mod_id())))
                .collect();
        }
    }
    Vec::new()
}

/// Where the launcher's copies of Swoop's NeoForge/Forge jars are recorded in the content
/// manifest (`source`), so they're told apart from the player's own mods.
pub const MANAGED_SOURCE: &str = "swoop";

/// Forge-style loaders have no `addMods`, so Swoop's jars for them live in `mods/`: make the
/// folder match `layer` (add or refresh the jars it needs, remove the ones it doesn't) and
/// record them in `swoop-content.json` as Swoop's. Nothing is added if `mods/` already has
/// Swoop or Swoop Core that the launcher didn't put there (a standalone Swoop pack imported
/// back). Returns what changed, for the log. Fabric-style loaders load Swoop through JVM args instead.
pub fn sync_mods_folder(
    game_dir: &Path,
    game: &str,
    loader: Loader,
    layer: SwoopLayer,
) -> Result<Vec<String>> {
    use crate::content::{Entry, Kind as ContentKind, Manifest};
    let jars: Vec<SwoopJar> = if loader.is_fabric_like() {
        Vec::new()
    } else {
        swoop_jars(game, loader)
    };
    let mut manifest = Manifest::load(game_dir);
    let managed: Vec<String> = manifest
        .entries
        .iter()
        .filter(|e| e.kind == ContentKind::Mod && e.source.as_deref() == Some(MANAGED_SOURCE))
        .map(|e| e.file.clone())
        .collect();
    let mods = game_dir.join("mods");
    let wanted: Vec<&SwoopJar> = if !jars.is_empty() && parts_in_mods(game_dir, &managed).is_empty()
    {
        jars.iter().filter(|j| j.part.in_layer(layer)).collect()
    } else {
        Vec::new()
    };
    let mut changes = Vec::new();
    for file in &managed {
        if !wanted.iter().any(|j| j.file == file) {
            let _ = std::fs::remove_file(mods.join(file));
            manifest.remove_file(ContentKind::Mod, file);
            changes.push(format!("removed {file}"));
        }
    }
    for jar in wanted {
        let path = mods.join(jar.file);
        let bytes = jar.jar.bytes();
        if std::fs::read(&path).ok().as_ref() != Some(&bytes) {
            std::fs::create_dir_all(&mods)?;
            crate::net::write_atomic(&path, &bytes)?;
            changes.push(format!("wrote {}", jar.file));
        }
        let (id, title) = (jar.part.mod_id(), jar.part.title());
        manifest.upsert(Entry {
            kind: ContentKind::Mod,
            project_id: format!("{MANAGED_SOURCE}:{id}"),
            version_id: String::new(),
            title: title.to_string(),
            version_number: env!("CARGO_PKG_VERSION").to_string(),
            file: jar.file.to_string(),
            sha1: crate::net::sha1_hex(&bytes),
            sha512: None,
            icon_url: None,
            dependency: false,
            source: Some(MANAGED_SOURCE.to_string()),
            revision: None,
        });
    }
    if !changes.is_empty() {
        manifest.save(game_dir)?;
    }
    Ok(changes)
}

fn needed<'a>(
    game: &str,
    original: &[Library],
    patched: &[Library],
) -> impl Iterator<Item = &'a CompatMod> {
    let replaced: Vec<String> = original
        .iter()
        .filter(|l| !patched.iter().any(|p| p.name == l.name))
        .map(|l| l.base_key())
        .collect();
    let game = game.to_string();
    MODS.iter().filter(move |m| match m.when {
        When::Replaced(libs) => replaced.iter().any(|k| libs.contains(&k.as_str())),
        When::Games(list) => list.contains(&game.as_str()),
    })
}

fn join_paths(paths: &[PathBuf]) -> String {
    let sep = crate::os::current().classpath_separator();
    paths
        .iter()
        .map(|p| p.to_string_lossy())
        .collect::<Vec<_>>()
        .join(sep)
}

#[cfg(test)]
mod tests {
    use super::*;

    const VERSION: &str = env!("CARGO_PKG_VERSION");

    /// A bundled jar's file name on disk: `<name>-<version>.jar`.
    macro_rules! named {
        ($name:literal) => {
            concat!($name, "-", env!("CARGO_PKG_VERSION"), ".jar")
        };
    }

    fn lib(name: &str) -> Library {
        serde_json::from_value(serde_json::json!({ "name": name })).unwrap()
    }

    #[test]
    fn only_when_glfw_replaced() {
        let old = [
            lib("org.lwjgl:lwjgl-glfw:3.2.1"),
            lib("org.lwjgl:lwjgl:3.2.1"),
        ];
        let new = [
            lib("org.lwjgl:lwjgl-glfw:3.3.1"),
            lib("org.lwjgl:lwjgl:3.3.1"),
        ];
        assert_eq!(needed("1.13.1", &old, &new).count(), 1);
        assert_eq!(needed("1.13.1", &new, &new).count(), 0);
    }

    #[test]
    fn swoop_mod_only_on_its_version() {
        let names = |game| {
            swoop_jars(game, Loader::Fabric)
                .iter()
                .map(|m| m.file)
                .collect::<Vec<_>>()
        };
        let legacy_189 = [named!("swoop-core-1.8.9"), named!("swoop-1.8.9")];
        assert_eq!(names("1.8.9"), legacy_189);
        assert_eq!(
            swoop_jars("1.8.9", Loader::LegacyFabric)
                .iter()
                .filter(|j| j.part == Part::Core)
                .map(|j| j.file)
                .collect::<Vec<_>>(),
            [named!("swoop-core-1.8.9")],
            "Core alone on 1.8.9 is its own jar"
        );
        // The 1.8.9 jars cover 1.8.2-1.8.8 on Legacy Fabric; Forge only gets them on 1.8.9.
        for v in ["1.8.2", "1.8.8"] {
            assert_eq!(names(v), legacy_189);
        }
        // 1.8 and 1.8.1 have their own build.
        for v in ["1.8", "1.8.1"] {
            assert_eq!(names(v), [named!("swoop-core-1.8"), named!("swoop-1.8")]);
        }
        assert!(names("1.7.2").is_empty());
        assert_eq!(
            names("1.7.10"),
            [named!("swoop-core-1.7.10"), named!("swoop-1.7.10")]
        );
        // Other Legacy Fabric versions have their own build.
        for v in ["1.9.4", "1.10.2", "1.11.2", "1.12.2"] {
            assert_eq!(
                names(v),
                [
                    format!("swoop-core-{v}-{VERSION}.jar"),
                    format!("swoop-{v}-{VERSION}.jar")
                ]
            );
        }
        // Forge's 1.8.8 and 1.8.9 share a build.
        assert_eq!(
            swoop_jars("1.8.8", Loader::Forge).len(),
            swoop_jars("1.8.9", Loader::Forge).len()
        );
        assert!(swoop_jars("1.8.7", Loader::Forge).is_empty());
        // One modern jar covers a node's game versions, e.g. 1.21.10's covers 1.21.9.
        for (game, node) in [
            ("26.3", "26.3"),
            ("26.2", "26.2"),
            ("26.1", "26.1.2"),
            ("1.21.11", "1.21.11"),
            ("1.21.9", "1.21.10"),
            ("1.21.6", "1.21.8"),
            ("1.21.5", "1.21.5"),
            ("1.21.4", "1.21.4"),
            ("1.21.2", "1.21.3"),
            ("1.21", "1.21.1"),
            ("1.20.5", "1.20.6"),
            ("1.20.3", "1.20.4"),
            ("1.20.2", "1.20.2"),
        ] {
            assert_eq!(
                names(game),
                [
                    format!("swoop-core-{node}-{VERSION}.jar"),
                    format!("swoop-{node}-{VERSION}.jar")
                ],
                "{game}"
            );
        }
        assert!(names("26.5").is_empty());
        assert!(names("1.21.12").is_empty());
        assert_eq!(
            names("26.4.1"),
            [named!("swoop-core-26.4.1"), named!("swoop-26.4.1")]
        );
        assert_eq!(
            names("26.4"),
            [named!("swoop-core-26.4.1"), named!("swoop-26.4.1")]
        );
        assert_eq!(
            names("1.20.1"),
            [named!("swoop-core-1.20.1"), named!("swoop-1.20.1")]
        );
    }

    /// The jars come back from their shared pieces exactly as they were built, and sharing them
    /// is worth it: most of each jar is in the others too.
    #[test]
    fn jars_are_whole() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("src/compat");
        let mut built: Vec<Vec<u8>> = std::fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().path())
            .filter(|p| p.extension().is_some_and(|e| e == "jar"))
            .map(|p| std::fs::read(p).unwrap())
            .collect();
        let mut bundled: Vec<Vec<u8>> = MODS.iter().map(|m| m.jar.bytes()).collect();
        built.sort();
        bundled.sort();
        bundled.dedup();
        built.dedup();
        assert!(
            built == bundled,
            "the bundled jars aren't the ones in src/compat"
        );
        let total: usize = built.iter().map(Vec::len).sum();
        assert!(PIECES.len() * 4 < total, "{} of {total}", PIECES.len());
    }

    /// The performance modules are in Swoop Core exactly where no better mod does that job
    /// (docs/perf.md): Legacy Fabric 1.7.10 to 1.12.2, Forge 1.8 to 1.12.2 (Angelica and
    /// ArchaicFix are in the pack on Forge 1.7.10), 1.14.x and 1.15.x (Sodium starts at 1.16.3),
    /// and the Forge versions with no Rubidium or Embeddium build. Swoop itself never has them.
    #[test]
    fn performance_modules_where_needed() {
        let mut with = std::collections::BTreeSet::new();
        for m in MODS.iter().filter(|m| m.kind != Kind::Agent) {
            let zip = zip::ZipArchive::new(std::io::Cursor::new(m.jar.bytes())).unwrap();
            let has = |name: &str| zip.index_for_name(name).is_some();
            let perf = has("com/swoopclient/mc/perf/Perf.class");
            assert_eq!(perf, has("swoop-perf.mixins.json"), "{}", m.file);
            if perf {
                assert_eq!(m.part, Part::Core, "{}", m.file);
                let name = m.file.trim_start_matches("zz-");
                let name = name.trim_start_matches("swoop-core-");
                with.insert(name.trim_end_matches(named!("")).to_string());
            }
        }
        let fabric = [
            "1.7.10", "1.8", "1.8.9", "1.9.4", "1.10.2", "1.11.2", "1.12.2", "1.14.4", "1.15.2",
        ];
        let forge = [
            "1.8", "1.8.9", "1.9.4", "1.10.2", "1.11.2", "1.12.2", "1.14.4", "1.15.2", "1.17.1",
            "1.20.4", "1.20.6", "1.21.1", "1.21.3", "1.21.4", "1.21.5", "1.21.8", "1.21.10",
            "1.21.11", "26.1.2", "26.2", "26.3", "26.4.1",
        ];
        let expected = fabric
            .iter()
            .map(|v| v.to_string())
            .chain(forge.iter().map(|v| format!("{v}-forge")))
            .collect();
        assert_eq!(with, expected);
    }

    /// The JVM args each layer gets on Legacy Fabric 1.8.9: Full has both jars, Core only
    /// its own, Off none (the agents aren't Swoop).
    #[test]
    fn layers_on_legacy_fabric_189() {
        let dirs = Dirs {
            root: std::env::temp_dir().join(format!("swoop-compat-layers-{}", std::process::id())),
        };
        let mods = |layer| {
            let args = jvm_args_for(&dirs, Loader::LegacyFabric, "1.8.9", &[], &[], layer).unwrap();
            let mut files: Vec<String> = args
                .iter()
                .filter_map(|a| a.strip_prefix("-Dfabric.addMods="))
                .flat_map(|list| list.split(crate::os::current().classpath_separator()))
                .map(|p| p.rsplit(['/', '\\']).next().unwrap().to_string())
                .collect();
            files.sort();
            files
        };
        assert_eq!(
            mods(SwoopLayer::Full),
            [named!("swoop-1.8.9"), named!("swoop-core-1.8.9")]
        );
        assert_eq!(mods(SwoopLayer::Core), [named!("swoop-core-1.8.9")]);
        assert!(mods(SwoopLayer::Off).is_empty());
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    /// A Swoop jar already in `mods/`: with Swoop or Core there, nothing is added.
    #[test]
    fn swoop_already_in_mods() {
        let dirs = Dirs {
            root: std::env::temp_dir().join(format!("swoop-compat-inmods-{}", std::process::id())),
        };
        let game = dirs.root.join("game");
        std::fs::create_dir_all(game.join("mods")).unwrap();
        let full = jvm_args_for(
            &dirs,
            Loader::LegacyFabric,
            "1.8.9",
            &[],
            &[],
            SwoopLayer::Full,
        )
        .unwrap();
        let off = jvm_args_for(
            &dirs,
            Loader::LegacyFabric,
            "1.8.9",
            &[],
            &[],
            SwoopLayer::Off,
        )
        .unwrap();
        assert_eq!(args_for_mods(&full, &off, &game), full);
        let core = swoop_jars("1.8.9", Loader::LegacyFabric)
            .into_iter()
            .find(|j| j.part == Part::Core)
            .unwrap();
        assert!(!swoop_in_mods(&game));
        std::fs::write(game.join("mods/core-by-hand.jar"), core.jar.bytes()).unwrap();
        assert!(swoop_in_mods(&game));
        assert_eq!(args_for_mods(&full, &off, &game), off);
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    /// Each older Fabric build covers the patch releases it was checked on (docs/modern-status.md).
    #[test]
    fn older_fabric_versions() {
        let names = |game| {
            swoop_jars(game, Loader::Fabric)
                .iter()
                .map(|m| m.file)
                .collect::<Vec<_>>()
        };
        for (games, node) in [
            (&["1.19.4"][..], "1.19.4"),
            (&["1.19.3"][..], "1.19.3"),
            (&["1.19", "1.19.1", "1.19.2"][..], "1.19.2"),
            (&["1.18", "1.18.1", "1.18.2"][..], "1.18.2"),
            (&["1.17", "1.17.1"][..], "1.17.1"),
            (
                &["1.16", "1.16.1", "1.16.2", "1.16.3", "1.16.4", "1.16.5"][..],
                "1.16.5",
            ),
            (&["1.15", "1.15.1", "1.15.2"][..], "1.15.2"),
            (
                &["1.14", "1.14.1", "1.14.2", "1.14.3", "1.14.4"][..],
                "1.14.4",
            ),
        ] {
            for game in games {
                assert_eq!(
                    names(game),
                    [
                        format!("swoop-core-{node}-{VERSION}.jar"),
                        format!("swoop-{node}-{VERSION}.jar")
                    ],
                    "{game}"
                );
            }
        }
        // Older than any Fabric node: 1.13.2 is Legacy Fabric's (below).
        for game in ["1.13.1", "1.13"] {
            assert!(names(game).is_empty(), "{game}");
        }
        // 1.13.2 is Legacy Fabric's (its own intermediary), not Fabric's.
        let legacy: Vec<_> = swoop_jars("1.13.2", Loader::LegacyFabric)
            .iter()
            .map(|m| m.file)
            .collect();
        assert_eq!(
            legacy,
            [named!("swoop-core-1.13.2"), named!("swoop-1.13.2")]
        );
    }

    /// Each modern Forge build covers the game version its node was checked on (docs/modern-status.md,
    /// "Forge versions by node"); 26.4.1's also runs on 26.4.
    #[test]
    fn legacy_forge_versions() {
        // A legacy Forge build covers the earlier releases of its version that Forge has builds
        // for; their names start with `zz-` so another mod's Mixin loads first.
        for (game, node) in [
            ("1.12", "1.12.2"),
            ("1.12.1", "1.12.2"),
            ("1.12.2", "1.12.2"),
            ("1.11", "1.11.2"),
            ("1.10", "1.10.2"),
            ("1.8", "1.8"),
            ("1.8.9", "1.8.9"),
        ] {
            let files: Vec<&str> = swoop_jars(game, Loader::Forge)
                .iter()
                .map(|m| m.file)
                .collect();
            assert!(
                files.contains(&format!("zz-swoop-core-{node}-forge-{VERSION}.jar").as_str()),
                "{game}: {files:?}"
            );
            assert!(
                files.contains(&format!("zz-swoop-{node}-forge-{VERSION}.jar").as_str()),
                "{game}: {files:?}"
            );
        }
        assert!(swoop_jars("1.9", Loader::Forge).is_empty());
        // No Legacy Fabric for 1.9 to 1.9.3, 1.10, 1.11, 1.12 or 1.12.1.
        for game in ["1.9", "1.10", "1.11", "1.12", "1.12.1"] {
            assert!(swoop_jars(game, Loader::LegacyFabric).is_empty(), "{game}");
        }
        assert!(swoop_jars("1.8.1", Loader::Forge).is_empty());
    }

    #[test]
    fn forge_versions() {
        let names = |game| {
            swoop_jars(game, Loader::Forge)
                .iter()
                .map(|m| m.file)
                .collect::<Vec<_>>()
        };
        for (game, node) in [
            ("26.4.1", "26.4.1"),
            ("26.4", "26.4.1"),
            ("26.3", "26.3"),
            ("26.2", "26.2"),
            ("26.1.2", "26.1.2"),
            ("26.1.1", "26.1.2"),
            ("26.1", "26.1.2"),
            ("1.21.11", "1.21.11"),
            ("1.21.10", "1.21.10"),
            ("1.21.9", "1.21.10"),
            ("1.21.8", "1.21.8"),
            ("1.21.7", "1.21.8"),
            ("1.21.6", "1.21.8"),
            ("1.21.5", "1.21.5"),
            ("1.21.4", "1.21.4"),
            ("1.21.3", "1.21.3"),
            ("1.21.1", "1.21.1"),
            ("1.21", "1.21.1"),
            ("1.20.6", "1.20.6"),
            ("1.20.4", "1.20.4"),
            ("1.20.3", "1.20.4"),
            ("1.20.2", "1.20.2"),
            ("1.20.1", "1.20.1"),
            ("1.19.4", "1.19.4"),
            ("1.19.3", "1.19.3"),
            ("1.19.2", "1.19.2"),
            ("1.19.1", "1.19.2"),
            ("1.19", "1.19.2"),
            ("1.18.2", "1.18.2"),
            ("1.18.1", "1.18.2"),
            ("1.18", "1.18.2"),
            ("1.17.1", "1.17.1"),
            ("1.16.5", "1.16.5"),
            ("1.16.1", "1.16.5"),
            ("1.16.2", "1.16.5"),
            ("1.15.2", "1.15.2"),
        ] {
            assert_eq!(
                names(game),
                [
                    format!("swoop-core-{node}-forge-{VERSION}.jar"),
                    format!("swoop-{node}-forge-{VERSION}.jar")
                ],
                "{game}"
            );
            // Fabric never gets the Forge jars.
            assert!(
                swoop_jars(game, Loader::Fabric)
                    .iter()
                    .all(|m| !m.file.contains("-forge")),
                "{game}"
            );
        }
        // Forge 1.13.2 to 1.14.4 ship no Mixin: Swoop's Mixin loader comes with Core and Swoop.
        for (game, node) in [
            ("1.14.4", "1.14.4"),
            ("1.14.3", "1.14.4"),
            ("1.14.2", "1.14.4"),
            ("1.13.2", "1.13.2"),
        ] {
            assert_eq!(
                names(game),
                [
                    format!("swoop-core-{node}-forge-{VERSION}.jar"),
                    format!("swoop-{node}-forge-{VERSION}.jar"),
                    format!("swoop-mixin-{node}-forge-{VERSION}.jar")
                ],
                "{game}"
            );
            let loader = swoop_jars(game, Loader::Forge)
                .into_iter()
                .find(|j| j.part == Part::MixinLoader)
                .unwrap();
            assert!(
                loader.part.in_layer(SwoopLayer::Core) && !loader.part.in_layer(SwoopLayer::Off)
            );
        }
        // Versions no Forge node covers: no Forge build (1.21.2, 1.20.5), Forge itself doesn't
        // start on today's Java 8 (1.16.3, 1.16.4), or not walked (1.15, 1.15.1, 1.14, 1.14.1, 1.13.1).
        for game in [
            "1.21.2", "1.20.5", "1.16.4", "1.16.3", "1.15.1", "1.15", "1.14.1", "1.14", "1.13.1",
        ] {
            assert!(names(game).is_empty(), "{game}");
        }
    }

    /// Each NeoForge build covers the versions it was walked on (docs/modern-status.md); only
    /// NeoForge gets them, in mods/ rather than by argument.
    #[test]
    fn neoforge_versions() {
        let names = |game| {
            swoop_jars(game, Loader::NeoForge)
                .iter()
                .map(|m| m.file)
                .collect::<Vec<_>>()
        };
        for (games, node) in [
            (&["26.4", "26.4.1"][..], "26.4"),
            (&["26.3"][..], "26.3"),
            (&["26.2"][..], "26.2"),
            (&["26.1.2"][..], "26.1.2"),
            (&["1.21.11"][..], "1.21.11"),
            (&["1.21.9", "1.21.10"][..], "1.21.10"),
            (&["1.21.7", "1.21.8"][..], "1.21.8"),
            (&["1.21.5"][..], "1.21.5"),
            (&["1.21.4"][..], "1.21.4"),
            (&["1.21.2", "1.21.3"][..], "1.21.3"),
            (&["1.21", "1.21.1"][..], "1.21.1"),
            (&["1.20.5", "1.20.6"][..], "1.20.6"),
            (&["1.20.4"][..], "1.20.4"),
            (&["1.20.2"][..], "1.20.2"),
        ] {
            for game in games {
                assert_eq!(
                    names(game),
                    [
                        format!("swoop-core-{node}-neoforge-{VERSION}.jar"),
                        format!("swoop-{node}-neoforge-{VERSION}.jar")
                    ],
                    "{game}"
                );
            }
        }
        // 1.20.1's NeoForge runs Forge's mods, so it gets the Forge build.
        assert_eq!(names("1.20.1"), {
            swoop_jars("1.20.1", Loader::Forge)
                .iter()
                .map(|m| m.file)
                .collect::<Vec<_>>()
        });
        // 26.1, 26.1.1, 1.21.6 and 1.20.3 have only NeoForge
        // betas the jars don't run on (docs/modern-status.md).
        for game in ["1.19.4", "26.1", "26.1.1", "1.21.6", "1.20.3"] {
            assert!(names(game).is_empty(), "{game}");
        }
    }

    #[test]
    fn only_fabric_style_loaders() {
        let dirs = Dirs {
            root: std::env::temp_dir().join(format!("swoop-compat-loaders-{}", std::process::id())),
        };
        for loader in [Loader::Vanilla, Loader::Forge, Loader::NeoForge] {
            assert!(
                jvm_args(&dirs, loader, "26.4.1", &[], &[])
                    .unwrap()
                    .is_empty()
            );
        }
        for loader in [Loader::Fabric, Loader::Quilt] {
            let args = jvm_args(&dirs, loader, "26.4.1", &[], &[]).unwrap();
            let property = if loader == Loader::Quilt {
                "-Dloader.addMods="
            } else {
                "-Dfabric.addMods="
            };
            assert!(args[0].starts_with(property), "{loader:?}");
            assert!(args[0].contains(named!("swoop-core-26.4.1")));
            assert!(args[0].ends_with(named!("swoop-26.4.1")));
            // Quilt Loader reads only loader.addMods.
            assert_eq!(
                args.iter().any(|a| a.starts_with("-Dloader.addMods=")),
                loader == Loader::Quilt
            );
            let core = jvm_args_with(&dirs, loader, "26.4.1", &[], &[], false).unwrap();
            assert!(core[0].ends_with(named!("swoop-core-26.4.1")));
            assert!(!core[0].contains(named!("swoop-26.4.1")));
        }
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn forge_style_loaders_get_swoop_in_mods() {
        let dir = std::env::temp_dir().join(format!("swoop-compat-mods-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let files = || {
            let mut v: Vec<String> = std::fs::read_dir(dir.join("mods"))
                .map(|rd| {
                    rd.flatten()
                        .map(|e| e.file_name().to_string_lossy().into_owned())
                        .collect()
                })
                .unwrap_or_default();
            v.sort();
            v
        };
        // Full: both jars, recorded as Swoop's.
        sync_mods_folder(&dir, "26.4", Loader::NeoForge, SwoopLayer::Full).unwrap();
        assert_eq!(
            files(),
            [
                named!("swoop-26.4-neoforge"),
                named!("swoop-core-26.4-neoforge")
            ]
        );
        let m = crate::content::Manifest::load(&dir);
        assert!(
            m.entries
                .iter()
                .all(|e| e.source.as_deref() == Some(MANAGED_SOURCE))
        );
        // Core: the full jar goes; Off: both go. The player's own mods stay.
        std::fs::write(dir.join("mods/sodium.jar"), b"x").unwrap();
        sync_mods_folder(&dir, "26.4", Loader::NeoForge, SwoopLayer::Core).unwrap();
        assert_eq!(files(), ["sodium.jar", named!("swoop-core-26.4-neoforge")]);
        sync_mods_folder(&dir, "26.4", Loader::NeoForge, SwoopLayer::Off).unwrap();
        assert_eq!(files(), ["sodium.jar"]);
        // Forge 1.20.1 has its own build; Fabric never gets jars in mods/.
        sync_mods_folder(&dir, "1.20.1", Loader::Forge, SwoopLayer::Full).unwrap();
        assert_eq!(
            files(),
            [
                "sodium.jar",
                named!("swoop-1.20.1-forge"),
                named!("swoop-core-1.20.1-forge")
            ]
        );
        sync_mods_folder(&dir, "1.20.1", Loader::Fabric, SwoopLayer::Full).unwrap();
        assert_eq!(files(), ["sodium.jar"]);
        // Forge 1.8.9. A jar the launcher added that it no longer ships goes: its modules must
        // not load twice.
        let old = named!("zz-swoop-extra-1.8.9-forge");
        std::fs::write(dir.join("mods").join(old), b"x").unwrap();
        let mut m = crate::content::Manifest::load(&dir);
        m.upsert(crate::content::Entry {
            kind: crate::content::Kind::Mod,
            project_id: "swoop:swoop_extra".into(),
            version_id: String::new(),
            title: "Swoop Extra".into(),
            version_number: VERSION.into(),
            file: old.into(),
            sha1: String::new(),
            sha512: None,
            icon_url: None,
            dependency: false,
            source: Some(MANAGED_SOURCE.to_string()),
            revision: None,
        });
        m.save(&dir).unwrap();
        sync_mods_folder(&dir, "1.8.9", Loader::Forge, SwoopLayer::Full).unwrap();
        assert_eq!(
            files(),
            [
                "sodium.jar",
                named!("zz-swoop-1.8.9-forge"),
                named!("zz-swoop-core-1.8.9-forge")
            ]
        );
        sync_mods_folder(&dir, "1.8.9", Loader::Forge, SwoopLayer::Off).unwrap();
        // A standalone Swoop pack's own copy: the launcher adds nothing next to it.
        std::fs::write(
            dir.join("mods/swoop-mine.jar"),
            swoop_jars("26.4", Loader::NeoForge)[0].jar.bytes(),
        )
        .unwrap();
        sync_mods_folder(&dir, "26.4", Loader::NeoForge, SwoopLayer::Full).unwrap();
        assert_eq!(files(), ["sodium.jar", "swoop-mine.jar"]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn agent_on_every_loader() {
        let dirs = Dirs {
            root: std::env::temp_dir().join(format!("swoop-compat-test-{}", std::process::id())),
        };
        let old = [lib("org.lwjgl:lwjgl-glfw:3.2.1")];
        let new = [lib("org.lwjgl:lwjgl-glfw:3.3.1")];
        for loader in Loader::ALL {
            let args = jvm_args(&dirs, loader, "1.13.1", &old, &new).unwrap();
            assert_eq!(args.len(), 1, "{loader:?}");
            assert!(args[0].starts_with("-javaagent:") && args[0].ends_with(named!("swoop-agent")));
        }
        assert!(dirs.root.join(named!("compat/swoop-agent")).is_file());
        // LWJGL 2 swapped: old versions that draw in a Java window get one of their own.
        let old = [lib("org.lwjgl.lwjgl:lwjgl:2.9.0")];
        let ours = [lib("org.lwjgl.lwjgl:lwjgl:2.9.4+legacyfabric.18")];
        let args = jvm_args(&dirs, Loader::Vanilla, "1.0", &old, &ours).unwrap();
        assert_eq!(args.len(), 1);
        // Not swapped: nothing added.
        assert!(
            jvm_args(&dirs, Loader::Forge, "1.13.2", &new, &new)
                .unwrap()
                .is_empty()
        );
        let _ = std::fs::remove_dir_all(&dirs.root);
    }
}
