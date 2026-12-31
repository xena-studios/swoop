//! Forge and NeoForge: both ship an installer jar instead of a launch profile.
//!
//! Two installer formats exist:
//! - **Legacy** (Forge up to 1.12.2's older builds, including 1.7.10 and 1.8.9):
//!   `install_profile.json` holds `install` (where the universal jar goes) and
//!   `versionInfo` (a launcher version JSON on top of vanilla, using launchwrapper).
//! - **Modern** (`spec` 0/1; Forge 1.12.2's last builds and 1.13+, all NeoForge):
//!   `install_profile.json` lists processors (small Java tools that patch the vanilla
//!   client) and `version.json` is the launch profile. Libraries that ship inside the
//!   installer live under `maven/`; the patched client is a processor output.
//!
//! Swoop reads the installer, downloads what it lists, runs the client-side processors
//! with the managed Java, and checks their outputs, so the result is what the official
//! installer writes into `.minecraft`. Finished installs are remembered, so later
//! launches skip the processors.

use crate::loader::{LoaderBuild, compare_versions, mark_recommended, sort_newest_first};
use crate::net::Download;
use crate::version::{Argument, Library, VersionJson, maven_path};
use crate::{Dirs, Event, Loader, Net, Reporter, os};
use anyhow::{Context, Result, bail};
use serde::Deserialize;
use serde_json::Value;
use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};

const FORGE_MAVEN: &str = "https://maven.minecraftforge.net/";
const NEOFORGE_MAVEN: &str = "https://maven.neoforged.net/releases/";
const FORGE_PROMOS: &str =
    "https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json";

/// The oldest Minecraft whose Forge has an installer; before it, Forge was unzipped into the
/// game's jar by hand.
const FORGE_OLDEST: &str = "1.5.2";

/// What Forge 1.5.2 fetches for itself on its first start, from an address that's gone. The
/// same file, by the checksum Forge asks for, from Prism Launcher's copy.
const FML_1_5_2: (&str, &str) = (
    "deobfuscation_data_1.5.2.zip",
    "446e55cd986582c70fcf12cb27bc00114c5adfd9",
);
const FMLLIBS: &str = "https://files.prismlauncher.org/fmllibs/";

fn maven_base(loader: Loader) -> &'static str {
    if loader == Loader::NeoForge {
        NEOFORGE_MAVEN
    } else {
        FORGE_MAVEN
    }
}

fn artifact(loader: Loader) -> (&'static str, &'static str) {
    if loader == Loader::NeoForge {
        ("net/neoforged/neoforge", "neoforge")
    } else {
        ("net/minecraftforge/forge", "forge")
    }
}

/// NeoForge's first builds, for this version alone, are a continuation of Forge 47: published
/// as "forge" ("1.20.1-47.1.106"), and they run Forge's mods.
pub const NEOFORGE_AS_FORGE: &str = "1.20.1";
const NEOFORGE_AS_FORGE_PATH: &str = "net/neoforged/forge";

/// A NeoForge version as Swoop stores it: packs and launchers write 1.20.1's either as
/// "47.1.106" or "1.20.1-47.1.106".
pub fn neoforge_version(named: &str) -> &str {
    named
        .strip_prefix(NEOFORGE_AS_FORGE)
        .and_then(|v| v.strip_prefix('-'))
        .unwrap_or(named)
}

/// Whether this NeoForge is one of 1.20.1's.
fn is_neoforge_as_forge(version: &str) -> bool {
    neoforge_version(version).starts_with("47.")
}

// ---------- versions ----------

