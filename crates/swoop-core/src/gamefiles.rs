//! An instance's own files beyond mods: worlds (with backups and copies), each world's
//! datapacks, screenshots and logs. Every path a caller names is checked to stay inside
//! its folder.

use crate::Net;
use anyhow::{Context, Result, bail};
use serde::Serialize;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};

// ---------- worlds ----------

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct World {
    /// The folder name in `saves/` (what Quick Play and every command use).
    pub folder: String,
    /// The name shown in game (`LevelName`), the folder when unreadable.
    pub name: String,
    /// Unix milliseconds, from level.dat.
    pub last_played: Option<i64>,
    pub size_bytes: u64,
    /// `icon.png` as a data URL, when small enough.
    pub icon: Option<String>,
    pub datapacks: usize,
    /// As text: seeds don't fit in a JavaScript number.
    pub seed: Option<String>,
    /// survival, creative, adventure, spectator or hardcore.
    pub game_mode: Option<String>,
    /// The version it was last played in (1.9 and newer record it).
    pub version: Option<String>,
}

pub fn worlds(game_dir: &Path) -> Vec<World> {
    let saves = game_dir.join("saves");
    let mut out: Vec<World> = std::fs::read_dir(&saves)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().join("level.dat").is_file())
        .map(|e| {
            let dir = e.path();
            let folder = e.file_name().to_string_lossy().into_owned();
            let level = std::fs::read(dir.join("level.dat"))
                .ok()
                .and_then(|b| read_level(&b).ok())
                .unwrap_or_default();
            World {
                name: level
                    .name
                    .clone()
                    .filter(|n| !n.trim().is_empty())
                    .unwrap_or_else(|| folder.clone()),
                folder,
                last_played: level.last_played,
                size_bytes: dir_size(&dir),
                icon: data_url(&dir.join("icon.png"), 64 * 1024),
                datapacks: std::fs::read_dir(dir.join("datapacks")).map_or(0, |d| d.count()),
                seed: world_seed(&dir, &level).map(|s| s.to_string()),
                game_mode: game_mode(&level),
                version: level.version,
            }
        })
        .collect();
    out.sort_by(|a, b| b.last_played.cmp(&a.last_played).then(a.name.cmp(&b.name)));
    out
}

/// A world's folder in `saves`, checked to hold a world.
pub fn world_dir(game_dir: &Path, folder: &str) -> Result<PathBuf> {
    let dir = game_dir.join("saves").join(safe_name(folder)?);
    if !dir.join("level.dat").is_file() {
        bail!("there's no world called {folder}");
    }
    Ok(dir)
}

/// Zip a world into `<instance>/backups/`, returning the zip's path.
pub fn backup_world(game_dir: &Path, instance_dir: &Path, folder: &str) -> Result<PathBuf> {
    let dir = world_dir(game_dir, folder)?;
    let stamp = chrono_stamp();
    let out = instance_dir
        .join("backups")
        .join(format!("{folder} {stamp}.zip"));
    zip_dir(&dir, folder, &out)?;
    Ok(out)
}

/// Copy a world into another instance's saves, under a free folder name. Returns it.
pub fn copy_world(game_dir: &Path, folder: &str, to_game_dir: &Path) -> Result<String> {
    let src = world_dir(game_dir, folder)?;
    let saves = to_game_dir.join("saves");
    let mut name = folder.to_string();
    let mut n = 2;
    while saves.join(&name).exists() {
        name = format!("{folder} ({n})");
        n += 1;
    }
    crate::profile::copy_tree(&src, &saves.join(&name), &|rel| {
        rel != Path::new("session.lock")
    })?;
    Ok(name)
}

