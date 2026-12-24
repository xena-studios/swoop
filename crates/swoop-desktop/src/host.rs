//! Hosting, powered by Raptr. Swoop ships the `raptr` engine and talks to it the way any
//! client does (Raptr's decision 0012): through `raptr proxy`, which joins its stdin and
//! stdout to the control socket of whoever owns Raptr's data folder, as line-delimited
//! JSON-RPC. The web view speaks the protocol itself (`@raptr/protocol`'s
//! `LineTransport`); this side only carries lines.
//!
//! When nobody owns the folder, Swoop starts `raptr serve --guest swoop`. If the Raptr
//! app opens later, the guest hands its servers over and exits; the connection here drops
//! and the web view connects again, now to the app.

use crate::{AppState, Res};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{Duration, Instant};
use tauri::ipc::Channel;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader, Lines};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::sync::Mutex;

/// `raptr proxy`'s exit code when nothing serves the data folder.
const NOT_RUNNING_EXIT: i32 = 3;
/// How long a freshly started guest engine gets to answer.
const START_WAIT: Duration = Duration::from_secs(20);
/// After the connection drops (the Raptr app taking the servers over), how long another
/// engine gets to start answering before Swoop starts its own again.
const TAKEOVER_WAIT: Duration = Duration::from_secs(20);
/// How long the engine gets to answer `hello`.
const HELLO_WAIT: Duration = Duration::from_secs(10);
const HELLO_ID: &str = "swoop-hello";

/// The one connection to the engine, while there is one.
#[derive(Default)]
pub struct Host {
    conn: Mutex<Option<Conn>>,
}

struct Conn {
    stdin: ChildStdin,
    reader: tauri::async_runtime::JoinHandle<()>,
    /// `raptr proxy`; killed when the connection is replaced or the app quits.
    _child: Child,
}

impl Drop for Conn {
    fn drop(&mut self) {
        self.reader.abort();
    }
}

/// Who answered: shown on the Host screen, and `window` decides how "Open in Raptr" works.
#[derive(Debug, Clone, Serialize)]
pub struct HostHello {
    version: String,
    /// The app that started this engine for itself ("swoop"), or none: the Raptr app or
    /// the person's own `raptr serve`.
    guest: Option<String>,
    /// The Raptr app answers (it has a window to bring forward).
    window: bool,
    data_dir: String,
    /// Swoop started the engine just now.
    started: bool,
}

#[derive(Deserialize)]
struct HelloResult {
    version: String,
    #[serde(default)]
    guest: Option<String>,
    #[serde(default)]
    window: bool,
    #[serde(default)]
    data_dir: String,
}

/// Connect (again) to the engine, starting a guest one when nothing runs. Every line the
/// engine sends goes down `lines`; when the connection ends, a `raptr-closed` event fires.
///
/// `after_drop`: the last connection just dropped. That's usually the Raptr app taking the
/// servers over: its engine needs a few seconds to start, and a guest started meanwhile
/// would take the data folder back from it. So nothing is started until `TAKEOVER_WAIT`
/// has passed with nobody answering.
#[tauri::command]
pub async fn raptr_connect(
    app: AppHandle,
    host: State<'_, Host>,
    state: State<'_, AppState>,
    lines: Channel<String>,
    after_drop: Option<bool>,
) -> Res<HostHello> {
    let mut slot = host.conn.lock().await;
    // A new connection replaces the old one (the web view reloaded, or it dropped).
    slot.take();

    let bin = raptr_bin()?;
    let mut started = false;
    let wait_for_other = after_drop
        .unwrap_or(false)
        .then(|| Instant::now() + TAKEOVER_WAIT);
    let deadline =
        Instant::now() + START_WAIT + wait_for_other.map_or(Duration::ZERO, |_| TAKEOVER_WAIT);
    let (child, stdin, mut out, hello) = loop {
        match open(&bin).await? {
            Opened::Ready(c) => {
                let Connection {
                    child,
                    stdin,
                    lines,
                    hello,
                } = *c;
                break (child, stdin, lines, hello);
            }
            Opened::NotRunning if may_start_guest(started, wait_for_other, Instant::now()) => {
                spawn_guest(&bin, &state.dirs.root.join("logs"))?;
                started = true;
            }
            Opened::NotRunning if Instant::now() > deadline => {
                return Err(format!(
                    "Raptr didn't start. Its log is in {}",
                    state
                        .dirs
                        .root
                        .join("logs")
                        .join("raptr-guest.log")
                        .display()
                ));
            }
            Opened::NotRunning => tokio::time::sleep(Duration::from_millis(300)).await,
        }
    };

    let reader = tauri::async_runtime::spawn(async move {
        while let Ok(Some(line)) = out.next_line().await {
            if lines.send(line).is_err() {
                // The web view went away; it connects again when it comes back.
                break;
            }
        }
        let _ = app.emit("raptr-closed", ());
    });
    *slot = Some(Conn {
        stdin,
        reader,
        _child: child,
    });
    Ok(HostHello {
        version: hello.version,
        guest: hello.guest,
        window: hello.window,
        data_dir: hello.data_dir,
        started,
    })
}

