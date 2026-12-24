//! The power-user layer (docs/PRODUCT.md): instance management, import/export, per-instance
//! launch overrides, the Java manager, launcher preferences, the data folder, worlds,
//! screenshots, logs and offline profiles. Everything here is also in the `swoop` CLI.

use crate::{AppState, Res, err, load_settings};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use swoop_core::exchange::{self, ExportItem, Found, Imported, Install};
use swoop_core::gamefiles::{self, Datapack, LogFile, Screenshot, World};
use swoop_core::hooks::{self, Prepared};
use swoop_core::instance::{self, Instance};
use swoop_core::javas::{self, JavaInfo};
use swoop_core::prefs::Prefs;
use swoop_core::{Dirs, Event, Installed, LaunchCommand, Reporter, profile, servers};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;

#[derive(Clone, Serialize)]
struct LogLines {
    instance: String,
    lines: Vec<String>,
}

pub(crate) fn log(app: &AppHandle, instance: &str, lines: Vec<String>) {
    crate::runtime::record_log(app, instance, &lines);
    let _ = app.emit(
        "game-log",
        LogLines {
            instance: instance.into(),
            lines,
        },
    );
}

fn running(state: &AppState, name: &str) -> bool {
    // Started here, or from the CLI.
    state.running.lock().unwrap().contains_key(name)
        || swoop_core::lock::is_running(&state.dirs, name)
}

fn not_running(state: &AppState, name: &str, what: &str) -> Res<()> {
    if running(state, name) {
        return Err(format!("Stop the game before {what}"));
    }
    Ok(())
}

fn progress(app: &AppHandle, name: &str) -> Reporter {
    let (app, name) = (app.clone(), name.to_string());
    Arc::new(move |e| {
        let (stage, done, total) = match e {
            Event::Stage(s) => (Some(s), None, None),
            Event::Progress { done, total } => (None, Some(done), Some(total)),
        };
        let _ = app.emit(
            "power-progress",
            crate::ProgressPayload {
                instance: name.clone(),
                stage,
                done,
                total,
            },
        );
    })
}

// ---------- launching ----------

/// `offline:<name>` or a saved Microsoft account's name.
pub fn instance_account(inst: &Instance, active: &Option<String>) -> Option<String> {
    match inst.profile.account.as_deref() {
        Some(a) if a.starts_with("offline:") => None,
        Some(a) => Some(a.to_string()),
        None => active.clone(),
    }
}

/// The offline name an instance asks for with `account: "offline:<name>"`.
pub fn offline_for(inst: &Instance) -> Option<&str> {
    inst.profile
        .account
        .as_deref()
        .and_then(|a| a.strip_prefix("offline:"))
        .map(str::trim)
        .filter(|n| !n.is_empty())
}

#[derive(Default, Serialize, Deserialize)]
struct Approvals {
    /// instance name -> fingerprint of the commands the player approved.
    #[serde(default)]
    approved: std::collections::BTreeMap<String, String>,
}

fn approvals_path(dirs: &Dirs) -> PathBuf {
    dirs.root.join(profile::APPROVED_COMMANDS)
}

fn fingerprint(inst: &Instance) -> String {
    let o = &inst.profile.launch;
    let text = format!(
        "{}\u{0}{}\u{0}{}",
        o.wrapper.as_deref().unwrap_or(""),
        o.pre_launch.as_deref().unwrap_or(""),
        o.post_exit.as_deref().unwrap_or("")
    );
    swoop_core::net::sha1_hex(text.as_bytes())
}

/// Commands an instance runs need the player's OK, once per set of commands. The error
/// starts with `CONFIRM_COMMANDS` so the app can ask and call `approve_commands`.
pub fn check_commands_approved(dirs: &Dirs, inst: &Instance) -> Res<()> {
    if !inst.profile.launch.runs_commands() {
        return Ok(());
    }
    let a: Approvals = std::fs::read(approvals_path(dirs))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    if a.approved.get(&inst.name) == Some(&fingerprint(inst)) {
        return Ok(());
    }
    Err(format!(
        "CONFIRM_COMMANDS: {} runs commands of its own when it starts or stops. Check them in its settings before playing.",
        inst.name
    ))
}

