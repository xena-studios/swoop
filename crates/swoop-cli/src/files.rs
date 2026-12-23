//! `swoop worlds …` and `swoop servers …`: an instance's worlds and multiplayer server
//! list, as the app's Worlds and Servers tabs have them.

use anyhow::{Result, bail};
use clap::Subcommand;
use std::path::PathBuf;
use swoop_core::instance;
use swoop_core::{Dirs, gamefiles, hooks, servers};

#[derive(Subcommand)]
pub enum WorldsCmd {
    /// An instance's worlds: name, folder, mode, version, seed, size.
    List {
        instance: String,
        /// Print JSON instead.
        #[arg(long)]
        json: bool,
    },
    /// Change the name a world shows in game (its folder keeps its name).
    Rename {
        instance: String,
        /// The world's folder in saves/ (see `swoop worlds list`).
        world: String,
        name: String,
    },
    /// Add a world from a .zip.
    Import { instance: String, zip: PathBuf },
    /// Zip a world.
    Export {
        instance: String,
        world: String,
        /// Where to write the zip (default: `<world>.zip` here).
        #[arg(long)]
        to: Option<PathBuf>,
    },
    /// Zip a world into the instance's backups folder.
    Backup { instance: String, world: String },
}

#[derive(Subcommand)]
pub enum ServersCmd {
    /// The instance's multiplayer server list.
    List {
        instance: String,
        #[arg(long)]
        json: bool,
    },
    /// Add a server at the end of the list.
    Add {
        instance: String,
        /// e.g. play.example.net or localhost:25565.
        address: String,
        /// The name shown in the list.
        #[arg(long)]
        name: Option<String>,
        /// Use the server's resource pack: yes, no or ask.
        #[arg(long, default_value = "ask")]
        resource_pack: String,
    },
    /// Remove a server (by its number, name or address).
    Remove { instance: String, server: String },
    /// Change a server's name.
    Rename {
        instance: String,
        server: String,
        name: String,
    },
    /// Change a server's address or resource pack setting.
    Edit {
        instance: String,
        server: String,
        #[arg(long)]
        address: Option<String>,
        /// yes, no or ask.
        #[arg(long)]
        resource_pack: Option<String>,
    },
    /// Move a server to another place in the list (from 1).
    Move {
        instance: String,
        server: String,
        to: usize,
    },
}

fn game_dir(dirs: &Dirs, name: &str) -> Result<(PathBuf, PathBuf)> {
    let inst = instance::get(dirs, name)?;
    Ok((hooks::game_dir(&inst, dirs), inst.dir(dirs)))
}

fn size(n: u64) -> String {
    match n {
        n if n >= 1 << 30 => format!("{:.1} GB", n as f64 / (1u64 << 30) as f64),
        n if n >= 1 << 20 => format!("{:.1} MB", n as f64 / (1u64 << 20) as f64),
        n => format!("{} KB", n.div_ceil(1024)),
    }
}

pub fn worlds(cmd: WorldsCmd, dirs: &Dirs) -> Result<()> {
    match cmd {
        WorldsCmd::List { instance, json } => {
            let list = gamefiles::worlds(&game_dir(dirs, &instance)?.0);
            if json {
                println!("{}", serde_json::to_string_pretty(&list)?);
                return Ok(());
            }
            if list.is_empty() {
                println!("No worlds in {instance}.");
            }
            for w in list {
                let folder = if w.folder == w.name {
                    String::new()
                } else {
                    format!(" (folder {})", w.folder)
                };
                println!("{}{folder}", w.name);
                let mut facts = vec![size(w.size_bytes)];
                facts.extend(w.game_mode);
                facts.extend(w.version);
                if let Some(seed) = w.seed {
                    facts.push(format!("seed {seed}"));
                }
                println!("  {}", facts.join(", "));
            }
        }
        WorldsCmd::Rename {
            instance,
            world,
            name,
        } => {
            gamefiles::rename_world(&game_dir(dirs, &instance)?.0, &world, &name)?;
            println!("Renamed {world} to {}", name.trim());
        }
        WorldsCmd::Import { instance, zip } => {
            let folder = gamefiles::import_world(&game_dir(dirs, &instance)?.0, &zip)?;
            println!("Added the world as {folder}");
        }
        WorldsCmd::Export {
            instance,
            world,
            to,
        } => {
            let out = to.unwrap_or_else(|| PathBuf::from(format!("{world}.zip")));
            if out.exists() {
                bail!("{} already exists", out.display());
            }
            gamefiles::export_world(&game_dir(dirs, &instance)?.0, &world, &out)?;
            println!("Wrote {}", out.display());
        }
        WorldsCmd::Backup { instance, world } => {
            let (gd, id) = game_dir(dirs, &instance)?;
            let path = gamefiles::backup_world(&gd, &id, &world)?;
            println!("Backed up to {}", path.display());
        }
    }
    Ok(())
}

