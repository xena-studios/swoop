//! The launcher-to-game bridge (docs/core-social.md, "The bridge"): one loopback socket per
//! running game. Friend events go in (presence, messages, invites); the game's requests come
//! out (accept an invite, reply, invite a friend, the server it's on) and are carried out by
//! the launcher's own REST calls, so the Swoop session token never enters the game.
//!
//! [`Bridge::start`] listens on `127.0.0.1`, writes `<game dir>/swoop/bridge.json` with the
//! port and a token made for this launch, and serves every game that connects with it. Lines
//! are UTF-8 JSON, one object each, at most 64 KiB. Dropping the bridge closes it and removes
//! the file.
//!
//! [`Social`] turns the presence socket's events into the lines the game reads, and keeps the
//! friends list and received invites the bridge answers from. [`server_in_log`] reads the
//! server a game joins from its log, for every version, without mod code.

use crate::friends::{FriendList, Invite, Message, Presence};
use crate::presence::PresenceEvent;
use anyhow::{Context, Result};
use futures::future::BoxFuture;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::broadcast;

pub const PROTOCOL: u32 = 1;
/// The longest line either side may send.
pub const MAX_LINE: usize = 64 * 1024;
/// The game has this long to say hello.
pub const HELLO_TIMEOUT: Duration = Duration::from_secs(5);
/// Invites can be accepted for this long (the API keeps them ten minutes too).
pub const INVITE_SECONDS: u64 = 600;

/// `<game dir>/swoop/bridge.json`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BridgeFile {
    pub version: u32,
    pub port: u16,
    /// Made for this launch; proves the game can read its own folder. Not the session.
    pub token: String,
    /// Swoop's API, for the mod's public lookups.
    pub api: String,
    /// The player's UUID without dashes.
    pub player: String,
}

pub fn file_path(game_dir: &Path) -> PathBuf {
    game_dir.join("swoop").join("bridge.json")
}

/// Someone on the friends list, as the game sees them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FriendView {
    pub uuid: String,
    pub name: String,
    /// "offline", "online" or "in_game".
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Me {
    pub uuid: String,
    pub name: String,
}

/// A line the launcher sends.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ToGame {
    Welcome {
        protocol: u32,
        me: Option<Me>,
        friends: Vec<FriendView>,
    },
    Friends {
        friends: Vec<FriendView>,
    },
    Presence {
        uuid: String,
        name: String,
        state: String,
        version: Option<String>,
        server: Option<String>,
    },
    Message {
        id: String,
        from: String,
        name: String,
        text: String,
        at: u64,
    },
    Invite {
        id: String,
        from: String,
        name: String,
        server: Option<String>,
        at: u64,
    },
    /// A friend played an emote.
    Emote {
        uuid: String,
        id: String,
    },
    SignedOut,
    Result {
        #[serde(rename = "ref")]
        reference: String,
        ok: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        error: Option<String>,
    },
    Join {
        #[serde(rename = "ref")]
        reference: String,
        server: String,
    },
    Pong,
}

impl ToGame {
    pub fn line(&self) -> String {
        let mut s = serde_json::to_string(self).unwrap_or_default();
        s.push('\n');
        s
    }
}

/// A line the game sends.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum FromGame {
    Hello {
        token: String,
        #[serde(default)]
        protocol: u32,
        #[serde(default)]
        client: String,
    },
    Ping,
    Server {
        #[serde(default)]
        address: Option<String>,
    },
    AcceptInvite {
        #[serde(rename = "ref", default)]
        reference: String,
        id: String,
    },
    Reply {
        #[serde(rename = "ref", default)]
        reference: String,
        to: String,
        text: String,
    },
    Invite {
        #[serde(rename = "ref", default)]
        reference: String,
        to: String,
    },
    Emote {
        id: String,
    },
}

/// What the game asks the launcher to do.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Request {
    /// The game joined a server (`Some`) or left it (`None`). Nothing is answered.
    Server(Option<String>),
    AcceptInvite {
        id: String,
    },
    Reply {
        to: String,
        text: String,
    },
    Invite {
        to: String,
    },
    /// The player played an emote: show friends. Nothing is answered.
    Emote(String),
}

