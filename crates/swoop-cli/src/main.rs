//! `swoop`: a small CLI over swoop-core, for testing the launcher without a UI.

mod carry;
mod components;
mod files;
mod modpack;
mod mods;
mod pack;
mod power;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
use std::io::Write;
use std::sync::Arc;
use swoop_core::{Account, AccountStore, Dirs, Event, LaunchOptions, Loader, Net, Reporter, msa};

#[derive(Parser)]
#[command(name = "swoop", version, about = "Swoop Client launcher")]
struct Cli {
    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Subcommand)]
enum Cmd {
    /// List the mod loaders and their versions for a Minecraft version.
    Loaders {
        /// Minecraft version, e.g. 1.20.1.
        version: String,
        /// Only this loader, with every build.
        #[arg(long)]
        loader: Option<String>,
    },
    /// Sign in with a Microsoft account and save it.
    Login,
    /// List saved Microsoft accounts (`swoop accounts switch <name|offline:Name>` to change
    /// the default).
    Accounts {
        #[command(subcommand)]
        action: Option<power::AccountsCmd>,
    },
    /// Manage instances: list, create, copy, rename, delete, export, import, set, play.
    #[command(subcommand)]
    Instance(power::InstanceCmd),
    /// Swoop's Javas and the ones on this computer.
    #[command(subcommand)]
    Java(power::JavaCmd),
    /// Launcher preferences (downloads, proxy).
    #[command(subcommand)]
    Prefs(power::PrefsCmd),
    /// An instance's worlds: list, rename, import, export, backup.
    #[command(subcommand)]
    Worlds(files::WorldsCmd),
    /// An instance's multiplayer server list: list, add, remove, rename, edit, move.
    #[command(subcommand)]
    Servers(files::ServersCmd),
    /// Forget a saved Microsoft account.
    Logout {
        /// Account name or UUID.
        account: String,
    },
    /// Download everything needed for a version.
    Install(Target),
    /// Install (if needed) and launch.
    Launch {
        #[command(flatten)]
        target: Target,
        /// Offline username.
        #[arg(long, default_value = "Player", conflicts_with = "account")]
        name: String,
        /// Saved Microsoft account to play as (see `swoop accounts`).
        #[arg(long)]
        account: Option<String>,
        /// Instance folder name (worlds, mods and settings live here).
        #[arg(long)]
        instance: Option<String>,
        /// Join this server on startup, e.g. play.example.net:25565.
        #[arg(long)]
        server: Option<String>,
        /// Max memory in MB. Defaults to Swoop's advice for this version and computer.
        #[arg(long)]
        memory: Option<u32>,
        /// Extra JVM argument (repeatable), e.g. --jvm-arg=-XX:+UseZGC. Choosing a GC turns
        /// Swoop's GC tuning off.
        #[arg(long = "jvm-arg", allow_hyphen_values = true)]
        jvm_args: Vec<String>,
        /// Offline skin, shown on your own player by the Swoop mod (others see the default):
        /// a Wardrobe skin's ID, a .png (saved to the Wardrobe), or "none". Defaults to the
        /// skin chosen with "Wear offline" in the app's Wardrobe.
        #[arg(long, value_name = "ID|PNG|none", conflicts_with = "account")]
        skin: Option<String>,
        /// With --skin <PNG>: slim (3 px) arms. Without it the model is guessed from the image.
        #[arg(long, requires = "skin")]
        slim: bool,
        /// Print the Java command instead of running it.
        #[arg(long)]
        dry_run: bool,
        /// Like --dry-run, but one line per item (java, then each argument), for scripts:
        /// arguments can contain spaces.
        #[arg(long)]
        print_args: bool,
    },
    /// Show a server's status, including what Swoop needs to join it.
    Ping {
        /// Server address, e.g. play.example.net or localhost:25577.
        address: String,
    },
    /// Set up whatever a server needs (version, loader, server pack) and join it.
    Join {
        /// Server address, e.g. play.example.net or localhost:25577.
        address: String,
        /// Offline username.
        #[arg(long, default_value = "Player", conflicts_with = "account")]
        name: String,
        /// Saved Microsoft account to play as (see `swoop accounts`).
        #[arg(long)]
        account: Option<String>,
        /// Install the server's pack without asking.
        #[arg(long, short)]
        yes: bool,
    },
    /// Make an instance (for `swoop mods` and the app).
    New {
        name: String,
        /// Minecraft version, e.g. 26.4.
        version: String,
        /// fabric, legacy-fabric, quilt, forge, neoforge, ornithe, babric, liteloader or vanilla.
        /// Defaults to the right Fabric for the version.
        #[arg(long)]
        loader: Option<String>,
    },
    /// Make an instance from a Modrinth modpack (.mrpack file or a cdn.modrinth.com URL),
    /// with the loader and version the pack asks for.
    Import {
        /// Path to a .mrpack, or its https://cdn.modrinth.com/ URL.
        pack: String,
        /// Instance name (defaults to the pack's name).
        #[arg(long)]
        name: Option<String>,
        /// Install without asking (packs contain code).
        #[arg(long, short)]
        yes: bool,
    },
    /// Mods, resource packs and shader packs from Modrinth.
    #[command(subcommand)]
    Mods(mods::ModsCmd),
    /// Modpacks from Modrinth, CurseForge, FTB, ATLauncher and Technic: search, install,
    /// update.
    #[command(subcommand)]
    Modpack(modpack::ModpackCmd),
    /// Copy an instance's setup (mods, settings, packs) to another Minecraft version.
    Carry(carry::CarryArgs),
    /// Show or update Swoop Essentials (performance mods) for an instance.
    Essentials(carry::EssentialsArgs),
    /// Keep two instances' key bindings and settings in sync (or --off).
    Link(carry::LinkArgs),
    /// The Swoop modpack: plan, install, status, update, or build the standalone pack.
    #[command(subcommand)]
    Pack(pack::PackCmd),
    /// Turn Swoop Core on or off for an instance (not a Swoop instance).
    Core(pack::CoreArgs),
    /// Swoop's mod and modpack as downloads for other launchers: which jars and packs exist
    /// for each version and loader, under their release names.
    Downloads(pack::DownloadsArgs),
}

