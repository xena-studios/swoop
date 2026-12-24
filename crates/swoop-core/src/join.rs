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

/// What a server says it needs, from its status alone: nothing is downloaded. For a join that
/// came from a link, to show before asking the player whether to go on ([`plan_link`]).
#[derive(Debug, Clone)]
pub struct Preview {
    pub status: Status,
    /// The address as the link gave it.
    pub address: String,
    /// Instance this server would get.
    pub instance: String,
    /// When the server says; otherwise its pack decides.
    pub game: Option<String>,
    /// When the server says; otherwise Fabric for its version.
    pub loader: Option<Loader>,
    /// The pack that would be downloaded: its address, or `modrinth:<version id>`.
    pub pack: Option<String>,
}

/// Ask a server what it needs without downloading its pack. `fallback` as in [`plan_with`].
/// Connects to `address`, so ask the player about an address from a link first.
pub async fn inspect(dirs: &Dirs, address: &str, fallback: Option<&str>) -> Result<Preview> {
    if let Some(spec) = fallback {
        mrpack::parse_pack_spec(spec)?;
    }
    let status = ping::ping(address).await?;
    let swoop = status.swoop.clone().unwrap_or_default();
    Ok(Preview {
        address: address.trim().to_string(),
        instance: instance_for(dirs, address)?,
        game: status.game_version(),
        loader: said_loader(&swoop),
        pack: swoop
            .pack
            .map(|p| p.url)
            .filter(|u| !u.is_empty())
            .or(fallback.map(String::from)),
        status,
    })
}

fn said_loader(swoop: &ping::SwoopInfo) -> Option<Loader> {
    swoop.loader.as_deref().and_then(Loader::parse)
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
    plan_from(net, dirs, address, fallback, false).await
}

/// [`plan_with`] for an address from a link, once the player agreed to it ([`inspect`] shows
/// what they agree to). Plain http, which a typed address may use on the local network, is
/// refused for the pack and its files: a link mustn't make Swoop call the player's network.
pub async fn plan_link(
    net: &Net,
    dirs: &Dirs,
    address: &str,
    fallback: Option<&str>,
) -> Result<JoinPlan> {
    plan_from(net, dirs, address, fallback, true).await
}

async fn plan_from(
    net: &Net,
    dirs: &Dirs,
    address: &str,
    fallback: Option<&str>,
    from_link: bool,
) -> Result<JoinPlan> {
    let status = ping::ping(address).await?;
    let swoop = status.swoop.clone().unwrap_or_default();

    let pack = match (&swoop.pack, fallback) {
        (Some(p), _) if !p.url.is_empty() => {
            if from_link && !mrpack::is_https(&p.url) {
                bail!("the server's pack isn't on an https address: {}", p.url);
            }
            Some(mrpack::fetch(net, dirs, p).await?)
        }
        (_, Some(spec)) => {
            let version = mrpack::parse_pack_spec(spec)?;
            let pack_ref = mrpack::modrinth_ref(net, &version).await?;
            Some(mrpack::fetch(net, dirs, &pack_ref).await?)
        }
        _ => None,
    };
    if from_link && let Some(pack) = &pack {
        pack.check_https()?;
    }
    let game = status
        .game_version()
        .or_else(|| pack.as_ref().and_then(|p| p.game.clone()))
        .with_context(|| {
            format!(
                "couldn't tell which Minecraft version {} runs (it reports \"{}\")",
                status.host, status.version_name
            )
        })?;
    let loader = match said_loader(&swoop) {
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

    /// A Minecraft server that answers `times` status pings with `json`.
    async fn status_server(json: String, times: usize) -> String {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let varint = |mut n: usize| {
            let mut out = Vec::new();
            while n >= 0x80 {
                out.push((n & 0x7f) as u8 | 0x80);
                n >>= 7;
            }
            out.push(n as u8);
            out
        };
        let mut body = vec![0];
        body.extend(varint(json.len()));
        body.extend(json.as_bytes());
        let mut packet = varint(body.len());
        packet.extend(body);
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = l.local_addr().unwrap().to_string();
        tokio::spawn(async move {
            for _ in 0..times {
                let (mut s, _) = l.accept().await.unwrap();
                let _ = s.read(&mut [0; 512]).await;
                let _ = s.write_all(&packet).await;
            }
        });
        address
    }

    #[tokio::test]
    async fn links_are_inspected_without_downloading() {
        use super::*;
        let root = std::env::temp_dir().join(format!("swoop-inspect-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs { root: root.clone() };
        let (web, seen) =
            crate::cloud::tests::mock(std::sync::Arc::new(|_| (200, vec![], "not a pack".into())))
                .await;
        let url = format!("{web}/p.mrpack");
        let status = serde_json::json!({
            "version": { "name": "1.20.1", "protocol": 763 },
            "swoop": { "v": 1, "game": "1.20.1", "loader": "fabric",
                       "pack": { "url": url, "sha1": "0".repeat(40) } }
        });
        let address = status_server(status.to_string(), 3).await;
        let p = inspect(&dirs, &address, None).await.unwrap();
        assert_eq!(p.pack.as_deref(), Some(url.as_str()));
        assert_eq!(p.game.as_deref(), Some("1.20.1"));
        assert_eq!(p.loader, Some(Loader::Fabric));
        let net = Net::new().unwrap();
        // From a link, an http pack isn't asked for even after the player agreed.
        let e = plan_link(&net, &dirs, &address, None).await.unwrap_err();
        assert!(e.to_string().contains("https"), "{e}");
        assert!(seen.lock().unwrap().is_empty(), "nothing was downloaded");
        // A typed address still may use one on the local network.
        assert!(plan(&net, &dirs, &address).await.is_err(), "wrong SHA-1");
        assert_eq!(seen.lock().unwrap().len(), 1);
        assert!(inspect(&dirs, &address, Some("https://x")).await.is_err());
        let _ = std::fs::remove_dir_all(&root);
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
