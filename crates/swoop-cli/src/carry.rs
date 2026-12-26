//! `swoop carry`, `swoop essentials` and `swoop link`: copy a setup to another version,
//! check or update Swoop Essentials, and keep instances' settings in sync.

use anyhow::{Context, Result, bail};
use clap::Args;
use swoop_core::carryover::{self, Group, Status, Sync};
use swoop_core::content::Target;
use swoop_core::essentials::{self, State};
use swoop_core::instance;
use swoop_core::{Dirs, Loader, Net, Reporter};

#[derive(Args)]
pub struct CarryArgs {
    /// The instance to copy from.
    pub source: String,
    /// The Minecraft version to copy to, e.g. 1.12.2.
    pub version: String,
    /// The new instance's name (default: "<source> <version>").
    #[arg(long)]
    pub name: Option<String>,
    /// fabric, legacy-fabric, quilt, forge, neoforge, ornithe, babric, liteloader or vanilla (default: the best match).
    #[arg(long)]
    pub loader: Option<String>,
    /// Item ids to leave out (see the plan), e.g. --skip config --skip "mod:sodium.jar".
    #[arg(long)]
    pub skip: Vec<String>,
    /// Also tick these items (worlds, the config folder, out-of-range resource packs).
    #[arg(long)]
    pub include: Vec<String>,
    /// Keep key bindings and settings in sync between the two instances.
    #[arg(long)]
    pub link: bool,
    /// Print the plan and stop.
    #[arg(long)]
    pub plan: bool,
    /// Print the plan as JSON (with --plan).
    #[arg(long)]
    pub json: bool,
}

pub async fn carry(net: &Net, dirs: &Dirs, report: &Reporter, a: CarryArgs) -> Result<()> {
    let loader = match a.loader.as_deref() {
        Some(l) => Some(Loader::parse(l).context("unknown loader")?),
        None => None,
    };
    let mut plan = carryover::plan(net, dirs, &a.source, &a.version, loader).await?;
    for it in &mut plan.items {
        if a.skip.contains(&it.id) {
            it.selected = false;
        }
        if a.include.contains(&it.id) {
            if !it.selectable {
                bail!("{} can't be included: {}", it.id, it.detail);
            }
            it.selected = true;
        }
    }
    if a.plan && a.json {
        println!("{}", serde_json::to_string_pretty(&plan)?);
        return Ok(());
    }
    print_plan(&plan);
    if a.plan {
        return Ok(());
    }
    let name = a
        .name
        .unwrap_or_else(|| format!("{} {}", plan.source, plan.game));
    let out = carryover::apply(net, dirs, &plan, &name, a.link, report).await?;
    println!("\nCreated {}", out.instance);
    if !out.problems.is_empty() {
        println!("Didn't make it:");
        for p in &out.problems {
            println!("  {p}");
        }
    }
    if !out.dropped_settings.is_empty() {
        println!(
            "{} settings {} doesn't have were left out.",
            out.dropped_settings.len(),
            plan.game
        );
    }
    Ok(())
}

fn print_plan(plan: &carryover::Plan) {
    println!(
        "{} ({} {}) → {} {}\n{}",
        plan.source, plan.from_loader, plan.from_game, plan.loader, plan.game, plan.loader_reason
    );
    let groups = [
        (Group::Settings, "Settings"),
        (Group::Modpack, "Modpack"),
        (Group::Mods, "Mods"),
        (Group::ResourcePacks, "Resource packs"),
        (Group::Shaders, "Shader packs"),
        (Group::Worlds, "Worlds"),
    ];
    for (g, title) in groups {
        let items: Vec<_> = plan.items.iter().filter(|i| i.group == g).collect();
        if items.is_empty() {
            continue;
        }
        println!("\n{title}");
        for it in items {
            let mark = match it.status {
                Status::Carried => "✔",
                Status::Converted => "↻",
                Status::Replaced => "⇄",
                Status::Unavailable => "✖",
            };
            let tick = if it.selected { "[x]" } else { "[ ]" };
            let pack = if it.via_pack {
                " (comes with the modpack)"
            } else {
                ""
            };
            println!(
                "  {tick} {mark} {}{pack}  ({})\n        {}",
                it.title, it.id, it.detail
            );
        }
    }
}

#[derive(Args)]
pub struct EssentialsArgs {
    pub instance: String,
    /// Add what's missing from the current revision (and drop what it no longer lists).
    #[arg(long)]
    pub update: bool,
}

pub async fn essentials(
    net: &Net,
    dirs: &Dirs,
    report: &Reporter,
    a: EssentialsArgs,
) -> Result<()> {
    let inst = instance::get(dirs, &a.instance)?;
    let dir = inst.dir(dirs);
    let target = Target::of(&inst);
    let shaders = inst.features.iter().any(|f| f == "shaders");
    let plan = essentials::plan_for(net, &dir, &target, shaders, inst.pack.as_deref()).await?;
    println!(
        "Swoop Essentials for {} {} (revision {}, installed: {})",
        target.loader,
        target.game,
        plan.revision,
        plan.installed_revision
            .map_or("none".to_string(), |r| r.to_string())
    );
    if let Some(b) = &plan.builtin {
        println!("{b}");
    }
    if let Some(p) = &plan.covered_by {
        println!("Already covered by {p}.");
    }
    for i in &plan.items {
        let s = match &i.state {
            State::Present => "already in".to_string(),
            State::Add(v) => format!("add {v}"),
            State::Skipped(w) => format!("skipped: {w}"),
            State::Unavailable(w) => format!("not available: {w}"),
        };
        println!("  {}: {s}", i.title);
    }
    for f in &plan.remove {
        println!("  remove {f} (no longer in Essentials)");
    }
    if a.update {
        let problems = essentials::apply(net, &dir, &target, &plan, report).await?;
        for p in problems {
            println!("  couldn't add {p}");
        }
        println!("\nDone.");
    }
    Ok(())
}

#[derive(Args)]
pub struct LinkArgs {
    pub a: String,
    /// The instance to link with; leave out with --off to unlink `a`.
    pub b: Option<String>,
    #[arg(long)]
    pub off: bool,
    /// Don't sync key bindings.
    #[arg(long)]
    pub no_keys: bool,
    /// Don't sync video and control settings.
    #[arg(long)]
    pub no_video: bool,
    /// Don't sync Swoop's settings.
    #[arg(long)]
    pub no_swoop: bool,
}

pub fn link(dirs: &Dirs, a: LinkArgs) -> Result<()> {
    if a.off {
        carryover::unlink(dirs, &a.a)?;
        println!("{} is no longer linked.", a.a);
        return Ok(());
    }
    let b = a.b.context("give the instance to link with, or --off")?;
    instance::get(dirs, &a.a)?;
    instance::get(dirs, &b)?;
    let sync = Sync {
        keys: !a.no_keys,
        video: !a.no_video,
        audio: !a.no_video,
        swoop: !a.no_swoop,
    };
    carryover::link_instances(dirs, &a.a, &b, &sync)?;
    println!(
        "Linked {} and {}: settings follow when a game exits.",
        a.a, b
    );
    Ok(())
}
