//! Swoop's online services (swoop_core::cloud): signing a saved Microsoft account in to
//! Swoop's API, and the community skin gallery. Session tokens stay in Rust
//! (`$SWOOP_HOME/cloud.json`); the web view only ever sees who is signed in. TS types are in
//! web/apps/app/src/lib/cloud.ts.

use crate::{AppState, Res, err};
use base64::Engine;
use serde::Serialize;
use swoop_core::cloud::{
    ApiError, Cloud, CloudUser, LikeState, NewSkin, SessionStore, Skin, SkinPage, SkinQuery,
    unix_now,
};
use swoop_core::cosmetics::Remote;
use swoop_core::{AccountStore, msa, settings};
use tauri::State;

/// An error the UI can act on: `code` is the API's (`duplicate`, `rate_limited`, …), or
/// `signed_out` when the account has no session; `skinId` names the skin already in the
/// gallery for a duplicate.
#[derive(Debug, Serialize)]
pub(crate) struct CloudError {
    code: String,
    message: String,
    #[serde(rename = "skinId", skip_serializing_if = "Option::is_none")]
    skin_id: Option<String>,
    #[serde(rename = "retryAfter", skip_serializing_if = "Option::is_none")]
    retry_after: Option<u64>,
}

pub(crate) type CloudRes<T> = Result<T, CloudError>;

impl CloudError {
    pub(crate) fn code(&self) -> &str {
        &self.code
    }

    /// For commands whose errors are plain sentences.
    pub(crate) fn into_message(self) -> String {
        self.message
    }
}

pub(crate) fn cloud_err(e: anyhow::Error) -> CloudError {
    match e.downcast_ref::<ApiError>() {
        Some(a) => CloudError {
            code: if a.status == 401 {
                "signed_out".into()
            } else {
                a.code.clone()
            },
            message: a.message.clone(),
            skin_id: a.skin_id.clone(),
            retry_after: a.retry_after,
        },
        None => CloudError {
            code: "error".into(),
            message: err(e),
            skin_id: None,
            retry_after: None,
        },
    }
}

pub(crate) fn signed_out() -> CloudError {
    CloudError {
        code: "signed_out".into(),
        message: "Sign in to Swoop with your Microsoft account first.".into(),
        skin_id: None,
        retry_after: None,
    }
}

/// The stored token for `uuid`, if it hasn't expired.
pub(crate) fn token(state: &AppState, uuid: &str) -> CloudRes<String> {
    let store = SessionStore::load(&state.dirs).map_err(cloud_err)?;
    store
        .get(uuid, unix_now())
        .map(|s| s.token.clone())
        .ok_or_else(signed_out)
}

fn maybe_token(state: &AppState, uuid: Option<&str>) -> Option<String> {
    let uuid = uuid?;
    SessionStore::load(&state.dirs)
        .ok()?
        .get(uuid, unix_now())
        .map(|s| s.token.clone())
}

/// A 401 means the session is gone on the server: forget it here too.
pub(crate) fn forget_if_signed_out<T>(state: &AppState, uuid: &str, r: CloudRes<T>) -> CloudRes<T> {
    if let Err(e) = &r
        && e.code == "signed_out"
    {
        let _ = SessionStore::update(&state.dirs, |s| s.remove(uuid));
    }
    r
}

/// Signs a saved Microsoft account (by name or UUID) in to Swoop's API: refreshes its
/// Minecraft login, proves it to Mojang, and stores Swoop's session.
#[tauri::command]
pub async fn cloud_sign_in(state: State<'_, AppState>, account: String) -> CloudRes<CloudUser> {
    let saved = AccountStore::load(&state.dirs)
        .map_err(cloud_err)?
        .find(&account)
        .cloned()
        .ok_or_else(|| CloudError {
            code: "no_account".into(),
            message: "Sign in with Microsoft in Settings first.".into(),
            skin_id: None,
            retry_after: None,
        })?;
    start_session(&state, &saved.name).await
}

async fn start_session(state: &AppState, name: &str) -> CloudRes<CloudUser> {
    let mc = msa::login_saved(&state.net, &state.dirs, name)
        .await
        .map_err(cloud_err)?;
    let session = Cloud::new(&state.net)
        .sign_in(&mc)
        .await
        .map_err(cloud_err)?;
    let user = CloudUser::from(&session);
    SessionStore::update(&state.dirs, |s| s.put(session)).map_err(cloud_err)?;
    Ok(user)
}

/// A session is renewed once it has this long left, in seconds.
const RENEW_BEFORE: u64 = 7 * 86_400;

/// Sessions last 30 days: keeps the active account signed in to Swoop when its session is
/// about to run out, or has. An account with no session (never signed in, signed out, or its
/// Swoop account deleted) stays that way. True when a new session was started.
#[tauri::command]
pub async fn cloud_renew(state: State<'_, AppState>) -> CloudRes<bool> {
    let active = settings::load(&state.dirs).active_account;
    let Some(saved) =
        active.and_then(|name| AccountStore::load(&state.dirs).ok()?.find(&name).cloned())
    else {
        return Ok(false);
    };
    let store = SessionStore::load(&state.dirs).map_err(cloud_err)?;
    let due = store.sessions.iter().any(|s| {
        s.uuid == saved.uuid.replace('-', "").to_lowercase() && renews(s.expires_at, unix_now())
    });
    if !due {
        return Ok(false);
    }
    start_session(&state, &saved.name).await.map(|_| true)
}

