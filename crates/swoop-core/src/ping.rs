//! Server List Ping: what the multiplayer screen asks a server before joining.
//! Works with every server since 1.7, and reads Swoop's `swoop` field
//! (see docs/server-protocol.md).

use anyhow::{Context, Result, bail};
use serde::Deserialize;
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

const DEFAULT_PORT: u16 = 25565;
const TIMEOUT: Duration = Duration::from_secs(6);
/// Status responses are small; anything bigger is not a Minecraft server.
const MAX_PACKET: usize = 2 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct Status {
    /// Where we actually connected (after SRV lookup).
    pub host: String,
    pub port: u16,
    pub version_name: String,
    pub protocol: i32,
    pub players_online: i64,
    pub players_max: i64,
    pub motd: String,
    pub latency_ms: u64,
    pub swoop: Option<SwoopInfo>,
}

/// The `swoop` object a server with the Swoop Beacon adds to its status.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
pub struct SwoopInfo {
    #[serde(default)]
    pub v: u32,
    pub game: Option<String>,
    pub loader: Option<String>,
    pub pack: Option<PackRef>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct PackRef {
    pub url: String,
    pub sha1: String,
}

#[derive(Deserialize)]
struct RawStatus {
    #[serde(default)]
    version: RawVersion,
    #[serde(default)]
    players: RawPlayers,
    #[serde(default)]
    description: serde_json::Value,
    #[serde(default)]
    swoop: Option<serde_json::Value>,
}

#[derive(Deserialize, Default)]
struct RawVersion {
    #[serde(default)]
    name: String,
    #[serde(default)]
    protocol: i32,
}

#[derive(Deserialize, Default)]
struct RawPlayers {
    #[serde(default)]
    max: i64,
    #[serde(default)]
    online: i64,
}

impl Status {
    /// Best guess at the client version to use: the beacon's choice, then the
    /// protocol number, then a version number in the server's version name.
    pub fn game_version(&self) -> Option<String> {
        self.swoop
            .as_ref()
            .and_then(|a| a.game.clone())
            .filter(|g| !g.is_empty())
            .or_else(|| version_for_protocol(self.protocol).map(String::from))
            .or_else(|| version_in_name(&self.version_name))
    }
}

/// Split "host", "host:port" or "[v6]:port".
pub fn parse_address(address: &str) -> Result<(String, Option<u16>)> {
    let address = address.trim();
    if address.is_empty() {
        bail!("enter a server address");
    }
    if let Some(rest) = address.strip_prefix('[') {
        let (host, after) = rest.split_once(']').context("bad IPv6 address")?;
        let port = match after.strip_prefix(':') {
            Some(p) => Some(p.parse().context("bad port")?),
            None => None,
        };
        return Ok((host.to_string(), port));
    }
    match address.rsplit_once(':') {
        // A bare IPv6 address has several colons and no port.
        Some((host, port)) if !host.contains(':') => {
            Ok((host.to_string(), Some(port.parse().context("bad port")?)))
        }
        _ => Ok((address.to_string(), None)),
    }
}

/// Ping a server. Without a port, the `_minecraft._tcp` SRV record is used
/// when there is one, like the vanilla client does.
pub async fn ping(address: &str) -> Result<Status> {
    let (host, port) = parse_address(address)?;
    let (host, port) = match port {
        Some(p) => (host, p),
        None => match srv::lookup(&host).await {
            Some((target, p)) => (target, p),
            None => (host, DEFAULT_PORT),
        },
    };
    tokio::time::timeout(TIMEOUT, ping_at(&host, port))
        .await
        .with_context(|| format!("{host}:{port} didn't answer in time"))?
}

async fn ping_at(host: &str, port: u16) -> Result<Status> {
    let started = Instant::now();
    let mut stream = TcpStream::connect((host, port))
        .await
        .with_context(|| format!("couldn't connect to {host}:{port}"))?;
    stream.set_nodelay(true)?;

    // Handshake (protocol -1 = "just asking"), then status request.
    let mut handshake = Vec::new();
    write_varint(&mut handshake, 0x00);
    write_varint(&mut handshake, -1);
    write_varint(&mut handshake, host.len() as i32);
    handshake.extend_from_slice(host.as_bytes());
    handshake.extend_from_slice(&port.to_be_bytes());
    write_varint(&mut handshake, 1);
    let mut out = Vec::new();
    write_varint(&mut out, handshake.len() as i32);
    out.extend_from_slice(&handshake);
    out.extend_from_slice(&[0x01, 0x00]);
    stream.write_all(&out).await?;

    let len = read_varint(&mut stream).await? as usize;
    if len == 0 || len > MAX_PACKET {
        bail!("not a Minecraft server (bad response length)");
    }
    let mut packet = vec![0; len];
    stream.read_exact(&mut packet).await?;
    let latency_ms = started.elapsed().as_millis() as u64;

    let mut cursor = &packet[..];
    if read_varint_slice(&mut cursor)? != 0x00 {
        bail!("not a Minecraft server (unexpected packet)");
    }
    let str_len = read_varint_slice(&mut cursor)? as usize;
    let json = cursor.get(..str_len).context("truncated status response")?;
    parse_status(host, port, json, latency_ms)
}

fn parse_status(host: &str, port: u16, json: &[u8], latency_ms: u64) -> Result<Status> {
    let raw: RawStatus = serde_json::from_slice(json).context("server sent invalid status JSON")?;
    // A malformed swoop field must never make the server unjoinable.
    let swoop = raw
        .swoop
        .and_then(|v| serde_json::from_value::<SwoopInfo>(v).ok());
    Ok(Status {
        host: host.to_string(),
        port,
        version_name: raw.version.name,
        protocol: raw.version.protocol,
        players_online: raw.players.online,
        players_max: raw.players.max,
        motd: chat_text(&raw.description),
        latency_ms,
        swoop,
    })
}

/// Flatten a chat component (or plain string) to text, dropping § colour codes.
fn chat_text(value: &serde_json::Value) -> String {
    fn walk(v: &serde_json::Value, out: &mut String) {
        match v {
            serde_json::Value::String(s) => out.push_str(s),
            serde_json::Value::Array(items) => items.iter().for_each(|i| walk(i, out)),
            serde_json::Value::Object(map) => {
                if let Some(t) = map.get("text") {
                    walk(t, out);
                }
                if let Some(extra) = map.get("extra") {
                    walk(extra, out);
                }
            }
            _ => {}
        }
    }
    let mut raw = String::new();
    walk(value, &mut raw);
    let mut out = String::with_capacity(raw.len());
    let mut chars = raw.chars();
    while let Some(c) = chars.next() {
        if c == '§' {
            chars.next();
        } else {
            out.push(c);
        }
    }
    out.trim().to_string()
}

/// The newest release for common protocol numbers.
pub fn version_for_protocol(protocol: i32) -> Option<&'static str> {
    Some(match protocol {
        4 | 5 => "1.7.10",
        47 => "1.8.9",
        110 => "1.9.4",
        210 => "1.10.2",
        316 => "1.11.2",
        340 => "1.12.2",
        404 => "1.13.2",
        498 => "1.14.4",
        578 => "1.15.2",
        754 => "1.16.5",
        756 => "1.17.1",
        758 => "1.18.2",
        760 => "1.19.2",
        761 => "1.19.3",
        762 => "1.19.4",
        763 => "1.20.1",
        764 => "1.20.2",
        765 => "1.20.4",
        766 => "1.20.6",
        767 => "1.21.1",
        768 => "1.21.3",
        769 => "1.21.4",
        770 => "1.21.5",
        771 => "1.21.6",
        772 => "1.21.8",
        773 => "1.21.10",
        774 => "1.21.11",
        _ => return None,
    })
}

