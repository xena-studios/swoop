//! Swoop's own online services (`api.swoopclient.com`, web/apps/api): signing in with a
//! Minecraft account, and the community skin gallery. Friends (friends.rs, presence.rs) use
//! the same sessions; cosmetics will too (docs/swoop-api.md).
//!
//! Signing in proves the account with Mojang's session handshake, the one a server uses when
//! a player joins: Swoop's API hands out a random `serverId`, the launcher tells Mojang's
//! session server it's joining that id (with the player's Minecraft access token, sent to
//! Mojang only), and the API asks Mojang `hasJoined`. Swoop's API never sees the token.
//!
//! The session token Swoop's API issues is kept in the OS keychain (secrets.rs, service
//! `com.swoopclient.cloud`, keyed by UUID), one per Minecraft account, and never handed to
//! the web view; `$SWOOP_HOME/cloud.json` lists the sessions without their tokens.

use crate::{Account, Dirs, Net};
use anyhow::{Context, Result, bail};
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::path::{Path, PathBuf};

pub const API_URL: &str = "https://api.swoopclient.com";
pub const SESSION_SERVER_URL: &str = "https://sessionserver.mojang.com";

/// An error Swoop's API answered with (`{ error, message }`), kept typed so the app can tell
/// a duplicate upload (with the existing skin's id) or a rate limit from anything else.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ApiError {
    pub status: u16,
    pub code: String,
    pub message: String,
    /// A duplicate upload: the skin already in the gallery.
    pub skin_id: Option<String>,
    /// A rate limit: seconds until it's worth trying again.
    pub retry_after: Option<u64>,
}

impl std::fmt::Display for ApiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

impl std::error::Error for ApiError {}

/// A signed-in session with Swoop's API.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CloudSession {
    pub uuid: String,
    pub name: String,
    /// Kept in the keychain; cloud.json is written without it (see `SessionStore::save`).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub token: String,
    /// Unix seconds.
    #[serde(rename = "expiresAt", alias = "expires_at")]
    pub expires_at: u64,
}

/// What the app may know about a session (never the token).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CloudUser {
    pub uuid: String,
    pub name: String,
    #[serde(rename = "expiresAt")]
    pub expires_at: u64,
}

