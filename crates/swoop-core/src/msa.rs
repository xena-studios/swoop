//! Microsoft account login.
//!
//! Chain: Microsoft OAuth (device code) -> Xbox Live -> XSTS -> Minecraft
//! Services -> profile. The Microsoft refresh token is kept so later launches
//! only need a silent refresh, and the Minecraft token it leads to (good for a day) so that
//! most launches don't even need that. Microsoft rotates refresh tokens, so always save
//! the one returned by [`refresh`].
//!
//! Needs Swoop's Azure application (client) ID in `SWOOP_MSA_CLIENT_ID`, and
//! that app must be approved by Mojang for Minecraft API access.

use crate::auth::{AccountStore, NO_TOKEN, SavedAccount};
use crate::cloud::unix_now;
use crate::secrets::{self, MINECRAFT, SecretStore};
use crate::{Account, Dirs, Net};
use anyhow::{Context, Result, bail, ensure};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::json;
use std::path::Path;
use std::time::{Duration, Instant};

const SCOPE: &str = "XboxLive.signin offline_access";
const DEVICE_CODE_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode";
const TOKEN_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const XBL_URL: &str = "https://user.auth.xboxlive.com/user/authenticate";
const XSTS_URL: &str = "https://xsts.auth.xboxlive.com/xsts/authorize";
const MC_LOGIN_URL: &str = "https://api.minecraftservices.com/authentication/login_with_xbox";
const MC_PROFILE_URL: &str = "https://api.minecraftservices.com/minecraft/profile";
const MC_ENTITLEMENTS_URL: &str = "https://api.minecraftservices.com/entitlements/mcstore";

/// A saved Minecraft token is used while it has this long left, in seconds: enough for a long
/// session, since the game can't renew it. They last 24 hours.
const TIME_TO_PLAY: u64 = 12 * 60 * 60;

/// Microsoft or Minecraft turned the account down: signed out everywhere, a changed password,
/// or no Minecraft. Unlike a server that can't be reached, that ends the saved sign-in.
#[derive(Debug)]
pub struct Refused(String);

