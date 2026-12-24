//! Swoop updating itself: Tauri's updater, from signed releases on GitHub. The release
//! workflow keeps two manifests on the `updater` release, `stable.json` (releases) and
//! `beta.json` (everything); Settings picks which one this install follows.
//!
//! Swoop checks shortly after it starts and then every few hours, and downloads a newer
//! version in the background (the download is checked against the build's public key).
//! Nothing is downloaded while a game runs, so an update never costs the player their ping:
//! it waits for the last game to close. It's installed when Swoop quits, or straight away
//! with "Restart now". A running game is never interrupted: "Restart now" while playing
//! waits until the last game closes.
//!
//! Builds without the project's public key (anything not built by the release workflow)
//! can't update themselves and say so. Debug builds can be pointed at a test server with
//! `SWOOP_UPDATER_ENDPOINT` and `SWOOP_UPDATER_PUBKEY` at run time.

use crate::{AppState, Res, err, load_settings};
use semver::Version;
use serde::Serialize;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use swoop_core::settings::{self, Channel};
use tauri::{AppHandle, Emitter, Manager, RunEvent};
use tauri_plugin_updater::{Update, UpdaterExt as _};

/// The updater's public key (base64, from `tauri signer generate`), set by the release
/// workflow from the `SWOOP_UPDATER_PUBKEY` variable.
const PUBLIC_KEY: Option<&str> = option_env!("SWOOP_UPDATER_PUBKEY");

const STABLE: &str = "https://github.com/xena-studios/swoop/releases/download/updater/stable.json";
const BETA: &str = "https://github.com/xena-studios/swoop/releases/download/updater/beta.json";

/// Where to download Swoop by hand.
pub(crate) const RELEASES: &str = "https://github.com/xena-studios/swoop/releases";

/// First check this long after startup (the launcher has more important things to do first).
const FIRST_CHECK: Duration = Duration::from_secs(20);
/// Then this often.
const EVERY: Duration = Duration::from_secs(6 * 60 * 60);

/// The event the window listens to (`UpdateStatus` as its payload).
const EVENT: &str = "app-update";

fn endpoint(channel: Channel) -> &'static str {
    match channel {
        Channel::Stable => STABLE,
        Channel::Beta => BETA,
    }
}

/// Whether `candidate` should be offered to a build at `current` on `channel`: only newer
/// versions (never a downgrade, e.g. after switching from beta back to stable), and no
/// pre-releases on stable.
pub(crate) fn is_offered(channel: Channel, current: &Version, candidate: &Version) -> bool {
    candidate > current && (channel == Channel::Beta || candidate.pre.is_empty())
}

/// The public key and manifest URL to check, or `None` when this build can't update itself.
fn source(channel: Channel) -> Option<(String, String)> {
    #[cfg(debug_assertions)]
    if let (Ok(url), Ok(key)) = (
        std::env::var("SWOOP_UPDATER_ENDPOINT"),
        std::env::var("SWOOP_UPDATER_PUBKEY"),
    ) {
        return Some((key, url));
    }
    let key = PUBLIC_KEY.filter(|k| !k.trim().is_empty())?;
    Some((key.to_string(), endpoint(channel).to_string()))
}

/// What "Restart now" does.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Restart {
    /// Install and restart.
    Now,
    /// A game is running: install and restart when the last one closes.
    AfterGames,
    /// Nothing downloaded yet.
    NothingReady,
}

