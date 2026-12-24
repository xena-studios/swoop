//! The Swoop modpack (docs/instances.md): one pack per game version and loader, generated
//! from `data/roles.json` (the Essentials profile's performance set and `pack` block) and
//! Swoop's bundled jars. Inside the launcher a Swoop instance installs it like any managed
//! `.mrpack` (so updates keep the player's own changes; see `mrpack.rs`) and Swoop itself is
//! loaded by the launcher (`compat.rs`). `build` writes the same pack for use without the
//! launcher: a `.mrpack` for modern versions, a Prism instance zip where `.mrpack` can't
//! describe the loader (Legacy Fabric).

use crate::content::{self, Catalog, Kind, Manifest, Target, Version};
use crate::essentials::{self, Present, State};
use crate::instance::{self, Instance};
use crate::{Dirs, Event, Loader, Net, Reporter, compat, loader, mrpack, roles};
use anyhow::{Context, Result, bail};
use serde::Serialize;
use std::collections::{BTreeMap, HashSet};
use std::io::Write;
use std::path::{Path, PathBuf};

pub const SOURCE: &str = "swoop";
const PACK_NAME: &str = "Swoop";

/// What the Swoop pack for a version and loader contains.
#[derive(Debug, Clone, Serialize)]
pub struct Plan {
    pub game: String,
    pub loader: String,
    pub revision: u32,
    pub swoop: SwoopInfo,
    /// "Built into Swoop on this version: …" when Swoop's own mod covers performance.
    pub builtin: Option<String>,
    pub mods: Vec<PlanMod>,
    /// "mrpack" or "prism-zip": what `build` writes for this version.
    pub artifact: String,
    #[serde(skip)]
    files: Vec<PackFile>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct SwoopInfo {
    /// Swoop Core loads on this version and loader.
    pub core: bool,
    /// The full Swoop layer (HUD, menus, title screen, pack) loads.
    pub full: bool,
    /// Why not, when Swoop isn't built for it.
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct PlanMod {
    pub title: String,
    /// The version that goes in; absent when it doesn't.
    pub version: Option<String>,
    /// "add", "dependency", "unavailable" or "skipped".
    pub state: String,
    /// Why it doesn't go in.
    pub reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct PackFile {
    path: String,
    url: String,
    sha1: String,
    sha512: Option<String>,
    size: u64,
    title: String,
}

fn loader_title(loader: Loader) -> &'static str {
    match loader {
        Loader::Fabric => "Fabric",
        Loader::LegacyFabric => "Legacy Fabric",
        Loader::Quilt => "Quilt",
        Loader::Forge => "Forge",
        Loader::NeoForge => "NeoForge",
        Loader::Vanilla => "vanilla",
    }
}

/// Swoop's own jars for a version and loader, as the plan reports them.
pub fn swoop_info(game: &str, loader: Loader) -> SwoopInfo {
    let jars = compat::swoop_jars(game, loader);
    if jars.is_empty() {
        let note = if loader == Loader::Vanilla {
            "Swoop needs a mod loader".to_string()
        } else {
            format!(
                "Swoop isn't available for {} {game} yet",
                loader_title(loader)
            )
        };
        return SwoopInfo {
            core: false,
            full: false,
            note: Some(note),
        };
    }
    let full = jars.iter().any(|j| j.part == compat::Part::Full);
    SwoopInfo {
        core: true,
        full,
        // A version with Swoop Core alone (none at the moment) says so.
        note: (!full).then(|| {
            format!(
                "Only Swoop Core is available for {} {game} so far",
                loader_title(loader)
            )
        }),
    }
}

/// Work out the pack for `game` on `loader` against a Modrinth catalog.
pub async fn plan<C: Catalog>(catalog: &C, game: &str, loader: Loader) -> Result<Plan> {
    if loader == Loader::Vanilla {
        bail!("the Swoop modpack needs a mod loader");
    }
    let r = roles::get();
    let target = Target {
        game: game.to_string(),
        loader: loader.slug().to_string(),
    };
    let profile = r.profile(game, loader.slug());
    let mut out = Plan {
        game: game.to_string(),
        loader: loader.slug().to_string(),
        revision: r.revision,
        swoop: swoop_info(game, loader),
        builtin: profile.and_then(|p| p.builtin.clone()),
        mods: Vec::new(),
        artifact: artifact(game, loader).into(),
        files: Vec::new(),
    };

    let empty = Manifest::default();
    let ess = essentials::plan(catalog, &target, &empty, &Present::default(), false, None).await?;
    // A manifest of what's going in, so dependencies are resolved once.
    let mut virtual_manifest = Manifest::default();
    for item in &ess.items {
        let version = match (&item.state, &item.version) {
            (State::Add(_), Some(v)) => v.clone(),
            (State::Unavailable(why) | State::Skipped(why), _) => {
                out.mods.push(PlanMod {
                    title: item.title.clone(),
                    version: None,
                    state: if matches!(item.state, State::Skipped(_)) {
                        "skipped".into()
                    } else {
                        "unavailable".into()
                    },
                    reason: Some(why.clone()),
                });
                continue;
            }
            _ => continue,
        };
        let p = content::plan(
            catalog,
            &target,
            &virtual_manifest,
            Kind::Mod,
            version,
            &item.title,
            None,
        )
        .await;
        let p = match p {
            Ok(p) if p.ok() => p,
            Ok(p) => {
                out.mods.push(PlanMod {
                    title: item.title.clone(),
                    version: None,
                    state: "skipped".into(),
                    reason: Some(
                        p.conflicts
                            .iter()
                            .chain(&p.missing)
                            .cloned()
                            .collect::<Vec<_>>()
                            .join(", "),
                    ),
                });
                continue;
            }
            Err(e) => {
                out.mods.push(PlanMod {
                    title: item.title.clone(),
                    version: None,
                    state: "skipped".into(),
                    reason: Some(e.to_string()),
                });
                continue;
            }
        };
        for pi in p.items {
            let dependency = pi.project_id != item.project_id;
            if let Some(f) = pack_file(&pi.version, &pi.title) {
                virtual_manifest
                    .entries
                    .push(entry_for(&pi.version, &pi.title, &f, dependency));
                out.files.push(f);
            }
            out.mods.push(PlanMod {
                title: pi.title.clone(),
                version: Some(pi.version.version_number.clone()),
                state: if dependency { "dependency" } else { "add" }.into(),
                reason: None,
            });
        }
    }
    out.files.sort_by(|a, b| a.path.cmp(&b.path));
    out.files.dedup_by(|a, b| a.path == b.path);
    Ok(out)
}

/// What `build` writes for a version and loader: "mrpack", or "prism-zip" for Legacy Fabric
/// (`.mrpack` has no Legacy Fabric entry) and where the profile's `pack` block asks for it.
pub fn artifact(game: &str, loader: Loader) -> &'static str {
    if loader == Loader::LegacyFabric {
        return "prism-zip";
    }
    match roles::get()
        .profile(game, loader.slug())
        .and_then(|p| p.pack.as_ref())
    {
        Some(p) if p.artifact == "prism-zip" => "prism-zip",
        _ => "mrpack",
    }
}

/// The file `build` writes, which is also the pack's name on a release (see `downloads.rs`):
/// `swoop-pack-<game>-<loader>.mrpack`, or `.zip` for a Prism instance zip.
pub fn file_name(game: &str, loader: Loader) -> String {
    let ext = if artifact(game, loader) == "mrpack" {
        "mrpack"
    } else {
        "zip"
    };
    format!("swoop-pack-{game}-{}.{ext}", loader.slug())
}

fn pack_file(v: &Version, title: &str) -> Option<PackFile> {
    let f = v.file()?;
    Some(PackFile {
        path: format!("mods/{}", f.filename),
        url: f.url.clone(),
        sha1: f.hashes.get("sha1")?.to_ascii_lowercase(),
        sha512: f.hashes.get("sha512").cloned(),
        size: f.size,
        title: title.to_string(),
    })
}

fn entry_for(v: &Version, title: &str, f: &PackFile, dependency: bool) -> content::Entry {
    content::Entry {
        kind: Kind::Mod,
        project_id: v.project_id.clone(),
        version_id: v.id.clone(),
        title: title.to_string(),
        version_number: v.version_number.clone(),
        file: f.path.trim_start_matches("mods/").to_string(),
        sha1: f.sha1.clone(),
        sha512: f.sha512.clone(),
        icon_url: None,
        dependency,
        source: Some(SOURCE.into()),
        revision: None,
    }
}

/// The pack's `modrinth.index.json` dependency key for a loader.
fn loader_key(loader: Loader) -> Option<&'static str> {
    match loader {
        Loader::Fabric | Loader::LegacyFabric => Some("fabric-loader"),
        Loader::Quilt => Some("quilt-loader"),
        Loader::Forge => Some("forge"),
        Loader::NeoForge => Some("neoforge"),
        Loader::Vanilla => None,
    }
}

