//! The presence socket: one WebSocket from the launcher to the player's own PlayerPresence
//! object on Swoop's API (`GET /v1/presence/connect`, docs/swoop-api.md "Presence"). It
//! reports what the player is doing (online, or in game with the version, loader and server)
//! and brings in friends' presence, direct messages, party invites and "the friends list
//! changed" as they happen.
//!
//! [`connect`] starts it on the current Tokio runtime and returns a [`PresenceHandle`]: set the
//! status with it (on game launch and exit) and drop or stop it to disconnect. A dropped
//! connection reconnects with exponential backoff (1 s doubling to a minute, ±20%); a 401 at
//! the handshake or a close with 4001 (the session signed out) ends it for good.

use crate::friends::{Invite, Message, Presence};
use anyhow::{Context, Result};
use futures::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};
use tokio::sync::{mpsc, watch};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::http::header::{AUTHORIZATION, HeaderValue, USER_AGENT};
use tokio_tungstenite::tungstenite::protocol::CloseFrame;
use tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode;
use tokio_tungstenite::tungstenite::{self, Message as WsMessage};
use tokio_tungstenite::{Connector, MaybeTlsStream, WebSocketStream};

/// The close code the API uses when the session signed out.
pub const CLOSE_SIGNED_OUT: u16 = 4001;

/// What the launcher reports about the player.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum Status {
    Online,
    InGame {
        version: String,
        loader: String,
        /// The server joined through the launcher; the API shares it only if the player allows.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        server: Option<String>,
    },
}

impl Status {
    /// The frame the API reads (`{ "type": "status", "state": … }`).
    pub fn frame(&self) -> String {
        let mut v = serde_json::to_value(self).unwrap_or_default();
        if let Some(o) = v.as_object_mut() {
            o.insert("type".into(), "status".into());
        }
        v.to_string()
    }
}

/// The connection, for the UI.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Connection {
    Connecting,
    Connected,
    /// Lost; trying again after a wait.
    Offline,
    /// The session ended (signed out here or elsewhere): not trying again.
    SignedOut,
    /// Stopped by the launcher.
    Closed,
}

/// Something that happened on the socket.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum PresenceEvent {
    Connection {
        state: Connection,
        /// Offline: seconds until the next try.
        #[serde(rename = "retryIn", skip_serializing_if = "Option::is_none")]
        retry_in: Option<u64>,
    },
    /// On connect: every friend's presence, and messages and invites that waited.
    Hello {
        presence: HashMap<String, Presence>,
        messages: Vec<Message>,
        invites: Vec<Invite>,
    },
    Presence {
        uuid: String,
        presence: Presence,
    },
    Message {
        message: Message,
    },
    Invite {
        invite: Invite,
    },
    /// A friend played an emote in game.
    Emote {
        uuid: String,
        id: String,
    },
    /// A request arrived, was accepted, a friend was removed…: fetch the list again.
    FriendsChanged,
    Error {
        code: String,
        message: String,
    },
}

/// What the API sends (src/presence/logic.ts `ServerFrame`).
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Frame {
    Hello {
        #[serde(default)]
        presence: HashMap<String, Presence>,
        #[serde(default)]
        messages: Vec<Message>,
        #[serde(default)]
        invites: Vec<Invite>,
    },
    Presence {
        uuid: String,
        presence: Presence,
    },
    Message {
        message: Message,
    },
    Invite {
        invite: Invite,
    },
    Emote {
        uuid: String,
        id: String,
    },
    Friends,
    Error {
        error: String,
        message: String,
    },
}

/// Reads a text frame from the API; None for "pong" and anything unknown.
pub fn parse_frame(text: &str) -> Option<PresenceEvent> {
    Some(match serde_json::from_str::<Frame>(text).ok()? {
        Frame::Hello {
            presence,
            messages,
            invites,
        } => PresenceEvent::Hello {
            presence,
            messages,
            invites,
        },
        Frame::Presence { uuid, presence } => PresenceEvent::Presence { uuid, presence },
        Frame::Message { message } => PresenceEvent::Message { message },
        Frame::Invite { invite } => PresenceEvent::Invite { invite },
        Frame::Emote { uuid, id } => PresenceEvent::Emote { uuid, id },
        Frame::Friends => PresenceEvent::FriendsChanged,
        Frame::Error { error, message } => PresenceEvent::Error {
            code: error,
            message,
        },
    })
}

