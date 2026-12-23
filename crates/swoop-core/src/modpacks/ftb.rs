//! FTB (Feed The Beast) modpacks, from FTB's public API. A pack version lists every file with
//! its URL and hashes; a few name only a CurseForge file, which are resolved through
//! CurseForge when Swoop has a key, else listed for the player to download.

use super::{Hit, Provider, Resolved, Version, curseforge};
use crate::content::Kind;
use crate::discover::{self, Details, Image, Link, Links};
use crate::mrpack::{Pack, PackFile};
use crate::profile::ModpackLink;
use crate::{Dirs, Net};
use anyhow::{Result, bail};
use futures::{StreamExt, stream};
use serde::Deserialize;

const API: &str = "https://api.feed-the-beast.com/v1/modpacks/public";

#[derive(Deserialize)]
struct IdList {
    #[serde(default, deserialize_with = "super::nullable")]
    packs: Vec<u64>,
}

#[derive(Deserialize, Debug)]
pub(crate) struct Modpack {
    id: u64,
    name: String,
    #[serde(default, deserialize_with = "super::nullable")]
    slug: String,
    #[serde(default, deserialize_with = "super::nullable")]
    synopsis: String,
    #[serde(default, deserialize_with = "super::nullable")]
    installs: u64,
    #[serde(default, deserialize_with = "super::nullable")]
    art: Vec<Art>,
    #[serde(default, deserialize_with = "super::nullable")]
    authors: Vec<Author>,
    #[serde(default, deserialize_with = "super::nullable")]
    versions: Vec<PackVersion>,
    #[serde(default, deserialize_with = "super::nullable")]
    private: bool,
    /// Markdown.
    #[serde(default, deserialize_with = "super::nullable")]
    description: String,
    #[serde(default, deserialize_with = "super::nullable")]
    updated: u64,
    #[serde(default, deserialize_with = "super::nullable")]
    tags: Vec<Tag>,
    #[serde(default, deserialize_with = "super::nullable")]
    links: Vec<PackLink>,
}

#[derive(Deserialize, Debug)]
struct Art {
    url: String,
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    title: Option<String>,
}

#[derive(Deserialize, Debug)]
struct Author {
    name: String,
}

#[derive(Deserialize, Debug)]
struct Tag {
    name: String,
}

#[derive(Deserialize, Debug)]
struct PackLink {
    #[serde(default, deserialize_with = "super::nullable")]
    name: String,
    #[serde(default, deserialize_with = "super::nullable")]
    link: String,
}

#[derive(Deserialize, Debug)]
struct Changelog {
    #[serde(default, deserialize_with = "super::nullable")]
    content: String,
}

#[derive(Deserialize, Debug)]
struct PackVersion {
    id: u64,
    name: String,
    #[serde(rename = "type", default, deserialize_with = "super::nullable")]
    kind: String,
    #[serde(default, deserialize_with = "super::nullable")]
    released: u64,
    #[serde(default, deserialize_with = "super::nullable")]
    targets: Vec<Target>,
    #[serde(default, deserialize_with = "super::nullable")]
    private: bool,
}

#[derive(Deserialize, Debug)]
struct Target {
    name: String,
    version: String,
    #[serde(rename = "type")]
    kind: String,
}

#[derive(Deserialize, Debug)]
pub(crate) struct VersionManifest {
    id: u64,
    name: String,
    #[serde(default, deserialize_with = "super::nullable")]
    targets: Vec<Target>,
    #[serde(default)]
    specs: Option<Specs>,
    #[serde(default, deserialize_with = "super::nullable")]
    files: Vec<File>,
}

#[derive(Deserialize, Debug)]
struct Specs {
    #[serde(default)]
    recommended: Option<u32>,
}

#[derive(Deserialize, Debug)]
struct File {
    path: String,
    name: String,
    #[serde(default, deserialize_with = "super::nullable")]
    url: String,
    #[serde(default, deserialize_with = "super::nullable")]
    mirrors: Vec<String>,
    #[serde(default, deserialize_with = "super::nullable")]
    sha1: String,
    #[serde(default)]
    size: Option<u64>,
    #[serde(default, deserialize_with = "super::nullable")]
    serveronly: bool,
    #[serde(default)]
    curseforge: Option<CfRef>,
}

#[derive(Deserialize, Debug)]
struct CfRef {
    project: serde_json::Value,
    file: serde_json::Value,
}

fn num(v: &serde_json::Value) -> Option<u64> {
    v.as_u64().or_else(|| v.as_str()?.parse().ok())
}

