//! Per-instance launch overrides applied to a prepared command: wrapper command, extra
//! environment, pre-launch and post-exit commands, window size, `-Xms`, a custom Java and
//! opening a world on start. Variables follow Prism Launcher's names (`$INST_DIR`…), so
//! commands people already use keep working.

use crate::instance::Instance;
pub use crate::native::Host;
use crate::profile::LaunchOverrides;
use crate::{Dirs, LaunchCommand, Net, Reporter};
use anyhow::{Context, Result, bail};
use std::path::{Path, PathBuf};

/// What to run, after overrides.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Prepared {
    pub program: PathBuf,
    pub args: Vec<String>,
    pub cwd: PathBuf,
    /// Set on the game and on the pre/post commands (includes the `INST_*` variables).
    pub env: Vec<(String, String)>,
    pub pre_launch: Option<String>,
    pub post_exit: Option<String>,
    /// Overrides that couldn't apply to this version, in words for the log.
    pub notes: Vec<String>,
}

/// The folder the game runs in: the instance folder unless overridden. A relative override
/// is relative to the instance folder.
pub fn game_dir(inst: &Instance, dirs: &Dirs) -> PathBuf {
    let base = inst.dir(dirs);
    match inst.profile.launch.game_dir.as_deref().map(str::trim) {
        Some(d) if !d.is_empty() => {
            let p = PathBuf::from(d);
            if p.is_absolute() { p } else { base.join(p) }
        }
        _ => base,
    }
}

/// The offline name for this instance: its override, else the launcher's.
pub fn offline_name(inst: &Instance, default: &str) -> String {
    inst.profile
        .launch
        .offline_name
        .as_deref()
        .map(str::trim)
        .filter(|n| !n.is_empty())
        .unwrap_or(default)
        .to_string()
}

/// The Java to run: the instance's custom path, a Swoop-managed major, or `default`.
pub async fn resolve_java(
    net: &Net,
    dirs: &Dirs,
    o: &LaunchOverrides,
    default: &Path,
    report: &Reporter,
) -> Result<PathBuf> {
    if let Some(path) = o
        .java_path
        .as_deref()
        .map(str::trim)
        .filter(|p| !p.is_empty())
    {
        let path = PathBuf::from(path);
        if !path.is_file() {
            bail!(
                "the Java set for this instance doesn't exist: {}",
                path.display()
            );
        }
        return Ok(path);
    }
    if let Some(major) = o.java_major {
        return crate::java::ensure(net, dirs, major, report).await;
    }
    Ok(default.to_path_buf())
}

/// The last step before a game starts, the same in the app and the CLI: pick its Java and
/// apply the instance's overrides. `write` is off for a dry run, which changes no files.
#[allow(clippy::too_many_arguments)]
pub async fn prepare(
    net: &Net,
    dirs: &Dirs,
    inst: &Instance,
    installed: &crate::Installed,
    cmd: LaunchCommand,
    host: &Host,
    write: bool,
    report: &Reporter,
) -> Result<Prepared> {
    let version = &installed.version;
    let major = version.java_version.as_ref().map_or(8, |j| j.major_version);
    let default = crate::prefs::Prefs::load(dirs)
        .java_for(major)
        .unwrap_or_else(|| cmd.java.clone());
    let own = &inst.profile.launch;
    let java = resolve_java(net, dirs, own, &default, report).await?;
    let game_args = version.arguments.as_ref().map_or(&[][..], |a| &a.game);
    let quick_play = crate::version::has_feature(game_args, "is_quick_play_singleplayer");
    let mut prep = build(cmd, inst, dirs, &java, quick_play, host, write)?;
    if java != default || own.java_path.is_some() || own.java_major.is_some() {
        prep.notes.push(format!("Using Java at {}", java.display()));
    }
    Ok(prep)
}

