//! Skins: the Wardrobe's library of saved skins (`$SWOOP_HOME/skins/`), fetching a player's
//! skin by name, and changing a Microsoft account's skin and cape through Minecraft Services.
//!
//! The library is deliberately generic: a skin is a 64×64 PNG plus a little metadata, saved
//! and replaced whole, so anything that makes skins (files, usernames, an editor) uses the
//! same calls.

use crate::{Dirs, Net};
use anyhow::{Context, Result, bail};
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Variant {
    #[default]
    Classic,
    Slim,
}

impl Variant {
    pub fn as_str(self) -> &'static str {
        match self {
            Variant::Classic => "classic",
            Variant::Slim => "slim",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SkinEntry {
    pub id: String,
    pub name: String,
    pub variant: Variant,
    /// Where it came from: "file", "username", "editor", "account".
    pub source: String,
    /// Unix seconds.
    pub created: u64,
    pub updated: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Library {
    pub skins: Vec<SkinEntry>,
    /// The skin used when playing offline (only you see it).
    pub selected: Option<String>,
}

fn dir(dirs: &Dirs) -> PathBuf {
    dirs.root.join("skins")
}

fn manifest_path(dirs: &Dirs) -> PathBuf {
    dir(dirs).join("skins.json")
}

pub fn png_path(dirs: &Dirs, id: &str) -> PathBuf {
    dir(dirs).join(format!("{id}.png"))
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn load(dirs: &Dirs) -> Library {
    std::fs::read(manifest_path(dirs))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

fn save(dirs: &Dirs, lib: &Library) -> Result<()> {
    crate::net::write_atomic(&manifest_path(dirs), &serde_json::to_vec_pretty(lib)?)
}

fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn new_id(lib: &Library) -> String {
    let base = format!("{:x}", now());
    let mut id = base.clone();
    let mut n = 1;
    while lib.skins.iter().any(|s| s.id == id) {
        id = format!("{base}-{n}");
        n += 1;
    }
    id
}

fn clean_name(name: &str) -> String {
    let n: String = name
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(48)
        .collect();
    if n.is_empty() { "Skin".into() } else { n }
}

/// Saves a new skin. The PNG is checked and normalised (legacy 64×32 skins become 64×64).
pub fn add(
    dirs: &Dirs,
    png: &[u8],
    name: &str,
    variant: Variant,
    source: &str,
) -> Result<SkinEntry> {
    let png = normalize(png)?;
    let mut lib = load(dirs);
    let id = new_id(&lib);
    crate::net::write_atomic(&png_path(dirs, &id), &png)?;
    let t = now();
    let entry = SkinEntry {
        id,
        name: clean_name(name),
        variant,
        source: source.into(),
        created: t,
        updated: t,
    };
    lib.skins.insert(0, entry.clone());
    save(dirs, &lib)?;
    Ok(entry)
}

/// Changes a saved skin's name, model or image (an editor saves through this).
pub fn update(
    dirs: &Dirs,
    id: &str,
    name: Option<&str>,
    variant: Option<Variant>,
    png: Option<&[u8]>,
) -> Result<SkinEntry> {
    let mut lib = load(dirs);
    let entry = lib
        .skins
        .iter_mut()
        .find(|s| s.id == id)
        .context("That skin isn't in your library")?;
    if let Some(png) = png {
        crate::net::write_atomic(&png_path(dirs, id), &normalize(png)?)?;
    }
    if let Some(name) = name {
        entry.name = clean_name(name);
    }
    if let Some(v) = variant {
        entry.variant = v;
    }
    entry.updated = now();
    let out = entry.clone();
    save(dirs, &lib)?;
    Ok(out)
}

pub fn delete(dirs: &Dirs, id: &str) -> Result<()> {
    let mut lib = load(dirs);
    let before = lib.skins.len();
    lib.skins.retain(|s| s.id != id);
    if lib.skins.len() == before {
        bail!("That skin isn't in your library");
    }
    if lib.selected.as_deref() == Some(id) {
        lib.selected = None;
    }
    if valid_id(id) {
        let _ = std::fs::remove_file(png_path(dirs, id));
    }
    save(dirs, &lib)
}

/// The skin to wear when playing offline; `None` for the default.
pub fn select(dirs: &Dirs, id: Option<&str>) -> Result<()> {
    let mut lib = load(dirs);
    if let Some(id) = id
        && !lib.skins.iter().any(|s| s.id == id)
    {
        bail!("That skin isn't in your library");
    }
    lib.selected = id.map(String::from);
    save(dirs, &lib)
}

pub fn read_png(dirs: &Dirs, id: &str) -> Result<Vec<u8>> {
    if !valid_id(id) {
        bail!("bad skin id");
    }
    std::fs::read(png_path(dirs, id)).context("That skin's image is missing")
}

/// JVM arguments that make the Swoop mod show the selected skin on your own player when
/// playing offline. Empty when no skin is selected.
pub fn offline_jvm_args(dirs: &Dirs) -> Vec<String> {
    let lib = load(dirs);
    lib.selected
        .as_deref()
        .and_then(|id| lib.skins.iter().find(|s| s.id == id))
        .map(|entry| entry_jvm_args(dirs, entry))
        .unwrap_or_default()
}

/// Like [`offline_jvm_args`], for a given library skin instead of the selected one (the CLI's
/// `launch --skin`). Leaves the Wardrobe's selection alone.
pub fn offline_jvm_args_for(dirs: &Dirs, id: &str) -> Result<Vec<String>> {
    let lib = load(dirs);
    let Some(entry) = lib.skins.iter().find(|s| s.id == id) else {
        bail!("That skin isn't in your library");
    };
    let args = entry_jvm_args(dirs, entry);
    if args.is_empty() {
        bail!("That skin's image is missing");
    }
    Ok(args)
}

/// The library entry holding this image (the same pixels and model), added as a "file" skin
/// when there's none yet.
pub fn find_or_add(dirs: &Dirs, png: &[u8], name: &str, variant: Variant) -> Result<SkinEntry> {
    let normalized = normalize(png)?;
    let lib = load(dirs);
    if let Some(e) = lib.skins.iter().find(|s| {
        s.variant == variant && std::fs::read(png_path(dirs, &s.id)).is_ok_and(|b| b == normalized)
    }) {
        return Ok(e.clone());
    }
    add(dirs, &normalized, name, variant, "file")
}

fn entry_jvm_args(dirs: &Dirs, entry: &SkinEntry) -> Vec<String> {
    let path = png_path(dirs, &entry.id);
    if !path.is_file() {
        return Vec::new();
    }
    vec![
        format!("-Dswoop.localSkin={}", path.display()),
        format!("-Dswoop.localSkinSlim={}", entry.variant == Variant::Slim),
    ]
}

pub fn data_url(png: &[u8]) -> String {
    format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(png)
    )
}

// ---------- images ----------

const SIZE_ERROR: &str = "A skin has to be a 64×64 PNG (or an old-style 64×32 one)";

/// Checks a skin PNG and returns it as a 64×64 RGBA PNG.
pub fn normalize(bytes: &[u8]) -> Result<Vec<u8>> {
    let (w, h, rgba) = decode(bytes)?;
    let rgba = match (w, h) {
        (64, 64) => rgba,
        (64, 32) => legacy_to_modern(&rgba),
        _ => bail!("{SIZE_ERROR} (this one is {w}×{h})"),
    };
    encode(64, 64, &rgba)
}

fn decode(bytes: &[u8]) -> Result<(u32, u32, Vec<u8>)> {
    let mut decoder = png::Decoder::new(std::io::Cursor::new(bytes));
    decoder.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    let mut reader = decoder
        .read_info()
        .map_err(|_| anyhow::anyhow!("That file isn't a PNG image"))?;
    let (w, h) = (reader.info().width, reader.info().height);
    if w > 1024 || h > 1024 {
        bail!("{SIZE_ERROR} (this one is {w}×{h})");
    }
    let mut buf = vec![0; reader.output_buffer_size().context("image too large")?];
    let frame = reader
        .next_frame(&mut buf)
        .map_err(|_| anyhow::anyhow!("That PNG couldn't be read"))?;
    let data = &buf[..frame.buffer_size()];
    let rgba: Vec<u8> = match frame.color_type {
        png::ColorType::Rgba => data.to_vec(),
        png::ColorType::Rgb => data
            .chunks(3)
            .flat_map(|p| [p[0], p[1], p[2], 255])
            .collect(),
        png::ColorType::GrayscaleAlpha => data
            .chunks(2)
            .flat_map(|p| [p[0], p[0], p[0], p[1]])
            .collect(),
        png::ColorType::Grayscale => data.iter().flat_map(|&g| [g, g, g, 255]).collect(),
        png::ColorType::Indexed => bail!("That PNG couldn't be read"),
    };
    Ok((w, h, rgba))
}

fn encode(w: u32, h: u32, rgba: &[u8]) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    {
        let mut enc = png::Encoder::new(&mut out, w, h);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        enc.write_header()?.write_image_data(rgba)?;
    }
    Ok(out)
}

/// Minecraft 1.8's own conversion: the bottom half gets the left arm and leg, mirrored from
/// the right ones. Each tuple is (dx1, dy1, dx2, dy2, sx1, sy1, sx2, sy2) as in AWT's
/// drawImage: a destination with dx1 > dx2 is mirrored.
const LEGACY_BLITS: [[i32; 8]; 12] = [
    [24, 48, 20, 52, 4, 16, 8, 20],
    [28, 48, 24, 52, 8, 16, 12, 20],
    [20, 52, 16, 64, 8, 20, 12, 32],
    [24, 52, 20, 64, 4, 20, 8, 32],
    [28, 52, 24, 64, 0, 20, 4, 32],
    [32, 52, 28, 64, 12, 20, 16, 32],
    [40, 48, 36, 52, 44, 16, 48, 20],
    [44, 48, 40, 52, 48, 16, 52, 20],
    [36, 52, 32, 64, 48, 20, 52, 32],
    [40, 52, 36, 64, 44, 20, 48, 32],
    [44, 52, 40, 64, 40, 20, 44, 32],
    [48, 52, 44, 64, 52, 20, 56, 32],
];

fn legacy_to_modern(src: &[u8]) -> Vec<u8> {
    let mut out = vec![0u8; 64 * 64 * 4];
    out[..64 * 32 * 4].copy_from_slice(&src[..64 * 32 * 4]);
    for b in LEGACY_BLITS {
        let [dx1, dy1, dx2, dy2, sx1, sy1, _, _] = b;
        let w = (dx2 - dx1).abs();
        let h = dy2 - dy1;
        let mirror = dx1 > dx2;
        for y in 0..h {
            for x in 0..w {
                let sx = sx1 + x;
                let sy = sy1 + y;
                let dx = if mirror { dx1 - 1 - x } else { dx1 + x };
                let dy = dy1 + y;
                let s = ((sy * 64 + sx) * 4) as usize;
                let d = ((dy * 64 + dx) * 4) as usize;
                out[d..d + 4].copy_from_slice(&src[s..s + 4]);
            }
        }
    }
    out
}

/// Guesses slim from the image: slim skins leave the 4th column of the arm transparent.
pub fn looks_slim(png: &[u8]) -> bool {
    let Ok((64, 64, rgba)) = decode(png) else {
        return false;
    };
    let alpha = |x: usize, y: usize| rgba[(y * 64 + x) * 4 + 3];
    (20..32).all(|y| alpha(54, y) == 0 && alpha(55, y) == 0)
}

// ---------- other players' skins ----------

/// The textures Mojang lists for a profile.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct ProfileTextures {
    pub name: String,
    pub skin_url: Option<String>,
    pub variant: Variant,
    pub cape_url: Option<String>,
}

#[derive(Deserialize)]
struct NameLookup {
    id: String,
    name: String,
}

#[derive(Deserialize)]
struct SessionProfile {
    name: String,
    #[serde(default)]
    properties: Vec<Property>,
}

#[derive(Deserialize)]
struct Property {
    name: String,
    value: String,
}

#[derive(Deserialize)]
struct TexturesPayload {
    #[serde(default)]
    textures: TexturesMap,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "UPPERCASE")]
struct TexturesMap {
    skin: Option<Texture>,
    cape: Option<Texture>,
}

#[derive(Deserialize)]
struct Texture {
    url: String,
    metadata: Option<TextureMeta>,
}

#[derive(Deserialize)]
struct TextureMeta {
    model: Option<String>,
}

fn https(url: &str) -> String {
    url.strip_prefix("http://")
        .map(|r| format!("https://{r}"))
        .unwrap_or_else(|| url.to_string())
}

/// Parses the `textures` property of a session-server profile.
pub fn parse_session_profile(json: &[u8]) -> Result<ProfileTextures> {
    let p: SessionProfile = serde_json::from_slice(json).context("unexpected profile")?;
    let mut out = ProfileTextures {
        name: p.name,
        ..Default::default()
    };
    if let Some(prop) = p.properties.iter().find(|p| p.name == "textures") {
        let raw = base64::engine::general_purpose::STANDARD
            .decode(prop.value.trim())
            .context("unexpected textures")?;
        let t: TexturesPayload = serde_json::from_slice(&raw).context("unexpected textures")?;
        if let Some(skin) = t.textures.skin {
            out.variant = match skin.metadata.and_then(|m| m.model).as_deref() {
                Some("slim") => Variant::Slim,
                _ => Variant::Classic,
            };
            out.skin_url = Some(https(&skin.url));
        }
        out.cape_url = t.textures.cape.map(|c| https(&c.url));
    }
    Ok(out)
}

/// A profile's textures by UUID (no sign-in needed).
pub async fn profile_textures(net: &Net, uuid: &str) -> Result<ProfileTextures> {
    let uuid: String = uuid.chars().filter(|c| *c != '-').collect();
    let url = format!("https://sessionserver.mojang.com/session/minecraft/profile/{uuid}");
    parse_session_profile(&net.bytes(&url).await?)
}

/// Looks a player up by name and downloads their skin.
pub async fn fetch_by_username(net: &Net, username: &str) -> Result<(Vec<u8>, Variant, String)> {
    let name = username.trim();
    if name.is_empty()
        || name.len() > 16
        || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    {
        bail!("Minecraft names are 1 to 16 letters, numbers or underscores");
    }
    let res = net
        .client()
        .get(format!(
            "https://api.mojang.com/users/profiles/minecraft/{name}"
        ))
        .send()
        .await
        .context("Couldn't reach Mojang")?;
    if res.status() == reqwest::StatusCode::NOT_FOUND
        || res.status() == reqwest::StatusCode::NO_CONTENT
    {
        bail!("No Minecraft player is called {name}");
    }
    if res.status() == reqwest::StatusCode::TOO_MANY_REQUESTS {
        bail!("Mojang is limiting lookups right now. Try again in a minute.");
    }
    let found: NameLookup = res
        .error_for_status()?
        .json()
        .await
        .context("unexpected reply from Mojang")?;
    let tex = profile_textures(net, &found.id).await?;
    let url = tex
        .skin_url
        .with_context(|| format!("{} uses a default skin", found.name))?;
    Ok((net.bytes(&url).await?, tex.variant, found.name))
}

/// Mojang's default skins, fetched from Mojang's texture server (not shipped with Swoop).
pub const STEVE_URL: &str = "https://textures.minecraft.net/texture/1a4af718455d4aab528e7a61f86fa25e6a369d1768dcb13f7df319a713eb810b";
pub const ALEX_URL: &str = "https://textures.minecraft.net/texture/3b60a1f6d562f52aaebbf1434f1de147933a3affe0e764fa49ea057536623cd3";

/// Which default skin vanilla 1.8 gives a UUID: Java's `UUID.hashCode() & 1`.
pub fn default_is_slim(uuid: &str) -> bool {
    let hex: String = uuid.chars().filter(|c| c.is_ascii_hexdigit()).collect();
    if hex.len() != 32 {
        return false;
    }
    let hi = u64::from_str_radix(&hex[..16], 16).unwrap_or(0);
    let lo = u64::from_str_radix(&hex[16..], 16).unwrap_or(0);
    let x = hi ^ lo;
    let hash = ((x >> 32) as u32) ^ (x as u32);
    hash & 1 == 1
}

// ---------- Minecraft Services (Microsoft accounts) ----------

const SERVICES: &str = "https://api.minecraftservices.com/minecraft/profile";

/// One request to Minecraft Services, built separately from sending it so it can be tested.
#[derive(Debug, Clone, PartialEq)]
pub struct ApiRequest {
    pub method: &'static str,
    pub url: String,
    pub content_type: Option<String>,
    pub body: Vec<u8>,
}

pub fn upload_skin_request(png: &[u8], variant: Variant, boundary: &str) -> ApiRequest {
    let mut body = Vec::new();
    body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"variant\"\r\n\r\n{}\r\n",
            variant.as_str()
        )
        .as_bytes(),
    );
    body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"skin.png\"\r\nContent-Type: image/png\r\n\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(png);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    ApiRequest {
        method: "POST",
        url: format!("{SERVICES}/skins"),
        content_type: Some(format!("multipart/form-data; boundary={boundary}")),
        body,
    }
}