#[tauri::command]
pub fn approve_commands(state: State<'_, AppState>, name: String) -> Res<()> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    let path = approvals_path(&state.dirs);
    let mut a: Approvals = std::fs::read(&path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    a.approved.insert(name, fingerprint(&inst));
    swoop_core::net::write_atomic(
        &path,
        &serde_json::to_vec_pretty(&a).map_err(|e| e.to_string())?,
    )
    .map_err(err)
}

/// Apply the instance's overrides to the prepared command and run its pre-launch command.
pub async fn prepare_launch(
    app: &AppHandle,
    state: &AppState,
    inst: &Instance,
    installed: &Installed,
    cmd: LaunchCommand,
    report: &Reporter,
) -> Res<Prepared> {
    let major = installed
        .version
        .java_version
        .as_ref()
        .map_or(8, |j| j.major_version);
    let default = Prefs::load(&state.dirs)
        .java_for(major)
        .unwrap_or_else(|| cmd.java.clone());
    let java = hooks::resolve_java(
        &state.net,
        &state.dirs,
        &inst.profile.launch,
        &default,
        report,
    )
    .await
    .map_err(err)?;
    let game_args = installed
        .version
        .arguments
        .as_ref()
        .map(|a| a.game.as_slice())
        .unwrap_or(&[]);
    let quick_play = swoop_core::version::has_feature(game_args, "is_quick_play_singleplayer");
    // This computer's GameMode, MangoHud, GPU and libraries, and its screen for "maximised".
    let host = hooks::Host {
        screen: crate::runtime::screen_size(app),
        ..hooks::Host::detect()
    };
    let prep = hooks::apply_with(cmd, inst, &state.dirs, &java, quick_play, &host).map_err(err)?;
    for note in &prep.notes {
        log(app, &inst.name, vec![format!("[Swoop] {note}")]);
    }
    let own = &inst.profile.launch;
    if java != default || own.java_path.is_some() || own.java_major.is_some() {
        log(
            app,
            &inst.name,
            vec![format!("[Swoop] Using Java at {}", java.display())],
        );
    }
    if let Some(pre) = &prep.pre_launch {
        log(
            app,
            &inst.name,
            vec![format!("[Swoop] Running the pre-launch command: {pre}")],
        );
        let (code, out) = hooks::run_command(pre, &prep.env, &prep.cwd)
            .await
            .map_err(err)?;
        log(
            app,
            &inst.name,
            out.lines().map(|l| format!("[pre-launch] {l}")).collect(),
        );
        if code != 0 {
            return Err(format!(
                "The pre-launch command failed (exit code {code}), so the game didn't start."
            ));
        }
    }
    Ok(prep)
}

/// After the game exits: add the session to play time and run the post-exit command.
pub async fn game_finished(
    app: &AppHandle,
    dirs: &Dirs,
    name: &str,
    started: u64,
    prep: &Prepared,
) {
    let _ = profile::record_session(dirs, name, started, profile::now_secs());
    if let Some(post) = &prep.post_exit {
        log(
            app,
            name,
            vec![format!("[Swoop] Running the post-exit command: {post}")],
        );
        match hooks::run_command(post, &prep.env, &prep.cwd).await {
            Ok((code, out)) => {
                let mut lines: Vec<String> =
                    out.lines().map(|l| format!("[post-exit] {l}")).collect();
                if code != 0 {
                    lines.push(format!(
                        "[Swoop] The post-exit command exited with code {code}"
                    ));
                }
                log(app, name, lines);
            }
            Err(e) => log(
                app,
                name,
                vec![format!("[Swoop] The post-exit command didn't run: {e:#}")],
            ),
        }
    }
    let _ = app.emit("instances-changed", ());
}

// ---------- instance management ----------

#[tauri::command]
pub fn instance_duplicate(
    state: State<'_, AppState>,
    name: String,
    new_name: String,
) -> Res<Instance> {
    profile::duplicate(&state.dirs, &name, &new_name).map_err(err)
}

#[tauri::command]
pub fn instance_rename(
    state: State<'_, AppState>,
    name: String,
    new_name: String,
) -> Res<Instance> {
    not_running(&state, &name, "renaming this instance")?;
    profile::rename(&state.dirs, &name, &new_name).map_err(err)
}

/// A desktop shortcut that opens `swoop://launch/<name>`.
#[tauri::command]
pub fn instance_shortcut(app: AppHandle, state: State<'_, AppState>, name: String) -> Res<String> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    let desktop = app.path().desktop_dir().map_err(|e| e.to_string())?;
    // The key marks the link as Swoop's own shortcut, so it plays right away (other
    // `swoop://launch` links only open the instance).
    let url = format!(
        "swoop://launch/{}?key={}",
        percent(&inst.name),
        crate::links::launch_key(&state.dirs.root)
    );
    let safe: String = inst
        .name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " -_.()".contains(c) {
                c
            } else {
                '-'
            }
        })
        .collect();
    let path = if cfg!(target_os = "macos") {
        let p = desktop.join(format!("{safe}.webloc"));
        let plist = format!(
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\"><dict><key>URL</key><string>{url}</string></dict></plist>\n"
        );
        std::fs::write(&p, plist).map_err(|e| e.to_string())?;
        p
    } else if cfg!(windows) {
        let p = desktop.join(format!("{safe}.url"));
        let exe = std::env::current_exe()
            .map(|e| e.display().to_string())
            .unwrap_or_default();
        std::fs::write(
            &p,
            format!("[InternetShortcut]\r\nURL={url}\r\nIconFile={exe}\r\nIconIndex=0\r\n"),
        )
        .map_err(|e| e.to_string())?;
        p
    } else {
        let p = desktop.join(format!("{safe}.desktop"));
        std::fs::write(
            &p,
            format!("[Desktop Entry]\nType=Application\nName={}\nExec=xdg-open {url}\nIcon=swoop\nTerminal=false\n", inst.name),
        )
        .map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755));
        }
        p
    };
    Ok(path.display().to_string())
}