/// Apply an instance's overrides to a prepared launch. `quick_play_world` says whether this
/// version understands `--quickPlaySingleplayer` (1.20+). `host` is this computer: its GameMode,
/// MangoHud, GPU and libraries for the performance switches (native.rs), and its screen size for
/// "Start maximised". `write` puts `fullscreen:true` in options.txt when fullscreen is on.
fn build(
    cmd: LaunchCommand,
    inst: &Instance,
    dirs: &Dirs,
    java: &Path,
    quick_play_world: bool,
    host: &Host,
    write: bool,
) -> Result<Prepared> {
    let o = &inst.profile.launch;
    let mut notes = Vec::new();
    let mut args = cmd.args;
    let user_wrapper = match o.wrapper.as_deref().map(str::trim) {
        Some(w) if !w.is_empty() => {
            let parts = split_args(w)?;
            if parts.is_empty() {
                bail!("the wrapper command is empty");
            }
            parts
        }
        _ => Vec::new(),
    };
    let native = crate::native::compose(o, host, &user_wrapper, crate::native::uses_lwjgl3(&args));
    notes.extend(native.notes);
    for (i, a) in native.jvm.into_iter().enumerate() {
        args.insert(i, a);
    }

    if let Some(min) = o.memory_min_mb.filter(|m| *m > 0) {
        // Never above the maximum, or the JVM refuses to start.
        let max = args
            .iter()
            .find_map(|a| {
                a.strip_prefix("-Xmx")?
                    .strip_suffix('M')?
                    .parse::<u32>()
                    .ok()
            })
            .unwrap_or(inst.memory_mb);
        let min = min.min(max);
        args.insert(0, format!("-Xms{min}M"));
    }
    let sized = matches!((o.window_width, o.window_height), (Some(w), Some(h)) if w > 0 && h > 0);
    if let (Some(w), Some(h)) = (o.window_width, o.window_height)
        && w > 0
        && h > 0
    {
        args.extend([
            "--width".into(),
            w.to_string(),
            "--height".into(),
            h.to_string(),
        ]);
    }
    // Maximised: as big as the screen's usable area (Minecraft has no flag of its own).
    if o.maximized && !o.fullscreen && !sized {
        match host.screen {
            Some((w, h)) if w > 0 && h > 0 => args.extend([
                "--width".into(),
                w.to_string(),
                "--height".into(),
                h.to_string(),
            ]),
            _ => notes
                .push("Couldn't tell the screen size, so the game opens at its usual size.".into()),
        }
    }
    if o.fullscreen && write {
        set_option(&cmd.cwd, "fullscreen", "true")?;
    }
    if let Some(world) = o.world.as_deref().map(str::trim).filter(|w| !w.is_empty()) {
        if quick_play_world {
            args.extend(["--quickPlaySingleplayer".into(), world.to_string()]);
        } else {
            notes.push(format!(
                "Opening a world on start needs Minecraft 1.20 or newer, so \"{world}\" won't open by itself."
            ));
        }
    }

    let game_dir = cmd.cwd.clone();
    let vars = vec![
        ("INST_NAME".to_string(), inst.name.clone()),
        ("INST_ID".to_string(), inst.name.clone()),
        ("INST_DIR".to_string(), path_str(&inst.dir(dirs))),
        ("INST_MC_DIR".to_string(), path_str(&game_dir)),
        ("INST_JAVA".to_string(), path_str(java)),
        ("INST_JAVA_ARGS".to_string(), jvm_part(&args).join(" ")),
        ("SWOOP_HOME".to_string(), path_str(&dirs.root)),
    ];
    // The switches' variables first, so the player's own win (later ones replace earlier).
    let mut env = native.env;
    env.extend(
        o.env
            .iter()
            .filter(|(k, _)| valid_env_name(k))
            .map(|(k, v)| (k.clone(), v.clone())),
    );
    env.extend(vars);

    // gamemoderun mangohud <the player's wrapper> java …
    let mut chain = native.wrapper;
    chain.extend(user_wrapper);
    let (program, args) = if chain.is_empty() {
        (java.to_path_buf(), args)
    } else {
        let program = PathBuf::from(chain.remove(0));
        chain.push(path_str(java));
        chain.extend(args);
        (program, chain)
    };

    Ok(Prepared {
        program,
        args,
        cwd: game_dir,
        env,
        pre_launch: non_empty(&o.pre_launch),
        post_exit: non_empty(&o.post_exit),
        notes,
    })
}

