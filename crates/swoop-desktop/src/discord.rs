//! Discord Rich Presence: the version, the instance and the server (when the player is on one)
//! on the player's Discord profile while a game runs, through Discord's local IPC (a Unix socket, or a named pipe on Windows). No
//! dependency and no network: if Discord isn't running, or no application ID is set, nothing
//! happens.
//!
//! The application is "Swoop Client" on discord.com/developers/applications; its ID is
//! [`CLIENT_ID`] (`SWOOP_DISCORD_CLIENT_ID` overrides it, e.g. for a test application). Its
//! Rich Presence art is the image asset named `swoop`.

use serde::Serialize;
use serde_json::{Value, json};
use std::io::{Read, Write};
use std::sync::Mutex;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// Swoop's Discord application ID (public, not a secret).
const CLIENT_ID: &str = "1583153624652193977";

const OP_HANDSHAKE: u32 = 0;
const OP_FRAME: u32 = 1;
const OP_CLOSE: u32 = 2;
const OP_PING: u32 = 3;
const OP_PONG: u32 = 4;
/// Discord never sends frames this big; anything larger means the stream is out of sync.
const MAX_FRAME: u32 = 64 * 1024;

/// What's shown on the profile.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Activity {
    pub details: String,
    /// The server, when the player is on one and shares it.
    pub state: Option<String>,
    /// Unix seconds; Discord shows "elapsed" from it.
    pub start: u64,
    pub large_text: String,
}

/// A running game, as presence needs it.
#[derive(Debug, Clone)]
struct Game {
    instance: String,
    version: String,
    /// The server the game is on: joined through the launcher, read from the game's log, or
    /// reported by the mod over the bridge.
    server: Option<String>,
    start: u64,
}

/// The player's choices in Settings.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Prefs {
    pub enabled: bool,
    pub show_server: bool,
}

/// Owns the presence: the running games and the player's settings. Talks to Discord on its
/// own thread, so a slow or missing Discord never holds up the app.
pub struct Presence {
    tx: Option<Sender<Option<Activity>>>,
    state: Mutex<(Vec<Game>, Prefs)>,
}

impl Presence {
    pub fn new(prefs: Prefs) -> Self {
        let id = std::env::var("SWOOP_DISCORD_CLIENT_ID").unwrap_or_else(|_| CLIENT_ID.to_string());
        Self::with_client_id(&id, prefs)
    }

    /// With an empty ID presence is off: nothing is sent and nothing connects.
    fn with_client_id(id: &str, prefs: Prefs) -> Self {
        let tx = (!id.trim().is_empty()).then(|| {
            let (tx, rx) = channel();
            let id = id.trim().to_string();
            std::thread::Builder::new()
                .name("discord-presence".into())
                .spawn(move || run(&id, &rx))
                .ok()
                .map(|_| tx)
        });
        Self {
            tx: tx.flatten(),
            state: Mutex::new((Vec::new(), prefs)),
        }
    }

    /// Whether an application ID is set (otherwise presence can't work at all).
    pub fn available(&self) -> bool {
        self.tx.is_some()
    }

    pub fn game_started(&self, instance: &str, version: &str, server: Option<String>) {
        let mut s = self.state.lock().unwrap();
        s.0.retain(|g| g.instance != instance);
        s.0.push(Game {
            instance: instance.into(),
            version: version.into(),
            server,
            start: now(),
        });
        self.send(&s.0, s.1);
    }

    /// The game joined a server, or left one (`None`).
    pub fn server_changed(&self, instance: &str, server: Option<String>) {
        let mut s = self.state.lock().unwrap();
        let Some(game) = s.0.iter_mut().find(|g| g.instance == instance) else {
            return;
        };
        if game.server == server {
            return;
        }
        game.server = server;
        self.send(&s.0, s.1);
    }

    pub fn game_stopped(&self, instance: &str) {
        let mut s = self.state.lock().unwrap();
        s.0.retain(|g| g.instance != instance);
        self.send(&s.0, s.1);
    }

