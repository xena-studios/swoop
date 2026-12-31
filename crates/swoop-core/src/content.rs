//! An instance's mods, resource packs and shader packs: browsing Modrinth, working out what
//! an install needs (required dependencies, conflicts), downloading and checking files, and
//! remembering what came from where so updates and removal stay clean.
//!
//! What Swoop installed is recorded in `<instance>/swoop-content.json`. Files the player
//! dropped in by hand are matched to Modrinth by hash ([`identify`]) so they can be updated
//! too. Swoop's own bundled content (the Swoop mod, its resource pack) is listed as built in
//! and can't be removed here.

use crate::instance::Instance;
use crate::libraries::{self, ModMeta};
use crate::net::{Part, Sum, sha1_hex, write_atomic};
use crate::{Event, Net, Reporter};
use anyhow::{Context, Result, bail};
use futures::{StreamExt, stream};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha512};
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

const API: &str = "https://api.modrinth.com/v2";
/// Modrinth asks clients to identify themselves: project and version, plus where to find
/// it. No personal information.
const USER_AGENT: &str = concat!(
    "xena-studios/swoop/",
    env!("CARGO_PKG_VERSION"),
    " (swoopclient.com)"
);
const MANIFEST: &str = "swoop-content.json";
/// Swoop's resource pack, put in `resourcepacks/` by the Swoop mod.
const SWOOP_PACK: &str = "Swoop.zip";

// ---------- kinds and compatibility ----------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Mod,
    ResourcePack,
    Shader,
    Modpack,
}

impl Kind {
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "mod" => Some(Kind::Mod),
            "resourcepack" => Some(Kind::ResourcePack),
            "shader" => Some(Kind::Shader),
            "modpack" => Some(Kind::Modpack),
            _ => None,
        }
    }

    pub fn slug(self) -> &'static str {
        match self {
            Kind::Mod => "mod",
            Kind::ResourcePack => "resourcepack",
            Kind::Shader => "shader",
            Kind::Modpack => "modpack",
        }
    }

    /// The instance folder this kind lives in.
    pub fn folder(self) -> Option<&'static str> {
        match self {
            Kind::Mod => Some("mods"),
            Kind::ResourcePack => Some("resourcepacks"),
            Kind::Shader => Some("shaderpacks"),
            Kind::Modpack => None,
        }
    }

    pub const INSTALLABLE: [Kind; 3] = [Kind::Mod, Kind::ResourcePack, Kind::Shader];
}

/// What an instance runs: its game version and loader ("fabric", "legacy-fabric", "vanilla").
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Target {
    pub game: String,
    pub loader: String,
}

impl Target {
    pub fn of(inst: &Instance) -> Self {
        Self {
            game: inst.game_version.clone(),
            loader: inst.loader.clone(),
        }
    }
}

/// The Modrinth loaders a kind of content can use on this instance, or why it can't be added.
pub fn loaders_for(kind: Kind, target: &Target) -> Result<Vec<&'static str>, String> {
    match (kind, target.loader.as_str()) {
        (Kind::Mod, "fabric") => Ok(vec!["fabric"]),
        (Kind::Mod, "legacy-fabric") => Ok(vec!["legacy-fabric"]),
        // Quilt runs Fabric mods too.
        (Kind::Mod, "quilt") => Ok(vec!["quilt", "fabric"]),
        (Kind::Mod, "forge") => Ok(vec!["forge"]),
        // The first NeoForge still ran Forge's mods.
        (Kind::Mod, "neoforge") if target.game == crate::forge::NEOFORGE_AS_FORGE => {
            Ok(vec!["neoforge", "forge"])
        }
        (Kind::Mod, "neoforge") => Ok(vec!["neoforge"]),
        (Kind::Mod, "ornithe") => Ok(vec!["ornithe"]),
        (Kind::Mod, "babric") => Ok(vec!["babric"]),
        (Kind::Mod, "liteloader") => Ok(vec!["liteloader"]),
        (Kind::Mod, _) => Err("Vanilla instances can't run mods".into()),
        (Kind::ResourcePack, _) => Ok(vec!["minecraft"]),
        // Shader packs load through Iris (Oculus on Forge), which also reads OptiFine-format packs.
        (Kind::Shader, "legacy-fabric") => Err("Shaders need Minecraft 1.14 or newer".into()),
        (Kind::Shader, "ornithe" | "babric" | "liteloader") => {
            Err("Shaders don't work with this mod loader".into())
        }
        (Kind::Shader, "fabric" | "quilt" | "forge" | "neoforge") => Ok(vec!["iris", "optifine"]),
        (Kind::Shader, _) => Err("Shaders need a mod loader".into()),
        (Kind::Modpack, _) => Err("Modpacks become their own instance".into()),
    }
}

/// Whether one Modrinth version runs on this instance; the reason when it doesn't.
pub fn check_version(kind: Kind, target: &Target, version: &Version) -> Result<(), String> {
    let loaders = loaders_for(kind, target)?;
    if !version.game_versions.iter().any(|g| g == &target.game) {
        return Err(format!("No build for Minecraft {}", target.game));
    }
    // Resource packs are often published without a loader; treat that as "minecraft".
    let ok = version
        .loaders
        .iter()
        .any(|l| loaders.contains(&l.as_str()))
        || (kind == Kind::ResourcePack && version.loaders.is_empty());
    if !ok {
        let wanted = match loaders.first() {
            Some(&"iris") => "Iris",
            Some(l) => crate::Loader::parse(l).map_or("this instance", crate::Loader::name),
            None => "this instance",
        };
        return Err(format!("Not made for {wanted}"));
    }
    Ok(())
}

