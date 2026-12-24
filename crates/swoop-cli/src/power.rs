//! `swoop instance …`, `swoop java …`, `swoop prefs …` and `swoop accounts switch`: the
//! power-user layer the app has, for scripting.

use anyhow::{Context, Result, bail};
use clap::Subcommand;
use std::path::PathBuf;
use swoop_core::exchange::{self, Source};
use swoop_core::hooks;
use swoop_core::instance::{self, Instance};
use swoop_core::javas;
use swoop_core::prefs::Prefs;
use swoop_core::process::Tree;
use swoop_core::{Account, Dirs, LaunchOptions, Loader, Net, Reporter, msa, profile, settings};

#[derive(Subcommand)]
// Parsed once per run: `Set`'s size doesn't matter.
#[allow(clippy::large_enum_variant)]
pub enum InstanceCmd {
    /// List instances (by group).
    List {
        /// Print JSON instead.
        #[arg(long)]
        json: bool,
    },
    /// Make an instance.
    Create {
        name: String,
        /// Minecraft version, e.g. 26.4.
        version: String,
        /// fabric, legacy-fabric, quilt, forge, neoforge or vanilla.
        #[arg(long)]
        loader: Option<String>,
        #[arg(long)]
        group: Option<String>,
    },
    /// Copy an instance (worlds, mods, settings) under a new name.
    Copy { from: String, to: String },
    /// Rename an instance.
    Rename { from: String, to: String },
    /// Move an instance and its worlds to the Trash (Recycle Bin on Windows).
    Delete {
        name: String,
        /// Don't ask.
        #[arg(long, short)]
        yes: bool,
    },
    /// Export as a Modrinth pack (.mrpack), a CurseForge modpack zip or a Prism/MultiMC zip.
    Export {
        name: String,
        /// mrpack, curseforge or prism.
        #[arg(long, default_value = "mrpack")]
        format: String,
        /// Where to write it (default: the current folder).
        #[arg(long)]
        out: Option<PathBuf>,
        /// Top-level files and folders to include (default: Swoop's suggestion; see
        /// `swoop instance export-items`).
        #[arg(long = "include")]
        include: Vec<String>,
        /// The pack's version (mrpack, curseforge).
        #[arg(long, default_value = "1.0.0")]
        version: String,
    },
    /// What can go in an export, and Swoop's suggestion.
    ExportItems { name: String },
    /// Other launchers' instances found on this computer.
    Sources,
    /// Import from Prism, MultiMC, CurseForge, ATLauncher or the official launcher, or from
    /// an exported zip / instance folder.
    Import {
        /// An exported zip or an instance folder. Or use --from.
        path: Option<PathBuf>,
        /// prism, multimc, curseforge, atlauncher or official: import from that launcher.
        #[arg(long)]
        from: Option<String>,
        /// With --from: which instances (by name); all of them when empty.
        #[arg(long = "pick")]
        pick: Vec<String>,
        /// Name for the imported instance (single imports).
        #[arg(long)]
        name: Option<String>,
    },
    /// The instance's components (like Prism's Version page): Minecraft, LWJGL, the loader,
    /// and extra libraries, jar mods and version patches of its own.
    Components {
        name: String,
        #[command(subcommand)]
        action: crate::components::ComponentsCmd,
    },
    /// Change an instance's settings. Empty values clear a setting.
    Set(Box<SetArgs>),
    /// Show one instance's settings as JSON.
    Show { name: String },
    /// Launch an instance with its settings (and these one-off overrides).
    Play {
        name: String,
        /// Join this server.
        #[arg(long)]
        server: Option<String>,
        /// Open this world (1.20+).
        #[arg(long)]
        world: Option<String>,
        /// Play as this saved Microsoft account, or offline:<name>.
        #[arg(long)]
        account: Option<String>,
        #[arg(long)]
        wrapper: Option<String>,
        #[arg(long)]
        java: Option<String>,
        #[arg(long)]
        width: Option<u32>,
        #[arg(long)]
        height: Option<u32>,
        /// Run commands the instance defines (wrapper, pre-launch, post-exit) without asking.
        #[arg(long, short)]
        yes: bool,
        /// Print the command instead of running it.
        #[arg(long)]
        dry_run: bool,
    },
}