/// The launcher's answer to a request.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Answer {
    Ok,
    /// An accepted invite: connect to this server.
    Join(String),
    Failed(String),
}

impl Answer {
    fn to_line(&self, reference: String) -> ToGame {
        match self {
            Answer::Ok => ToGame::Result {
                reference,
                ok: true,
                error: None,
            },
            Answer::Join(server) => ToGame::Join {
                reference,
                server: server.clone(),
            },
            Answer::Failed(e) => ToGame::Result {
                reference,
                ok: false,
                error: Some(e.clone()),
            },
        }
    }
}

/// Carries out the game's requests (the desktop app's REST calls).
pub type Handler = Arc<dyn Fn(Request) -> BoxFuture<'static, Answer> + Send + Sync>;
/// The `welcome` line for a game that just said hello.
pub type Welcome = Arc<dyn Fn() -> ToGame + Send + Sync>;

/// A running bridge. Dropping it stops it and removes `bridge.json`.
pub struct Bridge {
    file: PathBuf,
    tx: broadcast::Sender<String>,
    task: tokio::task::JoinHandle<()>,
    port: u16,
}

impl Bridge {
    /// Listens on a free loopback port and writes `bridge.json` into `game_dir`. Needs a Tokio
    /// runtime.
    pub async fn start(
        game_dir: &Path,
        api: &str,
        player: &str,
        welcome: Welcome,
        handler: Handler,
    ) -> Result<Bridge> {
        let listener = TcpListener::bind(("127.0.0.1", 0))
            .await
            .context("opening the game bridge")?;
        let port = listener.local_addr()?.port();
        let token = new_token();
        let file = file_path(game_dir);
        write_owner_only(
            &file,
            &serde_json::to_vec_pretty(&BridgeFile {
                version: 1,
                port,
                token: token.clone(),
                api: api.trim_end_matches('/').to_string(),
                player: player.replace('-', "").to_ascii_lowercase(),
            })?,
        )
        .context("writing swoop/bridge.json")?;
        let (tx, _) = broadcast::channel(256);
        let task = tokio::spawn(accept(listener, token, tx.clone(), welcome, handler));
        Ok(Bridge {
            file,
            tx,
            task,
            port,
        })
    }

    /// Sends a line to every connected game (dropped when none is connected).
    pub fn send(&self, line: &ToGame) {
        let _ = self.tx.send(line.line());
    }

    pub fn port(&self) -> u16 {
        self.port
    }
}

impl Drop for Bridge {
    fn drop(&mut self) {
        self.task.abort();
        let _ = std::fs::remove_file(&self.file);
    }
}

/// 128 random bits: two SipHash keys the OS seeded at random (as links.rs makes the launch
/// key), with no extra dependency for a value that only guards a loopback port for one launch.
fn new_token() -> String {
    use std::hash::{BuildHasher, Hasher};
    let part = || {
        let mut h = std::collections::hash_map::RandomState::new().build_hasher();
        h.write_u128(
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_nanos()),
        );
        h.finish()
    };
    format!("{:016x}{:016x}", part(), part())
}

fn write_owner_only(path: &Path, bytes: &[u8]) -> Result<()> {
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
        f.write_all(bytes)?;
    }
    std::fs::rename(&tmp, path)?;
    Ok(())
}

async fn accept(
    listener: TcpListener,
    token: String,
    tx: broadcast::Sender<String>,
    welcome: Welcome,
    handler: Handler,
) {
    while let Ok((sock, peer)) = listener.accept().await {
        if !peer.ip().is_loopback() {
            continue;
        }
        tokio::spawn(serve(
            sock,
            token.clone(),
            tx.subscribe(),
            welcome.clone(),
            handler.clone(),
        ));
    }
}

