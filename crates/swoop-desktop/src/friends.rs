//! Friends (swoop_core::friends and swoop_core::presence): the REST calls as commands, and
//! the presence socket for the signed-in account, which reports "in game" when a game
//! launches and "online" when it exits. The socket's news reaches the web view as the
//! `friends` event (a `PresenceEvent`, tagged by `kind`), and the player's own status as
//! `friends-self`. Tokens stay here; TS types are in web/apps/app/src/lib/friends.ts.
//!
//! Each running game also gets a bridge (swoop_core::bridge, docs/core-social.md): the same
//! news goes to the game, and the game's requests (accept an invite, reply, invite a friend,
//! the server it's on) come back here and go out through the REST calls below.

use crate::cloud::{CloudRes, cloud_err, forget_if_signed_out, token};
use crate::{AppState, load_settings};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex};
use swoop_core::AccountStore;
use swoop_core::bridge::{self, Answer, Bridge, Me, Request, Social, ToGame};
use swoop_core::cloud::{Cloud, SessionStore, unix_now};
use swoop_core::friends::{FriendAction, FriendList, FriendSettings, Invite, Message, RequestSent};
use swoop_core::presence::{self, Connection, PresenceEvent, PresenceHandle, Status};
use tauri::{AppHandle, Emitter, Manager, State};

/// The presence connection and the games it reports.
#[derive(Default)]
pub(crate) struct Friends {
    live: Mutex<Option<Live>>,
    /// Running games, newest last; presence shows the newest.
    games: Mutex<Vec<Game>>,
    /// What running games hear about friends.
    social: Arc<Mutex<Social>>,
    /// Each running game's bridge, by instance.
    bridges: Mutex<HashMap<String, Bridge>>,
}

struct Live {
    uuid: String,
    handle: PresenceHandle,
    connection: Arc<Mutex<Connection>>,
}

#[derive(Clone)]
struct Game {
    instance: String,
    version: String,
    loader: String,
    server: Option<String>,
}

fn status_of(games: &[Game]) -> Status {
    match games.last() {
        Some(g) => Status::InGame {
            version: g.version.clone(),
            loader: g.loader.clone(),
            server: g.server.clone(),
        },
        None => Status::Online,
    }
}

impl Friends {
    fn status(&self) -> Status {
        status_of(&self.games.lock().unwrap())
    }

    fn report(&self, app: &AppHandle) {
        let status = self.status();
        if let Some(live) = self.live.lock().unwrap().as_ref() {
            live.handle.set_status(status.clone());
        }
        let _ = app.emit("friends-self", &status);
    }

    /// Sends lines to every running game.
    fn broadcast(&self, lines: &[ToGame]) {
        let bridges = self.bridges.lock().unwrap();
        for line in lines {
            for b in bridges.values() {
                b.send(line);
            }
        }
    }

    fn set_me(&self, me: Option<Me>) {
        let line = self.social.lock().unwrap().set_me(me);
        if let Some(line) = line {
            self.broadcast(&[line]);
        }
    }
}

/// A game started (main.rs `start_game`): friends see the version, loader and server.
pub(crate) fn game_started(
    app: &AppHandle,
    instance: &str,
    version: &str,
    loader: &str,
    server: Option<String>,
) {
    let friends = app.state::<Friends>();
    {
        let mut games = friends.games.lock().unwrap();
        games.retain(|g| g.instance != instance);
        games.push(Game {
            instance: instance.into(),
            version: version.into(),
            loader: loader.into(),
            server,
        });
    }
    friends.report(app);
}

pub(crate) fn game_stopped(app: &AppHandle, instance: &str) {
    let friends = app.state::<Friends>();
    friends
        .games
        .lock()
        .unwrap()
        .retain(|g| g.instance != instance);
    // Dropping the bridge closes it and removes bridge.json.
    friends.bridges.lock().unwrap().remove(instance);
    friends.report(app);
}