// ---------- Modrinth types ----------

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SearchQuery {
    #[serde(default)]
    pub query: String,
    pub kind: Option<Kind>,
    /// Only content that runs on this game version / loader.
    pub game: Option<String>,
    pub loader: Option<String>,
    #[serde(default)]
    pub categories: Vec<String>,
    /// "relevance", "downloads", "follows", "newest" or "updated".
    #[serde(default)]
    pub sort: Option<String>,
    #[serde(default)]
    pub offset: u32,
    #[serde(default)]
    pub limit: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchHit {
    pub project_id: String,
    pub project_type: String,
    pub slug: String,
    pub author: String,
    pub title: String,
    pub description: String,
    pub icon_url: Option<String>,
    pub downloads: u64,
    pub follows: u64,
    #[serde(default)]
    pub categories: Vec<String>,
    #[serde(default)]
    pub display_categories: Vec<String>,
    #[serde(default)]
    pub versions: Vec<String>,
    #[serde(default)]
    pub gallery: Vec<String>,
    pub color: Option<u32>,
    pub date_modified: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchPage {
    pub hits: Vec<SearchHit>,
    pub offset: u32,
    pub limit: u32,
    pub total_hits: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GalleryImage {
    pub url: String,
    #[serde(default)]
    pub featured: bool,
    pub title: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct License {
    pub id: String,
    #[serde(default)]
    pub name: String,
    pub url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub slug: String,
    pub project_type: String,
    pub title: String,
    pub description: String,
    /// Markdown; the UI sanitises it before showing it.
    #[serde(default)]
    pub body: String,
    pub icon_url: Option<String>,
    #[serde(default)]
    pub gallery: Vec<GalleryImage>,
    #[serde(default)]
    pub categories: Vec<String>,
    #[serde(default)]
    pub downloads: u64,
    #[serde(default)]
    pub followers: u64,
    pub license: Option<License>,
    pub source_url: Option<String>,
    pub issues_url: Option<String>,
    pub wiki_url: Option<String>,
    pub discord_url: Option<String>,
    #[serde(default)]
    pub game_versions: Vec<String>,
    #[serde(default)]
    pub loaders: Vec<String>,
    pub updated: Option<String>,
    pub client_side: Option<String>,
    #[serde(default)]
    pub published: Option<String>,
    #[serde(default)]
    pub donation_urls: Vec<DonationUrl>,
    /// Its team's members, filled in by [`Modrinth::authors`] (not part of Modrinth's reply).
    #[serde(default)]
    pub authors: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DonationUrl {
    #[serde(default)]
    pub platform: String,
    pub url: String,
}

/// A member of a project's team (`/project/{id}/members`).
#[derive(Debug, Clone, Deserialize)]
struct Member {
    user: MemberUser,
    #[serde(default)]
    ordering: i64,
}

#[derive(Debug, Clone, Deserialize)]
struct MemberUser {
    username: String,
}

/// The team's user names, in the team's own order.
fn member_names(mut members: Vec<Member>) -> Vec<String> {
    members.sort_by_key(|m| m.ordering);
    members.into_iter().map(|m| m.user.username).collect()
}

/// CurseForge's project and file ids are numbers; Modrinth's never are (eight letters and
/// digits). The manifest tells installed content from each site apart by this.
pub fn is_curseforge_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 12 && id.bytes().all(|b| b.is_ascii_digit())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Dependency {
    pub version_id: Option<String>,
    pub project_id: Option<String>,
    pub file_name: Option<String>,
    /// "required", "optional", "incompatible" or "embedded".
    pub dependency_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct VersionFile {
    pub url: String,
    pub filename: String,
    #[serde(default)]
    pub primary: bool,
    #[serde(default)]
    pub size: u64,
    #[serde(default)]
    pub hashes: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Version {
    pub id: String,
    pub project_id: String,
    #[serde(default)]
    pub name: String,
    pub version_number: String,
    #[serde(default)]
    pub game_versions: Vec<String>,
    #[serde(default)]
    pub loaders: Vec<String>,
    /// "release", "beta" or "alpha".
    #[serde(default)]
    pub version_type: String,
    #[serde(default)]
    pub date_published: String,
    #[serde(default)]
    pub dependencies: Vec<Dependency>,
    #[serde(default)]
    pub files: Vec<VersionFile>,
    /// Markdown, when the author wrote one.
    #[serde(default)]
    pub changelog: Option<String>,
}

impl Version {
    /// The file to install: the primary one, else the first.
    pub fn file(&self) -> Option<&VersionFile> {
        self.files.iter().find(|f| f.primary).or(self.files.first())
    }
}

// ---------- the catalog: Modrinth, or a fake in tests ----------

/// What the resolver needs to look things up.
#[allow(async_fn_in_trait)]
pub trait Catalog {
    async fn version(&self, id: &str) -> Result<Version>;
    /// The newest version of a project that runs on the target, preferring releases.
    async fn latest(&self, project: &str, kind: Kind, target: &Target) -> Result<Option<Version>>;
    /// (title, kind) of a project.
    async fn project_kind(&self, project: &str) -> Result<(String, Kind, Option<String>)>;
    /// What a mod's jar says it needs (`libraries.rs`), when the catalog can read jars.
    async fn mod_meta(&self, _version: &Version, _target: &Target) -> Option<ModMeta> {
        None
    }
}

/// How long until Modrinth takes requests again, when it has had too many: it counts them by
/// the minute, so never much longer than that. `None` when none are missing.
fn limit_resets(headers: &reqwest::header::HeaderMap) -> Option<Duration> {
    let number = |name: &str| headers.get(name)?.to_str().ok()?.trim().parse::<u64>().ok();
    if number("x-ratelimit-remaining").is_some_and(|left| left > 0) {
        return None;
    }
    let secs = number("retry-after").or_else(|| number("x-ratelimit-reset"))?;
    // It counts whole seconds: one more, so as not to ask just before it's over.
    Some(Duration::from_secs(secs.min(60) + 1))
}

/// Modrinth over HTTP.
pub struct Modrinth<'a> {
    net: &'a Net,
}

impl<'a> Modrinth<'a> {
    pub fn new(net: &'a Net) -> Self {
        Self { net }
    }

    async fn get<T: DeserializeOwned>(&self, path: &str) -> Result<T> {
        self.send(self.net.client().get(format!("{API}{path}")))
            .await
    }

    async fn post<T: DeserializeOwned>(&self, path: &str, body: &serde_json::Value) -> Result<T> {
        self.send(self.net.client().post(format!("{API}{path}")).json(body))
            .await
    }

    async fn send<T: DeserializeOwned>(&self, req: reqwest::RequestBuilder) -> Result<T> {
        let mut last = None;
        let mut wait = Duration::ZERO;
        for attempt in 1..=3 {
            tokio::time::sleep(wait).await;
            wait = Duration::from_millis(600 * attempt);
            let Some(req) = req.try_clone() else { break };
            match req
                .header(reqwest::header::USER_AGENT, USER_AGENT)
                .send()
                .await
            {
                Ok(res) if res.status().is_success() => {
                    return res.json::<T>().await.context("reading Modrinth's reply");
                }
                // Rate limited or a server hiccup: try again.
                Ok(res) if res.status().as_u16() == 429 || res.status().is_server_error() => {
                    wait = limit_resets(res.headers()).unwrap_or(wait);
                    last = Some(anyhow::anyhow!("Modrinth replied {}", res.status()));
                }
                Ok(res) if res.status().as_u16() == 404 => bail!("not found on Modrinth"),
                Ok(res) => bail!("Modrinth replied {}", res.status()),
                Err(e) => last = Some(e.into()),
            }
        }
        Err(last.unwrap_or_else(|| anyhow::anyhow!("couldn't reach Modrinth")))
            .context("talking to Modrinth")
    }

    pub async fn search(&self, q: &SearchQuery) -> Result<SearchPage> {
        let mut facets: Vec<Vec<String>> = Vec::new();
        let kind = q.kind.unwrap_or(Kind::Mod);
        facets.push(vec![format!("project_type:{}", kind.slug())]);
        if let Some(game) = &q.game {
            facets.push(vec![format!("versions:{game}")]);
        }
        if let Some(loader) = &q.loader
            && let Ok(loaders) = loaders_for(
                kind,
                &Target {
                    game: String::new(),
                    loader: loader.clone(),
                },
            )
        {
            // Resource packs published without a loader still match, so don't filter them.
            if kind != Kind::ResourcePack {
                facets.push(loaders.iter().map(|l| format!("categories:{l}")).collect());
            }
        }
        for c in &q.categories {
            facets.push(vec![format!("categories:{c}")]);
        }
        let sort = match q.sort.as_deref() {
            Some(s @ ("relevance" | "downloads" | "follows" | "newest" | "updated")) => s,
            _ if q.query.trim().is_empty() => "downloads",
            _ => "relevance",
        };
        let limit = q.limit.unwrap_or(20).clamp(1, 100);
        let path = format!(
            "/search?query={}&facets={}&index={sort}&offset={}&limit={limit}",
            encode(q.query.trim()),
            encode(&serde_json::to_string(&facets)?),
            q.offset
        );
        self.get(&path).await
    }

    pub async fn project(&self, id: &str) -> Result<Project> {
        check_id(id)?;
        self.get(&format!("/project/{id}")).await
    }

    /// Who's on a project's team, by user name.
    pub async fn authors(&self, id: &str) -> Result<Vec<String>> {
        check_id(id)?;
        Ok(member_names(
            self.get(&format!("/project/{id}/members")).await?,
        ))
    }

    /// Versions of a project, newest first, optionally only those for the target.
    pub async fn versions(
        &self,
        project: &str,
        kind: Kind,
        target: Option<&Target>,
    ) -> Result<Vec<Version>> {
        check_id(project)?;
        let mut path = format!("/project/{project}/version");
        if let Some(t) = target
            && let Ok(loaders) = loaders_for(kind, t)
        {
            let mut q = vec![format!(
                "game_versions={}",
                encode(&serde_json::to_string(&[&t.game])?)
            )];
            if kind != Kind::ResourcePack {
                q.push(format!(
                    "loaders={}",
                    encode(&serde_json::to_string(&loaders)?)
                ));
            }
            path = format!("{path}?{}", q.join("&"));
        }
        self.get(&path).await
    }

    /// Versions by file SHA-1.
    pub async fn by_hashes(&self, sha1s: &[String]) -> Result<HashMap<String, Version>> {
        if sha1s.is_empty() {
            return Ok(HashMap::new());
        }
        self.post(
            "/version_files",
            &serde_json::json!({ "hashes": sha1s, "algorithm": "sha1" }),
        )
        .await
    }

    /// The newest version for each file, for these loaders and game version.
    pub async fn updates(
        &self,
        sha1s: &[String],
        loaders: &[&str],
        game: &str,
    ) -> Result<HashMap<String, Version>> {
        if sha1s.is_empty() {
            return Ok(HashMap::new());
        }
        let body = serde_json::json!({
            "hashes": sha1s, "algorithm": "sha1", "loaders": loaders, "game_versions": [game]
        });
        self.post("/version_files/update", &body).await
    }

    /// Search results for these projects (any kind): their authors, titles and icons.
    pub async fn by_ids(&self, ids: &[String]) -> Result<Vec<SearchHit>> {
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        for id in ids {
            check_id(id)?;
        }
        let facets: Vec<Vec<String>> =
            vec![ids.iter().map(|i| format!("project_id:{i}")).collect()];
        let page: SearchPage = self
            .get(&format!(
                "/search?facets={}&limit={}",
                encode(&serde_json::to_string(&facets)?),
                ids.len().min(100)
            ))
            .await?;
        Ok(page.hits)
    }

    /// Several projects at once (titles and icons for a list).
    pub async fn projects(&self, ids: &[String]) -> Result<Vec<Project>> {
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        for id in ids {
            check_id(id)?;
        }
        self.get(&format!(
            "/projects?ids={}",
            encode(&serde_json::to_string(ids)?)
        ))
        .await
    }
}

impl Catalog for Modrinth<'_> {
    async fn version(&self, id: &str) -> Result<Version> {
        check_id(id)?;
        self.get(&format!("/version/{id}")).await
    }

    async fn latest(&self, project: &str, kind: Kind, target: &Target) -> Result<Option<Version>> {
        if project == libraries::KOTLIN
            && let "legacy-fabric" | "ornithe" | "babric" = target.loader.as_str()
        {
            let all = self.versions(project, kind, None).await?;
            return Ok(all.into_iter().find(|v| v.version_type == "release"));
        }
        let versions = self.versions(project, kind, Some(target)).await?;
        Ok(pick_latest(versions, kind, target))
    }

    async fn project_kind(&self, project: &str) -> Result<(String, Kind, Option<String>)> {
        let p = self.project(project).await?;
        let kind = Kind::parse(&p.project_type).unwrap_or(Kind::Mod);
        Ok((p.title, kind, p.icon_url))
    }

    /// Downloads the jar (into the cache, hash-checked) to read its metadata. Best effort:
    /// a jar that can't be fetched or read adds nothing.
    async fn mod_meta(&self, version: &Version, target: &Target) -> Option<ModMeta> {
        let file = version.file()?;
        let bytes = libraries::file_bytes(self.net, file, true).await.ok()?;
        libraries::read(&bytes, &target.loader)
    }
}

/// Newest compatible version: releases before betas before alphas, then by publish date.
pub fn pick_latest(mut versions: Vec<Version>, kind: Kind, target: &Target) -> Option<Version> {
    versions.retain(|v| check_version(kind, target, v).is_ok() && v.file().is_some());
    let rank = |v: &Version| match v.version_type.as_str() {
        "release" => 0,
        "beta" => 1,
        _ => 2,
    };
    versions.sort_by(|a, b| {
        rank(a)
            .cmp(&rank(b))
            .then(b.date_published.cmp(&a.date_published))
    });
    versions.into_iter().next()
}

/// Modrinth ids and slugs: letters, digits, `-`, `_`.
fn check_id(id: &str) -> Result<()> {
    if id.is_empty()
        || id.len() > 64
        || !id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        bail!("\"{id}\" isn't a Modrinth id");
    }
    Ok(())
}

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

// ---------- the manifest ----------

/// One thing Swoop installed (or matched by hash) in an instance.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Entry {
    pub kind: Kind,
    pub project_id: String,
    pub version_id: String,
    pub title: String,
    pub version_number: String,
    /// The file name in its folder, without a `.disabled` suffix.
    pub file: String,
    pub sha1: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha512: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon_url: Option<String>,
    /// Added because something else needed it.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub dependency: bool,
    /// What added it, when not the player: "essentials" (Swoop Essentials) or "carryover".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    /// The roles-data revision that added it (Essentials), so "Update Essentials" knows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub revision: Option<u32>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Manifest {
    #[serde(default)]
    pub entries: Vec<Entry>,
}

impl Manifest {
    pub fn path(dir: &Path) -> PathBuf {
        dir.join(MANIFEST)
    }

    /// A missing or unreadable manifest is empty, never an error: the files are the truth.
    pub fn load(dir: &Path) -> Self {
        std::fs::read(Self::path(dir))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default()
    }

    pub fn save(&self, dir: &Path) -> Result<()> {
        write_atomic(&Self::path(dir), &serde_json::to_vec_pretty(self)?)
    }

    pub fn by_project(&self, project: &str) -> Option<&Entry> {
        self.entries.iter().find(|e| e.project_id == project)
    }

    pub fn by_file(&self, kind: Kind, file: &str) -> Option<&Entry> {
        self.entries
            .iter()
            .find(|e| e.kind == kind && e.file == file)
    }

    /// Add or replace (one entry per project).
    pub fn upsert(&mut self, entry: Entry) {
        self.entries.retain(|e| {
            e.project_id != entry.project_id && !(e.kind == entry.kind && e.file == entry.file)
        });
        self.entries.push(entry);
        self.entries.sort_by(|a, b| {
            a.kind
                .cmp(&b.kind)
                .then(a.title.to_lowercase().cmp(&b.title.to_lowercase()))
        });
    }

    pub fn remove_file(&mut self, kind: Kind, file: &str) {
        self.entries.retain(|e| !(e.kind == kind && e.file == file));
    }
}

// ---------- planning an install ----------

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", tag = "kind", content = "of")]
pub enum Reason {
    Requested,
    /// Needed by this project (its title).
    Dependency(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlanItem {
    pub kind: Kind,
    pub project_id: String,
    pub title: String,
    pub icon_url: Option<String>,
    pub version: Version,
    pub reason: Reason,
    /// The file this replaces (an update), if any.
    pub replaces: Option<String>,
}

impl PlanItem {
    /// Its folder in the instance and its file name.
    fn place(&self) -> Result<(&'static str, String)> {
        let folder = self.kind.folder();
        let folder = folder.context("modpacks can't be added to an instance")?;
        let file = self.version.file();
        let file = file.with_context(|| format!("{} has no file", self.title))?;
        Ok((folder, safe_file_name(&file.filename)?))
    }

    /// How the manifest records it once it's in.
    pub(crate) fn entry(&self, sha1: String) -> Result<Entry> {
        let hashes = self.version.file().map(|f| &f.hashes);
        Ok(Entry {
            kind: self.kind,
            project_id: self.project_id.clone(),
            version_id: self.version.id.clone(),
            title: self.title.clone(),
            version_number: self.version.version_number.clone(),
            file: self.place()?.1,
            sha1,
            sha512: hashes.and_then(|h| h.get("sha512").cloned()),
            icon_url: self.icon_url.clone(),
            dependency: matches!(self.reason, Reason::Dependency(_)),
            source: None,
            revision: None,
        })
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Plan {
    pub items: Vec<PlanItem>,
    /// Required projects with no build for this instance (their titles or ids).
    pub missing: Vec<String>,
    /// "X doesn't work with Y" conflicts with what's installed or being added.
    pub conflicts: Vec<String>,
    /// The requested version is already installed.
    pub already_installed: bool,
}

impl Plan {
    pub fn ok(&self) -> bool {
        self.missing.is_empty() && self.conflicts.is_empty() && !self.items.is_empty()
    }
}

/// Work out everything installing `version` needs: required dependencies (newest
/// compatible, unless pinned), skipping what's already installed, and any conflicts.
pub async fn plan<C: Catalog>(
    catalog: &C,
    target: &Target,
    manifest: &Manifest,
    kind: Kind,
    version: Version,
    title: &str,
    icon_url: Option<String>,
) -> Result<Plan> {
    let mut plan = Plan::default();
    check_version(kind, target, &version).map_err(|why| anyhow::anyhow!("{title}: {why}"))?;
    if let Some(e) = manifest.by_project(&version.project_id)
        && e.version_id == version.id
    {
        plan.already_installed = true;
        return Ok(plan);
    }

    let installed: HashSet<&str> = manifest
        .entries
        .iter()
        .map(|e| e.project_id.as_str())
        .collect();
    let mut queued: HashSet<String> = HashSet::from([version.project_id.clone()]);
    let mut queue = VecDeque::from([(
        kind,
        title.to_string(),
        icon_url,
        version,
        Reason::Requested,
    )]);

    // Shader packs need Iris; add it like any other dependency.
    if kind == Kind::Shader && !installed.contains(IRIS) && !installed.contains("iris") {
        queued.insert(IRIS.into());
        match catalog.latest(IRIS, Kind::Mod, target).await? {
            Some(v) => queue.push_back((
                Kind::Mod,
                "Iris Shaders".into(),
                None,
                v,
                Reason::Dependency(title.into()),
            )),
            None => plan.missing.push("Iris Shaders".into()),
        }
    }

    while let Some((kind, title, icon, version, reason)) = queue.pop_front() {
        for dep in &version.dependencies {
            let project = match (&dep.project_id, &dep.version_id) {
                (Some(p), _) => p.clone(),
                (None, Some(v)) => catalog.version(v).await?.project_id,
                (None, None) => continue,
            };
            match dep.dependency_type.as_str() {
                "required" => {
                    if installed.contains(project.as_str()) || !queued.insert(project.clone()) {
                        continue;
                    }
                    let (dep_title, dep_kind, dep_icon) = catalog.project_kind(&project).await?;
                    let found = match &dep.version_id {
                        Some(v) => Some(catalog.version(v).await?)
                            .filter(|v| check_version(dep_kind, target, v).is_ok()),
                        None => catalog.latest(&project, dep_kind, target).await?,
                    };
                    match found {
                        Some(v) => queue.push_back((
                            dep_kind,
                            dep_title,
                            dep_icon,
                            v,
                            Reason::Dependency(title.clone()),
                        )),
                        // One file built for several loaders lists every loader's libraries
                        // as required (Modrinth can't say "only on Forge"); a library with no
                        // build for this instance belongs to another loader, so skip it.
                        None if serves_other_loaders(kind, target, &version) => {}
                        None => plan.missing.push(dep_title),
                    }
                }
                "incompatible" => {
                    let clash = manifest
                        .by_project(&project)
                        .map(|e| e.title.clone())
                        .or_else(|| {
                            plan.items
                                .iter()
                                .find(|i| i.project_id == project)
                                .map(|i| i.title.clone())
                        });
                    if let Some(other) = clash {
                        plan.conflicts
                            .push(format!("{title} doesn't work with {other}"));
                    }
                }
                _ => {}
            }
        }
        // Libraries the jar requires without listing them on Modrinth (Cloth Config for
        // More Culling, say). Best effort: one with no build here is left to the loader.
        if kind == Kind::Mod
            && let Some(meta) = catalog.mod_meta(&version, target).await
        {
            for project in libraries::needed(&[meta]) {
                if installed.contains(project) || !queued.insert(project.to_string()) {
                    continue;
                }
                if let Some(v) = catalog.latest(project, Kind::Mod, target).await? {
                    let (dep_title, _, dep_icon) = catalog.project_kind(project).await?;
                    queue.push_back((
                        Kind::Mod,
                        dep_title,
                        dep_icon,
                        v,
                        Reason::Dependency(title.clone()),
                    ));
                }
            }
        }
        let replaces = manifest
            .by_project(&version.project_id)
            .map(|e| e.file.clone());
        plan.items.push(PlanItem {
            kind,
            project_id: version.project_id.clone(),
            title,
            icon_url: icon,
            version,
            reason,
            replaces,
        });
    }
    Ok(plan)
}

/// The version's file is also built for loaders this instance doesn't run (a
/// multi-loader jar), so some of its "required" dependencies are for those loaders.
fn serves_other_loaders(kind: Kind, target: &Target, version: &Version) -> bool {
    let Ok(ours) = loaders_for(kind, target) else {
        return false;
    };
    version.loaders.iter().any(|l| !ours.contains(&l.as_str()))
}

/// Iris's Modrinth project id.
const IRIS: &str = "YL57xq9U";

// ---------- applying a plan ----------

/// Download, check and place every file in the plan, then record it. Nothing changes unless
/// everything arrived.
pub async fn apply(net: &Net, dir: &Path, plan: &Plan, report: &Reporter) -> Result<Manifest> {
    if !plan.conflicts.is_empty() {
        bail!("{}", plan.conflicts.join("; "));
    }
    if !plan.missing.is_empty() {
        bail!("nothing to install for: {}", plan.missing.join(", "));
    }
    let mut files = Vec::new();
    for f in download(net, dir, plan.items.iter().collect(), report).await {
        files.push(f?);
    }
    place(dir, plan.items.iter().zip(files), None)
}

/// A checked file waiting next to its place in the instance.
pub(crate) struct Staged {
    part: Part,
    sha1: String,
}

/// Fetch the items' files at the same time, one result for each. They're moved into the
/// instance by [`place`], and gone if they're dropped before.
pub(crate) async fn download(
    net: &Net,
    dir: &Path,
    items: Vec<&PlanItem>,
    report: &Reporter,
) -> Vec<Result<Staged>> {
    let total = items.len();
    match items.as_slice() {
        [] => return Vec::new(),
        [one] => report(Event::Stage(format!("Downloading {}", one.title))),
        _ => report(Event::Stage(format!("Downloading {total} files"))),
    }
    report(Event::Progress { done: 0, total });
    let done = AtomicUsize::new(0);
    let all: Vec<_> = items
        .into_iter()
        .map(|item| {
            let done = &done;
            async move {
                let r = stage(net, dir, item).await;
                let done = done.fetch_add(1, Ordering::Relaxed) + 1;
                report(Event::Progress { done, total });
                r.with_context(|| format!("downloading {}", item.title))
            }
        })
        .collect();
    stream::iter(all).buffered(net.parallel).collect().await
}

async fn stage(net: &Net, dir: &Path, item: &PlanItem) -> Result<Staged> {
    let file = item.version.file().context("it has no file")?;
    let (folder, name) = item.place()?;
    let part = Part(crate::net::unique_sibling(
        &dir.join(folder).join(name),
        "part",
    ));
    // Planning may have fetched the jar already, to read what it needs.
    if let Some(bytes) = libraries::cached(file) {
        write_atomic(&part.0, &bytes)?;
        let sha1 = sha1_hex(&bytes);
        return Ok(Staged { part, sha1 });
    }
    let want = match (file.hashes.get("sha512"), file.hashes.get("sha1")) {
        (Some(h), _) => Sum::Sha512(h.clone()),
        (None, Some(h)) => Sum::Sha1(h.clone()),
        (None, None) => bail!("Modrinth gave no hash for this file"),
    };
    let sha1 = net.fetch(&file.url, &part.0, Some(&want)).await?;
    Ok(Staged { part, sha1 })
}

/// Move downloaded files into the instance and record them. Old files of updated projects are
/// removed only after their replacements are in place.
pub(crate) fn place<'a>(
    dir: &Path,
    files: impl IntoIterator<Item = (&'a PlanItem, Staged)>,
    source: Option<(&str, u32)>,
) -> Result<Manifest> {
    let mut manifest = Manifest::load(dir);
    let mut put = |item: &PlanItem, staged: Staged| -> Result<()> {
        let (folder, name) = item.place()?;
        let folder = dir.join(folder);
        std::fs::rename(&staged.part.0, folder.join(&name))
            .with_context(|| format!("adding {name}"))?;
        if let Some(old) = &item.replaces
            && old != &name
        {
            remove_both(&folder, old);
        }
        let mut entry = item.entry(staged.sha1)?;
        if let Some((source, revision)) = source {
            entry.source = Some(source.into());
            entry.revision = Some(revision);
        }
        manifest.upsert(entry);
        Ok(())
    };
    // What was moved is recorded, also when the next one can't be.
    let result = files.into_iter().try_for_each(|(i, s)| put(i, s));
    manifest.save(dir)?;
    result.map(|()| manifest)
}

/// Checks a download against its SHA-512 (preferred) or SHA-1; returns the SHA-1.
pub fn verify(bytes: &[u8], hashes: &HashMap<String, String>) -> Result<String> {
    let sha1 = sha1_hex(bytes);
    if let Some(want) = hashes.get("sha512") {
        let got = hex::encode(Sha512::digest(bytes));
        if !got.eq_ignore_ascii_case(want) {
            bail!("the file doesn't match its SHA-512");
        }
    } else if let Some(want) = hashes.get("sha1") {
        if !sha1.eq_ignore_ascii_case(want) {
            bail!("the file doesn't match its SHA-1");
        }
    } else {
        bail!("Modrinth gave no hash for this file");
    }
    Ok(sha1)
}

/// A file name from the outside world, safe to join onto a folder.
pub fn safe_file_name(name: &str) -> Result<String> {
    let name = name.trim();
    if name.is_empty()
        || name.len() > 255
        || name.starts_with('.')
        || name.contains(['/', '\\', ':', '\0'])
        || name.chars().any(|c| c.is_control())
    {
        bail!("\"{name}\" isn't a usable file name");
    }
    Ok(name.to_string())
}

fn remove_both(folder: &Path, file: &str) {
    let _ = std::fs::remove_file(folder.join(file));
    let _ = std::fs::remove_file(folder.join(format!("{file}.disabled")));
}

// ---------- what's in an instance ----------

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Item {
    pub kind: Kind,
    /// File name without `.disabled`; empty for built-in content that isn't a file here.
    pub file: String,
    pub title: String,
    pub version_number: Option<String>,
    pub project_id: Option<String>,
    pub version_id: Option<String>,
    pub icon_url: Option<String>,
    pub enabled: bool,
    /// Part of Swoop: listed, but not removable or switchable here.
    pub builtin: bool,
    /// Added as a dependency.
    pub dependency: bool,
    pub size: u64,
    /// Who made it, from Modrinth or CurseForge (cached; see [`refresh_details`]).
    #[serde(default)]
    pub author: Option<String>,
    /// Where it's from, when Swoop knows: "modrinth" or "curseforge".
    #[serde(default)]
    pub provider: Option<String>,
    /// The CurseForge project, for files a CurseForge pack installed.
    #[serde(default)]
    pub curseforge_id: Option<u64>,
    /// Its page on that site.
    #[serde(default)]
    pub page_url: Option<String>,
    /// When the file was added: Unix seconds (its creation time where the system keeps one).
    #[serde(default)]
    pub added: u64,
}

/// A project's page on Modrinth.
pub fn modrinth_url(kind: Kind, project: &str) -> String {
    let path = match kind {
        Kind::ResourcePack => "resourcepack",
        Kind::Shader => "shader",
        Kind::Modpack => "modpack",
        Kind::Mod => "mod",
    };
    format!("https://modrinth.com/{path}/{project}")
}

/// Everything in the instance's mods, resource packs and shader packs folders, plus
/// Swoop's built-in content, matched against the manifest.
pub fn list(dir: &Path, target: &Target) -> Vec<Item> {
    let manifest = Manifest::load(dir);
    let pack_ids = crate::mrpack::pack_ids(dir);
    let mut out = builtins(target);
    for kind in Kind::INSTALLABLE {
        let Some(folder) = kind.folder() else {
            continue;
        };
        let Ok(entries) = std::fs::read_dir(dir.join(folder)) else {
            continue;
        };
        let mut items: Vec<Item> = entries
            .flatten()
            .filter_map(|e| {
                let meta = e.metadata().ok()?;
                let raw = e.file_name().to_string_lossy().into_owned();
                let (file, enabled) = match raw.strip_suffix(".disabled") {
                    Some(base) => (base.to_string(), false),
                    None => (raw.clone(), true),
                };
                if !looks_like(kind, &file, meta.is_dir()) {
                    return None;
                }
                let builtin = kind == Kind::ResourcePack && file == SWOOP_PACK;
                let entry = manifest.by_file(kind, &file);
                // Installed from CurseForge through Discover, or part of a CurseForge pack.
                let from_curseforge = entry
                    .filter(|e| is_curseforge_id(&e.project_id))
                    .and_then(|e| e.project_id.parse::<u64>().ok());
                let curseforge_id = from_curseforge.or_else(|| {
                    pack_ids
                        .get(&format!("{folder}/{file}"))
                        .and_then(|id| id.strip_prefix("curseforge:"))
                        .and_then(|id| id.parse::<u64>().ok())
                        .filter(|_| entry.is_none())
                });
                let added = meta
                    .created()
                    .or_else(|_| meta.modified())
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map_or(0, |d| d.as_secs());
                Some(Item {
                    author: None,
                    provider: if entry.is_some() && from_curseforge.is_none() {
                        Some("modrinth".into())
                    } else {
                        curseforge_id.map(|_| "curseforge".into())
                    },
                    page_url: entry
                        .filter(|_| from_curseforge.is_none())
                        .map(|e| modrinth_url(kind, &e.project_id))
                        .or_else(|| curseforge_id.map(crate::modpacks::curseforge::project_url)),
                    curseforge_id,
                    added,
                    kind,
                    title: entry.map(|e| e.title.clone()).unwrap_or_else(|| {
                        if builtin {
                            "Swoop UI".into()
                        } else {
                            display_name(&file)
                        }
                    }),
                    version_number: entry.map(|e| e.version_number.clone()),
                    project_id: entry.map(|e| e.project_id.clone()),
                    version_id: entry.map(|e| e.version_id.clone()),
                    icon_url: entry.and_then(|e| e.icon_url.clone()),
                    enabled,
                    builtin,
                    dependency: entry.is_some_and(|e| e.dependency),
                    size: meta.len(),
                    file,
                })
            })
            .collect();
        items.sort_by(|a, b| {
            b.builtin
                .cmp(&a.builtin)
                .then(a.title.to_lowercase().cmp(&b.title.to_lowercase()))
        });
        out.extend(items);
    }
    out
}

/// Swoop's own content that the launcher adds at launch rather than as a file here.
fn builtins(target: &Target) -> Vec<Item> {
    let mut out = Vec::new();
    let loader = crate::Loader::parse(&target.loader).unwrap_or(crate::Loader::Vanilla);
    if target.game == "1.8.9" && !crate::compat::swoop_jars("1.8.9", loader).is_empty() {
        out.push(Item {
            kind: Kind::Mod,
            file: String::new(),
            title: "Swoop".into(),
            version_number: Some(env!("CARGO_PKG_VERSION").into()),
            project_id: None,
            version_id: None,
            icon_url: None,
            enabled: true,
            builtin: true,
            dependency: false,
            size: 0,
            author: Some("Swoop".into()),
            provider: None,
            curseforge_id: None,
            page_url: None,
            added: 0,
        });
    }
    out
}

// ---------- authors and icons (cached) ----------

/// Who made each project and its icon, for the Content tab: fetched once per project
/// ([`refresh_details`]) and kept in `meta/content-details.json`, so listing content never
/// goes to the network.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Details {
    /// "modrinth:<id>" / "curseforge:<id>" → what the site says.
    #[serde(default)]
    pub projects: BTreeMap<String, Detail>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Detail {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

impl Details {
    fn path(dirs: &crate::Dirs) -> PathBuf {
        dirs.meta().join("content-details.json")
    }

    pub fn load(dirs: &crate::Dirs) -> Self {
        std::fs::read(Self::path(dirs))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default()
    }

    pub fn save(&self, dirs: &crate::Dirs) -> Result<()> {
        write_atomic(&Self::path(dirs), &serde_json::to_vec_pretty(self)?)
    }

    /// Fill in authors, and icons, titles and pages Swoop didn't record itself.
    pub fn apply(&self, items: &mut [Item]) {
        for item in items {
            let key = match (&item.project_id, item.curseforge_id) {
                (_, Some(id)) if item.project_id.as_deref() == Some(&id.to_string()) => {
                    format!("curseforge:{id}")
                }
                (Some(p), _) => format!("modrinth:{p}"),
                (None, Some(id)) => format!("curseforge:{id}"),
                _ => continue,
            };
            let Some(d) = self.projects.get(&key) else {
                continue;
            };
            if item.author.is_none() {
                item.author.clone_from(&d.author);
            }
            if item.icon_url.is_none() {
                item.icon_url.clone_from(&d.icon_url);
            }
            if item.curseforge_id.is_some() {
                if let Some(t) = &d.title {
                    item.title.clone_from(t);
                }
                if d.url.is_some() {
                    item.page_url.clone_from(&d.url);
                }
            }
        }
    }
}

/// [`list`] with authors and icons from the cache.
pub fn list_detailed(dirs: &crate::Dirs, dir: &Path, target: &Target) -> Vec<Item> {
    let mut items = list(dir, target);
    Details::load(dirs).apply(&mut items);
    items
}

/// Look up the projects in an instance that the cache doesn't know yet (Modrinth through its
/// search, CurseForge when it can be reached). Returns how many were added.
pub async fn refresh_details(net: &Net, dirs: &crate::Dirs, dir: &Path) -> Result<usize> {
    let mut details = Details::load(dirs);
    let manifest = Manifest::load(dir);
    let modrinth: Vec<String> = manifest
        .entries
        .iter()
        .map(|e| e.project_id.clone())
        .filter(|p| !is_curseforge_id(p))
        .filter(|p| !details.projects.contains_key(&format!("modrinth:{p}")))
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let curseforge: Vec<u64> = crate::mrpack::pack_ids(dir)
        .values()
        .filter_map(|id| id.strip_prefix("curseforge:")?.parse().ok())
        .chain(
            manifest
                .entries
                .iter()
                .filter(|e| is_curseforge_id(&e.project_id))
                .filter_map(|e| e.project_id.parse().ok()),
        )
        .filter(|id| !details.projects.contains_key(&format!("curseforge:{id}")))
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let mut n = 0;
    for chunk in modrinth.chunks(100) {
        let hits = Modrinth::new(net).by_ids(chunk).await?;
        for id in chunk {
            // Unlisted projects aren't in search: remembered as unknown, not asked again.
            let d = hits.iter().find(|h| &h.project_id == id).map(|h| Detail {
                title: Some(h.title.clone()),
                author: Some(h.author.clone()).filter(|a| !a.is_empty()),
                icon_url: h.icon_url.clone(),
                url: None,
            });
            details
                .projects
                .insert(format!("modrinth:{id}"), d.unwrap_or_default());
            n += 1;
        }
    }
    let access = crate::modpacks::curseforge::access(dirs);
    if access.available() && !curseforge.is_empty() {
        // CurseForge out of reach leaves these without details, as other errors don't.
        let found = match crate::modpacks::curseforge::projects(net, &access, &curseforge).await {
            Err(e) if crate::modpacks::curseforge::unreachable(&e) => Vec::new(),
            found => found?,
        };
        for id in &curseforge {
            let d = found.iter().find(|p| p.id == *id).map(|p| Detail {
                title: Some(p.title.clone()),
                author: p.author.clone(),
                icon_url: p.icon_url.clone(),
                url: p.url.clone(),
            });
            details
                .projects
                .insert(format!("curseforge:{id}"), d.unwrap_or_default());
            n += 1;
        }
    }
    if n > 0 {
        details.save(dirs)?;
    }
    Ok(n)
}

/// Only the files that belong in each folder (skip `.DS_Store`, config folders, and so on).
fn looks_like(kind: Kind, file: &str, is_dir: bool) -> bool {
    let lower = file.to_ascii_lowercase();
    match kind {
        Kind::Mod => !is_dir && (lower.ends_with(".jar") || lower.ends_with(".litemod")),
        // Unzipped resource and shader packs are folders.
        Kind::ResourcePack | Kind::Shader => {
            !file.starts_with('.') && (is_dir || lower.ends_with(".zip"))
        }
        Kind::Modpack => false,
    }
}

/// "sodium-fabric-0.6.0+mc1.21.jar" -> "sodium-fabric-0.6.0+mc1.21".
fn display_name(file: &str) -> String {
    file.strip_suffix(".jar")
        .or_else(|| file.strip_suffix(".litemod"))
        .or_else(|| file.strip_suffix(".zip"))
        .unwrap_or(file)
        .to_string()
}

fn folder(dir: &Path, kind: Kind) -> Result<PathBuf> {
    Ok(dir.join(kind.folder().context("not instance content")?))
}

/// Switch a mod or pack on or off by renaming it to and from `.disabled`.
pub fn set_enabled(dir: &Path, kind: Kind, file: &str, enabled: bool) -> Result<()> {
    let file = safe_file_name(file)?;
    if kind == Kind::ResourcePack && file == SWOOP_PACK {
        bail!("Swoop's own pack is switched in Minecraft's resource pack screen");
    }
    let folder = folder(dir, kind)?;
    let on = folder.join(&file);
    let off = folder.join(format!("{file}.disabled"));
    match (enabled, on.exists(), off.exists()) {
        (true, false, true) => std::fs::rename(&off, &on)?,
        (false, true, false) => std::fs::rename(&on, &off)?,
        (_, false, false) => bail!("{file} isn't in this instance"),
        _ => {}
    }
    Ok(())
}

/// Delete a mod or pack and forget it. Built-in content can't be removed.
pub fn remove(dir: &Path, kind: Kind, file: &str) -> Result<()> {
    let file = safe_file_name(file)?;
    if kind == Kind::ResourcePack && file == SWOOP_PACK {
        bail!("Swoop's own pack can't be removed");
    }
    let folder = folder(dir, kind)?;
    let (on, off) = (folder.join(&file), folder.join(format!("{file}.disabled")));
    for path in [on, off] {
        if path.is_dir() {
            std::fs::remove_dir_all(&path)?;
        } else if path.exists() {
            std::fs::remove_file(&path)?;
        }
    }
    let mut manifest = Manifest::load(dir);
    manifest.remove_file(kind, &file);
    manifest.save(dir)
}

/// What kind of content a dropped file is: `.jar` is a mod (`.litemod` for LiteLoader); a `.zip` with a `shaders/`
/// folder is a shader pack, one with `pack.mcmeta` a resource pack.
pub fn sniff(file: &str, bytes: &[u8]) -> Result<Kind> {
    let lower = file.to_ascii_lowercase();
    if lower.ends_with(".jar") || lower.ends_with(".litemod") {
        return Ok(Kind::Mod);
    }
    if !lower.ends_with(".zip") {
        bail!("drop a .jar mod or a .zip resource or shader pack");
    }
    let mut zip =
        zip::ZipArchive::new(std::io::Cursor::new(bytes)).context("that .zip can't be opened")?;
    let names: Vec<String> = (0..zip.len())
        .filter_map(|i| {
            zip.by_index(i)
                .ok()
                .and_then(|f| f.name().ok().map(|n| n.to_string()))
        })
        .collect();
    // Packs are sometimes zipped with one folder around them.
    let top =
        |n: &str, want: &str| n == want || n.split_once('/').is_some_and(|(_, rest)| rest == want);
    let dir = |n: &str, want: &str| {
        n.starts_with(want)
            || n.split_once('/')
                .is_some_and(|(_, rest)| rest.starts_with(want))
    };
    if names.iter().any(|n| dir(n, "shaders/")) {
        return Ok(Kind::Shader);
    }
    if names.iter().any(|n| top(n, "pack.mcmeta")) {
        return Ok(Kind::ResourcePack);
    }
    bail!("that .zip isn't a resource pack or shader pack")
}

/// Add a file the player dropped in. Returns its kind.
pub fn add_file(dir: &Path, target: &Target, file: &str, bytes: &[u8]) -> Result<Kind> {
    let name = safe_file_name(file)?;
    let kind = sniff(&name, bytes)?;
    if let Err(why) = loaders_for(kind, target) {
        bail!("{why}");
    }
    write_atomic(&folder(dir, kind)?.join(&name), bytes)?;
    Ok(kind)
}

/// Match files Swoop didn't install to their Modrinth projects by hash, and record them so
/// they can be updated. Returns how many were recognised.
pub async fn identify(net: &Net, dir: &Path) -> Result<usize> {
    let mut manifest = Manifest::load(dir);
    let mut unknown: Vec<(Kind, String, String)> = Vec::new();
    for kind in Kind::INSTALLABLE {
        let Some(sub) = kind.folder() else { continue };
        let Ok(entries) = std::fs::read_dir(dir.join(sub)) else {
            continue;
        };
        for e in entries.flatten() {
            let raw = e.file_name().to_string_lossy().into_owned();
            let file = raw.strip_suffix(".disabled").unwrap_or(&raw).to_string();
            let is_file = e.file_type().is_ok_and(|t| t.is_file());
            if !is_file
                || !looks_like(kind, &file, false)
                || file == SWOOP_PACK
                || manifest.by_file(kind, &file).is_some()
            {
                continue;
            }
            if let Ok(bytes) = std::fs::read(e.path()) {
                unknown.push((kind, file, sha1_hex(&bytes)));
            }
        }
    }
    if unknown.is_empty() {
        return Ok(0);
    }
    let modrinth = Modrinth::new(net);
    let hashes: Vec<String> = unknown.iter().map(|u| u.2.clone()).collect();
    let found = modrinth.by_hashes(&hashes).await?;
    let ids: Vec<String> = found
        .values()
        .map(|v| v.project_id.clone())
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();
    let projects: HashMap<String, Project> = modrinth
        .projects(&ids)
        .await?
        .into_iter()
        .map(|p| (p.id.clone(), p))
        .collect();
    let mut n = 0;
    for (kind, file, sha1) in unknown {
        let Some(v) = found.get(&sha1) else { continue };
        let p = projects.get(&v.project_id);
        manifest.upsert(Entry {
            kind,
            project_id: v.project_id.clone(),
            version_id: v.id.clone(),
            title: p.map_or_else(|| display_name(&file), |p| p.title.clone()),
            version_number: v.version_number.clone(),
            file,
            sha512: v
                .files
                .iter()
                .find(|f| f.hashes.get("sha1") == Some(&sha1))
                .and_then(|f| f.hashes.get("sha512").cloned()),
            sha1,
            icon_url: p.and_then(|p| p.icon_url.clone()),
            dependency: false,
            source: None,
            revision: None,
        });
        n += 1;
    }
    manifest.save(dir)?;
    Ok(n)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Update {
    pub kind: Kind,
    pub file: String,
    pub title: String,
    pub project_id: String,
    pub from: String,
    pub to: String,
    pub version_id: String,
}

/// Newer builds of what's installed, for this instance's game version and loader.
pub async fn updates(net: &Net, dir: &Path, target: &Target) -> Result<Vec<Update>> {
    let manifest = Manifest::load(dir);
    let modrinth = Modrinth::new(net);
    let mut out = Vec::new();
    let mut by_kind: BTreeMap<Kind, Vec<&Entry>> = BTreeMap::new();
    // Modrinth knows its own files; what came from CurseForge isn't checked here.
    for e in manifest
        .entries
        .iter()
        .filter(|e| !is_curseforge_id(&e.project_id))
    {
        by_kind.entry(e.kind).or_default().push(e);
    }
    for (kind, entries) in by_kind {
        let Ok(loaders) = loaders_for(kind, target) else {
            continue;
        };
        let hashes: Vec<String> = entries.iter().map(|e| e.sha1.clone()).collect();
        let latest = modrinth.updates(&hashes, &loaders, &target.game).await?;
        for e in entries {
            if let Some(v) = latest.get(&e.sha1)
                && v.id != e.version_id
                && check_version(kind, target, v).is_ok()
            {
                out.push(Update {
                    kind,
                    file: e.file.clone(),
                    title: e.title.clone(),
                    project_id: e.project_id.clone(),
                    from: e.version_number.clone(),
                    to: v.version_number.clone(),
                    version_id: v.id.clone(),
                });
            }
        }
    }
    Ok(out)
}

/// Plan installing a project (newest compatible build, or a given version) into an instance.
pub async fn plan_project(
    net: &Net,
    dir: &Path,
    target: &Target,
    project: &str,
    version: Option<&str>,
) -> Result<Plan> {
    let modrinth = Modrinth::new(net);
    let p = modrinth.project(project).await?;
    let kind = Kind::parse(&p.project_type).context("unknown project type")?;
    if let Err(why) = loaders_for(kind, target) {
        bail!("{why}");
    }
    let v = match version {
        Some(id) => modrinth.version(id).await?,
        None => modrinth
            .latest(&p.id, kind, target)
            .await?
            .with_context(|| {
                format!(
                    "{} has no build for Minecraft {} here",
                    p.title, target.game
                )
            })?,
    };
    plan(
        &modrinth,
        target,
        &Manifest::load(dir),
        kind,
        v,
        &p.title,
        p.icon_url.clone(),
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waits_as_long_as_modrinth_says() {
        let wait = |pairs: &[(&'static str, &'static str)]| {
            let mut h = reqwest::header::HeaderMap::new();
            for (k, v) in pairs {
                h.insert(*k, v.parse().unwrap());
            }
            limit_resets(&h).map(|d| d.as_secs())
        };
        let used_up = ("x-ratelimit-remaining", "0");
        assert_eq!(wait(&[used_up, ("x-ratelimit-reset", "42")]), Some(43));
        assert_eq!(wait(&[("retry-after", "5")]), Some(6));
        assert_eq!(wait(&[("retry-after", "86400")]), Some(61));
        // A server hiccup with requests left, or no word on it: the usual short wait.
        assert_eq!(
            wait(&[
                ("x-ratelimit-remaining", "200"),
                ("x-ratelimit-reset", "42")
            ]),
            None
        );
        assert_eq!(wait(&[]), None);
        assert_eq!(wait(&[("retry-after", "soon")]), None);
    }

    fn version(
        id: &str,
        project: &str,
        games: &[&str],
        loaders: &[&str],
        deps: Vec<Dependency>,
    ) -> Version {
        Version {
            id: id.into(),
            project_id: project.into(),
            name: id.into(),
            version_number: format!("{id}-v"),
            game_versions: games.iter().map(|s| s.to_string()).collect(),
            loaders: loaders.iter().map(|s| s.to_string()).collect(),
            version_type: "release".into(),
            date_published: "2026-01-01".into(),
            dependencies: deps,
            changelog: None,
            files: vec![VersionFile {
                url: format!("https://cdn.modrinth.com/{id}.jar"),
                filename: format!("{id}.jar"),
                primary: true,
                size: 1,
                hashes: HashMap::from([("sha1".into(), "00".into())]),
            }],
        }
    }

    fn dep(project: &str, kind: &str) -> Dependency {
        Dependency {
            version_id: None,
            project_id: Some(project.into()),
            file_name: None,
            dependency_type: kind.into(),
        }
    }

    struct Fake {
        versions: Vec<Version>,
        kinds: HashMap<String, Kind>,
    }

    impl Catalog for Fake {
        async fn version(&self, id: &str) -> Result<Version> {
            self.versions
                .iter()
                .find(|v| v.id == id)
                .cloned()
                .context("no such version")
        }
        async fn latest(
            &self,
            project: &str,
            kind: Kind,
            target: &Target,
        ) -> Result<Option<Version>> {
            Ok(pick_latest(
                self.versions
                    .iter()
                    .filter(|v| v.project_id == project)
                    .cloned()
                    .collect(),
                kind,
                target,
            ))
        }
        async fn project_kind(&self, project: &str) -> Result<(String, Kind, Option<String>)> {
            Ok((
                format!("{project} title"),
                *self.kinds.get(project).unwrap_or(&Kind::Mod),
                None,
            ))
        }
    }

    fn fabric() -> Target {
        Target {
            game: "26.4".into(),
            loader: "fabric".into(),
        }
    }

    fn run<F: std::future::Future>(f: F) -> F::Output {
        tokio::runtime::Builder::new_current_thread()
            .build()
            .unwrap()
            .block_on(f)
    }

    #[test]
    fn compatibility() {
        let t = fabric();
        let ok = version("a", "p", &["26.4"], &["fabric"], vec![]);
        assert!(check_version(Kind::Mod, &t, &ok).is_ok());
        let wrong_game = version("b", "p", &["1.21.1"], &["fabric"], vec![]);
        assert_eq!(
            check_version(Kind::Mod, &t, &wrong_game).unwrap_err(),
            "No build for Minecraft 26.4"
        );
        let wrong_loader = version("c", "p", &["26.4"], &["forge"], vec![]);
        assert_eq!(
            check_version(Kind::Mod, &t, &wrong_loader).unwrap_err(),
            "Not made for Fabric"
        );
        let legacy = Target {
            game: "1.8.9".into(),
            loader: "legacy-fabric".into(),
        };
        assert!(loaders_for(Kind::Shader, &legacy).is_err());
        for loader in ["ornithe", "babric", "liteloader"] {
            let t = Target {
                game: "1.8.9".into(),
                loader: loader.into(),
            };
            assert_eq!(loaders_for(Kind::Mod, &t).unwrap(), [loader]);
            assert!(loaders_for(Kind::Shader, &t).is_err());
            assert!(builtins(&t).is_empty(), "Swoop isn't built for {loader}");
        }
        let vanilla = Target {
            game: "1.8.9".into(),
            loader: "vanilla".into(),
        };
        assert_eq!(
            loaders_for(Kind::Mod, &vanilla).unwrap_err(),
            "Vanilla instances can't run mods"
        );
        // Resource packs published without a loader still count.
        let pack = version("r", "rp", &["1.8.9"], &[], vec![]);
        assert!(check_version(Kind::ResourcePack, &vanilla, &pack).is_ok());
    }

    #[test]
    fn latest_prefers_releases_then_newest() {
        let mut beta = version("beta", "p", &["26.4"], &["fabric"], vec![]);
        beta.version_type = "beta".into();
        beta.date_published = "2026-06-01".into();
        let mut old = version("old", "p", &["26.4"], &["fabric"], vec![]);
        old.date_published = "2026-01-01".into();
        let mut new = version("new", "p", &["26.4"], &["fabric"], vec![]);
        new.date_published = "2026-03-01".into();
        let other = version("other", "p", &["1.21.1"], &["fabric"], vec![]);
        let got = pick_latest(vec![beta, old, new, other], Kind::Mod, &fabric()).unwrap();
        assert_eq!(got.id, "new");
    }

    #[test]
    fn resolves_required_dependencies_once() {
        // a needs b and c; b needs c; c needs nothing. d is optional.
        let fake = Fake {
            versions: vec![
                version(
                    "a1",
                    "a",
                    &["26.4"],
                    &["fabric"],
                    vec![
                        dep("b", "required"),
                        dep("c", "required"),
                        dep("d", "optional"),
                    ],
                ),
                version(
                    "b1",
                    "b",
                    &["26.4"],
                    &["fabric"],
                    vec![dep("c", "required")],
                ),
                version("c1", "c", &["26.4"], &["fabric"], vec![]),
                version("d1", "d", &["26.4"], &["fabric"], vec![]),
            ],
            kinds: HashMap::new(),
        };
        let a = fake.versions[0].clone();
        let got = run(plan(
            &fake,
            &fabric(),
            &Manifest::default(),
            Kind::Mod,
            a,
            "A",
            None,
        ))
        .unwrap();
        let ids: Vec<&str> = got.items.iter().map(|i| i.project_id.as_str()).collect();
        assert_eq!(ids, ["a", "b", "c"]);
        assert_eq!(got.items[1].reason, Reason::Dependency("A".into()));
        assert!(got.ok());
    }

    /// A catalog whose jars carry metadata (by version id).
    struct WithJars(Fake, HashMap<String, Vec<u8>>);

    impl Catalog for WithJars {
        async fn version(&self, id: &str) -> Result<Version> {
            self.0.version(id).await
        }
        async fn latest(&self, p: &str, k: Kind, t: &Target) -> Result<Option<Version>> {
            self.0.latest(p, k, t).await
        }
        async fn project_kind(&self, p: &str) -> Result<(String, Kind, Option<String>)> {
            self.0.project_kind(p).await
        }
        async fn mod_meta(&self, v: &Version, t: &Target) -> Option<ModMeta> {
            libraries::read(self.1.get(&v.id)?, &t.loader)
        }
    }

    #[test]
    fn adds_libraries_only_the_jar_declares() {
        // More Culling lists only Fabric API on Modrinth; its fabric.mod.json also needs
        // Cloth Config. Cloth Config itself needs Fabric API (already queued).
        let jar = libraries::tests::jar(&[(
            "fabric.mod.json",
            br#"{"id":"moreculling","depends":{"cloth-config":">=11.0.99","fabric-api":"*"}}"#,
        )]);
        let fake = Fake {
            versions: vec![
                version(
                    "mc1",
                    "moreculling",
                    &["26.4"],
                    &["fabric"],
                    vec![dep("P7dR8mSH", "required")],
                ),
                version("api1", "P7dR8mSH", &["26.4"], &["fabric"], vec![]),
                version(
                    "cloth1",
                    "9s6osm5g",
                    &["26.4"],
                    &["fabric"],
                    vec![dep("P7dR8mSH", "required")],
                ),
            ],
            kinds: HashMap::new(),
        };
        let mc = fake.versions[0].clone();
        let cat = WithJars(fake, HashMap::from([("mc1".to_string(), jar)]));
        let got = run(plan(
            &cat,
            &fabric(),
            &Manifest::default(),
            Kind::Mod,
            mc.clone(),
            "More Culling",
            None,
        ))
        .unwrap();
        let ids: Vec<&str> = got.items.iter().map(|i| i.project_id.as_str()).collect();
        assert_eq!(ids, ["moreculling", "P7dR8mSH", "9s6osm5g"]);
        assert_eq!(
            got.items[2].reason,
            Reason::Dependency("More Culling".into())
        );

        // Already installed: not added again.
        let mut m = Manifest::default();
        for (p, v) in [("P7dR8mSH", "api1"), ("9s6osm5g", "cloth1")] {
            m.entries.push(Entry {
                kind: Kind::Mod,
                project_id: p.into(),
                version_id: v.into(),
                title: p.into(),
                version_number: "1".into(),
                file: format!("{p}.jar"),
                sha1: "00".into(),
                sha512: None,
                icon_url: None,
                dependency: true,
                source: None,
                revision: None,
            });
        }
        let got = run(plan(
            &cat,
            &fabric(),
            &m,
            Kind::Mod,
            mc,
            "More Culling",
            None,
        ))
        .unwrap();
        assert_eq!(got.items.len(), 1);
    }

    #[test]
    fn skips_installed_and_flags_missing_and_conflicts() {
        let fake = Fake {
            versions: vec![
                version(
                    "a1",
                    "a",
                    &["26.4"],
                    &["fabric"],
                    vec![
                        dep("b", "required"),
                        dep("gone", "required"),
                        dep("bad", "incompatible"),
                    ],
                ),
                version("b1", "b", &["26.4"], &["fabric"], vec![]),
                // Only for another game version: nothing to install.
                version("gone1", "gone", &["1.20.1"], &["fabric"], vec![]),
            ],
            kinds: HashMap::new(),
        };
        let mut manifest = Manifest::default();
        for (p, t) in [("b", "B"), ("bad", "Bad Mod")] {
            manifest.upsert(Entry {
                kind: Kind::Mod,
                project_id: p.into(),
                version_id: format!("{p}0"),
                title: t.into(),
                version_number: "1".into(),
                file: format!("{p}.jar"),
                sha1: "00".into(),
                sha512: None,
                icon_url: None,
                dependency: false,
                source: None,
                revision: None,
            });
        }
        let a = fake.versions[0].clone();
        let got = run(plan(&fake, &fabric(), &manifest, Kind::Mod, a, "A", None)).unwrap();
        assert_eq!(got.items.len(), 1, "b is already installed");
        assert_eq!(got.missing, ["gone title"]);
        assert_eq!(got.conflicts, ["A doesn't work with Bad Mod"]);
        assert!(!got.ok());
    }

    #[test]
    fn multi_loader_files_skip_other_loaders_libraries() {
        // One jar for Fabric and NeoForge lists both loaders' Kotlin libraries as required.
        let fake = Fake {
            versions: vec![
                version(
                    "z1",
                    "zoomy",
                    &["26.4"],
                    &["fabric", "neoforge"],
                    vec![dep("flk", "required"), dep("kff", "required")],
                ),
                version("flk1", "flk", &["26.4"], &["fabric"], vec![]),
                version("kff1", "kff", &["26.4"], &["neoforge"], vec![]),
            ],
            kinds: HashMap::new(),
        };
        let z = fake.versions[0].clone();
        let got = run(plan(
            &fake,
            &fabric(),
            &Manifest::default(),
            Kind::Mod,
            z,
            "Zoomy",
            None,
        ))
        .unwrap();
        let ids: Vec<&str> = got.items.iter().map(|i| i.project_id.as_str()).collect();
        assert_eq!(ids, ["zoomy", "flk"]);
        assert!(got.missing.is_empty());
        assert!(got.ok());
    }

    #[test]
    fn already_installed_and_updates_replace() {
        let fake = Fake {
            versions: vec![version("a2", "a", &["26.4"], &["fabric"], vec![])],
            kinds: HashMap::new(),
        };
        let mut manifest = Manifest::default();
        let entry = Entry {
            kind: Kind::Mod,
            project_id: "a".into(),
            version_id: "a1".into(),
            title: "A".into(),
            version_number: "1".into(),
            file: "a1.jar".into(),
            sha1: "00".into(),
            sha512: None,
            icon_url: None,
            dependency: false,
            source: None,
            revision: None,
        };
        manifest.upsert(entry.clone());
        let got = run(plan(
            &fake,
            &fabric(),
            &manifest,
            Kind::Mod,
            fake.versions[0].clone(),
            "A",
            None,
        ))
        .unwrap();
        assert_eq!(got.items[0].replaces.as_deref(), Some("a1.jar"));

        manifest.upsert(Entry {
            version_id: "a2".into(),
            ..entry
        });
        let got = run(plan(
            &fake,
            &fabric(),
            &manifest,
            Kind::Mod,
            fake.versions[0].clone(),
            "A",
            None,
        ))
        .unwrap();
        assert!(got.already_installed && got.items.is_empty());
    }

    #[test]
    fn shaders_bring_iris() {
        let fake = Fake {
            versions: vec![
                version("s1", "shader", &["26.4"], &["iris"], vec![]),
                version(
                    "iris1",
                    IRIS,
                    &["26.4"],
                    &["fabric"],
                    vec![dep("sodium", "required")],
                ),
                version("sodium1", "sodium", &["26.4"], &["fabric"], vec![]),
            ],
            kinds: HashMap::new(),
        };
        let s = fake.versions[0].clone();
        let got = run(plan(
            &fake,
            &fabric(),
            &Manifest::default(),
            Kind::Shader,
            s,
            "Pack",
            None,
        ))
        .unwrap();
        let ids: Vec<&str> = got.items.iter().map(|i| i.project_id.as_str()).collect();
        assert_eq!(ids, ["shader", IRIS, "sodium"]);
        assert_eq!(got.items[1].kind, Kind::Mod);
    }

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("swoop-content-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn manifest_round_trip_and_listing() {
        let dir = temp("list");
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        std::fs::create_dir_all(dir.join("resourcepacks")).unwrap();
        std::fs::write(dir.join("mods/sodium.jar"), b"x").unwrap();
        std::fs::write(dir.join("mods/manual.jar.disabled"), b"y").unwrap();
        std::fs::write(dir.join("mods/.DS_Store"), b"").unwrap();
        std::fs::write(dir.join("resourcepacks/Swoop.zip"), b"z").unwrap();
        let mut m = Manifest::default();
        m.upsert(Entry {
            kind: Kind::Mod,
            project_id: "AANobbMI".into(),
            version_id: "v".into(),
            title: "Sodium".into(),
            version_number: "0.6".into(),
            file: "sodium.jar".into(),
            sha1: "00".into(),
            sha512: None,
            icon_url: None,
            dependency: false,
            source: None,
            revision: None,
        });
        m.save(&dir).unwrap();
        assert_eq!(Manifest::load(&dir), m);

        let t = Target {
            game: "1.8.9".into(),
            loader: "legacy-fabric".into(),
        };
        let items = list(&dir, &t);
        let titles: Vec<(&str, bool, bool)> = items
            .iter()
            .map(|i| (i.title.as_str(), i.enabled, i.builtin))
            .collect();
        assert_eq!(
            titles,
            [
                ("Swoop", true, true),
                ("manual", false, false),
                ("Sodium", true, false),
                ("Swoop UI", true, true)
            ]
        );

        set_enabled(&dir, Kind::Mod, "manual.jar", true).unwrap();
        assert!(dir.join("mods/manual.jar").exists());
        set_enabled(&dir, Kind::Mod, "sodium.jar", false).unwrap();
        assert!(dir.join("mods/sodium.jar.disabled").exists());
        remove(&dir, Kind::Mod, "sodium.jar").unwrap();
        assert!(!dir.join("mods/sodium.jar.disabled").exists());
        assert!(Manifest::load(&dir).entries.is_empty());
        assert!(remove(&dir, Kind::ResourcePack, "Swoop.zip").is_err());
        assert!(remove(&dir, Kind::Mod, "../escape.jar").is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn listing_links_and_cached_details() {
        let dir = temp("details");
        let dirs = crate::Dirs {
            root: dir.join("home"),
        };
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        std::fs::create_dir_all(dir.join("shaderpacks")).unwrap();
        std::fs::write(dir.join("mods/sodium.jar"), b"x").unwrap();
        std::fs::write(dir.join("mods/jei.jar"), b"y").unwrap();
        std::fs::write(dir.join("shaderpacks/bsl.zip"), b"z").unwrap();
        let mut m = Manifest::default();
        for (kind, id, file) in [
            (Kind::Mod, "AANobbMI", "sodium.jar"),
            (Kind::Shader, "Q1vvjJYV", "bsl.zip"),
        ] {
            m.upsert(Entry {
                kind,
                project_id: id.into(),
                version_id: "v".into(),
                title: id.into(),
                version_number: "1".into(),
                file: file.into(),
                sha1: "00".into(),
                sha512: None,
                icon_url: None,
                dependency: false,
                source: None,
                revision: None,
            });
        }
        m.save(&dir).unwrap();
        std::fs::write(
            dir.join(".swoop-pack.json"),
            r#"{"sha1":"s","files":["mods/jei.jar"],"ids":{"mods/jei.jar":"curseforge:238222"}}"#,
        )
        .unwrap();
        let t = Target {
            game: "1.20.1".into(),
            loader: "fabric".into(),
        };
        let mut details = Details::default();
        details.projects.insert(
            "modrinth:AANobbMI".into(),
            Detail {
                author: Some("jellysquid3".into()),
                icon_url: Some("https://cdn.modrinth.com/s.png".into()),
                ..Default::default()
            },
        );
        details.projects.insert(
            "curseforge:238222".into(),
            Detail {
                title: Some("Just Enough Items".into()),
                author: Some("mezz".into()),
                url: Some("https://www.curseforge.com/minecraft/mc-mods/jei".into()),
                ..Default::default()
            },
        );
        details.save(&dirs).unwrap();
        let items = list_detailed(&dirs, &dir, &t);
        let get = |f: &str| items.iter().find(|i| i.file == f).unwrap();
        let sodium = get("sodium.jar");
        assert_eq!(sodium.author.as_deref(), Some("jellysquid3"));
        assert_eq!(sodium.provider.as_deref(), Some("modrinth"));
        assert_eq!(
            sodium.page_url.as_deref(),
            Some("https://modrinth.com/mod/AANobbMI")
        );
        assert!(sodium.added > 0);
        let jei = get("jei.jar");
        assert_eq!(jei.title, "Just Enough Items");
        assert_eq!(jei.provider.as_deref(), Some("curseforge"));
        assert_eq!(jei.curseforge_id, Some(238222));
        assert_eq!(
            jei.page_url.as_deref(),
            Some("https://www.curseforge.com/minecraft/mc-mods/jei")
        );
        assert!(jei.project_id.is_none(), "not a Modrinth project");
        assert_eq!(
            get("bsl.zip").page_url.as_deref(),
            Some("https://modrinth.com/shader/Q1vvjJYV")
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn lists_what_discover_installed_from_curseforge() {
        let dir = temp("cf-installed");
        let dirs = crate::Dirs {
            root: dir.join("home"),
        };
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        std::fs::write(dir.join("mods/jade.jar"), b"x").unwrap();
        let mut m = Manifest::default();
        m.upsert(Entry {
            kind: Kind::Mod,
            project_id: "324717".into(),
            version_id: "5000000".into(),
            title: "Jade".into(),
            version_number: "jade-15".into(),
            file: "jade.jar".into(),
            sha1: "00".into(),
            sha512: None,
            icon_url: None,
            dependency: false,
            source: None,
            revision: None,
        });
        m.save(&dir).unwrap();
        let mut details = Details::default();
        details.projects.insert(
            "curseforge:324717".into(),
            Detail {
                author: Some("Snownee".into()),
                ..Default::default()
            },
        );
        details.save(&dirs).unwrap();
        let t = Target {
            game: "1.21.1".into(),
            loader: "fabric".into(),
        };
        let items = list_detailed(&dirs, &dir, &t);
        let jade = items.iter().find(|i| i.file == "jade.jar").unwrap();
        assert_eq!(jade.provider.as_deref(), Some("curseforge"));
        assert_eq!(jade.curseforge_id, Some(324717));
        assert_eq!(jade.project_id.as_deref(), Some("324717"));
        assert_eq!(jade.author.as_deref(), Some("Snownee"));
        assert_eq!(
            jade.page_url.as_deref(),
            Some("https://www.curseforge.com/projects/324717")
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn reads_team_members() {
        // Recorded from api.modrinth.com (Sodium's team).
        let members: Vec<Member> =
            serde_json::from_str(include_str!("data/discover/modrinth-members.json")).unwrap();
        assert_eq!(member_names(members), ["IMS", "jellysquid3", "douira"]);
    }

    fn zip_with(names: &[&str]) -> Vec<u8> {
        let mut out = std::io::Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut out);
            for n in names {
                z.start_file(*n, zip::write::SimpleFileOptions::default())
                    .unwrap();
                std::io::Write::write_all(&mut z, b"{}").unwrap();
            }
            z.finish().unwrap();
        }
        out.into_inner()
    }

    #[test]
    fn sniffs_dropped_files() {
        assert_eq!(sniff("x.jar", b"").unwrap(), Kind::Mod);
        assert_eq!(
            sniff("p.zip", &zip_with(&["pack.mcmeta", "assets/a.png"])).unwrap(),
            Kind::ResourcePack
        );
        assert_eq!(
            sniff("p.zip", &zip_with(&["Inner/pack.mcmeta"])).unwrap(),
            Kind::ResourcePack
        );
        assert_eq!(
            sniff("s.zip", &zip_with(&["shaders/final.fsh"])).unwrap(),
            Kind::Shader
        );
        assert!(sniff("s.zip", &zip_with(&["readme.txt"])).is_err());
        assert!(sniff("s.exe", b"").is_err());

        let dir = temp("add");
        let vanilla = Target {
            game: "1.8.9".into(),
            loader: "vanilla".into(),
        };
        assert!(
            add_file(&dir, &vanilla, "x.jar", b"").is_err(),
            "no mods on vanilla"
        );
        let kind = add_file(&dir, &vanilla, "p.zip", &zip_with(&["pack.mcmeta"])).unwrap();
        assert_eq!(kind, Kind::ResourcePack);
        assert!(dir.join("resourcepacks/p.zip").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn verifies_hashes() {
        let bytes = b"hello";
        let sha1 = sha1_hex(bytes);
        let sha512 = hex::encode(Sha512::digest(bytes));
        assert_eq!(
            verify(bytes, &HashMap::from([("sha512".into(), sha512)])).unwrap(),
            sha1
        );
        assert!(verify(bytes, &HashMap::from([("sha512".into(), "00".into())])).is_err());
        assert!(verify(bytes, &HashMap::from([("sha1".into(), sha1.clone())])).is_ok());
        assert!(verify(bytes, &HashMap::new()).is_err());
    }

    #[test]
    fn safe_names() {
        assert!(safe_file_name("sodium-0.6.jar").is_ok());
        for bad in ["", "../x.jar", "a/b.jar", "a\\b.jar", ".hidden", "c:x"] {
            assert!(safe_file_name(bad).is_err(), "{bad}");
        }
    }

    /// An update goes in whole or not at all: the old file and the manifest stay as they were
    /// until everything has arrived.
    #[tokio::test]
    async fn a_plan_goes_in_whole_or_not_at_all() {
        use crate::net::tests::{Reply, serve, temp};
        let (base, _) = serve(|path, _| match path {
            "/gone" => Reply::new(404, ""),
            p => Reply::new(200, &p[1..]),
        })
        .await;
        let dir = temp("content-apply");
        let item = |id: &str, body: &str, replaces: Option<&str>| {
            let file = serde_json::json!({
                "url": format!("{base}/{id}"),
                "filename": format!("{id}.jar"),
                "primary": true,
                "size": body.len(),
                "hashes": { "sha512": hex::encode(Sha512::digest(body.as_bytes())) },
            });
            let version = serde_json::json!({
                "id": id, "project_id": replaces.unwrap_or(id), "name": id,
                "version_number": "1", "game_versions": [], "loaders": [],
                "version_type": "release", "date_published": "", "dependencies": [],
                "files": [file],
            });
            PlanItem {
                kind: Kind::Mod,
                project_id: replaces.unwrap_or(id).into(),
                title: id.into(),
                icon_url: None,
                version: serde_json::from_value(version).unwrap(),
                reason: Reason::Requested,
                replaces: replaces.map(|r| format!("{r}.jar")),
            }
        };
        let plan = |items: Vec<PlanItem>| Plan {
            items,
            ..Default::default()
        };
        let mods = || {
            let mut v: Vec<_> = std::fs::read_dir(dir.join("mods"))
                .unwrap()
                .map(|e| e.unwrap().file_name().into_string().unwrap())
                .collect();
            v.sort();
            v
        };
        let net = Net::new().unwrap();
        let report: Reporter = std::sync::Arc::new(|_| {});
        let first = plan(vec![item("old", "old", None)]);
        apply(&net, &dir, &first, &report).await.unwrap();
        let before = Manifest::load(&dir);

        for bad in [item("gone", "gone", None), item("other", "not this", None)] {
            let p = plan(vec![item("new", "new", Some("old")), bad]);
            assert!(apply(&net, &dir, &p, &report).await.is_err());
            assert_eq!(mods(), ["old.jar"]);
            assert_eq!(Manifest::load(&dir), before);
        }

        let p = plan(vec![
            item("new", "new", Some("old")),
            item("extra", "extra", None),
        ]);
        let m = apply(&net, &dir, &p, &report).await.unwrap();
        assert_eq!(mods(), ["extra.jar", "new.jar"]);
        assert_eq!(m, Manifest::load(&dir));
        assert_eq!(m.by_project("old").unwrap().file, "new.jar");
        assert_eq!(m.by_project("old").unwrap().sha1, sha1_hex(b"new"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