pub fn reset_skin_request() -> ApiRequest {
    ApiRequest {
        method: "DELETE",
        url: format!("{SERVICES}/skins/active"),
        content_type: None,
        body: Vec::new(),
    }
}

pub fn set_cape_request(cape_id: Option<&str>) -> ApiRequest {
    match cape_id {
        Some(id) => ApiRequest {
            method: "PUT",
            url: format!("{SERVICES}/capes/active"),
            content_type: Some("application/json".into()),
            body: serde_json::to_vec(&serde_json::json!({ "capeId": id })).unwrap_or_default(),
        },
        None => ApiRequest {
            method: "DELETE",
            url: format!("{SERVICES}/capes/active"),
            content_type: None,
            body: Vec::new(),
        },
    }
}

pub fn profile_request() -> ApiRequest {
    ApiRequest {
        method: "GET",
        url: SERVICES.into(),
        content_type: None,
        body: Vec::new(),
    }
}

/// A Microsoft account's profile as Minecraft Services reports it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ServicesProfile {
    pub id: String,
    pub name: String,
    pub skins: Vec<ServicesTexture>,
    pub capes: Vec<ServicesTexture>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ServicesTexture {
    pub id: String,
    pub state: String,
    pub url: String,
    pub variant: Option<String>,
    pub alias: Option<String>,
}