/// `swoop instance set`: every field optional; empty values clear a setting.
#[derive(clap::Args)]
pub struct SetArgs {
    pub name: String,
    /// Switch the mod loader: fabric, legacy-fabric, quilt, forge, neoforge or vanilla.
    /// Mods made for one loader don't run on another.
    #[arg(long)]
    pub loader: Option<String>,
    /// The loader's version (see `swoop loaders <version> --loader <loader>`); empty for
    /// the recommended build.
    #[arg(long)]
    pub loader_version: Option<String>,
    #[arg(long)]
    pub group: Option<String>,
    #[arg(long)]
    pub notes: Option<String>,
    /// Max memory in MB.
    #[arg(long)]
    pub memory: Option<u32>,
    /// Min memory in MB (-Xms).
    #[arg(long)]
    pub memory_min: Option<u32>,
    /// Path to a java binary.
    #[arg(long)]
    pub java: Option<String>,
    /// A Swoop-managed Java major version (0 clears).
    #[arg(long)]
    pub java_major: Option<u32>,
    /// Wrapper command, e.g. "gamemoderun" or "nice -n 5".
    #[arg(long)]
    pub wrapper: Option<String>,
    #[arg(long)]
    pub pre_launch: Option<String>,
    #[arg(long)]
    pub post_exit: Option<String>,
    /// KEY=VALUE (repeatable); KEY= removes it.
    #[arg(long = "env")]
    pub env: Vec<String>,
    #[arg(long)]
    pub width: Option<u32>,
    #[arg(long)]
    pub height: Option<u32>,
    #[arg(long)]
    pub fullscreen: Option<bool>,
    /// World folder to open on start (1.20+).
    #[arg(long)]
    pub world: Option<String>,
    /// A saved Microsoft account, or offline:<name>.
    #[arg(long)]
    pub account: Option<String>,
    /// Folder the game runs in (relative to the instance folder, or absolute).
    #[arg(long)]
    pub game_dir: Option<String>,
    /// Extra JVM argument (repeatable); replaces the current ones.
    #[arg(long = "jvm-arg", allow_hyphen_values = true)]
    pub jvm_args: Vec<String>,
    /// Remove the instance's own JVM arguments.
    #[arg(long)]
    pub clear_jvm_args: bool,
    /// Use the memory from `swoop prefs set default-memory` (true), or the instance's own
    /// --memory (false).
    #[arg(long)]
    pub default_memory: Option<bool>,
    /// Use the JVM arguments from `swoop prefs set default-jvm-args` (true), or the
    /// instance's own (false).
    #[arg(long)]
    pub default_jvm_args: Option<bool>,
    /// One of the app's icons ("grass", "sword"…), or a .png file (shown small).
    #[arg(long)]
    pub icon: Option<String>,
    /// Open the game window as large as the screen allows.
    #[arg(long)]
    pub maximized: Option<bool>,
    /// The app: keep the launcher open while this instance runs (true), close it (false), or
    /// follow Settings (default).
    #[arg(long, value_parser = ["true", "false", "default"])]
    pub keep_launcher_open: Option<String>,
    /// The app: open the instance's Console when it starts.
    #[arg(long)]
    pub show_console: Option<bool>,
    /// Linux: run through Feral GameMode (gamemoderun), if installed.
    #[arg(long)]
    pub gamemode: Option<bool>,
    /// Linux: show MangoHud's overlay, if installed.
    #[arg(long)]
    pub mangohud: Option<bool>,
    /// Linux: render on the discrete GPU (PRIME offload variables).
    #[arg(long)]
    pub discrete_gpu: Option<bool>,
    /// Linux, 1.13+: load the system's GLFW instead of the game's.
    #[arg(long)]
    pub system_glfw: Option<bool>,
    /// Linux, 1.13+: load the system's OpenAL instead of the game's.
    #[arg(long)]
    pub system_openal: Option<bool>,
}

#[derive(Subcommand)]
pub enum JavaCmd {
    /// Swoop's Javas and the ones found on this computer.
    List,
    /// Download Swoop's Java for a major version.
    Install { major: u32 },
    /// Remove Swoop's Java for a major version.
    Remove { major: u32 },
    /// Run a java and say what it is.
    Check { path: PathBuf },
    /// Use this Java for a major version everywhere (--clear for Swoop's own).
    Default {
        major: u32,
        path: Option<PathBuf>,
        #[arg(long)]
        clear: bool,
    },
}