impl std::fmt::Display for Refused {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for Refused {}

/// Whether `e` means there was no answer at all (no connection), rather than a bad one.
fn no_connection(e: &anyhow::Error) -> bool {
    e.chain()
        .filter_map(|c| c.downcast_ref::<reqwest::Error>())
        .any(|r| {
            r.status().is_none()
                && (r.is_connect() || r.is_timeout() || r.is_request() || r.is_body())
        })
}

/// Swoop's Azure client ID, built in by release builds (`SWOOP_MSA_CLIENT_ID` at compile time).
const BUILT_IN_CLIENT_ID: Option<&str> = option_env!("SWOOP_MSA_CLIENT_ID");

/// The `SWOOP_MSA_CLIENT_ID` environment variable if set (for development), else the built-in ID.
pub fn client_id() -> Result<String> {
    let runtime = std::env::var("SWOOP_MSA_CLIENT_ID").ok();
    match runtime.as_deref().or(BUILT_IN_CLIENT_ID).map(str::trim) {
        Some(id) if !id.is_empty() => Ok(id.to_string()),
        _ => bail!(
            "Microsoft login isn't configured: set SWOOP_MSA_CLIENT_ID to Swoop's \
             Azure application (client) ID"
        ),
    }
}

/// Shown to the user: "go to `verification_uri` and enter `user_code`".
#[derive(Debug, Clone, Deserialize)]
pub struct DeviceCode {
    pub device_code: String,
    pub user_code: String,
    pub verification_uri: String,
    pub expires_in: u64,
    #[serde(default = "default_interval")]
    pub interval: u64,
    pub message: Option<String>,
}

fn default_interval() -> u64 {
    5
}

/// A successful login: the launchable account plus the token to save.
#[derive(Debug, Clone)]
pub struct MsaLogin {
    pub account: Account,
    pub refresh_token: String,
    /// When the account's access token runs out (Unix seconds).
    pub expires: u64,
}

impl MsaLogin {
    pub fn saved(&self) -> SavedAccount {
        SavedAccount {
            name: self.account.name.clone(),
            uuid: self.account.uuid.clone(),
            refresh_token: self.refresh_token.clone(),
        }
    }
}

/// Step 1: ask Microsoft for a code the user enters in their browser.
pub async fn start_device_code(net: &Net) -> Result<DeviceCode> {
    let client_id = client_id()?;
    let res = net
        .client()
        .post(DEVICE_CODE_URL)
        .form(&[("client_id", client_id.as_str()), ("scope", SCOPE)])
        .send()
        .await
        .context("contacting Microsoft login")?;
    let status = res.status().as_u16();
    let body = res.bytes().await?;
    if status != 200 {
        bail!("Microsoft login failed: {}", oauth_error_text(&body));
    }
    Ok(serde_json::from_slice(&body)?)
}

/// Step 2: wait until the user has signed in, then finish the whole chain.
pub async fn finish_device_code(net: &Net, code: &DeviceCode) -> Result<MsaLogin> {
    let client_id = client_id()?;
    let deadline = Instant::now() + Duration::from_secs(code.expires_in);
    let mut interval = code.interval.max(1);
    loop {
        tokio::time::sleep(Duration::from_secs(interval)).await;
        if Instant::now() > deadline {
            bail!("the login code expired; run login again");
        }
        let res = net
            .client()
            .post(TOKEN_URL)
            .form(&[
                ("client_id", client_id.as_str()),
                ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
                ("device_code", code.device_code.as_str()),
            ])
            .send()
            .await
            .context("contacting Microsoft login")?;
        let status = res.status().as_u16();
        let body = res.bytes().await?;
        match classify_token(status, &body) {
            Poll::Done(tokens) => return complete(net, tokens).await,
            Poll::Pending => {}
            Poll::SlowDown => interval += 5,
            Poll::Failed(msg) => bail!("Microsoft login failed: {msg}"),
        }
    }
}

/// Silent re-login from a saved refresh token.
pub async fn refresh(net: &Net, refresh_token: &str) -> Result<MsaLogin> {
    let client_id = client_id()?;
    let res = net
        .client()
        .post(TOKEN_URL)
        .form(&[
            ("client_id", client_id.as_str()),
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh_token),
            ("scope", SCOPE),
        ])
        .send()
        .await
        .context("contacting Microsoft login")?;
    let status = res.status().as_u16();
    let body = res.bytes().await?;
    match classify_token(status, &body) {
        Poll::Done(tokens) => complete(net, tokens).await,
        Poll::Failed(msg) if is_refusal(&body) => {
            Err(Refused(format!("session expired, log in again ({msg})")).into())
        }
        Poll::Failed(msg) => bail!("Microsoft login failed: {msg}"),
        Poll::Pending | Poll::SlowDown => bail!("unexpected response refreshing the login"),
    }
}

/// Save a finished sign-in: the account, its refresh token and its Minecraft token.
pub fn save_login(dirs: &Dirs, login: &MsaLogin) -> Result<()> {
    let secrets = secrets::store(dirs);
    AccountStore::update_with(&AccountStore::path(dirs), &*secrets, |store| {
        store.upsert(login.saved());
        keep_token(&*secrets, login);
    })
}

/// Sign a saved account in to Minecraft: with the token from last time while it's good for a
/// long session, else by refreshing (which saves the rotated tokens).
pub async fn login_saved(net: &Net, dirs: &Dirs, name: &str) -> Result<Account> {
    let secrets = secrets::store(dirs);
    let path = AccountStore::path(dirs);
    login_with(&path, &*secrets, name, unix_now(), |token| async move {
        refresh(net, &token).await
    })
    .await
}

