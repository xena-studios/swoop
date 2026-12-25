//! The Store and the Wardrobe's cosmetics (docs/cosmetics.md): the catalog, what the current
//! player owns and wears, and buying. The logic is in `swoop_core::cosmetics`.
//!
//! It all belongs to a Microsoft account signed in to Swoop: the API says what it owns, and a
//! copy is kept for offline launches. Everyone else owns nothing. Paying happens in the
//! browser, on PayNow's page; the web view asks for what's owned until the item arrives.

use crate::cloud::{CloudError, CloudRes, cloud_err, forget_if_signed_out, signed_out, token};
use crate::{AppState, Res, load_settings};
use serde::Serialize;
use std::collections::BTreeMap;
use std::time::Duration;
use swoop_core::cloud::{Cloud, SessionStore, unix_now};
use swoop_core::cosmetics::{self, Bundled, Catalog, Purchase, Remote, Slot};
use swoop_core::{Account, AccountStore};
use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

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
    /// The player uses a Microsoft account, which buying needs.
    microsoft: bool,
    /// That account is signed in to Swoop. When it isn't, nothing is known to be owned.
    signed_in: bool,
    coins: u64,
    /// Owned item ids, bundles opened up, in catalog order.
    owned: Vec<String>,
    /// What the current player wears, by slot.
    equipped: BTreeMap<Slot, String>,
    player: String,
    /// UUID without dashes.
    uuid: String,
}

/// What the current player has; `remote` is None when they aren't signed in to Swoop.
fn view(state: &AppState, remote: Option<&Remote>) -> LockerView {
    let catalog = cosmetics::bundled();
    let (name, uuid) = player(state);
    let owned = remote.map(Remote::owned_ids).unwrap_or_default();
    LockerView {
        microsoft: load_settings(&state.dirs).active_account.is_some(),
        signed_in: remote.is_some(),
        coins: remote.map_or(0, |r| r.mine.coins),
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
        equipped: remote.map(|r| r.wearable(&catalog)).unwrap_or_default(),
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
    let Some(uuid) = signed_in(state) else {
        return Ok(view(state, None));
    };
    let tok = token(state, &uuid)?;
    let synced = cosmetics::sync(&Cloud::new(&state.net), &state.dirs, &tok, &uuid)
        .await
        .map_err(cloud_err);
    match forget_if_signed_out(state, &uuid, synced) {
        Ok(r) => Ok(view(state, Some(&r))),
        Err(e) if e.code() == "signed_out" => Ok(view(state, None)),
        // Offline or the service is down: the last copy.
        Err(e) => match Remote::load(&state.dirs, &uuid) {
            Some(r) => Ok(view(state, Some(&r))),
            None => Err(e),
        },
    }
}

/// The signed-in player's UUID and token, for a call that needs them.
fn session(state: &AppState) -> CloudRes<(String, String)> {
    let uuid = signed_in(state).ok_or_else(signed_out)?;
    let tok = token(state, &uuid)?;
    Ok((uuid, tok))
}

#[tauri::command]
pub async fn cosmetics_equip(state: State<'_, AppState>, item: String) -> Res<LockerView> {
    equip(&state, &item).await.map_err(CloudError::into_message)
}

async fn equip(state: &AppState, item: &str) -> CloudRes<LockerView> {
    let (uuid, tok) = session(state)?;
    let cloud = Cloud::new(&state.net);
    let r = cloud.equip(&tok, item).await.map_err(cloud_err);
    let equipped = forget_if_signed_out(state, &uuid, r)?;
    wearing(state, &cloud, &uuid, equipped).await
}

#[tauri::command]
pub async fn cosmetics_unequip(state: State<'_, AppState>, slot: Slot) -> Res<LockerView> {
    unequip(&state, slot)
        .await
        .map_err(CloudError::into_message)
}

async fn unequip(state: &AppState, slot: Slot) -> CloudRes<LockerView> {
    let (uuid, tok) = session(state)?;
    let cloud = Cloud::new(&state.net);
    let r = cloud.unequip(&tok, slot).await.map_err(cloud_err);
    let equipped = forget_if_signed_out(state, &uuid, r)?;
    wearing(state, &cloud, &uuid, equipped).await
}

/// Keeps a new equipped set and shows it.
async fn wearing(
    state: &AppState,
    cloud: &Cloud,
    uuid: &str,
    equipped: BTreeMap<Slot, String>,
) -> CloudRes<LockerView> {
    let remote = cosmetics::set_equipped(cloud, &state.dirs, uuid, equipped)
        .await
        .map_err(cloud_err)?;
    Ok(view(state, Some(&remote)))
}

/// Opens the browser on PayNow's checkout for an item or a pack of Coins. It's the player's
/// once PayNow says it's paid.
#[tauri::command]
pub async fn cosmetics_checkout(
    app: AppHandle,
    state: State<'_, AppState>,
    what: Purchase,
) -> Res<()> {
    let url = checkout(&state, &what)
        .await
        .map_err(CloudError::into_message)?;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("Couldn't open your browser: {e}"))
}

async fn checkout(state: &AppState, what: &Purchase) -> CloudRes<String> {
    let (uuid, tok) = session(state)?;
    let r = Cloud::new(&state.net)
        .checkout(&tok, what)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(state, &uuid, r)
}

/// Buys an item with the player's Coins.
#[tauri::command]
pub async fn cosmetics_buy(state: State<'_, AppState>, item: String) -> Res<LockerView> {
    buy(&state, &item).await.map_err(CloudError::into_message)
}

async fn buy(state: &AppState, item: &str) -> CloudRes<LockerView> {
    let (uuid, tok) = session(state)?;
    let cloud = Cloud::new(&state.net);
    let r = cloud.buy_with_coins(&tok, item).await.map_err(cloud_err);
    let mine = forget_if_signed_out(state, &uuid, r)?;
    let remote = cosmetics::set_mine(&cloud, &state.dirs, &uuid, mine)
        .await
        .map_err(cloud_err)?;
    Ok(view(state, Some(&remote)))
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
#[tauri::command(async)]
pub fn cosmetics_texture(state: State<'_, AppState>, item: String) -> Option<String> {
    cosmetics::texture(&cosmetics::bundled(), &Bundled, &item)
        .or_else(|| {
            let uuid = signed_in(&state)?;
            Remote::load(&state.dirs, &uuid)?.cached_texture(&state.dirs, &item)
        })
        .map(|b| swoop_core::skins::data_url(&b))
}
