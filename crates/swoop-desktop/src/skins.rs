//! The Wardrobe: the skin library, the signed-in account's skin and capes, and offline skins.
//! The logic is in `swoop_core::skins`; images cross to the web view as `data:` URLs, so the
//! 3D viewer never loads anything cross-origin.

use crate::{AppState, Res, err, load_settings};
use serde::Serialize;
use swoop_core::auth::Account;
use swoop_core::msa;
use swoop_core::skins::{self, Library, SkinEntry, Variant};
use tauri::State;

#[derive(Serialize)]
pub struct LibraryView {
    skins: Vec<SkinEntry>,
    selected: Option<String>,
}

impl From<Library> for LibraryView {
    fn from(l: Library) -> Self {
        LibraryView {
            skins: l.skins,
            selected: l.selected,
        }
    }
}

#[tauri::command]
pub fn skins_list(state: State<'_, AppState>) -> LibraryView {
    skins::load(&state.dirs).into()
}

/// A saved skin's image as a `data:` URL.
#[tauri::command]
pub fn skins_image(state: State<'_, AppState>, id: String) -> Res<String> {
    skins::read_png(&state.dirs, &id)
        .map(|b| skins::data_url(&b))
        .map_err(err)
}

fn guess_variant(variant: Option<Variant>, png: &[u8]) -> Variant {
    variant.unwrap_or(if skins::looks_slim(png) {
        Variant::Slim
    } else {
        Variant::Classic
    })
}

#[derive(serde::Deserialize)]
pub struct AddBytes {
    name: String,
    variant: Option<Variant>,
    source: Option<String>,
}

