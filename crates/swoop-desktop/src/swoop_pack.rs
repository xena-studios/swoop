//! The Swoop modpack and the Swoop Core switch, over swoop-core's `swoop_pack` (contract in
//! docs/instances.md, "Commands"). Installs and updates report through the usual `progress`
//! and `game-state` events for the instance.

use crate::carry::reporter;
use crate::runs::Work;
use crate::{AppState, Res, discard_cancelled, err};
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
    // `create` refuses a name that's taken; checked first, so cancelling removes only what
    // this made.
    instance::validate_name(&name).map_err(err)?;
    if state.dirs.instance(&name).exists() {
        return Err(format!("an instance named {name} already exists"));
    }
    let mut work = Work::claim(&app, &name)?;
    work.show();
    let report = reporter(&app, &name);
    let install = async {
        let mut inst =
            swoop_pack::create(&state.net, &state.dirs, &name, &game, loader, &report).await?;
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
    };
    let made = work.run(async { install.await.map_err(err) }).await;
    if let Err(None) = made {
        discard_cancelled(&state.dirs, &name);
    }
    work.finish();
    made.map_err(|e| e.unwrap_or_else(|| "You cancelled the install.".into()))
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
    let mut work = Work::claim(&app, &instance)?;
    work.show();
    let report = reporter(&app, &instance);
    let problems = work
        .run(async {
            swoop_pack::update(&state.net, &state.dirs, &instance, &report)
                .await
                .map_err(err)
        })
        .await
        .map_err(|e| e.unwrap_or_else(|| "You cancelled the update.".into()))?;
    work.finish();
    Ok(Updated { problems })
}

/// Swoop Core on or off for an instance that isn't a Swoop instance.
#[tauri::command(async)]
pub fn swoop_core_set(state: State<'_, AppState>, instance: String, on: bool) -> Res<Instance> {
    let _saving = crate::one_at_a_time();
    swoop_pack::set_core(&state.dirs, &instance, on).map_err(err)
}

/// Settings → "Add Swoop Core to new modpacks".
#[tauri::command(async)]
pub fn swoop_core_default(state: State<'_, AppState>) -> bool {
    Prefs::load(&state.dirs).core_in_modpacks()
}

#[tauri::command(async)]
pub fn set_swoop_core_default(state: State<'_, AppState>, on: bool) -> Res<bool> {
    let _saving = crate::one_at_a_time();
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
    if state.runs.contains(&instance) {
        return Err("close the game before adding mods".into());
    }
    let report = reporter(&app, &instance);
    let (added, problems) =
        swoop_pack::add_performance_mods(&state.net, &state.dirs, &instance, &report)
            .await
            .map_err(err)?;
    Ok(Added { added, problems })
}