pub fn delete_world(game_dir: &Path, folder: &str) -> Result<()> {
    std::fs::remove_dir_all(world_dir(game_dir, folder)?)?;
    Ok(())
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Datapack {
    pub file: String,
    pub size_bytes: u64,
    /// A folder rather than a zip.
    pub folder: bool,
}

pub fn datapacks(game_dir: &Path, world: &str) -> Result<Vec<Datapack>> {
    let dir = world_dir(game_dir, world)?.join("datapacks");
    let mut out: Vec<Datapack> = std::fs::read_dir(&dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| {
            let p = e.path();
            Datapack {
                file: e.file_name().to_string_lossy().into_owned(),
                folder: p.is_dir(),
                size_bytes: if p.is_dir() {
                    dir_size(&p)
                } else {
                    e.metadata().map_or(0, |m| m.len())
                },
            }
        })
        .collect();
    out.sort_by_key(|d| d.file.to_lowercase());
    Ok(out)
}

pub fn add_datapack(game_dir: &Path, world: &str, file: &str, bytes: &[u8]) -> Result<()> {
    if !file.to_ascii_lowercase().ends_with(".zip") {
        bail!("datapacks are .zip files");
    }
    let dir = world_dir(game_dir, world)?.join("datapacks");
    std::fs::create_dir_all(&dir)?;
    std::fs::write(dir.join(safe_name(file)?), bytes)?;
    Ok(())
}

pub fn remove_datapack(game_dir: &Path, world: &str, file: &str) -> Result<()> {
    let p = world_dir(game_dir, world)?
        .join("datapacks")
        .join(safe_name(file)?);
    if p.is_dir() {
        std::fs::remove_dir_all(p)?;
    } else {
        std::fs::remove_file(p).context("no such datapack")?;
    }
    Ok(())
}

// ---------- screenshots ----------

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Screenshot {
    pub file: String,
    pub path: String,
    pub size_bytes: u64,
    /// Unix seconds.
    pub taken: u64,
}

pub fn screenshots(game_dir: &Path) -> Vec<Screenshot> {
    let mut out: Vec<Screenshot> = std::fs::read_dir(game_dir.join("screenshots"))
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| {
            let n = e.file_name().to_string_lossy().to_ascii_lowercase();
            n.ends_with(".png") || n.ends_with(".jpg")
        })
        .map(|e| {
            let meta = e.metadata().ok();
            Screenshot {
                file: e.file_name().to_string_lossy().into_owned(),
                path: e.path().to_string_lossy().into_owned(),
                size_bytes: meta.as_ref().map_or(0, |m| m.len()),
                taken: meta
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map_or(0, |d| d.as_secs()),
            }
        })
        .collect();
    out.sort_by_key(|s| std::cmp::Reverse(s.taken));
    out
}

pub fn screenshot_path(game_dir: &Path, file: &str) -> Result<PathBuf> {
    let p = game_dir.join("screenshots").join(safe_name(file)?);
    if !p.is_file() {
        bail!("no screenshot called {file}");
    }
    Ok(p)
}

pub fn delete_screenshot(game_dir: &Path, file: &str) -> Result<()> {
    std::fs::remove_file(screenshot_path(game_dir, file)?)?;
    Ok(())
}

// ---------- logs ----------

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LogFile {
    /// Relative to the game folder: `logs/latest.log`, `crash-reports/crash-….txt`.
    pub file: String,
    pub crash: bool,
    pub size_bytes: u64,
    pub modified: u64,
}

/// A JVM crash log (`hs_err_pid1234.log`), which Java writes into the game folder itself.
fn is_jvm_crash(name: &str) -> bool {
    name.starts_with("hs_err_pid") && name.ends_with(".log")
}

/// Game logs, crash reports and JVM crash logs, newest first.
pub fn logs(game_dir: &Path) -> Vec<LogFile> {
    let mut out = Vec::new();
    for (folder, crash) in [("logs", false), ("crash-reports", true), ("", true)] {
        for e in std::fs::read_dir(game_dir.join(folder))
            .into_iter()
            .flatten()
            .flatten()
        {
            let name = e.file_name().to_string_lossy().into_owned();
            let lower = name.to_ascii_lowercase();
            // Java's notes for the suggestions (tune.rs) aren't something to read.
            let wanted = if crate::tune::LOG.ends_with(&name) {
                false
            } else if folder.is_empty() {
                is_jvm_crash(&name)
            } else {
                lower.ends_with(".log") || lower.ends_with(".log.gz") || lower.ends_with(".txt")
            };
            let Ok(meta) = e.metadata() else { continue };
            if !wanted || !meta.is_file() {
                continue;
            }
            out.push(LogFile {
                file: if folder.is_empty() {
                    name
                } else {
                    format!("{folder}/{name}")
                },
                crash,
                size_bytes: meta.len(),
                modified: meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map_or(0, |d| d.as_secs()),
            });
        }
    }
    out.sort_by_key(|l| std::cmp::Reverse(l.modified));
    out
}