#[derive(Subcommand)]
pub enum PrefsCmd {
    /// Show launcher preferences.
    Show,
    /// show-advanced (true/false), parallel-downloads (1-128), proxy (URL or empty),
    /// default-memory (MB, or empty for none) and default-jvm-args (one string), the defaults
    /// instances use when set to (`swoop instance set --default-memory true`).
    Set {
        key: String,
        #[arg(allow_hyphen_values = true)]
        value: String,
    },
}

#[derive(Subcommand)]
pub enum AccountsCmd {
    /// Play as this saved Microsoft account, or offline:<name>, by default.
    Switch { account: String },
}

pub async fn instance(cmd: InstanceCmd, net: &Net, dirs: &Dirs, report: &Reporter) -> Result<()> {
    match cmd {
        InstanceCmd::List { json } => {
            let list = instance::list(dirs)?;
            if json {
                println!("{}", serde_json::to_string_pretty(&list)?);
                return Ok(());
            }
            let mut groups: std::collections::BTreeMap<String, Vec<&Instance>> = Default::default();
            for i in &list {
                groups
                    .entry(i.profile.group.clone().unwrap_or_default())
                    .or_default()
                    .push(i);
            }
            for (group, items) in groups {
                println!(
                    "{}",
                    if group.is_empty() {
                        "Ungrouped".into()
                    } else {
                        group
                    }
                );
                for i in items {
                    println!(
                        "  {:<28} {:<10} {:<14} played {}",
                        i.name,
                        i.game_version,
                        i.loader,
                        format_secs(i.profile.play_time_secs)
                    );
                }
            }
        }
        InstanceCmd::Create {
            name,
            version,
            loader,
            group,
        } => {
            let loader = match loader {
                Some(l) => Loader::parse(&l).context("unknown loader")?,
                None => Loader::for_game(net, &version)
                    .await
                    .unwrap_or(Loader::Vanilla),
            };
            let mut i = Instance::new(&name, &version, loader);
            i.profile.group = group.filter(|g| !g.trim().is_empty());
            instance::create(dirs, &i)?;
            println!("Made {name}");
        }
        InstanceCmd::Copy { from, to } => {
            profile::duplicate(dirs, &from, &to)?;
            println!("Copied {from} to {to}");
        }
        InstanceCmd::Rename { from, to } => {
            if swoop_core::lock::is_running(dirs, &from) {
                bail!("{from} is running; stop the game first");
            }
            profile::rename(dirs, &from, &to)?;
            println!("Renamed {from} to {to}");
        }
        InstanceCmd::Delete { name, yes } => {
            let inst = instance::get(dirs, &name)?;
            if swoop_core::lock::is_running(dirs, &name) {
                bail!("{name} is running; stop the game first");
            }
            if !yes && !confirm(&format!("Move {name} and all its worlds to the bin?"))? {
                return Ok(());
            }
            // To the Trash or Recycle Bin, as in the app, so a mistake can be put back.
            swoop_core::trash::trash(&inst.dir(dirs)).map_err(anyhow::Error::msg)?;
            profile::forget(dirs, &name)?;
            println!("Moved {name} to the bin");
        }
        InstanceCmd::ExportItems { name } => {
            let inst = instance::get(dirs, &name)?;
            for item in exchange::export_items(dirs, &inst) {
                println!("{} {}", if item.default { "[x]" } else { "[ ]" }, item.path);
            }
        }
        InstanceCmd::Export {
            name,
            format,
            out,
            include,
            version,
        } => {
            let inst = instance::get(dirs, &name)?;
            let include = if include.is_empty() {
                exchange::export_items(dirs, &inst)
                    .into_iter()
                    .filter(|i| i.default)
                    .map(|i| i.path)
                    .collect()
            } else {
                include
            };
            let ext = if format == "mrpack" { "mrpack" } else { "zip" };
            let out = out.unwrap_or_else(|| PathBuf::from(format!("{name}.{ext}")));
            match format.as_str() {
                "mrpack" => {
                    for note in
                        exchange::export_mrpack(net, dirs, &inst, &include, &version, &out).await?
                    {
                        println!("Note: {note}");
                    }
                }
                "curseforge" => {
                    for note in
                        exchange::export_curseforge(net, dirs, &inst, &include, &version, &out)
                            .await?
                    {
                        println!("Note: {note}");
                    }
                }
                "prism" => exchange::export_prism(dirs, &inst, &include, &out)?,
                _ => bail!("--format is mrpack, curseforge or prism"),
            }
            println!("Wrote {}", out.display());
        }
        InstanceCmd::Sources => {
            let found = exchange::detect();
            if found.is_empty() {
                println!("No other launchers found.");
            }
            for s in found {
                println!("{} ({})", s.label, s.root);
                for f in s.instances {
                    println!(
                        "  {:<28} {:<10} {:<14}{}{}",
                        f.name,
                        f.game_version,
                        f.loader,
                        f.group.map(|g| format!(" group {g}")).unwrap_or_default(),
                        f.pack.map(|p| format!(" pack {p}")).unwrap_or_default()
                    );
                }
            }
        }
        InstanceCmd::Import {
            path,
            from,
            pick,
            name,
        } => {
            let mut done = Vec::new();
            if let Some(source) = from {
                let source: Source =
                    serde_json::from_value(serde_json::Value::String(source.clone()))
                        .with_context(|| {
                            format!(
                                "{source}: use prism, multimc, curseforge, atlauncher or official"
                            )
                        })?;
                let all: Vec<_> = exchange::detect()
                    .into_iter()
                    .filter(|i| i.source == source)
                    .flat_map(|i| i.instances)
                    .filter(|f| {
                        pick.is_empty() || pick.iter().any(|p| p.eq_ignore_ascii_case(&f.name))
                    })
                    .collect();
                if all.is_empty() {
                    bail!("nothing to import from {}", source.label());
                }
                for f in &all {
                    let n = if all.len() == 1 {
                        name.as_deref()
                    } else {
                        None
                    };
                    done.push(exchange::import(net, dirs, f, n, report).await?);
                }
            } else if let Some(p) = path {
                done.push(if p.is_file() {
                    exchange::import_zip(net, dirs, &p, name.as_deref(), report).await?
                } else if p.join("instance.cfg").is_file() {
                    exchange::import_mmc(dirs, &p, name.as_deref(), report)?
                } else {
                    let source = if p.join("minecraftinstance.json").is_file() {
                        Source::Curseforge
                    } else if p.join("instance.json").is_file() {
                        Source::Atlauncher
                    } else {
                        bail!(
                            "{} isn't an instance folder or export Swoop knows",
                            p.display()
                        );
                    };
                    let f = exchange::Found {
                        source,
                        path: p.to_string_lossy().into_owned(),
                        name: String::new(),
                        game_version: String::new(),
                        loader: String::new(),
                        loader_version: None,
                        group: None,
                        pack: None,
                    };
                    exchange::import(net, dirs, &f, name.as_deref(), report).await?
                });
            } else {
                bail!("give an exported zip or instance folder, or --from <launcher>");
            }
            for imp in done {
                let n = exchange::identify_content(net, dirs, &imp.instance).await;
                println!(
                    "\nImported {} ({} {}){}",
                    imp.instance.name,
                    imp.instance.game_version,
                    imp.instance.loader,
                    if n > 0 {
                        format!(", recognised {n} files")
                    } else {
                        String::new()
                    }
                );
                for note in imp.notes {
                    println!("  {note}");
                }
            }
        }
        InstanceCmd::Show { name } => {
            println!(
                "{}",
                serde_json::to_string_pretty(&instance::get(dirs, &name)?)?
            );
        }
        InstanceCmd::Components { name, action } => crate::components::run(dirs, &name, action)?,
        InstanceCmd::Set(args) => {
            let SetArgs {
                name,
                loader,
                loader_version,
                group,
                notes,
                memory,
                memory_min,
                java,
                java_major,
                wrapper,
                pre_launch,
                post_exit,
                env,
                width,
                height,
                fullscreen,
                world,
                account,
                game_dir,
                jvm_args,
                clear_jvm_args,
                default_memory,
                default_jvm_args,
                icon,
                maximized,
                keep_launcher_open,
                show_console,
                gamemode,
                mangohud,
                discrete_gpu,
                system_glfw,
                system_openal,
            } = *args;
            if loader.is_some() || loader_version.is_some() {
                let current = instance::get(dirs, &name)?;
                let l = match &loader {
                    Some(l) => Loader::parse(l).context("unknown loader")?,
                    None => current.loader(),
                };
                // A new loader without a version gets its recommended build.
                let v = match (&loader_version, &loader) {
                    (Some(v), _) => Some(v.as_str()),
                    (None, Some(_)) => None,
                    (None, None) => current.loader_version.as_deref(),
                };
                let done = swoop_core::components::set_loader(net, dirs, &name, l, v).await?;
                println!(
                    "{name} uses {} {}",
                    swoop_core::components::loader_name(&done.loader),
                    done.loader_version
                        .as_deref()
                        .unwrap_or("(recommended build)")
                );
            }
            let mut i = instance::get(dirs, &name)?;
            let opt = |v: Option<String>| v.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
            if let Some(v) = group {
                i.profile.group = opt(Some(v));
            }
            if let Some(v) = notes {
                i.profile.notes = opt(Some(v));
            }
            if let Some(v) = memory {
                i.memory_mb = v;
            }
            if let Some(v) = memory_min {
                i.profile.launch.memory_min_mb = Some(v).filter(|m| *m > 0);
            }
            if let Some(v) = java {
                let v = opt(Some(v));
                if let Some(p) = &v {
                    let info = javas::inspect(std::path::Path::new(p)).await?;
                    println!("Java {} ({}, {})", info.version, info.vendor, info.arch);
                }
                i.profile.launch.java_path = v;
            }
            if let Some(v) = java_major {
                i.profile.launch.java_major = Some(v).filter(|m| *m > 0);
            }
            if let Some(v) = wrapper {
                if !v.trim().is_empty() {
                    hooks::split_args(&v)?;
                }
                i.profile.launch.wrapper = opt(Some(v));
            }
            if let Some(v) = pre_launch {
                i.profile.launch.pre_launch = opt(Some(v));
            }
            if let Some(v) = post_exit {
                i.profile.launch.post_exit = opt(Some(v));
            }
            for kv in env {
                let (k, v) = kv.split_once('=').context("--env takes KEY=VALUE")?;
                if v.is_empty() {
                    i.profile.launch.env.remove(k);
                } else {
                    i.profile.launch.env.insert(k.into(), v.into());
                }
            }
            if let Some(v) = width {
                i.profile.launch.window_width = Some(v).filter(|w| *w > 0);
            }
            if let Some(v) = height {
                i.profile.launch.window_height = Some(v).filter(|h| *h > 0);
            }
            if let Some(v) = fullscreen {
                i.profile.launch.fullscreen = v;
            }
            if let Some(v) = world {
                i.profile.launch.world = opt(Some(v));
            }
            if let Some(v) = account {
                i.profile.account = opt(Some(v));
            }
            if let Some(v) = game_dir {
                i.profile.launch.game_dir = opt(Some(v));
            }
            if clear_jvm_args {
                i.jvm_args.clear();
            }
            if !jvm_args.is_empty() {
                i.jvm_args = jvm_args
                    .into_iter()
                    .filter(|a| !a.trim().is_empty())
                    .collect();
            }
            if let Some(v) = icon {
                i.icon = Some(icon_value(&v)?);
            }
            let o = &mut i.profile.launch;
            if let Some(v) = keep_launcher_open {
                o.keep_launcher_open = match v.as_str() {
                    "true" => Some(true),
                    "false" => Some(false),
                    _ => None,
                };
            }
            for (value, field) in [
                (default_memory, &mut o.default_memory),
                (default_jvm_args, &mut o.default_jvm_args),
                (maximized, &mut o.maximized),
                (show_console, &mut o.show_console),
                (gamemode, &mut o.gamemode),
                (mangohud, &mut o.mangohud),
                (discrete_gpu, &mut o.discrete_gpu),
                (system_glfw, &mut o.system_glfw),
                (system_openal, &mut o.system_openal),
            ] {
                if let Some(v) = value {
                    *field = v;
                }
            }
            instance::save(dirs, &i)?;
            println!("Saved {name}");
        }
        InstanceCmd::Play {
            name,
            server,
            world,
            account,
            wrapper,
            java,
            width,
            height,
            yes,
            dry_run,
        } => {
            let mut inst = instance::get(dirs, &name)?;
            let o = &mut inst.profile.launch;
            if world.is_some() {
                o.world = world;
            }
            if wrapper.is_some() {
                o.wrapper = wrapper;
            }
            if java.is_some() {
                o.java_path = java;
            }
            if width.is_some() {
                o.window_width = width;
            }
            if height.is_some() {
                o.window_height = height;
            }
            if account.is_some() {
                inst.profile.account = account;
            }
            play(net, dirs, &inst, server, yes, dry_run, report).await?;
        }
    }
    Ok(())
}

