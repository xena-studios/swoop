//! Moving instances in and out of Swoop.
//!
//! Import (read-only on the other launcher's files; everything is copied):
//! - Prism Launcher and MultiMC instance folders or exported zips (`instance.cfg` +
//!   `mmc-pack.json`), including Prism's Modrinth-managed packs, groups, Java, memory,
//!   JVM arguments, commands, window size, notes and play time.
//! - CurseForge app instances (`minecraftinstance.json`, mods already downloaded) and
//!   CurseForge modpack zips (`manifest.json`: the overrides come across; the mods
//!   themselves need CurseForge's API key, so they're listed for the player instead).
//! - ATLauncher instances (`instance.json`).
//! - The official launcher's profiles (`launcher_profiles.json`): worlds, resource packs,
//!   shader packs, screenshots, servers and options.
//!
//! Export: a Modrinth pack (`.mrpack`, Modrinth files by link, the rest as overrides), a
//! CurseForge modpack zip (`manifest.json`, CurseForge files by project and file id, the rest
//! as overrides) or a Prism/MultiMC zip.

use crate::content;
use crate::instance::{self, Instance};
use crate::profile::{self, ModpackLink};
use crate::{Dirs, Event, Loader, Net, Reporter};
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::io::Write;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Source {
    Prism,
    Multimc,
    Curseforge,
    Atlauncher,
    Official,
}

impl Source {
    pub fn label(self) -> &'static str {
        match self {
            Source::Prism => "Prism Launcher",
            Source::Multimc => "MultiMC",
            Source::Curseforge => "CurseForge",
            Source::Atlauncher => "ATLauncher",
            Source::Official => "Minecraft Launcher",
        }
    }
}

/// Something that can be imported.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Found {
    pub source: Source,
    /// The instance folder (or, for the official launcher, `launcher_profiles.json#<id>`).
    pub path: String,
    pub name: String,
    pub game_version: String,
    pub loader: String,
    pub loader_version: Option<String>,
    pub group: Option<String>,
    /// "Fabulously Optimized 16.0.0-alpha.2 for 26.4"
    pub pack: Option<String>,
}

/// A launcher found on this computer and its importable instances.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Install {
    pub source: Source,
    pub label: String,
    pub root: String,
    pub instances: Vec<Found>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Imported {
    pub instance: Instance,
    /// Things the player should know ("3 CurseForge mods need downloading…").
    pub notes: Vec<String>,
}

// ---------- finding other launchers ----------

/// Other launchers' data folders on this computer, with their instances. Only reads.
pub fn detect() -> Vec<Install> {
    let mut out = Vec::new();
    for (source, root) in default_roots() {
        let instances = match source {
            Source::Prism | Source::Multimc => scan_mmc(&root.join("instances"), source),
            Source::Curseforge => scan_curseforge(&root),
            Source::Atlauncher => scan_atlauncher(&root.join("instances")),
            Source::Official => scan_official(&root),
        };
        if !instances.is_empty() {
            out.push(Install {
                source,
                label: source.label().into(),
                root: root.to_string_lossy().into_owned(),
                instances,
            });
        }
    }
    out
}

fn default_roots() -> Vec<(Source, PathBuf)> {
    let mut out = Vec::new();
    let data = dirs::data_dir();
    let home = dirs::home_dir();
    if let Some(d) = &data {
        out.push((Source::Prism, d.join("PrismLauncher")));
        out.push((Source::Multimc, d.join("MultiMC")));
        out.push((Source::Atlauncher, d.join("ATLauncher")));
        if cfg!(target_os = "macos") {
            out.push((Source::Official, d.join("minecraft")));
        }
    }
    if let Some(h) = &home {
        if cfg!(target_os = "linux") {
            out.push((Source::Official, h.join(".minecraft")));
            out.push((Source::Atlauncher, h.join(".local/share/ATLauncher")));
        }
        out.push((
            Source::Curseforge,
            h.join("Documents/curseforge/minecraft/Instances"),
        ));
        out.push((Source::Curseforge, h.join("curseforge/minecraft/Instances")));
    }
    if cfg!(windows)
        && let Some(appdata) = std::env::var_os("APPDATA")
    {
        out.push((Source::Official, PathBuf::from(appdata).join(".minecraft")));
    }
    out
}

/// Prism / MultiMC `instances/` folder.
pub fn scan_mmc(instances: &Path, source: Source) -> Vec<Found> {
    let groups = mmc_groups(instances);
    let mut out: Vec<Found> = std::fs::read_dir(instances)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().join("instance.cfg").is_file())
        .filter_map(|e| {
            let dir = e.path();
            let cfg = read_cfg(&dir.join("instance.cfg")).ok()?;
            let (game, loader, loader_version) = mmc_components(&dir, &cfg)?;
            let folder = e.file_name().to_string_lossy().into_owned();
            Some(Found {
                source,
                path: dir.to_string_lossy().into_owned(),
                name: cfg.get("name").cloned().unwrap_or_else(|| folder.clone()),
                game_version: game,
                loader: loader.slug().into(),
                loader_version,
                group: groups.get(&folder).cloned(),
                pack: managed_pack_label(&cfg),
            })
        })
        .collect();
    out.sort_by_key(|f| f.name.to_lowercase());
    out
}

pub fn scan_curseforge(instances: &Path) -> Vec<Found> {
    std::fs::read_dir(instances)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let dir = e.path();
            let info: CfInstance =
                serde_json::from_slice(&std::fs::read(dir.join("minecraftinstance.json")).ok()?)
                    .ok()?;
            let (game, loader, lv) = cf_loader(&info);
            Some(Found {
                source: Source::Curseforge,
                path: dir.to_string_lossy().into_owned(),
                name: info
                    .name
                    .clone()
                    .unwrap_or_else(|| e.file_name().to_string_lossy().into_owned()),
                game_version: game,
                loader: loader.slug().into(),
                loader_version: lv,
                group: None,
                pack: info.installed_modpack.as_ref().and_then(|p| p.name.clone()),
            })
        })
        .collect()
}

pub fn scan_atlauncher(instances: &Path) -> Vec<Found> {
    std::fs::read_dir(instances)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let dir = e.path();
            let info: AtlInstance =
                serde_json::from_slice(&std::fs::read(dir.join("instance.json")).ok()?).ok()?;
            let (loader, lv) = atl_loader(&info);
            Some(Found {
                source: Source::Atlauncher,
                path: dir.to_string_lossy().into_owned(),
                name: info
                    .launcher
                    .name
                    .clone()
                    .unwrap_or_else(|| e.file_name().to_string_lossy().into_owned()),
                game_version: info.id.clone(),
                loader: loader.slug().into(),
                loader_version: lv,
                group: None,
                pack: info.launcher.pack.clone(),
            })
        })
        .collect()
}

pub fn scan_official(root: &Path) -> Vec<Found> {
    let Ok(bytes) = std::fs::read(root.join("launcher_profiles.json")) else {
        return Vec::new();
    };
    let Ok(file) = serde_json::from_slice::<OfficialProfiles>(&bytes) else {
        return Vec::new();
    };
    let mut out: Vec<Found> = file
        .profiles
        .into_iter()
        .filter_map(|(id, p)| {
            let version = p.last_version_id.clone()?;
            if version == "latest-snapshot" {
                return None;
            }
            let (game, loader, lv) = parse_official_version(&version);
            let name = p
                .name
                .clone()
                .filter(|n| !n.trim().is_empty())
                .unwrap_or_else(|| match p.kind.as_deref() {
                    Some("latest-release") => "Latest release".into(),
                    _ => game.clone(),
                });
            Some(Found {
                source: Source::Official,
                path: format!("{}#{id}", root.join("launcher_profiles.json").display()),
                name,
                game_version: game,
                loader: loader.slug().into(),
                loader_version: lv,
                group: None,
                pack: None,
            })
        })
        .collect();
    out.sort_by(|a, b| a.name.cmp(&b.name));
    out
}

// ---------- importing ----------

/// Import one found instance. `name` overrides the instance name (it must be free).
pub async fn import(
    net: &Net,
    dirs: &Dirs,
    found: &Found,
    name: Option<&str>,
    report: &Reporter,
) -> Result<Imported> {
    match found.source {
        Source::Prism | Source::Multimc => import_mmc(dirs, Path::new(&found.path), name, report),
        Source::Curseforge => import_curseforge_dir(dirs, Path::new(&found.path), name, report),
        Source::Atlauncher => import_atlauncher(dirs, Path::new(&found.path), name, report),
        Source::Official => import_official(net, dirs, found, name, report).await,
    }
}

/// Import a zip: a Prism/MultiMC export or a CurseForge modpack. (`.mrpack` files go
/// through the creator.) A CurseForge modpack installs like one from the creator: its
/// mods through CurseForge, its overrides kept inside the instance.
pub async fn import_zip(
    net: &Net,
    dirs: &Dirs,
    zip: &Path,
    name: Option<&str>,
    report: &Reporter,
) -> Result<Imported> {
    if is_curseforge_pack(zip) {
        let bytes = std::fs::read(zip).with_context(|| format!("reading {}", zip.display()))?;
        let resolved = crate::modpacks::curseforge::from_zip(net, dirs, bytes, report).await?;
        let instance = crate::modpacks::install_new(net, dirs, &resolved, name, report).await?;
        return Ok(Imported {
            instance,
            notes: resolved.notes,
        });
    }
    // A folder of its own: two imports at once never share one.
    let tmp = crate::net::unique_sibling(&dirs.root.join("cache").join("import"), "tmp");
    let _ = std::fs::remove_dir_all(&tmp);
    let result = unzip_safe(zip, &tmp).and_then(|()| {
        // Prism exports put the instance in a folder of its own; MultiMC sometimes not.
        let dir = find_dir_with(&tmp, "instance.cfg").context(
            "this zip isn't a Prism, MultiMC or CurseForge export (no instance.cfg or manifest.json)",
        )?;
        import_mmc(dirs, &dir, name, report)
    });
    let _ = std::fs::remove_dir_all(&tmp);
    result
}