/// "Paper 1.21.4" -> "1.21.4". Ranges like "1.8.x-1.21.x" don't count.
fn version_in_name(name: &str) -> Option<String> {
    name.split(|c: char| c.is_whitespace() || c == '-')
        .rev()
        .find(|tok| {
            let parts: Vec<&str> = tok.split('.').collect();
            parts.len() >= 2
                && parts
                    .iter()
                    .all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()))
        })
        .map(String::from)
}

fn write_varint(out: &mut Vec<u8>, value: i32) {
    let mut v = value as u32;
    loop {
        if v & !0x7f == 0 {
            out.push(v as u8);
            return;
        }
        out.push((v as u8 & 0x7f) | 0x80);
        v >>= 7;
    }
}

async fn read_varint(stream: &mut TcpStream) -> Result<i32> {
    let mut value: u32 = 0;
    for i in 0..5 {
        let byte = stream.read_u8().await?;
        value |= u32::from(byte & 0x7f) << (7 * i);
        if byte & 0x80 == 0 {
            return Ok(value as i32);
        }
    }
    bail!("not a Minecraft server (bad VarInt)")
}

fn read_varint_slice(buf: &mut &[u8]) -> Result<i32> {
    let mut value: u32 = 0;
    for i in 0..5 {
        let (&byte, rest) = buf.split_first().context("truncated packet")?;
        *buf = rest;
        value |= u32::from(byte & 0x7f) << (7 * i);
        if byte & 0x80 == 0 {
            return Ok(value as i32);
        }
    }
    bail!("bad VarInt")
}

