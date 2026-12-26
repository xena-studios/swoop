//! Discover: browsing every site Swoop knows in one shape, for the launcher's Discover
//! screen. Modrinth goes through [`crate::content`] (its own richer types); this module covers
//! CurseForge (modpacks, mods, resource packs and shaders) and FTB, ATLauncher and Technic
//! (modpacks only): a page of results, a project's page (description, gallery, links), its
//! versions and changelogs, and the categories a site filters by.
//!
//! Installing goes through what already exists: modpacks through [`crate::modpacks`], and
//! CurseForge mods, resource packs and shaders through [`crate::content::plan`] with
//! [`crate::modpacks::curseforge::Catalog`].

use crate::content::Kind;
use crate::modpacks::{self, Provider, atlauncher, curseforge, ftb, technic};
use crate::{Dirs, Net};
use anyhow::{Result, bail};
use serde::{Deserialize, Serialize};

/// What to search for. Filters a site doesn't support are ignored.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Query {
    #[serde(default)]
    pub query: String,
    pub kind: Option<Kind>,
    /// Only content with a build for this Minecraft version.
    #[serde(default)]
    pub game: Option<String>,
    /// Only content for this loader ("fabric", "forge", "neoforge", "quilt").
    #[serde(default)]
    pub loader: Option<String>,
    /// One of [`categories`]' ids.
    #[serde(default)]
    pub category: Option<String>,
    /// "relevance", "downloads", "updated" or "newest".
    #[serde(default)]
    pub sort: Option<String>,
    #[serde(default)]
    pub offset: u32,
    #[serde(default)]
    pub limit: Option<u32>,
}

impl Query {
    pub fn kind(&self) -> Kind {
        self.kind.unwrap_or(Kind::Modpack)
    }

    pub fn limit(&self) -> u32 {
        self.limit.unwrap_or(20).clamp(1, 50)
    }
}

/// One search result.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Hit {
    pub provider: Provider,
    /// The id the other calls take.
    pub id: String,
    pub kind: Kind,
    pub title: String,
    pub description: String,
    pub icon_url: Option<String>,
    pub author: Option<String>,
    /// As the site counts them; 0 when it doesn't say.
    pub downloads: u64,
    /// Unix seconds, when the site says.
    pub updated: Option<u64>,
    /// Newest first.
    pub game_versions: Vec<String>,
    /// Swoop's loader slugs ("forge", "fabric"…), when the site says.
    pub loaders: Vec<String>,
    pub categories: Vec<String>,
    /// Its page on the site.
    pub url: Option<String>,
}

impl Hit {
    /// A modpack hit from the creator's search.
    pub fn from_pack(h: modpacks::Hit) -> Self {
        Self {
            provider: h.provider,
            id: h.id,
            kind: Kind::Modpack,
            title: h.title,
            description: h.description,
            icon_url: h.icon_url,
            author: h.author,
            downloads: h.downloads,
            updated: None,
            game_versions: h.game_versions,
            loaders: Vec::new(),
            categories: Vec::new(),
            url: h.url,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Page {
    pub hits: Vec<Hit>,
    pub offset: u32,
    /// Every result there is, as far as the site says.
    pub total: u32,
}

/// A picture in a project's gallery.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Image {
    pub url: String,
    /// A smaller copy for the grid, when the site has one.
    pub thumb: Option<String>,
    pub title: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Link {
    pub label: String,
    pub url: String,
}

/// Where else a project lives. Only https links are kept.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Links {
    /// Its page on the site.
    pub page: Option<String>,
    pub source: Option<String>,
    pub issues: Option<String>,
    pub wiki: Option<String>,
    pub discord: Option<String>,
    pub donate: Vec<Link>,
    /// Anything else the site lists (a website, a forum).
    pub other: Vec<Link>,
}

/// A project's page.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Details {
    pub provider: Provider,
    pub id: String,
    pub kind: Kind,
    pub title: String,
    pub summary: String,
    /// Markdown or HTML from the author; the app sanitises it before showing it.
    pub body: String,
    pub icon_url: Option<String>,
    pub authors: Vec<String>,
    pub downloads: u64,
    /// Unix seconds.
    pub updated: Option<u64>,
    /// Newest first.
    pub game_versions: Vec<String>,
    pub loaders: Vec<String>,
    pub categories: Vec<String>,
    pub gallery: Vec<Image>,
    pub links: Links,
    /// A changelog for the whole project, for sites without one per version (Technic's feed).
    pub changelog: Option<String>,
}

/// One version (a file, a build) of a project.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Release {
    pub id: String,
    pub name: String,
    /// Newest first.
    pub game_versions: Vec<String>,
    pub loaders: Vec<String>,
    /// "release", "beta" or "alpha".
    pub channel: String,
    /// Unix seconds.
    pub published: Option<u64>,
}