/// The account to start the game with. Like [`login_saved`], but without a connection a saved
/// account still plays, in singleplayer: under its own name and UUID, with no token. An account
/// that was refused, or whose sign-in is gone, doesn't.
pub async fn account_to_play(net: &Net, dirs: &Dirs, name: &str) -> Result<Account> {
    match login_saved(net, dirs, name).await {
        Err(e) if no_connection(&e) => offline_as(&AccountStore::load(dirs)?, name).ok_or(e),
        r => r,
    }
}

fn offline_as(store: &AccountStore, name: &str) -> Option<Account> {
    let saved = store.find(name).filter(|a| !a.refresh_token.is_empty())?;
    Some(account(saved, NO_TOKEN))
}

fn account(saved: &SavedAccount, token: &str) -> Account {
    Account {
        name: saved.name.clone(),
        uuid: saved.uuid.clone(),
        access_token: token.into(),
        user_type: "msa".into(),
    }
}

async fn login_with<F: Future<Output = Result<MsaLogin>>>(
    path: &Path,
    secrets: &dyn SecretStore,
    name: &str,
    now: u64,
    refresh: impl FnOnce(String) -> F,
) -> Result<Account> {
    let store = AccountStore::load_locked(path, secrets)?;
    let saved = store
        .find(name)
        .with_context(|| format!("no saved account named {name}; run `swoop login`"))?;
    ensure!(
        !saved.refresh_token.is_empty(),
        "session expired, log in again"
    );
    let kept = kept_token(secrets, &saved.uuid).filter(|(expires, _)| *expires > now);
    if let Some((expires, token)) = &kept
        && *expires >= now + TIME_TO_PLAY
    {
        return Ok(account(saved, token));
    }
    match refresh(saved.refresh_token.clone()).await {
        Ok(login) => {
            AccountStore::update_with(path, secrets, |store| {
                // Unless it was removed in the meantime.
                if store.find(&saved.uuid).is_some() {
                    store.upsert(login.saved());
                    keep_token(secrets, &login);
                }
            })?;
            Ok(login.account)
        }
        Err(e) if e.is::<Refused>() => {
            let _lock = secrets::file_lock(path)?;
            // Unless it was signed in again in the meantime.
            if secrets.get(secrets::ACCOUNTS, &saved.uuid)?.as_ref() == Some(&saved.refresh_token) {
                secrets.delete(secrets::ACCOUNTS, &saved.uuid)?;
                secrets.delete(MINECRAFT, &saved.uuid)?;
            }
            Err(e)
        }
        // Not enough left for a long session, but it still works.
        Err(e) => kept.map(|(_, token)| account(saved, &token)).ok_or(e),
    }
}

/// The saved Minecraft token and when it runs out, stored as `<Unix seconds> <token>`.
fn kept_token(secrets: &dyn SecretStore, uuid: &str) -> Option<(u64, String)> {
    let value = secrets.get(MINECRAFT, uuid).ok()??;
    let (expires, token) = value.split_once(' ')?;
    Some((expires.parse().ok()?, token.to_string()))
}

/// Best effort: without it, the next launch signs in again.
fn keep_token(secrets: &dyn SecretStore, login: &MsaLogin) {
    let value = format!("{} {}", login.expires, login.account.access_token);
    if let Err(e) = secrets.set(MINECRAFT, &login.account.uuid, &value) {
        eprintln!("Swoop: couldn't keep the Minecraft sign-in for next time: {e:#}");
        // Not an older one either.
        let _ = secrets.delete(MINECRAFT, &login.account.uuid);
    }
}

/// A saved account as a dry run shows it: its name and UUID with a stand-in token, without
/// signing in (no network, nothing written, no keychain).
pub fn saved_for_preview(dirs: &Dirs, name: &str) -> Result<Account> {
    let store = AccountStore::load_from(&AccountStore::path(dirs))?;
    let saved = store
        .find(name)
        .with_context(|| format!("no saved account named {name}; run `swoop login`"))?;
    Ok(account(saved, PREVIEW_TOKEN))
}