    pub fn set_prefs(&self, prefs: Prefs) {
        let mut s = self.state.lock().unwrap();
        s.1 = prefs;
        self.send(&s.0, s.1);
    }

    fn send(&self, games: &[Game], prefs: Prefs) {
        if let Some(tx) = &self.tx {
            let _ = tx.send(activity(games, prefs));
        }
    }
}

/// The newest running game, as an activity; none when presence is off or nothing runs.
fn activity(games: &[Game], prefs: Prefs) -> Option<Activity> {
    let game = games.last().filter(|_| prefs.enabled)?;
    Some(Activity {
        details: clip(&format!("Minecraft {} · {}", game.version, game.instance)),
        state: game
            .server
            .as_ref()
            .filter(|_| prefs.show_server)
            .map(|s| clip(&format!("On {s}"))),
        start: game.start,
        large_text: "Swoop Client".into(),
    })
}

/// Discord takes at most 128 characters a line.
fn clip(s: &str) -> String {
    if s.chars().count() <= 128 {
        return s.to_string();
    }
    let mut out: String = s.chars().take(127).collect();
    out.push('…');
    out
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

// ---------- the IPC thread ----------

trait Pipe: Read + Write + Send {}
impl<T: Read + Write + Send> Pipe for T {}

/// Applies each update. Keeps the connection open while something shows (closing it clears
/// the presence), reconnecting when Discord restarts.
fn run(client_id: &str, rx: &Receiver<Option<Activity>>) {
    let mut conn: Option<Box<dyn Pipe>> = None;
    let mut nonce = 0u64;
    while let Ok(mut update) = rx.recv() {
        // Only the latest update matters.
        while let Ok(newer) = rx.try_recv() {
            update = newer;
        }
        let Some(activity) = update else {
            conn = None; // closing the connection clears the presence
            continue;
        };
        for _attempt in 0..2 {
            if conn.is_none() {
                conn = connect(client_id);
            }
            let Some(c) = conn.as_mut() else { break };
            nonce += 1;
            if set_activity(c.as_mut(), &activity, nonce).is_ok() {
                break;
            }
            conn = None; // Discord restarted or closed us: retry on a fresh connection
        }
    }
}

fn connect(client_id: &str) -> Option<Box<dyn Pipe>> {
    for mut pipe in candidates() {
        if handshake(pipe.as_mut(), client_id).is_ok() {
            return Some(pipe);
        }
    }
    None
}

fn handshake(pipe: &mut dyn Pipe, client_id: &str) -> std::io::Result<()> {
    write_frame(
        pipe,
        OP_HANDSHAKE,
        &json!({ "v": 1, "client_id": client_id }),
    )?;
    let (op, body) = read_frame(pipe)?;
    if op == OP_CLOSE || body.get("evt").and_then(Value::as_str) != Some("READY") {
        return Err(std::io::Error::other(format!(
            "Discord refused the handshake: {body}"
        )));
    }
    Ok(())
}

fn set_activity(pipe: &mut dyn Pipe, activity: &Activity, nonce: u64) -> std::io::Result<()> {
    write_frame(
        pipe,
        OP_FRAME,
        &activity_payload(std::process::id(), activity, nonce),
    )?;
    loop {
        let (op, body) = read_frame(pipe)?;
        match op {
            OP_PING => write_frame(pipe, OP_PONG, &body)?,
            OP_CLOSE => return Err(std::io::Error::other("Discord closed the connection")),
            _ if body.get("evt").and_then(Value::as_str) == Some("ERROR") => {
                return Err(std::io::Error::other(format!("Discord: {body}")));
            }
            _ => return Ok(()),
        }
    }
}

fn activity_payload(pid: u32, a: &Activity, nonce: u64) -> Value {
    let mut activity = json!({
        "details": a.details,
        "timestamps": { "start": a.start },
        "assets": { "large_image": "swoop", "large_text": a.large_text },
    });
    if let Some(state) = &a.state {
        activity["state"] = json!(state);
    }
    json!({
        "cmd": "SET_ACTIVITY",
        "args": { "pid": pid, "activity": activity },
        "nonce": nonce.to_string(),
    })
}

/// A frame: opcode and length (little-endian u32s), then JSON.
fn encode(op: u32, body: &Value) -> Vec<u8> {
    let json = body.to_string();
    let mut out = Vec::with_capacity(8 + json.len());
    out.extend_from_slice(&op.to_le_bytes());
    out.extend_from_slice(&u32::try_from(json.len()).unwrap_or(u32::MAX).to_le_bytes());
    out.extend_from_slice(json.as_bytes());
    out
}

fn write_frame(pipe: &mut dyn Pipe, op: u32, body: &Value) -> std::io::Result<()> {
    pipe.write_all(&encode(op, body))?;
    pipe.flush()
}

fn read_frame(pipe: &mut dyn Pipe) -> std::io::Result<(u32, Value)> {
    let mut header = [0u8; 8];
    pipe.read_exact(&mut header)?;
    let op = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]);
    if len > MAX_FRAME {
        return Err(std::io::Error::other("oversized frame from Discord"));
    }
    let mut body = vec![0u8; len as usize];
    pipe.read_exact(&mut body)?;
    let value = serde_json::from_slice(&body).unwrap_or(Value::Null);
    Ok((op, value))
}

