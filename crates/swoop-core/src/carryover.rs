//! "Copy setup to another version": take an instance someone has tuned (mods, key bindings,
//! video settings, resource packs, shaders, Swoop's HUD and menus, server list) and build
//! the same setup on another Minecraft version.
//!
//! Two steps. [`plan`] looks at the source and the target and lists every item with what
//! will happen to it: carried as-is, converted, replaced by a mod that does the same job
//! (`data/roles.json`, checked on Modrinth for the exact version and loader), or not
//! available, with the reason. The player can untick items. [`apply`] then creates the new
//! instance and does what's ticked. Optionally the two instances stay linked: key bindings,
//! chosen settings and Swoop's config follow from one to the other when a game exits.

use crate::content::{self, Catalog, Kind, Manifest, Target};
use crate::instance::{self, Instance};
use crate::loader::compare_versions;
use crate::options::{self, Options};
use crate::{Dirs, Event, Loader, Net, Reporter, roles};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};

// ---------- the plan ----------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Group {
    Settings,
    Modpack,
    Mods,
    ResourcePacks,
    Shaders,
    Worlds,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    /// ✔ Copied as it is.
    Carried,
    /// ↻ Rewritten for the other version (settings, key bindings).
    Converted,
    /// ⇄ A mod that does the same job on the other version or loader.
    Replaced,
    /// ✖ Not available there; `detail` says why.
    Unavailable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", tag = "type")]
pub enum Action {
    /// Convert `options.txt`.
    Options,
    /// Copy a file or folder (relative to the instance folder).
    Copy { path: String },
    /// Copy Swoop's config files (version-agnostic).
    SwoopConfig,
    /// Install a Modrinth version (and its dependencies).
    Install {
        project_id: String,
        version_id: String,
        kind: Kind,
    },
    /// Install a modpack version instead of carrying its mods one by one.
    Modpack { version_id: String },
    /// Nothing to do (built into Swoop, or unavailable).
    None,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Item {
    pub id: String,
    pub group: Group,
    pub title: String,
    pub status: Status,
    /// One line: the version, the replacement, or why it isn't available.
    pub detail: String,
    pub selected: bool,
    /// False for unavailable items (except resource packs, which Minecraft can still try).
    pub selectable: bool,
    /// Comes with the modpack when the modpack item is ticked.
    #[serde(default)]
    pub via_pack: bool,
    pub action: Action,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Plan {
    pub source: String,
    pub from_game: String,
    pub from_loader: String,
    pub game: String,
    pub loader: String,
    /// Why this loader ("Fabric starts at 1.14; Legacy Fabric covers 1.12.2").
    pub loader_reason: String,
    pub items: Vec<Item>,
}

impl Plan {
    pub fn counts(&self) -> HashMap<&'static str, usize> {
        let mut c = HashMap::new();
        for i in &self.items {
            let k = match i.status {
                Status::Carried => "carried",
                Status::Converted => "converted",
                Status::Replaced => "replaced",
                Status::Unavailable => "unavailable",
            };
            *c.entry(k).or_insert(0) += 1;
        }
        c
    }

    fn modpack_selected(&self) -> bool {
        self.items
            .iter()
            .any(|i| i.group == Group::Modpack && i.selected)
    }

    /// Items that will actually run: ticked, and not covered by a ticked modpack.
    pub fn active(&self) -> impl Iterator<Item = &Item> {
        let pack = self.modpack_selected();
        self.items
            .iter()
            .filter(move |i| i.selected && !(pack && i.via_pack))
    }
}

// ---------- choosing the loader ----------

/// The loader for the target: the source's family when it exists there, otherwise the
/// closest one Swoop can install, with the reason in plain words.
pub fn choose_loader(source: Loader, game: &str, available: &[Loader]) -> (Loader, String) {
    let has = |l: Loader| available.contains(&l);
    let old = compare_versions(game, "1.14") == Ordering::Less;
    let prefs: &[Loader] = match source {
        Loader::Vanilla => &[Loader::Vanilla],
        Loader::Fabric | Loader::LegacyFabric => &[
            Loader::Fabric,
            Loader::LegacyFabric,
            Loader::Quilt,
            Loader::NeoForge,
            Loader::Forge,
        ],
        Loader::Quilt => &[
            Loader::Quilt,
            Loader::Fabric,
            Loader::LegacyFabric,
            Loader::NeoForge,
            Loader::Forge,
        ],
        Loader::NeoForge => &[
            Loader::NeoForge,
            Loader::Forge,
            Loader::Fabric,
            Loader::LegacyFabric,
        ],
        Loader::Forge => &[
            Loader::Forge,
            Loader::NeoForge,
            Loader::Fabric,
            Loader::LegacyFabric,
        ],
    };
    let pick = prefs
        .iter()
        .copied()
        .find(|l| has(*l))
        .unwrap_or(Loader::Vanilla);
    let name = |l: Loader| match l {
        Loader::Vanilla => "Vanilla",
        Loader::Fabric => "Fabric",
        Loader::LegacyFabric => "Legacy Fabric",
        Loader::Quilt => "Quilt",
        Loader::Forge => "Forge",
        Loader::NeoForge => "NeoForge",
    };
    let reason = if pick == source {
        format!("Same loader as now: {}.", name(pick))
    } else if source.is_fabric_like() && pick == Loader::LegacyFabric && old {
        format!("Fabric starts at 1.14; Legacy Fabric covers {game}.")
    } else if source == Loader::LegacyFabric && pick == Loader::Fabric {
        format!("Legacy Fabric stops at 1.13.2; Fabric covers {game}.")
    } else if pick == Loader::Vanilla {
        format!("No mod loader Swoop installs has a build for {game}.")
    } else {
        format!(
            "{} has no build for {game}, so this uses {}.",
            name(source),
            name(pick)
        )
    };
    (pick, reason)
}

// ---------- resource pack formats ----------

/// Resource pack format of a game version, from its `version.json` when the jar is there,
/// otherwise from what's known for the version family.
pub fn pack_format(game: &str, jar: Option<&Path>) -> Option<u32> {
    if let Some(jar) = jar
        && let Some(f) = jar_pack_format(jar)
    {
        return Some(f);
    }
    // (first version, format), ascending. Formats read from each version's jar.
    const KNOWN: &[(&str, u32)] = &[
        ("1.6.1", 1),
        ("1.9", 2),
        ("1.11", 3),
        ("1.13", 4),
        ("1.15", 5),
        ("1.16.2", 6),
        ("1.17", 7),
        ("1.18", 8),
        ("1.19", 9),
        ("1.19.3", 12),
        ("1.19.4", 13),
        ("1.20", 15),
        ("1.20.2", 18),
        ("1.20.3", 22),
        ("1.20.5", 32),
        ("1.21", 34),
        ("1.21.2", 42),
        ("1.21.4", 46),
        ("26.3", 97),
        ("26.4", 104),
    ];
    KNOWN
        .iter()
        .rev()
        .find(|(v, _)| compare_versions(game, v) != Ordering::Less)
        .map(|(_, f)| *f)
}

fn jar_pack_format(jar: &Path) -> Option<u32> {
    let json = read_zip_entry(jar, "version.json")?;
    let v: serde_json::Value = serde_json::from_slice(&json).ok()?;
    let pv = v.get("pack_version")?;
    pv.as_u64()
        .or_else(|| pv.get("resource").and_then(|r| r.as_u64()))
        .or_else(|| pv.get("resource_major").and_then(|r| r.as_u64()))
        .map(|f| f as u32)
}

/// The data version the game writes in `options.txt` (`version:`), from its jar (1.14+) or
/// the known values for 1.12.x.
pub fn data_version(game: &str, jar: Option<&Path>) -> Option<u32> {
    if let Some(jar) = jar
        && let Some(json) = read_zip_entry(jar, "version.json")
        && let Ok(v) = serde_json::from_slice::<serde_json::Value>(&json)
        && let Some(w) = v.get("world_version").and_then(|w| w.as_u64())
    {
        return Some(w as u32);
    }
    match game {
        "1.12.2" => Some(1343),
        "1.12.1" => Some(1241),
        "1.12" => Some(1139),
        _ => None,
    }
}

fn read_zip_entry(zip: &Path, name: &str) -> Option<Vec<u8>> {
    let file = std::fs::File::open(zip).ok()?;
    let mut archive = zip::ZipArchive::new(file).ok()?;
    let mut entry = archive.by_name(name).ok()?;
    let mut buf = Vec::new();
    entry.read_to_end(&mut buf).ok()?;
    Some(buf)
}

/// The formats a pack says it supports: `pack_format`, widened by `supported_formats`
/// (1.20.2+) or `min_format`/`max_format` (1.21.9+).
pub fn pack_range(mcmeta: &[u8]) -> Option<(u32, u32)> {
    let v: serde_json::Value = serde_json::from_slice(strip_bom(mcmeta)).ok()?;
    let pack = v.get("pack")?;
    let major = |x: &serde_json::Value| -> Option<u32> {
        x.as_u64()
            .or_else(|| {
                x.as_array()
                    .and_then(|a| a.first())
                    .and_then(|f| f.as_u64())
            })
            .map(|n| n as u32)
    };
    let mut lo = pack.get("pack_format").and_then(major);
    let mut hi = lo;
    let mut widen = |a: Option<u32>, b: Option<u32>| {
        if let Some(a) = a {
            lo = Some(lo.map_or(a, |l| l.min(a)));
        }
        if let Some(b) = b {
            hi = Some(hi.map_or(b, |h| h.max(b)));
        }
    };
    match pack.get("supported_formats") {
        Some(s) if s.is_number() => {
            let n = major(s);
            widen(n, n);
        }
        Some(s) if s.is_array() => {
            let a = s.as_array().unwrap();
            widen(a.first().and_then(major), a.get(1).and_then(major));
        }
        Some(s) if s.is_object() => widen(
            s.get("min_inclusive").and_then(major),
            s.get("max_inclusive").and_then(major),
        ),
        _ => {}
    }
    widen(
        pack.get("min_format").and_then(major),
        pack.get("max_format").and_then(major),
    );
    Some((lo?, hi?))
}

fn strip_bom(b: &[u8]) -> &[u8] {
    b.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(b)
}

/// Which game versions use pack formats `lo`–`hi`, for "made for 1.20.2–1.21.4".
fn versions_for(lo: u32, hi: u32) -> String {
    const NAMES: &[(u32, &str)] = &[
        (1, "1.6–1.8"),
        (2, "1.9–1.10"),
        (3, "1.11–1.12"),
        (4, "1.13–1.14"),
        (5, "1.15–1.16.1"),
        (6, "1.16.2–1.16.5"),
        (7, "1.17"),
        (8, "1.18"),
        (9, "1.19"),
        (12, "1.19.3"),
        (13, "1.19.4"),
        (15, "1.20.1"),
        (18, "1.20.2"),
        (22, "1.20.4"),
        (32, "1.20.6"),
        (34, "1.21.1"),
        (42, "1.21.3"),
        (46, "1.21.4"),
        (97, "26.3"),
        (104, "26.4"),
    ];
    let exact = |f: u32| {
        NAMES
            .iter()
            .find(|(n, _)| *n == f)
            .map(|(_, s)| s.to_string())
    };
    let last = NAMES.last().map_or(0, |(n, _)| *n);
    // Formats between the versions Swoop knows get "after X" / "before Y" rather than a guess.
    let low = exact(lo).unwrap_or_else(|| match NAMES.iter().rev().find(|(n, _)| *n < lo) {
        Some((_, s)) => format!("versions after {s}"),
        None => format!("format {lo}"),
    });
    let high = if hi > last {
        "the latest".to_string()
    } else {
        exact(hi).unwrap_or_else(|| match NAMES.iter().find(|(n, _)| *n > hi) {
            Some((_, s)) => format!("before {s}"),
            None => format!("format {hi}"),
        })
    };
    if low == high {
        low
    } else {
        format!("{low} to {high}")
    }
}

/// A resource pack's `pack.mcmeta`, from a zip or a folder.
fn read_mcmeta(path: &Path) -> Option<Vec<u8>> {
    if path.is_dir() {
        std::fs::read(path.join("pack.mcmeta")).ok()
    } else {
        read_zip_entry(path, "pack.mcmeta")
    }
}

// ---------- looking at the source ----------

/// A mod in the source instance.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SourceMod {
    pub file: String,
    pub title: String,
    pub project_id: Option<String>,
    /// Added as another mod's dependency (re-resolved on the target, not carried itself).
    pub dependency: bool,
    /// Part of the source's modpack.
    pub from_pack: bool,
}

