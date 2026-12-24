//! Modpacks from CurseForge, FTB, ATLauncher and Technic (swoop-core modpacks.rs): search
//! and versions for the creator, update checks for managed instances, files the player
//! downloads by hand, and the CurseForge API key (Settings → Advanced).

use crate::runs::Work;
use crate::{AppState, Res, err};
use serde::Serialize;
use std::path::PathBuf;
use swoop_core::instance;
use swoop_core::modpacks::{self, Hit, ManualFile, Provider, Status, Version, curseforge};
use tauri::{AppHandle, State};
use tokio::task::block_in_place;

fn provider(p: &str) -> Res<Provider> {
    Provider::parse(p).ok_or_else(|| format!("unknown modpack site \"{p}\""))
}

/// A site's modpacks, most popular first (or best match). CurseForge out of reach fails
/// with an error starting `CURSEFORGE_KEY`, which the app explains in its own words.
#[tauri::command]
pub async fn modpack_search(
    state: State<'_, AppState>,
    provider: String,
    query: String,
) -> Res<Vec<Hit>> {
    let p = self::provider(&provider)?;
    modpacks::search(&state.net, &state.dirs, p, &query)
        .await
        .map_err(err)
}

/// A modpack's versions, newest first.
#[tauri::command]
pub async fn modpack_versions(
    state: State<'_, AppState>,
    provider: String,
    pack: String,
) -> Res<Vec<Version>> {
    let p = self::provider(&provider)?;
    modpacks::versions(&state.net, &state.dirs, p, &pack)
        .await
        .map_err(err)
}

/// Whether a managed instance's pack has an update, and what still needs downloading by hand.
#[tauri::command]
pub async fn modpack_status(state: State<'_, AppState>, instance: String) -> Res<Status> {
    let inst = instance::get(&state.dirs, &instance).map_err(err)?;
    modpacks::status(&state.net, &state.dirs, &inst)
        .await
        .map_err(err)
}

#[derive(Serialize)]
pub struct UpdateResult {
    pub notes: Vec<String>,
    pub manual: Vec<ManualFile>,
}

/// Update a managed instance's pack (the player's own changes are kept).
#[tauri::command]
pub async fn modpack_update(
    app: AppHandle,
    state: State<'_, AppState>,
    instance: String,
) -> Res<UpdateResult> {
    let mut work = Work::claim(&app, &instance)?;
    work.show();
    let report = crate::create::reporter(&app, &instance);
    let notes = work
        .run(async {
            modpacks::update(&state.net, &state.dirs, &instance, None, &report)
                .await
                .map_err(err)
        })
        .await
        .map_err(|e| e.unwrap_or_else(|| "You cancelled the update.".into()))?;
    work.finish();
    let dir = instance::get(&state.dirs, &instance)
        .map_err(err)?
        .dir(&state.dirs);
    Ok(UpdateResult {
        notes,
        manual: swoop_core::mrpack::manual_files(&dir),
    })
}

#[derive(Serialize)]
pub struct ManualAdded {
    pub added: usize,
    pub missing: usize,
}

/// The player downloaded files the pack needs: a folder to look in, or the files themselves;
/// their Downloads folder when `paths` is empty.
#[tauri::command(async)]
pub fn modpack_manual_add(
    state: State<'_, AppState>,
    instance: String,
    paths: Vec<String>,
) -> Res<ManualAdded> {
    let _saving = crate::one_at_a_time();
    let inst = instance::get(&state.dirs, &instance).map_err(err)?;
    let mut paths: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    if paths.is_empty() {
        paths.push(modpacks::downloads_folder().ok_or("couldn't find your Downloads folder")?);
    }
    let (added, missing) =
        block_in_place(|| modpacks::add_manual(&state.dirs, &inst, &paths)).map_err(err)?;
    Ok(ManualAdded { added, missing })
}

#[derive(serde::Deserialize)]
pub struct PickedFile {
    instance: String,
    file: String,
}

/// A file the player picked with the file picker (the web view has its bytes, not its
/// path; they come as the raw request body, raw.rs): kept under the cache by name, then
/// matched like a file on disk. The launcher sends picked files one at a time.
#[tauri::command(async)]
pub fn modpack_manual_file(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Res<ManualAdded> {
    let _saving = crate::one_at_a_time();
    let (bytes, PickedFile { instance, file }) = crate::raw::file(&request)?;
    let inst = instance::get(&state.dirs, &instance).map_err(err)?;
    // A folder of its own, so two picks at once don't mix.
    let dir = swoop_core::net::unique_sibling(
        &state.dirs.root.join("cache").join("picked").join("manual"),
        "tmp",
    );
    let name = std::path::Path::new(&file)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.starts_with('.'))
        .ok_or("a picked file has no usable name")?
        .to_string();
    let path = dir.join(name);
    let paths = [path];
    let result = block_in_place(|| {
        swoop_core::net::write_atomic(&paths[0], bytes)?;
        modpacks::add_manual(&state.dirs, &inst, &paths)
    })
    .map_err(err);
    let _ = std::fs::remove_dir_all(&dir);
    let (added, missing) = result?;
    Ok(ManualAdded { added, missing })
}

#[derive(Serialize)]
pub struct CurseforgeKey {
    /// Swoop can reach CurseForge's API: the player's key, Swoop's proxy (unless it just
    /// failed), or the built-in key.
    pub available: bool,
    /// This build has a key of its own (a fallback when the proxy is down).
    pub built_in: bool,
    /// The player entered their own.
    pub own: bool,
}

#[tauri::command(async)]
pub fn curseforge_key_status(state: State<'_, AppState>) -> CurseforgeKey {
    CurseforgeKey {
        available: curseforge::access(&state.dirs).available(),
        built_in: curseforge::has_built_in_key(),
        own: swoop_core::prefs::Prefs::load(&state.dirs)
            .curseforge_key
            .is_some_and(|k| !k.trim().is_empty()),
    }
}

/// Settings → Modpacks (advanced): the player's own CurseForge API key, used instead of
/// Swoop's proxy (empty clears it).
#[tauri::command(async)]
pub fn set_curseforge_key(state: State<'_, AppState>, key: String) -> Res<CurseforgeKey> {
    let key = key.trim();
    if key.len() > 256 || key.chars().any(char::is_control) {
        return Err("that doesn't look like a CurseForge API key".into());
    }
    let _saving = crate::one_at_a_time();
    let mut prefs = swoop_core::prefs::Prefs::load(&state.dirs);
    prefs.curseforge_key = (!key.is_empty()).then(|| key.to_string());
    prefs.save(&state.dirs).map_err(err)?;
    Ok(curseforge_key_status(state))
}

/// Files a pack still needs the player to download, as a message for Play to refuse with.
pub fn waiting_message(dir: &std::path::Path) -> Option<String> {
    let n = swoop_core::mrpack::manual_files(dir).len();
    (n > 0).then(|| {
        format!(
            "This pack needs {n} file{} you download yourself before it can start. Open the instance to add {}.",
            if n == 1 { "" } else { "s" },
            if n == 1 { "it" } else { "them" }
        )
    })
}