fn percent(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

// ---------- import / export ----------

#[tauri::command]
pub fn import_sources() -> Vec<Install> {
    exchange::detect()
}

async fn after_import(state: &AppState, imp: &Imported) {
    // Name the mods it brought, so the Content tab shows them (best effort, offline is fine).
    exchange::identify_content(&state.net, &state.dirs, &imp.instance).await;
}

#[tauri::command]
pub async fn import_found(
    app: AppHandle,
    state: State<'_, AppState>,
    found: Found,
    name: Option<String>,
) -> Res<Imported> {
    let report = progress(&app, &found.name);
    let _busy = swoop_core::lock::Busy::start();
    let imp = exchange::import(&state.net, &state.dirs, &found, name.as_deref(), &report)
        .await
        .map_err(err)?;
    after_import(&state, &imp).await;
    Ok(imp)
}

/// A file or folder the player picked or dropped: a Prism/MultiMC/CurseForge zip, or an
/// instance folder from Prism, MultiMC, CurseForge or ATLauncher.
#[tauri::command]
pub async fn import_path(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    name: Option<String>,
) -> Res<Imported> {
    let p = PathBuf::from(&path);
    let report = progress(&app, &path);
    let _busy = swoop_core::lock::Busy::start();
    let imp = if p.is_file() {
        exchange::import_zip(&state.net, &state.dirs, &p, name.as_deref(), &report).await
    } else if p.join("instance.cfg").is_file() {
        exchange::import_mmc(&state.dirs, &p, name.as_deref(), &report)
    } else if p.join("minecraftinstance.json").is_file() || p.join("instance.json").is_file() {
        let source = if p.join("minecraftinstance.json").is_file() {
            exchange::Source::Curseforge
        } else {
            exchange::Source::Atlauncher
        };
        let found = Found {
            source,
            path: path.clone(),
            name: p.file_name().unwrap_or_default().to_string_lossy().into_owned(),
            game_version: String::new(),
            loader: String::new(),
            loader_version: None,
            group: None,
            pack: None,
        };
        exchange::import(&state.net, &state.dirs, &found, name.as_deref(), &report).await
    } else {
        return Err("Swoop can't tell what this is. Pick a Prism, MultiMC, CurseForge or ATLauncher instance folder, or an exported .zip.".into());
    }
    .map_err(err)?;
    after_import(&state, &imp).await;
    Ok(imp)
}

#[tauri::command]
pub fn export_items(state: State<'_, AppState>, name: String) -> Res<Vec<ExportItem>> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    Ok(exchange::export_items(&state.dirs, &inst))
}

#[derive(Serialize)]
pub struct Exported {
    path: String,
    notes: Vec<String>,
}

/// Export to the Downloads folder and show it. `format`: "mrpack" or "prism".
#[tauri::command]
pub async fn export_instance(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    format: String,
    include: Vec<String>,
    version: Option<String>,
) -> Res<Exported> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    let safe: String = inst
        .name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || " -_.()".contains(c) {
                c
            } else {
                '-'
            }
        })
        .collect();
    let (path, notes) = match format.as_str() {
        "mrpack" => {
            let path = free_file(&dir, &safe, "mrpack");
            let version = version.unwrap_or_else(|| "1.0.0".into());
            let notes =
                exchange::export_mrpack(&state.net, &state.dirs, &inst, &include, &version, &path)
                    .await
                    .map_err(err)?;
            (path, notes)
        }
        "prism" => {
            let path = free_file(&dir, &safe, "zip");
            exchange::export_prism(&state.dirs, &inst, &include, &path).map_err(err)?;
            (path, Vec::new())
        }
        _ => return Err("export as mrpack or prism".into()),
    };
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(Exported {
        path: path.display().to_string(),
        notes,
    })
}

