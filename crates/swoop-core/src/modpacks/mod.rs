//! Modpacks from every site Swoop knows, behind one shape: search, a pack's versions, then
//! install one into a managed instance and check it for updates.
//!
//! Each provider module reads its own format and turns a pack version into an
//! [`mrpack::Pack`]: files with URLs and hashes, zips of extra files, and the loader. The
//! `.mrpack` machinery then installs and updates it, so every provider keeps the player's own
//! changes the same way (docs/instances.md, "Changing a managed instance").
//!
//! - **Modrinth**: `.mrpack` files (mrpack.rs).
//! - **CurseForge** (curseforge.rs): through Swoop's proxy, which holds the API key; mods
//!   whose authors don't allow other apps to download them are listed for the player to
//!   download by hand.
//! - **FTB** (ftb.rs): Feed The Beast's public API.
//! - **ATLauncher** (atlauncher.rs): ATLauncher's public pack data.
//! - **Technic** (technic.rs): the Technic Platform API and Solder.

pub mod atlauncher;
pub mod curseforge;
pub mod ftb;
pub mod technic;

use crate::instance::{self, Instance};
use crate::mrpack::{self, Pack};
use crate::profile::ModpackLink;
use crate::{Dirs, Event, Loader, Net, Reporter};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Provider {
    Modrinth,
    Curseforge,
    Ftb,
    Atlauncher,
    Technic,
}

impl Provider {
    pub const ALL: [Provider; 5] = [
        Provider::Modrinth,
        Provider::Curseforge,
        Provider::Ftb,
        Provider::Atlauncher,
        Provider::Technic,
    ];

    pub fn parse(s: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|p| p.slug() == s)
    }

    pub fn slug(self) -> &'static str {
        match self {
            Provider::Modrinth => "modrinth",
            Provider::Curseforge => "curseforge",
            Provider::Ftb => "ftb",
            Provider::Atlauncher => "atlauncher",
            Provider::Technic => "technic",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Provider::Modrinth => "Modrinth",
            Provider::Curseforge => "CurseForge",
            Provider::Ftb => "FTB",
            Provider::Atlauncher => "ATLauncher",
            Provider::Technic => "Technic",
        }
    }

    /// The provider an instance's link names (Modrinth when it names none).
    pub fn of(link: &ModpackLink) -> Option<Self> {
        match link.provider.as_deref() {
            None => Some(Provider::Modrinth),
            Some(p) => Self::parse(p),
        }
    }
}

/// A modpack in search results.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Hit {
    pub provider: Provider,
    /// The id [`versions`] and [`resolve`] take.
    pub id: String,
    pub title: String,
    pub description: String,
    pub icon_url: Option<String>,
    /// Installs or downloads, as the site counts them; 0 when it doesn't say.
    pub downloads: u64,
    /// Minecraft versions of its versions, newest first.
    pub game_versions: Vec<String>,
    pub author: Option<String>,
    /// The pack's page on its site.
    pub url: Option<String>,
}

/// One version of a modpack.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Version {
    pub id: String,
    pub name: String,
    pub game: Option<String>,
    /// Swoop's loader slug ("forge", "fabric"…) when the site says before installing.
    pub loader: Option<String>,
    /// A release (or, on Technic, the recommended build); betas and alphas aren't.
    pub stable: bool,
    /// Unix seconds, when known.
    pub released: Option<u64>,
}

/// A file a pack needs that Swoop may not download for the player (CurseForge lets mod
/// authors forbid it): the player downloads it from `url` and points Swoop at it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ManualFile {
    /// Where it goes in the instance.
    pub path: String,
    /// What it is ("Just Enough Items").
    pub name: String,
    /// The file to look for, when the site said.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file_name: Option<String>,
    /// The page to download it from.
    pub url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha1: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub md5: Option<String>,
    /// Identity across pack versions ("curseforge:238222").
    pub id: String,
}

