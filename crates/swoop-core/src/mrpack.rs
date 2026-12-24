//! Modrinth modpacks (`.mrpack`): how a server ships its client-side mods,
//! configs and resource packs to Swoop.
//! Format: <https://support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack>

use crate::net::{Download, sha1_hex, write_atomic};
use crate::ping::PackRef;
use crate::{Dirs, Event, Net, Reporter};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};

/// Remembers what the installed pack put in an instance, so updates can clean up.
const STATE_FILE: &str = ".swoop-pack.json";
/// Where a pack's files are made ready, in the instance folder, before any of them goes in.
pub(crate) const STAGE: &str = ".swoop-update";
/// The largest `modrinth.index.json` Swoop reads (big packs' are a few hundred KB).
const MAX_INDEX: u64 = 16 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct Pack {
    pub sha1: String,
    pub name: String,
    pub version_id: String,
    /// `dependencies.minecraft`
    pub game: Option<String>,
    /// True when the pack asks for Fabric (`fabric-loader`).
    pub wants_fabric: bool,
    /// The loader the pack asks for and its version: `fabric-loader`, `quilt-loader`,
    /// `forge` or `neoforge` in its dependencies.
    pub loader: Option<(crate::Loader, String)>,
    pub files: Vec<PackFile>,
    /// Zips whose entries under a prefix are copied into the instance (an `.mrpack`'s
    /// `overrides/` and `client-overrides/`, a CurseForge zip's overrides, ATLauncher's configs).
    overrides: Vec<Overrides>,
    /// Files the pack expects the player to supply (ones a site won't let launchers
    /// download), by path or identity: kept across updates, never removed as "dropped".
    pub keep: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct Overrides {
    pub bytes: std::sync::Arc<Vec<u8>>,
    /// Entries under these prefixes, in order (a later one wins), with the prefix removed.
    /// `""` takes the whole zip.
    pub prefixes: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct PackFile {
    /// Relative to the instance folder, already checked to stay inside it.
    pub path: String,
    /// Where to download it; empty when `staged`.
    pub url: String,
    /// Lowercase hex. At least one of `sha1` and `md5` is set (`sha1` for staged files).
    pub sha1: Option<String>,
    pub md5: Option<String>,
    pub size: Option<u64>,
    /// The item's identity across pack versions ("curseforge:238222", "technic:jei"); worked
    /// out from the URL when absent (see [`identity`]).
    pub id: Option<String>,
    /// Already on this computer (unpacked from a provider's archive): copied, not downloaded.
    pub staged: Option<PathBuf>,
    /// An optional mod the pack leaves off by default: installed turned off (`.disabled`), so
    /// the player can turn it on in the Content tab.
    pub disabled: bool,
}

impl PackFile {
    /// Identity across pack versions.
    pub fn identity(&self) -> String {
        self.id
            .clone()
            .unwrap_or_else(|| identity(&self.path, &self.url))
    }

    /// Whether the file at `path` is this one (by SHA-1, else MD5).
    fn is_at(&self, path: &Path) -> bool {
        let same = |got: std::io::Result<String>, want: &str| got.is_ok_and(|g| g == want);
        match (&self.sha1, &self.md5) {
            (Some(s), _) => same(hash_file::<sha1::Sha1>(path), s),
            (None, Some(m)) => same(hash_file::<md5::Md5>(path), m),
            (None, None) => path.is_file(),
        }
    }

    /// Its name while it waits in the staging folder: the same file for the same place gets
    /// the same name, so an update that's tried again doesn't download it again.
    fn stage_name(&self) -> String {
        let hash = self.sha1.as_ref().or(self.md5.as_ref());
        sha1_hex(format!("{hash:?} {}", self.path).as_bytes())
    }
}

/// A file's hash in lowercase hex, read a piece at a time.
pub(crate) fn hash_file<D: sha1::Digest>(path: &Path) -> std::io::Result<String> {
    let mut file = std::fs::File::open(path)?;
    let mut hasher = D::new();
    let mut buf = vec![0; 64 * 1024];
    loop {
        match file.read(&mut buf)? {
            0 => return Ok(hex::encode(hasher.finalize())),
            n => hasher.update(&buf[..n]),
        }
    }
}

pub fn md5_hex(bytes: &[u8]) -> String {
    use md5::{Digest, Md5};
    hex::encode(Md5::digest(bytes))
}

impl Pack {
    /// A pack another provider described (FTB, Technic, ATLauncher, CurseForge), installed by
    /// the same machinery as an `.mrpack`. `id` stands for the exact version (its "hash"):
    /// installing the same id again does nothing.
    #[allow(clippy::too_many_arguments)]
    pub fn from_parts(
        id: &str,
        name: &str,
        version_id: &str,
        game: Option<String>,
        loader: Option<(crate::Loader, String)>,
        mut files: Vec<PackFile>,
        overrides: Vec<Overrides>,
        keep: Vec<String>,
    ) -> Result<Self> {
        // Another launcher's own bookkeeping with the same name as Swoop's (an
        // `instance.json` at the top) is left out rather than replacing Swoop's.
        for f in &files {
            safe_path(&f.path)?;
        }
        files.retain(|f| pack_path(&f.path).is_ok());
        for f in &files {
            if f.sha1.is_none() && f.md5.is_none() {
                bail!("{} has no hash", f.path);
            }
            if f.staged.is_none() && !url_allowed(&f.url) {
                bail!("{} has a download that isn't https: {}", f.path, f.url);
            }
        }
        Ok(Pack {
            sha1: sha1_hex(id.as_bytes()),
            name: name.to_string(),
            version_id: version_id.to_string(),
            game,
            wants_fabric: matches!(
                loader,
                Some((crate::Loader::Fabric | crate::Loader::LegacyFabric, _))
            ),
            loader,
            files,
            overrides,
            keep,
        })
    }

    /// Refuses a pack with a file on a plain http address, which [`url_allowed`] accepts on
    /// the local network: a pack that came from a link has no business there.
    pub fn check_https(&self) -> Result<()> {
        match self
            .files
            .iter()
            .find(|f| f.staged.is_none() && !is_https(&f.url))
        {
            Some(f) => bail!("{} has a download that isn't https: {}", f.path, f.url),
            None => Ok(()),
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Index {
    format_version: u32,
    game: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    version_id: String,
    #[serde(default)]
    files: Vec<IndexFile>,
    #[serde(default)]
    dependencies: HashMap<String, String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct IndexFile {
    path: String,
    hashes: HashMap<String, String>,
    #[serde(default)]
    env: Option<Env>,
    downloads: Vec<String>,
    file_size: Option<u64>,
}

#[derive(Deserialize)]
struct Env {
    client: Option<String>,
}

#[derive(Serialize, Deserialize, Default, Debug, Clone, PartialEq, Eq)]
struct State {
    sha1: String,
    /// Paths the pack installed (and that are still the pack's).
    files: Vec<String>,
    /// path -> identity (the Modrinth project from its download URL, else the path), so an
    /// item is recognised across pack versions even when its file name changes.
    #[serde(default, skip_serializing_if = "std::collections::BTreeMap::is_empty")]
    ids: std::collections::BTreeMap<String, String>,
    /// Pack items the player removed: later pack versions don't put them back.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    removed: Vec<String>,
    /// Files the pack needs that the player downloads by hand (modpacks.rs).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    manual: Vec<crate::modpacks::ManualFile>,
    /// Files of the version before that are still to be deleted. Saved before deleting them,
    /// so a file Swoop deleted is never taken for one the player removed.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    leftover: Vec<String>,
}

/// An item's identity across pack versions: the Modrinth project in its download URL
/// (`cdn.modrinth.com/data/<project>/versions/…`), else its path.
pub fn identity(path: &str, url: &str) -> String {
    url.strip_prefix("https://cdn.modrinth.com/data/")
        .and_then(|r| r.split('/').next())
        .filter(|p| !p.is_empty())
        .map(|p| format!("modrinth:{p}"))
        .unwrap_or_else(|| path.to_string())
}

/// What updating to a pack version does, given what the last version installed and what's
/// on disk now. Pure, so the rules are testable:
/// - a pack item the player deleted is remembered and not re-added;
/// - a pack item the player turned off (`.disabled`) comes back turned off;
/// - an item the player added themselves (`player_ids`) isn't installed a second time;
/// - files of the old version that the new one dropped are removed (the player's own are
///   never touched).
#[derive(Debug, Default, PartialEq, Eq)]
struct UpdatePlan {
    install: Vec<PackFile>,
    /// Old pack paths to delete.
    remove: Vec<String>,
    /// New paths to turn off after installing.
    disable: Vec<String>,
    state: State,
}

fn plan_update(
    old: Option<&State>,
    pack: &Pack,
    instance_dir: &Path,
    player_ids: &std::collections::HashSet<String>,
) -> UpdatePlan {
    use std::collections::{BTreeMap, HashSet};
    let mut removed: Vec<String> = old.map(|o| o.removed.clone()).unwrap_or_default();
    let mut disabled_ids = HashSet::new();
    if let Some(o) = old {
        for path in &o.files {
            let id = o.ids.get(path).cloned().unwrap_or_else(|| path.clone());
            let here = instance_dir.join(path);
            let off = instance_dir.join(format!("{path}.disabled"));
            if off.exists() {
                disabled_ids.insert(id);
            } else if !here.exists() && !removed.contains(&id) {
                removed.push(id);
            }
        }
    }
    let new_ids: BTreeMap<String, String> = pack
        .files
        .iter()
        .map(|f| (f.path.clone(), f.identity()))
        .collect();
    let old_ids: HashSet<String> = old
        .map(|o| {
            o.files
                .iter()
                .map(|p| o.ids.get(p).cloned().unwrap_or_else(|| p.clone()))
                .collect()
        })
        .unwrap_or_default();
    let mut install = Vec::new();
    let mut disable = Vec::new();
    for f in &pack.files {
        let id = &new_ids[&f.path];
        if removed.contains(id) || player_ids.contains(id) {
            continue;
        }
        // Off when the player turned it off, or (first seen) when the pack has it off.
        if disabled_ids.contains(id) || (f.disabled && !old_ids.contains(id)) {
            disable.push(f.path.clone());
        }
        install.push(f.clone());
    }
    // Files the player supplied by hand (named in `keep` by path or identity) that this
    // version still wants, and doesn't now download itself, stay.
    let installing: HashSet<&String> = install.iter().map(|f| &new_ids[&f.path]).collect();
    let by_hand: Vec<(String, String)> = old
        .map(|o| {
            o.files
                .iter()
                .map(|p| {
                    (
                        p.clone(),
                        o.ids.get(p).cloned().unwrap_or_else(|| p.clone()),
                    )
                })
                .filter(|(p, id)| {
                    (pack.keep.contains(p) || pack.keep.contains(id)) && !installing.contains(id)
                })
                .collect()
        })
        .unwrap_or_default();
    let mut kept: HashSet<&str> = install.iter().map(|f| f.path.as_str()).collect();
    kept.extend(by_hand.iter().map(|(p, _)| p.as_str()));
    let remove = old
        .map(|o| {
            o.files
                .iter()
                .chain(&o.leftover)
                .filter(|p| !kept.contains(p.as_str()))
                .cloned()
                .collect()
        })
        .unwrap_or_default();
    let mut ids: BTreeMap<String, String> = install
        .iter()
        .map(|f| (f.path.clone(), new_ids[&f.path].clone()))
        .collect();
    let mut files: Vec<String> = install.iter().map(|f| f.path.clone()).collect();
    for (p, id) in by_hand {
        files.push(p.clone());
        ids.insert(p, id);
    }
    UpdatePlan {
        state: State {
            sha1: pack.sha1.clone(),
            files,
            ids,
            removed,
            manual: Vec::new(),
            leftover: Vec::new(),
        },
        install,
        remove,
        disable,
    }
}

/// The paths the installed pack put in an instance (for the Content tab's "From <pack>").
pub fn pack_files(instance_dir: &Path) -> Vec<String> {
    load_state(instance_dir)
        .map(|s| s.files)
        .unwrap_or_default()
}

/// Mods the player added through Swoop, by identity, so a pack doesn't install them twice.
fn player_ids(instance_dir: &Path, pack_paths: &[String]) -> std::collections::HashSet<String> {
    let manifest = crate::content::Manifest::load(instance_dir);
    manifest
        .entries
        .iter()
        .filter(|e| {
            let folder = e.kind.folder().unwrap_or("");
            !pack_paths.contains(&format!("{folder}/{}", e.file))
        })
        .map(|e| format!("modrinth:{}", e.project_id))
        .collect()
}

/// `modrinth:<version id>` (an invite link's `pack=`) -> the version id.
pub fn parse_pack_spec(spec: &str) -> Result<String> {
    let id = spec
        .strip_prefix("modrinth:")
        .context("packs are given as modrinth:<version id>")?;
    // Modrinth ids are base62, 8 characters today; allow a little room.
    if id.is_empty() || id.len() > 64 || !id.chars().all(|c| c.is_ascii_alphanumeric()) {
        bail!("\"{id}\" isn't a Modrinth version id");
    }
    Ok(id.to_string())
}

#[derive(Deserialize)]
struct ModrinthVersion {
    files: Vec<ModrinthFile>,
}

#[derive(Deserialize)]
struct ModrinthFile {
    url: String,
    filename: String,
    #[serde(default)]
    primary: bool,
    hashes: HashMap<String, String>,
}

/// The `.mrpack` of a Modrinth modpack version, with its SHA-1, ready for [`fetch`].
pub async fn modrinth_ref(net: &Net, version_id: &str) -> Result<PackRef> {
    let url = format!("https://api.modrinth.com/v2/version/{version_id}");
    let version: ModrinthVersion = net
        .json(&url)
        .await
        .context("looking up the modpack on Modrinth")?;
    pick_mrpack(version.files)
        .with_context(|| format!("Modrinth version {version_id} has no .mrpack"))
}

fn pick_mrpack(files: Vec<ModrinthFile>) -> Option<PackRef> {
    let mut packs: Vec<_> = files
        .into_iter()
        .filter(|f| f.filename.ends_with(".mrpack"))
        .collect();
    packs.sort_by_key(|f| !f.primary);
    let f = packs.into_iter().next()?;
    Some(PackRef {
        sha1: f.hashes.get("sha1")?.clone(),
        url: f.url,
    })
}

/// Download (or reuse a cached copy of) the pack a server advertises, verified by SHA-1.
pub async fn fetch(net: &Net, dirs: &Dirs, pack: &PackRef) -> Result<Pack> {
    let want = pack.sha1.to_ascii_lowercase();
    if want.len() != 40 || !want.chars().all(|c| c.is_ascii_hexdigit()) {
        bail!("the server's pack has an invalid SHA-1");
    }
    if !url_allowed(&pack.url) {
        bail!("the server's pack isn't on an https address: {}", pack.url);
    }
    let cache = dirs.root.join("packs").join(format!("{want}.mrpack"));
    let bytes = match std::fs::read(&cache) {
        Ok(b) if sha1_hex(&b) == want => b,
        _ => {
            let b = net
                .bytes(&pack.url)
                .await
                .context("downloading the server's pack")?;
            let got = sha1_hex(&b);
            if got != want {
                bail!("the server's pack doesn't match its SHA-1 (expected {want}, got {got})");
            }
            write_atomic(&cache, &b)?;
            b
        }
    };
    read(bytes)
}

/// Parse a pack from its bytes.
pub fn read(bytes: Vec<u8>) -> Result<Pack> {
    let sha1 = sha1_hex(&bytes);
    let mut zip =
        zip::ZipArchive::new(std::io::Cursor::new(&bytes)).context("not a valid .mrpack")?;
    let mut json = Vec::new();
    zip.by_name("modrinth.index.json")
        .context("not a valid .mrpack (no modrinth.index.json)")?
        .take(MAX_INDEX + 1)
        .read_to_end(&mut json)?;
    if json.len() as u64 > MAX_INDEX {
        bail!("the pack's modrinth.index.json is too big");
    }
    let index: Index = serde_json::from_slice(&json).context("invalid modrinth.index.json")?;
    if index.format_version != 1 || index.game != "minecraft" {
        bail!(
            "unsupported .mrpack (format {} for {})",
            index.format_version,
            index.game
        );
    }

    let mut files = Vec::new();
    for f in index.files {
        if f.env.as_ref().and_then(|e| e.client.as_deref()) == Some("unsupported") {
            continue;
        }
        pack_path(&f.path)?;
        let sha1 = f
            .hashes
            .get("sha1")
            .with_context(|| format!("{} has no sha1", f.path))?;
        let url = f
            .downloads
            .into_iter()
            .next()
            .with_context(|| format!("{} has no download", f.path))?;
        if !url_allowed(&url) {
            bail!("{} has a download that isn't https: {url}", f.path);
        }
        files.push(PackFile {
            path: f.path,
            url,
            sha1: Some(sha1.to_ascii_lowercase()),
            size: f.file_size,
            ..Default::default()
        });
    }

    Ok(Pack {
        sha1,
        name: index.name,
        version_id: index.version_id,
        game: index.dependencies.get("minecraft").cloned(),
        wants_fabric: index.dependencies.contains_key("fabric-loader"),
        loader: pack_loader(&index.dependencies, index.dependencies.get("minecraft")),
        files,
        overrides: vec![Overrides {
            bytes: std::sync::Arc::new(bytes),
            prefixes: vec!["overrides/".into(), "client-overrides/".into()],
        }],
        keep: Vec::new(),
    })
}

/// The loader a pack's dependencies ask for. Forge versions are stored the way Forge's
/// Maven names them ("1.20.1-47.4.28"); a Fabric pack for 1.13 or older means Legacy Fabric.
fn pack_loader(
    deps: &std::collections::HashMap<String, String>,
    game: Option<&String>,
) -> Option<(crate::Loader, String)> {
    use crate::Loader;
    if let Some(v) = deps.get("neoforge") {
        return Some((Loader::NeoForge, v.clone()));
    }
    if let Some(v) = deps.get("forge") {
        let full = match game {
            Some(g) if !v.starts_with(&format!("{g}-")) => format!("{g}-{v}"),
            _ => v.clone(),
        };
        return Some((Loader::Forge, full));
    }
    if let Some(v) = deps.get("quilt-loader") {
        return Some((Loader::Quilt, v.clone()));
    }
    let v = deps.get("fabric-loader")?;
    let legacy = game.is_some_and(|g| {
        let mut p = g.split('.').map(|x| x.parse::<u32>().unwrap_or(0));
        p.next() == Some(1) && p.next().is_some_and(|minor| minor <= 13)
    });
    Some((
        if legacy {
            Loader::LegacyFabric
        } else {
            Loader::Fabric
        },
        v.clone(),
    ))
}

/// Whether `instance_dir` already has exactly this pack installed.
pub fn is_installed(pack: &Pack, instance_dir: &Path) -> bool {
    load_state(instance_dir).is_some_and(|s| s.sha1 == pack.sha1)
}

/// Install or update the pack in an instance. Files the previous version of the
/// pack installed are removed; the player's own files are never touched.
///
/// Everything is downloaded, checked and unpacked in a staging folder first, so an update
/// that fails or is stopped there leaves the instance as it was. Then the new files are moved
/// in, the new state is saved, and only then do the old version's files go: at any point the
/// same update can be run again.
pub async fn install(net: &Net, pack: &Pack, instance_dir: &Path, report: &Reporter) -> Result<()> {
    let old = load_state(instance_dir);
    if let Some(state) = &old
        && state.sha1 == pack.sha1
    {
        return finish(instance_dir, state.clone());
    }
    report(Event::Stage(format!("Installing {}", pack.name)));

    let old_files = old.as_ref().map(|o| o.files.clone()).unwrap_or_default();
    let plan = plan_update(
        old.as_ref(),
        pack,
        instance_dir,
        &player_ids(instance_dir, &old_files),
    );
    let UpdatePlan {
        install,
        remove,
        disable,
        mut state,
    } = plan;

    // Which files aren't there yet, and where each goes: items the player had turned off (or
    // the pack leaves off) go in turned off.
    let off: std::collections::HashSet<String> = disable.iter().cloned().collect();
    let dir = instance_dir.to_path_buf();
    let wanted = tokio::task::spawn_blocking(move || {
        install
            .into_iter()
            .map(|f| {
                let to = match off.contains(&f.path) {
                    true => format!("{}.disabled", f.path),
                    false => f.path.clone(),
                };
                (f, to)
            })
            .filter(|(f, to)| !f.is_at(&dir.join(to)))
            .collect::<Vec<_>>()
    })
    .await?;

    let stage = instance_dir.join(STAGE);
    let staged_at = |f: &PackFile| stage.join("files").join(f.stage_name());
    let downloads = wanted
        .iter()
        .filter(|(f, _)| f.staged.is_none())
        .map(|(f, _)| Download {
            url: f.url.clone(),
            path: staged_at(f),
            sha1: f.sha1.clone(),
            size: f.size,
        })
        .collect();
    net.download_all(downloads, report).await?;

    let moves: Vec<(PackFile, PathBuf, String)> = wanted
        .into_iter()
        .map(|(f, to)| {
            let from = staged_at(&f);
            (f, from, to)
        })
        .collect();
    let overrides = pack.overrides.clone();
    let dir = instance_dir.to_path_buf();
    tokio::task::spawn_blocking(move || {
        for (f, from, _) in &moves {
            if let Some(src) = &f.staged {
                // Unpacked from a provider's archive.
                if let Some(parent) = from.parent() {
                    std::fs::create_dir_all(parent)?;
                }
                std::fs::copy(src, from).with_context(|| format!("copying {}", f.path))?;
            } else if f.sha1.is_none() && !f.is_at(from) {
                // SHA-1s are checked as files are downloaded, MD5s here.
                let _ = std::fs::remove_file(from);
                bail!("{} didn't match its checksum", f.path);
            }
        }
        let extra_dir = stage.join("overrides");
        let _ = std::fs::remove_dir_all(&extra_dir);
        let mut extras = Vec::new();
        let mut left = MAX_OVERRIDES_TOTAL;
        for o in &overrides {
            extras.extend(extract_overrides(
                &o.bytes,
                &o.prefixes,
                &extra_dir,
                &mut left,
            )?);
        }

        for (_, from, to) in &moves {
            put(&dir, from, to, &remove)?;
        }
        for path in &disable {
            let _ = std::fs::remove_file(dir.join(path));
        }
        for rel in &extras {
            put(&dir, &extra_dir.join(rel), rel, &remove)?;
        }

        // A file the new version also has isn't old, also where only the case of its name
        // changed and the disk doesn't tell those apart.
        let mut now: HashMap<String, Vec<&String>> = HashMap::new();
        for p in state.files.iter().chain(&extras) {
            now.entry(p.to_lowercase()).or_default().push(p);
        }
        state.leftover = remove
            .into_iter()
            .filter(|p| {
                !now.get(&p.to_lowercase())
                    .is_some_and(|new| new.iter().any(|n| same_file(&dir.join(n), &dir.join(p))))
            })
            .collect();
        save_state(&dir, &state)?;
        finish(&dir, state)
    })
    .await??;

    // Libraries the pack's mods need but the pack forgot (they're often only in the mods'
    // own metadata). Not fatal: the game's own error says what's still missing.
    if let (Some(game), Some((loader, _))) = (&pack.game, &pack.loader) {
        let target = crate::content::Target {
            game: game.clone(),
            loader: loader.slug().to_string(),
        };
        for problem in crate::libraries::add_missing(net, instance_dir, &target, report).await {
            report(Event::Stage(problem));
        }
    }
    Ok(())
}

/// Move a staged file into the instance. `remove`: the old version's files, one of which may
/// be where the new version has a folder.
fn put(dir: &Path, from: &Path, rel: &str, remove: &[String]) -> Result<()> {
    let to = dir.join(rel);
    for parent in Path::new(rel).ancestors().skip(1) {
        if remove.iter().any(|r| Path::new(r) == parent) {
            let _ = std::fs::remove_file(dir.join(parent));
        }
    }
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::rename(from, &to).with_context(|| format!("putting {rel} in place"))
}

fn same_file(a: &Path, b: &Path) -> bool {
    matches!((a.canonicalize(), b.canonicalize()), (Ok(a), Ok(b)) if a == b)
}

/// The end of an update, also when the last one was stopped here: delete the old version's
/// files and the staging folder. A file that can't be deleted now (in use) stays listed.
fn finish(dir: &Path, mut state: State) -> Result<()> {
    let _ = std::fs::remove_dir_all(dir.join(STAGE));
    if state.leftover.is_empty() {
        return Ok(());
    }
    state.leftover.retain(|p| {
        let Ok(rel) = pack_path(p) else { return false };
        let path = dir.join(rel);
        let _ = std::fs::remove_file(&path);
        path.is_file()
    });
    save_state(dir, &state)
}

/// Unpack the entries under each prefix in turn (`overrides/` then `client-overrides/`, which
/// wins, for an `.mrpack`) into `dest`. Returns their paths in the instance; `left` is how
/// many more bytes the pack may unpack to.
fn extract_overrides(
    bytes: &[u8],
    prefixes: &[String],
    dest: &Path,
    left: &mut u64,
) -> Result<Vec<String>> {
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes))?;
    let mut out = std::collections::BTreeSet::new();
    for prefix in prefixes {
        for i in 0..zip.len() {
            let mut entry = zip.by_index(i)?;
            let name = entry.name()?.into_owned();
            let Some(rel) = name.strip_prefix(prefix.as_str()) else {
                continue;
            };
            if entry.is_dir() || rel.is_empty() {
                continue;
            }
            let rel = safe_path(rel)?;
            // Never replaces Swoop's own files (another launcher's `instance.json` is left out).
            if is_swoop_file(&rel) {
                continue;
            }
            *left -= write_capped(&mut entry, &dest.join(&rel), MAX_OVERRIDE.min(*left))
                .context("unpacking the pack's extra files")?;
            out.insert(rel.to_string_lossy().replace('\\', "/"));
        }
    }
    Ok(out.into_iter().collect())
}

/// Write what `from` gives to `to` (making its folder), refusing more than `cap` bytes.
/// Archive headers can lie about sizes, so this counts what's really read.
pub(crate) fn write_capped(from: &mut impl Read, to: &Path, cap: u64) -> Result<u64> {
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut file = std::fs::File::create(to)?;
    let n = std::io::copy(&mut from.take(cap + 1), &mut file)?;
    if n > cap {
        drop(file);
        let _ = std::fs::remove_file(to);
        bail!("{} is too big", to.display());
    }
    Ok(n)
}

const MAX_OVERRIDE: u64 = 512 * 1024 * 1024;
const MAX_OVERRIDES_TOTAL: u64 = 2 * 1024 * 1024 * 1024;

/// Swoop's own bookkeeping in the instance folder (its settings, launch options, what it
/// installed, and the player's version changes in `components/`): a pack's files may not
/// replace or add to these, under any name the disk takes for the same one. macOS and Windows
/// ignore case, some Macs' disks ignore invisible characters too, and Windows gives long
/// names a short one (`INSTAN~1.JSO`).
pub(crate) fn is_swoop_file(rel: &Path) -> bool {
    let Some(first) = rel.components().next() else {
        return false;
    };
    let first = first.as_os_str().to_string_lossy();
    let name: String = first
        .chars()
        .filter(|c| !matches!(c, '\u{200c}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{206a}'..='\u{206f}' | '\u{feff}'))
        .collect();
    // Upper case first: it also folds letters like the long s, which lower case leaves alone.
    let name = name.to_uppercase().to_lowercase();
    let stem = name.split('.').next().unwrap_or("");
    let short = stem.len() <= 8
        && stem
            .rsplit_once('~')
            .is_some_and(|(_, n)| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()));
    short
        || [
            "instance.json",
            "swoop-content.json",
            STATE_FILE,
            STAGE,
            crate::components::DIR,
        ]
        .contains(&name.as_str())
}

/// Downloads named by packs: https, or plain http only to this computer or the local
/// network (a friend's server serving its pack on the LAN). Hashes are checked either way.
pub fn url_allowed(url: &str) -> bool {
    reqwest::Url::parse(url).is_ok_and(|u| u.scheme() == "https" || is_local_http(&u))
}

pub(crate) fn is_https(url: &str) -> bool {
    reqwest::Url::parse(url).is_ok_and(|u| u.scheme() == "https")
}

fn is_local_http(url: &reqwest::Url) -> bool {
    let Some(host) = url.host_str().filter(|_| url.scheme() == "http") else {
        return false;
    };
    if host == "localhost" {
        return true;
    }
    match host.trim_matches(['[', ']']).parse::<std::net::IpAddr>() {
        Ok(std::net::IpAddr::V4(ip)) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
        Ok(std::net::IpAddr::V6(ip)) => ip.is_loopback(),
        Err(_) => false,
    }
}

/// Where a request may be redirected: to https, or from one local http address to another
/// ([`url_allowed`]); never from https down to http.
fn redirect_allowed(from: &reqwest::Url, to: &reqwest::Url) -> bool {
    to.scheme() == "https" || (is_local_http(from) && is_local_http(to))
}

/// The redirect rule for Swoop's downloads (net.rs).
pub(crate) fn redirect_policy() -> reqwest::redirect::Policy {
    reqwest::redirect::Policy::custom(|attempt| {
        if attempt.previous().len() > 10 {
            return attempt.error("too many redirects");
        }
        match attempt.previous().last() {
            Some(from) if !redirect_allowed(from, attempt.url()) => {
                attempt.error("redirected to an address that isn't https")
            }
            _ => attempt.follow(),
        }
    })
}

/// Packs come from servers and sites, so every path must stay inside the instance and mean
/// the same file on every OS ([`crate::paths::plain_name`]).
pub(crate) fn safe_path(path: &str) -> Result<PathBuf> {
    path.split('/')
        .enumerate()
        // "a//b" and "a/./b" are just "a/b"; a path that starts that way isn't relative.
        .filter(|(i, part)| *i == 0 || !matches!(*part, "" | "."))
        .map(|(_, part)| crate::paths::plain_name(part).then_some(part))
        .collect::<Option<PathBuf>>()
        .with_context(|| format!("pack contains an unsafe path: {path}"))
}

/// [`safe_path`] for a file a pack may add: not one of Swoop's own.
pub(crate) fn pack_path(path: &str) -> Result<PathBuf> {
    let rel = safe_path(path)?;
    if is_swoop_file(&rel) {
        bail!("pack tries to replace Swoop's own file {path}");
    }
    Ok(rel)
}

fn load_state(instance_dir: &Path) -> Option<State> {
    serde_json::from_slice(&std::fs::read(instance_dir.join(STATE_FILE)).ok()?).ok()
}

fn save_state(instance_dir: &Path, state: &State) -> Result<()> {
    write_atomic(
        &instance_dir.join(STATE_FILE),
        &serde_json::to_vec_pretty(state)?,
    )
}

/// The installed pack's files and their identities (path → "curseforge:238222",
/// "modrinth:AANobbMI" or the path), for the Content tab's links.
pub fn pack_ids(instance_dir: &Path) -> std::collections::BTreeMap<String, String> {
    let Some(state) = load_state(instance_dir) else {
        return Default::default();
    };
    state
        .files
        .iter()
        .map(|p| {
            (
                p.clone(),
                state.ids.get(p).cloned().unwrap_or_else(|| p.clone()),
            )
        })
        .collect()
}

/// Files the installed pack still needs the player to download by hand.
pub fn manual_files(instance_dir: &Path) -> Vec<crate::modpacks::ManualFile> {
    load_state(instance_dir)
        .map(|s| s.manual)
        .unwrap_or_default()
}

/// Identities of the pack's files that are in the instance (on or off).
pub fn present_ids(instance_dir: &Path) -> std::collections::HashSet<String> {
    let Some(state) = load_state(instance_dir) else {
        return Default::default();
    };
    state
        .files
        .iter()
        .filter(|p| {
            instance_dir.join(p).exists() || instance_dir.join(format!("{p}.disabled")).exists()
        })
        .map(|p| state.ids.get(p).cloned().unwrap_or_else(|| p.clone()))
        .collect()
}

/// Remember what the player still has to download by hand (after an install).
pub fn set_manual_files(
    instance_dir: &Path,
    manual: Vec<crate::modpacks::ManualFile>,
) -> Result<()> {
    let mut state = load_state(instance_dir).unwrap_or_default();
    state.manual = manual;
    save_state(instance_dir, &state)
}

/// A file the player supplied by hand is now in place: it's the pack's (updates may replace
/// or remove it), with identity `id`, and the waiting file `done` (by identity) is no longer
/// waiting.
pub fn adopt_file(instance_dir: &Path, path: &str, id: &str, done: &str) -> Result<()> {
    pack_path(path)?;
    let mut state = load_state(instance_dir).unwrap_or_default();
    if !state.files.iter().any(|f| f == path) {
        state.files.push(path.to_string());
    }
    state.ids.insert(path.to_string(), id.to_string());
    if let Some(i) = state.manual.iter().position(|m| m.id == done) {
        state.manual.remove(i);
    }
    save_state(instance_dir, &state)
}

#[cfg(test)]
mod update_rules {
    use super::*;
    use std::collections::HashSet;

    fn file(path: &str, project: &str) -> PackFile {
        PackFile {
            path: path.into(),
            url: format!(
                "https://cdn.modrinth.com/data/{project}/versions/v/{}",
                path.rsplit('/').next().unwrap()
            ),
            sha1: Some("x".into()),
            ..Default::default()
        }
    }

    fn pack(files: Vec<PackFile>) -> Pack {
        Pack {
            sha1: "new".into(),
            name: "P".into(),
            version_id: "2".into(),
            game: None,
            wants_fabric: true,
            loader: None,
            files,
            overrides: Vec::new(),
            keep: Vec::new(),
        }
    }

    #[test]
    fn players_changes_survive_updates() {
        let dir = std::env::temp_dir().join(format!("swoop-pack-rules-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        // v1 installed sodium, lithium, zoomify, oldmod. The player deleted zoomify, turned
        // lithium off, and added their own copy of "extra" (which v2 now also ships).
        std::fs::write(dir.join("mods/sodium-1.jar"), b"s").unwrap();
        std::fs::write(dir.join("mods/lithium-1.jar.disabled"), b"l").unwrap();
        std::fs::write(dir.join("mods/oldmod.jar"), b"o").unwrap();
        let old = State {
            sha1: "old".into(),
            files: vec![
                "mods/sodium-1.jar".into(),
                "mods/lithium-1.jar".into(),
                "mods/zoomify-1.jar".into(),
                "mods/oldmod.jar".into(),
            ],
            ids: [
                ("mods/sodium-1.jar", "modrinth:SODIUM"),
                ("mods/lithium-1.jar", "modrinth:LITHIUM"),
                ("mods/zoomify-1.jar", "modrinth:ZOOMIFY"),
                ("mods/oldmod.jar", "modrinth:OLD"),
            ]
            .into_iter()
            .map(|(a, b)| (a.to_string(), b.to_string()))
            .collect(),
            ..Default::default()
        };
        let v2 = pack(vec![
            file("mods/sodium-2.jar", "SODIUM"),
            file("mods/lithium-2.jar", "LITHIUM"),
            file("mods/zoomify-2.jar", "ZOOMIFY"),
            file("mods/extra-2.jar", "EXTRA"),
        ]);
        let player = HashSet::from(["modrinth:EXTRA".to_string()]);
        let plan = plan_update(Some(&old), &v2, &dir, &player);

        let installed: Vec<&str> = plan.install.iter().map(|f| f.path.as_str()).collect();
        assert_eq!(
            installed,
            ["mods/sodium-2.jar", "mods/lithium-2.jar"],
            "no zoomify, no second extra"
        );
        assert_eq!(plan.disable, ["mods/lithium-2.jar"], "lithium stays off");
        assert_eq!(plan.state.removed, ["modrinth:ZOOMIFY"]);
        assert!(
            plan.remove.contains(&"mods/oldmod.jar".to_string()),
            "dropped pack files go"
        );
        assert!(
            plan.remove.contains(&"mods/sodium-1.jar".to_string()),
            "replaced by sodium-2"
        );

        // v3 still ships zoomify: still not re-added.
        let v3 = pack(vec![
            file("mods/zoomify-3.jar", "ZOOMIFY"),
            file("mods/sodium-3.jar", "SODIUM"),
        ]);
        let plan3 = plan_update(Some(&plan.state), &v3, &dir, &HashSet::new());
        assert!(plan3.install.iter().all(|f| !f.path.contains("zoomify")));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn optional_and_hand_downloaded_files() {
        let dir = std::env::temp_dir().join(format!("swoop-pack-keep-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        // The pack leaves "opt" off; the player turned it on after v1.
        let mut opt = file("mods/opt-1.jar", "OPT");
        opt.disabled = true;
        let plan = plan_update(None, &pack(vec![opt.clone()]), &dir, &HashSet::new());
        assert_eq!(plan.disable, ["mods/opt-1.jar"], "off by default");
        std::fs::write(dir.join("mods/opt-1.jar"), b"o").unwrap();
        // The player supplied "secret" by hand (a CurseForge file Swoop may not download).
        std::fs::write(dir.join("mods/secret.jar"), b"s").unwrap();
        let mut old = plan.state;
        old.files.push("mods/secret.jar".into());
        old.ids
            .insert("mods/secret.jar".into(), "curseforge:9".into());
        let mut v2 = pack(vec![opt]);
        v2.keep = vec!["curseforge:9".into()];
        let plan = plan_update(Some(&old), &v2, &dir, &HashSet::new());
        assert!(plan.disable.is_empty(), "the player's choice wins");
        assert!(plan.remove.is_empty(), "the hand-downloaded file stays");
        assert!(plan.state.files.contains(&"mods/secret.jar".to_string()));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn identities() {
        assert_eq!(
            identity(
                "mods/a.jar",
                "https://cdn.modrinth.com/data/AANobbMI/versions/x/a.jar"
            ),
            "modrinth:AANobbMI"
        );
        assert_eq!(
            identity("mods/a.jar", "https://example.com/a.jar"),
            "mods/a.jar"
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    pub(crate) fn make_pack(index: &str, extra: &[(&str, &[u8])]) -> Vec<u8> {
        let mut buf = std::io::Cursor::new(Vec::new());
        {
            let mut zip = zip::ZipWriter::new(&mut buf);
            let opts = zip::write::SimpleFileOptions::default();
            zip.start_file("modrinth.index.json", opts).unwrap();
            zip.write_all(index.as_bytes()).unwrap();
            for (name, data) in extra {
                zip.start_file(*name, opts).unwrap();
                zip.write_all(data).unwrap();
            }
            zip.finish().unwrap();
        }
        buf.into_inner()
    }

    const INDEX: &str = r#"{
        "formatVersion": 1, "game": "minecraft", "versionId": "1", "name": "Test",
        "files": [
            {"path": "mods/a.jar", "hashes": {"sha1": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"},
             "env": {"client": "required", "server": "required"},
             "downloads": ["https://cdn.example/a.jar"], "fileSize": 10},
            {"path": "mods/server-only.jar", "hashes": {"sha1": "b"},
             "env": {"client": "unsupported", "server": "required"},
             "downloads": ["https://cdn.example/s.jar"], "fileSize": 10}
        ],
        "dependencies": {"minecraft": "1.8.9", "fabric-loader": "0.20.1"}
    }"#;

    #[test]
    fn reads_index() {
        let pack = read(make_pack(INDEX, &[])).unwrap();
        assert_eq!(pack.name, "Test");
        assert_eq!(pack.game.as_deref(), Some("1.8.9"));
        assert!(pack.wants_fabric);
        assert_eq!(
            pack.loader,
            Some((crate::Loader::LegacyFabric, "0.20.1".into()))
        );
        assert_eq!(pack.files.len(), 1, "server-only files are skipped");
        assert_eq!(
            pack.files[0].sha1.as_deref(),
            Some("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        );
    }

    #[test]
    fn download_urls() {
        use super::url_allowed;
        assert!(url_allowed("https://cdn.modrinth.com/a.jar"));
        assert!(url_allowed("http://localhost:8000/p.mrpack"));
        assert!(url_allowed("http://127.0.0.1/p.mrpack"));
        assert!(url_allowed("http://192.168.1.20:8080/p.mrpack"));
        assert!(url_allowed("http://[::1]:80/p.mrpack"));
        assert!(!url_allowed("http://example.com/p.mrpack"));
        assert!(!url_allowed("http://8.8.8.8/p.mrpack"));
        assert!(!url_allowed("http://user@example.com/p"));
        assert!(!url_allowed("http://localhost.evil.com/p"));
        assert!(!url_allowed("file:///etc/passwd"));
        assert!(!url_allowed("ftp://x/p"));
        assert!(!url_allowed("http://evil.com\\@127.0.0.1/p"));
    }

    #[test]
    fn redirects_never_go_down_to_http() {
        let ok =
            |from: &str, to: &str| redirect_allowed(&from.parse().unwrap(), &to.parse().unwrap());
        assert!(ok("https://a.com/1", "https://b.com/2"));
        assert!(ok("http://192.168.1.2/1", "http://192.168.1.2/2"));
        assert!(ok("http://localhost/1", "https://b.com/2"));
        assert!(!ok("https://a.com/1", "http://a.com/2"));
        assert!(!ok("https://a.com/1", "http://192.168.1.1/admin"));
        assert!(!ok("https://a.com/1", "http://localhost/"));
        assert!(!ok("http://127.0.0.1/1", "http://example.com/"));
    }

    #[tokio::test]
    async fn downloads_follow_the_redirect_rule() {
        let (base, seen) = crate::cloud::tests::mock(std::sync::Arc::new(|r| {
            let to = |u: &str| {
                (
                    302,
                    vec![("location".to_string(), u.to_string())],
                    String::new(),
                )
            };
            match r.path.as_str() {
                "/near" => to("/file"),
                "/far" => to("http://example.invalid/file"),
                "/loop" => to("/loop"),
                _ => (200, vec![], "x".into()),
            }
        }))
        .await;
        let net = Net::new().unwrap();
        let get = |p: &str| net.client().get(format!("{base}{p}")).send();
        assert!(get("/near").await.unwrap().status().is_success());
        let far = format!("{:?}", get("/far").await.unwrap_err());
        assert!(far.contains("isn't https"), "{far}");
        assert!(get("/loop").await.is_err());
        assert!(seen.lock().unwrap().len() < 20);
    }

    #[test]
    fn packs_from_links_need_https() {
        let index = |url: &str| INDEX.replace("https://cdn.example/a.jar", url);
        let read = |url: &str| read(make_pack(&index(url), &[])).unwrap();
        assert!(read("https://cdn.example/a.jar").check_https().is_ok());
        assert!(read("http://192.168.1.1/a.jar").check_https().is_err());
    }

    #[test]
    fn huge_indexes_are_refused() {
        let mut index = INDEX.to_string();
        index.push_str(&" ".repeat(MAX_INDEX as usize));
        let e = read(make_pack(&index, &[])).unwrap_err();
        assert!(e.to_string().contains("too big"), "{e}");
    }

    #[test]
    fn unpacking_stops_at_the_cap() {
        let dir = std::env::temp_dir().join(format!("swoop-cap-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let file = dir.join("a");
        assert_eq!(write_capped(&mut &b"1234"[..], &file, 4).unwrap(), 4);
        assert!(write_capped(&mut &b"12345"[..], &file, 4).is_err());
        assert!(!file.exists());
        // The total counts down over a pack's files.
        let zip = make_pack("{}", &[("o/a", b"123"), ("o/b", b"456")]);
        let unpack = |mut left| extract_overrides(&zip, &["o/".into()], &dir, &mut left);
        assert_eq!(unpack(6).unwrap(), ["a", "b"]);
        assert!(unpack(5).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn swoop_files_are_protected() {
        use super::is_swoop_file;
        use std::path::Path;
        assert!(is_swoop_file(Path::new("instance.json")));
        assert!(is_swoop_file(Path::new("swoop-content.json")));
        assert!(is_swoop_file(Path::new("INSTANCE.JSON")));
        assert!(is_swoop_file(Path::new(".Swoop-Pack.json")));
        for own in [
            "components/components.json",
            "Components/libraries/a.jar",
            "in\u{17f}tance.json",
            ".swoop-pac\u{212a}.json",
            "instance\u{200d}.json",
            "INSTAN~1.JSO",
            "COMPON~1/components.json",
            ".swoop-update/files/x",
        ] {
            assert!(is_swoop_file(Path::new(own)), "{own}");
        }
        assert!(!is_swoop_file(Path::new("config/instance.json")));
        assert!(!is_swoop_file(Path::new("config/components/a.json")));
        assert!(!is_swoop_file(Path::new("notes~old.txt")));
        assert!(!is_swoop_file(Path::new("options.txt")));
    }

    #[test]
    fn rejects_unsafe_paths() {
        for bad in [
            "../evil.jar",
            "/etc/passwd",
            "mods/../../x",
            "C:\\x",
            "mods\\..\\x",
            "",
            "./a",
            "instance.json.",
            "instance.json ",
            "instance.json::$DATA",
            "C:x",
            "mods/NUL",
        ] {
            assert!(safe_path(bad).is_err(), "{bad} should be rejected");
        }
        assert_eq!(safe_path("mods//ok.jar").unwrap(), Path::new("mods/ok.jar"));
        for own in ["instance.json", "components/components.json"] {
            let index = INDEX.replace("mods/a.jar", own);
            assert!(read(make_pack(&index, &[])).is_err(), "{own}");
        }
        let index = INDEX.replace("mods/a.jar", "../../a.jar");
        assert!(read(make_pack(&index, &[])).is_err());
    }

    #[test]
    fn rejects_non_packs() {
        assert!(read(b"not a zip".to_vec()).is_err());
        assert!(read(make_pack(r#"{"formatVersion":2,"game":"minecraft"}"#, &[])).is_err());
    }

    #[tokio::test]
    async fn installs_overrides_and_cleans_up_on_update() {
        let dir = std::env::temp_dir().join(format!("swoop-mrpack-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let net = Net::new().unwrap();
        let empty = r#"{"formatVersion":1,"game":"minecraft","name":"P","files":[]}"#;

        let v1 = read(make_pack(
            empty,
            &[
                ("overrides/config/a.json", b"1"),
                ("client-overrides/config/a.json", b"client"),
                ("overrides/instance.json", b"{}"),
                ("overrides/components/components.json", b"{}"),
            ],
        ))
        .unwrap();
        install(&net, &v1, &dir, &crate::silent()).await.unwrap();
        assert_eq!(std::fs::read(dir.join("config/a.json")).unwrap(), b"client");
        assert!(is_installed(&v1, &dir));
        assert!(!dir.join("instance.json").exists());
        assert!(!dir.join("components").exists());
        assert!(!dir.join(STAGE).exists());

        // Pretend v1 had installed a mod; v2 no longer lists it, so it goes.
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        std::fs::write(dir.join("mods/old.jar"), b"x").unwrap();
        std::fs::write(dir.join("mods/mine.jar"), b"player's own").unwrap();
        let state = State {
            sha1: v1.sha1.clone(),
            files: vec!["mods/old.jar".into()],
            ..Default::default()
        };
        std::fs::write(dir.join(STATE_FILE), serde_json::to_vec(&state).unwrap()).unwrap();

        let v2 = read(make_pack(empty, &[("overrides/config/b.json", b"2")])).unwrap();
        assert!(!is_installed(&v2, &dir));
        install(&net, &v2, &dir, &crate::silent()).await.unwrap();
        assert!(!dir.join("mods/old.jar").exists());
        assert!(dir.join("mods/mine.jar").exists());
        assert!(dir.join("config/b.json").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    fn pack_of(id: &str, base: &str, files: &[(&str, &str)]) -> Pack {
        let files = files
            .iter()
            .map(|(path, body)| PackFile {
                path: path.to_string(),
                url: format!("{base}/{body}"),
                sha1: Some(sha1_hex(body.as_bytes())),
                id: Some(path.split('-').next().unwrap().to_string()),
                ..Default::default()
            })
            .collect();
        Pack::from_parts(id, id, id, None, None, files, Vec::new(), Vec::new()).unwrap()
    }

    fn listing(dir: &Path) -> Vec<String> {
        let mut out: Vec<String> = std::fs::read_dir(dir.join("mods"))
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        out.sort();
        out
    }

    /// Serves each path's last part as its body, except "/broken" until `fixed` is set.
    async fn file_server() -> (String, std::sync::Arc<std::sync::atomic::AtomicBool>) {
        let fixed = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
        let on = fixed.clone();
        let (base, _) = crate::cloud::tests::mock(std::sync::Arc::new(move |r| {
            if r.path == "/broken" && !on.load(std::sync::atomic::Ordering::Relaxed) {
                return (500, vec![], String::new());
            }
            (200, vec![], r.path.trim_start_matches('/').to_string())
        }))
        .await;
        (base, fixed)
    }

    #[tokio::test]
    async fn a_failed_update_changes_nothing_and_can_be_retried() {
        let dir = std::env::temp_dir().join(format!("swoop-pack-retry-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let (base, fixed) = file_server().await;
        let net = Net::new().unwrap();
        let v1 = pack_of(
            "v1",
            &base,
            &[
                ("mods/a-1.jar", "a1"),
                ("mods/b-1.jar", "b1"),
                ("mods/c-1.jar", "c1"),
                ("mods/d-1.jar", "d1"),
            ],
        );
        install(&net, &v1, &dir, &crate::silent()).await.unwrap();
        // The player removes c and turns d off.
        std::fs::remove_file(dir.join("mods/c-1.jar")).unwrap();
        std::fs::rename(dir.join("mods/d-1.jar"), dir.join("mods/d-1.jar.disabled")).unwrap();
        let before = listing(&dir);

        let v2 = pack_of(
            "v2",
            &base,
            &[
                ("mods/a-2.jar", "a2"),
                ("mods/b-2.jar", "broken"),
                ("mods/c-2.jar", "c2"),
                ("mods/d-2.jar", "d2"),
            ],
        );
        assert!(install(&net, &v2, &dir, &crate::silent()).await.is_err());
        assert_eq!(listing(&dir), before, "the old version is still whole");
        assert!(is_installed(&v1, &dir));

        fixed.store(true, std::sync::atomic::Ordering::Relaxed);
        install(&net, &v2, &dir, &crate::silent()).await.unwrap();
        let after = listing(&dir);
        assert!(after.contains(&"a-2.jar".to_string()));
        assert!(after.contains(&"b-2.jar".to_string()));
        assert!(after.contains(&"d-2.jar.disabled".to_string()), "still off");
        assert!(!after.iter().any(|f| f.starts_with("c-")), "still removed");
        assert!(!after.iter().any(|f| f == "a-1.jar" || f == "b-1.jar"));
        assert_eq!(load_state(&dir).unwrap().removed, ["mods/c"]);
        assert!(!dir.join(STAGE).exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn an_update_stopped_while_deleting_is_finished() {
        let dir = std::env::temp_dir().join(format!("swoop-pack-stop-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let (base, _) = file_server().await;
        let net = Net::new().unwrap();
        let v2 = pack_of("v2", &base, &[("mods/a-2.jar", "a2")]);
        install(&net, &v2, &dir, &crate::silent()).await.unwrap();
        // Stopped after saving the new state: one old file is gone, one isn't yet.
        let stop = || {
            std::fs::write(dir.join("mods/b-1.jar"), b"b1").unwrap();
            let mut state = load_state(&dir).unwrap();
            state.leftover = vec!["mods/a-1.jar".into(), "mods/b-1.jar".into()];
            save_state(&dir, &state).unwrap();
        };
        stop();
        install(&net, &v2, &dir, &crate::silent()).await.unwrap();
        assert_eq!(listing(&dir), ["a-2.jar"]);
        assert!(load_state(&dir).unwrap().leftover.is_empty());
        // The same when the next install is already another version.
        stop();
        let v3 = pack_of(
            "v3",
            &base,
            &[("mods/a-3.jar", "a3"), ("mods/b-3.jar", "b3")],
        );
        install(&net, &v3, &dir, &crate::silent()).await.unwrap();
        assert_eq!(listing(&dir), ["a-3.jar", "b-3.jar"]);
        assert!(load_state(&dir).unwrap().removed.is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn renames_and_folders_in_an_update() {
        let dir = std::env::temp_dir().join(format!("swoop-pack-case-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let (base, _) = file_server().await;
        let net = Net::new().unwrap();
        let v1 = pack_of("v1", &base, &[("mods/Sodium.jar", "s1"), ("mods/x", "x1")]);
        install(&net, &v1, &dir, &crate::silent()).await.unwrap();
        // Only the case changes, and a file becomes a folder.
        let v2 = pack_of(
            "v2",
            &base,
            &[("mods/sodium.jar", "s2"), ("mods/x/y", "y2")],
        );
        install(&net, &v2, &dir, &crate::silent()).await.unwrap();
        assert_eq!(listing(&dir).len(), 2, "{:?}", listing(&dir));
        assert_eq!(std::fs::read(dir.join("mods/sodium.jar")).unwrap(), b"s2");
        assert_eq!(std::fs::read(dir.join("mods/x/y")).unwrap(), b"y2");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn md5_only_files_are_checked() {
        let dir = std::env::temp_dir().join(format!("swoop-pack-md5-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let (base, _) = file_server().await;
        let net = Net::new().unwrap();
        let mut pack = pack_of("v1", &base, &[("mods/a.jar", "a1")]);
        pack.files[0].sha1 = None;
        pack.files[0].md5 = Some(md5_hex(b"other"));
        assert!(install(&net, &pack, &dir, &crate::silent()).await.is_err());
        assert!(!dir.join("mods").exists());
        pack.files[0].md5 = Some(md5_hex(b"a1"));
        install(&net, &pack, &dir, &crate::silent()).await.unwrap();
        assert_eq!(listing(&dir), ["a.jar"]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn pack_specs() {
        assert_eq!(
            super::parse_pack_spec("modrinth:AbC123xy").unwrap(),
            "AbC123xy"
        );
        assert!(super::parse_pack_spec("AbC123xy").is_err());
        assert!(super::parse_pack_spec("modrinth:").is_err());
        assert!(super::parse_pack_spec("modrinth:../etc").is_err());
    }

    #[test]
    fn picks_the_primary_mrpack() {
        let files: Vec<super::ModrinthFile> = serde_json::from_str(
            r#"[
              {"url":"https://cdn/a.zip","filename":"a.zip","primary":true,"hashes":{"sha1":"1"}},
              {"url":"https://cdn/b.mrpack","filename":"b.mrpack","primary":false,"hashes":{"sha1":"2"}},
              {"url":"https://cdn/c.mrpack","filename":"c.mrpack","primary":true,"hashes":{"sha1":"3"}}
            ]"#,
        )
        .unwrap();
        let r = super::pick_mrpack(files).unwrap();
        assert_eq!(
            (r.url.as_str(), r.sha1.as_str()),
            ("https://cdn/c.mrpack", "3")
        );
    }
}

#[cfg(test)]
mod loader_tests {
    use super::pack_loader;
    use crate::Loader;
    use std::collections::HashMap;

    fn deps(list: &[(&str, &str)]) -> HashMap<String, String> {
        list.iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    #[test]
    fn reads_every_loader() {
        let g = |s: &str| s.to_string();
        let d = deps(&[("minecraft", "1.20.1"), ("forge", "47.4.28")]);
        assert_eq!(
            pack_loader(&d, Some(&g("1.20.1"))),
            Some((Loader::Forge, "1.20.1-47.4.28".into()))
        );
        let d = deps(&[("minecraft", "1.21.1"), ("neoforge", "21.1.268")]);
        assert_eq!(
            pack_loader(&d, Some(&g("1.21.1"))),
            Some((Loader::NeoForge, "21.1.268".into()))
        );
        let d = deps(&[("minecraft", "1.21.1"), ("quilt-loader", "0.30.2")]);
        assert_eq!(
            pack_loader(&d, Some(&g("1.21.1"))),
            Some((Loader::Quilt, "0.30.2".into()))
        );
        let d = deps(&[("minecraft", "1.21.1"), ("fabric-loader", "0.17.2")]);
        assert_eq!(
            pack_loader(&d, Some(&g("1.21.1"))),
            Some((Loader::Fabric, "0.17.2".into()))
        );
        assert_eq!(
            pack_loader(&deps(&[("minecraft", "1.21.1")]), Some(&g("1.21.1"))),
            None
        );
    }
}