/// A running game joined a server (or left it): read from its log, or reported by the mod.
/// Friends (when the player shares it) and Discord see the change.
pub(crate) fn server_changed(app: &AppHandle, instance: &str, server: Option<String>) {
    let friends = app.state::<Friends>();
    {
        let mut games = friends.games.lock().unwrap();
        let Some(game) = games.iter_mut().find(|g| g.instance == instance) else {
            return;
        };
        if game.server == server {
            return;
        }
        game.server.clone_from(&server);
    }
    friends.report(app);
    app.state::<AppState>()
        .presence
        .server_changed(instance, server);
}

/// Opens the bridge for a game about to launch: listens on loopback and writes
/// `<game dir>/swoop/bridge.json`. A game without it simply has no friends in game.
pub(crate) async fn open_bridge(app: &AppHandle, instance: &str, game_dir: &Path, player: &str) {
    let friends = app.state::<Friends>();
    let social = friends.social.clone();
    let welcome: bridge::Welcome = Arc::new(move || social.lock().unwrap().welcome());
    let handler: bridge::Handler = {
        let app = app.clone();
        let instance = instance.to_string();
        Arc::new(move |req| {
            let app = app.clone();
            let instance = instance.clone();
            Box::pin(async move { handle(&app, &instance, req).await })
        })
    };
    let api = Cloud::new(&app.state::<AppState>().net).url_base();
    match Bridge::start(game_dir, &api, player, welcome, handler).await {
        Ok(b) => {
            friends
                .bridges
                .lock()
                .unwrap()
                .insert(instance.to_string(), b);
        }
        Err(e) => eprintln!("bridge: {e:#}"),
    }
}

/// The session token of whoever the bridge speaks for.
fn bridge_token(app: &AppHandle) -> Result<String, String> {
    let me = app.state::<Friends>().social.lock().unwrap().me().cloned();
    let me = me.ok_or("Sign in to Swoop in the launcher first.")?;
    SessionStore::load(&app.state::<AppState>().dirs)
        .ok()
        .and_then(|s| s.get(&me.uuid, unix_now()).map(|s| s.token.clone()))
        .ok_or_else(|| "Sign in to Swoop in the launcher first.".to_string())
}

/// Carries out a game's request.
async fn handle(app: &AppHandle, instance: &str, req: Request) -> Answer {
    let friends = app.state::<Friends>();
    let state = app.state::<AppState>();
    let done = |r: anyhow::Result<()>| match r {
        Ok(()) => Answer::Ok,
        Err(e) => Answer::Failed(crate::err(e)),
    };
    match req {
        Request::Server(address) => {
            server_changed(app, instance, address);
            Answer::Ok
        }
        Request::Emote(id) => {
            if let Some(live) = friends.live.lock().unwrap().as_ref() {
                live.handle.emote(id);
            }
            Answer::Ok
        }
        Request::AcceptInvite { id } => {
            let server = friends
                .social
                .lock()
                .unwrap()
                .invite_server(&id, unix_now());
            match server {
                Ok(s) => Answer::Join(s),
                Err(e) => Answer::Failed(e),
            }
        }
        Request::Reply { to, text } => {
            let token = match bridge_token(app) {
                Ok(t) => t,
                Err(e) => return Answer::Failed(e),
            };
            if !friends.social.lock().unwrap().is_friend(&to) {
                return Answer::Failed("You can only message friends.".into());
            }
            done(
                Cloud::new(&state.net)
                    .send_message(&token, &to, &text)
                    .await
                    .map(|_| ()),
            )
        }
        Request::Invite { to } => {
            let token = match bridge_token(app) {
                Ok(t) => t,
                Err(e) => return Answer::Failed(e),
            };
            let server = friends
                .games
                .lock()
                .unwrap()
                .iter()
                .find(|g| g.instance == instance)
                .and_then(|g| g.server.clone());
            let Some(server) = server else {
                return Answer::Failed("Join a server first.".into());
            };
            done(
                Cloud::new(&state.net)
                    .invite(&token, &to, &server)
                    .await
                    .map(|_| ()),
            )
        }
    }
}