pub async fn search(net: &Net, query: &str) -> Result<Vec<Hit>> {
    let url = if query.is_empty() {
        format!("{API}/modpack/popular/installs/FTB/24")
    } else {
        format!("{API}/modpack/search/24?term={}", super::encode(query))
    };
    let ids: IdList = net.json(&url).await?;
    let packs: Vec<Option<Modpack>> = stream::iter(ids.packs)
        .map(|id| async move {
            net.json::<Modpack>(&format!("{API}/modpack/{id}"))
                .await
                .ok()
        })
        .buffered(8)
        .collect()
        .await;
    Ok(packs
        .into_iter()
        .flatten()
        .filter(|p| !p.private)
        .map(hit)
        .collect())
}

pub(crate) fn hit(p: Modpack) -> Hit {
    hit_ref(&p)
}

fn hit_ref(p: &Modpack) -> Hit {
    let mut games: Vec<String> = Vec::new();
    for v in newest_first(&p.versions) {
        if let Some(g) = target(&v.targets, "game")
            && !games.contains(&g.version)
        {
            games.push(g.version.clone());
        }
    }
    Hit {
        provider: Provider::Ftb,
        id: p.id.to_string(),
        url: Some(format!(
            "https://www.feed-the-beast.com/modpacks/{}-{}",
            p.id, p.slug
        )),
        title: p.name.clone(),
        description: p.synopsis.clone(),
        icon_url: p
            .art
            .iter()
            .find(|a| a.kind == "square")
            .or(p.art.first())
            .map(|a| a.url.clone()),
        downloads: p.installs,
        game_versions: games,
        author: p.authors.first().map(|a| a.name.clone()),
    }
}

fn newest_first(list: &[PackVersion]) -> Vec<&PackVersion> {
    let mut v: Vec<&PackVersion> = list.iter().filter(|v| !v.private).collect();
    v.sort_by(|a, b| b.released.cmp(&a.released).then(b.id.cmp(&a.id)));
    v
}

fn target<'a>(targets: &'a [Target], kind: &str) -> Option<&'a Target> {
    targets.iter().find(|t| t.kind == kind)
}

pub async fn versions(net: &Net, id: &str) -> Result<Vec<Version>> {
    let p: Modpack = net.json(&format!("{API}/modpack/{id}")).await?;
    Ok(pack_versions(&p))
}

pub(crate) fn pack_versions(p: &Modpack) -> Vec<Version> {
    newest_first(&p.versions)
        .into_iter()
        .map(|v| Version {
            id: v.id.to_string(),
            name: v.name.clone(),
            game: target(&v.targets, "game").map(|t| t.version.clone()),
            loader: target(&v.targets, "modloader").map(|t| t.name.to_ascii_lowercase()),
            stable: v.kind.eq_ignore_ascii_case("release"),
            released: Some(v.released),
        })
        .collect()
}

/// A pack's page for Discover: its description, art, links and tags.
pub async fn details(net: &Net, id: &str) -> Result<Details> {
    let p: Modpack = net.json(&format!("{API}/modpack/{id}")).await?;
    Ok(details_of(&p))
}

pub(crate) fn details_of(p: &Modpack) -> Details {
    let mut loaders: Vec<String> = Vec::new();
    for v in pack_versions(p) {
        if let Some(l) = v.loader.as_deref().and_then(discover::loader_slug)
            && !loaders.iter().any(|x| x == l)
        {
            loaders.push(l.into());
        }
    }
    let mut links = Links::default();
    for l in &p.links {
        let Some(url) = discover::https(Some(&l.link)) else {
            continue;
        };
        let name = l.name.to_ascii_lowercase();
        let slot = if name.contains("issue") || name.contains("bug") {
            &mut links.issues
        } else if name.contains("wiki") || name.contains("doc") {
            &mut links.wiki
        } else if name.contains("discord") {
            &mut links.discord
        } else if name.contains("source") || name.contains("github") {
            &mut links.source
        } else {
            links.other.push(Link {
                label: l.name.clone(),
                url,
            });
            continue;
        };
        slot.get_or_insert(url);
    }
    let hit = hit_ref(p);
    links.page = hit.url;
    Details {
        provider: Provider::Ftb,
        id: p.id.to_string(),
        kind: Kind::Modpack,
        title: p.name.clone(),
        summary: p.synopsis.clone(),
        body: p.description.clone(),
        icon_url: hit.icon_url,
        authors: p.authors.iter().map(|a| a.name.clone()).collect(),
        downloads: p.installs,
        updated: Some(p.updated).filter(|&t| t > 0),
        game_versions: hit.game_versions,
        loaders,
        // Tags that are only a version number or the publisher's name aren't categories.
        categories: p
            .tags
            .iter()
            .map(|t| t.name.clone())
            .filter(|t| !t.starts_with(|c: char| c.is_ascii_digit()) && t != "FTB")
            .collect(),
        // Everything but the square icon: the splash art and any others.
        gallery: p
            .art
            .iter()
            .filter(|a| a.kind != "square" && a.url.starts_with("https://"))
            .map(|a| Image {
                url: a.url.clone(),
                thumb: None,
                title: a.title.clone().filter(|t| !t.is_empty()),
                description: None,
            })
            .collect(),
        links,
        changelog: None,
    }
}