/// Where a log named as `logs()` names it lives. Nothing outside those three places.
pub fn log_path(game_dir: &Path, file: &str) -> Result<PathBuf> {
    match file.split_once('/') {
        Some((folder @ ("logs" | "crash-reports"), name)) => {
            Ok(game_dir.join(folder).join(safe_name(name)?))
        }
        None if is_jvm_crash(file) => Ok(game_dir.join(safe_name(file)?)),
        _ => bail!("not a log file"),
    }
}

/// A crash report (or any log) read for the crash viewer: its text and what Swoop makes of it.
#[derive(Debug, Clone, Serialize)]
pub struct CrashReport {
    pub file: String,
    pub text: String,
    #[serde(flatten)]
    pub reading: crate::safety::CrashReading,
}

pub fn read_crash(game_dir: &Path, file: &str) -> Result<CrashReport> {
    let text = read_log(game_dir, file, 4 * 1024 * 1024)?;
    let reading = crate::safety::read_report(&text);
    Ok(CrashReport {
        file: file.to_string(),
        text,
        reading,
    })
}

/// Read a log as text (gzipped logs are unpacked), capped at `max` bytes from the end.
pub fn read_log(game_dir: &Path, file: &str, max: usize) -> Result<String> {
    let path = log_path(game_dir, file)?;
    let raw = std::fs::read(&path).with_context(|| format!("reading {file}"))?;
    let bytes = if file.ends_with(".gz") {
        let mut out = Vec::new();
        flate2::read::GzDecoder::new(&raw[..])
            .take(64 * 1024 * 1024)
            .read_to_end(&mut out)?;
        out
    } else {
        raw
    };
    let start = bytes.len().saturating_sub(max);
    Ok(String::from_utf8_lossy(&bytes[start..]).into_owned())
}

/// Upload text to mclo.gs (public!) and return the link. The caller asks first.
pub async fn upload_mclogs(net: &Net, text: &str) -> Result<String> {
    #[derive(serde::Deserialize)]
    struct Answer {
        success: bool,
        url: Option<String>,
        error: Option<String>,
    }
    let a: Answer = net
        .client()
        .post("https://api.mclo.gs/1/log")
        .form(&[("content", text)])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    match (a.success, a.url) {
        (true, Some(url)) => Ok(url),
        _ => bail!("mclo.gs refused the log: {}", a.error.unwrap_or_default()),
    }
}

// ---------- helpers ----------

/// One path component, no `..`, no separators.
pub fn safe_name(name: &str) -> Result<&str> {
    let mut comps = Path::new(name).components();
    match (comps.next(), comps.next()) {
        (Some(Component::Normal(_)), None) if !name.contains(['/', '\\']) => Ok(name),
        _ => bail!("{name:?} isn't a plain file name"),
    }
}

pub fn dir_size(dir: &Path) -> u64 {
    let mut n = 0;
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            match e.file_type() {
                Ok(t) if t.is_dir() => stack.push(e.path()),
                Ok(t) if t.is_file() => n += e.metadata().map_or(0, |m| m.len()),
                _ => {}
            }
        }
    }
    n
}

