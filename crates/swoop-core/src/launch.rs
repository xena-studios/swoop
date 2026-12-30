//! Builds the Java command line for an installed version and starts the game.

use crate::process::Tree;
use crate::version::{self, Features};
use crate::{Account, Dirs, Installed, Loader, os};
use anyhow::{Context, Result};
use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use tokio::process::{Child, Command};

#[derive(Debug, Clone)]
pub struct LaunchOptions {
    pub game_dir: PathBuf,
    pub account: Account,
    pub memory_mb: u32,
    /// Join this server on startup ("host" or "host:port").
    pub server: Option<String>,
    /// The player's own JVM arguments. They come after Swoop's, so `-Xmx` here wins, and
    /// choosing a garbage collector here turns Swoop's GC tuning off.
    pub extra_jvm_args: Vec<String>,
    /// Which Swoop layer to load (see `Instance::swoop_layer`).
    pub swoop: crate::compat::SwoopLayer,
}

/// The full command, split out so it can be inspected or tested without spawning.
#[derive(Debug, Clone)]
pub struct LaunchCommand {
    pub java: PathBuf,
    pub args: Vec<String>,
    pub cwd: PathBuf,
    /// This launch's own natives folder; [`finished`] removes it once the game exits.
    pub natives: PathBuf,
}

/// A started game and the natives folder to remove once it exits.
pub struct Running {
    pub child: Child,
    /// The game with everything it starts, to stop or wait for.
    pub tree: Tree,
    pub cmd: LaunchCommand,
}

pub fn launch(dirs: &Dirs, inst: &Installed, opts: &LaunchOptions) -> Result<Running> {
    let cmd = prepare(dirs, inst, opts)?;
    let mut command = Command::new(&cmd.java);
    command
        .args(&cmd.args)
        .current_dir(&cmd.cwd)
        .stdin(std::process::Stdio::null());
    let child =
        Tree::spawn(&mut command).with_context(|| format!("starting {}", cmd.java.display()));
    match child {
        Ok((child, tree)) => Ok(Running { child, tree, cmd }),
        Err(e) => {
            finished(&cmd.natives);
            Err(e)
        }
    }
}

/// After the game exits: remove its natives folder.
pub fn finished(natives: &Path) {
    let _ = std::fs::remove_dir_all(natives);
}

/// Removes a launch's natives folder when dropped: hold it for as long as the game runs,
/// and a launch that fails or is cancelled on the way cleans up too.
pub struct NativesGuard(PathBuf);

impl NativesGuard {
    pub fn new(cmd: &LaunchCommand) -> Self {
        Self(cmd.natives.clone())
    }
}

impl Drop for NativesGuard {
    fn drop(&mut self) {
        finished(&self.0);
    }
}

/// Natives folders older than this are left over from a crash or a closed launcher. A game
/// has long loaded its natives by then, and on Windows a folder still in use can't be
/// removed anyway.
const STALE_NATIVES: std::time::Duration = std::time::Duration::from_secs(6 * 60 * 60);

/// Remove natives folders left behind by launches that never cleaned up, and the shared
/// per-version folders from before every launch had its own. Run at startup and before
/// each launch; errors are ignored (a folder in use stays).
pub fn clean_stale_natives(dirs: &Dirs) {
    let Ok(versions) = std::fs::read_dir(dirs.root.join("natives")) else {
        return;
    };
    let now = std::time::SystemTime::now();
    for version in versions.flatten() {
        let Ok(entries) = std::fs::read_dir(version.path()) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let is_run =
                entry.file_name().to_string_lossy().starts_with(RUN_PREFIX) && path.is_dir();
            if !is_run {
                // The old layout: natives straight in the version's folder.
                let _ = std::fs::remove_file(&path).or_else(|_| std::fs::remove_dir_all(&path));
                continue;
            }
            let old = entry
                .metadata()
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| now.duration_since(t).ok())
                .is_some_and(|age| age > STALE_NATIVES);
            if old {
                let _ = std::fs::remove_dir_all(&path);
            }
        }
        // Gone once empty.
        let _ = std::fs::remove_dir(version.path());
    }
}