/// How long a pre-launch or post-exit command may run before it's stopped.
pub const COMMAND_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(10 * 60);

/// Run a pre-launch or post-exit command through the shell, with the `INST_*` variables
/// set. Returns its exit code and combined output. A command still running after
/// [`COMMAND_TIMEOUT`] is stopped and counts as failed. Stopped then, or by dropping this,
/// means with everything it started.
pub async fn run_command(
    command: &str,
    env: &[(String, String)],
    cwd: &Path,
) -> Result<(i32, String)> {
    run_command_for(command, env, cwd, COMMAND_TIMEOUT).await
}

async fn run_command_for(
    command: &str,
    env: &[(String, String)],
    cwd: &Path,
    limit: std::time::Duration,
) -> Result<(i32, String)> {
    let mut c = shell(command);
    c.envs(env.iter().map(|(k, v)| (k, v)))
        .current_dir(cwd)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());
    let out = crate::process::output(&mut c, limit)
        .await
        .with_context(|| format!("running `{command}`"))?;
    let out = match out {
        Some(out) => out,
        None => bail!(
            "`{command}` was still running after {} minutes, so it was stopped",
            limit.as_secs().div_ceil(60)
        ),
    };
    let mut text = String::from_utf8_lossy(&out.stdout).into_owned();
    text.push_str(&String::from_utf8_lossy(&out.stderr));
    Ok((out.status.code().unwrap_or(-1), text))
}

/// `cmd /C <command>` on Windows, `sh -c <command>` elsewhere. On Windows the command goes
/// to cmd as written: Rust's own argument quoting would add quotes cmd doesn't undo, which
/// breaks commands with quoted paths. No console window pops up either.
#[cfg(windows)]
fn shell(command: &str) -> tokio::process::Command {
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut c = tokio::process::Command::new("cmd");
    c.raw_arg("/C").raw_arg(command);
    c.creation_flags(CREATE_NO_WINDOW);
    c
}

#[cfg(not(windows))]
fn shell(command: &str) -> tokio::process::Command {
    let mut c = tokio::process::Command::new("sh");
    c.arg("-c").arg(command);
    c
}

/// Set one `key:value` line in options.txt, keeping the rest.
pub fn set_option(game_dir: &Path, key: &str, value: &str) -> Result<()> {
    let path = game_dir.join("options.txt");
    let text = std::fs::read_to_string(&path).unwrap_or_default();
    let mut found = false;
    let mut lines: Vec<String> = text
        .lines()
        .map(|l| {
            if l.split_once(':').is_some_and(|(k, _)| k == key) {
                found = true;
                format!("{key}:{value}")
            } else {
                l.to_string()
            }
        })
        .collect();
    if !found {
        lines.push(format!("{key}:{value}"));
    }
    std::fs::create_dir_all(game_dir)?;
    std::fs::write(path, lines.join("\n") + "\n")?;
    Ok(())
}

/// Split a command line into words: spaces separate, single and double quotes group, and a
/// backslash escapes the next character (outside single quotes).
pub fn split_args(s: &str) -> Result<Vec<String>> {
    let mut out = Vec::new();
    let mut cur = String::new();
    let mut in_word = false;
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        match c {
            '\'' => {
                in_word = true;
                loop {
                    match chars.next() {
                        Some('\'') => break,
                        Some(ch) => cur.push(ch),
                        None => bail!("a quote isn't closed in: {s}"),
                    }
                }
            }
            '"' => {
                in_word = true;
                loop {
                    match chars.next() {
                        Some('"') => break,
                        Some('\\') => match chars.next() {
                            Some(ch) => cur.push(ch),
                            None => bail!("a quote isn't closed in: {s}"),
                        },
                        Some(ch) => cur.push(ch),
                        None => bail!("a quote isn't closed in: {s}"),
                    }
                }
            }
            '\\' => {
                in_word = true;
                if let Some(ch) = chars.next() {
                    cur.push(ch);
                }
            }
            c if c.is_whitespace() => {
                if in_word {
                    out.push(std::mem::take(&mut cur));
                    in_word = false;
                }
            }
            c => {
                in_word = true;
                cur.push(c);
            }
        }
    }
    if in_word {
        out.push(cur);
    }
    Ok(out)
}

