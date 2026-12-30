//! Turns "Minecraft X with loader Y" into files on disk, ready to launch.

use crate::instance::{self, Instance};
use crate::net::Download;
use crate::prefs::Prefs;
use crate::profile::LaunchOverrides;
use crate::version::{self, Manifest, ResolvedLibrary, VersionJson};
use crate::{Dirs, Event, Loader, Net, Reporter, components, forge, hooks, java, loader};
use anyhow::{Context, Result};
use serde::Deserialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::time::Duration;

const RESOURCES_URL: &str = "https://resources.download.minecraft.net";
/// How long Mojang's list of versions is used before asking for a new one, for a version
/// that's already here. A version it doesn't have yet is always asked for.
const MANIFEST_AGE: Duration = Duration::from_secs(24 * 60 * 60);

/// Everything `launch` needs. All paths are absolute.
#[derive(Debug, Clone)]
pub struct Installed {
    pub game_version: String,
    /// The mod loader this was installed with.
    pub loader: crate::Loader,
    /// The loader's build; none for vanilla.
    pub loader_version: Option<String>,
    /// Merged version JSON (loader profile applied).
    pub version: VersionJson,
    pub java: PathBuf,
    pub client_jar: PathBuf,
    pub classpath: Vec<PathBuf>,
    /// Natives jars and the entries to skip when extracting them.
    pub natives: Vec<(PathBuf, Vec<String>)>,
    pub assets_root: PathBuf,
    pub assets_index: String,
    /// Old versions (pre-1.7.3) read assets from a flat copy of named files.
    pub legacy_assets: Option<LegacyAssets>,
    /// Log4j config that patches Log4Shell, with its JVM argument.
    pub logging: Option<(PathBuf, String)>,
    /// Extra JVM args from the install (e.g. compat mods to load), with the full Swoop layer.
    pub jvm_args: Vec<String>,
    /// The same with Swoop Core only, and with no Swoop mod at all.
    pub jvm_args_core: Vec<String>,
    pub jvm_args_off: Vec<String>,
}

impl Installed {
    /// The launcher's extra JVM args for a Swoop layer. If the game folder's `mods/` already
    /// has Swoop (an imported standalone Swoop pack), none of Swoop's jars are added again
    /// (see [`crate::compat::args_for_mods`]).
    pub fn compat_args(&self, layer: crate::compat::SwoopLayer, game_dir: &Path) -> Vec<String> {
        use crate::compat::SwoopLayer;
        let args = match layer {
            SwoopLayer::Full => &self.jvm_args,
            SwoopLayer::Core => &self.jvm_args_core,
            SwoopLayer::Off => &self.jvm_args_off,
        };
        crate::compat::args_for_mods(args, &self.jvm_args_off, game_dir)
    }
}

#[derive(Debug, Clone)]
pub struct LegacyAssets {
    pub objects: Vec<(String, String)>, // (name, hash)
    pub dir: PathBuf,
    /// "map_to_resources": copy into `<gameDir>/resources` instead.
    pub into_game_dir: bool,
}

#[derive(Deserialize)]
struct AssetIndex {
    objects: HashMap<String, AssetObject>,
    #[serde(default, rename = "virtual")]
    is_virtual: bool,
    #[serde(default)]
    map_to_resources: bool,
}

#[derive(Deserialize)]
struct AssetObject {
    hash: String,
    size: u64,
}

/// Install with the loader's default version (see `install_version`).
pub async fn install(
    net: &Net,
    dirs: &Dirs,
    game: &str,
    loader: Loader,
    report: &Reporter,
) -> Result<Installed> {
    install_version(net, dirs, game, loader, None, report).await
}

/// Install `game` with `loader` at `loader_version` (the default build when `None`).
pub async fn install_version(
    net: &Net,
    dirs: &Dirs,
    game: &str,
    loader: Loader,
    loader_version: Option<&str>,
    report: &Reporter,
) -> Result<Installed> {
    install_with(net, dirs, game, loader, loader_version, None, report).await
}