fn renews(expires_at: u64, now: u64) -> bool {
    expires_at < now + RENEW_BEFORE
}

/// Who's signed in to Swoop's API on this computer (from the stored sessions; no network).
#[tauri::command(async)]
pub fn cloud_sessions(state: State<'_, AppState>) -> Res<Vec<CloudUser>> {
    let store = SessionStore::load(&state.dirs).map_err(err)?;
    let now = unix_now();
    Ok(store
        .sessions
        .iter()
        .filter(|s| s.expires_at > now)
        .map(CloudUser::from)
        .collect())
}

#[tauri::command]
pub async fn cloud_sign_out(state: State<'_, AppState>, uuid: String) -> Res<()> {
    let session = SessionStore::update(&state.dirs, |s| s.remove(&uuid)).map_err(err)?;
    if let Some(session) = session {
        // Best effort: the local copy is gone either way.
        let _ = Cloud::new(&state.net).sign_out(&session.token).await;
    }
    Ok(())
}

/// Deletes the player's Swoop account for good, then forgets its session here. When it fails
/// they stay signed in and can try again.
#[tauri::command]
pub async fn cloud_delete_account(state: State<'_, AppState>, uuid: String) -> CloudRes<()> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .delete_account(&token)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)?;
    Remote::forget(&state.dirs, &uuid);
    SessionStore::update(&state.dirs, |s| s.remove(&uuid)).map_err(cloud_err)?;
    Ok(())
}

/// A page of the gallery. With `uuid`, signed in as that account (adds `liked`).
#[tauri::command]
pub async fn cloud_skins(
    state: State<'_, AppState>,
    query: SkinQuery,
    uuid: Option<String>,
) -> CloudRes<SkinPage> {
    let token = maybe_token(&state, uuid.as_deref());
    Cloud::new(&state.net)
        .skins(&query, token.as_deref())
        .await
        .map_err(cloud_err)
}

#[tauri::command]
pub async fn cloud_skin(
    state: State<'_, AppState>,
    id: String,
    uuid: Option<String>,
) -> CloudRes<Skin> {
    let token = maybe_token(&state, uuid.as_deref());
    Cloud::new(&state.net)
        .skin(&id, token.as_deref())
        .await
        .map_err(cloud_err)
}

#[tauri::command]
pub async fn cloud_my_skins(state: State<'_, AppState>, uuid: String) -> CloudRes<Vec<Skin>> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .my_skins(&token)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

/// Shares a skin. `png` is the PNG file as base64.
#[tauri::command]
pub async fn cloud_upload_skin(
    state: State<'_, AppState>,
    uuid: String,
    name: String,
    model: String,
    tags: Vec<String>,
    png: String,
) -> CloudRes<Skin> {
    let token = token(&state, &uuid)?;
    let png = base64::engine::general_purpose::STANDARD
        .decode(png.trim())
        .map_err(|_| CloudError {
            code: "invalid_skin".into(),
            message: "That isn't a PNG.".into(),
            skin_id: None,
            retry_after: None,
        })?;
    let r = Cloud::new(&state.net)
        .upload(
            &token,
            &NewSkin {
                name,
                model,
                tags,
                png,
            },
        )
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub async fn cloud_like_skin(
    state: State<'_, AppState>,
    uuid: String,
    id: String,
    liked: bool,
) -> CloudRes<LikeState> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .set_like(&token, &id, liked)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub async fn cloud_report_skin(
    state: State<'_, AppState>,
    uuid: String,
    id: String,
    reason: String,
) -> CloudRes<()> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .report(&token, &id, &reason)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub async fn cloud_delete_skin(
    state: State<'_, AppState>,
    uuid: String,
    id: String,
) -> CloudRes<()> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .delete(&token, &id)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

/// Counts a download and returns the skin's PNG as base64 (to save into the skin library).
#[tauri::command]
pub async fn cloud_download_skin(
    state: State<'_, AppState>,
    id: String,
    uuid: Option<String>,
) -> CloudRes<String> {
    let token = maybe_token(&state, uuid.as_deref());
    let bytes = Cloud::new(&state.net)
        .download(&id, token.as_deref())
        .await
        .map_err(cloud_err)?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sessions_renew_in_their_last_week_and_after() {
        let now = 1_800_000_000;
        assert!(!renews(now + 30 * 86_400, now));
        assert!(renews(now + 86_400, now));
        assert!(renews(now - 86_400, now));
    }

    #[test]
    fn api_errors_keep_their_code_and_skin() {
        let e = cloud_err(
            ApiError {
                status: 409,
                code: "duplicate".into(),
                message: "Already there.".into(),
                skin_id: Some("skn_1".into()),
                retry_after: None,
            }
            .into(),
        );
        assert_eq!(
            (e.code.as_str(), e.skin_id.as_deref()),
            ("duplicate", Some("skn_1"))
        );
        let gone = cloud_err(
            ApiError {
                status: 401,
                code: "unauthorized".into(),
                message: "Sign in again.".into(),
                skin_id: None,
                retry_after: None,
            }
            .into(),
        );
        assert_eq!(gone.code, "signed_out");
        assert_eq!(cloud_err(anyhow::anyhow!("network")).code, "error");
    }
}