fn valid_env_name(k: &str) -> bool {
    !k.is_empty()
        && !k.starts_with(|c: char| c.is_ascii_digit())
        && k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// The JVM options of a command line (everything before the main class).
fn jvm_part(args: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < args.len() {
        let a = &args[i];
        if !a.starts_with('-') {
            break;
        }
        out.push(a.clone());
        // `-cp <classpath>` takes a value.
        if (a == "-cp" || a == "-classpath") && i + 1 < args.len() {
            i += 1;
        }
        i += 1;
    }
    out.retain(|a| a != "-cp" && a != "-classpath");
    out
}

fn path_str(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}

fn non_empty(s: &Option<String>) -> Option<String> {
    s.as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Loader;

    fn apply(
        cmd: LaunchCommand,
        inst: &Instance,
        dirs: &Dirs,
        java: &Path,
        quick_play_world: bool,
    ) -> Result<Prepared> {
        apply_with(cmd, inst, dirs, java, quick_play_world, &Host::detect())
    }

    fn apply_with(
        cmd: LaunchCommand,
        inst: &Instance,
        dirs: &Dirs,
        java: &Path,
        quick_play_world: bool,
        host: &Host,
    ) -> Result<Prepared> {
        build(cmd, inst, dirs, java, quick_play_world, host, true)
    }

    fn cmd(cwd: &Path) -> LaunchCommand {
        LaunchCommand {
            java: PathBuf::from("/java/bin/java"),
            args: vec![
                "-Xmx2048M".into(),
                "-cp".into(),
                "a.jar:b.jar".into(),
                "net.minecraft.Main".into(),
                "--username".into(),
                "Steve".into(),
            ],
            cwd: cwd.to_path_buf(),
            natives: PathBuf::from("/natives"),
        }
    }

    fn dirs(tag: &str) -> Dirs {
        let root = std::env::temp_dir().join(format!("swoop-hooks-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        Dirs { root }
    }

    #[test]
    fn splitting() {
        assert_eq!(split_args("nice -n 10").unwrap(), ["nice", "-n", "10"]);
        assert_eq!(
            split_args(r#"env "A B=1" 'c d' e\ f"#).unwrap(),
            ["env", "A B=1", "c d", "e f"]
        );
        assert_eq!(split_args("  ").unwrap(), Vec::<String>::new());
        assert!(split_args("bad 'quote").is_err());
    }

    #[test]
    fn no_overrides_changes_nothing() {
        let d = dirs("none");
        let inst = Instance::new("A", "1.8.9", Loader::LegacyFabric);
        let c = cmd(&inst.dir(&d));
        let p = apply(c.clone(), &inst, &d, &c.java, false).unwrap();
        assert_eq!(p.program, c.java);
        assert_eq!(p.args, c.args);
        assert!(p.pre_launch.is_none() && p.post_exit.is_none() && p.notes.is_empty());
        assert!(p.env.iter().any(|(k, _)| k == "INST_DIR"));
    }

    #[test]
    fn wrapper_window_memory_world_and_vars() {
        let d = dirs("all");
        let mut inst = Instance::new("Survival", "26.4", Loader::Fabric);
        inst.memory_mb = 4096;
        let o = &mut inst.profile.launch;
        o.wrapper = Some("/usr/bin/env FOO=1".into());
        o.memory_min_mb = Some(8192); // above -Xmx: clamped
        o.window_width = Some(1280);
        o.window_height = Some(720);
        o.world = Some("My World".into());
        o.pre_launch = Some("echo $INST_NAME".into());
        o.env
            .insert("MESA_GL_VERSION_OVERRIDE".into(), "4.5".into());
        o.env.insert("bad name".into(), "x".into());
        let c = cmd(&inst.dir(&d));
        let p = apply(c.clone(), &inst, &d, &c.java, true).unwrap();

        assert_eq!(p.program, PathBuf::from("/usr/bin/env"));
        assert_eq!(&p.args[..3], ["FOO=1", "/java/bin/java", "-Xms2048M"]);
        assert!(p.args.ends_with(&[
            "--width".into(),
            "1280".into(),
            "--height".into(),
            "720".into(),
            "--quickPlaySingleplayer".into(),
            "My World".into(),
        ]));
        let env: std::collections::HashMap<_, _> = p.env.iter().cloned().collect();
        assert_eq!(env["INST_NAME"], "Survival");
        assert_eq!(env["INST_JAVA_ARGS"], "-Xms2048M -Xmx2048M");
        assert_eq!(env["MESA_GL_VERSION_OVERRIDE"], "4.5");
        assert!(!env.contains_key("bad name"));
        assert_eq!(p.pre_launch.as_deref(), Some("echo $INST_NAME"));

        // Older versions can't open a world on start: noted, not passed.
        let p = apply(c, &inst, &d, Path::new("/java/bin/java"), false).unwrap();
        assert!(!p.args.contains(&"--quickPlaySingleplayer".to_string()));
        assert_eq!(p.notes.len(), 1);
    }

    fn linux_host() -> Host {
        Host {
            linux: true,
            gamemoderun: Some("/usr/bin/gamemoderun".into()),
            mangohud: Some("/usr/bin/mangohud".into()),
            glfw: Some("/usr/lib/libglfw.so.3".into()),
            screen: Some((1920, 1050)),
            ..Default::default()
        }
    }

    #[test]
    fn switches_compose_with_the_wrapper_and_env() {
        let d = dirs("native");
        let mut inst = Instance::new("A", "26.4", Loader::Fabric);
        let o = &mut inst.profile.launch;
        o.gamemode = true;
        o.mangohud = true;
        o.discrete_gpu = true;
        o.system_glfw = true;
        o.wrapper = Some("nice -n 5".into());
        // The player's own value wins over the switch's.
        o.env.insert("DRI_PRIME".into(), "pci-0000_01_00_0".into());
        let mut c = cmd(&inst.dir(&d));
        c.args[2] = "/l/lwjgl-glfw-3.3.3.jar:/l/mc.jar".into();
        let p = apply_with(
            c,
            &inst,
            &d,
            Path::new("/java/bin/java"),
            true,
            &linux_host(),
        )
        .unwrap();

        assert_eq!(p.program, PathBuf::from("/usr/bin/gamemoderun"));
        assert_eq!(
            &p.args[..6],
            [
                "/usr/bin/mangohud",
                "nice",
                "-n",
                "5",
                "/java/bin/java",
                "-Dorg.lwjgl.glfw.libname=/usr/lib/libglfw.so.3",
            ]
        );
        assert_eq!(
            p.args[6], "-Xmx2048M",
            "JVM options stay before the main class"
        );
        let primes: Vec<_> = p.env.iter().filter(|(k, _)| k == "DRI_PRIME").collect();
        assert_eq!(primes.last().unwrap().1, "pci-0000_01_00_0");
        let env: std::collections::HashMap<_, _> = p.env.iter().cloned().collect();
        assert!(env["INST_JAVA_ARGS"].contains("org.lwjgl.glfw.libname"));
    }

    #[test]
    fn maximised_uses_the_screen_unless_sized() {
        let d = dirs("max");
        let mut inst = Instance::new("A", "1.8.9", Loader::LegacyFabric);
        inst.profile.launch.maximized = true;
        let c = cmd(&inst.dir(&d));
        let p = apply_with(c.clone(), &inst, &d, &c.java, false, &linux_host()).unwrap();
        assert!(p.args.ends_with(&[
            "--width".into(),
            "1920".into(),
            "--height".into(),
            "1050".into()
        ]));
        // No screen known (the CLI): noted, nothing passed.
        let p = apply_with(c.clone(), &inst, &d, &c.java, false, &Host::default()).unwrap();
        assert!(!p.args.contains(&"--width".to_string()));
        assert_eq!(p.notes.len(), 1);
        // A size of its own wins.
        inst.profile.launch.window_width = Some(800);
        inst.profile.launch.window_height = Some(600);
        let p = apply_with(c.clone(), &inst, &d, &c.java, false, &linux_host()).unwrap();
        assert_eq!(p.args.iter().filter(|a| *a == "--width").count(), 1);
        assert!(p.args.contains(&"800".to_string()));
    }

    #[test]
    fn options_and_game_dir() {
        let d = dirs("opts");
        let mut inst = Instance::new("A", "1.8.9", Loader::LegacyFabric);
        let gd = inst.dir(&d);
        std::fs::create_dir_all(&gd).unwrap();
        std::fs::write(gd.join("options.txt"), "fov:0.5\nfullscreen:false\n").unwrap();
        inst.profile.launch.fullscreen = true;
        apply(cmd(&gd), &inst, &d, Path::new("/j"), false).unwrap();
        assert_eq!(
            std::fs::read_to_string(gd.join("options.txt")).unwrap(),
            "fov:0.5\nfullscreen:true\n"
        );
        assert_eq!(game_dir(&inst, &d), gd);
        inst.profile.launch.game_dir = Some("shared".into());
        assert_eq!(game_dir(&inst, &d), gd.join("shared"));
        assert_eq!(offline_name(&inst, "Player"), "Player");
        inst.profile.launch.offline_name = Some(" Alt ".into());
        assert_eq!(offline_name(&inst, "Player"), "Alt");
        let _ = std::fs::remove_dir_all(&d.root);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn commands_see_variables() {
        let env = vec![("INST_NAME".to_string(), "Survival".to_string())];
        let (code, out) = run_command("echo \"hi $INST_NAME\"", &env, &std::env::temp_dir())
            .await
            .unwrap();
        assert_eq!(code, 0);
        assert_eq!(out.trim(), "hi Survival");
        let (code, _) = run_command("exit 3", &env, &std::env::temp_dir())
            .await
            .unwrap();
        assert_eq!(code, 3);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn commands_time_out() {
        let started = std::time::Instant::now();
        let err = run_command_for(
            "sleep 30",
            &[],
            &std::env::temp_dir(),
            std::time::Duration::from_millis(200),
        )
        .await
        .unwrap_err();
        assert!(err.to_string().contains("still running"), "{err}");
        assert!(started.elapsed() < std::time::Duration::from_secs(10));
    }

    /// Cancelling the launch stops what the command started too, not only its shell. What a
    /// finished command left running on purpose stays.
    #[cfg(unix)]
    #[tokio::test]
    async fn a_cancelled_command_takes_its_children_along() {
        use crate::process::tests::{gone, runs};
        use std::time::Duration;
        let dir = crate::net::tests::temp("hooks-cancel");
        let pid = |file: &str| -> i32 {
            let text = std::fs::read_to_string(dir.join(file)).unwrap();
            text.trim().parse().unwrap()
        };
        let command = run_command(
            "sleep 300 & echo $! > pid.tmp; mv pid.tmp pid; wait",
            &[],
            &dir,
        );
        tokio::select! {
            r = command => panic!("ended by itself: {r:?}"),
            () = async {
                while !dir.join("pid").exists() {
                    tokio::time::sleep(Duration::from_millis(20)).await;
                }
            } => {}
        }
        assert!(gone(pid("pid")).await, "the command's child outlived it");

        let left = "sleep 300 > /dev/null 2>&1 & echo $! > kept";
        let (code, _) = run_command(left, &[], &dir).await.unwrap();
        assert_eq!(code, 0);
        let kept = pid("kept");
        assert!(runs(kept));
        // SAFETY: a plain system call; the process is this test's own.
        unsafe { libc::kill(kept, libc::SIGKILL) };
        let _ = std::fs::remove_dir_all(&dir);
    }
}
