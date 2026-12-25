//! What happens around a running game: the launcher window stays on the game's page, or gets out
//! of the way while you play (its web view is destroyed, which gives its memory back), comes back when the game exits or
//! the Dock icon is clicked, and the crash safety net reports what it found.

use crate::{AppState, Res, err, load_settings};
use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use swoop_core::instance::{self, Instance};
use swoop_core::profile::LaunchOverrides;
use swoop_core::safety::{CrashInfo, Watch};
use swoop_core::settings;
use tauri::{AppHandle, Emitter, Manager, RunEvent};

const WINDOW: &str = "main";

/// Lines of game output kept per instance, the same as the console shows.
const LOG_BACKLOG: usize = 2000;

#[derive(Default)]
pub(crate) struct Runtime {
    /// Crashes the app hasn't shown yet (the window may not exist when they happen).
    notices: Mutex<Vec<CrashNotice>>,
    /// Each instance's latest output, so a window opened (or reopened after play) shows what
    /// the game printed while it was closed. Cleared when the instance starts again.
    logs: Mutex<HashMap<String, VecDeque<String>>>,
    /// The player quit Swoop while playing: it quits once the last game closes.
    quitting: AtomicBool,
}

/// Keep game output for the console. Called before the lines are sent to the window, so a
/// window that reads the backlog never misses a line.
pub(crate) fn record_log(app: &AppHandle, instance: &str, lines: &[String]) {
    let runtime = app.state::<Runtime>();
    let mut logs = runtime.logs.lock().unwrap();
    push_bounded(
        logs.entry(instance.to_string()).or_default(),
        lines,
        LOG_BACKLOG,
    );
}

/// A new run of the instance: its old output goes.
pub(crate) fn clear_log(app: &AppHandle, instance: &str) {
    app.state::<Runtime>().logs.lock().unwrap().remove(instance);
}

fn push_bounded(buf: &mut VecDeque<String>, lines: &[String], limit: usize) {
    buf.extend(lines.iter().cloned());
    while buf.len() > limit {
        buf.pop_front();
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CrashNotice {
    instance: String,
    #[serde(flatten)]
    info: CrashInfo,
}

/// The game is running: close the window if the player chose that (it frees memory). The
/// instance can say otherwise; showing its console on launch keeps the launcher open too.
pub(crate) fn game_started(app: &AppHandle, inst: &Instance) {
    let state = app.state::<AppState>();
    if keeps_launcher_open(
        &inst.profile.launch,
        !load_settings(&state.dirs).close_launcher,
    ) {
        return;
    }
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.destroy();
    }
}

/// The instance's own choice, else "show console on launch" (which needs the window), else the
/// launcher-wide setting.
fn keeps_launcher_open(o: &LaunchOverrides, global: bool) -> bool {
    o.keep_launcher_open.unwrap_or(o.show_console || global)
}

/// The usable size of the main screen in the units the game's window uses (points on macOS,
/// pixels elsewhere), less a title bar, for "Start maximised". `None` when it can't be told.
pub(crate) fn screen_size(app: &AppHandle) -> Option<(u32, u32)> {
    let monitor = app.primary_monitor().ok().flatten()?;
    let area = monitor.work_area().size;
    let (w, h) = if cfg!(target_os = "macos") {
        let l = area.to_logical::<f64>(monitor.scale_factor());
        (l.width as u32, l.height as u32)
    } else {
        (area.width, area.height)
    };
    let title_bar = if cfg!(target_os = "macos") { 28 } else { 32 };
    Some((w, h.saturating_sub(title_bar))).filter(|(w, h)| *w > 0 && *h > 0)
}

/// The game is gone: check for a crash, then bring the launcher back once nothing runs.
pub(crate) fn game_exited(
    app: &AppHandle,
    instance: &str,
    watch: &Watch,
    code: Option<i32>,
    stopped_by_player: bool,
    hung: Option<String>,
) {
    // Stopped by the startup watchdog: that's the crash, whatever the exit code says.
    let finished = match hung {
        Some(why) => Ok(Some(watch.startup_failure(&why, code))),
        None => watch.finish(code, stopped_by_player),
    };
    match finished {
        Ok(Some(info)) => {
            let notice = CrashNotice {
                instance: instance.to_string(),
                info,
            };
            app.state::<Runtime>()
                .notices
                .lock()
                .unwrap()
                .push(notice.clone());
            let _ = app.emit("game-crash", notice);
        }
        Ok(None) => {}
        Err(e) => eprintln!("crash check for {instance} failed: {e:#}"),
    }
    // Play Recent now leads with this instance.
    crate::menu::refresh(app);
    if app.state::<AppState>().runs.any_playing() {
        return;
    }
    if app.state::<Runtime>().quitting.load(Ordering::SeqCst) {
        app.exit(0);
        return;
    }
    show_launcher(app);
    crate::updater::games_finished(app);
}

/// An install ended, or a start that never got to a game. With the window closed and nothing
/// else going on there's no reason to stay: Swoop quits, or shows itself if this failed.
pub(crate) fn work_finished(app: &AppHandle, failed: bool) {
    if !app.state::<AppState>().runs.is_empty() {
        return;
    }
    if app.get_webview_window(WINDOW).is_some() {
        crate::updater::games_finished(app);
    } else if failed {
        show_launcher_soon(app);
    } else {
        app.exit(0);
    }
}

/// [`show_launcher`] from an event handler: making a window from one can lock up Windows.
pub(crate) fn show_launcher_soon(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move { show_launcher(&app) });
}