/// A pack version, read and ready to install.
pub struct Resolved {
    pub pack: Pack,
    pub manual: Vec<ManualFile>,
    /// What updates follow; none for a pack that came as a file with no site behind it.
    pub link: Option<ModpackLink>,
    /// Things the player should know ("2 optional mods are off…").
    pub notes: Vec<String>,
    /// The memory the pack asks for, in MB.
    pub memory_mb: Option<u32>,
}

/// Search a provider's modpacks; most popular first when `query` is empty.
pub async fn search(net: &Net, dirs: &Dirs, provider: Provider, query: &str) -> Result<Vec<Hit>> {
    let query = query.trim();
    match provider {
        Provider::Modrinth => bail!("Modrinth modpacks are searched by the creator directly"),
        Provider::Curseforge => curseforge::search(net, &curseforge::access(dirs), query).await,
        Provider::Ftb => ftb::search(net, query).await,
        Provider::Atlauncher => atlauncher::search(net, dirs, query).await,
        Provider::Technic => technic::search(net, query).await,
    }
}

/// A modpack's versions, newest first.
pub async fn versions(
    net: &Net,
    dirs: &Dirs,
    provider: Provider,
    id: &str,
) -> Result<Vec<Version>> {
    check_id(id)?;
    match provider {
        Provider::Modrinth => modrinth_versions(net, id).await,
        Provider::Curseforge => curseforge::versions(net, &curseforge::access(dirs), id).await,
        Provider::Ftb => ftb::versions(net, id).await,
        Provider::Atlauncher => atlauncher::versions(net, dirs, id).await,
        Provider::Technic => technic::versions(net, id).await,
    }
}

/// Read one version of a pack (downloading what has to be unpacked first, for Technic and
/// ATLauncher's extract-type files) into the common shape.
pub async fn resolve(
    net: &Net,
    dirs: &Dirs,
    provider: Provider,
    id: &str,
    version: &str,
    report: &Reporter,
) -> Result<Resolved> {
    check_id(id)?;
    check_id(version)?;
    report(Event::Stage(format!(
        "Reading the {} modpack",
        provider.label()
    )));
    match provider {
        Provider::Modrinth => {
            let pack_ref = mrpack::modrinth_ref(net, version).await?;
            let pack = mrpack::fetch(net, dirs, &pack_ref).await?;
            let link = ModpackLink {
                provider: None,
                project_id: id.to_string(),
                version_id: version.to_string(),
                title: pack.name.clone(),
                version_number: pack.version_id.clone(),
            };
            Ok(Resolved {
                pack,
                manual: Vec::new(),
                link: Some(link),
                notes: Vec::new(),
                memory_mb: None,
            })
        }
        Provider::Curseforge => curseforge::resolve(net, dirs, id, version, report).await,
        Provider::Ftb => ftb::resolve(net, dirs, id, version).await,
        Provider::Atlauncher => atlauncher::resolve(net, dirs, id, version, report).await,
        Provider::Technic => technic::resolve(net, dirs, id, version, report).await,
    }
}

/// Install a resolved pack into an existing instance: its game version and loader follow the
/// pack, the files go in (the player's own changes kept), the link is saved for updates and
/// what needs downloading by hand is remembered. Returns the saved instance.
///
/// The instance is saved last: an update that fails leaves it on the version it was, so the
/// update is still offered.
pub async fn install_into(
    net: &Net,
    dirs: &Dirs,
    inst: &Instance,
    resolved: &Resolved,
    report: &Reporter,
) -> Result<Instance> {
    for m in &resolved.manual {
        mrpack::pack_path(&m.path)?;
    }
    let mut next = inst.clone();
    follow_pack(&mut next, resolved);
    crate::install_version(
        net,
        dirs,
        &next.game_version,
        next.loader(),
        next.loader_version.as_deref(),
        report,
    )
    .await?;
    let dir = inst.dir(dirs);
    mrpack::install(net, &resolved.pack, &dir, report).await?;
    // What the player still has to fetch: the files not already in place.
    let present = mrpack::present_ids(&dir);
    let missing: Vec<ManualFile> = resolved
        .manual
        .iter()
        .filter(|m| {
            !present.contains(&m.id)
                && !dir.join(&m.path).exists()
                && !dir.join(format!("{}.disabled", m.path)).exists()
        })
        .cloned()
        .collect();
    mrpack::set_manual_files(&dir, missing)?;
    // Read again: the player may have changed its settings during a long download.
    let mut inst = instance::get(dirs, &inst.name)?;
    follow_pack(&mut inst, resolved);
    instance::save(dirs, &inst)?;
    Ok(inst)
}