#[derive(clap::Args)]
struct Target {
    /// Minecraft version, e.g. 1.8.9.
    version: String,
    /// fabric, legacy-fabric, quilt, forge, neoforge, ornithe, babric, liteloader or vanilla.
    /// Defaults to the right Fabric for the version.
    #[arg(long)]
    loader: Option<String>,
    /// The loader's version (see `swoop loaders <version>`). Defaults to the
    /// recommended build.
    #[arg(long)]
    loader_version: Option<String>,
}

/// Windows gives the main thread a 1 MB stack, too little for an install in a debug build, so
/// everything runs on a thread with the 8 MB macOS and Linux give theirs.
fn main() -> Result<()> {
    let run = std::thread::Builder::new()
        .stack_size(8 * 1024 * 1024)
        .spawn(|| {
            tokio::runtime::Builder::new_multi_thread()
                .enable_all()
                .build()?
                .block_on(run())
        })?;
    run.join()
        .unwrap_or_else(|panic| std::panic::resume_unwind(panic))
}

async fn run() -> Result<()> {
    let cli = Cli::parse();
    // Reads only what's built in: no data folder, no network.
    if let Cmd::Downloads(a) = &cli.cmd {
        return pack::downloads(a);
    }
    let dirs = Dirs::from_env()?;
    let net = Net::with_prefs(&swoop_core::prefs::Prefs::load(&dirs))?;
    let report = reporter();

    match cli.cmd {
        Cmd::Login => {
            let code = msa::start_device_code(&net).await?;
            println!(
                "Open {} and enter the code {}\nWaiting for you to sign in...",
                code.verification_uri, code.user_code
            );
            let login = msa::finish_device_code(&net, &code).await?;
            msa::save_login(&dirs, &login)?;
            println!("Logged in as {}", login.account.name);
        }
        Cmd::Accounts {
            action: Some(power::AccountsCmd::Switch { account }),
        } => power::switch_account(&dirs, &account)?,
        Cmd::Accounts { action: None } => {
            let store = AccountStore::load(&dirs)?;
            if store.accounts.is_empty() {
                println!("No saved accounts. Run `swoop login`.");
            }
            for a in &store.accounts {
                println!("{}  {}", a.name, a.uuid);
            }
        }
        Cmd::Logout { account } => {
            if !AccountStore::update(&dirs, |store| store.remove(&account))? {
                anyhow::bail!("no saved account named {account}");
            }
            println!("Removed {account}");
        }
        Cmd::Loaders { version, loader } => {
            let loaders = match &loader {
                Some(l) => vec![Loader::parse(l).context(LOADER_HELP)?],
                None => swoop_core::loader::available(&net, &version).await?,
            };
            for l in loaders {
                let builds = swoop_core::loader::builds(&net, l, &version).await?;
                let shown = if loader.is_some() { builds.len() } else { 5 };
                let list: Vec<String> = builds
                    .iter()
                    .take(shown)
                    .map(|b| {
                        let mut tag = String::new();
                        if b.recommended {
                            tag.push_str(" (recommended)");
                        } else if !b.stable {
                            tag.push_str(" (beta)");
                        }
                        format!("{}{tag}", b.label)
                    })
                    .collect();
                let more = builds.len().saturating_sub(shown);
                let more = if more > 0 {
                    format!(", +{more} more")
                } else {
                    String::new()
                };
                println!("{:<14} {}{more}", l.slug(), list.join(", "));
            }
        }
        Cmd::Install(target) => {
            let loader = pick_loader(&net, &target).await?;
            swoop_core::install_version(
                &net,
                &dirs,
                &target.version,
                loader,
                target.loader_version.as_deref(),
                &report,
            )
            .await?;
            println!("\nInstalled {} ({loader:?})", target.version);
        }
        Cmd::Launch {
            target,
            name,
            account,
            instance,
            server,
            memory,
            mut jvm_args,
            skin,
            slim,
            dry_run,
            print_args,
        } => {
            let account = match &account {
                // A dry run shows the command without signing in.
                Some(a) if dry_run => msa::saved_for_preview(&dirs, a)?,
                Some(a) => sign_in(&net, &dirs, a).await?,
                None => {
                    // Offline: the Wardrobe's skin, as the app does (see start_game).
                    jvm_args.extend(offline_skin_args(&dirs, skin.as_deref(), slim)?);
                    if dry_run {
                        Account::offline(&name)
                    } else {
                        Account::offline_to_play(&dirs, &name)?
                    }
                }
            };
            let loader = pick_loader(&net, &target).await?;
            // --print-args: stdout is the command alone, so install progress goes to stderr.
            let report = if print_args {
                reporter_to(Out::Stderr)
            } else {
                report
            };
            let inst = swoop_core::install_version(
                &net,
                &dirs,
                &target.version,
                loader,
                target.loader_version.as_deref(),
                &report,
            )
            .await?;
            let opts = LaunchOptions {
                game_dir: dirs.instance(instance.as_deref().unwrap_or(&target.version)),
                account,
                memory_mb: memory.unwrap_or_else(|| {
                    let workload = swoop_core::jvm::Workload::for_game(&target.version, None);
                    swoop_core::jvm::advise(swoop_core::jvm::system_memory_mb(), workload)
                        .recommended
                }),
                server,
                extra_jvm_args: jvm_args,
                swoop: swoop_core::instance::get(
                    &dirs,
                    instance.as_deref().unwrap_or(&target.version),
                )
                .map(|i| i.swoop_layer())
                .unwrap_or_default(),
            };
            if dry_run {
                // Nothing is written: no natives, mods or options.
                let cmd = swoop_core::launch::dry_run(&dirs, &inst, &opts)?;
                let java = shell_quote(&cmd.java.to_string_lossy());
                // Printed for people to read and paste into bug reports: hide the token
                // (--print-args, for scripts, keeps it).
                let args: Vec<String> =
                    swoop_core::launch::redact(&cmd.args, &opts.account.access_token)
                        .iter()
                        .map(|a| shell_quote(a))
                        .collect();
                println!("\n{java} {}", args.join(" "));
                return Ok(());
            }
            if print_args {
                let cmd = swoop_core::prepare(&dirs, &inst, &opts)?;
                println!("{}", cmd.java.display());
                for arg in &cmd.args {
                    println!("{arg}");
                }
                return Ok(());
            }
            println!(
                "\nLaunching {} ({loader:?}) as {}",
                target.version, opts.account.name
            );
            // The app sees the instance as running, and won't delete or rename it meanwhile.
            let _running = match instance.as_deref() {
                Some(name) => Some(swoop_core::lock::running(&dirs, name)?),
                None => None,
            };
            let watch = swoop_core::safety::watch(&opts.game_dir);
            let mut run = swoop_core::launch(&dirs, &inst, &opts)?;
            let limits = swoop_core::prefs::Prefs::load(&dirs).startup_limits();
            let waited =
                swoop_core::startup::wait(&mut run.child, &run.tree, &opts.game_dir, limits).await;
            swoop_core::launch::finished(&run.cmd.natives);
            let (code, hung) = waited?;
            if let Some(name) = instance.as_deref() {
                let _ = swoop_core::carryover::propagate(&dirs, name);
            }
            let crash = match &hung {
                Some(why) => Some(watch.startup_failure(why, code)),
                None => watch.finish(code, false)?,
            };
            if let Some(crash) = crash {
                eprintln!("\nThe game crashed: {}", crash.summary);
                for m in &crash.disabled {
                    eprintln!(
                        "  Swoop turned off {m} because of it (turn it back on in Swoop settings)."
                    );
                }
                if crash.disabled.is_empty() && !crash.suspects.is_empty() {
                    eprintln!("  Possibly involved: {}", crash.suspects.join(", "));
                }
                if let Some(r) = &crash.report {
                    eprintln!("  Report: {}", r.display());
                }
            }
            std::process::exit(if hung.is_some() { 1 } else { code.unwrap_or(1) });
        }
        Cmd::Ping { address } => {
            let s = swoop_core::ping::ping(&address).await?;
            println!("{}:{}  ({} ms)", s.host, s.port, s.latency_ms);
            println!("  version   {} (protocol {})", s.version_name, s.protocol);
            println!("  players   {}/{}", s.players_online, s.players_max);
            println!("  motd      {}", s.motd);
            println!(
                "  client    {}",
                s.game_version().as_deref().unwrap_or("unknown")
            );
            match &s.swoop {
                Some(a) => {
                    println!("  swoop     v{}", a.v);
                    if let Some(g) = &a.game {
                        println!("    game    {g}");
                    }
                    if let Some(l) = &a.loader {
                        println!("    loader  {l}");
                    }
                    if let Some(p) = &a.pack {
                        println!("    pack    {} (sha1 {})", p.url, p.sha1);
                    }
                }
                None => println!("  swoop     (no beacon)"),
            }
        }
        Cmd::Join {
            address,
            name,
            account,
            yes,
        } => {
            let account = match &account {
                Some(a) => msa::login_saved(&net, &dirs, a).await?,
                None => Account::offline_to_play(&dirs, &name)?,
            };
            println!("Checking {address}...");
            let plan = swoop_core::join::plan(&net, &dirs, &address).await?;
            println!(
                "{} runs {} -> Minecraft {} ({:?}), instance \"{}\"",
                address, plan.status.version_name, plan.game, plan.loader, plan.instance
            );
            if let Some(pack) = &plan.pack {
                let dir = dirs.instance(&plan.instance);
                if !swoop_core::mrpack::is_installed(pack, &dir) {
                    println!(
                        "\nThis server wants to install its pack \"{}\" {}:",
                        pack.name, pack.version_id
                    );
                    for f in &pack.files {
                        println!("  {}  ({})", f.path, f.url);
                    }
                    println!("Packs can contain mods, which run code on your computer.");
                    if !yes && !confirm("Install it?")? {
                        anyhow::bail!("cancelled");
                    }
                }
            }
            let _running = swoop_core::lock::running(&dirs, &plan.instance)?;
            let mut run = swoop_core::join::join(&net, &dirs, &plan, account, &report).await?;
            println!(
                "\nLaunching and joining {}:{}",
                plan.status.host, plan.status.port
            );
            let status = run.tree.wait(&mut run.child).await;
            swoop_core::launch::finished(&run.cmd.natives);
            let status = status?;
            std::process::exit(status.code().unwrap_or(1));
        }
        Cmd::New {
            name,
            version,
            loader,
        } => {
            mods::new_instance(&net, &dirs, &name, &version, loader.as_deref()).await?;
        }
        Cmd::Import { pack, name, yes } => {
            let bytes = if pack.starts_with("https://") {
                anyhow::ensure!(
                    pack.starts_with("https://cdn.modrinth.com/"),
                    "modpacks download from Modrinth's CDN only"
                );
                net.bytes(&pack).await?
            } else {
                std::fs::read(&pack).with_context(|| format!("reading {pack}"))?
            };
            let pack = swoop_core::mrpack::read(bytes)?;
            let game = pack
                .game
                .clone()
                .context("the pack doesn't say its Minecraft version")?;
            let (loader, loader_version) = pack
                .loader
                .clone()
                .map_or((Loader::Vanilla, None), |(l, v)| (l, Some(v)));
            println!(
                "{} {}: Minecraft {game}, {} {}, {} files",
                pack.name,
                pack.version_id,
                loader.slug(),
                loader_version.as_deref().unwrap_or(""),
                pack.files.len()
            );
            if !yes && !confirm("Packs contain code. Install it?")? {
                return Ok(());
            }
            let name = name.unwrap_or_else(|| pack.name.clone());
            swoop_core::instance::validate_name(&name)?;
            let mut inst = swoop_core::instance::Instance::new(&name, &game, loader);
            inst.loader_version = loader_version.clone();
            inst.pack = Some(format!("{} {}", pack.name, pack.version_id));
            swoop_core::instance::create(&dirs, &inst)?;
            swoop_core::install_version(
                &net,
                &dirs,
                &game,
                loader,
                loader_version.as_deref(),
                &report,
            )
            .await?;
            swoop_core::mrpack::install(&net, &pack, &inst.dir(&dirs), &report).await?;
            println!(
                "\nImported {name}. Launch it with: swoop launch {game} --instance '{name}' --loader {}{}",
                loader.slug(),
                loader_version
                    .map(|v| format!(" --loader-version {v}"))
                    .unwrap_or_default()
            );
        }
        Cmd::Mods(cmd) => mods::run(&net, &dirs, &report, cmd).await?,
        Cmd::Modpack(cmd) => modpack::run(&net, &dirs, &report, cmd).await?,
        Cmd::Instance(cmd) => power::instance(cmd, &net, &dirs, &report).await?,
        Cmd::Java(cmd) => power::java(cmd, &net, &dirs, &report).await?,
        Cmd::Prefs(cmd) => power::prefs(cmd, &dirs)?,
        Cmd::Worlds(cmd) => files::worlds(cmd, &dirs)?,
        Cmd::Servers(cmd) => files::servers(cmd, &dirs)?,
        Cmd::Carry(a) => carry::carry(&net, &dirs, &report, a).await?,
        Cmd::Essentials(a) => carry::essentials(&net, &dirs, &report, a).await?,
        Cmd::Link(a) => carry::link(&dirs, a)?,
        Cmd::Pack(cmd) => pack::run(&net, &dirs, &report, cmd).await?,
        Cmd::Core(a) => pack::core(&dirs, a)?,
        Cmd::Downloads(_) => unreachable!("handled above"),
    }
    Ok(())
}