/// Timings; the defaults suit the real API, tests shorten them.
#[derive(Debug, Clone)]
pub struct Options {
    pub backoff_base: Duration,
    pub backoff_max: Duration,
    /// How often to ping (the API answers "pong" without waking the object).
    pub ping_every: Duration,
    /// No frame for this long means the connection is dead.
    pub idle_timeout: Duration,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            backoff_base: Duration::from_secs(1),
            backoff_max: Duration::from_secs(60),
            ping_every: Duration::from_secs(30),
            idle_timeout: Duration::from_secs(75),
        }
    }
}

/// The wait before try number `attempt` (0-based): base × 2^attempt, at most `max`, then
/// spread by `jitter` (−1.0 to 1.0 → ±20%) so many launchers don't come back at once.
pub fn backoff(attempt: u32, base: Duration, max: Duration, jitter: f64) -> Duration {
    let raw = base
        .saturating_mul(2u32.saturating_pow(attempt.min(16)))
        .min(max);
    raw.mul_f64(1.0 + 0.2 * jitter.clamp(-1.0, 1.0))
}

fn jitter() -> f64 {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.subsec_nanos())
        .unwrap_or(0);
    f64::from(nanos % 2001) / 1000.0 - 1.0
}

/// A running presence connection. Dropping it disconnects.
pub struct PresenceHandle {
    status: watch::Sender<Status>,
    emotes: mpsc::Sender<String>,
    stop: watch::Sender<bool>,
}

impl PresenceHandle {
    /// Reports a new status (sent now if connected, else on reconnect).
    pub fn set_status(&self, status: Status) {
        self.status.send_if_modified(|s| {
            let changed = *s != status;
            *s = status;
            changed
        });
    }

    /// Shows friends an emote. One that can't go out now is dropped: it would be late.
    pub fn emote(&self, id: String) {
        let _ = self.emotes.try_send(id);
    }

    pub fn status(&self) -> Status {
        self.status.borrow().clone()
    }

    pub fn stop(&self) {
        self.stop.send_replace(true);
    }
}

impl Drop for PresenceHandle {
    fn drop(&mut self) {
        self.stop();
    }
}

type Emit = Arc<dyn Fn(PresenceEvent) + Send + Sync>;

/// Connects to `url` (ws:// or wss://) with the session `token`, reporting `status`, and
/// keeps the connection up until the handle is stopped or the session ends. Needs a Tokio
/// runtime.
pub fn connect(
    url: String,
    token: String,
    status: Status,
    options: Options,
    on_event: impl Fn(PresenceEvent) + Send + Sync + 'static,
) -> PresenceHandle {
    let (status_tx, status_rx) = watch::channel(status);
    let (stop_tx, stop_rx) = watch::channel(false);
    let (emotes_tx, emotes_rx) = mpsc::channel(8);
    let emit: Emit = Arc::new(on_event);
    tokio::spawn(run(
        url, token, status_rx, emotes_rx, stop_rx, options, emit,
    ));
    PresenceHandle {
        status: status_tx,
        emotes: emotes_tx,
        stop: stop_tx,
    }
}

enum Outcome {
    Retry,
    SignedOut,
    Stopped,
}

async fn run(
    url: String,
    token: String,
    mut status: watch::Receiver<Status>,
    mut emotes: mpsc::Receiver<String>,
    mut stop: watch::Receiver<bool>,
    options: Options,
    emit: Emit,
) {
    let connection = |state, retry_in| PresenceEvent::Connection { state, retry_in };
    let mut attempt = 0u32;
    loop {
        if *stop.borrow() {
            break;
        }
        emit(connection(Connection::Connecting, None));
        let outcome = tokio::select! {
            opened = open(&url, &token) => match opened {
                Ok(ws) => {
                    attempt = 0;
                    emit(connection(Connection::Connected, None));
                    session(ws, &mut status, &mut emotes, &mut stop, &options, &emit).await
                }
                Err(Fail::SignedOut) => Outcome::SignedOut,
                Err(Fail::Other(_)) => Outcome::Retry,
            },
            _ = stop.changed() => Outcome::Stopped,
        };
        match outcome {
            Outcome::Stopped => break,
            Outcome::SignedOut => {
                emit(connection(Connection::SignedOut, None));
                return;
            }
            Outcome::Retry => {}
        }
        let wait = backoff(attempt, options.backoff_base, options.backoff_max, jitter());
        attempt = attempt.saturating_add(1);
        emit(connection(Connection::Offline, Some(wait.as_secs().max(1))));
        tokio::select! {
            _ = tokio::time::sleep(wait) => {}
            _ = stop.changed() => break,
        }
    }
    emit(connection(Connection::Closed, None));
}

