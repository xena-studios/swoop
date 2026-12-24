//! Join by address: ping the server, work out the version, loader and pack it
//! wants, set up a per-server instance, and launch straight into it.

use crate::instance::{self, Instance};
use crate::mrpack::{self, Pack};
use crate::ping::{self, Status};
use crate::{Account, Dirs, LaunchOptions, Loader, Net, Reporter};
use anyhow::{Context, Result, bail};

/// What joining a server will do, so a UI can show it (and ask about the pack) first.
#[derive(Debug, Clone)]
pub struct JoinPlan {
    pub status: Status,
    pub game: String,
    pub loader: Loader,
    pub pack: Option<Pack>,
    /// The address as the player gave it.
    pub address: String,
    /// Instance this server gets (created on first join).
    pub instance: String,
}

pub async fn plan(net: &Net, dirs: &Dirs, address: &str) -> Result<JoinPlan> {
    plan_with(net, dirs, address, None).await
}

/// Like [`plan`], with a pack to use when the server doesn't advertise one: an invite
/// link's `pack=modrinth:<version id>` for a server without the Swoop Beacon (a
/// modpack server hosted with Raptr, for one). The server's own pack wins.
pub async fn plan_with(
    net: &Net,
    dirs: &Dirs,
    address: &str,
    fallback: Option<&str>,
) -> Result<JoinPlan> {
    let status = ping::ping(address).await?;
    let swoop = status.swoop.clone().unwrap_or_default();

    let pack = match (&swoop.pack, fallback) {
        (Some(p), _) if !p.url.is_empty() => Some(mrpack::fetch(net, dirs, p).await?),
        (_, Some(spec)) => {
            let version = mrpack::parse_pack_spec(spec)?;
            let pack_ref = mrpack::modrinth_ref(net, &version).await?;
            Some(mrpack::fetch(net, dirs, &pack_ref).await?)
        }
        _ => None,
    };
    let game = status
        .game_version()
        .or_else(|| pack.as_ref().and_then(|p| p.game.clone()))
        .with_context(|| {
            format!(
                "couldn't tell which Minecraft version {} runs (it reports \"{}\")",
                status.host, status.version_name
            )
        })?;
    let loader = match swoop
        .loader
        .as_deref()
        .filter(|l| !l.is_empty())
        .and_then(Loader::parse)
    {
        Some(l) => l,
        None => Loader::for_game(net, &game).await?,
    };
    let instance = instance_for(dirs, address)?;
    Ok(JoinPlan {
        address: address.trim().to_string(),
        status,
        game,
        loader,
        pack,
        instance,
    })
}

/// Install everything and launch into the server.
pub async fn join(
    net: &Net,
    dirs: &Dirs,
    plan: &JoinPlan,
    account: Account,
    report: &Reporter,
) -> Result<crate::launch::Running> {
    let mut inst = match instance::get(dirs, &plan.instance) {
        Ok(i) if made_by_join(&i, &plan.address) => i,
        Ok(_) => bail!(
            "{} is an instance of your own now, so Swoop won't change it. Check the server again.",
            plan.instance
        ),
        Err(_) => {
            let i = new_instance(plan);
            instance::create(dirs, &i)?;
            i
        }
    };
    // The server may have changed version since the last join.
    if inst.game_version != plan.game || inst.loader() != plan.loader {
        inst.game_version = plan.game.clone();
        inst.loader = instance::loader_slug(plan.loader).into();
        inst.loader_version = None;
        instance::save(dirs, &inst)?;
    }

    let installed = crate::install(net, dirs, &plan.game, plan.loader, report).await?;
    let game_dir = inst.dir(dirs);
    if let Some(pack) = &plan.pack {
        mrpack::install(net, pack, &game_dir, report).await?;
    }

    let opts = LaunchOptions {
        game_dir,
        account,
        memory_mb: inst.memory_mb,
        server: Some(format!("{}:{}", plan.status.host, plan.status.port)),
        extra_jvm_args: vec![],
        swoop: inst.swoop_layer(),
    };
    crate::launch(dirs, &installed, &opts)
}

/// What `Instance::source` says for an instance made by joining a server.
pub const SOURCE: &str = "server";