/// Plain-words errors for Minecraft Services status codes.
pub fn services_error(status: u16, body: &str) -> String {
    match status {
        401 | 403 => {
            "Your Microsoft sign-in has expired. Sign in again to change your skin.".into()
        }
        429 => "Mojang limits how often skins can change. Try again in a minute.".into(),
        400 if body.contains("image") || body.contains("skin") => {
            "Mojang didn't accept that image. Skins must be 64×64 PNGs.".into()
        }
        404 => "This account doesn't own Minecraft: Java Edition.".into(),
        s => format!("Minecraft Services returned an error ({s})"),
    }
}

/// Sends a Minecraft Services request with the account's access token.
pub async fn send(net: &Net, token: &str, req: ApiRequest) -> Result<Vec<u8>> {
    let client = net.client();
    let mut b = match req.method {
        "POST" => client.post(&req.url),
        "PUT" => client.put(&req.url),
        "DELETE" => client.delete(&req.url),
        _ => client.get(&req.url),
    }
    .bearer_auth(token);
    if let Some(ct) = &req.content_type {
        b = b.header(reqwest::header::CONTENT_TYPE, ct);
    }
    if !req.body.is_empty() {
        b = b.body(req.body);
    }
    let res = b
        .send()
        .await
        .context("Couldn't reach Minecraft Services")?;
    let status = res.status();
    let bytes = res.bytes().await.unwrap_or_default().to_vec();
    if !status.is_success() {
        bail!(
            "{}",
            services_error(status.as_u16(), &String::from_utf8_lossy(&bytes))
        );
    }
    Ok(bytes)
}

