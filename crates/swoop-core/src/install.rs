//! Turns "Minecraft X with loader Y" into files on disk, ready to launch.

use crate::net::Download;
use crate::version::{self, Manifest, ResolvedLibrary, VersionJson};
use crate::{Dirs, Event, Loader, Net, Reporter, components, forge, java, loader};
use anyhow::{Context, Result};
use serde::Deserialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

const RESOURCES_URL: &str = "https://resources.download.minecraft.net";

/// Everything `launch` needs. All paths are absolute.
#[derive(Debug, Clone)]
pub struct Installed {
    pub game_version: String,
    /// The mod loader this was installed with.
    pub loader: crate::Loader,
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
pub async fn install_instance(
    net: &Net,
    dirs: &Dirs,
    inst: &crate::instance::Instance,
    report: &Reporter,
) -> Result<Installed> {
    let dir = inst.dir(dirs);
    let components = components::load(&dir)?;
    install_with(
        net,
        dirs,
        &inst.game_version,
        inst.loader(),
        inst.loader_version.as_deref(),
        Some((&dir, &components)),
        report,
    )
    .await
}

/// `components`: an instance folder and its components, applied on top of the resolved
/// version (the one place they're applied).
async fn install_with(
    net: &Net,
    dirs: &Dirs,
    game: &str,
    loader: Loader,
    loader_version: Option<&str>,
    components: Option<(&Path, &components::Components)>,
    report: &Reporter,
) -> Result<Installed> {
    // Shared libraries and Forge's installer steps: one install of a version at a time.
    let mut lock = Some(crate::lock::install(dirs, game, report).await?);
    report(Event::Stage(format!("Resolving Minecraft {game}")));
    let vanilla = vanilla_json(net, dirs, game).await?;
    let mut forge_setup = None;
    let version = if loader.is_forge_like() {
        let v = match loader_version {
            Some(v) => v.to_string(),
            None => loader::default_build(net, loader, game).await?,
        };
        report(Event::Stage(format!(
            "Reading the {} installer",
            loader.slug()
        )));
        let setup = forge::prepare(net, dirs, loader, &v).await?;
        let merged = version::merge(setup.child.clone(), vanilla);
        forge_setup = Some(setup);
        merged
    } else {
        match loader::profile(net, dirs, loader, game, loader_version).await? {
            Some(profile) => version::merge(profile, vanilla),
            None => vanilla,
        }
    };
    let version = match components {
        Some((_, c)) if !c.is_empty() => components::apply_version(version, c)?,
        _ => version,
    };

    let java_major = version.java_version.as_ref().map_or(8, |j| j.major_version);
    let java = java::ensure(net, dirs, java_major, report).await?;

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
    net.download_all(downloads, report).await?;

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
    if let Some((dir, c)) = components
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

async fn vanilla_json(net: &Net, dirs: &Dirs, game: &str) -> Result<VersionJson> {
    let manifest: Manifest = net
        .json_cached(
            version::MANIFEST_URL,
            &dirs.meta().join("version_manifest_v2.json"),
            None,
        )
        .await?;
    let entry = manifest
        .versions
        .iter()
        .find(|v| v.id == game)
        .with_context(|| format!("Minecraft {game} doesn't exist"))?;
    let cache = dirs.meta().join("versions").join(format!("{game}.json"));
    net.json_cached(&entry.url, &cache, Some(&entry.sha1)).await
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