pub(crate) fn decide_restart(ready: bool, games_running: usize) -> Restart {
    match (ready, games_running) {
        (false, _) => Restart::NothingReady,
        (true, 0) => Restart::Now,
        (true, _) => Restart::AfterGames,
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Available {
    version: String,
    current: String,
    /// The release page (the release workflow puts its URL here).
    notes: Option<String>,
    date: Option<String>,
}

#[derive(Default)]
pub(crate) struct Updater {
    inner: Mutex<Inner>,
}

#[derive(Default)]
struct Inner {
    /// Unix seconds of the last finished check.
    last_checked: Option<u64>,
    available: Option<Available>,
    /// The downloaded, signature-checked update.
    ready: Option<(Update, Vec<u8>)>,
    /// "Restart now" was pressed while playing.
    restart_after_games: bool,
    /// Found, but not downloaded while a game runs.
    waiting_for_game: bool,
    checking: bool,
    error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct UpdateStatus {
    /// False for builds that can't update themselves (no public key).
    supported: bool,
    channel: Channel,
    current_version: &'static str,
    last_checked: Option<u64>,
    checking: bool,
    available: Option<Available>,
    /// Downloaded and ready to install.
    ready: bool,
    /// Waiting for the game to close before restarting.
    restart_pending: bool,
    /// Found; it downloads when the game closes.
    waiting_for_game: bool,
    error: Option<String>,
    releases: &'static str,
}

fn status(app: &AppHandle) -> UpdateStatus {
    let channel = load_settings(&app.state::<AppState>().dirs).update_channel;
    with(app, |inner| UpdateStatus {
        supported: source(channel).is_some(),
        channel,
        current_version: env!("CARGO_PKG_VERSION"),
        last_checked: inner.last_checked,
        checking: inner.checking,
        available: inner.available.clone(),
        ready: inner.ready.is_some(),
        restart_pending: inner.restart_after_games,
        waiting_for_game: inner.waiting_for_game,
        error: inner.error.clone(),
        releases: RELEASES,
    })
}

/// Run `f` with the updater's state locked.
fn with<R>(app: &AppHandle, f: impl FnOnce(&mut Inner) -> R) -> R {
    let updater = app.state::<Updater>();
    let mut inner = updater.inner.lock().unwrap();
    f(&mut inner)
}

fn emit(app: &AppHandle) {
    let _ = app.emit(EVENT, status(app));
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Games and installs: neither is cut off by a restart.
fn games_running(app: &AppHandle) -> usize {
    app.state::<AppState>().runs.len()
}

/// Ends once a game is up.
async fn game_started(app: &AppHandle) {
    while !app.state::<AppState>().runs.any_playing() {
        tokio::time::sleep(Duration::from_secs(1)).await;
    }
}

/// Start the background checks (shortly after startup, then every few hours).
pub(crate) fn start(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let first = if cfg!(debug_assertions) {
            std::env::var("SWOOP_UPDATER_FIRST_CHECK_SECS")
                .ok()
                .and_then(|s| s.parse().ok())
                .map(Duration::from_secs)
                .unwrap_or(FIRST_CHECK)
        } else {
            FIRST_CHECK
        };
        tokio::time::sleep(first).await;
        loop {
            let channel = load_settings(&app.state::<AppState>().dirs).update_channel;
            if source(channel).is_some()
                && let Err(e) = check_and_download(&app).await
            {
                eprintln!("updater: {e}");
            }
            tokio::time::sleep(EVERY).await;
        }
    });
}

/// Check the chosen channel; download a newer version in the background.
async fn check_and_download(app: &AppHandle) -> Result<(), String> {
    let channel = load_settings(&app.state::<AppState>().dirs).update_channel;
    let Some((key, url)) = source(channel) else {
        return Err(format!(
            "This build of Swoop can't update itself. New versions are at {RELEASES}."
        ));
    };
    let busy = with(app, |inner| {
        if inner.checking {
            return true;
        }
        inner.checking = true;
        inner.error = None;
        false
    });
    if busy {
        return Ok(());
    }
    emit(app);
    let result = find_and_fetch(app, channel, key, url).await;
    with(app, |inner| {
        inner.checking = false;
        inner.last_checked = Some(now());
        if let Err(e) = &result {
            inner.error = Some(e.clone());
        }
    });
    emit(app);
    result
}

async fn find_and_fetch(
    app: &AppHandle,
    channel: Channel,
    key: String,
    url: String,
) -> Result<(), String> {
    let update = app
        .updater_builder()
        .pubkey(key)
        .endpoints(vec![url.parse().map_err(|e| format!("{e}"))?])
        .map_err(|e| e.to_string())?
        .version_comparator(move |current, release| is_offered(channel, &current, &release.version))
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| format!("Couldn't check for updates: {e}"))?;

    let Some(update) = update else {
        with(app, |inner| {
            inner.available = None;
            inner.ready = None;
            inner.waiting_for_game = false;
        });
        return Ok(());
    };
    let available = Available {
        version: update.version.clone(),
        current: update.current_version.clone(),
        notes: update.body.clone(),
        date: update.date.map(|d| d.to_string()),
    };
    let already = with(app, |inner| {
        let already = inner
            .ready
            .as_ref()
            .is_some_and(|(u, _)| u.version == update.version);
        inner.available = Some(available);
        inner.waiting_for_game = false;
        if !already {
            inner.ready = None;
        }
        already
    });
    if already {
        return Ok(());
    }
    emit(app);
    // Checks the signature against the public key before returning the bytes.
    let bytes = tokio::select! {
        biased;
        // Playing: not now, and a download that's under way starts again afterwards.
        () = game_started(app) => {
            with(app, |inner| inner.waiting_for_game = true);
            return Ok(());
        }
        bytes = update.download(|_, _| {}, || {}) => {
            bytes.map_err(|e| format!("The download failed: {e}"))?
        }
    };
    eprintln!("updater: Swoop {} downloaded and checked", update.version);
    with(app, |inner| inner.ready = Some((update, bytes)));
    Ok(())
}

/// Install the downloaded update and restart Swoop.
fn install_and_restart(app: &AppHandle) -> Result<(), String> {
    let ready = with(app, |inner| inner.ready.take());
    let Some((update, bytes)) = ready else {
        return Err("There's no update downloaded yet.".into());
    };
    if let Err(e) = update.install(&bytes) {
        // Put it back so quitting can try again.
        with(app, |inner| inner.ready = Some((update, bytes)));
        return Err(format!("The install failed: {e}"));
    }
    app.restart();
}

/// The last game closed (or an install ended): restart now if the player asked to meanwhile,
/// download what waited, otherwise tell the window an update is ready (it was closed while
/// they played).
pub(crate) fn games_finished(app: &AppHandle) {
    let (pending, ready, waiting) = with(app, |inner| {
        (
            inner.restart_after_games,
            inner.ready.is_some(),
            std::mem::take(&mut inner.waiting_for_game),
        )
    });
    if waiting {
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = check_and_download(&app).await {
                eprintln!("updater: {e}");
            }
        });
    }
    if pending && ready && games_running(app) == 0 {
        with(app, |inner| inner.restart_after_games = false);
        if let Err(e) = install_and_restart(app) {
            eprintln!("updater: {e}");
            with(app, |inner| inner.error = Some(e));
        }
    }
    if ready {
        emit(app);
    }
}