/// The access token a dry run shows in place of a real one.
pub const PREVIEW_TOKEN: &str = "<access-token>";

// ---------- the Xbox / Minecraft chain ----------

async fn complete(net: &Net, tokens: TokenResponse) -> Result<MsaLogin> {
    let refresh_token = tokens
        .refresh_token
        .context("Microsoft didn't return a refresh token (is offline_access allowed?)")?;

    let xbl: XboxResponse = xbox_post(
        net,
        XBL_URL,
        json!({
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("d={}", tokens.access_token),
            },
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT",
        }),
    )
    .await
    .context("Xbox Live sign-in failed")?;

    let xsts: XboxResponse = xbox_post(
        net,
        XSTS_URL,
        json!({
            "Properties": { "SandboxId": "RETAIL", "UserTokens": [xbl.token] },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT",
        }),
    )
    .await?;
    let uhs = xsts.uhs().context("Xbox response had no user hash")?;

    let res = net
        .client()
        .post(MC_LOGIN_URL)
        .json(&json!({ "identityToken": format!("XBL3.0 x={uhs};{}", xsts.token) }))
        .send()
        .await
        .context("contacting Minecraft services")?;
    let status = res.status().as_u16();
    let body = res.bytes().await?;
    let mc: McLogin = match status {
        200 => serde_json::from_slice(&body)?,
        403 => {
            bail!("This Azure app ID isn't approved for Minecraft yet (Mojang app review pending)")
        }
        429 => bail!("Minecraft services rate-limited this login; try again in a minute"),
        _ => bail!("Minecraft login failed (HTTP {status})"),
    };

    let profile = get_profile(net, &mc.access_token).await?;
    Ok(MsaLogin {
        account: Account {
            name: profile.name,
            uuid: profile.id,
            access_token: mc.access_token,
            user_type: "msa".into(),
        },
        refresh_token,
        expires: unix_now() + mc.expires_in,
    })
}

async fn xbox_post<T: DeserializeOwned>(
    net: &Net,
    url: &str,
    body: serde_json::Value,
) -> Result<T> {
    let res = net
        .client()
        .post(url)
        .header("Accept", "application/json")
        .json(&body)
        .send()
        .await
        .context("contacting Xbox Live")?;
    let status = res.status().as_u16();
    let bytes = res.bytes().await?;
    if status == 200 {
        return Ok(serde_json::from_slice(&bytes)?);
    }
    if let Ok(err) = serde_json::from_slice::<XErr>(&bytes) {
        bail!("{}", xerr_message(err.xerr));
    }
    bail!("Xbox Live returned HTTP {status}")
}

async fn get_profile(net: &Net, mc_token: &str) -> Result<Profile> {
    let res = net
        .client()
        .get(MC_PROFILE_URL)
        .bearer_auth(mc_token)
        .send()
        .await
        .context("fetching Minecraft profile")?;
    match res.status().as_u16() {
        200 => Ok(res.json().await?),
        404 => {
            // No profile: either they don't own Java Edition, or never picked a name.
            if owns_game(net, mc_token).await? {
                bail!(
                    "this account owns Minecraft but has no profile name yet; \
                     set one at minecraft.net or in the official launcher"
                )
            }
            Err(Refused("this Microsoft account doesn't own Minecraft: Java Edition".into()).into())
        }
        s => bail!("fetching Minecraft profile failed (HTTP {s})"),
    }
}

async fn owns_game(net: &Net, mc_token: &str) -> Result<bool> {
    let ent: Entitlements = net
        .client()
        .get(MC_ENTITLEMENTS_URL)
        .bearer_auth(mc_token)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    Ok(ent.owns_java())
}

// ---------- wire formats (pure, unit-tested) ----------

#[derive(Debug, Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OAuthError {
    error: String,
    error_description: Option<String>,
}