fn accept(s: &str) -> Result<Option<bool>> {
    Ok(match s.to_ascii_lowercase().as_str() {
        "yes" | "on" | "enabled" => Some(true),
        "no" | "off" | "disabled" => Some(false),
        "ask" | "prompt" => None,
        _ => bail!("--resource-pack is yes, no or ask"),
    })
}

fn accept_label(a: Option<bool>) -> &'static str {
    match a {
        Some(true) => "yes",
        Some(false) => "no",
        None => "ask",
    }
}

pub fn servers(cmd: ServersCmd, dirs: &Dirs) -> Result<()> {
    let gd = |name: &str| -> Result<PathBuf> { Ok(game_dir(dirs, name)?.0) };
    match cmd {
        ServersCmd::List { instance, json } => {
            let list = servers::list(&gd(&instance)?)?;
            if json {
                println!("{}", serde_json::to_string_pretty(&list)?);
                return Ok(());
            }
            if list.is_empty() {
                println!("No servers in {instance}.");
            }
            for (i, s) in list.iter().enumerate() {
                println!(
                    "{:>3}. {}  {}  (resource pack: {})",
                    i + 1,
                    s.name,
                    s.address,
                    accept_label(s.accept_textures)
                );
            }
        }
        ServersCmd::Add {
            instance,
            address,
            name,
            resource_pack,
        } => {
            let dir = gd(&instance)?;
            servers::add(
                &dir,
                name.as_deref().unwrap_or(""),
                &address,
                accept(&resource_pack)?,
            )?;
            println!("Added {address}");
        }
        ServersCmd::Remove { instance, server } => {
            let dir = gd(&instance)?;
            let (i, s) = servers::find(&dir, &server)?;
            servers::remove(&dir, i, &s.address)?;
            println!("Removed {}", s.name);
        }
        ServersCmd::Rename {
            instance,
            server,
            name,
        } => {
            let dir = gd(&instance)?;
            let (i, s) = servers::find(&dir, &server)?;
            servers::edit(&dir, i, &s.address, &name, &s.address, s.accept_textures)?;
            println!("Renamed {} to {}", s.name, name.trim());
        }
        ServersCmd::Edit {
            instance,
            server,
            address,
            resource_pack,
        } => {
            let dir = gd(&instance)?;
            let (i, s) = servers::find(&dir, &server)?;
            let accept = match resource_pack {
                Some(r) => accept(&r)?,
                None => s.accept_textures,
            };
            let new_address = address.unwrap_or_else(|| s.address.clone());
            servers::edit(&dir, i, &s.address, &s.name, &new_address, accept)?;
            println!("Updated {}", s.name);
        }
        ServersCmd::Move {
            instance,
            server,
            to,
        } => {
            let dir = gd(&instance)?;
            let (i, s) = servers::find(&dir, &server)?;
            if to == 0 {
                bail!("places start at 1");
            }
            servers::reorder(&dir, i, &s.address, to - 1)?;
            println!("Moved {} to place {to}", s.name);
        }
    }
    Ok(())
}