async fn session(
    ws: WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>,
    status: &mut watch::Receiver<Status>,
    emotes: &mut mpsc::Receiver<String>,
    stop: &mut watch::Receiver<bool>,
    options: &Options,
    emit: &Emit,
) -> Outcome {
    let (mut sink, mut stream) = ws.split();
    let first = status.borrow_and_update().frame();
    if sink.send(WsMessage::text(first)).await.is_err() {
        return Outcome::Retry;
    }
    // Emotes played while disconnected are over by now.
    while emotes.try_recv().is_ok() {}
    let mut ping = tokio::time::interval(options.ping_every);
    ping.tick().await;
    let mut heard = Instant::now();
    loop {
        tokio::select! {
            frame = stream.next() => match frame {
                Some(Ok(WsMessage::Text(text))) => {
                    heard = Instant::now();
                    if let Some(event) = parse_frame(text.as_str()) {
                        emit(event);
                    }
                }
                Some(Ok(WsMessage::Close(frame))) => {
                    let code = frame.map(|f| u16::from(f.code));
                    return if code == Some(CLOSE_SIGNED_OUT) {
                        Outcome::SignedOut
                    } else {
                        Outcome::Retry
                    };
                }
                Some(Ok(_)) => heard = Instant::now(),
                Some(Err(_)) | None => return Outcome::Retry,
            },
            changed = status.changed() => {
                if changed.is_err() {
                    return Outcome::Stopped;
                }
                let frame = status.borrow_and_update().frame();
                if sink.send(WsMessage::text(frame)).await.is_err() {
                    return Outcome::Retry;
                }
            }
            Some(id) = emotes.recv() => {
                let frame = serde_json::json!({ "type": "emote", "id": id }).to_string();
                if sink.send(WsMessage::text(frame)).await.is_err() {
                    return Outcome::Retry;
                }
            }
            _ = stop.changed() => {
                let _ = sink
                    .send(WsMessage::Close(Some(CloseFrame {
                        code: CloseCode::Normal,
                        reason: "bye".into(),
                    })))
                    .await;
                return Outcome::Stopped;
            }
            _ = ping.tick() => {
                if heard.elapsed() > options.idle_timeout {
                    return Outcome::Retry;
                }
                if sink.send(WsMessage::text("ping")).await.is_err() {
                    return Outcome::Retry;
                }
            }
        }
    }
}

