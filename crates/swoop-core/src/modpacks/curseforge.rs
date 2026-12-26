//! CurseForge modpacks. CurseForge's API needs an API key, so every call goes through
//! [`Access`], which picks a route: the player's own key straight to CurseForge, else Swoop's
//! proxy (`/v1/curseforge` on Swoop's API, which adds Swoop's key: docs/swoop-api.md), else
//! a key built into the release, used only while the proxy is down. When nothing answers,
//! browsing says CurseForge can't be reached, and a CurseForge modpack zip still installs:
//! its overrides go in and its mods are listed for the player to download.
//!
//! Downloads never go through the proxy: file links point at CurseForge's CDN, which needs no
//! key. Mod authors can forbid other apps from downloading their files
//! (`allowModDistribution: false`); those are never downloaded by Swoop, only listed with a
//! link to their CurseForge page, like Prism does.

use super::{Hit, ManualFile, Provider, Resolved, Version};
use crate::content::{self, Kind, Modrinth, Target};
use crate::discover;
use crate::mrpack::{Overrides, Pack, PackFile};
use crate::profile::ModpackLink;
use crate::{Dirs, Event, Net, Reporter};
use anyhow::{Context, Result, bail};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use std::collections::HashMap;
use std::io::Read;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};

/// CurseForge's own API, for calls with a key.
const DIRECT: &str = "https://api.curseforge.com/v1";
/// Swoop's proxy, under Swoop's API (crate::cloud).
const PROXY_PATH: &str = "/v1/curseforge";
/// How long a call through the proxy may take before Swoop tries its fallback.
const PROXY_TIMEOUT: Duration = Duration::from_secs(10);
/// How long the proxy is skipped after it failed, while there's a fallback to use instead.
const PROXY_DOWN_FOR: Duration = Duration::from_secs(5 * 60);
/// The header every answer from Swoop's proxy carries (errors too).
const PROXY_HEADER: &str = "x-swoop-proxy";
const MINECRAFT: u32 = 432;
const MODPACKS: u32 = 4471;
/// Swoop's CurseForge API key, built in by release builds: a fallback for when the proxy
/// can't be reached.
const BUILT_IN_KEY: Option<&str> = option_env!("SWOOP_CURSEFORGE_KEY");
/// The error when no route to CurseForge works; the app shows its own words for it.
pub const NO_KEY: &str = "CURSEFORGE_KEY: CurseForge can't be reached right now";
/// The same, when Swoop's own server answered that it has no CurseForge access: trying again
/// soon won't help.
pub const NOT_SET_UP: &str = "CURSEFORGE_KEY: CurseForge isn't available in Swoop yet";

/// When the proxy last failed (shared by every [`Access`] in the process).
static PROXY_DOWN: LazyLock<Arc<Mutex<Option<Instant>>>> = LazyLock::new(Default::default);

/// One way to CurseForge's API.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Route {
    /// The player's own key (or `SWOOP_CURSEFORGE_KEY` in the environment), direct.
    Own,
    /// Swoop's proxy: no key in the launcher.
    Proxy,
    /// The key built into this build, direct.
    BuiltIn,
}

/// How Swoop reaches CurseForge's API, and the calls themselves.
#[derive(Clone)]
pub struct Access {
    own: Option<String>,
    proxy: Option<String>,
    built_in: Option<String>,
    direct: String,
    down: Arc<Mutex<Option<Instant>>>,
}

impl std::fmt::Debug for Access {
    // Never prints a key.
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Access")
            .field("own", &self.own.is_some())
            .field("proxy", &self.proxy)
            .field("built_in", &self.built_in.is_some())
            .finish()
    }
}

fn nonempty(k: Option<String>) -> Option<String> {
    k.map(|k| k.trim().to_string()).filter(|k| !k.is_empty())
}

/// How to reach CurseForge for this player: their own key (or `SWOOP_CURSEFORGE_KEY` in the
/// environment, for development), Swoop's proxy (at `SWOOP_API_URL`, for a local
/// `wrangler dev`, else Swoop's API), and the key built in.
pub fn access(dirs: &Dirs) -> Access {
    let own = nonempty(std::env::var("SWOOP_CURSEFORGE_KEY").ok())
        .or_else(|| nonempty(crate::prefs::Prefs::load(dirs).curseforge_key));
    let api = std::env::var("SWOOP_API_URL")
        .ok()
        .filter(|u| !u.trim().is_empty())
        .unwrap_or_else(|| crate::cloud::API_URL.to_string());
    Access {
        own,
        proxy: Some(format!("{}{PROXY_PATH}", api.trim_end_matches('/'))),
        built_in: nonempty(BUILT_IN_KEY.map(String::from)),
        direct: DIRECT.into(),
        down: PROXY_DOWN.clone(),
    }
}

/// Whether this build has a key of its own (a fallback when the proxy is down).
pub fn has_built_in_key() -> bool {
    BUILT_IN_KEY.is_some_and(|k| !k.trim().is_empty())
}

/// Whether an error means no route to CurseForge worked (the app explains it in its own words).
pub fn unreachable(e: &anyhow::Error) -> bool {
    e.chain()
        .any(|c| c.to_string().starts_with("CURSEFORGE_KEY"))
}

/// What a try through the proxy means for the next route.
#[derive(Debug, PartialEq, Eq)]
enum Proxied {
    /// The proxy answered: use it, even an error (a missing project, a rate limit).
    Answered,
    /// Unreachable, `503` (no key on the server), or not Swoop's proxy: fall back.
    Down,
}

fn proxied(res: &reqwest::Result<reqwest::Response>) -> Proxied {
    match res {
        Ok(r) if r.status().as_u16() != 503 && r.headers().contains_key(PROXY_HEADER) => {
            Proxied::Answered
        }
        _ => Proxied::Down,
    }
}

impl Access {
    /// The routes to try, in order. The player's own key is the only one when they have it.
    /// The proxy is skipped for a few minutes after it failed, if there's a built-in key to
    /// use instead (with nothing else to try, it's always tried).
    pub(crate) fn routes(&self) -> Vec<Route> {
        if self.own.is_some() {
            return vec![Route::Own];
        }
        let mut out = Vec::new();
        if self.proxy.is_some() && !(self.proxy_down() && self.built_in.is_some()) {
            out.push(Route::Proxy);
        }
        if self.built_in.is_some() {
            out.push(Route::BuiltIn);
        }
        out
    }

    /// Whether some route is worth trying: a key, or a proxy not known to be down.
    pub fn available(&self) -> bool {
        self.own.is_some()
            || self.built_in.is_some()
            || (self.proxy.is_some() && !self.proxy_down())
    }

    /// The player uses their own key.
    pub fn own(&self) -> bool {
        self.own.is_some()
    }

    fn proxy_down(&self) -> bool {
        self.down
            .lock()
            .ok()
            .and_then(|d| *d)
            .is_some_and(|at| at.elapsed() < PROXY_DOWN_FOR)
    }

    fn set_proxy_down(&self, down: bool) {
        if let Ok(mut d) = self.down.lock() {
            *d = down.then(Instant::now);
        }
    }

    fn base_and_key(&self, route: Route) -> (&str, Option<&str>) {
        match route {
            Route::Own => (&self.direct, self.own.as_deref()),
            Route::BuiltIn => (&self.direct, self.built_in.as_deref()),
            Route::Proxy => (self.proxy.as_deref().unwrap_or_default(), None),
        }
    }

    /// One call to CurseForge's API (`path` from `/mods…`), by the first route that answers.
    async fn send(
        &self,
        net: &Net,
        path: &str,
        body: Option<&serde_json::Value>,
    ) -> Result<reqwest::Response> {
        let mut not_set_up = false;
        for route in self.routes() {
            let (base, key) = self.base_and_key(route);
            let url = format!("{base}{path}");
            let mut req = match body {
                Some(b) => net.client().post(&url).json(b),
                None => net.client().get(&url),
            }
            .header("accept", "application/json");
            if let Some(key) = key {
                req = req.header("x-api-key", key);
            }
            if route == Route::Proxy {
                req = req.timeout(PROXY_TIMEOUT);
            }
            let res = req.send().await;
            if route == Route::Proxy {
                if proxied(&res) == Proxied::Down {
                    not_set_up = res.is_ok_and(|r| r.headers().contains_key(PROXY_HEADER));
                    self.set_proxy_down(true);
                    continue;
                }
                self.set_proxy_down(false);
            }
            let res = res.context("reaching CurseForge")?;
            check(&res, route)?;
            return Ok(res);
        }
        bail!(if not_set_up { NOT_SET_UP } else { NO_KEY })
    }
}