/// A zip with CurseForge's `manifest.json` at its root.
fn is_curseforge_pack(zip: &Path) -> bool {
    std::fs::File::open(zip)
        .ok()
        .and_then(|f| zip::ZipArchive::new(f).ok())
        .is_some_and(|mut z| z.by_name("manifest.json").is_ok())
}

/// After `instance::create`: a copy that fails part-way leaves no half-made instance.
fn or_remove<T>(dirs: &Dirs, inst: &Instance, result: Result<T>) -> Result<T> {
    if result.is_err() {
        let _ = std::fs::remove_dir_all(inst.dir(dirs));
    }
    result
}

/// Prism / MultiMC instance folder.
pub fn import_mmc(
    dirs: &Dirs,
    dir: &Path,
    name: Option<&str>,
    report: &Reporter,
) -> Result<Imported> {
    let cfg = read_cfg(&dir.join("instance.cfg"))?;
    let (game, loader, loader_version) =
        mmc_components(dir, &cfg).context("couldn't tell this instance's Minecraft version")?;
    let mut notes = Vec::new();
    let wanted = name
        .map(String::from)
        .or_else(|| cfg.get("name").cloned())
        .unwrap_or_else(|| {
            dir.file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned()
        });
    let mut inst = Instance::new(&free_name(dirs, &wanted), &game, loader);
    inst.loader_version = loader_version;

    let flag = |k: &str| cfg.get(k).is_some_and(|v| v == "true");
    let mut memory_set = false;
    let num = |k: &str| cfg.get(k).and_then(|v| v.trim().parse::<u32>().ok());
    // Prism writes overrides with an `Override…` switch; values without it are inherited
    // from Prism's global settings, which we don't copy.
    if (flag("OverrideMemory") || !cfg.contains_key("OverrideMemory"))
        && let Some(max) = num("MaxMemAlloc").filter(|m| *m >= 512)
    {
        inst.memory_mb = max;
        inst.profile.launch.memory_min_mb = num("MinMemAlloc").filter(|m| *m >= 256 && *m <= max);
        memory_set = true;
    }
    if flag("OverrideJavaArgs")
        && let Some(args) = cfg.get("JvmArgs").filter(|a| !a.trim().is_empty())
    {
        inst.jvm_args = crate::hooks::split_args(args).unwrap_or_default();
    }
    if flag("OverrideJavaLocation")
        && let Some(java) = cfg.get("JavaPath").filter(|p| !p.trim().is_empty())
    {
        if Path::new(java).is_file() {
            inst.profile.launch.java_path = Some(java.clone());
            notes.push(format!("Uses the same Java as before: {java}"));
        } else {
            notes.push(format!(
                "The Java this instance used isn't there any more ({java}), so Swoop picks one."
            ));
        }
    }
    if flag("OverrideCommands") {
        let o = &mut inst.profile.launch;
        o.wrapper = cfg
            .get("WrapperCommand")
            .filter(|c| !c.trim().is_empty())
            .cloned();
        o.pre_launch = cfg
            .get("PreLaunchCommand")
            .filter(|c| !c.trim().is_empty())
            .cloned();
        o.post_exit = cfg
            .get("PostExitCommand")
            .filter(|c| !c.trim().is_empty())
            .cloned();
        if o.runs_commands() {
            notes.push("This instance runs its own commands when it starts or stops. Swoop asks before running them.".into());
        }
    }
    if flag("OverrideWindow") {
        inst.profile.launch.window_width = num("MinecraftWinWidth");
        inst.profile.launch.window_height = num("MinecraftWinHeight");
        inst.profile.launch.fullscreen = flag("LaunchMaximized");
    }
    inst.profile.notes = cfg.get("notes").filter(|n| !n.trim().is_empty()).cloned();
    inst.profile.play_time_secs = cfg
        .get("totalTimePlayed")
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    inst.profile.last_played = cfg
        .get("lastLaunchTime")
        .and_then(|v| v.parse::<u64>().ok())
        .filter(|ms| *ms > 0)
        .map(|ms| ms / 1000);
    let folder = dir
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    if let Some(parent) = dir.parent() {
        inst.profile.group = mmc_groups(parent).get(&folder).cloned();
    }
    inst.icon = mmc_icon(dir, cfg.get("iconKey"));

    let managed =
        cfg.get("ManagedPackType").is_some_and(|t| t == "modrinth") && flag("ManagedPack");
    if managed
        && let (Some(project), Some(version)) =
            (cfg.get("ManagedPackID"), cfg.get("ManagedPackVersionID"))
    {
        let title = cfg.get("ManagedPackName").cloned().unwrap_or_default();
        let version_name = cfg
            .get("ManagedPackVersionName")
            .cloned()
            .unwrap_or_default();
        inst.pack = Some(format!("{title} {version_name}").trim().to_string());
        inst.profile.modpack = Some(ModpackLink {
            provider: None,
            project_id: project.clone(),
            version_id: version.clone(),
            title,
            version_number: version_name,
        });
        notes.push("Linked to its Modrinth modpack, so Swoop can update it.".into());
    } else if let Some(label) = managed_pack_label(&cfg) {
        inst.pack = Some(label);
    }

    // The game files.
    let game_dir = [".minecraft", "minecraft"]
        .iter()
        .map(|d| dir.join(d))
        .find(|d| d.is_dir());
    // Memory wasn't set on the instance (Prism's own default applied): use Swoop's advice
    // for this version and the number of mods it has.
    if !memory_set {
        let mods = game_dir
            .as_ref()
            .and_then(|g| std::fs::read_dir(g.join("mods")).ok())
            .map_or(0, |d| {
                d.flatten()
                    .filter(|e| e.file_name().to_string_lossy().ends_with(".jar"))
                    .count()
            });
        let workload = crate::jvm::Workload::for_game(&game, (mods > 10).then_some(mods));
        inst.memory_mb = crate::jvm::advise(crate::jvm::system_memory_mb(), workload).recommended;
    }
    instance::create(dirs, &inst)?;
    let target = inst.dir(dirs);
    if let Some(src) = game_dir {
        report(Event::Stage(format!("Copying {}", inst.name)));
        let copied = profile::copy_tree(&src, &target, &keep_game_file);
        or_remove(dirs, &inst, copied)?;
    }
    // Remember which files the managed pack installed, so updating it later cleans up.
    if managed && let Ok(index) = std::fs::read(dir.join("mrpack/modrinth.index.json")) {
        adopt_pack_files(&target, &index);
    }
    Ok(Imported {
        instance: inst,
        notes,
    })
}

/// Files never worth copying from another launcher's game folder.
fn keep_game_file(rel: &Path) -> bool {
    let first = rel
        .components()
        .next()
        .map(|c| c.as_os_str().to_string_lossy().into_owned());
    !matches!(
        first.as_deref(),
        // Fabric's remapped-jar cache (rebuilt on start), logs and crash reports (old).
        Some(".fabric" | ".cache" | "logs" | "crash-reports" | "debug")
    ) && !crate::mrpack::is_swoop_file(rel)
        && rel
            .file_name()
            .is_none_or(|n| !n.eq_ignore_ascii_case("session.lock"))
}

fn adopt_pack_files(target: &Path, index_json: &[u8]) {
    #[derive(Deserialize)]
    struct Index {
        #[serde(default)]
        files: Vec<IndexFile>,
    }
    #[derive(Deserialize)]
    struct IndexFile {
        path: String,
        #[serde(default)]
        downloads: Vec<String>,
    }
    if let Ok(index) = serde_json::from_slice::<Index>(index_json) {
        let ours: Vec<IndexFile> = index
            .files
            .into_iter()
            .filter(|f| crate::mrpack::pack_path(&f.path).is_ok())
            .collect();
        let ids: BTreeMap<String, String> = ours
            .iter()
            .map(|f| {
                let url = f.downloads.first().map(String::as_str).unwrap_or("");
                (f.path.clone(), crate::mrpack::identity(&f.path, url))
            })
            .collect();
        let files: Vec<String> = ours.into_iter().map(|f| f.path).collect();
        let state = serde_json::json!({ "sha1": "", "files": files, "ids": ids });
        let _ = crate::net::write_atomic(
            &target.join(".swoop-pack.json"),
            state.to_string().as_bytes(),
        );
    }
}

fn import_curseforge_dir(
    dirs: &Dirs,
    dir: &Path,
    name: Option<&str>,
    report: &Reporter,
) -> Result<Imported> {
    let info: CfInstance =
        serde_json::from_slice(&std::fs::read(dir.join("minecraftinstance.json"))?)
            .context("reading minecraftinstance.json")?;
    let (game, loader, lv) = cf_loader(&info);
    let wanted = name
        .map(String::from)
        .or(info.name.clone())
        .unwrap_or_else(|| "CurseForge".into());
    let mut inst = Instance::new(&free_name(dirs, &wanted), &game, loader);
    inst.loader_version = lv;
    inst.pack = info.installed_modpack.as_ref().and_then(|p| p.name.clone());
    instance::create(dirs, &inst)?;
    report(Event::Stage(format!("Copying {}", inst.name)));
    let copied = profile::copy_tree(dir, &inst.dir(dirs), &|rel| {
        keep_game_file(rel)
            && !matches!(
                rel.to_str(),
                Some("minecraftinstance.json" | "profileImage.png" | "manifest.json")
            )
    });
    or_remove(dirs, &inst, copied)?;
    Ok(Imported {
        instance: inst,
        notes: Vec::new(),
    })
}

fn import_atlauncher(
    dirs: &Dirs,
    dir: &Path,
    name: Option<&str>,
    report: &Reporter,
) -> Result<Imported> {
    let info: AtlInstance = serde_json::from_slice(&std::fs::read(dir.join("instance.json"))?)
        .context("reading ATLauncher's instance.json")?;
    let (loader, lv) = atl_loader(&info);
    let wanted = name
        .map(String::from)
        .or(info.launcher.name.clone())
        .unwrap_or_else(|| "ATLauncher".into());
    let mut inst = Instance::new(&free_name(dirs, &wanted), &info.id, loader);
    inst.loader_version = lv;
    inst.pack = info.launcher.pack.clone();
    if let Some(mb) = info.launcher.maximum_memory.filter(|m| *m >= 512) {
        inst.memory_mb = mb;
    }
    instance::create(dirs, &inst)?;
    report(Event::Stage(format!("Copying {}", inst.name)));
    let copied = profile::copy_tree(dir, &inst.dir(dirs), &|rel| {
        keep_game_file(rel) && !matches!(rel.to_str(), Some("instance.json" | "disabledmods"))
    });
    or_remove(dirs, &inst, copied)?;
    Ok(Imported {
        instance: inst,
        notes: Vec::new(),
    })
}