/// Send one JSON-RPC line to the engine.
#[tauri::command]
pub async fn raptr_send(host: State<'_, Host>, line: String) -> Res<()> {
    let mut slot = host.conn.lock().await;
    let conn = slot.as_mut().ok_or("not connected to Raptr")?;
    let mut bytes = line.into_bytes();
    if bytes.last() != Some(&b'\n') {
        bytes.push(b'\n');
    }
    let sent = async {
        conn.stdin.write_all(&bytes).await?;
        conn.stdin.flush().await
    };
    if let Err(e) = sent.await {
        slot.take();
        return Err(format!("the connection to Raptr closed ({e})"));
    }
    Ok(())
}

/// The Swoop Beacon plugin (mods/swoop-beacon, copied by scripts/sync-mods.sh), which the
/// Host screen uploads into a Paper server's plugins/ to turn Swoop features off there.
const BEACON_JAR: &[u8] = include_bytes!("../assets/swoop-beacon.jar");

#[tauri::command]
pub fn beacon_plugin() -> tauri::ipc::Response {
    tauri::ipc::Response::new(BEACON_JAR.to_vec())
}

/// The Fabric server beacons (mods/beacon-fabric), by the Minecraft versions they're built
/// for. Same job as the Paper plugin, installed into a Fabric server's mods/.
const BEACON_FABRIC: &[(&str, &[u8])] = &[
    (
        "26.4",
        include_bytes!("../assets/swoop-beacon-fabric-26.4.jar"),
    ),
    (
        "26.3",
        include_bytes!("../assets/swoop-beacon-fabric-26.3.jar"),
    ),
    (
        "26.2",
        include_bytes!("../assets/swoop-beacon-fabric-26.2.jar"),
    ),
    (
        "26.1",
        include_bytes!("../assets/swoop-beacon-fabric-26.1.jar"),
    ),
    (
        "1.21.11",
        include_bytes!("../assets/swoop-beacon-fabric-1.21.11.jar"),
    ),
    (
        "1.20.1",
        include_bytes!("../assets/swoop-beacon-fabric-1.20.1.jar"),
    ),
];

/// The Fabric beacon build for a server's Minecraft version: 26.4.x takes the 26.4 build (and
/// 26.1.x the 26.1 one), other versions need an exact match. `None` when there's no build for it yet.
fn fabric_beacon_for(version: &str) -> Option<&'static [u8]> {
    BEACON_FABRIC.iter().find_map(|(built_for, jar)| {
        let fits = version == *built_for
            || (built_for.starts_with("26.")
                && version
                    .strip_prefix(built_for)
                    .is_some_and(|r| r.starts_with('.')));
        fits.then_some(*jar)
    })
}

/// Whether there's a Fabric beacon for this Minecraft version (the Host screen asks first).
#[tauri::command]
pub fn beacon_fabric_supported(version: String) -> bool {
    fabric_beacon_for(&version).is_some()
}