#[derive(Deserialize)]
struct Data<T> {
    data: T,
}

async fn get<T: DeserializeOwned>(net: &Net, access: &Access, path: &str) -> Result<T> {
    Ok(get_whole::<Data<T>>(net, access, path).await?.data)
}

/// The whole reply, for the ones with more than `data` (search's `pagination`).
async fn get_whole<T: DeserializeOwned>(net: &Net, access: &Access, path: &str) -> Result<T> {
    let res = access.send(net, path, None).await?;
    res.json::<T>().await.context("reading CurseForge's reply")
}

async fn post<T: DeserializeOwned>(
    net: &Net,
    access: &Access,
    path: &str,
    body: serde_json::Value,
) -> Result<T> {
    let res = access.send(net, path, Some(&body)).await?;
    Ok(res
        .json::<Data<T>>()
        .await
        .context("reading CurseForge's reply")?
        .data)
}

fn check(res: &reqwest::Response, route: Route) -> Result<()> {
    match (res.status().as_u16(), route) {
        (200..=299, _) => Ok(()),
        (401 | 403, Route::Own) => bail!("CurseForge didn't accept your API key"),
        (401 | 403, _) => bail!("CurseForge didn't accept the API key"),
        (429, _) => bail!("CurseForge is busy right now: try again in a minute"),
        (502 | 504, Route::Proxy) => bail!(
            "CurseForge isn't answering right now ({})",
            res.status().as_u16()
        ),
        (s, _) => bail!("CurseForge answered {s}"),
    }
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Mod {
    id: u64,
    name: String,
    #[serde(default, deserialize_with = "super::nullable")]
    summary: String,
    #[serde(default, deserialize_with = "super::nullable")]
    download_count: f64,
    #[serde(default)]
    logo: Option<Logo>,
    #[serde(default, deserialize_with = "super::nullable")]
    authors: Vec<Author>,
    #[serde(default, deserialize_with = "super::nullable")]
    links: Links,
    #[serde(default, deserialize_with = "super::nullable")]
    latest_files_indexes: Vec<FileIndex>,
    #[serde(default)]
    class_id: Option<u32>,
    #[serde(default)]
    allow_mod_distribution: Option<bool>,
    #[serde(default, deserialize_with = "super::nullable")]
    screenshots: Vec<Screenshot>,
    #[serde(default, deserialize_with = "super::nullable")]
    categories: Vec<CfCategory>,
    #[serde(default)]
    date_modified: Option<String>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Logo {
    thumbnail_url: Option<String>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Screenshot {
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    thumbnail_url: Option<String>,
    url: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CfCategory {
    id: u64,
    name: String,
    #[serde(default)]
    class_id: Option<u32>,
    #[serde(default)]
    parent_category_id: Option<u64>,
    #[serde(default)]
    is_class: Option<bool>,
}

#[derive(Deserialize, Debug)]
struct Author {
    name: String,
}

#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
struct Links {
    website_url: Option<String>,
    #[serde(default)]
    wiki_url: Option<String>,
    #[serde(default)]
    issues_url: Option<String>,
    #[serde(default)]
    source_url: Option<String>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
struct FileIndex {
    game_version: String,
    /// 1 Forge, 4 Fabric, 5 Quilt, 6 NeoForge.
    #[serde(default)]
    mod_loader: Option<u8>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Dependency {
    mod_id: u64,
    /// 2 optional, 3 required, 5 incompatible (the others are embedded or tools).
    relation_type: u8,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CfFile {
    id: u64,
    #[serde(default, deserialize_with = "super::nullable")]
    mod_id: u64,
    #[serde(default)]
    file_date: Option<String>,
    #[serde(default, deserialize_with = "super::nullable")]
    dependencies: Vec<Dependency>,
    #[serde(default, deserialize_with = "super::nullable")]
    display_name: String,
    #[serde(default, deserialize_with = "super::nullable")]
    file_name: String,
    #[serde(default, deserialize_with = "super::nullable")]
    release_type: u8,
    #[serde(default, deserialize_with = "super::nullable")]
    game_versions: Vec<String>,
    #[serde(default)]
    download_url: Option<String>,
    #[serde(default, deserialize_with = "super::nullable")]
    is_server_pack: bool,
    #[serde(default, deserialize_with = "super::nullable")]
    hashes: Vec<Hash>,
    #[serde(default)]
    file_length: Option<u64>,
}

#[derive(Deserialize, Debug)]
struct Hash {
    value: String,
    algo: u8,
}

pub async fn search(net: &Net, access: &Access, query: &str) -> Result<Vec<Hit>> {
    let mut path = format!(
        "/mods/search?gameId={MINECRAFT}&classId={MODPACKS}&sortField=2&sortOrder=desc&pageSize=24"
    );
    if !query.is_empty() {
        path.push_str(&format!("&searchFilter={}", super::encode(query)));
    }
    let mods: Vec<Mod> = get(net, access, &path).await?;
    Ok(mods.into_iter().map(hit).collect())
}

pub(crate) fn hit(m: Mod) -> Hit {
    let mut games: Vec<String> = Vec::new();
    for f in &m.latest_files_indexes {
        if !games.contains(&f.game_version) {
            games.push(f.game_version.clone());
        }
    }
    games.sort_by(|a, b| crate::loader::compare_versions(b, a));
    Hit {
        provider: Provider::Curseforge,
        id: m.id.to_string(),
        title: m.name,
        description: m.summary,
        icon_url: m.logo.and_then(|l| l.thumbnail_url),
        downloads: m.download_count as u64,
        game_versions: games,
        author: m.authors.first().map(|a| a.name.clone()),
        url: m.links.website_url,
    }
}

pub async fn versions(net: &Net, access: &Access, id: &str) -> Result<Vec<Version>> {
    let files: Vec<CfFile> = get(net, access, &format!("/mods/{id}/files?pageSize=50")).await?;
    Ok(file_versions(files))
}

pub(crate) fn file_versions(files: Vec<CfFile>) -> Vec<Version> {
    let mut files: Vec<CfFile> = files.into_iter().filter(|f| !f.is_server_pack).collect();
    files.sort_by_key(|f| std::cmp::Reverse(f.id));
    files
        .into_iter()
        .map(|f| {
            let game = f
                .game_versions
                .iter()
                .filter(|v| v.starts_with(|c: char| c.is_ascii_digit()))
                .max_by(|a, b| crate::loader::compare_versions(a, b))
                .cloned();
            let loader = f
                .game_versions
                .iter()
                .map(|v| v.to_ascii_lowercase())
                .find(|v| ["neoforge", "forge", "fabric", "quilt"].contains(&v.as_str()));
            Version {
                id: f.id.to_string(),
                name: if f.display_name.is_empty() {
                    f.file_name
                } else {
                    f.display_name
                },
                game,
                loader,
                stable: f.release_type == 1,
                released: None,
            }
        })
        .collect()
}

pub async fn resolve(
    net: &Net,
    dirs: &Dirs,
    id: &str,
    version: &str,
    report: &Reporter,
) -> Result<Resolved> {
    let access = access(dirs);
    let m: Mod = get(net, &access, &format!("/mods/{id}")).await?;
    let f: CfFile = get(net, &access, &format!("/mods/{id}/files/{version}")).await?;
    let url = f
        .download_url
        .clone()
        .context("this pack's author doesn't let other apps download it: download it from CurseForge and import the zip")?;
    report(Event::Stage(format!("Downloading {}", m.name)));
    let sha1 = sha1_of(&f.hashes);
    let bytes = super::cached_download(net, dirs, &url, None, sha1.as_deref()).await?;
    let mut resolved = from_zip(net, dirs, bytes, report).await?;
    resolved.link = Some(ModpackLink {
        provider: Some(Provider::Curseforge.slug().into()),
        project_id: id.to_string(),
        version_id: version.to_string(),
        title: m.name.clone(),
        version_number: f.display_name.clone(),
    });
    Ok(resolved)
}

fn sha1_of(hashes: &[Hash]) -> Option<String> {
    hashes
        .iter()
        .find(|h| h.algo == 1)
        .map(|h| h.value.to_ascii_lowercase())
}

fn md5_of(hashes: &[Hash]) -> Option<String> {
    hashes
        .iter()
        .find(|h| h.algo == 2)
        .map(|h| h.value.to_ascii_lowercase())
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Manifest {
    minecraft: Minecraft,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    version: Option<String>,
    #[serde(default)]
    overrides: Option<String>,
    #[serde(default, deserialize_with = "super::nullable")]
    files: Vec<ManifestFile>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Minecraft {
    version: String,
    #[serde(default, deserialize_with = "super::nullable")]
    mod_loaders: Vec<ModLoader>,
}

#[derive(Deserialize, Debug)]
struct ModLoader {
    id: String,
    #[serde(default, deserialize_with = "super::nullable")]
    primary: bool,
}

#[derive(Deserialize, Debug)]
struct ManifestFile {
    #[serde(rename = "projectID")]
    project_id: u64,
    #[serde(rename = "fileID")]
    file_id: u64,
    #[serde(default = "yes")]
    required: bool,
}

fn yes() -> bool {
    true
}

/// A CurseForge file a pack names.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FileRef {
    /// Where it goes, when the pack says (FTB does); else worked out from the project's class.
    pub path: Option<String>,
    pub project: u64,
    pub file: u64,
    pub required: bool,
}

/// Whether a zip is a CurseForge modpack (has a `manifest.json` naming Minecraft).
pub fn is_pack_zip(bytes: &[u8]) -> bool {
    read_manifest(bytes).is_ok()
}

fn read_manifest(bytes: &[u8]) -> Result<Manifest> {
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).context("not a zip")?;
    let mut json = Vec::new();
    zip.by_name("manifest.json")
        .context("not a CurseForge modpack (no manifest.json)")?
        .take(16 * 1024 * 1024)
        .read_to_end(&mut json)?;
    serde_json::from_slice(&json).context("reading manifest.json")
}

/// The name, version, Minecraft version and loader slug of a CurseForge zip, for the creator
/// to show before installing.
pub fn zip_info(bytes: &[u8]) -> Result<(String, String, String, Option<String>, usize)> {
    let m = read_manifest(bytes)?;
    let loader = primary_loader(&m).map(|l| l.split('-').next().unwrap_or("").to_string());
    Ok((
        m.name.clone().unwrap_or_default(),
        m.version.clone().unwrap_or_default(),
        m.minecraft.version.clone(),
        loader,
        m.files.len(),
    ))
}

fn primary_loader(m: &Manifest) -> Option<&str> {
    m.minecraft
        .mod_loaders
        .iter()
        .find(|l| l.primary)
        .or(m.minecraft.mod_loaders.first())
        .map(|l| l.id.as_str())
}

/// A CurseForge modpack zip (downloaded, or picked by the player): its overrides, and its
/// mods through the API when CurseForge can be reached, else listed for the player.
pub async fn from_zip(
    net: &Net,
    dirs: &Dirs,
    bytes: Vec<u8>,
    report: &Reporter,
) -> Result<Resolved> {
    let m = read_manifest(&bytes)?;
    let game = m.minecraft.version.clone();
    let loader = match primary_loader(&m).and_then(|l| l.split_once('-')) {
        Some((name, version)) => {
            let version = version.strip_suffix(&format!("-{game}")).unwrap_or(version);
            super::loader_for(net, &game, name, version).await?
        }
        None => None,
    };
    let refs: Vec<FileRef> = m
        .files
        .iter()
        .map(|f| FileRef {
            path: None,
            project: f.project_id,
            file: f.file_id,
            required: f.required,
        })
        .collect();
    let access = access(dirs);
    if access.available() && !refs.is_empty() {
        report(Event::Stage(
            "Looking up the pack's mods on CurseForge".into(),
        ));
    }
    let (files, manual, reached) = fetch_files(net, &access, &refs).await?;
    let mut notes = Vec::new();
    if !reached && !manual.is_empty() {
        notes.push(format!(
            "CurseForge can't be reached right now, so the {} mods in this pack are listed for you to download.",
            manual.len()
        ));
    } else if !manual.is_empty() {
        notes.push(format!(
            "{} mods in this pack can only be downloaded from CurseForge's site.",
            manual.len()
        ));
    }
    let prefix = format!(
        "{}/",
        m.overrides
            .as_deref()
            .unwrap_or("overrides")
            .trim_matches('/')
    );
    let name = m.name.clone().unwrap_or_else(|| "CurseForge pack".into());
    let version = m.version.clone().unwrap_or_default();
    let keep = super::keep_of(&manual);
    let pack = Pack::from_parts(
        &format!("curseforge-zip:{}", crate::net::sha1_hex(&bytes)),
        &name,
        &version,
        Some(game),
        loader,
        files,
        vec![Overrides {
            bytes: std::sync::Arc::new(bytes),
            prefixes: vec![prefix],
        }],
        keep,
    )?;
    Ok(Resolved {
        pack,
        manual,
        link: None,
        notes,
        memory_mb: None,
    })
}

/// CurseForge files as pack files to download, the ones the player has to download (those
/// whose author forbids other apps; all of them when CurseForge can't be reached), and
/// whether CurseForge was reached.
pub(crate) async fn fetch_files(
    net: &Net,
    access: &Access,
    refs: &[FileRef],
) -> Result<(Vec<PackFile>, Vec<ManualFile>, bool)> {
    if refs.is_empty() {
        return Ok((Vec::new(), Vec::new(), true));
    }
    let by_hand = || -> Vec<ManualFile> {
        refs.iter()
            .filter(|r| r.required)
            .map(|r| ManualFile {
                path: r
                    .path
                    .clone()
                    .unwrap_or_else(|| format!("mods/curseforge-{}.jar", r.file)),
                name: format!("CurseForge project {}", r.project),
                file_name: r
                    .path
                    .as_ref()
                    .and_then(|p| p.rsplit('/').next().map(String::from)),
                url: format!("https://www.curseforge.com/projects/{}", r.project),
                sha1: None,
                md5: None,
                id: format!("curseforge:{}", r.project),
            })
            .collect()
    };
    if !access.available() {
        return Ok((Vec::new(), by_hand(), false));
    }
    let file_ids: Vec<u64> = refs.iter().map(|r| r.file).collect();
    let mod_ids: Vec<u64> = refs.iter().map(|r| r.project).collect();
    let asked = async {
        let files: Vec<CfFile> = post(
            net,
            access,
            "/mods/files",
            serde_json::json!({ "fileIds": file_ids }),
        )
        .await?;
        let mods: Vec<Mod> = post(
            net,
            access,
            "/mods",
            serde_json::json!({ "modIds": mod_ids, "filterPcOnly": false }),
        )
        .await?;
        anyhow::Ok((files, mods))
    };
    match asked.await {
        Ok((files, mods)) => {
            let (got, manual) = plan_files(refs, files, mods)?;
            Ok((got, manual, true))
        }
        Err(e) if unreachable(&e) => Ok((Vec::new(), by_hand(), false)),
        Err(e) => Err(e),
    }
}

/// Pure: CurseForge's answers into pack files and files for the player.
pub(crate) fn plan_files(
    refs: &[FileRef],
    files: Vec<CfFile>,
    mods: Vec<Mod>,
) -> Result<(Vec<PackFile>, Vec<ManualFile>)> {
    let files: HashMap<u64, CfFile> = files.into_iter().map(|f| (f.id, f)).collect();
    let mods: HashMap<u64, Mod> = mods.into_iter().map(|m| (m.id, m)).collect();
    let mut out = Vec::new();
    let mut manual = Vec::new();
    for r in refs {
        let f = files
            .get(&r.file)
            .with_context(|| format!("CurseForge has no file {}", r.file))?;
        let m = mods.get(&r.project);
        if f.file_name.is_empty() || f.file_name.contains(['/', '\\']) || f.file_name == ".." {
            bail!("CurseForge file {} has a bad name", r.file);
        }
        let folder = match m.and_then(|m| m.class_id) {
            Some(12) => "resourcepacks",
            Some(6552) => "shaderpacks",
            _ => "mods",
        };
        let path = r
            .path
            .clone()
            .unwrap_or_else(|| format!("{folder}/{}", f.file_name));
        let id = format!("curseforge:{}", r.project);
        let allowed = m.is_none_or(|m| m.allow_mod_distribution != Some(false));
        match (&f.download_url, allowed) {
            (Some(url), true) => out.push(PackFile {
                path,
                url: url.clone(),
                sha1: sha1_of(&f.hashes),
                md5: md5_of(&f.hashes),
                size: f.file_length,
                id: Some(id),
                disabled: !r.required,
                ..Default::default()
            }),
            _ if !r.required => {}
            _ => {
                let page = m
                    .and_then(|m| m.links.website_url.clone())
                    .unwrap_or_else(|| {
                        format!("https://www.curseforge.com/projects/{}", r.project)
                    });
                manual.push(ManualFile {
                    path,
                    name: m.map_or_else(|| f.display_name.clone(), |m| m.name.clone()),
                    file_name: Some(f.file_name.clone()),
                    url: format!("{}/download/{}", page.trim_end_matches('/'), f.id),
                    sha1: sha1_of(&f.hashes),
                    md5: md5_of(&f.hashes),
                    id,
                });
            }
        }
        // A file must have a hash for Swoop to check it.
        if let Some(last) = out.last()
            && last.sha1.is_none()
            && last.md5.is_none()
        {
            bail!("CurseForge gave no hash for {}", last.path);
        }
    }
    Ok((out, manual))
}

// ---------- files Swoop has on disk (export, the Content tab) ----------

/// CurseForge's file fingerprint: MurmurHash2 (seed 1) of the file with whitespace bytes
/// (tab, line feed, carriage return, space) left out, as its API matches files by.
pub fn fingerprint(bytes: &[u8]) -> u32 {
    const M: u32 = 0x5bd1_e995;
    let data: Vec<u8> = bytes
        .iter()
        .copied()
        .filter(|b| !matches!(b, 9 | 10 | 13 | 32))
        .collect();
    let mut h: u32 = 1 ^ (data.len() as u32);
    let (chunks, rest) = data.as_chunks::<4>();
    for c in chunks {
        let mut k = u32::from_le_bytes(*c);
        k = k.wrapping_mul(M);
        k ^= k >> 24;
        k = k.wrapping_mul(M);
        h = h.wrapping_mul(M);
        h ^= k;
    }
    if !rest.is_empty() {
        for (i, b) in rest.iter().enumerate() {
            h ^= u32::from(*b) << (8 * i);
        }
        h = h.wrapping_mul(M);
    }
    h ^= h >> 13;
    h = h.wrapping_mul(M);
    h ^= h >> 15;
    h
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FingerprintMatches {
    #[serde(default, deserialize_with = "super::nullable")]
    exact_matches: Vec<FingerprintMatch>,
}

#[derive(Deserialize)]
struct FingerprintMatch {
    id: u64,
    file: MatchedFile,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MatchedFile {
    id: u64,
    #[serde(default)]
    file_fingerprint: u64,
}

/// Which CurseForge project and file each fingerprint is: fingerprint → (project, file).
pub async fn match_fingerprints(
    net: &Net,
    access: &Access,
    fingerprints: &[u32],
) -> Result<HashMap<u32, (u64, u64)>> {
    if fingerprints.is_empty() {
        return Ok(HashMap::new());
    }
    let found: FingerprintMatches = post(
        net,
        access,
        &format!("/fingerprints/{MINECRAFT}"),
        serde_json::json!({ "fingerprints": fingerprints }),
    )
    .await?;
    Ok(found
        .exact_matches
        .into_iter()
        .filter_map(|m| {
            Some((
                u32::try_from(m.file.file_fingerprint).ok()?,
                (m.id, m.file.id),
            ))
        })
        .collect())
}

/// What the Content tab shows for a CurseForge project.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, Deserialize)]
pub struct ProjectInfo {
    pub id: u64,
    pub title: String,
    pub author: Option<String>,
    pub icon_url: Option<String>,
    pub url: Option<String>,
}

/// Several CurseForge projects at once.
pub async fn projects(net: &Net, access: &Access, ids: &[u64]) -> Result<Vec<ProjectInfo>> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let mods: Vec<Mod> = post(
        net,
        access,
        "/mods",
        serde_json::json!({ "modIds": ids, "filterPcOnly": false }),
    )
    .await?;
    Ok(mods
        .into_iter()
        .map(|m| ProjectInfo {
            id: m.id,
            title: m.name,
            author: m.authors.first().map(|a| a.name.clone()),
            icon_url: m.logo.and_then(|l| l.thumbnail_url),
            url: m.links.website_url,
        })
        .collect())
}

/// A project's page.
pub fn project_url(id: u64) -> String {
    format!("https://www.curseforge.com/projects/{id}")
}

// ---------- Discover: every class, a project's page, its files ----------

const MODS: u32 = 6;
const RESOURCE_PACKS: u32 = 12;
const SHADERS: u32 = 6552;

/// CurseForge's class for each kind Discover browses.
pub fn class_of(kind: Kind) -> u32 {
    match kind {
        Kind::Mod => MODS,
        Kind::ResourcePack => RESOURCE_PACKS,
        Kind::Shader => SHADERS,
        Kind::Modpack => MODPACKS,
    }
}

fn kind_of(class: Option<u32>) -> Kind {
    match class {
        Some(RESOURCE_PACKS) => Kind::ResourcePack,
        Some(SHADERS) => Kind::Shader,
        Some(MODPACKS) => Kind::Modpack,
        _ => Kind::Mod,
    }
}

/// CurseForge's number for a loader (`modLoaderType`).
fn loader_type(loader: &str) -> Option<u8> {
    match loader {
        "forge" => Some(1),
        "liteloader" => Some(3),
        "fabric" => Some(4),
        "quilt" => Some(5),
        "neoforge" => Some(6),
        _ => None,
    }
}

fn loader_of_type(t: u8) -> Option<&'static str> {
    match t {
        1 => Some("forge"),
        3 => Some("liteloader"),
        4 => Some("fabric"),
        5 => Some("quilt"),
        6 => Some("neoforge"),
        _ => None,
    }
}

#[derive(Deserialize, Debug)]
pub(crate) struct Paged<T> {
    data: Vec<T>,
    #[serde(default)]
    pagination: Option<Pagination>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Pagination {
    index: u32,
    total_count: u32,
}

/// CurseForge answers nothing past result 10,000.
const MAX_RESULTS: u32 = 10_000;

/// The search request for a Discover query.
pub(crate) fn search_path(q: &discover::Query) -> String {
    let kind = q.kind();
    let limit = q.limit();
    let offset = q.offset.min(MAX_RESULTS - limit);
    let mut path = format!(
        "/mods/search?gameId={MINECRAFT}&classId={}&index={offset}&pageSize={limit}",
        class_of(kind)
    );
    let text = q.query.trim();
    if !text.is_empty() {
        path.push_str(&format!("&searchFilter={}", super::encode(text)));
    }
    // 2 popularity, 3 last updated, 6 total downloads, 11 release date. With words to match
    // and "relevance", CurseForge's own ranking.
    let sort = match q.sort.as_deref() {
        Some("downloads") => Some(6),
        Some("updated") => Some(3),
        Some("newest") => Some(11),
        _ if text.is_empty() => Some(2),
        _ => None,
    };
    if let Some(s) = sort {
        path.push_str(&format!("&sortField={s}&sortOrder=desc"));
    }
    if let Some(g) = q.game.as_deref().filter(|g| super::check_id(g).is_ok()) {
        path.push_str(&format!("&gameVersion={}", super::encode(g)));
    }
    if matches!(kind, Kind::Mod | Kind::Modpack)
        && let Some(t) = q.loader.as_deref().and_then(loader_type)
    {
        path.push_str(&format!("&modLoaderType={t}"));
    }
    if let Some(c) = q
        .category
        .as_deref()
        .filter(|c| !c.is_empty() && c.bytes().all(|b| b.is_ascii_digit()))
    {
        path.push_str(&format!("&categoryId={c}"));
    }
    path
}

pub async fn discover_search(
    net: &Net,
    access: &Access,
    q: &discover::Query,
) -> Result<discover::Page> {
    let paged: Paged<Mod> = get_whole(net, access, &search_path(q)).await?;
    Ok(page_of(paged, q.offset))
}

pub(crate) fn page_of(paged: Paged<Mod>, offset: u32) -> discover::Page {
    let (index, total) = paged
        .pagination
        .map_or((offset, paged.data.len() as u32), |p| {
            (p.index, p.total_count.min(MAX_RESULTS))
        });
    discover::Page {
        hits: paged.data.into_iter().map(discover_hit).collect(),
        offset: index,
        total,
    }
}

fn loaders_of(m: &Mod) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for l in m
        .latest_files_indexes
        .iter()
        .filter_map(|f| loader_of_type(f.mod_loader?))
    {
        if !out.iter().any(|x| x == l) {
            out.push(l.into());
        }
    }
    out
}

pub(crate) fn discover_hit(m: Mod) -> discover::Hit {
    let loaders = loaders_of(&m);
    let kind = kind_of(m.class_id);
    let categories = m.categories.iter().map(|c| c.name.clone()).collect();
    let updated = m.date_modified.as_deref().and_then(discover::iso_secs);
    let h = hit(m);
    discover::Hit {
        provider: Provider::Curseforge,
        id: h.id,
        kind,
        title: h.title,
        description: h.description,
        icon_url: h.icon_url,
        author: h.author,
        downloads: h.downloads,
        updated,
        game_versions: h.game_versions,
        loaders,
        categories,
        url: h.url,
    }
}

/// A project's page: its details and its description (HTML).
pub async fn discover_details(net: &Net, access: &Access, id: &str) -> Result<discover::Details> {
    let m: Mod = get(net, access, &format!("/mods/{id}")).await?;
    let body: String = get(net, access, &format!("/mods/{id}/description"))
        .await
        .unwrap_or_default();
    Ok(details_of(m, body))
}

pub(crate) fn details_of(m: Mod, body: String) -> discover::Details {
    let links = discover::Links {
        page: discover::https(m.links.website_url.as_deref()),
        source: discover::https(m.links.source_url.as_deref()),
        issues: discover::https(m.links.issues_url.as_deref()),
        wiki: discover::https(m.links.wiki_url.as_deref()),
        ..Default::default()
    };
    let gallery = m
        .screenshots
        .iter()
        .filter_map(|s| {
            Some(discover::Image {
                url: discover::https(Some(&s.url))?,
                thumb: discover::https(s.thumbnail_url.as_deref()),
                title: s.title.clone().filter(|t| !t.trim().is_empty()),
                description: s.description.clone().filter(|t| !t.trim().is_empty()),
            })
        })
        .collect();
    let authors = m.authors.iter().map(|a| a.name.clone()).collect();
    let h = discover_hit(m);
    discover::Details {
        provider: Provider::Curseforge,
        id: h.id,
        kind: h.kind,
        title: h.title,
        summary: h.description,
        body,
        icon_url: h.icon_url,
        authors,
        downloads: h.downloads,
        updated: h.updated,
        game_versions: h.game_versions,
        loaders: h.loaders,
        categories: h.categories,
        gallery,
        links,
        changelog: None,
    }
}

/// A project's files, newest first (CurseForge's newest fifty).
pub async fn discover_releases(
    net: &Net,
    access: &Access,
    id: &str,
    kind: Kind,
) -> Result<Vec<discover::Release>> {
    let files: Vec<CfFile> = get(net, access, &format!("/mods/{id}/files?pageSize=50")).await?;
    Ok(releases_of(files, kind))
}

fn channel(release_type: u8) -> &'static str {
    match release_type {
        2 => "beta",
        3 => "alpha",
        _ => "release",
    }
}

/// A file's Minecraft versions, newest first.
fn games_of(f: &CfFile) -> Vec<String> {
    let mut games: Vec<String> = f
        .game_versions
        .iter()
        .filter(|v| v.starts_with(|c: char| c.is_ascii_digit()))
        .cloned()
        .collect();
    games.sort_by(|a, b| crate::loader::compare_versions(b, a));
    games.dedup();
    games
}

fn file_loaders(f: &CfFile) -> Vec<String> {
    f.game_versions
        .iter()
        .filter_map(|v| discover::loader_slug(v))
        .map(String::from)
        .collect()
}

pub(crate) fn releases_of(files: Vec<CfFile>, kind: Kind) -> Vec<discover::Release> {
    let mut files: Vec<CfFile> = files.into_iter().filter(|f| !f.is_server_pack).collect();
    files.sort_by_key(|f| std::cmp::Reverse(f.id));
    files
        .into_iter()
        .map(|f| discover::Release {
            game_versions: games_of(&f),
            loaders: if kind == Kind::Mod || kind == Kind::Modpack {
                file_loaders(&f)
            } else {
                Vec::new()
            },
            channel: channel(f.release_type).into(),
            published: f.file_date.as_deref().and_then(discover::iso_secs),
            id: f.id.to_string(),
            name: if f.display_name.is_empty() {
                f.file_name
            } else {
                f.display_name
            },
        })
        .collect()
}

/// One file's changelog (HTML).
pub async fn discover_changelog(
    net: &Net,
    access: &Access,
    id: &str,
    file: &str,
) -> Result<Option<String>> {
    let html: String = get(net, access, &format!("/mods/{id}/files/{file}/changelog")).await?;
    Ok(Some(html).filter(|h| !h.trim().is_empty()))
}

/// The categories directly under a class, by name.
pub async fn discover_categories(
    net: &Net,
    access: &Access,
    kind: Kind,
) -> Result<Vec<discover::Category>> {
    let class = class_of(kind);
    let all: Vec<CfCategory> = get(
        net,
        access,
        &format!("/categories?gameId={MINECRAFT}&classId={class}"),
    )
    .await?;
    Ok(categories_of(all, class))
}

pub(crate) fn categories_of(all: Vec<CfCategory>, class: u32) -> Vec<discover::Category> {
    let mut out: Vec<discover::Category> = all
        .into_iter()
        .filter(|c| {
            c.is_class != Some(true)
                && c.class_id == Some(class)
                && c.parent_category_id == Some(u64::from(class))
        })
        .map(|c| discover::Category {
            id: c.id.to_string(),
            name: c.name,
        })
        .collect();
    out.sort_by_key(|c| c.name.to_lowercase());
    out
}

// ---------- installing mods, resource packs and shaders ----------

/// A CurseForge file as the content resolver's [`content::Version`]: its loaders in Modrinth's
/// terms (resource packs are "minecraft"; shader packs load through Iris or OptiFine), and its
/// dependencies by project. A file whose author forbids other apps has no download.
pub(crate) fn content_version(f: CfFile, kind: Kind) -> content::Version {
    let loaders = match kind {
        Kind::ResourcePack => vec!["minecraft".to_string()],
        Kind::Shader => vec!["iris".to_string(), "optifine".to_string()],
        _ => file_loaders(&f),
    };
    let dependencies = f
        .dependencies
        .iter()
        .filter_map(|d| {
            let kind = match d.relation_type {
                2 => "optional",
                3 => "required",
                5 => "incompatible",
                _ => return None,
            };
            Some(content::Dependency {
                version_id: None,
                project_id: Some(d.mod_id.to_string()),
                file_name: None,
                dependency_type: kind.into(),
            })
        })
        .collect();
    let files = f
        .download_url
        .as_deref()
        .filter(|u| u.starts_with("https://"))
        .zip(sha1_of(&f.hashes))
        .map(|(url, sha1)| content::VersionFile {
            url: url.to_string(),
            filename: f.file_name.clone(),
            primary: true,
            size: f.file_length.unwrap_or(0),
            hashes: HashMap::from([("sha1".to_string(), sha1)]),
        })
        .into_iter()
        .collect();
    let number = f
        .file_name
        .rsplit_once('.')
        .map_or(f.file_name.as_str(), |(stem, _)| stem)
        .to_string();
    content::Version {
        id: f.id.to_string(),
        project_id: f.mod_id.to_string(),
        name: f.display_name.clone(),
        version_number: number,
        game_versions: games_of(&f),
        loaders,
        version_type: channel(f.release_type).into(),
        date_published: f.file_date.clone().unwrap_or_default(),
        dependencies,
        files,
        changelog: None,
    }
}

/// CurseForge for the content resolver ([`content::plan`]). Projects with numeric ids are
/// CurseForge's; anything else (Iris, which shader packs need) goes to Modrinth.
pub struct Catalog<'a> {
    net: &'a Net,
    access: Access,
    modrinth: Modrinth<'a>,
}

impl<'a> Catalog<'a> {
    pub fn new(net: &'a Net, access: Access) -> Self {
        Self {
            net,
            access,
            modrinth: Modrinth::new(net),
        }
    }

    async fn project(&self, id: &str) -> Result<Mod> {
        get(self.net, &self.access, &format!("/mods/{id}")).await
    }

    /// A project's files that run on the target, as versions (newest fifty).
    pub async fn files(
        &self,
        project: &str,
        kind: Kind,
        target: &Target,
    ) -> Result<Vec<content::Version>> {
        super::check_id(project)?;
        let mut path = format!("/mods/{project}/files?pageSize=50");
        if super::check_id(&target.game).is_ok() {
            path.push_str(&format!("&gameVersion={}", super::encode(&target.game)));
        }
        // Quilt runs Fabric mods too, so a Quilt instance doesn't filter by loader.
        if kind == Kind::Mod
            && target.loader != "quilt"
            && let Some(t) = loader_type(&target.loader)
        {
            path.push_str(&format!("&modLoaderType={t}"));
        }
        let files: Vec<CfFile> = get(self.net, &self.access, &path).await?;
        Ok(files
            .into_iter()
            .filter(|f| !f.is_server_pack)
            .map(|f| content_version(f, kind))
            .collect())
    }

    /// Every file of a project, for working out which instances it fits.
    pub async fn all_files(&self, project: &str) -> Result<(Kind, Vec<content::Version>)> {
        super::check_id(project)?;
        let kind = kind_of(self.project(project).await?.class_id);
        let files: Vec<CfFile> = get(
            self.net,
            &self.access,
            &format!("/mods/{project}/files?pageSize=50"),
        )
        .await?;
        Ok((
            kind,
            files
                .into_iter()
                .filter(|f| !f.is_server_pack)
                .map(|f| content_version(f, kind))
                .collect(),
        ))
    }

    /// Plan installing a project (its newest file for the instance, or a given one).
    pub async fn plan(
        &self,
        dir: &std::path::Path,
        target: &Target,
        project: &str,
        version: Option<&str>,
    ) -> Result<content::Plan> {
        super::check_id(project)?;
        let m = self.project(project).await?;
        let kind = kind_of(m.class_id);
        if let Err(why) = content::loaders_for(kind, target) {
            bail!("{why}");
        }
        if m.allow_mod_distribution == Some(false) {
            bail!(
                "{}'s author only allows downloads from CurseForge's own site",
                m.name
            );
        }
        let v = match version {
            Some(file) => {
                super::check_id(file)?;
                let f: CfFile = get(
                    self.net,
                    &self.access,
                    &format!("/mods/{project}/files/{file}"),
                )
                .await?;
                content_version(f, kind)
            }
            None => content::Catalog::latest(self, project, kind, target)
                .await?
                .with_context(|| {
                    format!("{} has no file for Minecraft {} here", m.name, target.game)
                })?,
        };
        let icon = m.logo.and_then(|l| l.thumbnail_url);
        content::plan(
            self,
            target,
            &content::Manifest::load(dir),
            kind,
            v,
            &m.name,
            icon,
        )
        .await
    }
}

impl content::Catalog for Catalog<'_> {
    async fn version(&self, id: &str) -> Result<content::Version> {
        if !content::is_curseforge_id(id) {
            return self.modrinth.version(id).await;
        }
        let files: Vec<CfFile> = post(
            self.net,
            &self.access,
            "/mods/files",
            serde_json::json!({ "fileIds": [id.parse::<u64>()?] }),
        )
        .await?;
        let f = files
            .into_iter()
            .next()
            .with_context(|| format!("CurseForge has no file {id}"))?;
        let kind = kind_of(self.project(&f.mod_id.to_string()).await?.class_id);
        Ok(content_version(f, kind))
    }

    async fn latest(
        &self,
        project: &str,
        kind: Kind,
        target: &Target,
    ) -> Result<Option<content::Version>> {
        if !content::is_curseforge_id(project) {
            return self.modrinth.latest(project, kind, target).await;
        }
        let files = self.files(project, kind, target).await?;
        Ok(content::pick_latest(files, kind, target))
    }

    async fn project_kind(&self, project: &str) -> Result<(String, Kind, Option<String>)> {
        if !content::is_curseforge_id(project) {
            return self.modrinth.project_kind(project).await;
        }
        let m = self.project(project).await?;
        Ok((
            m.name,
            kind_of(m.class_id),
            m.logo.and_then(|l| l.thumbnail_url),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FILES: &str = r#"[
      {"id":4712866,"modId":238222,"displayName":"JEI 1.20.1","fileName":"jei-1.20.1.jar","releaseType":1,
       "gameVersions":["1.20.1","Forge"],"downloadUrl":"https://edge.forgecdn.net/files/4712/866/jei-1.20.1.jar",
       "hashes":[{"value":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA","algo":1},{"value":"bbbb","algo":2}],"fileLength":10},
      {"id":5000001,"modId":300000,"displayName":"Secret","fileName":"secret-1.0.jar","releaseType":1,
       "gameVersions":["1.20.1"],"downloadUrl":null,"hashes":[{"value":"cccccccccccccccccccccccccccccccccccccccc","algo":1}]},
      {"id":5000002,"modId":300001,"displayName":"Shiny","fileName":"Shiny.zip","releaseType":1,
       "gameVersions":["1.20.1"],"downloadUrl":"https://edge.forgecdn.net/files/5000/2/Shiny.zip",
       "hashes":[{"value":"dddddddddddddddddddddddddddddddddddddddd","algo":1}]}
    ]"#;
    const MODS: &str = r#"[
      {"id":238222,"name":"Just Enough Items","classId":6,"allowModDistribution":true,"links":{"websiteUrl":"https://www.curseforge.com/minecraft/mc-mods/jei"}},
      {"id":300000,"name":"Secret Mod","classId":6,"allowModDistribution":false,"links":{"websiteUrl":"https://www.curseforge.com/minecraft/mc-mods/secret"}},
      {"id":300001,"name":"Shiny Pack","classId":12,"allowModDistribution":true}
    ]"#;

    fn refs() -> Vec<FileRef> {
        [(238222, 4712866), (300000, 5000001), (300001, 5000002)]
            .into_iter()
            .map(|(project, file)| FileRef {
                path: None,
                project,
                file,
                required: true,
            })
            .collect()
    }

    #[test]
    fn never_downloads_what_authors_forbid() {
        let files = serde_json::from_str(FILES).unwrap();
        let mods = serde_json::from_str(MODS).unwrap();
        let (got, manual) = plan_files(&refs(), files, mods).unwrap();
        let paths: Vec<&str> = got.iter().map(|f| f.path.as_str()).collect();
        assert_eq!(paths, ["mods/jei-1.20.1.jar", "resourcepacks/Shiny.zip"]);
        assert_eq!(
            got[0].sha1.as_deref(),
            Some("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        );
        assert_eq!(got[0].id.as_deref(), Some("curseforge:238222"));
        assert_eq!(manual.len(), 1);
        assert_eq!(manual[0].name, "Secret Mod");
        assert_eq!(manual[0].file_name.as_deref(), Some("secret-1.0.jar"));
        assert_eq!(
            manual[0].url,
            "https://www.curseforge.com/minecraft/mc-mods/secret/download/5000001"
        );
    }

    #[tokio::test]
    async fn without_a_route_everything_is_listed() {
        let none = test_access(None, None, None, "http://127.0.0.1:9");
        let (got, manual, reached) = fetch_files(&Net::new().unwrap(), &none, &refs())
            .await
            .unwrap();
        assert!(got.is_empty());
        assert!(!reached);
        assert_eq!(manual.len(), 3);
        assert_eq!(manual[0].url, "https://www.curseforge.com/projects/238222");
    }

    #[test]
    fn versions_and_hits() {
        let files: Vec<CfFile> = serde_json::from_str(FILES).unwrap();
        let v = file_versions(files);
        assert_eq!(v[0].id, "5000002", "newest first");
        let jei = v.iter().find(|v| v.id == "4712866").unwrap();
        assert_eq!(jei.game.as_deref(), Some("1.20.1"));
        assert_eq!(jei.loader.as_deref(), Some("forge"));
        let m: Mod = serde_json::from_str(
            r#"{"id":1,"name":"All the Mods 9","summary":"s","downloadCount":1.5e7,
                "logo":{"thumbnailUrl":"https://media.forgecdn.net/a.png"},"authors":[{"name":"ATMTeam"}],
                "links":{"websiteUrl":"https://www.curseforge.com/minecraft/modpacks/all-the-mods-9"},
                "latestFilesIndexes":[{"gameVersion":"1.20.1"},{"gameVersion":"1.21.1"},{"gameVersion":"1.20.1"}]}"#,
        )
        .unwrap();
        let h = hit(m);
        assert_eq!(h.downloads, 15_000_000);
        assert_eq!(h.game_versions, ["1.21.1", "1.20.1"]);
    }

    // The discover fixtures follow CurseForge's documented replies (docs.curseforge.com);
    // Swoop has no key to record real ones with.
    const SEARCH: &str = include_str!("../data/discover/curseforge-search.json");
    const MOD: &str = include_str!("../data/discover/curseforge-mod.json");
    const DISCOVER_FILES: &str = include_str!("../data/discover/curseforge-files.json");
    const CATEGORIES: &str = include_str!("../data/discover/curseforge-categories.json");

    fn query(kind: Kind) -> discover::Query {
        discover::Query {
            kind: Some(kind),
            ..Default::default()
        }
    }

    #[test]
    fn builds_discover_searches() {
        let base = "/mods/search?gameId=432&classId=6&index=0&pageSize=20";
        assert_eq!(
            search_path(&query(Kind::Mod)),
            format!("{base}&sortField=2&sortOrder=desc")
        );
        let q = discover::Query {
            query: "just enough".into(),
            game: Some("1.21.1".into()),
            loader: Some("neoforge".into()),
            category: Some("423".into()),
            sort: Some("relevance".into()),
            offset: 40,
            ..query(Kind::Mod)
        };
        assert_eq!(
            search_path(&q),
            "/mods/search?gameId=432&classId=6&index=40&pageSize=20&searchFilter=just%20enough&gameVersion=1.21.1&modLoaderType=6&categoryId=423"
        );
        // Loaders don't filter resource packs; odd categories and versions are dropped.
        let q = discover::Query {
            loader: Some("fabric".into()),
            category: Some("1 OR 1".into()),
            game: Some("1.21/../x".into()),
            sort: Some("updated".into()),
            ..query(Kind::ResourcePack)
        };
        assert_eq!(
            search_path(&q),
            "/mods/search?gameId=432&classId=12&index=0&pageSize=20&sortField=3&sortOrder=desc"
        );
        let far = discover::Query {
            offset: 50_000,
            ..query(Kind::Shader)
        };
        assert!(search_path(&far).contains("classId=6552&index=9980&"));
    }

    #[test]
    fn reads_discover_pages() {
        let paged: Paged<Mod> = serde_json::from_str(SEARCH).unwrap();
        let page = page_of(paged, 20);
        assert_eq!((page.offset, page.total), (20, 10_000));
        let h = &page.hits[0];
        assert_eq!((h.id.as_str(), h.kind), ("238222", Kind::Mod));
        assert_eq!(h.author.as_deref(), Some("mezz"));
        assert_eq!(h.loaders, ["neoforge", "fabric", "forge"]);
        assert_eq!(h.game_versions, ["1.21.1", "1.20.1"]);
        assert_eq!(h.categories, ["Map and Information"]);
        assert_eq!(h.downloads, 412_345_678);
        assert!(h.updated.is_some());

        let m: Data<Mod> = serde_json::from_str(MOD).unwrap();
        let d = details_of(m.data, "<p>Hello</p>".into());
        assert_eq!(d.kind, Kind::Modpack);
        assert_eq!(d.authors, ["LunaPixelStudios", "SharkieTheShark"]);
        assert_eq!(d.body, "<p>Hello</p>");
        assert_eq!(d.gallery.len(), 2);
        assert_eq!(d.gallery[0].title.as_deref(), Some("Villages"));
        assert!(
            d.gallery[0]
                .thumb
                .as_deref()
                .unwrap()
                .contains("thumbnails")
        );
        assert_eq!(d.gallery[1].title, None, "empty titles are dropped");
        assert_eq!(d.links.wiki.as_deref(), Some("https://bettermc.wiki"));
        assert_eq!(d.links.source, None);
        assert_eq!(d.categories, ["Adventure and RPG", "Vanilla+"]);
    }

    #[test]
    fn reads_discover_files_and_categories() {
        let files: Paged<CfFile> = serde_json::from_str(DISCOVER_FILES).unwrap();
        let r = releases_of(files.data, Kind::Mod);
        assert_eq!(r[0].id, "5846810", "newest first");
        assert_eq!(r[0].loaders, ["neoforge"]);
        assert_eq!(r[1].loaders, ["fabric", "quilt"]);
        assert_eq!(r[1].game_versions, ["1.21.1", "1.21"]);
        assert_eq!(
            r.iter().map(|r| r.channel.as_str()).collect::<Vec<_>>(),
            ["release", "beta", "alpha"]
        );

        let all: Data<Vec<CfCategory>> = serde_json::from_str(CATEGORIES).unwrap();
        let c = categories_of(all.data, 6);
        let names: Vec<&str> = c.iter().map(|c| c.name.as_str()).collect();
        assert_eq!(
            names,
            ["Addons", "API and Library", "Performance", "Storage"]
        );
    }

    #[test]
    fn files_become_installable_versions() {
        let files: Paged<CfFile> = serde_json::from_str(DISCOVER_FILES).unwrap();
        let mut it = files.data.into_iter();
        let neo = content_version(it.next().unwrap(), Kind::Mod);
        assert_eq!(neo.project_id, "238222");
        assert_eq!(neo.loaders, ["neoforge"]);
        assert_eq!(neo.files.len(), 1);
        assert_eq!(
            neo.files[0].hashes.get("sha1").map(String::as_str),
            Some("0b4f4c5f0b8f2a7f19b1bb1a8a2c0a5f8e1d2c3b")
        );
        assert_eq!(neo.version_number, "jei-1.21.1-neoforge-19.21.0.247");
        let fabric = content_version(it.next().unwrap(), Kind::Mod);
        let deps: Vec<(&str, &str)> = fabric
            .dependencies
            .iter()
            .map(|d| (d.project_id.as_deref().unwrap(), d.dependency_type.as_str()))
            .collect();
        assert_eq!(
            deps,
            [
                ("306612", "required"),
                ("309927", "optional"),
                ("457570", "incompatible")
            ]
        );
        let target = Target {
            game: "1.21.1".into(),
            loader: "quilt".into(),
        };
        assert!(content::check_version(Kind::Mod, &target, &fabric).is_ok());
        // The author forbids other apps: no file to download, so it never gets picked.
        let forbidden = content_version(it.next().unwrap(), Kind::Mod);
        assert!(forbidden.files.is_empty());
        let old = Target {
            game: "1.20.1".into(),
            loader: "forge".into(),
        };
        assert!(content::pick_latest(vec![forbidden], Kind::Mod, &old).is_none());
        // Shader packs load through Iris whatever CurseForge lists.
        let files: Paged<CfFile> = serde_json::from_str(DISCOVER_FILES).unwrap();
        let shader = content_version(files.data.into_iter().next().unwrap(), Kind::Shader);
        assert_eq!(shader.loaders, ["iris", "optifine"]);
        assert!(content::is_curseforge_id("238222"));
        assert!(!content::is_curseforge_id("AANobbMI"));
    }

    #[test]
    fn reads_a_zip() {
        use std::io::Write;
        let mut buf = std::io::Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut buf);
            let o = zip::write::SimpleFileOptions::default();
            z.start_file("manifest.json", o).unwrap();
            z.write_all(br#"{"minecraft":{"version":"1.20.1","modLoaders":[{"id":"forge-47.2.0","primary":true}]},
                "manifestType":"minecraftModpack","name":"Pack","version":"1.0","overrides":"overrides",
                "files":[{"projectID":238222,"fileID":4712866,"required":true}]}"#).unwrap();
            z.finish().unwrap();
        }
        let bytes = buf.into_inner();
        assert!(is_pack_zip(&bytes));
        let (name, version, game, loader, mods) = zip_info(&bytes).unwrap();
        assert_eq!(
            (
                name.as_str(),
                version.as_str(),
                game.as_str(),
                loader.as_deref(),
                mods
            ),
            ("Pack", "1.0", "1.20.1", Some("forge"), 1)
        );
        assert!(!is_pack_zip(b"nope"));
    }

    // ---------- routes: own key, Swoop's proxy, the built-in key ----------

    use crate::cloud::tests::{Handler, Seen, mock};
    use std::sync::Mutex as StdMutex;

    /// An [`Access`] with its own "proxy down" memory, pointing at test servers.
    fn test_access(
        own: Option<&str>,
        proxy: Option<&str>,
        built_in: Option<&str>,
        direct: &str,
    ) -> Access {
        Access {
            own: own.map(String::from),
            proxy: proxy.map(|p| format!("{p}{PROXY_PATH}")),
            built_in: built_in.map(String::from),
            direct: direct.into(),
            down: Arc::default(),
        }
    }

    const ONE_MOD: &str = r#"{"data":{"id":238222,"name":"Just Enough Items","classId":6}}"#;

    /// A server answering every request with `status` and `body`, as the proxy when `proxy`.
    fn answer(status: u16, body: &'static str, proxy: bool) -> Handler {
        Arc::new(move |_: &Seen| {
            let headers = if proxy {
                vec![(PROXY_HEADER.to_string(), "curseforge".to_string())]
            } else {
                Vec::new()
            };
            (status, headers, body.to_string())
        })
    }

    /// An address nothing listens on.
    async fn closed_port() -> String {
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", l.local_addr().unwrap());
        drop(l);
        base
    }

    fn count(seen: &Arc<StdMutex<Vec<Seen>>>) -> usize {
        seen.lock().unwrap().len()
    }

    #[test]
    fn picks_routes_in_order() {
        let d = "http://direct";
        let own = test_access(Some("mine"), Some("http://p"), Some("b"), d);
        assert_eq!(
            own.routes(),
            [Route::Own],
            "the player's key is the only route"
        );
        let both = test_access(None, Some("http://p"), Some("b"), d);
        assert_eq!(both.routes(), [Route::Proxy, Route::BuiltIn]);
        let proxy_only = test_access(None, Some("http://p"), None, d);
        assert_eq!(proxy_only.routes(), [Route::Proxy]);
        assert!(proxy_only.available());
        let nothing = test_access(None, None, None, d);
        assert!(nothing.routes().is_empty());
        assert!(!nothing.available());

        // A proxy that just failed is skipped while there's a built-in key...
        both.set_proxy_down(true);
        assert_eq!(both.routes(), [Route::BuiltIn]);
        assert!(both.available());
        // ...but tried anyway when there's nothing else, and not counted as available.
        proxy_only.set_proxy_down(true);
        assert_eq!(proxy_only.routes(), [Route::Proxy]);
        assert!(!proxy_only.available());
        // After a while it's tried again.
        *both.down.lock().unwrap() = Instant::now().checked_sub(PROXY_DOWN_FOR);
        assert_eq!(both.routes(), [Route::Proxy, Route::BuiltIn]);
    }

    #[test]
    fn debug_never_shows_a_key() {
        let a = test_access(
            Some("secret-own"),
            Some("http://p"),
            Some("secret-built"),
            "d",
        );
        let shown = format!("{a:?}");
        assert!(!shown.contains("secret"), "{shown}");
    }

    #[tokio::test]
    async fn the_proxy_needs_no_key() {
        let (proxy, via_proxy) = mock(answer(200, ONE_MOD, true)).await;
        let (direct, via_direct) = mock(answer(200, ONE_MOD, false)).await;
        let a = test_access(None, Some(&proxy), Some("built-in"), &direct);
        let m: Mod = get(&Net::new().unwrap(), &a, "/mods/238222").await.unwrap();
        assert_eq!(m.name, "Just Enough Items");
        let seen = via_proxy.lock().unwrap()[0].clone();
        assert_eq!(seen.path, "/v1/curseforge/mods/238222");
        assert_eq!(seen.api_key, None, "no key leaves the launcher");
        assert_eq!(count(&via_direct), 0);
    }

    #[tokio::test]
    async fn posts_share_the_route_and_the_parsing() {
        let (proxy, via_proxy) = mock(answer(
            200,
            r#"{"data":[{"id":1,"modId":2,"fileName":"a.jar","downloadUrl":null}]}"#,
            true,
        ))
        .await;
        let a = test_access(None, Some(&proxy), None, "http://unused");
        let files: Vec<CfFile> = post(
            &Net::new().unwrap(),
            &a,
            "/mods/files",
            serde_json::json!({ "fileIds": [1] }),
        )
        .await
        .unwrap();
        assert_eq!(files[0].download_url, None, "no download link stays none");
        let seen = via_proxy.lock().unwrap()[0].clone();
        assert_eq!(
            (seen.method.as_str(), seen.path.as_str()),
            ("POST", "/v1/curseforge/mods/files")
        );
        assert_eq!(seen.body, r#"{"fileIds":[1]}"#);
    }

    #[tokio::test]
    async fn falls_back_to_the_built_in_key_on_503_and_remembers() {
        let (proxy, via_proxy) =
            mock(answer(503, r#"{"error":"curseforge_unavailable"}"#, true)).await;
        let (direct, via_direct) = mock(answer(200, ONE_MOD, false)).await;
        let a = test_access(None, Some(&proxy), Some("built-in"), &direct);
        let net = Net::new().unwrap();
        let m: Mod = get(&net, &a, "/mods/238222").await.unwrap();
        assert_eq!(m.id, 238222);
        assert_eq!(
            via_direct.lock().unwrap()[0].api_key.as_deref(),
            Some("built-in")
        );
        assert_eq!(via_direct.lock().unwrap()[0].path, "/mods/238222");
        // The next call doesn't wait for the proxy.
        let _: Mod = get(&net, &a, "/mods/238222").await.unwrap();
        assert_eq!((count(&via_proxy), count(&via_direct)), (1, 2));
    }

    #[tokio::test]
    async fn falls_back_when_the_proxy_is_unreachable_or_isnt_swoops() {
        let (direct, via_direct) = mock(answer(200, ONE_MOD, false)).await;
        let net = Net::new().unwrap();
        let gone = test_access(None, Some(&closed_port().await), Some("k"), &direct);
        let _: Mod = get(&net, &gone, "/mods/1").await.unwrap();
        // Something else at the address (an old deploy, a captive portal): no proxy header.
        let (other, _) = mock(answer(404, r#"{"error":"not_found"}"#, false)).await;
        let stranger = test_access(None, Some(&other), Some("k"), &direct);
        let _: Mod = get(&net, &stranger, "/mods/1").await.unwrap();
        assert_eq!(count(&via_direct), 2);
    }

    #[tokio::test]
    async fn the_proxys_own_answers_are_final() {
        let net = Net::new().unwrap();
        let (direct, via_direct) = mock(answer(200, ONE_MOD, false)).await;
        for (status, says) in [
            (404, "CurseForge answered 404"),
            (429, "busy"),
            (502, "isn't answering"),
        ] {
            let (proxy, _) = mock(answer(status, r#"{"error":"x"}"#, true)).await;
            let a = test_access(None, Some(&proxy), Some("k"), &direct);
            let e = get::<Mod>(&net, &a, "/mods/1").await.unwrap_err();
            assert!(e.to_string().contains(says), "{status}: {e}");
            assert!(!unreachable(&e));
            assert_eq!(
                a.routes(),
                [Route::Proxy, Route::BuiltIn],
                "not marked down"
            );
        }
        assert_eq!(count(&via_direct), 0);
    }

    #[tokio::test]
    async fn the_players_key_goes_straight_to_curseforge() {
        let (proxy, via_proxy) = mock(answer(200, ONE_MOD, true)).await;
        let (direct, via_direct) = mock(answer(403, "", false)).await;
        let a = test_access(Some("mine"), Some(&proxy), Some("k"), &direct);
        let e = get::<Mod>(&Net::new().unwrap(), &a, "/mods/1")
            .await
            .unwrap_err();
        assert_eq!(e.to_string(), "CurseForge didn't accept your API key");
        assert_eq!(
            via_direct.lock().unwrap()[0].api_key.as_deref(),
            Some("mine")
        );
        assert_eq!(
            count(&via_proxy),
            0,
            "no fallback from the player's own key"
        );
    }

    #[tokio::test]
    async fn says_unreachable_when_every_route_fails() {
        let (proxy, _) = mock(answer(503, "{}", true)).await;
        let a = test_access(None, Some(&proxy), None, "http://unused");
        let e = get::<Mod>(&Net::new().unwrap(), &a, "/mods/1")
            .await
            .unwrap_err();
        assert!(unreachable(&e), "{e}");
        assert_eq!(e.to_string(), NOT_SET_UP);
        // No answer at all is an outage, not a missing setup.
        let gone = test_access(None, Some(&closed_port().await), None, "http://unused");
        let e = get::<Mod>(&Net::new().unwrap(), &gone, "/mods/1")
            .await
            .unwrap_err();
        assert!(unreachable(&e));
        assert_eq!(e.to_string(), NO_KEY);
        // A pack's mods are then listed for the player.
        let (got, manual, reached) = fetch_files(&Net::new().unwrap(), &a, &refs())
            .await
            .unwrap();
        assert!(got.is_empty() && !reached);
        assert_eq!(manual.len(), 3);
    }
}