#[derive(Debug)]
enum Poll {
    Done(TokenResponse),
    Pending,
    SlowDown,
    Failed(String),
}

fn classify_token(status: u16, body: &[u8]) -> Poll {
    if status == 200 {
        return match serde_json::from_slice(body) {
            Ok(t) => Poll::Done(t),
            Err(e) => Poll::Failed(format!("bad token response: {e}")),
        };
    }
    match serde_json::from_slice::<OAuthError>(body) {
        Ok(e) => match e.error.as_str() {
            "authorization_pending" => Poll::Pending,
            "slow_down" => Poll::SlowDown,
            "authorization_declined" => Poll::Failed("sign-in was declined".into()),
            "expired_token" => Poll::Failed("the login code expired; run login again".into()),
            _ => Poll::Failed(describe_oauth(&e)),
        },
        Err(_) => Poll::Failed(format!("HTTP {status}")),
    }
}

/// Whether Microsoft turned the saved sign-in down, as opposed to something being wrong with the
/// request or the service.
fn is_refusal(body: &[u8]) -> bool {
    serde_json::from_slice::<OAuthError>(body).is_ok_and(|e| {
        matches!(
            e.error.as_str(),
            "invalid_grant" | "interaction_required" | "login_required" | "consent_required"
        )
    })
}

fn oauth_error_text(body: &[u8]) -> String {
    match serde_json::from_slice::<OAuthError>(body) {
        Ok(e) => describe_oauth(&e),
        Err(_) => "unexpected response".into(),
    }
}

