//! The Store and Locker (docs/cosmetics.md): the catalog, the locker (owned items, Coins, what
//! the current player wears) and checkout. The logic is in `swoop_core::cosmetics`.
//!
//! A Microsoft account signed in to Swoop uses the cosmetics service: what it owns and wears
//! comes from the API, equipping goes to the API, and a copy is kept for offline launches.
//! Everyone else (offline players, accounts not signed in) gets the local sample locker.
//! Nothing is for sale yet, and checkout says so.

use crate::cloud::{CloudError, CloudRes, cloud_err, forget_if_signed_out, token};
use crate::{AppState, Res, err, load_settings};
use serde::Serialize;
use std::collections::BTreeMap;
use std::sync::Mutex;
use std::time::Duration;
use swoop_core::cloud::{Cloud, SessionStore, unix_now};
use swoop_core::cosmetics::{self, Bundled, Catalog, Locker, Remote, Slot, tebex};
use swoop_core::{Account, AccountStore};
use tauri::State;
use tauri::async_runtime::JoinHandle;

/// Equip and unequip read, change and save the locker; one at a time.
static LOCKER: Mutex<()> = Mutex::new(());

/// How much longer a launch that's ready to go waits for the service before using the last copy.
const LAUNCH_WAIT: Duration = Duration::from_millis(400);

/// The player the Locker dresses: the launcher's active account, or the offline name. An
/// instance with its own account wears what that account has equipped.
fn player(state: &AppState) -> (String, String) {
    let settings = load_settings(&state.dirs);
    if let Some(name) = &settings.active_account
        && let Ok(store) = AccountStore::load_from(&AccountStore::path(&state.dirs))
        && let Some(saved) = store.find(name)
    {
        return (saved.name.clone(), saved.uuid.clone());
    }
    let acc = Account::offline(settings.offline_name.trim());
    (acc.name, acc.uuid)
}

/// The active player's UUID (no dashes) when they're signed in to Swoop.
fn signed_in(state: &AppState) -> Option<String> {
    let settings = load_settings(&state.dirs);
    settings.active_account.as_ref()?;
    let (_, uuid) = player(state);
    let key = cosmetics::player_key(&uuid).ok()?;
    SessionStore::load_from(&SessionStore::path(&state.dirs))
        .ok()?
        .get(&key, unix_now())?;
    Some(key)
}

#[derive(Serialize)]
pub struct LockerView {
    /// Sample items and Coins, not bought.
    sample: bool,
    /// "service" (signed in to Swoop) or "sample" (the local locker).
    source: &'static str,
    coins: u64,
    /// Owned item ids, bundles opened up, in catalog order.
    owned: Vec<String>,
    /// What the current player wears, by slot.
    equipped: BTreeMap<Slot, String>,
    player: String,
    /// UUID without dashes.
    uuid: String,
}

fn view(state: &AppState, catalog: &Catalog, locker: &Locker) -> LockerView {
    let (name, uuid) = player(state);
    LockerView {
        sample: locker.sample,
        source: "sample",
        coins: locker.coins,
        owned: locker
            .owned_items(catalog)
            .into_iter()
            .map(|i| i.id.clone())
            .collect(),
        equipped: locker.equipped_for(catalog, &uuid),
        player: name,
        uuid: cosmetics::player_key(&uuid).unwrap_or(uuid),
    }
}

fn remote_view(state: &AppState, catalog: &Catalog, remote: &Remote) -> LockerView {
    let (name, uuid) = player(state);
    let owned = remote.owned_ids();
    LockerView {
        sample: false,
        source: "service",
        coins: 0,
        // Catalog order first, then anything this build's catalog doesn't know.
        owned: catalog
            .items
            .iter()
            .filter(|i| owned.contains(&i.id))
            .map(|i| i.id.clone())
            .chain(
                owned
                    .iter()
                    .filter(|id| catalog.item(id).is_none())
                    .cloned(),
            )
            .collect(),
        equipped: remote.wearable(catalog),
        player: name,
        uuid: cosmetics::player_key(&uuid).unwrap_or(uuid),
    }
}

#[tauri::command]
pub fn cosmetics_catalog() -> Catalog {
    cosmetics::bundled()
}

#[tauri::command]
pub async fn cosmetics_locker(state: State<'_, AppState>) -> Res<LockerView> {
    locker(&state).await.map_err(CloudError::into_message)
}

async fn locker(state: &AppState) -> CloudRes<LockerView> {
    let catalog = cosmetics::bundled();
    let Some(uuid) = signed_in(state) else {
        let locker = Locker::load(&state.dirs, &catalog);
        return Ok(view(state, &catalog, &locker));
    };
    let tok = token(state, &uuid)?;
    let synced = cosmetics::sync(&Cloud::new(&state.net), &state.dirs, &tok, &uuid)
        .await
        .map_err(cloud_err);
    let remote = match forget_if_signed_out(state, &uuid, synced) {
        Ok(r) => r,
        // Offline or the service is down: the last copy, else the sample locker.
        Err(e) if e.code() != "signed_out" => match Remote::load(&state.dirs, &uuid) {
            Some(r) => r,
            None => return Err(e),
        },
        Err(_) => {
            let locker = Locker::load(&state.dirs, &catalog);
            return Ok(view(state, &catalog, &locker));
        }
    };
    Ok(remote_view(state, &catalog, &remote))
}

