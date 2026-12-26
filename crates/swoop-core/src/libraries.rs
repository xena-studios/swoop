//! Libraries mods need without saying so on Modrinth. Many mods list Cloth Config, Fabric API
//! or Legacy Fabric API only in their own metadata (`fabric.mod.json`, `quilt.mod.json`,
//! `mods.toml`), so a plan built from Modrinth alone leaves them out and the loader refuses to
//! start ("requires cloth-config, which is missing"). This reads that metadata and maps the
//! well-known library ids to their Modrinth projects. Used by the planner (`content::plan`,
//! so `mods add`, Essentials, carry-over and the Swoop pack all get it) and, for files that
//! didn't go through the planner (a `.mrpack`, carried-over jars), by [`add_missing`].

use crate::content::{self, Catalog, Kind, Manifest, Target};
use crate::{Event, Net, Reporter};
use anyhow::{Result, bail};
use std::collections::{BTreeSet, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};

/// Fabric Language Kotlin: no game code in it, so it runs on every version. Modrinth lists it
/// for 1.14 and newer only, and mods for older versions need it too.
pub const KOTLIN: &str = "Ha28R6CL";

/// Mod ids of libraries → their Modrinth project.
const LIBRARY_IDS: &[(&str, &str)] = &[
    ("fabric-api", "P7dR8mSH"),
    ("fabric", "P7dR8mSH"),
    ("legacy-fabric-api", "9CJED7xi"),
    ("fabric-language-kotlin", KOTLIN),
    ("cloth-config", "9s6osm5g"),
    ("cloth-config2", "9s6osm5g"),
    ("cloth_config", "9s6osm5g"),
    ("yet_another_config_lib_v3", "1eAoo2KR"),
    ("architectury", "lhGA9TYQ"),
    ("placeholder-api", "eXts2L7r"),
    ("forgeconfigapiport", "ohNO6lps"),
    ("kotlinforforge", "ordsPcFz"),
    ("quilted_fabric_api", "qvIfYCYJ"),
    ("osl", "EHGtwpJv"),
    ("stationapi", "472oW63Q"),
    ("gcapi3", "rFeWTq4G"),
];

/// The library a dependency id belongs to (API modules like `fabric-lifecycle-events-v1` or
/// `legacy-fabric-api-base` count as their API; Ornithe's and Babric's work the same way).
pub fn library_for(dep: &str) -> Option<&'static str> {
    if let Some((_, p)) = LIBRARY_IDS.iter().find(|(id, _)| *id == dep) {
        return Some(p);
    }
    if dep.starts_with("legacy-fabric-") {
        return Some("9CJED7xi");
    }
    if dep.starts_with("osl-") {
        return Some("EHGtwpJv");
    }
    if dep.starts_with("station-") {
        return Some("472oW63Q");
    }
    if dep.starts_with("fabric-") && dep != "fabric-language-kotlin" && dep != "fabricloader" {
        return Some("P7dR8mSH");
    }
    None
}

/// What a mod jar says about itself: the ids it provides (its own, `provides`, and those of
/// jars nested inside it) and the ids it requires.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ModMeta {
    pub provides: Vec<String>,
    pub depends: Vec<String>,
}

/// Read a jar's metadata for the loader it will run on (`fabric`, `legacy-fabric`, `quilt`,
/// `forge`, `neoforge`). None when the jar has none for that loader.
pub fn read(jar: &[u8], loader: &str) -> Option<ModMeta> {
    read_depth(jar, loader, 0)
}

const MAX_METADATA: u64 = 4 * 1024 * 1024;
const MAX_NESTED_JAR: u64 = 64 * 1024 * 1024;

