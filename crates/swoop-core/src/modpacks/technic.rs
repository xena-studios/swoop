//! Technic modpacks, from the Technic Platform API. A Solder pack lists its mods as zips
//! (each unpacked into the instance); any other pack is one zip. Forge comes as
//! `bin/modpack.jar` (the Forge jar, whose own `version.json` names the build) or, in newer
//! packs, `bin/version.json`: Swoop reads which loader and build that is and installs it the
//! usual way, so `bin/` itself is never copied.

use super::{Hit, Provider, Resolved, Version};
use crate::content::Kind;
use crate::discover::{self, Links};
use crate::mrpack::{Pack, PackFile};
use crate::profile::ModpackLink;
use crate::{Dirs, Event, Loader, Net, Reporter};
use anyhow::{Context, Result, bail};
use futures::{StreamExt, stream};
use serde::Deserialize;
use std::collections::BTreeMap;
use std::io::Read;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

const API: &str = "https://api.technicpack.net";
/// The Platform API wants a launcher build number; any recent one works.
const BUILD: u32 = 1183;

#[derive(Deserialize)]
struct SearchResult {
    #[serde(default, deserialize_with = "super::nullable")]
    modpacks: Vec<SearchPack>,
}

#[derive(Deserialize)]
struct SearchPack {
    slug: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Details {
    name: String,
    display_name: String,
    #[serde(default)]
    user: Option<String>,
    /// The pack's zip, for packs without Solder.
    #[serde(default)]
    url: Option<String>,
    #[serde(default)]
    platform_url: Option<String>,
    #[serde(default)]
    minecraft: Option<String>,
    #[serde(default, deserialize_with = "super::nullable")]
    installs: u64,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    version: Option<String>,
    #[serde(default)]
    icon: Option<Image>,
    #[serde(default)]
    solder: Option<String>,
    #[serde(default)]
    background: Option<Image>,
    /// The pack's news: "Updated to version 1.1.1" and the like, newest first.
    #[serde(default, deserialize_with = "super::nullable")]
    feed: Vec<FeedItem>,
}

#[derive(Deserialize, Debug)]
struct FeedItem {
    #[serde(default)]
    user: Option<String>,
    #[serde(default, deserialize_with = "super::nullable")]
    date: u64,
    #[serde(default, deserialize_with = "super::nullable")]
    content: String,
    #[serde(default)]
    url: Option<String>,
}

#[derive(Deserialize, Debug)]
struct Image {
    url: Option<String>,
}

#[derive(Deserialize, Debug)]
pub(crate) struct SolderPack {
    #[serde(default, deserialize_with = "super::nullable")]
    builds: Vec<String>,
    #[serde(default)]
    recommended: Option<String>,
    #[serde(default)]
    latest: Option<String>,
}

#[derive(Deserialize, Debug)]
pub(crate) struct SolderBuild {
    minecraft: String,
    #[serde(default)]
    forge: Option<String>,
    #[serde(default)]
    memory: Option<serde_json::Value>,
    #[serde(default, deserialize_with = "super::nullable")]
    mods: Vec<SolderMod>,
}

#[derive(Deserialize, Debug, Clone)]
struct SolderMod {
    name: String,
    #[serde(default)]
    md5: Option<String>,
    url: String,
}

async fn details(net: &Net, slug: &str) -> Result<Details> {
    net.json(&format!(
        "{API}/modpack/{}?build={BUILD}",
        super::encode(slug)
    ))
    .await
    .context("looking up the pack on Technic")
}

pub async fn search(net: &Net, query: &str) -> Result<Vec<Hit>> {
    let url = if query.is_empty() {
        format!("{API}/trending?build={BUILD}")
    } else {
        format!("{API}/search?build={BUILD}&q={}", super::encode(query))
    };
    let found: SearchResult = net.json(&url).await?;
    let packs: Vec<Option<Details>> = stream::iter(found.modpacks.into_iter().take(24))
        .map(|p| async move { details(net, &p.slug).await.ok() })
        .buffered(8)
        .collect()
        .await;
    Ok(packs.into_iter().flatten().map(hit).collect())
}

pub(crate) fn hit(d: Details) -> Hit {
    Hit {
        provider: Provider::Technic,
        id: d.name,
        title: d.display_name,
        description: d.description.unwrap_or_default(),
        icon_url: d.icon.and_then(|i| i.url),
        downloads: d.installs,
        game_versions: d.minecraft.into_iter().collect(),
        author: d.user,
        url: d.platform_url,
    }
}

/// A pack's page for Discover. Technic has no gallery or per-build changelog: the background
/// art stands in for the one, the pack's news feed for the other.
pub async fn details_page(net: &Net, slug: &str) -> Result<discover::Details> {
    Ok(details_of(details(net, slug).await?))
}

pub(crate) fn details_of(d: Details) -> discover::Details {
    let picture = |i: &Option<Image>, title: &str| {
        let url = discover::https(i.as_ref()?.url.as_deref())?;
        Some(discover::Image {
            url,
            thumb: None,
            title: Some(title.to_string()),
            description: None,
        })
    };
    let gallery = [picture(&d.background, "Background")]
        .into_iter()
        .flatten()
        .collect();
    let changelog = (!d.feed.is_empty()).then(|| {
        d.feed
            .iter()
            .map(|f| {
                let when = discover::date(f.date);
                let what = f.content.trim().replace('\n', " ");
                let by = f
                    .user
                    .as_deref()
                    .map(|u| format!(" ({u})"))
                    .unwrap_or_default();
                match discover::https(f.url.as_deref()) {
                    Some(url) => format!("- **{when}**: [{what}]({url}){by}"),
                    None => format!("- **{when}**: {what}{by}"),
                }
            })
            .collect::<Vec<_>>()
            .join("\n")
    });
    let links = Links {
        page: discover::https(d.platform_url.as_deref()),
        ..Links::default()
    };
    discover::Details {
        provider: Provider::Technic,
        kind: Kind::Modpack,
        id: d.name.clone(),
        title: d.display_name.clone(),
        summary: d.description.clone().unwrap_or_default(),
        body: d.description.clone().unwrap_or_default(),
        icon_url: d.icon.as_ref().and_then(|i| i.url.clone()),
        authors: d.user.clone().into_iter().collect(),
        downloads: d.installs,
        updated: d.feed.first().map(|f| f.date).filter(|&t| t > 0),
        game_versions: d.minecraft.clone().into_iter().collect(),
        loaders: Vec::new(),
        categories: Vec::new(),
        gallery,
        links,
        changelog,
    }
}

/// Solder's address, which must be https (its hashes are what Swoop checks against).
fn solder_base(d: &Details) -> Result<Option<String>> {
    match d.solder.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        None => Ok(None),
        Some(s) if s.starts_with("https://") => Ok(Some(format!("{}/", s.trim_end_matches('/')))),
        Some(s) => {
            bail!("this pack's server ({s}) isn't on https, so Swoop can't check its files")
        }
    }
}