/// `launch --skin`: JVM arguments for the offline skin (see swoop_core::skins).
fn offline_skin_args(dirs: &Dirs, skin: Option<&str>, slim: bool) -> Result<Vec<String>> {
    use swoop_core::skins::{self, Variant};
    let Some(skin) = skin else {
        return Ok(skins::offline_jvm_args(dirs));
    };
    if skin == "none" {
        return Ok(Vec::new());
    }
    let path = std::path::Path::new(skin);
    if path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("png"))
    {
        let png = std::fs::read(path).with_context(|| format!("couldn't read {skin}"))?;
        let variant = if slim || skins::looks_slim(&skins::normalize(&png)?) {
            Variant::Slim
        } else {
            Variant::Classic
        };
        let name = path.file_stem().and_then(|s| s.to_str()).unwrap_or("Skin");
        let entry = skins::find_or_add(dirs, &png, name, variant)?;
        return skins::offline_jvm_args_for(dirs, &entry.id);
    }
    if slim {
        anyhow::bail!("--slim goes with a .png (a Wardrobe skin already has its model)");
    }
    skins::offline_jvm_args_for(dirs, skin)
}

fn confirm(question: &str) -> Result<bool> {
    print!("{question} [y/N] ");
    std::io::stdout().flush()?;
    let mut line = String::new();
    std::io::stdin().read_line(&mut line)?;
    Ok(matches!(line.trim(), "y" | "Y" | "yes"))
}