/// `--icon`: an icon id as it is, or a PNG file as the data URL the app stores.
fn icon_value(v: &str) -> Result<String> {
    use base64::Engine;
    let v = v.trim();
    if v.to_ascii_lowercase().ends_with(".png") {
        let bytes = std::fs::read(v).with_context(|| format!("reading {v}"))?;
        if !bytes.starts_with(b"\x89PNG") {
            bail!("{v} isn't a PNG");
        }
        if bytes.len() > 256 * 1024 {
            bail!("icons are shown small; pick a PNG under 256 KB");
        }
        return Ok(format!(
            "data:image/png;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(bytes)
        ));
    }
    if v.is_empty() || !v.chars().all(|c| c.is_ascii_lowercase() || c == '-') {
        bail!("an icon is one of the app's (like \"grass\") or a .png file");
    }
    Ok(v.to_string())
}

async fn play(
    net: &Net,
    dirs: &Dirs,
    inst: &Instance,
    server: Option<String>,
    yes: bool,
    dry_run: bool,
    report: &Reporter,
) -> Result<()> {
    let o = &inst.profile.launch;
    // Allowed once, in the app or here; asked again when the commands change.
    if !yes && !dry_run && !settings::commands_approved(dirs, inst) {
        println!("{} runs its own commands:", inst.name);
        for (what, c) in settings::commands(inst) {
            println!("  {what}: {c}");
        }
        if !confirm("Run them?")? {
            return Ok(());
        }
        // A --wrapper given for this run only isn't remembered.
        if instance::get(dirs, &inst.name)?.profile.launch.wrapper == o.wrapper {
            settings::approve_commands(dirs, inst)?;
        }
    }
    let offline = |name: &str| {
        if dry_run {
            Ok(Account::offline(name))
        } else {
            Account::offline_to_play(dirs, name)
        }
    };
    // Ready to play, or (`Err`) a saved account that still has to sign in.
    let account = match inst.profile.account.as_deref() {
        Some(a) if a.starts_with("offline:") => Ok(offline(&a["offline:".len()..])?),
        // A dry run shows the command without signing in.
        Some(a) if dry_run => Ok(msa::saved_for_preview(dirs, a)?),
        Some(a) => Err(a),
        None => Ok(offline(&hooks::offline_name(inst, "Player"))?),
    };
    // Seen by the app too, so it won't delete or rename the instance under the game.
    let _running = if dry_run {
        None
    } else {
        Some(swoop_core::lock::running(dirs, &inst.name)?)
    };
    // Signing in and installing don't need each other.
    let sign_in = async {
        match account {
            Ok(account) => Ok(account),
            Err(saved) => crate::sign_in(net, dirs, saved).await,
        }
    };
    let install = swoop_core::install_instance(net, dirs, inst, report);
    let (account, installed) = tokio::try_join!(sign_in, install)?;
    let prefs = Prefs::load(dirs);
    let opts = LaunchOptions {
        game_dir: hooks::game_dir(inst, dirs),
        account,
        memory_mb: profile::memory_mb(inst, &prefs),
        server: server.or(inst.server.clone()),
        extra_jvm_args: profile::jvm_args(inst, &prefs),
        swoop: inst.swoop_layer(),
    };
    // A dry run writes nothing: no natives, mods or options.
    let cmd = if dry_run {
        swoop_core::launch::dry_run(dirs, &installed, &opts)?
    } else {
        swoop_core::prepare(dirs, &installed, &opts)?
    };
    let natives = cmd.natives.clone();
    let major = installed
        .version
        .java_version
        .as_ref()
        .map_or(8, |j| j.major_version);
    let default = Prefs::load(dirs)
        .java_for(major)
        .unwrap_or_else(|| cmd.java.clone());
    let java = hooks::resolve_java(net, dirs, o, &default, report).await?;
    let game_args = installed
        .version
        .arguments
        .as_ref()
        .map(|a| a.game.as_slice())
        .unwrap_or(&[]);
    let quick = swoop_core::version::has_feature(game_args, "is_quick_play_singleplayer");
    let prep = if dry_run {
        hooks::apply_preview(cmd, inst, dirs, &java, quick)?
    } else {
        hooks::apply(cmd, inst, dirs, &java, quick)?
    };
    for note in &prep.notes {
        println!("Note: {note}");
    }
    if dry_run {
        // For people to read and paste into bug reports: the token never shows.
        let token = &opts.account.access_token;
        println!(
            "\n{} {}",
            crate::shell_quote(&prep.program.to_string_lossy()),
            swoop_core::launch::redact(&prep.args, token)
                .iter()
                .map(|a| crate::shell_quote(a))
                .collect::<Vec<_>>()
                .join(" ")
        );
        for (k, v) in &prep.env {
            let v = swoop_core::launch::redact(std::slice::from_ref(v), token).remove(0);
            println!("  {k}={v}");
        }
        return Ok(());
    }
    if let Some(pre) = &prep.pre_launch {
        println!("Running before launch: {pre}");
        let (code, out) = run_own(pre, &prep).await?;
        print!("{out}");
        if code != 0 {
            bail!("the pre-launch command failed (exit code {code})");
        }
    }
    println!("\nLaunching {} as {}", inst.name, opts.account.name);
    let watch = swoop_core::safety::watch(&opts.game_dir);
    let started = profile::now_secs();
    let mut command = tokio::process::Command::new(&prep.program);
    command
        .args(&prep.args)
        .envs(prep.env.iter().map(|(k, v)| (k, v)))
        .current_dir(&prep.cwd)
        .stdin(std::process::Stdio::null());
    let (mut child, tree) = Tree::spawn(&mut command)
        .with_context(|| format!("starting {}", prep.program.display()))?;
    let limits = Prefs::load(dirs).startup_limits();
    let waited = swoop_core::startup::wait(&mut child, &tree, &opts.game_dir, limits).await;
    swoop_core::launch::finished(&natives);
    let (code, hung) = waited?;
    let after = profile::record_session(dirs, &inst.name, started, profile::now_secs())?;
    println!(
        "Played {} (total {})",
        format_secs(profile::now_secs().saturating_sub(started)),
        format_secs(after.profile.play_time_secs)
    );
    if let Some(post) = &prep.post_exit {
        println!("Running after exit: {post}");
        let (_, out) = run_own(post, &prep).await?;
        print!("{out}");
    }
    let crash = match &hung {
        Some(why) => Some(watch.startup_failure(why, code)),
        None => watch.finish(code, false)?,
    };
    if let Some(crash) = crash {
        eprintln!("\nThe game crashed: {}", crash.summary);
    }
    std::process::exit(if hung.is_some() { 1 } else { code.unwrap_or(1) });
}