/// One version's changelog (Markdown).
pub async fn changelog(net: &Net, id: &str, version: &str) -> Result<Option<String>> {
    let c: Changelog = net
        .json(&format!("{API}/modpack/{id}/{version}/changelog"))
        .await?;
    Ok(Some(c.content).filter(|c| !c.trim().is_empty()))
}

pub async fn resolve(net: &Net, dirs: &Dirs, id: &str, version: &str) -> Result<Resolved> {
    let p: Modpack = net.json(&format!("{API}/modpack/{id}")).await?;
    let m: VersionManifest = net.json(&format!("{API}/modpack/{id}/{version}")).await?;
    let game = target(&m.targets, "game").map(|t| t.version.clone());
    let loader = match (&game, target(&m.targets, "modloader")) {
        (Some(g), Some(t)) => super::loader_for(net, g, &t.name, &t.version).await?,
        _ => None,
    };
    let (mut files, cf_only) = read_files(&m)?;
    // Files only CurseForge has: through its API when Swoop has a key, else by hand.
    let mut manual = Vec::new();
    let mut notes = Vec::new();
    if !cf_only.is_empty() {
        let (got, missing, _) =
            curseforge::fetch_files(net, &curseforge::access(dirs), &cf_only).await?;
        files.extend(got);
        if !missing.is_empty() {
            notes.push(format!(
                "{} files in this pack come from CurseForge and need downloading by hand.",
                missing.len()
            ));
        }
        manual = missing;
    }
    let keep = super::keep_of(&manual);
    let pack = Pack::from_parts(
        &format!("ftb:{id}:{version}"),
        &p.name,
        &m.name,
        game,
        loader,
        files,
        Vec::new(),
        keep,
    )?;
    Ok(Resolved {
        pack,
        manual,
        link: Some(ModpackLink {
            provider: Some(Provider::Ftb.slug().into()),
            project_id: id.to_string(),
            version_id: m.id.to_string(),
            title: p.name.clone(),
            version_number: m.name.clone(),
        }),
        notes,
        memory_mb: m.specs.and_then(|s| s.recommended),
    })
}

/// The files to download, and the ones only CurseForge has (`path`, project, file).
pub(crate) fn read_files(m: &VersionManifest) -> Result<(Vec<PackFile>, Vec<curseforge::FileRef>)> {
    let mut files = Vec::new();
    let mut cf_only = Vec::new();
    for f in &m.files {
        if f.serveronly {
            continue;
        }
        let folder = f.path.trim_start_matches("./").trim_matches('/');
        let path = if folder.is_empty() {
            f.name.clone()
        } else {
            format!("{folder}/{}", f.name)
        };
        let cf = f
            .curseforge
            .as_ref()
            .and_then(|c| Some((num(&c.project)?, num(&c.file)?)));
        let url = Some(f.url.clone())
            .filter(|u| !u.is_empty())
            .or_else(|| f.mirrors.first().cloned());
        match (url, cf) {
            (Some(url), cf) => {
                if f.sha1.len() != 40 {
                    bail!("{path} has no SHA-1");
                }
                files.push(PackFile {
                    path,
                    url,
                    sha1: Some(f.sha1.to_ascii_lowercase()),
                    size: f.size,
                    id: cf.map(|(p, _)| format!("curseforge:{p}")),
                    ..Default::default()
                });
            }
            (None, Some((project, file))) => cf_only.push(curseforge::FileRef {
                path: Some(path),
                project,
                file,
                required: true,
            }),
            (None, None) => bail!("{path} has no download"),
        }
    }
    Ok((files, cf_only))
}

#[cfg(test)]
mod tests {
    use super::*;