pub fn data_url(path: &Path, max: u64) -> Option<String> {
    use base64::Engine;
    let meta = std::fs::metadata(path).ok()?;
    if meta.len() > max {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    let mime = match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "png" => "image/png",
        "webp" => "image/webp",
        "jpg" | "jpeg" => "image/jpeg",
        _ => return None,
    };
    Some(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

/// Zip a folder (its contents under `prefix/`), skipping `session.lock` (held open by a
/// running game).
pub fn zip_dir(dir: &Path, prefix: &str, out: &Path) -> Result<()> {
    if let Some(parent) = out.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = out.with_extension("zip.part");
    let mut zip = zip::ZipWriter::new(std::fs::File::create(&tmp)?);
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .large_file(true);
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for e in std::fs::read_dir(&d)?.flatten() {
            let p = e.path();
            let rel = p.strip_prefix(dir).unwrap_or(&p);
            let name = format!("{prefix}/{}", rel.to_string_lossy().replace('\\', "/"));
            let t = e.file_type()?;
            if t.is_dir() {
                zip.add_directory(format!("{name}/"), opts)?;
                stack.push(p);
            } else if t.is_file() && e.file_name() != "session.lock" {
                zip.start_file(name, opts)?;
                let mut f = std::fs::File::open(&p)?;
                std::io::copy(&mut f, &mut zip)?;
            }
        }
    }
    zip.finish()?.flush()?;
    std::fs::rename(&tmp, out)?;
    Ok(())
}

fn chrono_stamp() -> String {
    // YYYY-MM-DD HH-MM-SS in UTC, without a date library.
    let secs = crate::profile::now_secs() as i64;
    let (days, rem) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
    let (y, m, d) = civil_from_days(days);
    format!(
        "{y:04}-{m:02}-{d:02} {:02}-{:02}-{:02}",
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60
    )
}

/// Howard Hinnant's days → civil date.
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

// ---------- level.dat ----------

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Level {
    pub name: Option<String>,
    pub last_played: Option<i64>,
    /// 1.15 and older: `RandomSeed`; 1.16 to 1.21: `WorldGenSettings.seed`; 26.x keeps it
    /// in `data/minecraft/world_gen_settings.dat` (see `world_seed`).
    pub seed: Option<i64>,
    /// `GameType`: 0 survival, 1 creative, 2 adventure, 3 spectator.
    pub game_type: Option<i64>,
    pub hardcore: bool,
    /// `Version.Name` (1.9 and newer).
    pub version: Option<String>,
}

/// Read the fields Swoop shows from a level.dat (gzipped, as the game writes it).
pub fn read_level(bytes: &[u8]) -> Result<Level> {
    let root = crate::nbt::read(bytes).context("level.dat isn't readable")?;
    let data = root
        .data
        .compound("Data")
        .context("level.dat has no Data")?;
    let flag =
        |c: Option<&crate::nbt::Compound>, k: &str| c.and_then(|c| c.int(k)).unwrap_or(0) != 0;
    Ok(Level {
        name: data.string("LevelName"),
        last_played: data.int("LastPlayed"),
        seed: data.int("RandomSeed").or_else(|| {
            data.compound("WorldGenSettings")
                .and_then(|w| w.int("seed"))
        }),
        game_type: data.int("GameType"),
        hardcore: flag(Some(data), "hardcore")
            || flag(data.compound("difficulty_settings"), "hardcore"),
        version: data.compound("Version").and_then(|v| v.string("Name")),
    })
}

/// The seed, wherever this world's version keeps it.
fn world_seed(dir: &Path, level: &Level) -> Option<i64> {
    level.seed.or_else(|| {
        let bytes = std::fs::read(dir.join("data/minecraft/world_gen_settings.dat")).ok()?;
        let root = crate::nbt::read(&bytes).ok()?;
        root.data.compound("data")?.int("seed")
    })
}

fn game_mode(level: &Level) -> Option<String> {
    if level.hardcore {
        return Some("hardcore".into());
    }
    let mode = match level.game_type? {
        0 => "survival",
        1 => "creative",
        2 => "adventure",
        3 => "spectator",
        _ => return None,
    };
    Some(mode.into())
}

/// Change the name a world shows in game (`LevelName`). Everything else in level.dat is
/// kept as it was; the folder keeps its name.
pub fn rename_world(game_dir: &Path, folder: &str, name: &str) -> Result<()> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > 128 {
        bail!("world names are 1 to 128 characters");
    }
    let path = world_dir(game_dir, folder)?.join("level.dat");
    crate::nbt::edit(&path, |root| {
        let data = root.compound_mut("Data").context("level.dat has no Data")?;
        data.set(
            "LevelName",
            crate::nbt::Tag::String(crate::nbt::Str::new(name)),
        );
        Ok(())
    })
}

/// Zip a world (its folder at the top of the zip, as people share them) to `out`.
pub fn export_world(game_dir: &Path, folder: &str, out: &Path) -> Result<()> {
    zip_dir(&world_dir(game_dir, folder)?, folder, out)
}

/// The most a world zip may unpack to (its files added up), against zip bombs.
const MAX_WORLD_UNPACKED: u64 = 16 * 1024 * 1024 * 1024;

