//! Swoop desktop app: a thin Tauri layer over swoop-core. The UI is web/apps/app; its
//! typed wrappers for these commands and events are in web/apps/app/src/lib/swoop.ts.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod carry;
mod cloud;
mod components;
mod content;
mod cosmetics;
mod create;
mod discord;
mod discover;
mod friends;
mod host;
mod links;
mod logs;
// The menu bar is macOS only; elsewhere it still compiles, unused.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
mod menu;
mod modpacks;
mod power;
mod raw;
mod runtime;
mod skins;
mod swoop_pack;
use swoop_core::trash;
mod updater;

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use swoop_core::instance::{self, Instance};
use swoop_core::{Account, AccountStore, Dirs, Event, LaunchOptions, Net, msa};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::sync::oneshot;

/// Errors cross into JS as plain strings.
pub(crate) type Res<T> = Result<T, String>;

/// On small screens the default (or remembered) size may not fit: keep the window inside
/// 92% of the monitor, centred, never below the minimum size in tauri.conf.json.
fn fit_to_screen(window: &tauri::WebviewWindow) {
    let (Ok(Some(monitor)), Ok(size)) = (window.current_monitor(), window.inner_size()) else {
        return;
    };
    let scale = monitor.scale_factor();
    let area = monitor.work_area().size.to_logical::<f64>(scale);
    let now = size.to_logical::<f64>(scale);
    let w = now.width.min(area.width * 0.92).max(960.0);
    let h = now.height.min(area.height * 0.92).max(640.0);
    if (w - now.width).abs() > 1.0 || (h - now.height).abs() > 1.0 {
        let _ = window.set_size(tauri::LogicalSize::new(w, h));
        let _ = window.center();
    }
}

pub(crate) fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

