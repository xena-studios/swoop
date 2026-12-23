//! ATLauncher modpacks, from ATLauncher's public pack data: one list of packs, and a
//! `Configs.json` per version naming its loader and mods (on ATLauncher's CDN, a direct URL,
//! or "download in your browser"). The version's `Configs.zip` holds its settings.
//!
//! Optional mods follow the pack's defaults: the ones it selects are on, the rest are
//! installed turned off, so the player can turn them on later in the Content tab.

use super::{Hit, ManualFile, Provider, Resolved, Version};
use crate::content::Kind;
use crate::discover;
use crate::mrpack::{Overrides, Pack, PackFile};
use crate::profile::ModpackLink;
use crate::{Dirs, Event, Net, Reporter};
use anyhow::{Context, Result, bail};
use serde::Deserialize;

const CDN: &str = "https://download.nodecdn.net/containers/atl";

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PackEntry {
    id: u64,
    #[serde(default, deserialize_with = "super::nullable")]
    position: u64,
    name: String,
    #[serde(rename = "type", default, deserialize_with = "super::nullable")]
    kind: String,
    #[serde(default, deserialize_with = "super::nullable")]
    versions: Vec<PackVersion>,
    #[serde(default, deserialize_with = "super::nullable")]
    description: String,
    #[serde(default, rename = "websiteURL")]
    website_url: Option<String>,
    #[serde(default, rename = "discordInviteURL")]
    discord_url: Option<String>,
    #[serde(default, rename = "supportURL")]
    support_url: Option<String>,
}

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
struct PackVersion {
    version: String,
    minecraft: String,
    #[serde(default, deserialize_with = "super::nullable")]
    is_recommended: bool,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Configs {
    version: String,
    minecraft: String,
    #[serde(default)]
    memory: Option<u32>,
    #[serde(default)]
    loader: Option<LoaderInfo>,
    #[serde(default, deserialize_with = "super::nullable")]
    mods: Vec<Mod>,
    #[serde(default)]
    configs: Option<ConfigsZip>,
    #[serde(default, deserialize_with = "super::nullable")]
    no_configs: bool,
}

#[derive(Deserialize, Debug)]
struct LoaderInfo {
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    metadata: serde_json::Value,
}

#[derive(Deserialize, Debug)]
struct ConfigsZip {
    sha1: Option<String>,
}

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Mod {
    name: String,
    #[serde(default, deserialize_with = "super::nullable")]
    url: String,
    #[serde(default, deserialize_with = "super::nullable")]
    file: String,
    #[serde(default, deserialize_with = "super::nullable")]
    download: String,
    #[serde(default)]
    md5: Option<String>,
    #[serde(default)]
    sha1: Option<String>,
    #[serde(default)]
    filesize: Option<u64>,
    #[serde(rename = "type", default, deserialize_with = "super::nullable")]
    kind: String,
    #[serde(default = "yes")]
    client: bool,
    #[serde(default, deserialize_with = "super::nullable")]
    optional: bool,
    #[serde(default, deserialize_with = "super::nullable")]
    selected: bool,
    #[serde(default)]
    extract_to: Option<String>,
    #[serde(default, rename = "curse_id")]
    curse_id: Option<u64>,
    #[serde(default, rename = "modrinth_project")]
    modrinth_project: Option<String>,
    #[serde(default)]
    website: Option<String>,
}

fn yes() -> bool {
    true
}

/// ATLauncher's folder name for a pack: its name without anything but letters and digits.
pub fn safe_name(name: &str) -> String {
    name.chars().filter(char::is_ascii_alphanumeric).collect()
}

async fn packs(net: &Net, dirs: &Dirs) -> Result<Vec<PackEntry>> {
    let cache = dirs.root.join("cache").join("atlauncher-packs.json");
    let all: Vec<PackEntry> = net
        .json_cached(&format!("{CDN}/launcher/json/packsnew.json"), &cache, None)
        .await
        .context("reading ATLauncher's pack list")?;
    Ok(all)
}

fn listed(p: &PackEntry) -> bool {
    p.kind == "public" && !p.versions.is_empty()
}

pub async fn search(net: &Net, dirs: &Dirs, query: &str) -> Result<Vec<Hit>> {
    Ok(find(packs(net, dirs).await?, query))
}

/// Public packs matching `query` (in the name, else the description), in ATLauncher's order.
pub(crate) fn find(all: Vec<PackEntry>, query: &str) -> Vec<Hit> {
    matching(all, query).iter().take(24).map(hit).collect()
}

fn matching(mut all: Vec<PackEntry>, query: &str) -> Vec<PackEntry> {
    let q = query.to_lowercase();
    all.retain(listed);
    all.sort_by_key(|p| p.position);
    let named = |p: &PackEntry| p.name.to_lowercase().contains(&q);
    let (mut out, rest): (Vec<PackEntry>, Vec<PackEntry>) = all.into_iter().partition(named);
    out.extend(
        rest.into_iter()
            .filter(|p| p.description.to_lowercase().contains(&q)),
    );
    out
}

/// The whole pack list (cached on disk), for Discover to page through.
pub(crate) async fn all_packs(net: &Net, dirs: &Dirs) -> Result<Vec<PackEntry>> {
    packs(net, dirs).await
}

/// One page of the packs matching `query`, optionally only those with a version for `game`.
pub(crate) fn discover_page(
    all: Vec<PackEntry>,
    query: &str,
    game: Option<&str>,
    offset: u32,
    limit: u32,
) -> discover::Page {
    let found: Vec<PackEntry> = matching(all, query)
        .into_iter()
        .filter(|p| game.is_none_or(|g| p.versions.iter().any(|v| v.minecraft == g)))
        .collect();
    discover::Page {
        total: found.len() as u32,
        hits: found
            .iter()
            .skip(offset as usize)
            .take(limit as usize)
            .map(|p| discover::Hit::from_pack(hit(p)))
            .collect(),
        offset,
    }
}

/// A pack's page for Discover: ATLauncher has a description and links, no gallery.
pub async fn details(net: &Net, dirs: &Dirs, id: &str) -> Result<discover::Details> {
    Ok(details_of(&entry(net, dirs, id).await?))
}

pub(crate) fn details_of(p: &PackEntry) -> discover::Details {
    let h = hit(p);
    let website = discover::https(p.website_url.as_deref());
    discover::Details {
        provider: Provider::Atlauncher,
        id: h.id,
        kind: Kind::Modpack,
        title: h.title,
        summary: String::new(),
        body: p.description.clone(),
        icon_url: h.icon_url,
        authors: Vec::new(),
        downloads: 0,
        updated: None,
        game_versions: h.game_versions,
        loaders: Vec::new(),
        categories: Vec::new(),
        gallery: Vec::new(),
        links: discover::Links {
            page: Some(format!(
                "https://atlauncher.com/pack/{}",
                safe_name(&p.name)
            )),
            discord: discover::https(p.discord_url.as_deref()),
            issues: discover::https(p.support_url.as_deref()),
            other: website
                .map(|url| discover::Link {
                    label: "Website".into(),
                    url,
                })
                .into_iter()
                .collect(),
            ..Default::default()
        },
        changelog: None,
    }
}

fn hit(p: &PackEntry) -> Hit {
    let mut games: Vec<String> = Vec::new();
    for v in &p.versions {
        if !games.contains(&v.minecraft) {
            games.push(v.minecraft.clone());
        }
    }
    Hit {
        provider: Provider::Atlauncher,
        id: p.id.to_string(),
        title: p.name.clone(),
        description: p.description.clone(),
        icon_url: Some(format!(
            "{CDN}/launcher/images/{}.png",
            safe_name(&p.name).to_lowercase()
        )),
        downloads: 0,
        game_versions: games,
        author: None,
        url: p.website_url.clone().filter(|u| u.starts_with("https://")),
    }
}

async fn entry(net: &Net, dirs: &Dirs, id: &str) -> Result<PackEntry> {
    packs(net, dirs)
        .await?
        .into_iter()
        .find(|p| p.id.to_string() == id && listed(p))
        .with_context(|| format!("ATLauncher has no pack {id}"))
}

pub async fn versions(net: &Net, dirs: &Dirs, id: &str) -> Result<Vec<Version>> {
    Ok(pack_versions(&entry(net, dirs, id).await?))
}

fn pack_versions(p: &PackEntry) -> Vec<Version> {
    p.versions
        .iter()
        .map(|v| Version {
            id: v.version.clone(),
            name: v.version.clone(),
            game: Some(v.minecraft.clone()),
            loader: None,
            stable: v.is_recommended,
            released: None,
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
    let p = entry(net, dirs, id).await?;
    let safe = safe_name(&p.name);
    let base = format!("{CDN}/packs/{safe}/versions/{}", super::encode(version));
    let c: Configs = net
        .json(&format!("{base}/Configs.json"))
        .await
        .context("reading the pack version")?;
    let loader = match &c.loader {
        Some(l) => {
            let v = |k: &str| l.metadata.get(k).and_then(|v| v.as_str()).unwrap_or("");
            let version = match l.kind.as_str() {
                "forge" | "neoforge" => v("version"),
                _ => v("loader"),
            };
            super::loader_for(net, &c.minecraft, &l.kind, version).await?
        }
        // Older packs ship Forge as a "forge" file instead.
        None => match c.mods.iter().find(|m| m.kind == "forge") {
            Some(f) => super::loader_for(net, &c.minecraft, "forge", &f.file).await?,
            None => None,
        },
    };

    let plan = plan(&c)?;
    // Archives ("extract") are unpacked first, then go in like any other file.
    let stage = super::staging(dirs, Provider::Atlauncher, &format!("{id}:{version}"));
    let _ = std::fs::remove_dir_all(&stage);
    let mut files = plan.files;
    for (i, (m, folder)) in plan.extract.iter().enumerate() {
        report(Event::Stage(format!("Downloading {}", m.name)));
        let bytes =
            super::cached_download(net, dirs, &url_of(m)?, m.md5.as_deref(), m.sha1.as_deref())
                .await?;
        let to = stage.join(i.to_string());
        let rels = super::unpack(&bytes, &to)?;
        files.extend(super::staged_files(&to, &rels, folder)?);
    }
    let mut overrides = Vec::new();
    if !c.no_configs
        && let Some(z) = &c.configs
    {
        let bytes = super::cached_download(
            net,
            dirs,
            &format!("{base}/Configs.zip"),
            None,
            z.sha1.as_deref(),
        )
        .await?;
        overrides.push(Overrides {
            bytes: std::sync::Arc::new(bytes),
            prefixes: vec![String::new()],
        });
    }
    let keep = super::keep_of(&plan.manual);
    let pack = Pack::from_parts(
        &format!("atlauncher:{id}:{version}"),
        &p.name,
        &c.version,
        Some(c.minecraft.clone()),
        loader,
        files,
        overrides,
        keep,
    )?;
    Ok(Resolved {
        pack,
        manual: plan.manual,
        link: Some(ModpackLink {
            provider: Some(Provider::Atlauncher.slug().into()),
            project_id: id.to_string(),
            version_id: version.to_string(),
            title: p.name.clone(),
            version_number: c.version.clone(),
        }),
        notes: plan.notes,
        memory_mb: c.memory,
    })
}

fn url_of(m: &Mod) -> Result<String> {
    Ok(match m.download.as_str() {
        "server" => format!("{CDN}/{}", m.url.trim_start_matches('/')),
        "direct" => m.url.clone(),
        other => bail!("{} downloads from \"{other}\"", m.name),
    })
}

/// Where a file of each ATLauncher type goes (relative folder, with a trailing `/`), or None
/// for types Swoop leaves out (Forge itself, jar mods and the like).
fn folder_for(kind: &str, game: &str) -> Option<String> {
    Some(match kind {
        "mods" => "mods/".into(),
        "dependency" => format!("mods/{game}/"),
        "coremods" => "coremods/".into(),
        "ic2lib" => "mods/ic2/".into(),
        "denlib" => "mods/denlib/".into(),
        "flan" => "Flan/".into(),
        "plugins" => "plugins/".into(),
        "resourcepack" | "texturepack" => "resourcepacks/".into(),
        "shaderpack" => "shaderpacks/".into(),
        "root" => String::new(),
        _ => return None,
    })
}

fn extract_folder(to: Option<&str>, game: &str) -> String {
    match to.unwrap_or("root") {
        "root" => String::new(),
        "mods" => "mods/".into(),
        "coremods" => "coremods/".into(),
        "resourcepacks" | "texturepacks" => "resourcepacks/".into(),
        "shaderpacks" => "shaderpacks/".into(),
        "dependency" => format!("mods/{game}/"),
        _ => String::new(),
    }
}

pub(crate) struct Plan {
    files: Vec<PackFile>,
    /// Archives to unpack, and the folder they unpack into.
    extract: Vec<(Mod, String)>,
    manual: Vec<ManualFile>,
    notes: Vec<String>,
}

/// Pure: which of a version's mods go in, where, and how.
pub(crate) fn plan(c: &Configs) -> Result<Plan> {
    let mut files = Vec::new();
    let mut extract = Vec::new();
    let mut manual = Vec::new();
    let mut skipped = Vec::new();
    let mut off = 0;
    for m in &c.mods {
        if !m.client || m.kind == "forge" {
            continue;
        }
        let on = !m.optional || m.selected;
        let id = match (&m.modrinth_project, m.curse_id) {
            (Some(p), _) => format!("modrinth:{p}"),
            (None, Some(c)) => format!("curseforge:{c}"),
            _ => format!("atlauncher:{}", m.name),
        };
        if m.kind == "extract" {
            if on {
                extract.push((
                    m.clone(),
                    extract_folder(m.extract_to.as_deref(), &c.minecraft),
                ));
            }
            continue;
        }
        let Some(folder) = folder_for(&m.kind, &c.minecraft) else {
            skipped.push(m.name.clone());
            continue;
        };
        if m.file.is_empty() || m.file.contains(['/', '\\']) || m.file == ".." {
            bail!("{} has a bad file name", m.name);
        }
        let path = format!("{folder}{}", m.file);
        // Only mods can be turned off in the Content tab; other optional files stay out.
        if !on && folder != "mods/" {
            continue;
        }
        if m.download == "browser" {
            if on {
                manual.push(ManualFile {
                    path,
                    name: m.name.clone(),
                    file_name: Some(m.file.clone()),
                    url: m
                        .website
                        .clone()
                        .filter(|w| w.starts_with("https://"))
                        .unwrap_or_else(|| m.url.clone()),
                    sha1: m.sha1.clone().map(|s| s.to_ascii_lowercase()),
                    md5: m.md5.clone().map(|s| s.to_ascii_lowercase()),
                    id,
                });
            }
            continue;
        }
        if m.md5.is_none() && m.sha1.is_none() {
            bail!("{} has no checksum", m.name);
        }
        off += usize::from(!on);
        files.push(PackFile {
            path,
            url: url_of(m)?,
            sha1: m.sha1.clone().map(|s| s.to_ascii_lowercase()),
            md5: m.md5.clone().map(|s| s.to_ascii_lowercase()),
            size: m.filesize.filter(|s| *s > 0),
            id: Some(id),
            disabled: !on,
            ..Default::default()
        });
    }
    let mut notes = Vec::new();
    if off > 0 {
        notes.push(format!(
            "{off} optional mods are installed turned off; turn them on in the Content tab."
        ));
    }
    if !skipped.is_empty() {
        notes.push(format!(
            "Left out (Swoop can't install these kinds of files): {}.",
            skipped.join(", ")
        ));
    }
    Ok(Plan {
        files,
        extract,
        manual,
        notes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const CONFIGS: &str = r#"{"version":"2.4.1","minecraft":"1.7.10","memory":1024,
      "configs":{"filesize":281034,"sha1":"c6d2f0bb6615432adce81b22f146be5a52258af0"},
      "mods":[
        {"name":"Minecraft Forge","url":"packs/SkyFactory/files/SF2/mods/forge-1.7.10-10.13.3.1395-1710ls-universal.jar","file":"forge-1.7.10-10.13.3.1395-1710ls-universal.jar","download":"server","type":"forge","md5":"d82784dd3964a7f954565d888498b08d"},
        {"name":"CodeChickenLib","url":"packs/SkyFactory/files/SF2/mods/1.7.10/CodeChickenLib.jar","file":"CodeChickenLib.jar","download":"server","type":"dependency","md5":"00668585a64b4eb9f6b23e0a846f7f61","filesize":10},
        {"name":"JourneyMap","url":"https://edge.forgecdn.net/files/2916/002/journeymap.jar","file":"journeymap.jar","download":"direct","type":"mods","md5":"8160B970FC14CFF30DFF2785BB9F964C","curse_id":32274,"optional":true,"selected":false},
        {"name":"Waila","url":"packs/x/Waila.jar","file":"Waila.jar","download":"server","type":"mods","md5":"aa","optional":true,"selected":true},
        {"name":"Server thing","url":"packs/x/s.jar","file":"s.jar","download":"server","type":"mods","md5":"bb","client":false},
        {"name":"Configs","url":"packs/x/extra.zip","file":"extra.zip","download":"server","type":"extract","extractTo":"root","md5":"cc"},
        {"name":"Optifine","url":"https://optifine.net/adloadx?f=OptiFine.jar","file":"OptiFine.jar","download":"browser","type":"mods","md5":"dd","website":"https://optifine.net/downloads"},
        {"name":"Old jar mod","url":"packs/x/j.zip","file":"j.zip","download":"server","type":"jar","md5":"ee"}
      ]}"#;

    #[test]
    fn pages_and_details_for_discover() {
        // Recorded from ATLauncher's packsnew.json (one pack, versions trimmed).
        let all: Vec<PackEntry> =
            serde_json::from_str(include_str!("../data/discover/atlauncher-packs.json")).unwrap();
        let page = discover_page(all.clone(), "", None, 0, 20);
        assert_eq!(page.total, 1);
        assert_eq!(page.hits[0].title, "Resonant Rise");
        assert_eq!(page.hits[0].kind, Kind::Modpack);
        assert_eq!(
            discover_page(all.clone(), "", Some("1.7.10"), 0, 20).total,
            0
        );
        assert_eq!(
            discover_page(all.clone(), "", Some("1.12.2"), 0, 20).total,
            1
        );
        assert!(discover_page(all.clone(), "", None, 1, 20).hits.is_empty());
        let d = details_of(&all[0]);
        assert!(d.body.starts_with("Join the Resonant Rise Discord"));
        assert_eq!(
            d.links.page.as_deref(),
            Some("https://atlauncher.com/pack/ResonantRise")
        );
        assert!(d.links.discord.as_deref().unwrap().starts_with("https://"));
        assert_eq!(d.game_versions, ["1.12.2"]);
    }

    #[test]
    fn follows_the_packs_defaults() {
        let c: Configs = serde_json::from_str(CONFIGS).unwrap();
        let p = plan(&c).unwrap();
        let files: Vec<(&str, bool)> = p
            .files
            .iter()
            .map(|f| (f.path.as_str(), f.disabled))
            .collect();
        assert_eq!(
            files,
            [
                ("mods/1.7.10/CodeChickenLib.jar", false),
                ("mods/journeymap.jar", true),
                ("mods/Waila.jar", false),
            ]
        );
        assert_eq!(
            p.files[0].url,
            "https://download.nodecdn.net/containers/atl/packs/SkyFactory/files/SF2/mods/1.7.10/CodeChickenLib.jar"
        );
        assert_eq!(
            p.files[1].md5.as_deref(),
            Some("8160b970fc14cff30dff2785bb9f964c")
        );
        assert_eq!(p.files[1].id.as_deref(), Some("curseforge:32274"));
        assert_eq!(p.extract.len(), 1);
        assert_eq!(p.extract[0].1, "");
        assert_eq!(p.manual.len(), 1);
        assert_eq!(p.manual[0].url, "https://optifine.net/downloads");
        assert!(p.notes.iter().any(|n| n.contains("1 optional mods")));
        assert!(p.notes.iter().any(|n| n.contains("Old jar mod")));
    }

    #[test]
    fn lists_and_finds_packs() {
        let all: Vec<PackEntry> = serde_json::from_str(
            r#"[{"id":516,"position":39,"name":"Lithium","type":"public","versions":[{"version":"1.21.11-1","minecraft":"1.21.11","isRecommended":true}],"description":"A light pack"},
                {"id":1,"position":2,"name":"Secret","type":"private","versions":[{"version":"1","minecraft":"1.7.10"}],"description":""},
                {"id":3,"position":1,"name":"Sky Factory 4","type":"public","versions":[{"version":"4.2.4","minecraft":"1.12.2","isRecommended":true}],"description":"Lithium-free skyblock"}]"#,
        )
        .unwrap();
        let hits = find(all.clone(), "");
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[0].title, "Sky Factory 4", "ATLauncher's order");
        let hits = find(all.clone(), "lithium");
        assert_eq!(hits[0].title, "Lithium", "name matches first");
        assert_eq!(hits.len(), 2);
        assert_eq!(
            hits[0].icon_url.as_deref(),
            Some("https://download.nodecdn.net/containers/atl/launcher/images/lithium.png")
        );
        assert_eq!(safe_name("Sky Factory 4"), "SkyFactory4");
        let v = pack_versions(&all[0]);
        assert_eq!(v[0].game.as_deref(), Some("1.21.11"));
    }
}