fn read_depth(jar: &[u8], loader: &str, depth: u8) -> Option<ModMeta> {
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(jar)).ok()?;
    // Never a huge entry into memory; its header can lie about the size.
    let mut entry = |name: &str, max: u64| -> Option<Vec<u8>> {
        let e = zip.by_name(name).ok()?;
        let mut buf = Vec::new();
        e.take(max + 1).read_to_end(&mut buf).ok()?;
        (buf.len() as u64 <= max).then_some(buf)
    };
    let mut meta = ModMeta::default();
    let mut nested: Vec<String> = Vec::new();
    let mut found = false;
    match loader {
        "fabric" | "legacy-fabric" | "quilt" | "ornithe" | "babric" => {
            if loader == "quilt"
                && let Some(b) = entry("quilt.mod.json", MAX_METADATA)
            {
                found |= quilt_json(&b, &mut meta, &mut nested);
            }
            if let Some(b) = entry("fabric.mod.json", MAX_METADATA) {
                found |= fabric_json(&b, &mut meta, &mut nested);
            }
        }
        "forge" | "neoforge" => {
            for name in ["META-INF/neoforge.mods.toml", "META-INF/mods.toml"] {
                if let Some(b) = entry(name, MAX_METADATA) {
                    found |= mods_toml(&String::from_utf8_lossy(&b), &mut meta);
                }
            }
        }
        _ => return None,
    }
    if !found {
        return None;
    }
    // Jar-in-jar: what's bundled counts as provided, so its libraries aren't added twice.
    if depth < 2 {
        for path in nested {
            if let Some(inner) =
                entry(&path, MAX_NESTED_JAR).and_then(|b| read_depth(&b, loader, depth + 1))
            {
                meta.provides.extend(inner.provides);
            }
        }
    }
    meta.provides.sort();
    meta.provides.dedup();
    meta.depends.sort();
    meta.depends.dedup();
    Some(meta)
}

fn strip_bom(b: &[u8]) -> &[u8] {
    b.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(b)
}

fn fabric_json(b: &[u8], meta: &mut ModMeta, nested: &mut Vec<String>) -> bool {
    let Ok(v) = serde_json::from_slice::<serde_json::Value>(strip_bom(b)) else {
        return false;
    };
    let strs = |x: Option<&serde_json::Value>| -> Vec<String> {
        x.and_then(|x| x.as_array())
            .map(|a| {
                a.iter()
                    .filter_map(|x| x.as_str().map(str::to_string))
                    .collect()
            })
            .unwrap_or_default()
    };
    if let Some(id) = v.get("id").and_then(|x| x.as_str()) {
        meta.provides.push(id.to_string());
    }
    meta.provides.extend(strs(v.get("provides")));
    if let Some(o) = v.get("depends").and_then(|d| d.as_object()) {
        meta.depends.extend(o.keys().cloned());
    }
    if let Some(jars) = v.get("jars").and_then(|x| x.as_array()) {
        nested.extend(
            jars.iter()
                .filter_map(|j| j.get("file").and_then(|f| f.as_str()).map(str::to_string)),
        );
    }
    true
}

fn quilt_json(b: &[u8], meta: &mut ModMeta, nested: &mut Vec<String>) -> bool {
    let Ok(v) = serde_json::from_slice::<serde_json::Value>(strip_bom(b)) else {
        return false;
    };
    let Some(q) = v.get("quilt_loader") else {
        return false;
    };
    // Entries are "id" or {"id": …, "optional": …}.
    let id_of = |x: &serde_json::Value| -> Option<String> {
        x.as_str()
            .or_else(|| x.get("id").and_then(|i| i.as_str()))
            .map(|s| s.split(':').next_back().unwrap_or(s).to_string())
    };
    if let Some(id) = q.get("id").and_then(|x| x.as_str()) {
        meta.provides.push(id.to_string());
    }
    for p in q
        .get("provides")
        .and_then(|x| x.as_array())
        .into_iter()
        .flatten()
    {
        meta.provides.extend(id_of(p));
    }
    for d in q
        .get("depends")
        .and_then(|x| x.as_array())
        .into_iter()
        .flatten()
    {
        let optional = d.get("optional").and_then(|o| o.as_bool()) == Some(true);
        if !optional {
            meta.depends.extend(id_of(d));
        }
    }
    for j in q
        .get("jars")
        .and_then(|x| x.as_array())
        .into_iter()
        .flatten()
    {
        nested.extend(j.as_str().map(str::to_string));
    }
    true
}

