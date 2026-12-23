//! Microsoft account login.
//!
//! Chain: Microsoft OAuth (device code) -> Xbox Live -> XSTS -> Minecraft
//! Services -> profile. The Microsoft refresh token is kept so later launches
//! only need a silent refresh. Microsoft rotates refresh tokens, so always save
//! the one returned by [`refresh`].
//!
//! Needs Swoop's Azure application (client) ID in `SWOOP_MSA_CLIENT_ID`, and
//! that app must be approved by Mojang for Minecraft API access.

use crate::auth::{AccountStore, SavedAccount};
use crate::{Account, Dirs, Net};
use anyhow::{Context, Result, bail};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::json;
use std::time::{Duration, Instant};

const SCOPE: &str = "XboxLive.signin offline_access";
const DEVICE_CODE_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode";
const TOKEN_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const XBL_URL: &str = "https://user.auth.xboxlive.com/user/authenticate";
const XSTS_URL: &str = "https://xsts.auth.xboxlive.com/xsts/authorize";
const MC_LOGIN_URL: &str = "https://api.minecraftservices.com/authentication/login_with_xbox";
const MC_PROFILE_URL: &str = "https://api.minecraftservices.com/minecraft/profile";
const MC_ENTITLEMENTS_URL: &str = "https://api.minecraftservices.com/entitlements/mcstore";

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
        Poll::Failed(msg) => bail!("session expired, log in again ({msg})"),
        Poll::Pending | Poll::SlowDown => bail!("unexpected response refreshing the login"),
    }
}

/// Load a saved account by name, refresh it, and save the rotated token.
pub async fn login_saved(net: &Net, dirs: &Dirs, name: &str) -> Result<Account> {
    let mut store = AccountStore::load(dirs)?;
    let saved = store
        .find(name)
        .cloned()
        .with_context(|| format!("no saved account named {name}; run `swoop login`"))?;
    let login = refresh(net, &saved.refresh_token).await?;
    store.upsert(login.saved());
    store.save(dirs)?;
    Ok(login.account)
}

/// A saved account as a dry run shows it: its name and UUID with a stand-in token, without
/// signing in (no network, nothing written, no keychain).
pub fn saved_for_preview(dirs: &Dirs, name: &str) -> Result<Account> {
    let store = AccountStore::load_from(&AccountStore::path(dirs))?;
    let saved = store
        .find(name)
        .with_context(|| format!("no saved account named {name}; run `swoop login`"))?;
    Ok(Account {
        name: saved.name.clone(),
        uuid: saved.uuid.clone(),
        access_token: PREVIEW_TOKEN.into(),
        user_type: "msa".into(),
    })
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
            let owns = owns_game(net, mc_token).await.unwrap_or(false);
            if owns {
                bail!(
                    "this account owns Minecraft but has no profile name yet; \
                     set one at minecraft.net or in the official launcher"
                )
            }
            bail!("this Microsoft account doesn't own Minecraft: Java Edition")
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
