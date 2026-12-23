//! An instance's multiplayer server list (`servers.dat`, the list the game's Multiplayer
//! screen shows). Each change reads the file, changes one entry and writes it back, keeping
//! every tag Swoop doesn't know about (newer versions add their own).

use crate::nbt::{self, Compound, Str, Tag};
use anyhow::{Context, Result, bail};
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Server {
    pub name: String,
    pub address: String,
    /// The icon the game saved for it, as a data URL.
    pub icon: Option<String>,
    /// Use the server's resource pack: `Some(true)` yes, `Some(false)` no, `None` ask.
    pub accept_textures: Option<bool>,
}

fn path(game_dir: &Path) -> PathBuf {
    game_dir.join("servers.dat")
}

fn entries(root: &Compound) -> Vec<&Compound> {
    match root.get("servers") {
        Some(Tag::List(_, items)) => items
            .iter()
            .filter_map(|t| match t {
                Tag::Compound(c) => Some(c),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

fn to_server(c: &Compound) -> Server {
    Server {
        name: c.string("name").unwrap_or_default(),
        address: c.string("ip").unwrap_or_default(),
        icon: c
            .string("icon")
            .filter(|i| !i.is_empty())
            .map(|i| format!("data:image/png;base64,{i}")),
        accept_textures: c.int("acceptTextures").map(|v| v != 0),
    }
}

/// The servers, in the game's order. No file is an empty list.
pub fn list(game_dir: &Path) -> Result<Vec<Server>> {
    let p = path(game_dir);
    if !p.exists() {
        return Ok(Vec::new());
    }
    let root = nbt::read(&std::fs::read(&p)?).context("servers.dat isn't readable")?;
    Ok(entries(&root.data).into_iter().map(to_server).collect())
}

/// Change the list. The file is created when missing; a file that can't be read is left
/// alone (an error, not an empty list written over it).
fn change<T>(game_dir: &Path, f: impl FnOnce(&mut Vec<Tag>) -> Result<T>) -> Result<T> {
    let p = path(game_dir);
    let mut root = if p.exists() {
        nbt::read(&std::fs::read(&p)?).context("servers.dat isn't readable")?
    } else {
        nbt::Root::new(Compound::default(), false)
    };
    if root.data.get("servers").is_none() {
        root.data.set("servers", Tag::List(10, Vec::new()));
    }
    let out = match root.data.get_mut("servers") {
        Some(Tag::List(t, items)) if *t == 10 || items.is_empty() => {
            *t = 10;
            f(items)?
        }
        _ => bail!("servers.dat isn't a server list"),
    };
    // Keep the game's own backup of the old list, as it does when it saves.
    if p.exists() {
        let _ = std::fs::copy(&p, game_dir.join("servers.dat_old"));
    }
    std::fs::create_dir_all(game_dir)?;
    crate::net::write_atomic(&p, &nbt::write(&root)?)?;
    Ok(out)
}

fn check(name: &str, address: &str) -> Result<()> {
    if address.trim().is_empty() || address.trim().contains(char::is_whitespace) {
        bail!("a server address can't be empty or have spaces in it");
    }
    if name.chars().count() > 128 || address.len() > 255 {
        bail!("that name or address is too long");
    }
    Ok(())
}

/// The entry at `index`, if it's still the server the caller saw (`address`): the file may
/// have been changed by the game since the list was read.
fn at<'a>(items: &'a mut [Tag], index: usize, address: &str) -> Result<&'a mut Compound> {
    match items.get_mut(index) {
        Some(Tag::Compound(c)) if c.string("ip").as_deref() == Some(address) => Ok(c),
        _ => bail!("the server list changed since it was shown; look again and retry"),
    }
}

fn set_accept(c: &mut Compound, accept: Option<bool>) {
    match accept {
        Some(v) => c.set("acceptTextures", Tag::Byte(i8::from(v))),
        None => {
            c.remove("acceptTextures");
        }
    }
}

/// Add a server at the end of the list.
pub fn add(game_dir: &Path, name: &str, address: &str, accept: Option<bool>) -> Result<()> {
    check(name, address)?;
    change(game_dir, |items| {
        let mut c = Compound::default();
        let name = if name.trim().is_empty() {
            "Minecraft Server"
        } else {
            name.trim()
        };
        c.set("name", Tag::String(Str::new(name)));
        c.set("ip", Tag::String(Str::new(address.trim())));
        set_accept(&mut c, accept);
        items.push(Tag::Compound(c));
        Ok(())
    })
}

/// Change a server's name, address and resource pack setting. Its icon and anything else
/// stays.
pub fn edit(
    game_dir: &Path,
    index: usize,
    address: &str,
    new_name: &str,
    new_address: &str,
    accept: Option<bool>,
) -> Result<()> {
    check(new_name, new_address)?;
    change(game_dir, |items| {
        let c = at(items, index, address)?;
        c.set("name", Tag::String(Str::new(new_name.trim())));
        if new_address.trim() != address {
            c.set("ip", Tag::String(Str::new(new_address.trim())));
            // The icon belongs to the old address.
            c.remove("icon");
        }
        set_accept(c, accept);
        Ok(())
    })
}

pub fn remove(game_dir: &Path, index: usize, address: &str) -> Result<()> {
    change(game_dir, |items| {
        at(items, index, address)?;
        items.remove(index);
        Ok(())
    })
}

/// Move a server to another place in the list.
pub fn reorder(game_dir: &Path, index: usize, address: &str, to: usize) -> Result<()> {
    change(game_dir, |items| {
        at(items, index, address)?;
        if to >= items.len() {
            bail!("there's no place {to} in the list");
        }
        let item = items.remove(index);
        items.insert(to, item);
        Ok(())
    })
}

/// Find a server by its place (from 1), name or address, for the CLI.
pub fn find(game_dir: &Path, key: &str) -> Result<(usize, Server)> {
    let all = list(game_dir)?;
    if let Ok(n) = key.parse::<usize>()
        && n >= 1
        && n <= all.len()
    {
        return Ok((n - 1, all[n - 1].clone()));
    }
    let hits: Vec<(usize, &Server)> = all
        .iter()
        .enumerate()
        .filter(|(_, s)| s.name.eq_ignore_ascii_case(key) || s.address.eq_ignore_ascii_case(key))
        .collect();
    match hits.as_slice() {
        [(i, s)] => Ok((*i, (*s).clone())),
        [] => bail!("no server called {key} (see `swoop servers list`)"),
        _ => bail!("more than one server matches {key}; use its number"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("swoop-servers-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    /// A list as a recent game writes it, with tags Swoop doesn't know (`hidden`, a
    /// made-up future one) on the entries and at the top.
    fn game_list() -> Vec<u8> {
        let entry = |name: &str, ip: &str, extra: Vec<(Str, Tag)>| {
            let mut c = Compound(vec![
                (Str::new("ip"), Tag::String(Str::new(ip))),
                (Str::new("name"), Tag::String(Str::new(name))),
                (Str::new("icon"), Tag::String(Str::new("iVBORw0KGgo="))),
            ]);
            c.0.extend(extra);
            Tag::Compound(c)
        };
        let root = Compound(vec![
            (
                Str::new("servers"),
                Tag::List(
                    10,
                    vec![
                        entry(
                            "Hypixel",
                            "mc.hypixel.net",
                            vec![
                                (Str::new("acceptTextures"), Tag::Byte(1)),
                                (Str::new("hidden"), Tag::Byte(0)),
                            ],
                        ),
                        entry(
                            "Friends",
                            "friends.example.net:25570",
                            vec![(Str::new("futureThing"), Tag::IntArray(vec![1, 2, 3]))],
                        ),
                    ],
                ),
            ),
            (Str::new("topLevelExtra"), Tag::Long(7)),
        ]);
        nbt::write(&nbt::Root::new(root, false)).unwrap()
    }

    #[test]
    fn reads_the_list() {
        let d = dir("read");
        assert!(list(&d).unwrap().is_empty());
        std::fs::write(d.join("servers.dat"), game_list()).unwrap();
        let l = list(&d).unwrap();
        assert_eq!(l.len(), 2);
        assert_eq!(l[0].name, "Hypixel");
        assert_eq!(l[0].accept_textures, Some(true));
        assert_eq!(
            l[0].icon.as_deref(),
            Some("data:image/png;base64,iVBORw0KGgo=")
        );
        assert_eq!(l[1].accept_textures, None);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn unknown_tags_survive_every_change() {
        let d = dir("roundtrip");
        std::fs::write(d.join("servers.dat"), game_list()).unwrap();
        add(&d, "Local", "localhost", Some(false)).unwrap();
        edit(
            &d,
            1,
            "friends.example.net:25570",
            "Friends SMP",
            "friends.example.net:25570",
            Some(true),
        )
        .unwrap();
        reorder(&d, 2, "localhost", 0).unwrap();
        // A stale index is refused instead of changing the wrong server.
        assert!(remove(&d, 0, "mc.hypixel.net").is_err());
        remove(&d, 1, "mc.hypixel.net").unwrap();

        let root = nbt::read(&std::fs::read(d.join("servers.dat")).unwrap()).unwrap();
        assert!(!root.gzip);
        assert_eq!(root.data.int("topLevelExtra"), Some(7));
        let e = entries(&root.data);
        assert_eq!(e.len(), 2);
        assert_eq!(e[0].string("ip").as_deref(), Some("localhost"));
        assert_eq!(e[0].int("acceptTextures"), Some(0));
        let friends = e[1];
        assert_eq!(friends.string("name").as_deref(), Some("Friends SMP"));
        assert_eq!(
            friends.get("futureThing"),
            Some(&Tag::IntArray(vec![1, 2, 3]))
        );
        assert!(friends.get("icon").is_some(), "same address keeps its icon");
        assert!(d.join("servers.dat_old").is_file());

        // A new address drops the old icon.
        edit(
            &d,
            1,
            "friends.example.net:25570",
            "Friends SMP",
            "new.example.net",
            None,
        )
        .unwrap();
        let l = list(&d).unwrap();
        assert_eq!(l[1].icon, None);
        assert_eq!(l[1].accept_textures, None);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn a_file_untouched_by_swoop_round_trips_exactly() {
        let bytes = game_list();
        let root = nbt::read(&bytes).unwrap();
        assert_eq!(nbt::write(&root).unwrap(), bytes);
    }

    #[test]
    fn bad_input_and_finding() {
        let d = dir("bad");
        assert!(add(&d, "x", "  ", None).is_err());
        assert!(add(&d, "x", "has space", None).is_err());
        add(&d, "", "a.example", None).unwrap();
        assert_eq!(list(&d).unwrap()[0].name, "Minecraft Server");
        add(&d, "Two", "b.example", None).unwrap();
        assert_eq!(find(&d, "2").unwrap().0, 1);
        assert_eq!(find(&d, "a.example").unwrap().0, 0);
        assert_eq!(find(&d, "two").unwrap().1.address, "b.example");
        assert!(find(&d, "nope").is_err());
        std::fs::write(d.join("servers.dat"), b"junk").unwrap();
        assert!(add(&d, "x", "c.example", None).is_err());
        assert_eq!(std::fs::read(d.join("servers.dat")).unwrap(), b"junk");
        let _ = std::fs::remove_dir_all(&d);
    }
}
