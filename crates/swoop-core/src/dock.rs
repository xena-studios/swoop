//! How a running game looks to the OS, so it's never mistaken for the launcher.
//!
//! - The Dock, menu bar and Cmd-Tab show the instance's name ("PvP 1.8.9") and an icon
//!   drawn from the instance's own pixel icon (or the picture the player uploaded), with a
//!   small Swoop mark in the corner. The launcher stays "Swoop" with the main icon.
//! - On macOS the window title bar follows the system's light or dark appearance. Java 8's
//!   AWT forces the light one unless asked (`apple.awt.application.appearance=system`);
//!   newer JDKs already follow the system, so the flag is harmless there.
//! - `swoop.instanceName` / `swoop.instanceIcon` let the Swoop mod set the window title and,
//!   on Windows and Linux, the window icon.
//!
//! Mojang's artwork is never drawn into these icons; only Swoop's pixel art or the player's
//! own upload.

use crate::Dirs;
use anyhow::{Context, Result};
use base64::Engine;
use serde::Deserialize;
use sha1::{Digest, Sha1};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

const ART: &str = include_str!("../../../assets/brand/pixel-icons.json");
/// Bumped when the drawing changes, so cached icons are redrawn.
const RENDER_VERSION: u8 = 2;
const SIZE: usize = 512;
const DEFAULT_ICON: &str = "grass";
/// A modpack without an icon of its own.
const PACK_ICON: &str = "potion";
/// Swoop's bird, for instances of the Swoop modpack: not one of the pixel icons.
const SWOOP_ICON: &str = "swoop";

#[derive(Deserialize)]
struct Art {
    icons: HashMap<String, Pixels>,
    logo: Pixels,
}

#[derive(Deserialize)]
struct Pixels {
    rows: Vec<String>,
    palette: HashMap<String, String>,
}

/// What the game process is called and looks like.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Identity {
    pub name: String,
    pub icon: PathBuf,
}

/// JVM args for the game's identity. `game_dir` is the instance folder (its `instance.json`
/// gives the name and icon); without one the game is called "Minecraft <version>".
pub fn jvm_args(dirs: &Dirs, game_dir: &Path, game_version: &str) -> Result<Vec<String>> {
    let id = identity(dirs, game_dir, game_version)?;
    let mut args = Vec::new();
    if crate::os::current() == crate::os::Os::Mac {
        args.push(format!("-Xdock:name={}", id.name));
        args.push(format!("-Xdock:icon={}", id.icon.display()));
        args.push("-Dapple.awt.application.appearance=system".into());
    }
    args.push(format!("-Dswoop.instanceName={}", id.name));
    args.push(format!("-Dswoop.instanceIcon={}", id.icon.display()));
    // The player's Swoop profiles: one file for every instance (docs/rshift-menu.md).
    args.push(format!(
        "-Dswoop.profiles={}",
        dirs.root.join("profiles.json").display()
    ));
    Ok(args)
}