pub async fn services_profile(net: &Net, token: &str) -> Result<ServicesProfile> {
    let bytes = send(net, token, profile_request()).await?;
    serde_json::from_slice(&bytes).context("unexpected profile from Minecraft Services")
}

pub fn boundary() -> String {
    format!(
        "swoop{:x}",
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dirs() -> Dirs {
        let root = std::env::temp_dir().join(format!(
            "swoop-skins-test-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        Dirs { root }
    }

    fn png(w: u32, h: u32, f: impl Fn(u32, u32) -> [u8; 4]) -> Vec<u8> {
        let mut rgba = Vec::new();
        for y in 0..h {
            for x in 0..w {
                rgba.extend_from_slice(&f(x, y));
            }
        }
        encode(w, h, &rgba).unwrap()
    }

    #[test]
    fn rejects_wrong_sizes_and_non_png() {
        assert!(
            normalize(b"not a png")
                .unwrap_err()
                .to_string()
                .contains("isn't a PNG")
        );
        let e = normalize(&png(32, 32, |_, _| [0, 0, 0, 255]))
            .unwrap_err()
            .to_string();
        assert!(e.contains("64×64") && e.contains("32×32"), "{e}");
    }

    #[test]
    fn legacy_skins_become_64_by_64_with_mirrored_limbs() {
        // Right leg front face (4..8, 20..32) gets a gradient; it must appear mirrored on the left leg (20..24, 52..64).
        let src = png(64, 32, |x, y| {
            if (4..8).contains(&x) && y >= 20 {
                [x as u8 * 10, y as u8, 0, 255]
            } else {
                [9, 9, 9, 255]
            }
        });
        let out = normalize(&src).unwrap();
        let (w, h, rgba) = decode(&out).unwrap();
        assert_eq!((w, h), (64, 64));
        let px =
            |x: u32, y: u32| &rgba[((y * 64 + x) * 4) as usize..((y * 64 + x) * 4 + 4) as usize];
        for y in 0..12 {
            for x in 0..4 {
                assert_eq!(
                    px(20 + x, 52 + y),
                    px(4 + (3 - x), 20 + y),
                    "mirrored pixel {x},{y}"
                );
            }
        }
        assert_eq!(px(0, 0), &[9, 9, 9, 255]); // top half untouched
    }

    #[test]
    fn library_round_trip() {
        let dirs = dirs();
        let a = add(
            &dirs,
            &png(64, 64, |_, _| [1, 2, 3, 255]),
            "  My skin ",
            Variant::Slim,
            "file",
        )
        .unwrap();
        assert_eq!(a.name, "My skin");
        assert_eq!(load(&dirs).skins.len(), 1);
        select(&dirs, Some(&a.id)).unwrap();
        let args = offline_jvm_args(&dirs);
        assert!(args[0].starts_with("-Dswoop.localSkin=") && args[0].ends_with(".png"));
        assert_eq!(args[1], "-Dswoop.localSkinSlim=true");
        assert_eq!(offline_jvm_args_for(&dirs, &a.id).unwrap(), args);
        assert!(offline_jvm_args_for(&dirs, "nope").is_err());
        // The same image and model again is the same entry; another model is a new one.
        let same = find_or_add(
            &dirs,
            &png(64, 64, |_, _| [1, 2, 3, 255]),
            "x",
            Variant::Slim,
        )
        .unwrap();
        assert_eq!(same.id, a.id);
        let wide = find_or_add(
            &dirs,
            &png(64, 64, |_, _| [1, 2, 3, 255]),
            "x",
            Variant::Classic,
        )
        .unwrap();
        assert_ne!(wide.id, a.id);
        delete(&dirs, &wide.id).unwrap();
        let b = update(
            &dirs,
            &a.id,
            Some("Renamed"),
            Some(Variant::Classic),
            Some(&png(64, 64, |_, _| [5, 5, 5, 255])),
        )
        .unwrap();
        assert_eq!((b.name.as_str(), b.variant), ("Renamed", Variant::Classic));
        assert!(update(&dirs, &a.id, None, None, Some(b"junk")).is_err());
        delete(&dirs, &a.id).unwrap();
        assert!(load(&dirs).selected.is_none());
        assert!(offline_jvm_args(&dirs).is_empty());
        assert!(select(&dirs, Some("nope")).is_err());
        let _ = std::fs::remove_dir_all(&dirs.root);
    }

    #[test]
    fn detects_slim_arms() {
        let slim = png(64, 64, |x, y| {
            if (54..56).contains(&x) && (20..32).contains(&y) {
                [0; 4]
            } else {
                [7, 7, 7, 255]
            }
        });
        assert!(looks_slim(&slim));
        assert!(!looks_slim(&png(64, 64, |_, _| [7, 7, 7, 255])));
    }

    #[test]
    fn session_profile_textures() {
        let textures = r#"{"textures":{"SKIN":{"url":"http://textures.minecraft.net/texture/abc","metadata":{"model":"slim"}},"CAPE":{"url":"http://textures.minecraft.net/texture/cape"}}}"#;
        let value = base64::engine::general_purpose::STANDARD.encode(textures);
        let json = format!(
            r#"{{"id":"00","name":"Alex","properties":[{{"name":"textures","value":"{value}"}}]}}"#
        );
        let t = parse_session_profile(json.as_bytes()).unwrap();
        assert_eq!(t.name, "Alex");
        assert_eq!(
            t.skin_url.as_deref(),
            Some("https://textures.minecraft.net/texture/abc")
        );
        assert_eq!(t.variant, Variant::Slim);
        assert_eq!(
            t.cape_url.as_deref(),
            Some("https://textures.minecraft.net/texture/cape")
        );
    }

    #[test]
    fn default_skin_matches_java_uuid_hash() {
        // UUID.nameUUIDFromBytes("OfflinePlayer:Notch") = b50ad385-829d-3141-a216-7e7d7539ba7f
        // hashCode: (hi ^ lo) folded = 0x... ; computed here the same way Java does.
        let hi: u64 = 0xb50a_d385_829d_3141;
        let lo: u64 = 0xa216_7e7d_7539_ba7f;
        let x = hi ^ lo;
        let java_hash = ((x >> 32) as u32) ^ (x as u32);
        assert_eq!(
            default_is_slim("b50ad385829d3141a2167e7d7539ba7f"),
            java_hash & 1 == 1
        );
        assert!(!default_is_slim("not-a-uuid"));
    }

    #[test]
    fn services_requests() {
        let r = upload_skin_request(b"PNGDATA", Variant::Slim, "XYZ");
        assert_eq!(r.method, "POST");
        assert_eq!(
            r.url,
            "https://api.minecraftservices.com/minecraft/profile/skins"
        );
        assert_eq!(
            r.content_type.as_deref(),
            Some("multipart/form-data; boundary=XYZ")
        );
        let body = String::from_utf8_lossy(&r.body);
        assert!(body.starts_with(
            "--XYZ\r\nContent-Disposition: form-data; name=\"variant\"\r\n\r\nslim\r\n"
        ));
        assert!(body.contains("name=\"file\"; filename=\"skin.png\"\r\nContent-Type: image/png\r\n\r\nPNGDATA\r\n--XYZ--\r\n"));

        assert_eq!(reset_skin_request().method, "DELETE");
        assert!(reset_skin_request().url.ends_with("/skins/active"));
        let put = set_cape_request(Some("cape-1"));
        assert_eq!(
            (put.method, put.body.as_slice()),
            ("PUT", br#"{"capeId":"cape-1"}"#.as_slice())
        );
        assert_eq!(set_cape_request(None).method, "DELETE");
        assert_eq!(profile_request().method, "GET");
    }

    #[test]
    fn services_errors_are_plain() {
        assert!(services_error(429, "").contains("Try again in a minute"));
        assert!(services_error(401, "").contains("Sign in again"));
        assert!(services_error(400, "Invalid skin image").contains("64×64"));
        assert!(services_error(500, "").contains("500"));
    }

    #[test]
    fn services_profile_parses() {
        let json = r#"{"id":"abc","name":"Steve","skins":[{"id":"s1","state":"ACTIVE","url":"http://t/x","variant":"CLASSIC"}],"capes":[{"id":"c1","state":"INACTIVE","url":"http://t/c","alias":"Migrator"}]}"#;
        let p: ServicesProfile = serde_json::from_str(json).unwrap();
        assert_eq!(p.capes[0].alias.as_deref(), Some("Migrator"));
        assert_eq!(p.skins[0].state, "ACTIVE");
    }
}
