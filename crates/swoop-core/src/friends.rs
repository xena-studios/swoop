//! Friends on Swoop's API (`/v1/friends`, docs/swoop-api.md "Friends"): the list with each
//! friend's presence, requests by Minecraft name, accepting, declining, removing, blocking,
//! privacy settings, direct messages and party invites. Every call carries the player's
//! session token (cloud.rs). The live part (presence as it changes, messages and invites as
//! they arrive) comes over the presence socket in presence.rs.

use crate::cloud::Cloud;
use anyhow::{Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::json;

/// What a friend shows: offline, online in the launcher, or in game.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Presence {
    /// "offline", "online" or "in_game".
    pub state: String,
    /// In game: the game version ("1.8.9").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    /// In game: the instance's loader ("fabric", "forge", "vanilla", …).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub loader: Option<String>,
    /// In game on a server, when they share it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server: Option<String>,
    /// Unix seconds this state began (0 when never seen).
    #[serde(default)]
    pub since: u64,
}

impl Presence {
    pub fn offline() -> Self {
        Self {
            state: "offline".into(),
            version: None,
            loader: None,
            server: None,
            since: 0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Friend {
    pub uuid: String,
    pub name: String,
    /// Friends since (unix seconds).
    pub since: u64,
    pub presence: Presence,
}

/// Someone in a request or the blocked list.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Person {
    pub uuid: String,
    pub name: String,
    /// When the request was made or the block began.
    pub since: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct FriendList {
    pub friends: Vec<Friend>,
    /// Requests to you.
    pub incoming: Vec<Person>,
    /// Your requests, not answered yet.
    pub outgoing: Vec<Person>,
    /// Players you blocked.
    pub blocked: Vec<Person>,
    /// What friends see of you.
    #[serde(default)]
    pub me: Option<Presence>,
}

/// Privacy: who may send you requests, whether friends see your server, appearing offline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FriendSettings {
    /// "everyone", "friends_of_friends" or "none".
    pub allow_requests: String,
    pub show_server: bool,
    pub appear_offline: bool,
}

pub const ALLOW_REQUESTS: [&str; 3] = ["everyone", "friends_of_friends", "none"];

/// A request just sent: "pending", or "accepted" when they had already asked you.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RequestSent {
    pub uuid: String,
    pub name: String,
    pub state: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Message {
    pub id: String,
    pub from: String,
    pub to: String,
    pub text: String,
    /// Unix seconds.
    pub at: u64,
    #[serde(default)]
    pub delivered: bool,
}

/// An invite to join a friend: a server address, an `swoop://join/…` link, or both.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Invite {
    pub id: String,
    pub from: String,
    #[serde(rename = "fromName")]
    pub from_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub link: Option<String>,
    pub at: u64,
}

/// Something done to a friend or a request.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FriendAction {
    Accept,
    Decline,
    Cancel,
    Remove,
    Block,
    Unblock,
}

impl FriendAction {
    fn route(self, uuid: &str) -> (reqwest::Method, String) {
        let base = format!("/v1/friends/{uuid}");
        match self {
            Self::Remove => (reqwest::Method::DELETE, base),
            Self::Accept => (reqwest::Method::POST, format!("{base}/accept")),
            Self::Decline => (reqwest::Method::POST, format!("{base}/decline")),
            Self::Cancel => (reqwest::Method::POST, format!("{base}/cancel")),
            Self::Block => (reqwest::Method::POST, format!("{base}/block")),
            Self::Unblock => (reqwest::Method::POST, format!("{base}/unblock")),
        }
    }
}

/// A player's UUID as the API takes it: 32 lowercase hex characters.
fn player_id(uuid: &str) -> Result<String> {
    let id = uuid.replace('-', "").to_ascii_lowercase();
    if id.len() != 32 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
        bail!("that isn't a player id");
    }
    Ok(id)
}