/// What an instance takes from its pack: the game version, loader, link and memory.
fn follow_pack(inst: &mut Instance, resolved: &Resolved) {
    let pack = &resolved.pack;
    if let Some(game) = &pack.game {
        inst.game_version = game.clone();
    }
    match &pack.loader {
        Some((loader, version)) => {
            inst.loader = loader.slug().into();
            inst.loader_version = Some(version.clone());
        }
        None => {
            inst.loader = Loader::Vanilla.slug().into();
            inst.loader_version = None;
        }
    }
    if let Some(link) = &resolved.link {
        inst.pack = Some(
            format!("{} {}", link.title, link.version_number)
                .trim()
                .to_string(),
        );
        inst.profile.modpack = Some(link.clone());
    } else {
        inst.pack = Some(
            format!("{} {}", pack.name, pack.version_id)
                .trim()
                .to_string(),
        );
    }
    if inst.source.is_none() || inst.source.as_deref() == Some("custom") {
        inst.source = Some("modrinth".into());
    }
    // A pack that asks for more memory than the instance has gets it, within what this
    // computer can spare.
    if let Some(want) = resolved.memory_mb
        && want > inst.memory_mb
    {
        let max = crate::jvm::advise(
            crate::jvm::system_memory_mb(),
            crate::jvm::Workload::for_game(&inst.game_version, Some(200)),
        )
        .max_safe;
        inst.memory_mb = want.min(max.max(inst.memory_mb));
    }
}

/// Install a resolved pack as a new instance named `name` (the pack's name when `None`;
/// made free if taken), with memory for its size. A failed install leaves no half-made
/// instance behind.
pub async fn install_new(
    net: &Net,
    dirs: &Dirs,
    resolved: &Resolved,
    name: Option<&str>,
    report: &Reporter,
) -> Result<Instance> {
    let pack = &resolved.pack;
    let game = pack
        .game
        .clone()
        .context("the pack doesn't say its Minecraft version")?;
    let loader = pack.loader.as_ref().map_or(Loader::Vanilla, |(l, _)| *l);
    let name = crate::exchange::free_name(dirs, name.unwrap_or(&pack.name));
    let mut inst = Instance::new(&name, &game, loader);
    let workload = crate::jvm::Workload::for_game(&game, Some(pack.files.len().max(11)));
    inst.memory_mb = crate::jvm::advise(crate::jvm::system_memory_mb(), workload).recommended;
    inst.source = Some("modrinth".into());
    instance::create(dirs, &inst)?;
    let result = install_into(net, dirs, &inst, resolved, report).await;
    if result.is_err() {
        let _ = std::fs::remove_dir_all(inst.dir(dirs));
    }
    result
}

/// Whether a managed instance's pack has a newer version.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Status {
    pub managed: bool,
    pub provider: Option<Provider>,
    pub title: Option<String>,
    pub current: Option<String>,
    /// The version an update installs.
    pub latest: Option<Version>,
    pub update_available: bool,
    /// Files still waiting to be downloaded by hand.
    pub manual: Vec<ManualFile>,
}

/// The version an update moves to (`versions` newest first): the newest stable one, or the
/// newest when the pack has no stable versions or the player already runs something newer
/// than the newest stable one (a beta, a Technic build past the recommended one).
pub fn update_target(versions: &[Version], current: &str) -> Option<Version> {
    let stable = versions.iter().position(|v| v.stable);
    let here = versions.iter().position(|v| v.id == current);
    let pick = match (stable, here) {
        (Some(s), Some(h)) if h < s => 0,
        (Some(s), _) => s,
        (None, _) => 0,
    };
    versions.get(pick).cloned()
}