impl Release {
    /// A modpack version from the creator's list.
    pub fn from_pack(v: modpacks::Version) -> Self {
        Self {
            id: v.id,
            name: v.name,
            game_versions: v.game.into_iter().collect(),
            loaders: v.loader.into_iter().collect(),
            channel: if v.stable { "release" } else { "beta" }.into(),
            published: v.released.filter(|&t| t > 0),
        }
    }
}

/// A category a site filters by.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Category {
    pub id: String,
    pub name: String,
}

/// What a site has for each kind of content.
pub fn kinds(provider: Provider) -> &'static [Kind] {
    match provider {
        Provider::Modrinth | Provider::Curseforge => {
            &[Kind::Modpack, Kind::Mod, Kind::ResourcePack, Kind::Shader]
        }
        Provider::Ftb | Provider::Atlauncher | Provider::Technic => &[Kind::Modpack],
    }
}

fn check_kind(provider: Provider, kind: Kind) -> Result<()> {
    if provider == Provider::Modrinth {
        bail!("Modrinth is browsed through the content commands");
    }
    if !kinds(provider).contains(&kind) {
        bail!("{} only has modpacks", provider.label());
    }
    Ok(())
}

/// One page of a site's results. Sites without paging (FTB, Technic) answer with everything
/// they return at once on the first page.
pub async fn search(net: &Net, dirs: &Dirs, provider: Provider, q: &Query) -> Result<Page> {
    check_kind(provider, q.kind())?;
    let text = q.query.trim();
    match provider {
        Provider::Curseforge => {
            curseforge::discover_search(net, &curseforge::access(dirs), q).await
        }
        Provider::Atlauncher => Ok(atlauncher::discover_page(
            atlauncher::all_packs(net, dirs).await?,
            text,
            q.game.as_deref(),
            q.offset,
            q.limit(),
        )),
        Provider::Ftb | Provider::Technic => {
            if q.offset > 0 {
                return Ok(Page {
                    hits: Vec::new(),
                    offset: q.offset,
                    total: q.offset,
                });
            }
            let hits: Vec<Hit> = modpacks::search(net, dirs, provider, text)
                .await?
                .into_iter()
                .map(Hit::from_pack)
                .filter(|h| q.game.as_ref().is_none_or(|g| h.game_versions.contains(g)))
                .collect();
            Ok(Page {
                total: hits.len() as u32,
                hits,
                offset: 0,
            })
        }
        Provider::Modrinth => unreachable!("checked above"),
    }
}

/// A project's page: description, gallery, links.
pub async fn details(
    net: &Net,
    dirs: &Dirs,
    provider: Provider,
    id: &str,
    kind: Kind,
) -> Result<Details> {
    check_kind(provider, kind)?;
    modpacks::check_id(id)?;
    match provider {
        Provider::Curseforge => {
            curseforge::discover_details(net, &curseforge::access(dirs), id).await
        }
        Provider::Ftb => ftb::details(net, id).await,
        Provider::Atlauncher => atlauncher::details(net, dirs, id).await,
        Provider::Technic => technic::details_page(net, id).await,
        Provider::Modrinth => unreachable!("checked above"),
    }
}

/// A project's versions, newest first.
pub async fn releases(
    net: &Net,
    dirs: &Dirs,
    provider: Provider,
    id: &str,
    kind: Kind,
) -> Result<Vec<Release>> {
    check_kind(provider, kind)?;
    modpacks::check_id(id)?;
    if provider == Provider::Curseforge {
        return curseforge::discover_releases(net, &curseforge::access(dirs), id, kind).await;
    }
    Ok(modpacks::versions(net, dirs, provider, id)
        .await?
        .into_iter()
        .map(Release::from_pack)
        .collect())
}

/// One version's changelog, where the site keeps one (CurseForge, FTB).
pub async fn changelog(
    net: &Net,
    dirs: &Dirs,
    provider: Provider,
    id: &str,
    version: &str,
) -> Result<Option<String>> {
    modpacks::check_id(id)?;
    modpacks::check_id(version)?;
    match provider {
        Provider::Curseforge => {
            curseforge::discover_changelog(net, &curseforge::access(dirs), id, version).await
        }
        Provider::Ftb => ftb::changelog(net, id, version).await,
        _ => Ok(None),
    }
}

/// The categories a site filters this kind of content by (CurseForge only; the others have
/// none worth filtering by).
pub async fn categories(
    net: &Net,
    dirs: &Dirs,
    provider: Provider,
    kind: Kind,
) -> Result<Vec<Category>> {
    check_kind(provider, kind)?;
    match provider {
        Provider::Curseforge => {
            curseforge::discover_categories(net, &curseforge::access(dirs), kind).await
        }
        _ => Ok(Vec::new()),
    }
}

// ---------- which instances a project fits ----------