/// Installs a downloaded update when Swoop quits (no restart), unless a game is still
/// running (Windows' installer would stop it).
pub(crate) fn on_run_event(app: &AppHandle, event: &RunEvent) {
    if !matches!(event, RunEvent::Exit) || games_running(app) > 0 {
        return;
    }
    let ready = with(app, |inner| inner.ready.take());
    if let Some((update, bytes)) = ready
        && let Err(e) = update.install(&bytes)
    {
        eprintln!("updater: install on quit failed: {e}");
    }
}

// ---------- commands ----------

/// Where updates stand, for Settings and the banner.
#[tauri::command(async)]
pub(crate) fn app_update_status(app: AppHandle) -> UpdateStatus {
    status(&app)
}

/// Check now (and download a newer version in the background).
#[tauri::command]
pub(crate) async fn app_update_check(app: AppHandle) -> Res<UpdateStatus> {
    check_and_download(&app).await?;
    Ok(status(&app))
}

/// Install and restart, or (while a game runs) as soon as the last game closes.
#[tauri::command(async)]
pub(crate) fn app_update_restart(app: AppHandle) -> Res<UpdateStatus> {
    let ready = with(&app, |inner| inner.ready.is_some());
    match decide_restart(ready, games_running(&app)) {
        Restart::NothingReady => Err("There's no update downloaded yet.".into()),
        Restart::AfterGames => {
            with(&app, |inner| inner.restart_after_games = true);
            emit(&app);
            Ok(status(&app))
        }
        Restart::Now => {
            install_and_restart(&app)?;
            Ok(status(&app))
        }
    }
}