#[tauri::command]
pub fn beacon_fabric_mod(version: String) -> Res<tauri::ipc::Response> {
    fabric_beacon_for(&version)
        .map(|jar| tauri::ipc::Response::new(jar.to_vec()))
        .ok_or_else(|| format!("there's no Swoop Beacon for Fabric {version} yet"))
}

/// Open the Raptr app (it takes the servers over from Swoop's engine). "launched", or
/// "not_installed" when it isn't on this computer (the web view then offers the download).
#[tauri::command(async)]
pub fn open_raptr_app() -> Res<&'static str> {
    let Some(app) = raptr_app() else {
        return Ok("not_installed");
    };
    let launched = if cfg!(target_os = "macos") {
        // Debug builds only: a background test run opens Raptr without bringing it forward.
        let background =
            cfg!(debug_assertions) && std::env::var_os("SWOOP_DEV_BACKGROUND").is_some();
        std::process::Command::new("open")
            .args(macos_open_args(
                &app,
                std::env::var_os(RAPTR_HOME),
                background,
            ))
            .spawn()
    } else {
        let mut cmd = std::process::Command::new(&app);
        cmd.stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        detach(&mut cmd);
        cmd.spawn()
    };
    launched
        .map(reap)
        .map_err(|e| format!("couldn't open Raptr: {e}"))?;
    Ok("launched")
}

/// `open`'s arguments for the Raptr app. `open` starts apps without this process's
/// environment, so a Raptr data folder set with RAPTR_HOME (the one Swoop's engine uses)
/// is passed on; otherwise the app would open its default folder and never take the
/// servers over.
fn macos_open_args(
    app: &Path,
    raptr_home: Option<std::ffi::OsString>,
    background: bool,
) -> Vec<std::ffi::OsString> {
    let mut args: Vec<std::ffi::OsString> = Vec::new();
    if let Some(home) = raptr_home {
        let mut env = std::ffi::OsString::from(format!("{RAPTR_HOME}="));
        env.push(home);
        args.extend(["--env".into(), env]);
    }
    if background {
        args.push("-g".into());
    }
    args.extend(["-a".into(), app.as_os_str().to_owned()]);
    args
}

/// Whether to start Swoop's own engine now: once, and after a drop only when nobody else
/// (the Raptr app) has answered by `wait_until`.
fn may_start_guest(started: bool, wait_until: Option<Instant>, now: Instant) -> bool {
    !started && wait_until.is_none_or(|until| now >= until)
}

struct Connection {
    child: Child,
    stdin: ChildStdin,
    lines: Lines<BufReader<ChildStdout>>,
    hello: HelloResult,
}

enum Opened {
    Ready(Box<Connection>),
    NotRunning,
}

/// Start `raptr proxy` and say hello. `NotRunning` when nothing serves the data folder.
async fn open(bin: &Path) -> Res<Opened> {
    let mut cmd = Command::new(bin);
    cmd.arg("proxy")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("couldn't start Raptr ({}): {e}", bin.display()))?;
    let mut stdin = child.stdin.take().ok_or("no stdin")?;
    let mut lines = BufReader::new(child.stdout.take().ok_or("no stdout")?).lines();
    let mut stderr = child.stderr.take().ok_or("no stderr")?;

    let hello = format!(r#"{{"jsonrpc":"2.0","id":"{HELLO_ID}","method":"hello","params":{{}}}}"#);
    // Writing fails when the proxy already exited (nothing running): the read below says so.
    let _ = stdin.write_all(format!("{hello}\n").as_bytes()).await;
    let _ = stdin.flush().await;

    let answer = tokio::time::timeout(HELLO_WAIT, async {
        while let Some(line) = lines.next_line().await.map_err(|e| e.to_string())? {
            if let Some(result) = hello_result(&line)? {
                return Ok(Some(result));
            }
        }
        Ok::<_, String>(None)
    })
    .await
    .map_err(|_| "Raptr didn't answer".to_string())??;

    match answer {
        Some(hello) => {
            // Drain stderr so the proxy never blocks on it.
            tauri::async_runtime::spawn(async move {
                let mut sink = Vec::new();
                let _ = stderr.read_to_end(&mut sink).await;
            });
            Ok(Opened::Ready(Box::new(Connection {
                child,
                stdin,
                lines,
                hello,
            })))
        }
        None => {
            let status = child.wait().await.map_err(|e| e.to_string())?;
            if status.code() == Some(NOT_RUNNING_EXIT) {
                return Ok(Opened::NotRunning);
            }
            let mut message = String::new();
            let _ = stderr.read_to_string(&mut message).await;
            Err(format!("couldn't reach Raptr: {}", message.trim()))
        }
    }
}