/// The pack as `.mrpack` bytes. Deterministic: the same plan gives the same bytes, so an
/// installed pack is recognised by its SHA-1 and "Update available" means something changed.
/// `with_swoop` puts Swoop's jars in `overrides/mods/` (standalone use, without the launcher).
fn mrpack_bytes(plan: &Plan, loader_version: &str, with_swoop: bool) -> Result<Vec<u8>> {
    let loader = Loader::parse(&plan.loader).context("unknown loader")?;
    let mut deps = BTreeMap::from([("minecraft".to_string(), plan.game.clone())]);
    if let Some(key) = loader_key(loader) {
        let v = match loader {
            // Forge's Maven name is "<game>-<forge>"; packs give just the Forge part.
            Loader::Forge => loader_version
                .strip_prefix(&format!("{}-", plan.game))
                .unwrap_or(loader_version)
                .to_string(),
            _ => loader_version.to_string(),
        };
        deps.insert(key.to_string(), v);
    }
    let files: Vec<serde_json::Value> = plan
        .files
        .iter()
        .map(|f| {
            let mut hashes = serde_json::Map::new();
            hashes.insert("sha1".into(), f.sha1.clone().into());
            if let Some(h) = &f.sha512 {
                hashes.insert("sha512".into(), h.clone().into());
            }
            serde_json::json!({
                "path": f.path,
                "hashes": hashes,
                "env": {"client": "required", "server": "unsupported"},
                "downloads": [f.url],
                "fileSize": f.size,
            })
        })
        .collect();
    let index = serde_json::json!({
        "formatVersion": 1,
        "game": "minecraft",
        "versionId": format!("{}-{}-r{}", plan.game, plan.loader, plan.revision),
        "name": format!("{PACK_NAME} {} ({})", plan.game, loader_title(loader)),
        "summary": "The Swoop modpack: Swoop, its performance set and the Swoop resource pack.",
        "files": files,
        "dependencies": deps,
    });

    let mut buf = std::io::Cursor::new(Vec::new());
    {
        let mut zip = zip::ZipWriter::new(&mut buf);
        // A fixed timestamp keeps the bytes (and so the SHA-1) stable.
        let opts = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated)
            .last_modified_time(zip::DateTime::default());
        zip.start_file("modrinth.index.json", opts)?;
        zip.write_all(&serde_json::to_vec_pretty(&index)?)?;
        if with_swoop {
            for jar in compat::swoop_jars(&plan.game, loader) {
                zip.start_file(format!("overrides/mods/{}", jar.file), opts)?;
                zip.write_all(&jar.jar.bytes())?;
            }
            for (file, text) in default_files(&plan.game, loader) {
                zip.start_file(format!("overrides/{file}"), opts)?;
                zip.write_all(text.as_bytes())?;
            }
        }
        zip.finish()?;
    }
    Ok(buf.into_inner())
}

