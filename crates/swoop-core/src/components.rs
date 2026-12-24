//! The components editor (Prism's "Version" page): an instance's own changes on top of the
//! version Swoop resolves for its Minecraft and loader. Extra libraries (Maven coordinates or a
//! jar the player picked), jar mods for old versions, and version JSON patches.
//!
//! Stored in the instance folder as `components/components.json`, with the jars it names in
//! `components/libraries/` and `components/jarmods/`. Pack updates never touch that folder, so
//! the changes survive them (a pack update does set the loader and its version back to the
//! pack's; [`view`] says so).
//!
//! Applied in one place, from `install::install_with`: [`apply_version`] (patches and Maven
//! libraries, before anything is downloaded, so they go through the normal library code) and
//! [`apply_installed`] (local jars and jar mods, on the finished classpath).
//!
//! A patch is data only: a fixed set of keys, each checked ([`PatchBody`]). Nothing in it is
//! ever run, and JVM options that run commands (`-XX:OnError`…) or load native agents are
//! refused.

use crate::instance::{self, Instance};
use crate::version::{self, Argument, Arguments, JavaVersion, Library, VersionJson};
use crate::{Dirs, Installed, Loader, Net};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

pub const DIR: &str = "components";
const FILE: &str = "components.json";

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Components {
    /// In classpath order, before the version's own libraries (so one with the same
    /// group:artifact replaces the game's copy).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub libraries: Vec<ExtraLibrary>,
    /// Merged into the game jar in order: a later one wins over an earlier one.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub jar_mods: Vec<JarMod>,
    /// Applied in order on top of the resolved version.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub patches: Vec<Patch>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExtraLibrary {
    /// Maven coordinates, `group:artifact:version[:classifier][@ext]`. For a local jar, a
    /// name made from its file.
    pub name: String,
    /// The Maven repository it's downloaded from (https).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repo: Option<String>,
    /// A jar the player picked, kept in `components/libraries/`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha1: Option<String>,
    #[serde(default = "yes")]
    pub enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct JarMod {
    /// File in `components/jarmods/`.
    pub file: String,
    pub sha1: String,
    #[serde(default = "yes")]
    pub enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Patch {
    pub name: String,
    /// The patch as the player wrote it (checked against [`PatchBody`] on save and on use).
    pub json: serde_json::Value,
    #[serde(default = "yes")]
    pub enabled: bool,
}

fn yes() -> bool {
    true
}

/// What a version JSON patch may say. Prism's component format, the parts that make sense
/// on top of a resolved version; informational keys Prism writes are accepted and ignored.
#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct PatchBody {
    /// Replaces the main class.
    main_class: Option<String>,
    /// Replaces the old-style (pre-1.13) game arguments.
    minecraft_arguments: Option<String>,
    /// LaunchWrapper tweakers, added as `--tweakClass`.
    #[serde(rename = "+tweakers", default)]
    tweakers: Vec<String>,
    /// Extra JVM arguments.
    #[serde(rename = "+jvmArgs", default)]
    jvm_args: Vec<String>,
    /// Extra game arguments.
    #[serde(rename = "+gameArgs", default)]
    game_args: Vec<String>,
    /// Libraries added before the version's own (replacing one with the same group:artifact).
    #[serde(rename = "+libraries", alias = "libraries", default)]
    libraries: Vec<PatchLibrary>,
    /// Libraries taken out, by `group:artifact` or full name.
    #[serde(rename = "-libraries", default)]
    remove_libraries: Vec<String>,
    /// The Java the version needs.
    java_version: Option<JavaVersionPatch>,
    // Informational (Prism writes these).
    #[serde(default, rename = "formatVersion")]
    _format_version: Option<serde_json::Value>,
    #[serde(default, rename = "uid")]
    _uid: Option<serde_json::Value>,
    #[serde(default, rename = "name")]
    _name: Option<serde_json::Value>,
    #[serde(default, rename = "version")]
    _version: Option<serde_json::Value>,
    #[serde(default, rename = "order")]
    _order: Option<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct PatchLibrary {
    name: String,
    /// Maven repository base.
    #[serde(default)]
    url: Option<String>,
    #[serde(default)]
    sha1: Option<String>,
    #[serde(default)]
    size: Option<u64>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct JavaVersionPatch {
    major_version: u32,
    #[serde(default)]
    component: Option<String>,
}

const PATCH_KEYS: &str = "mainClass, minecraftArguments, +tweakers, +jvmArgs, +gameArgs, +libraries, -libraries, javaVersion";

// ---------- storage ----------

pub fn folder(instance_dir: &Path) -> PathBuf {
    instance_dir.join(DIR)
}

/// The instance's components; none when the file is missing.
pub fn load(instance_dir: &Path) -> Result<Components> {
    let path = folder(instance_dir).join(FILE);
    match std::fs::read(&path) {
        Ok(bytes) => {
            serde_json::from_slice(&bytes).with_context(|| format!("reading {}", path.display()))
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Components::default()),
        Err(e) => Err(e.into()),
    }
}

pub fn save(instance_dir: &Path, c: &Components) -> Result<()> {
    let path = folder(instance_dir).join(FILE);
    if *c == Components::default() {
        let _ = std::fs::remove_file(&path);
        return Ok(());
    }
    crate::net::write_atomic(&path, &serde_json::to_vec_pretty(c)?)
}

impl Components {
    pub fn is_empty(&self) -> bool {
        *self == Components::default()
    }

    /// Ids for the list: `lib:<name>`, `jarmod:<file>`, `patch:<name>`.
    fn index(&self, id: &str) -> Option<(Part, usize)> {
        if let Some(n) = id.strip_prefix("lib:") {
            return self
                .libraries
                .iter()
                .position(|l| l.name == n)
                .map(|i| (Part::Library, i));
        }
        if let Some(f) = id.strip_prefix("jarmod:") {
            return self
                .jar_mods
                .iter()
                .position(|j| j.file == f)
                .map(|i| (Part::JarMod, i));
        }
        if let Some(n) = id.strip_prefix("patch:") {
            return self
                .patches
                .iter()
                .position(|p| p.name == n)
                .map(|i| (Part::Patch, i));
        }
        None
    }
}

#[derive(Clone, Copy)]
enum Part {
    Library,
    JarMod,
    Patch,
}

// ---------- checks ----------

/// `group:artifact:version[:classifier][@ext]`, each part plain (no path tricks).
pub fn check_coords(name: &str) -> Result<()> {
    let (coords, ext) = match name.split_once('@') {
        Some((c, e)) => (c, Some(e)),
        None => (name, None),
    };
    let parts: Vec<&str> = coords.split(':').collect();
    let ok_part = |p: &str| {
        !p.is_empty()
            && !p.starts_with('.')
            && !p.ends_with('.')
            && !p.contains("..")
            && p.chars()
                .all(|c| c.is_ascii_alphanumeric() || "._-+".contains(c))
    };
    if !(3..=4).contains(&parts.len()) || !parts.iter().all(|p| ok_part(p)) {
        bail!(
            "\"{name}\" isn't Maven coordinates (group:artifact:version, e.g. org.ow2.asm:asm:9.7)"
        );
    }
    if let Some(e) = ext
        && (e.is_empty() || !e.chars().all(|c| c.is_ascii_alphanumeric()))
    {
        bail!("\"{name}\": the part after @ is a file extension like jar");
    }
    Ok(())
}

/// A Maven repository: an https URL with a host.
pub fn check_repo(url: &str) -> Result<String> {
    let parsed = reqwest::Url::parse(url.trim())
        .with_context(|| format!("\"{url}\" isn't a web address"))?;
    if parsed.scheme() != "https" || parsed.host_str().is_none_or(str::is_empty) {
        bail!("Maven repositories have to be https addresses");
    }
    let mut s = parsed.to_string();
    if !s.ends_with('/') {
        s.push('/');
    }
    Ok(s)
}

fn check_class(name: &str, what: &str) -> Result<()> {
    let ok = !name.is_empty()
        && name.split('.').all(|seg| {
            let mut chars = seg.chars();
            chars
                .next()
                .is_some_and(|c| c.is_alphabetic() || c == '_' || c == '$')
                && chars.all(|c| c.is_alphanumeric() || c == '_' || c == '$')
        });
    if !ok {
        bail!("\"{name}\" isn't a Java class name ({what})");
    }
    Ok(())
}

fn check_arg(arg: &str) -> Result<()> {
    if arg.is_empty() || arg.chars().any(char::is_control) {
        bail!("arguments can't be empty or contain line breaks");
    }
    Ok(())
}

/// JVM options that would run a program or native code outside the game are refused.
fn check_jvm_arg(arg: &str) -> Result<()> {
    check_arg(arg)?;
    let lower = arg.to_ascii_lowercase();
    for bad in [
        "onerror",
        "onoutofmemoryerror",
        "-agentpath",
        "-agentlib",
        "-xrun",
    ] {
        if lower.contains(bad) {
            bail!("\"{arg}\" isn't allowed in a patch: it can run programs outside the game");
        }
    }
    Ok(())
}

/// Read and check a patch. Errors name what's wrong in plain words.
pub fn parse_patch(json: &serde_json::Value) -> Result<PatchBody> {
    if !json.is_object() {
        bail!("a patch is a JSON object, like {{\"+jvmArgs\": [\"-Dfoo=bar\"]}}");
    }
    let body: PatchBody = serde_json::from_value(json.clone()).map_err(|e| {
        let msg = e.to_string();
        if msg.contains("unknown field") {
            anyhow::anyhow!("{msg}. A patch can set: {PATCH_KEYS}")
        } else {
            anyhow::anyhow!("{msg}")
        }
    })?;
    if let Some(c) = &body.main_class {
        check_class(c, "mainClass")?;
    }
    if let Some(a) = &body.minecraft_arguments {
        check_arg(a)?;
    }
    for t in &body.tweakers {
        check_class(t, "+tweakers")?;
    }
    for a in &body.jvm_args {
        check_jvm_arg(a)?;
    }
    for a in &body.game_args {
        check_arg(a)?;
    }
    for l in &body.libraries {
        check_coords(&l.name)?;
        if let Some(u) = &l.url {
            check_repo(u)?;
        }
        if let Some(s) = &l.sha1
            && (s.len() != 40 || !s.chars().all(|c| c.is_ascii_hexdigit()))
        {
            bail!("{}: sha1 is 40 hex characters", l.name);
        }
    }
    for r in &body.remove_libraries {
        if r.is_empty() || r.split(':').count() < 2 {
            bail!("-libraries takes group:artifact names");
        }
    }
    if let Some(j) = &body.java_version
        && !(8..=99).contains(&j.major_version)
    {
        bail!("javaVersion.majorVersion is a Java version like 8, 17 or 21");
    }
    Ok(body)
}

fn safe_jar_name(file: &str) -> Result<String> {
    let name = crate::content::safe_file_name(file)?;
    if !name.to_ascii_lowercase().ends_with(".jar") && !name.to_ascii_lowercase().ends_with(".zip")
    {
        bail!("pick a .jar (or .zip) file");
    }
    Ok(name)
}

fn check_zip(bytes: &[u8]) -> Result<()> {
    zip::ZipArchive::new(std::io::Cursor::new(bytes)).context("that file isn't a jar")?;
    Ok(())
}

// ---------- changes ----------

pub fn add_maven(instance_dir: &Path, name: &str, repo: &str) -> Result<()> {
    let name = name.trim();
    check_coords(name)?;
    let repo = check_repo(repo)?;
    let mut c = load(instance_dir)?;
    if c.libraries.iter().any(|l| l.name == name) {
        bail!("{name} is already added");
    }
    c.libraries.push(ExtraLibrary {
        name: name.to_string(),
        repo: Some(repo),
        file: None,
        sha1: None,
        enabled: true,
    });
    save(instance_dir, &c)
}

/// A jar the player picked, copied into `components/libraries/`. Returns its id.
pub fn add_local_library(instance_dir: &Path, file: &str, bytes: &[u8]) -> Result<String> {
    let file = safe_jar_name(file)?;
    check_zip(bytes)?;
    let mut c = load(instance_dir)?;
    let name = format!("local:{file}");
    if c.libraries.iter().any(|l| l.name == name) {
        bail!("{file} is already added");
    }
    crate::net::write_atomic(&folder(instance_dir).join("libraries").join(&file), bytes)?;
    c.libraries.push(ExtraLibrary {
        name: name.clone(),
        repo: None,
        file: Some(file),
        sha1: Some(crate::net::sha1_hex(bytes)),
        enabled: true,
    });
    save(instance_dir, &c)?;
    Ok(format!("lib:{name}"))
}

pub fn add_jar_mod(instance_dir: &Path, file: &str, bytes: &[u8]) -> Result<String> {
    let file = safe_jar_name(file)?;
    check_zip(bytes)?;
    let mut c = load(instance_dir)?;
    if c.jar_mods.iter().any(|j| j.file == file) {
        bail!("{file} is already added");
    }
    crate::net::write_atomic(&folder(instance_dir).join("jarmods").join(&file), bytes)?;
    c.jar_mods.push(JarMod {
        file: file.clone(),
        sha1: crate::net::sha1_hex(bytes),
        enabled: true,
    });
    save(instance_dir, &c)?;
    Ok(format!("jarmod:{file}"))
}

/// Add a patch, or replace the one named `name`.
pub fn put_patch(instance_dir: &Path, name: &str, json_text: &str) -> Result<String> {
    let name = name.trim();
    if name.is_empty() || name.len() > 64 || name.chars().any(char::is_control) {
        bail!("give the patch a name (up to 64 characters)");
    }
    let json: serde_json::Value =
        serde_json::from_str(json_text).context("that isn't valid JSON")?;
    parse_patch(&json)?;
    let mut c = load(instance_dir)?;
    match c.patches.iter_mut().find(|p| p.name == name) {
        Some(p) => p.json = json,
        None => c.patches.push(Patch {
            name: name.to_string(),
            json,
            enabled: true,
        }),
    }
    save(instance_dir, &c)?;
    Ok(format!("patch:{name}"))
}

pub fn remove(instance_dir: &Path, id: &str) -> Result<()> {
    let mut c = load(instance_dir)?;
    let (part, i) = c.index(id).with_context(|| format!("no component {id}"))?;
    let dir = folder(instance_dir);
    match part {
        Part::Library => {
            let lib = c.libraries.remove(i);
            if let Some(Ok(f)) = lib.file.as_deref().map(crate::content::safe_file_name) {
                let _ = std::fs::remove_file(dir.join("libraries").join(f));
            }
        }
        Part::JarMod => {
            let j = c.jar_mods.remove(i);
            if let Ok(f) = crate::content::safe_file_name(&j.file) {
                let _ = std::fs::remove_file(dir.join("jarmods").join(f));
            }
        }
        Part::Patch => {
            c.patches.remove(i);
        }
    }
    save(instance_dir, &c)
}

pub fn set_enabled(instance_dir: &Path, id: &str, enabled: bool) -> Result<()> {
    let mut c = load(instance_dir)?;
    let (part, i) = c.index(id).with_context(|| format!("no component {id}"))?;
    match part {
        Part::Library => c.libraries[i].enabled = enabled,
        Part::JarMod => c.jar_mods[i].enabled = enabled,
        Part::Patch => c.patches[i].enabled = enabled,
    }
    save(instance_dir, &c)
}

/// Move one place up (earlier) or down within its list.
pub fn move_item(instance_dir: &Path, id: &str, up: bool) -> Result<()> {
    let mut c = load(instance_dir)?;
    let (part, i) = c.index(id).with_context(|| format!("no component {id}"))?;
    let len = match part {
        Part::Library => c.libraries.len(),
        Part::JarMod => c.jar_mods.len(),
        Part::Patch => c.patches.len(),
    };
    let j = if up { i.checked_sub(1) } else { Some(i + 1) };
    let Some(j) = j.filter(|j| *j < len) else {
        return Ok(());
    };
    match part {
        Part::Library => c.libraries.swap(i, j),
        Part::JarMod => c.jar_mods.swap(i, j),
        Part::Patch => c.patches.swap(i, j),
    }
    save(instance_dir, &c)
}

/// Take every component change away (the jars it kept too).
pub fn revert(instance_dir: &Path) -> Result<()> {
    let dir = folder(instance_dir);
    if dir.exists() {
        std::fs::remove_dir_all(&dir)?;
    }
    Ok(())
}

/// Change an instance's loader and/or its version. The version is checked against the
/// loader's builds for the instance's Minecraft version; `None` means the recommended build.
/// Mods made for one loader don't run on another: the app warns before switching.
pub async fn set_loader(
    net: &Net,
    dirs: &Dirs,
    name: &str,
    loader: Loader,
    version: Option<&str>,
) -> Result<Instance> {
    let mut inst = instance::get(dirs, name)?;
    let version = version.map(str::trim).filter(|v| !v.is_empty());
    let picked = if loader == Loader::Vanilla {
        if version.is_some() {
            bail!("vanilla has no loader version");
        }
        None
    } else {
        let builds = crate::loader::builds(net, loader, &inst.game_version).await?;
        if builds.is_empty() {
            bail!(
                "{} has no builds for Minecraft {}",
                loader_name(loader.slug()),
                inst.game_version
            );
        }
        match version {
            None => None,
            Some(v) => Some(
                builds
                    .iter()
                    .find(|b| b.version == v || b.label == v)
                    .map(|b| b.version.clone())
                    .with_context(|| {
                        format!(
                            "{} has no build {v} for Minecraft {} (see `swoop loaders {} --loader {}`)",
                            loader_name(loader.slug()),
                            inst.game_version,
                            inst.game_version,
                            loader.slug()
                        )
                    })?,
            ),
        }
    };
    inst.loader = loader.slug().into();
    inst.loader_version = picked;
    instance::save(dirs, &inst)?;
    Ok(inst)
}

/// "Revert all to default": no extra libraries, jar mods or patches, and the recommended
/// loader build (a managed pack's own loader version stays: the pack chose it).
pub fn revert_all(dirs: &Dirs, name: &str) -> Result<Instance> {
    let mut inst = instance::get(dirs, name)?;
    revert(&inst.dir(dirs))?;
    if managed_by(&inst).is_none() && inst.loader_version.is_some() {
        inst.loader_version = None;
        instance::save(dirs, &inst)?;
    }
    Ok(inst)
}

// ---------- applying ----------

/// Patches and Maven libraries on top of the resolved version, checked again here: the file
/// may not be one Swoop wrote. Pure.
pub fn apply_version(mut v: VersionJson, c: &Components) -> Result<VersionJson> {
    let mut added: Vec<Library> = Vec::new();
    for p in c.patches.iter().filter(|p| p.enabled) {
        let body = parse_patch(&p.json).with_context(|| format!("the patch \"{}\"", p.name))?;
        if let Some(m) = body.main_class {
            v.main_class = Some(m);
        }
        if let Some(a) = body.minecraft_arguments {
            v.minecraft_arguments = Some(a);
        }
        if !body.remove_libraries.is_empty() {
            v.libraries.retain(|l| {
                !body
                    .remove_libraries
                    .iter()
                    .any(|r| *r == l.name || *r == l.base_key())
            });
            added.retain(|l| {
                !body
                    .remove_libraries
                    .iter()
                    .any(|r| *r == l.name || *r == l.base_key())
            });
        }
        for l in body.libraries {
            added.push(library(l.name, l.url, l.sha1, l.size));
        }
        let mut game: Vec<String> = Vec::new();
        for t in body.tweakers {
            game.extend(["--tweakClass".to_string(), t]);
        }
        game.extend(body.game_args);
        if !game.is_empty() {
            match (&mut v.minecraft_arguments, &mut v.arguments) {
                (_, Some(args)) => args.game.extend(game.into_iter().map(Argument::Plain)),
                (Some(s), None) => {
                    for a in game {
                        s.push(' ');
                        s.push_str(&a);
                    }
                }
                (None, None) => {
                    v.arguments = Some(Arguments {
                        game: game.into_iter().map(Argument::Plain).collect(),
                        jvm: Vec::new(),
                    })
                }
            }
        }
        if !body.jvm_args.is_empty() {
            v.arguments
                .get_or_insert_with(Arguments::default)
                .jvm
                .extend(body.jvm_args.into_iter().map(Argument::Plain));
        }
        if let Some(j) = body.java_version {
            let _ = j.component;
            v.java_version = Some(JavaVersion {
                major_version: j.major_version,
            });
        }
    }
    for l in c.libraries.iter().filter(|l| l.enabled && l.file.is_none()) {
        check_coords(&l.name)?;
        if let Some(repo) = &l.repo {
            check_repo(repo).with_context(|| l.name.clone())?;
        }
    }
    let maven = c
        .libraries
        .iter()
        .filter(|l| l.enabled && l.file.is_none())
        .map(|l| library(l.name.clone(), l.repo.clone(), l.sha1.clone(), None));
    let mut libs: Vec<Library> = maven.chain(added).collect();
    libs.append(&mut v.libraries);
    v.libraries = libs;
    Ok(v)
}

fn library(name: String, url: Option<String>, sha1: Option<String>, size: Option<u64>) -> Library {
    Library {
        name,
        downloads: None,
        url,
        sha1,
        size,
        rules: None,
        natives: None,
        extract: None,
    }
}

/// Local library jars (first on the classpath) and jar mods (merged into the game jar).
pub fn apply_installed(
    dirs: &Dirs,
    instance_dir: &Path,
    c: &Components,
    inst: &mut Installed,
) -> Result<()> {
    let dir = folder(instance_dir);
    let mut local = Vec::new();
    for l in c.libraries.iter().filter(|l| l.enabled) {
        if let Some(f) = &l.file {
            let path = dir
                .join("libraries")
                .join(crate::content::safe_file_name(f)?);
            if !path.is_file() {
                bail!(
                    "the library {f} is missing from the instance's components folder: add it again or remove it"
                );
            }
            local.push(path);
        }
    }
    if !local.is_empty() {
        local.append(&mut inst.classpath);
        inst.classpath = local;
    }
    let mods: Vec<&JarMod> = c.jar_mods.iter().filter(|j| j.enabled).collect();
    if mods.is_empty() {
        return Ok(());
    }
    let game_jar = inst
        .classpath
        .last()
        .cloned()
        .context("the version has no game jar")?;
    let mut paths = Vec::new();
    for j in &mods {
        let p = dir
            .join("jarmods")
            .join(crate::content::safe_file_name(&j.file)?);
        if !p.is_file() {
            bail!(
                "the jar mod {} is missing: add it again or remove it",
                j.file
            );
        }
        paths.push(p);
    }
    // One patched jar per set of inputs; rebuilt only when they change.
    let meta = std::fs::metadata(&game_jar)?;
    let key = crate::net::sha1_hex(
        format!(
            "{}|{}|{}",
            game_jar.display(),
            meta.len(),
            mods.iter()
                .map(|j| j.sha1.as_str())
                .collect::<Vec<_>>()
                .join(",")
        )
        .as_bytes(),
    );
    let out = dirs.root.join("cache").join("jarmods").join(format!(
        "{}-{}.jar",
        inst.game_version,
        &key[..12]
    ));
    if !out.is_file() {
        build_patched_jar(&game_jar, &paths, &out)?;
    }
    if let Some(last) = inst.classpath.last_mut() {
        *last = out;
    }
    Ok(())
}

/// The game jar with jar mods laid over it: a later mod's files win over an earlier one's and
/// over the game's; `META-INF/` (the signature) is left out, as Prism and MultiMC do.
pub fn build_patched_jar(game_jar: &Path, mods: &[PathBuf], out: &Path) -> Result<()> {
    let mut seen = std::collections::HashSet::new();
    if let Some(p) = out.parent() {
        std::fs::create_dir_all(p)?;
    }
    let tmp = out.with_extension("jar.part");
    let mut w = zip::ZipWriter::new(std::fs::File::create(&tmp)?);
    for src in mods.iter().rev().map(PathBuf::as_path).chain([game_jar]) {
        let mut z = zip::ZipArchive::new(std::fs::File::open(src)?)
            .with_context(|| format!("reading {}", src.display()))?;
        for i in 0..z.len() {
            let f = z.by_index_raw(i)?;
            let name = f.name()?.to_string();
            if name.starts_with("META-INF/") || f.enclosed_name().is_none() {
                continue;
            }
            if seen.insert(name) {
                w.raw_copy_file(f)?;
            }
        }
    }
    w.finish()?.flush()?;
    std::fs::rename(&tmp, out)?;
    Ok(())
}

// ---------- the editor's view ----------

#[derive(Debug, Clone, Serialize)]
pub struct Row {
    /// For remove / move / switch (`lib:…`, `jarmod:…`, `patch:…`); empty for the base rows.
    pub id: String,
    /// "minecraft", "lwjgl", "loader", "library", "jarmod" or "patch".
    pub kind: String,
    pub name: String,
    pub version: Option<String>,
    pub detail: Option<String>,
    pub enabled: bool,
    /// Whether a pack update resets it.
    pub reset_by_update: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct PatchText {
    pub name: String,
    /// Pretty-printed JSON.
    pub json: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct View {
    pub rows: Vec<Row>,
    /// The pack that manages this instance, if any.
    pub managed_by: Option<String>,
    /// Plain words on what a pack update keeps and what it resets.
    pub update_note: Option<String>,
    /// Patches as the player wrote them, for editing.
    pub patches: Vec<PatchText>,
    /// Whether anything differs from Swoop's default.
    pub changed: bool,
}

/// What the editor lists. Reads only cached files (no network): the LWJGL version shows when
/// the game has been installed once.
pub fn view(dirs: &Dirs, inst: &Instance) -> Result<View> {
    let dir = inst.dir(dirs);
    let c = load(&dir)?;
    let managed_by = managed_by(inst);
    let managed = managed_by.is_some();
    let mut rows = vec![Row {
        id: String::new(),
        kind: "minecraft".into(),
        name: "Minecraft".into(),
        version: Some(inst.game_version.clone()),
        detail: None,
        enabled: true,
        reset_by_update: false,
    }];
    if let Some(v) = lwjgl_version(dirs, inst) {
        rows.push(Row {
            id: String::new(),
            kind: "lwjgl".into(),
            name: "LWJGL".into(),
            version: Some(v),
            detail: None,
            enabled: true,
            reset_by_update: false,
        });
    }
    if inst.loader() != crate::Loader::Vanilla {
        rows.push(Row {
            id: String::new(),
            kind: "loader".into(),
            name: loader_name(&inst.loader).into(),
            version: inst.loader_version.clone(),
            detail: inst
                .loader_version
                .is_none()
                .then(|| "Recommended build".to_string()),
            enabled: true,
            reset_by_update: managed,
        });
    }
    for l in &c.libraries {
        rows.push(Row {
            id: format!("lib:{}", l.name),
            kind: "library".into(),
            name: l.file.clone().unwrap_or_else(|| {
                l.name
                    .rsplit_once(':')
                    .map_or(l.name.clone(), |(a, _)| a.to_string())
            }),
            version: if l.file.is_some() {
                None
            } else {
                l.name.split(':').nth(2).map(String::from)
            },
            detail: Some(match (&l.repo, &l.file) {
                (Some(r), _) => format!("From {r}"),
                _ => "A jar you added".into(),
            }),
            enabled: l.enabled,
            reset_by_update: false,
        });
    }
    for j in &c.jar_mods {
        rows.push(Row {
            id: format!("jarmod:{}", j.file),
            kind: "jarmod".into(),
            name: j.file.clone(),
            version: None,
            detail: Some("Merged into the game jar".into()),
            enabled: j.enabled,
            reset_by_update: false,
        });
    }
    let mut patches = Vec::new();
    for p in &c.patches {
        rows.push(Row {
            id: format!("patch:{}", p.name),
            kind: "patch".into(),
            name: p.name.clone(),
            version: None,
            detail: Some(patch_summary(&p.json)),
            enabled: p.enabled,
            reset_by_update: false,
        });
        patches.push(PatchText {
            name: p.name.clone(),
            json: serde_json::to_string_pretty(&p.json).unwrap_or_default(),
        });
    }
    let update_note = managed_by.as_ref().map(|pack| {
        format!(
            "{pack} manages this instance. A pack update sets the loader and its version back to the pack's; extra libraries, jar mods and patches are kept."
        )
    });
    Ok(View {
        changed: !c.is_empty() || (inst.loader_version.is_some() && !managed),
        rows,
        managed_by,
        update_note,
        patches,
    })
}

/// "Swoop modpack", the modpack's title, or none.
fn managed_by(inst: &Instance) -> Option<String> {
    if inst.source.as_deref() == Some("swoop") {
        return Some("The Swoop modpack".into());
    }
    if let Some(m) = &inst.profile.modpack {
        return Some(m.title.clone());
    }
    inst.pack
        .as_ref()
        .filter(|_| inst.source.as_deref() == Some("modrinth"))
        .cloned()
}

pub fn loader_name(slug: &str) -> &'static str {
    match slug {
        "fabric" => "Fabric",
        "legacy-fabric" => "Legacy Fabric",
        "quilt" => "Quilt",
        "forge" => "Forge",
        "neoforge" => "NeoForge",
        _ => "Vanilla",
    }
}

fn patch_summary(json: &serde_json::Value) -> String {
    let keys: Vec<&str> = json
        .as_object()
        .map(|o| {
            o.keys()
                .map(String::as_str)
                .filter(|k| !["formatVersion", "uid", "name", "version", "order"].contains(k))
                .collect()
        })
        .unwrap_or_default();
    if keys.is_empty() {
        "Changes nothing".into()
    } else {
        format!("Sets {}", keys.join(", "))
    }
}

/// LWJGL's version from the cached version JSONs (the loader's profile can replace it, and
/// so can Swoop's Apple Silicon builds).
fn lwjgl_version(dirs: &Dirs, inst: &Instance) -> Option<String> {
    let read = |p: PathBuf| -> Option<VersionJson> {
        serde_json::from_slice(&std::fs::read(p).ok()?).ok()
    };
    let vanilla = read(
        dirs.meta()
            .join("versions")
            .join(format!("{}.json", inst.game_version)),
    )?;
    let mut libs = vanilla.libraries;
    if let Some(lv) = &inst.loader_version
        && let Some(profile) = read(
            dirs.meta()
                .join("loaders")
                .join(format!("{}-{}-{lv}.json", inst.loader, inst.game_version)),
        )
    {
        let mut p = profile.libraries;
        p.append(&mut libs);
        libs = p;
    }
    let libs = version::apply_overrides(libs, &version::platform_overrides());
    libs.iter()
        .find(|l| {
            matches!(
                l.base_key().as_str(),
                "org.lwjgl:lwjgl" | "org.lwjgl.lwjgl:lwjgl"
            )
        })
        .map(|l| l.version().to_string())
}

/// Read a zip entry, for tests and tools.
#[allow(dead_code)]
fn entry(jar: &Path, name: &str) -> Option<Vec<u8>> {
    let mut z = zip::ZipArchive::new(std::fs::File::open(jar).ok()?).ok()?;
    let mut f = z.by_name(name).ok()?;
    let mut buf = Vec::new();
    f.read_to_end(&mut buf).ok()?;
    Some(buf)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn base() -> VersionJson {
        serde_json::from_value(json!({
            "id": "1.20.1",
            "mainClass": "net.minecraft.client.main.Main",
            "arguments": { "game": ["--username", "${auth_player_name}"], "jvm": ["-cp", "${classpath}"] },
            "libraries": [
                { "name": "org.ow2.asm:asm:9.6" },
                { "name": "com.mojang:brigadier:1.1.8" },
                { "name": "org.lwjgl:lwjgl:3.3.1" }
            ],
            "javaVersion": { "majorVersion": 17 }
        }))
        .unwrap()
    }

    fn names(v: &VersionJson) -> Vec<&str> {
        v.libraries.iter().map(|l| l.name.as_str()).collect()
    }

    fn patch(name: &str, j: serde_json::Value) -> Patch {
        Patch {
            name: name.into(),
            json: j,
            enabled: true,
        }
    }

    #[test]
    fn no_components_change_nothing() {
        let v = apply_version(base(), &Components::default()).unwrap();
        assert_eq!(names(&v), names(&base()));
        assert_eq!(v.main_class, base().main_class);
    }

    #[test]
    fn patches_merge_in_order() {
        let c = Components {
            libraries: vec![ExtraLibrary {
                name: "org.ow2.asm:asm:9.7".into(),
                repo: Some("https://repo1.maven.org/maven2/".into()),
                file: None,
                sha1: None,
                enabled: true,
            }],
            jar_mods: vec![],
            patches: vec![
                patch(
                    "first",
                    json!({
                        "formatVersion": 1, "uid": "custom", "name": "First",
                        "mainClass": "com.example.Main",
                        "+jvmArgs": ["-Dexample=1"],
                        "+gameArgs": ["--demo"],
                        "+libraries": [{ "name": "com.example:lib:1.0", "url": "https://maven.example.com" }],
                        "-libraries": ["com.mojang:brigadier"],
                        "javaVersion": { "majorVersion": 21 }
                    }),
                ),
                patch("second", json!({ "mainClass": "com.example.Other" })),
                Patch {
                    enabled: false,
                    ..patch("off", json!({ "mainClass": "never.Used" }))
                },
            ],
        };
        let v = apply_version(base(), &c).unwrap();
        // Later patches win; switched-off ones do nothing.
        assert_eq!(v.main_class.as_deref(), Some("com.example.Other"));
        // Extra libraries come first (so they replace the game's copy), removed ones are gone.
        assert_eq!(
            names(&v),
            [
                "org.ow2.asm:asm:9.7",
                "com.example:lib:1.0",
                "org.ow2.asm:asm:9.6",
                "org.lwjgl:lwjgl:3.3.1"
            ]
        );
        let resolved = version::resolve_libraries(&v.libraries);
        assert_eq!(resolved.len(), 3, "the newer asm replaces the game's");
        assert_eq!(
            resolved[0].url,
            "https://repo1.maven.org/maven2/org/ow2/asm/asm/9.7/asm-9.7.jar"
        );
        let a = v.arguments.as_ref().unwrap();
        let jvm = version::eval_args(&a.jvm, &Default::default());
        assert_eq!(jvm, ["-cp", "${classpath}", "-Dexample=1"]);
        let game = version::eval_args(&a.game, &Default::default());
        assert_eq!(game.last().map(String::as_str), Some("--demo"));
        assert_eq!(v.java_version.unwrap().major_version, 21);
    }

    #[test]
    fn old_style_arguments_get_tweakers() {
        let old: VersionJson = serde_json::from_value(json!({
            "id": "1.5.2", "mainClass": "net.minecraft.launchwrapper.Launch",
            "minecraftArguments": "${auth_player_name} ${auth_session}", "libraries": []
        }))
        .unwrap();
        let c = Components {
            patches: vec![patch(
                "optifine",
                json!({ "+tweakers": ["optifine.OptiFineTweaker"] }),
            )],
            ..Default::default()
        };
        let v = apply_version(old, &c).unwrap();
        assert_eq!(
            v.minecraft_arguments.as_deref(),
            Some("${auth_player_name} ${auth_session} --tweakClass optifine.OptiFineTweaker")
        );
        assert!(v.arguments.is_none());
    }

    #[test]
    fn a_hand_written_file_is_checked_too() {
        let with = |name: &str, repo: &str| Components {
            libraries: vec![ExtraLibrary {
                name: name.into(),
                repo: Some(repo.into()),
                file: None,
                sha1: None,
                enabled: true,
            }],
            ..Default::default()
        };
        let maven = "https://repo1.maven.org/maven2/";
        assert!(apply_version(base(), &with("a:b:1", maven)).is_ok());
        assert!(apply_version(base(), &with("nocolons", maven)).is_err());
        assert!(apply_version(base(), &with("a:b:../../../1", maven)).is_err());
        assert!(apply_version(base(), &with("a:b:1", "http://example.com")).is_err());
    }

    #[test]
    fn patches_are_checked() {
        let bad = [
            json!(["not", "an object"]),
            json!({ "processors": [{ "jar": "evil" }] }),
            json!({ "+jvmArgs": ["-XX:OnError=rm -rf ~"] }),
            json!({ "+jvmArgs": ["-agentpath:/tmp/x.dylib"] }),
            json!({ "mainClass": "not a class" }),
            json!({ "+libraries": [{ "name": "../../etc:passwd:1" }] }),
            json!({ "+libraries": [{ "name": "a:b:1", "url": "http://insecure.example.com" }] }),
            json!({ "+libraries": [{ "name": "a:b:1", "url": "file:///etc" }] }),
            json!({ "javaVersion": { "majorVersion": 3 } }),
            json!({ "+gameArgs": ["two\nlines"] }),
        ];
        for b in bad {
            assert!(parse_patch(&b).is_err(), "{b} should be refused");
        }
        let err = parse_patch(&json!({ "processors": [] }))
            .unwrap_err()
            .to_string();
        assert!(err.contains("A patch can set"), "{err}");
        assert!(parse_patch(&json!({ "+jvmArgs": ["-Xss4M"] })).is_ok());
    }

    #[test]
    fn coordinates_and_repos() {
        assert!(check_coords("org.ow2.asm:asm:9.7").is_ok());
        assert!(check_coords("org.lwjgl:lwjgl:3.3.3:natives-macos-arm64").is_ok());
        assert!(check_coords("a:b:1@zip").is_ok());
        for bad in ["asm", "a:b", "a:b:c:d:e", "..:b:1", "a:b/../c:1", "a:b:1@"] {
            assert!(check_coords(bad).is_err(), "{bad}");
        }
        assert_eq!(
            check_repo("https://maven.example.com/releases").unwrap(),
            "https://maven.example.com/releases/"
        );
        assert!(check_repo("http://maven.example.com").is_err());
        assert!(check_repo("ftp://x").is_err());
    }

    fn jar(entries: &[(&str, &str)]) -> Vec<u8> {
        let mut buf = std::io::Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut buf);
            for (n, body) in entries {
                z.start_file(*n, zip::write::SimpleFileOptions::default())
                    .unwrap();
                z.write_all(body.as_bytes()).unwrap();
            }
            z.finish().unwrap();
        }
        buf.into_inner()
    }

    fn scratch(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("swoop-components-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn editing_and_order() {
        let dir = scratch("edit");
        add_maven(
            &dir,
            "org.ow2.asm:asm:9.7",
            "https://repo1.maven.org/maven2",
        )
        .unwrap();
        assert!(
            add_maven(
                &dir,
                "org.ow2.asm:asm:9.7",
                "https://repo1.maven.org/maven2"
            )
            .is_err()
        );
        let local = add_local_library(&dir, "extra.jar", &jar(&[("a.class", "x")])).unwrap();
        assert!(add_local_library(&dir, "bad.jar", b"not a zip").is_err());
        assert!(add_local_library(&dir, "../x.jar", &jar(&[])).is_err());
        assert_eq!(local, "lib:local:extra.jar");
        move_item(&dir, &local, true).unwrap();
        let c = load(&dir).unwrap();
        assert_eq!(c.libraries[0].name, "local:extra.jar");
        move_item(&dir, &local, true).unwrap(); // already first: nothing happens
        set_enabled(&dir, "lib:org.ow2.asm:asm:9.7", false).unwrap();
        assert!(!load(&dir).unwrap().libraries[1].enabled);
        assert!(put_patch(&dir, "p", "{ nope").is_err());
        put_patch(&dir, "p", r#"{"+jvmArgs":["-Da=1"]}"#).unwrap();
        put_patch(&dir, "p", r#"{"+jvmArgs":["-Da=2"]}"#).unwrap();
        assert_eq!(load(&dir).unwrap().patches.len(), 1, "same name replaces");
        remove(&dir, &local).unwrap();
        assert!(!dir.join("components/libraries/extra.jar").exists());
        revert(&dir).unwrap();
        assert!(load(&dir).unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn jar_mods_lay_over_the_game_jar() {
        let dir = scratch("jarmods");
        let game = dir.join("game.jar");
        std::fs::write(
            &game,
            jar(&[
                ("META-INF/MOJANG.SF", "sig"),
                ("a.class", "game a"),
                ("b.class", "game b"),
            ]),
        )
        .unwrap();
        let m1 = dir.join("m1.jar");
        let m2 = dir.join("m2.jar");
        std::fs::write(&m1, jar(&[("a.class", "mod1 a"), ("c.class", "mod1 c")])).unwrap();
        std::fs::write(&m2, jar(&[("a.class", "mod2 a")])).unwrap();
        let out = dir.join("out.jar");
        build_patched_jar(&game, &[m1, m2], &out).unwrap();
        assert_eq!(entry(&out, "a.class").unwrap(), b"mod2 a");
        assert_eq!(entry(&out, "b.class").unwrap(), b"game b");
        assert_eq!(entry(&out, "c.class").unwrap(), b"mod1 c");
        assert!(entry(&out, "META-INF/MOJANG.SF").is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