/// Fetches the friends list for the running games (they need names; the socket sends UUIDs).
fn refresh_list(app: &AppHandle, uuid: String) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let state = app.state::<AppState>();
        let Some(token) = SessionStore::load(&state.dirs)
            .ok()
            .and_then(|s| s.get(&uuid, unix_now()).map(|s| s.token.clone()))
        else {
            return;
        };
        if let Ok(list) = Cloud::new(&state.net).friends(&token).await {
            let friends = app.state::<Friends>();
            let line = friends.social.lock().unwrap().set_list(&list);
            friends.broadcast(&[line]);
        }
    });
}

/// Who friends are for: the active Microsoft account, signed in to Swoop or not, or an
/// offline player (who can't have friends).
#[derive(Debug, Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub(crate) enum FriendsMe {
    SignedIn {
        uuid: String,
        name: String,
    },
    /// A Microsoft account that hasn't signed in to Swoop's services yet.
    SignedOut {
        uuid: String,
        name: String,
    },
    Offline,
}

#[tauri::command(async)]
pub(crate) fn friends_me(state: State<'_, AppState>) -> CloudRes<FriendsMe> {
    let settings = load_settings(&state.dirs);
    let Some(active) = settings.active_account else {
        return Ok(FriendsMe::Offline);
    };
    let accounts = AccountStore::load(&state.dirs).map_err(cloud_err)?;
    let Some(account) = accounts.find(&active) else {
        return Ok(FriendsMe::Offline);
    };
    let sessions = SessionStore::load(&state.dirs).map_err(cloud_err)?;
    Ok(match sessions.get(&account.uuid, unix_now()) {
        Some(s) => FriendsMe::SignedIn {
            uuid: s.uuid.clone(),
            name: s.name.clone(),
        },
        None => FriendsMe::SignedOut {
            uuid: account.uuid.replace('-', ""),
            name: account.name.clone(),
        },
    })
}

#[tauri::command]
pub(crate) async fn friends_list(state: State<'_, AppState>, uuid: String) -> CloudRes<FriendList> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .friends(&token)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub(crate) async fn friends_add(
    state: State<'_, AppState>,
    uuid: String,
    name: String,
) -> CloudRes<RequestSent> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .add_friend(&token, &name)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

/// Accept, decline, cancel, remove, block or unblock `friend`.
#[tauri::command]
pub(crate) async fn friends_act(
    state: State<'_, AppState>,
    uuid: String,
    friend: String,
    action: FriendAction,
) -> CloudRes<()> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .friend_action(&token, &friend, action)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub(crate) async fn friends_settings(
    state: State<'_, AppState>,
    uuid: String,
) -> CloudRes<FriendSettings> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .friend_settings(&token)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub(crate) async fn friends_set_settings(
    state: State<'_, AppState>,
    uuid: String,
    settings: FriendSettings,
) -> CloudRes<FriendSettings> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .set_friend_settings(&token, &settings)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub(crate) async fn friends_messages(
    state: State<'_, AppState>,
    uuid: String,
    friend: String,
) -> CloudRes<Vec<Message>> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .messages(&token, &friend)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