fn defaults(game: &str, loader: Loader) -> serde_json::Value {
    roles::get()
        .profile(game, loader.slug())
        .and_then(|p| p.pack.as_ref())
        .map(|p| p.defaults.clone())
        .unwrap_or_default()
}

/// Settings files of the profile's mods the pack ships (roles.json `defaults.files`): path in the
/// game folder, and text.
fn default_files(game: &str, loader: Loader) -> Vec<(String, String)> {
    defaults(game, loader)
        .get("files")
        .and_then(|f| f.as_object())
        .into_iter()
        .flatten()
        .filter_map(|(path, text)| Some((path.clone(), text.as_str()?.to_string())))
        .collect()
}

/// Write those files where the instance has none yet, so a player's own settings stay.
pub(crate) fn write_default_files(dir: &Path, game: &str, loader: Loader) -> Result<()> {
    for (file, text) in default_files(game, loader) {
        let path = dir.join(file);
        if !path.exists() {
            crate::net::write_atomic(&path, text.as_bytes())?;
        }
    }
    Ok(())
}

/// The pack's default settings, written only where the instance has none yet (first
/// install): an update never overwrites the player's settings.
fn apply_defaults(dir: &Path, game: &str, loader: Loader) -> Result<()> {
    let d = defaults(game, loader);
    if let Some(swoop) = d
        .get("swoop")
        .and_then(|a| a.as_object())
        .filter(|a| !a.is_empty())
    {
        let path = dir.join("config/swoop.json");
        if !path.exists() {
            crate::net::write_atomic(&path, &serde_json::to_vec_pretty(swoop)?)?;
        }
    }
    if let Some(opts) = d
        .get("options")
        .and_then(|a| a.as_object())
        .filter(|a| !a.is_empty())
    {
        let path = dir.join("options.txt");
        if !path.exists() {
            let text: String = opts
                .iter()
                .map(|(k, v)| match v {
                    serde_json::Value::String(s) => format!("{k}:{s}\n"),
                    other => format!("{k}:{other}\n"),
                })
                .collect();
            crate::net::write_atomic(&path, text.as_bytes())?;
        }
    }
    write_default_files(dir, game, loader)
}

fn pack_label(revision: u32) -> String {
    format!("{PACK_NAME} (revision {revision})")
}

/// The revision a Swoop instance was last installed or updated at.
pub fn installed_revision(inst: &Instance) -> Option<u32> {
    inst.pack
        .as_deref()?
        .strip_prefix(&format!("{PACK_NAME} (revision "))?
        .strip_suffix(')')?
        .parse()
        .ok()
}

async fn loader_version(net: &Net, inst: &Instance) -> Result<String> {
    match &inst.loader_version {
        Some(v) => Ok(v.clone()),
        None => loader::default_build(net, inst.loader(), &inst.game_version).await,
    }
}

/// Install (or update) the Swoop pack into an existing instance folder. Returns the plan.
async fn install_into(
    net: &Net,
    dirs: &Dirs,
    inst: &mut Instance,
    report: &Reporter,
) -> Result<Plan> {
    let modrinth = content::Modrinth::new(net);
    report(Event::Stage("Working out the Swoop pack".into()));
    let plan = plan(&modrinth, &inst.game_version, inst.loader()).await?;
    let lv = loader_version(net, inst).await?;
    let bytes = mrpack_bytes(&plan, &lv, false)?;
    let pack = mrpack::read(bytes)?;
    let dir = inst.dir(dirs);
    std::fs::create_dir_all(&dir)?;
    mrpack::install(net, &pack, &dir, report).await?;
    apply_defaults(&dir, &inst.game_version, inst.loader())?;
    // FerriteCore 3 (1.17) writes its config before Fabric makes this folder, and crashes the
    // first start of a fresh instance without it.
    std::fs::create_dir_all(dir.join("config"))?;
    if inst.loader_version.is_none() {
        inst.loader_version = Some(lv);
    }
    inst.pack = Some(pack_label(plan.revision));
    instance::save(dirs, inst)?;
    Ok(plan)
}

