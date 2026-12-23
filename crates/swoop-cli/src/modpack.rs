//! `swoop modpack …`: modpacks from Modrinth, CurseForge, FTB, ATLauncher and Technic
//! (swoop-core modpacks.rs), as the app's creator installs them.

use anyhow::{Context, Result};
use clap::Subcommand;
use std::path::PathBuf;
use swoop_core::instance;
use swoop_core::modpacks::{self, Provider, Resolved};
use swoop_core::{Dirs, Loader, Net, Reporter};

#[derive(Subcommand)]
pub enum ModpackCmd {
    /// Search a site's modpacks (most popular first without a query).
    Search {
        /// modrinth, curseforge, ftb, atlauncher or technic.
        provider: String,
        query: Option<String>,
    },
    /// A modpack's versions, newest first.
    Versions { provider: String, id: String },
    /// Make an instance from a modpack.
    Install {
        provider: String,
        /// The pack's id, as `search` prints it.
        id: String,
        /// A version id from `versions` (default: the newest stable one).
        #[arg(long)]
        version: Option<String>,
        /// The instance's name (default: the pack's).
        #[arg(long)]
        name: Option<String>,
        /// Install without asking (packs contain code).
        #[arg(long, short)]
        yes: bool,
    },
    /// Make an instance from a CurseForge modpack zip.
    Zip {
        path: PathBuf,
        #[arg(long)]
        name: Option<String>,
        #[arg(long, short)]
        yes: bool,
    },
    /// Whether an instance's modpack has an update, and what still needs downloading by hand.
    Status { instance: String },
    /// Update an instance's modpack (your own changes are kept).
    Update {
        instance: String,
        #[arg(long)]
        version: Option<String>,
    },
    /// Add files you downloaded by hand: files, or a folder to look in.
    Manual {
        instance: String,
        paths: Vec<PathBuf>,
    },
}

fn provider(s: &str) -> Result<Provider> {
    Provider::parse(&s.to_ascii_lowercase())
        .context("the site is modrinth, curseforge, ftb, atlauncher or technic")
}

pub async fn run(net: &Net, dirs: &Dirs, report: &Reporter, cmd: ModpackCmd) -> Result<()> {
    match cmd {
        ModpackCmd::Search { provider: p, query } => {
            let p = provider(&p)?;
            if p == Provider::Modrinth {
                anyhow::bail!("search Modrinth with `swoop mods search --type modpack`");
            }
            for h in modpacks::search(net, dirs, p, query.as_deref().unwrap_or("")).await? {
                println!(
                    "{:<24} {:<36} {:>10}  {}",
                    h.id,
                    h.title,
                    h.downloads,
                    h.game_versions
                        .iter()
                        .take(3)
                        .cloned()
                        .collect::<Vec<_>>()
                        .join(", ")
                );
            }
        }
        ModpackCmd::Versions { provider: p, id } => {
            for v in modpacks::versions(net, dirs, provider(&p)?, &id).await? {
                println!(
                    "{:<16} {:<32} {:<10} {}{}",
                    v.id,
                    v.name,
                    v.game.as_deref().unwrap_or("-"),
                    v.loader.as_deref().unwrap_or(""),
                    if v.stable { "" } else { "  (beta)" }
                );
            }
        }
        ModpackCmd::Install {
            provider: p,
            id,
            version,
            name,
            yes,
        } => {
            let p = provider(&p)?;
            let version = match version {
                Some(v) => v,
                None => {
                    let list = modpacks::versions(net, dirs, p, &id).await?;
                    modpacks::update_target(&list, "")
                        .context("the pack has no versions")?
                        .id
                }
            };
            let resolved = modpacks::resolve(net, dirs, p, &id, &version, report).await?;
            install(net, dirs, report, resolved, name, yes).await?;
        }
        ModpackCmd::Zip { path, name, yes } => {
            let bytes =
                std::fs::read(&path).with_context(|| format!("reading {}", path.display()))?;
            let resolved = modpacks::curseforge::from_zip(net, dirs, bytes, report).await?;
            install(net, dirs, report, resolved, name, yes).await?;
        }
        ModpackCmd::Status { instance } => {
            let inst = instance::get(dirs, &instance)?;
            let s = modpacks::status(net, dirs, &inst).await?;
            if !s.managed {
                println!("{instance} isn't linked to a modpack.");
            } else {
                println!(
                    "{} {} ({})",
                    s.title.unwrap_or_default(),
                    s.current.unwrap_or_default(),
                    s.provider.map_or("", |p| p.label())
                );
                match (&s.latest, s.update_available) {
                    (Some(v), true) => println!("  Update available: {}", v.name),
                    _ => println!("  Up to date."),
                }
            }
            print_manual(&s.manual);
        }
        ModpackCmd::Update { instance, version } => {
            for note in modpacks::update(net, dirs, &instance, version.as_deref(), report).await? {
                println!("  {note}");
            }
            println!("\nUpdated {instance}.");
            print_manual(&swoop_core::mrpack::manual_files(
                &instance::get(dirs, &instance)?.dir(dirs),
            ));
        }
        ModpackCmd::Manual { instance, paths } => {
            let inst = instance::get(dirs, &instance)?;
            if !paths.is_empty() {
                let (added, missing) = modpacks::add_manual(dirs, &inst, &paths)?;
                println!("Added {added}; {missing} still missing.");
            }
            print_manual(&swoop_core::mrpack::manual_files(&inst.dir(dirs)));
        }
    }
    Ok(())
}

fn print_manual(files: &[modpacks::ManualFile]) {
    if files.is_empty() {
        return;
    }
    println!(
        "\n{} files need downloading by hand (then `swoop modpack manual <instance> <files or folder>`):",
        files.len()
    );
    for f in files {
        println!(
            "  {}  {}  {}",
            f.name,
            f.file_name.as_deref().unwrap_or(""),
            f.url
        );
    }
}

async fn install(
    net: &Net,
    dirs: &Dirs,
    report: &Reporter,
    resolved: Resolved,
    name: Option<String>,
    yes: bool,
) -> Result<()> {
    let pack = &resolved.pack;
    let game = pack
        .game
        .clone()
        .context("the pack doesn't say its Minecraft version")?;
    let (loader, lv) = pack
        .loader
        .clone()
        .map_or((Loader::Vanilla, None), |(l, v)| (l, Some(v)));
    println!(
        "{} {}: Minecraft {game}, {} {}, {} files{}",
        pack.name,
        pack.version_id,
        loader.slug(),
        lv.as_deref().unwrap_or(""),
        pack.files.len(),
        if resolved.manual.is_empty() {
            String::new()
        } else {
            format!(", {} to download by hand", resolved.manual.len())
        }
    );
    if !yes && !crate::confirm("Packs contain code. Install it?")? {
        return Ok(());
    }
    let inst = modpacks::install_new(net, dirs, &resolved, name.as_deref(), report).await?;
    for note in &resolved.notes {
        println!("  {note}");
    }
    println!(
        "\nInstalled \"{}\": Minecraft {} with {} {}. Play it with: swoop instance play '{}'",
        inst.name,
        inst.game_version,
        inst.loader,
        inst.loader_version.as_deref().unwrap_or(""),
        inst.name
    );
    print_manual(&swoop_core::mrpack::manual_files(&inst.dir(dirs)));
    Ok(())
}