pub(crate) struct AppState {
    pub(crate) dirs: Dirs,
    pub(crate) net: Net,
    /// Running or installing instances -> stop signal.
    pub(crate) running: Mutex<HashMap<String, Option<oneshot::Sender<()>>>>,
    /// Instances still installing or running their pre-launch command -> cancel signal
    /// (Stop before the game is up).
    pub(crate) cancel_start: Mutex<HashMap<String, oneshot::Sender<()>>>,
    /// Device code waiting to be completed by `msa_finish`.
    pending_login: Mutex<Option<msa::DeviceCode>>,
    /// Discord Rich Presence for running games.
    pub(crate) presence: discord::Presence,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Settings {
    offline_name: String,
    /// Saved Microsoft account to play as; offline when `None`.
    active_account: Option<String>,
    /// Servers joined from Swoop, newest first.
    recent_servers: Vec<String>,
    /// Discord presence is on unless turned off (so a missing key means on).
    discord_off: bool,
    /// Hide the server address from Discord presence.
    discord_hide_server: bool,
    /// Keep the launcher window open while a game runs (by default it closes to free memory).
    keep_launcher_open: bool,
    /// Which update manifest to follow (updater.rs).
    update_channel: updater::Channel,
    /// Settings → Appearance: "system" (empty), "dark" or "light". The page keeps its own copy
    /// to draw without a flash; this one colours the window before the page loads.
    theme: String,
}

impl Settings {
    fn discord_prefs(&self) -> discord::Prefs {
        discord::Prefs {
            enabled: !self.discord_off,
            show_server: !self.discord_hide_server,
        }
    }
}

const RECENT_SERVERS: usize = 8;

fn save_settings(dirs: &Dirs, settings: &Settings) -> Res<()> {
    let bytes = serde_json::to_vec_pretty(settings).map_err(|e| e.to_string())?;
    swoop_core::net::write_atomic(&settings_path(dirs), &bytes).map_err(err)
}

/// Moves `address` to the front of the recent list.
fn remember_server(list: &mut Vec<String>, address: &str) {
    list.retain(|a| !a.eq_ignore_ascii_case(address));
    list.insert(0, address.to_string());
    list.truncate(RECENT_SERVERS);
}

fn settings_path(dirs: &Dirs) -> std::path::PathBuf {
    dirs.root.join("settings.json")
}

fn load_settings(dirs: &Dirs) -> Settings {
    let mut s: Settings = std::fs::read(settings_path(dirs))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    if s.offline_name.trim().is_empty() {
        s.offline_name = "Player".into();
    }
    s
}

// ---------- events ----------

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProgressPayload {
    pub(crate) instance: String,
    pub(crate) stage: Option<String>,
    pub(crate) done: Option<usize>,
    pub(crate) total: Option<usize>,
}

#[derive(Clone, Serialize)]
struct LogPayload {
    instance: String,
    lines: Vec<String>,
}

#[derive(Clone, Serialize)]
struct StatePayload {
    instance: String,
    /// "installing" | "running" | "stopped"
    state: &'static str,
    code: Option<i32>,
    error: Option<String>,
}

pub(crate) fn emit_state(
    app: &AppHandle,
    instance: &str,
    state: &'static str,
    code: Option<i32>,
    error: Option<String>,
) {
    if state == "installing" {
        // A new run: the window clears its console then too.
        runtime::clear_log(app, instance);
    }
    let _ = app.emit(
        "game-state",
        StatePayload {
            instance: instance.into(),
            state,
            code,
            error,
        },
    );
}

// ---------- instances ----------

#[derive(Serialize)]
struct GameVersion {
    id: String,
    /// "release" or "snapshot".
    kind: String,
    /// ISO date it came out.
    released: String,
}

/// Just what the version picker needs from Mojang's manifest.
#[derive(Deserialize)]
struct Manifest {
    versions: Vec<ManifestEntry>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ManifestEntry {
    id: String,
    #[serde(rename = "type")]
    kind: String,
    #[serde(default)]
    release_time: String,
}

#[tauri::command]
async fn game_versions(state: State<'_, AppState>) -> Res<Vec<GameVersion>> {
    let cache = state.dirs.meta().join("version_manifest_v2.json");
    let manifest: Manifest = state
        .net
        .json_cached(swoop_core::version::MANIFEST_URL, &cache, None)
        .await
        .map_err(err)?;
    // Every version Mojang lists, newest first: releases, snapshots, Beta and Alpha. The ones
    // before 1.3.1 have no mod loader and play as vanilla.
    Ok(manifest
        .versions
        .iter()
        .map(|v| GameVersion {
            id: v.id.clone(),
            kind: v.kind.clone(),
            released: v.release_time.get(..10).unwrap_or_default().to_string(),
        })
        .collect())
}

#[tauri::command]
fn list_instances(state: State<'_, AppState>) -> Res<Vec<Instance>> {
    instance::list(&state.dirs).map_err(err)
}

#[tauri::command]
fn update_instance(state: State<'_, AppState>, instance: Instance) -> Res<()> {
    instance::get(&state.dirs, &instance.name).map_err(err)?;
    instance::save(&state.dirs, &instance).map_err(err)
}

#[tauri::command]
fn delete_instance(state: State<'_, AppState>, name: String) -> Res<()> {
    if state.running.lock().unwrap().contains_key(&name)
        || swoop_core::lock::is_running(&state.dirs, &name)
    {
        return Err("stop the game before deleting this instance".into());
    }
    // To the Trash or Recycle Bin, so a mistake can be put back.
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    trash::trash(&inst.dir(&state.dirs))?;
    // Its linked settings and approved commands go with it.
    let _ = swoop_core::profile::forget(&state.dirs, &name);
    Ok(())
}

#[tauri::command]
fn open_instance_folder(app: AppHandle, state: State<'_, AppState>, name: String) -> Res<()> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    let dir = inst.dir(&state.dirs);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(dir.to_string_lossy(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Opens a web page in the browser (Microsoft's sign-in page). HTTPS only.
#[tauri::command]
fn open_url(app: AppHandle, url: String) -> Res<()> {
    if !url.starts_with("https://") {
        return Err("only https links can be opened".into());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

// ---------- playing ----------

#[derive(Serialize)]
struct RunningInfo {
    name: String,
    /// "installing" until the game process is up, then "running".
    state: &'static str,
}

#[tauri::command]
fn running(state: State<'_, AppState>) -> Vec<RunningInfo> {
    let running = state.running.lock().unwrap();
    running
        .iter()
        .map(|(name, stop)| RunningInfo {
            name: name.clone(),
            state: if stop.is_some() {
                "running"
            } else {
                "installing"
            },
        })
        .collect()
}

/// Install (if needed) and start the game. Returns once the game is starting;
/// progress, logs and the exit arrive as events.
#[tauri::command]
async fn play(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    server: Option<String>,
) -> Res<()> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    {
        let mut running = state.running.lock().unwrap();
        if running.contains_key(&name) {
            return Err(format!("{name} is already running"));
        }
        running.insert(name.clone(), None);
    }
    emit_state(&app, &name, "installing", None, None);

    let server = server
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    if let Some(address) = &server {
        let mut settings = load_settings(&state.dirs);
        remember_server(&mut settings.recent_servers, address);
        let _ = save_settings(&state.dirs, &settings);
    }
    let server = server.or_else(|| inst.server.clone());
    let start = start_game(&app, &state, &inst, server.clone(), server, None);
    let result = stoppable(&state, &name, start).await;
    if let Err(e) = &result {
        state.running.lock().unwrap().remove(&name);
        emit_state(&app, &name, "stopped", None, e.clone());
    }
    result.or_else(|e| e.map_or(Ok(()), Err))
}

/// Run an install-and-start that Stop can cancel until the game is up. `Err(None)`: the
/// player stopped it (the install or pre-launch command is dropped and killed).
async fn stoppable(
    state: &AppState,
    name: &str,
    start: impl std::future::Future<Output = Res<()>>,
) -> Result<(), Option<String>> {
    let (tx, rx) = oneshot::channel();
    state
        .cancel_start
        .lock()
        .unwrap()
        .insert(name.to_string(), tx);
    let result = tokio::select! {
        r = start => r.map_err(Some),
        _ = rx => Err(None),
    };
    state.cancel_start.lock().unwrap().remove(name);
    result
}

/// `shown_server` is the address as the player typed it, for Discord presence; `server` is
/// where the game connects.
async fn start_game(
    app: &AppHandle,
    state: &AppState,
    inst: &Instance,
    server: Option<String>,
    shown_server: Option<String>,
    pack: Option<swoop_core::mrpack::Pack>,
) -> Res<()> {
    let name = inst.name.clone();
    // Seen by the CLI too; held until the game exits.
    let run = swoop_core::lock::running(&state.dirs, &name).map_err(err)?;
    let settings = load_settings(&state.dirs);
    // A pack with files the player still has to download wouldn't start.
    if let Some(waiting) = modpacks::waiting_message(&inst.dir(&state.dirs)) {
        return Err(waiting);
    }
    // Commands of the player's own (wrapper, pre-launch, post-exit) run only once approved.
    power::check_commands_approved(&state.dirs, inst)?;
    // The instance's own account wins over the launcher's active one.
    let chosen = power::instance_account(inst, &settings.active_account);
    // Ready to play, or (`Err`) a saved account that still has to sign in.
    let account = match &chosen {
        Some(acc) => Err(acc),
        None => Ok(Account::offline_to_play(
            &state.dirs,
            &swoop_core::hooks::offline_name(
                inst,
                power::offline_for(inst).unwrap_or(settings.offline_name.trim()),
            ),
        )
        .map_err(err)?),
    };

    let reporter: swoop_core::Reporter = {
        let app = app.clone();
        let name = name.clone();
        Arc::new(move |event| {
            let payload = match event {
                Event::Stage(s) => ProgressPayload {
                    instance: name.clone(),
                    stage: Some(s),
                    done: None,
                    total: None,
                },
                Event::Progress { done, total } => ProgressPayload {
                    instance: name.clone(),
                    stage: None,
                    done: Some(done),
                    total: Some(total),
                },
            };
            let _ = app.emit("progress", payload);
        })
    };
    // What a signed-in account wears, from the cosmetics service.
    let sync = chosen
        .as_ref()
        .and_then(|acc| msa::saved_for_preview(&state.dirs, acc).ok())
        .and_then(|a| cosmetics::sync_for_launch(state, &a.uuid));
    // Signing in and installing don't need each other.
    let sign_in = async {
        match account {
            Ok(offline) => Ok(offline),
            Err(saved) => msa::account_to_play(&state.net, &state.dirs, saved).await,
        }
    };
    let install = async {
        // With the instance's own components (Version tab) applied.
        let installed =
            swoop_core::install_instance(&state.net, &state.dirs, inst, &reporter).await?;
        if let Some(pack) = &pack {
            swoop_core::mrpack::install(&state.net, pack, &inst.dir(&state.dirs), &reporter)
                .await?;
        }
        Ok(installed)
    };
    let (account, installed) = tokio::try_join!(sign_in, install).map_err(err)?;
    if inst.loader_version.is_none() && installed.loader_version.is_some() {
        // The loader build it got is saved in the instance now.
        let _ = app.emit("instances-changed", ());
    }
    if chosen.is_some() && !account.is_online() {
        let note = "[Swoop] No internet connection, so this session is offline: singleplayer works, online servers don't.";
        power::log(app, &name, vec![note.into()]);
    }
    cosmetics::wait_for_sync(sync).await;

    // Memory and JVM arguments: the instance's own, or Settings → Defaults.
    let prefs = swoop_core::prefs::Prefs::load(&state.dirs);
    let opts = LaunchOptions {
        game_dir: swoop_core::hooks::game_dir(inst, &state.dirs),
        account,
        memory_mb: swoop_core::profile::memory_mb(inst, &prefs),
        server,
        extra_jvm_args: {
            // Offline: the Wardrobe's selected skin, shown on your own player by the Swoop mod.
            let mut args = swoop_core::profile::jvm_args(inst, &prefs);
            if chosen.is_none() {
                args.extend(swoop_core::skins::offline_jvm_args(&state.dirs));
            }
            args
        },
        swoop: inst.swoop_layer(),
    };
    let cmd = swoop_core::prepare(&state.dirs, &installed, &opts).map_err(err)?;
    // Removed when the game exits, or now if it never starts.
    let natives = swoop_core::launch::NativesGuard::new(&cmd);
    // Per-instance overrides (Instance settings → Advanced): Java, wrapper, env, commands…
    let prep = power::prepare_launch(app, state, inst, &installed, cmd, &reporter).await?;
    let watch = swoop_core::safety::watch(&opts.game_dir);
    // Friends in game (docs/core-social.md): written before the game starts, so the mod finds
    // it at once.
    friends::open_bridge(app, &name, &opts.game_dir, &opts.account.uuid).await;
    let started = swoop_core::profile::now_secs();
    let mut child = tokio::process::Command::new(&prep.program)
        .args(&prep.args)
        .envs(prep.env.iter().map(|(k, v)| (k, v)))
        .current_dir(&prep.cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| format!("couldn't start {}: {e}", prep.program.display()))?;

    for stream in [
        child
            .stdout
            .take()
            .map(|s| Box::new(s) as Box<dyn tokio::io::AsyncRead + Send + Unpin>),
        child
            .stderr
            .take()
            .map(|s| Box::new(s) as Box<dyn tokio::io::AsyncRead + Send + Unpin>),
    ]
    .into_iter()
    .flatten()
    {
        let app = app.clone();
        let name = name.clone();
        tauri::async_runtime::spawn(async move {
            let mut parser = logs::LogParser::default();
            let mut lines = BufReader::new(stream).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let out = parser.feed(&line);
                // The server it joins, for every version, without mod code.
                for l in &out {
                    match swoop_core::bridge::server_in_log(l) {
                        Some(swoop_core::bridge::LogServer::Joined(s)) => {
                            friends::server_changed(&app, &name, Some(s));
                        }
                        Some(swoop_core::bridge::LogServer::Left) => {
                            friends::server_changed(&app, &name, None);
                        }
                        None => {}
                    }
                }
                if !out.is_empty() {
                    runtime::record_log(&app, &name, &out);
                    let _ = app.emit(
                        "game-log",
                        LogPayload {
                            instance: name.clone(),
                            lines: out,
                        },
                    );
                }
            }
        });
    }

    let (stop_tx, stop_rx) = oneshot::channel();
    state
        .running
        .lock()
        .unwrap()
        .insert(name.clone(), Some(stop_tx));
    emit_state(app, &name, "running", None, None);
    friends::game_started(
        app,
        &name,
        &inst.game_version,
        &inst.loader,
        shown_server.clone(),
    );
    state
        .presence
        .game_started(&name, &inst.game_version, shown_server);
    runtime::game_started(app, inst);

    let app = app.clone();
    // Stops a game that hangs before its first frame (no graphics backend, a stalled start).
    let startup = swoop_core::startup::watch(
        opts.game_dir.clone(),
        swoop_core::prefs::Prefs::load(&state.dirs).startup_limits(),
    );
    tauri::async_runtime::spawn(async move {
        let (_natives, _run) = (natives, run);
        let mut hung: Option<String> = None;
        let (status, stopped_by_player) = tokio::select! {
            status = child.wait() => (status.ok(), false),
            _ = stop_rx => {
                let _ = child.kill().await;
                (child.wait().await.ok(), true)
            }
            why = startup => {
                let _ = child.kill().await;
                hung = Some(why);
                (child.wait().await.ok(), false)
            }
        };
        let state = app.state::<AppState>();
        state.running.lock().unwrap().remove(&name);
        state.presence.game_stopped(&name);
        friends::game_stopped(&app, &name);
        power::game_finished(&app, &state.dirs, &name, started, &prep).await;
        emit_state(&app, &name, "stopped", status.and_then(|s| s.code()), None);
        carry::after_game(&state.dirs, &name);
        runtime::game_exited(
            &app,
            &name,
            &watch,
            status.and_then(|s| s.code()),
            stopped_by_player,
            hung,
        );
    });
    Ok(())
}

#[tauri::command]
fn stop(state: State<'_, AppState>, name: String) -> Res<()> {
    let mut running = state.running.lock().unwrap();
    match running.get_mut(&name) {
        Some(tx) => {
            if let Some(tx) = tx.take() {
                let _ = tx.send(());
            } else if let Some(cancel) = state.cancel_start.lock().unwrap().remove(&name) {
                // Still installing: stop the install (or the pre-launch command).
                let _ = cancel.send(());
            }
            Ok(())
        }
        None => Err(format!("{name} isn't running")),
    }
}

// ---------- servers ----------

#[derive(Serialize)]
struct ServerStatus {
    address: String,
    online: i64,
    max: i64,
    latency_ms: u64,
    version: String,
    motd: String,
    /// The server runs the Swoop Beacon (it advertises its client setup).
    swoop: bool,
}

#[tauri::command]
async fn ping_server(address: String) -> Res<ServerStatus> {
    let status = swoop_core::ping::ping(address.trim()).await.map_err(err)?;
    Ok(ServerStatus {
        address,
        online: status.players_online,
        max: status.players_max,
        latency_ms: status.latency_ms,
        version: status.version_name,
        motd: status.motd,
        swoop: status.swoop.is_some(),
    })
}

/// Join a server the player has confirmed (after `plan_join` showed what it installs):
/// make or update its instance, install its pack, and launch straight into it.
#[tauri::command]
async fn join_server(
    app: AppHandle,
    state: State<'_, AppState>,
    address: String,
    pack: Option<String>,
    confirmed_pack: Option<String>,
) -> Res<String> {
    let address = address.trim().to_string();
    let plan = swoop_core::join::plan_with(&state.net, &state.dirs, &address, pack.as_deref())
        .await
        .map_err(err)?;
    // The server is asked again here; it must not slip in a pack (code) the player didn't
    // see. Same pack as confirmed, or one this instance already has, is fine.
    if let Some(p) = &plan.pack {
        let installed = instance::get(&state.dirs, &plan.instance)
            .is_ok_and(|i| swoop_core::mrpack::is_installed(p, &i.dir(&state.dirs)));
        if !pack_confirmed(&p.sha1, confirmed_pack.as_deref(), installed) {
            return Err(
                "The server's pack changed since you checked it. Check it again before joining."
                    .into(),
            );
        }
    }
    // Claimed before anything is written: a running game's instance isn't changed under it.
    let name = plan.instance.clone();
    {
        let mut running = state.running.lock().unwrap();
        if running.contains_key(&name) {
            return Err(format!("{name} is already running"));
        }
        running.insert(name.clone(), None);
    }
    let release = |e: String| {
        state.running.lock().unwrap().remove(&name);
        e
    };
    // Only an instance made by joining this server is reused (`plan_with` picked a free name
    // otherwise); the player's own instances are never changed.
    let mut inst = match instance::get(&state.dirs, &name) {
        Ok(i) if swoop_core::join::made_by_join(&i, &address) => i,
        Ok(_) => {
            return Err(release(format!(
                "{name} is an instance of your own now, so Swoop won't change it. Check the server again."
            )));
        }
        Err(_) => {
            let mut i = swoop_core::join::new_instance(&plan);
            i.features = vec!["essentials".into()];
            instance::create(&state.dirs, &i).map_err(|e| release(err(e)))?;
            i
        }
    };
    // The server may have changed version since the last join.
    if inst.game_version != plan.game || inst.loader() != plan.loader {
        inst.loader_version = None;
    }
    inst.source = Some(swoop_core::join::SOURCE.into());
    inst.game_version = plan.game.clone();
    inst.loader = instance::loader_slug(plan.loader).into();
    inst.server = Some(address.clone());
    inst.pack = plan
        .pack
        .as_ref()
        .map(|p| format!("{} {}", p.name, p.version_id));
    instance::save(&state.dirs, &inst).map_err(|e| release(err(e)))?;

    let mut settings = load_settings(&state.dirs);
    remember_server(&mut settings.recent_servers, &address);
    let _ = save_settings(&state.dirs, &settings);

    emit_state(&app, &name, "installing", None, None);
    let target = format!("{}:{}", plan.status.host, plan.status.port);
    let start = start_game(
        &app,
        &state,
        &inst,
        Some(target),
        Some(address.clone()),
        plan.pack,
    );
    if let Err(e) = stoppable(&state, &name, start).await {
        state.running.lock().unwrap().remove(&name);
        emit_state(&app, &name, "stopped", None, e.clone());
        if let Some(e) = e {
            return Err(e);
        }
    }
    Ok(name)
}

/// Whether a server's pack may be installed: it's the one the player confirmed, or the
/// instance already has it.
fn pack_confirmed(sha1: &str, confirmed: Option<&str>, installed: bool) -> bool {
    installed || confirmed == Some(sha1)
}

#[tauri::command]
fn recent_servers(state: State<'_, AppState>) -> Vec<String> {
    load_settings(&state.dirs).recent_servers
}

#[tauri::command]
fn forget_server(state: State<'_, AppState>, address: String) -> Res<()> {
    let mut settings = load_settings(&state.dirs);
    settings
        .recent_servers
        .retain(|a| !a.eq_ignore_ascii_case(&address));
    save_settings(&state.dirs, &settings)
}

// ---------- Discord ----------

#[derive(Serialize)]
struct DiscordView {
    /// Show what you're playing on your Discord profile.
    presence: bool,
    /// Include the server address.
    show_server: bool,
    /// This build has a Discord application ID (presence can work at all).
    available: bool,
}

#[tauri::command]
fn discord_settings(state: State<'_, AppState>) -> DiscordView {
    let prefs = load_settings(&state.dirs).discord_prefs();
    DiscordView {
        presence: prefs.enabled,
        show_server: prefs.show_server,
        available: state.presence.available(),
    }
}

#[tauri::command]
fn set_discord_settings(state: State<'_, AppState>, presence: bool, show_server: bool) -> Res<()> {
    let mut settings = load_settings(&state.dirs);
    settings.discord_off = !presence;
    settings.discord_hide_server = !show_server;
    save_settings(&state.dirs, &settings)?;
    state.presence.set_prefs(settings.discord_prefs());
    Ok(())
}

// ---------- accounts ----------

#[derive(Serialize)]
struct AccountsView {
    offline_name: String,
    active_account: Option<String>,
    accounts: Vec<AccountInfo>,
    can_play_offline: bool,
}

#[derive(Serialize)]
struct AccountInfo {
    name: String,
    uuid: String,
}

#[tauri::command]
fn accounts(state: State<'_, AppState>) -> Res<AccountsView> {
    let settings = load_settings(&state.dirs);
    let store = AccountStore::load(&state.dirs).map_err(err)?;
    Ok(AccountsView {
        offline_name: settings.offline_name,
        active_account: settings.active_account,
        accounts: store
            .accounts
            .iter()
            .map(|a| AccountInfo {
                name: a.name.clone(),
                uuid: a.uuid.clone(),
            })
            .collect(),
        can_play_offline: swoop_core::auth::can_play_offline(&state.dirs).map_err(err)?,
    })
}

/// Choose who to play as: a saved Microsoft account, or offline with `offline_name`.
#[tauri::command]
fn set_player(
    state: State<'_, AppState>,
    offline_name: String,
    active_account: Option<String>,
) -> Res<()> {
    let name = offline_name.trim();
    if name.is_empty()
        || name.len() > 16
        || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    {
        return Err("offline names are 1 to 16 letters, numbers or underscores".into());
    }
    let mut settings = load_settings(&state.dirs);
    settings.offline_name = name.into();
    settings.active_account = active_account;
    save_settings(&state.dirs, &settings)
}

#[derive(Serialize)]
struct DeviceCodeView {
    user_code: String,
    verification_uri: String,
}

#[tauri::command]
async fn msa_start(state: State<'_, AppState>) -> Res<DeviceCodeView> {
    let code = msa::start_device_code(&state.net).await.map_err(err)?;
    let view = DeviceCodeView {
        user_code: code.user_code.clone(),
        verification_uri: code.verification_uri.clone(),
    };
    *state.pending_login.lock().unwrap() = Some(code);
    Ok(view)
}

/// Waits for the browser sign-in started by `msa_start`, then saves the account.
#[tauri::command]
async fn msa_finish(state: State<'_, AppState>) -> Res<AccountInfo> {
    let code = state
        .pending_login
        .lock()
        .unwrap()
        .take()
        .ok_or("no sign-in in progress")?;
    let login = msa::finish_device_code(&state.net, &code)
        .await
        .map_err(err)?;
    msa::save_login(&state.dirs, &login).map_err(err)?;
    let mut settings = load_settings(&state.dirs);
    settings.active_account = Some(login.account.name.clone());
    let _ = save_settings(&state.dirs, &settings);
    Ok(AccountInfo {
        name: login.account.name,
        uuid: login.account.uuid,
    })
}

#[tauri::command]
fn remove_account(state: State<'_, AppState>, name: String) -> Res<()> {
    AccountStore::update(&state.dirs, |store| store.remove(&name)).map_err(err)?;
    let mut settings = load_settings(&state.dirs);
    if settings
        .active_account
        .as_deref()
        .is_some_and(|a| a.eq_ignore_ascii_case(&name))
    {
        settings.active_account = None;
        let _ = save_settings(&state.dirs, &settings);
    }
    Ok(())
}

/// Debug builds only: a line from an `SWOOP_DEV_EVAL` script, printed to stderr as
/// `SWOOP-DEV <line>`, so an end-to-end check can read what the window saw.
#[cfg(debug_assertions)]
#[tauri::command]
fn dev_report(line: String) {
    eprintln!("SWOOP-DEV {line}");
}

fn main() {
    let dirs = Dirs::from_env().expect("no data directory");
    // Natives left by launches that never cleaned up (a crash, a closed launcher).
    swoop_core::launch::clean_stale_natives(&dirs);
    // The player's proxy and download limit (Settings → Advanced); a bad proxy falls back
    // to a direct connection rather than leaving Swoop unable to start.
    let net = Net::with_prefs(&swoop_core::prefs::Prefs::load(&dirs))
        .or_else(|_| Net::new())
        .expect("HTTP client");
    let presence = discord::Presence::new(load_settings(&dirs).discord_prefs());
    let builder = tauri::Builder::default();
    // First, so a second launch (Windows and Linux open swoop:// links that way) hands its
    // link to this one and quits. macOS sends links to the running app itself.
    #[cfg(any(windows, target_os = "linux"))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
        runtime::show_launcher(app);
    }));
    // The macOS menu bar (menu.rs); Windows and Linux draw their own title bar instead.
    #[cfg(target_os = "macos")]
    let builder = builder
        .menu(menu::build)
        .on_menu_event(|app, event| menu::on_event(app, &event));
    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Size, position and maximised state carry over between launches.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .build(),
        )
        .manage(host::Host::default())
        .manage(runtime::Runtime::default())
        .manage(updater::Updater::default())
        .manage(links::PendingLink::default())
        .manage(friends::Friends::default())
        .manage(AppState {
            dirs,
            net,
            running: Mutex::new(HashMap::new()),
            cancel_start: Mutex::new(HashMap::new()),
            pending_login: Mutex::new(None),
            presence,
        })
        .setup(|app| {
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                // Linux and Windows dev builds register swoop:// at runtime; bundles do it
                // at install.
                #[cfg(all(debug_assertions, any(target_os = "linux", windows)))]
                let _ = app.deep_link().register_all();
                let handle = app.handle().clone();
                let root = handle.state::<AppState>().dirs.root.clone();
                if let Ok(Some(urls)) = app.deep_link().get_current() {
                    for url in urls {
                        links::deliver(
                            &handle,
                            &handle.state::<links::PendingLink>(),
                            &root,
                            url.as_str(),
                        );
                    }
                }
                app.deep_link().on_open_url(move |event| {
                    for url in event.urls() {
                        links::deliver(
                            &handle,
                            &handle.state::<links::PendingLink>(),
                            &root,
                            url.as_str(),
                        );
                    }
                });
            }
            if let Some(window) = app.get_webview_window("main") {
                fit_to_screen(&window);
            }
            // macOS keeps its window buttons over the app's own title bar (titleBarStyle
            // Overlay); elsewhere the app draws its own, so the system frame goes.
            #[cfg(not(target_os = "macos"))]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_decorations(false);
            }
            // Debug builds only: SWOOP_DEV_BACKGROUND=1 keeps a test run out of the way of
            // whoever is using the computer: clicks pass through it, it never takes focus
            // and has no Dock icon. (Behind other windows WebKit stops drawing it.)
            #[cfg(debug_assertions)]
            if std::env::var_os("SWOOP_DEV_BACKGROUND").is_some() {
                #[cfg(target_os = "macos")]
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                if let Some(window) = app.get_webview_window("main") {
                    runtime::dev_background(&window);
                }
            }
            // The player's theme (Settings → Appearance) for the window itself, so it opens
            // in the right colours before the page draws.
            runtime::apply_theme(app.handle());
            #[cfg(target_os = "macos")]
            menu::dock::install(app.handle());
            updater::start(app.handle());
            Ok(())
        })
        // Debug builds only, for screenshots and end-to-end checks: SWOOP_DEV_ROUTE opens a
        // screen at startup ("/#/instances/new?step=version", or "/?fake#/" for the browser
        // fake), then SWOOP_DEV_EVAL runs once on it.
        .on_page_load(|webview, payload| {
            #[cfg(debug_assertions)]
            if payload.event() == tauri::webview::PageLoadEvent::Finished {
                use std::sync::atomic::{AtomicBool, Ordering};
                static EVALED: AtomicBool = AtomicBool::new(false);
                let routed = webview.url().is_ok_and(|u| {
                    u.query().is_some() || u.fragment().is_some_and(|f| f.len() > 1)
                });
                if let Ok(route) = std::env::var("SWOOP_DEV_ROUTE")
                    && !routed
                {
                    // A hash-only change doesn't load the page again, so EVAL is queued here.
                    let _ = webview.eval(format!(
                        "location.replace({:?})",
                        format!("http://localhost:5173{route}")
                    ));
                }
                if let Ok(js) = std::env::var("SWOOP_DEV_EVAL")
                    && !EVALED.swap(true, Ordering::SeqCst)
                {
                    let _ = webview.eval(format!("setTimeout(() => {{ {js} }}, 2500)"));
                }
            }
            #[cfg(not(debug_assertions))]
            let _ = (webview, payload);
        })
        .invoke_handler(tauri::generate_handler![
            #[cfg(debug_assertions)]
            dev_report,
            swoop_pack::swoop_pack_plan,
            swoop_pack::swoop_availability,
            swoop_pack::swoop_pack_install,
            swoop_pack::swoop_pack_status,
            swoop_pack::swoop_pack_update,
            swoop_pack::swoop_core_set,
            swoop_pack::swoop_core_default,
            swoop_pack::set_swoop_core_default,
            swoop_pack::performance_mods_add,
            carry::carry_plan,
            carry::carry_apply,
            carry::carry_link_info,
            carry::carry_link,
            carry::carry_unlink,
            carry::essentials_summary,
            carry::essentials_status,
            carry::essentials_update,
            updater::app_update_status,
            updater::app_update_check,
            updater::app_update_restart,
            updater::set_update_channel,
            runtime::launcher_settings,
            runtime::set_launcher_settings,
            runtime::set_theme,
            runtime::take_crash_notices,
            runtime::crash_disabled_modules,
            runtime::reenable_module,
            runtime::memory_advice,
            runtime::game_log_backlogs,
            runtime::reveal_crash_report,
            skins::skins_list,
            skins::skins_image,
            skins::skins_add_bytes,
            skins::skins_add_path,
            skins::skins_add_username,
            skins::skins_lookup,
            skins::skins_template,
            skins::skins_update,
            skins::skins_delete,
            skins::skins_select,
            skins::skins_account,
            skins::skins_apply,
            skins::skins_reset,
            skins::skins_set_cape,
            skins::skins_save_picture,
            cosmetics::cosmetics_catalog,
            cosmetics::cosmetics_locker,
            cosmetics::cosmetics_equip,
            cosmetics::cosmetics_unequip,
            cosmetics::cosmetics_texture,
            cosmetics::cosmetics_checkout,
            cosmetics::swoop_badge,
            cosmetics::set_swoop_badge,
            cloud::cloud_sign_in,
            cloud::cloud_sessions,
            cloud::cloud_sign_out,
            cloud::cloud_skins,
            cloud::cloud_skin,
            cloud::cloud_my_skins,
            cloud::cloud_upload_skin,
            cloud::cloud_like_skin,
            cloud::cloud_report_skin,
            cloud::cloud_delete_skin,
            cloud::cloud_download_skin,
            friends::friends_me,
            friends::friends_list,
            friends::friends_add,
            friends::friends_act,
            friends::friends_settings,
            friends::friends_set_settings,
            friends::friends_messages,
            friends::friends_send,
            friends::friends_invite,
            friends::presence_state,
            friends::presence_connect,
            friends::presence_disconnect,
            content::content_search,
            content::content_project,
            content::content_versions,
            content::content_fit,
            content::content_plan,
            content::content_install,
            content::content_list,
            content::content_identify,
            content::content_updates,
            content::content_update,
            content::content_set_enabled,
            content::content_remove,
            content::content_add_file,
            content::content_add_paths,
            host::raptr_connect,
            host::raptr_send,
            host::open_raptr_app,
            host::beacon_plugin,
            host::beacon_fabric_supported,
            host::beacon_fabric_mod,
            links::take_join_link,
            links::take_launch_link,
            power::approve_commands,
            power::instance_duplicate,
            power::instance_rename,
            power::instance_shortcut,
            power::import_sources,
            power::import_found,
            power::import_path,
            power::export_items,
            power::export_instance,
            components::components_view,
            components::components_add_maven,
            components::components_add_file,
            components::components_put_patch,
            components::components_remove,
            components::components_move,
            components::components_set_enabled,
            components::components_revert,
            components::components_set_loader,
            components::export_curseforge,
            components::content_reveal,
            power::java_list,
            power::java_install,
            power::java_remove,
            power::java_check,
            power::java_set_default,
            power::prefs_get,
            power::prefs_set,
            power::data_folder,
            power::data_folder_move,
            power::worlds_list,
            power::world_backup,
            power::world_copy,
            power::world_delete,
            power::datapacks_list,
            power::datapack_add,
            power::datapack_remove,
            power::screenshots_list,
            power::screenshot_data,
            power::screenshot_reveal,
            power::screenshot_delete,
            power::logs_list,
            power::log_read,
            power::log_upload,
            power::open_game_subfolder,
            power::offline_profiles,
            power::offline_profiles_set,
            power::content_known_conflicts,
            power::pack_files,
            power::world_rename,
            power::world_export,
            power::world_import,
            power::world_import_bytes,
            power::servers_list,
            power::server_add,
            power::server_edit,
            power::server_remove,
            power::server_move,
            power::crash_read,
            power::log_reveal,
            game_versions,
            list_instances,
            create::create_instance,
            create::modrinth_search,
            create::loader_choices,
            create::loader_games,
            create::modrinth_pack_versions,
            create::read_mrpack,
            create::stage_mrpack,
            create::read_curseforge_zip,
            create::stage_curseforge_zip,
            modpacks::modpack_search,
            modpacks::modpack_versions,
            modpacks::modpack_status,
            modpacks::modpack_update,
            modpacks::modpack_manual_add,
            modpacks::modpack_manual_file,
            modpacks::curseforge_key_status,
            modpacks::set_curseforge_key,
            discover::discover_search,
            discover::discover_project,
            discover::discover_versions,
            discover::discover_changelog,
            discover::discover_categories,
            discover::discover_fit,
            discover::discover_plan,
            discover::discover_install,
            create::plan_join,
            join_server,
            update_instance,
            delete_instance,
            open_instance_folder,
            open_url,
            menu::menu_pending,
            menu::diagnostics,
            menu::show_logs_folder,
            menu::about,
            running,
            play,
            stop,
            ping_server,
            recent_servers,
            forget_server,
            accounts,
            set_player,
            msa_start,
            msa_finish,
            remove_account,
            discord_settings,
            set_discord_settings,
        ])
        .build(tauri::generate_context!())
        .expect("error while starting Swoop")
        .run(|app, event| {
            updater::on_run_event(app, &event);
            runtime::on_run_event(app, event);
        });
}

#[cfg(test)]
mod tests {
    use super::{pack_confirmed, remember_server};

    #[test]
    fn joins_install_only_the_confirmed_pack() {
        assert!(pack_confirmed("aa", Some("aa"), false));
        assert!(!pack_confirmed("aa", None, false), "no pack was shown");
        assert!(
            !pack_confirmed("bb", Some("aa"), false),
            "the server swapped it"
        );
        assert!(pack_confirmed("bb", None, true), "already installed here");
    }

    #[test]
    fn recent_servers_dedupe_and_cap() {
        let mut list = vec!["a.net".to_string(), "b.net".to_string()];
        remember_server(&mut list, "B.net");
        assert_eq!(list, ["B.net", "a.net"]);
        for i in 0..20 {
            remember_server(&mut list, &format!("s{i}.net"));
        }
        assert_eq!(list.len(), super::RECENT_SERVERS);
        assert_eq!(list[0], "s19.net");
    }
}