pub async fn status(net: &Net, dirs: &Dirs, inst: &Instance) -> Result<Status> {
    let manual = mrpack::manual_files(&inst.dir(dirs));
    let Some(link) = &inst.profile.modpack else {
        return Ok(Status {
            managed: false,
            provider: None,
            title: None,
            current: None,
            latest: None,
            update_available: false,
            manual,
        });
    };
    let provider = Provider::of(link).context("unknown modpack site")?;
    let list = versions(net, dirs, provider, &link.project_id).await?;
    let latest = update_target(&list, &link.version_id);
    Ok(Status {
        managed: true,
        provider: Some(provider),
        title: Some(link.title.clone()),
        current: Some(link.version_number.clone()),
        update_available: latest.as_ref().is_some_and(|v| v.id != link.version_id),
        latest,
        manual,
    })
}

/// Update a managed instance to `version` (the update target when absent). Returns notes.
pub async fn update(
    net: &Net,
    dirs: &Dirs,
    name: &str,
    version: Option<&str>,
    report: &Reporter,
) -> Result<Vec<String>> {
    let inst = instance::get(dirs, name)?;
    let link = inst
        .profile
        .modpack
        .clone()
        .context("this instance isn't linked to a modpack")?;
    let provider = Provider::of(&link).context("unknown modpack site")?;
    let target = match version {
        Some(v) => v.to_string(),
        None => {
            let list = versions(net, dirs, provider, &link.project_id).await?;
            update_target(&list, &link.version_id)
                .context("the pack has no versions")?
                .id
        }
    };
    let resolved = resolve(net, dirs, provider, &link.project_id, &target, report).await?;
    install_into(net, dirs, &inst, &resolved, report).await?;
    Ok(resolved.notes)
}

/// The player downloaded files the pack needs: `paths` are files, or a folder to look in.
/// Each is matched to a waiting file by name or hash and copied into place. Returns how many
/// were added and how many are still missing.
pub fn add_manual(dirs: &Dirs, inst: &Instance, paths: &[PathBuf]) -> Result<(usize, usize)> {
    let dir = inst.dir(dirs);
    let waiting = mrpack::manual_files(&dir);
    let mut candidates = Vec::new();
    let mut picked_files = false;
    for p in paths {
        if p.is_dir() {
            for e in std::fs::read_dir(p)?.flatten() {
                if e.path().is_file() {
                    candidates.push(e.path());
                }
            }
        } else if p.is_file() {
            picked_files = true;
            candidates.push(p.clone());
        }
    }
    let plan = match_manual(&waiting, &candidates, picked_files, |p| {
        std::fs::read(p).ok()
    });
    let targets = plan
        .iter()
        .map(|p| mrpack::pack_path(&p.path))
        .collect::<Result<Vec<_>>>()?;
    for (p, rel) in plan.iter().zip(targets) {
        let dest = dir.join(rel);
        if let Some(parent) = dest.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::copy(&p.src, &dest).with_context(|| format!("copying {}", p.src.display()))?;
        mrpack::adopt_file(&dir, &p.path, &p.id, &p.file.id)?;
    }
    Ok((plan.len(), waiting.len() - plan.len()))
}

/// A picked file matched to a waiting one.
#[derive(Debug, PartialEq)]
struct Matched {
    file: ManualFile,
    src: PathBuf,
    /// Where it goes.
    path: String,
    /// Its identity from now on: the waiting file's, or (a guess) its own path.
    id: String,
}

/// The player's Downloads folder, where a browser puts the files they fetch by hand.
pub fn downloads_folder() -> Option<PathBuf> {
    dirs::download_dir()
}