/// The `swoop://join/…` link for a server address (links.rs reads these).
pub fn join_link(address: &str) -> String {
    let mut out = String::from("swoop://join/");
    for b in address.trim().bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_' | b':' | b'[' | b']') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

impl Cloud {
    pub async fn friends(&self, token: &str) -> Result<FriendList> {
        self.send(self.client().get(self.url("/v1/friends")), Some(token))
            .await
    }

    /// Asks a player to be friends, by their Minecraft name.
    pub async fn add_friend(&self, token: &str, name: &str) -> Result<RequestSent> {
        let name = name.trim();
        if name.is_empty()
            || name.len() > 16
            || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
        {
            bail!("That isn't a Minecraft name.");
        }
        self.send(
            self.client()
                .post(self.url("/v1/friends/requests"))
                .json(&json!({ "name": name })),
            Some(token),
        )
        .await
    }

    pub async fn friend_action(&self, token: &str, uuid: &str, action: FriendAction) -> Result<()> {
        let (method, path) = action.route(&player_id(uuid)?);
        let _: serde_json::Value = self
            .send(self.client().request(method, self.url(&path)), Some(token))
            .await?;
        Ok(())
    }

    pub async fn friend_settings(&self, token: &str) -> Result<FriendSettings> {
        self.send(
            self.client().get(self.url("/v1/friends/settings")),
            Some(token),
        )
        .await
    }

    pub async fn set_friend_settings(
        &self,
        token: &str,
        settings: &FriendSettings,
    ) -> Result<FriendSettings> {
        if !ALLOW_REQUESTS.contains(&settings.allow_requests.as_str()) {
            bail!("allowRequests is one of {}", ALLOW_REQUESTS.join(", "));
        }
        self.send(
            self.client()
                .post(self.url("/v1/friends/settings"))
                .json(settings),
            Some(token),
        )
        .await
    }

    /// The conversation with a friend, oldest first (the last 50, a week at most).
    pub async fn messages(&self, token: &str, uuid: &str) -> Result<Vec<Message>> {
        #[derive(Deserialize)]
        struct Messages {
            messages: Vec<Message>,
        }
        let path = format!("/v1/friends/{}/messages", player_id(uuid)?);
        let m: Messages = self
            .send(self.client().get(self.url(&path)), Some(token))
            .await?;
        Ok(m.messages)
    }

    pub async fn send_message(&self, token: &str, uuid: &str, text: &str) -> Result<Message> {
        #[derive(Deserialize)]
        struct Sent {
            message: Message,
        }
        let text = text.trim();
        if text.is_empty() || text.chars().count() > 500 {
            bail!("A message is 1 to 500 characters.");
        }
        let path = format!("/v1/friends/{}/messages", player_id(uuid)?);
        let s: Sent = self
            .send(
                self.client()
                    .post(self.url(&path))
                    .json(&json!({ "text": text })),
                Some(token),
            )
            .await?;
        Ok(s.message)
    }

    /// Invites a friend to a server: its address and the matching `swoop://join/…` link.
    pub async fn invite(&self, token: &str, uuid: &str, server: &str) -> Result<Invite> {
        #[derive(Deserialize)]
        struct Sent {
            invite: Invite,
        }
        let server = server.trim();
        if server.is_empty() {
            bail!("Join a server first.");
        }
        let path = format!("/v1/friends/{}/invite", player_id(uuid)?);
        let s: Sent = self
            .send(
                self.client()
                    .post(self.url(&path))
                    .json(&json!({ "server": server, "link": join_link(server) })),
                Some(token),
            )
            .await?;
        Ok(s.invite)
    }

    /// The presence socket's address: the API's, as ws:// or wss://.
    pub fn presence_url(&self) -> String {
        let base = self.url("/v1/presence/connect");
        if let Some(rest) = base.strip_prefix("https://") {
            format!("wss://{rest}")
        } else if let Some(rest) = base.strip_prefix("http://") {
            format!("ws://{rest}")
        } else {
            base
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Net;
    use crate::cloud::ApiError;
    use crate::cloud::tests::{Seen, mock};
    use std::sync::Arc;

    const A: &str = "0123456789abcdef0123456789abcdef";

    #[tokio::test]
    async fn every_route_with_the_session() {
        let (api, seen) = mock(Arc::new(|r: &Seen| {
            let body = match (r.method.as_str(), r.path.as_str()) {
                ("GET", "/v1/friends") => {
                    r#"{"friends":[{"uuid":"u1","name":"Bo","since":5,
                    "presence":{"state":"in_game","version":"1.8.9","loader":"fabric","server":"pvp.example.net","since":9}}],
                    "incoming":[{"uuid":"u2","name":"Cy","since":3}],"outgoing":[],"blocked":[],
                    "me":{"state":"online","since":1}}"#
                }
                ("POST", "/v1/friends/requests") => r#"{"uuid":"u3","name":"Dee","state":"pending"}"#,
                ("GET", "/v1/friends/settings") | ("POST", "/v1/friends/settings") => {
                    r#"{"allowRequests":"friends_of_friends","showServer":false,"appearOffline":false}"#
                }
                ("GET", p) if p.ends_with("/messages") => {
                    r#"{"messages":[{"id":"msg_1","from":"u1","to":"me","text":"hi","at":4,"delivered":true}]}"#
                }
                ("POST", p) if p.ends_with("/messages") => {
                    r#"{"message":{"id":"msg_2","from":"me","to":"u1","text":"yo","at":5,"delivered":true}}"#
                }
                ("POST", p) if p.ends_with("/invite") => {
                    r#"{"invite":{"id":"inv_1","from":"me","fromName":"Ada","server":"a.net","link":"swoop://join/a.net","at":6}}"#
                }
                _ => r#"{"ok":true}"#,
            };
            (200, vec![], body.to_string())
        }))
        .await;
        let cloud = Cloud::with_urls(&Net::new().unwrap(), &api, "http://127.0.0.1:1");

        let list = cloud.friends("amb_t").await.unwrap();
        assert_eq!(
            list.friends[0].presence.server.as_deref(),
            Some("pvp.example.net")
        );
        assert_eq!(list.incoming[0].name, "Cy");
        assert_eq!(list.me.unwrap().state, "online");

        let sent = cloud.add_friend("amb_t", " Dee ").await.unwrap();
        assert_eq!(sent.state, "pending");
        assert!(cloud.add_friend("amb_t", "no spaces").await.is_err());

        for action in [
            FriendAction::Accept,
            FriendAction::Decline,
            FriendAction::Cancel,
            FriendAction::Remove,
            FriendAction::Block,
            FriendAction::Unblock,
        ] {
            cloud
                .friend_action("amb_t", &A.to_uppercase(), action)
                .await
                .unwrap();
        }
        assert!(
            cloud
                .friend_action("amb_t", "../../admin", FriendAction::Block)
                .await
                .is_err()
        );

        let settings = cloud.friend_settings("amb_t").await.unwrap();
        assert_eq!(settings.allow_requests, "friends_of_friends");
        cloud.set_friend_settings("amb_t", &settings).await.unwrap();
        let bad = FriendSettings {
            allow_requests: "anyone".into(),
            ..settings
        };
        assert!(cloud.set_friend_settings("amb_t", &bad).await.is_err());

        assert_eq!(cloud.messages("amb_t", A).await.unwrap()[0].text, "hi");
        assert_eq!(
            cloud.send_message("amb_t", A, " yo ").await.unwrap().id,
            "msg_2"
        );
        assert!(cloud.send_message("amb_t", A, "   ").await.is_err());
        let inv = cloud.invite("amb_t", A, "a.net").await.unwrap();
        assert_eq!(inv.from_name, "Ada");

        let seen = seen.lock().unwrap();
        let routes: Vec<String> = seen
            .iter()
            .map(|r| format!("{} {}", r.method, r.path))
            .collect();
        assert_eq!(
            routes,
            [
                "GET /v1/friends".to_string(),
                "POST /v1/friends/requests".into(),
                format!("POST /v1/friends/{A}/accept"),
                format!("POST /v1/friends/{A}/decline"),
                format!("POST /v1/friends/{A}/cancel"),
                format!("DELETE /v1/friends/{A}"),
                format!("POST /v1/friends/{A}/block"),
                format!("POST /v1/friends/{A}/unblock"),
                "GET /v1/friends/settings".into(),
                "POST /v1/friends/settings".into(),
                format!("GET /v1/friends/{A}/messages"),
                format!("POST /v1/friends/{A}/messages"),
                format!("POST /v1/friends/{A}/invite"),
            ]
        );
        assert!(
            seen.iter()
                .all(|r| r.auth.as_deref() == Some("Bearer amb_t"))
        );
        let request: serde_json::Value = serde_json::from_str(&seen[1].body).unwrap();
        assert_eq!(request, json!({ "name": "Dee" }));
        let invite: serde_json::Value = serde_json::from_str(&seen[12].body).unwrap();
        assert_eq!(
            invite,
            json!({ "server": "a.net", "link": "swoop://join/a.net" })
        );
    }

    #[tokio::test]
    async fn errors_keep_their_codes() {
        let (api, _) = mock(Arc::new(|_: &Seen| {
            (
                403,
                vec![],
                r#"{"error":"not_accepting","message":"Bo isn't taking friend requests."}"#.into(),
            )
        }))
        .await;
        let cloud = Cloud::with_urls(&Net::new().unwrap(), &api, "http://127.0.0.1:1");
        let e = cloud.add_friend("amb_t", "Bo").await.unwrap_err();
        let e = e.downcast_ref::<ApiError>().unwrap();
        assert_eq!((e.status, e.code.as_str()), (403, "not_accepting"));
    }

    #[test]
    fn links_and_socket_addresses() {
        assert_eq!(join_link("pvp.example.net"), "swoop://join/pvp.example.net");
        assert_eq!(join_link("a.net:25566"), "swoop://join/a.net:25566");
        assert_eq!(join_link("a b"), "swoop://join/a%20b");
        let net = Net::new().unwrap();
        assert_eq!(
            Cloud::with_urls(&net, "https://api.swoopclient.com/", "x").presence_url(),
            "wss://api.swoopclient.com/v1/presence/connect"
        );
        assert_eq!(
            Cloud::with_urls(&net, "http://localhost:8787", "x").presence_url(),
            "ws://localhost:8787/v1/presence/connect"
        );
    }
}