/// Unpack a world from a .zip into `saves/` under a free folder name, and return that name.
/// The world is the shallowest folder in the zip holding a level.dat (or the zip's root).
/// A zip with any entry that could land outside its folder (`..`, absolute paths, drive
/// letters, links) is refused as a whole.
pub fn import_world(game_dir: &Path, zip_path: &Path) -> Result<String> {
    let file =
        std::fs::File::open(zip_path).with_context(|| format!("opening {}", zip_path.display()))?;
    let mut zip = zip::ZipArchive::new(file).context("that isn't a zip file")?;

    // Every entry's path, checked, as plain components.
    let mut entries: Vec<(usize, Vec<String>)> = Vec::new();
    for i in 0..zip.len() {
        let e = zip.by_index_raw(i)?;
        let raw = e.name()?.replace('\\', "/");
        if raw.starts_with('/') || e.enclosed_name().is_none() {
            bail!("the zip has a path that isn't safe ({raw})");
        }
        if e.is_symlink() {
            bail!("the zip has a link in it ({raw}), which Swoop doesn't unpack");
        }
        let mut parts = Vec::new();
        for part in raw.split('/') {
            match part {
                "" | "." => {}
                ".." => bail!("the zip has a path that leaves its folder ({raw})"),
                p if p.contains(':') => bail!("the zip has a path that isn't safe ({raw})"),
                p => parts.push(p.to_string()),
            }
        }
        entries.push((i, parts));
    }
    let base = entries
        .iter()
        .filter(|(_, p)| p.last().is_some_and(|n| n == "level.dat"))
        .map(|(_, p)| p[..p.len() - 1].to_vec())
        .filter(|p| !p.iter().any(|c| c == "__MACOSX"))
        .min_by_key(|p| p.len())
        .context("there's no world in that zip (it has no level.dat)")?;

    let stem = base
        .last()
        .cloned()
        .or_else(|| {
            zip_path
                .file_stem()
                .map(|s| s.to_string_lossy().into_owned())
        })
        .unwrap_or_default();
    let stem: String = stem
        .chars()
        .map(|c| {
            if c.is_control() || "/\\:*?\"<>|".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let stem = match stem.trim().trim_matches('.') {
        "" => "Imported world".to_string(),
        s => s.to_string(),
    };
    let saves = game_dir.join("saves");
    std::fs::create_dir_all(&saves)?;
    let mut folder = stem.clone();
    let mut n = 2;
    while saves.join(&folder).exists() {
        folder = format!("{stem} ({n})");
        n += 1;
    }
    safe_name(&folder)?;

    // Unpack into a hidden folder first, then move it into place.
    let tmp = saves.join(format!(".{folder}.importing"));
    let _ = std::fs::remove_dir_all(&tmp);
    let result = (|| -> Result<()> {
        let mut total: u64 = 0;
        for (i, parts) in &entries {
            if parts.len() <= base.len() || parts[..base.len()] != base[..] {
                continue;
            }
            let rel = &parts[base.len()..];
            if rel.last().is_some_and(|n| n == "session.lock")
                || rel.iter().any(|c| c == "__MACOSX")
            {
                continue;
            }
            let mut e = zip.by_index(*i)?;
            let mut dest = tmp.clone();
            for c in rel {
                dest.push(safe_name(c)?);
            }
            if e.is_dir() {
                std::fs::create_dir_all(&dest)?;
                continue;
            }
            if let Some(parent) = dest.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let mut out = std::fs::File::create(&dest)?;
            let left = MAX_WORLD_UNPACKED - total;
            total += std::io::copy(&mut (&mut e).take(left + 1), &mut out)?;
            if total > MAX_WORLD_UNPACKED {
                bail!("the world in that zip is too big to unpack");
            }
        }
        // It must read as a world, or it isn't one.
        let level = std::fs::read(tmp.join("level.dat"))
            .context("there's no world in that zip (it has no level.dat)")?;
        read_level(&level)?;
        std::fs::rename(&tmp, saves.join(&folder))?;
        Ok(())
    })();
    if result.is_err() {
        let _ = std::fs::remove_dir_all(&tmp);
    }
    result.map(|()| folder)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A minimal gzipped level.dat: { Data: { LevelName: "My World", LastPlayed: 42L,
    /// Player: { x: [1,2] }, Version: 3 } }
    fn level_dat() -> Vec<u8> {
        let mut b = vec![10, 0, 0];
        let s = |b: &mut Vec<u8>, t: &str| {
            b.extend((t.len() as u16).to_be_bytes());
            b.extend(t.as_bytes());
        };
        b.push(10);
        s(&mut b, "Data");
        b.push(10);
        s(&mut b, "Player");
        b.push(9);
        s(&mut b, "x");
        b.push(3);
        b.extend(2i32.to_be_bytes());
        b.extend(1i32.to_be_bytes());
        b.extend(2i32.to_be_bytes());
        b.push(0);
        b.push(8);
        s(&mut b, "LevelName");
        s(&mut b, "My World");
        b.push(4);
        s(&mut b, "LastPlayed");
        b.extend(42i64.to_be_bytes());
        b.push(3);
        s(&mut b, "Version");
        b.extend(3i32.to_be_bytes());
        b.push(0);
        b.push(0);
        let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        gz.write_all(&b).unwrap();
        gz.finish().unwrap()
    }

    fn game_dir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("swoop-gamefiles-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn reads_level_dat() {
        let l = read_level(&level_dat()).unwrap();
        assert_eq!(
            l,
            Level {
                name: Some("My World".into()),
                last_played: Some(42),
                ..Level::default()
            }
        );
        assert!(read_level(b"not gzip").is_err());
    }

    const L189: &[u8] = include_bytes!("gamefiles/testdata/level-1.8.9.dat");
    const L1165: &[u8] = include_bytes!("gamefiles/testdata/level-1.16.5.dat");
    const L2641: &[u8] = include_bytes!("gamefiles/testdata/level-26.4.1.dat");
    const WGS2641: &[u8] = include_bytes!("gamefiles/testdata/world_gen_settings-26.4.1.dat");

    /// Real level.dat files written by 1.8.9, 1.16.5 and 26.4.1 (vanilla servers, seed
    /// 424242, creative), laid out as worlds.
    fn real_worlds(tag: &str) -> PathBuf {
        let g = game_dir(tag);
        for (folder, level) in [("old", L189), ("mid", L1165), ("new", L2641)] {
            let w = g.join("saves").join(folder);
            std::fs::create_dir_all(w.join("data/minecraft")).unwrap();
            std::fs::write(w.join("level.dat"), level).unwrap();
        }
        std::fs::write(
            g.join("saves/new/data/minecraft/world_gen_settings.dat"),
            WGS2641,
        )
        .unwrap();
        g
    }

    #[test]
    fn real_worlds_show_seed_mode_and_version() {
        let g = real_worlds("real");
        let mut list = worlds(&g);
        list.sort_by(|a, b| a.folder.cmp(&b.folder));
        type Row<'a> = (
            &'a str,
            &'a str,
            Option<&'a str>,
            Option<&'a str>,
            Option<&'a str>,
        );
        let got: Vec<Row> = list
            .iter()
            .map(|w| {
                (
                    w.folder.as_str(),
                    w.name.as_str(),
                    w.seed.as_deref(),
                    w.game_mode.as_deref(),
                    w.version.as_deref(),
                )
            })
            .collect();
        assert_eq!(
            got,
            [
                (
                    "mid",
                    "Fixture World",
                    Some("424242"),
                    Some("creative"),
                    Some("1.16.5")
                ),
                (
                    "new",
                    "Fixture World",
                    Some("424242"),
                    Some("creative"),
                    Some("26.4.1")
                ),
                (
                    "old",
                    "Fixture World",
                    Some("424242"),
                    Some("creative"),
                    None
                ),
            ]
        );
        let _ = std::fs::remove_dir_all(&g);
    }

    #[test]
    fn renaming_changes_only_the_name() {
        let g = real_worlds("rename");
        for (folder, original) in [("old", L189), ("mid", L1165), ("new", L2641)] {
            rename_world(&g, folder, "  Ünïcode \u{1F30D} base  ").unwrap();
            let after = std::fs::read(g.join("saves").join(folder).join("level.dat")).unwrap();
            assert_eq!(
                read_level(&after).unwrap().name.as_deref(),
                Some("Ünïcode \u{1F30D} base")
            );
            // Put the old name back: the file is the same as the game wrote it.
            rename_world(&g, folder, "Fixture World").unwrap();
            let back = crate::nbt::read(
                &std::fs::read(g.join("saves").join(folder).join("level.dat")).unwrap(),
            )
            .unwrap();
            assert_eq!(back, crate::nbt::read(original).unwrap());
        }
        assert!(rename_world(&g, "old", "   ").is_err());
        assert!(rename_world(&g, "../old", "x").is_err());
        let _ = std::fs::remove_dir_all(&g);
    }

    fn zip_of(path: &Path, entries: &[(&str, &[u8])]) {
        let mut z = zip::ZipWriter::new(std::fs::File::create(path).unwrap());
        let opts = zip::write::SimpleFileOptions::default();
        for (name, bytes) in entries {
            if name.ends_with('/') {
                z.add_directory(*name, opts).unwrap();
            } else {
                z.start_file(*name, opts).unwrap();
                z.write_all(bytes).unwrap();
            }
        }
        z.finish().unwrap();
    }

    #[test]
    fn export_then_import_a_world() {
        let g = real_worlds("export");
        let out = g.join("out/new.zip");
        export_world(&g, "new", &out).unwrap();
        let other = game_dir("import-target");
        assert_eq!(import_world(&other, &out).unwrap(), "new");
        assert_eq!(import_world(&other, &out).unwrap(), "new (2)");
        assert!(
            other
                .join("saves/new (2)/data/minecraft/world_gen_settings.dat")
                .is_file()
        );
        assert_eq!(
            worlds(&other)[0].seed.as_deref(),
            Some("424242"),
            "seed from the 26.x side file"
        );
        let _ = std::fs::remove_dir_all(&g);
        let _ = std::fs::remove_dir_all(&other);
    }

    #[test]
    fn import_finds_the_world_and_refuses_unsafe_zips() {
        let g = game_dir("import");
        std::fs::create_dir_all(&g).unwrap();
        // level.dat at the root, named after the zip; __MACOSX and session.lock skipped.
        let flat = g.join("My Base.zip");
        zip_of(
            &flat,
            &[
                ("level.dat", L1165),
                ("region/r.0.0.mca", b"r"),
                ("session.lock", b"x"),
                ("__MACOSX/._level.dat", b"junk"),
            ],
        );
        assert_eq!(import_world(&g, &flat).unwrap(), "My Base");
        assert!(g.join("saves/My Base/region/r.0.0.mca").is_file());
        assert!(!g.join("saves/My Base/session.lock").exists());
        assert!(!g.join("saves/My Base/__MACOSX").exists());

        // Nested: the shallowest level.dat wins; its folder names the world.
        let nested = g.join("download.zip");
        zip_of(
            &nested,
            &[
                ("wrap/Skyblock/level.dat", L189),
                ("wrap/Skyblock/backup/level.dat", L189),
                ("wrap/readme.txt", b"hi"),
            ],
        );
        assert_eq!(import_world(&g, &nested).unwrap(), "Skyblock");
        assert!(g.join("saves/Skyblock/backup/level.dat").is_file());
        assert!(!g.join("saves/Skyblock/readme.txt").exists());

        for (name, entries) in [
            (
                "slip.zip",
                vec![("w/level.dat", L189), ("w/../../evil.txt", b"x".as_slice())],
            ),
            ("abs.zip", vec![("level.dat", L189), ("/etc/evil", b"x")]),
            ("none.zip", vec![("readme.txt", b"x".as_slice())]),
            ("notnbt.zip", vec![("level.dat", b"nope".as_slice())]),
        ] {
            let p = g.join(name);
            zip_of(&p, &entries);
            assert!(import_world(&g, &p).is_err(), "{name}");
        }
        assert!(!g.join("evil.txt").exists());
        assert!(import_world(&g, &g.join("missing.zip")).is_err());
        // Nothing half-unpacked is left behind.
        let names: Vec<String> = std::fs::read_dir(g.join("saves"))
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert!(names.iter().all(|n| !n.starts_with('.')), "{names:?}");
        let _ = std::fs::remove_dir_all(&g);
    }

    #[test]
    fn jvm_crash_logs_are_listed_and_read() {
        let g = game_dir("hserr");
        std::fs::create_dir_all(&g).unwrap();
        std::fs::write(g.join("hs_err_pid42.log"), "# SIGSEGV\n").unwrap();
        std::fs::write(g.join("options.txt"), "x").unwrap();
        let l = logs(&g);
        assert_eq!(l.len(), 1);
        assert_eq!(l[0].file, "hs_err_pid42.log");
        assert!(l[0].crash);
        assert_eq!(
            read_log(&g, "hs_err_pid42.log", 100).unwrap(),
            "# SIGSEGV\n"
        );
        assert!(read_log(&g, "options.txt", 100).is_err());
        assert!(read_crash(&g, "hs_err_pid42.log").is_ok());
        let _ = std::fs::remove_dir_all(&g);
    }

    #[test]
    fn worlds_backup_copy_delete() {
        let a = game_dir("a");
        let b = game_dir("b");
        let w = a.join("saves/world1");
        std::fs::create_dir_all(w.join("datapacks")).unwrap();
        std::fs::write(w.join("level.dat"), level_dat()).unwrap();
        std::fs::write(w.join("session.lock"), b"lock").unwrap();
        std::fs::write(w.join("datapacks/pack.zip"), b"zip").unwrap();
        std::fs::create_dir_all(a.join("saves/not-a-world")).unwrap();

        let list = worlds(&a);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].name, "My World");
        assert_eq!(list[0].folder, "world1");
        assert_eq!(list[0].datapacks, 1);
        assert_eq!(datapacks(&a, "world1").unwrap()[0].file, "pack.zip");

        let zip = backup_world(&a, &a, "world1").unwrap();
        let mut archive = zip::ZipArchive::new(std::fs::File::open(&zip).unwrap()).unwrap();
        assert!(archive.by_name("world1/level.dat").is_ok());
        assert!(archive.by_name("world1/session.lock").is_err());

        assert_eq!(copy_world(&a, "world1", &b).unwrap(), "world1");
        assert_eq!(copy_world(&a, "world1", &b).unwrap(), "world1 (2)");
        assert!(b.join("saves/world1/level.dat").is_file());
        assert!(!b.join("saves/world1/session.lock").exists());

        assert!(delete_world(&a, "../b").is_err());
        assert!(delete_world(&a, "not-a-world").is_err());
        delete_world(&a, "world1").unwrap();
        assert!(worlds(&a).is_empty());
        let _ = std::fs::remove_dir_all(&a);
        let _ = std::fs::remove_dir_all(&b);
    }

    #[test]
    fn logs_and_screenshots() {
        let g = game_dir("logs");
        std::fs::create_dir_all(g.join("logs")).unwrap();
        std::fs::create_dir_all(g.join("crash-reports")).unwrap();
        std::fs::create_dir_all(g.join("screenshots")).unwrap();
        std::fs::write(g.join("logs/latest.log"), "a\nb\nc\n").unwrap();
        let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        gz.write_all(b"old log").unwrap();
        std::fs::write(g.join("logs/2026-12-01-1.log.gz"), gz.finish().unwrap()).unwrap();
        std::fs::write(g.join("crash-reports/crash-1.txt"), "boom").unwrap();
        std::fs::write(g.join("screenshots/a.png"), b"png").unwrap();

        let l = logs(&g);
        assert_eq!(l.len(), 3);
        assert!(
            l.iter()
                .any(|f| f.file == "crash-reports/crash-1.txt" && f.crash)
        );
        assert_eq!(
            read_log(&g, "logs/2026-12-01-1.log.gz", 1000).unwrap(),
            "old log"
        );
        assert_eq!(read_log(&g, "logs/latest.log", 2).unwrap(), "c\n");
        assert!(read_log(&g, "../etc/passwd", 10).is_err());
        assert!(read_log(&g, "logs/../../x", 10).is_err());

        assert_eq!(screenshots(&g).len(), 1);
        assert!(delete_screenshot(&g, "../logs/latest.log").is_err());
        delete_screenshot(&g, "a.png").unwrap();
        assert!(screenshots(&g).is_empty());
        let _ = std::fs::remove_dir_all(&g);
    }

    #[test]
    fn dates() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(20_804), (2026, 12, 17));
    }
}