/// Reads one line of at most [`MAX_LINE`] bytes; None at the end or past the limit.
async fn read_line<R: tokio::io::AsyncBufRead + Unpin>(r: &mut R) -> Option<String> {
    let mut buf = Vec::new();
    loop {
        let chunk = r.fill_buf().await.ok()?;
        if chunk.is_empty() {
            return None;
        }
        let (take, done) = match chunk.iter().position(|b| *b == b'\n') {
            Some(i) => (i + 1, true),
            None => (chunk.len(), false),
        };
        buf.extend_from_slice(&chunk[..take]);
        r.consume(take);
        if buf.len() > MAX_LINE + 1 {
            return None;
        }
        if done {
            return Some(String::from_utf8_lossy(&buf).trim_end().to_string());
        }
    }
}

async fn serve(
    sock: TcpStream,
    token: String,
    mut events: broadcast::Receiver<String>,
    welcome: Welcome,
    handler: Handler,
) {
    let (read, mut write) = sock.into_split();
    let mut read = BufReader::new(read);
    // The first line must be hello with this launch's token.
    let hello = tokio::time::timeout(HELLO_TIMEOUT, read_line(&mut read)).await;
    let ok = matches!(
        hello.ok().flatten().and_then(|l| serde_json::from_str::<FromGame>(&l).ok()),
        Some(FromGame::Hello { token: t, .. }) if constant_eq(&t, &token)
    );
    if !ok {
        return;
    }
    if write.write_all(welcome().line().as_bytes()).await.is_err() {
        return;
    }
    let (out_tx, mut out_rx) = tokio::sync::mpsc::channel::<String>(64);
    let writer = tokio::spawn(async move {
        loop {
            let line = tokio::select! {
                l = out_rx.recv() => match l { Some(l) => l, None => return },
                e = events.recv() => match e {
                    Ok(l) => l,
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(broadcast::error::RecvError::Closed) => return,
                },
            };
            if write.write_all(line.as_bytes()).await.is_err() {
                return;
            }
        }
    });
    while let Some(line) = read_line(&mut read).await {
        let Ok(msg) = serde_json::from_str::<FromGame>(&line) else {
            continue; // unknown or malformed: ignored
        };
        let (request, reference) = match msg {
            FromGame::Hello { .. } => continue,
            FromGame::Ping => {
                let _ = out_tx.send(ToGame::Pong.line()).await;
                continue;
            }
            FromGame::Server { address } => (
                Request::Server(
                    address
                        .map(|a| a.trim().to_string())
                        .filter(|a| !a.is_empty()),
                ),
                None,
            ),
            FromGame::AcceptInvite { reference, id } => {
                (Request::AcceptInvite { id }, Some(reference))
            }
            FromGame::Reply {
                reference,
                to,
                text,
            } => (Request::Reply { to, text }, Some(reference)),
            FromGame::Emote { id } => (Request::Emote(id), None),
            FromGame::Invite { reference, to } => (Request::Invite { to }, Some(reference)),
        };
        let handler = handler.clone();
        let out_tx = out_tx.clone();
        tokio::spawn(async move {
            let answer = handler(request).await;
            if let Some(reference) = reference {
                let _ = out_tx.send(answer.to_line(reference).line()).await;
            }
        });
    }
    writer.abort();
}

fn constant_eq(a: &str, b: &str) -> bool {
    a.len() == b.len()
        && a.bytes()
            .zip(b.bytes())
            .fold(0u8, |acc, (x, y)| acc | (x ^ y))
            == 0
}

// ---------- what the game hears about friends ----------

/// The friends side of the bridge: who the player is, their friends with presence, and the
/// invites received. Fed by the presence socket and the friends list; read by every bridge.
#[derive(Debug, Default, Clone)]
pub struct Social {
    me: Option<Me>,
    friends: HashMap<String, (String, Presence)>,
    /// Presence that arrived before the list had the friend's name.
    early: HashMap<String, Presence>,
    invites: HashMap<String, Invite>,
}

impl Social {
    pub fn me(&self) -> Option<&Me> {
        self.me.as_ref()
    }

