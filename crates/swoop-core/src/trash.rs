//! Deleting by moving to the system's bin: the Trash on macOS, the Recycle Bin on Windows and
//! the freedesktop.org Trash on Linux, so an instance, world or screenshot deleted by mistake
//! can be put back. Each needs no crate: Foundation on macOS, the shell's own recycler on
//! Windows, and the Trash spec (a move and a small info file) on Linux.

use std::path::Path;

/// Moves `path` (a file or a folder) to the bin.
pub fn trash(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Err(format!("{} isn't there any more", path.display()));
    }
    imp::trash(path)
}

#[cfg(target_os = "macos")]
mod imp {
    use objc2_foundation::{NSFileManager, NSString, NSURL};
    use std::path::Path;

    pub(super) fn trash(path: &Path) -> Result<(), String> {
        let url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
        NSFileManager::defaultManager()
            .trashItemAtURL_resultingItemURL_error(&url, None)
            .map_err(|e| {
                format!(
                    "couldn't move it to the Trash: {}",
                    e.localizedDescription()
                )
            })
    }
}

#[cfg(windows)]
mod imp {
    use std::os::windows::process::CommandExt;
    use std::path::Path;
    use std::process::Command;

    /// No console window flashing up for the PowerShell call.
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    /// .NET's FileSystem knows the Recycle Bin; the path travels in the environment so it
    /// needs no quoting.
    pub(super) fn trash(path: &Path) -> Result<(), String> {
        let kind = if path.is_dir() {
            "DeleteDirectory"
        } else {
            "DeleteFile"
        };
        let script = format!(
            "Add-Type -AssemblyName Microsoft.VisualBasic; \
             [Microsoft.VisualBasic.FileIO.FileSystem]::{kind}($env:SWOOP_TRASH, 'OnlyErrorDialogs', 'SendToRecycleBin')"
        );
        let out = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .env("SWOOP_TRASH", path)
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("couldn't move it to the Recycle Bin: {e}"))?;
        if out.status.success() && !path.exists() {
            Ok(())
        } else {
            Err(format!(
                "couldn't move it to the Recycle Bin: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ))
        }
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
mod imp {
    use std::path::{Path, PathBuf};

    /// The home Trash: `$XDG_DATA_HOME/Trash`, else `~/.local/share/Trash`.
    fn home_trash() -> Option<PathBuf> {
        if let Some(d) = std::env::var_os("XDG_DATA_HOME").filter(|d| !d.is_empty()) {
            return Some(PathBuf::from(d).join("Trash"));
        }
        let home = std::env::var_os("HOME")?;
        Some(PathBuf::from(home).join(".local/share/Trash"))
    }

    pub(super) fn trash(path: &Path) -> Result<(), String> {
        let bin = home_trash().ok_or("couldn't find the Trash folder")?;
        super::move_to(path, &bin, std::time::SystemTime::now())
            .map_err(|e| format!("couldn't move it to the Trash: {e}"))
    }
}

/// The freedesktop.org Trash spec: `files/<name>` holds the item and `info/<name>.trashinfo`
/// says where it came from and when. Linux uses it; the tests run it everywhere.
#[cfg_attr(any(target_os = "macos", windows), allow(dead_code))]
fn move_to(path: &Path, bin: &Path, now: std::time::SystemTime) -> std::io::Result<()> {
    use std::io::Write;
    let files = bin.join("files");
    let info = bin.join("info");
    std::fs::create_dir_all(&files)?;
    std::fs::create_dir_all(&info)?;
    let abs = std::path::absolute(path)?;
    let base = abs
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "item".into());
    // The info file is made first and exclusively: that reserves the name.
    let mut n = 1;
    let (name, mut file) = loop {
        let name = if n == 1 {
            base.clone()
        } else {
            format!("{base}.{n}")
        };
        match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(info.join(format!("{name}.trashinfo")))
        {
            Ok(f) if !files.join(&name).exists() => break (name, f),
            Ok(_) => {
                let _ = std::fs::remove_file(info.join(format!("{name}.trashinfo")));
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
            Err(e) => return Err(e),
        }
        n += 1;
    };
    let secs = now
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    write!(
        file,
        "[Trash Info]\nPath={}\nDeletionDate={}\n",
        percent_encode(&abs.to_string_lossy()),
        timestamp(secs)
    )?;
    drop(file);
    if let Err(e) = std::fs::rename(&abs, files.join(&name)) {
        let _ = std::fs::remove_file(info.join(format!("{name}.trashinfo")));
        return Err(e);
    }
    Ok(())
}

/// Percent-encodes a path as the spec asks (RFC 2396 escaping, `/` kept).
#[cfg_attr(any(target_os = "macos", windows), allow(dead_code))]
fn percent_encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || b"/-_.!~*'()".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// `YYYY-MM-DDThh:mm:ss` for Unix seconds (UTC).
#[cfg_attr(any(target_os = "macos", windows), allow(dead_code))]
fn timestamp(secs: u64) -> String {
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    // Howard Hinnant's days-to-civil.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!(
        "{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("swoop-trash-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn timestamps() {
        assert_eq!(timestamp(0), "1970-01-01T00:00:00");
        assert_eq!(timestamp(951_782_400), "2000-02-29T00:00:00");
        assert_eq!(timestamp(1_797_552_661), "2026-12-18T00:11:01");
    }

    #[test]
    fn encodes_paths() {
        assert_eq!(percent_encode("/home/a b/Wörld"), "/home/a%20b/W%C3%B6rld");
    }

    #[test]
    fn moves_into_a_freedesktop_bin_and_keeps_both_of_two_names() {
        let root = temp("spec");
        let bin = root.join("Trash");
        for _ in 0..2 {
            let world = root.join("My World");
            std::fs::create_dir_all(&world).unwrap();
            std::fs::write(world.join("level.dat"), b"x").unwrap();
            move_to(&world, &bin, std::time::UNIX_EPOCH).unwrap();
            assert!(!world.exists());
        }
        assert!(bin.join("files/My World/level.dat").is_file());
        assert!(bin.join("files/My World.2/level.dat").is_file());
        let info = std::fs::read_to_string(bin.join("info/My World.trashinfo")).unwrap();
        assert!(info.starts_with("[Trash Info]\nPath="));
        assert!(info.contains("My%20World\n"));
        assert!(info.contains("DeletionDate=1970-01-01T00:00:00"));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_missing_item_is_an_error() {
        let root = temp("missing");
        assert!(trash(&root.join("gone")).is_err());
        let _ = std::fs::remove_dir_all(&root);
    }
}