/// The `<version>` entries of a Maven metadata file, in file order.
pub fn maven_versions(xml: &str) -> Vec<String> {
    xml.split("<version>")
        .skip(1)
        .filter_map(|s| s.split("</version>").next())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// NeoForge numbers its builds after the game: 1.21.1 → `21.1.x`, 1.21 → `21.0.x`,
/// 26.4 → `26.4.0.x`, 26.4.1 → `26.4.1.x`. 1.20.1 has Forge's numbers (`47.1.x`).
pub fn neoforge_prefix(game: &str) -> Option<String> {
    let parts: Vec<&str> = game.split('.').collect();
    if parts.iter().any(|p| p.parse::<u32>().is_err()) {
        return None; // snapshots
    }
    if parts[0] == "1" {
        let minor: u32 = parts.get(1)?.parse().ok()?;
        let patch = parts.get(2).copied().unwrap_or("0");
        if game == NEOFORGE_AS_FORGE {
            return Some("47.".into());
        }
        if minor < 20 || (minor == 20 && patch.parse::<u32>().ok()? < 2) {
            return None;
        }
        Some(format!("{minor}.{patch}."))
    } else {
        let patch = parts.get(2).copied().unwrap_or("0");
        Some(format!("{}.{}.{patch}.", parts[0], parts.get(1)?))
    }
}

/// Forge's Maven versions for `game`: "1.20.1-47.4.28", and on old versions
/// "1.8.9-11.15.1.2318-1.8.9". The label drops the game parts.
pub fn forge_builds_from(
    versions: &[String],
    promos: &HashMap<String, String>,
    game: &str,
) -> Vec<LoaderBuild> {
    if !has_installer(game) {
        return Vec::new();
    }
    let prefix = format!("{game}-");
    let suffix = format!("-{game}");
    let recommended = promos.get(&format!("{game}-recommended"));
    let mut out: Vec<LoaderBuild> = versions
        .iter()
        .filter(|v| v.starts_with(&prefix))
        .map(|v| {
            let label = v[prefix.len()..].trim_end_matches(&suffix).to_string();
            LoaderBuild {
                recommended: recommended == Some(&label),
                stable: true,
                version: v.clone(),
                label,
            }
        })
        .collect();
    out.sort_by(|a, b| compare_versions(&b.label, &a.label));
    // Newer Minecraft versions may have no "recommended" promotion yet.
    mark_recommended(&mut out);
    out
}

pub fn neoforge_builds_from(versions: &[String], game: &str) -> Vec<LoaderBuild> {
    let Some(prefix) = neoforge_prefix(game) else {
        return Vec::new();
    };
    let mut out: Vec<LoaderBuild> = versions
        .iter()
        .map(|v| neoforge_version(v))
        .filter(|v| v.starts_with(&prefix))
        .map(|v| LoaderBuild {
            version: v.to_string(),
            label: v.to_string(),
            stable: !v.contains("beta") && !v.contains("alpha"),
            recommended: false,
        })
        .collect();
    sort_newest_first(&mut out);
    out.dedup_by(|a, b| a.version == b.version); // one 1.20.1 build is listed both ways
    mark_recommended(&mut out);
    out
}

#[derive(Deserialize)]
struct Promos {
    promos: HashMap<String, String>,
}

/// The game version a Forge Maven version is for: "1.20.1-47.4.28" → "1.20.1".
pub fn forge_game(version: &str) -> Option<String> {
    let game = version.split('-').next()?;
    game.starts_with("1.").then(|| game.to_string())
}

fn has_installer(game: &str) -> bool {
    compare_versions(game, FORGE_OLDEST).is_ge()
}

/// The game version a NeoForge version is for, the reverse of `neoforge_prefix`:
/// "21.1.77" → "1.21.1", "21.0.3-beta" → "1.21", "26.4.0.34-beta" → "26.4",
/// "26.4.1.2" → "26.4.1". Snapshot builds ("0.25w14craftmine.3-beta") give None.
pub fn neoforge_game(version: &str) -> Option<String> {
    if is_neoforge_as_forge(version) {
        return Some(NEOFORGE_AS_FORGE.into());
    }
    let base = version.split('-').next()?;
    let parts: Vec<u32> = base
        .split('.')
        .map(|p| p.parse().ok())
        .collect::<Option<_>>()?;
    let (major, minor) = (*parts.first()?, *parts.get(1)?);
    if major < 20 {
        return None;
    }

    if major < 26 {
        return Some(if minor == 0 {
            format!("1.{major}")
        } else {
            format!("1.{major}.{minor}")
        });
    }
    let patch = *parts.get(2)?;
    Some(if patch == 0 {
        format!("{major}.{minor}")
    } else {
        format!("{major}.{minor}.{patch}")
    })
}

/// Game versions with at least one build, newest first.
pub async fn games(net: &Net, loader: Loader) -> Result<Vec<String>> {
    let (path, _) = artifact(loader);
    let url = format!("{}{path}/maven-metadata.xml", maven_base(loader));
    let xml = String::from_utf8(net.bytes(&url).await?)?;
    let map = if loader == Loader::NeoForge {
        neoforge_game
    } else {
        forge_game
    };
    let mut out: Vec<String> = Vec::new();
    for g in maven_versions(&xml).iter().filter_map(|v| map(v)) {
        if !out.contains(&g) && (loader == Loader::NeoForge || has_installer(&g)) {
            out.push(g);
        }
    }
    if loader == Loader::NeoForge {
        out.push(NEOFORGE_AS_FORGE.into()); // on a list of its own
    }
    out.sort_by(|a, b| compare_versions(b, a));
    Ok(out)
}

pub async fn builds(net: &Net, loader: Loader, game: &str) -> Result<Vec<LoaderBuild>> {
    let path = if loader == Loader::NeoForge && game == NEOFORGE_AS_FORGE {
        NEOFORGE_AS_FORGE_PATH
    } else {
        artifact(loader).0
    };
    let url = format!("{}{path}/maven-metadata.xml", maven_base(loader));
    let xml = String::from_utf8(net.bytes(&url).await?)?;
    let versions = maven_versions(&xml);
    Ok(if loader == Loader::NeoForge {
        neoforge_builds_from(&versions, game)
    } else {
        let promos = net
            .json::<Promos>(FORGE_PROMOS)
            .await
            .map(|p| p.promos)
            .unwrap_or_default();
        forge_builds_from(&versions, &promos, game)
    })
}

/// The Forge build a pack names, in any of the forms packs use ("14.23.5.2860",
/// "1.12.2-14.23.5.2860", "1.7.10-10.13.4.1614-1.7.10", "forge-1.7.10-10.13.3.1395-1710ls",
/// "1.12.2-forge-14.23.5.2860", "1.7.10-Forge10.13.4.1614-1.7.10"), as just the build number.
pub fn forge_build_number(game: &str, named: &str) -> Option<String> {
    let mut rest = named.trim();
    // Everything up to "forge" (any case) goes, then the game version on either side.
    if let Some(i) = rest.to_ascii_lowercase().rfind("forge") {
        rest = &rest[i + 5..];
    }
    let rest = rest.trim_start_matches(['-', '_']);
    let rest = rest.strip_prefix(&format!("{game}-")).unwrap_or(rest);
    // The build is the leading run of digits and dots.
    let build: String = rest
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.')
        .collect();
    let build = build.trim_end_matches('.');
    (build.contains('.')).then(|| build.to_string())
}

/// Forge's Maven version for a build number, from its builds for `game` (old versions carry
/// the game twice, "1.7.10-10.13.4.1614-1.7.10"); `<game>-<build>` when it isn't listed.
pub fn forge_maven_for(builds: &[LoaderBuild], game: &str, build: &str) -> String {
    builds
        .iter()
        .find(|b| b.label == build)
        .map(|b| b.version.clone())
        .unwrap_or_else(|| format!("{game}-{build}"))
}

/// The Maven version of the Forge a pack names (see [`forge_build_number`]); Forge's
/// recommended build for `game` when the name can't be read.
pub async fn resolve_forge(net: &Net, game: &str, named: Option<&str>) -> Result<String> {
    if !has_installer(game) {
        bail!(
            "Swoop can install Forge for Minecraft {FORGE_OLDEST} and newer, and this needs it for {game}"
        );
    }
    let builds = builds(net, Loader::Forge, game).await?;
    if let Some(build) = named.and_then(|n| forge_build_number(game, n)) {
        return Ok(forge_maven_for(&builds, game, &build));
    }
    crate::loader::pick_default(&builds)
        .with_context(|| format!("no Forge build for Minecraft {game}"))
}

// ---------- the installer ----------

/// What an installer says to do, read and ready for `install.rs`.
pub struct Setup {
    pub loader: Loader,
    /// Maven version ("1.20.1-47.4.28").
    pub version: String,
    /// The launch profile, on top of vanilla.
    pub child: VersionJson,
    installer: PathBuf,
    /// Modern installers: what to run after the downloads.
    modern: Option<ModernProfile>,
    /// Legacy installers: the universal jar's entry and where it goes.
    legacy_universal: Option<(String, String)>,
}

#[derive(Deserialize, Clone)]
struct ModernProfile {
    #[serde(default)]
    data: HashMap<String, SideValue>,
    #[serde(default)]
    processors: Vec<Processor>,
    #[serde(default)]
    libraries: Vec<crate::version::Library>,
}

#[derive(Deserialize, Clone)]
struct SideValue {
    client: String,
}

#[derive(Deserialize, Clone)]
struct Processor {
    #[serde(default)]
    sides: Option<Vec<String>>,
    jar: String,
    #[serde(default)]
    classpath: Vec<String>,
    #[serde(default)]
    args: Vec<String>,
    #[serde(default)]
    outputs: HashMap<String, String>,
}

impl Processor {
    fn runs_on_client(&self) -> bool {
        self.sides
            .as_ref()
            .is_none_or(|s| s.iter().any(|x| x == "client"))
    }
}

fn installer_url(loader: Loader, version: &str) -> String {
    if loader == Loader::NeoForge && is_neoforge_as_forge(version) {
        let full = format!("{NEOFORGE_AS_FORGE}-{}", neoforge_version(version));
        return format!(
            "{NEOFORGE_MAVEN}{NEOFORGE_AS_FORGE_PATH}/{full}/forge-{full}-installer.jar"
        );
    }
    let (path, name) = artifact(loader);
    format!(
        "{}{path}/{version}/{name}-{version}-installer.jar",
        maven_base(loader)
    )
}

/// Download (once) and read the installer for `version`.
pub async fn prepare(net: &Net, dirs: &Dirs, loader: Loader, version: &str) -> Result<Setup> {
    crate::loader::check_version(version)?;
    let (_, name) = artifact(loader);
    let installer = dirs
        .root
        .join("installers")
        .join(name)
        .join(format!("{name}-{version}-installer.jar"));
    if !installer.is_file() {
        let url = installer_url(loader, version);
        let bytes = checked_download(net, &url)
            .await
            .with_context(|| format!("downloading the {name} {version} installer"))?;
        crate::net::write_atomic(&installer, &bytes)?;
    }
    read_installer(loader, version, &installer)
}

/// A file from a Maven and its published SHA-1 (both loaders' Mavens have a `.sha1` next to
/// each file). The installer is run, so without a checksum it isn't used.
async fn checked_download(net: &Net, url: &str) -> Result<Vec<u8>> {
    let bytes = net.bytes(url).await?;
    let want = net
        .bytes(&format!("{url}.sha1"))
        .await
        .context("couldn't get its checksum")?;
    let want = String::from_utf8_lossy(&want).trim().to_ascii_lowercase();
    if crate::net::sha1_hex(&bytes) != want {
        bail!("it didn't match its checksum");
    }
    Ok(bytes)
}

fn read_entry(installer: &Path, name: &str) -> Result<Vec<u8>> {
    let mut zip = zip::ZipArchive::new(std::fs::File::open(installer)?)?;
    let mut file = zip
        .by_name(name.trim_start_matches('/'))
        .with_context(|| format!("the installer has no {name}"))?;
    let mut buf = Vec::new();
    file.read_to_end(&mut buf)?;
    Ok(buf)
}

fn read_installer(loader: Loader, version: &str, installer: &Path) -> Result<Setup> {
    let profile: Value = serde_json::from_slice(&read_entry(installer, "install_profile.json")?)
        .context("reading install_profile.json")?;

    if let (Some(info), Some(install)) = (profile.get("versionInfo"), profile.get("install")) {
        // Legacy: the version JSON is inline; the universal jar is inside the installer.
        let mut child = legacy_version_json(info.clone())?;
        if loader == Loader::Forge {
            run_on_java_8(&mut child, version);
        }
        let file = install["filePath"]
            .as_str()
            .context("no install.filePath")?;
        let path = install["path"].as_str().context("no install.path")?;
        return Ok(Setup {
            loader,
            version: version.to_string(),
            child,
            installer: installer.to_path_buf(),
            modern: None,
            legacy_universal: Some((file.to_string(), maven_path(path, None)?)),
        });
    }

    let json_name = profile["json"].as_str().unwrap_or("/version.json");
    let child: VersionJson = serde_json::from_slice(&read_entry(installer, json_name)?)
        .context("reading the installer's version.json")?;
    let modern: ModernProfile =
        serde_json::from_value(profile).context("reading install_profile.json")?;
    Ok(Setup {
        loader,
        version: version.to_string(),
        child,
        installer: installer.to_path_buf(),
        modern: Some(modern),
        legacy_universal: None,
    })
}

/// Legacy `versionInfo`: drop server-only libraries and point old Maven URLs at today's.
fn legacy_version_json(mut info: Value) -> Result<VersionJson> {
    if let Some(libs) = info.get_mut("libraries").and_then(Value::as_array_mut) {
        libs.retain(|l| l.get("clientreq").and_then(Value::as_bool) != Some(false));
        for lib in libs.iter_mut() {
            if let Some(url) = lib.get("url").and_then(Value::as_str) {
                let fixed = fix_maven_url(url);
                lib["url"] = Value::String(fixed);
            }
        }
    }
    Ok(serde_json::from_value(info)?)
}

/// "1.7.10-10.13.4.1614-1.7.10" → "1.7.10", "10.13.4.1614".
fn game_and_build(version: &str) -> (&str, &str) {
    let mut parts = version.split('-');
    (
        parts.next().unwrap_or_default(),
        parts.next().unwrap_or_default(),
    )
}

/// Whether this Forge (its Maven version) can load Swoop's mods. Early 1.7.10 and 1.8 builds,
/// which old modpacks use, can't read classes made for Java 8.
pub fn loads_swoop(version: &str) -> bool {
    let (game, build) = game_and_build(version);
    let since = match game {
        "1.7.10" => "10.13.2.1307",
        "1.8" => "11.14.0.1296",
        _ => return true,
    };
    compare_versions(build, since).is_ge()
}

/// Old Forge on a current Java 8. `version` is Forge's Maven version.
fn run_on_java_8(child: &mut VersionJson, version: &str) {
    let (game, build) = game_and_build(version);
    // Forge's own fixes for all of this came with 10.13.1.1217.
    if compare_versions(build, "10.13.1.1217").is_ge() {
        return;
    }
    // It wants Mojang's signature on the game's jar, which Java stopped accepting (SHA-1).
    // Swoop has checked the jar against Mojang's checksum.
    let mut jvm = vec!["-Dfml.ignoreInvalidMinecraftCertificates=true"];
    if game == "1.5.2" {
        // Else it keeps worlds, mods and settings in the official launcher's folder.
        jvm.push("-Dminecraft.applet.TargetDirectory=${game_directory}");
    }
    // It stops with a ConcurrentModificationException since Java 8u20; this is Forge's fix for
    // builds that are out. Older ones don't have the sorting it's about, and can't load it.
    if compare_versions(build, "9.11.1.937").is_ge() {
        child.libraries.push(Library {
            sha1: Some("f4950fef67462a42e02e5a94d0750050be08b424".into()),
            ..library("net.minecraftforge:legacyjavafixer:2.0.1", FORGE_MAVEN)
        });
        jvm.push("-Dfml.coreMods.load=net.minecraftforge.legacyjavafixer.LoadingPlugin");
    }
    child
        .arguments
        .get_or_insert_default()
        .jvm
        .extend(jvm.into_iter().map(|a| Argument::Plain(a.into())));
}

fn library(name: &str, maven: &str) -> Library {
    Library {
        name: name.into(),
        url: Some(maven.into()),
        downloads: None,
        sha1: None,
        size: None,
        rules: None,
        natives: None,
        extract: None,
    }
}

/// Forge up to 1.7.2 reads every class with an ASM that stops at Java 7's, and the arm64
/// LWJGL 2 is made for Java 8: give it the ASM that Forge itself moved to in 1.7.10.
pub fn read_java_8(libs: &mut [Library]) {
    if !libs
        .iter()
        .any(|l| l.name.starts_with("org.lwjgl.lwjgl:lwjgl:2.9.4"))
    {
        return;
    }
    for lib in libs.iter_mut() {
        if lib.base_key() == "org.ow2.asm:asm-all" && lib.version().starts_with("4.") {
            *lib = Library {
                sha1: Some("4333508b8dd8ee72aa4e39afa713b3a74579b773".into()),
                ..library(
                    "org.ow2.asm:asm-all:5.0.3",
                    "https://libraries.minecraft.net/",
                )
            };
        }
    }
}

fn fml_lib(dirs: &Dirs) -> PathBuf {
    dirs.libraries()
        .join("net/minecraftforge/fmllibs")
        .join(FML_1_5_2.0)
}

/// Put what this Forge would fetch for itself in the instance's folder, where it looks first.
pub fn place_in_game_dir(dirs: &Dirs, loader: Loader, game: &str, game_dir: &Path) -> Result<()> {
    if loader != Loader::Forge || game != "1.5.2" {
        return Ok(());
    }
    let bytes = std::fs::read(fml_lib(dirs)).context("reading Forge's own library")?;
    let to = game_dir.join("lib").join(FML_1_5_2.0);
    if std::fs::read(&to).ok().as_ref() != Some(&bytes) {
        std::fs::create_dir_all(game_dir.join("lib"))?;
        crate::net::write_atomic(&to, &bytes)?;
    }
    Ok(())
}

/// `files.minecraftforge.net/maven` moved to `maven.minecraftforge.net`; also force https.
pub fn fix_maven_url(url: &str) -> String {
    let url = url.replace("http://", "https://");
    url.replace("https://files.minecraftforge.net/maven/", FORGE_MAVEN)
}

impl Setup {
    /// Files that aren't on the game's classpath: libraries the processors need, and what
    /// [`place_in_game_dir`] copies.
    pub fn tool_downloads(&self, dirs: &Dirs) -> Vec<Download> {
        if self.loader == Loader::Forge && forge_game(&self.version).as_deref() == Some("1.5.2") {
            return vec![Download {
                url: format!("{FMLLIBS}{}", FML_1_5_2.0),
                path: fml_lib(dirs),
                sha1: Some(FML_1_5_2.1.into()),
                size: None,
            }];
        }
        let Some(m) = &self.modern else {
            return Vec::new();
        };
        if !m.processors.iter().any(Processor::runs_on_client) {
            return Vec::new();
        }
        // Every listed version: tools pin their own (two jopt-simple versions, say), so
        // no deduplication by artifact here.
        m.libraries
            .iter()
            .filter_map(|l| l.resolve())
            .filter(|l| !l.url.is_empty())
            .map(|l| Download {
                url: l.url,
                path: dirs.libraries().join(&l.path),
                sha1: l.sha1,
                size: l.size,
            })
            .collect()
    }

    /// Put the files that ship inside the installer where the launcher expects them:
    /// everything under `maven/` (modern) or the universal jar (legacy).
    pub fn place_embedded(&self, dirs: &Dirs) -> Result<()> {
        let mut zip = zip::ZipArchive::new(std::fs::File::open(&self.installer)?)?;
        if let Some((entry, path)) = &self.legacy_universal {
            let out = dirs.libraries().join(path);
            if !out.is_file() {
                let mut file = zip
                    .by_name(entry)
                    .context("no universal jar in the installer")?;
                let mut buf = Vec::new();
                file.read_to_end(&mut buf)?;
                crate::net::write_atomic(&out, &buf)?;
            }
            return Ok(());
        }
        for i in 0..zip.len() {
            let mut file = zip.by_index(i)?;
            let name = file.name()?.into_owned();
            let Some(rel) = name.strip_prefix("maven/") else {
                continue;
            };
            // Plain names only: no `..`, root or drive, with either kind of slash.
            let Some(rel) = crate::paths::normal_rel(rel).filter(|_| !file.is_dir()) else {
                continue;
            };
            let out = dirs.libraries().join(rel);
            if out.is_file() && out.metadata().map(|m| m.len()).ok() == Some(file.size()) {
                continue;
            }
            let mut buf = Vec::new();
            file.read_to_end(&mut buf)?;
            crate::net::write_atomic(&out, &buf)?;
        }
        Ok(())
    }

    fn done_marker(&self, dirs: &Dirs) -> PathBuf {
        let (_, name) = artifact(self.loader);
        dirs.root
            .join("installers")
            .join(name)
            .join(format!("{name}-{}.done", self.version))
    }

    /// Run the client processors (once per loader version), checking declared outputs.
    pub fn run_processors(
        &self,
        dirs: &Dirs,
        java: &Path,
        game: &str,
        client_jar: &Path,
        report: &Reporter,
    ) -> Result<()> {
        let Some(m) = &self.modern else {
            return Ok(());
        };
        let procs: Vec<&Processor> = m.processors.iter().filter(|p| p.runs_on_client()).collect();
        if procs.is_empty() || self.done_marker(dirs).is_file() {
            return Ok(());
        }
        let (_, name) = artifact(self.loader);
        report(Event::Stage(format!(
            "Setting up {name} (patching Minecraft)"
        )));

        let work = dirs
            .root
            .join("installers")
            .join(name)
            .join(format!("{name}-{}-data", self.version));
        let data = self.data_values(dirs, game, client_jar, &work)?;
        let total = procs.len();
        for (i, p) in procs.iter().enumerate() {
            run_one(p, &data, dirs, java)
                .with_context(|| format!("{name} installer step {} ({})", i + 1, p.jar))?;
            report(Event::Progress { done: i + 1, total });
        }
        std::fs::write(self.done_marker(dirs), b"ok")?;
        let _ = std::fs::remove_dir_all(&work);
        Ok(())
    }

    /// The installer's data values for the client, plus the built-in ones.
    fn data_values(
        &self,
        dirs: &Dirs,
        game: &str,
        client_jar: &Path,
        work: &Path,
    ) -> Result<HashMap<String, String>> {
        let m = self.modern.as_ref().unwrap();
        let path = |p: &Path| p.to_string_lossy().into_owned();
        let mut data: HashMap<String, String> = HashMap::from([
            ("SIDE".into(), "client".into()),
            ("MINECRAFT_JAR".into(), path(client_jar)),
            ("MINECRAFT_VERSION".into(), game.into()),
            ("ROOT".into(), path(&dirs.root)),
            ("INSTALLER".into(), path(&self.installer)),
            ("LIBRARY_DIR".into(), path(&dirs.libraries())),
        ]);
        for (key, value) in &m.data {
            let v = &value.client;
            let resolved =
                if let Some(coord) = v.strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
                    path(&dirs.libraries().join(maven_path(coord, None)?))
                } else if let Some(lit) = v.strip_prefix('\'').and_then(|s| s.strip_suffix('\'')) {
                    lit.to_string()
                } else if let Some(entry) = v.strip_prefix('/') {
                    // A file inside the installer (e.g. /data/client.lzma): extract it.
                    let rel = crate::paths::normal_rel(entry)
                        .with_context(|| format!("the installer names an unsafe file: {v}"))?;
                    let out = work.join(rel);
                    if !out.is_file() {
                        crate::net::write_atomic(&out, &read_entry(&self.installer, v)?)?;
                    }
                    path(&out)
                } else {
                    v.clone()
                };
            data.insert(key.clone(), resolved);
        }
        Ok(data)
    }
}