/// One of the instance's own commands. Ctrl-C stops it, with everything it started.
async fn run_own(command: &str, prep: &hooks::Prepared) -> Result<(i32, String)> {
    tokio::select! {
        done = hooks::run_command(command, &prep.env, &prep.cwd) => done,
        stopped = swoop_core::process::interrupted() => {
            stopped?;
            bail!("stopped")
        }
    }
}

pub async fn java(cmd: JavaCmd, net: &Net, dirs: &Dirs, report: &Reporter) -> Result<()> {
    match cmd {
        JavaCmd::List => {
            let prefs = Prefs::load(dirs);
            println!("Swoop's Javas");
            for j in javas::managed(dirs).await {
                println!(
                    "  Java {:<3} {:<14} {:<8} {}",
                    j.major, j.version, j.arch, j.path
                );
            }
            println!("On this computer");
            for j in javas::detect().await {
                println!(
                    "  Java {:<3} {:<14} {:<8} {} ({})",
                    j.major, j.version, j.arch, j.path, j.vendor
                );
            }
            if !prefs.java_defaults.is_empty() {
                println!("Defaults");
                for (m, p) in prefs.java_defaults {
                    println!("  Java {m}: {p}");
                }
            }
        }
        JavaCmd::Install { major } => {
            let p = swoop_core::java::ensure(net, dirs, major, report).await?;
            println!("\nJava {major}: {}", p.display());
        }
        JavaCmd::Remove { major } => {
            javas::remove_managed(dirs, major)?;
            println!("Removed Java {major}");
        }
        JavaCmd::Check { path } => {
            let j = javas::inspect(&path).await?;
            println!(
                "Java {} ({}), {} by {}",
                j.major, j.version, j.arch, j.vendor
            );
        }
        JavaCmd::Default { major, path, clear } => {
            let path = if clear {
                None
            } else {
                let path = path.context("give a path, or --clear")?;
                let j = javas::inspect(&path).await?;
                if j.major != major {
                    bail!("that's Java {}, not Java {major}", j.major);
                }
                Some(path.to_string_lossy().into_owned())
            };
            Prefs::update(dirs, |p| {
                match path {
                    Some(path) => p.java_defaults.insert(major.to_string(), path),
                    None => p.java_defaults.remove(&major.to_string()),
                };
                Ok(())
            })?;
            println!("Saved");
        }
    }
    Ok(())
}