/// Which picked file is which waiting file: the same name (any case), else the same hash.
/// Files the site gave no name or hash for (no CurseForge key) take the remaining picked
/// `.jar`s, but only ones the player picked one by one, never a whole folder's; which is which
/// can't be known, so each keeps its own name and is known by its path.
fn match_manual(
    waiting: &[ManualFile],
    candidates: &[PathBuf],
    picked_files: bool,
    read: impl Fn(&Path) -> Option<Vec<u8>>,
) -> Vec<Matched> {
    let mut used = std::collections::HashSet::new();
    let mut out = Vec::new();
    let name_of = |p: &Path| {
        p.file_name()
            .map(|n| n.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_default()
    };
    for m in waiting {
        let by_name = m.file_name.as_ref().and_then(|want| {
            let want = want.to_ascii_lowercase();
            candidates
                .iter()
                .find(|c| !used.contains(*c) && name_of(c) == want)
        });
        let by_hash = || {
            if m.sha1.is_none() && m.md5.is_none() {
                return None;
            }
            candidates.iter().find(|c| {
                !used.contains(*c)
                    && read(c).is_some_and(|b| {
                        m.sha1
                            .as_ref()
                            .is_some_and(|s| crate::net::sha1_hex(&b) == *s)
                            || m.md5.as_ref().is_some_and(|s| mrpack::md5_hex(&b) == *s)
                    })
            })
        };
        if let Some(c) = by_name.or_else(by_hash) {
            used.insert(c.clone());
            out.push(Matched {
                file: m.clone(),
                src: c.clone(),
                path: m.path.clone(),
                id: m.id.clone(),
            });
        }
    }
    if picked_files {
        let unnamed = waiting
            .iter()
            .filter(|m| m.file_name.is_none() && m.sha1.is_none() && m.md5.is_none());
        let mut jars = candidates
            .iter()
            .filter(|c| !used.contains(*c) && name_of(c).ends_with(".jar"));
        for m in unnamed {
            let Some(c) = jars.next() else { break };
            let folder = m.path.rsplit_once('/').map_or("mods", |(f, _)| f);
            let path = format!(
                "{folder}/{}",
                c.file_name().unwrap_or_default().to_string_lossy()
            );
            out.push(Matched {
                file: m.clone(),
                src: c.clone(),
                id: path.clone(),
                path,
            });
        }
    }
    out
}

// ---------- shared helpers ----------

/// A field sites send as `null` as often as they leave it out: its default either way.
pub(crate) fn nullable<'de, D, T>(d: D) -> std::result::Result<T, D::Error>
where
    D: serde::Deserializer<'de>,
    T: Default + Deserialize<'de>,
{
    Ok(Option::<T>::deserialize(d)?.unwrap_or_default())
}

/// Pack and version ids go into URLs: letters, digits and a few separators only.
pub fn check_id(id: &str) -> Result<()> {
    if id.is_empty()
        || id.len() > 128
        || !id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "-_.+ ".contains(c))
    {
        bail!("\"{id}\" isn't a modpack id");
    }
    Ok(())
}

/// Minimal percent-encoding for URL path segments and query values.
pub fn encode(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

/// Where a provider's downloads are unpacked before installing.
fn staging(dirs: &Dirs, provider: Provider, key: &str) -> PathBuf {
    dirs.root
        .join("cache")
        .join("modpacks")
        .join(provider.slug())
        .join(crate::net::sha1_hex(key.as_bytes()))
}

/// Download a file once into the cache, checked by MD5 or SHA-1 when given.
async fn cached_download(
    net: &Net,
    dirs: &Dirs,
    url: &str,
    md5: Option<&str>,
    sha1: Option<&str>,
) -> Result<Vec<u8>> {
    if !mrpack::url_allowed(url) {
        bail!("{url} isn't an https address");
    }
    let key = sha1
        .or(md5)
        .filter(|h| !h.is_empty() && h.bytes().all(|b| b.is_ascii_hexdigit()))
        .map(str::to_string)
        .unwrap_or_else(|| crate::net::sha1_hex(url.as_bytes()));
    let path = dirs
        .root
        .join("cache")
        .join("modpacks")
        .join("files")
        .join(&key);
    let ok = |b: &[u8]| {
        md5.is_none_or(|m| mrpack::md5_hex(b) == m.to_ascii_lowercase())
            && sha1.is_none_or(|s| crate::net::sha1_hex(b) == s.to_ascii_lowercase())
    };
    if let Ok(b) = std::fs::read(&path)
        && (md5.is_some() || sha1.is_some())
        && ok(&b)
    {
        return Ok(b);
    }
    let b = net.bytes(url).await?;
    if !ok(&b) {
        bail!("{url} didn't match its checksum");
    }
    crate::net::write_atomic(&path, &b)?;
    Ok(b)
}

const MAX_UNPACKED: u64 = 4 * 1024 * 1024 * 1024;

/// Unpack a zip under `to`, refusing paths that leave it and capping the size actually read.
/// Returns the files written, relative and with `/` separators.
fn unpack(bytes: &[u8], to: &Path) -> Result<Vec<String>> {
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).context("not a zip")?;
    let mut total = 0u64;
    let mut out = Vec::new();
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i)?;
        let name = entry.name()?.replace('\\', "/");
        if entry.is_dir() || name.ends_with('/') {
            continue;
        }
        let rel = mrpack::safe_path(&name)?;
        total += mrpack::write_capped(&mut entry, &to.join(rel), MAX_UNPACKED - total)
            .context("unpacking the archive")?;
        out.push(name);
    }
    Ok(out)
}