fn free_file(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let mut p = dir.join(format!("{stem}.{ext}"));
    let mut n = 2;
    while p.exists() {
        p = dir.join(format!("{stem} ({n}).{ext}"));
        n += 1;
    }
    p
}

// ---------- Java ----------

#[derive(Serialize)]
pub struct JavaView {
    managed: Vec<JavaInfo>,
    detected: Vec<JavaInfo>,
    /// "8" → path
    defaults: std::collections::BTreeMap<String, String>,
}

#[tauri::command]
pub async fn java_list(state: State<'_, AppState>) -> Res<JavaView> {
    Ok(JavaView {
        managed: javas::managed(&state.dirs).await,
        detected: javas::detect().await,
        defaults: Prefs::load(&state.dirs).java_defaults,
    })
}

#[tauri::command]
pub async fn java_install(app: AppHandle, state: State<'_, AppState>, major: u32) -> Res<JavaInfo> {
    let path = swoop_core::java::ensure(
        &state.net,
        &state.dirs,
        major,
        &progress(&app, &format!("java-{major}")),
    )
    .await
    .map_err(err)?;
    let mut info = javas::inspect(&path).await.map_err(err)?;
    info.managed = true;
    Ok(info)
}

#[tauri::command]
pub fn java_remove(state: State<'_, AppState>, major: u32) -> Res<()> {
    if !state.running.lock().unwrap().is_empty() {
        return Err("Stop running games before removing a Java".into());
    }
    javas::remove_managed(&state.dirs, major).map_err(err)
}

/// Run a `java` and say what it is (for the custom Java field).
#[tauri::command]
pub async fn java_check(path: String) -> Res<JavaInfo> {
    javas::inspect(Path::new(path.trim())).await.map_err(err)
}

/// The Java to use for a major version everywhere, or `None` for Swoop's own.
#[tauri::command]
pub async fn java_set_default(
    state: State<'_, AppState>,
    major: u32,
    path: Option<String>,
) -> Res<()> {
    let mut prefs = Prefs::load(&state.dirs);
    match path {
        Some(p) => {
            let info = javas::inspect(Path::new(&p)).await.map_err(err)?;
            if info.major != major {
                return Err(format!("That's Java {}, not Java {major}", info.major));
            }
            prefs.java_defaults.insert(major.to_string(), p);
        }
        None => {
            prefs.java_defaults.remove(&major.to_string());
        }
    }
    prefs.save(&state.dirs).map_err(err)
}

// ---------- preferences and the data folder ----------

#[tauri::command]
pub fn prefs_get(state: State<'_, AppState>) -> Prefs {
    Prefs::load(&state.dirs)
}