impl From<&CloudSession> for CloudUser {
    fn from(s: &CloudSession) -> Self {
        Self {
            uuid: s.uuid.clone(),
            name: s.name.clone(),
            expires_at: s.expires_at,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Owner {
    pub uuid: String,
    pub name: String,
}

/// A skin in the gallery, as the API describes it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Skin {
    pub id: String,
    pub name: String,
    /// "classic" or "slim".
    pub model: String,
    pub tags: Vec<String>,
    pub width: u32,
    pub height: u32,
    pub owner: Owner,
    pub created: u64,
    pub likes: u64,
    pub downloads: u64,
    /// The PNG's address, cached for good.
    pub texture: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub liked: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hidden: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SkinPage {
    pub skins: Vec<Skin>,
    /// The cursor for the next page, if there is one.
    pub next: Option<String>,
}

/// A gallery query. Every field is optional; the API's defaults are newest first, 24 a page.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SkinQuery {
    /// "newest", "popular" or "trending".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sort: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tag: Option<String>,
    /// Matches skin names.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub q: Option<String>,
    /// Only this player's skins (UUID without dashes).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owner: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cursor: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limit: Option<u32>,
}

impl SkinQuery {
    /// The URL query string (`sort=…&tag=…`), percent-encoded.
    pub fn to_query(&self) -> String {
        let mut parts = Vec::new();
        let mut push = |k: &str, v: &Option<String>| {
            if let Some(v) = v.as_deref().filter(|v| !v.is_empty()) {
                parts.push(format!("{k}={}", encode(v)));
            }
        };
        push("sort", &self.sort);
        push("tag", &self.tag);
        push("q", &self.q);
        push("owner", &self.owner);
        push("cursor", &self.cursor);
        if let Some(l) = self.limit {
            parts.push(format!("limit={l}"));
        }
        parts.join("&")
    }
}

/// A skin to share.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewSkin {
    pub name: String,
    /// "classic" or "slim".
    pub model: String,
    pub tags: Vec<String>,
    /// The PNG file (64×64, or the old 64×32). The API re-encodes it.
    pub png: Vec<u8>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct LikeState {
    pub liked: bool,
    pub likes: u64,
}

/// Reasons a skin can be reported for.
pub const REPORT_REASONS: [&str; 4] = ["inappropriate", "stolen", "spam", "other"];

/// The client for Swoop's API (and the one call to Mojang's session server it needs).
#[derive(Clone)]
pub struct Cloud {
    client: reqwest::Client,
    api: String,
    session_server: String,
}

impl Cloud {
    /// Swoop's API, or `SWOOP_API_URL` when set (a local `wrangler dev`).
    pub fn new(net: &Net) -> Self {
        let api = std::env::var("SWOOP_API_URL").unwrap_or_else(|_| API_URL.to_string());
        Self::with_urls(net, &api, SESSION_SERVER_URL)
    }

    pub fn with_urls(net: &Net, api: &str, session_server: &str) -> Self {
        Self {
            client: net.client().clone(),
            api: api.trim_end_matches('/').to_string(),
            session_server: session_server.trim_end_matches('/').to_string(),
        }
    }

    /// Signs `account` in to Swoop's API. Microsoft accounts only: an offline account has
    /// no access token, so Mojang can't vouch for it (offline players can still browse).
    pub async fn sign_in(&self, account: &Account) -> Result<CloudSession> {
        if account.user_type != "msa" {
            bail!("Sign in with a Microsoft account to share skins. Offline accounts can browse.");
        }
        #[derive(Deserialize)]
        struct Challenge {
            #[serde(rename = "serverId")]
            server_id: String,
        }
        let challenge: Challenge = self
            .send(self.client.post(self.url("/v1/auth/challenge")), None)
            .await?;
        self.join(&account.access_token, &account.uuid, &challenge.server_id)
            .await?;
        self.send(
            self.client.post(self.url("/v1/auth/verify")).json(&json!({
                "username": account.name,
                "serverId": challenge.server_id,
            })),
            None,
        )
        .await
    }

    /// Tells Mojang's session server this account is joining `server_id`. This is the only
    /// request that carries the Minecraft access token, and it goes to Mojang.
    async fn join(&self, access_token: &str, uuid: &str, server_id: &str) -> Result<()> {
        let res = self
            .client
            .post(format!("{}/session/minecraft/join", self.session_server))
            .json(&json!({
                "accessToken": access_token,
                "selectedProfile": uuid.replace('-', ""),
                "serverId": server_id,
            }))
            .send()
            .await
            .context("contacting Mojang's session server")?;
        match res.status().as_u16() {
            200..=299 => Ok(()),
            403 => bail!("Mojang refused the sign-in: sign in to Minecraft again"),
            429 => bail!("Mojang is rate-limiting sign-ins: try again in a minute"),
            s => bail!("Mojang's session server answered {s}"),
        }
    }

    /// Who the token belongs to, or None if it's no longer valid.
    pub async fn me(&self, token: &str) -> Result<Option<CloudUser>> {
        #[derive(Deserialize)]
        struct Me {
            #[serde(rename = "signedIn")]
            signed_in: bool,
            uuid: Option<String>,
            name: Option<String>,
        }
        match self
            .send::<Me>(self.client.get(self.url("/v1/auth/me")), Some(token))
            .await
        {
            Ok(Me {
                signed_in: true,
                uuid: Some(uuid),
                name: Some(name),
            }) => Ok(Some(CloudUser {
                uuid,
                name,
                expires_at: 0,
            })),
            Ok(_) => Ok(None),
            Err(e)
                if e.downcast_ref::<ApiError>()
                    .is_some_and(|a| a.status == 401) =>
            {
                Ok(None)
            }
            Err(e) => Err(e),
        }
    }

    pub async fn sign_out(&self, token: &str) -> Result<()> {
        let _: serde_json::Value = self
            .send(self.client.post(self.url("/v1/auth/signout")), Some(token))
            .await?;
        Ok(())
    }

    /// Deletes the player's Swoop account and everything it holds (docs/swoop-api.md,
    /// "Deleting an account"). The session goes with it.
    pub async fn delete_account(&self, token: &str) -> Result<()> {
        let _: serde_json::Value = self
            .send(self.client.delete(self.url("/v1/me")), Some(token))
            .await?;
        Ok(())
    }

    pub async fn skins(&self, query: &SkinQuery, token: Option<&str>) -> Result<SkinPage> {
        let qs = query.to_query();
        let path = if qs.is_empty() {
            "/v1/skins".to_string()
        } else {
            format!("/v1/skins?{qs}")
        };
        let mut page: SkinPage = self.send(self.client.get(self.url(&path)), token).await?;
        self.inline_hidden(&mut page.skins, token).await;
        Ok(page)
    }

    pub async fn skin(&self, id: &str, token: Option<&str>) -> Result<Skin> {
        let mut skin: Skin = self
            .send(
                self.client
                    .get(self.url(&format!("/v1/skins/{}", encode(id)))),
                token,
            )
            .await?;
        self.inline_hidden(std::slice::from_mut(&mut skin), token)
            .await;
        Ok(skin)
    }

    /// A hidden skin's picture is served only to its owner and admins, signed in, so the web
    /// view (which never holds the token) can't load its address. Fetches those pictures here
    /// and hands them over as `data:` URLs. A picture that fails to load keeps its address.
    async fn inline_hidden(&self, skins: &mut [Skin], token: Option<&str>) {
        let Some(token) = token else { return };
        for skin in skins.iter_mut().filter(|s| s.hidden == Some(true)) {
            if let Ok(png) = self.texture(&skin.texture, Some(token)).await {
                skin.texture = format!(
                    "data:image/png;base64,{}",
                    base64::engine::general_purpose::STANDARD.encode(png)
                );
            }
        }
    }

    /// A skin's PNG, only ever from the API itself. Signed in when `token` is given, which a
    /// hidden skin's picture needs.
    async fn texture(&self, url: &str, token: Option<&str>) -> Result<Vec<u8>> {
        if !url.starts_with(&format!("{}/", self.api)) {
            bail!("unexpected texture address");
        }
        let req = self.client.get(url);
        let req = match token {
            Some(t) => req.bearer_auth(t),
            None => req,
        };
        let res = req.send().await?.error_for_status()?;
        Ok(res.bytes().await?.to_vec())
    }

    /// The signed-in player's own skins, hidden ones included.
    pub async fn my_skins(&self, token: &str) -> Result<Vec<Skin>> {
        #[derive(Deserialize)]
        struct Mine {
            skins: Vec<Skin>,
        }
        let mut mine: Mine = self
            .send(self.client.get(self.url("/v1/me/skins")), Some(token))
            .await?;
        self.inline_hidden(&mut mine.skins, Some(token)).await;
        Ok(mine.skins)
    }

    pub async fn upload(&self, token: &str, skin: &NewSkin) -> Result<Skin> {
        let body = json!({
            "name": skin.name,
            "model": skin.model,
            "tags": skin.tags,
            "png": base64::engine::general_purpose::STANDARD.encode(&skin.png),
        });
        self.send(
            self.client.post(self.url("/v1/skins")).json(&body),
            Some(token),
        )
        .await
    }

    pub async fn set_like(&self, token: &str, id: &str, liked: bool) -> Result<LikeState> {
        let url = self.url(&format!("/v1/skins/{}/like", encode(id)));
        let req = if liked {
            self.client.post(url)
        } else {
            self.client.delete(url)
        };
        self.send(req, Some(token)).await
    }

    pub async fn report(&self, token: &str, id: &str, reason: &str) -> Result<()> {
        if !REPORT_REASONS.contains(&reason) {
            bail!("reason is one of {}", REPORT_REASONS.join(", "));
        }
        let _: serde_json::Value = self
            .send(
                self.client
                    .post(self.url(&format!("/v1/skins/{}/report", encode(id))))
                    .json(&json!({ "reason": reason })),
                Some(token),
            )
            .await?;
        Ok(())
    }

    pub async fn delete(&self, token: &str, id: &str) -> Result<()> {
        let _: serde_json::Value = self
            .send(
                self.client
                    .delete(self.url(&format!("/v1/skins/{}", encode(id)))),
                Some(token),
            )
            .await?;
        Ok(())
    }

    /// Counts a download and fetches the skin's PNG.
    pub async fn download(&self, id: &str, token: Option<&str>) -> Result<Vec<u8>> {
        #[derive(Deserialize)]
        struct Download {
            texture: String,
        }
        let d: Download = self
            .send(
                self.client
                    .post(self.url(&format!("/v1/skins/{}/download", encode(id)))),
                token,
            )
            .await?;
        self.texture(&d.texture, token).await
    }

    pub(crate) fn client(&self) -> &reqwest::Client {
        &self.client
    }

    /// The API's base address (`SWOOP_API_URL` in development), without a trailing slash.
    pub fn url_base(&self) -> String {
        self.api.clone()
    }

    pub(crate) fn url(&self, path: &str) -> String {
        format!("{}{path}", self.api)
    }

    pub(crate) async fn send<T: serde::de::DeserializeOwned>(
        &self,
        req: reqwest::RequestBuilder,
        token: Option<&str>,
    ) -> Result<T> {
        let req = match token {
            Some(t) => req.bearer_auth(t),
            None => req,
        };
        let res = req.send().await.context("contacting Swoop's servers")?;
        let status = res.status().as_u16();
        let header = |name: &str| {
            res.headers()
                .get(name)
                .and_then(|v| v.to_str().ok())
                .map(str::to_string)
        };
        let skin_id = header("x-skin-id");
        let retry_after = header("retry-after").and_then(|v| v.parse().ok());
        let body = res.bytes().await?;
        if (200..300).contains(&status) {
            return serde_json::from_slice(&body).context("reading Swoop's answer");
        }
        Err(api_error(status, &body, skin_id, retry_after).into())
    }
}

fn api_error(
    status: u16,
    body: &[u8],
    skin_id: Option<String>,
    retry_after: Option<u64>,
) -> ApiError {
    #[derive(Deserialize)]
    struct Body {
        error: String,
        message: String,
    }
    match serde_json::from_slice::<Body>(body) {
        Ok(b) => ApiError {
            status,
            code: b.error,
            message: b.message,
            skin_id,
            retry_after,
        },
        Err(_) => ApiError {
            status,
            code: "unavailable".into(),
            message: format!("Swoop's servers answered {status}. Try again later."),
            skin_id,
            retry_after,
        },
    }
}

/// Percent-encodes everything but unreserved characters (RFC 3986).
fn encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

// ---------- stored sessions ----------

/// Sessions with Swoop's API, one per Minecraft account, in `$SWOOP_HOME/cloud.json`.
#[derive(Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SessionStore {
    pub sessions: Vec<CloudSession>,
}

impl SessionStore {
    pub fn path(dirs: &Dirs) -> PathBuf {
        dirs.root.join("cloud.json")
    }

