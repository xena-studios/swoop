//! The instance creator: Modrinth modpack search, reading a dropped `.mrpack` or CurseForge
//! zip, planning a server join, and creating an instance then preparing it (game files, pack,
//! extras) with progress events, so the library card fills in as it installs. Other sites'
//! modpacks (CurseForge, FTB, ATLauncher, Technic) are searched in modpacks.rs and installed
//! here through swoop-core's `modpacks`.

use crate::runs::Work;
use crate::{AppState, ProgressPayload, Res, discard_cancelled, err};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::Arc;
use swoop_core::instance::{self, Instance};
use swoop_core::mrpack::{self, Pack};
use swoop_core::{Event, Loader, Net};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::task::block_in_place;

const MODRINTH: &str = "https://api.modrinth.com/v2";

// ---------- Modrinth ----------

#[derive(Debug, Serialize, Deserialize)]
pub struct PackHit {
    pub project_id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub icon_url: Option<String>,
    pub downloads: u64,
    pub follows: u64,
    #[serde(default)]
    pub versions: Vec<String>,
    #[serde(default)]
    pub categories: Vec<String>,
}

#[derive(Deserialize)]
struct SearchResponse {
    hits: Vec<PackHit>,
}

/// Loaders Swoop can install a modpack for (Modrinth's names).
const PACK_LOADERS: &str = r#"["fabric","quilt","forge","neoforge"]"#;