async fn import_official(
    net: &Net,
    dirs: &Dirs,
    found: &Found,
    name: Option<&str>,
    report: &Reporter,
) -> Result<Imported> {
    let (file, id) = found
        .path
        .rsplit_once('#')
        .context("not a launcher profile")?;
    let root = Path::new(file).parent().context("no launcher folder")?;
    let profiles: OfficialProfiles = serde_json::from_slice(&std::fs::read(file)?)?;
    let p = profiles.profiles.get(id).context("that profile is gone")?;
    let mut game = found.game_version.clone();
    if game == "latest-release" {
        let manifest: crate::version::Manifest = net.json(crate::version::MANIFEST_URL).await?;
        game = manifest
            .versions
            .iter()
            .find(|v| v.kind == "release")
            .map(|v| v.id.clone())
            .context("couldn't find the latest release")?;
    }
    let loader = Loader::parse(&found.loader).unwrap_or(Loader::Vanilla);
    let mut inst = Instance::new(&free_name(dirs, name.unwrap_or(&found.name)), &game, loader);
    inst.loader_version = found.loader_version.clone();
    if let Some(args) = p.java_args.as_deref().filter(|a| !a.trim().is_empty()) {
        // Keep only the player's extras; the launcher's own -Xmx etc. are Swoop's job.
        let parts = crate::hooks::split_args(args).unwrap_or_default();
        if let Some(mb) = parts.iter().find_map(|a| parse_xmx(a)) {
            inst.memory_mb = mb;
        }
        inst.jvm_args = parts
            .into_iter()
            .filter(|a| parse_xmx(a).is_none() && !a.starts_with("-Xmn") && !a.starts_with("-XX:"))
            .collect();
    }
    instance::create(dirs, &inst)?;
    let game_dir = p
        .game_dir
        .as_deref()
        .map(PathBuf::from)
        .unwrap_or_else(|| root.to_path_buf());
    // The shared .minecraft folder holds every version's mods; only a profile's own game
    // folder is safe to take mods from.
    let own_dir = p.game_dir.is_some();
    report(Event::Stage(format!("Copying {}", inst.name)));
    let target = inst.dir(dirs);
    let mut wanted: Vec<&str> = vec![
        "saves",
        "resourcepacks",
        "shaderpacks",
        "screenshots",
        "options.txt",
        "servers.dat",
    ];
    if own_dir && loader != Loader::Vanilla {
        wanted.extend(["mods", "config"]);
    }
    let copied = wanted.into_iter().try_for_each(|item| {
        let from = game_dir.join(item);
        if from.is_dir() {
            profile::copy_tree(&from, &target.join(item), &|rel| {
                keep_game_file(&Path::new(item).join(rel))
            })?;
        } else if from.is_file() {
            std::fs::copy(&from, target.join(item))?;
        }
        Ok(())
    });
    or_remove(dirs, &inst, copied)?;
    Ok(Imported {
        instance: inst,
        notes: Vec::new(),
    })
}

fn parse_xmx(a: &str) -> Option<u32> {
    let v = a.strip_prefix("-Xmx")?;
    let (n, unit) = v.split_at(v.find(|c: char| !c.is_ascii_digit()).unwrap_or(v.len()));
    let n: u32 = n.parse().ok()?;
    match unit.to_ascii_lowercase().as_str() {
        "g" => Some(n * 1024),
        "m" => Some(n),
        _ => None,
    }
}

// ---------- exporting ----------

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ExportItem {
    /// Top-level path in the instance folder ("config", "options.txt").
    pub path: String,
    /// Selected unless the player changes it.
    pub default: bool,
}

