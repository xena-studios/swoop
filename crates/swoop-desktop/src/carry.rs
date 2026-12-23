//! "Copy setup to another version" and Swoop Essentials, over swoop-core's `carryover` and
//! `essentials`. Copying runs in the background like creating an instance: the new library
//! card fills in through `progress` and `game-state` events, then `carry-done` reports what
//! didn't make it.

use crate::{AppState, ProgressPayload, Res, emit_state, err};
use serde::Serialize;
use std::sync::Arc;
use swoop_core::carryover::{self, Link, Outcome, Plan, Sync};
use swoop_core::content::Target;
use swoop_core::essentials;
use swoop_core::instance;
use swoop_core::{Event, Loader};
use tauri::{AppHandle, Emitter, Manager, State};

/// The plan for copying `source` to `game` (with `loader`, or the best one for it).
#[tauri::command]
pub async fn carry_plan(
    state: State<'_, AppState>,
    source: String,
    game: String,
    loader: Option<String>,
) -> Res<Plan> {
    let loader = match loader.as_deref() {
        Some(l) => Some(Loader::parse(l).ok_or("unknown mod loader")?),
        None => None,
    };
    carryover::plan(&state.net, &state.dirs, &source, &game, loader)
        .await
        .map_err(err)
}

#[derive(Debug, Clone, Serialize)]
struct Done {
    instance: String,
    outcome: Option<Outcome>,
    error: Option<String>,
}

/// Create `name` from a plan (with the player's ticks). Returns at once; `carry-done` follows.
#[tauri::command]
pub async fn carry_apply(
    app: AppHandle,
    state: State<'_, AppState>,
    plan: Plan,
    name: String,
    link: bool,
) -> Res<String> {
    instance::validate_name(&name).map_err(err)?;
    if instance::get(&state.dirs, &name).is_ok() {
        return Err(format!("an instance named {} already exists", name.trim()));
    }
    let name = name.trim().to_string();
    state.running.lock().unwrap().insert(name.clone(), None);
    emit_state(&app, &name, "installing", None, None);
    let app2 = app.clone();
    let name2 = name.clone();
    tauri::async_runtime::spawn(async move {
        let state = app2.state::<AppState>();
        let report = reporter(&app2, &name2);
        let result = carryover::apply(&state.net, &state.dirs, &plan, &name2, link, &report).await;
        state.running.lock().unwrap().remove(&name2);
        let (outcome, error) = match result {
            Ok(o) => (Some(o), None),
            Err(e) => (None, Some(err(e))),
        };
        emit_state(&app2, &name2, "stopped", None, error.clone());
        let _ = app2.emit(
            "carry-done",
            Done {
                instance: name2,
                outcome,
                error,
            },
        );
    });
    Ok(name)
}

pub(crate) fn reporter(app: &AppHandle, name: &str) -> swoop_core::Reporter {
    let (app, name) = (app.clone(), name.to_string());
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
}

/// The linked group `name` is in, if any.
#[tauri::command]
pub fn carry_link_info(state: State<'_, AppState>, name: String) -> Option<Link> {
    carryover::link_of(&state.dirs, &name)
}

#[tauri::command]
pub fn carry_link(state: State<'_, AppState>, a: String, b: String, sync: Option<Sync>) -> Res<()> {
    for n in [&a, &b] {
        instance::get(&state.dirs, n).map_err(err)?;
    }
    carryover::link_instances(&state.dirs, &a, &b, &sync.unwrap_or_default()).map_err(err)
}

#[tauri::command]
pub fn carry_unlink(state: State<'_, AppState>, name: String) -> Res<()> {
    carryover::unlink(&state.dirs, &name).map_err(err)
}

/// After a game exits: copy linked settings to the other instances in its group.
pub(crate) fn after_game(dirs: &swoop_core::Dirs, name: &str) {
    if let Err(e) = carryover::propagate(dirs, name) {
        eprintln!("linked settings for {name}: {e:#}");
    }
}

// ---------- Swoop Essentials ----------

/// What Essentials means for a version and loader (the creator's card).
#[tauri::command]
pub fn essentials_summary(game: String, loader: String) -> essentials::Summary {
    essentials::summary(&game, &loader)
}

/// What Essentials would add to an instance now (Content tab).
#[tauri::command]
pub async fn essentials_status(state: State<'_, AppState>, name: String) -> Res<essentials::Plan> {
    let inst = instance::get(&state.dirs, &name).map_err(err)?;
    let shaders = inst.features.iter().any(|f| f == "shaders");
    essentials::plan_for(
        &state.net,
        &inst.dir(&state.dirs),
        &Target::of(&inst),
        shaders,
        inst.pack.as_deref(),
    )
    .await
    .map_err(err)
}

/// Add what's missing from the current Essentials revision, and drop what it no longer lists
/// (only entries Essentials added). Returns what couldn't be added.
#[tauri::command]
pub async fn essentials_update(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
) -> Res<Vec<String>> {
    if state.running.lock().unwrap().contains_key(&name) {
        return Err("close the game first".into());
    }
    let mut inst = instance::get(&state.dirs, &name).map_err(err)?;
    if !inst.features.iter().any(|f| f == "essentials") {
        inst.features.push("essentials".into());
        instance::save(&state.dirs, &inst).map_err(err)?;
    }
    let dir = inst.dir(&state.dirs);
    let target = Target::of(&inst);
    let shaders = inst.features.iter().any(|f| f == "shaders");
    let plan = essentials::plan_for(&state.net, &dir, &target, shaders, inst.pack.as_deref())
        .await
        .map_err(err)?;
    let report = reporter(&app, &name);
    essentials::apply(&state.net, &dir, &target, &plan, &report)
        .await
        .map_err(err)
}