/// What a pack keeps of the files the player supplies by hand: their paths and identities.
fn keep_of(manual: &[ManualFile]) -> Vec<String> {
    manual
        .iter()
        .flat_map(|m| [m.path.clone(), m.id.clone()])
        .collect()
}

/// Files unpacked from a provider's archive, as pack files (copied in, not downloaded).
fn staged_files(root: &Path, rels: &[String], prefix: &str) -> Result<Vec<mrpack::PackFile>> {
    rels.iter()
        .map(|rel| {
            let src = root.join(rel);
            Ok(mrpack::PackFile {
                path: format!("{prefix}{rel}"),
                sha1: Some(mrpack::hash_file::<sha1::Sha1>(&src)?),
                size: Some(src.metadata()?.len()),
                staged: Some(src),
                ..Default::default()
            })
        })
        .collect()
}

/// The loader in a launcher version JSON's libraries (Technic's `bin/version.json`, the
/// Forge jar's own `version.json`): Forge, NeoForge, Fabric or Quilt and its version.
pub fn loader_from_version_json(json: &serde_json::Value, game: &str) -> Option<(Loader, String)> {
    let libs = json.get("libraries")?.as_array()?;
    let names = libs.iter().filter_map(|l| l.get("name")?.as_str());
    for name in names {
        let mut parts = name.split(':');
        let (group, artifact, version) = (parts.next()?, parts.next()?, parts.next()?);
        match (group, artifact) {
            ("net.neoforged", "neoforge") => return Some((Loader::NeoForge, version.into())),
            ("net.neoforged", "forge") => return Some((Loader::NeoForge, version.into())),
            ("net.minecraftforge", "forge" | "minecraftforge") => {
                let build = crate::forge::forge_build_number(game, version)?;
                return Some((Loader::Forge, build));
            }
            ("net.fabricmc", "fabric-loader") => {
                let legacy = is_legacy(game);
                return Some((
                    if legacy {
                        Loader::LegacyFabric
                    } else {
                        Loader::Fabric
                    },
                    version.into(),
                ));
            }
            ("org.quiltmc", "quilt-loader") => return Some((Loader::Quilt, version.into())),
            _ => {}
        }
    }
    None
}

/// Fabric before 1.14 means Legacy Fabric.
fn is_legacy(game: &str) -> bool {
    let mut p = game.split('.').map(|x| x.parse::<u32>().unwrap_or(0));
    p.next() == Some(1) && p.next().is_some_and(|minor| minor <= 13)
}

