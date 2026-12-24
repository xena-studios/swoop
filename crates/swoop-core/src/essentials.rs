//! Swoop Essentials: the performance mods Swoop adds to an instance, chosen per game version
//! and loader from `data/roles.json` (Sodium's family on modern versions; Swoop's own modules
//! on Legacy Fabric). Every project is looked up on Modrinth for the exact version and loader,
//! nothing already in the instance is added twice (a Fabulously Optimized instance gets
//! nothing new), and conflicting mods are never paired (Sodium with Embeddium, Iris with
//! Oculus, either with OptiFine). What Essentials adds is marked in the content manifest with
//! the data revision, so "Update Essentials" only touches its own entries.

use crate::content::{self, Catalog, Kind, Manifest, Target};
use crate::roles::{self, Roles};
use crate::{Event, Net, Reporter};
use anyhow::{Result, bail};
use futures::future::join_all;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::path::Path;

pub const SOURCE: &str = "essentials";

/// What Essentials means for a version and loader, without asking Modrinth (creator card).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Summary {
    /// "Built into Swoop on this version: …" when Swoop's own mod covers it.
    pub builtin: Option<String>,
    /// Titles of the mods Essentials would look for.
    pub mods: Vec<String>,
    pub shaders: Vec<String>,
    /// False when Swoop has nothing for this version and loader.
    pub available: bool,
    pub revision: u32,
}

/// The Modrinth loader name of an instance loader slug.
pub fn modrinth_loader(loader: &str) -> &str {
    loader
}

