//! Mojang's version JSON format (also used by Fabric/Legacy Fabric profiles),
//! OS rules, and merging a loader profile onto its parent version.

use crate::os;
use anyhow::{Context, Result};
use serde::Deserialize;
use std::collections::HashMap;

pub const MANIFEST_URL: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const DEFAULT_LIBRARY_REPO: &str = "https://libraries.minecraft.net/";

#[derive(Debug, Deserialize)]
pub struct Manifest {
    pub versions: Vec<ManifestEntry>,
}

#[derive(Debug, Deserialize)]
pub struct ManifestEntry {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub url: String,
    pub sha1: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionJson {
    pub id: String,
    pub inherits_from: Option<String>,
    pub main_class: Option<String>,
    /// Pre-1.13 style: one string of game arguments.
    pub minecraft_arguments: Option<String>,
    /// 1.13+ style: structured game + JVM arguments with rules.
    pub arguments: Option<Arguments>,
    #[serde(default)]
    pub libraries: Vec<Library>,
    pub asset_index: Option<AssetIndexRef>,
    pub downloads: Option<VersionDownloads>,
    pub java_version: Option<JavaVersion>,
    pub logging: Option<Logging>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct Arguments {
    #[serde(default)]
    pub game: Vec<Argument>,
    #[serde(default)]
    pub jvm: Vec<Argument>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum Argument {
    Plain(String),
    Ruled { rules: Vec<Rule>, value: OneOrMany },
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum OneOrMany {
    One(String),
    Many(Vec<String>),
}

#[derive(Debug, Clone, Deserialize)]
pub struct Rule {
    pub action: Action,
    pub os: Option<OsRule>,
    pub features: Option<HashMap<String, bool>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Allow,
    Disallow,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OsRule {
    pub name: Option<String>,
    pub arch: Option<String>,
    pub version: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Library {
    pub name: String,
    pub downloads: Option<LibraryDownloads>,
    /// Maven repo base, used by loader profiles instead of `downloads`.
    pub url: Option<String>,
    pub sha1: Option<String>,
    pub size: Option<u64>,
    pub rules: Option<Vec<Rule>>,
    /// Old-style natives: OS name -> classifier.
    pub natives: Option<HashMap<String, String>>,
    pub extract: Option<Extract>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LibraryDownloads {
    pub artifact: Option<Artifact>,
    pub classifiers: Option<HashMap<String, Artifact>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Artifact {
    pub path: Option<String>,
    pub url: String,
    pub sha1: Option<String>,
    pub size: Option<u64>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct Extract {
    #[serde(default)]
    pub exclude: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AssetIndexRef {
    pub id: String,
    pub url: String,
    pub sha1: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct VersionDownloads {
    pub client: Artifact,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaVersion {
    pub major_version: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Logging {
    pub client: Option<LoggingConfig>,
}

/// Log4j config Mojang ships to patch Log4Shell on old versions. Must be applied.
#[derive(Debug, Clone, Deserialize)]
pub struct LoggingConfig {
    pub argument: String,
    pub file: LoggingFile,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoggingFile {
    pub id: String,
    pub url: String,
    pub sha1: String,
    pub size: Option<u64>,
}

// ---------- rules ----------

/// Launcher features we report as enabled when evaluating argument rules.
#[derive(Debug, Clone, Default)]
pub struct Features {
    pub quick_play_multiplayer: bool,
}

impl Features {
    fn get(&self, name: &str) -> bool {
        match name {
            "is_quick_play_multiplayer" => self.quick_play_multiplayer,
            _ => false,
        }
    }
}

/// Mojang rule semantics: no rules = allowed; otherwise the last matching rule wins.
pub fn rules_allow(rules: Option<&[Rule]>, features: &Features) -> bool {
    let Some(rules) = rules else { return true };
    if rules.is_empty() {
        return true;
    }
    let mut allowed = false;
    for rule in rules {
        if rule_matches(rule, features) {
            allowed = rule.action == Action::Allow;
        }
    }
    allowed
}

fn rule_matches(rule: &Rule, features: &Features) -> bool {
    if let Some(os_rule) = &rule.os {
        if let Some(name) = &os_rule.name
            && name != os::current().mojang_name()
        {
            return false;
        }
        // Only "x86" (32-bit) appears in practice.
        let ours = if os::bitness() == "32" {
            "x86"
        } else {
            "x86_64"
        };
        if let Some(arch) = &os_rule.arch
            && arch != ours
        {
            return false;
        }
        // OS-version regexes only target ancient systems (e.g. macOS 10.5),
        // so treat them as never matching.
        if os_rule.version.is_some() {
            return false;
        }
    }
    if let Some(wanted) = &rule.features
        && wanted.iter().any(|(k, v)| features.get(k) != *v)
    {
        return false;
    }
    true
}

/// Flatten arguments that pass their rules.
pub fn eval_args(args: &[Argument], features: &Features) -> Vec<String> {
    let mut out = Vec::new();
    for arg in args {
        match arg {
            Argument::Plain(s) => out.push(s.clone()),
            Argument::Ruled { rules, value } => {
                if rules_allow(Some(rules), features) {
                    match value {
                        OneOrMany::One(s) => out.push(s.clone()),
                        OneOrMany::Many(v) => out.extend(v.iter().cloned()),
                    }
                }
            }
        }
    }
    out
}

/// Whether this version supports a launcher feature (e.g. Quick Play).
pub fn has_feature(args: &[Argument], feature: &str) -> bool {
    args.iter().any(|a| match a {
        Argument::Ruled { rules, .. } => rules
            .iter()
            .any(|r| r.features.as_ref().is_some_and(|f| f.contains_key(feature))),
        _ => false,
    })
}

// ---------- libraries ----------

/// A library file resolved for this machine.
#[derive(Debug, Clone)]
pub struct ResolvedLibrary {
    /// Path relative to the libraries directory.
    pub path: String,
    pub url: String,
    pub sha1: Option<String>,
    pub size: Option<u64>,
    /// Natives jar to extract rather than put on the classpath.
    pub native_excludes: Option<Vec<String>>,
}

impl Library {
    /// Dedupe key: group:artifact[:classifier], ignoring version.
    pub fn key(&self) -> String {
        let parts: Vec<&str> = self
            .name
            .split('@')
            .next()
            .unwrap_or("")
            .split(':')
            .collect();
        match parts.as_slice() {
            [g, a, _v, c, ..] => format!("{g}:{a}:{c}"),
            [g, a, ..] => format!("{g}:{a}"),
            _ => self.name.clone(),
        }
    }

    /// Returns `None` when the library isn't for this OS, or its name or path isn't one that
    /// stays in the libraries folder.
    pub fn resolve(&self) -> Option<ResolvedLibrary> {
        self.resolve_any()
            .filter(|l| crate::paths::normal_rel(&l.path).is_some())
    }

    fn resolve_any(&self) -> Option<ResolvedLibrary> {
        if !rules_allow(self.rules.as_deref(), &Features::default()) {
            return None;
        }

        // Old-style natives: a classifier per OS, extracted at launch.
        if let Some(natives) = &self.natives {
            let classifier = natives
                .get(os::current().mojang_name())?
                .replace("${arch}", os::bitness());
            let excludes = self.extract.clone().unwrap_or_default().exclude;
            let from_downloads = self
                .downloads
                .as_ref()
                .and_then(|d| d.classifiers.as_ref())
                .and_then(|c| c.get(&classifier));
            return Some(match from_downloads {
                Some(a) => ResolvedLibrary {
                    path: match &a.path {
                        Some(p) => p.clone(),
                        None => maven_path(&self.name, Some(&classifier)).ok()?,
                    },
                    url: a.url.clone(),
                    sha1: a.sha1.clone(),
                    size: a.size,
                    native_excludes: Some(excludes),
                },
                None => {
                    let path = maven_path(&self.name, Some(&classifier)).ok()?;
                    ResolvedLibrary {
                        url: format!("{}{path}", self.repo()),
                        path,
                        sha1: None,
                        size: None,
                        native_excludes: Some(excludes),
                    }
                }
            });
        }

        if let Some(a) = self.downloads.as_ref().and_then(|d| d.artifact.as_ref()) {
            return Some(ResolvedLibrary {
                path: match &a.path {
                    Some(p) => p.clone(),
                    None => maven_path(&self.name, None).ok()?,
                },
                url: a.url.clone(),
                sha1: a.sha1.clone(),
                size: a.size,
                native_excludes: None,
            });
        }

        // A downloads block with only classifiers and no natives map has nothing for us.
        if self.downloads.is_some() {
            return None;
        }

        let path = maven_path(&self.name, None).ok()?;
        Some(ResolvedLibrary {
            url: format!("{}{path}", self.repo()),
            path,
            sha1: self.sha1.clone(),
            size: self.size,
            native_excludes: None,
        })
    }

    fn repo(&self) -> String {
        let mut base = self
            .url
            .clone()
            .unwrap_or_else(|| DEFAULT_LIBRARY_REPO.into());
        if !base.ends_with('/') {
            base.push('/');
        }
        base
    }
}

/// `group:artifact:version[:classifier][@ext]` -> `group/path/artifact/version/artifact-version[-classifier].ext`,
/// always a path that stays in the folder it's joined to.
pub fn maven_path(name: &str, classifier: Option<&str>) -> Result<String> {
    let (coords, ext) = name.split_once('@').unwrap_or((name, "jar"));
    let parts: Vec<&str> = coords.split(':').collect();
    let [group, artifact, version, ..] = parts[..] else {
        anyhow::bail!("\"{name}\" isn't Maven coordinates (group:artifact:version)");
    };
    let classifier = classifier.or(parts.get(3).copied());
    let file = match classifier {
        Some(c) => format!("{artifact}-{version}-{c}.{ext}"),
        None => format!("{artifact}-{version}.{ext}"),
    };
    let path = format!("{}/{artifact}/{version}/{file}", group.replace('.', "/"));
    crate::paths::normal_rel(&path)
        .with_context(|| format!("\"{name}\" isn't a usable library name"))?;
    Ok(path)
}

// ---------- merging ----------

/// Apply a loader profile (child) on top of its vanilla parent.
/// Child libraries come first and replace parent libraries with the same key,
/// which is how Legacy Fabric swaps in its patched LWJGL.
pub fn merge(child: VersionJson, parent: VersionJson) -> VersionJson {
    let arguments = match (parent.arguments, child.arguments) {
        (None, None) => None,
        (p, c) => {
            let (p, c) = (p.unwrap_or_default(), c.unwrap_or_default());
            Some(Arguments {
                game: [p.game, c.game].concat(),
                jvm: [p.jvm, c.jvm].concat(),
            })
        }
    };
    VersionJson {
        id: child.id,
        inherits_from: None,
        main_class: child.main_class.or(parent.main_class),
        minecraft_arguments: child.minecraft_arguments.or(parent.minecraft_arguments),
        arguments,
        libraries: child
            .libraries
            .into_iter()
            .chain(
                parent
                    .libraries
                    .into_iter()
                    .filter(|l| !LOADER_CONFLICTS.contains(&l.base_key().as_str())),
            )
            .collect(),
        asset_index: child.asset_index.or(parent.asset_index),
        downloads: child.downloads.or(parent.downloads),
        java_version: child.java_version.or(parent.java_version),
        // Forge writes `"logging": {}`; keep vanilla's Log4Shell-patched config then.
        logging: child
            .logging
            .filter(|l| l.client.is_some())
            .or(parent.logging),
    }
}

/// Vanilla libraries dropped when a Fabric-style loader is merged in: pre-1.6
/// versions ship launchwrapper + ASM 4 (asm-all), which clash with Fabric's ASM.
const LOADER_CONFLICTS: &[&str] = &["org.ow2.asm:asm-all", "net.minecraft:launchwrapper"];

/// Newer builds of Mojang's own libraries that work on Apple Silicon: LWJGL 3.3.1
/// and JNA 5.12.1 (from the 1.19.4 JSON), plus text2speech 1.11.3 (from 1.16.5),
/// which survives the narrator's Intel-only objc-bridge failing to load. LWJGL 2 (1.13
/// and older) gets Legacy Fabric's 2.9.4 build, which has arm64 natives: Legacy Fabric
/// profiles already bring it, this covers vanilla and Forge on those versions.
const MACOS_ARM64_OVERRIDES: &str = include_str!("overrides/macos-arm64.json");

/// Library replacements needed on this machine (empty unless macOS on arm64).
pub fn platform_overrides() -> Vec<Library> {
    if os::current() == os::Os::Mac && os::is_arm64() {
        serde_json::from_str(MACOS_ARM64_OVERRIDES).expect("bundled overrides are valid")
    } else {
        Vec::new()
    }
}

/// Libraries this machine needs on top of the version's own (empty unless Linux on arm64).
pub fn platform_additions(libs: &[Library]) -> Vec<Library> {
    if os::current() == os::Os::Linux && os::is_arm64() {
        linux_arm64_natives(libs)
    } else {
        Vec::new()
    }
}

/// Mojang ships LWJGL 3 natives for x64 Linux only (`natives-linux`). For each of those,
/// add LWJGL's own `natives-linux-arm64` jar of the same release from Maven Central
/// ("3.4.3-mojang" -> 3.4.3): LWJGL picks the jar for the running arch off the
/// classpath. Only 3.3 and newer (1.19+), where every module publishes arm64 natives.
pub fn linux_arm64_natives(libs: &[Library]) -> Vec<Library> {
    let has = |name: &str| libs.iter().any(|l| l.name == name);
    libs.iter()
        .filter_map(|l| {
            let mut parts = l.name.split(':');
            let (group, artifact, version, classifier) =
                (parts.next()?, parts.next()?, parts.next()?, parts.next()?);
            if group != "org.lwjgl" || classifier != "natives-linux" {
                return None;
            }
            let upstream = version.split('-').next()?;
            if !version_at_least(upstream, &[3, 3]) {
                return None;
            }
            let name = format!("org.lwjgl:{artifact}:{upstream}:natives-linux-arm64");
            if has(&name)
                || has(&format!(
                    "org.lwjgl:{artifact}:{version}:natives-linux-arm64"
                ))
            {
                return None;
            }
            serde_json::from_value(serde_json::json!({
                "name": name,
                "url": "https://repo1.maven.org/maven2/",
            }))
            .ok()
        })
        .collect()
}

fn version_at_least(v: &str, min: &[u64]) -> bool {
    let nums: Vec<u64> = v.split('.').map_while(|p| p.parse().ok()).collect();
    nums.as_slice() >= min
}

/// Replace libraries that have a newer override (same group:artifact, older
/// version), with every override entry for that artifact (jar + natives).
pub fn apply_overrides(libs: Vec<Library>, overrides: &[Library]) -> Vec<Library> {
    let mut replaced = std::collections::HashSet::new();
    let mut out: Vec<Library> = libs
        .into_iter()
        .filter(|lib| {
            let base = lib.base_key();
            // Babric's own LWJGL 2.9.4 has no arm64 natives; the same release here does.
            let intel_only = lib.version().contains("-babric");
            let newer = overrides.iter().any(|o| {
                o.base_key() == base && (intel_only || version_lt(lib.version(), o.version()))
            });
            if newer {
                replaced.insert(base);
            }
            !newer
        })
        .collect();
    out.extend(
        overrides
            .iter()
            .filter(|o| replaced.contains(&o.base_key()))
            .cloned(),
    );
    out
}

/// Compare the leading numeric parts of two versions ("3.2.1" < "3.3.1").
fn version_lt(a: &str, b: &str) -> bool {
    let nums = |v: &str| -> Vec<u64> {
        v.split(|c: char| !c.is_ascii_digit() && c != '.')
            .next()
            .unwrap_or("")
            .split('.')
            .map_while(|s| s.parse().ok())
            .collect()
    };
    nums(a) < nums(b)
}

impl Library {
    /// group:artifact, ignoring version and classifier.
    pub fn base_key(&self) -> String {
        let mut parts = self.name.split('@').next().unwrap_or("").split(':');
        format!(
            "{}:{}",
            parts.next().unwrap_or(""),
            parts.next().unwrap_or("")
        )
    }

    pub fn version(&self) -> &str {
        self.name
            .split('@')
            .next()
            .unwrap_or("")
            .split(':')
            .nth(2)
            .unwrap_or("")
    }
}

/// Resolve libraries for this OS, first occurrence of each key wins.
pub fn resolve_libraries(libs: &[Library]) -> Vec<ResolvedLibrary> {
    let mut seen = std::collections::HashSet::new();
    libs.iter()
        .filter_map(|lib| {
            let resolved = lib.resolve()?;
            // Natives and classpath jars of the same artifact are separate entries.
            let key = format!("{}#{}", lib.key(), resolved.native_excludes.is_some());
            seen.insert(key).then_some(resolved)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lib(name: &str) -> Library {
        serde_json::from_value(serde_json::json!({ "name": name })).unwrap()
    }

    fn names(libs: &[Library]) -> Vec<&str> {
        libs.iter().map(|l| l.name.as_str()).collect()
    }

    #[test]
    fn bad_library_names_are_left_out() {
        for bad in [
            "nocolons",
            "a:b",
            "../..:x:1",
            "a:..:1",
            "a:b:../../1",
            "a:b:1@/../x",
        ] {
            assert!(maven_path(bad, None).is_err(), "{bad}");
            assert!(lib(bad).resolve().is_none(), "{bad}");
        }
        let escaping: Library = serde_json::from_value(serde_json::json!({
            "name": "a:b:1",
            "downloads": { "artifact": { "path": "../../x.jar", "url": "https://x/y" } }
        }))
        .unwrap();
        assert!(escaping.resolve().is_none());
    }

    #[test]
    fn versions_compare() {
        assert!(version_lt("3.2.1", "3.3.1"));
        assert!(version_lt("4.4.0", "5.12.1"));
        assert!(version_lt("1.0.0", "1.1"));
        assert!(!version_lt("3.3.1", "3.3.1"));
        assert!(!version_lt("3.3.3", "3.3.1"));
    }

    #[test]
    fn overrides_replace_only_older() {
        let overrides = vec![
            lib("org.lwjgl:lwjgl:3.3.1"),
            lib("org.lwjgl:lwjgl:3.3.1:natives-macos-arm64"),
            lib("net.java.dev.jna:jna:5.12.1"),
        ];
        let out = apply_overrides(
            vec![
                lib("org.lwjgl:lwjgl:3.2.1"),
                lib("net.java.dev.jna:platform:3.4.0"),
                lib("org.lwjgl.lwjgl:lwjgl:2.9.4"),
            ],
            &overrides,
        );
        assert_eq!(
            names(&out),
            [
                "net.java.dev.jna:platform:3.4.0",
                "org.lwjgl.lwjgl:lwjgl:2.9.4",
                "org.lwjgl:lwjgl:3.3.1",
                "org.lwjgl:lwjgl:3.3.1:natives-macos-arm64",
            ]
        );
        // Already new enough: untouched, nothing appended.
        let out = apply_overrides(vec![lib("org.lwjgl:lwjgl:3.3.3")], &overrides);
        assert_eq!(names(&out), ["org.lwjgl:lwjgl:3.3.3"]);
        // Babric's build of the same release has no arm64 natives.
        let ours = [lib("org.lwjgl.lwjgl:lwjgl:2.9.4+legacyfabric.18")];
        let out = apply_overrides(vec![lib("org.lwjgl.lwjgl:lwjgl:2.9.4-babric.1")], &ours);
        assert_eq!(names(&out), ["org.lwjgl.lwjgl:lwjgl:2.9.4+legacyfabric.18"]);
    }

    #[test]
    fn bundled_overrides_parse() {
        let all: Vec<Library> = serde_json::from_str(MACOS_ARM64_OVERRIDES).unwrap();
        // Checked without resolve(): that answers for the host OS, and the macOS-only
        // natives entry has nothing for Linux or Windows.
        for l in &all {
            let d = l.downloads.as_ref().expect("downloads");
            let file = match &l.natives {
                Some(n) => d.classifiers.as_ref().and_then(|c| c.get(&n["osx"])),
                None => d.artifact.as_ref(),
            };
            assert!(file.is_some_and(|f| f.sha1.is_some()), "{}", l.name);
        }
    }

    #[test]
    fn merge_drops_loader_conflicts() {
        let child: VersionJson = serde_json::from_value(serde_json::json!({
            "id": "fabric", "libraries": [{ "name": "org.ow2.asm:asm:9.10.1" }]
        }))
        .unwrap();
        let parent: VersionJson = serde_json::from_value(serde_json::json!({
            "id": "1.5.2", "libraries": [
                { "name": "org.ow2.asm:asm-all:4.1" },
                { "name": "net.minecraft:launchwrapper:1.5" },
                { "name": "net.java.jinput:jinput:2.0.5" }
            ]
        }))
        .unwrap();
        let merged = merge(child, parent);
        assert_eq!(
            names(&merged.libraries),
            ["org.ow2.asm:asm:9.10.1", "net.java.jinput:jinput:2.0.5"]
        );
    }

    #[test]
    fn linux_arm64_natives_from_maven_central() {
        let libs = vec![
            lib("org.lwjgl:lwjgl:3.4.3-mojang"),
            lib("org.lwjgl:lwjgl:3.4.3-mojang:natives-linux"),
            lib("org.lwjgl:lwjgl-freetype:3.4.3-mojang-2.15.0:natives-linux"),
            lib("org.lwjgl:lwjgl-glfw:3.3.1:natives-linux"),
            lib("org.lwjgl:lwjgl-glfw:3.3.1:natives-linux-arm64"),
            lib("org.lwjgl:lwjgl:3.2.2:natives-linux"),
            lib("org.lwjgl:lwjgl:3.4.3-mojang:natives-macos-arm64"),
            lib("com.mojang:jtracy:1.14.42:natives-linux"),
        ];
        let added = linux_arm64_natives(&libs);
        assert_eq!(
            names(&added),
            [
                "org.lwjgl:lwjgl:3.4.3:natives-linux-arm64",
                "org.lwjgl:lwjgl-freetype:3.4.3:natives-linux-arm64",
            ]
        );
        let r = added[0].resolve().unwrap();
        assert_eq!(
            r.url,
            "https://repo1.maven.org/maven2/org/lwjgl/lwjgl/3.4.3/lwjgl-3.4.3-natives-linux-arm64.jar"
        );
        assert!(r.native_excludes.is_none(), "goes on the classpath");
    }

    #[test]
    fn maven_paths() {
        assert_eq!(
            maven_path("net.fabricmc:fabric-loader:0.20.1", None).unwrap(),
            "net/fabricmc/fabric-loader/0.20.1/fabric-loader-0.20.1.jar"
        );
        assert_eq!(
            maven_path("org.lwjgl:lwjgl:3.3.3:natives-macos-arm64", None).unwrap(),
            "org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-macos-arm64.jar"
        );
        assert_eq!(
            maven_path("a.b:c:1.0", Some("natives-osx")).unwrap(),
            "a/b/c/1.0/c-1.0-natives-osx.jar"
        );
    }

    #[test]
    fn rules() {
        let f = Features::default();
        assert!(rules_allow(None, &f));
        let only_other_os: Vec<Rule> =
            serde_json::from_str(r#"[{"action":"allow","os":{"name":"definitely-not-an-os"}}]"#)
                .unwrap();
        assert!(!rules_allow(Some(&only_other_os), &f));
        let feature_gated: Vec<Rule> =
            serde_json::from_str(r#"[{"action":"allow","features":{"is_demo_user":true}}]"#)
                .unwrap();
        assert!(!rules_allow(Some(&feature_gated), &f));
    }
}
