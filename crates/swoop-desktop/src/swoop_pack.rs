//! The Swoop modpack and the Swoop Core switch, over swoop-core's `swoop_pack` (contract in
//! docs/instances.md, "Commands"). Installs and updates report through the usual `progress`
//! and `game-state` events for the instance.

use crate::carry::reporter;
use crate::{AppState, Res, emit_state, err};
use serde::Serialize;
use swoop_core::Loader;
use swoop_core::content::Modrinth;
use swoop_core::instance::{self, Instance};
use swoop_core::prefs::Prefs;
use swoop_core::swoop_pack::{self, Plan, Status, SwoopInfo};
use tauri::{AppHandle, State};

fn parse_loader(loader: &str) -> Res<Loader> {
    Loader::parse(loader).ok_or_else(|| "unknown mod loader".to_string())
}

/// What the Swoop pack for `game` on `loader` contains.
#[tauri::command]
pub async fn swoop_pack_plan(
    state: State<'_, AppState>,
    game: String,
    loader: String,
) -> Res<Plan> {
    swoop_pack::plan(&Modrinth::new(&state.net), &game, parse_loader(&loader)?)
        .await
        .map_err(err)
}

/// Whether Swoop and Swoop Core exist for `game` on `loader` (compat.rs's table; no network),
/// with the note to show when they don't. The instance page and the creator ask this, so
/// their copy follows the jars the launcher actually ships.
#[tauri::command]
pub fn swoop_availability(game: String, loader: String) -> Res<SwoopInfo> {
    Ok(swoop_pack::swoop_info(&game, parse_loader(&loader)?))
}

/// Make a new Swoop instance (game, loader and the Swoop pack). Progress goes out as
/// `progress` events for `name`.
#[tauri::command]
pub async fn swoop_pack_install(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    game: String,
    loader: String,
    icon: Option<String>,
    memory_mb: Option<u32>,
) -> Res<Instance> {
    let loader = parse_loader(&loader)?;
    let name = name.trim().to_string();
    emit_state(&app, &name, "installing", None, None);
    let report = reporter(&app, &name);
    let made = swoop_pack::create(&state.net, &state.dirs, &name, &game, loader, &report).await;
    let result = made.and_then(|mut inst| {
        if icon.is_some() || memory_mb.is_some() {
            if icon.is_some() {
                inst.icon = icon;
            }
            if let Some(mb) = memory_mb {
                inst.memory_mb = mb;
            }
            instance::save(&state.dirs, &inst)?;
        }
        Ok(inst)
    });
    match result {
        Ok(inst) => {
            emit_state(&app, &name, "stopped", None, None);
            Ok(inst)
        }
        Err(e) => {
            let e = err(e);
            emit_state(&app, &name, "stopped", None, Some(e.clone()));
            Err(e)
        }
    }
}

#[tauri::command]
pub async fn swoop_pack_status(state: State<'_, AppState>, instance: String) -> Res<Status> {
    let inst = instance::get(&state.dirs, &instance).map_err(err)?;
    swoop_pack::status(&state.net, &state.dirs, &inst)
        .await
        .map_err(err)
}

#[derive(Serialize)]
pub struct Updated {
    problems: Vec<String>,
}

/// Update a Swoop instance's pack; the player's own mods and settings are kept.
#[tauri::command]
pub async fn swoop_pack_update(
    app: AppHandle,
    state: State<'_, AppState>,
    instance: String,
) -> Res<Updated> {
    if state.running.lock().unwrap().contains_key(&instance) {
        return Err("close the game before updating its pack".into());
    }
    emit_state(&app, &instance, "installing", None, None);
    let report = reporter(&app, &instance);
    let result = swoop_pack::update(&state.net, &state.dirs, &instance, &report).await;
    let error = result.as_ref().err().map(|e| format!("{e:#}"));
    emit_state(&app, &instance, "stopped", None, error);
    result.map(|problems| Updated { problems }).map_err(err)
}

/// Swoop Core on or off for an instance that isn't a Swoop instance.
#[tauri::command]
pub fn swoop_core_set(state: State<'_, AppState>, instance: String, on: bool) -> Res<Instance> {
    swoop_pack::set_core(&state.dirs, &instance, on).map_err(err)
}

/// Settings → "Add Swoop Core to new modpacks".
#[tauri::command]
pub fn swoop_core_default(state: State<'_, AppState>) -> bool {
    Prefs::load(&state.dirs).core_in_modpacks()
}

#[tauri::command]
pub fn set_swoop_core_default(state: State<'_, AppState>, on: bool) -> Res<bool> {
    let mut prefs = Prefs::load(&state.dirs);
    prefs.swoop_core_in_modpacks = Some(on);
    prefs.save(&state.dirs).map_err(err)?;
    Ok(on)
}

#[derive(Serialize)]
pub struct Added {
    added: Vec<String>,
    problems: Vec<String>,
}

/// "Add performance mods": the version's performance set, minus what's already there.
#[tauri::command]
pub async fn performance_mods_add(
    app: AppHandle,
    state: State<'_, AppState>,
    instance: String,
) -> Res<Added> {
    if state.running.lock().unwrap().contains_key(&instance) {
        return Err("close the game before adding mods".into());
    }
    let report = reporter(&app, &instance);
    let (added, problems) =
        swoop_pack::add_performance_mods(&state.net, &state.dirs, &instance, &report)
            .await
            .map_err(err)?;
    Ok(Added { added, problems })
}