/// Show the launcher window, making it again if it was closed.
pub(crate) fn show_launcher(app: &AppHandle) {
    // Asked for again, so a quit that was waiting for the game is off.
    app.state::<Runtime>()
        .quitting
        .store(false, Ordering::SeqCst);
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.unminimize();
        let _ = window.show();
        if !dev_background(&window) {
            let _ = window.set_focus();
        }
        return;
    }
    let Some(config) = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == WINDOW)
        .cloned()
    else {
        return;
    };
    match tauri::WebviewWindowBuilder::from_config(app, &config).and_then(|b| b.build()) {
        Ok(window) => {
            theme_window(&window, &load_settings(&app.state::<AppState>().dirs).theme);
            // Same as at startup: macOS keeps its own window buttons; elsewhere the app draws them.
            #[cfg(not(target_os = "macos"))]
            let _ = window.set_decorations(false);
            // Made hidden (tauri.conf.json), so it shows only once it's in the right colours.
            let _ = window.show();
            if !dev_background(&window) {
                let _ = window.set_focus();
            }
        }
        Err(e) => eprintln!("couldn't reopen the launcher window: {e}"),
    }
}

/// Debug builds only: with `SWOOP_DEV_BACKGROUND` (a test run), the window never takes
/// focus and clicks pass through it, including when it comes back after a game. True then.
pub(crate) fn dev_background(window: &tauri::WebviewWindow) -> bool {
    #[cfg(debug_assertions)]
    if std::env::var_os("SWOOP_DEV_BACKGROUND").is_some() {
        let _ = window.set_focusable(false);
        let _ = window.set_ignore_cursor_events(true);
        return true;
    }
    let _ = window;
    false
}

/// Whether Swoop stays when it's asked to go. The window closing (`quit: false`) never ends
/// anything that's still going on. Quitting drops installs, but waits for a game: Swoop
/// goes out of sight and quits when the game closes, so play time, crash reports and the
/// post-exit command aren't lost, and the game is never closed under the player.
fn stays(quit: bool, busy: bool, playing: bool) -> bool {
    if quit { playing } else { busy }
}

/// Keeps Swoop running (and the game with it) while there's something to look after.
pub(crate) fn on_run_event(app: &AppHandle, event: RunEvent) {
    match event {
        // `code: None` is "the last window closed"; an explicit quit has a code.
        RunEvent::ExitRequested { api, code, .. } => {
            let quit = code.is_some();
            let runs = &app.state::<AppState>().runs;
            if !stays(quit, !runs.is_empty(), runs.any_playing()) {
                return;
            }
            api.prevent_exit();
            if quit {
                app.state::<Runtime>()
                    .quitting
                    .store(true, Ordering::SeqCst);
                let app = app.clone();
                // Not from inside the event loop's own callback.
                tauri::async_runtime::spawn(async move {
                    if let Some(window) = app.get_webview_window(WINDOW) {
                        let _ = window.destroy();
                    }
                });
            }
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } => show_launcher(app),
        _ => {}
    }
}

// ---------- commands ----------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LauncherSettings {
    /// The launcher stays open while a game runs (else it closes to free memory).
    keep_open: bool,
    /// "system", "dark" or "light".
    theme: &'static str,
}

#[tauri::command(async)]
pub(crate) fn launcher_settings(state: tauri::State<'_, AppState>) -> LauncherSettings {
    let settings = load_settings(&state.dirs);
    LauncherSettings {
        keep_open: !settings.close_launcher,
        theme: theme_name(&settings.theme),
    }
}

/// The saved theme, as one of the three names (anything else is "system").
fn theme_name(saved: &str) -> &'static str {
    match saved {
        "dark" => "dark",
        "light" => "light",
        _ => "system",
    }
}

/// Window background behind the page for each theme: the tokens' `--swoop-bg`.
const DARK_BG: tauri::window::Color = tauri::window::Color(0x0d, 0x0c, 0x0b, 0xff);
const LIGHT_BG: tauri::window::Color = tauri::window::Color(0xf3, 0xef, 0xe7, 0xff);

/// Colour the native window for a theme: its title bar and the background shown before the
/// page draws.
fn theme_window(window: &tauri::WebviewWindow, saved: &str) {
    let theme = match theme_name(saved) {
        "dark" => Some(tauri::Theme::Dark),
        "light" => Some(tauri::Theme::Light),
        _ => None,
    };
    let _ = window.set_theme(theme);
    let resolved = theme.or_else(|| window.theme().ok());
    let bg = if resolved == Some(tauri::Theme::Light) {
        LIGHT_BG
    } else {
        DARK_BG
    };
    let _ = window.set_background_color(Some(bg));
}

