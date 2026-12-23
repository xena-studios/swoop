//! `swoop pack …` (the Swoop modpack) and `swoop core <instance> on|off` (Swoop Core switch).

use anyhow::{Context, Result};
use clap::{Args, Subcommand};
use std::path::PathBuf;
use swoop_core::content::Modrinth;
use swoop_core::instance;
use swoop_core::swoop_pack;
use swoop_core::{Dirs, Loader, Net, Reporter};

#[derive(Subcommand)]
pub enum PackCmd {
    /// What the Swoop pack for a version contains.
    Plan(VersionArgs),
    /// Make a new Swoop instance from the Swoop pack.
    Install {
        #[command(flatten)]
        v: VersionArgs,
        /// The instance's name (default: "Swoop <version>").
        #[arg(long)]
        name: Option<String>,
    },
    /// Whether a Swoop instance's pack is up to date.
    Status { instance: String },
    /// Update a Swoop instance's pack (your own mods and settings are kept).
    Update { instance: String },
    /// Write the standalone pack (.mrpack, or a Prism zip for Legacy Fabric) for use without
    /// Swoop, named as a release attaches it (swoop-pack-<version>-<loader>.mrpack).
    Build {
        /// A version, or every version Swoop's jars cover with --all.
        version: Option<String>,
        #[arg(long)]
        loader: Option<String>,
        #[arg(long)]
        all: bool,
        #[arg(long, default_value = "dist")]
        out: PathBuf,
    },
}

#[derive(Args)]
pub struct VersionArgs {
    /// Minecraft version, e.g. 1.8.9 or 26.4.1.
    pub version: String,
    /// fabric, legacy-fabric, quilt, forge or neoforge (default: Legacy Fabric up to 1.13.2,
    /// else Fabric).
    #[arg(long)]
    pub loader: Option<String>,
}

#[derive(Args)]
pub struct DownloadsArgs {
    /// Print the list as JSON (what web/apps/site/src/data/mods.json and a release's
    /// mods.json hold).
    #[arg(long)]
    pub json: bool,
    /// Also write every jar into this folder under its release name.
    #[arg(long, value_name = "DIR")]
    pub jars: Option<PathBuf>,
}

#[derive(Args)]
pub struct CoreArgs {
    pub instance: String,
    /// on or off.
    pub state: String,
}

fn loader_for(version: &str, loader: Option<&str>) -> Result<Loader> {
    if let Some(l) = loader {
        return Loader::parse(l).context("unknown loader");
    }
    let mut p = version.split('.').map(|x| x.parse::<u32>().unwrap_or(0));
    let legacy = p.next() == Some(1) && p.next().is_some_and(|minor| minor <= 13);
    Ok(if legacy {
        Loader::LegacyFabric
    } else {
        Loader::Fabric
    })
}

pub async fn run(net: &Net, dirs: &Dirs, report: &Reporter, cmd: PackCmd) -> Result<()> {
    match cmd {
        PackCmd::Plan(v) => {
            let loader = loader_for(&v.version, v.loader.as_deref())?;
            let plan = swoop_pack::plan(&Modrinth::new(net), &v.version, loader).await?;
            println!(
                "Swoop pack for Minecraft {} ({}), revision {}",
                plan.game, plan.loader, plan.revision
            );
            match &plan.swoop.note {
                Some(note) => println!("  Swoop: {note}"),
                None => println!(
                    "  Swoop: {}",
                    if plan.swoop.full {
                        "full (Swoop + Swoop Core)"
                    } else {
                        "Swoop Core"
                    }
                ),
            }
            if let Some(b) = &plan.builtin {
                println!("  {b}");
            }
            for m in &plan.mods {
                match (&m.version, &m.reason) {
                    (Some(v), _) => println!(
                        "  + {} {v}{}",
                        m.title,
                        if m.state == "dependency" {
                            " (needed by another mod)"
                        } else {
                            ""
                        }
                    ),
                    (None, Some(r)) => println!("  - {}: {r}", m.title),
                    _ => {}
                }
            }
            println!("  Standalone: {}", plan.artifact);
        }
        PackCmd::Install { v, name } => {
            let loader = loader_for(&v.version, v.loader.as_deref())?;
            let name = name.unwrap_or_else(|| {
                swoop_core::exchange::free_name(dirs, &format!("Swoop {}", v.version))
            });
            let inst = swoop_pack::create(net, dirs, &name, &v.version, loader, report).await?;
            println!(
                "\nMade \"{}\": {}",
                inst.name,
                inst.pack.as_deref().unwrap_or("Swoop")
            );
        }
        PackCmd::Status { instance } => {
            let inst = instance::get(dirs, &instance)?;
            let s = swoop_pack::status(net, dirs, &inst).await?;
            if !s.managed {
                println!("{instance} isn't a Swoop instance.");
            } else if s.update_available {
                println!("An update is available (revision {}):", s.revision);
                for c in &s.changes {
                    println!("  {c}");
                }
            } else {
                println!("Up to date (revision {}).", s.revision);
            }
        }
        PackCmd::Update { instance } => {
            let problems = swoop_pack::update(net, dirs, &instance, report).await?;
            println!("\nUpdated {instance}.");
            for p in problems {
                println!("  {p}");
            }
        }
        PackCmd::Build {
            version,
            loader,
            all,
            out,
        } => {
            let targets: Vec<(String, Loader)> = if all {
                swoop_pack::buildable()
            } else {
                let v = version.context("give a version, or --all")?;
                let l = loader_for(&v, loader.as_deref())?;
                vec![(v, l)]
            };
            for (game, loader) in targets {
                let path = swoop_pack::build(net, &game, loader, &out, report).await?;
                println!("\nWrote {}", path.display());
            }
        }
    }
    Ok(())
}

/// `swoop downloads`: the list, as JSON or a table, and the jars with `--jars`.
pub fn downloads(a: &DownloadsArgs) -> Result<()> {
    use swoop_core::downloads;
    if let Some(dir) = &a.jars {
        std::fs::create_dir_all(dir)?;
        for (name, jar) in downloads::jar_assets() {
            std::fs::write(dir.join(&name), jar.jar.bytes())
                .with_context(|| format!("writing {name}"))?;
            if !a.json {
                println!("Wrote {name} ({})", jar.file);
            }
        }
    }
    if a.json {
        print!("{}", downloads::manifest_json());
    } else if a.jars.is_none() {
        for d in downloads::manifest().downloads {
            let mut jars = match &d.jars.full {
                Some(full) => format!("{} + {full}", d.jars.core),
                None => format!("{} (Core only)", d.jars.core),
            };
            if let Some(mixin) = &d.jars.mixin {
                jars.push_str(&format!(" + {mixin}"));
            }
            let packs: Vec<&str> = d.packs.values().map(String::as_str).collect();
            println!(
                "{:<14} {:<8} {jars}{}",
                d.loader,
                d.game,
                if packs.is_empty() {
                    String::new()
                } else {
                    format!("  pack: {}", packs.join(", "))
                }
            );
        }
    }
    Ok(())
}

pub fn core(dirs: &Dirs, a: CoreArgs) -> Result<()> {
    let on = match a.state.as_str() {
        "on" => true,
        "off" => false,
        other => anyhow::bail!("expected on or off, not {other}"),
    };
    let inst = swoop_pack::set_core(dirs, &a.instance, on)?;
    println!(
        "Swoop Core is {} for {} (from its next launch).",
        if on { "on" } else { "off" },
        inst.name
    );
    Ok(())
}