pub async fn versions(net: &Net, slug: &str) -> Result<Vec<Version>> {
    let d = details(net, slug).await?;
    match solder_base(&d)? {
        Some(base) => {
            let s: SolderPack = net
                .json(&format!("{base}modpack/{}", super::encode(slug)))
                .await?;
            Ok(solder_versions(&s, d.minecraft.as_deref()))
        }
        None => Ok(vec![Version {
            id: d.version.clone().unwrap_or_else(|| "1".into()),
            name: d.version.clone().unwrap_or_else(|| "Current".into()),
            game: d.minecraft.clone(),
            loader: None,
            stable: true,
            released: None,
        }]),
    }
}

/// Builds newest first; the recommended one is the stable one (updates move to it).
pub(crate) fn solder_versions(s: &SolderPack, game: Option<&str>) -> Vec<Version> {
    s.builds
        .iter()
        .rev()
        .map(|b| {
            let recommended = s.recommended.as_deref() == Some(b.as_str());
            Version {
                id: b.clone(),
                name: match (recommended, s.latest.as_deref() == Some(b.as_str())) {
                    (true, _) => format!("{b} (recommended)"),
                    (false, true) => format!("{b} (latest)"),
                    _ => b.clone(),
                },
                // The platform's Minecraft version is the recommended build's.
                game: recommended.then(|| game.map(String::from)).flatten(),
                loader: None,
                stable: recommended,
                released: None,
            }
        })
        .collect()
}