/// Saves preferences. Proxy and download changes apply the next time Swoop starts.
#[tauri::command]
pub fn prefs_set(state: State<'_, AppState>, prefs: Prefs) -> Res<()> {
    let mut current = Prefs::load(&state.dirs);
    current.show_advanced = prefs.show_advanced;
    current.parallel_downloads = prefs.parallel_downloads;
    current.proxy = prefs.proxy.filter(|p| !p.trim().is_empty());
    current.save(&state.dirs).map_err(err)
}

#[derive(Serialize)]
pub struct DataFolder {
    current: String,
    default: String,
    /// SWOOP_HOME is set, so the folder can't be moved from the app.
    fixed: bool,
}

#[tauri::command]
pub fn data_folder(state: State<'_, AppState>) -> Res<DataFolder> {
    Ok(DataFolder {
        current: state.dirs.root.display().to_string(),
        default: Dirs::default_root().map_err(err)?.display().to_string(),
        fixed: std::env::var_os("SWOOP_HOME").is_some(),
    })
}

/// Move Swoop's data, then restart. Nothing may be running.
#[tauri::command]
pub async fn data_folder_move(app: AppHandle, state: State<'_, AppState>, to: String) -> Res<()> {
    if std::env::var_os("SWOOP_HOME").is_some() {
        return Err("SWOOP_HOME is set, so Swoop's data folder is fixed".into());
    }
    if !state.running.lock().unwrap().is_empty() {
        return Err("Stop running games before moving Swoop's data".into());
    }
    // Installs, imports, and games or installs from the CLI.
    if swoop_core::lock::data_in_use(&state.dirs) {
        return Err(
            "Swoop is still installing or importing something (or a game runs from the command line). Try again once it's done."
                .into(),
        );
    }
    let from = state.dirs.root.clone();
    let to = PathBuf::from(to.trim());
    if !to.is_absolute() {
        return Err("pick a full folder path".into());
    }
    let default = Dirs::default_root().map_err(err)?;
    let report = progress(&app, "data-folder");
    tauri::async_runtime::spawn_blocking(move || {
        swoop_core::prefs::move_data(&from, &to, &default, &report)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(err)?;
    app.restart();
}

// ---------- worlds, datapacks, screenshots, logs ----------

fn game_dir(state: &AppState, name: &str) -> Res<PathBuf> {
    let inst = instance::get(&state.dirs, name).map_err(err)?;
    Ok(hooks::game_dir(&inst, &state.dirs))
}

#[tauri::command]
pub fn worlds_list(state: State<'_, AppState>, name: String) -> Res<Vec<World>> {
    Ok(gamefiles::worlds(&game_dir(&state, &name)?))
}

#[tauri::command]
pub async fn world_backup(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    world: String,
) -> Res<String> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    let (gd, id) = (hooks::game_dir(&inst, &state.dirs), inst.dir(&state.dirs));
    let path =
        tauri::async_runtime::spawn_blocking(move || gamefiles::backup_world(&gd, &id, &world))
            .await
            .map_err(|e| e.to_string())?
            .map_err(err)?;
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(path.display().to_string())
}

#[tauri::command]
pub async fn world_copy(
    state: State<'_, AppState>,
    name: String,
    world: String,
    to: String,
) -> Res<String> {
    let from = game_dir(&state, &name)?;
    let to_dir = game_dir(&state, &to)?;
    not_running(&state, &to, "copying a world into it")?;
    tauri::async_runtime::spawn_blocking(move || gamefiles::copy_world(&from, &world, &to_dir))
        .await
        .map_err(|e| e.to_string())?
        .map_err(err)
}

#[tauri::command]
pub fn world_delete(state: State<'_, AppState>, name: String, world: String) -> Res<()> {
    not_running(&state, &name, "deleting a world")?;
    let dir = gamefiles::world_dir(&game_dir(&state, &name)?, &world).map_err(err)?;
    crate::trash::trash(&dir)
}

#[tauri::command]
pub fn datapacks_list(
    state: State<'_, AppState>,
    name: String,
    world: String,
) -> Res<Vec<Datapack>> {
    gamefiles::datapacks(&game_dir(&state, &name)?, &world).map_err(err)
}

#[tauri::command]
pub fn datapack_add(
    state: State<'_, AppState>,
    name: String,
    world: String,
    path: String,
) -> Res<()> {
    let p = PathBuf::from(&path);
    let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
    let file = p
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    gamefiles::add_datapack(&game_dir(&state, &name)?, &world, &file, &bytes).map_err(err)
}

#[tauri::command]
pub fn datapack_remove(
    state: State<'_, AppState>,
    name: String,
    world: String,
    file: String,
) -> Res<()> {
    gamefiles::remove_datapack(&game_dir(&state, &name)?, &world, &file).map_err(err)
}

#[tauri::command]
pub fn screenshots_list(state: State<'_, AppState>, name: String) -> Res<Vec<Screenshot>> {
    Ok(gamefiles::screenshots(&game_dir(&state, &name)?))
}

/// A screenshot as a data URL for the gallery.
#[tauri::command]
pub fn screenshot_data(state: State<'_, AppState>, name: String, file: String) -> Res<String> {
    let p = gamefiles::screenshot_path(&game_dir(&state, &name)?, &file).map_err(err)?;
    gamefiles::data_url(&p, 32 * 1024 * 1024)
        .ok_or_else(|| "couldn't read that screenshot".to_string())
}

#[tauri::command]
pub fn screenshot_reveal(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    file: String,
) -> Res<()> {
    let p = gamefiles::screenshot_path(&game_dir(&state, &name)?, &file).map_err(err)?;
    app.opener()
        .reveal_item_in_dir(p)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn screenshot_delete(state: State<'_, AppState>, name: String, file: String) -> Res<()> {
    let p = gamefiles::screenshot_path(&game_dir(&state, &name)?, &file).map_err(err)?;
    crate::trash::trash(&p)
}

#[tauri::command]
pub fn logs_list(state: State<'_, AppState>, name: String) -> Res<Vec<LogFile>> {
    Ok(gamefiles::logs(&game_dir(&state, &name)?))
}

#[tauri::command]
pub fn log_read(state: State<'_, AppState>, name: String, file: String) -> Res<String> {
    gamefiles::read_log(&game_dir(&state, &name)?, &file, 4 * 1024 * 1024).map_err(err)
}

/// Upload a log to mclo.gs (public). The app asks first.
#[tauri::command]
pub async fn log_upload(state: State<'_, AppState>, name: String, file: String) -> Res<String> {
    let text =
        gamefiles::read_log(&game_dir(&state, &name)?, &file, 10 * 1024 * 1024).map_err(err)?;
    gamefiles::upload_mclogs(&state.net, &text)
        .await
        .map_err(err)
}

#[tauri::command]
pub fn open_game_subfolder(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    folder: String,
) -> Res<()> {
    let sub = gamefiles::safe_name(&folder).map_err(err)?;
    let dir = game_dir(&state, &name)?.join(sub);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(dir.to_string_lossy(), None::<&str>)
        .map_err(|e| e.to_string())
}

// ---------- managed packs and conflicts ----------

/// Mods already in the instance that do the same job as `title` (Sodium vs Embeddium…), to
/// warn before adding it.
#[tauri::command]
pub fn content_known_conflicts(
    state: State<'_, AppState>,
    instance: String,
    title: String,
) -> Res<Vec<String>> {
    let inst = instance::get(&state.dirs, &instance).map_err(err)?;
    Ok(swoop_core::conflicts::known(
        &inst.dir(&state.dirs),
        &swoop_core::content::Target::of(&inst),
        &title,
    ))
}

/// Paths the instance's modpack installed, for "From <pack>" / "Added by you".
#[tauri::command]
pub fn pack_files(state: State<'_, AppState>, instance: String) -> Res<Vec<String>> {
    let inst = instance::get(&state.dirs, &instance).map_err(err)?;
    Ok(swoop_core::mrpack::pack_files(&inst.dir(&state.dirs)))
}

// ---------- offline profiles ----------

#[derive(Default, Serialize, Deserialize)]
struct OfflineProfiles {
    #[serde(default)]
    names: Vec<String>,
}

fn offline_path(dirs: &Dirs) -> PathBuf {
    dirs.root.join("offline-accounts.json")
}

/// Saved offline names (the active one is in the launcher settings).
#[tauri::command]
pub fn offline_profiles(state: State<'_, AppState>) -> Vec<String> {
    let mut p: OfflineProfiles = std::fs::read(offline_path(&state.dirs))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    let active = load_settings(&state.dirs).offline_name;
    if !p.names.contains(&active) {
        p.names.insert(0, active);
    }
    p.names
}

#[tauri::command]
pub fn offline_profiles_set(state: State<'_, AppState>, names: Vec<String>) -> Res<()> {
    let mut clean: Vec<String> = Vec::new();
    for n in names {
        let n = n.trim().to_string();
        if n.is_empty() || n.len() > 16 || !n.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        {
            return Err(format!(
                "\"{n}\": offline names are 1 to 16 letters, numbers or underscores"
            ));
        }
        if !clean.iter().any(|c| c.eq_ignore_ascii_case(&n)) {
            clean.push(n);
        }
    }
    let bytes =
        serde_json::to_vec_pretty(&OfflineProfiles { names: clean }).map_err(|e| e.to_string())?;
    swoop_core::net::write_atomic(&offline_path(&state.dirs), &bytes).map_err(err)
}

// ---------- worlds: rename, import, export ----------

/// Change the name a world shows in game. The game rewrites level.dat while it runs.
#[tauri::command]
pub fn world_rename(
    state: State<'_, AppState>,
    name: String,
    world: String,
    new_name: String,
) -> Res<()> {
    not_running(&state, &name, "renaming a world")?;
    gamefiles::rename_world(&game_dir(&state, &name)?, &world, &new_name).map_err(err)
}

/// Zip a world into Downloads and show it there.
#[tauri::command]
pub async fn world_export(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    world: String,
) -> Res<String> {
    let gd = game_dir(&state, &name)?;
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    let safe = gamefiles::safe_name(&world).map_err(err)?.to_string();
    let out = free_file(&dir, &safe, "zip");
    let path = out.clone();
    tauri::async_runtime::spawn_blocking(move || gamefiles::export_world(&gd, &world, &out))
        .await
        .map_err(|e| e.to_string())?
        .map_err(err)?;
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(path.display().to_string())
}

/// Unpack a world from a .zip on disk (dropped on the window) into the instance.
#[tauri::command]
pub async fn world_import(state: State<'_, AppState>, name: String, path: String) -> Res<String> {
    let gd = game_dir(&state, &name)?;
    tauri::async_runtime::spawn_blocking(move || gamefiles::import_world(&gd, Path::new(&path)))
        .await
        .map_err(|e| e.to_string())?
        .map_err(err)
}

/// The same for a .zip picked with the file picker: the web view has its bytes, sent as
/// the raw request body (a world can be hundreds of megabytes), with the instance and file
/// name in `swoop-instance` and `swoop-file` headers (URI-encoded).
#[tauri::command]
pub async fn world_import_bytes(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Res<String> {
    let header = |key: &str| -> Res<String> {
        let raw = request
            .headers()
            .get(key)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| format!("missing {key}"))?;
        unpercent(raw)
    };
    let (name, file) = (header("swoop-instance")?, header("swoop-file")?);
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the zip's bytes".into());
    };
    let gd = game_dir(&state, &name)?;
    let dir = state
        .dirs
        .root
        .join("cache")
        .join("picked")
        .join(format!("world-{}", swoop_core::profile::now_secs()));
    let stem = Path::new(&file)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.starts_with('.'))
        .unwrap_or("world.zip")
        .to_string();
    let zip = dir.join(stem);
    swoop_core::net::write_atomic(&zip, bytes).map_err(err)?;
    let result = tauri::async_runtime::spawn_blocking(move || gamefiles::import_world(&gd, &zip))
        .await
        .map_err(|e| e.to_string())?
        .map_err(err);
    let _ = std::fs::remove_dir_all(&dir);
    result
}