pub fn prefs(cmd: PrefsCmd, dirs: &Dirs) -> Result<()> {
    match cmd {
        PrefsCmd::Show => println!("{}", serde_json::to_string_pretty(&Prefs::load(dirs))?),
        PrefsCmd::Set { key, value } => {
            Prefs::update(dirs, |p| {
                match key.as_str() {
                    "show-advanced" => p.show_advanced = value.parse().context("true or false")?,
                    "parallel-downloads" => {
                        p.parallel_downloads =
                            Some(value.parse().context("a number")?).filter(|n| *n > 0)
                    }
                    "proxy" => p.proxy = Some(value).filter(|v| !v.trim().is_empty()),
                    "default-memory" => {
                        p.default_memory_mb = if value.trim().is_empty() {
                            None
                        } else {
                            let mb: u32 = value.trim().parse().context("memory in MB")?;
                            if !(512..=65536).contains(&mb) {
                                bail!("memory is 512 to 65536 MB");
                            }
                            Some(mb)
                        }
                    }
                    "default-jvm-args" => p.default_jvm_args = hooks::split_args(&value)?,
                    _ => bail!(
                        "keys: show-advanced, parallel-downloads, proxy, default-memory, default-jvm-args"
                    ),
                }
                Ok(())
            })?;
            println!("Saved");
        }
    }
    Ok(())
}