    /// Load sessions with their tokens from the keychain (moving any token still in the file
    /// into the keychain first).
    pub fn load(dirs: &Dirs) -> Result<Self> {
        Self::load_with(&Self::path(dirs), &*crate::secrets::store(dirs))
    }

    /// Read, change and save the sessions, one at a time: a sign-in and a sign-out at the same
    /// moment must not undo each other. Nothing is written when `change` changed nothing.
    pub fn update<T>(dirs: &Dirs, change: impl FnOnce(&mut Self) -> T) -> Result<T> {
        Self::update_with(&Self::path(dirs), &*crate::secrets::store(dirs), change)
    }

    fn update_with<T>(
        path: &Path,
        secrets: &dyn crate::secrets::SecretStore,
        change: impl FnOnce(&mut Self) -> T,
    ) -> Result<T> {
        let _lock = crate::secrets::file_lock(path)?;
        let mut store = Self::load_with(path, secrets)?;
        let before = store.sessions.clone();
        let out = change(&mut store);
        if store.sessions != before {
            store.save_with(path, secrets)?;
        }
        Ok(out)
    }

    pub fn load_with(path: &Path, secrets: &dyn crate::secrets::SecretStore) -> Result<Self> {
        let mut store = Self::load_from(path)?;
        let mut migrated = false;
        for s in &mut store.sessions {
            if s.token.is_empty() {
                s.token = secrets
                    .get(crate::secrets::CLOUD, &s.uuid)?
                    .unwrap_or_default();
            } else {
                secrets.set(crate::secrets::CLOUD, &s.uuid, &s.token)?;
                migrated = true;
            }
        }
        // A session whose token is gone from the keychain is no session.
        store.sessions.retain(|s| !s.token.is_empty());
        if migrated {
            store.without_tokens().save_to(path)?;
        }
        Ok(store)
    }