/// What's in the source: mods (identified by the manifest, then by hash), resource packs
/// in the order the player enabled them, shader packs, worlds, and the modpack's name.
#[derive(Debug, Clone, Default)]
pub struct Inventory {
    pub mods: Vec<SourceMod>,
    /// (file name, enabled in options)
    pub resource_packs: Vec<(String, bool)>,
    /// Resource packs the source's modpack installed.
    pub pack_resource_packs: HashSet<String>,
    pub shaders: Vec<String>,
    pub worlds: Vec<String>,
    pub has_options: bool,
    pub has_swoop_config: bool,
    pub has_servers: bool,
    pub has_config_folder: bool,
    pub pack: Option<String>,
}

/// Swoop's built-in packs, which each version picks for itself.
fn is_swoop_pack(name: &str) -> bool {
    name == "Swoop.zip" || name.starts_with("Swoop-") && name.ends_with(".zip")
}

const LIBRARIES: &[&str] = &[
    "P7dR8mSH", // Fabric API
    "Ha28R6CL", // Fabric Language Kotlin
    "9s6osm5g", // Cloth Config
    "1eAoo2KR", // YetAnotherConfigLib
    "eXts2L7r", // Placeholder API
    "ohNO6lps", // Forge Config API Port
    "lhGA9TYQ", // Architectury
    "9CJED7xi", // Legacy Fabric API
];