/// Follow the stable or beta channel. Forgets what the other channel offered and checks again.
#[tauri::command]
pub(crate) async fn set_update_channel(app: AppHandle, channel: Channel) -> Res<UpdateStatus> {
    {
        let dirs = &app.state::<AppState>().dirs;
        if load_settings(dirs).update_channel == channel {
            return Ok(status(&app));
        }
        settings::update(dirs, |s| s.update_channel = channel).map_err(err)?;
    }
    with(&app, |inner| {
        inner.available = None;
        inner.ready = None;
        inner.restart_after_games = false;
        inner.waiting_for_game = false;
    });
    if source(channel).is_some() {
        // A failed check is reported in the status, not as an error to the switch.
        let _ = check_and_download(&app).await;
    }
    Ok(status(&app))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri_plugin_updater::RemoteRelease;

    fn v(s: &str) -> Version {
        Version::parse(s).unwrap()
    }

    #[test]
    fn only_newer_versions_are_offered() {
        assert!(is_offered(Channel::Stable, &v("0.1.0"), &v("0.1.1")));
        assert!(!is_offered(Channel::Stable, &v("0.1.1"), &v("0.1.1")));
        // Switching from beta back to stable never downgrades.
        assert!(!is_offered(
            Channel::Stable,
            &v("0.2.0-beta.3"),
            &v("0.1.9")
        ));
        assert!(is_offered(Channel::Stable, &v("0.2.0-beta.3"), &v("0.2.0")));
    }

    #[test]
    fn pre_releases_only_on_beta() {
        assert!(!is_offered(
            Channel::Stable,
            &v("0.1.0"),
            &v("0.2.0-beta.1")
        ));
        assert!(is_offered(Channel::Beta, &v("0.1.0"), &v("0.2.0-beta.1")));
        assert!(is_offered(
            Channel::Beta,
            &v("0.2.0-beta.1"),
            &v("0.2.0-beta.2")
        ));
        assert!(is_offered(Channel::Beta, &v("0.2.0-beta.2"), &v("0.2.0")));
    }

    #[test]
    fn channels_pick_their_manifest() {
        assert!(endpoint(Channel::Stable).ends_with("/updater/stable.json"));
        assert!(endpoint(Channel::Beta).ends_with("/updater/beta.json"));
        assert_eq!(serde_json::to_string(&Channel::Beta).unwrap(), "\"beta\"");
        let back: Channel = serde_json::from_str("\"stable\"").unwrap();
        assert_eq!(back, Channel::Stable);
    }

    #[test]
    fn never_restarts_while_playing() {
        assert_eq!(decide_restart(true, 0), Restart::Now);
        assert_eq!(decide_restart(true, 1), Restart::AfterGames);
        assert_eq!(decide_restart(true, 3), Restart::AfterGames);
        assert_eq!(decide_restart(false, 0), Restart::NothingReady);
        assert_eq!(decide_restart(false, 2), Restart::NothingReady);
    }

    /// The shape `.github/scripts/updater-manifest.mjs` writes, as Tauri's updater reads it.
    #[test]
    fn release_manifest_parses() {
        let json = r#"{
          "version": "0.2.0",
          "notes": "https://github.com/xena-studios/swoop/releases/tag/v0.2.0",
          "pub_date": "2027-01-15T12:00:00.000Z",
          "platforms": {
            "darwin-aarch64": { "signature": "c2ln", "url": "https://github.com/xena-studios/swoop/releases/download/v0.2.0/swoop-macos-arm64.app.tar.gz" },
            "linux-x86_64-deb": { "signature": "c2ln", "url": "https://github.com/xena-studios/swoop/releases/download/v0.2.0/swoop-linux-x64.deb" },
            "windows-x86_64": { "signature": "c2ln", "url": "https://github.com/xena-studios/swoop/releases/download/v0.2.0/swoop-windows-x64-setup.exe" }
          }
        }"#;
        let release: RemoteRelease = serde_json::from_str(json).unwrap();
        assert_eq!(release.version, v("0.2.0"));
        assert!(release.pub_date.is_some());
        assert!(
            release
                .download_url("darwin-aarch64")
                .unwrap()
                .as_str()
                .ends_with("swoop-macos-arm64.app.tar.gz")
        );
        assert_eq!(release.signature("windows-x86_64").unwrap(), "c2ln");
        assert!(release.download_url("darwin-x86_64").is_err());
    }
}