pub async fn resolve(
    net: &Net,
    dirs: &Dirs,
    slug: &str,
    version: &str,
    report: &Reporter,
) -> Result<Resolved> {
    let d = details(net, slug).await?;
    let stage = super::staging(dirs, Provider::Technic, &format!("{slug}:{version}"));
    let _ = std::fs::remove_dir_all(&stage);
    let (game, solder_forge, memory, archives, pack_id) = match solder_base(&d)? {
        Some(base) => {
            let b: SolderBuild = net
                .json(&format!(
                    "{base}modpack/{}/{}",
                    super::encode(slug),
                    super::encode(version)
                ))
                .await
                .context("reading the pack's build")?;
            let memory = b
                .memory
                .as_ref()
                .and_then(|m| m.as_u64().or_else(|| m.as_str()?.parse().ok()))
                .map(|m| m as u32);
            (
                b.minecraft.clone(),
                b.forge.clone(),
                memory,
                b.mods.clone(),
                format!("technic:{slug}:{version}"),
            )
        }
        None => {
            let url = d.url.clone().context("this Technic pack has no download")?;
            let game = d
                .minecraft
                .clone()
                .context("the pack doesn't say its Minecraft version")?;
            let id = format!(
                "technic:{slug}:{version}:{}",
                crate::net::sha1_hex(url.as_bytes())
            );
            let one = SolderMod {
                name: slug.to_string(),
                md5: None,
                url,
            };
            (game, None, None, vec![one], id)
        }
    };

    report(Event::Stage(format!("Downloading {}", d.display_name)));
    let total = archives.len();
    let done = Arc::new(AtomicUsize::new(0));
    report(Event::Progress { done: 0, total });
    let unpacked: Vec<Result<Part>> = stream::iter(archives.into_iter().enumerate())
        .map(|(i, m)| {
            let (stage, done, report) = (stage.clone(), done.clone(), report.clone());
            async move {
                let bytes =
                    super::cached_download(net, dirs, &m.url, m.md5.as_deref(), None).await?;
                // Its number, not its name: the pack's author picks the name.
                let folder = i.to_string();
                let to = stage.join(&folder);
                let files =
                    tokio::task::spawn_blocking(move || super::unpack(&bytes, &to)).await??;
                let n = done.fetch_add(1, Ordering::Relaxed) + 1;
                report(Event::Progress { done: n, total });
                Ok(Part {
                    name: m.name,
                    folder,
                    files,
                })
            }
        })
        .buffer_unordered(8)
        .collect()
        .await;
    let mut parts = Vec::new();
    for r in unpacked {
        parts.push(r?);
    }
    parts.sort_by(|a, b| (&a.name, &a.files).cmp(&(&b.name, &b.files)));

    // Which loader: bin/version.json, else the Forge jar's own version.json, else Solder's.
    let mut found = None;
    for Part { folder, files, .. } in &parts {
        let root = stage.join(folder);
        if files.iter().any(|f| f == "bin/version.json")
            && let Some(l) = std::fs::read(root.join("bin/version.json"))
                .ok()
                .and_then(|b| serde_json::from_slice(&b).ok())
                .and_then(|j| super::loader_from_version_json(&j, &game))
        {
            found = Some(l);
        } else if found.is_none()
            && files.iter().any(|f| f == "bin/modpack.jar")
            && let Some(build) = forge_in_jar(&root.join("bin/modpack.jar"), &game)
        {
            found = Some((Loader::Forge, build));
        }
    }
    let loader = match found {
        Some((Loader::Forge, build)) => super::loader_for(net, &game, "forge", &build).await?,
        Some(other) => Some(other),
        None => match solder_forge.as_deref() {
            Some(f) if !f.is_empty() => super::loader_for(net, &game, "forge", f).await?,
            _ => None,
        },
    };

    let files = pack_files(&stage, &parts)?;
    let pack = Pack::from_parts(
        &pack_id,
        &d.display_name,
        version,
        Some(game),
        loader,
        files,
        Vec::new(),
        Vec::new(),
    )?;
    Ok(Resolved {
        pack,
        manual: Vec::new(),
        link: Some(ModpackLink {
            provider: Some(Provider::Technic.slug().into()),
            project_id: slug.to_string(),
            version_id: version.to_string(),
            title: d.display_name.clone(),
            version_number: version.to_string(),
        }),
        notes: Vec::new(),
        memory_mb: memory,
    })
}

/// One of the pack's archives, unpacked.
pub(crate) struct Part {
    /// Its Solder name.
    name: String,
    /// Where it is in the staging folder.
    folder: String,
    files: Vec<String>,
}