const LOADER_HELP: &str = "loader must be fabric, legacy-fabric, quilt, forge, neoforge, ornithe, babric, liteloader or vanilla";

/// A saved account to start the game with; says so when it's offline.
async fn sign_in(net: &Net, dirs: &Dirs, name: &str) -> Result<Account> {
    let account = msa::account_to_play(net, dirs, name).await?;
    if !account.is_online() {
        eprintln!("No internet connection: playing offline, so online servers won't work.");
    }
    Ok(account)
}

async fn pick_loader(net: &Net, target: &Target) -> Result<Loader> {
    match &target.loader {
        Some(s) => Loader::parse(s).context(LOADER_HELP),
        None => Loader::for_game(net, &target.version).await,
    }
}

fn reporter() -> Reporter {
    reporter_to(Out::Stdout)
}

#[derive(Clone, Copy)]
enum Out {
    Stdout,
    Stderr,
}

/// Install stages and the file count, redrawn in place.
fn reporter_to(out: Out) -> Reporter {
    Arc::new(move |event| {
        let text = match event {
            Event::Stage(s) => format!("\n» {s}\n"),
            Event::Progress { done, total } => format!("\r  {done}/{total} files"),
        };
        let _ = match out {
            Out::Stdout => {
                let mut o = std::io::stdout().lock();
                o.write_all(text.as_bytes()).and_then(|()| o.flush())
            }
            Out::Stderr => {
                let mut o = std::io::stderr().lock();
                o.write_all(text.as_bytes()).and_then(|()| o.flush())
            }
        };
    })
}

/// Quote an argument for a POSIX shell, so `--dry-run` output can be pasted and run.
pub(crate) fn shell_quote(arg: &str) -> String {
    let safe = !arg.is_empty()
        && arg
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "-_./:=+,@%".contains(c));
    if safe {
        arg.to_string()
    } else {
        format!("'{}'", arg.replace('\'', "'\\''"))
    }
}

#[cfg(test)]
mod tests {
    use super::shell_quote;

    #[test]
    fn quotes_only_when_needed() {
        assert_eq!(shell_quote("-Xmx2048M"), "-Xmx2048M");
        assert_eq!(
            shell_quote("-Xdock:name=PvP 1.8.9"),
            "'-Xdock:name=PvP 1.8.9'"
        );
        assert_eq!(shell_quote("it's"), "'it'\\''s'");
        assert_eq!(shell_quote(""), "''");
        assert_eq!(shell_quote("{}"), "'{}'");
    }
}