/// A skin image as the raw request body (raw.rs), with its name and model.
#[tauri::command]
pub fn skins_add_bytes(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Res<SkinEntry> {
    let (
        bytes,
        AddBytes {
            name,
            variant,
            source,
        },
    ) = crate::raw::file(&request)?;
    let variant = guess_variant(variant, bytes);
    skins::add(
        &state.dirs,
        bytes,
        &name,
        variant,
        source.as_deref().unwrap_or("file"),
    )
    .map_err(err)
}

/// A dropped or picked file (Tauri hands over paths for drag and drop).
#[tauri::command]
pub fn skins_add_path(state: State<'_, AppState>, path: String) -> Res<SkinEntry> {
    let bytes = std::fs::read(&path).map_err(|e| format!("Couldn't read that file: {e}"))?;
    let name = std::path::Path::new(&path)
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Skin".into());
    let variant = guess_variant(None, &bytes);
    skins::add(&state.dirs, &bytes, &name, variant, "file").map_err(err)
}

#[tauri::command]
pub async fn skins_add_username(state: State<'_, AppState>, username: String) -> Res<SkinEntry> {
    let (png, variant, name) = skins::fetch_by_username(&state.net, &username)
        .await
        .map_err(err)?;
    skins::add(&state.dirs, &png, &name, variant, "username").map_err(err)
}

/// A player's skin by name, to look at before saving it (64×64, old skins converted).
#[derive(Serialize)]
pub struct PlayerSkin {
    name: String,
    variant: Variant,
    /// A data: URL.
    skin: String,
}

#[tauri::command]
pub async fn skins_lookup(state: State<'_, AppState>, username: String) -> Res<PlayerSkin> {
    let (png, variant, name) = skins::fetch_by_username(&state.net, &username)
        .await
        .map_err(err)?;
    let png = skins::normalize(&png).map_err(err)?;
    Ok(PlayerSkin {
        name,
        variant,
        skin: skins::data_url(&png),
    })
}

/// Steve or Alex as a starting point for the editor, fetched from Mojang's texture server
/// (never shipped with Swoop).
#[tauri::command]
pub async fn skins_template(state: State<'_, AppState>, variant: Variant) -> Res<String> {
    let url = match variant {
        Variant::Slim => skins::ALEX_URL,
        Variant::Classic => skins::STEVE_URL,
    };
    let png = state.net.bytes(url).await.map_err(err)?;
    let png = skins::normalize(&png).map_err(err)?;
    Ok(skins::data_url(&png))
}

#[derive(serde::Deserialize)]
pub struct Update {
    id: String,
    name: Option<String>,
    variant: Option<Variant>,
}

/// Generic save for anything that edits a skin: name, model and/or a new image. A new
/// image comes as the raw request body (raw.rs); without one it's a plain call.
#[tauri::command]
pub fn skins_update(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Res<SkinEntry> {
    let (bytes, Update { id, name, variant }) = crate::raw::read(&request)?;
    skins::update(&state.dirs, &id, name.as_deref(), variant, bytes).map_err(err)
}

#[tauri::command]
pub fn skins_delete(state: State<'_, AppState>, id: String) -> Res<()> {
    skins::delete(&state.dirs, &id).map_err(err)
}

/// The skin worn offline (only you see it); `None` for the default.
#[tauri::command]
pub fn skins_select(state: State<'_, AppState>, id: Option<String>) -> Res<()> {
    skins::select(&state.dirs, id.as_deref()).map_err(err)
}

#[derive(Serialize)]
pub struct CapeView {
    id: String,
    name: String,
    image: Option<String>,
    active: bool,
}

#[derive(Serialize)]
pub struct AccountSkin {
    /// "msa" or "offline".
    kind: &'static str,
    name: String,
    uuid: String,
    skin: Option<String>,
    variant: Variant,
    capes: Vec<CapeView>,
    /// Shown instead of the account's skin when something went wrong (still usable offline).
    error: Option<String>,
}

async fn download(state: &AppState, url: &str) -> Option<String> {
    state.net.bytes(url).await.ok().map(|b| skins::data_url(&b))
}

async fn default_skin(state: &AppState, uuid: &str) -> (Option<String>, Variant) {
    let slim = skins::default_is_slim(uuid);
    let url = if slim {
        skins::ALEX_URL
    } else {
        skins::STEVE_URL
    };
    (
        download(state, url).await,
        if slim {
            Variant::Slim
        } else {
            Variant::Classic
        },
    )
}

async fn msa_account(state: &AppState) -> Res<Option<Account>> {
    let settings = load_settings(&state.dirs);
    match &settings.active_account {
        Some(name) => msa::login_saved(&state.net, &state.dirs, name)
            .await
            .map(Some)
            .map_err(err),
        None => Ok(None),
    }
}

/// What the player looks like right now: the Microsoft account's skin and capes, or the
/// offline skin (the selected one from the library, else vanilla's default for the UUID).
#[tauri::command]
pub async fn skins_account(state: State<'_, AppState>) -> Res<AccountSkin> {
    let settings = load_settings(&state.dirs);
    if settings.active_account.is_some() {
        match msa_account(&state).await {
            Ok(Some(acc)) => match skins::services_profile(&state.net, &acc.access_token).await {
                Ok(profile) => {
                    let active = profile.skins.iter().find(|s| s.state == "ACTIVE");
                    let (skin, variant) = match active {
                        Some(s) => (
                            download(&state, &s.url).await,
                            if s.variant
                                .as_deref()
                                .is_some_and(|v| v.eq_ignore_ascii_case("slim"))
                            {
                                Variant::Slim
                            } else {
                                Variant::Classic
                            },
                        ),
                        None => default_skin(&state, &acc.uuid).await,
                    };
                    let mut capes = Vec::new();
                    for c in &profile.capes {
                        capes.push(CapeView {
                            id: c.id.clone(),
                            name: c.alias.clone().unwrap_or_else(|| "Cape".into()),
                            image: download(&state, &c.url).await,
                            active: c.state == "ACTIVE",
                        });
                    }
                    return Ok(AccountSkin {
                        kind: "msa",
                        name: profile.name,
                        uuid: acc.uuid,
                        skin,
                        variant,
                        capes,
                        error: None,
                    });
                }
                Err(e) => {
                    let (skin, variant) = default_skin(&state, &acc.uuid).await;
                    return Ok(AccountSkin {
                        kind: "msa",
                        name: acc.name,
                        uuid: acc.uuid,
                        skin,
                        variant,
                        capes: Vec::new(),
                        error: Some(e.to_string()),
                    });
                }
            },
            Ok(None) => {}
            Err(e) => {
                return Ok(AccountSkin {
                    kind: "msa",
                    name: settings.active_account.clone().unwrap_or_default(),
                    uuid: String::new(),
                    skin: None,
                    variant: Variant::Classic,
                    capes: Vec::new(),
                    error: Some(e),
                });
            }
        }
    }
    let acc = Account::offline(settings.offline_name.trim());
    let lib = skins::load(&state.dirs);
    let selected = lib
        .selected
        .as_deref()
        .and_then(|id| lib.skins.iter().find(|s| s.id == id));
    let (skin, variant) = match selected {
        Some(s) => (
            skins::read_png(&state.dirs, &s.id)
                .ok()
                .map(|b| skins::data_url(&b)),
            s.variant,
        ),
        None => default_skin(&state, &acc.uuid).await,
    };
    Ok(AccountSkin {
        kind: "offline",
        name: acc.name,
        uuid: acc.uuid,
        skin,
        variant,
        capes: Vec::new(),
        error: None,
    })
}

/// Wear a saved skin: uploads it to a Microsoft account, or selects it for offline play.
#[tauri::command]
pub async fn skins_apply(state: State<'_, AppState>, id: String) -> Res<&'static str> {
    let lib = skins::load(&state.dirs);
    let entry = lib
        .skins
        .iter()
        .find(|s| s.id == id)
        .ok_or("That skin isn't in your library")?;
    match msa_account(&state).await? {
        Some(acc) => {
            let png = skins::read_png(&state.dirs, &id).map_err(err)?;
            let req = skins::upload_skin_request(&png, entry.variant, &skins::boundary());
            skins::send(&state.net, &acc.access_token, req)
                .await
                .map_err(err)?;
            Ok("account")
        }
        None => {
            skins::select(&state.dirs, Some(&id)).map_err(err)?;
            Ok("offline")
        }
    }
}

/// Back to the default skin (Microsoft: resets the account's skin; offline: clears the selection).
#[tauri::command]
pub async fn skins_reset(state: State<'_, AppState>) -> Res<()> {
    match msa_account(&state).await? {
        Some(acc) => skins::send(&state.net, &acc.access_token, skins::reset_skin_request())
            .await
            .map(|_| ())
            .map_err(err),
        None => skins::select(&state.dirs, None).map_err(err),
    }
}

#[tauri::command]
pub async fn skins_set_cape(state: State<'_, AppState>, cape: Option<String>) -> Res<()> {
    let acc = msa_account(&state)
        .await?
        .ok_or("Sign in with Microsoft to wear a cape")?;
    skins::send(
        &state.net,
        &acc.access_token,
        skins::set_cape_request(cape.as_deref()),
    )
    .await
    .map(|_| ())
    .map_err(err)
}

#[derive(serde::Deserialize)]
pub struct Picture {
    name: Option<String>,
}

/// Saves a picture of the 3D model into the Downloads folder and shows it in the file manager.
/// The PNG comes as the raw request body (raw.rs).
#[tauri::command]
pub fn skins_save_picture(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Res<String> {
    let (bytes, Picture { name }) = crate::raw::file(&request)?;
    use tauri::Manager;
    use tauri_plugin_opener::OpenerExt;
    if !bytes.starts_with(b"\x89PNG") {
        return Err("That isn't a PNG".into());
    }
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    let stem = file_stem(name.as_deref());
    let mut path = dir.join(format!("{stem}.png"));
    let mut n = 2;
    while path.exists() {
        path = dir.join(format!("{stem}-{n}.png"));
        n += 1;
    }
    std::fs::write(&path, bytes).map_err(|e| format!("Couldn't save the picture: {e}"))?;
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(path.display().to_string())
}

/// A safe file name from a skin's name ("Swoop knight!" → "swoop-knight"), or "swoop-player".
fn file_stem(name: Option<&str>) -> String {
    let stem: String = name
        .unwrap_or("")
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect::<String>()
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    let stem: String = stem.chars().take(40).collect();
    if stem.is_empty() {
        "swoop-player".into()
    } else {
        stem
    }
}

#[cfg(test)]
mod file_name_tests {
    #[test]
    fn stems() {
        assert_eq!(super::file_stem(Some("Swoop knight!")), "swoop-knight");
        assert_eq!(super::file_stem(Some("../../etc/passwd")), "etc-passwd");
        assert_eq!(super::file_stem(Some("   ")), "swoop-player");
        assert_eq!(super::file_stem(None), "swoop-player");
    }
}