    const PACK: &str = r#"{"status":"success","id":100,"name":"FTB StoneBlock 3","slug":"ftb-stoneblock-3",
      "synopsis":"In a world surrounded by stone","installs":2535126,"private":false,
      "art":[{"url":"https://cdn.feed-the-beast.com/blob/27/a.png","type":"square"}],
      "authors":[{"name":"FTB Team"}],
      "versions":[
        {"id":2275,"name":"1.0.0","type":"beta","released":1667330107,"private":false,
         "targets":[{"name":"minecraft","version":"1.18.2","type":"game"},{"name":"forge","version":"40.1.84","type":"modloader"}]},
        {"id":100638,"name":"1.11.7","type":"release","released":1795551602,"private":false,
         "targets":[{"name":"minecraft","version":"1.18.2","type":"game"},{"name":"forge","version":"40.2.34","type":"modloader"}]}
      ]}"#;

    const VERSION: &str = r#"{"status":"success","id":100638,"name":"1.11.7","type":"release",
      "targets":[{"name":"minecraft","version":"1.18.2","type":"game"},{"name":"forge","version":"40.2.34","type":"modloader"}],
      "specs":{"minimum":4096,"recommended":6144},
      "files":[
        {"path":"./config","name":"EnderStorage.cfg","url":"https://files.feed-the-beast.com/blob/b5/b5.cfg","mirrors":[],"sha1":"4110547c387c96f481e3d2dd840ec51917952534","size":522,"serveronly":false},
        {"path":"./mods","name":"AE2-Things-1.0.7.jar","url":"https://edge.forgecdn.net/files/4948/360/AE2-Things-1.0.7.jar","mirrors":[],"sha1":"F350E4940B68325E1FA1D2CC7ABD60F1400CACFE","size":116052,"serveronly":false,"curseforge":{"project":"609977","file":"4948360"}},
        {"path":"./mods","name":"server-only.jar","url":"https://x/s.jar","sha1":"4110547c387c96f481e3d2dd840ec51917952534","serveronly":true},
        {"path":"./mods","name":"cf-only.jar","url":"","mirrors":[],"sha1":"4110547c387c96f481e3d2dd840ec51917952534","serveronly":false,"curseforge":{"project":238222,"file":4712866}}
      ]}"#;

    #[test]
    fn reads_a_pack() {
        let p: Modpack = serde_json::from_str(PACK).unwrap();
        let v = pack_versions(&p);
        assert_eq!(v[0].name, "1.11.7", "newest first");
        assert!(v[0].stable && !v[1].stable);
        assert_eq!(v[0].loader.as_deref(), Some("forge"));
        let h = hit(p);
        assert_eq!(h.id, "100");
        assert_eq!(h.game_versions, ["1.18.2"]);
        assert_eq!(h.author.as_deref(), Some("FTB Team"));
        assert!(h.url.unwrap().ends_with("/100-ftb-stoneblock-3"));
    }

    #[test]
    fn reads_a_version() {
        let m: VersionManifest = serde_json::from_str(VERSION).unwrap();
        let (files, cf) = read_files(&m).unwrap();
        let paths: Vec<&str> = files.iter().map(|f| f.path.as_str()).collect();
        assert_eq!(
            paths,
            ["config/EnderStorage.cfg", "mods/AE2-Things-1.0.7.jar"]
        );
        assert_eq!(files[1].id.as_deref(), Some("curseforge:609977"));
        assert_eq!(
            files[1].sha1.as_deref(),
            Some("f350e4940b68325e1fa1d2cc7abd60f1400cacfe")
        );
        assert_eq!(cf.len(), 1);
        assert_eq!((cf[0].project, cf[0].file), (238222, 4712866));
        assert_eq!(cf[0].path.as_deref(), Some("mods/cf-only.jar"));
        assert_eq!(m.specs.and_then(|s| s.recommended), Some(6144));
    }

    #[test]
    fn reads_a_page_for_discover() {
        // Recorded from api.feed-the-beast.com (versions trimmed to three).
        let p: Modpack =
            serde_json::from_str(include_str!("../data/discover/ftb-modpack.json")).unwrap();
        let d = details_of(&p);
        assert_eq!(d.title, "FTB StoneBlock 3");
        assert!(d.body.starts_with("![FTB StoneBlock 3 Logo]"));
        assert_eq!(d.authors, ["FTB Team"]);
        assert_eq!(d.loaders, ["forge"]);
        assert_eq!(d.game_versions, ["1.18.2"]);
        assert_eq!(d.updated, Some(1_667_243_244));
        assert_eq!(d.gallery.len(), 1, "the splash art, not the square icon");
        assert_eq!(d.gallery[0].title.as_deref(), Some("Background"));
        assert_eq!(
            d.links.issues.as_deref(),
            Some("https://github.com/ftbteam/ftb-modpack-issues/issues")
        );
        assert_eq!(
            d.links.wiki.as_deref(),
            Some("https://docs.feed-the-beast.com")
        );
        assert_eq!(
            d.links.page.as_deref(),
            Some("https://www.feed-the-beast.com/modpacks/100-ftb-stoneblock-3")
        );
        assert!(d.categories.contains(&"Magic".to_string()));
        assert!(!d.categories.iter().any(|c| c == "1.18.2" || c == "FTB"));
        let c: Changelog =
            serde_json::from_str(include_str!("../data/discover/ftb-changelog.json")).unwrap();
        assert!(c.content.starts_with("Release"));
    }
}