/// Install what an instance plays: its version and loader, with its own components
/// (components.rs: extra libraries, jar mods, version patches) applied. What Play uses.
///
/// An instance on the recommended loader build keeps the one it got first (saved in
/// `instance.json`), so later launches don't look it up and its mods don't meet a new loader
/// unasked. Choosing "Recommended" again (Version tab) moves it to today's.
pub async fn install_instance(
    net: &Net,
    dirs: &Dirs,
    inst: &Instance,
    report: &Reporter,
) -> Result<Installed> {
    let dir = inst.dir(dirs);
    let components = components::load(&dir)?;
    let installed = install_with(
        net,
        dirs,
        &inst.game_version,
        inst.loader(),
        inst.loader_version.as_deref(),
        Some((&dir, &components, &inst.profile.launch)),
        report,
    )
    .await?;
    if inst.loader_version.is_none()
        && let Some(v) = &installed.loader_version
    {
        keep_loader(dirs, inst, v)?;
    }
    Ok(installed)
}

/// Save the loader build an instance was installed with. The file is read again: a pack
/// install or the player may have changed the instance in the meantime.
fn keep_loader(dirs: &Dirs, inst: &Instance, version: &str) -> Result<()> {
    let Ok(mut now) = instance::get(dirs, &inst.name) else {
        return Ok(());
    };
    if now.loader_version.is_none()
        && now.game_version == inst.game_version
        && now.loader == inst.loader
    {
        now.loader_version = Some(version.into());
        now.profile.recommended_loader = Some(version.into());
        instance::save(dirs, &now)?;
    }
    Ok(())
}