/// Every unpacked file but `bin/` (the loader, installed Swoop's way), as pack files; a later
/// archive's copy of a path wins. A mod whose zip holds one jar in `mods/` is known by its
/// Solder name across builds, so turning it off survives updates.
pub(crate) fn pack_files(stage: &Path, parts: &[Part]) -> Result<Vec<PackFile>> {
    let mut by_path: BTreeMap<String, PackFile> = BTreeMap::new();
    for Part {
        name,
        folder,
        files,
    } in parts
    {
        let keep: Vec<String> = files
            .iter()
            .filter(|f| !f.starts_with("bin/") && !f.ends_with(".DS_Store"))
            .cloned()
            .collect();
        let jars = keep
            .iter()
            .filter(|f| f.starts_with("mods/") && f.ends_with(".jar"))
            .count();
        for mut f in super::staged_files(&stage.join(folder), &keep, "")? {
            if jars == 1 && f.path.starts_with("mods/") && f.path.ends_with(".jar") {
                f.id = Some(format!("technic:{name}"));
            }
            by_path.insert(f.path.clone(), f);
        }
    }
    Ok(by_path.into_values().collect())
}

/// The Forge build inside a Technic `modpack.jar`: its `version.json` id
/// ("1.12.2-forge-14.23.5.2860", "1.7.10-Forge10.13.4.1614-1.7.10"), else Forge's
/// `forgeversion.properties` (older jars).
fn forge_in_jar(jar: &Path, game: &str) -> Option<String> {
    let mut zip = zip::ZipArchive::new(std::fs::File::open(jar).ok()?).ok()?;
    if let Ok(entry) = zip.by_name("version.json") {
        let mut buf = Vec::new();
        entry.take(4 * 1024 * 1024).read_to_end(&mut buf).ok()?;
        let json: serde_json::Value = serde_json::from_slice(&buf).ok()?;
        if let Some(id) = json.get("id").and_then(|i| i.as_str())
            && let Some(build) = crate::forge::forge_build_number(game, id)
        {
            return Some(build);
        }
    }
    let entry = zip.by_name("forgeversion.properties").ok()?;
    let mut text = String::new();
    entry.take(64 * 1024).read_to_string(&mut text).ok()?;
    forge_from_properties(&text)
}