pub fn summary(game: &str, loader: &str) -> Summary {
    let r = roles::get();
    let title = |s: &String| r.project(s).map_or(s.clone(), |p| p.title.clone());
    match r.profile(game, modrinth_loader(loader)) {
        Some(p) => Summary {
            builtin: p.builtin.clone(),
            mods: p.projects.iter().map(title).collect(),
            shaders: p.shaders.iter().map(title).collect(),
            available: true,
            revision: r.revision,
        },
        None => Summary {
            builtin: None,
            mods: Vec::new(),
            shaders: Vec::new(),
            available: false,
            revision: r.revision,
        },
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case", tag = "state", content = "detail")]
pub enum State {
    /// Already in the instance (added by Essentials, a modpack or by hand).
    Present,
    /// Will be added: this version number.
    Add(String),
    /// Another mod already does this job, or would clash (the reason).
    Skipped(String),
    /// No build for this version and loader.
    Unavailable(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Item {
    pub slug: String,
    pub project_id: String,
    pub title: String,
    pub state: State,
    #[serde(skip)]
    pub version: Option<content::Version>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Plan {
    pub builtin: Option<String>,
    pub items: Vec<Item>,
    pub revision: u32,
    /// Revision of the Essentials entries already in the instance, if any.
    pub installed_revision: Option<u32>,
    /// "Already covered by Fabulously Optimized" when the modpack has everything.
    pub covered_by: Option<String>,
    /// Entries Essentials added earlier that the current revision no longer lists.
    pub remove: Vec<String>,
}

impl Plan {
    pub fn to_add(&self) -> impl Iterator<Item = &Item> {
        self.items
            .iter()
            .filter(|i| matches!(i.state, State::Add(_)))
    }
}

/// What's already in an instance: Modrinth project ids, and whether OptiFine is there.
#[derive(Debug, Clone, Default)]
pub struct Present {
    pub projects: HashSet<String>,
    pub optifine: bool,
}

/// Project ids in the instance: from the manifest, plus untracked jars matched by hash.
pub async fn present(net: &Net, dir: &Path) -> Result<Present> {
    let manifest = Manifest::load(dir);
    let mut out = Present {
        projects: manifest
            .entries
            .iter()
            .map(|e| e.project_id.clone())
            .collect(),
        optifine: false,
    };
    let mut hashes = Vec::new();
    if let Ok(entries) = std::fs::read_dir(dir.join("mods")) {
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().to_ascii_lowercase();
            if !name.ends_with(".jar") {
                continue;
            }
            if name.contains("optifine") || name.contains("optifabric") {
                out.optifine = true;
            }
            if manifest.entries.iter().any(|m| {
                m.file
                    .eq_ignore_ascii_case(&e.file_name().to_string_lossy())
            }) {
                continue;
            }
            if let Ok(bytes) = std::fs::read(e.path()) {
                hashes.push(crate::net::sha1_hex(&bytes));
            }
        }
    }
    if !hashes.is_empty() {
        let m = content::Modrinth::new(net);
        if let Ok(found) = m.by_hashes(&hashes).await {
            out.projects
                .extend(found.into_values().map(|v| v.project_id));
        }
    }
    Ok(out)
}

/// Work out what Essentials would add. `pack` is the instance's modpack name, if any.
pub async fn plan<C: Catalog>(
    catalog: &C,
    target: &Target,
    manifest: &Manifest,
    present: &Present,
    shaders: bool,
    pack: Option<&str>,
) -> Result<Plan> {
    let r = roles::get();
    let profile = r.profile(&target.game, modrinth_loader(&target.loader));
    let installed_revision = manifest
        .entries
        .iter()
        .filter(|e| e.source.as_deref() == Some(SOURCE))
        .filter_map(|e| e.revision)
        .max();
    let mut plan = Plan {
        builtin: profile.and_then(|p| p.builtin.clone()),
        items: Vec::new(),
        revision: r.revision,
        installed_revision,
        covered_by: None,
        remove: Vec::new(),
    };
    let Some(profile) = profile else {
        return Ok(plan);
    };

    let mut wanted: Vec<&String> = profile.projects.iter().collect();
    if shaders {
        for s in &profile.shaders {
            if !wanted.contains(&s) {
                wanted.push(s);
            }
        }
    }
    // Slugs present or about to be added, for conflict checks.
    let mut taken: HashSet<String> = present
        .projects
        .iter()
        .filter_map(|id| r.slug_of(id).map(str::to_string))
        .collect();

    // Looked up at the same time; an answer counts only for a mod that turns out to be wanted.
    let mut latest: HashMap<&str, Result<Option<content::Version>>> = join_all(
        wanted
            .iter()
            .filter_map(|slug| r.project(slug))
            .filter(|p| !present.projects.contains(&p.id))
            .filter(|p| !p.mac_only || cfg!(target_os = "macos"))
            .map(|p| async {
                (
                    p.id.as_str(),
                    catalog.latest(&p.id, Kind::Mod, target).await,
                )
            }),
    )
    .await
    .into_iter()
    .collect();

    for slug in wanted {
        let Some(project) = r.project(slug) else {
            continue;
        };
        if project.mac_only && !cfg!(target_os = "macos") {
            continue;
        }
        let state = if present.projects.contains(&project.id) {
            State::Present
        } else if let Some(why) = blocked(r, slug, &taken, present.optifine) {
            State::Skipped(why)
        } else {
            match latest.remove(project.id.as_str()).transpose()?.flatten() {
                Some(v) => {
                    taken.insert(slug.clone());
                    let number = v.version_number.clone();
                    plan.items.push(Item {
                        slug: slug.clone(),
                        project_id: project.id.clone(),
                        title: project.title.clone(),
                        state: State::Add(number),
                        version: Some(v),
                    });
                    continue;
                }
                None => State::Unavailable(format!(
                    "No {} build for Minecraft {}",
                    loader_title(&target.loader),
                    target.game
                )),
            }
        };
        plan.items.push(Item {
            slug: slug.clone(),
            project_id: project.id.clone(),
            title: project.title.clone(),
            state,
            version: None,
        });
    }

    let listed: HashSet<&str> = profile
        .projects
        .iter()
        .chain(profile.shaders.iter())
        .filter_map(|s| r.project(s).map(|p| p.id.as_str()))
        .collect();
    plan.remove = manifest
        .entries
        .iter()
        .filter(|e| {
            e.source.as_deref() == Some(SOURCE)
                && !e.dependency
                && !listed.contains(e.project_id.as_str())
        })
        .map(|e| e.file.clone())
        .collect();

    if let Some(pack) = pack
        && plan.to_add().next().is_none()
        && plan.items.iter().any(|i| i.state == State::Present)
    {
        plan.covered_by = Some(pack.to_string());
    }
    Ok(plan)
}

/// Why `slug` can't go in next to what's there.
fn blocked(r: &Roles, slug: &str, taken: &HashSet<String>, optifine: bool) -> Option<String> {
    let role = &r.projects[slug].role;
    if optifine && r.optifine_blocks.iter().any(|b| b == role) {
        return Some("OptiFine already does this".into());
    }
    for other in r.conflicts_with(slug) {
        if taken.contains(other) {
            let title = r.project(other).map_or(other, |p| p.title.as_str());
            return Some(format!("Doesn't work with {title}"));
        }
    }
    // Another mod already doing the same job (Embeddium vs Sodium, a different zoom mod).
    for t in taken {
        if t != slug
            && r.project(t).is_some_and(|p| &p.role == role)
            && r.conflicts_with(slug).contains(&t.as_str())
        {
            return Some(format!("{} already does this", r.projects[t].title));
        }
    }
    None
}

fn loader_title(loader: &str) -> &str {
    match loader {
        "fabric" => "Fabric",
        "legacy-fabric" => "Legacy Fabric",
        "quilt" => "Quilt",
        "forge" => "Forge",
        "neoforge" => "NeoForge",
        _ => loader,
    }
}

/// Install everything the plan adds (with dependencies), mark it as Essentials, and remove
/// Essentials entries the current revision dropped. Items that fail are skipped, not fatal.
pub async fn apply(
    net: &Net,
    dir: &Path,
    target: &Target,
    plan: &Plan,
    report: &Reporter,
) -> Result<Vec<String>> {
    let problems = add(&content::Modrinth::new(net), net, dir, target, plan, report).await?;
    for file in &plan.remove {
        let _ = content::remove(dir, Kind::Mod, file);
    }
    // Keep the revision current on entries that are still listed.
    let manifest = Manifest::load(dir);
    let own: Vec<String> = manifest
        .entries
        .iter()
        .filter(|e| e.source.as_deref() == Some(SOURCE))
        .map(|e| e.project_id.clone())
        .collect();
    mark(dir, &own, plan.revision)?;
    if let Some(loader) = crate::Loader::parse(&target.loader) {
        crate::swoop_pack::write_default_files(dir, &target.game, loader)?;
    }
    Ok(problems)
}

/// Download and place the plan's mods with what they need. Returns what couldn't be added.
async fn add<C: Catalog>(
    catalog: &C,
    net: &Net,
    dir: &Path,
    target: &Target,
    plan: &Plan,
    report: &Reporter,
) -> Result<Vec<String>> {
    let mut problems = Vec::new();
    let mut wanted: Vec<(&Item, &content::Version)> = plan
        .to_add()
        .filter_map(|i| Some((i, i.version.as_ref()?)))
        .collect();
    if !wanted.is_empty() {
        report(Event::Stage("Checking what the mods need".into()));
        // Planning reads each jar, one after the other: this puts them in the cache first.
        join_all(wanted.iter().map(|(_, v)| catalog.mod_meta(v, target))).await;
    }
    // Plan everything, as if each mod was in before the next, then download it together. When
    // a file doesn't arrive, the mods it's for are left out and the rest is planned again.
    let mut files: HashMap<String, content::Staged> = HashMap::new();
    let items = loop {
        let mut manifest = Manifest::load(dir);
        let mut plans = Vec::new();
        for (item, version) in std::mem::take(&mut wanted) {
            match plan_one(catalog, target, &manifest, item, version).await {
                Ok(p) => {
                    for i in &p.items {
                        manifest.upsert(i.entry(String::new())?);
                    }
                    plans.push((item, version, p));
                }
                Err(e) => problems.push(format!("{}: {e}", item.title)),
            }
        }
        let todo: Vec<&content::PlanItem> = plans
            .iter()
            .flat_map(|(_, _, p)| &p.items)
            .filter(|i| !files.contains_key(&i.version.id))
            .collect();
        let results = content::download(net, dir, todo.clone(), report).await;
        let mut failed: HashMap<&str, String> = HashMap::new();
        for (i, r) in todo.iter().zip(results) {
            match r {
                Ok(f) => {
                    files.insert(i.version.id.clone(), f);
                }
                Err(e) => {
                    failed.insert(&i.version.id, format!("{e:#}"));
                }
            }
        }
        if failed.is_empty() {
            break plans
                .into_iter()
                .flat_map(|(_, _, p)| p.items)
                .collect::<Vec<_>>();
        }
        for (item, version, p) in &plans {
            let why = p
                .items
                .iter()
                .find_map(|i| failed.get(i.version.id.as_str()));
            match why {
                Some(e) => problems.push(format!("{}: {e}", item.title)),
                None => wanted.push((item, version)),
            }
        }
    };
    let placed = items
        .iter()
        .filter_map(|i| Some((i, files.remove(&i.version.id)?)));
    content::place(dir, placed, Some((SOURCE, plan.revision)))?;
    Ok(problems)
}

/// What adding one Essentials mod takes; an error when it can't go in.
async fn plan_one<C: Catalog>(
    catalog: &C,
    target: &Target,
    manifest: &Manifest,
    item: &Item,
    version: &content::Version,
) -> Result<content::Plan> {
    let v = version.clone();
    let p = content::plan(catalog, target, manifest, Kind::Mod, v, &item.title, None).await?;
    if !p.ok() && !p.already_installed {
        let why: Vec<String> = p.conflicts.into_iter().chain(p.missing).collect();
        bail!("{}", why.join(", "));
    }
    Ok(p)
}

fn mark(dir: &Path, projects: &[String], revision: u32) -> Result<()> {
    let mut manifest = Manifest::load(dir);
    let ids: HashSet<&str> = projects.iter().map(String::as_str).collect();
    for e in &mut manifest.entries {
        if ids.contains(e.project_id.as_str()) {
            e.source = Some(SOURCE.into());
            e.revision = Some(revision);
        }
    }
    manifest.save(dir)
}

/// Plan for an instance folder against Modrinth (the desktop app and CLI use this).
pub async fn plan_for(
    net: &Net,
    dir: &Path,
    target: &Target,
    shaders: bool,
    pack: Option<&str>,
) -> Result<Plan> {
    let present = present(net, dir).await?;
    let modrinth = content::Modrinth::new(net);
    plan(
        &modrinth,
        target,
        &Manifest::load(dir),
        &present,
        shaders,
        pack,
    )
    .await
}

/// Titles by slug, for messages.
pub fn titles() -> HashMap<String, String> {
    roles::get()
        .projects
        .iter()
        .map(|(s, p)| (s.clone(), p.title.clone()))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::content::{Dependency, Entry, Version, VersionFile};
    use crate::roles::tests::{has_build, verified};

    /// A catalog that answers from the recorded Modrinth check.
    struct Recorded;

    impl Catalog for Recorded {
        async fn version(&self, _id: &str) -> Result<Version> {
            anyhow::bail!("not needed")
        }
        async fn latest(
            &self,
            project: &str,
            _kind: Kind,
            target: &Target,
        ) -> Result<Option<Version>> {
            let v = verified();
            let slug = roles::get().slug_of(project).unwrap().to_string();
            Ok(
                has_build(&v, &slug, &target.game, &target.loader).then(|| Version {
                    id: format!("{slug}-v"),
                    project_id: project.into(),
                    name: slug.clone(),
                    version_number: "1.0".into(),
                    game_versions: vec![target.game.clone()],
                    loaders: vec![target.loader.clone()],
                    version_type: "release".into(),
                    date_published: "2026-01-01".into(),
                    dependencies: Vec::<Dependency>::new(),
                    changelog: None,
                    files: vec![VersionFile {
                        url: String::new(),
                        filename: format!("{slug}.jar"),
                        primary: true,
                        size: 1,
                        hashes: HashMap::new(),
                    }],
                }),
            )
        }
        async fn project_kind(&self, _p: &str) -> Result<(String, Kind, Option<String>)> {
            anyhow::bail!("not needed")
        }
    }

    fn target(game: &str, loader: &str) -> Target {
        Target {
            game: game.into(),
            loader: loader.into(),
        }
    }

    fn run<F: std::future::Future>(f: F) -> F::Output {
        tokio::runtime::Builder::new_current_thread()
            .build()
            .unwrap()
            .block_on(f)
    }

    fn id(slug: &str) -> String {
        roles::get().project(slug).unwrap().id.clone()
    }

    fn adds(p: &Plan) -> Vec<&str> {
        p.to_add().map(|i| i.slug.as_str()).collect()
    }

    #[test]
    fn fabric_gets_the_sodium_family() {
        let p = run(plan(
            &Recorded,
            &target("1.20.1", "fabric"),
            &Manifest::default(),
            &Present::default(),
            false,
            None,
        ))
        .unwrap();
        let a = adds(&p);
        for s in [
            "sodium",
            "lithium",
            "ferrite-core",
            "immediatelyfast",
            "entityculling",
            "modernfix",
            "moreculling",
            "dynamic-fps",
        ] {
            assert!(a.contains(&s), "{s} missing from {a:?}");
        }
        assert!(!a.contains(&"iris"));
        let p = run(plan(
            &Recorded,
            &target("1.20.1", "fabric"),
            &Manifest::default(),
            &Present::default(),
            true,
            None,
        ))
        .unwrap();
        assert!(adds(&p).contains(&"iris"));
    }

    #[test]
    fn exact_version_only() {
        // ModernFix has no recorded 26.4 Fabric build: it's listed as unavailable, not guessed.
        let p = run(plan(
            &Recorded,
            &target("26.4", "fabric"),
            &Manifest::default(),
            &Present::default(),
            false,
            None,
        ))
        .unwrap();
        let mf = p.items.iter().find(|i| i.slug == "modernfix").unwrap();
        assert!(matches!(mf.state, State::Unavailable(_)), "{:?}", mf.state);
        assert!(adds(&p).contains(&"sodium"));
    }

    #[test]
    fn legacy_fabric_is_built_in() {
        let p = run(plan(
            &Recorded,
            &target("1.8.9", "legacy-fabric"),
            &Manifest::default(),
            &Present::default(),
            true,
            None,
        ))
        .unwrap();
        assert!(p.builtin.is_some());
        assert!(p.items.is_empty());
        assert!(
            summary("1.8.9", "legacy-fabric")
                .builtin
                .unwrap()
                .contains("Built into Swoop")
        );
    }

    #[test]
    fn fabulously_optimized_adds_nothing() {
        let present = Present {
            projects: [
                "sodium",
                "lithium",
                "ferrite-core",
                "immediatelyfast",
                "entityculling",
                "modernfix",
                "moreculling",
                "dynamic-fps",
                "iris",
            ]
            .iter()
            .map(|s| id(s))
            .collect(),
            optifine: false,
        };
        let p = run(plan(
            &Recorded,
            &target("1.20.1", "fabric"),
            &Manifest::default(),
            &present,
            true,
            Some("Fabulously Optimized"),
        ))
        .unwrap();
        // On a Mac there's one thing it lacks.
        if cfg!(target_os = "macos") {
            assert_eq!(adds(&p), ["slipstream"]);
        } else {
            assert_eq!(adds(&p), Vec::<&str>::new());
            assert_eq!(p.covered_by.as_deref(), Some("Fabulously Optimized"));
        }
    }

    #[test]
    fn mac_only_mods_stay_on_macs() {
        let p = run(plan(
            &Recorded,
            &target("26.4", "fabric"),
            &Manifest::default(),
            &Present::default(),
            false,
            None,
        ))
        .unwrap();
        let listed = p.items.iter().any(|i| i.slug == "slipstream");
        assert_eq!(listed, cfg!(target_os = "macos"));
    }

    #[test]
    fn never_pairs_conflicts() {
        // Forge 1.20.1 with Rubidium already in: Embeddium is skipped, Oculus still fine.
        let present = Present {
            projects: [id("rubidium")].into(),
            optifine: false,
        };
        let p = run(plan(
            &Recorded,
            &target("1.20.1", "forge"),
            &Manifest::default(),
            &present,
            true,
            None,
        ))
        .unwrap();
        let emb = p.items.iter().find(|i| i.slug == "embeddium").unwrap();
        assert!(
            matches!(&emb.state, State::Skipped(w) if w.contains("Rubidium")),
            "{:?}",
            emb.state
        );
        assert!(adds(&p).contains(&"oculus"));
        // OptiFine blocks the renderer and shaders.
        let p = run(plan(
            &Recorded,
            &target("1.20.1", "fabric"),
            &Manifest::default(),
            &Present {
                projects: HashSet::new(),
                optifine: true,
            },
            true,
            None,
        ))
        .unwrap();
        assert!(!adds(&p).contains(&"sodium"));
        assert!(!adds(&p).contains(&"iris"));
        assert!(adds(&p).contains(&"lithium"));
        // NeoForge 1.21.1: Sodium's own NeoForge build, never Embeddium alongside.
        let p = run(plan(
            &Recorded,
            &target("1.21.1", "neoforge"),
            &Manifest::default(),
            &Present::default(),
            true,
            None,
        ))
        .unwrap();
        assert!(adds(&p).contains(&"sodium"));
        assert!(adds(&p).contains(&"iris"));
        // Old Forge 1.12.2: VintageFix, and FoamFix is skipped as its conflict.
        let p = run(plan(
            &Recorded,
            &target("1.12.2", "forge"),
            &Manifest::default(),
            &Present::default(),
            false,
            None,
        ))
        .unwrap();
        assert!(adds(&p).contains(&"vintagefix"));
        assert!(!adds(&p).contains(&"foamfix"));
    }

    #[test]
    fn revision_update_touches_only_its_own() {
        let entry = |slug: &str, source: Option<&str>, rev: Option<u32>| Entry {
            kind: Kind::Mod,
            project_id: id(slug),
            version_id: "v".into(),
            title: slug.into(),
            version_number: "1".into(),
            file: format!("{slug}.jar"),
            sha1: "00".into(),
            sha512: None,
            icon_url: None,
            dependency: false,
            source: source.map(str::to_string),
            revision: rev,
        };
        let mut manifest = Manifest::default();
        // An old revision added Zoomify (no longer in Essentials); the player added Ok Zoomer.
        manifest.upsert(entry("zoomify", Some(SOURCE), Some(0)));
        manifest.upsert(entry("ok-zoomer", None, None));
        manifest.upsert(entry("sodium", Some(SOURCE), Some(0)));
        let present = Present {
            projects: manifest
                .entries
                .iter()
                .map(|e| e.project_id.clone())
                .collect(),
            optifine: false,
        };
        let p = run(plan(
            &Recorded,
            &target("1.20.1", "fabric"),
            &manifest,
            &present,
            false,
            None,
        ))
        .unwrap();
        assert_eq!(p.installed_revision, Some(0));
        assert_eq!(p.remove, vec!["zoomify.jar".to_string()]);
        assert!(!adds(&p).contains(&"sodium"), "already there");
        assert!(adds(&p).contains(&"lithium"));
    }

    /// Mods that all need Fabric API, with files from a test server.
    struct Shop(String);

    impl Shop {
        fn build(&self, id: &str, needs: &[&str]) -> Version {
            let sha1 = crate::net::sha1_hex(id.as_bytes());
            let needs = needs.iter().map(|p| Dependency {
                project_id: Some(p.to_string()),
                version_id: None,
                file_name: None,
                dependency_type: "required".into(),
            });
            Version {
                id: format!("{id}-v"),
                project_id: id.into(),
                name: id.into(),
                version_number: "1.0".into(),
                game_versions: vec!["1.21.4".into()],
                loaders: vec!["fabric".into()],
                version_type: "release".into(),
                date_published: "2026-01-01".into(),
                dependencies: needs.collect(),
                changelog: None,
                files: vec![VersionFile {
                    url: format!("{}/{id}", self.0),
                    filename: format!("{id}.jar"),
                    primary: true,
                    size: 1,
                    hashes: [("sha1".to_string(), sha1)].into(),
                }],
            }
        }
    }

    impl Catalog for Shop {
        async fn version(&self, _id: &str) -> Result<Version> {
            anyhow::bail!("not needed")
        }
        async fn latest(&self, p: &str, _: Kind, _: &Target) -> Result<Option<Version>> {
            Ok(Some(self.build(p, &[])))
        }
        async fn project_kind(&self, p: &str) -> Result<(String, Kind, Option<String>)> {
            Ok((p.into(), Kind::Mod, None))
        }
    }

    /// A mod whose file doesn't arrive is left out. The library it would have brought still
    /// comes in for the others, and nothing is downloaded twice.
    #[tokio::test]
    async fn a_failed_download_only_skips_that_mod() {
        use crate::net::tests::{Reply, serve, temp};
        let (base, seen) = serve(|path, _| match path {
            "/broken" => Reply::new(404, ""),
            p => Reply::new(200, &p[1..]),
        })
        .await;
        let shop = Shop(base);
        let item = |id: &str| Item {
            slug: id.into(),
            project_id: id.into(),
            title: id.into(),
            state: State::Add("1.0".into()),
            version: Some(shop.build(id, &["library"])),
        };
        let plan = Plan {
            builtin: None,
            items: vec![item("broken"), item("one"), item("two")],
            revision: 7,
            installed_revision: None,
            covered_by: None,
            remove: Vec::new(),
        };
        let dir = temp("essentials-add");
        let net = Net::new().unwrap();
        let report: Reporter = std::sync::Arc::new(|_| {});
        let t = target("1.21.4", "fabric");
        let problems = add(&shop, &net, &dir, &t, &plan, &report).await.unwrap();
        assert_eq!(problems.len(), 1);
        assert!(problems[0].starts_with("broken: "), "{problems:?}");

        let m = Manifest::load(&dir);
        let mut got: Vec<_> = m.entries.iter().map(|e| e.file.as_str()).collect();
        got.sort();
        assert_eq!(got, ["library.jar", "one.jar", "two.jar"]);
        assert!(
            m.entries
                .iter()
                .all(|e| { e.revision == Some(7) && e.dependency == (e.project_id == "library") })
        );
        assert_eq!(std::fs::read(dir.join("mods/one.jar")).unwrap(), b"one");
        assert_eq!(std::fs::read_dir(dir.join("mods")).unwrap().count(), 3);
        let seen = seen.lock().unwrap();
        for id in ["/library", "/one", "/two"] {
            assert_eq!(seen.iter().filter(|p| *p == id).count(), 1, "{seen:?}");
        }
        let _ = std::fs::remove_dir_all(&dir);
    }
}
