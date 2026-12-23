//! `swoop instance components <name> …`: the components editor (the app's Version tab):
//! extra libraries, jar mods and version patches on top of an instance's version.

use anyhow::{Context, Result, bail};
use clap::Subcommand;
use std::path::PathBuf;
use swoop_core::Dirs;
use swoop_core::components;
use swoop_core::instance;

/// Maven Central, the default repository for `add-library`.
const MAVEN_CENTRAL: &str = "https://repo1.maven.org/maven2/";

#[derive(Subcommand)]
pub enum ComponentsCmd {
    /// What the instance runs: Minecraft, LWJGL, the loader, and its own additions.
    List {
        /// Print JSON instead.
        #[arg(long)]
        json: bool,
    },
    /// Add a library: Maven coordinates (downloaded from --repo) or a local jar (--jar).
    AddLibrary {
        /// group:artifact:version[:classifier], e.g. org.ow2.asm:asm:9.7.
        #[arg(conflicts_with = "jar", required_unless_present = "jar")]
        coords: Option<String>,
        /// The Maven repository (https). Defaults to Maven Central.
        #[arg(long, requires = "coords")]
        repo: Option<String>,
        /// A jar on this computer (copied into the instance).
        #[arg(long)]
        jar: Option<PathBuf>,
    },
    /// Add a jar mod (old versions): its files are laid over the game jar.
    AddJarMod { jar: PathBuf },
    /// Add a version JSON patch from a file, or replace the one with that name.
    AddPatch {
        /// A name for it.
        patch_name: String,
        /// The patch, e.g. {"+jvmArgs": ["-Dfoo=bar"]}.
        file: PathBuf,
    },
    /// Remove one of the instance's own components (ids are in `list`).
    Remove { id: String },
    /// Move a library, jar mod or patch earlier or later (order matters for all three).
    Move {
        id: String,
        /// up or down.
        direction: String,
    },
    /// Switch a component on or off without removing it.
    Switch { id: String, on: bool },
    /// Take every change away: no extra libraries, jar mods or patches, and the recommended
    /// loader build (a modpack's own loader version stays).
    Revert {
        /// Don't ask.
        #[arg(long, short)]
        yes: bool,
    },
}

pub fn run(dirs: &Dirs, name: &str, cmd: ComponentsCmd) -> Result<()> {
    let inst = instance::get(dirs, name)?;
    let dir = inst.dir(dirs);
    match cmd {
        ComponentsCmd::List { json } => {
            let view = components::view(dirs, &inst)?;
            if json {
                println!("{}", serde_json::to_string_pretty(&view)?);
                return Ok(());
            }
            for r in &view.rows {
                let mut line = format!(
                    "{:<9} {}{}",
                    r.kind,
                    r.name,
                    r.version
                        .as_ref()
                        .map(|v| format!(" {v}"))
                        .unwrap_or_default()
                );
                if !r.enabled {
                    line.push_str(" (off)");
                }
                if let Some(d) = &r.detail {
                    line.push_str(&format!("  ({d})"));
                }
                if !r.id.is_empty() {
                    line.push_str(&format!("  [{}]", r.id));
                }
                println!("{line}");
            }
            if let Some(note) = &view.update_note {
                println!("\n{note}");
            }
        }
        ComponentsCmd::AddLibrary { coords, repo, jar } => match (coords, jar) {
            (Some(c), None) => {
                components::add_maven(&dir, &c, repo.as_deref().unwrap_or(MAVEN_CENTRAL))?;
                println!("Added {c}");
            }
            (None, Some(path)) => {
                let bytes =
                    std::fs::read(&path).with_context(|| format!("reading {}", path.display()))?;
                let id = components::add_local_library(&dir, &file_name(&path)?, &bytes)?;
                println!("Added {id}");
            }
            _ => bail!("give Maven coordinates or --jar <file>"),
        },
        ComponentsCmd::AddJarMod { jar } => {
            let bytes =
                std::fs::read(&jar).with_context(|| format!("reading {}", jar.display()))?;
            let id = components::add_jar_mod(&dir, &file_name(&jar)?, &bytes)?;
            println!("Added {id}");
        }
        ComponentsCmd::AddPatch { patch_name, file } => {
            let text = std::fs::read_to_string(&file)
                .with_context(|| format!("reading {}", file.display()))?;
            let id = components::put_patch(&dir, &patch_name, &text)?;
            println!("Saved {id}");
        }
        ComponentsCmd::Remove { id } => {
            components::remove(&dir, &id)?;
            println!("Removed {id}");
        }
        ComponentsCmd::Move { id, direction } => {
            let up = match direction.as_str() {
                "up" => true,
                "down" => false,
                _ => bail!("move up or down"),
            };
            components::move_item(&dir, &id, up)?;
            println!("Moved {id} {direction}");
        }
        ComponentsCmd::Switch { id, on } => {
            components::set_enabled(&dir, &id, on)?;
            println!("{id} {}", if on { "on" } else { "off" });
        }
        ComponentsCmd::Revert { yes } => {
            if !yes
                && !crate::power::confirm(&format!(
                    "Remove {name}'s extra libraries, jar mods and patches, and use the recommended loader build?"
                ))?
            {
                return Ok(());
            }
            components::revert_all(dirs, name)?;
            println!("{name} is back to Swoop's defaults");
        }
    }
    Ok(())
}

fn file_name(path: &std::path::Path) -> Result<String> {
    Ok(path
        .file_name()
        .context("that path has no file name")?
        .to_string_lossy()
        .into_owned())
}