/// `forge.major.number=10` … `forge.build.number=1614` → "10.13.4.1614".
fn forge_from_properties(text: &str) -> Option<String> {
    let get = |k: &str| {
        text.lines()
            .find_map(|l| l.trim().strip_prefix(k)?.trim().strip_prefix('='))
            .map(|v| v.trim().to_string())
    };
    Some(format!(
        "{}.{}.{}.{}",
        get("forge.major.number")?,
        get("forge.minor.number")?,
        get("forge.revision.number")?,
        get("forge.build.number")?
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    const DETAILS: &str = r#"{"id":1935271,"name":"tekkit-2","displayName":"Tekkit 2","user":"sct","url":null,
      "platformUrl":"https://www.technicpack.net/modpack/tekkit-2.1935271","minecraft":"1.12.2","installs":553222,
      "description":"The world is yours","version":"1.2.6","icon":{"url":"https://cdn.technicpack.net/a.png"},
      "solder":"https://solder.technicpack.net/api/"}"#;

    #[test]
    fn reads_a_page_for_discover() {
        // Recorded from api.technicpack.net (the feed trimmed to three).
        let d: Details =
            serde_json::from_str(include_str!("../data/discover/technic-pack.json")).unwrap();
        let p = details_of(d);
        assert_eq!(
            (p.id.as_str(), p.title.as_str()),
            ("tekkit-legends", "Tekkit Legends")
        );
        assert_eq!(p.authors, ["CanVox"]);
        assert_eq!(p.downloads, 4_863_219);
        assert_eq!(p.game_versions, ["1.4.7"]);
        assert_eq!(p.gallery.len(), 1);
        assert!(p.gallery[0].url.contains("pack-backgrounds"));
        assert_eq!(
            p.links.page.as_deref(),
            Some("https://www.technicpack.net/modpack/tekkit-legends.735902")
        );
        let log = p.changelog.unwrap();
        assert!(log.starts_with("- **2015-12-19**: [Updated to version 1.1.1](https://"));
        assert_eq!(log.lines().count(), 3);
        assert_eq!(p.updated, Some(1_450_491_810));
    }

    #[test]
    fn reads_details_and_builds() {
        let d: Details = serde_json::from_str(DETAILS).unwrap();
        assert_eq!(
            solder_base(&d).unwrap().as_deref(),
            Some("https://solder.technicpack.net/api/")
        );
        let h = hit(d);
        assert_eq!((h.id.as_str(), h.title.as_str()), ("tekkit-2", "Tekkit 2"));
        assert_eq!(h.game_versions, ["1.12.2"]);
        let s: SolderPack = serde_json::from_str(
            r#"{"name":"tekkit-2","builds":["1.0.0","1.2.5","1.2.6","1.3.0-dev"],"recommended":"1.2.6","latest":"1.3.0-dev"}"#,
        )
        .unwrap();
        let v = solder_versions(&s, Some("1.12.2"));
        assert_eq!(v[0].id, "1.3.0-dev");
        assert_eq!(v[0].name, "1.3.0-dev (latest)");
        assert!(v[1].stable && v[1].game.as_deref() == Some("1.12.2"));
        assert_eq!(
            super::super::update_target(&v, "1.2.5").unwrap().id,
            "1.2.6"
        );
        let b: SolderBuild = serde_json::from_str(
            r#"{"minecraft":"1.12.2","forge":null,"java":"1.8","memory":3072,"mods":[
              {"name":"forge","version":"14.23.5.2860","md5":"945112aac6e0d70201f2af65f2a933d1","url":"https://mirror-mods.technicpack.net/mods/forge/forge-14.23.5.2860.zip","filesize":4572839}]}"#,
        )
        .unwrap();
        assert_eq!(b.mods[0].name, "forge");
        let insecure: Details = serde_json::from_str(
            &DETAILS.replace("https://solder.technicpack.net", "http://solder.example"),
        )
        .unwrap();
        assert!(solder_base(&insecure).is_err());
    }

    #[test]
    fn skips_bin_and_names_mods() {
        let stage = std::env::temp_dir().join(format!("swoop-technic-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&stage);
        for (part, file) in [
            ("forge", "bin/modpack.jar"),
            ("jei", "mods/jei-4.16.jar"),
            ("configs", "config/a.cfg"),
            ("configs2", "config/a.cfg"),
        ] {
            crate::net::write_atomic(&stage.join(part).join(file), part.as_bytes()).unwrap();
        }
        let parts: Vec<Part> = [
            ("configs", "config/a.cfg"),
            ("configs2", "config/a.cfg"),
            ("forge", "bin/modpack.jar"),
            ("jei", "mods/jei-4.16.jar"),
        ]
        .iter()
        .map(|(p, f)| Part {
            name: p.to_string(),
            folder: p.to_string(),
            files: vec![f.to_string()],
        })
        .collect();
        let files = pack_files(&stage, &parts).unwrap();
        let paths: Vec<&str> = files.iter().map(|f| f.path.as_str()).collect();
        assert_eq!(paths, ["config/a.cfg", "mods/jei-4.16.jar"]);
        assert_eq!(
            files[0].sha1.as_deref(),
            Some(crate::net::sha1_hex(b"configs2").as_str()),
            "the later archive wins"
        );
        assert_eq!(files[1].id.as_deref(), Some("technic:jei"));
        let _ = std::fs::remove_dir_all(&stage);
    }

    #[test]
    fn a_mods_name_is_never_a_folder() {
        let stage = std::env::temp_dir().join(format!("swoop-technic-name-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&stage);
        crate::net::write_atomic(&stage.join("0/mods/a.jar"), b"a").unwrap();
        let parts = [Part {
            name: "../../evil".into(),
            folder: "0".into(),
            files: vec!["mods/a.jar".into()],
        }];
        let files = pack_files(&stage, &parts).unwrap();
        assert_eq!(files[0].path, "mods/a.jar");
        assert!(files[0].staged.as_ref().unwrap().starts_with(&stage));
        assert_eq!(files[0].id.as_deref(), Some("technic:../../evil"));
        let _ = std::fs::remove_dir_all(&stage);
    }

    #[test]
    fn forge_properties() {
        let text = "forge.major.number=10\nforge.minor.number=13\nforge.revision.number=4\nforge.build.number=1614\n";
        assert_eq!(forge_from_properties(text).as_deref(), Some("10.13.4.1614"));
        assert_eq!(forge_from_properties("x=1"), None);
    }
}