/// Minimal SRV lookup over UDP using the system's DNS server. Kept tiny on
/// purpose instead of pulling in a full DNS resolver crate.
mod srv {
    use std::time::Duration;
    use tokio::net::UdpSocket;

    pub async fn lookup(host: &str) -> Option<(String, u16)> {
        if host.parse::<std::net::IpAddr>().is_ok() || host == "localhost" {
            return None;
        }
        let server = nameserver()?;
        let query = build_query(&format!("_minecraft._tcp.{host}"));
        let sock = UdpSocket::bind(if server.is_ipv4() {
            "0.0.0.0:0"
        } else {
            "[::]:0"
        })
        .await
        .ok()?;
        sock.send_to(&query, (server, 53)).await.ok()?;
        let mut buf = [0u8; 1500];
        let n = tokio::time::timeout(Duration::from_secs(2), sock.recv(&mut buf))
            .await
            .ok()?
            .ok()?;
        parse_response(&buf[..n], u16::from_be_bytes([query[0], query[1]]))
    }

    /// First `nameserver` in /etc/resolv.conf. Windows has no such file, so SRV
    /// lookups are skipped there for now (players can type the port).
    fn nameserver() -> Option<std::net::IpAddr> {
        let conf = std::fs::read_to_string("/etc/resolv.conf").ok()?;
        conf.lines().find_map(|l| {
            let mut parts = l.split_whitespace();
            (parts.next()? == "nameserver")
                .then(|| parts.next()?.split('%').next()?.parse().ok())?
        })
    }

