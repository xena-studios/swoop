//! `swoop mods …` and `swoop new`: instance content from the command line, mainly for
//! testing swoop-core's content module without the app.

use anyhow::{Context, Result, bail};
use clap::Subcommand;
use swoop_core::content::{self, Kind, Modrinth, SearchQuery, Target};
use swoop_core::instance::{self, Instance};
use swoop_core::{Dirs, Loader, Net, Reporter};

#[derive(Subcommand)]
pub enum ModsCmd {
    /// Search Modrinth.
    Search {
        query: String,
        /// mod, resourcepack or shader.
        #[arg(long = "type", default_value = "mod")]
        kind: String,
        /// Only results that run on this instance.
        #[arg(long)]
        instance: Option<String>,
    },
    /// Add a project (id or slug) and what it needs to an instance.
    Add {
        instance: String,
        project: String,
        /// A specific Modrinth version id instead of the newest compatible one.
        #[arg(long)]
        version: Option<String>,
    },
    /// What's in an instance.
    List { instance: String },
    /// Remove a mod or pack by file name.
    Remove {
        instance: String,
        file: String,
        #[arg(long = "type", default_value = "mod")]
        kind: String,
    },
    /// Newer builds of what's installed.
    Updates { instance: String },
    /// Match files added by hand to Modrinth.
    Identify { instance: String },
}

/// `swoop new <name> <version>`: an instance the app and `swoop mods` can use.
pub async fn new_instance(
    net: &Net,
    dirs: &Dirs,
    name: &str,
    game: &str,
    loader: Option<&str>,
) -> Result<()> {
    let loader = match loader {
        Some(s) => Loader::parse(s)
            .context("loader must be fabric, legacy-fabric, quilt, forge, neoforge, ornithe, babric, liteloader or vanilla")?,
        None => Loader::for_game(net, game).await?,
    };
    let inst = Instance::new(name, game, loader);
    instance::create(dirs, &inst)?;
    println!("Created {name} ({game}, {})", inst.loader);
    Ok(())
}

fn kind(s: &str) -> Result<Kind> {
    Kind::parse(s).context("type must be mod, resourcepack or shader")
}

pub async fn run(net: &Net, dirs: &Dirs, report: &Reporter, cmd: ModsCmd) -> Result<()> {
    match cmd {
        ModsCmd::Search {
            query,
            kind: k,
            instance: name,
        } => {
            let target = match name {
                Some(n) => Some(Target::of(&instance::get(dirs, &n)?)),
                None => None,
            };
            let q = SearchQuery {
                query,
                kind: Some(kind(&k)?),
                game: target.as_ref().map(|t| t.game.clone()),
                loader: target.as_ref().map(|t| t.loader.clone()),
                limit: Some(10),
                ..Default::default()
            };
            let page = Modrinth::new(net).search(&q).await?;
            println!("{} results", page.total_hits);
            for h in page.hits {
                println!(
                    "  {:<10} {:<32} {:>10} downloads  {}",
                    h.project_id, h.title, h.downloads, h.slug
                );
            }
        }
        ModsCmd::Add {
            instance: name,
            project,
            version,
        } => {
            let inst = instance::get(dirs, &name)?;
            let dir = inst.dir(dirs);
            let plan =
                content::plan_project(net, &dir, &Target::of(&inst), &project, version.as_deref())
                    .await?;
            if plan.already_installed {
                println!("Already installed.");
                return Ok(());
            }
            for item in &plan.items {
                let why = match &item.reason {
                    content::Reason::Requested => String::new(),
                    content::Reason::Dependency(of) => format!(" (needed by {of})"),
                };
                println!("  + {} {}{why}", item.title, item.version.version_number);
            }
            if !plan.ok() {
                bail!(
                    "can't install: {}",
                    [plan.missing.join(", "), plan.conflicts.join("; ")].join(" ")
                );
            }
            content::apply(net, &dir, &plan, report).await?;
            println!("\nInstalled into {name}");
        }
        ModsCmd::List { instance: name } => {
            let inst = instance::get(dirs, &name)?;
            for item in content::list(&inst.dir(dirs), &Target::of(&inst)) {
                let flags = match (item.builtin, item.enabled) {
                    (true, _) => "built in",
                    (false, true) => "on",
                    (false, false) => "off",
                };
                println!(
                    "  {:<12} {:<28} {:<14} {:<8} {}",
                    item.kind.slug(),
                    item.title,
                    item.version_number.unwrap_or_default(),
                    flags,
                    item.file
                );
            }
        }
        ModsCmd::Remove {
            instance: name,
            file,
            kind: k,
        } => {
            let inst = instance::get(dirs, &name)?;
            content::remove(&inst.dir(dirs), kind(&k)?, &file)?;
            println!("Removed {file}");
        }
        ModsCmd::Updates { instance: name } => {
            let inst = instance::get(dirs, &name)?;
            let ups = content::updates(net, &inst.dir(dirs), &Target::of(&inst)).await?;
            if ups.is_empty() {
                println!("Everything is up to date.");
            }
            for u in ups {
                println!("  {} {} -> {}", u.title, u.from, u.to);
            }
        }
        ModsCmd::Identify { instance: name } => {
            let inst = instance::get(dirs, &name)?;
            let n = content::identify(net, &inst.dir(dirs)).await?;
            println!("Recognised {n} file(s)");
        }
    }
    Ok(())
}