#[tauri::command]
pub async fn cosmetics_equip(state: State<'_, AppState>, item: String) -> Res<LockerView> {
    equip(&state, &item).await.map_err(CloudError::into_message)
}

async fn equip(state: &AppState, item: &str) -> CloudRes<LockerView> {
    let catalog = cosmetics::bundled();
    if let Some(uuid) = signed_in(state) {
        let tok = token(state, &uuid)?;
        let cloud = Cloud::new(&state.net);
        let r = cloud.equip(&tok, item).await.map_err(cloud_err);
        let equipped = forget_if_signed_out(state, &uuid, r)?;
        let remote = cosmetics::set_equipped(&cloud, &state.dirs, &uuid, equipped)
            .await
            .map_err(cloud_err)?;
        return Ok(remote_view(state, &catalog, &remote));
    }
    let _guard = LOCKER.lock().unwrap_or_else(|e| e.into_inner());
    let mut locker = Locker::load(&state.dirs, &catalog);
    let (_, uuid) = player(state);
    locker.equip(&catalog, &uuid, item).map_err(cloud_err)?;
    locker.save(&state.dirs).map_err(cloud_err)?;
    Ok(view(state, &catalog, &locker))
}

#[tauri::command]
pub async fn cosmetics_unequip(state: State<'_, AppState>, slot: Slot) -> Res<LockerView> {
    unequip(&state, slot)
        .await
        .map_err(CloudError::into_message)
}

async fn unequip(state: &AppState, slot: Slot) -> CloudRes<LockerView> {
    let catalog = cosmetics::bundled();
    if let Some(uuid) = signed_in(state) {
        let tok = token(state, &uuid)?;
        let cloud = Cloud::new(&state.net);
        let r = cloud.unequip(&tok, slot).await.map_err(cloud_err);
        let equipped = forget_if_signed_out(state, &uuid, r)?;
        let remote = cosmetics::set_equipped(&cloud, &state.dirs, &uuid, equipped)
            .await
            .map_err(cloud_err)?;
        return Ok(remote_view(state, &catalog, &remote));
    }
    let _guard = LOCKER.lock().unwrap_or_else(|e| e.into_inner());
    let mut locker = Locker::load(&state.dirs, &catalog);
    let (_, uuid) = player(state);
    locker.unequip(&uuid, slot).map_err(cloud_err)?;
    locker.save(&state.dirs).map_err(cloud_err)?;
    Ok(view(state, &catalog, &locker))
}

/// Before a launch with a Microsoft account signed in to Swoop: bring what it wears up to
/// date, while the rest of the launch goes on. Never an error: offline, the last copy is used.
pub(crate) fn sync_for_launch(state: &AppState, uuid: &str) -> Option<JoinHandle<()>> {
    let uuid = cosmetics::player_key(uuid).ok()?;
    let sessions = SessionStore::load(&state.dirs).ok()?;
    let tok = sessions.get(&uuid, unix_now())?.token.clone();
    let (net, dirs) = (state.net.clone(), state.dirs.clone());
    Some(tauri::async_runtime::spawn(async move {
        if let Err(e) = cosmetics::sync(&Cloud::new(&net), &dirs, &tok, &uuid).await {
            eprintln!("cosmetics: couldn't sync before launch: {e:#}");
        }
    }))
}

/// Give the sync a moment to finish. A slow one goes on by itself, for the next launch.
pub(crate) async fn wait_for_sync(sync: Option<JoinHandle<()>>) {
    if let Some(sync) = sync {
        let _ = tokio::time::timeout(LAUNCH_WAIT, sync).await;
    }
}

/// "Show me as a Swoop user": whether other players' games show your Swoop badge.
#[tauri::command]
pub async fn swoop_badge(state: State<'_, AppState>, uuid: String) -> CloudRes<bool> {
    let tok = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .show_badge(&tok)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub async fn set_swoop_badge(
    state: State<'_, AppState>,
    uuid: String,
    show: bool,
) -> CloudRes<bool> {
    let tok = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .set_show_badge(&tok, show)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

/// An item's texture (capes, wings) as a `data:` URL for the 3D preview; null when it has none.
/// Items only the service has use the downloaded copy.
#[tauri::command]
pub fn cosmetics_texture(state: State<'_, AppState>, item: String) -> Option<String> {
    cosmetics::texture(&cosmetics::bundled(), &Bundled, &item)
        .or_else(|| {
            let uuid = signed_in(&state)?;
            Remote::load(&state.dirs, &uuid)?.cached_texture(&state.dirs, &item)
        })
        .map(|b| swoop_core::skins::data_url(&b))
}

/// Starts buying an item or coin pack. Without a Tebex token this is "The store isn't set up
/// yet."; while the catalog is sample data, nothing is for sale. Requests are only built here
/// (swoop_core::cosmetics::tebex); none is sent.
#[tauri::command]
pub fn cosmetics_checkout(state: State<'_, AppState>, item: String) -> Res<String> {
    let cfg = tebex::Config::load(&state.dirs);
    let catalog = cosmetics::bundled();
    let (username, uuid) = player(&state);
    let buyer = tebex::Buyer {
        username,
        uuid: cosmetics::player_key(&uuid).map_err(err)?,
    };
    tebex::checkout(&cfg, &catalog, &item, &buyer).map_err(err)?;
    if catalog.sample {
        return Err("Preview: nothing is for sale yet.".into());
    }
    Err("Checkout isn't switched on in this build yet.".into())
}