/// `[group:artifact:version]` → library path; `{KEY}` → data value.
fn substitute(arg: &str, data: &HashMap<String, String>, dirs: &Dirs) -> Result<String> {
    if let Some(coord) = arg.strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
        let path = dirs.libraries().join(maven_path(coord, None)?);
        return Ok(path.to_string_lossy().into_owned());
    }
    let mut out = arg.to_string();
    for (k, v) in data {
        out = out.replace(&format!("{{{k}}}"), v);
    }
    Ok(out)
}

fn main_class(jar: &Path) -> Result<String> {
    let mut zip = zip::ZipArchive::new(std::fs::File::open(jar)?)?;
    let mut manifest = String::new();
    zip.by_name("META-INF/MANIFEST.MF")?
        .read_to_string(&mut manifest)?;
    manifest
        .lines()
        .find_map(|l| l.strip_prefix("Main-Class:"))
        .map(|s| s.trim().to_string())
        .context("the processor jar has no Main-Class")
}

fn outputs_ok(p: &Processor, data: &HashMap<String, String>, dirs: &Dirs) -> bool {
    !p.outputs.is_empty()
        && p.outputs.iter().all(|(file, sha)| {
            let (Ok(file), Ok(want)) = (substitute(file, data, dirs), substitute(sha, data, dirs))
            else {
                return false;
            };
            std::fs::read(&file).is_ok_and(|b| crate::net::sha1_hex(&b) == want.trim_matches('\''))
        })
}