/// Every place Discord (or a sandboxed build of it) may be listening, in order.
#[cfg(unix)]
fn candidates() -> Vec<Box<dyn Pipe>> {
    use std::os::unix::net::UnixStream;
    let mut dirs: Vec<String> = ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"]
        .iter()
        .filter_map(|k| std::env::var(k).ok())
        .collect();
    dirs.push("/tmp".into());
    let mut out: Vec<Box<dyn Pipe>> = Vec::new();
    for dir in dirs {
        let dir = dir.trim_end_matches('/').to_string();
        for sub in ["", "/app/com.discordapp.Discord", "/snap.discord"] {
            for i in 0..10 {
                let path = format!("{dir}{sub}/discord-ipc-{i}");
                if let Ok(s) = UnixStream::connect(&path) {
                    let _ = s.set_read_timeout(Some(Duration::from_secs(3)));
                    let _ = s.set_write_timeout(Some(Duration::from_secs(3)));
                    out.push(Box::new(s));
                    return out; // the first live socket is Discord's
                }
            }
        }
    }
    out
}

#[cfg(windows)]
fn candidates() -> Vec<Box<dyn Pipe>> {
    let _ = Duration::from_secs(0);
    (0..10)
        .filter_map(|i| {
            std::fs::OpenOptions::new()
                .read(true)
                .write(true)
                .open(format!(r"\\?\pipe\discord-ipc-{i}"))
                .ok()
        })
        .take(1)
        .map(|f| Box::new(f) as Box<dyn Pipe>)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A fake Discord: replies queued up front, writes captured.
    struct Fake {
        input: std::io::Cursor<Vec<u8>>,
        written: Vec<u8>,
    }

    impl Fake {
        fn replying(frames: &[(u32, Value)]) -> Self {
            let bytes = frames.iter().flat_map(|(op, v)| encode(*op, v)).collect();
            Self {
                input: std::io::Cursor::new(bytes),
                written: Vec::new(),
            }
        }

        fn sent(&self) -> Vec<(u32, Value)> {
            let mut out = Vec::new();
            let mut r = std::io::Cursor::new(self.written.clone());
            let mut fake = Fake {
                input: std::io::Cursor::new(Vec::new()),
                written: Vec::new(),
            };
            std::mem::swap(&mut fake.input, &mut r);
            while let Ok(frame) = read_frame(&mut fake) {
                out.push(frame);
            }
            out
        }
    }

    impl Read for Fake {
        fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
            self.input.read(buf)
        }
    }

    impl Write for Fake {
        fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
            self.written.extend_from_slice(buf);
            Ok(buf.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    fn ready() -> (u32, Value) {
        (
            OP_FRAME,
            json!({ "cmd": "DISPATCH", "evt": "READY", "data": { "v": 1 } }),
        )
    }

    #[test]
    fn frames_are_little_endian_with_json() {
        let bytes = encode(OP_HANDSHAKE, &json!({ "v": 1, "client_id": "123" }));
        assert_eq!(&bytes[..4], &[0, 0, 0, 0]);
        let len = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
        assert_eq!(len, bytes.len() - 8);
        let body: Value = serde_json::from_slice(&bytes[8..]).unwrap();
        assert_eq!(body["client_id"], "123");
    }

    #[test]
    fn handshake_then_activity() {
        let mut fake = Fake::replying(&[
            ready(),
            (OP_FRAME, json!({ "cmd": "SET_ACTIVITY", "evt": null })),
        ]);
        handshake(&mut fake, "42").unwrap();
        let a = Activity {
            details: "Minecraft 1.8.9 · PvP".into(),
            state: Some("On pvp.example.net".into()),
            start: 1_700_000_000,
            large_text: "Swoop Client".into(),
        };
        set_activity(&mut fake, &a, 7).unwrap();
        let sent = fake.sent();
        assert_eq!(
            sent[0],
            (OP_HANDSHAKE, json!({ "v": 1, "client_id": "42" }))
        );
        assert_eq!(sent[1].0, OP_FRAME);
        let act = &sent[1].1["args"]["activity"];
        assert_eq!(sent[1].1["cmd"], "SET_ACTIVITY");
        assert_eq!(sent[1].1["nonce"], "7");
        assert_eq!(act["details"], "Minecraft 1.8.9 · PvP");
        assert_eq!(act["state"], "On pvp.example.net");
        assert_eq!(act["timestamps"]["start"], 1_700_000_000);
        assert_eq!(act["assets"]["large_image"], "swoop");
    }

    #[test]
    fn answers_pings_and_reports_errors() {
        let mut fake = Fake::replying(&[
            (OP_PING, json!({ "n": 1 })),
            (
                OP_FRAME,
                json!({ "cmd": "SET_ACTIVITY", "evt": "ERROR", "data": { "code": 4000 } }),
            ),
        ]);
        let a = Activity {
            details: String::new(),
            state: None,
            start: 0,
            large_text: String::new(),
        };
        assert!(set_activity(&mut fake, &a, 1).is_err());
        assert_eq!(fake.sent()[1], (OP_PONG, json!({ "n": 1 })));
    }

    #[test]
    fn refused_handshake_is_an_error() {
        let mut fake = Fake::replying(&[(
            OP_CLOSE,
            json!({ "code": 4000, "message": "Invalid Client ID" }),
        )]);
        assert!(handshake(&mut fake, "bad").is_err());
    }

    #[test]
    fn activity_follows_prefs_and_newest_game() {
        let on = Prefs {
            enabled: true,
            show_server: true,
        };
        let games = vec![
            Game {
                instance: "Old".into(),
                version: "1.21.1".into(),
                server: None,
                start: 1,
            },
            Game {
                instance: "PvP".into(),
                version: "1.8.9".into(),
                server: Some("play.example.net".into()),
                start: 2,
            },
        ];
        let a = activity(&games, on).unwrap();
        assert_eq!(a.details, "Minecraft 1.8.9 · PvP");
        assert_eq!(a.state.as_deref(), Some("On play.example.net"));
        let hidden = activity(
            &games,
            Prefs {
                enabled: true,
                show_server: false,
            },
        )
        .unwrap();
        assert_eq!(hidden.state, None);
        assert!(
            activity(
                &games,
                Prefs {
                    enabled: false,
                    show_server: true
                }
            )
            .is_none()
        );
        assert!(activity(&[], on).is_none());
    }

    #[test]
    fn no_client_id_means_nothing_happens() {
        let p = Presence::with_client_id(
            "  ",
            Prefs {
                enabled: true,
                show_server: true,
            },
        );
        assert!(!p.available());
        p.game_started("x", "1.8.9", None);
        p.server_changed("x", Some("a.example.net".into()));
        p.game_stopped("x");
        assert_eq!(clip(&"x".repeat(200)).chars().count(), 128);
        assert!(!CLIENT_ID.is_empty());
    }
}