/// What can go in an export's overrides, with Swoop's suggestion of what to include.
pub fn export_items(dirs: &Dirs, inst: &Instance) -> Vec<ExportItem> {
    let dir = inst.dir(dirs);
    let skip = [
        "instance.json",
        "swoop-content.json",
        ".swoop-pack.json",
        crate::mrpack::STAGE,
        "logs",
        "crash-reports",
        "backups",
        ".fabric",
        ".cache",
        "swoop",
        "usercache.json",
        "usernamecache.json",
        "command_history.txt",
        "debug",
        "downloads",
    ];
    let mut out: Vec<ExportItem> = std::fs::read_dir(&dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|n| !skip.contains(&n.as_str()))
        .map(|path| ExportItem {
            // `components`: Swoop's own version changes (components.rs), which other
            // launchers don't read.
            default: !matches!(
                path.as_str(),
                "saves" | "screenshots" | "servers.dat" | "servers.dat_old" | "components"
            ),
            path,
        })
        .collect();
    out.sort_by(|a, b| a.path.cmp(&b.path));
    out
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OutIndex {
    format_version: u32,
    game: &'static str,
    version_id: String,
    name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    summary: Option<String>,
    files: Vec<OutFile>,
    dependencies: BTreeMap<String, String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OutFile {
    path: String,
    hashes: BTreeMap<&'static str, String>,
    downloads: Vec<String>,
    file_size: u64,
}

/// Export as a Modrinth pack. Content Swoop installed from Modrinth is linked (players
/// download it from Modrinth); everything else selected goes in as overrides.
pub async fn export_mrpack(
    net: &Net,
    dirs: &Dirs,
    inst: &Instance,
    include: &[String],
    version: &str,
    out: &Path,
) -> Result<Vec<String>> {
    let dir = inst.dir(dirs);
    let mut notes = Vec::new();
    let loader = inst.loader();
    let loader_version = match &inst.loader_version {
        Some(v) => Some(v.clone()),
        None if loader != Loader::Vanilla => {
            Some(crate::loader::default_build(net, loader, &inst.game_version).await?)
        }
        None => None,
    };
    let mut deps = BTreeMap::from([("minecraft".to_string(), inst.game_version.clone())]);
    if let Some(lv) = loader_version {
        let key = match loader {
            Loader::Fabric => "fabric-loader",
            Loader::LegacyFabric => {
                notes.push("Modrinth packs have no Legacy Fabric entry, so other launchers will see this as Fabric.".into());
                "fabric-loader"
            }
            Loader::Quilt => "quilt-loader",
            Loader::Forge => "forge",
            Loader::NeoForge => "neoforge",
            Loader::Ornithe | Loader::Babric => {
                notes.push(format!(
                    "Modrinth packs have no {} entry, so other launchers will see this as Fabric.",
                    loader.name()
                ));
                "fabric-loader"
            }
            Loader::LiteLoader => {
                notes.push("Modrinth packs have no LiteLoader entry, so other launchers will need it added by hand.".into());
                ""
            }
            Loader::Vanilla => unreachable!(),
        };
        if !key.is_empty() {
            deps.insert(key.into(), lv);
        }
    }

    // Linked files: everything in mods/, resourcepacks/ and shaderpacks/ that Modrinth
    // knows by hash, with Modrinth's own download URL (file names on disk can differ).
    let mut candidates: Vec<(String, String)> = Vec::new(); // (relative path, sha1)
    for folder in ["mods", "resourcepacks", "shaderpacks"] {
        for e in std::fs::read_dir(dir.join(folder))
            .into_iter()
            .flatten()
            .flatten()
        {
            let name = e.file_name().to_string_lossy().into_owned();
            if !e.file_type().is_ok_and(|t| t.is_file()) || name.ends_with(".disabled") {
                continue;
            }
            if let Ok(bytes) = std::fs::read(e.path()) {
                candidates.push((format!("{folder}/{name}"), crate::net::sha1_hex(&bytes)));
            }
        }
    }
    let sha1s: Vec<String> = candidates.iter().map(|(_, h)| h.clone()).collect();
    let mut links = HashMap::new();
    match content::Modrinth::new(net).by_hashes(&sha1s).await {
        Ok(found) => {
            for (rel, sha1) in &candidates {
                let Some(file) = found
                    .get(sha1)
                    .and_then(|v| v.files.iter().find(|f| f.hashes.get("sha1") == Some(sha1)))
                else {
                    continue;
                };
                links.insert(
                    rel.clone(),
                    Link {
                        url: file.url.clone(),
                        sha1: sha1.clone(),
                        sha512: file.hashes.get("sha512").cloned(),
                    },
                );
            }
        }
        Err(_) => notes.push(
            "Modrinth couldn't be reached, so every file went into the pack itself instead of being linked.".into(),
        ),
    }
    write_mrpack(&dir, inst, include, version, out, deps, &links)?;
    Ok(notes)
}

/// A file players download from Modrinth instead of getting it inside the pack.
#[derive(Debug, Clone)]
pub struct Link {
    pub url: String,
    pub sha1: String,
    pub sha512: Option<String>,
}

/// Write the .mrpack: `links` (relative path → Modrinth file) go in the index, the rest of
/// `include` goes in as overrides.
pub fn write_mrpack(
    dir: &Path,
    inst: &Instance,
    include: &[String],
    version: &str,
    out: &Path,
    deps: BTreeMap<String, String>,
    links: &HashMap<String, Link>,
) -> Result<()> {
    let mut files = Vec::new();
    for (rel, link) in links {
        let bytes = std::fs::read(dir.join(rel))?;
        files.push(OutFile {
            path: rel.clone(),
            hashes: BTreeMap::from([
                ("sha1", link.sha1.clone()),
                (
                    "sha512",
                    link.sha512.clone().unwrap_or_else(|| sha512_hex(&bytes)),
                ),
            ]),
            downloads: vec![link.url.clone()],
            file_size: bytes.len() as u64,
        });
    }
    files.sort_by(|a, b| a.path.cmp(&b.path));
    let index = OutIndex {
        format_version: 1,
        game: "minecraft",
        version_id: version.trim().to_string(),
        name: inst.name.clone(),
        summary: inst.profile.notes.clone(),
        files,
        dependencies: deps,
    };
    let tmp = out.with_extension("mrpack.part");
    if let Some(p) = out.parent() {
        std::fs::create_dir_all(p)?;
    }
    let mut zip = zip::ZipWriter::new(std::fs::File::create(&tmp)?);
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .large_file(true);
    zip.start_file("modrinth.index.json", opts)?;
    zip.write_all(&serde_json::to_vec_pretty(&index)?)?;
    for item in include {
        let item = crate::gamefiles::safe_name(item)?;
        walk_files(&dir.join(item), &mut |p| {
            let rel = p
                .strip_prefix(dir)
                .unwrap_or(p)
                .to_string_lossy()
                .replace('\\', "/");
            if links.contains_key(&rel)
                || rel.ends_with(".disabled")
                || rel.ends_with("session.lock")
            {
                return Ok(());
            }
            zip.start_file(format!("overrides/{rel}"), opts)?;
            std::io::copy(&mut std::fs::File::open(p)?, &mut zip)?;
            Ok(())
        })?;
    }
    zip.finish()?.flush()?;
    std::fs::rename(&tmp, out)?;
    Ok(())
}

/// Export as a Prism Launcher / MultiMC zip.
pub fn export_prism(dirs: &Dirs, inst: &Instance, include: &[String], out: &Path) -> Result<()> {
    let dir = inst.dir(dirs);
    let folder = inst.name.clone();
    let tmp = out.with_extension("zip.part");
    if let Some(p) = out.parent() {
        std::fs::create_dir_all(p)?;
    }
    let mut zip = zip::ZipWriter::new(std::fs::File::create(&tmp)?);
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .large_file(true);

    let o = &inst.profile.launch;
    let mut cfg = vec![
        "[General]".to_string(),
        "ConfigVersion=1.3".into(),
        "InstanceType=OneSix".into(),
        format!("name={}", inst.name),
        format!(
            "iconKey={}",
            if inst.icon.as_deref().is_some_and(|i| i.starts_with("data:")) {
                "default"
            } else {
                "grass"
            }
        ),
        "OverrideMemory=true".into(),
        format!("MaxMemAlloc={}", inst.memory_mb),
        format!("MinMemAlloc={}", o.memory_min_mb.unwrap_or(512)),
        format!("totalTimePlayed={}", inst.profile.play_time_secs),
    ];
    if !inst.jvm_args.is_empty() {
        cfg.push("OverrideJavaArgs=true".into());
        cfg.push(format!("JvmArgs={}", inst.jvm_args.join(" ")));
    }
    if let Some(notes) = &inst.profile.notes {
        cfg.push(format!("notes={}", notes.replace('\n', "\\n")));
    }
    if let Some(m) = &inst.profile.modpack {
        cfg.extend([
            "ManagedPack=true".into(),
            "ManagedPackType=modrinth".into(),
            format!("ManagedPackID={}", m.project_id),
            format!("ManagedPackVersionID={}", m.version_id),
            format!("ManagedPackName={}", m.title),
            format!("ManagedPackVersionName={}", m.version_number),
        ]);
    }
    zip.start_file(format!("{folder}/instance.cfg"), opts)?;
    zip.write_all((cfg.join("\n") + "\n").as_bytes())?;

    let mut components = vec![
        serde_json::json!({"uid": "net.minecraft", "version": inst.game_version, "important": true}),
    ];
    if let Some(lv) = &inst.loader_version {
        let (uids, intermediary): (&[&str], Option<&str>) = match inst.loader() {
            Loader::Fabric => (
                &["net.fabricmc.fabric-loader"],
                Some("net.fabricmc.intermediary"),
            ),
            Loader::LegacyFabric => (
                &["net.fabricmc.fabric-loader"],
                Some("net.legacyfabric.intermediary"),
            ),
            Loader::Quilt => (
                &["org.quiltmc.quilt-loader"],
                Some("net.fabricmc.intermediary"),
            ),
            Loader::Forge => (&["net.minecraftforge"], None),
            Loader::NeoForge => (&["net.neoforged"], None),
            // Their names for the game's code come from their own server, in a patch (below).
            Loader::Ornithe | Loader::Babric => (
                &["net.fabricmc.fabric-loader"],
                Some("net.fabricmc.intermediary"),
            ),
            Loader::LiteLoader => (&["com.mumfrey.liteloader"], None),
            Loader::Vanilla => (&[], None),
        };
        if let Some(i) = intermediary {
            components.push(
                serde_json::json!({"uid": i, "version": inst.game_version, "dependencyOnly": true}),
            );
        }
        for uid in uids {
            // Forge's Maven version is "<game>-<forge>"; Prism wants just the Forge part.
            let v = lv
                .strip_prefix(&format!("{}-", inst.game_version))
                .unwrap_or(lv);
            components.push(serde_json::json!({"uid": uid, "version": v}));
        }
    }
    zip.start_file(format!("{folder}/mmc-pack.json"), opts)?;
    zip.write_all(&serde_json::to_vec_pretty(
        &serde_json::json!({"formatVersion": 1, "components": components}),
    )?)?;
    if let Some(patch) = intermediary_patch(inst.loader(), &inst.game_version, &dir) {
        zip.start_file(format!("{folder}/{INTERMEDIARY_PATCH}"), opts)?;
        zip.write_all(&serde_json::to_vec_pretty(&patch)?)?;
    }

    for item in include {
        let item = crate::gamefiles::safe_name(item)?;
        walk_files(&dir.join(item), &mut |p| {
            let rel = p
                .strip_prefix(&dir)
                .unwrap_or(p)
                .to_string_lossy()
                .replace('\\', "/");
            if rel.ends_with("session.lock") {
                return Ok(());
            }
            zip.start_file(format!("{folder}/.minecraft/{rel}"), opts)?;
            std::io::copy(&mut std::fs::File::open(p)?, &mut zip)?;
            Ok(())
        })?;
    }
    zip.finish()?.flush()?;
    std::fs::rename(&tmp, out)?;
    Ok(())
}

/// Where a MultiMC-style instance replaces Fabric's names for the game's code with others.
const INTERMEDIARY_PATCH: &str = "patches/net.fabricmc.intermediary.json";

/// Ornithe's and Babric's own names, the way their instances for MultiMC and Prism ship them.
fn intermediary_patch(loader: Loader, game: &str, dir: &Path) -> Option<serde_json::Value> {
    let (name, url) = match loader {
        Loader::Ornithe => (
            match crate::loader::ornithe_generation(dir) {
                1 => format!("net.ornithemc:calamus-intermediary:{game}"),
                n => format!("net.ornithemc:calamus-intermediary-gen{n}:{game}"),
            },
            "https://maven.ornithemc.net/releases/",
        ),
        Loader::Babric => (
            format!("babric:intermediary-upstream:{game}"),
            "https://maven.glass-launcher.net/babric/",
        ),
        _ => return None,
    };
    Some(serde_json::json!({
        "formatVersion": 1,
        "name": "Intermediary Mappings",
        "uid": "net.fabricmc.intermediary",
        "version": game,
        "libraries": [{"name": name, "url": url}],
    }))
}

/// The export's note when no route to CurseForge's API works.
const UNREACHABLE_NOTE: &str = "CurseForge can't be reached right now, so every file went into the pack itself instead of being linked.";

/// A file CurseForge has: referenced in the manifest by project and file id.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CfLink {
    pub project: u64,
    pub file: u64,
}

/// Export as a CurseForge modpack zip (`manifest.json` + `overrides/`). Mods, resource packs
/// and shaders CurseForge knows (matched by its file fingerprint through CurseForge's API: Swoop's
/// proxy or the player's own key) are referenced by project and file id; everything else selected
/// goes in the overrides.
pub async fn export_curseforge(
    net: &Net,
    dirs: &Dirs,
    inst: &Instance,
    include: &[String],
    version: &str,
    out: &Path,
) -> Result<Vec<String>> {
    let dir = inst.dir(dirs);
    let mut notes = Vec::new();
    let loader = inst.loader();
    let loader_version = match &inst.loader_version {
        Some(v) => Some(v.clone()),
        None if loader != Loader::Vanilla => {
            Some(crate::loader::default_build(net, loader, &inst.game_version).await?)
        }
        None => None,
    };
    if loader == Loader::LegacyFabric {
        notes.push(
            "CurseForge has no Legacy Fabric, so other launchers will see this as Fabric.".into(),
        );
    }
    if matches!(loader, Loader::Ornithe | Loader::Babric) {
        notes.push(format!(
            "CurseForge has no {}, so other launchers will see this as Fabric.",
            loader.name()
        ));
    }
    if loader == Loader::LiteLoader {
        notes.push(
            "CurseForge packs can't name LiteLoader, so other launchers will need it added by hand."
                .into(),
        );
    }
    let mut links = HashMap::new();
    let access = crate::modpacks::curseforge::access(dirs);
    if !access.available() {
        notes.push(UNREACHABLE_NOTE.into());
    } else {
        let mut candidates: Vec<(String, u32)> = Vec::new();
        for (rel, path) in linkable_files(&dir) {
            if let Ok(bytes) = std::fs::read(&path) {
                candidates.push((rel, crate::modpacks::curseforge::fingerprint(&bytes)));
            }
        }
        let prints: Vec<u32> = candidates.iter().map(|(_, f)| *f).collect();
        match crate::modpacks::curseforge::match_fingerprints(net, &access, &prints).await {
                Ok(found) => {
                    for (rel, print) in candidates {
                        if let Some((project, file)) = found.get(&print) {
                            links.insert(
                                rel,
                                CfLink {
                                    project: *project,
                                    file: *file,
                                },
                            );
                        }
                    }
                }
                Err(e) if crate::modpacks::curseforge::unreachable(&e) => {
                    notes.push(UNREACHABLE_NOTE.into());
                }
                Err(e) => notes.push(format!(
                    "CurseForge couldn't be asked which files it has ({e}), so every file went into the pack itself."
                )),
            }
    }
    write_curseforge(
        &dir,
        inst,
        include,
        version,
        out,
        loader_version.as_deref(),
        &links,
    )?;
    if !links.is_empty() {
        notes.push(format!("{} files are linked to CurseForge.", links.len()));
    }
    Ok(notes)
}

/// Files in mods/, resourcepacks/ and shaderpacks/ that a pack could link instead of carrying.
fn linkable_files(dir: &Path) -> Vec<(String, PathBuf)> {
    let mut out = Vec::new();
    for folder in ["mods", "resourcepacks", "shaderpacks"] {
        for e in std::fs::read_dir(dir.join(folder))
            .into_iter()
            .flatten()
            .flatten()
        {
            let name = e.file_name().to_string_lossy().into_owned();
            if e.file_type().is_ok_and(|t| t.is_file()) && !name.ends_with(".disabled") {
                out.push((format!("{folder}/{name}"), e.path()));
            }
        }
    }
    out
}

/// CurseForge's loader id: `forge-47.2.0`, `neoforge-21.1.1`, `fabric-0.16.0`, `quilt-0.26.0`.
fn cf_loader_id(inst: &Instance, loader_version: Option<&str>) -> Option<String> {
    let v = loader_version?;
    let v = v
        .strip_prefix(&format!("{}-", inst.game_version))
        .unwrap_or(v);
    let prefix = match inst.loader() {
        Loader::Forge => "forge",
        Loader::NeoForge => "neoforge",
        Loader::Fabric | Loader::LegacyFabric | Loader::Ornithe | Loader::Babric => "fabric",
        Loader::Quilt => "quilt",
        Loader::Vanilla | Loader::LiteLoader => return None,
    };
    Some(format!("{prefix}-{v}"))
}

/// Write the zip: `links` (relative path → CurseForge file) go in the manifest, the rest of
/// `include` goes in as overrides.
pub fn write_curseforge(
    dir: &Path,
    inst: &Instance,
    include: &[String],
    version: &str,
    out: &Path,
    loader_version: Option<&str>,
    links: &HashMap<String, CfLink>,
) -> Result<()> {
    let mut files: Vec<(&String, &CfLink)> = links.iter().collect();
    files.sort_by(|a, b| a.0.cmp(b.0));
    let manifest = serde_json::json!({
        "minecraft": {
            "version": inst.game_version,
            "modLoaders": cf_loader_id(inst, loader_version)
                .map(|id| vec![serde_json::json!({ "id": id, "primary": true })])
                .unwrap_or_default(),
        },
        "manifestType": "minecraftModpack",
        "manifestVersion": 1,
        "name": inst.name,
        "version": version.trim(),
        "author": "",
        "files": files
            .iter()
            .map(|(_, l)| serde_json::json!({ "projectID": l.project, "fileID": l.file, "required": true }))
            .collect::<Vec<_>>(),
        "overrides": "overrides",
    });
    let tmp = out.with_extension("zip.part");
    if let Some(p) = out.parent() {
        std::fs::create_dir_all(p)?;
    }
    let mut zip = zip::ZipWriter::new(std::fs::File::create(&tmp)?);
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .large_file(true);
    zip.start_file("manifest.json", opts)?;
    zip.write_all(&serde_json::to_vec_pretty(&manifest)?)?;
    let mut list = String::from("<ul>\n");
    for (rel, l) in &files {
        let name = rel.rsplit('/').next().unwrap_or(rel);
        list.push_str(&format!(
            "<li><a href=\"https://www.curseforge.com/projects/{}\">{}</a></li>\n",
            l.project,
            html_escape(name)
        ));
    }
    list.push_str("</ul>\n");
    zip.start_file("modlist.html", opts)?;
    zip.write_all(list.as_bytes())?;
    for item in include {
        let item = crate::gamefiles::safe_name(item)?;
        walk_files(&dir.join(item), &mut |p| {
            let rel = p
                .strip_prefix(dir)
                .unwrap_or(p)
                .to_string_lossy()
                .replace('\\', "/");
            if links.contains_key(&rel)
                || rel.ends_with(".disabled")
                || rel.ends_with("session.lock")
            {
                return Ok(());
            }
            zip.start_file(format!("overrides/{rel}"), opts)?;
            std::io::copy(&mut std::fs::File::open(p)?, &mut zip)?;
            Ok(())
        })?;
    }
    zip.finish()?.flush()?;
    std::fs::rename(&tmp, out)?;
    Ok(())
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

// ---------- format details ----------

/// Parse an INI-style `instance.cfg` (sections ignored; `\n` escapes in values kept as
/// newlines).
pub fn read_cfg(path: &Path) -> Result<HashMap<String, String>> {
    let text =
        std::fs::read_to_string(path).with_context(|| format!("reading {}", path.display()))?;
    Ok(text
        .lines()
        .filter(|l| !l.starts_with('[') && !l.trim_start().starts_with(['#', ';']))
        .filter_map(|l| l.split_once('='))
        .map(|(k, v)| {
            let v = v.trim();
            let v = v
                .strip_prefix('"')
                .and_then(|x| x.strip_suffix('"'))
                .unwrap_or(v);
            (k.trim().to_string(), v.replace("\\n", "\n"))
        })
        .collect())
}

fn mmc_groups(instances: &Path) -> HashMap<String, String> {
    #[derive(Deserialize)]
    struct Groups {
        #[serde(default)]
        groups: HashMap<String, Group>,
    }
    #[derive(Deserialize)]
    struct Group {
        #[serde(default)]
        instances: Vec<String>,
    }
    let Ok(bytes) = std::fs::read(instances.join("instgroups.json")) else {
        return HashMap::new();
    };
    let Ok(g) = serde_json::from_slice::<Groups>(&bytes) else {
        return HashMap::new();
    };
    g.groups
        .into_iter()
        .flat_map(|(name, group)| group.instances.into_iter().map(move |i| (i, name.clone())))
        .collect()
}

/// (game version, loader, loader version) from `mmc-pack.json`, or MultiMC's older
/// `IntendedVersion`.
fn mmc_components(
    dir: &Path,
    cfg: &HashMap<String, String>,
) -> Option<(String, Loader, Option<String>)> {
    #[derive(Deserialize)]
    struct Pack {
        #[serde(default)]
        components: Vec<Component>,
    }
    #[derive(Deserialize)]
    struct Component {
        uid: String,
        version: Option<String>,
    }
    let Some(pack) = std::fs::read(dir.join("mmc-pack.json"))
        .ok()
        .and_then(|b| serde_json::from_slice::<Pack>(&b).ok())
    else {
        let game = cfg.get("IntendedVersion")?.clone();
        return Some((game, Loader::Vanilla, None));
    };
    let get = |uid: &str| {
        pack.components
            .iter()
            .find(|c| c.uid == uid)
            .and_then(|c| c.version.clone())
    };
    let game = get("net.minecraft")?;
    let legacy = pack
        .components
        .iter()
        .any(|c| c.uid.contains("legacyfabric"));
    let patch = std::fs::read_to_string(dir.join(INTERMEDIARY_PATCH)).unwrap_or_default();
    let patched = |by: &str| patch.contains(by);
    let (loader, lv) = if let Some(v) = get("net.neoforged") {
        (
            Loader::NeoForge,
            Some(crate::forge::neoforge_version(&v).into()),
        )
    } else if let Some(v) = get("net.minecraftforge") {
        (Loader::Forge, Some(forge_full(&game, &v)))
    } else if let Some(v) = get("org.quiltmc.quilt-loader") {
        (Loader::Quilt, Some(v))
    } else if let Some(v) = get("net.fabricmc.fabric-loader") {
        (
            if legacy {
                Loader::LegacyFabric
            } else if patched("ornithe") {
                Loader::Ornithe
            } else if patched("babric") {
                Loader::Babric
            } else {
                crate::loader::fabric_for(&game)
            },
            Some(v),
        )
    } else if get("com.mumfrey.liteloader").is_some() {
        // Next to Forge it's a mod of Forge's; alone it's the loader, in Swoop's own build.
        (Loader::LiteLoader, None)
    } else {
        (Loader::Vanilla, None)
    };
    Some((game, loader, lv))
}

/// Swoop stores Forge versions in Maven form, `<game>-<forge>`.
fn forge_full(game: &str, v: &str) -> String {
    if v.starts_with(&format!("{game}-")) {
        v.to_string()
    } else {
        format!("{game}-{v}")
    }
}

fn managed_pack_label(cfg: &HashMap<String, String>) -> Option<String> {
    let name = cfg.get("ManagedPackName")?;
    let v = cfg
        .get("ManagedPackVersionName")
        .map(String::as_str)
        .unwrap_or("");
    Some(format!("{name} {v}").trim().to_string())
}

fn mmc_icon(dir: &Path, key: Option<&String>) -> Option<String> {
    let key = key?;
    // Custom icons live in the launcher's icons folder (instances/../icons).
    let icons = dir.parent()?.parent()?.join("icons");
    for ext in ["png", "webp", "jpg"] {
        if let Some(url) =
            crate::gamefiles::data_url(&icons.join(format!("{key}.{ext}")), 96 * 1024)
        {
            return Some(url);
        }
    }
    // Prism's built-in icons, roughly matched to Swoop's pixel icons.
    let k = key.to_ascii_lowercase();
    Some(
        match () {
            _ if k.contains("grass") || k.contains("dirt") || k.contains("stone") => "grass",
            _ if k.contains("diamond") || k.contains("gold") || k.contains("gem") => "gem",
            _ if k.contains("sword") || k.contains("skeleton") => "sword",
            _ if k.contains("tnt") || k.contains("fire") || k.contains("magma") => "fire",
            _ if k.contains("tree") || k.contains("leaf") || k.contains("flower") => "tree",
            _ if k.contains("potion") || k.contains("enchant") => "potion",
            _ => return None,
        }
        .to_string(),
    )
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CfInstance {
    name: Option<String>,
    game_version: Option<String>,
    base_mod_loader: Option<CfBaseLoader>,
    installed_modpack: Option<CfModpack>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CfBaseLoader {
    name: Option<String>,
    minecraft_version: Option<String>,
}

#[derive(Deserialize)]
struct CfModpack {
    name: Option<String>,
}

fn cf_loader(info: &CfInstance) -> (String, Loader, Option<String>) {
    let game = info
        .base_mod_loader
        .as_ref()
        .and_then(|b| b.minecraft_version.clone())
        .or(info.game_version.clone())
        .unwrap_or_default();
    let id = info
        .base_mod_loader
        .as_ref()
        .and_then(|b| b.name.clone())
        .unwrap_or_default();
    let (loader, lv) = parse_cf_loader_id(&id, &game);
    (game, loader, lv)
}

/// CurseForge loader ids: `forge-47.2.0`, `neoforge-21.1.1`, `fabric-0.15.3` or
/// `fabric-0.15.3-1.20.1`, `quilt-0.20.0`.
fn parse_cf_loader_id(id: &str, game: &str) -> (Loader, Option<String>) {
    let strip_game = |v: &str| v.strip_suffix(&format!("-{game}")).unwrap_or(v).to_string();
    if let Some(v) = id.strip_prefix("neoforge-") {
        (
            Loader::NeoForge,
            Some(crate::forge::neoforge_version(v).to_string()),
        )
    } else if let Some(v) = id.strip_prefix("forge-") {
        (Loader::Forge, Some(forge_full(game, v)))
    } else if let Some(v) = id.strip_prefix("fabric-") {
        (crate::loader::fabric_for(game), Some(strip_game(v)))
    } else if let Some(v) = id.strip_prefix("quilt-") {
        (Loader::Quilt, Some(strip_game(v)))
    } else {
        (Loader::Vanilla, None)
    }
}

#[derive(Deserialize)]
struct AtlInstance {
    id: String,
    launcher: AtlLauncher,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AtlLauncher {
    name: Option<String>,
    pack: Option<String>,
    loader_version: Option<AtlLoader>,
    maximum_memory: Option<u32>,
}

#[derive(Deserialize)]
struct AtlLoader {
    #[serde(rename = "type")]
    kind: String,
    version: String,
}

fn atl_loader(info: &AtlInstance) -> (Loader, Option<String>) {
    match &info.launcher.loader_version {
        Some(l) => {
            let loader = match l.kind.to_ascii_lowercase().as_str() {
                "fabric" => crate::loader::fabric_for(&info.id),
                "legacyfabric" => Loader::LegacyFabric,
                "quilt" => Loader::Quilt,
                "forge" => Loader::Forge,
                "neoforge" => Loader::NeoForge,
                _ => Loader::Vanilla,
            };
            let v = if loader == Loader::Forge {
                forge_full(&info.id, &l.version)
            } else if loader == Loader::NeoForge {
                crate::forge::neoforge_version(&l.version).to_string()
            } else {
                l.version.clone()
            };
            (loader, Some(v))
        }
        None => (Loader::Vanilla, None),
    }
}

#[derive(Deserialize)]
struct OfficialProfiles {
    #[serde(default)]
    profiles: BTreeMap<String, OfficialProfile>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct OfficialProfile {
    name: Option<String>,
    #[serde(rename = "type")]
    kind: Option<String>,
    last_version_id: Option<String>,
    game_dir: Option<String>,
    java_args: Option<String>,
}

/// The official launcher's version ids: `1.20.1`, `fabric-loader-0.15.3-1.20.1`,
/// `quilt-loader-0.23.0-1.20.1`, `1.20.1-forge-47.2.0`, `neoforge-21.1.1`, `latest-release`.
fn parse_official_version(v: &str) -> (String, Loader, Option<String>) {
    if let Some(rest) = v
        .strip_prefix("fabric-loader-")
        .or_else(|| v.strip_prefix("quilt-loader-"))
    {
        let quilt = v.starts_with("quilt");
        if let Some((lv, game)) = rest.split_once('-') {
            let loader = if quilt {
                Loader::Quilt
            } else {
                crate::loader::fabric_for(game)
            };
            return (game.to_string(), loader, Some(lv.to_string()));
        }
    }
    if let Some((game, forge)) = v.split_once("-forge-") {
        return (
            game.to_string(),
            Loader::Forge,
            Some(format!("{game}-{forge}")),
        );
    }
    if let Some(nv) = v.strip_prefix("neoforge-") {
        // NeoForge 21.1.x is for 1.21.1: its first two numbers are the game's.
        let mut p = nv.split('.');
        let game = match (p.next(), p.next()) {
            (Some(a), Some("0")) => format!("1.{a}"),
            (Some(a), Some(b)) => format!("1.{a}.{b}"),
            _ => nv.to_string(),
        };
        return (game, Loader::NeoForge, Some(nv.to_string()));
    }
    (v.to_string(), Loader::Vanilla, None)
}

// ---------- helpers ----------

/// `wanted`, or `wanted (2)`, `wanted (3)`… whichever is free and valid.
pub fn free_name(dirs: &Dirs, wanted: &str) -> String {
    let base: String = wanted
        .trim()
        .chars()
        .map(|c| {
            if matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || c.is_control() {
                '-'
            } else {
                c
            }
        })
        .collect::<String>()
        .trim_start_matches('.')
        .to_string();
    // Names are at most 64 bytes (instance::validate_name): leave room for " (999)", and
    // cut on a character boundary so long non-ASCII names still fit.
    let mut cut = base.len().min(56);
    while !base.is_char_boundary(cut) {
        cut -= 1;
    }
    let base = &base[..cut];
    let base = if base.trim().is_empty() {
        "Imported".to_string()
    } else {
        base.trim().to_string()
    };
    let mut name = base.clone();
    let mut n = 2;
    while dirs.instance(&name).exists() {
        name = format!("{base} ({n})");
        n += 1;
    }
    name
}

fn find_dir_with(root: &Path, file: &str) -> Option<PathBuf> {
    if root.join(file).is_file() {
        return Some(root.to_path_buf());
    }
    std::fs::read_dir(root)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .find(|p| p.join(file).is_file())
}

const UNZIP_LIMIT: u64 = 8 * 1024 * 1024 * 1024;

fn unzip_safe(zip: &Path, to: &Path) -> Result<()> {
    let mut archive = zip::ZipArchive::new(
        std::fs::File::open(zip).with_context(|| format!("opening {}", zip.display()))?,
    )?;
    let mut total: u64 = 0;
    for i in 0..archive.len() {
        let mut f = archive.by_index(i)?;
        let name = f.name()?.replace('\\', "/");
        let Ok(rel) = crate::mrpack::safe_path(name.trim_start_matches("./")) else {
            continue;
        };
        let out = to.join(rel);
        if f.is_dir() || name.ends_with('/') {
            std::fs::create_dir_all(&out)?;
            continue;
        }
        total += crate::mrpack::write_capped(&mut f, &out, UNZIP_LIMIT - total)
            .context("unpacking the zip")?;
    }
    Ok(())
}

fn walk_files(path: &Path, f: &mut dyn FnMut(&Path) -> Result<()>) -> Result<()> {
    if path.is_file() {
        return f(path);
    }
    let mut stack = vec![path.to_path_buf()];
    while let Some(d) = stack.pop() {
        let mut entries: Vec<_> = std::fs::read_dir(&d)
            .into_iter()
            .flatten()
            .flatten()
            .collect();
        entries.sort_by_key(|e| e.file_name());
        for e in entries {
            let p = e.path();
            match e.file_type() {
                Ok(t) if t.is_dir() => stack.push(p),
                Ok(t) if t.is_file() => f(&p)?,
                _ => {}
            }
        }
    }
    Ok(())
}

fn sha512_hex(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha512};
    hex::encode(Sha512::digest(bytes))
}

/// Content Swoop doesn't know yet (Prism's mods, CurseForge's…) is matched by hash, so
/// the Content tab shows names and updates. Best effort; offline is fine.
pub async fn identify_content(net: &Net, dirs: &Dirs, inst: &Instance) -> usize {
    content::identify(net, &inst.dir(dirs)).await.unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("swoop-exchange-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn block_on<F: std::future::Future>(f: F) -> F::Output {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(f)
    }

    /// A Prism instance like the user's 26.4: a managed Modrinth pack in a group.
    fn prism_fixture(root: &Path) -> PathBuf {
        let inst = root.join("instances/26.4");
        std::fs::create_dir_all(inst.join("minecraft/mods/.index")).unwrap();
        std::fs::create_dir_all(inst.join("minecraft/.fabric/remappedJars")).unwrap();
        std::fs::create_dir_all(inst.join("minecraft/saves/World/")).unwrap();
        std::fs::create_dir_all(inst.join("mrpack")).unwrap();
        std::fs::write(inst.join("minecraft/mods/sodium.jar"), b"jar").unwrap();
        std::fs::write(inst.join("minecraft/.fabric/remappedJars/x.jar"), b"cache").unwrap();
        std::fs::write(inst.join("minecraft/saves/World/level.dat"), b"x").unwrap();
        std::fs::write(inst.join("minecraft/options.txt"), "fov:0.5\n").unwrap();
        std::fs::create_dir_all(inst.join("minecraft/components")).unwrap();
        std::fs::write(inst.join("minecraft/components/components.json"), "{}").unwrap();
        std::fs::write(
            inst.join("instance.cfg"),
            "[General]\nConfigVersion=1.3\nInstanceType=OneSix\nJavaPath=/no/such/java\nManagedPack=true\nManagedPackID=1KVo5zza\nManagedPackName=Fabulously Optimized\nManagedPackType=modrinth\nManagedPackVersionID=E3pH7c0V\nManagedPackVersionName=16.0.0-alpha.2 for 26.4\nOverrideJavaLocation=true\nOverrideMemory=true\nMaxMemAlloc=6144\nMinMemAlloc=1024\nOverrideJavaArgs=true\nJvmArgs=-XX:+UseZGC \"-Dfoo=a b\"\niconKey=dirt_legacy\nlastLaunchTime=1797126842848\nname=26.4\nnotes=line one\\nline two\ntotalTimePlayed=174\n",
        )
        .unwrap();
        std::fs::write(
            inst.join("mmc-pack.json"),
            r#"{"components":[{"uid":"org.lwjgl3","version":"3.4.3"},{"uid":"net.minecraft","version":"26.4"},{"uid":"net.fabricmc.intermediary","version":"26.4"},{"uid":"net.fabricmc.fabric-loader","version":"0.20.1"}],"formatVersion":1}"#,
        )
        .unwrap();
        std::fs::write(
            inst.join("mrpack/modrinth.index.json"),
            r#"{"formatVersion":1,"game":"minecraft","versionId":"16","name":"FO","files":[{"path":"instance.json","hashes":{}},{"path":"../other/a","hashes":{}},{"path":"mods/sodium.jar","hashes":{"sha1":"x"},"downloads":["https://cdn.modrinth.com/data/AANobbMI/versions/v1/sodium.jar"]}],"dependencies":{"minecraft":"26.4"}}"#,
        )
        .unwrap();
        std::fs::write(
            root.join("instances/instgroups.json"),
            r#"{"formatVersion":"1","groups":{"Optimized Fabric":{"hidden":false,"instances":["26.4","1.18.2"]}}}"#,
        )
        .unwrap();
        inst
    }

    #[test]
    fn prism_scan_and_import() {
        let root = temp("prism");
        let src = prism_fixture(&root);
        let found = scan_mmc(&root.join("instances"), Source::Prism);
        assert_eq!(found.len(), 1);
        let f = &found[0];
        assert_eq!(
            (f.game_version.as_str(), f.loader.as_str()),
            ("26.4", "fabric")
        );
        assert_eq!(f.group.as_deref(), Some("Optimized Fabric"));
        assert_eq!(
            f.pack.as_deref(),
            Some("Fabulously Optimized 16.0.0-alpha.2 for 26.4")
        );

        let dirs = Dirs {
            root: root.join("swoop"),
        };
        let before = std::fs::read(src.join("instance.cfg")).unwrap();
        let imp = import_mmc(&dirs, &src, None, &crate::silent()).unwrap();
        assert_eq!(
            std::fs::read(src.join("instance.cfg")).unwrap(),
            before,
            "source untouched"
        );
        let i = &imp.instance;
        assert_eq!(i.name, "26.4");
        assert_eq!(i.loader_version.as_deref(), Some("0.20.1"));
        assert_eq!(i.memory_mb, 6144);
        assert_eq!(i.profile.launch.memory_min_mb, Some(1024));
        assert_eq!(i.jvm_args, ["-XX:+UseZGC", "-Dfoo=a b"]);
        assert_eq!(i.profile.launch.java_path, None, "missing Java isn't kept");
        assert_eq!(i.profile.group.as_deref(), Some("Optimized Fabric"));
        assert_eq!(i.profile.notes.as_deref(), Some("line one\nline two"));
        assert_eq!(i.profile.play_time_secs, 174);
        assert_eq!(i.profile.last_played, Some(1_797_126_842));
        assert_eq!(i.icon.as_deref(), Some("grass"));
        let m = i.profile.modpack.as_ref().unwrap();
        assert_eq!(
            (m.project_id.as_str(), m.version_id.as_str()),
            ("1KVo5zza", "E3pH7c0V")
        );

        let dir = i.dir(&dirs);
        assert!(dir.join("mods/sodium.jar").is_file());
        assert!(dir.join("saves/World/level.dat").is_file());
        assert!(!dir.join(".fabric").exists(), "caches aren't copied");
        let state = std::fs::read_to_string(dir.join(".swoop-pack.json")).unwrap();
        assert!(state.contains("mods/sodium.jar"));
        assert!(!state.contains("instance.json") && !state.contains("other"));
        assert!(
            !dir.join("components").exists(),
            "only the player adds these"
        );
        // Saved and reloadable.
        assert_eq!(&instance::get(&dirs, "26.4").unwrap(), i);
        // A second import gets a free name.
        assert_eq!(
            import_mmc(&dirs, &src, None, &crate::silent())
                .unwrap()
                .instance
                .name,
            "26.4 (2)"
        );
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn curseforge_zip_round_trip() {
        let root = temp("cfzip");
        let dirs = Dirs {
            root: root.join("swoop"),
        };
        let mut inst = Instance::new("Pack", "1.20.1", Loader::Forge);
        inst.loader_version = Some("1.20.1-47.2.0".into());
        instance::create(&dirs, &inst).unwrap();
        let dir = inst.dir(&dirs);
        for (rel, body) in [
            ("mods/jei.jar", "jei"),
            ("mods/own.jar", "mine"),
            ("mods/off.jar.disabled", "off"),
            ("config/a.toml", "a=1"),
            ("options.txt", "fov:0.5"),
        ] {
            std::fs::create_dir_all(dir.join(rel).parent().unwrap()).unwrap();
            std::fs::write(dir.join(rel), body).unwrap();
        }
        let links = HashMap::from([(
            "mods/jei.jar".to_string(),
            CfLink {
                project: 238222,
                file: 4712866,
            },
        )]);
        let zip = root.join("Pack.zip");
        write_curseforge(
            &dir,
            &inst,
            &["mods".into(), "config".into(), "options.txt".into()],
            "2.0",
            &zip,
            inst.loader_version.as_deref(),
            &links,
        )
        .unwrap();

        // What CurseForge (and Swoop's modpack installer) read from it.
        let bytes = std::fs::read(&zip).unwrap();
        let (name, version, game, loader, mods) =
            crate::modpacks::curseforge::zip_info(&bytes).unwrap();
        assert_eq!(
            (name.as_str(), version.as_str(), game.as_str()),
            ("Pack", "2.0", "1.20.1")
        );
        assert_eq!((loader.as_deref(), mods), (Some("forge"), 1));

        // Importing it goes through the modpack installer (modpacks::curseforge::from_zip).
        assert!(is_curseforge_pack(&zip));
        let names: Vec<String> = zip::ZipArchive::new(std::fs::File::open(&zip).unwrap())
            .unwrap()
            .file_names()
            .map(|n| n.unwrap().into_owned())
            .collect();
        let has = |n: &str| names.iter().any(|x| x == n);
        assert!(has("overrides/mods/own.jar"), "unlinked mods ride along");
        assert!(!has("overrides/mods/jei.jar"), "linked mods aren't inside");
        assert!(!has("overrides/mods/off.jar.disabled"));
        assert!(has("overrides/config/a.toml"));
        assert!(has("overrides/options.txt"));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn curseforge_fingerprints_ignore_whitespace() {
        use crate::modpacks::curseforge::fingerprint;
        assert_eq!(fingerprint(b""), 0x5bd1_5e36);
        assert_eq!(fingerprint(b"a b\r\n\tc"), fingerprint(b"abc"));
        assert_ne!(fingerprint(b"abc"), fingerprint(b"abd"));
    }

    #[test]
    fn prism_zip_round_trip() {
        let root = temp("prismzip");
        let dirs = Dirs {
            root: root.join("swoop"),
        };
        let mut inst = Instance::new("Mine", "1.20.1", Loader::Forge);
        inst.loader_version = Some("1.20.1-47.2.0".into());
        inst.jvm_args = vec!["-Dx=1".into()];
        inst.profile.notes = Some("hello".into());
        instance::create(&dirs, &inst).unwrap();
        std::fs::create_dir_all(inst.dir(&dirs).join("config")).unwrap();
        std::fs::write(inst.dir(&dirs).join("config/a.toml"), "a=1").unwrap();

        let zip = root.join("Mine.zip");
        export_prism(&dirs, &inst, &["config".into()], &zip).unwrap();
        assert!(!is_curseforge_pack(&zip));
        let back = block_on(import_zip(
            &Net::new().unwrap(),
            &dirs,
            &zip,
            Some("Back"),
            &crate::silent(),
        ))
        .unwrap()
        .instance;
        assert_eq!(back.name, "Back");
        assert_eq!(back.loader(), Loader::Forge);
        assert_eq!(back.loader_version.as_deref(), Some("1.20.1-47.2.0"));
        assert_eq!(back.jvm_args, ["-Dx=1"]);
        assert_eq!(back.profile.notes.as_deref(), Some("hello"));
        assert_eq!(
            std::fs::read_to_string(back.dir(&dirs).join("config/a.toml")).unwrap(),
            "a=1"
        );
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn prism_zips_keep_the_loaders_for_old_versions() {
        let root = temp("prismold");
        let dirs = Dirs {
            root: root.join("swoop"),
        };
        for (game, loader, version) in [
            ("1.8.9", Loader::Ornithe, Some("0.20.1")),
            ("b1.7.3", Loader::Ornithe, Some("0.20.1")),
            ("b1.7.3", Loader::Babric, Some("0.20.1")),
            // LiteLoader has one build for each version, so none is kept.
            ("1.12.2", Loader::LiteLoader, None),
        ] {
            let name = format!("{} {game}", loader.name());
            let mut inst = Instance::new(&name, game, loader);
            inst.loader_version = Some(version.unwrap_or("1").into());
            instance::create(&dirs, &inst).unwrap();
            let zip = root.join(format!("{name}.zip"));
            export_prism(&dirs, &inst, &[], &zip).unwrap();
            let back = block_on(import_zip(
                &Net::new().unwrap(),
                &dirs,
                &zip,
                Some(&format!("{name} back")),
                &crate::silent(),
            ))
            .unwrap()
            .instance;
            assert_eq!(back.game_version, game);
            assert_eq!(back.loader(), loader);
            assert_eq!(back.loader_version.as_deref(), version);
        }
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn mrpack_export_links_modrinth_files() {
        let root = temp("mrpack");
        let dirs = Dirs {
            root: root.join("swoop"),
        };
        let mut inst = Instance::new("Pack", "26.4", Loader::Fabric);
        inst.loader_version = Some("0.20.1".into());
        instance::create(&dirs, &inst).unwrap();
        let dir = inst.dir(&dirs);
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        std::fs::create_dir_all(dir.join("config")).unwrap();
        std::fs::write(dir.join("mods/sodium 1.jar"), b"sodium").unwrap();
        std::fs::write(dir.join("mods/own.jar"), b"own").unwrap();
        std::fs::write(dir.join("mods/off.jar.disabled"), b"off").unwrap();
        std::fs::write(dir.join("config/x.json"), b"{}").unwrap();

        let items = export_items(&dirs, &inst);
        assert!(items.iter().any(|i| i.path == "config" && i.default));
        assert!(!items.iter().any(|i| i.path == "instance.json"));

        let links = HashMap::from([(
            "mods/sodium 1.jar".to_string(),
            Link {
                url: "https://cdn.modrinth.com/data/AANobbMI/versions/v1/sodium-fabric-1.jar"
                    .into(),
                sha1: crate::net::sha1_hex(b"sodium"),
                sha512: None,
            },
        )]);
        let deps = BTreeMap::from([
            ("minecraft".to_string(), "26.4".to_string()),
            ("fabric-loader".to_string(), "0.20.1".to_string()),
        ]);
        let out = root.join("Pack.mrpack");
        write_mrpack(
            &dir,
            &inst,
            &["mods".into(), "config".into()],
            "1.0.0",
            &out,
            deps,
            &links,
        )
        .unwrap();
        let pack = crate::mrpack::read(std::fs::read(&out).unwrap()).unwrap();
        assert_eq!(pack.game.as_deref(), Some("26.4"));
        assert_eq!(pack.loader, Some((Loader::Fabric, "0.20.1".into())));
        assert_eq!(pack.files.len(), 1);
        assert_eq!(pack.files[0].path, "mods/sodium 1.jar");
        assert_eq!(
            pack.files[0].url,
            "https://cdn.modrinth.com/data/AANobbMI/versions/v1/sodium-fabric-1.jar"
        );
        let mut z = zip::ZipArchive::new(std::fs::File::open(&out).unwrap()).unwrap();
        assert!(
            z.by_name("overrides/mods/own.jar").is_ok(),
            "unknown mods go in overrides"
        );
        assert!(
            z.by_name("overrides/mods/sodium 1.jar").is_err(),
            "linked mods don't"
        );
        assert!(
            z.by_name("overrides/mods/off.jar.disabled").is_err(),
            "disabled files are left out"
        );
        assert!(z.by_name("overrides/config/x.json").is_ok());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn curseforge_and_atlauncher_and_official() {
        let root = temp("others");
        let dirs = Dirs {
            root: root.join("swoop"),
        };

        // CurseForge app instance.
        let cf = root.join("cf/All the Mods");
        std::fs::create_dir_all(cf.join("mods")).unwrap();
        std::fs::write(cf.join("mods/a.jar"), b"a").unwrap();
        std::fs::write(
            cf.join("minecraftinstance.json"),
            r#"{"name":"All the Mods","gameVersion":"1.20.1","baseModLoader":{"name":"forge-47.2.0","minecraftVersion":"1.20.1"},"installedModpack":{"name":"ATM9"}}"#,
        )
        .unwrap();
        let found = scan_curseforge(&root.join("cf"));
        assert_eq!(found[0].loader, "forge");
        assert_eq!(found[0].loader_version.as_deref(), Some("1.20.1-47.2.0"));
        let i = import_curseforge_dir(&dirs, &cf, None, &crate::silent())
            .unwrap()
            .instance;
        assert!(i.dir(&dirs).join("mods/a.jar").is_file());
        assert!(!i.dir(&dirs).join("minecraftinstance.json").exists());

        // CurseForge pack zip: recognised by its manifest (and installed as a modpack).
        let zip_dir = root.join("cfzip");
        std::fs::create_dir_all(zip_dir.join("overrides/config")).unwrap();
        std::fs::write(zip_dir.join("overrides/config/c.toml"), b"c").unwrap();
        std::fs::write(
            zip_dir.join("manifest.json"),
            r#"{"minecraft":{"version":"1.20.1","modLoaders":[{"id":"fabric-0.15.3","primary":true}]},"name":"Pack","version":"2","overrides":"overrides","files":[{"projectID":1,"fileID":2,"required":true}]}"#,
        )
        .unwrap();
        let zip = root.join("pack.zip");
        crate::gamefiles::zip_dir(&zip_dir, "x", &zip).unwrap();
        // zip_dir nests under "x/": move manifest to the root like CurseForge does.
        let flat = root.join("flat.zip");
        {
            let mut w = zip::ZipWriter::new(std::fs::File::create(&flat).unwrap());
            let o = zip::write::SimpleFileOptions::default();
            w.start_file("manifest.json", o).unwrap();
            w.write_all(&std::fs::read(zip_dir.join("manifest.json")).unwrap())
                .unwrap();
            w.start_file("overrides/config/c.toml", o).unwrap();
            w.write_all(b"c").unwrap();
            w.finish().unwrap();
        }
        assert!(is_curseforge_pack(&flat));
        assert!(!is_curseforge_pack(&zip));
        let net = Net::new().unwrap();
        assert!(
            block_on(import_zip(&net, &dirs, &zip, None, &crate::silent())).is_err(),
            "not a known export"
        );
        assert!(
            !dirs.root.join("cache").exists()
                || std::fs::read_dir(dirs.root.join("cache")).unwrap().count() == 0,
            "the unpacked zip is cleaned up"
        );

        // ATLauncher.
        let atl = root.join("atl/instances/Vanilla Plus");
        std::fs::create_dir_all(atl.join("mods")).unwrap();
        std::fs::write(
            atl.join("instance.json"),
            r#"{"id":"1.12.2","launcher":{"name":"Vanilla Plus","pack":"VP","loaderVersion":{"type":"Forge","version":"14.23.5.2860"},"maximumMemory":4096}}"#,
        )
        .unwrap();
        let found = scan_atlauncher(&root.join("atl/instances"));
        assert_eq!(
            found[0].loader_version.as_deref(),
            Some("1.12.2-14.23.5.2860")
        );
        let i = import_atlauncher(&dirs, &atl, None, &crate::silent())
            .unwrap()
            .instance;
        assert_eq!(i.memory_mb, 4096);

        // Official launcher profiles.
        let mc = root.join("minecraft");
        std::fs::create_dir_all(mc.join("saves/W")).unwrap();
        std::fs::write(mc.join("saves/W/level.dat"), b"x").unwrap();
        std::fs::write(mc.join("options.txt"), b"fov:1").unwrap();
        std::fs::write(
            mc.join("launcher_profiles.json"),
            r#"{"profiles":{"a":{"name":"Fabric","type":"custom","lastVersionId":"fabric-loader-0.15.3-1.20.1","javaArgs":"-Xmx4G -XX:+UseG1GC -Dkeep=1"},"b":{"type":"latest-snapshot","lastVersionId":"latest-snapshot"}}}"#,
        )
        .unwrap();
        let found = scan_official(&mc);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].loader_version.as_deref(), Some("0.15.3"));
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let i = rt
            .block_on(import_official(
                &net,
                &dirs,
                &found[0],
                None,
                &crate::silent(),
            ))
            .unwrap()
            .instance;
        assert_eq!(i.memory_mb, 4096);
        assert_eq!(i.jvm_args, ["-Dkeep=1"]);
        assert!(i.dir(&dirs).join("saves/W/level.dat").is_file());
        assert!(
            !i.dir(&dirs).join("mods").exists(),
            "the shared folder's mods aren't taken"
        );
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn free_names_fit_and_swoop_files_stay() {
        let root = temp("names");
        let dirs = Dirs { root: root.clone() };
        // 40 three-byte characters: 120 bytes, cut on a character boundary.
        let long = "名".repeat(40);
        let name = free_name(&dirs, &long);
        assert!(name.len() <= 56, "{}", name.len());
        instance::validate_name(&name).unwrap();
        std::fs::create_dir_all(dirs.instance(&name)).unwrap();
        let next = free_name(&dirs, &long);
        assert_ne!(next, name);
        instance::validate_name(&next).unwrap();

        assert!(!keep_game_file(Path::new("INSTANCE.JSON")));
        assert!(!keep_game_file(Path::new("Swoop-Content.json")));
        assert!(!keep_game_file(Path::new("components")));
        assert!(!keep_game_file(Path::new("saves/World/session.lock")));
        assert!(keep_game_file(Path::new("config/a.toml")));
        assert!(keep_game_file(Path::new("config/components/a.toml")));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn failed_copies_leave_no_instance() {
        let root = temp("halfmade");
        let dirs = Dirs {
            root: root.join("swoop"),
        };
        let inst = Instance::new("Half", "1.20.1", Loader::Vanilla);
        instance::create(&dirs, &inst).unwrap();
        let r: Result<()> = or_remove(&dirs, &inst, Err(anyhow::anyhow!("disk full")));
        assert!(r.is_err());
        assert!(!inst.dir(&dirs).exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn version_parsing() {
        assert_eq!(
            parse_official_version("1.20.1-forge-47.2.0"),
            ("1.20.1".into(), Loader::Forge, Some("1.20.1-47.2.0".into()))
        );
        assert_eq!(
            parse_official_version("neoforge-21.1.1"),
            ("1.21.1".into(), Loader::NeoForge, Some("21.1.1".into()))
        );
        assert_eq!(
            parse_official_version("neoforge-20.4.80"),
            ("1.20.4".into(), Loader::NeoForge, Some("20.4.80".into()))
        );
        assert_eq!(
            parse_official_version("fabric-loader-0.16.0-1.8.9").1,
            Loader::LegacyFabric
        );
        assert_eq!(
            parse_cf_loader_id("fabric-0.15.3-1.20.1", "1.20.1"),
            (Loader::Fabric, Some("0.15.3".into()))
        );
        assert_eq!(parse_xmx("-Xmx4G"), Some(4096));
        assert_eq!(parse_xmx("-Xmx512m"), Some(512));
        assert_eq!(
            free_name(
                &Dirs {
                    root: temp("names")
                },
                "a/b:c"
            ),
            "a-b-c"
        );
    }
}