/// Whether a project fits one instance, and the build it would get (the shape of the
/// desktop's `content_fit`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Fit {
    pub instance: String,
    pub version: Option<String>,
    pub version_number: Option<String>,
    /// Why it can't be installed there.
    pub reason: Option<String>,
    pub installed: bool,
}

/// For each instance: the newest of `versions` that runs on it, or why none does.
pub fn fits(
    dirs: &Dirs,
    project: &str,
    kind: Kind,
    versions: &[crate::content::Version],
) -> Result<Vec<Fit>> {
    let instances = crate::instance::list(dirs)?;
    Ok(instances
        .into_iter()
        .map(|inst| {
            let target = crate::content::Target::of(&inst);
            let installed = crate::content::Manifest::load(&inst.dir(dirs))
                .by_project(project)
                .is_some();
            let pick = crate::content::loaders_for(kind, &target).and_then(|_| {
                crate::content::pick_latest(versions.to_vec(), kind, &target)
                    .ok_or_else(|| format!("No build for Minecraft {}", target.game))
            });
            match pick {
                Ok(v) => Fit {
                    instance: inst.name,
                    version: Some(v.id),
                    version_number: Some(v.version_number),
                    reason: None,
                    installed,
                },
                Err(why) => Fit {
                    instance: inst.name,
                    version: None,
                    version_number: None,
                    reason: Some(why),
                    installed,
                },
            }
        })
        .collect())
}

// ---------- shared helpers ----------

/// Keep a link only when it's https.
pub(crate) fn https(url: Option<&str>) -> Option<String> {
    url.map(str::trim)
        .filter(|u| u.starts_with("https://") && u.len() > 8)
        .map(String::from)
}

/// Unix seconds → "2015-12-19" (UTC).
pub fn date(secs: u64) -> String {
    // The civil date from days (Howard Hinnant's algorithm).
    let z = (secs / 86_400) as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}")
}

/// "2026-11-30T04:47:09.613Z" → Unix seconds (UTC; an offset other than Z is ignored).
pub fn iso_secs(s: &str) -> Option<u64> {
    let (date, time) = s.trim().split_once('T')?;
    let mut d = date.split('-').map(|p| p.parse::<i64>().ok());
    let (y, m, day) = (d.next()??, d.next()??, d.next()??);
    let time = time.trim_end_matches('Z');
    let time = time.split(['+', '.']).next()?;
    let mut t = time.split(':').map(|p| p.parse::<i64>().ok());
    let (hh, mm, ss) = (t.next()??, t.next()??, t.next().flatten().unwrap_or(0));
    if !(1..=12).contains(&m) || !(1..=31).contains(&day) {
        return None;
    }
    // Days from the civil date (Howard Hinnant's algorithm).
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    u64::try_from(days * 86_400 + hh * 3600 + mm * 60 + ss).ok()
}

/// Loader names as Swoop spells them, when they're loaders Swoop installs.
pub(crate) fn loader_slug(name: &str) -> Option<&'static str> {
    match name.trim().to_ascii_lowercase().as_str() {
        "forge" => Some("forge"),
        "neoforge" => Some("neoforge"),
        "fabric" => Some("fabric"),
        "quilt" => Some("quilt"),
        "liteloader" => Some("liteloader"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_dates() {
        assert_eq!(iso_secs("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(iso_secs("2026-11-30T04:47:09.613Z"), Some(1_796_014_029));
        assert_eq!(iso_secs("2000-03-01T00:00:00+02:00"), Some(951_868_800));
        assert_eq!(iso_secs("not a date"), None);
        assert_eq!(date(1_450_491_810), "2015-12-19");
        assert_eq!(date(951_868_800), "2000-03-01");
        assert_eq!(date(0), "1970-01-01");
    }

    #[test]
    fn only_https_links() {
        assert_eq!(
            https(Some(" https://example.com ")).as_deref(),
            Some("https://example.com")
        );
        assert_eq!(https(Some("http://example.com")), None);
        assert_eq!(https(Some("")), None);
    }

    #[test]
    fn kinds_follow_the_site() {
        assert_eq!(kinds(Provider::Ftb), [Kind::Modpack]);
        assert!(kinds(Provider::Curseforge).contains(&Kind::Shader));
        assert!(check_kind(Provider::Technic, Kind::Mod).is_err());
        assert!(check_kind(Provider::Curseforge, Kind::ResourcePack).is_ok());
    }

    #[test]
    fn pack_versions_become_releases() {
        let r = Release::from_pack(modpacks::Version {
            id: "2".into(),
            name: "1.11.7".into(),
            game: Some("1.18.2".into()),
            loader: Some("forge".into()),
            stable: false,
            released: Some(0),
        });
        assert_eq!(r.channel, "beta");
        assert_eq!(r.game_versions, ["1.18.2"]);
        assert_eq!(r.published, None);
    }
}