/// A loader named by a site ("forge", "neoforge", "fabric", "quilt") and its version, in
/// Swoop's form: Forge versions become Forge's Maven version.
async fn loader_for(
    net: &Net,
    game: &str,
    name: &str,
    version: &str,
) -> Result<Option<(Loader, String)>> {
    Ok(match name.to_ascii_lowercase().as_str() {
        "forge" => Some((
            Loader::Forge,
            crate::forge::resolve_forge(net, game, Some(version)).await?,
        )),
        "neoforge" => Some((Loader::NeoForge, version.to_string())),
        "fabric" if is_legacy(game) => Some((Loader::LegacyFabric, version.to_string())),
        "fabric" => Some((Loader::Fabric, version.to_string())),
        "legacyfabric" | "legacy-fabric" => Some((Loader::LegacyFabric, version.to_string())),
        "quilt" => Some((Loader::Quilt, version.to_string())),
        _ => None,
    })
}

#[derive(Deserialize)]
struct ModrinthVersion {
    id: String,
    name: String,
    version_number: String,
    #[serde(default)]
    game_versions: Vec<String>,
    #[serde(default)]
    loaders: Vec<String>,
    #[serde(default)]
    version_type: String,
    #[serde(default)]
    files: Vec<ModrinthFile>,
}

#[derive(Deserialize)]
struct ModrinthFile {
    filename: String,
}