pub fn identity(dirs: &Dirs, game_dir: &Path, game_version: &str) -> Result<Identity> {
    let inst: Option<crate::instance::Instance> = std::fs::read(game_dir.join("instance.json"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok());
    let name = match &inst {
        Some(i) if !i.name.trim().is_empty() => i.name.trim().to_string(),
        _ => format!("Minecraft {game_version}"),
    };
    let icon_key = match inst {
        None => DEFAULT_ICON.into(),
        // Without a picked one, what the instance is, as in the launcher (InstanceIcon).
        Some(i) => i.icon.unwrap_or_else(|| {
            match i.source.as_deref() {
                Some(crate::swoop_pack::SOURCE) => SWOOP_ICON,
                _ if i.pack.is_some() => PACK_ICON,
                _ => DEFAULT_ICON,
            }
            .into()
        }),
    };
    Ok(Identity {
        name,
        icon: icon_file(dirs, &icon_key)?,
    })
}

/// The drawn icon for a pixel icon id or an uploaded `data:image/png` URL, cached by content.
fn icon_file(dirs: &Dirs, key: &str) -> Result<PathBuf> {
    let mut h = Sha1::new();
    h.update([RENDER_VERSION]);
    h.update(key.as_bytes());
    let name = format!("{}.png", &hex::encode(h.finalize())[..16]);
    let path = dirs.root.join("icon").join("instances").join(name);
    if !path.is_file() {
        let png = render(key)?;
        crate::net::write_atomic(&path, &png)?;
    }
    Ok(path)
}

// ---------- drawing ----------

type Rgba = [u8; 4];

struct Canvas {
    px: Vec<Rgba>,
}

impl Canvas {
    fn new() -> Self {
        Self {
            px: vec![[0, 0, 0, 0]; SIZE * SIZE],
        }
    }

    /// Source-over blend of `c` with extra coverage `a` (0–1).
    fn blend(&mut self, x: usize, y: usize, c: Rgba, a: f32) {
        if x >= SIZE || y >= SIZE {
            return;
        }
        let sa = (c[3] as f32 / 255.0) * a.clamp(0.0, 1.0);
        if sa <= 0.0 {
            return;
        }
        let d = &mut self.px[y * SIZE + x];
        let da = d[3] as f32 / 255.0;
        let oa = sa + da * (1.0 - sa);
        for i in 0..3 {
            let v = (c[i] as f32 * sa + d[i] as f32 * da * (1.0 - sa)) / oa.max(1e-6);
            d[i] = v.round() as u8;
        }
        d[3] = (oa * 255.0).round() as u8;
    }

    /// Anti-aliased rounded rectangle.
    fn round_rect(&mut self, x0: f32, y0: f32, x1: f32, y1: f32, r: f32, c: Rgba) {
        let (cx, cy) = ((x0 + x1) / 2.0, (y0 + y1) / 2.0);
        let (hw, hh) = ((x1 - x0) / 2.0, (y1 - y0) / 2.0);
        for y in y0.floor().max(0.0) as usize..(y1.ceil() as usize).min(SIZE) {
            for x in x0.floor().max(0.0) as usize..(x1.ceil() as usize).min(SIZE) {
                let px = (x as f32 + 0.5 - cx).abs() - (hw - r);
                let py = (y as f32 + 0.5 - cy).abs() - (hh - r);
                let outside =
                    (px.max(0.0).powi(2) + py.max(0.0).powi(2)).sqrt() + px.max(py).min(0.0);
                self.blend(x, y, c, 0.5 - (outside - r));
            }
        }
    }

    fn rect(&mut self, x0: usize, y0: usize, w: usize, h: usize, c: Rgba) {
        for y in y0..y0 + h {
            for x in x0..x0 + w {
                self.blend(x, y, c, 1.0);
            }
        }
    }

    /// Pixel art with `cell`-sized squares, centred on (cx, cy).
    fn pixels(&mut self, art: &Pixels, cell: usize, cx: usize, cy: usize) {
        let h = art.rows.len();
        let w = art
            .rows
            .iter()
            .map(|r| r.chars().count())
            .max()
            .unwrap_or(0);
        let (ox, oy) = (cx - w * cell / 2, cy - h * cell / 2);
        for (y, row) in art.rows.iter().enumerate() {
            for (x, ch) in row.chars().enumerate() {
                if let Some(c) = art.palette.get(&ch.to_string()).and_then(|h| hex_rgba(h)) {
                    self.rect(ox + x * cell, oy + y * cell, cell, cell, c);
                }
            }
        }
    }

    /// An uploaded picture scaled (nearest neighbour, keeping pixel art crisp) into a box.
    fn picture(&mut self, img: &Image, bx: usize, by: usize, size: usize) {
        let scale = size as f32 / img.w.max(img.h) as f32;
        let (w, h) = (
            (img.w as f32 * scale) as usize,
            (img.h as f32 * scale) as usize,
        );
        let (ox, oy) = (bx + (size - w) / 2, by + (size - h) / 2);
        for y in 0..h {
            for x in 0..w {
                let sx = ((x as f32 / scale) as usize).min(img.w - 1);
                let sy = ((y as f32 / scale) as usize).min(img.h - 1);
                self.blend(ox + x, oy + y, img.px[sy * img.w + sx], 1.0);
            }
        }
    }

    fn png(&self) -> Result<Vec<u8>> {
        let mut out = Vec::new();
        {
            let mut enc = png::Encoder::new(&mut out, SIZE as u32, SIZE as u32);
            enc.set_color(png::ColorType::Rgba);
            enc.set_depth(png::BitDepth::Eight);
            let mut w = enc.write_header()?;
            w.write_image_data(&self.px.concat())?;
        }
        Ok(out)
    }
}

struct Image {
    w: usize,
    h: usize,
    px: Vec<Rgba>,
}

fn hex_rgba(h: &str) -> Option<Rgba> {
    let h = h.trim_start_matches('#');
    let v = u32::from_str_radix(h, 16).ok()?;
    match h.len() {
        6 => Some([(v >> 16) as u8, (v >> 8) as u8, v as u8, 255]),
        8 => Some([(v >> 24) as u8, (v >> 16) as u8, (v >> 8) as u8, v as u8]),
        _ => None,
    }
}

fn decode_data_url(url: &str) -> Option<Image> {
    let b64 = url.strip_prefix("data:image/png;base64,")?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(b64.trim())
        .ok()?;
    let mut dec = png::Decoder::new(std::io::Cursor::new(bytes));
    dec.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    let mut reader = dec.read_info().ok()?;
    let mut buf = vec![0; reader.output_buffer_size()?];
    let info = reader.next_frame(&mut buf).ok()?;
    let (w, h) = (info.width as usize, info.height as usize);
    if w == 0 || h == 0 || w > 2048 || h > 2048 {
        return None;
    }
    let px = match info.color_type {
        png::ColorType::Rgba => buf
            .chunks(4)
            .take(w * h)
            .map(|p| [p[0], p[1], p[2], p[3]])
            .collect(),
        png::ColorType::Rgb => buf
            .chunks(3)
            .take(w * h)
            .map(|p| [p[0], p[1], p[2], 255])
            .collect(),
        png::ColorType::GrayscaleAlpha => buf
            .chunks(2)
            .take(w * h)
            .map(|p| [p[0], p[0], p[0], p[1]])
            .collect(),
        png::ColorType::Grayscale => buf.iter().take(w * h).map(|&g| [g, g, g, 255]).collect(),
        _ => return None,
    };
    Some(Image { w, h, px })
}

/// Warm white (tokens.json `text` in dark), for the badge ring and the mark.
const WARM_WHITE: Rgba = [0xF3, 0xEF, 0xE7, 255];

/// A 512px icon: the brand's chunky dark tile with a solid bottom edge, the instance's art in
/// the middle and the Swoop mark on a small badge in the bottom-right corner.
fn render(key: &str) -> Result<Vec<u8>> {
    let art: Art = serde_json::from_str(ART).context("reading pixel-icons.json")?;
    let mut c = Canvas::new();
    // Tile: the darker "edge" sits under the face, offset down, like the UI's chunky cards.
    c.round_rect(50.0, 64.0, 462.0, 466.0, 92.0, [0x04, 0x04, 0x04, 255]);
    c.round_rect(50.0, 46.0, 462.0, 448.0, 92.0, [0x1F, 0x1D, 0x1A, 255]);
    // The logo's "currentColor" (the text colour in the launcher) is warm white here.
    let mut logo = art.logo;
    for v in logo.palette.values_mut() {
        if hex_rgba(v).is_none() {
            *v = "#F3EFE7".into();
        }
    }
    if key == SWOOP_ICON {
        // The badge would only repeat it.
        c.pixels(&logo, 17, 256, 247);
        return c.png();
    }
    // The instance's art.
    match key
        .starts_with("data:")
        .then(|| decode_data_url(key))
        .flatten()
    {
        Some(img) => c.picture(&img, 124, 112, 264),
        None => {
            let icon = art
                .icons
                .get(key)
                .or_else(|| art.icons.get(DEFAULT_ICON))
                .context("no default icon")?;
            c.pixels(icon, 22, 256, 247);
        }
    }
    // Badge: warm-white ring, ink face, the bird in warm white.
    c.round_rect(336.0, 336.0, 476.0, 476.0, 34.0, WARM_WHITE);
    c.round_rect(344.0, 344.0, 468.0, 468.0, 27.0, [0x14, 0x12, 0x0F, 255]);
    c.pixels(&logo, 6, 406, 406);
    c.png()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dirs(tag: &str) -> Dirs {
        let root = std::env::temp_dir().join(format!("swoop-dock-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        Dirs { root }
    }

    fn decode(png: &[u8]) -> (u32, u32, Vec<u8>) {
        let mut r = png::Decoder::new(std::io::Cursor::new(png))
            .read_info()
            .unwrap();
        let mut buf = vec![0; r.output_buffer_size().unwrap()];
        let info = r.next_frame(&mut buf).unwrap();
        (info.width, info.height, buf)
    }

    #[test]
    fn every_icon_renders() {
        let art: Art = serde_json::from_str(ART).unwrap();
        for id in art.icons.keys().map(String::as_str).chain([SWOOP_ICON]) {
            let (w, h, px) = decode(&render(id).unwrap());
            assert_eq!((w, h), (512, 512));
            // Corners are clear (rounded tile), the centre is drawn.
            assert_eq!(px[3], 0, "{id} top-left should be transparent");
            assert_eq!(
                px[(256 * 512 + 256) * 4 + 3],
                255,
                "{id} centre should be opaque"
            );
            if id == SWOOP_ICON {
                continue; // The bird itself: no badge.
            }
            // The badge: a warm-white ring, an ink face, the bird in warm white.
            let at = |x: usize, y: usize| {
                let i = (y * 512 + x) * 4;
                [px[i], px[i + 1], px[i + 2]]
            };
            assert_eq!(at(406, 340), WARM_WHITE[..3], "{id} badge ring");
            assert_eq!(at(406, 350), [0x14, 0x12, 0x0F], "{id} badge face");
            // The bird (16 cells of 6px from 358): its body, and its eye cut out.
            assert_eq!(at(409, 373), WARM_WHITE[..3], "{id} bird");
            assert_eq!(at(385, 385), [0x14, 0x12, 0x0F], "{id} bird's eye");
        }
    }

    #[test]
    fn uploaded_picture_and_bad_data_fall_back() {
        // A 2x2 red PNG as a data URL.
        let mut raw = Vec::new();
        {
            let mut e = png::Encoder::new(&mut raw, 2, 2);
            e.set_color(png::ColorType::Rgba);
            e.write_header()
                .unwrap()
                .write_image_data(&[255, 0, 0, 255].repeat(4))
                .unwrap();
        }
        let url = format!(
            "data:image/png;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(&raw)
        );
        let (_, _, px) = decode(&render(&url).unwrap());
        let i = (250 * 512 + 256) * 4;
        assert_eq!(&px[i..i + 4], &[255, 0, 0, 255]);
        // Garbage uploads and unknown ids still give an icon (the default art).
        assert!(render("data:image/png;base64,not-base64!").is_ok());
        assert!(render("no-such-icon").is_ok());
    }

    #[test]
    fn identity_uses_instance_or_version() {
        let dirs = temp_dirs("id");
        let game = dirs.instance("PvP 1.8.9");
        std::fs::create_dir_all(&game).unwrap();
        let mut inst =
            crate::instance::Instance::new("PvP 1.8.9", "1.8.9", crate::Loader::LegacyFabric);
        inst.icon = Some("sword".into());
        std::fs::write(
            game.join("instance.json"),
            serde_json::to_vec(&inst).unwrap(),
        )
        .unwrap();

        let id = identity(&dirs, &game, "1.8.9").unwrap();
        assert_eq!(id.name, "PvP 1.8.9");
        assert!(id.icon.is_file());
        // Cached: the same icon gives the same file, a different one a different file.
        assert_eq!(identity(&dirs, &game, "1.8.9").unwrap().icon, id.icon);
        assert_ne!(icon_file(&dirs, "gem").unwrap(), id.icon);

        let bare = identity(&dirs, &dirs.instance("1.21.4"), "1.21.4").unwrap();
        assert_eq!(bare.name, "Minecraft 1.21.4");

        let args = jvm_args(&dirs, &game, "1.8.9").unwrap();
        assert!(args.contains(&"-Dswoop.instanceName=PvP 1.8.9".to_string()));
        assert!(
            args.iter()
                .any(|a| a.starts_with("-Dswoop.profiles=") && a.ends_with("profiles.json"))
        );
        if crate::os::current() == crate::os::Os::Mac {
            assert!(args.contains(&"-Xdock:name=PvP 1.8.9".to_string()));
            assert!(args.contains(&"-Dapple.awt.application.appearance=system".to_string()));
            assert!(args.iter().any(|a| a.starts_with("-Xdock:icon=")));
        } else {
            assert!(!args.iter().any(|a| a.starts_with("-Xdock")));
        }
        let _ = std::fs::remove_dir_all(&dirs.root);
    }
}