/// The `hello` reply among the engine's lines: `Some` for it, `None` for anything else.
fn hello_result(line: &str) -> Res<Option<HelloResult>> {
    let Ok(message) = serde_json::from_str::<serde_json::Value>(line) else {
        return Ok(None);
    };
    if message.get("id").and_then(|i| i.as_str()) != Some(HELLO_ID) {
        return Ok(None);
    }
    if let Some(error) = message.get("error") {
        let text = error
            .get("message")
            .and_then(|m| m.as_str())
            .unwrap_or("refused");
        return Err(format!("Raptr refused: {text}"));
    }
    let result = message
        .get("result")
        .cloned()
        .ok_or("Raptr's hello had no result")?;
    serde_json::from_value(result)
        .map(Some)
        .map_err(|e| format!("Raptr's hello: {e}"))
}

/// `raptr serve --guest swoop`, detached so it outlives this connection (its servers are
/// friends' games), logging to `<swoop>/logs/raptr-guest.log`.
fn spawn_guest(bin: &Path, logs: &Path) -> Res<()> {
    std::fs::create_dir_all(logs).map_err(|e| e.to_string())?;
    let log = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(logs.join("raptr-guest.log"))
        .map_err(|e| e.to_string())?;
    let mut cmd = std::process::Command::new(bin);
    cmd.args(["serve", "--guest", "swoop"])
        .stdin(Stdio::null())
        .stdout(log.try_clone().map_err(|e| e.to_string())?)
        .stderr(log);
    detach(&mut cmd);
    cmd.spawn()
        .map(reap)
        .map_err(|e| format!("couldn't start Raptr: {e}"))
}

/// Waits for a detached child on a thread, so it never lingers as a zombie.
fn reap(mut child: std::process::Child) {
    std::thread::spawn(move || {
        let _ = child.wait();
    });
}

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Its own process group (Unix) or no console and a new group (Windows): Ctrl-C in a
/// terminal running Swoop, or Swoop quitting, doesn't take it down.
fn detach(cmd: &mut std::process::Command) {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        cmd.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW);
    }
}

/// Swoop's copy of `raptr`: `SWOOP_RAPTR_BIN`, else next to Swoop's own executable (where
/// the bundle puts its sidecar), else, in development, `crates/swoop-desktop/binaries/`
/// (`scripts/sync-raptr.sh` builds it there).
pub fn raptr_bin() -> Res<PathBuf> {
    if let Some(path) = std::env::var_os("SWOOP_RAPTR_BIN") {
        return Ok(path.into());
    }
    let name = format!("raptr{}", std::env::consts::EXE_SUFFIX);
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    if let Some(beside) = exe.parent().map(|d| d.join(&name)).filter(|p| p.is_file()) {
        return Ok(beside);
    }
    #[cfg(debug_assertions)]
    {
        let dev = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("binaries")
            .join(format!(
                "raptr-{}{}",
                env!("SWOOP_TARGET"),
                std::env::consts::EXE_SUFFIX
            ));
        if dev.is_file() {
            return Ok(dev);
        }
    }
    Err("Swoop's copy of Raptr is missing. Reinstall Swoop (developers: run scripts/sync-raptr.sh).".into())
}

/// The variable that moves Raptr's data folder (Raptr's `storage::paths::HOME_VAR`).
const RAPTR_HOME: &str = "RAPTR_HOME";

