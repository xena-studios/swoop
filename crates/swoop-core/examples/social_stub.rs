//! The launcher's side of Swoop Core's social hooks, for the legacy and modern dev walks
//! (docs/core-social.md, `SWOOP_SOCIAL_SHOTS`). Runs the real game bridge
//! ([`swoop_core::bridge::Bridge`]) for one game folder, and a stub of the public cosmetics
//! lookup on a loopback port.
//!
//! ```text
//! cargo run -p swoop-core --example social_stub -- \
//!     --game-dir <observer's game dir> --http-port 25611 --textures <dir with cape-test.png, wings-test.png> \
//!     --me ObserverName --friend SubjectName --server 127.0.0.1:25610 [--seconds 900]
//! ```
//!
//! - The lookup lists the friend (offline-mode UUID) with the badge, `cape-test` and `wings-test`,
//!   and the observer with the badge turned off ("Show me as a Swoop user" off). Everyone else
//!   is unlisted. Textures are served from the same port, by hash.
//! - The bridge welcomes the game as the observer, with the friend online in the launcher (so the
//!   Friends page lists them with an invite button).
//! - When the game plays an emote, the friend plays the same one.
//! - When the game invites the friend, the stub plays the friend: they join `--server`, send a
//!   message, and invite the game back to it. Accepting that invite answers `join`; a reply is
//!   answered `ok`.
//! - Every request from the game is printed, one line each (`request: ...`).

use anyhow::{Context, Result};
use futures::FutureExt;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use swoop_core::bridge::{Answer, Bridge, FriendView, Me, Request, ToGame};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

const INVITE_ID: &str = "inv_walk";

struct Args {
    game_dir: PathBuf,
    http_port: u16,
    textures: PathBuf,
    me: String,
    friend: String,
    server: String,
    seconds: u64,
}

fn args() -> Result<Args> {
    let mut map = HashMap::new();
    let mut it = std::env::args().skip(1);
    while let Some(k) = it.next() {
        let v = it.next().with_context(|| format!("{k} needs a value"))?;
        map.insert(k.trim_start_matches("--").to_string(), v);
    }
    let get = |k: &str| {
        map.get(k)
            .cloned()
            .with_context(|| format!("--{k} is missing"))
    };
    Ok(Args {
        game_dir: PathBuf::from(get("game-dir")?),
        http_port: get("http-port")?.parse()?,
        textures: PathBuf::from(get("textures")?),
        me: get("me")?,
        friend: get("friend")?,
        server: get("server")?,
        seconds: map.get("seconds").map_or(Ok(900), |s| s.parse())?,
    })
}