/// `own`: an instance's folder, its components, applied on top of the resolved version (the
/// one place they're applied), and its launch settings, for its Java.
async fn install_with(
    net: &Net,
    dirs: &Dirs,
    game: &str,
    loader: Loader,
    loader_version: Option<&str>,
    own: Option<(&Path, &components::Components, &LaunchOverrides)>,
    report: &Reporter,
) -> Result<Installed> {
    // Shared libraries and Forge's installer steps: one install of a version at a time.
    let mut lock = Some(crate::lock::install(dirs, game, report).await?);
    report(Event::Stage(format!("Resolving Minecraft {game}")));
    let vanilla = vanilla_json(net, dirs, game).await?;
    let loader_version = match loader_version {
        _ if loader == Loader::Vanilla => None,
        Some(v) => Some(v.to_string()),
        None => Some(loader::default_build(net, loader, game).await?),
    };
    let mut forge_setup = None;
    let version = if let Some(v) = loader_version.as_deref().filter(|_| loader.is_forge_like()) {
        report(Event::Stage(format!(
            "Reading the {} installer",
            loader.slug()
        )));
        let setup = forge::prepare(net, dirs, loader, v).await?;
        let merged = version::merge(setup.child.clone(), vanilla);
        forge_setup = Some(setup);
        merged
    } else {
        let dir = own.map(|(d, _, _)| d);
        match loader::profile(net, dirs, loader, game, loader_version.as_deref(), dir).await? {
            Some(profile) => version::merge(profile, vanilla),
            None => vanilla,
        }
    };
    let version = match own {
        Some((_, c, _)) if !c.is_empty() => components::apply_version(version, c)?,
        _ => version,
    };

    let java_major = version.java_version.as_ref().map_or(8, |j| j.major_version);

    let mut downloads = Vec::new();

    // Client jar, stored under the vanilla version id.
    let client = &version
        .downloads
        .as_ref()
        .context("version has no client download")?
        .client;
    let client_jar = dirs.versions().join(game).join(format!("{game}.jar"));
    downloads.push(Download {
        url: client.url.clone(),
        path: client_jar.clone(),
        sha1: client.sha1.clone(),
        size: client.size,
    });

    // Libraries.
    let mut classpath = Vec::new();
    let mut natives = Vec::new();
    let mut generated = Vec::new();
    let mut libraries =
        version::apply_overrides(version.libraries.clone(), &version::platform_overrides());
    libraries.extend(version::platform_additions(&libraries));
    if loader == Loader::Forge {
        forge::read_java_8(&mut libraries);
    }
    let jvm_args = crate::compat::jvm_args(dirs, loader, game, &version.libraries, &libraries)?;
    let jvm_args_core = crate::compat::jvm_args_for(
        dirs,
        loader,
        game,
        &version.libraries,
        &libraries,
        crate::compat::SwoopLayer::Core,
    )?;
    let jvm_args_off = crate::compat::jvm_args_for(
        dirs,
        loader,
        game,
        &version.libraries,
        &libraries,
        crate::compat::SwoopLayer::Off,
    )?;
    for lib in version::resolve_libraries(&libraries) {
        let ResolvedLibrary {
            path,
            url,
            sha1,
            size,
            native_excludes,
        } = lib;
        let full = dirs.libraries().join(&path);
        // Forge's patched client has no URL: the installer's processors make it.
        if !url.is_empty() {
            downloads.push(Download {
                url,
                path: full.clone(),
                sha1,
                size,
            });
        } else {
            generated.push(full.clone());
        }
        match native_excludes {
            Some(ex) => natives.push((full, ex)),
            None => classpath.push(full),
        }
    }
    // Forge and NeoForge expect the game jar under the version's own id (their module
    // loader skips `${version_name}.jar`), like the official launcher lays it out.
    let classpath_jar = if loader.is_forge_like() {
        dirs.versions()
            .join(&version.id)
            .join(format!("{}.jar", version.id))
    } else {
        client_jar.clone()
    };
    classpath.push(classpath_jar.clone());
    if let Some(setup) = &forge_setup {
        downloads.extend(setup.tool_downloads(dirs));
        setup.place_embedded(dirs)?;
    }

    // Log4Shell patch config.
    let logging = version
        .logging
        .as_ref()
        .and_then(|l| l.client.clone())
        .map(|cfg| {
            let path = dirs.assets().join("log_configs").join(&cfg.file.id);
            downloads.push(Download {
                url: cfg.file.url,
                path: path.clone(),
                sha1: Some(cfg.file.sha1),
                size: cfg.file.size,
            });
            (path, cfg.argument)
        });

    // Assets.
    let index_ref = version
        .asset_index
        .clone()
        .context("version has no asset index")?;
    let index_path = dirs
        .assets()
        .join("indexes")
        .join(format!("{}.json", index_ref.id));
    let index: AssetIndex = net
        .json_cached(&index_ref.url, &index_path, Some(&index_ref.sha1))
        .await?;
    check_index(&index)?;
    for obj in index.objects.values() {
        let prefix = &obj.hash[..2];
        downloads.push(Download {
            url: format!("{RESOURCES_URL}/{prefix}/{}", obj.hash),
            path: dirs.assets().join("objects").join(prefix).join(&obj.hash),
            sha1: Some(obj.hash.clone()),
            size: Some(obj.size),
        });
    }

    report(Event::Stage("Downloading game files".into()));
    // Java comes in alongside; the progress shown is the files'.
    let (quiet, java_done): (Reporter, _) = (std::sync::Arc::new(|_| {}), AtomicBool::new(false));
    let get_java = async {
        let java = java_for(net, dirs, own.map(|(_, _, o)| o), java_major, &quiet).await;
        java_done.store(true, Relaxed);
        java
    };
    let get_files = async {
        net.download_all(downloads, report).await?;
        if !java_done.load(Relaxed) {
            report(Event::Stage(format!("Installing Java {java_major}")));
        }
        Ok(())
    };
    let (java, ()) = tokio::try_join!(get_java, get_files)?;

    if let Some(setup) = forge_setup.take() {
        // Forge 1.13.2 to 1.14.3 installers end with a DEOBF_REALMS step that reads the vanilla
        // version JSON next to the client jar (versions/<game>/<game>.json).
        let beside = client_jar.with_extension("json");
        let cached = dirs.meta().join("versions").join(format!("{game}.json"));
        if !beside.is_file() && cached.is_file() {
            copy_if_changed(&cached, &beside)?;
        }
        let (java, client) = (java.clone(), client_jar.clone());
        let (dirs2, game2, report2) = (dirs.clone(), game.to_string(), report.clone());
        // The steps keep the lock: if this install is cancelled they still run to the end,
        // and nothing else may start them meanwhile.
        let held = lock.take();
        let (result, held) = tokio::task::spawn_blocking(move || {
            let result = setup.run_processors(&dirs2, &java, &game2, &client, &report2);
            (result, held)
        })
        .await?;
        let _lock = held;
        result?;
        if let Some(missing) = generated.iter().find(|p| !p.is_file()) {
            anyhow::bail!(
                "the {} installer didn't produce {}",
                loader.slug(),
                missing.display()
            );
        }
        if classpath_jar != client_jar {
            copy_if_changed(&client_jar, &classpath_jar)?;
        }
    }

    let legacy_assets = (index.is_virtual || index.map_to_resources).then(|| LegacyAssets {
        // Copied out by name, so only names that stay inside the folder.
        objects: index
            .objects
            .iter()
            .filter(|(n, _)| crate::paths::normal_rel(n).is_some())
            .map(|(n, o)| (n.clone(), o.hash.clone()))
            .collect(),
        dir: dirs.assets().join("virtual").join(&index_ref.id),
        into_game_dir: index.map_to_resources,
    });
    let assets_root = match &legacy_assets {
        Some(l) if !l.into_game_dir => l.dir.clone(),
        _ => dirs.assets(),
    };

    let mut installed = Installed {
        game_version: game.to_string(),
        loader,
        loader_version,
        version,
        java,
        client_jar,
        classpath,
        natives,
        assets_root,
        assets_index: index_ref.id,
        legacy_assets,
        logging,
        jvm_args,
        jvm_args_core,
        jvm_args_off,
    };
    if let Some((dir, c, _)) = own
        && !c.is_empty()
    {
        components::apply_installed(dirs, dir, c, &mut installed)?;
    }
    Ok(installed)
}