/// Where the Raptr app is installed, if it is. Debug builds: `SWOOP_RAPTR_APP` points at
/// a copy somewhere else (a test build).
fn raptr_app() -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    if let Some(app) = std::env::var_os("SWOOP_RAPTR_APP") {
        return Some(app.into());
    }
    let home = std::env::var_os("HOME").map(PathBuf::from);
    let candidates: Vec<PathBuf> = if cfg!(target_os = "macos") {
        let mut c = vec![PathBuf::from("/Applications/Raptr.app")];
        c.extend(home.map(|h| h.join("Applications/Raptr.app")));
        c
    } else if cfg!(windows) {
        // NSIS installs for the current user under %LOCALAPPDATA%\<product name>.
        std::env::var_os("LOCALAPPDATA")
            .map(|d| vec![PathBuf::from(d).join("Raptr").join("raptr-desktop.exe")])
            .unwrap_or_default()
    } else {
        std::env::var_os("PATH")
            .map(|p| {
                std::env::split_paths(&p)
                    .map(|d| d.join("raptr-desktop"))
                    .collect()
            })
            .unwrap_or_default()
    };
    candidates.into_iter().find(|p| p.exists())
}

#[cfg(test)]
mod tests {
    use super::{fabric_beacon_for, hello_result, macos_open_args, may_start_guest};
    use std::path::Path;
    use std::time::{Duration, Instant};

    #[test]
    fn fabric_beacon_versions() {
        assert!(fabric_beacon_for("26.4").is_some());
        assert!(fabric_beacon_for("26.4.1").is_some());
        assert!(fabric_beacon_for("1.20.1").is_some());
        assert!(fabric_beacon_for("26.3").is_some());
        assert!(fabric_beacon_for("26.2").is_some());
        assert!(fabric_beacon_for("26.1").is_some());
        assert!(fabric_beacon_for("26.1.1").is_some());
        assert!(fabric_beacon_for("1.21.11").is_some());
        assert!(fabric_beacon_for("26.40").is_none());
        assert!(fabric_beacon_for("1.20.2").is_none());
        assert!(fabric_beacon_for("1.21.4").is_none());
    }

    #[test]
    fn a_drop_gives_the_raptr_app_time_to_take_over() {
        let now = Instant::now();
        let later = now + Duration::from_secs(20);
        assert!(may_start_guest(false, None, now));
        assert!(!may_start_guest(true, None, now));
        assert!(!may_start_guest(false, Some(later), now));
        assert!(may_start_guest(false, Some(later), later));
        assert!(!may_start_guest(true, Some(later), later));
    }

    #[test]
    fn raptr_opens_with_swoop_s_data_folder() {
        let app = Path::new("/Applications/Raptr.app");
        let plain = macos_open_args(app, None, false);
        assert_eq!(plain, ["-a", "/Applications/Raptr.app"]);
        let moved = macos_open_args(app, Some("/tmp/my raptr".into()), true);
        assert_eq!(
            moved,
            [
                "--env",
                "RAPTR_HOME=/tmp/my raptr",
                "-g",
                "-a",
                "/Applications/Raptr.app"
            ]
        );
    }

    #[test]
    fn finds_the_hello_reply() {
        assert!(hello_result("not json").unwrap().is_none());
        assert!(
            hello_result(r#"{"jsonrpc":"2.0","method":"event","params":{}}"#)
                .unwrap()
                .is_none()
        );
        assert!(
            hello_result(r#"{"jsonrpc":"2.0","id":7,"result":{}}"#)
                .unwrap()
                .is_none()
        );
        let hello = hello_result(
            r#"{"jsonrpc":"2.0","id":"swoop-hello","result":{"app":"raptr","version":"0.1.0","guest":"swoop","window":false,"data_dir":"/d","methods":[]}}"#,
        )
        .unwrap()
        .unwrap();
        assert_eq!(
            (hello.version.as_str(), hello.guest.as_deref(), hello.window),
            ("0.1.0", Some("swoop"), false)
        );
        assert!(
            hello_result(
                r#"{"jsonrpc":"2.0","id":"swoop-hello","error":{"code":-32000,"message":"no"}}"#
            )
            .is_err()
        );
    }
}
