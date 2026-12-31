//! What well-known mods do ("roles"), which mods do the same job on other loaders, and the
//! Swoop Essentials profiles. One data file (`data/roles.json`) serves both carrying a setup
//! to another version (`carryover`) and Essentials (`essentials`).
//!
//! Nothing here is trusted on its own: every project is looked up on Modrinth for the exact
//! game version and loader before it's offered. `data/roles-verified.json` records the last
//! live check (`scripts/verify-roles.py`) so tests can run without the network.

use crate::loader::compare_versions;
use serde::Deserialize;
use std::cmp::Ordering;
use std::collections::BTreeMap;
use std::sync::OnceLock;

#[derive(Debug, Clone, Deserialize)]
pub struct Roles {
    pub schema: u32,
    pub revision: u32,
    /// Slug → project.
    pub projects: BTreeMap<String, Project>,
    pub roles: BTreeMap<String, Role>,
    /// Pairs of slugs that must never be installed together.
    pub conflicts: Vec<[String; 2]>,
    /// Roles OptiFine already fills (no Sodium or Iris next to it).
    pub optifine_blocks: Vec<String>,
    pub essentials: Essentials,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Project {
    /// Modrinth project id.
    pub id: String,
    pub title: String,
    pub role: String,
    /// Does nothing except on macOS, so it's only added there.
    #[serde(default)]
    pub mac_only: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Role {
    pub title: String,
    /// Slugs, most preferred first.
    pub candidates: Vec<String>,
    /// Game versions where Swoop's own mod does this job.
    #[serde(default)]
    pub swoop_builtin: Vec<String>,
    /// Loaders that do this job themselves (Forge's own mod list).
    #[serde(default)]
    pub builtin_loaders: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Essentials {
    pub profiles: Vec<Profile>,
    /// Measured extras, added only once the benchmark proves them. Empty for now.
    #[serde(default)]
    pub extras: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Profile {
    pub loaders: Vec<String>,
    #[serde(default)]
    pub min: Option<String>,
    #[serde(default)]
    pub max: Option<String>,
    /// Set when Swoop's own mod covers this version instead of Modrinth projects.
    #[serde(default)]
    pub builtin: Option<String>,
    pub projects: Vec<String>,
    #[serde(default)]
    pub shaders: Vec<String>,
    /// What else the Swoop modpack for this version contains (docs/profiles.md).
    #[serde(default)]
    pub pack: Option<PackDef>,
}

/// The Swoop modpack's parts beyond the performance set, for the pack generator.
#[derive(Debug, Clone, Deserialize)]
pub struct PackDef {
    /// Swoop's own mod (HUD, menus, tweaks…).
    pub swoop_mod: bool,
    /// Swoop Core (settings, Server API, skins, Discord).
    pub swoop_core: bool,
    /// The Swoop resource pack variant for this version, if any.
    pub resource_pack: Option<String>,
    /// "mrpack" for modern versions; "prism-zip" where `.mrpack` can't describe the loader.
    pub artifact: String,
    /// Default settings the pack ships (options.txt keys, Swoop config).
    #[serde(default)]
    pub defaults: serde_json::Value,
}

impl Profile {
    pub fn covers(&self, game: &str, loader: &str) -> bool {
        self.loaders.iter().any(|l| l == loader)
            && self
                .min
                .as_deref()
                .is_none_or(|m| compare_versions(game, m) != Ordering::Less)
            && self
                .max
                .as_deref()
                .is_none_or(|m| compare_versions(game, m) != Ordering::Greater)
    }
}

pub fn get() -> &'static Roles {
    static ROLES: OnceLock<Roles> = OnceLock::new();
    ROLES.get_or_init(|| {
        serde_json::from_str(include_str!("data/roles.json")).expect("data/roles.json is valid")
    })
}

impl Roles {
    /// The slug of a Modrinth project id, if it's one we know.
    pub fn slug_of(&self, project_id: &str) -> Option<&str> {
        self.projects
            .iter()
            .find(|(slug, p)| p.id == project_id || slug.as_str() == project_id)
            .map(|(s, _)| s.as_str())
    }

    pub fn project(&self, slug: &str) -> Option<&Project> {
        self.projects.get(slug)
    }

    pub fn role_of(&self, project_id: &str) -> Option<(&str, &Role)> {
        let slug = self.slug_of(project_id)?;
        let role = &self.projects[slug].role;
        self.roles.get(role).map(|r| (role.as_str(), r))
    }

    /// Slugs that may not be installed next to `slug`.
    pub fn conflicts_with(&self, slug: &str) -> Vec<&str> {
        self.conflicts
            .iter()
            .filter_map(|[a, b]| {
                if a == slug {
                    Some(b.as_str())
                } else if b == slug {
                    Some(a.as_str())
                } else {
                    None
                }
            })
            .collect()
    }

    /// The Essentials profile for a version and loader (Modrinth loader names).
    pub fn profile(&self, game: &str, loader: &str) -> Option<&Profile> {
        self.essentials
            .profiles
            .iter()
            .find(|p| p.covers(game, loader))
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use serde::Deserialize;

    #[derive(Deserialize)]
    pub(crate) struct Verified {
        pub games: Vec<String>,
        pub projects: BTreeMap<String, VerifiedProject>,
    }

    #[derive(Deserialize)]
    pub(crate) struct VerifiedProject {
        pub id: String,
        pub support: BTreeMap<String, Vec<String>>,
    }

    pub(crate) fn verified() -> Verified {
        serde_json::from_str(include_str!("data/roles-verified.json")).unwrap()
    }

    /// Whether the recorded Modrinth check found a build for `slug` on `game` + `loader`
    /// (Quilt also runs Fabric builds).
    pub(crate) fn has_build(v: &Verified, slug: &str, game: &str, loader: &str) -> bool {
        let Some(p) = v.projects.get(slug) else {
            return false;
        };
        let on = |l: &str| {
            p.support
                .get(l)
                .is_some_and(|g| g.iter().any(|x| x == game))
        };
        on(loader) || (loader == "quilt" && on("fabric"))
    }

    #[test]
    fn data_is_consistent() {
        let r = get();
        assert_eq!(r.schema, 1);
        for (slug, p) in &r.projects {
            assert!(r.roles.contains_key(&p.role), "{slug}: role {}", p.role);
        }
        for (name, role) in &r.roles {
            for c in &role.candidates {
                assert!(r.projects.contains_key(c), "{name}: {c}");
                assert_eq!(r.projects[c].role, *name, "{c} listed under {name}");
            }
        }
        for profile in &r.essentials.profiles {
            for s in profile.projects.iter().chain(&profile.shaders) {
                assert!(r.projects.contains_key(s), "{s}");
            }
        }
        assert!(
            r.essentials.extras.is_empty(),
            "extras are added only after benchmarks"
        );
    }

    #[test]
    fn recorded_check_matches_ids() {
        let r = get();
        let v = verified();
        for (slug, p) in &r.projects {
            let rec = v
                .projects
                .get(slug)
                .unwrap_or_else(|| panic!("{slug} not verified"));
            assert_eq!(rec.id, p.id, "{slug}");
        }
    }

    /// Every profile project has a build for at least one recorded version in its range.
    #[test]
    fn profiles_point_at_real_builds() {
        let r = get();
        let v = verified();
        for profile in &r.essentials.profiles {
            for slug in profile.projects.iter().chain(&profile.shaders) {
                let found = v.games.iter().any(|g| {
                    profile
                        .loaders
                        .iter()
                        .any(|l| profile.covers(g, l) && has_build(&v, slug, g, l))
                });
                assert!(
                    found,
                    "{slug} has no recorded build for {:?}",
                    profile.loaders
                );
            }
        }
    }

    #[test]
    fn profile_selection() {
        let r = get();
        assert!(
            r.profile("1.8.9", "legacy-fabric")
                .unwrap()
                .builtin
                .is_some()
        );
        assert!(
            r.profile("1.8.8", "legacy-fabric")
                .unwrap()
                .builtin
                .is_some()
        );
        assert!(r.profile("1.8", "legacy-fabric").unwrap().builtin.is_some());
        // 1.12.2: Swoop's performance modules, and Phosphor does lighting.
        let legacy = r.profile("1.12.2", "legacy-fabric").unwrap();
        assert!(legacy.builtin.is_some());
        assert_eq!(legacy.projects, ["phosphor-legacy"]);
        assert!(legacy.pack.as_ref().unwrap().swoop_mod);
        // Forge 1.12 to 1.12.2: Swoop's culling beats Entity Culling there; VintageFix stays.
        let forge = r.profile("1.12", "forge").unwrap();
        assert!(forge.builtin.is_some());
        assert_eq!(forge.projects, ["vintagefix"]);
        // 1.9.4-1.11.2: Swoop with its performance modules, no other performance mods.
        assert!(
            r.profile("1.10.2", "legacy-fabric")
                .unwrap()
                .pack
                .as_ref()
                .unwrap()
                .swoop_mod
        );
        // 1.7.10: Swoop and Core (performance modules built in on Legacy Fabric; Angelica and
        // ArchaicFix on Forge); older Legacy Fabric versions: neither.
        let legacy_1710 = r.profile("1.7.10", "legacy-fabric").unwrap();
        assert!(legacy_1710.projects.is_empty());
        let pack = legacy_1710.pack.as_ref().unwrap();
        assert!(pack.swoop_core && pack.swoop_mod);
        assert_eq!(
            r.profile("1.7.10", "forge").unwrap().projects,
            ["angelica", "archaicfix"]
        );
        assert!(
            !r.profile("1.6.4", "legacy-fabric")
                .unwrap()
                .pack
                .as_ref()
                .unwrap()
                .swoop_core
        );
        let fabric = r.profile("1.20.1", "fabric").unwrap();
        assert!(fabric.projects.contains(&"sodium".to_string()));
        let old_fabric = r.profile("1.14.4", "fabric").unwrap();
        assert!(
            !old_fabric.projects.contains(&"sodium".to_string()),
            "no Sodium before 1.16"
        );
        assert!(old_fabric.projects.contains(&"lazydfu".to_string()));
        assert!(r.profile("1.13.2", "fabric").is_none());
        assert!(r.profile("26.4", "quilt").is_some());
        let forge = r.profile("1.20.1", "forge").unwrap();
        assert!(forge.projects.contains(&"embeddium".to_string()));
        assert!(!forge.projects.contains(&"sodium".to_string()));
        // Embeddium skips 1.19, 1.19.1, 1.19.3 and 1.19.4 on Forge: Rubidium there, never both.
        for (game, loader, renderer) in [
            ("1.18.2", "forge", "embeddium"),
            ("1.19", "forge", "rubidium"),
            ("1.19.2", "forge", "embeddium"),
            ("1.19.4", "forge", "rubidium"),
            ("1.20.2", "forge", "embeddium"),
            ("1.20.1", "neoforge", "embeddium"),
            ("1.20.6", "neoforge", "embeddium"),
            ("1.21.1", "neoforge", "sodium"),
        ] {
            let p = r.profile(game, loader).unwrap();
            let found: Vec<&String> = p
                .projects
                .iter()
                .filter(|s| r.projects[s.as_str()].role == "renderer")
                .collect();
            assert_eq!(found, [renderer], "{loader} {game}");
        }
        // Forge without Embeddium (docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1"): Swoop's
        // own culling on every version, never Entity Culling (same frame time, more CPU), and
        // ImmediatelyFast, which does another job, where the pack had it.
        let f1171 = r.profile("1.17.1", "forge").unwrap();
        assert!(f1171.builtin.is_some());
        assert!(!f1171.projects.contains(&"entityculling".to_string()));
        for game in [
            "1.20.3", "1.20.4", "1.20.6", "1.21.1", "1.21.5", "1.21.8", "1.21.10", "1.21.11",
            "26.4.1",
        ] {
            let p = r.profile(game, "forge").unwrap();
            assert!(p.builtin.is_some(), "{game}");
            assert!(!p.projects.contains(&"entityculling".to_string()), "{game}");
        }
        for game in ["1.20.4", "1.21.1", "1.21.4"] {
            let p = r.profile(game, "forge").unwrap();
            assert!(
                p.projects.contains(&"immediatelyfast".to_string()),
                "{game}"
            );
        }
        let old = r.profile("1.12.2", "forge").unwrap();
        assert!(old.projects.contains(&"vintagefix".to_string()));
        assert!(
            r.profile("1.21.4", "neoforge")
                .unwrap()
                .shaders
                .contains(&"iris".to_string())
        );
    }

    #[test]
    fn roles_and_conflicts() {
        let r = get();
        assert_eq!(r.role_of("AANobbMI").unwrap().0, "renderer");
        assert_eq!(r.slug_of("sk9rgfiA"), Some("embeddium"));
        assert!(r.conflicts_with("sodium").contains(&"embeddium"));
        assert!(r.conflicts_with("oculus").contains(&"iris"));
    }

    /// Live check against Modrinth: `cargo test -p swoop-core -- --ignored live_roles`.
    #[tokio::test]
    #[ignore]
    async fn live_roles() {
        let net = crate::Net::new().unwrap();
        let m = crate::content::Modrinth::new(&net);
        let r = get();
        for (slug, p) in &r.projects {
            let project = m.project(&p.id).await.unwrap();
            assert_eq!(project.id, p.id, "{slug}");
        }
    }
}