    pub fn welcome(&self) -> ToGame {
        ToGame::Welcome {
            protocol: PROTOCOL,
            me: self.me.clone(),
            friends: self.friend_views(),
        }
    }

    fn friend_views(&self) -> Vec<FriendView> {
        let mut out: Vec<FriendView> = self
            .friends
            .iter()
            .map(|(uuid, (name, p))| FriendView {
                uuid: uuid.clone(),
                name: name.clone(),
                state: p.state.clone(),
                server: p.server.clone(),
            })
            .collect();
        out.sort_by_key(|f| f.name.to_lowercase());
        out
    }

    /// Signed in as `me` (or signed out with `None`, which forgets everything).
    pub fn set_me(&mut self, me: Option<Me>) -> Option<ToGame> {
        if self.me == me {
            return None;
        }
        let out = (self.me.is_some() && me.is_none()).then_some(ToGame::SignedOut);
        *self = Social {
            me,
            ..Social::default()
        };
        out
    }

    /// A fresh friends list: the `friends` line.
    pub fn set_list(&mut self, list: &FriendList) -> ToGame {
        let mut next = HashMap::new();
        for f in &list.friends {
            let presence = self
                .early
                .remove(&f.uuid)
                .or_else(|| self.friends.get(&f.uuid).map(|(_, p)| p.clone()))
                .unwrap_or_else(|| f.presence.clone());
            next.insert(f.uuid.clone(), (f.name.clone(), presence));
        }
        self.friends = next;
        ToGame::Friends {
            friends: self.friend_views(),
        }
    }

    /// What the game should hear about a presence socket event (often nothing). `now` is unix
    /// seconds; `FriendsChanged` and `Hello` also mean the list should be fetched again, which
    /// the caller does.
    pub fn apply(&mut self, event: &PresenceEvent, now: u64) -> Vec<ToGame> {
        self.invites.retain(|_, i| i.at + INVITE_SECONDS > now);
        match event {
            PresenceEvent::Hello {
                presence, invites, ..
            } => {
                for (uuid, p) in presence {
                    self.set_presence(uuid, p.clone());
                }
                for i in invites {
                    if i.at + INVITE_SECONDS > now {
                        self.invites.insert(i.id.clone(), i.clone());
                    }
                }
                // Waiting messages and invites aren't replayed into a running game: they're in
                // the launcher's Friends sheet. Only presence, as a fresh list.
                vec![ToGame::Friends {
                    friends: self.friend_views(),
                }]
            }
            PresenceEvent::Presence { uuid, presence } => {
                self.set_presence(uuid, presence.clone());
                match self.friends.get(uuid) {
                    Some((name, p)) => vec![ToGame::Presence {
                        uuid: uuid.clone(),
                        name: name.clone(),
                        state: p.state.clone(),
                        version: p.version.clone(),
                        server: p.server.clone(),
                    }],
                    None => Vec::new(),
                }
            }
            PresenceEvent::Message { message } => self.message(message),
            PresenceEvent::Invite { invite } => {
                self.invites.insert(invite.id.clone(), invite.clone());
                vec![ToGame::Invite {
                    id: invite.id.clone(),
                    from: invite.from.clone(),
                    name: invite.from_name.clone(),
                    server: invite.server.clone(),
                    at: invite.at,
                }]
            }
            // Only from someone on the list: what the game draws comes from friends alone.
            PresenceEvent::Emote { uuid, id } if self.is_friend(uuid) => vec![ToGame::Emote {
                uuid: uuid.clone(),
                id: id.clone(),
            }],
            PresenceEvent::Emote { .. }
            | PresenceEvent::Connection { .. }
            | PresenceEvent::FriendsChanged
            | PresenceEvent::Error { .. } => Vec::new(),
        }
    }

    fn set_presence(&mut self, uuid: &str, p: Presence) {
        match self.friends.get_mut(uuid) {
            Some(entry) => entry.1 = p,
            None => {
                self.early.insert(uuid.to_string(), p);
            }
        }
    }