async fn modrinth_versions(net: &Net, project: &str) -> Result<Vec<Version>> {
    let url = format!("https://api.modrinth.com/v2/project/{project}/version");
    let list: Vec<ModrinthVersion> = net.json(&url).await?;
    Ok(list
        .into_iter()
        .filter(|v| v.files.iter().any(|f| f.filename.ends_with(".mrpack")))
        .map(|v| Version {
            stable: v.version_type == "release",
            game: v.game_versions.first().cloned(),
            loader: v
                .loaders
                .iter()
                .find(|l| ["neoforge", "forge", "quilt", "fabric"].contains(&l.as_str()))
                .cloned(),
            id: v.id,
            name: if v.name.is_empty() {
                v.version_number
            } else {
                v.name
            },
            released: None,
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn manual(name: Option<&str>, sha1: Option<&str>) -> ManualFile {
        ManualFile {
            path: format!("mods/{}", name.unwrap_or("x.jar")),
            name: "Mod".into(),
            file_name: name.map(String::from),
            url: "https://www.curseforge.com/projects/1".into(),
            sha1: sha1.map(String::from),
            md5: None,
            id: "curseforge:1".into(),
        }
    }

    #[test]
    fn matches_downloaded_files() {
        let waiting = vec![
            manual(Some("JEI-1.2.jar"), None),
            manual(None, Some(&crate::net::sha1_hex(b"b"))),
            manual(Some("missing.jar"), None),
        ];
        let picked = vec![
            PathBuf::from("/d/jei-1.2.JAR"),
            PathBuf::from("/d/whatever.jar"),
        ];
        let read = |p: &Path| {
            Some(if p.ends_with("whatever.jar") {
                b"b".to_vec()
            } else {
                b"a".to_vec()
            })
        };
        let plan = match_manual(&waiting, &picked, false, read);
        assert_eq!(plan.len(), 2);
        assert_eq!(plan[0].path, "mods/JEI-1.2.jar");
        assert_eq!(plan[0].id, "curseforge:1");
        assert_eq!(plan[1].src, PathBuf::from("/d/whatever.jar"));
    }

    #[test]
    fn unnamed_files_take_picked_jars_only() {
        let waiting = vec![manual(None, None), manual(None, None)];
        let picked = vec![PathBuf::from("/d/a.jar"), PathBuf::from("/d/notes.txt")];
        // From a folder: nothing is guessed.
        assert!(match_manual(&waiting, &picked, false, |_| None).is_empty());
        // Picked one by one: the jar goes in under its own name.
        let plan = match_manual(&waiting, &picked, true, |_| None);
        assert_eq!(plan.len(), 1);
        assert_eq!(plan[0].path, "mods/a.jar");
        assert_eq!(
            plan[0].id, "mods/a.jar",
            "a guess isn't given the project's identity"
        );
    }

    #[test]
    fn hand_picked_files_stay_in_the_instance() {
        let root = std::env::temp_dir().join(format!("swoop-manual-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs {
            root: root.join("swoop"),
        };
        let inst = Instance::new("A", "1.20.1", Loader::Forge);
        instance::create(&dirs, &inst).unwrap();
        let picked = root.join("a.jar");
        std::fs::write(&picked, b"a").unwrap();
        for bad in ["../B/a.jar", "instance.json", "components/libraries/a.jar"] {
            let mut m = manual(Some("a.jar"), None);
            m.path = bad.into();
            let before = std::fs::read(inst.dir(&dirs).join("instance.json")).unwrap();
            mrpack::set_manual_files(&inst.dir(&dirs), vec![m]).unwrap();
            assert!(add_manual(&dirs, &inst, std::slice::from_ref(&picked)).is_err());
            assert!(!dirs.instance("B").exists(), "nothing is copied first");
            assert_eq!(
                std::fs::read(inst.dir(&dirs).join("instance.json")).unwrap(),
                before
            );
        }
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn update_targets() {
        let v = |id: &str, stable: bool| Version {
            id: id.into(),
            name: id.into(),
            game: None,
            loader: None,
            stable,
            released: None,
        };
        let list = vec![v("3-beta", false), v("2", true), v("1", true)];
        assert_eq!(update_target(&list, "1").unwrap().id, "2");
        assert_eq!(update_target(&list, "3-beta").unwrap().id, "3-beta");
        assert_eq!(update_target(&[v("b", false)], "a").unwrap().id, "b");
    }

    #[test]
    fn ids_and_providers() {
        assert!(check_id("tekkit-2").is_ok());
        assert!(check_id("1.2.6").is_ok());
        assert!(check_id("../x").is_err());
        assert!(check_id("a/b").is_err());
        assert!(check_id("").is_err());
        assert_eq!(Provider::parse("ftb"), Some(Provider::Ftb));
        assert_eq!(Provider::parse("nope"), None);
        let link = ModpackLink {
            provider: None,
            project_id: "p".into(),
            version_id: "v".into(),
            title: "t".into(),
            version_number: "1".into(),
        };
        assert_eq!(Provider::of(&link), Some(Provider::Modrinth));
    }

    #[test]
    fn loaders_from_version_json() {
        let j = serde_json::json!({"libraries": [
            {"name": "net.minecraft:launchwrapper:1.12"},
            {"name": "net.minecraftforge:forge:1.12.2-14.23.5.2860"}
        ]});
        assert_eq!(
            loader_from_version_json(&j, "1.12.2"),
            Some((Loader::Forge, "14.23.5.2860".into()))
        );
        let j = serde_json::json!({"libraries": [{"name": "net.fabricmc:fabric-loader:0.15.11"}]});
        assert_eq!(
            loader_from_version_json(&j, "1.20.1"),
            Some((Loader::Fabric, "0.15.11".into()))
        );
        assert_eq!(
            loader_from_version_json(&serde_json::json!({}), "1.20.1"),
            None
        );
    }

    #[test]
    fn unpacks_safely() {
        use std::io::Write;
        let dir = std::env::temp_dir().join(format!("swoop-unpack-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let zip = |names: &[&str]| {
            let mut buf = std::io::Cursor::new(Vec::new());
            {
                let mut z = zip::ZipWriter::new(&mut buf);
                for n in names {
                    z.start_file(*n, zip::write::SimpleFileOptions::default())
                        .unwrap();
                    z.write_all(b"x").unwrap();
                }
                z.finish().unwrap();
            }
            buf.into_inner()
        };
        let files = unpack(&zip(&["mods/a.jar", "config/b.cfg"]), &dir).unwrap();
        assert_eq!(files, ["mods/a.jar", "config/b.cfg"]);
        for bad in [
            "../evil.jar",
            "..\\evil.jar",
            "/evil.jar",
            "mods/a.jar::$DATA",
        ] {
            assert!(unpack(&zip(&[bad]), &dir).is_err(), "{bad}");
        }
        let staged = staged_files(&dir, &files, "").unwrap();
        assert_eq!(
            staged[0].sha1.as_deref(),
            Some(crate::net::sha1_hex(b"x").as_str())
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
