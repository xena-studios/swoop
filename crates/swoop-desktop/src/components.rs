//! An instance's Version tab (the components editor, like Prism's "Version" page), the
//! CurseForge export, and "Open file location" for content. The logic is in
//! `swoop_core::components`, `swoop_core::exchange` and `swoop_core::content`; the same
//! things are in the CLI (`swoop instance components`, `swoop instance set --loader-version`,
//! `swoop instance export --format curseforge`).

use crate::{AppState, Res, err};
use serde::Serialize;
use std::path::PathBuf;
use swoop_core::components::{self, View};
use swoop_core::content::Kind;
use swoop_core::instance::{self, Instance};
use swoop_core::{Dirs, Loader};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

fn dir(dirs: &Dirs, name: &str) -> Res<PathBuf> {
    Ok(instance::get(dirs, name).map_err(err)?.dir(dirs))
}

#[tauri::command(async)]
pub fn components_view(state: State<'_, AppState>, instance: String) -> Res<View> {
    let inst = instance::get(&state.dirs, &instance).map_err(err)?;
    components::view(&state.dirs, &inst).map_err(err)
}

#[tauri::command(async)]
pub fn components_add_maven(
    state: State<'_, AppState>,
    instance: String,
    coords: String,
    repo: String,
) -> Res<()> {
    let _saving = crate::one_at_a_time();
    components::add_maven(&dir(&state.dirs, &instance)?, &coords, &repo).map_err(err)
}

/// A jar the player picked: `part` is "library" or "jarmod". Returns its id.
#[tauri::command(async)]
pub fn components_add_file(
    state: State<'_, AppState>,
    instance: String,
    part: String,
    file: String,
    bytes: Vec<u8>,
) -> Res<String> {
    let _saving = crate::one_at_a_time();
    let d = dir(&state.dirs, &instance)?;
    match part.as_str() {
        "library" => components::add_local_library(&d, &file, &bytes),
        "jarmod" => components::add_jar_mod(&d, &file, &bytes),
        _ => return Err("add a library or a jar mod".into()),
    }
    .map_err(err)
}

/// Add a version JSON patch, or replace the one with that name. Checked, never run.
#[tauri::command(async)]
pub fn components_put_patch(
    state: State<'_, AppState>,
    instance: String,
    name: String,
    json: String,
) -> Res<String> {
    let _saving = crate::one_at_a_time();
    components::put_patch(&dir(&state.dirs, &instance)?, &name, &json).map_err(err)
}

#[tauri::command(async)]
pub fn components_remove(state: State<'_, AppState>, instance: String, id: String) -> Res<()> {
    let _saving = crate::one_at_a_time();
    components::remove(&dir(&state.dirs, &instance)?, &id).map_err(err)
}

#[tauri::command(async)]
pub fn components_move(
    state: State<'_, AppState>,
    instance: String,
    id: String,
    up: bool,
) -> Res<()> {
    let _saving = crate::one_at_a_time();
    components::move_item(&dir(&state.dirs, &instance)?, &id, up).map_err(err)
}

#[tauri::command(async)]
pub fn components_set_enabled(
    state: State<'_, AppState>,
    instance: String,
    id: String,
    enabled: bool,
) -> Res<()> {
    let _saving = crate::one_at_a_time();
    components::set_enabled(&dir(&state.dirs, &instance)?, &id, enabled).map_err(err)
}

#[tauri::command(async)]
pub fn components_revert(state: State<'_, AppState>, instance: String) -> Res<Instance> {
    let _saving = crate::one_at_a_time();
    components::revert_all(&state.dirs, &instance).map_err(err)
}

/// Change the loader or its version (`version`: none for the recommended build). Checked
/// against the loader's builds for the instance's Minecraft version.
#[tauri::command]
pub async fn components_set_loader(
    state: State<'_, AppState>,
    instance: String,
    loader: String,
    version: Option<String>,
) -> Res<Instance> {
    let l = Loader::parse(&loader).ok_or_else(|| format!("unknown loader {loader}"))?;
    components::set_loader(&state.net, &state.dirs, &instance, l, version.as_deref())
        .await
        .map_err(err)
}

#[derive(Serialize)]
pub struct Exported {
    path: String,
    notes: Vec<String>,
}

/// Export as a CurseForge modpack zip into Downloads and show it.
#[tauri::command]
pub async fn export_curseforge(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    include: Vec<String>,
    version: Option<String>,
) -> Res<Exported> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    let downloads = app.path().download_dir().map_err(|e| e.to_string())?;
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
    let mut path = downloads.join(format!("{safe} (CurseForge).zip"));
    let mut n = 2;
    while path.exists() {
        path = downloads.join(format!("{safe} (CurseForge {n}).zip"));
        n += 1;
    }
    let version = version.unwrap_or_else(|| "1.0.0".into());
    let notes = swoop_core::exchange::export_curseforge(
        &state.net,
        &state.dirs,
        &inst,
        &include,
        &version,
        &path,
    )
    .await
    .map_err(err)?;
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(Exported {
        path: path.display().to_string(),
        notes,
    })
}

/// Show a mod or pack in Finder / Explorer.
#[tauri::command(async)]
pub fn content_reveal(
    app: AppHandle,
    state: State<'_, AppState>,
    instance: String,
    kind: Kind,
    file: String,
) -> Res<()> {
    let file = swoop_core::content::safe_file_name(&file).map_err(err)?;
    let folder = dir(&state.dirs, &instance)?.join(kind.folder().ok_or("not instance content")?);
    let on = folder.join(&file);
    let path = if on.exists() {
        on
    } else {
        folder.join(format!("{file}.disabled"))
    };
    if !path.exists() {
        return Err(format!("{file} isn't in this instance"));
    }
    app.opener()
        .reveal_item_in_dir(&path)
        .map_err(|e| e.to_string())
}