    fn message(&self, m: &Message) -> Vec<ToGame> {
        // Your own sent copies (for your other launchers) stay out of the game.
        if self.me.as_ref().is_some_and(|me| me.uuid == m.from) {
            return Vec::new();
        }
        let name = self
            .friends
            .get(&m.from)
            .map_or_else(|| "A friend".to_string(), |(n, _)| n.clone());
        vec![ToGame::Message {
            id: m.id.clone(),
            from: m.from.clone(),
            name,
            text: m.text.clone(),
            at: m.at,
        }]
    }

    /// The server an invite points at, if it's one received in the last ten minutes.
    pub fn invite_server(&self, id: &str, now: u64) -> Result<String, String> {
        let invite = self
            .invites
            .get(id)
            .filter(|i| i.at + INVITE_SECONDS > now)
            .ok_or_else(|| "That invite has expired.".to_string())?;
        invite
            .server
            .clone()
            .or_else(|| {
                invite
                    .link
                    .as_deref()
                    .and_then(|l| l.strip_prefix("swoop://join/"))
                    .map(percent_decode)
            })
            .filter(|s| !s.trim().is_empty())
            .ok_or_else(|| "That invite has no server to join.".to_string())
    }

    pub fn is_friend(&self, uuid: &str) -> bool {
        self.friends.contains_key(uuid)
    }
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%'
            && i + 2 < b.len()
            && let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16)
        {
            out.push(v);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

// ---------- the server, from the game's log ----------

/// A change of server read from the game's log.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LogServer {
    /// "Connecting to host, port": the game joined a server.
    Joined(String),
    /// The integrated server started: a singleplayer world, so no server.
    Left,
}