/// Make a new Swoop instance: the game, its loader and the Swoop pack, ready to play.
pub async fn create(
    net: &Net,
    dirs: &Dirs,
    name: &str,
    game: &str,
    loader: Loader,
    report: &Reporter,
) -> Result<Instance> {
    instance::validate_name(name)?;
    if dirs.instance(name.trim()).exists() {
        bail!("an instance named {} already exists", name.trim());
    }
    if loader == Loader::Vanilla {
        bail!("the Swoop modpack needs a mod loader");
    }
    let mut inst = Instance::new(name, game, loader);
    inst.source = Some(SOURCE.into());
    inst.swoop = None;
    inst.memory_mb = crate::jvm::advise(
        crate::jvm::system_memory_mb(),
        crate::jvm::Workload::for_game(game, None),
    )
    .recommended;
    inst.loader_version = Some(loader_version(net, &inst).await?);
    instance::save(dirs, &inst)?;
    let result = async {
        crate::install_version(
            net,
            dirs,
            game,
            loader,
            inst.loader_version.as_deref(),
            report,
        )
        .await?;
        install_into(net, dirs, &mut inst, report).await
    }
    .await;
    if let Err(e) = result {
        // Don't leave a half-made instance behind.
        let _ = std::fs::remove_dir_all(dirs.instance(name.trim()));
        return Err(e);
    }
    Ok(inst)
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Status {
    /// A Swoop instance (managed by the Swoop pack).
    pub managed: bool,
    pub revision: u32,
    pub installed_revision: Option<u32>,
    pub update_available: bool,
    /// What an update would change, in plain words.
    pub changes: Vec<String>,
}

/// Whether a Swoop instance's pack is current, and what an update would change.
pub async fn status(net: &Net, dirs: &Dirs, inst: &Instance) -> Result<Status> {
    let revision = roles::get().revision;
    if inst.source.as_deref() != Some(SOURCE) {
        return Ok(Status {
            managed: false,
            revision,
            installed_revision: None,
            update_available: false,
            changes: Vec::new(),
        });
    }
    let modrinth = content::Modrinth::new(net);
    let plan = plan(&modrinth, &inst.game_version, inst.loader()).await?;
    let bytes = mrpack_bytes(&plan, &loader_version(net, inst).await?, false)?;
    let dir = inst.dir(dirs);
    let current = mrpack::pack_files(&dir);
    let installed = mrpack::read(bytes).map(|p| mrpack::is_installed(&p, &dir))?;
    Ok(Status {
        managed: true,
        revision,
        installed_revision: installed_revision(inst),
        update_available: !installed,
        changes: if installed {
            Vec::new()
        } else {
            changes(&current, &plan)
        },
    })
}

/// "Adds Sodium 0.7.0", "Removes mods/old.jar": the difference between the files installed
/// and the plan.
fn changes(current: &[String], plan: &Plan) -> Vec<String> {
    let now: HashSet<&str> = current.iter().map(String::as_str).collect();
    let next: HashSet<&str> = plan.files.iter().map(|f| f.path.as_str()).collect();
    let mut out: Vec<String> = plan
        .files
        .iter()
        .filter(|f| !now.contains(f.path.as_str()))
        .map(|f| {
            let file = f.path.trim_start_matches("mods/");
            format!("Adds {} ({file})", f.title)
        })
        .collect();
    out.extend(
        current
            .iter()
            .filter(|p| !next.contains(p.as_str()))
            .map(|p| format!("Removes {}", p.trim_start_matches("mods/"))),
    );
    out
}

/// Update a Swoop instance's pack. The player's own mods and settings are kept and items
/// they removed aren't put back (see `mrpack::install`). Returns problems, if any.
pub async fn update(net: &Net, dirs: &Dirs, name: &str, report: &Reporter) -> Result<Vec<String>> {
    let mut inst = instance::get(dirs, name)?;
    if inst.source.as_deref() != Some(SOURCE) {
        bail!("{name} isn't a Swoop instance");
    }
    let plan = install_into(net, dirs, &mut inst, report).await?;
    Ok(plan
        .mods
        .iter()
        .filter(|m| m.state == "skipped")
        .map(|m| format!("{}: {}", m.title, m.reason.clone().unwrap_or_default()))
        .collect())
}

/// The Swoop Core switch for an instance that isn't a Swoop instance.
pub fn set_core(dirs: &Dirs, name: &str, on: bool) -> Result<Instance> {
    let mut inst = instance::get(dirs, name)?;
    if inst.source.as_deref() == Some(SOURCE) {
        bail!("Swoop instances always load Swoop Core (Swoop needs it)");
    }
    if on && compat::swoop_jars(&inst.game_version, inst.loader()).is_empty() {
        bail!(
            "Swoop Core isn't available for {} yet",
            loader_title(inst.loader())
        );
    }
    inst.swoop = Some(if on {
        compat::SwoopLayer::Core
    } else {
        compat::SwoopLayer::Off
    });
    instance::save(dirs, &inst)?;
    Ok(inst)
}

/// The Swoop layer a new instance from `source` starts with.
pub fn initial_layer(source: &str, prefs: &crate::prefs::Prefs) -> Option<compat::SwoopLayer> {
    match source {
        "swoop" => None,
        "modrinth" | "import" | "custom" => Some(if prefs.core_in_modpacks() {
            compat::SwoopLayer::Core
        } else {
            compat::SwoopLayer::Off
        }),
        _ => Some(compat::SwoopLayer::Off),
    }
}

/// "Add performance mods": the version's performance set, minus what's there already.
pub async fn add_performance_mods(
    net: &Net,
    dirs: &Dirs,
    name: &str,
    report: &Reporter,
) -> Result<(Vec<String>, Vec<String>)> {
    let inst = instance::get(dirs, name)?;
    let dir = inst.dir(dirs);
    let target = Target::of(&inst);
    let plan = essentials::plan_for(net, &dir, &target, false, inst.pack.as_deref()).await?;
    let added: Vec<String> = plan.to_add().map(|i| i.title.clone()).collect();
    let problems = essentials::apply(net, &dir, &target, &plan, report).await?;
    Ok((added, problems))
}

/// Write the standalone Swoop pack for `game` on `loader` into `out_dir`: a `.mrpack`, or a
/// Prism instance zip for Legacy Fabric. Swoop's jars go inside (there's no launcher to add
/// them). Returns the file written.
pub async fn build(
    net: &Net,
    game: &str,
    loader: Loader,
    out_dir: &Path,
    report: &Reporter,
) -> Result<PathBuf> {
    let modrinth = content::Modrinth::new(net);
    let plan = plan(&modrinth, game, loader).await?;
    if !plan.swoop.core {
        bail!(
            "{}",
            plan.swoop
                .note
                .clone()
                .unwrap_or_else(|| "Swoop isn't built for this version".into())
        );
    }
    let lv = loader::default_build(net, loader, game).await?;
    std::fs::create_dir_all(out_dir)?;
    let out = out_dir.join(file_name(game, loader));
    if plan.artifact == "mrpack" {
        crate::net::write_atomic(&out, &mrpack_bytes(&plan, &lv, true)?)?;
        return Ok(out);
    }
    // Prism zip: lay the instance out in a scratch folder, then use the Prism exporter.
    let scratch = Dirs {
        root: std::env::temp_dir().join(format!("swoop-pack-build-{}", std::process::id())),
    };
    let _ = std::fs::remove_dir_all(&scratch.root);
    let name = format!("Swoop {game}");
    let mut inst = Instance::new(&name, game, loader);
    inst.loader_version = Some(lv.clone());
    inst.source = Some(SOURCE.into());
    inst.memory_mb = 2048;
    let dir = inst.dir(&scratch);
    std::fs::create_dir_all(dir.join("mods"))?;
    let pack = mrpack::read(mrpack_bytes(&plan, &lv, false)?)?;
    mrpack::install(net, &pack, &dir, report).await?;
    for jar in compat::swoop_jars(game, loader) {
        std::fs::write(dir.join("mods").join(jar.file), jar.jar.bytes())?;
    }
    apply_defaults(&dir, game, loader)?;
    instance::save(&scratch, &inst)?;
    let mut include = vec!["mods".to_string()];
    for extra in ["config", "options.txt", "resourcepacks"] {
        if dir.join(extra).exists() {
            include.push(extra.into());
        }
    }
    let written = crate::exchange::export_prism(&scratch, &inst, &include, &out);
    let _ = std::fs::remove_dir_all(&scratch.root);
    written?;
    Ok(out)
}

/// Legacy Fabric versions besides 1.8.9 with a Swoop pack.
const LEGACY_PACKS: &[&str] = &[
    "1.8.8", "1.9.4", "1.10.2", "1.11.2", "1.12.2", "1.7.10", "1.13.2",
];

/// Forge versions besides 1.8.9 with a Swoop pack.
const LEGACY_FORGE_PACKS: &[&str] = &["1.12.2", "1.11.2", "1.10.2", "1.9.4", "1.7.10"];

/// The versions and loaders `build` supports: every bundled Swoop jar's game versions on the
/// loaders that run them.
/// The newest game version Quilt Loader supports. Newer versions get no Quilt pack.
const QUILT_NEWEST: &str = "26.3";

pub fn buildable() -> Vec<(String, Loader)> {
    let mut out = Vec::new();
    // Modern Fabric: every version after 1.20.1 a bundled jar covers (compat.rs), and for the
    // older nodes (1.14.4 to 1.20.1) one version each, the node's own (compat.rs lists the
    // versions each covers).
    let newer = compat::swoop_games()
        .into_iter()
        .filter(|g| loader::compare_versions(g, "1.20.1") == std::cmp::Ordering::Greater);
    let older = [
        "1.8.9", "1.20.1", "1.19.4", "1.19.3", "1.19.2", "1.18.2", "1.17.1", "1.16.5", "1.15.2",
        "1.14.4",
    ];
    for game in older.into_iter().chain(newer) {
        for loader in [Loader::LegacyFabric, Loader::Fabric, Loader::Quilt] {
            let legacy = loader == Loader::LegacyFabric;
            if legacy != (game == "1.8.9") {
                continue;
            }
            // Quilt's newest supported game (docs/modern-status.md); raise it when Quilt does.
            if loader == Loader::Quilt
                && loader::compare_versions(game, QUILT_NEWEST) == std::cmp::Ordering::Greater
            {
                continue;
            }
            if !compat::swoop_jars(game, loader).is_empty() {
                out.push((game.to_string(), loader));
            }
        }
    }
    // Forge 1.8.9 (mods/swoop-1.8.9's Forge build), a `.mrpack` with Swoop in overrides/mods.
    if !compat::swoop_jars("1.8.9", Loader::Forge).is_empty() {
        out.push(("1.8.9".to_string(), Loader::Forge));
    }
    // The Forge builds of the other legacy versions (same forge.gradle), `.mrpack`s too.
    for game in LEGACY_FORGE_PACKS {
        if !compat::swoop_jars(game, Loader::Forge).is_empty() {
            out.push((game.to_string(), Loader::Forge));
        }
    }
    // NeoForge: every version a bundled NeoForge jar covers (1.20.2 to 26.4).
    for game in compat::swoop_games() {
        if !compat::swoop_jars(game, Loader::NeoForge).is_empty() {
            out.push((game.to_string(), Loader::NeoForge));
        }
    }
    // Modern Forge (mods/modern's Forge nodes, also Swoop in overrides/mods): every version a
    // Forge jar is bundled for (beyond the legacy ones above).
    for game in compat::swoop_games() {
        if !out.contains(&(game.to_string(), Loader::Forge))
            && !compat::swoop_jars(game, Loader::Forge).is_empty()
        {
            out.push((game.to_string(), Loader::Forge));
        }
    }
    // The other Legacy Fabric versions Swoop is built for (docs/legacy-versions.md). Of the
    // 1.8.x releases the 1.8.9 jars also run on, only 1.8.8 (a common server version) gets its
    // own pack.
    for game in LEGACY_PACKS {
        if !compat::swoop_jars(game, Loader::LegacyFabric).is_empty() {
            out.push((game.to_string(), Loader::LegacyFabric));
        }
    }
    out
}

/// SHA-1 of the bytes `build` would write for a `.mrpack` (tests).
#[cfg(test)]
fn digest(plan: &Plan, lv: &str) -> String {
    crate::net::sha1_hex(&mrpack_bytes(plan, lv, false).unwrap())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::content::{Dependency, VersionFile};
    use crate::net::sha1_hex;
    use std::collections::HashMap;

    /// Every project has a build, version 1.0 (or `bumped` for its 2.0).
    struct Fake {
        bumped: Option<&'static str>,
        missing: Vec<&'static str>,
    }

    impl Catalog for Fake {
        async fn version(&self, _id: &str) -> Result<Version> {
            bail!("not needed")
        }
        async fn latest(&self, project: &str, _k: Kind, t: &Target) -> Result<Option<Version>> {
            let slug = roles::get().slug_of(project).unwrap().to_string();
            if self.missing.contains(&slug.as_str()) {
                return Ok(None);
            }
            let n = if self.bumped == Some(slug.as_str()) {
                "2.0"
            } else {
                "1.0"
            };
            Ok(Some(Version {
                id: format!("{slug}-{n}"),
                project_id: project.into(),
                name: slug.clone(),
                version_number: n.into(),
                game_versions: vec![t.game.clone()],
                loaders: vec![t.loader.clone()],
                version_type: "release".into(),
                date_published: "2026-01-01".into(),
                dependencies: Vec::<Dependency>::new(),
                changelog: None,
                files: vec![VersionFile {
                    url: format!(
                        "https://cdn.modrinth.com/data/{project}/versions/{n}/{slug}-{n}.jar"
                    ),
                    filename: format!("{slug}-{n}.jar"),
                    primary: true,
                    size: 10,
                    hashes: HashMap::from([(
                        "sha1".into(),
                        sha1_hex(format!("{slug}{n}").as_bytes()),
                    )]),
                }],
            }))
        }
        async fn project_kind(&self, _p: &str) -> Result<(String, Kind, Option<String>)> {
            bail!("not needed")
        }
    }

    fn run<F: std::future::Future>(f: F) -> F::Output {
        tokio::runtime::Builder::new_current_thread()
            .build()
            .unwrap()
            .block_on(f)
    }

    fn fake() -> Fake {
        Fake {
            bumped: None,
            missing: vec![],
        }
    }

    #[test]
    fn legacy_fabric_189_is_swoop_only() {
        let p = run(plan(&fake(), "1.8.9", Loader::LegacyFabric)).unwrap();
        assert!(p.swoop.core && p.swoop.full && p.swoop.note.is_none());
        assert!(p.files.is_empty(), "performance is built in on 1.8.9");
        assert!(p.builtin.is_some());
        assert_eq!(p.artifact, "prism-zip");
    }

    #[test]
    fn forge_189_is_swoop_only() {
        let p = run(plan(&fake(), "1.8.9", Loader::Forge)).unwrap();
        assert!(p.swoop.core && p.swoop.full && p.swoop.note.is_none());
        assert!(p.files.is_empty(), "performance is built in on 1.8.9");
        assert!(p.builtin.is_some());
        assert_eq!(p.artifact, "mrpack");
        let bytes = mrpack_bytes(&p, "1.8.9-11.15.1.2318-1.8.9", true).unwrap();
        // The standalone pack carries both of Swoop's jars in overrides/mods.
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes.clone())).unwrap();
        for jar in [
            concat!(
                "zz-swoop-core-1.8.9-forge-",
                env!("CARGO_PKG_VERSION"),
                ".jar"
            ),
            concat!("zz-swoop-1.8.9-forge-", env!("CARGO_PKG_VERSION"), ".jar"),
        ] {
            assert!(
                zip.by_name(&format!("overrides/mods/{jar}")).is_ok(),
                "{jar}"
            );
        }
        let pack = mrpack::read(bytes).unwrap();
        assert_eq!(pack.loader.unwrap().0, Loader::Forge);
    }

    /// 1.14.x and 1.15.2: Swoop Core has the performance modules, as on 1.8.9, next to the
    /// version's small performance set (LazyDFU, Dynamic FPS).
    #[test]
    fn performance_modules_on_114_and_115() {
        for (game, loader) in [
            ("1.15.2", Loader::Fabric),
            ("1.15.2", Loader::Quilt),
            ("1.14.4", Loader::Fabric),
            ("1.14.1", Loader::Quilt),
            ("1.15.2", Loader::Forge),
            ("1.14.4", Loader::Forge),
        ] {
            let p = run(plan(&fake(), game, loader)).unwrap();
            assert!(
                p.swoop.core && p.swoop.full && p.builtin.is_some(),
                "{game} {loader:?}"
            );
        }
        let p = run(plan(&fake(), "1.15.2", Loader::Fabric)).unwrap();
        let titles: Vec<&str> = p.mods.iter().map(|m| m.title.as_str()).collect();
        assert!(titles.contains(&"LazyDFU"), "{titles:?}");
        // From 1.16 Sodium and the rest do the job.
        let s = run(plan(&fake(), "1.16.5", Loader::Fabric)).unwrap();
        assert!(s.builtin.is_none());
        let b = buildable();
        assert!(b.contains(&("1.15.2".into(), Loader::Forge)));
        assert!(b.contains(&("1.14.4".into(), Loader::Quilt)));
    }

    #[test]
    fn forge_1122_has_swoop_and_the_performance_set() {
        let p = run(plan(&fake(), "1.12.2", Loader::Forge)).unwrap();
        assert!(p.swoop.core && p.swoop.full && p.swoop.note.is_none());
        assert_eq!(p.artifact, "mrpack");
        let titles: Vec<&str> = p.mods.iter().map(|m| m.title.as_str()).collect();
        assert!(titles.contains(&"VintageFix"), "{titles:?}");
        // Swoop's own culling is faster than Entity Culling's on 1.12.2 (docs/perf.md).
        assert!(!titles.contains(&"Entity Culling"), "{titles:?}");
        // 1.7.10: Swoop and Core; Angelica and ArchaicFix in place of Swoop's performance modules.
        let c = run(plan(&fake(), "1.7.10", Loader::Forge)).unwrap();
        assert!(c.swoop.core && c.swoop.full);
        let titles: Vec<&str> = c.mods.iter().map(|m| m.title.as_str()).collect();
        assert!(titles.contains(&"Angelica"), "{titles:?}");
        assert!(titles.contains(&"ArchaicFix"), "{titles:?}");
    }

    #[test]
    fn modern_fabric_has_swoop_and_the_performance_set() {
        let p = run(plan(&fake(), "26.4.1", Loader::Fabric)).unwrap();
        assert_eq!(
            p.swoop,
            SwoopInfo {
                core: true,
                full: true,
                note: None
            }
        );
        assert_eq!(p.artifact, "mrpack");
        let titles: Vec<&str> = p.mods.iter().map(|m| m.title.as_str()).collect();
        assert!(titles.contains(&"Sodium"), "{titles:?}");
        assert!(p.files.iter().all(|f| f.path.starts_with("mods/")));
    }

    #[test]
    fn missing_swoop_is_explained() {
        let p = run(plan(&fake(), "1.20.1", Loader::NeoForge)).unwrap();
        assert!(!p.swoop.core && !p.swoop.full);
        assert_eq!(
            p.swoop.note.as_deref(),
            Some("Swoop isn't available for NeoForge 1.20.1 yet")
        );
        // Still a performance pack.
        assert!(!p.files.is_empty());
        let q = run(plan(&fake(), "26.5", Loader::Fabric)).unwrap();
        assert!(q.swoop.note.unwrap().contains("Fabric 26.5"));
        assert!(run(plan(&fake(), "1.20.1", Loader::Vanilla)).is_err());
    }

    #[test]
    fn swoop_info_follows_the_shipped_jars() {
        for (game, loader) in [
            ("1.8.9", Loader::LegacyFabric),
            ("1.8.9", Loader::Forge),
            ("1.12.2", Loader::Forge),
            ("1.11.2", Loader::Forge),
            ("1.10.2", Loader::Forge),
            ("1.9.4", Loader::Forge),
            ("1.20.1", Loader::Fabric),
            ("1.20.1", Loader::Quilt),
            ("1.20.1", Loader::Forge),
            ("1.19.2", Loader::Forge),
            ("1.16.5", Loader::Forge),
            ("26.3", Loader::Forge),
            ("26.4", Loader::NeoForge),
            ("26.4.1", Loader::Fabric),
            ("26.1.2", Loader::NeoForge),
            ("1.21.1", Loader::NeoForge),
            ("1.20.2", Loader::NeoForge),
        ] {
            let a = swoop_info(game, loader);
            assert!(a.core && a.full && a.note.is_none(), "{game} {loader:?}");
        }
        for loader in [Loader::Forge, Loader::LegacyFabric] {
            let a = swoop_info("1.7.10", loader);
            assert!(a.core && a.full && a.note.is_none(), "1.7.10 {loader:?}");
        }
        let a = swoop_info("1.20.1", Loader::NeoForge);
        assert!(!a.core && !a.full);
        assert_eq!(
            a.note.as_deref(),
            Some("Swoop isn't available for NeoForge 1.20.1 yet")
        );
        assert_eq!(
            swoop_info("1.20.1", Loader::Vanilla).note.as_deref(),
            Some("Swoop needs a mod loader")
        );
    }

    #[test]
    fn unavailable_mods_are_listed_not_packed() {
        let f = Fake {
            bumped: None,
            missing: vec!["moreculling"],
        };
        let p = run(plan(&f, "26.4.1", Loader::Fabric)).unwrap();
        let m = p.mods.iter().find(|m| m.title == "More Culling").unwrap();
        assert_eq!(m.state, "unavailable");
        assert!(!p.files.iter().any(|f| f.path.contains("moreculling")));
    }

    #[test]
    fn bytes_are_stable_and_change_with_content() {
        let a = run(plan(&fake(), "26.4.1", Loader::Fabric)).unwrap();
        let b = run(plan(&fake(), "26.4.1", Loader::Fabric)).unwrap();
        assert_eq!(digest(&a, "0.20.1"), digest(&b, "0.20.1"));
        let bumped = Fake {
            bumped: Some("sodium"),
            missing: vec![],
        };
        let c = run(plan(&bumped, "26.4.1", Loader::Fabric)).unwrap();
        assert_ne!(digest(&a, "0.20.1"), digest(&c, "0.20.1"));
        let changes = changes(
            &a.files.iter().map(|f| f.path.clone()).collect::<Vec<_>>(),
            &c,
        );
        assert!(
            changes.iter().any(|c| c.starts_with("Adds Sodium")),
            "{changes:?}"
        );
        assert!(
            changes.iter().any(|c| c.starts_with("Removes sodium-1.0")),
            "{changes:?}"
        );
    }

    #[test]
    fn packs_read_back_as_the_right_loader() {
        let p = run(plan(&fake(), "26.4.1", Loader::Fabric)).unwrap();
        let pack = mrpack::read(mrpack_bytes(&p, "0.20.1", true).unwrap()).unwrap();
        assert_eq!(pack.loader, Some((Loader::Fabric, "0.20.1".into())));
        assert_eq!(pack.files.len(), p.files.len());
        let legacy = run(plan(&fake(), "1.8.9", Loader::LegacyFabric)).unwrap();
        let pack = mrpack::read(mrpack_bytes(&legacy, "0.20.1", false).unwrap()).unwrap();
        assert_eq!(pack.loader.unwrap().0, Loader::LegacyFabric);
        let q = run(plan(&fake(), "1.20.1", Loader::Quilt)).unwrap();
        let pack = mrpack::read(mrpack_bytes(&q, "0.30.2", false).unwrap()).unwrap();
        assert_eq!(pack.loader.unwrap().0, Loader::Quilt);
    }

    /// ModernFix would stop at a warning screen on Forge 1.16.5 and 1.18.2 (no LazyDFU there).
    #[test]
    fn modernfix_warning_is_off_on_old_forge() {
        let dir = std::env::temp_dir().join(format!("swoop-pack-files-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let file = dir.join("config/modernfix-mixins.properties");
        write_default_files(&dir, "1.21.1", Loader::Fabric).unwrap();
        assert!(!file.exists());
        write_default_files(&dir, "1.18.2", Loader::Forge).unwrap();
        let text = std::fs::read_to_string(&file).unwrap();
        assert_eq!(text, "mixin.feature.warn_missing_perf_mods=false\n");
        std::fs::write(&file, "mine").unwrap();
        write_default_files(&dir, "1.18.2", Loader::Forge).unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "mine");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn revision_round_trips_in_the_instance() {
        let mut i = Instance::new("A", "26.4.1", Loader::Fabric);
        assert_eq!(installed_revision(&i), None);
        i.pack = Some(pack_label(7));
        assert_eq!(installed_revision(&i), Some(7));
    }

    #[test]
    fn core_switch_and_layers() {
        use compat::SwoopLayer;
        let dirs = Dirs {
            root: std::env::temp_dir().join(format!("swoop-pack-core-{}", std::process::id())),
        };
        let _ = std::fs::remove_dir_all(&dirs.root);
        let mut swoop = Instance::new("Swoop", "26.4.1", Loader::Fabric);
        swoop.source = Some(SOURCE.into());
        instance::save(&dirs, &swoop).unwrap();
        assert!(set_core(&dirs, "Swoop", false).is_err(), "Swoop needs Core");
        assert_eq!(swoop.swoop_layer(), SwoopLayer::Full);

        let mut pack = Instance::new("Pack", "26.4.1", Loader::Fabric);
        pack.source = Some("modrinth".into());
        instance::save(&dirs, &pack).unwrap();
        assert_eq!(
            pack.swoop_layer(),
            SwoopLayer::Core,
            "modpacks default to Core"
        );
        assert_eq!(
            set_core(&dirs, "Pack", false).unwrap().swoop_layer(),
            SwoopLayer::Off
        );
        assert_eq!(
            set_core(&dirs, "Pack", true).unwrap().swoop_layer(),
            SwoopLayer::Core
        );

        // Forge 1.20.1 has Swoop's Forge build (copied into mods/), and so does Forge 1.12.2
        // (the legacy mod's Forge build); Forge 1.13.1 has none.
        let forge = Instance::new("Forge", "1.20.1", Loader::Forge);
        instance::save(&dirs, &forge).unwrap();
        assert!(set_core(&dirs, "Forge", true).is_ok());
        let forge1122 = Instance::new("Forge1122", "1.12.2", Loader::Forge);
        instance::save(&dirs, &forge1122).unwrap();
        assert!(set_core(&dirs, "Forge1122", true).is_ok());
        let old_forge = Instance::new("OldForge", "1.13.1", Loader::Forge);
        instance::save(&dirs, &old_forge).unwrap();
        assert!(set_core(&dirs, "OldForge", true).is_err());
        // Forge 1.8.9 has the Forge build of the 1.8.9 mod.
        let forge189 = Instance::new("Forge189", "1.8.9", Loader::Forge);
        instance::save(&dirs, &forge189).unwrap();
        assert!(set_core(&dirs, "Forge189", true).is_ok());

        // Older instances keep what they had.
        let old = Instance::new("Old", "1.8.9", Loader::LegacyFabric);
        assert_eq!(old.swoop_layer(), SwoopLayer::Full);

        let mut prefs = crate::prefs::Prefs::default();
        assert_eq!(initial_layer("modrinth", &prefs), Some(SwoopLayer::Core));
        prefs.swoop_core_in_modpacks = Some(false);
        assert_eq!(initial_layer("modrinth", &prefs), Some(SwoopLayer::Off));
        assert_eq!(initial_layer("vanilla", &prefs), Some(SwoopLayer::Off));
        assert_eq!(initial_layer("swoop", &prefs), None);
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn buildable_covers_the_bundled_jars() {
        let b = buildable();
        assert!(b.contains(&("1.8.9".into(), Loader::LegacyFabric)));
        assert!(b.contains(&("26.4".into(), Loader::Fabric)));
        assert!(b.contains(&("26.3".into(), Loader::Quilt)));
        assert!(
            !b.contains(&("26.4".into(), Loader::Quilt)),
            "Quilt has no 26.4"
        );
        assert!(b.contains(&("1.8.9".into(), Loader::Forge)));
        for game in ["1.12.2", "1.11.2", "1.10.2", "1.9.4", "1.7.10"] {
            assert!(b.contains(&(game.into(), Loader::Forge)), "Forge {game}");
        }
        // Modern Forge: a pack for every version a Forge node covers, none where there's no jar.
        for game in ["26.3", "1.21.1", "1.20.1", "1.19.2", "1.18.2", "1.16.5"] {
            assert!(b.contains(&(game.into(), Loader::Forge)), "{game} Forge");
        }
        assert!(b.contains(&("1.21.9".into(), Loader::Forge)));
        assert!(!b.contains(&("1.21.2".into(), Loader::Forge)));
        assert!(b.contains(&("1.8.8".into(), Loader::LegacyFabric)));
        assert!(b.contains(&("1.12.2".into(), Loader::LegacyFabric)));
        assert!(b.contains(&("1.9.4".into(), Loader::LegacyFabric)));
        assert!(b.contains(&("1.7.10".into(), Loader::LegacyFabric)));
        for game in ["1.19.4", "1.19.2", "1.18.2", "1.17.1", "1.16.5", "1.15.2"] {
            assert!(b.contains(&(game.into(), Loader::Fabric)), "{game}");
            assert!(b.contains(&(game.into(), Loader::Quilt)), "{game}");
        }
        // Every version after 1.20.1 a bundled Fabric jar is built for gets a Fabric pack, and a
        // Quilt one up to the newest version Quilt supports.
        for game in compat::swoop_games() {
            if loader::compare_versions(game, "1.20.1") == std::cmp::Ordering::Greater
                && !compat::swoop_jars(game, Loader::Fabric).is_empty()
            {
                assert!(b.contains(&(game.into(), Loader::Fabric)), "{game}");
                let quilt =
                    loader::compare_versions(game, QUILT_NEWEST) != std::cmp::Ordering::Greater;
                assert_eq!(
                    b.contains(&(game.into(), Loader::Quilt)),
                    quilt,
                    "{game} Quilt"
                );
            }
        }
        assert!(b.contains(&("26.3".into(), Loader::Fabric)));
        assert!(b.contains(&("1.21.11".into(), Loader::Quilt)));
        // Older nodes get one pack each, for the node's own version.
        assert!(!b.contains(&("1.19.1".into(), Loader::Fabric)));
        // NeoForge: every version a NeoForge jar covers, none where there's no NeoForge build.
        for game in [
            "26.4", "26.3", "26.1.2", "1.21.9", "1.21.7", "1.21", "1.20.5", "1.20.4", "1.20.2",
        ] {
            assert!(b.contains(&(game.into(), Loader::NeoForge)), "{game}");
        }
        assert!(!b.contains(&("1.20.1".into(), Loader::NeoForge)));
        assert!(!b.contains(&("1.20.3".into(), Loader::NeoForge)));
    }
}