pub async fn inventory(net: &Net, inst: &Instance, dir: &Path) -> Result<Inventory> {
    let target = Target::of(inst);
    let pack_files = pack_state_files(dir);
    let mut inv = Inventory {
        pack: inst.pack.clone(),
        has_options: dir.join("options.txt").is_file(),
        has_swoop_config: dir.join("config/swoop.json").is_file(),
        has_servers: dir.join("servers.dat").is_file(),
        has_config_folder: dir.join("config").is_dir(),
        ..Inventory::default()
    };
    let mut unknown: Vec<(usize, String)> = Vec::new();
    for item in content::list(dir, &target) {
        if item.builtin || !item.enabled {
            continue;
        }
        match item.kind {
            Kind::Mod => {
                let from_pack = pack_files.contains(&format!("mods/{}", item.file));
                if item.project_id.is_none()
                    && let Ok(bytes) = std::fs::read(dir.join("mods").join(&item.file))
                {
                    unknown.push((inv.mods.len(), crate::net::sha1_hex(&bytes)));
                }
                inv.mods.push(SourceMod {
                    dependency: item.dependency,
                    title: item.title,
                    project_id: item.project_id,
                    file: item.file,
                    from_pack,
                });
            }
            Kind::Shader => inv.shaders.push(item.file),
            Kind::ResourcePack => {
                if !is_swoop_pack(&item.file) {
                    if pack_files.contains(&format!("resourcepacks/{}", item.file)) {
                        inv.pack_resource_packs.insert(item.file.clone());
                    }
                    inv.resource_packs.push((item.file, false));
                }
            }
            Kind::Modpack => {}
        }
    }
    if !unknown.is_empty() {
        let m = content::Modrinth::new(net);
        let hashes: Vec<String> = unknown.iter().map(|(_, h)| h.clone()).collect();
        if let Ok(found) = m.by_hashes(&hashes).await {
            let ids: Vec<String> = found.values().map(|v| v.project_id.clone()).collect();
            let titles: HashMap<String, String> = m
                .projects(&ids)
                .await
                .map(|ps| ps.into_iter().map(|p| (p.id, p.title)).collect())
                .unwrap_or_default();
            for (i, h) in unknown {
                if let Some(v) = found.get(&h) {
                    inv.mods[i].project_id = Some(v.project_id.clone());
                    if let Some(t) = titles.get(&v.project_id) {
                        inv.mods[i].title = t.clone();
                    }
                }
            }
        }
    }
    // Library mods come back as dependencies of what needs them.
    for m in &mut inv.mods {
        if m.project_id
            .as_deref()
            .is_some_and(|p| LIBRARIES.contains(&p))
        {
            m.dependency = true;
        }
    }
    // Resource packs: enabled ones in the player's order, then the rest.
    if let Ok(text) = std::fs::read_to_string(dir.join("options.txt")) {
        let enabled = options::packs_in(&Options::parse(&text));
        let mut ordered: Vec<(String, bool)> = enabled
            .iter()
            .filter(|p| inv.resource_packs.iter().any(|(f, _)| f == *p))
            .map(|p| (p.clone(), true))
            .collect();
        for (f, _) in &inv.resource_packs {
            if !enabled.contains(f) {
                ordered.push((f.clone(), false));
            }
        }
        inv.resource_packs = ordered;
    }
    if let Ok(entries) = std::fs::read_dir(dir.join("saves")) {
        let mut worlds: Vec<String> = entries
            .flatten()
            .filter(|e| e.path().join("level.dat").is_file())
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        worlds.sort();
        inv.worlds = worlds;
    }
    Ok(inv)
}

/// Files the installed modpack put in the instance (`mrpack`'s state file).
fn pack_state_files(dir: &Path) -> HashSet<String> {
    #[derive(Deserialize)]
    struct State {
        #[serde(default)]
        files: Vec<String>,
    }
    std::fs::read(dir.join(".swoop-pack.json"))
        .ok()
        .and_then(|b| serde_json::from_slice::<State>(&b).ok())
        .map(|s| s.files.into_iter().collect())
        .unwrap_or_default()
}

/// The same modpack's build for the target, if the source came from a Modrinth modpack.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackOffer {
    pub title: String,
    pub version_id: String,
    pub version_number: String,
}