/// Reads one log line. Vanilla logs "Connecting to <host>, <port>" when it joins a server
/// (every version from 1.7 to today) and "Starting integrated minecraft server" when a
/// singleplayer world opens. Leaving a server isn't logged; the mod reports that over the
/// bridge.
pub fn server_in_log(line: &str) -> Option<LogServer> {
    if line.contains("Starting integrated minecraft server") {
        return Some(LogServer::Left);
    }
    let i = line.find("Connecting to ")?;
    // Only the client's own line: "[Client thread/INFO]: Connecting to …" or "[Render
    // thread/INFO]: …", never a chat message (those come after "[CHAT]").
    if line.contains("[CHAT]") {
        return None;
    }
    let rest = &line[i + "Connecting to ".len()..];
    let (host, port) = rest.rsplit_once(", ")?;
    let port: u16 = port.trim().parse().ok()?;
    let host = host.trim();
    if host.is_empty()
        || host.len() > 253
        || !host.bytes().all(|b| {
            b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_' | b':' | b'[' | b']')
        })
    {
        return None;
    }
    Some(LogServer::Joined(if port == 25565 {
        host.to_string()
    } else {
        format!("{host}:{port}")
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::friends::Friend;
    use tokio::io::AsyncReadExt;

    fn temp(tag: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!("swoop-bridge-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        root
    }

    fn presence(state: &str, server: Option<&str>) -> Presence {
        Presence {
            state: state.into(),
            version: Some("1.8.9".into()),
            loader: None,
            server: server.map(Into::into),
            since: 1,
        }
    }

    fn list() -> FriendList {
        FriendList {
            friends: vec![Friend {
                uuid: "aa".into(),
                name: "Rook".into(),
                since: 1,
                presence: presence("offline", None),
            }],
            ..FriendList::default()
        }
    }

    #[test]
    fn reads_the_server_from_logs() {
        let j = |s: &str| Some(LogServer::Joined(s.into()));
        assert_eq!(
            server_in_log("[12:00:01] [Client thread/INFO]: Connecting to mc.hypixel.net, 25565"),
            j("mc.hypixel.net")
        );
        assert_eq!(
            server_in_log("[12:00:01] [Render thread/INFO]: Connecting to play.example.net, 25570"),
            j("play.example.net:25570")
        );
        assert_eq!(
            server_in_log("[main/INFO]: Starting integrated minecraft server version 1.12.2"),
            Some(LogServer::Left)
        );
        assert_eq!(
            server_in_log("[Client thread/INFO]: [CHAT] Connecting to lobby, 1"),
            None
        );
        assert_eq!(server_in_log("Connecting to bad host!, 25565"), None);
        assert_eq!(server_in_log("Connecting to x, port"), None);
        assert_eq!(server_in_log("nothing here"), None);
    }

    #[test]
    fn lines_follow_the_protocol() {
        let v: serde_json::Value = serde_json::from_str(
            ToGame::Result {
                reference: "7".into(),
                ok: false,
                error: Some("No.".into()),
            }
            .line()
            .trim(),
        )
        .unwrap();
        assert_eq!(
            v,
            serde_json::json!({ "type": "result", "ref": "7", "ok": false, "error": "No." })
        );
        let v: serde_json::Value = serde_json::from_str(ToGame::SignedOut.line().trim()).unwrap();
        assert_eq!(v, serde_json::json!({ "type": "signed_out" }));
        let m: FromGame =
            serde_json::from_str(r#"{"type":"accept_invite","ref":"3","id":"inv_1","x":1}"#)
                .unwrap();
        assert_eq!(
            m,
            FromGame::AcceptInvite {
                reference: "3".into(),
                id: "inv_1".into()
            }
        );
    }

    #[test]
    fn social_turns_presence_into_lines() {
        let mut s = Social::default();
        assert_eq!(
            s.set_me(Some(Me {
                uuid: "me".into(),
                name: "Ada".into()
            })),
            None
        );
        // Presence before the list: kept until the name is known.
        assert!(
            s.apply(
                &PresenceEvent::Presence {
                    uuid: "aa".into(),
                    presence: presence("online", None)
                },
                100
            )
            .is_empty()
        );
        let ToGame::Friends { friends } = s.set_list(&list()) else {
            panic!()
        };
        assert_eq!(friends[0].state, "online");
        let out = s.apply(
            &PresenceEvent::Presence {
                uuid: "aa".into(),
                presence: presence("in_game", Some("pvp.example.net")),
            },
            100,
        );
        assert_eq!(
            out,
            [ToGame::Presence {
                uuid: "aa".into(),
                name: "Rook".into(),
                state: "in_game".into(),
                version: Some("1.8.9".into()),
                server: Some("pvp.example.net".into()),
            }]
        );
        // Messages carry the friend's name; your own copies stay out.
        let msg = |from: &str| Message {
            id: "m".into(),
            from: from.into(),
            to: "x".into(),
            text: "you on?".into(),
            at: 5,
            delivered: true,
        };
        let out = s.apply(&PresenceEvent::Message { message: msg("aa") }, 100);
        assert!(matches!(&out[0], ToGame::Message { name, .. } if name == "Rook"));
        assert!(
            s.apply(&PresenceEvent::Message { message: msg("me") }, 100)
                .is_empty()
        );
        // Emotes come through from friends only.
        let emote = |uuid: &str| PresenceEvent::Emote {
            uuid: uuid.into(),
            id: "wave".into(),
        };
        assert_eq!(
            s.apply(&emote("aa"), 100),
            [ToGame::Emote {
                uuid: "aa".into(),
                id: "wave".into()
            }]
        );
        assert!(s.apply(&emote("zz"), 100).is_empty());
        // Signing out forgets everything and tells the game.
        assert_eq!(s.set_me(None), Some(ToGame::SignedOut));
        assert!(!s.is_friend("aa"));
    }

    #[test]
    fn invites_expire_and_fall_back_to_the_link() {
        let mut s = Social::default();
        let invite = |id: &str, server: Option<&str>, link: Option<&str>| Invite {
            id: id.into(),
            from: "aa".into(),
            from_name: "Rook".into(),
            server: server.map(Into::into),
            link: link.map(Into::into),
            at: 1000,
        };
        s.apply(
            &PresenceEvent::Invite {
                invite: invite("i1", Some("pvp.example.net"), None),
            },
            1000,
        );
        s.apply(
            &PresenceEvent::Invite {
                invite: invite("i2", None, Some("swoop://join/play.example.net%3A25570")),
            },
            1000,
        );
        assert_eq!(s.invite_server("i1", 1100).unwrap(), "pvp.example.net");
        assert_eq!(
            s.invite_server("i2", 1100).unwrap(),
            "play.example.net:25570"
        );
        assert!(s.invite_server("i1", 1000 + INVITE_SECONDS).is_err());
        assert!(s.invite_server("nope", 1100).is_err());
    }

    async fn line(r: &mut BufReader<tokio::net::tcp::OwnedReadHalf>) -> serde_json::Value {
        let l = tokio::time::timeout(Duration::from_secs(5), read_line(r))
            .await
            .unwrap()
            .unwrap();
        serde_json::from_str(&l).unwrap()
    }

    #[tokio::test]
    async fn serves_a_game_end_to_end() {
        let game = temp("e2e");
        let handler: Handler = Arc::new(|req: Request| {
            Box::pin(async move {
                match req {
                    Request::AcceptInvite { id } if id == "inv_1" => {
                        Answer::Join("pvp.example.net".into())
                    }
                    Request::Reply { .. } => Answer::Ok,
                    _ => Answer::Failed("No.".into()),
                }
            })
        });
        let welcome: Welcome = Arc::new(|| Social::default().welcome());
        let bridge = Bridge::start(&game, "http://127.0.0.1:8790/", "AB-CD", welcome, handler)
            .await
            .unwrap();
        let file: BridgeFile =
            serde_json::from_slice(&std::fs::read(file_path(&game)).unwrap()).unwrap();
        assert_eq!(file.port, bridge.port());
        assert_eq!(file.token.len(), 32);
        assert_eq!(file.api, "http://127.0.0.1:8790");
        assert_eq!(file.player, "abcd");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(file_path(&game))
                .unwrap()
                .permissions()
                .mode();
            assert_eq!(mode & 0o777, 0o600);
        }

        // A wrong token is closed without a word.
        let mut bad = TcpStream::connect(("127.0.0.1", file.port)).await.unwrap();
        bad.write_all(b"{\"type\":\"hello\",\"token\":\"00000000000000000000000000000000\"}\n")
            .await
            .unwrap();
        let mut buf = [0u8; 16];
        assert_eq!(bad.read(&mut buf).await.unwrap_or(0), 0);

        let sock = TcpStream::connect(("127.0.0.1", file.port)).await.unwrap();
        let (r, mut w) = sock.into_split();
        let mut r = BufReader::new(r);
        w.write_all(
            format!(
                "{{\"type\":\"hello\",\"token\":\"{}\",\"protocol\":1,\"client\":\"test\"}}\n",
                file.token
            )
            .as_bytes(),
        )
        .await
        .unwrap();
        let welcome = line(&mut r).await;
        assert_eq!(welcome["type"], "welcome");
        assert_eq!(welcome["me"], serde_json::Value::Null);

        w.write_all(b"{\"type\":\"ping\"}\nnot json\n{\"type\":\"accept_invite\",\"ref\":\"1\",\"id\":\"inv_1\"}\n")
            .await
            .unwrap();
        assert_eq!(line(&mut r).await["type"], "pong");
        let join = line(&mut r).await;
        assert_eq!(
            join,
            serde_json::json!({ "type": "join", "ref": "1", "server": "pvp.example.net" })
        );
        w.write_all(b"{\"type\":\"invite\",\"ref\":\"2\",\"to\":\"aa\"}\n")
            .await
            .unwrap();
        let res = line(&mut r).await;
        assert_eq!(res["ok"], false);
        assert_eq!(res["error"], "No.");

        // Broadcasts reach the game.
        bridge.send(&ToGame::SignedOut);
        assert_eq!(line(&mut r).await["type"], "signed_out");

        drop(bridge);
        assert!(!file_path(&game).exists());
        let _ = std::fs::remove_dir_all(game);
    }
}
