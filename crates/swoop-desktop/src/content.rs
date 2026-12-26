//! The Mods screen and an instance's Content tab: Modrinth search and project pages,
//! which instances a project fits, installing with dependencies (with progress events),
//! and managing what's installed. The logic is in `swoop_core::content`.

use crate::{AppState, Res, err};
use serde::Serialize;
use std::sync::Arc;
use swoop_core::content::{
    self, Item, Kind, Modrinth, Plan, Project, SearchPage, SearchQuery, Target, Update, Version,
};
use swoop_core::instance::{self, Instance};
use swoop_core::{Event, Loader, Reporter};
use tauri::{AppHandle, Emitter, State};
use tokio::task::block_in_place;

#[derive(Clone, Serialize)]
struct ContentProgress {
    instance: String,
    project: String,
    stage: Option<String>,
    done: Option<usize>,
    total: Option<usize>,
}

pub(crate) fn find(state: &AppState, name: &str) -> Res<Instance> {
    instance::get(&state.dirs, name).map_err(err)
}

/// Changing mods under a running game can crash it or be silently ignored.
pub(crate) fn not_running(state: &AppState, name: &str) -> Res<()> {
    if state.runs.contains(name) || swoop_core::lock::is_running(&state.dirs, name) {
        return Err("Stop the game before changing its mods".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn content_search(state: State<'_, AppState>, query: SearchQuery) -> Res<SearchPage> {
    Modrinth::new(&state.net).search(&query).await.map_err(err)
}

#[tauri::command]
pub async fn content_project(state: State<'_, AppState>, project: String) -> Res<Project> {
    let modrinth = Modrinth::new(&state.net);
    let mut p = modrinth.project(&project).await.map_err(err)?;
    // Who made it, for the project's header; a page without it is still worth showing.
    p.authors = modrinth.authors(&p.id).await.unwrap_or_default();
    Ok(p)
}

/// Every version of a project, newest first.
#[tauri::command]
pub async fn content_versions(state: State<'_, AppState>, project: String) -> Res<Vec<Version>> {
    let mut versions = Modrinth::new(&state.net)
        .versions(&project, Kind::Mod, None)
        .await
        .map_err(err)?;
    versions.sort_by(|a, b| b.date_published.cmp(&a.date_published));
    Ok(versions)
}

#[derive(Serialize)]
pub struct Fit {
    instance: String,
    /// The build that would be installed.
    version: Option<String>,
    version_number: Option<String>,
    /// Why it can't be installed here.
    reason: Option<String>,
    installed: bool,
}

/// For each instance: whether the project has a build for it, and which.
#[tauri::command]
pub async fn content_fit(state: State<'_, AppState>, project: String, kind: Kind) -> Res<Vec<Fit>> {
    let versions = Modrinth::new(&state.net)
        .versions(&project, kind, None)
        .await
        .map_err(err)?;
    let instances = instance::list(&state.dirs).map_err(err)?;
    Ok(instances
        .into_iter()
        .map(|inst| {
            let target = Target::of(&inst);
            let manifest = content::Manifest::load(&inst.dir(&state.dirs));
            let installed = versions
                .first()
                .is_some_and(|v| manifest.by_project(&v.project_id).is_some());
            match content::loaders_for(kind, &target) {
                Err(why) => Fit {
                    instance: inst.name,
                    version: None,
                    version_number: None,
                    reason: Some(why),
                    installed,
                },
                Ok(_) => match content::pick_latest(versions.clone(), kind, &target) {
                    Some(v) => Fit {
                        instance: inst.name,
                        version: Some(v.id),
                        version_number: Some(v.version_number),
                        reason: None,
                        installed,
                    },
                    None => Fit {
                        reason: Some(format!(
                            "No build for {} {}",
                            loader_name(&target.loader),
                            target.game
                        )),
                        instance: inst.name,
                        version: None,
                        version_number: None,
                        installed,
                    },
                },
            }
        })
        .collect())
}

fn loader_name(loader: &str) -> &'static str {
    match Loader::parse(loader) {
        None | Some(Loader::Vanilla) => "Minecraft",
        Some(l) => l.name(),
    }
}

/// What installing would add (dependencies, conflicts), without changing anything.
#[tauri::command]
pub async fn content_plan(
    state: State<'_, AppState>,
    instance: String,
    project: String,
    version: Option<String>,
) -> Res<Plan> {
    let inst = find(&state, &instance)?;
    content::plan_project(
        &state.net,
        &inst.dir(&state.dirs),
        &Target::of(&inst),
        &project,
        version.as_deref(),
    )
    .await
    .map_err(err)
}

pub(crate) fn reporter(app: &AppHandle, instance: &str, project: &str) -> Reporter {
    let (app, instance, project) = (app.clone(), instance.to_string(), project.to_string());
    Arc::new(move |e| {
        let (stage, done, total) = match e {
            Event::Stage(s) => (Some(s), None, None),
            Event::Progress { done, total } => (None, Some(done), Some(total)),
        };
        let _ = app.emit(
            "content-progress",
            ContentProgress {
                instance: instance.clone(),
                project: project.clone(),
                stage,
                done,
                total,
            },
        );
    })
}

/// Install a project and everything it needs, then return the instance's content.
#[tauri::command]
pub async fn content_install(
    app: AppHandle,
    state: State<'_, AppState>,
    instance: String,
    project: String,
    version: Option<String>,
) -> Res<Vec<Item>> {
    not_running(&state, &instance)?;
    let inst = find(&state, &instance)?;
    let dir = inst.dir(&state.dirs);
    let target = Target::of(&inst);
    let plan = content::plan_project(&state.net, &dir, &target, &project, version.as_deref())
        .await
        .map_err(err)?;
    if !plan.already_installed {
        content::apply(
            &state.net,
            &dir,
            &plan,
            &reporter(&app, &instance, &project),
        )
        .await
        .map_err(err)?;
    }
    Ok(content::list_detailed(&state.dirs, &dir, &target))
}

#[tauri::command(async)]
pub fn content_list(state: State<'_, AppState>, instance: String) -> Res<Vec<Item>> {
    let inst = find(&state, &instance)?;
    // Opens every jar it doesn't know yet.
    Ok(block_in_place(|| {
        content::list_detailed(&state.dirs, &inst.dir(&state.dirs), &Target::of(&inst))
    }))
}

/// Match hand-added files to Modrinth, and look up authors and icons the cache doesn't have
/// yet (once per project). Returns how many things changed, so the list is reloaded then.
#[tauri::command]
pub async fn content_identify(state: State<'_, AppState>, instance: String) -> Res<usize> {
    let inst = find(&state, &instance)?;
    let dir = inst.dir(&state.dirs);
    let n = content::identify(&state.net, &dir).await.map_err(err)?;
    // Offline, items simply show without authors.
    let details = content::refresh_details(&state.net, &state.dirs, &dir)
        .await
        .unwrap_or(0);
    Ok(n + details)
}

#[tauri::command]
pub async fn content_updates(state: State<'_, AppState>, instance: String) -> Res<Vec<Update>> {
    let inst = find(&state, &instance)?;
    content::updates(&state.net, &inst.dir(&state.dirs), &Target::of(&inst))
        .await
        .map_err(err)
}

/// Update some (by project id) or all installed content.
#[tauri::command]
pub async fn content_update(
    app: AppHandle,
    state: State<'_, AppState>,
    instance: String,
    projects: Option<Vec<String>>,
) -> Res<Vec<Item>> {
    not_running(&state, &instance)?;
    let inst = find(&state, &instance)?;
    let dir = inst.dir(&state.dirs);
    let target = Target::of(&inst);
    let ups = content::updates(&state.net, &dir, &target)
        .await
        .map_err(err)?;
    for u in ups
        .iter()
        .filter(|u| projects.as_ref().is_none_or(|p| p.contains(&u.project_id)))
    {
        let plan = content::plan_project(
            &state.net,
            &dir,
            &target,
            &u.project_id,
            Some(&u.version_id),
        )
        .await
        .map_err(err)?;
        if plan.ok() {
            content::apply(
                &state.net,
                &dir,
                &plan,
                &reporter(&app, &instance, &u.project_id),
            )
            .await
            .map_err(err)?;
        }
    }
    Ok(content::list_detailed(&state.dirs, &dir, &target))
}

#[tauri::command(async)]
pub fn content_set_enabled(
    state: State<'_, AppState>,
    instance: String,
    kind: Kind,
    file: String,
    enabled: bool,
) -> Res<()> {
    let _saving = crate::one_at_a_time();
    not_running(&state, &instance)?;
    let inst = find(&state, &instance)?;
    content::set_enabled(&inst.dir(&state.dirs), kind, &file, enabled).map_err(err)
}

#[tauri::command(async)]
pub fn content_remove(
    state: State<'_, AppState>,
    instance: String,
    kind: Kind,
    file: String,
) -> Res<()> {
    let _saving = crate::one_at_a_time();
    not_running(&state, &instance)?;
    let inst = find(&state, &instance)?;
    content::remove(&inst.dir(&state.dirs), kind, &file).map_err(err)
}

#[derive(serde::Deserialize)]
pub struct AddFile {
    instance: String,
    file: String,
}

/// A file picked for the Content tab, its bytes as the raw request body (raw.rs). Returns
/// its kind; then try to match it to Modrinth.
#[tauri::command]
pub async fn content_add_file(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Res<Kind> {
    let (bytes, AddFile { instance, file }) = crate::raw::file(&request)?;
    not_running(&state, &instance)?;
    let inst = find(&state, &instance)?;
    let dir = inst.dir(&state.dirs);
    let kind = block_in_place(|| content::add_file(&dir, &Target::of(&inst), &file, bytes))
        .map_err(err)?;
    // Recognising it is a bonus: offline, it stays an unknown file.
    let _ = content::identify(&state.net, &dir).await;
    Ok(kind)
}

/// Files dropped on the window while an instance's Content tab is open (the OS gives the
/// app their paths). Returns how many were added; the first problem stops the rest.
#[tauri::command]
pub async fn content_add_paths(
    state: State<'_, AppState>,
    instance: String,
    paths: Vec<String>,
) -> Res<usize> {
    not_running(&state, &instance)?;
    let inst = find(&state, &instance)?;
    let dir = inst.dir(&state.dirs);
    let target = Target::of(&inst);
    let mut added = 0;
    for path in &paths {
        let path = std::path::Path::new(path);
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .ok_or("not a file")?;
        block_in_place(|| {
            let bytes = std::fs::read(path).map_err(|e| format!("couldn't read {name}: {e}"))?;
            content::add_file(&dir, &target, &name, &bytes).map_err(err)
        })?;
        added += 1;
    }
    let _ = content::identify(&state.net, &dir).await;
    Ok(added)
}