/// The UUID an offline-mode server gives a name (Java's `UUID.nameUUIDFromBytes`), without dashes.
fn offline_uuid(name: &str) -> String {
    use md5::{Digest, Md5};
    let mut b: [u8; 16] = Md5::digest(format!("OfflinePlayer:{name}").as_bytes()).into();
    b[6] = (b[6] & 0x0f) | 0x30;
    b[8] = (b[8] & 0x3f) | 0x80;
    hex::encode(b)
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

fn say(line: &str) {
    println!("{} {line}", now());
}

static BRIDGE: OnceLock<Arc<Bridge>> = OnceLock::new();

fn send(line: ToGame) {
    if let Some(b) = BRIDGE.get() {
        say(&format!("event: {}", line.line().trim_end()));
        b.send(&line);
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    let a = args()?;
    let me = offline_uuid(&a.me);
    let friend = offline_uuid(&a.friend);
    let api = format!("http://127.0.0.1:{}", a.http_port);

    // Textures, by SHA-256.
    let mut assets: HashMap<String, Vec<u8>> = HashMap::new();
    let mut items = serde_json::Map::new();
    for (id, kind) in [("cape-test", "cape"), ("wings-test", "wings")] {
        let bytes = std::fs::read(a.textures.join(format!("{id}.png")))
            .with_context(|| format!("reading {id}.png"))?;
        use sha2::Digest;
        let hash = hex::encode(sha2::Sha256::digest(&bytes));
        items.insert(
            id.to_string(),
            serde_json::json!({ "kind": kind, "texture": format!("{api}/v1/cosmetics/assets/{hash}.png") }),
        );
        assets.insert(hash, bytes);
    }
    let mut players = serde_json::Map::new();
    players.insert(
        friend.clone(),
        serde_json::json!({ "badge": true, "equipped": { "cape": "cape-test", "wings": "wings-test" } }),
    );
    players.insert(
        me.clone(),
        serde_json::json!({ "badge": false, "equipped": {} }),
    );
    let lookup = Arc::new((players, items, assets));

    let listener = TcpListener::bind(("127.0.0.1", a.http_port))
        .await
        .context("opening the lookup port")?;
    say(&format!(
        "lookup on {api}; me {} {me}, friend {} {friend}",
        a.me, a.friend
    ));
    tokio::spawn(async move {
        while let Ok((mut sock, _)) = listener.accept().await {
            let lookup = lookup.clone();
            tokio::spawn(async move {
                let mut buf = vec![0u8; 8192];
                let n = sock.read(&mut buf).await.unwrap_or(0);
                let req = String::from_utf8_lossy(&buf[..n]);
                let path = req.split_whitespace().nth(1).unwrap_or("").to_string();
                let (status, body, kind) = answer(&lookup, &path);
                say(&format!("lookup: GET {path} -> {status}"));
                let head = format!(
                    "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                );
                let _ = sock.write_all(head.as_bytes()).await;
                let _ = sock.write_all(&body).await;
            });
        }
    });

    let friend_name = a.friend.clone();
    let friend_uuid = friend.clone();
    let me_view = Me {
        uuid: me.clone(),
        name: a.me.clone(),
    };
    let welcome = {
        let friend_uuid = friend_uuid.clone();
        let friend_name = friend_name.clone();
        Arc::new(move || {
            say("game said hello: welcome");
            ToGame::Welcome {
                protocol: swoop_core::bridge::PROTOCOL,
                me: Some(me_view.clone()),
                friends: vec![FriendView {
                    uuid: friend_uuid.clone(),
                    name: friend_name.clone(),
                    state: "online".into(),
                    server: None,
                }],
            }
        })
    };
    let server = a.server.clone();
    let handler = Arc::new(move |req: Request| {
        say(&format!("request: {req:?}"));
        let answer = match &req {
            Request::Invite { to } if to.replace('-', "").eq_ignore_ascii_case(&friend_uuid) => {
                play_friend(friend_uuid.clone(), friend_name.clone(), server.clone());
                Answer::Ok
            }
            Request::Emote(id) => {
                // The friend joins in.
                send(ToGame::Emote {
                    uuid: friend_uuid.clone(),
                    id: id.clone(),
                });
                Answer::Ok
            }
            Request::AcceptInvite { id } if id == INVITE_ID => Answer::Join(server.clone()),
            Request::AcceptInvite { .. } => Answer::Failed("That invite has expired.".into()),
            _ => Answer::Ok,
        };
        async move { answer }.boxed()
    });
    let bridge = Bridge::start(&a.game_dir, &api, &me, welcome, handler).await?;
    say(&format!(
        "bridge on port {}, file {}",
        bridge.port(),
        swoop_core::bridge::file_path(&a.game_dir).display()
    ));
    let _ = BRIDGE.set(Arc::new(bridge));
    tokio::time::sleep(Duration::from_secs(a.seconds)).await;
    say("time's up");
    Ok(())
}

/// The friend joins `server`, says hello, and invites the game there.
fn play_friend(uuid: String, name: String, server: String) {
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(800)).await;
        send(ToGame::Presence {
            uuid: uuid.clone(),
            name: name.clone(),
            state: "in_game".into(),
            version: Some("1.8.9".into()),
            server: Some(server.clone()),
        });
        tokio::time::sleep(Duration::from_millis(1500)).await;
        send(ToGame::Message {
            id: "msg_walk".into(),
            from: uuid.clone(),
            name: name.clone(),
            text: "you on? come over".into(),
            at: now(),
        });
        tokio::time::sleep(Duration::from_millis(1500)).await;
        send(ToGame::Invite {
            id: INVITE_ID.into(),
            from: uuid,
            name,
            server: Some(server),
            at: now(),
        });
    });
}

type Lookup = (
    serde_json::Map<String, serde_json::Value>,
    serde_json::Map<String, serde_json::Value>,
    HashMap<String, Vec<u8>>,
);

fn answer(lookup: &Lookup, path: &str) -> (&'static str, Vec<u8>, &'static str) {
    let (players, items, assets) = lookup;
    if let Some(q) = path.strip_prefix("/v1/players/cosmetics?uuids=") {
        let mut found = serde_json::Map::new();
        let mut used = serde_json::Map::new();
        for u in q.split(',') {
            let u = u.replace('-', "").to_ascii_lowercase();
            if let Some(p) = players.get(&u) {
                if let Some(eq) = p["equipped"].as_object() {
                    for id in eq.values().filter_map(|v| v.as_str()) {
                        if let Some(i) = items.get(id) {
                            used.insert(id.to_string(), i.clone());
                        }
                    }
                }
                found.insert(u, p.clone());
            }
        }
        let body = serde_json::json!({ "players": found, "items": used });
        return ("200 OK", body.to_string().into_bytes(), "application/json");
    }
    if let Some(name) = path.strip_prefix("/v1/cosmetics/assets/")
        && let Some(bytes) = assets.get(name.trim_end_matches(".png"))
    {
        return ("200 OK", bytes.clone(), "image/png");
    }
    (
        "404 Not Found",
        b"{\"error\":\"not_found\"}".to_vec(),
        "application/json",
    )
}