    pub fn save_with(&self, path: &Path, secrets: &dyn crate::secrets::SecretStore) -> Result<()> {
        let before = Self::load_from(path).unwrap_or_default();
        for old in &before.sessions {
            if !self.sessions.iter().any(|s| s.uuid == old.uuid) {
                secrets.delete(crate::secrets::CLOUD, &old.uuid)?;
            }
        }
        for s in &self.sessions {
            if !s.token.is_empty() {
                secrets.set(crate::secrets::CLOUD, &s.uuid, &s.token)?;
            }
        }
        self.without_tokens().save_to(path)
    }

    fn without_tokens(&self) -> Self {
        Self {
            sessions: self
                .sessions
                .iter()
                .map(|s| CloudSession {
                    token: String::new(),
                    ..s.clone()
                })
                .collect(),
        }
    }

    pub fn load_from(path: &Path) -> Result<Self> {
        match std::fs::read(path) {
            Ok(bytes) => serde_json::from_slice(&bytes)
                .with_context(|| format!("reading {}", path.display())),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Self::default()),
            Err(e) => Err(e).with_context(|| format!("reading {}", path.display())),
        }
    }

    /// Atomic write, readable by the owner only.
    pub fn save_to(&self, path: &Path) -> Result<()> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let tmp = path.with_extension("json.part");
        let _ = std::fs::remove_file(&tmp);
        let mut opts = std::fs::OpenOptions::new();
        opts.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        {
            use std::io::Write;
            let mut f = opts.open(&tmp)?;
            f.write_all(&serde_json::to_vec_pretty(self)?)?;
            f.sync_all()?;
        }
        std::fs::rename(&tmp, path)?;
        Ok(())
    }

    /// The session for `uuid`, if it hasn't expired (`now` in unix seconds).
    pub fn get(&self, uuid: &str, now: u64) -> Option<&CloudSession> {
        let uuid = uuid.replace('-', "");
        self.sessions
            .iter()
            .find(|s| s.uuid == uuid && s.expires_at > now)
    }

    pub fn put(&mut self, session: CloudSession) {
        self.sessions.retain(|s| s.uuid != session.uuid);
        self.sessions.push(session);
    }

    pub fn remove(&mut self, uuid: &str) -> Option<CloudSession> {
        let uuid = uuid.replace('-', "");
        let i = self.sessions.iter().position(|s| s.uuid == uuid)?;
        Some(self.sessions.remove(i))
    }
}