/// Every hash is 40 hex digits: it names a file and a folder in the shared store.
fn check_index(index: &AssetIndex) -> Result<()> {
    for (name, obj) in &index.objects {
        if !crate::paths::is_sha1_hex(&obj.hash) {
            anyhow::bail!("the asset index has a bad hash for {name}");
        }
    }
    Ok(())
}

/// The Java to run: the instance's own, then the player's default for `major`, then Swoop's,
/// which is downloaded only when it's the one that's used.
async fn java_for(
    net: &Net,
    dirs: &Dirs,
    own: Option<&LaunchOverrides>,
    major: u32,
    report: &Reporter,
) -> Result<PathBuf> {
    if let Some(o) = own
        && (o.java_major.is_some() || o.java_path.as_deref().is_some_and(|p| !p.trim().is_empty()))
    {
        return hooks::resolve_java(net, dirs, o, Path::new(""), report).await;
    }
    match Prefs::load(dirs).java_for(major) {
        Some(path) => Ok(path),
        None => java::ensure(net, dirs, major, report).await,
    }
}

/// A version's JSON. When it's here already and matches Mojang's list, that's all it takes;
/// the list itself is asked for again after a day.
async fn vanilla_json(net: &Net, dirs: &Dirs, game: &str) -> Result<VersionJson> {
    let list = dirs.meta().join("version_manifest_v2.json");
    let recent = list
        .metadata()
        .and_then(|m| m.modified())
        .is_ok_and(|t| t.elapsed().is_ok_and(|age| age < MANIFEST_AGE));
    if recent && let Some(v) = cached_json(dirs, &list, game) {
        return Ok(v);
    }
    let manifest: Manifest = net.json_cached(version::MANIFEST_URL, &list, None).await?;
    let entry = manifest
        .versions
        .iter()
        .find(|v| v.id == game)
        .with_context(|| format!("Minecraft {game} doesn't exist"))?;
    let cache = dirs.meta().join("versions").join(format!("{game}.json"));
    net.json_cached(&entry.url, &cache, Some(&entry.sha1)).await
}

fn cached_json(dirs: &Dirs, list: &Path, game: &str) -> Option<VersionJson> {
    let manifest: Manifest = serde_json::from_slice(&std::fs::read(list).ok()?).ok()?;
    let entry = manifest.versions.iter().find(|v| v.id == game)?;
    let cache = dirs.meta().join("versions").join(format!("{game}.json"));
    let bytes = std::fs::read(cache).ok()?;
    if !crate::net::sha1_hex(&bytes).eq_ignore_ascii_case(&entry.sha1) {
        return None;
    }
    serde_json::from_slice(&bytes).ok()
}