/// `mods.toml` / `neoforge.mods.toml`, read line by line (only `[[mods]] modId` and required
/// `[[dependencies.*]]` entries matter here).
fn mods_toml(text: &str, meta: &mut ModMeta) -> bool {
    #[derive(PartialEq)]
    enum Table {
        Other,
        Mod,
        Dep,
    }
    let mut table = Table::Other;
    let mut found = false;
    // The dependency being read: (modId, required).
    let mut dep: Option<(Option<String>, bool)> = None;
    let finish = |dep: &mut Option<(Option<String>, bool)>, meta: &mut ModMeta| {
        if let Some((Some(id), true)) = dep.take() {
            meta.depends.push(id);
        }
    };
    for line in text.lines() {
        let line = line.split('#').next().unwrap_or("").trim();
        if line.starts_with('[') {
            finish(&mut dep, meta);
            table = if line == "[[mods]]" {
                found = true;
                Table::Mod
            } else if line.starts_with("[[dependencies.") {
                dep = Some((None, false));
                Table::Dep
            } else {
                Table::Other
            };
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let key = key.trim();
        let value = value.trim().trim_matches('"').trim_matches('\'');
        match (&table, key) {
            (Table::Mod, "modId") => meta.provides.push(value.to_string()),
            (Table::Dep, "modId") => {
                if let Some(d) = dep.as_mut() {
                    d.0 = Some(value.to_string());
                }
            }
            // Forge: `mandatory = true`; NeoForge: `type = "required"`.
            (Table::Dep, "mandatory") | (Table::Dep, "type") => {
                if let Some(d) = dep.as_mut() {
                    d.1 = value == "true" || value.eq_ignore_ascii_case("required");
                }
            }
            _ => {}
        }
    }
    finish(&mut dep, meta);
    found
}

/// Whether one of `provided` is the library itself (not just one of its modules, which a mod
/// may bundle on its own).
fn library_present(project: &str, provided: &HashSet<&str>) -> bool {
    LIBRARY_IDS
        .iter()
        .any(|(id, p)| *p == project && provided.contains(id))
}

/// The Modrinth projects of libraries these mods require that none of them provides.
pub fn needed(metas: &[ModMeta]) -> Vec<&'static str> {
    let provided: HashSet<&str> = metas
        .iter()
        .flat_map(|m| m.provides.iter().map(String::as_str))
        .collect();
    let mut out = BTreeSet::new();
    for dep in metas.iter().flat_map(|m| &m.depends) {
        if provided.contains(dep.as_str()) {
            continue;
        }
        if let Some(project) = library_for(dep)
            && !library_present(project, &provided)
        {
            out.insert(project);
        }
    }
    out.into_iter().collect()
}

/// A Modrinth file's bytes, from Swoop's download cache (`<data>/cache/mods/<sha1>.jar`) when
/// it's there, checked against its hash either way. `keep` stores a download in the cache
/// (planning reads a jar's metadata, then installing it doesn't download it again).
pub async fn file_bytes(net: &Net, file: &content::VersionFile, keep: bool) -> Result<Vec<u8>> {
    if let Some(b) = cached(file) {
        return Ok(b);
    }
    let bytes = net.bytes(&file.url).await?;
    content::verify(&bytes, &file.hashes)?;
    if keep && let Some(p) = cache_path(file) {
        let _ = crate::net::write_atomic(&p, &bytes);
    }
    Ok(bytes)
}

/// The file from the download cache, if it's there and matches its hash.
pub(crate) fn cached(file: &content::VersionFile) -> Option<Vec<u8>> {
    let bytes = std::fs::read(cache_path(file)?).ok()?;
    content::verify(&bytes, &file.hashes).ok()?;
    Some(bytes)
}

