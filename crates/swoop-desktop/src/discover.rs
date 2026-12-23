//! The Discover screen for sites other than Modrinth (Modrinth has its own commands in
//! content.rs): CurseForge modpacks, mods, resource packs and shaders, and FTB, ATLauncher
//! and Technic modpacks. Search, a project's page, its versions and changelogs, and
//! installing CurseForge mods, resource packs and shaders into an instance. The logic is in
//! `swoop_core::discover` and the provider modules.
//!
//! CurseForge out of reach (no route in `curseforge::Access` answered) fails with an error
//! starting `CURSEFORGE_KEY`, which the app explains in its own words.

use crate::content::{find, not_running, reporter};
use crate::{AppState, Res, err};
use swoop_core::content::{self, Item, Kind, Plan, Target};
use swoop_core::discover::{self, Category, Details, Fit, Page, Query, Release};
use swoop_core::modpacks::{Provider, curseforge};
use tauri::{AppHandle, State};

fn provider(p: &str) -> Res<Provider> {
    Provider::parse(p).ok_or_else(|| format!("unknown site \"{p}\""))
}

fn curseforge_catalog(state: &AppState) -> Res<curseforge::Catalog<'_>> {
    Ok(curseforge::Catalog::new(
        &state.net,
        curseforge::access(&state.dirs),
    ))
}

/// Only CurseForge installs mods, resource packs and shaders through these commands.
fn only_curseforge(p: Provider) -> Res<()> {
    if p != Provider::Curseforge {
        return Err(format!("{} content is installed another way", p.label()));
    }
    Ok(())
}

#[tauri::command]
pub async fn discover_search(
    state: State<'_, AppState>,
    source: String,
    query: Query,
) -> Res<Page> {
    discover::search(&state.net, &state.dirs, provider(&source)?, &query)
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn discover_project(
    state: State<'_, AppState>,
    source: String,
    id: String,
    kind: Kind,
) -> Res<Details> {
    discover::details(&state.net, &state.dirs, provider(&source)?, &id, kind)
        .await
        .map_err(err)
}

/// A project's versions, newest first.
#[tauri::command]
pub async fn discover_versions(
    state: State<'_, AppState>,
    source: String,
    id: String,
    kind: Kind,
) -> Res<Vec<Release>> {
    discover::releases(&state.net, &state.dirs, provider(&source)?, &id, kind)
        .await
        .map_err(err)
}

/// One version's changelog, or null where the site keeps none.
#[tauri::command]
pub async fn discover_changelog(
    state: State<'_, AppState>,
    source: String,
    id: String,
    version: String,
) -> Res<Option<String>> {
    discover::changelog(&state.net, &state.dirs, provider(&source)?, &id, &version)
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn discover_categories(
    state: State<'_, AppState>,
    source: String,
    kind: Kind,
) -> Res<Vec<Category>> {
    discover::categories(&state.net, &state.dirs, provider(&source)?, kind)
        .await
        .map_err(err)
}

/// For each instance: whether a CurseForge project has a file for it, and which.
#[tauri::command]
pub async fn discover_fit(
    state: State<'_, AppState>,
    source: String,
    project: String,
) -> Res<Vec<Fit>> {
    only_curseforge(provider(&source)?)?;
    let (kind, versions) = curseforge_catalog(&state)?
        .all_files(&project)
        .await
        .map_err(err)?;
    discover::fits(&state.dirs, &project, kind, &versions).map_err(err)
}

/// What installing a CurseForge project would add, without changing anything.
#[tauri::command]
pub async fn discover_plan(
    state: State<'_, AppState>,
    source: String,
    instance: String,
    project: String,
    version: Option<String>,
) -> Res<Plan> {
    only_curseforge(provider(&source)?)?;
    let inst = find(&state, &instance)?;
    curseforge_catalog(&state)?
        .plan(
            &inst.dir(&state.dirs),
            &Target::of(&inst),
            &project,
            version.as_deref(),
        )
        .await
        .map_err(err)
}

/// Install a CurseForge project and what it needs, then return the instance's content.
#[tauri::command]
pub async fn discover_install(
    app: AppHandle,
    state: State<'_, AppState>,
    source: String,
    instance: String,
    project: String,
    version: Option<String>,
) -> Res<Vec<Item>> {
    only_curseforge(provider(&source)?)?;
    not_running(&state, &instance)?;
    let inst = find(&state, &instance)?;
    let dir = inst.dir(&state.dirs);
    let target = Target::of(&inst);
    let plan = curseforge_catalog(&state)?
        .plan(&dir, &target, &project, version.as_deref())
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