    pub(super) fn build_query(name: &str) -> Vec<u8> {
        let id = (std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.subsec_nanos())
            & 0xffff) as u16;
        let mut q = Vec::with_capacity(64);
        q.extend_from_slice(&id.to_be_bytes());
        q.extend_from_slice(&[0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0]); // RD, 1 question
        for label in name.trim_end_matches('.').split('.') {
            q.push(label.len() as u8);
            q.extend_from_slice(label.as_bytes());
        }
        q.extend_from_slice(&[0, 0, 33, 0, 1]); // root, type SRV, class IN
        q
    }

    /// Lowest-priority SRV answer, as (target, port).
    pub(super) fn parse_response(msg: &[u8], id: u16) -> Option<(String, u16)> {
        if msg.len() < 12 || u16::from_be_bytes([msg[0], msg[1]]) != id || msg[3] & 0x0f != 0 {
            return None;
        }
        let questions = u16::from_be_bytes([msg[4], msg[5]]);
        let answers = u16::from_be_bytes([msg[6], msg[7]]);
        let mut pos = 12;
        for _ in 0..questions {
            pos = skip_name(msg, pos)? + 4;
        }
        let mut best: Option<(u16, String, u16)> = None;
        for _ in 0..answers {
            pos = skip_name(msg, pos)?;
            let rtype = u16::from_be_bytes([*msg.get(pos)?, *msg.get(pos + 1)?]);
            let rdlen = u16::from_be_bytes([*msg.get(pos + 8)?, *msg.get(pos + 9)?]) as usize;
            let rdata = pos + 10;
            if rtype == 33 && rdlen >= 7 {
                let priority = u16::from_be_bytes([*msg.get(rdata)?, *msg.get(rdata + 1)?]);
                let port = u16::from_be_bytes([*msg.get(rdata + 4)?, *msg.get(rdata + 5)?]);
                let target = read_name(msg, rdata + 6)?;
                if !target.is_empty() && best.as_ref().is_none_or(|b| priority < b.0) {
                    best = Some((priority, target, port));
                }
            }
            pos = rdata + rdlen;
        }
        best.map(|(_, t, p)| (t, p))
    }

    fn skip_name(msg: &[u8], mut pos: usize) -> Option<usize> {
        loop {
            let len = *msg.get(pos)?;
            if len & 0xc0 == 0xc0 {
                return Some(pos + 2);
            }
            if len == 0 {
                return Some(pos + 1);
            }
            pos += 1 + len as usize;
        }
    }

    fn read_name(msg: &[u8], mut pos: usize) -> Option<String> {
        let mut labels = Vec::new();
        for _ in 0..64 {
            let len = *msg.get(pos)?;
            if len & 0xc0 == 0xc0 {
                pos = (((len & 0x3f) as usize) << 8) | *msg.get(pos + 1)? as usize;
                continue;
            }
            if len == 0 {
                return Some(labels.join("."));
            }
            let label = msg.get(pos + 1..pos + 1 + len as usize)?;
            labels.push(String::from_utf8_lossy(label).into_owned());
            pos += 1 + len as usize;
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn addresses() {
        assert_eq!(
            parse_address("play.example.net").unwrap(),
            ("play.example.net".into(), None)
        );
        assert_eq!(
            parse_address("localhost:25577").unwrap(),
            ("localhost".into(), Some(25577))
        );
        assert_eq!(
            parse_address("[::1]:25565").unwrap(),
            ("::1".into(), Some(25565))
        );
        assert_eq!(parse_address("::1").unwrap(), ("::1".into(), None));
        assert!(parse_address("host:notaport").is_err());
        assert!(parse_address("  ").is_err());
    }

    #[test]
    fn varint_round_trip() {
        for v in [0, 1, 127, 128, 255, 25565, 2_097_151, i32::MAX, -1] {
            let mut buf = Vec::new();
            write_varint(&mut buf, v);
            let mut s = &buf[..];
            assert_eq!(read_varint_slice(&mut s).unwrap(), v);
            assert!(s.is_empty());
        }
        let mut buf = Vec::new();
        write_varint(&mut buf, -1);
        assert_eq!(buf, [0xff, 0xff, 0xff, 0xff, 0x0f]);
    }

    #[test]
    fn status_with_swoop_field() {
        let json = br#"{"version":{"name":"Paper 1.8.8","protocol":47},
            "players":{"max":20,"online":3},
            "description":{"text":"","extra":[{"text":"\u00a7aA "},{"text":"Raptr server"}]},
            "swoop":{"v":1,"game":"1.8.9","loader":"legacy-fabric",
                     "pack":{"url":"https://x/p.mrpack","sha1":"abc"}}}"#;
        let s = parse_status("h", 1, json, 5).unwrap();
        assert_eq!(s.motd, "A Raptr server");
        assert_eq!(s.players_online, 3);
        let a = s.swoop.as_ref().unwrap();
        assert_eq!(a.loader.as_deref(), Some("legacy-fabric"));
        assert_eq!(a.pack.as_ref().unwrap().sha1, "abc");
        assert_eq!(s.game_version().as_deref(), Some("1.8.9"));
    }

    #[test]
    fn status_without_swoop_field() {
        let json = br#"{"version":{"name":"Paper 1.21.4","protocol":769},"description":"hi"}"#;
        let s = parse_status("h", 1, json, 5).unwrap();
        assert!(s.swoop.is_none());
        assert_eq!(s.motd, "hi");
        assert_eq!(s.game_version().as_deref(), Some("1.21.4"));

        // Unknown protocol: fall back to the version name.
        let json = br#"{"version":{"name":"Paper 26.4","protocol":99999}}"#;
        assert_eq!(
            parse_status("h", 1, json, 5)
                .unwrap()
                .game_version()
                .as_deref(),
            Some("26.4")
        );
        // Proxies advertise ranges; don't guess from those.
        let json = br#"{"version":{"name":"BungeeCord 1.8.x-1.21.x","protocol":99999}}"#;
        assert_eq!(parse_status("h", 1, json, 5).unwrap().game_version(), None);
    }

    #[test]
    fn malformed_swoop_field_is_ignored() {
        let json = br#"{"version":{"name":"x","protocol":47},"swoop":"nonsense"}"#;
        let s = parse_status("h", 1, json, 5).unwrap();
        assert!(s.swoop.is_none());
        assert_eq!(s.game_version().as_deref(), Some("1.8.9"));
    }

    #[test]
    fn srv_response() {
        let query = srv::build_query("_minecraft._tcp.example.net");
        let id = u16::from_be_bytes([query[0], query[1]]);
        // Response = query header with answer count 1, the question, then an SRV answer
        // whose name is a pointer to the question (0xc00c).
        let mut msg = query.clone();
        msg[2] = 0x81;
        msg[3] = 0x80;
        msg[7] = 1;
        msg.extend_from_slice(&[0xc0, 0x0c, 0, 33, 0, 1, 0, 0, 0, 60]);
        let mut rdata = vec![0, 5, 0, 0, 0x63, 0xdd]; // priority 5, weight 0, port 25565
        for label in ["mc1", "example", "net"] {
            rdata.push(label.len() as u8);
            rdata.extend_from_slice(label.as_bytes());
        }
        rdata.push(0);
        msg.extend_from_slice(&(rdata.len() as u16).to_be_bytes());
        msg.extend_from_slice(&rdata);
        assert_eq!(
            srv::parse_response(&msg, id),
            Some(("mc1.example.net".into(), 25565))
        );
        assert_eq!(srv::parse_response(&msg, id.wrapping_add(1)), None);
    }
}