/// Hard-link (or copy) `from` to `to` unless `to` already has the same size.
fn copy_if_changed(from: &std::path::Path, to: &std::path::Path) -> Result<()> {
    let same = |a: &std::path::Path, b: &std::path::Path| {
        a.metadata().map(|m| m.len()).ok() == b.metadata().map(|m| m.len()).ok()
    };
    if to.is_file() && same(from, to) {
        return Ok(());
    }
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let _ = std::fs::remove_file(to);
    if std::fs::hard_link(from, to).is_err() {
        std::fs::copy(from, to)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::net::sha1_hex;
    use crate::net::tests::{Reply, serve, temp};
    use serde_json::json;
    use std::sync::{Arc, Mutex};

    /// A data folder with a made-up version 1.0-test in Mojang's list, whose files come from a
    /// test server, and the player's own Java 17. Returns the server's requests too.
    async fn setup(name: &str) -> (Dirs, Net, Arc<Mutex<Vec<String>>>) {
        let (base, seen) = serve(|path, _| match path {
            "/client.jar" => Reply::new(200, "client"),
            "/lib.jar" => Reply::new(200, "library"),
            "/index.json" => Reply::new(200, r#"{"objects":{}}"#),
            "/1.0-test.json" => Reply::new(500, "not asked for"),
            _ => Reply::new(404, ""),
        })
        .await;
        let dirs = Dirs { root: temp(name) };
        let file = |path: &str, body: &str| {
            json!({
                "url": format!("{base}{path}"),
                "sha1": sha1_hex(body.as_bytes()),
                "size": body.len(),
            })
        };
        let mut index = file("/index.json", r#"{"objects":{}}"#);
        index["id"] = "test".into();
        let mut lib = file("/lib.jar", "library");
        lib["path"] = "org/example/lib/1/lib-1.jar".into();
        let version = json!({
            "id": "1.0-test",
            "type": "release",
            "mainClass": "Main",
            "javaVersion": { "majorVersion": 17 },
            "assetIndex": index,
            "downloads": { "client": file("/client.jar", "client") },
            "libraries": [{ "name": "org.example:lib:1", "downloads": { "artifact": lib } }],
        })
        .to_string();
        let list = json!({
            "latest": { "release": "1.0-test", "snapshot": "1.0-test" },
            "versions": [{
                "id": "1.0-test",
                "type": "release",
                "url": format!("{base}/1.0-test.json"),
                "releaseTime": "2026-01-01T00:00:00+00:00",
                "sha1": sha1_hex(version.as_bytes()),
            }],
        })
        .to_string();
        let write = |path: PathBuf, body: &str| {
            crate::net::write_atomic(&path, body.as_bytes()).unwrap();
        };
        write(dirs.meta().join("version_manifest_v2.json"), &list);
        write(dirs.meta().join("versions/1.0-test.json"), &version);
        write(dirs.root.join("own-java"), "java");
        let own = dirs.root.join("own-java").to_string_lossy().into_owned();
        Prefs::update(&dirs, |p| {
            p.java_defaults.insert("17".into(), own);
            Ok(())
        })
        .unwrap();
        (dirs, Net::new().unwrap(), seen)
    }

    fn quiet() -> Reporter {
        Arc::new(|_| {})
    }

    /// The files arrive checked and in place, Swoop's Java isn't fetched when the player has
    /// their own, and installing again asks for nothing.
    #[tokio::test]
    async fn installs_once() {
        let (dirs, net, seen) = setup("install-once").await;
        let i = install(&net, &dirs, "1.0-test", Loader::Vanilla, &quiet())
            .await
            .unwrap();
        assert_eq!(i.java, dirs.root.join("own-java"));
        assert!(!dirs.java().exists());
        assert_eq!(std::fs::read(&i.client_jar).unwrap(), b"client");
        let lib = dirs.libraries().join("org/example/lib/1/lib-1.jar");
        assert_eq!(std::fs::read(&lib).unwrap(), b"library");
        assert_eq!(i.classpath, [lib, i.client_jar.clone()]);
        assert_eq!(i.loader_version, None);
        let mut asked = seen.lock().unwrap().clone();
        asked.sort();
        assert_eq!(asked, ["/client.jar", "/index.json", "/lib.jar"]);

        install(&net, &dirs, "1.0-test", Loader::Vanilla, &quiet())
            .await
            .unwrap();
        assert_eq!(seen.lock().unwrap().len(), 3, "nothing asked for again");
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    /// A file that isn't what Mojang's JSON says stops the install and isn't kept.
    #[tokio::test]
    async fn a_wrong_file_stops_the_install() {
        let (dirs, net, _) = setup("install-wrong").await;
        let path = dirs.meta().join("versions/1.0-test.json");
        let body = std::fs::read_to_string(&path).unwrap();
        let v: serde_json::Value = serde_json::from_str(&body).unwrap();
        let sha1 = v["downloads"]["client"]["sha1"].as_str().unwrap();
        let bad = body.replace(sha1, &"0".repeat(40));
        std::fs::write(&path, &bad).unwrap();
        // The list agrees with the changed JSON, so only the jar is wrong.
        let list = dirs.meta().join("version_manifest_v2.json");
        let text = std::fs::read_to_string(&list).unwrap();
        let text = text.replace(&sha1_hex(body.as_bytes()), &sha1_hex(bad.as_bytes()));
        std::fs::write(&list, text).unwrap();

        let e = install(&net, &dirs, "1.0-test", Loader::Vanilla, &quiet())
            .await
            .unwrap_err();
        assert!(format!("{e:#}").contains("client.jar"), "{e:#}");
        assert!(!dirs.versions().join("1.0-test/1.0-test.jar").exists());
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    /// The instance's own Java wins, and one that's gone is an error, not a download.
    #[tokio::test]
    async fn the_players_java_comes_first() {
        let (dirs, net, _) = setup("install-java").await;
        let own = dirs.root.join("instance-java");
        std::fs::write(&own, "java").unwrap();
        let mut o = LaunchOverrides {
            java_path: Some(own.to_string_lossy().into_owned()),
            ..Default::default()
        };
        let java = java_for(&net, &dirs, Some(&o), 17, &quiet()).await;
        assert_eq!(java.unwrap(), own);
        std::fs::remove_file(&own).unwrap();
        let e = java_for(&net, &dirs, Some(&o), 17, &quiet()).await;
        assert!(e.unwrap_err().to_string().contains("doesn't exist"));
        o.java_path = Some(" ".into());
        let java = java_for(&net, &dirs, Some(&o), 17, &quiet()).await;
        assert_eq!(java.unwrap(), dirs.root.join("own-java"));
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    /// The build an instance was installed with is kept, and still counts as the recommended
    /// one; a build chosen in the meantime isn't replaced.
    #[test]
    fn keeps_the_loader_build() {
        let dirs = Dirs {
            root: temp("install-loader"),
        };
        let inst = Instance::new("Test", "1.21.4", Loader::Fabric);
        instance::create(&dirs, &inst).unwrap();
        keep_loader(&dirs, &inst, "0.16.9").unwrap();
        let mut saved = instance::get(&dirs, "Test").unwrap();
        assert_eq!(saved.loader_version.as_deref(), Some("0.16.9"));
        assert!(!saved.chose_loader_version());

        saved.loader_version = Some("0.16.5".into());
        instance::save(&dirs, &saved).unwrap();
        keep_loader(&dirs, &inst, "0.16.9").unwrap();
        let saved = instance::get(&dirs, "Test").unwrap();
        assert_eq!(saved.loader_version.as_deref(), Some("0.16.5"));
        assert!(saved.chose_loader_version());

        // Moved to another version while installing: that build may not exist there.
        let mut moved = saved.clone();
        (moved.game_version, moved.loader_version) = ("1.20.1".into(), None);
        instance::save(&dirs, &moved).unwrap();
        keep_loader(&dirs, &inst, "0.16.9").unwrap();
        let saved = instance::get(&dirs, "Test").unwrap();
        assert_eq!(saved.loader_version, None);
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn asset_hashes_are_checked() {
        let index = |hash: &str| -> AssetIndex {
            let v = json!({ "objects": { "a.png": { "hash": hash, "size": 1 } } });
            serde_json::from_value(v).unwrap()
        };
        assert!(check_index(&index(&"a".repeat(40))).is_ok());
        for bad in ["", "a", "../../../../../../../../../../etc/passwd1"] {
            assert!(check_index(&index(bad)).is_err(), "{bad}");
        }
    }
}