/// A new instance for joining a server: marked as made by joining, so later joins may
/// update it.
pub fn new_instance(plan: &JoinPlan) -> Instance {
    let mut i = Instance::new(&plan.instance, &plan.game, plan.loader);
    i.source = Some(SOURCE.into());
    i.server = Some(plan.address.clone());
    i.icon = Some("server".into());
    i
}

/// Whether joining `address` may reuse (and change the version, loader and pack of) `inst`:
/// only an instance made by joining that server. Instances from before joins were marked
/// count when they still look like one (the server icon and this address).
pub fn made_by_join(inst: &Instance, address: &str) -> bool {
    let same_server = inst
        .server
        .as_deref()
        .is_some_and(|s| s.trim().eq_ignore_ascii_case(address.trim()));
    match inst.source.as_deref() {
        Some(SOURCE) => true,
        None => same_server && inst.icon.as_deref() == Some("server"),
        Some(_) => false,
    }
}

/// The instance joining `address` uses: its usual name ([`instance_name`]), or that name
/// with " (2)", " (3)"… when the player has an instance of their own by that name. An
/// instance made by joining is reused; any other is never touched.
pub fn instance_for(dirs: &Dirs, address: &str) -> Result<String> {
    let base = instance_name(address)?;
    for n in 1..1000 {
        let name = if n == 1 {
            base.clone()
        } else {
            // Room for the number within the 64-byte limit.
            let mut cut = base.len().min(56);
            while !base.is_char_boundary(cut) {
                cut -= 1;
            }
            format!("{} ({n})", &base[..cut])
        };
        if !dirs.instance(&name).exists() {
            return Ok(name);
        }
        if instance::get(dirs, &name).is_ok_and(|i| made_by_join(&i, address)) {
            return Ok(name);
        }
    }
    bail!("couldn't find a free name for {address}")
}

/// "play.example.net" -> "play.example.net"; "localhost:25577" -> "localhost (25577)".
pub fn instance_name(address: &str) -> Result<String> {
    let (host, port) = ping::parse_address(address)?;
    let name = match port {
        Some(p) if p != 25565 => format!("{host} ({p})"),
        _ => host,
    };
    // Instance names can't contain ':' (IPv6), so swap those out.
    let name = name.replace(':', "_").to_lowercase();
    instance::validate_name(&name)?;
    Ok(name)
}

#[cfg(test)]
mod tests {
    use super::instance_name;

    #[test]
    fn names() {
        assert_eq!(
            instance_name("Play.Example.net").unwrap(),
            "play.example.net"
        );
        assert_eq!(
            instance_name("play.example.net:25565").unwrap(),
            "play.example.net"
        );
        assert_eq!(
            instance_name("localhost:25577").unwrap(),
            "localhost (25577)"
        );
        assert_eq!(instance_name("[::1]:25570").unwrap(), "__1 (25570)");
        assert!(instance_name("../x").is_err());
    }

    #[test]
    fn joins_never_take_over_the_players_instances() {
        use super::*;
        let root = std::env::temp_dir().join(format!("swoop-join-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs { root: root.clone() };
        assert_eq!(
            instance_for(&dirs, "play.example.net").unwrap(),
            "play.example.net"
        );
        // The player's own instance by that name stays theirs.
        let own = Instance::new("play.example.net", "1.20.1", Loader::Fabric);
        instance::create(&dirs, &own).unwrap();
        assert_eq!(
            instance_for(&dirs, "play.example.net").unwrap(),
            "play.example.net (2)"
        );
        // One made by joining is reused.
        let mut joined = Instance::new("play.example.net (2)", "1.21.4", Loader::Fabric);
        joined.source = Some(SOURCE.into());
        instance::create(&dirs, &joined).unwrap();
        assert_eq!(
            instance_for(&dirs, "Play.Example.net").unwrap(),
            "play.example.net (2)"
        );
        // From before joins were marked: the server icon and the same address.
        let mut old = Instance::new("x", "1.8.9", Loader::Vanilla);
        old.icon = Some("server".into());
        old.server = Some("x.net".into());
        assert!(made_by_join(&old, "X.net"));
        assert!(!made_by_join(&old, "y.net"));
        old.source = Some("custom".into());
        assert!(!made_by_join(&old, "x.net"));
        let _ = std::fs::remove_dir_all(&root);
    }
}