pub fn unix_now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[derive(Debug, Clone)]
    pub(crate) struct Seen {
        pub(crate) method: String,
        pub(crate) path: String,
        pub(crate) auth: Option<String>,
        /// The `x-api-key` header (CurseForge's).
        pub(crate) api_key: Option<String>,
        pub(crate) body: String,
    }

    pub(crate) type Handler =
        Arc<dyn Fn(&Seen) -> (u16, Vec<(String, String)>, String) + Send + Sync>;

    /// A tiny HTTP/1.1 server for one test: answers each request with `handler` and records it.
    pub(crate) async fn mock(handler: Handler) -> (String, Arc<Mutex<Vec<Seen>>>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        tokio::spawn(async move {
            loop {
                let Ok((mut sock, _)) = listener.accept().await else {
                    return;
                };
                let handler = handler.clone();
                let log = log.clone();
                tokio::spawn(async move {
                    let mut buf = Vec::new();
                    let mut chunk = [0u8; 4096];
                    let head_end = loop {
                        let n = sock.read(&mut chunk).await.unwrap_or(0);
                        if n == 0 {
                            return;
                        }
                        buf.extend_from_slice(&chunk[..n]);
                        if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                            break i + 4;
                        }
                    };
                    let head = String::from_utf8_lossy(&buf[..head_end]).to_string();
                    let mut lines = head.lines();
                    let mut first = lines.next().unwrap_or("").split(' ');
                    let method = first.next().unwrap_or("").to_string();
                    let path = first.next().unwrap_or("").to_string();
                    let mut len = 0;
                    let mut auth = None;
                    let mut api_key = None;
                    for l in lines {
                        let lower = l.to_ascii_lowercase();
                        if let Some(v) = lower.strip_prefix("content-length:") {
                            len = v.trim().parse().unwrap_or(0);
                        }
                        if lower.starts_with("authorization:") {
                            auth = Some(l["authorization:".len()..].trim().to_string());
                        }
                        if lower.starts_with("x-api-key:") {
                            api_key = Some(l["x-api-key:".len()..].trim().to_string());
                        }
                    }
                    while buf.len() < head_end + len {
                        let n = sock.read(&mut chunk).await.unwrap_or(0);
                        if n == 0 {
                            break;
                        }
                        buf.extend_from_slice(&chunk[..n]);
                    }
                    let body = String::from_utf8_lossy(&buf[head_end..]).to_string();
                    let req = Seen {
                        method,
                        path,
                        auth,
                        api_key,
                        body,
                    };
                    let (status, headers, out) = handler(&req);
                    log.lock().unwrap().push(req);
                    let mut resp = format!(
                        "HTTP/1.1 {status} X\r\ncontent-length: {}\r\nconnection: close\r\ncontent-type: application/json\r\n",
                        out.len()
                    );
                    for (k, v) in headers {
                        resp.push_str(&format!("{k}: {v}\r\n"));
                    }
                    resp.push_str("\r\n");
                    resp.push_str(&out);
                    let _ = sock.write_all(resp.as_bytes()).await;
                });
            }
        });
        (base, seen)
    }

    fn msa_account() -> Account {
        Account {
            name: "Notch".into(),
            uuid: "069a79f444e94726a5befca90e38aaf5".into(),
            access_token: "minecraft-access-token".into(),
            user_type: "msa".into(),
        }
    }

    #[tokio::test]
    async fn sign_in_sends_the_token_to_mojang_only() {
        let (mojang, mojang_seen) = mock(Arc::new(|_| (204, vec![], String::new()))).await;
        let (api, api_seen) = mock(Arc::new(|r| match r.path.as_str() {
            "/v1/auth/challenge" => (200, vec![], r#"{"serverId":"abc123","expiresIn":120}"#.into()),
            "/v1/auth/verify" => (
                200,
                vec![],
                r#"{"token":"amb_t","uuid":"069a79f444e94726a5befca90e38aaf5","name":"Notch","expiresAt":99}"#.into(),
            ),
            _ => (404, vec![], r#"{"error":"not_found","message":"no"}"#.into()),
        }))
        .await;
        let cloud = Cloud::with_urls(&Net::new().unwrap(), &api, &mojang);
        let session = cloud.sign_in(&msa_account()).await.unwrap();
        assert_eq!(session.token, "amb_t");
        assert_eq!(session.expires_at, 99);

        let join = &mojang_seen.lock().unwrap()[0];
        assert_eq!(join.path, "/session/minecraft/join");
        let j: serde_json::Value = serde_json::from_str(&join.body).unwrap();
        assert_eq!(j["accessToken"], "minecraft-access-token");
        assert_eq!(j["serverId"], "abc123");
        assert_eq!(j["selectedProfile"], "069a79f444e94726a5befca90e38aaf5");

        for r in api_seen.lock().unwrap().iter() {
            assert!(
                !r.body.contains("minecraft-access-token"),
                "token reached Swoop's API"
            );
            assert!(r.auth.is_none());
        }
        let verify = api_seen.lock().unwrap()[1].clone();
        assert_eq!(verify.path, "/v1/auth/verify");
        let v: serde_json::Value = serde_json::from_str(&verify.body).unwrap();
        assert_eq!(v, json!({ "username": "Notch", "serverId": "abc123" }));
    }

    #[tokio::test]
    async fn hidden_skins_reach_their_owner_as_data_urls() {
        let base = Arc::new(std::sync::OnceLock::<String>::new());
        let b = base.clone();
        let skin = move |id: &str, hash: &str, hidden: bool| {
            format!(
                r#"{{"id":"{id}","name":"n","model":"classic","tags":[],"width":64,"height":64,"owner":{{"uuid":"u","name":"Ada"}},"created":1,"likes":0,"downloads":0,"texture":"{}/v1/textures/{hash}.png","hidden":{hidden}}}"#,
                b.get().unwrap()
            )
        };
        let (api, seen) = mock(Arc::new(move |r| match r.path.as_str() {
            "/v1/me/skins" => (
                200,
                vec![],
                format!(
                    r#"{{"skins":[{},{}]}}"#,
                    skin("a", "aa", false),
                    skin("b", "bb", true)
                ),
            ),
            "/v1/textures/bb.png" if r.auth.as_deref() == Some("Bearer amb_t") => {
                (200, vec![], "PNG".into())
            }
            _ => (
                404,
                vec![],
                r#"{"error":"not_found","message":"no"}"#.into(),
            ),
        }))
        .await;
        base.set(api.clone()).unwrap();
        let cloud = Cloud::with_urls(&Net::new().unwrap(), &api, "http://127.0.0.1:1");
        let mine = cloud.my_skins("amb_t").await.unwrap();
        // The shown one keeps its cacheable address; the hidden one is fetched signed in.
        assert_eq!(mine[0].texture, format!("{api}/v1/textures/aa.png"));
        assert_eq!(mine[1].texture, "data:image/png;base64,UE5H");
        let paths: Vec<String> = seen
            .lock()
            .unwrap()
            .iter()
            .map(|r| r.path.clone())
            .collect();
        assert_eq!(paths, ["/v1/me/skins", "/v1/textures/bb.png"]);
    }

    #[tokio::test]
    async fn offline_accounts_cannot_sign_in() {
        let cloud = Cloud::with_urls(
            &Net::new().unwrap(),
            "http://127.0.0.1:1",
            "http://127.0.0.1:1",
        );
        let err = cloud.sign_in(&Account::offline("Steve")).await.unwrap_err();
        assert!(err.to_string().contains("Microsoft"));
    }

    #[tokio::test]
    async fn mojang_refusal_is_explained() {
        let (mojang, _) = mock(Arc::new(|_| (403, vec![], "{}".into()))).await;
        let (api, _) = mock(Arc::new(|_| (200, vec![], r#"{"serverId":"x"}"#.into()))).await;
        let cloud = Cloud::with_urls(&Net::new().unwrap(), &api, &mojang);
        let err = cloud.sign_in(&msa_account()).await.unwrap_err();
        assert!(err.to_string().contains("sign in to Minecraft again"));
    }

    #[tokio::test]
    async fn gallery_calls_and_errors() {
        let skin = r#"{"id":"skn_1","name":"Knight","model":"slim","tags":["pvp"],"width":64,"height":64,
            "owner":{"uuid":"u","name":"N"},"created":1,"likes":2,"downloads":3,
            "texture":"TEX","liked":true}"#;
        let (api, seen) = mock(Arc::new(move |r| {
            match (r.method.as_str(), r.path.as_str()) {
                ("GET", p) if p.starts_with("/v1/skins?") => {
                    (200, vec![], format!(r#"{{"skins":[{skin}],"next":"c2"}}"#))
                }
                ("POST", "/v1/skins") => (
                    409,
                    vec![("x-skin-id".into(), "skn_old".into())],
                    r#"{"error":"duplicate","message":"That skin is already in the gallery."}"#
                        .into(),
                ),
                ("POST", "/v1/skins/skn_1/like") => {
                    (200, vec![], r#"{"liked":true,"likes":3}"#.into())
                }
                ("DELETE", "/v1/skins/skn_1/like") => {
                    (200, vec![], r#"{"liked":false,"likes":2}"#.into())
                }
                ("POST", "/v1/skins/skn_1/report") => (
                    429,
                    vec![("retry-after".into(), "60".into())],
                    r#"{"error":"rate_limited","message":"Too many tries."}"#.into(),
                ),
                _ => (500, vec![], "oops".into()),
            }
        }))
        .await;
        let cloud = Cloud::with_urls(&Net::new().unwrap(), &api, "http://127.0.0.1:1");
        let q = SkinQuery {
            sort: Some("popular".into()),
            tag: Some("pvp".into()),
            q: Some("dark knight".into()),
            ..Default::default()
        };
        let page = cloud.skins(&q, Some("amb_t")).await.unwrap();
        assert_eq!(page.next.as_deref(), Some("c2"));
        assert_eq!(page.skins[0].model, "slim");
        assert_eq!(page.skins[0].liked, Some(true));
        {
            let s = seen.lock().unwrap();
            assert_eq!(s[0].path, "/v1/skins?sort=popular&tag=pvp&q=dark%20knight");
            assert_eq!(s[0].auth.as_deref(), Some("Bearer amb_t"));
        }

        let dup = cloud
            .upload(
                "amb_t",
                &NewSkin {
                    name: "K".into(),
                    model: "classic".into(),
                    tags: vec![],
                    png: vec![1, 2, 3],
                },
            )
            .await
            .unwrap_err();
        let dup = dup.downcast_ref::<ApiError>().unwrap();
        assert_eq!(
            (dup.status, dup.code.as_str(), dup.skin_id.as_deref()),
            (409, "duplicate", Some("skn_old"))
        );
        let body: serde_json::Value = serde_json::from_str(&seen.lock().unwrap()[1].body).unwrap();
        assert_eq!(body["png"], "AQID");

        assert_eq!(
            cloud.set_like("amb_t", "skn_1", true).await.unwrap(),
            LikeState {
                liked: true,
                likes: 3
            }
        );
        assert!(!cloud.set_like("amb_t", "skn_1", false).await.unwrap().liked);

        let limited = cloud.report("amb_t", "skn_1", "spam").await.unwrap_err();
        assert_eq!(
            limited.downcast_ref::<ApiError>().unwrap().retry_after,
            Some(60)
        );
        assert!(cloud.report("amb_t", "skn_1", "boring").await.is_err());

        let broken = cloud.skin("skn_x", None).await.unwrap_err();
        assert_eq!(
            broken.downcast_ref::<ApiError>().unwrap().code,
            "unavailable"
        );
    }

    #[tokio::test]
    async fn download_only_fetches_textures_from_the_api() {
        let (api, _) = mock(Arc::new(|r| match r.path.as_str() {
            "/v1/skins/skn_1/download" => (
                200,
                vec![],
                r#"{"texture":"https://evil.example/x.png"}"#.into(),
            ),
            _ => (404, vec![], "{}".into()),
        }))
        .await;
        let cloud = Cloud::with_urls(&Net::new().unwrap(), &api, "http://127.0.0.1:1");
        assert!(cloud.download("skn_1", None).await.is_err());
    }

    #[test]
    fn query_strings_are_encoded() {
        assert_eq!(SkinQuery::default().to_query(), "");
        let q = SkinQuery {
            q: Some("a&b=c".into()),
            limit: Some(10),
            ..Default::default()
        };
        assert_eq!(q.to_query(), "q=a%26b%3Dc&limit=10");
    }

    #[test]
    fn session_store_round_trip() {
        let dir = std::env::temp_dir().join(format!("swoop-cloud-test-{}", std::process::id()));
        let path = dir.join("cloud.json");
        let _ = std::fs::remove_dir_all(&dir);
        let mut store = SessionStore::load_from(&path).unwrap();
        store.put(CloudSession {
            uuid: "aa".into(),
            name: "A".into(),
            token: "amb_1".into(),
            expires_at: 100,
        });
        store.put(CloudSession {
            uuid: "aa".into(),
            name: "A".into(),
            token: "amb_2".into(),
            expires_at: 200,
        });
        store.save_to(&path).unwrap();
        let loaded = SessionStore::load_from(&path).unwrap();
        assert_eq!(loaded.sessions.len(), 1);
        assert_eq!(
            loaded.get("aa", 150).map(|s| s.token.as_str()),
            Some("amb_2")
        );
        assert!(loaded.get("aa", 250).is_none());
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Two accounts signing in at the same moment both stay signed in.
    #[test]
    fn session_changes_take_turns() {
        let dir = crate::net::tests::temp("cloud-turns");
        let path = dir.join("cloud.json");
        let secrets = dir.join("secrets.json");
        let session = |i: usize| CloudSession {
            uuid: format!("{i:032x}"),
            name: format!("P{i}"),
            token: format!("t{i}"),
            expires_at: 100,
        };
        std::thread::scope(|s| {
            for i in 0..8 {
                let (path, secrets) = (&path, &secrets);
                s.spawn(move || {
                    let store = crate::secrets::FileStore::new(secrets.clone());
                    SessionStore::update_with(path, &store, |s| s.put(session(i))).unwrap();
                });
            }
        });
        let store = crate::secrets::FileStore::new(secrets);
        let all = SessionStore::load_with(&path, &store).unwrap();
        assert_eq!(all.sessions.len(), 8);
        for i in 0..8 {
            assert_eq!(all.get(&format!("{i:032x}"), 0), Some(&session(i)));
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn deleting_the_account_is_a_signed_in_delete() {
        let (base, seen) = mock(std::sync::Arc::new(|_| {
            (200, vec![], r#"{"ok":true}"#.into())
        }))
        .await;
        let cloud = Cloud::with_urls(&Net::new().unwrap(), &base, &base);
        cloud.delete_account("tok").await.unwrap();
        let seen = seen.lock().unwrap();
        assert_eq!(seen.len(), 1);
        assert_eq!(
            (seen[0].method.as_str(), seen[0].path.as_str()),
            ("DELETE", "/v1/me")
        );
        assert_eq!(seen[0].auth.as_deref(), Some("Bearer tok"));
    }
}