enum Fail {
    SignedOut,
    Other(#[allow(dead_code)] anyhow::Error),
}

async fn open(
    url: &str,
    token: &str,
) -> Result<WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>, Fail> {
    let request = (|| -> Result<_> {
        let mut req = url.into_client_request()?;
        let headers = req.headers_mut();
        headers.insert(
            AUTHORIZATION,
            HeaderValue::from_str(&format!("Bearer {token}"))?,
        );
        headers.insert(
            USER_AGENT,
            HeaderValue::from_static(concat!("Swoop/", env!("CARGO_PKG_VERSION"))),
        );
        Ok(req)
    })()
    .map_err(Fail::Other)?;
    let connector = if url.starts_with("wss://") {
        Some(Connector::Rustls(tls().map_err(Fail::Other)?))
    } else {
        Some(Connector::Plain)
    };
    let connecting =
        tokio_tungstenite::connect_async_tls_with_config(request, None, true, connector);
    match tokio::time::timeout(Duration::from_secs(20), connecting).await {
        Ok(Ok((ws, _))) => Ok(ws),
        Ok(Err(tungstenite::Error::Http(res))) if res.status().as_u16() == 401 => {
            Err(Fail::SignedOut)
        }
        Ok(Err(e)) => Err(Fail::Other(e.into())),
        Err(_) => Err(Fail::Other(anyhow::anyhow!("timed out connecting"))),
    }
}

/// TLS with the operating system's certificate checks (as reqwest does).
fn tls() -> Result<Arc<rustls::ClientConfig>> {
    static CONFIG: OnceLock<Arc<rustls::ClientConfig>> = OnceLock::new();
    if let Some(c) = CONFIG.get() {
        return Ok(c.clone());
    }
    let provider = Arc::new(rustls::crypto::aws_lc_rs::default_provider());
    let verifier = rustls_platform_verifier::Verifier::new(provider.clone())
        .context("loading the system's certificates")?;
    let config = rustls::ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()?
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(verifier))
        .with_no_client_auth();
    Ok(CONFIG.get_or_init(|| Arc::new(config)).clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;
    use tokio::net::TcpListener;
    use tokio::sync::mpsc;
    use tokio_tungstenite::tungstenite::handshake::server::{ErrorResponse, Request, Response};

    /// What the mock server does with each connection, in order.
    #[derive(Clone, Copy)]
    enum Behave {
        /// Refuse the handshake with 401.
        Refuse,
        /// Accept, send a hello and a presence frame, then drop the connection.
        HelloThenDrop,
        /// Accept, send a hello, and stay up.
        Stay,
        /// Accept, then close with 4001 (signed out).
        SignOut,
    }

    struct Server {
        url: String,
        /// Text frames the launcher sent, per connection.
        got: mpsc::UnboundedReceiver<(usize, String)>,
        auths: Arc<Mutex<Vec<String>>>,
    }

    async fn server(plan: Vec<Behave>) -> Server {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!(
            "ws://{}/v1/presence/connect",
            listener.local_addr().unwrap()
        );
        let (tx, got) = mpsc::unbounded_channel();
        let auths = Arc::new(Mutex::new(Vec::new()));
        let seen = auths.clone();
        tokio::spawn(async move {
            for (n, behave) in plan.into_iter().enumerate() {
                let Ok((sock, _)) = listener.accept().await else {
                    return;
                };
                let seen = seen.clone();
                let tx = tx.clone();
                let callback =
                    move |req: &Request, res: Response| -> Result<Response, ErrorResponse> {
                        let auth = req
                            .headers()
                            .get("authorization")
                            .and_then(|v| v.to_str().ok())
                            .unwrap_or("")
                            .to_string();
                        seen.lock().unwrap().push(auth);
                        if matches!(behave, Behave::Refuse) {
                            let mut e = ErrorResponse::new(Some("signed out".into()));
                            *e.status_mut() = tungstenite::http::StatusCode::UNAUTHORIZED;
                            return Err(e);
                        }
                        Ok(res)
                    };
                let Ok(mut ws) = tokio_tungstenite::accept_hdr_async(sock, callback).await else {
                    continue;
                };
                match behave {
                    Behave::Refuse => {}
                    Behave::SignOut => {
                        let _ = ws
                            .send(WsMessage::Close(Some(CloseFrame {
                                code: CloseCode::from(CLOSE_SIGNED_OUT),
                                reason: "signed out".into(),
                            })))
                            .await;
                    }
                    Behave::HelloThenDrop | Behave::Stay => {
                        // The launcher reports its status first.
                        if let Some(Ok(WsMessage::Text(t))) = ws.next().await {
                            let _ = tx.send((n, t.to_string()));
                        }
                        let _ = ws
                            .send(WsMessage::text(
                                r#"{"type":"hello","presence":{"u1":{"state":"online","since":1}},"messages":[],"invites":[]}"#,
                            ))
                            .await;
                        if matches!(behave, Behave::HelloThenDrop) {
                            let _ = ws
                                .send(WsMessage::text(
                                    r#"{"type":"presence","uuid":"u1","presence":{"state":"in_game","version":"1.8.9","since":2}}"#,
                                ))
                                .await;
                            drop(ws);
                            continue;
                        }
                        let tx = tx.clone();
                        tokio::spawn(async move {
                            while let Some(Ok(m)) = ws.next().await {
                                if let WsMessage::Text(t) = m {
                                    if t.as_str() == "ping" {
                                        let _ = ws.send(WsMessage::text("pong")).await;
                                    } else {
                                        let _ = tx.send((n, t.to_string()));
                                        let _ =
                                            ws.send(WsMessage::text(r#"{"type":"friends"}"#)).await;
                                    }
                                }
                            }
                        });
                    }
                }
            }
        });
        Server { url, got, auths }
    }

    fn fast() -> Options {
        Options {
            backoff_base: Duration::from_millis(10),
            backoff_max: Duration::from_millis(40),
            ping_every: Duration::from_millis(50),
            idle_timeout: Duration::from_secs(5),
        }
    }

    fn collect() -> (
        Arc<Mutex<Vec<PresenceEvent>>>,
        impl Fn(PresenceEvent) + Send + Sync,
    ) {
        let events = Arc::new(Mutex::new(Vec::new()));
        let sink = events.clone();
        (events, move |e| sink.lock().unwrap().push(e))
    }

    async fn wait_for(
        events: &Arc<Mutex<Vec<PresenceEvent>>>,
        check: impl Fn(&[PresenceEvent]) -> bool,
    ) {
        // Up to 15 s: Windows takes about 2 s to refuse a connection to a closed port.
        for _ in 0..1500 {
            if check(&events.lock().unwrap()) {
                return;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        panic!("timed out: {:?}", events.lock().unwrap());
    }

    fn connections(events: &[PresenceEvent]) -> Vec<Connection> {
        events
            .iter()
            .filter_map(|e| match e {
                PresenceEvent::Connection { state, .. } => Some(*state),
                _ => None,
            })
            .collect()
    }

    #[tokio::test]
    async fn reports_status_reads_frames_and_reconnects() {
        let mut srv = server(vec![Behave::HelloThenDrop, Behave::Stay]).await;
        let (events, on) = collect();
        let handle = connect(srv.url.clone(), "amb_t".into(), Status::Online, fast(), on);

        // First connection: status on connect, then hello and a presence frame.
        let (n, first) = srv.got.recv().await.unwrap();
        assert_eq!(n, 0);
        assert_eq!(
            serde_json::from_str::<serde_json::Value>(&first).unwrap(),
            serde_json::json!({ "type": "status", "state": "online" })
        );
        wait_for(&events, |e| {
            e.iter().any(|x| matches!(x, PresenceEvent::Presence { presence, .. } if presence.state == "in_game"))
        })
        .await;

        // The server dropped it: back after a short wait, status sent again.
        let (n, again) = srv.got.recv().await.unwrap();
        assert_eq!(n, 1);
        assert!(again.contains("\"online\""));
        wait_for(&events, |e| {
            connections(e)
                .iter()
                .filter(|c| **c == Connection::Connected)
                .count()
                == 2
        })
        .await;
        let states = connections(&events.lock().unwrap());
        assert!(states.contains(&Connection::Offline), "{states:?}");

        // Launching a game reports it.
        handle.set_status(Status::InGame {
            version: "1.8.9".into(),
            loader: "legacy-fabric".into(),
            server: Some("pvp.example.net".into()),
        });
        let (_, game) = srv.got.recv().await.unwrap();
        assert_eq!(
            serde_json::from_str::<serde_json::Value>(&game).unwrap(),
            serde_json::json!({
                "type": "status", "state": "in_game", "version": "1.8.9",
                "loader": "legacy-fabric", "server": "pvp.example.net"
            })
        );
        wait_for(&events, |e| e.contains(&PresenceEvent::FriendsChanged)).await;
        // An emote goes out as it's played.
        handle.emote("wave".into());
        let (_, emote) = srv.got.recv().await.unwrap();
        assert_eq!(
            serde_json::from_str::<serde_json::Value>(&emote).unwrap(),
            serde_json::json!({ "type": "emote", "id": "wave" })
        );
        assert_eq!(
            parse_frame(r#"{"type":"emote","uuid":"u1","id":"wave"}"#),
            Some(PresenceEvent::Emote {
                uuid: "u1".into(),
                id: "wave".into()
            })
        );
        // The same status twice isn't sent twice; quitting the game is.
        handle.set_status(Status::InGame {
            version: "1.8.9".into(),
            loader: "legacy-fabric".into(),
            server: Some("pvp.example.net".into()),
        });
        handle.set_status(Status::Online);
        let (_, back) = srv.got.recv().await.unwrap();
        assert!(back.contains("\"online\""));

        assert!(
            srv.auths
                .lock()
                .unwrap()
                .iter()
                .all(|a| a == "Bearer amb_t")
        );
        handle.stop();
        wait_for(&events, |e| {
            connections(e).last() == Some(&Connection::Closed)
        })
        .await;
    }

    #[tokio::test]
    async fn a_refused_handshake_is_signed_out_for_good() {
        let srv = server(vec![Behave::Refuse, Behave::Stay]).await;
        let (events, on) = collect();
        let _handle = connect(
            srv.url.clone(),
            "amb_old".into(),
            Status::Online,
            fast(),
            on,
        );
        wait_for(&events, |e| connections(e).contains(&Connection::SignedOut)).await;
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert_eq!(
            srv.auths.lock().unwrap().len(),
            1,
            "tried again after a 401"
        );
    }

    #[tokio::test]
    async fn a_signed_out_close_stops_reconnecting() {
        let srv = server(vec![Behave::SignOut, Behave::Stay]).await;
        let (events, on) = collect();
        let _handle = connect(srv.url.clone(), "amb_t".into(), Status::Online, fast(), on);
        wait_for(&events, |e| connections(e).contains(&Connection::SignedOut)).await;
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert_eq!(srv.auths.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn keeps_trying_while_the_server_is_away() {
        // Nothing listens on this port.
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!(
            "ws://{}/v1/presence/connect",
            listener.local_addr().unwrap()
        );
        drop(listener);
        let (events, on) = collect();
        let handle = connect(url, "amb_t".into(), Status::Online, fast(), on);
        wait_for(&events, |e| {
            connections(e)
                .iter()
                .filter(|c| **c == Connection::Offline)
                .count()
                >= 3
        })
        .await;
        drop(handle);
        wait_for(&events, |e| {
            connections(e).last() == Some(&Connection::Closed)
        })
        .await;
    }

    #[test]
    fn backoff_doubles_to_a_cap_with_jitter() {
        let s = Duration::from_secs;
        assert_eq!(backoff(0, s(1), s(60), 0.0), s(1));
        assert_eq!(backoff(3, s(1), s(60), 0.0), s(8));
        assert_eq!(backoff(10, s(1), s(60), 0.0), s(60));
        assert_eq!(backoff(40, s(1), s(60), 0.0), s(60));
        assert_eq!(backoff(0, s(10), s(60), 1.0), s(12));
        assert_eq!(backoff(0, s(10), s(60), -1.0), s(8));
        for _ in 0..100 {
            let j = jitter();
            assert!((-1.0..=1.0).contains(&j));
        }
    }

    #[test]
    fn frames() {
        assert_eq!(
            Status::Online.frame(),
            r#"{"state":"online","type":"status"}"#
        );
        assert_eq!(parse_frame("pong"), None);
        assert_eq!(parse_frame(r#"{"type":"surprise"}"#), None);
        assert_eq!(
            parse_frame(r#"{"type":"friends"}"#),
            Some(PresenceEvent::FriendsChanged)
        );
        let m = parse_frame(
            r#"{"type":"message","message":{"id":"m","from":"a","to":"b","text":"hi","at":1,"delivered":false}}"#,
        );
        assert!(matches!(m, Some(PresenceEvent::Message { message }) if message.text == "hi"));
        let i = parse_frame(
            r#"{"type":"invite","invite":{"id":"i","from":"a","fromName":"Ada","link":"swoop://join/x.net","at":1}}"#,
        );
        assert!(matches!(i, Some(PresenceEvent::Invite { invite }) if invite.server.is_none()));
        let e = serde_json::to_value(PresenceEvent::Connection {
            state: Connection::Offline,
            retry_in: Some(4),
        })
        .unwrap();
        assert_eq!(
            e,
            serde_json::json!({ "kind": "connection", "state": "offline", "retryIn": 4 })
        );
    }

    #[test]
    fn tls_config_builds() {
        assert!(tls().is_ok());
    }
}