const RUN_PREFIX: &str = "run-";

/// `natives/<version>/run-<pid>-<time>-<n>`: a folder no other launch shares, so two
/// instances of one version (or the app and the CLI) never extract over each other.
fn natives_for_launch(dirs: &Dirs, version_id: &str) -> PathBuf {
    use std::sync::atomic::{AtomicUsize, Ordering};
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_nanos());
    dirs.natives(version_id).join(format!(
        "{RUN_PREFIX}{}-{nanos:x}-{}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ))
}

/// Set up natives and assets on disk and build the command line.
pub fn prepare(dirs: &Dirs, inst: &Installed, opts: &LaunchOptions) -> Result<LaunchCommand> {
    build(dirs, inst, opts, true)
}

/// The command line `prepare` would build, without writing anything to the game folder,
/// the natives or the assets (for a dry run). The natives folder it names doesn't exist.
pub fn dry_run(dirs: &Dirs, inst: &Installed, opts: &LaunchOptions) -> Result<LaunchCommand> {
    build(dirs, inst, opts, false)
}

fn build(
    dirs: &Dirs,
    inst: &Installed,
    opts: &LaunchOptions,
    write: bool,
) -> Result<LaunchCommand> {
    let v = &inst.version;
    let natives_dir = natives_for_launch(dirs, &v.id);
    if write {
        std::fs::create_dir_all(&opts.game_dir)?;
        first_run_options(&opts.game_dir)?;
        // What the Swoop mod dresses the player in (docs/cosmetics.md), current at every
        // launch. Cosmetics never stop a game from starting.
        if let Err(e) = crate::cosmetics::write_for_launch(dirs, &opts.game_dir, &opts.account) {
            eprintln!("cosmetics: {e:#}");
        }

        clean_stale_natives(dirs);
        std::fs::create_dir_all(&natives_dir)?;
        let extracted = inst.natives.iter().try_for_each(|(jar, excludes)| {
            extract_natives(jar, &natives_dir, excludes)
                .with_context(|| format!("extracting {}", jar.display()))
        });
        if let Err(e) = extracted {
            let _ = std::fs::remove_dir_all(&natives_dir);
            return Err(e);
        }

        if let Some(legacy) = &inst.legacy_assets {
            // In the game folder the files are the player's to change: copies, never links
            // to the shared store.
            let (target, link) = if legacy.into_game_dir {
                (opts.game_dir.join("resources"), false)
            } else {
                (legacy.dir.clone(), true)
            };
            copy_legacy_assets(&dirs.assets(), &legacy.objects, &target, link)?;
        }
        crate::forge::place_in_game_dir(dirs, inst.loader, &inst.game_version, &opts.game_dir)?;
    }

    let sep = os::current().classpath_separator();
    let mut seen = std::collections::HashSet::new();
    let classpath = inst
        .classpath
        .iter()
        .filter(|p| seen.insert(*p))
        .map(|p| p.to_string_lossy().into_owned())
        .collect::<Vec<_>>()
        .join(sep);

    let (args_game, args_jvm) = match &v.arguments {
        Some(a) => (a.game.as_slice(), a.jvm.as_slice()),
        None => (&[][..], &[][..]),
    };

    // Join a server on startup: Quick Play on new versions, --server on old ones.
    let quick_play = version::has_feature(args_game, "is_quick_play_multiplayer");
    let features = Features {
        quick_play_multiplayer: quick_play && opts.server.is_some(),
    };

    let path = |p: &Path| p.to_string_lossy().into_owned();
    let vars: HashMap<&str, String> = HashMap::from([
        ("auth_player_name", opts.account.name.clone()),
        ("auth_uuid", opts.account.uuid.clone()),
        ("auth_access_token", opts.account.access_token.clone()),
        (
            "auth_session",
            format!("token:{}:{}", opts.account.access_token, opts.account.uuid),
        ),
        ("auth_xuid", "0".into()),
        ("clientid", "0".into()),
        ("user_type", opts.account.user_type.clone()),
        ("user_properties", "{}".into()),
        ("version_name", v.id.clone()),
        ("version_type", "Swoop".into()),
        ("game_directory", path(&opts.game_dir)),
        ("assets_root", path(&inst.assets_root)),
        ("game_assets", path(&inst.assets_root)),
        ("assets_index_name", inst.assets_index.clone()),
        ("natives_directory", path(&natives_dir)),
        ("library_directory", path(&dirs.libraries())),
        ("classpath_separator", sep.into()),
        ("classpath", classpath),
        ("launcher_name", "Swoop".into()),
        ("launcher_version", env!("CARGO_PKG_VERSION").into()),
        (
            "quickPlayMultiplayer",
            opts.server.clone().unwrap_or_default(),
        ),
    ]);

    // JVM arguments.
    let mut jvm = vec![format!("-Xmx{}M", opts.memory_mb)];
    // The game's own name and icon in the Dock and menu bar, and a title bar that follows the
    // system theme (see dock.rs).
    jvm.extend(crate::dock::jvm_args(
        dirs,
        &opts.game_dir,
        &inst.game_version,
    )?);
    let java_major = v.java_version.as_ref().map_or(8, |j| j.major_version);
    jvm.extend(crate::jvm::gc_args(java_major, &opts.extra_jvm_args));
    // How the game's memory holds up, for the suggestions afterwards.
    jvm.extend(crate::tune::log_args(java_major, &opts.game_dir, write));
    let declared = version::eval_args(args_jvm, &features);
    if !declared.iter().any(|a| a.contains("${classpath}")) {
        // Old versions declare no JVM args; these are the launcher defaults.
        jvm.push("-Djava.library.path=${natives_directory}".into());
        jvm.push("-cp".into());
        jvm.push("${classpath}".into());
    }
    if let Some((file, arg)) = &inst.logging {
        jvm.push(arg.replace("${path}", &path(file)));
    }
    let swoop = match &inst.loader_version {
        Some(v) if inst.loader == Loader::Forge && !crate::forge::loads_swoop(v) => {
            crate::compat::SwoopLayer::Off
        }
        _ => opts.swoop,
    };
    // NeoForge/Forge can't add mods by argument: keep Swoop's jars in mods/ instead.
    if write {
        crate::compat::sync_mods_folder(&opts.game_dir, &inst.game_version, inst.loader, swoop)
            .context("putting Swoop in the mods folder")?;
    }
    jvm.extend(inst.compat_args(swoop, &opts.game_dir).iter().cloned());
    jvm.extend(opts.extra_jvm_args.iter().cloned());
    // Forge's bootstrap finds its libraries through `libraryDirectory`; the first 1.20.3 builds
    // (49.0.x) don't declare it and look for `libraries` in the game folder instead.
    if v.main_class.as_deref() == Some("net.minecraftforge.bootstrap.ForgeBootstrap")
        && !declared
            .iter()
            .any(|a| a.starts_with("-DlibraryDirectory="))
    {
        jvm.push("-DlibraryDirectory=${library_directory}".into());
    }
    // Declared args go last so `-cp <classpath>` stays right before the main class.
    jvm.extend(declared);

    // Game arguments.
    let mut game: Vec<String> = v
        .minecraft_arguments
        .as_deref()
        .map(|s| s.split_whitespace().map(String::from).collect())
        .unwrap_or_default();
    game.extend(version::eval_args(args_game, &features));
    if let (Some(server), false) = (&opts.server, quick_play) {
        let (host, port) = server.rsplit_once(':').unwrap_or((server, "25565"));
        game.extend(["--server".into(), host.into(), "--port".into(), port.into()]);
    }

    let main = v.main_class.clone().context("version has no main class")?;
    let mut args: Vec<String> = jvm.iter().map(|a| substitute(a, &vars)).collect();
    args.push(main);
    args.extend(game.iter().map(|a| substitute(a, &vars)));

    Ok(LaunchCommand {
        java: inst.java.clone(),
        args,
        cwd: opts.game_dir.clone(),
        natives: natives_dir,
    })
}

/// Arguments with the access token hidden wherever it appears: after `--accessToken`,
/// inside `--session token:<token>:<uuid>`, or bare (pre-1.6 versions). For anything shown
/// to people (dry runs, logs). Offline accounts' token ("0") is nothing to hide.
pub fn redact(args: &[String], token: &str) -> Vec<String> {
    if token.len() < 2 {
        return args.to_vec();
    }
    args.iter().map(|a| a.replace(token, "<hidden>")).collect()
}

/// A new instance's `options.txt`: skip the welcome screen 1.19+ shows on a first start
/// (narrator and accessibility), which otherwise sits in front of joining a server.
/// Older versions ignore keys they don't know. Existing options are never touched.
fn first_run_options(game_dir: &Path) -> Result<()> {
    let options = game_dir.join("options.txt");
    if !options.exists() {
        std::fs::write(options, "onboardAccessibility:false\n")?;
    }
    Ok(())
}

/// Replace `${name}` placeholders; unknown ones are left as-is.
fn substitute(arg: &str, vars: &HashMap<&str, String>) -> String {
    let mut out = String::with_capacity(arg.len());
    let mut rest = arg;
    while let Some(start) = rest.find("${") {
        out.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        match after.find('}') {
            Some(end) => {
                let key = &after[..end];
                match vars.get(key) {
                    Some(val) => out.push_str(val),
                    None => out.push_str(&rest[start..start + 3 + end]),
                }
                rest = &after[end + 1..];
            }
            None => {
                out.push_str(&rest[start..]);
                rest = "";
            }
        }
    }
    out.push_str(rest);
    out
}

fn extract_natives(jar: &Path, dest: &Path, excludes: &[String]) -> Result<()> {
    let mut archive = zip::ZipArchive::new(std::fs::File::open(jar)?)?;
    for i in 0..archive.len() {
        let mut file = archive.by_index(i)?;
        let name = file.name()?.into_owned();
        if file.is_dir() || excludes.iter().any(|ex| name.starts_with(ex.as_str())) {
            continue;
        }
        let Some(rel) = file.enclosed_name() else {
            continue;
        };
        let out = dest.join(rel);
        if let Some(parent) = out.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut buf = Vec::new();
        file.read_to_end(&mut buf)?;
        std::fs::write(out, buf)?;
    }
    Ok(())
}

/// Lay out old versions' assets by name under `target`. Names must stay inside it and
/// hashes be real SHA-1s; anything else is skipped. `link`: hard-link from the shared
/// store where possible (only for Swoop's own folders, never one the player edits).
fn copy_legacy_assets(
    assets: &Path,
    objects: &[(String, String)],
    target: &Path,
    link: bool,
) -> Result<()> {
    for (name, hash) in objects {
        let Some(rel) = crate::paths::normal_rel(name) else {
            continue;
        };
        if !crate::paths::is_sha1_hex(hash) {
            continue;
        }
        let to = target.join(rel);
        if to.exists() {
            continue;
        }
        if let Some(parent) = to.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let from = assets.join("objects").join(&hash[..2]).join(hash);
        if !link || std::fs::hard_link(&from, &to).is_err() {
            std::fs::copy(&from, &to)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::substitute;
    use std::collections::HashMap;

    #[test]
    fn first_run_options_only_once() {
        let dir = std::env::temp_dir().join(format!("swoop-options-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        super::first_run_options(&dir).unwrap();
        assert_eq!(
            std::fs::read_to_string(dir.join("options.txt")).unwrap(),
            "onboardAccessibility:false\n"
        );
        std::fs::write(dir.join("options.txt"), "fov:0.5\n").unwrap();
        super::first_run_options(&dir).unwrap();
        assert_eq!(
            std::fs::read_to_string(dir.join("options.txt")).unwrap(),
            "fov:0.5\n"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn redacts_the_token_everywhere() {
        let t = "eyJhbGciOi.secret";
        let args: Vec<String> = [
            "--accessToken",
            t,
            "--session",
            &format!("token:{t}:abc"),
            "Steve",
            t,
        ]
        .map(String::from)
        .to_vec();
        let shown = super::redact(&args, t);
        assert!(shown.iter().all(|a| !a.contains(t)), "{shown:?}");
        assert_eq!(shown[3], "token:<hidden>:abc");
        // An offline account's "0" stays.
        let offline = vec!["--accessToken".to_string(), "0".into(), "-Xmx0M".into()];
        assert_eq!(super::redact(&offline, "0"), offline);
    }

    #[test]
    fn every_launch_has_its_own_natives() {
        let dirs = crate::Dirs {
            root: std::env::temp_dir().join(format!("swoop-natives-{}", std::process::id())),
        };
        let a = super::natives_for_launch(&dirs, "1.8.9");
        let b = super::natives_for_launch(&dirs, "1.8.9");
        assert_ne!(a, b);
        assert!(a.starts_with(dirs.natives("1.8.9")));

        // Old shared layout and old runs go; a fresh run stays.
        std::fs::create_dir_all(&a).unwrap();
        std::fs::write(dirs.natives("1.8.9").join("lwjgl.dll"), b"x").unwrap();
        let old = dirs.natives("1.7.10").join("run-1-0-0");
        std::fs::create_dir_all(&old).unwrap();
        let past = std::time::SystemTime::now() - std::time::Duration::from_secs(7 * 60 * 60);
        let mut open = std::fs::OpenOptions::new();
        #[cfg(not(windows))]
        open.read(true);
        // Windows opens a folder only when asked to (FILE_FLAG_BACKUP_SEMANTICS), and needs
        // FILE_WRITE_ATTRIBUTES to change its time.
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            open.access_mode(0x0100).custom_flags(0x0200_0000);
        }
        open.open(&old).unwrap().set_modified(past).unwrap();
        super::clean_stale_natives(&dirs);
        assert!(a.is_dir());
        assert!(!dirs.natives("1.8.9").join("lwjgl.dll").exists());
        assert!(!dirs.natives("1.7.10").exists());
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn legacy_assets_stay_inside_and_copy_into_game_dir() {
        let root = std::env::temp_dir().join(format!("swoop-legacy-{}", std::process::id()));
        let hash = "da39a3ee5e6b4b0d3255bfef95601890afd80709";
        let store = root.join("assets");
        let obj = store.join("objects").join(&hash[..2]).join(hash);
        std::fs::create_dir_all(obj.parent().unwrap()).unwrap();
        std::fs::write(&obj, b"sound").unwrap();
        let target = root.join("game").join("resources");
        let objects = vec![
            ("sound/a.ogg".to_string(), hash.to_string()),
            ("../../escape.ogg".to_string(), hash.to_string()),
            ("short.ogg".to_string(), "ab".to_string()),
        ];
        super::copy_legacy_assets(&store, &objects, &target, false).unwrap();
        assert_eq!(std::fs::read(target.join("sound/a.ogg")).unwrap(), b"sound");
        assert!(!root.join("escape.ogg").exists());
        assert!(!target.join("short.ogg").exists());
        // A copy: changing it leaves the shared store alone.
        std::fs::write(target.join("sound/a.ogg"), b"edited").unwrap();
        assert_eq!(std::fs::read(&obj).unwrap(), b"sound");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn substitution() {
        let vars = HashMap::from([("a", "1".to_string()), ("b", "two".to_string())]);
        assert_eq!(substitute("${a}-${b}", &vars), "1-two");
        assert_eq!(substitute("x=${missing}", &vars), "x=${missing}");
        assert_eq!(substitute("plain", &vars), "plain");
    }
}