/// The app's default player (settings.json `active_account` / `offline_name`).
pub fn switch_account(dirs: &Dirs, account: &str) -> Result<()> {
    if let Some(name) = account.strip_prefix("offline:") {
        let name = name.trim();
        if name.is_empty()
            || name.len() > 16
            || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        {
            bail!("offline names are 1 to 16 letters, numbers or underscores");
        }
        settings::update(dirs, |s| {
            s.offline_name = name.into();
            s.active_account = None;
        })?;
    } else {
        let store = swoop_core::AccountStore::load(dirs)?;
        let a = store
            .find(account)
            .with_context(|| format!("no saved account {account} (see `swoop accounts`)"))?;
        settings::update(dirs, |s| s.active_account = Some(a.name.clone()))?;
    }
    println!("Playing as {account} by default");
    Ok(())
}

pub fn confirm(q: &str) -> Result<bool> {
    use std::io::Write;
    print!("{q} [y/N] ");
    std::io::stdout().flush()?;
    let mut s = String::new();
    std::io::stdin().read_line(&mut s)?;
    Ok(matches!(s.trim(), "y" | "Y" | "yes"))
}

fn format_secs(s: u64) -> String {
    match s {
        0..60 => format!("{s}s"),
        60..3600 => format!("{}m", s / 60),
        _ => format!("{}h {}m", s / 3600, (s % 3600) / 60),
    }
}