pub(crate) fn unpercent(s: &str) -> Res<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let hex = s.get(i + 1..i + 3).ok_or("bad header")?;
            out.push(u8::from_str_radix(hex, 16).map_err(|e| e.to_string())?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|e| e.to_string())
}

// ---------- the multiplayer server list (servers.dat) ----------

fn servers_editable(state: &AppState, name: &str) -> Res<PathBuf> {
    // The game writes the list back when its Multiplayer screen changes it.
    not_running(state, name, "changing its server list")?;
    game_dir(state, name)
}

#[tauri::command]
pub fn servers_list(state: State<'_, AppState>, name: String) -> Res<Vec<servers::Server>> {
    servers::list(&game_dir(&state, &name)?).map_err(err)
}

#[tauri::command]
pub fn server_add(
    state: State<'_, AppState>,
    name: String,
    server_name: String,
    address: String,
    accept_textures: Option<bool>,
) -> Res<()> {
    let gd = servers_editable(&state, &name)?;
    servers::add(&gd, &server_name, &address, accept_textures).map_err(err)
}

/// `index` and `address` say which server was edited: the list it was shown in.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn server_edit(
    state: State<'_, AppState>,
    name: String,
    index: usize,
    address: String,
    new_name: String,
    new_address: String,
    accept_textures: Option<bool>,
) -> Res<()> {
    let gd = servers_editable(&state, &name)?;
    servers::edit(
        &gd,
        index,
        &address,
        &new_name,
        &new_address,
        accept_textures,
    )
    .map_err(err)
}