fn run_one(p: &Processor, data: &HashMap<String, String>, dirs: &Dirs, java: &Path) -> Result<()> {
    if outputs_ok(p, data, dirs) {
        return Ok(());
    }
    let jar = dirs.libraries().join(maven_path(&p.jar, None)?);
    let main = main_class(&jar)?;
    let sep = os::current().classpath_separator();
    let mut classpath = vec![jar.to_string_lossy().into_owned()];
    for c in &p.classpath {
        let path = dirs.libraries().join(maven_path(c, None)?);
        classpath.push(path.to_string_lossy().into_owned());
    }
    let classpath = classpath.join(sep);
    let args = p
        .args
        .iter()
        .map(|a| substitute(a, data, dirs))
        .collect::<Result<Vec<String>>>()?;
    let output = std::process::Command::new(java)
        .arg("-cp")
        .arg(&classpath)
        .arg(&main)
        .args(&args)
        .current_dir(&dirs.root)
        .output()
        .with_context(|| format!("starting {}", java.display()))?;
    if !output.status.success() {
        let log = String::from_utf8_lossy(&output.stdout).into_owned()
            + &String::from_utf8_lossy(&output.stderr);
        let tail: Vec<&str> = log.lines().rev().take(15).collect();
        bail!(
            "exited with {}: {}",
            output.status,
            tail.into_iter().rev().collect::<Vec<_>>().join("\n")
        );
    }
    for (file, sha) in &p.outputs {
        let file = substitute(file, data, dirs)?;
        let want = substitute(sha, data, dirs)?;
        let got = std::fs::read(&file)
            .map(|b| crate::net::sha1_hex(&b))
            .with_context(|| format!("missing output {file}"))?;
        if got != want.trim_matches('\'') {
            bail!("{file} didn't match its expected checksum");
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    #[test]
    fn game_versions_from_maven_versions() {
        assert_eq!(
            super::forge_game("1.20.1-47.4.28").as_deref(),
            Some("1.20.1")
        );
        assert_eq!(
            super::forge_game("1.8.9-11.15.1.2318-1.8.9").as_deref(),
            Some("1.8.9")
        );
        assert_eq!(super::neoforge_game("21.1.77").as_deref(), Some("1.21.1"));
        assert_eq!(super::neoforge_game("21.0.3-beta").as_deref(), Some("1.21"));
        assert_eq!(super::neoforge_game("20.2.88").as_deref(), Some("1.20.2"));
        assert_eq!(
            super::neoforge_game("26.4.0.34-beta").as_deref(),
            Some("26.4")
        );
        assert_eq!(super::neoforge_game("26.4.1.2").as_deref(), Some("26.4.1"));
        assert_eq!(super::neoforge_game("0.25w14craftmine.3-beta"), None);
        for g in ["1.20.2", "1.21", "1.21.1", "26.4", "26.4.1"] {
            let prefix = super::neoforge_prefix(g).unwrap();
            assert_eq!(
                super::neoforge_game(&format!("{prefix}5")).as_deref(),
                Some(g)
            );
        }
    }

    use super::*;

    fn v(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn reads_forge_builds_named_by_packs() {
        let n = |game, s| forge_build_number(game, s);
        assert_eq!(n("1.12.2", "14.23.5.2860").as_deref(), Some("14.23.5.2860"));
        assert_eq!(
            n("1.12.2", "1.12.2-14.23.5.2860").as_deref(),
            Some("14.23.5.2860")
        );
        assert_eq!(
            n("1.12.2", "1.12.2-forge-14.23.5.2860").as_deref(),
            Some("14.23.5.2860")
        );
        assert_eq!(
            n("1.7.10", "1.7.10-Forge10.13.4.1614-1.7.10").as_deref(),
            Some("10.13.4.1614")
        );
        assert_eq!(
            n("1.7.10", "forge-1.7.10-10.13.3.1395-1710ls-universal.jar").as_deref(),
            Some("10.13.3.1395")
        );
        assert_eq!(n("1.7.10", "forge"), None);
        let builds = forge_builds_from(
            &v(&["1.7.10-10.13.4.1614-1.7.10", "1.12.2-14.23.5.2860"]),
            &HashMap::new(),
            "1.7.10",
        );
        assert_eq!(
            forge_maven_for(&builds, "1.7.10", "10.13.4.1614"),
            "1.7.10-10.13.4.1614-1.7.10"
        );
        assert_eq!(
            forge_maven_for(&builds, "1.7.10", "10.13.0.1"),
            "1.7.10-10.13.0.1"
        );
    }

    #[test]
    fn reads_maven_metadata() {
        let xml = "<metadata><versioning><versions><version>1.20.1-47.4.28</version>\n<version>1.8.9-11.15.1.2318-1.8.9</version></versions></versioning></metadata>";
        assert_eq!(
            maven_versions(xml),
            v(&["1.20.1-47.4.28", "1.8.9-11.15.1.2318-1.8.9"])
        );
    }

    #[test]
    fn neoforge_numbering() {
        assert_eq!(neoforge_prefix("1.21.1").as_deref(), Some("21.1."));
        assert_eq!(neoforge_prefix("1.21").as_deref(), Some("21.0."));
        assert_eq!(neoforge_prefix("1.20.2").as_deref(), Some("20.2."));
        assert_eq!(neoforge_prefix("1.20.1").as_deref(), Some("47."));
        assert_eq!(neoforge_prefix("1.20"), None);
        assert_eq!(neoforge_prefix("26.4").as_deref(), Some("26.4.0."));
        assert_eq!(neoforge_prefix("26.4.1").as_deref(), Some("26.4.1."));
        assert_eq!(neoforge_prefix("24w14a"), None);
        let list = neoforge_builds_from(
            &v(&[
                "21.1.9",
                "21.1.10",
                "21.10.1",
                "26.4.0.33-beta",
                "26.4.0.34-beta",
            ]),
            "1.21.1",
        );
        assert_eq!(
            list.iter().map(|b| b.version.as_str()).collect::<Vec<_>>(),
            ["21.1.10", "21.1.9"]
        );
        assert!(list[0].recommended);
        let betas = neoforge_builds_from(&v(&["26.4.0.33-beta", "26.4.0.34-beta"]), "26.4");
        assert_eq!(betas[0].version, "26.4.0.34-beta");
        assert!(!betas[0].stable && !betas[0].recommended);
    }

    #[test]
    fn forge_versions_and_promos() {
        let promos = HashMap::from([("1.8.9-recommended".to_string(), "11.15.1.2318".to_string())]);
        let list = forge_builds_from(
            &v(&[
                "1.8.9-11.15.1.1722",
                "1.8.9-11.15.1.2318-1.8.9",
                "1.8.8-11.15.0.1655",
                "1.20.1-47.4.28",
            ]),
            &promos,
            "1.8.9",
        );
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].version, "1.8.9-11.15.1.2318-1.8.9");
        assert_eq!(list[0].label, "11.15.1.2318");
        assert!(list[0].recommended && !list[1].recommended);
    }

    #[test]
    fn no_forge_without_an_installer() {
        let list = v(&["1.4.7-6.6.2.534", "1.5.1-7.7.2.682", "1.5.2-7.8.1.738"]);
        for (game, builds) in [("1.4.7", 0), ("1.5.1", 0), ("1.5.2", 1)] {
            let found = forge_builds_from(&list, &HashMap::new(), game);
            assert_eq!(found.len(), builds, "{game}");
        }
        assert!(has_installer("1.10") && has_installer("1.21.11"));
    }

    #[test]
    fn old_forge_gets_what_java_8_needs() {
        for (version, args, fixer) in [
            ("1.5.2-7.8.1.738", 2, false),
            ("1.6.2-9.10.1.871", 1, false),
            ("1.6.4-9.11.1.935", 1, false),
            ("1.6.4-9.11.1.1345", 2, true),
            ("1.7.2-10.12.2.1161-mc172", 2, true),
            ("1.7.10-10.13.0.1208", 2, true),
            ("1.7.10-10.13.4.1614-1.7.10", 0, false),
            ("1.8.9-11.15.1.2318-1.8.9", 0, false),
        ] {
            let info = serde_json::json!({ "id": "forge", "libraries": [] });
            let mut child = legacy_version_json(info).unwrap();
            run_on_java_8(&mut child, version);
            let jvm = child.arguments.map_or(0, |a| a.jvm.len());
            assert_eq!(jvm, args, "{version}");
            assert_eq!(!child.libraries.is_empty(), fixer, "{version}");
        }
    }

    #[test]
    fn early_forge_goes_without_swoop() {
        assert!(!loads_swoop("1.7.10-10.13.2.1291"));
        assert!(loads_swoop("1.7.10-10.13.4.1614-1.7.10"));
        assert!(!loads_swoop("1.8-11.14.0.1290-1.8"));
        assert!(loads_swoop("1.8.9-11.15.1.2318-1.8.9"));
        assert!(loads_swoop("1.20.1-47.4.28"));
    }

    #[test]
    fn newer_asm_only_with_the_java_8_lwjgl() {
        for (lwjgl, asm) in [("2.9.4+legacyfabric.18", "5.0.3"), ("2.9.0", "4.1")] {
            let mut libs = vec![
                library("org.ow2.asm:asm-all:4.1", FORGE_MAVEN),
                library(&format!("org.lwjgl.lwjgl:lwjgl:{lwjgl}"), FORGE_MAVEN),
            ];
            read_java_8(&mut libs);
            assert_eq!(libs[0].version(), asm, "{lwjgl}");
        }
    }

    #[test]
    fn legacy_profiles_drop_server_libs_and_fix_urls() {
        let info = serde_json::json!({
            "id": "1.8.9-forge", "mainClass": "net.minecraft.launchwrapper.Launch",
            "libraries": [
                {"name": "jline:jline:2.13", "url": "http://files.minecraftforge.net/maven/", "clientreq": false},
                {"name": "org.scala-lang:scala-library:2.11.1", "url": "http://files.minecraftforge.net/maven/", "clientreq": true},
                {"name": "net.minecraft:launchwrapper:1.12", "serverreq": true}
            ]
        });
        let v = legacy_version_json(info).unwrap();
        assert_eq!(v.libraries.len(), 2);
        assert_eq!(v.libraries[0].url.as_deref(), Some(FORGE_MAVEN));
    }

    #[tokio::test]
    async fn installers_need_their_checksum() {
        let sha1 = crate::net::sha1_hex(b"installer");
        let (base, _) =
            crate::cloud::tests::mock(std::sync::Arc::new(move |r| match r.path.as_str() {
                "/good.jar" | "/bad.jar" | "/none.jar" | "/empty.jar" => {
                    (200, vec![], "installer".into())
                }
                "/good.jar.sha1" => (200, vec![], format!("{sha1}\n")),
                "/bad.jar.sha1" => (200, vec![], "0".repeat(40)),
                "/empty.jar.sha1" => (200, vec![], String::new()),
                _ => (404, vec![], String::new()),
            }))
            .await;
        let net = Net::new().unwrap();
        let get = |name: &str| {
            let (net, url) = (net.clone(), format!("{base}/{name}.jar"));
            async move { checked_download(&net, &url).await }
        };
        let (good, bad, none, empty) =
            tokio::join!(get("good"), get("bad"), get("none"), get("empty"));
        assert_eq!(good.unwrap(), b"installer");
        assert!(bad.is_err());
        assert!(none.is_err(), "no checksum, no installer");
        assert!(empty.is_err());
    }

    #[tokio::test]
    async fn loader_versions_stay_in_their_folder() {
        let dirs = Dirs {
            root: PathBuf::from("/nowhere"),
        };
        let net = Net::new().unwrap();
        let r = prepare(&net, &dirs, Loader::Forge, "../../x").await;
        assert!(
            r.err()
                .unwrap()
                .to_string()
                .contains("isn't a loader version")
        );
    }

    #[test]
    fn substitution() {
        let dirs = Dirs {
            root: PathBuf::from("/swoop"),
        };
        let data = HashMap::from([
            ("SIDE".to_string(), "client".to_string()),
            ("ROOT".to_string(), "/swoop".to_string()),
        ]);
        assert_eq!(substitute("{SIDE}", &data, &dirs).unwrap(), "client");
        assert_eq!(
            substitute("{ROOT}/libraries/", &data, &dirs).unwrap(),
            "/swoop/libraries/"
        );
        assert!(
            substitute("[net.minecraft:client:1.20.1:slim]", &data, &dirs)
                .unwrap()
                .replace('\\', "/")
                .ends_with("libraries/net/minecraft/client/1.20.1/client-1.20.1-slim.jar")
        );
        assert!(
            substitute("[de.oceanlabs.mcp:mcp_config:1.20.1@zip]", &data, &dirs)
                .unwrap()
                .ends_with("mcp_config-1.20.1.zip")
        );
    }

    #[test]
    fn processor_sides() {
        let p = |sides: Option<Vec<&str>>| Processor {
            sides: sides.map(|s| s.into_iter().map(String::from).collect()),
            jar: String::new(),
            classpath: vec![],
            args: vec![],
            outputs: HashMap::new(),
        };
        assert!(p(None).runs_on_client());
        assert!(p(Some(vec!["client"])).runs_on_client());
        assert!(!p(Some(vec!["server"])).runs_on_client());
    }

    #[test]
    fn neoforge_for_1_20_1_is_published_as_forge() {
        let listed = ["1.20.1-47.1.82", "1.20.1-47.1.106", "47.1.82"].map(String::from);
        let builds: Vec<String> = neoforge_builds_from(&listed, "1.20.1")
            .into_iter()
            .map(|b| b.version)
            .collect();
        assert_eq!(builds, ["47.1.106", "47.1.82"]);
        // However a pack writes it, it's the same build.
        for named in ["47.1.106", "1.20.1-47.1.106"] {
            assert_eq!(neoforge_version(named), "47.1.106");
            assert_eq!(super::neoforge_game(named).as_deref(), Some("1.20.1"));
            assert_eq!(
                installer_url(Loader::NeoForge, named),
                "https://maven.neoforged.net/releases/net/neoforged/forge/1.20.1-47.1.106/forge-1.20.1-47.1.106-installer.jar"
            );
        }
        assert_eq!(neoforge_version("21.1.77"), "21.1.77");
    }
}