/// Find the source's modpack on Modrinth (by its name) and its newest build for the target.
pub async fn find_pack(net: &Net, label: &str, target: &Target) -> Result<Option<PackOffer>> {
    #[derive(Deserialize)]
    struct Hit {
        project_id: String,
        title: String,
    }
    #[derive(Deserialize)]
    struct Search {
        hits: Vec<Hit>,
    }
    #[derive(Deserialize)]
    struct V {
        id: String,
        version_number: String,
        #[serde(default)]
        game_versions: Vec<String>,
        #[serde(default)]
        loaders: Vec<String>,
        #[serde(default)]
        version_type: String,
    }
    // "Fabulously Optimized 16.0.0 for 26.4" -> the words before the first version number.
    let name: String = label
        .split_whitespace()
        .take_while(|w| !w.chars().next().is_some_and(|c| c.is_ascii_digit()))
        .collect::<Vec<_>>()
        .join(" ");
    if name.is_empty() {
        return Ok(None);
    }
    let url = format!(
        "https://api.modrinth.com/v2/search?limit=5&facets={}&query={}",
        enc(r#"[["project_type:modpack"]]"#),
        enc(&name)
    );
    let search: Search = net.json(&url).await?;
    let Some(hit) = search
        .hits
        .into_iter()
        .find(|h| h.title.eq_ignore_ascii_case(&name))
    else {
        return Ok(None);
    };
    let versions: Vec<V> = net
        .json(&format!(
            "https://api.modrinth.com/v2/project/{}/version",
            hit.project_id
        ))
        .await?;
    let loader = target.loader.as_str();
    let mut fits: Vec<V> = versions
        .into_iter()
        .filter(|v| v.game_versions.iter().any(|g| g == &target.game))
        .filter(|v| v.loaders.iter().any(|l| l == loader))
        .collect();
    fits.sort_by_key(|v| match v.version_type.as_str() {
        "release" => 0,
        "beta" => 1,
        _ => 2,
    });
    Ok(fits.into_iter().next().map(|v| PackOffer {
        title: hit.title,
        version_id: v.id,
        version_number: v.version_number,
    }))
}

fn enc(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

// ---------- building the plan ----------

/// Everything the planner needs about the target that isn't a Modrinth lookup.
#[derive(Debug, Clone)]
pub struct TargetInfo {
    pub game: String,
    pub loader: Loader,
    pub loader_reason: String,
    /// Resource pack format, when known.
    pub pack_format: Option<u32>,
}

pub async fn build_plan<C: Catalog>(
    catalog: &C,
    source: &Instance,
    dir: &Path,
    inv: &Inventory,
    target: &TargetInfo,
    pack: Option<PackOffer>,
) -> Result<Plan> {
    let r = roles::get();
    let tgt = Target {
        game: target.game.clone(),
        loader: target.loader.slug().into(),
    };
    let from_old = options::is_lwjgl2(&source.game_version);
    let to_old = options::is_lwjgl2(&target.game);
    let same_game = source.game_version == target.game;
    let mut items = Vec::new();
    let item = |id: String, group, title: String, status, detail: String, action| Item {
        id,
        group,
        title,
        status,
        selectable: status != Status::Unavailable,
        selected: status != Status::Unavailable,
        detail,
        via_pack: false,
        action,
    };

    // Settings.
    if inv.has_options {
        let (status, detail) = if same_game {
            (
                Status::Carried,
                "Key bindings, video, sound and controls.".to_string(),
            )
        } else if from_old != to_old {
            (
                Status::Converted,
                "Key bindings, video, sound and controls, converted for this version's key names."
                    .to_string(),
            )
        } else {
            (
                Status::Converted,
                "Key bindings, video, sound and controls. Settings this version doesn't have are left out."
                    .to_string(),
            )
        };
        items.push(item(
            "options".into(),
            Group::Settings,
            "Game settings".into(),
            status,
            detail,
            Action::Options,
        ));
    }
    if inv.has_swoop_config {
        items.push(item(
            "swoop".into(),
            Group::Settings,
            "Swoop settings".into(),
            Status::Carried,
            "HUD layout and styles, modules, menus, theme and waypoints. Modules this version doesn't have wait until it does.".into(),
            Action::SwoopConfig,
        ));
    }
    if inv.has_servers {
        items.push(item(
            "servers".into(),
            Group::Settings,
            "Server list".into(),
            Status::Carried,
            "Your saved multiplayer servers.".into(),
            Action::Copy {
                path: "servers.dat".into(),
            },
        ));
    }
    if inv.has_config_folder {
        let mut it = item(
            "config".into(),
            Group::Settings,
            "Mod settings (config folder)".into(),
            Status::Carried,
            "Each mod's own settings files. Some may not suit another version, so this is off by default.".into(),
            Action::Copy { path: "config".into() },
        );
        it.selected = same_game && source.loader() == target.loader;
        items.push(it);
    }

    // The modpack, if the source has one with a build here.
    if let Some(label) = &inv.pack {
        match &pack {
            Some(p) => items.push(item(
                "modpack".into(),
                Group::Modpack,
                p.title.clone(),
                Status::Replaced,
                format!(
                    "Install {} {} for {}. Its mods replace the ones that came with your copy; your own extra mods are still carried.",
                    p.title, p.version_number, target.game
                ),
                Action::Modpack { version_id: p.version_id.clone() },
            )),
            None => items.push(item(
                "modpack".into(),
                Group::Modpack,
                label.clone(),
                Status::Unavailable,
                format!("No version for {} {}, so its mods are carried one by one below.", loader_name(target.loader), target.game),
                Action::None,
            )),
        }
    }

    // Mods.
    let builtin_here = target.loader == Loader::LegacyFabric;
    let mut taken: HashSet<String> = HashSet::new();
    for m in &inv.mods {
        if m.dependency {
            continue;
        }
        let via_pack = m.from_pack && pack.is_some();
        let id = format!("mod:{}", m.file);
        let push = |items: &mut Vec<Item>, mut it: Item| {
            it.via_pack = via_pack;
            items.push(it);
        };
        if target.loader == Loader::Vanilla {
            push(
                &mut items,
                item(
                    id,
                    Group::Mods,
                    m.title.clone(),
                    Status::Unavailable,
                    "Vanilla doesn't run mods.".into(),
                    Action::None,
                ),
            );
            continue;
        }
        let Some(project) = m.project_id.clone() else {
            let (status, detail, action) = if same_game && source.loader() == target.loader {
                (
                    Status::Carried,
                    "Copied as it is (not on Modrinth).".to_string(),
                    Action::Copy {
                        path: format!("mods/{}", m.file),
                    },
                )
            } else {
                (
                    Status::Unavailable,
                    format!(
                        "Not on Modrinth, so Swoop can't find a version for {}.",
                        target.game
                    ),
                    Action::None,
                )
            };
            push(
                &mut items,
                item(id, Group::Mods, m.title.clone(), status, detail, action),
            );
            continue;
        };
        let slug = r.slug_of(&project).map(str::to_string);
        let role = r.role_of(&project);

        // The same mod, built for the target.
        if let Some(v) = catalog.latest(&project, Kind::Mod, &tgt).await? {
            if let Some(s) = &slug {
                taken.insert(s.clone());
            }
            push(
                &mut items,
                item(
                    id,
                    Group::Mods,
                    m.title.clone(),
                    Status::Carried,
                    format!("Version {} for {}.", v.version_number, target.game),
                    Action::Install {
                        project_id: project.clone(),
                        version_id: v.id,
                        kind: Kind::Mod,
                    },
                ),
            );
            continue;
        }
        // Built into Swoop on this version.
        if let Some((_, role)) = role
            && builtin_here
            && role.swoop_builtin.iter().any(|g| g == &target.game)
        {
            push(
                &mut items,
                item(
                    id,
                    Group::Mods,
                    m.title.clone(),
                    Status::Replaced,
                    format!("{} is built into Swoop on {}.", role.title, target.game),
                    Action::None,
                ),
            );
            continue;
        }
        if let Some((_, role)) = role
            && role
                .builtin_loaders
                .iter()
                .any(|l| l == target.loader.slug())
        {
            push(
                &mut items,
                item(
                    id,
                    Group::Mods,
                    m.title.clone(),
                    Status::Replaced,
                    format!("{} already has this.", loader_name(target.loader)),
                    Action::None,
                ),
            );
            continue;
        }
        // Another mod that does the same job.
        let mut replaced = false;
        if let Some((_, role)) = role {
            for cand in &role.candidates {
                if slug.as_deref() == Some(cand.as_str())
                    || r.conflicts_with(cand).iter().any(|c| taken.contains(*c))
                {
                    continue;
                }
                let Some(p) = r.project(cand) else { continue };
                if let Some(v) = catalog.latest(&p.id, Kind::Mod, &tgt).await? {
                    taken.insert(cand.clone());
                    push(
                        &mut items,
                        item(
                            id.clone(),
                            Group::Mods,
                            m.title.clone(),
                            Status::Replaced,
                            format!(
                                "{} → {} {} (does the same job on {} {}).",
                                m.title,
                                p.title,
                                v.version_number,
                                loader_name(target.loader),
                                target.game
                            ),
                            Action::Install {
                                project_id: p.id.clone(),
                                version_id: v.id,
                                kind: Kind::Mod,
                            },
                        ),
                    );
                    replaced = true;
                    break;
                }
            }
        }
        if !replaced {
            push(
                &mut items,
                item(
                    id,
                    Group::Mods,
                    m.title.clone(),
                    Status::Unavailable,
                    format!(
                        "No build for {} {}.",
                        loader_name(target.loader),
                        target.game
                    ),
                    Action::None,
                ),
            );
        }
    }

    // Resource packs.
    for (file, enabled) in &inv.resource_packs {
        let id = format!("rp:{file}");
        let path = dir.join("resourcepacks").join(file);
        let range = read_mcmeta(&path).as_deref().and_then(pack_range);
        let mut it = match (range, target.pack_format) {
            (Some((lo, hi)), Some(f)) if f < lo || f > hi => {
                let mut it = item(
                    id,
                    Group::ResourcePacks,
                    display(file),
                    Status::Unavailable,
                    format!(
                        "Made for {}. Tick it to try anyway: Minecraft will warn.",
                        versions_for(lo, hi)
                    ),
                    Action::Copy {
                        path: format!("resourcepacks/{file}"),
                    },
                );
                it.selectable = true;
                it
            }
            (Some(_), _) | (None, _) => item(
                id,
                Group::ResourcePacks,
                display(file),
                Status::Carried,
                if *enabled {
                    "Turned on, in the same order.".into()
                } else {
                    "Copied, turned off like now.".into()
                },
                Action::Copy {
                    path: format!("resourcepacks/{file}"),
                },
            ),
        };
        if range.is_none() {
            it.detail =
                "Copied. It has no pack.mcmeta, so Swoop can't check which versions it's for."
                    .into();
        }
        it.via_pack = pack.is_some() && inv.pack_resource_packs.contains(file);
        items.push(it);
    }

    // Shader packs.
    for file in &inv.shaders {
        let id = format!("shader:{file}");
        match content::loaders_for(Kind::Shader, &tgt) {
            Ok(_) => items.push(item(
                id,
                Group::Shaders,
                display(file),
                Status::Carried,
                "Copied. Needs a shaders mod (Iris or Oculus), carried with your mods.".into(),
                Action::Copy {
                    path: format!("shaderpacks/{file}"),
                },
            )),
            Err(why) => items.push(item(
                id,
                Group::Shaders,
                display(file),
                Status::Unavailable,
                format!("{why}."),
                Action::None,
            )),
        }
    }

    // Worlds: only forwards (opening a world in an older version can break it).
    let newer_or_same = compare_versions(&target.game, &source.game_version) != Ordering::Less;
    for w in &inv.worlds {
        let id = format!("world:{w}");
        if newer_or_same {
            let mut it = item(
                id,
                Group::Worlds,
                w.clone(),
                Status::Carried,
                format!(
                    "A copy. {} upgrades it when opened; your original stays as it is.",
                    target.game
                ),
                Action::Copy {
                    path: format!("saves/{w}"),
                },
            );
            it.selected = false;
            items.push(it);
        } else {
            items.push(item(
                id,
                Group::Worlds,
                w.clone(),
                Status::Unavailable,
                format!(
                    "Made in {}. Opening it in an older version can break it.",
                    source.game_version
                ),
                Action::None,
            ));
        }
    }

    Ok(Plan {
        source: source.name.clone(),
        from_game: source.game_version.clone(),
        from_loader: source.loader.clone(),
        game: target.game.clone(),
        loader: target.loader.slug().into(),
        loader_reason: target.loader_reason.clone(),
        items,
    })
}

fn display(file: &str) -> String {
    file.strip_suffix(".zip").unwrap_or(file).to_string()
}

fn loader_name(l: Loader) -> &'static str {
    match l {
        Loader::Vanilla => "Vanilla",
        Loader::Fabric => "Fabric",
        Loader::LegacyFabric => "Legacy Fabric",
        Loader::Quilt => "Quilt",
        Loader::Forge => "Forge",
        Loader::NeoForge => "NeoForge",
    }
}

/// Plan copying `source` to `game` (and `loader`, or the best one for it) against Modrinth.
pub async fn plan(
    net: &Net,
    dirs: &Dirs,
    source: &str,
    game: &str,
    loader: Option<Loader>,
) -> Result<Plan> {
    let src = instance::get(dirs, source)?;
    let dir = src.dir(dirs);
    let available = crate::loader::available(net, game).await?;
    let (loader, reason) = match loader {
        Some(l) if available.contains(&l) => (l, "Chosen by you.".to_string()),
        Some(l) => bail!("{} has no build for Minecraft {game}", l.slug()),
        None => choose_loader(src.loader(), game, &available),
    };
    let jar = dirs.versions().join(game).join(format!("{game}.jar"));
    let info = TargetInfo {
        game: game.into(),
        loader,
        loader_reason: reason,
        pack_format: pack_format(game, jar.is_file().then_some(jar.as_path())),
    };
    let inv = inventory(net, &src, &dir).await?;
    let tgt = Target {
        game: game.into(),
        loader: loader.slug().into(),
    };
    let pack = match &inv.pack {
        Some(label) => find_pack(net, label, &tgt).await.unwrap_or(None),
        None => None,
    };
    let modrinth = content::Modrinth::new(net);
    build_plan(&modrinth, &src, &dir, &inv, &info, pack).await
}

// ---------- applying it ----------

#[derive(Debug, Clone, Default, Serialize)]
pub struct Outcome {
    pub instance: String,
    /// Things that didn't work, in plain words; the rest went ahead.
    pub problems: Vec<String>,
    /// Settings the target version doesn't have.
    pub dropped_settings: Vec<String>,
}

/// Create `name` from the plan: the instance, its game files, the modpack or mods, the files,
/// and converted settings. Failures of single items are collected, not fatal.
pub async fn apply(
    net: &Net,
    dirs: &Dirs,
    plan: &Plan,
    name: &str,
    link: bool,
    report: &Reporter,
) -> Result<Outcome> {
    let src = instance::get(dirs, &plan.source)?;
    let src_dir = src.dir(dirs);
    let loader = Loader::parse(&plan.loader).context("unknown loader in the plan")?;
    let mut inst = Instance::new(name, &plan.game, loader);
    inst.memory_mb = src.memory_mb;
    inst.icon = src.icon.clone();
    inst.jvm_args = src.jvm_args.clone();
    inst.features = src.features.clone();
    instance::create(dirs, &inst)?;
    let dir = inst.dir(dirs);
    let mut out = Outcome {
        instance: inst.name.clone(),
        ..Outcome::default()
    };

    let created = create_files(net, dirs, plan, &src_dir, &mut inst, &dir, report, &mut out).await;
    if let Err(e) = created {
        // Leave nothing half-made behind.
        let _ = instance::delete(dirs, &inst.name);
        return Err(e);
    }
    if link {
        link_instances(dirs, &plan.source, &inst.name, &Sync::default())?;
    }
    report(Event::Stage("Ready".into()));
    Ok(out)
}

#[allow(clippy::too_many_arguments)]
async fn create_files(
    net: &Net,
    dirs: &Dirs,
    plan: &Plan,
    src_dir: &Path,
    inst: &mut Instance,
    dir: &Path,
    report: &Reporter,
    out: &mut Outcome,
) -> Result<()> {
    // A modpack decides the loader version; read it first.
    let pack = match plan.active().find(|i| i.group == Group::Modpack) {
        Some(Item {
            action: Action::Modpack { version_id },
            ..
        }) => {
            report(Event::Stage("Downloading the modpack".into()));
            let r = crate::mrpack::modrinth_ref(net, version_id).await?;
            let p = crate::mrpack::fetch(net, dirs, &r).await?;
            if let Some((l, v)) = p.loader.clone()
                && l == inst.loader()
            {
                inst.loader_version = Some(v);
                instance::save(dirs, inst)?;
            }
            inst.pack = Some(format!("{} {}", p.name, p.version_id));
            instance::save(dirs, inst)?;
            Some(p)
        }
        _ => None,
    };

    crate::install_version(
        net,
        dirs,
        &inst.game_version,
        inst.loader(),
        inst.loader_version.as_deref(),
        report,
    )
    .await?;
    if let Some(p) = &pack {
        crate::mrpack::install(net, p, dir, report).await?;
        // Record what the pack put in, so mods added next don't pull in a second copy of a
        // library the pack already has (Fabric API, say).
        let _ = content::identify(net, dir).await;
    }

    // Mods (with their dependencies), one at a time so one failure doesn't stop the rest.
    let target = Target::of(inst);
    let modrinth = content::Modrinth::new(net);
    for it in plan.active() {
        let Action::Install {
            version_id, kind, ..
        } = &it.action
        else {
            continue;
        };
        report(Event::Stage(format!("Adding {}", it.title)));
        let result = async {
            let v = modrinth.version(version_id).await?;
            let p = content::plan(
                &modrinth,
                &target,
                &Manifest::load(dir),
                *kind,
                v,
                &it.title,
                None,
            )
            .await?;
            if p.already_installed {
                return Ok(());
            }
            if !p.ok() {
                bail!(
                    "{}",
                    p.conflicts
                        .iter()
                        .chain(&p.missing)
                        .cloned()
                        .collect::<Vec<_>>()
                        .join(", ")
                );
            }
            let added: Vec<String> = p.items.iter().map(|i| i.project_id.clone()).collect();
            content::apply(net, dir, &p, report).await?;
            mark_source(dir, &added)
        }
        .await;
        if let Err(e) = result {
            out.problems.push(format!("{}: {e}", it.title));
        }
    }

    // Libraries some mods need but don't list on Modrinth (read from their own metadata).
    out.problems
        .extend(crate::libraries::add_missing(net, dir, &target, report).await);

    // Files.
    let mut packs: Vec<String> = Vec::new();
    let enabled: Vec<String> = std::fs::read_to_string(src_dir.join("options.txt"))
        .map(|t| options::packs_in(&Options::parse(&t)))
        .unwrap_or_default();
    for it in plan.active() {
        match &it.action {
            Action::Copy { path } => {
                let rel = safe_rel(path)?;
                if let Err(e) = copy_path(&src_dir.join(&rel), &dir.join(&rel)) {
                    out.problems.push(format!("{}: {e}", it.title));
                    continue;
                }
                if let Some(f) = path.strip_prefix("resourcepacks/")
                    && enabled.iter().any(|e| e == f)
                {
                    packs.push(f.to_string());
                }
            }
            Action::SwoopConfig => {
                if let Err(e) = copy_swoop_config(src_dir, dir) {
                    out.problems.push(format!("Swoop settings: {e}"));
                }
            }
            _ => {}
        }
    }
    // Packs the player had turned on that the new instance has (copied, or brought by the
    // modpack), in the player's order.
    for e in &enabled {
        if !packs.contains(e) && dir.join("resourcepacks").join(e).exists() && !is_swoop_pack(e) {
            packs.push(e.clone());
        }
    }
    packs.sort_by_key(|p| enabled.iter().position(|e| e == p));

    if plan.active().any(|i| i.action == Action::Options)
        && let Ok(text) = std::fs::read_to_string(src_dir.join("options.txt"))
    {
        let jar = dirs
            .versions()
            .join(&inst.game_version)
            .join(format!("{}.jar", inst.game_version));
        let dv = data_version(&inst.game_version, jar.is_file().then_some(jar.as_path()));
        let converted = options::convert(
            &Options::parse(&text),
            &plan.from_game,
            &inst.game_version,
            None,
            &packs,
            dv,
        );
        crate::net::write_atomic(
            &dir.join("options.txt"),
            converted.options.write().as_bytes(),
        )?;
        out.dropped_settings = converted.dropped;
    }
    Ok(())
}

fn mark_source(dir: &Path, projects: &[String]) -> Result<()> {
    let mut m = Manifest::load(dir);
    for e in &mut m.entries {
        if projects.contains(&e.project_id) && e.source.is_none() {
            e.source = Some("carryover".into());
        }
    }
    m.save(dir)
}

/// Only plain relative paths inside the instance.
fn safe_rel(path: &str) -> Result<PathBuf> {
    let p = Path::new(path);
    if p.is_absolute()
        || p.components()
            .any(|c| !matches!(c, std::path::Component::Normal(_)))
    {
        bail!("bad path in the plan: {path}");
    }
    Ok(p.to_path_buf())
}

fn copy_path(from: &Path, to: &Path) -> Result<()> {
    let meta =
        std::fs::symlink_metadata(from).with_context(|| format!("{} is gone", from.display()))?;
    if meta.file_type().is_symlink() {
        return Ok(());
    }
    if meta.is_dir() {
        std::fs::create_dir_all(to)?;
        for e in std::fs::read_dir(from)?.flatten() {
            copy_path(&e.path(), &to.join(e.file_name()))?;
        }
    } else {
        if let Some(parent) = to.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::copy(from, to)?;
    }
    Ok(())
}

/// Swoop's config files, minus the "we already turned the Swoop pack on" note, so the
/// target's Swoop mod turns on the right pack for its version.
fn copy_swoop_config(from: &Path, to: &Path) -> Result<()> {
    let cfg = from.join("config");
    for e in std::fs::read_dir(&cfg)?.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        if !(name.starts_with("swoop") && name.ends_with(".json")) {
            continue;
        }
        let mut bytes = std::fs::read(e.path())?;
        if name == "swoop.json"
            && let Ok(mut v) = serde_json::from_slice::<serde_json::Value>(&bytes)
            && let Some(obj) = v.as_object_mut()
        {
            obj.remove("resourcePack");
            bytes = serde_json::to_vec_pretty(&v)?;
        }
        crate::net::write_atomic(&to.join("config").join(&name), &bytes)?;
    }
    Ok(())
}