#[tauri::command]
pub(crate) async fn friends_send(
    state: State<'_, AppState>,
    uuid: String,
    friend: String,
    text: String,
) -> CloudRes<Message> {
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .send_message(&token, &friend, &text)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

/// Invites `friend` to the server the player's game is on.
#[tauri::command]
pub(crate) async fn friends_invite(
    state: State<'_, AppState>,
    friends: State<'_, Friends>,
    uuid: String,
    friend: String,
) -> CloudRes<Invite> {
    let server = friends
        .games
        .lock()
        .unwrap()
        .iter()
        .rev()
        .find_map(|g| g.server.clone())
        .ok_or_else(|| cloud_err(anyhow::anyhow!("Join a server through Swoop first.")))?;
    let token = token(&state, &uuid)?;
    let r = Cloud::new(&state.net)
        .invite(&token, &friend, &server)
        .await
        .map_err(cloud_err);
    forget_if_signed_out(&state, &uuid, r)
}

/// The presence connection and what it reports, for the UI.
#[derive(Serialize)]
pub(crate) struct PresenceView {
    /// Whose connection, if any.
    uuid: Option<String>,
    connection: Connection,
    status: Status,
}

#[tauri::command]
pub(crate) fn presence_state(friends: State<'_, Friends>) -> PresenceView {
    let live = friends.live.lock().unwrap();
    PresenceView {
        uuid: live.as_ref().map(|l| l.uuid.clone()),
        connection: live
            .as_ref()
            .map_or(Connection::Closed, |l| *l.connection.lock().unwrap()),
        status: friends.status(),
    }
}

/// Keeps a presence connection up for `uuid` (the signed-in account); a no-op when one
/// already is. Another account's connection is closed first.
#[tauri::command]
pub(crate) async fn presence_connect(
    app: AppHandle,
    state: State<'_, AppState>,
    friends: State<'_, Friends>,
    uuid: String,
) -> CloudRes<()> {
    let uuid = uuid.replace('-', "");
    {
        let live = friends.live.lock().unwrap();
        if live.as_ref().is_some_and(|l| {
            l.uuid == uuid && *l.connection.lock().unwrap() != Connection::SignedOut
        }) {
            return Ok(());
        }
    }
    let token = token(&state, &uuid)?;
    let url = Cloud::new(&state.net).presence_url();
    let connection = Arc::new(Mutex::new(Connection::Connecting));
    let name = SessionStore::load(&state.dirs)
        .ok()
        .and_then(|s| s.get(&uuid, unix_now()).map(|s| s.name.clone()))
        .unwrap_or_default();
    friends.set_me(Some(Me {
        uuid: uuid.clone(),
        name,
    }));
    refresh_list(&app, uuid.clone());
    let on_event = {
        let app = app.clone();
        let uuid = uuid.clone();
        let connection = connection.clone();
        move |event: PresenceEvent| {
            if let PresenceEvent::Connection { state, .. } = &event {
                *connection.lock().unwrap() = *state;
                // The session ended on the server: forget it here too.
                if *state == Connection::SignedOut {
                    let dirs = &app.state::<AppState>().dirs;
                    let _ = SessionStore::update(dirs, |s| s.remove(&uuid));
                    app.state::<Friends>().set_me(None);
                }
            }
            // The running games hear it too; a new list is fetched when it changed.
            let friends = app.state::<Friends>();
            let lines = friends.social.lock().unwrap().apply(&event, unix_now());
            friends.broadcast(&lines);
            if matches!(
                event,
                PresenceEvent::Hello { .. } | PresenceEvent::FriendsChanged
            ) {
                refresh_list(&app, uuid.clone());
            }
            // Emotes are for the games; the launcher's own window has no use for them.
            if !matches!(event, PresenceEvent::Emote { .. }) {
                let _ = app.emit("friends", &event);
            }
        }
    };
    let handle = presence::connect(
        url,
        token,
        friends.status(),
        presence::Options::default(),
        on_event,
    );
    // The old connection (if any) closes as it's dropped.
    *friends.live.lock().unwrap() = Some(Live {
        uuid,
        handle,
        connection,
    });
    Ok(())
}

#[tauri::command]
pub(crate) fn presence_disconnect(friends: State<'_, Friends>) {
    friends.live.lock().unwrap().take();
    friends.set_me(None);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_newest_game_is_the_status() {
        assert_eq!(status_of(&[]), Status::Online);
        let game = |i: &str, server: Option<&str>| Game {
            instance: i.into(),
            version: "1.8.9".into(),
            loader: "legacy-fabric".into(),
            server: server.map(Into::into),
        };
        assert_eq!(
            status_of(&[game("a", None), game("b", Some("pvp.net"))]),
            Status::InGame {
                version: "1.8.9".into(),
                loader: "legacy-fabric".into(),
                server: Some("pvp.net".into()),
            }
        );
    }

    #[test]
    fn me_is_tagged_for_the_app() {
        let v = serde_json::to_value(FriendsMe::SignedIn {
            uuid: "u".into(),
            name: "Ada".into(),
        })
        .unwrap();
        assert_eq!(
            v,
            serde_json::json!({ "state": "signed_in", "uuid": "u", "name": "Ada" })
        );
        assert_eq!(
            serde_json::to_value(FriendsMe::Offline).unwrap(),
            serde_json::json!({ "state": "offline" })
        );
    }
}
