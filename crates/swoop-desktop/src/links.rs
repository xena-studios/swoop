//! `swoop://` links. `swoop://join/<address>[?pack=modrinth:<version id>]` opens the join
//! flow: the invite links the Host screen hands out. Any web page can open one, so the app
//! asks the player before it contacts the server at all.

use crate::Res;
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct JoinLink {
    pub address: String,
    /// `modrinth:<version id>`, for servers that don't advertise their pack themselves.
    pub pack: Option<String>,
}

/// A join link the web view hasn't taken yet.
#[derive(Default)]
pub struct PendingLink(pub Mutex<Option<JoinLink>>);

/// An `swoop://launch/<instance>` link (desktop shortcuts).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LaunchLink {
    pub name: String,
    /// Made by Swoop's own "Create shortcut" (it carries this install's key): play right
    /// away. Any other page or app can open `swoop://` links, so those only open the
    /// instance and the player presses Play.
    pub trusted: bool,
}

/// A launch link the web view hasn't taken yet.
static PENDING_LAUNCH: Mutex<Option<LaunchLink>> = Mutex::new(None);

/// `swoop://launch/<instance name>[?key=…]` -> the instance name and the key, if any.
pub fn parse_launch(url: &str) -> Option<(String, Option<String>)> {
    let rest = url.trim().strip_prefix("swoop://launch/")?;
    let (path, query) = rest.split_once('?').unwrap_or((rest, ""));
    let name = decode(path.trim_end_matches('/'))?;
    swoop_core::instance::validate_name(&name).ok()?;
    let key = query
        .split('&')
        .filter_map(|kv| kv.split_once('='))
        .find(|(k, _)| *k == "key")
        .map(|(_, v)| v.to_string());
    Some((name, key))
}

/// This install's shortcut key: random, kept in the data folder (owner-only on Unix).
pub fn launch_key(root: &std::path::Path) -> String {
    let path = root.join("launch-key");
    if let Ok(k) = std::fs::read_to_string(&path)
        && k.trim().len() >= 32
    {
        return k.trim().to_string();
    }
    // Two independently, randomly seeded SipHash keys from the OS: 128 random bits, no
    // extra dependency for a value that only has to be unguessable by a web page.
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
    let key = format!("{:016x}{:016x}", part(), part());
    let _ = std::fs::create_dir_all(root);
    let _ = std::fs::write(&path, &key);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }
    key
}

/// The launch link waiting, if any (taken once).
#[tauri::command]
pub fn take_launch_link() -> Option<LaunchLink> {
    PENDING_LAUNCH.lock().unwrap().take()
}

/// Keep a link until the web view takes it, and tell the web view it's there. The event
/// carries nothing: the link itself is only ever handed over by `take_launch_link` and
/// `take_join_link`, so it can't be acted on twice (a window opened later, after a game,
/// asks too).
pub fn deliver(app: &AppHandle, pending: &PendingLink, root: &std::path::Path, url: &str) {
    if let Some((name, key)) = parse_launch(url) {
        let trusted = key.is_some_and(|k| k == launch_key(root));
        *PENDING_LAUNCH.lock().unwrap() = Some(LaunchLink { name, trusted });
        let _ = app.emit("launch-link", ());
        return;
    }
    if let Some(link) = parse(url) {
        *pending.0.lock().unwrap() = Some(link);
        let _ = app.emit("join-link", ());
    }
}

/// The join link waiting, if any (taken once).
#[tauri::command]
pub fn take_join_link(pending: State<'_, PendingLink>) -> Res<Option<JoinLink>> {
    Ok(pending.0.lock().unwrap().take())
}

pub fn parse(url: &str) -> Option<JoinLink> {
    let rest = url.trim().strip_prefix("swoop://join/")?;
    let (path, query) = rest.split_once('?').unwrap_or((rest, ""));
    let address = decode(path.trim_end_matches('/'))?;
    let host_ok = !address.is_empty()
        && address.len() <= 255
        && address
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || ".-_:[]".contains(c));
    if !host_ok {
        return None;
    }
    let pack = query
        .split('&')
        .filter_map(|kv| kv.split_once('='))
        .find(|(k, _)| *k == "pack")
        .and_then(|(_, v)| decode(v))
        .filter(|p| {
            p.strip_prefix("modrinth:").is_some_and(|id| {
                !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric())
            })
        });
    Some(JoinLink { address, pack })
}

/// Percent-decoding, for the few characters a link may escape (`:` mostly).
fn decode(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = s.get(i + 1..i + 3)?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

#[cfg(test)]
mod tests {
    use super::{JoinLink, launch_key, parse, parse_launch};

    #[test]
    fn launch_links() {
        assert_eq!(
            parse_launch("swoop://launch/PvP%201.8.9"),
            Some(("PvP 1.8.9".into(), None))
        );
        assert_eq!(
            parse_launch("swoop://launch/Survival/?key=abc"),
            Some(("Survival".into(), Some("abc".into())))
        );
        assert_eq!(parse_launch("swoop://launch/..%2Fetc"), None);
        assert_eq!(parse_launch("swoop://join/x"), None);
    }

    #[test]
    fn a_launch_link_is_handed_over_once() {
        *super::PENDING_LAUNCH.lock().unwrap() = Some(super::LaunchLink {
            name: "Survival".into(),
            trusted: true,
        });
        assert_eq!(super::take_launch_link().unwrap().name, "Survival");
        assert_eq!(
            super::take_launch_link(),
            None,
            "a later window gets nothing"
        );
    }

    #[test]
    fn launch_key_is_stable_and_random() {
        let a = std::env::temp_dir().join(format!("swoop-key-a-{}", std::process::id()));
        let b = std::env::temp_dir().join(format!("swoop-key-b-{}", std::process::id()));
        let k = launch_key(&a);
        assert_eq!(k.len(), 32);
        assert_eq!(launch_key(&a), k, "kept");
        assert_ne!(launch_key(&b), k, "differs per install");
        let _ = std::fs::remove_dir_all(&a);
        let _ = std::fs::remove_dir_all(&b);
    }

    fn link(address: &str, pack: Option<&str>) -> Option<JoinLink> {
        Some(JoinLink {
            address: address.into(),
            pack: pack.map(Into::into),
        })
    }

    #[test]
    fn join_links() {
        assert_eq!(
            parse("swoop://join/play.example.net"),
            link("play.example.net", None)
        );
        assert_eq!(
            parse("swoop://join/1.2.3.4:25570/"),
            link("1.2.3.4:25570", None)
        );
        assert_eq!(
            parse("swoop://join/joe.playit.gg:4821?pack=modrinth:AbC123xy"),
            link("joe.playit.gg:4821", Some("modrinth:AbC123xy"))
        );
        assert_eq!(
            parse("swoop://join/a.net%3A25566?pack=modrinth%3AAbC123xy"),
            link("a.net:25566", Some("modrinth:AbC123xy"))
        );
        // A bad pack is dropped, not the link.
        assert_eq!(
            parse("swoop://join/a.net?pack=https://evil"),
            link("a.net", None)
        );
        assert_eq!(parse("swoop://join/"), None);
        assert_eq!(parse("swoop://join/a b"), None);
        assert_eq!(parse("swoop://play/a.net"), None);
        assert_eq!(parse("https://join/a.net"), None);
    }
}