/// Modrinth modpacks on any loader Swoop installs, most downloaded first (or best match).
#[tauri::command]
pub async fn modrinth_search(state: State<'_, AppState>, query: String) -> Res<Vec<PackHit>> {
    let facets = r#"[["project_type:modpack"],["categories:fabric","categories:quilt","categories:forge","categories:neoforge"]]"#;
    let index = if query.trim().is_empty() {
        "downloads"
    } else {
        "relevance"
    };
    let url = format!(
        "{MODRINTH}/search?limit=24&index={index}&facets={}&query={}",
        encode(facets),
        encode(query.trim())
    );
    let res: SearchResponse = state.net.json(&url).await.map_err(err)?;
    Ok(res.hits)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackVersion {
    pub id: String,
    pub name: String,
    pub version_number: String,
    #[serde(default)]
    pub game_versions: Vec<String>,
    #[serde(default)]
    pub loaders: Vec<String>,
    #[serde(default)]
    pub files: Vec<VersionFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionFile {
    pub url: String,
    pub filename: String,
    #[serde(default)]
    pub primary: bool,
    #[serde(default)]
    pub hashes: std::collections::HashMap<String, String>,
}

/// A modpack's versions on loaders Swoop installs, newest first.
#[tauri::command]
pub async fn modrinth_pack_versions(
    state: State<'_, AppState>,
    project: String,
) -> Res<Vec<PackVersion>> {
    if !project
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("bad project id".into());
    }
    let url = format!(
        "{MODRINTH}/project/{project}/version?loaders={}",
        encode(PACK_LOADERS)
    );
    let versions: Vec<PackVersion> = state.net.json(&url).await.map_err(err)?;
    Ok(versions
        .into_iter()
        .filter(|v| v.files.iter().any(|f| f.filename.ends_with(".mrpack")))
        .collect())
}

/// Minimal percent-encoding for query values.
fn encode(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

// ---------- .mrpack files and servers ----------

#[derive(Serialize)]
pub struct PackInfo {
    pub name: String,
    pub version: String,
    pub game: Option<String>,
    pub fabric: bool,
    /// The loader the pack asks for ("forge", "neoforge", "quilt", "fabric"…) and its version.
    pub loader: Option<&'static str>,
    pub loader_version: Option<String>,
    /// Every file the pack puts in the instance (mods are code: the player confirms these).
    pub files: Vec<String>,
    /// The pack's hash: joining installs only the pack the player confirmed.
    pub sha1: String,
}

fn info(pack: &Pack) -> PackInfo {
    PackInfo {
        name: pack.name.clone(),
        version: pack.version_id.clone(),
        game: pack.game.clone(),
        fabric: pack.wants_fabric,
        loader: pack.loader.as_ref().map(|(l, _)| l.slug()),
        loader_version: pack.loader.as_ref().map(|(_, v)| v.clone()),
        files: pack.files.iter().map(|f| f.path.clone()).collect(),
        sha1: pack.sha1.clone(),
    }
}

fn read_pack_file(path: &str) -> Res<Pack> {
    if !path.to_ascii_lowercase().ends_with(".mrpack") {
        return Err("only .mrpack files can be imported".into());
    }
    block_in_place(|| {
        let bytes = std::fs::read(path).map_err(|e| format!("couldn't read {path}: {e}"))?;
        mrpack::read(bytes).map_err(err)
    })
}

/// What's inside a `.mrpack` the player dropped or picked.
#[tauri::command(async)]
pub fn read_mrpack(path: String) -> Res<PackInfo> {
    read_pack_file(&path).map(|p| info(&p))
}

/// A .mrpack picked with the file picker (the web view has its bytes, not its path): kept
/// under imports/ by its hash and read like a dropped file. Returns the stored path. The
/// bytes come as the raw request body (raw.rs).
#[tauri::command(async)]
pub fn stage_mrpack(state: State<'_, AppState>, request: tauri::ipc::Request<'_>) -> Res<String> {
    let (bytes, crate::raw::NoArgs {}) = crate::raw::file(&request)?;
    if bytes.len() > 512 * 1024 * 1024 {
        return Err("that file is too big to be a modpack".into());
    }
    block_in_place(|| {
        mrpack::read(bytes.to_vec()).map_err(err)?;
        let path = state
            .dirs
            .root
            .join("imports")
            .join(format!("{}.mrpack", swoop_core::net::sha1_hex(bytes)));
        swoop_core::net::write_atomic(&path, bytes).map_err(err)?;
        Ok(path.to_string_lossy().into_owned())
    })
}

#[derive(Serialize)]
pub struct JoinInfo {
    pub address: String,
    pub game: String,
    pub loader: &'static str,
    pub pack: Option<PackInfo>,
    pub instance: String,
    pub online: i64,
    pub max: i64,
    pub latency_ms: u64,
    pub motd: String,
    pub swoop: bool,
}

/// What a server from a link asks for, before anything is downloaded.
#[derive(Serialize)]
pub struct JoinPreview {
    pub address: String,
    /// When the server says; otherwise its pack decides.
    pub game: Option<String>,
    pub loader: Option<&'static str>,
    /// Where its pack comes from: a web address, or `modrinth:<version id>`.
    pub pack: Option<String>,
    pub online: i64,
    pub max: i64,
    pub latency_ms: u64,
}

/// Ask a server from a `swoop://` link what it needs, once the player agreed to its address.
/// Its pack isn't downloaded: they see where it comes from first.
#[tauri::command]
pub async fn inspect_join(
    state: State<'_, AppState>,
    address: String,
    pack: Option<String>,
) -> Res<JoinPreview> {
    let seen = swoop_core::join::inspect(&state.dirs, &address, pack.as_deref())
        .await
        .map_err(err)?;
    Ok(JoinPreview {
        address: seen.address,
        game: seen.game,
        loader: seen.loader.map(instance::loader_slug),
        pack: seen.pack,
        online: seen.status.players_online,
        max: seen.status.players_max,
        latency_ms: seen.status.latency_ms,
    })
}

/// The plan for a join. One that came from a link follows the stricter rules for links.
pub(crate) async fn join_plan(
    state: &AppState,
    address: &str,
    pack: Option<&str>,
    from_link: bool,
) -> Res<swoop_core::join::JoinPlan> {
    use swoop_core::join::{plan_link, plan_with};
    if from_link {
        plan_link(&state.net, &state.dirs, address, pack).await
    } else {
        plan_with(&state.net, &state.dirs, address, pack).await
    }
    .map_err(err)
}

/// Ping a server and work out what it needs (version, loader, the Beacon's pack).
/// `pack`: `modrinth:<version id>` from an invite link, used when the server advertises none.
#[tauri::command]
pub async fn plan_join(
    state: State<'_, AppState>,
    address: String,
    pack: Option<String>,
    from_link: bool,
) -> Res<JoinInfo> {
    let address = address.trim().to_string();
    let plan = join_plan(&state, &address, pack.as_deref(), from_link).await?;
    Ok(JoinInfo {
        address,
        game: plan.game.clone(),
        loader: instance::loader_slug(plan.loader),
        pack: plan.pack.as_ref().map(info),
        instance: plan.instance.clone(),
        online: plan.status.players_online,
        max: plan.status.players_max,
        latency_ms: plan.status.latency_ms,
        motd: plan.status.motd.clone(),
        swoop: plan.status.swoop.is_some(),
    })
}

// ---------- CurseForge zips ----------

#[derive(Serialize)]
pub struct ZipInfo {
    pub name: String,
    pub version: String,
    pub game: String,
    /// "forge", "neoforge", "fabric" or "quilt".
    pub loader: Option<String>,
    /// How many mods the pack lists.
    pub mods: usize,
    /// Whether Swoop can download them (it has a CurseForge key); else they're listed for
    /// the player.
    pub key: bool,
}

fn read_zip_file(path: &str) -> Res<Vec<u8>> {
    if !path.to_ascii_lowercase().ends_with(".zip") {
        return Err("CurseForge modpacks are .zip files".into());
    }
    block_in_place(|| std::fs::read(path)).map_err(|e| format!("couldn't read {path}: {e}"))
}

/// What's inside a CurseForge modpack zip the player picked.
#[tauri::command(async)]
pub fn read_curseforge_zip(state: State<'_, AppState>, path: String) -> Res<ZipInfo> {
    let bytes = read_zip_file(&path)?;
    let (name, version, game, loader, mods) =
        swoop_core::modpacks::curseforge::zip_info(&bytes).map_err(err)?;
    Ok(ZipInfo {
        name,
        version,
        game,
        loader,
        mods,
        key: swoop_core::modpacks::curseforge::access(&state.dirs).available(),
    })
}

/// A CurseForge zip picked with the file picker: kept under imports/ by its hash. Returns
/// the stored path. The bytes come as the raw request body (raw.rs).
#[tauri::command(async)]
pub fn stage_curseforge_zip(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Res<String> {
    let (bytes, crate::raw::NoArgs {}) = crate::raw::file(&request)?;
    if bytes.len() > 1024 * 1024 * 1024 {
        return Err("that file is too big to be a modpack".into());
    }
    block_in_place(|| {
        if !swoop_core::modpacks::curseforge::is_pack_zip(bytes) {
            return Err("that zip isn't a CurseForge modpack (no manifest.json)".into());
        }
        let path = state
            .dirs
            .root
            .join("imports")
            .join(format!("{}.zip", swoop_core::net::sha1_hex(bytes)));
        swoop_core::net::write_atomic(&path, bytes).map_err(err)?;
        Ok(path.to_string_lossy().into_owned())
    })
}

// ---------- creating ----------

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum PackSource {
    /// A Modrinth version's .mrpack. With `project` and `version`, the instance follows the
    /// pack's updates.
    Modrinth {
        url: String,
        sha1: Option<String>,
        label: String,
        #[serde(default)]
        project: Option<String>,
        #[serde(default)]
        version: Option<String>,
    },
    /// A .mrpack on disk.
    File { path: String },
    /// A version of a modpack on another site (swoop-core `modpacks`).
    Provider {
        provider: String,
        pack: String,
        version: String,
        label: String,
    },
    /// A CurseForge modpack zip on disk.
    Curseforge { path: String },
}

#[derive(Debug, Clone, Deserialize)]
pub struct NewInstance {
    pub name: String,
    pub game_version: String,
    /// Force vanilla; otherwise the right Fabric for the version (or `loader`).
    #[serde(default)]
    pub vanilla: bool,
    /// "fabric", "legacy-fabric", "quilt", "forge", "neoforge" or "vanilla"; wins over
    /// `vanilla`. A modpack's own loader wins over both once the pack is read.
    #[serde(default)]
    pub loader: Option<String>,
    /// The loader's version; the recommended build when absent.
    #[serde(default)]
    pub loader_version: Option<String>,
    pub icon: Option<String>,
    pub memory_mb: u32,
    #[serde(default)]
    pub features: Vec<String>,
    pub pack: Option<PackSource>,
    pub server: Option<String>,
}

/// The image servers of the sites modpacks come from.
const ICON_HOSTS: [&str; 5] = [
    "modrinth.com",
    "forgecdn.net",
    "feed-the-beast.com",
    "atlcdn.net",
    "technicpack.net",
];
const MAX_ICON: usize = 4 * 1024 * 1024;

fn icon_host(url: &str) -> bool {
    tauri::Url::parse(url).is_ok_and(|u| {
        u.scheme() == "https"
            && u.host_str().is_some_and(|host| {
                ICON_HOSTS.iter().any(|h| {
                    host == *h || host.strip_suffix(h).is_some_and(|sub| sub.ends_with('.'))
                })
            })
    })
}

/// A modpack icon as it is on its site; the window shrinks it to the instance's own. Not all of
/// them let a web page read their images.
#[tauri::command]
pub async fn pack_icon(state: State<'_, AppState>, url: String) -> Res<tauri::ipc::Response> {
    if !icon_host(&url) {
        return Err("that icon isn't from a modpack site".into());
    }
    let bytes = state.net.bytes(&url).await.map_err(err)?;
    if bytes.len() > MAX_ICON {
        return Err("that icon is too big".into());
    }
    Ok(tauri::ipc::Response::new(bytes))
}

/// Uploaded icons are small PNG data URLs; anything else must be a known icon id.
fn check_icon(icon: &Option<String>) -> Res<()> {
    match icon {
        Some(i) if i.starts_with("data:image/png;base64,") && i.len() <= 64 * 1024 => Ok(()),
        Some(i) if i.len() <= 32 && i.chars().all(|c| c.is_ascii_lowercase() || c == '-') => Ok(()),
        Some(_) => Err("icons are a built-in icon or a PNG under 48 KB".into()),
        None => Ok(()),
    }
}

/// Creates the instance and returns at once; preparing it (downloads) runs on, reported as
/// `progress` and `game-state` events, ending in "stopped" (ready) or an error. Cancelling it
/// (`stop`) removes the instance again.
#[tauri::command]
pub async fn create_instance(
    app: AppHandle,
    state: State<'_, AppState>,
    spec: NewInstance,
) -> Res<Instance> {
    instance::validate_name(&spec.name).map_err(err)?;
    check_icon(&spec.icon)?;
    if !(512..=32768).contains(&spec.memory_mb) {
        return Err("memory must be between 512 MB and 32 GB".into());
    }
    // A dropped pack is read now, so a bad file fails here rather than mid-install.
    let file_pack = match &spec.pack {
        Some(PackSource::File { path }) => Some(read_pack_file(path)?),
        _ => None,
    };
    let pack_loader = file_pack.as_ref().and_then(|p| p.loader.clone());
    let loader = match (&pack_loader, spec.loader.as_deref()) {
        (Some((l, _)), _) => *l,
        (None, Some(slug)) => Loader::parse(slug).ok_or("unknown mod loader")?,
        (None, None) if spec.vanilla => Loader::Vanilla,
        (None, None) => Loader::for_game(&state.net, &spec.game_version)
            .await
            .map_err(err)?,
    };

    let mut inst = Instance::new(&spec.name, &spec.game_version, loader);
    inst.loader_version = match pack_loader {
        Some((_, v)) => Some(v),
        None => spec.loader_version.clone().filter(|v| !v.trim().is_empty()),
    };
    inst.icon = spec.icon.clone();
    inst.memory_mb = spec.memory_mb;
    // New instances follow Settings → Defaults: the memory when the creator kept the default
    // (it starts there when one is set), and the JVM arguments (they have none of their own).
    let prefs = swoop_core::prefs::Prefs::load(&state.dirs);
    inst.profile.launch.default_memory = prefs.default_memory_mb == Some(spec.memory_mb);
    inst.profile.launch.default_jvm_args = true;
    inst.features = spec.features.clone();
    inst.server = spec.server.clone().filter(|s| !s.trim().is_empty());
    inst.pack = match (&spec.pack, &file_pack) {
        (Some(PackSource::Modrinth { label, .. } | PackSource::Provider { label, .. }), _) => {
            Some(label.clone())
        }
        (_, Some(p)) => Some(format!("{} {}", p.name, p.version_id)),
        _ => None,
    };
    if let Some(PackSource::Provider {
        provider,
        pack,
        version,
        ..
    }) = &spec.pack
    {
        let p = swoop_core::modpacks::Provider::parse(provider).ok_or("unknown modpack site")?;
        swoop_core::modpacks::check_id(pack).map_err(err)?;
        swoop_core::modpacks::check_id(version).map_err(err)?;
        if p == swoop_core::modpacks::Provider::Modrinth {
            return Err("Modrinth packs come as a .mrpack".into());
        }
    }
    if let Some(PackSource::Curseforge { path }) = &spec.pack {
        read_zip_file(path)?;
    }
    if spec.pack.is_some() {
        inst.source = Some("modrinth".into());
    }
    instance::create(&state.dirs, &inst).map_err(err)?;

    let mut work = Work::claim(&app, &inst.name)?;
    work.show();
    let (app2, inst2) = (app.clone(), inst.clone());
    tauri::async_runtime::spawn(async move {
        let state = app2.state::<AppState>();
        let install = prepare(&app2, &state.net, &state.dirs, &inst2, spec.pack, file_pack);
        if let Err(None) = work.run(install).await {
            discard_cancelled(&state.dirs, &inst2.name);
        }
        work.finish();
    });
    Ok(inst)
}

pub(crate) fn reporter(app: &AppHandle, name: &str) -> swoop_core::Reporter {
    let (app, name) = (app.clone(), name.to_string());
    Arc::new(move |event| {
        let payload = match event {
            Event::Stage(s) => ProgressPayload {
                instance: name.clone(),
                stage: Some(s),
                done: None,
                total: None,
            },
            Event::Progress { done, total } => ProgressPayload {
                instance: name.clone(),
                stage: None,
                done: Some(done),
                total: Some(total),
            },
        };
        let _ = app.emit("progress", payload);
    })
}

async fn prepare(
    app: &AppHandle,
    net: &Net,
    dirs: &swoop_core::Dirs,
    inst: &Instance,
    source: Option<PackSource>,
    file_pack: Option<Pack>,
) -> Result<(), String> {
    let report = reporter(app, &inst.name);
    // Other sites' packs and CurseForge zips: read into the common shape, then installed
    // (game version and loader follow the pack).
    let resolved = match &source {
        Some(PackSource::Provider {
            provider,
            pack,
            version,
            ..
        }) => {
            let p =
                swoop_core::modpacks::Provider::parse(provider).ok_or("unknown modpack site")?;
            Some(
                swoop_core::modpacks::resolve(net, dirs, p, pack, version, &report)
                    .await
                    .map_err(err)?,
            )
        }
        Some(PackSource::Curseforge { path }) => {
            let bytes = read_zip_file(path)?;
            Some(
                swoop_core::modpacks::curseforge::from_zip(net, dirs, bytes, &report)
                    .await
                    .map_err(err)?,
            )
        }
        _ => None,
    };
    if let Some(resolved) = resolved {
        let inst = swoop_core::modpacks::install_into(net, dirs, inst, &resolved, &report)
            .await
            .map_err(err)?;
        for note in &resolved.notes {
            report(Event::Stage(note.clone()));
        }
        if inst.loader() != Loader::Vanilla {
            install_extras(net, &inst, &inst.dir(dirs), &report).await;
        }
        report(Event::Stage("Ready".into()));
        return Ok(());
    }
    let modrinth_link = match &source {
        Some(PackSource::Modrinth {
            project: Some(project),
            version: Some(version),
            label,
            ..
        }) => Some((project.clone(), version.clone(), label.clone())),
        _ => None,
    };
    let pack = match (source, file_pack) {
        (_, Some(p)) => Some(p),
        (Some(PackSource::Modrinth { url, sha1, .. }), None) => {
            if !url.starts_with("https://cdn.modrinth.com/") {
                return Err("modpacks download from Modrinth's CDN only".into());
            }
            report(Event::Stage("Downloading the modpack".into()));
            let bytes = net.bytes(&url).await.map_err(err)?;
            if let Some(want) = sha1
                && swoop_core::net::sha1_hex(&bytes) != want
            {
                return Err("the modpack download didn't match its hash".into());
            }
            Some(mrpack::read(bytes).map_err(err)?)
        }
        _ => None,
    };
    // A Modrinth pack's exact loader version is only known once it's read.
    let mut inst = inst.clone();
    if let Some((loader, version)) = pack.as_ref().and_then(|p| p.loader.clone())
        && (inst.loader() != loader || inst.loader_version.as_deref() != Some(version.as_str()))
    {
        inst.loader = loader.slug().into();
        inst.loader_version = Some(version);
        instance::save(dirs, &inst).map_err(err)?;
    }
    // A Modrinth pack picked in the creator follows the pack's updates.
    if let (Some((project, version, label)), Some(p)) = (modrinth_link, &pack) {
        inst.profile.modpack = Some(swoop_core::profile::ModpackLink {
            provider: None,
            project_id: project,
            version_id: version,
            title: p.name.clone(),
            version_number: label
                .strip_prefix(&format!("{} ", p.name))
                .unwrap_or(&p.version_id)
                .to_string(),
        });
        instance::save(dirs, &inst).map_err(err)?;
    }
    let inst = &inst;
    swoop_core::install_instance(net, dirs, inst, &report)
        .await
        .map_err(err)?;
    let dir = inst.dir(dirs);
    if let Some(pack) = &pack {
        mrpack::install(net, pack, &dir, &report)
            .await
            .map_err(err)?;
    }
    if inst.loader() != Loader::Vanilla {
        install_extras(net, inst, &dir, &report).await;
    }
    report(Event::Stage("Ready".into()));
    Ok(())
}

/// Swoop Essentials (and the shaders extra): what to add comes from swoop-core's roles data
/// for this exact version and loader. Nothing already in the instance is added again (a
/// modpack like Fabulously Optimized gets nothing new), and failures only skip that mod.
async fn install_extras(net: &Net, inst: &Instance, dir: &Path, report: &swoop_core::Reporter) {
    let essentials = inst.features.iter().any(|f| f == "essentials");
    let shaders = inst.features.iter().any(|f| f == "shaders");
    if !essentials && !shaders {
        return;
    }
    let target = swoop_core::content::Target::of(inst);
    report(Event::Stage("Adding performance mods".into()));
    let plan =
        match swoop_core::essentials::plan_for(net, dir, &target, shaders, inst.pack.as_deref())
            .await
        {
            Ok(mut p) => {
                // Only shaders asked for: keep just the shaders entries.
                if !essentials {
                    let roles = swoop_core::roles::get();
                    let wanted: Vec<String> = roles
                        .profile(&target.game, &target.loader)
                        .map(|pr| pr.shaders.clone())
                        .unwrap_or_default();
                    p.items.retain(|i| wanted.contains(&i.slug));
                }
                p
            }
            Err(e) => {
                report(Event::Stage(format!("Skipped performance mods: {e}")));
                return;
            }
        };
    match swoop_core::essentials::apply(net, dir, &target, &plan, report).await {
        Ok(problems) => {
            for p in problems {
                report(Event::Stage(format!("Skipped {p}")));
            }
        }
        Err(e) => report(Event::Stage(format!("Skipped performance mods: {e}"))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_query_values() {
        assert_eq!(encode(r#"["fabric"]"#), "%5B%22fabric%22%5D");
        assert_eq!(encode("fabulously optimized"), "fabulously%20optimized");
    }

    #[test]
    fn pack_icons_come_from_pack_sites() {
        assert!(icon_host("https://cdn.modrinth.com/data/x/icon.webp"));
        assert!(icon_host("https://media.forgecdn.net/avatars/1.png"));
        for bad in [
            "http://cdn.modrinth.com/x.png",
            "https://evilmodrinth.com/x.png",
            "https://modrinth.com.example.org/x.png",
            "https://127.0.0.1/x.png",
            "file:///etc/passwd",
        ] {
            assert!(!icon_host(bad), "{bad}");
        }
    }

    #[test]
    fn icons() {
        assert!(check_icon(&None).is_ok());
        assert!(check_icon(&Some("grass".into())).is_ok());
        assert!(check_icon(&Some("data:image/png;base64,AAAA".into())).is_ok());
        assert!(check_icon(&Some("../../etc".into())).is_err());
        assert!(check_icon(&Some("data:text/html;base64,AAAA".into())).is_err());
    }

    #[test]
    fn new_instance_json() {
        let spec: NewInstance = serde_json::from_str(
            r#"{"name":"FO","game_version":"1.21.4","icon":"grass","memory_mb":4096,
                "features":["essentials"],"pack":{"kind":"modrinth","url":"https://cdn.modrinth.com/x.mrpack","sha1":null,"label":"FO 1.0"},"server":null}"#,
        )
        .unwrap();
        assert!(matches!(spec.pack, Some(PackSource::Modrinth { .. })));
        assert!(!spec.vanilla);
        let spec: NewInstance = serde_json::from_str(
            r#"{"name":"T2","game_version":"1.12.2","icon":"grass","memory_mb":4096,
                "pack":{"kind":"provider","provider":"technic","pack":"tekkit-2","version":"1.2.6","label":"Tekkit 2 1.2.6"},"server":null}"#,
        )
        .unwrap();
        assert!(matches!(spec.pack, Some(PackSource::Provider { .. })));
    }
}

// ---------- mod loaders ----------

#[derive(Serialize)]
pub struct LoaderChoice {
    pub loader: &'static str,
    /// The version installed when the player doesn't pick one.
    pub default_version: Option<String>,
    pub builds: Vec<swoop_core::loader::LoaderBuild>,
}

/// The game versions a loader has builds for ("fabric" also covers Legacy Fabric's).
#[tauri::command]
pub async fn loader_games(state: State<'_, AppState>, loader: String) -> Res<Vec<String>> {
    let l = Loader::parse(&loader).ok_or_else(|| format!("unknown loader {loader}"))?;
    let mut out = swoop_core::loader::games(&state.net, l)
        .await
        .map_err(err)?;
    if l == Loader::Fabric
        && let Ok(old) = swoop_core::loader::games(&state.net, Loader::LegacyFabric).await
    {
        out.extend(
            old.into_iter()
                .filter(|g| !out.contains(g))
                .collect::<Vec<_>>(),
        );
    }
    Ok(out)
}

/// The loaders that can run `game`, each with its builds (newest first, at most 60).
#[tauri::command]
pub async fn loader_choices(state: State<'_, AppState>, game: String) -> Res<Vec<LoaderChoice>> {
    let mut out = Vec::new();
    for loader in Loader::ALL {
        if loader == Loader::Vanilla {
            continue;
        }
        let mut builds = swoop_core::loader::builds(&state.net, loader, &game)
            .await
            .unwrap_or_default();
        if builds.is_empty() {
            continue;
        }
        let default_version = swoop_core::loader::pick_default(&builds);
        builds.truncate(60);
        out.push(LoaderChoice {
            loader: loader.slug(),
            default_version,
            builds,
        });
    }
    Ok(out)
}