// ---------- keeping settings in sync ----------

/// What follows between linked instances.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Sync {
    #[serde(default = "yes")]
    pub keys: bool,
    #[serde(default = "yes")]
    pub video: bool,
    #[serde(default = "yes")]
    pub audio: bool,
    #[serde(default = "yes")]
    pub swoop: bool,
}

fn yes() -> bool {
    true
}

impl Default for Sync {
    fn default() -> Self {
        Self {
            keys: true,
            video: true,
            audio: true,
            swoop: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Link {
    pub instances: Vec<String>,
    #[serde(default)]
    pub sync: Sync,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Links {
    #[serde(default)]
    pub links: Vec<Link>,
}

const LINKS: &str = "linked-settings.json";

pub fn links(dirs: &Dirs) -> Links {
    std::fs::read(dirs.root.join(LINKS))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

fn save_links(dirs: &Dirs, l: &Links) -> Result<()> {
    crate::net::write_atomic(&dirs.root.join(LINKS), &serde_json::to_vec_pretty(l)?)
}

/// The group `name` is in, if any.
pub fn link_of(dirs: &Dirs, name: &str) -> Option<Link> {
    links(dirs)
        .links
        .into_iter()
        .find(|l| l.instances.iter().any(|i| i == name))
}

/// Put `a` and `b` in the same group (joining an existing group if either has one).
pub fn link_instances(dirs: &Dirs, a: &str, b: &str, sync: &Sync) -> Result<()> {
    let mut l = links(dirs);
    let existing = l
        .links
        .iter()
        .position(|g| g.instances.iter().any(|i| i == a || i == b));
    match existing {
        Some(i) => {
            for n in [a, b] {
                if !l.links[i].instances.iter().any(|x| x == n) {
                    l.links[i].instances.push(n.to_string());
                }
            }
            l.links[i].sync = sync.clone();
        }
        None => l.links.push(Link {
            instances: vec![a.into(), b.into()],
            sync: sync.clone(),
        }),
    }
    save_links(dirs, &l)
}

/// After a rename: the group (if any) follows the instance.
pub fn rename_in_links(dirs: &Dirs, from: &str, to: &str) -> Result<()> {
    let mut l = links(dirs);
    let mut changed = false;
    for name in l.links.iter_mut().flat_map(|g| g.instances.iter_mut()) {
        if name == from {
            *name = to.to_string();
            changed = true;
        }
    }
    if changed {
        save_links(dirs, &l)
    } else {
        Ok(())
    }
}

/// Take `name` out of its group (a group of one is removed).
pub fn unlink(dirs: &Dirs, name: &str) -> Result<()> {
    let mut l = links(dirs);
    for g in &mut l.links {
        g.instances.retain(|i| i != name);
    }
    l.links.retain(|g| g.instances.len() > 1);
    save_links(dirs, &l)
}

const VIDEO: &[&str] = &[
    "renderDistance",
    "simulationDistance",
    "fov",
    "gamma",
    "guiScale",
    "maxFps",
    "graphicsMode",
    "fancyGraphics",
    "ao",
    "particles",
    "entityShadows",
    "bobView",
    "enableVsync",
    "mipmapLevels",
    "renderClouds",
    "biomeBlendRadius",
    "entityDistanceScaling",
    "fovEffectScale",
    "screenEffectScale",
    "chatScale",
    "chatOpacity",
    "chatWidth",
    "mouseSensitivity",
    "invertYMouse",
    "rawMouseInput",
    "toggleSprint",
    "toggleCrouch",
    "autoJump",
];

/// After `name`'s game exits: copy what its group syncs into the other instances, converted
/// for each one's version. Instances that are missing are skipped.
pub fn propagate(dirs: &Dirs, name: &str) -> Result<usize> {
    let Some(link) = link_of(dirs, name) else {
        return Ok(0);
    };
    let src = instance::get(dirs, name)?;
    let src_dir = src.dir(dirs);
    let Ok(text) = std::fs::read_to_string(src_dir.join("options.txt")) else {
        return Ok(0);
    };
    let src_opts = Options::parse(&text);
    let mut n = 0;
    for other in link.instances.iter().filter(|i| *i != name) {
        let Ok(dst) = instance::get(dirs, other) else {
            continue;
        };
        let dst_dir = dst.dir(dirs);
        let mut dst_opts = std::fs::read_to_string(dst_dir.join("options.txt"))
            .map(|t| Options::parse(&t))
            .unwrap_or_default();
        let packs = options::packs_in(&dst_opts);
        let schema = (dst_opts.entries.len() > 50).then(|| dst_opts.clone());
        let converted = options::convert(
            &src_opts,
            &src.game_version,
            &dst.game_version,
            schema.as_ref(),
            &packs,
            None,
        );
        for (k, v) in &converted.options.entries {
            let wanted = (link.sync.keys && k.starts_with("key_"))
                || (link.sync.video && VIDEO.contains(&k.as_str()))
                || (link.sync.audio && k.starts_with("soundCategory_"));
            if wanted {
                dst_opts.set(k, v.clone());
            }
        }
        crate::net::write_atomic(&dst_dir.join("options.txt"), dst_opts.write().as_bytes())?;
        if link.sync.swoop && src_dir.join("config").is_dir() {
            let _ = copy_swoop_config(&src_dir, &dst_dir);
        }
        n += 1;
    }
    Ok(n)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::content::{Dependency, Version, VersionFile};

    struct Fake {
        /// (project id, game, loader) with a build.
        builds: Vec<(&'static str, &'static str, &'static str)>,
    }

    impl Catalog for Fake {
        async fn version(&self, _id: &str) -> Result<Version> {
            bail!("unused")
        }
        async fn latest(&self, project: &str, _k: Kind, t: &Target) -> Result<Option<Version>> {
            let ok = self.builds.iter().any(|(p, g, l)| {
                *p == project
                    && *g == t.game
                    && (*l == t.loader || (t.loader == "quilt" && *l == "fabric"))
            });
            Ok(ok.then(|| Version {
                id: format!("{project}@{}", t.game),
                project_id: project.into(),
                name: project.into(),
                version_number: "9.9".into(),
                game_versions: vec![t.game.clone()],
                loaders: vec![t.loader.clone()],
                version_type: "release".into(),
                date_published: "2026-01-01".into(),
                dependencies: Vec::<Dependency>::new(),
                changelog: None,
                files: vec![VersionFile {
                    url: String::new(),
                    filename: "x.jar".into(),
                    primary: true,
                    size: 1,
                    hashes: HashMap::new(),
                }],
            }))
        }
        async fn project_kind(&self, _p: &str) -> Result<(String, Kind, Option<String>)> {
            bail!("unused")
        }
    }

    fn run<F: std::future::Future>(f: F) -> F::Output {
        tokio::runtime::Builder::new_current_thread()
            .build()
            .unwrap()
            .block_on(f)
    }

    fn m(title: &str, project: Option<&str>) -> SourceMod {
        SourceMod {
            file: format!("{title}.jar"),
            title: title.into(),
            project_id: project.map(str::to_string),
            dependency: false,
            from_pack: false,
        }
    }

    const SODIUM: &str = "AANobbMI";
    const EMBEDDIUM: &str = "sk9rgfiA";
    const LITHIUM: &str = "gvQqBUqZ";
    const ZOOMIFY: &str = "w7ThoJFB";
    const ENTITYCULLING: &str = "NNAgCjsB";

    fn source() -> Instance {
        Instance::new("FO 26.4", "26.4", Loader::Fabric)
    }

    fn info(game: &str, loader: Loader) -> TargetInfo {
        TargetInfo {
            game: game.into(),
            loader,
            loader_reason: String::new(),
            pack_format: pack_format(game, None),
        }
    }

    #[test]
    fn loader_choice() {
        let all = [
            Loader::Fabric,
            Loader::Quilt,
            Loader::NeoForge,
            Loader::Vanilla,
        ];
        assert_eq!(
            choose_loader(Loader::Fabric, "1.20.1", &all).0,
            Loader::Fabric
        );
        let old = [Loader::LegacyFabric, Loader::Forge, Loader::Vanilla];
        let (l, why) = choose_loader(Loader::Fabric, "1.12.2", &old);
        assert_eq!(l, Loader::LegacyFabric);
        assert!(why.contains("Legacy Fabric covers 1.12.2"), "{why}");
        assert_eq!(
            choose_loader(Loader::LegacyFabric, "1.20.1", &all).0,
            Loader::Fabric
        );
        assert_eq!(
            choose_loader(Loader::Forge, "1.21.4", &[Loader::NeoForge, Loader::Fabric]).0,
            Loader::NeoForge
        );
        assert_eq!(
            choose_loader(Loader::Vanilla, "1.8.9", &old).0,
            Loader::Vanilla
        );
    }

    #[test]
    fn pack_formats() {
        assert_eq!(pack_format("1.8.9", None), Some(1));
        assert_eq!(pack_format("1.12.2", None), Some(3));
        assert_eq!(pack_format("1.16.1", None), Some(5));
        assert_eq!(pack_format("1.16.5", None), Some(6));
        assert_eq!(pack_format("1.20.1", None), Some(15));
        assert_eq!(pack_format("26.4", None), Some(104));
        assert_eq!(
            pack_range(br#"{"pack":{"pack_format":15,"description":""}}"#),
            Some((15, 15))
        );
        assert_eq!(
            pack_range(br#"{"pack":{"pack_format":15,"supported_formats":[15,34]}}"#),
            Some((15, 34))
        );
        assert_eq!(pack_range(br#"{"pack":{"pack_format":18,"supported_formats":{"min_inclusive":9,"max_inclusive":46}}}"#), Some((9, 46)));
        assert_eq!(
            pack_range(br#"{"pack":{"min_format":[69,0],"max_format":104}}"#),
            Some((69, 104))
        );
        assert_eq!(
            pack_range(b"\xEF\xBB\xBF{\"pack\":{\"pack_format\":1}}"),
            Some((1, 1))
        );
        assert_eq!(versions_for(15, 34), "1.20.1 to 1.21.1");
        assert_eq!(versions_for(84, 999), "versions after 1.21.4 to the latest");
        assert_eq!(versions_for(50, 60), "versions after 1.21.4 to before 26.3");
        assert_eq!(versions_for(3, 3), "1.11–1.12");
    }

    #[test]
    fn mods_carry_replace_or_explain() {
        let fake = Fake {
            builds: vec![
                (SODIUM, "1.20.1", "fabric"),
                (LITHIUM, "1.20.1", "fabric"),
                (EMBEDDIUM, "1.20.1", "forge"),
                (ENTITYCULLING, "1.12.2", "forge"),
            ],
        };
        let inv = Inventory {
            mods: vec![
                m("Sodium", Some(SODIUM)),
                m("Lithium", Some(LITHIUM)),
                m("Zoomify", Some(ZOOMIFY)),
                m("Handmade", None),
                m("Entity Culling", Some(ENTITYCULLING)),
            ],
            ..Inventory::default()
        };
        let dir = std::env::temp_dir();
        // 1.20.1 Fabric: same mods.
        let p = run(build_plan(
            &fake,
            &source(),
            &dir,
            &inv,
            &info("1.20.1", Loader::Fabric),
            None,
        ))
        .unwrap();
        let get = |p: &Plan, t: &str| p.items.iter().find(|i| i.title == t).cloned().unwrap();
        assert_eq!(get(&p, "Sodium").status, Status::Carried);
        assert_eq!(get(&p, "Zoomify").status, Status::Unavailable);
        assert_eq!(get(&p, "Handmade").status, Status::Unavailable);
        assert!(!get(&p, "Handmade").selectable);
        // 1.20.1 Forge: Sodium → Embeddium, Lithium unavailable (no verified Forge build).
        let p = run(build_plan(
            &fake,
            &source(),
            &dir,
            &inv,
            &info("1.20.1", Loader::Forge),
            None,
        ))
        .unwrap();
        let s = get(&p, "Sodium");
        assert_eq!(s.status, Status::Replaced);
        assert!(s.detail.contains("Embeddium"), "{}", s.detail);
        assert!(
            matches!(s.action, Action::Install { ref project_id, .. } if project_id == EMBEDDIUM)
        );
        assert_eq!(get(&p, "Lithium").status, Status::Unavailable);
        // 1.8.9 Legacy Fabric: rendering, culling and zoom are built into Swoop.
        let p = run(build_plan(
            &fake,
            &source(),
            &dir,
            &inv,
            &info("1.8.9", Loader::LegacyFabric),
            None,
        ))
        .unwrap();
        let s = get(&p, "Sodium");
        assert_eq!(s.status, Status::Replaced);
        assert!(s.detail.contains("built into Swoop"), "{}", s.detail);
        assert_eq!(get(&p, "Zoomify").status, Status::Replaced);
        assert_eq!(get(&p, "Entity Culling").status, Status::Replaced);
        assert_eq!(get(&p, "Lithium").status, Status::Unavailable);
        // Vanilla target.
        let p = run(build_plan(
            &fake,
            &source(),
            &dir,
            &inv,
            &info("1.20.1", Loader::Vanilla),
            None,
        ))
        .unwrap();
        assert!(
            p.items
                .iter()
                .filter(|i| i.group == Group::Mods)
                .all(|i| i.status == Status::Unavailable)
        );
    }

    #[test]
    fn modpack_offer_covers_its_mods() {
        let fake = Fake {
            builds: vec![(SODIUM, "1.20.1", "fabric")],
        };
        let mut sod = m("Sodium", Some(SODIUM));
        sod.from_pack = true;
        let inv = Inventory {
            mods: vec![sod, m("Extra", Some(LITHIUM))],
            pack: Some("Fabulously Optimized 16.0.0".into()),
            ..Inventory::default()
        };
        let offer = PackOffer {
            title: "Fabulously Optimized".into(),
            version_id: "abc".into(),
            version_number: "5.4".into(),
        };
        let p = run(build_plan(
            &fake,
            &source(),
            &std::env::temp_dir(),
            &inv,
            &info("1.20.1", Loader::Fabric),
            Some(offer),
        ))
        .unwrap();
        let pack = p.items.iter().find(|i| i.group == Group::Modpack).unwrap();
        assert!(pack.selected);
        let sod = p.items.iter().find(|i| i.title == "Sodium").unwrap();
        assert!(sod.via_pack);
        assert!(
            p.active().all(|i| i.title != "Sodium"),
            "covered by the pack"
        );
        // No offer: the pack is explained and mods go one by one.
        let p = run(build_plan(
            &fake,
            &source(),
            &std::env::temp_dir(),
            &inv,
            &info("1.20.1", Loader::Fabric),
            None,
        ))
        .unwrap();
        assert_eq!(
            p.items
                .iter()
                .find(|i| i.group == Group::Modpack)
                .unwrap()
                .status,
            Status::Unavailable
        );
        assert!(p.active().any(|i| i.title == "Sodium"));
    }

    #[test]
    fn resource_packs_and_worlds() {
        let root = std::env::temp_dir().join(format!("swoop-carry-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let rp = root.join("resourcepacks");
        std::fs::create_dir_all(rp.join("Old")).unwrap();
        std::fs::write(rp.join("Old/pack.mcmeta"), br#"{"pack":{"pack_format":3}}"#).unwrap();
        std::fs::create_dir_all(rp.join("Wide")).unwrap();
        std::fs::write(
            rp.join("Wide/pack.mcmeta"),
            br#"{"pack":{"pack_format":15,"supported_formats":[3,104]}}"#,
        )
        .unwrap();
        let inv = Inventory {
            resource_packs: vec![("Old".into(), true), ("Wide".into(), true)],
            worlds: vec!["Survival".into()],
            shaders: vec!["BSL.zip".into()],
            ..Inventory::default()
        };
        let fake = Fake { builds: vec![] };
        let p = run(build_plan(
            &fake,
            &source(),
            &root,
            &inv,
            &info("1.20.1", Loader::Fabric),
            None,
        ))
        .unwrap();
        let old = p.items.iter().find(|i| i.title == "Old").unwrap();
        assert_eq!(old.status, Status::Unavailable);
        assert!(old.selectable && !old.selected, "can still be ticked");
        assert!(old.detail.contains("1.11–1.12"), "{}", old.detail);
        assert_eq!(
            p.items.iter().find(|i| i.title == "Wide").unwrap().status,
            Status::Carried
        );
        // Worlds never go to older versions; shaders need a loader that runs them.
        assert_eq!(
            p.items
                .iter()
                .find(|i| i.group == Group::Worlds)
                .unwrap()
                .status,
            Status::Unavailable
        );
        let p = run(build_plan(
            &fake,
            &source(),
            &root,
            &inv,
            &info("1.8.9", Loader::LegacyFabric),
            None,
        ))
        .unwrap();
        assert_eq!(
            p.items
                .iter()
                .find(|i| i.group == Group::Shaders)
                .unwrap()
                .status,
            Status::Unavailable
        );
        let mut newer = source();
        newer.game_version = "1.12.2".into();
        let p = run(build_plan(
            &fake,
            &newer,
            &root,
            &inv,
            &info("1.20.1", Loader::Fabric),
            None,
        ))
        .unwrap();
        let w = p.items.iter().find(|i| i.group == Group::Worlds).unwrap();
        assert_eq!(w.status, Status::Carried);
        assert!(!w.selected, "worlds are opt-in");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn links_and_sync() {
        let root = std::env::temp_dir().join(format!("swoop-link-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs { root: root.clone() };
        let a = Instance::new("A", "26.4", Loader::Fabric);
        let b = Instance::new("B", "1.12.2", Loader::LegacyFabric);
        instance::create(&dirs, &a).unwrap();
        instance::create(&dirs, &b).unwrap();
        let mut ao = Options::parse(include_str!("data/options/26.4.txt"));
        ao.set("key_key.jump", "key.keyboard.j".into());
        ao.set("renderDistance", "6".into());
        std::fs::write(a.dir(&dirs).join("options.txt"), ao.write()).unwrap();
        let mut bo = Options::parse(include_str!("data/options/1.12.2.txt"));
        bo.set("resourcePacks", "[\"Mine.zip\"]".into());
        std::fs::write(b.dir(&dirs).join("options.txt"), bo.write()).unwrap();

        assert_eq!(propagate(&dirs, "A").unwrap(), 0, "not linked yet");
        link_instances(&dirs, "A", "B", &Sync::default()).unwrap();
        assert_eq!(propagate(&dirs, "A").unwrap(), 1);
        let got =
            Options::parse(&std::fs::read_to_string(b.dir(&dirs).join("options.txt")).unwrap());
        assert_eq!(got.get("key_key.jump"), Some("36"));
        assert_eq!(got.get("renderDistance"), Some("6"));
        assert_eq!(
            got.get("resourcePacks"),
            Some("[\"Mine.zip\"]"),
            "packs are each instance's own"
        );
        assert_eq!(got.get("version"), Some("1343"));
        unlink(&dirs, "B").unwrap();
        assert!(link_of(&dirs, "A").is_none());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn swoop_config_resets_pack_note() {
        let root = std::env::temp_dir().join(format!("swoop-cfg-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("a/config")).unwrap();
        std::fs::write(
            root.join("a/config/swoop.json"),
            br#"{"modules":{"fps":{"enabled":true}},"resourcePack":{"defaultApplied":true}}"#,
        )
        .unwrap();
        std::fs::write(root.join("a/config/swoop-waypoints.json"), b"{}").unwrap();
        std::fs::write(root.join("a/config/sodium-options.json"), b"{}").unwrap();
        copy_swoop_config(&root.join("a"), &root.join("b")).unwrap();
        let v: serde_json::Value =
            serde_json::from_slice(&std::fs::read(root.join("b/config/swoop.json")).unwrap())
                .unwrap();
        assert!(v.get("resourcePack").is_none());
        assert!(v["modules"]["fps"]["enabled"].as_bool().unwrap());
        assert!(root.join("b/config/swoop-waypoints.json").is_file());
        assert!(!root.join("b/config/sodium-options.json").exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn paths_stay_inside() {
        assert!(safe_rel("resourcepacks/A.zip").is_ok());
        assert!(safe_rel("../x").is_err());
        assert!(safe_rel("/etc/passwd").is_err());
    }

    /// Live: the equivalents the planner offers really exist (`-- --ignored live_carry`).
    #[tokio::test]
    #[ignore]
    async fn live_carry_equivalents() {
        let net = Net::new().unwrap();
        let modrinth = content::Modrinth::new(&net);
        let inv = Inventory {
            mods: vec![m("Sodium", Some(SODIUM))],
            ..Inventory::default()
        };
        let p = build_plan(
            &modrinth,
            &source(),
            &std::env::temp_dir(),
            &inv,
            &info("1.20.1", Loader::Forge),
            None,
        )
        .await
        .unwrap();
        let s = p.items.iter().find(|i| i.title == "Sodium").unwrap();
        assert_eq!(s.status, Status::Replaced, "{}", s.detail);
    }
}