fn cache_path(file: &content::VersionFile) -> Option<PathBuf> {
    let sha1 = file.hashes.get("sha1")?.to_ascii_lowercase();
    if sha1.len() != 40 || !sha1.bytes().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let root = crate::Dirs::from_env().ok()?.root;
    Some(root.join("cache").join("mods").join(format!("{sha1}.jar")))
}

/// Install the libraries mods in `dir/mods` need but that aren't there (a `.mrpack`'s files,
/// carried-over or dropped-in jars). Returns what couldn't be added, in plain words.
pub async fn add_missing(net: &Net, dir: &Path, target: &Target, report: &Reporter) -> Vec<String> {
    let metas: Vec<ModMeta> = std::fs::read_dir(dir.join("mods"))
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "jar"))
        .filter_map(|p| read(&std::fs::read(p).ok()?, &target.loader))
        .collect();
    let needed = needed(&metas);
    if needed.is_empty() {
        return Vec::new();
    }
    let mut problems = Vec::new();
    let modrinth = content::Modrinth::new(net);
    for project in needed {
        let manifest = Manifest::load(dir);
        if manifest.by_project(project).is_some() {
            continue;
        }
        let result = async {
            let Some(v) = modrinth.latest(project, Kind::Mod, target).await? else {
                bail!("no build for {} {}", target.loader, target.game);
            };
            let (title, _, icon) = modrinth.project_kind(project).await?;
            report(Event::Stage(format!("Adding {title} (needed by a mod)")));
            let p = content::plan(&modrinth, target, &manifest, Kind::Mod, v, &title, icon).await?;
            if p.already_installed {
                return Ok(());
            }
            if !p.ok() {
                bail!(
                    "{}",
                    p.conflicts
                        .iter()
                        .chain(&p.missing)
                        .cloned()
                        .collect::<Vec<_>>()
                        .join(", ")
                );
            }
            content::apply(net, dir, &p, report).await?;
            Ok(())
        }
        .await;
        if let Err(e) = result {
            problems.push(format!("A library mods need ({project}): {e}"));
        }
    }
    problems
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use std::io::Write;

    /// A jar with these entries.
    pub(crate) fn jar(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut buf = std::io::Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut buf);
            for (name, bytes) in entries {
                z.start_file(*name, zip::write::SimpleFileOptions::default())
                    .unwrap();
                z.write_all(bytes).unwrap();
            }
            z.finish().unwrap();
        }
        buf.into_inner()
    }

    /// More Culling 0.24.6's metadata, trimmed: needs Cloth Config, bundles nothing.
    const MORE_CULLING: &str = r#"{"schemaVersion":1,"id":"moreculling","version":"1.20.1-0.24.6",
        "depends":{"fabricloader":">=0.14.21","minecraft":"1.20.1","cloth-config":">=11.0.99",
        "fabric-resource-loader-v0":"*"}}"#;

    #[test]
    fn oversized_metadata_is_not_read() {
        let mut big = br#"{"id":"m"}"#.to_vec();
        big.resize(MAX_METADATA as usize + 1, b' ');
        assert_eq!(read(&jar(&[("fabric.mod.json", &big)]), "fabric"), None);
        big.pop();
        assert!(read(&jar(&[("fabric.mod.json", &big)]), "fabric").is_some());
    }

    #[test]
    fn library_ids() {
        assert_eq!(library_for("legacy-fabric-api"), Some("9CJED7xi"));
        assert_eq!(library_for("legacy-fabric-api-base"), Some("9CJED7xi"));
        assert_eq!(library_for("fabric-lifecycle-events-v1"), Some("P7dR8mSH"));
        assert_eq!(library_for("fabric-language-kotlin"), Some("Ha28R6CL"));
        assert_eq!(library_for("cloth_config"), Some("9s6osm5g"));
        assert_eq!(library_for("fabricloader"), None);
        assert_eq!(library_for("minecraft"), None);
    }

    #[test]
    fn fabric_jar_needs_cloth_config_and_fabric_api() {
        let j = jar(&[("fabric.mod.json", MORE_CULLING.as_bytes())]);
        let m = read(&j, "fabric").unwrap();
        assert_eq!(m.provides, vec!["moreculling"]);
        assert_eq!(
            needed(std::slice::from_ref(&m)),
            vec!["9s6osm5g", "P7dR8mSH"]
        );
        // Not Fabric metadata for Forge.
        assert_eq!(read(&j, "forge"), None);
        // With Fabric API and Cloth Config in the folder, nothing is missing.
        let api = read(
            &jar(&[("fabric.mod.json", br#"{"id":"fabric-api","depends":{}}"#)]),
            "fabric",
        )
        .unwrap();
        let cloth = read(
            &jar(&[(
                "fabric.mod.json",
                br#"{"id":"cloth-config","provides":["cloth-config2"]}"#,
            )]),
            "fabric",
        )
        .unwrap();
        assert!(needed(&[m, api, cloth]).is_empty());
    }

    #[test]
    fn bundled_modules_count_but_not_as_the_whole_api() {
        let inner = jar(&[(
            "fabric.mod.json",
            br#"{"id":"fabric-resource-loader-v0"}"#.as_slice(),
        )]);
        let outer = jar(&[
            (
                "fabric.mod.json",
                br#"{"id":"m","depends":{"fabric-resource-loader-v0":"*"},
                    "jars":[{"file":"META-INF/jars/rl.jar"}]}"#
                    .as_slice(),
            ),
            ("META-INF/jars/rl.jar", &inner),
        ]);
        let m = read(&outer, "fabric").unwrap();
        assert!(
            m.provides
                .contains(&"fabric-resource-loader-v0".to_string())
        );
        assert!(
            needed(std::slice::from_ref(&m)).is_empty(),
            "bundled module is enough"
        );
        // Another mod needing a different module still gets Fabric API.
        let other = ModMeta {
            provides: vec!["o".into()],
            depends: vec!["fabric-rendering-v1".into()],
        };
        assert_eq!(needed(&[m, other]), vec!["P7dR8mSH"]);
    }

    #[test]
    fn quilt_and_forge_metadata() {
        let q = jar(&[(
            "quilt.mod.json",
            br#"{"quilt_loader":{"id":"q","depends":["quilt_loader",
                {"id":"quilted_fabric_api"},{"id":"cloth-config","optional":true}]}}"#
                .as_slice(),
        )]);
        let m = read(&q, "quilt").unwrap();
        assert_eq!(needed(&[m]), vec!["qvIfYCYJ"]);

        let toml = r#"