/// At startup: the saved theme for the window, then the window itself. It's made hidden
/// (tauri.conf.json `visible: false`) so its first frame is already in the right colours,
/// never the config's dark background under a light page.
pub(crate) fn apply_theme(app: &AppHandle) {
    let saved = load_settings(&app.state::<AppState>().dirs).theme;
    if let Some(window) = app.get_webview_window(WINDOW) {
        theme_window(&window, &saved);
        let _ = window.show();
    }
}

/// Settings → Appearance: "system", "dark" or "light".
#[tauri::command(async)]
pub(crate) fn set_theme(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    theme: String,
) -> Res<()> {
    let name = theme_name(&theme);
    settings::update(&state.dirs, |s| {
        s.theme = if name == "system" {
            String::new()
        } else {
            name.into()
        };
    })
    .map_err(err)?;
    if let Some(window) = app.get_webview_window(WINDOW) {
        theme_window(&window, name);
    }
    Ok(())
}

#[tauri::command(async)]
pub(crate) fn set_launcher_settings(state: tauri::State<'_, AppState>, keep_open: bool) -> Res<()> {
    settings::update(&state.dirs, |s| s.close_launcher = !keep_open).map_err(err)?;
    Ok(())
}

/// Crashes since the app last asked, oldest first. The window calls this when it loads, since
/// it may have been closed when the game crashed.
#[tauri::command]
pub(crate) fn take_crash_notices(runtime: tauri::State<'_, Runtime>) -> Vec<CrashNotice> {
    std::mem::take(&mut *runtime.notices.lock().unwrap())
}

/// Turn a module Swoop turned off after a crash back on.
#[tauri::command(async)]
pub(crate) fn reenable_module(
    state: tauri::State<'_, AppState>,
    name: String,
    module: String,
) -> Res<()> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    swoop_core::safety::reenable(&inst.dir(&state.dirs), &module).map_err(err)
}

/// Show a crash report (or log) in the file manager. Only files inside Swoop's data folder:
/// the path comes from the web view, which shouldn't open anything else.
#[tauri::command(async)]
pub(crate) fn reveal_crash_report(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    path: String,
) -> Res<()> {
    use tauri_plugin_opener::OpenerExt;
    let file = std::fs::canonicalize(&path).map_err(|e| format!("the report is gone ({e})"))?;
    let root = std::fs::canonicalize(&state.dirs.root).map_err(|e| e.to_string())?;
    if !file.starts_with(&root) {
        return Err("that file isn't in Swoop's folder".into());
    }
    app.opener()
        .reveal_item_in_dir(&file)
        .map_err(|e| e.to_string())
}

/// Every instance's kept output (see `Runtime::logs`), for the window to show on load.
#[tauri::command]
pub(crate) fn game_log_backlogs(
    runtime: tauri::State<'_, Runtime>,
) -> HashMap<String, Vec<String>> {
    runtime
        .logs
        .lock()
        .unwrap()
        .iter()
        .map(|(k, v)| (k.clone(), v.iter().cloned().collect()))
        .collect()
}

/// How much memory to give an instance on this computer.
#[tauri::command(async)]
pub(crate) fn memory_advice(
    game_version: String,
    modpack_mods: Option<usize>,
) -> swoop_core::jvm::MemoryAdvice {
    use swoop_core::jvm;
    jvm::advise(
        jvm::system_memory_mb(),
        jvm::Workload::for_game(&game_version, modpack_mods),
    )
}

#[cfg(test)]
mod tests {
    use super::push_bounded;
    use std::collections::VecDeque;

    #[test]
    fn instance_choice_wins_over_the_launcher_setting() {
        use super::{LaunchOverrides, keeps_launcher_open};
        let mut o = LaunchOverrides::default();
        assert!(!keeps_launcher_open(&o, false));
        assert!(keeps_launcher_open(&o, true));
        o.show_console = true;
        assert!(
            keeps_launcher_open(&o, false),
            "the console needs the window"
        );
        o.keep_launcher_open = Some(false);
        assert!(!keeps_launcher_open(&o, true));
        o.keep_launcher_open = Some(true);
        o.show_console = false;
        assert!(keeps_launcher_open(&o, false));
        assert_eq!(super::theme_name("light"), "light");
        assert_eq!(super::theme_name(""), "system");
        assert_eq!(super::theme_name("purple"), "system");
    }

    #[test]
    fn quitting_waits_for_a_game_but_not_an_install() {
        use super::stays;
        assert!(!stays(true, false, false));
        assert!(!stays(true, true, false), "an install is dropped");
        assert!(stays(true, true, true), "a game isn't");
        assert!(!stays(false, false, false));
        assert!(
            stays(false, true, false),
            "closing the window drops nothing"
        );
    }

    #[test]
    fn backlog_keeps_the_newest_lines() {
        let mut buf = VecDeque::new();
        let lines: Vec<String> = (0..5).map(|i| i.to_string()).collect();
        push_bounded(&mut buf, &lines, 3);
        assert_eq!(buf, ["2", "3", "4"]);
        push_bounded(&mut buf, &["5".to_string()], 3);
        assert_eq!(buf, ["3", "4", "5"]);
    }
}