#[tauri::command]
pub fn server_remove(
    state: State<'_, AppState>,
    name: String,
    index: usize,
    address: String,
) -> Res<()> {
    let gd = servers_editable(&state, &name)?;
    servers::remove(&gd, index, &address).map_err(err)
}

#[tauri::command]
pub fn server_move(
    state: State<'_, AppState>,
    name: String,
    index: usize,
    address: String,
    to: usize,
) -> Res<()> {
    let gd = servers_editable(&state, &name)?;
    servers::reorder(&gd, index, &address, to).map_err(err)
}

// ---------- crash reports ----------

/// A crash report (or JVM crash log, or log) with what Swoop makes of it.
#[tauri::command]
pub fn crash_read(
    state: State<'_, AppState>,
    name: String,
    file: String,
) -> Res<gamefiles::CrashReport> {
    gamefiles::read_crash(&game_dir(&state, &name)?, &file).map_err(err)
}

/// Show a log or crash report in the file manager.
#[tauri::command]
pub fn log_reveal(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    file: String,
) -> Res<()> {
    let p = gamefiles::log_path(&game_dir(&state, &name)?, &file).map_err(err)?;
    if !p.is_file() {
        return Err(format!("{file} is gone"));
    }
    app.opener()
        .reveal_item_in_dir(p)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use swoop_core::Loader;

    #[test]
    fn accounts_per_instance() {
        let mut inst = Instance::new("A", "1.8.9", Loader::LegacyFabric);
        let active = Some("Steve".to_string());
        assert_eq!(instance_account(&inst, &active), active);
        assert_eq!(offline_for(&inst), None);
        inst.profile.account = Some("offline:Alt".into());
        assert_eq!(instance_account(&inst, &active), None);
        assert_eq!(offline_for(&inst), Some("Alt"));
        inst.profile.account = Some("Alex".into());
        assert_eq!(instance_account(&inst, &None).as_deref(), Some("Alex"));
    }

    #[test]
    fn commands_need_approval_once_per_change() {
        let root = std::env::temp_dir().join(format!("swoop-approve-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs { root: root.clone() };
        let mut inst = Instance::new("A", "26.4", Loader::Fabric);
        assert!(
            check_commands_approved(&dirs, &inst).is_ok(),
            "nothing to approve"
        );
        inst.profile.launch.pre_launch = Some("echo hi".into());
        let e = check_commands_approved(&dirs, &inst).unwrap_err();
        assert!(e.starts_with("CONFIRM_COMMANDS"));
        let mut a = Approvals::default();
        a.approved.insert("A".into(), fingerprint(&inst));
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(approvals_path(&dirs), serde_json::to_vec(&a).unwrap()).unwrap();
        assert!(check_commands_approved(&dirs, &inst).is_ok());
        inst.profile.launch.pre_launch = Some("rm -rf ~".into());
        assert!(
            check_commands_approved(&dirs, &inst).is_err(),
            "a changed command asks again"
        );
        let _ = std::fs::remove_dir_all(&root);
    }
}