fn describe_oauth(e: &OAuthError) -> String {
    // Microsoft's descriptions are long; the first line has the useful part.
    let desc = e
        .error_description
        .as_deref()
        .and_then(|d| d.lines().next())
        .map(|d| d.split(" Trace ID:").next().unwrap_or(d).trim())
        .unwrap_or("");
    if desc.is_empty() {
        e.error.clone()
    } else {
        format!("{}: {desc}", e.error)
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XboxResponse {
    token: String,
    display_claims: DisplayClaims,
}

impl XboxResponse {
    fn uhs(&self) -> Option<&str> {
        self.display_claims.xui.first().map(|x| x.uhs.as_str())
    }
}

#[derive(Debug, Deserialize)]
struct DisplayClaims {
    xui: Vec<Xui>,
}

#[derive(Debug, Deserialize)]
struct Xui {
    uhs: String,
}

#[derive(Debug, Deserialize)]
struct XErr {
    #[serde(rename = "XErr")]
    xerr: u64,
}

pub fn xerr_message(code: u64) -> String {
    match code {
        2148916233 => "This Microsoft account has no Xbox profile. Sign in at xbox.com once to create one, then try again.".into(),
        2148916235 => "Xbox Live isn't available in this account's country or region.".into(),
        2148916236 | 2148916237 => "This account needs adult verification on the Xbox website (South Korea).".into(),
        2148916238 => "This is a child account. An adult needs to add it to a Microsoft Family group before it can sign in.".into(),
        other => format!("Xbox Live refused the sign-in (error {other})."),
    }
}

#[derive(Debug, Deserialize)]
struct McLogin {
    access_token: String,
    /// Seconds the token lasts.
    #[serde(default)]
    expires_in: u64,
}

#[derive(Debug, Deserialize)]
struct Profile {
    id: String,
    name: String,
}

#[derive(Debug, Deserialize)]
struct Entitlements {
    #[serde(default)]
    items: Vec<Entitlement>,
}

#[derive(Debug, Deserialize)]
struct Entitlement {
    name: String,
}

impl Entitlements {
    fn owns_java(&self) -> bool {
        self.items
            .iter()
            .any(|i| i.name == "game_minecraft" || i.name == "product_minecraft")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn device_code_parses() {
        let body = r#"{"user_code":"ABCD1234","device_code":"DAQABAAEAAAD","verification_uri":"https://www.microsoft.com/link","expires_in":900,"interval":5,"message":"To sign in, use a web browser to open the page https://www.microsoft.com/link and enter the code ABCD1234 to authenticate."}"#;
        let d: DeviceCode = serde_json::from_str(body).unwrap();
        assert_eq!(d.user_code, "ABCD1234");
        assert_eq!(d.interval, 5);
        let no_interval: DeviceCode = serde_json::from_str(
            r#"{"user_code":"X","device_code":"Y","verification_uri":"u","expires_in":900}"#,
        )
        .unwrap();
        assert_eq!(no_interval.interval, 5);
    }

    #[test]
    fn token_polling() {
        let ok = br#"{"token_type":"Bearer","scope":"XboxLive.signin offline_access","expires_in":3600,"ext_expires_in":3600,"access_token":"EwAoA8l6","refresh_token":"M.C105_BAY.0.U.-Cg"}"#;
        match classify_token(200, ok) {
            Poll::Done(t) => {
                assert_eq!(t.access_token, "EwAoA8l6");
                assert_eq!(t.refresh_token.as_deref(), Some("M.C105_BAY.0.U.-Cg"));
            }
            other => panic!("{other:?}"),
        }
        let pending = br#"{"error":"authorization_pending","error_description":"AADSTS70016: OAuth 2.0 device flow error. Authorization is pending.\r\nTrace ID: x","error_codes":[70016]}"#;
        assert!(matches!(classify_token(400, pending), Poll::Pending));
        assert!(matches!(
            classify_token(400, br#"{"error":"slow_down"}"#),
            Poll::SlowDown
        ));
        assert!(matches!(
            classify_token(400, br#"{"error":"expired_token"}"#),
            Poll::Failed(_)
        ));
        match classify_token(400, br#"{"error":"invalid_client","error_description":"AADSTS7000218: The request body must contain client_assertion.\r\nTrace ID: abc"}"#) {
            Poll::Failed(m) => assert_eq!(m, "invalid_client: AADSTS7000218: The request body must contain client_assertion."),
            other => panic!("{other:?}"),
        }
        assert!(matches!(classify_token(502, b"<html>"), Poll::Failed(_)));
    }

    #[test]
    fn xbox_responses() {
        let body = r#"{"IssueInstant":"2026-12-17T15:00:00.0000000Z","NotAfter":"2026-12-31T15:00:00.0000000Z","Token":"eyJhbGciOi","DisplayClaims":{"xui":[{"uhs":"1234567890123456"}]}}"#;
        let x: XboxResponse = serde_json::from_str(body).unwrap();
        assert_eq!(x.token, "eyJhbGciOi");
        assert_eq!(x.uhs(), Some("1234567890123456"));

        let err = r#"{"Identity":"0","XErr":2148916233,"Message":"","Redirect":"https://start.ui.xboxlive.com/CreateAccount"}"#;
        let e: XErr = serde_json::from_str(err).unwrap();
        assert!(xerr_message(e.xerr).contains("no Xbox profile"));
    }

    #[test]
    fn xerr_codes() {
        assert!(xerr_message(2148916235).contains("country"));
        assert!(xerr_message(2148916236).contains("adult verification"));
        assert!(xerr_message(2148916237).contains("adult verification"));
        assert!(xerr_message(2148916238).contains("child account"));
        assert!(xerr_message(1).contains("error 1"));
    }

    #[test]
    fn minecraft_responses() {
        let login: McLogin = serde_json::from_str(r#"{"username":"9b15dea6-606e-47a4-a241-420251703c59","roles":[],"access_token":"eyJraWQiOiJhYz","token_type":"Bearer","expires_in":86400}"#).unwrap();
        assert_eq!(login.access_token, "eyJraWQiOiJhYz");
        assert_eq!(login.expires_in, 86400);

        let p: Profile = serde_json::from_str(r#"{"id":"069a79f444e94726a5befca90e38aaf5","name":"Notch","skins":[{"id":"x","state":"ACTIVE","url":"http://textures.minecraft.net/texture/x","variant":"CLASSIC"}],"capes":[]}"#).unwrap();
        assert_eq!(
            (p.id.as_str(), p.name.as_str()),
            ("069a79f444e94726a5befca90e38aaf5", "Notch")
        );

        let owned: Entitlements = serde_json::from_str(r#"{"items":[{"name":"product_minecraft","signature":"a"},{"name":"game_minecraft","signature":"b"}],"signature":"c","keyId":"1"}"#).unwrap();
        assert!(owned.owns_java());
        let empty: Entitlements =
            serde_json::from_str(r#"{"items":[],"signature":"c","keyId":"1"}"#).unwrap();
        assert!(!empty.owns_java());
    }

    const NOW: u64 = 1_000_000;
    const DAY: u64 = 24 * 60 * 60;

    /// One saved account, Steve, in a store of its own.
    struct Saved {
        dirs: Dirs,
        secrets: secrets::FileStore,
    }

    impl Saved {
        fn new(name: &str) -> Self {
            let root = crate::net::tests::temp(name);
            let s = Self {
                secrets: secrets::FileStore::new(root.join("secrets.json")),
                dirs: Dirs { root },
            };
            s.update(|store| store.upsert(login("refresh-1", "x", 0).saved()));
            s
        }

        fn path(&self) -> std::path::PathBuf {
            AccountStore::path(&self.dirs)
        }

        fn update(&self, f: impl FnOnce(&mut AccountStore)) {
            AccountStore::update_with(&self.path(), &self.secrets, f).unwrap();
        }

        fn store(&self) -> AccountStore {
            AccountStore::load_locked(&self.path(), &self.secrets).unwrap()
        }

        /// Sign in at `now`, with `answer` as what a refresh leads to.
        async fn login(&self, now: u64, answer: Result<MsaLogin>) -> (Result<Account>, bool) {
            let asked = std::cell::Cell::new(false);
            let r = login_with(&self.path(), &self.secrets, "steve", now, |_| {
                asked.set(true);
                async { answer }
            })
            .await;
            (r, asked.get())
        }
    }

    impl Drop for Saved {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.dirs.root);
        }
    }

    fn login(refresh_token: &str, token: &str, expires: u64) -> MsaLogin {
        MsaLogin {
            account: Account {
                name: "Steve".into(),
                uuid: "aaa".into(),
                access_token: token.into(),
                user_type: "msa".into(),
            },
            refresh_token: refresh_token.into(),
            expires,
        }
    }

    /// What a request gives when nothing answers.
    async fn unreachable() -> anyhow::Error {
        let e = reqwest::Client::new().get("http://127.0.0.1:1").send();
        anyhow::Error::from(e.await.unwrap_err()).context("contacting Microsoft login")
    }

    #[tokio::test]
    async fn the_minecraft_token_is_used_until_it_runs_low() {
        let s = Saved::new("msa-token");
        let (r, asked) = s.login(NOW, Ok(login("r2", "mc-1", NOW + DAY))).await;
        assert!(asked && r.unwrap().access_token == "mc-1");
        assert_eq!(s.store().accounts[0].refresh_token, "r2", "rotated");
        let listed = std::fs::read_to_string(s.path()).unwrap();
        assert!(!listed.contains("mc-1") && !listed.contains("r2"));

        // Hours later: no request at all.
        let (r, asked) = s.login(NOW + DAY / 3, Err(unreachable().await)).await;
        assert!(!asked && r.unwrap().access_token == "mc-1");
        // Not enough left for a long session: a new one.
        let later = NOW + DAY * 2 / 3;
        let (r, asked) = s
            .login(later, Ok(login("r3", "mc-2", later + DAY / 3)))
            .await;
        assert!(asked && r.unwrap().access_token == "mc-2");
        // It can't be renewed now, but still works. Once it has run out, it isn't used.
        let (r, asked) = s.login(later + 60, Err(unreachable().await)).await;
        assert!(asked && r.unwrap().access_token == "mc-2");
        let (r, _) = s.login(later + DAY, Err(unreachable().await)).await;
        assert!(no_connection(&r.unwrap_err()));
    }

    /// Without a connection a saved account plays with its name and UUID; a refused one is
    /// signed out, and doesn't, now or later without a connection.
    #[tokio::test]
    async fn only_a_missing_connection_allows_offline_play() {
        let s = Saved::new("msa-offline");
        let e = s.login(NOW, Err(unreachable().await)).await.0.unwrap_err();
        assert!(no_connection(&e));
        let a = offline_as(&s.store(), "Steve").unwrap();
        assert_eq!((a.name.as_str(), a.uuid.as_str()), ("Steve", "aaa"));
        assert!(!a.is_online());
        assert!(offline_as(&s.store(), "Alex").is_none());

        // The service answered with an error: neither offline play nor signed out.
        let odd = anyhow::anyhow!("Minecraft login failed (HTTP 503)");
        let e = s.login(NOW, Err(odd)).await.0.unwrap_err();
        assert!(!no_connection(&e) && !e.is::<Refused>());
        assert!(offline_as(&s.store(), "Steve").is_some());

        keep_token(&s.secrets, &login("", "mc", NOW + 60));
        let refused = Refused("session expired, log in again".into());
        let e = s.login(NOW, Err(refused.into())).await.0.unwrap_err();
        assert!(!no_connection(&e));
        assert!(kept_token(&s.secrets, "aaa").is_none());
        assert_eq!(
            s.store().accounts.len(),
            1,
            "still listed, to sign in again"
        );
        assert!(offline_as(&s.store(), "Steve").is_none());
        let (r, asked) = s.login(NOW, Err(unreachable().await)).await;
        assert!(!asked && !no_connection(&r.unwrap_err()));
    }

    /// An account removed or signed in again during a refresh stays that way.
    #[tokio::test]
    async fn changes_during_a_refresh_win() {
        let s = Saved::new("msa-during");
        let path = s.path();
        let r = login_with(&path, &s.secrets, "Steve", NOW, |_| {
            s.update(|store| store.upsert(login("newer", "", 0).saved()));
            async { Err(Refused("old one".into()).into()) }
        });
        assert!(r.await.is_err());
        assert_eq!(s.store().accounts[0].refresh_token, "newer");

        let r = login_with(&path, &s.secrets, "Steve", NOW, |_| {
            s.update(|store| {
                store.remove("Steve");
            });
            async { Ok(login("r2", "mc", NOW + DAY)) }
        });
        assert!(r.await.is_ok());
        assert!(s.store().accounts.is_empty());
        assert!(kept_token(&s.secrets, "aaa").is_none());
    }

    #[test]
    fn refusals() {
        for body in [
            r#"{"error":"invalid_grant","error_description":"AADSTS70000: revoked"}"#,
            r#"{"error":"interaction_required"}"#,
        ] {
            assert!(is_refusal(body.as_bytes()), "{body}");
        }
        for body in [
            r#"{"error":"invalid_client"}"#,
            r#"{"error":"temporarily_unavailable"}"#,
            "<html>Bad gateway",
            "",
        ] {
            assert!(!is_refusal(body.as_bytes()), "{body}");
        }
    }

    #[test]
    fn missing_client_id_is_clear() {
        // SAFETY: tests in this module don't read the variable concurrently.
        unsafe { std::env::remove_var("SWOOP_MSA_CLIENT_ID") };
        if BUILT_IN_CLIENT_ID.is_some() {
            // A build with the ID baked in never reports it missing.
            assert!(client_id().is_ok());
            return;
        }
        let err = client_id().unwrap_err().to_string();
        assert!(err.contains("SWOOP_MSA_CLIENT_ID"));
    }
}