modLoader="javafml"
[[mods]] # the mod
modId="fm"
[[dependencies.fm]]
    modId="forge"
    mandatory=true
[[dependencies.fm]]
    modId="cloth_config"
    mandatory=true
[[dependencies.fm]]
    modId="architectury"
    mandatory=false
"#;
        let f = jar(&[("META-INF/mods.toml", toml.as_bytes())]);
        let m = read(&f, "forge").unwrap();
        assert_eq!(m.provides, vec!["fm"]);
        assert_eq!(m.depends, vec!["cloth_config", "forge"]);
        assert_eq!(needed(&[m]), vec!["9s6osm5g"]);

        let neo = r#"[[mods]]
modId="nm"
[[dependencies.nm]]
modId="kotlinforforge"
type="required"
"#;
        let n = jar(&[("META-INF/neoforge.mods.toml", neo.as_bytes())]);
        assert_eq!(needed(&[read(&n, "neoforge").unwrap()]), vec!["ordsPcFz"]);
    }

    #[test]
    fn legacy_fabric_api_by_module() {
        let m = read(
            &jar(&[(
                "fabric.mod.json",
                br#"{"id":"x","depends":{"legacy-fabric-api-base":"*"}}"#.as_slice(),
            )]),
            "legacy-fabric",
        )
        .unwrap();
        assert_eq!(needed(std::slice::from_ref(&m)), vec!["9CJED7xi"]);
        let api = ModMeta {
            provides: vec!["legacy-fabric-api".into()],
            depends: vec![],
        };
        assert!(needed(&[m, api]).is_empty());
    }
}
