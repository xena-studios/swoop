//! The Java manager: Swoop's own runtimes (java.rs installs them), Javas already on the
//! computer, and checking that a `java` binary really runs.

use crate::Dirs;
use anyhow::{Context, Result, bail};
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct JavaInfo {
    pub path: String,
    /// 8, 17, 21…
    pub major: u32,
    /// "1.8.0_514", "21.0.5"
    pub version: String,
    pub vendor: String,
    /// "aarch64", "x86_64"
    pub arch: String,
    /// Installed and managed by Swoop (removable from Settings).
    pub managed: bool,
}

/// Run `java` and read what it is. Fails with a plain message when it doesn't run.
pub async fn inspect(path: &Path) -> Result<JavaInfo> {
    if !path.is_file() {
        bail!("{} doesn't exist", path.display());
    }
    let mut command = tokio::process::Command::new(path);
    command
        .args(["-XshowSettings:properties", "-version"])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());
    let output = crate::process::output(&mut command, std::time::Duration::from_secs(15)).await;
    let out = output
        .with_context(|| format!("{} didn't run", path.display()))?
        .context("Java took too long to answer")?;
    let text =
        String::from_utf8_lossy(&out.stderr).into_owned() + &String::from_utf8_lossy(&out.stdout);
    parse(&text, path)
}

/// Parse `-XshowSettings:properties -version` output.
pub fn parse(text: &str, path: &Path) -> Result<JavaInfo> {
    let prop = |key: &str| {
        text.lines().find_map(|l| {
            l.trim()
                .strip_prefix(key)?
                .trim_start()
                .strip_prefix('=')
                .map(|v| v.trim().to_string())
        })
    };
    let version = prop("java.version").context("this doesn't look like Java")?;
    Ok(JavaInfo {
        path: path.to_string_lossy().into_owned(),
        major: major_of(&version),
        vendor: prop("java.vendor").unwrap_or_default(),
        arch: prop("os.arch").map(normalize_arch).unwrap_or_default(),
        version,
        managed: false,
    })
}

/// "1.8.0_514" → 8, "17.0.9" → 17, "21" → 21.
pub fn major_of(version: &str) -> u32 {
    let mut parts = version.split(['.', '_', '-', '+']);
    match parts.next().and_then(|p| p.parse().ok()) {
        Some(1) => parts.next().and_then(|p| p.parse().ok()).unwrap_or(0),
        Some(n) => n,
        None => 0,
    }
}

fn normalize_arch(a: String) -> String {
    match a.as_str() {
        "amd64" => "x86_64".into(),
        "arm64" => "aarch64".into(),
        _ => a,
    }
}

/// Swoop's managed runtimes (`java/zulu-<major>`).
pub async fn managed(dirs: &Dirs) -> Vec<JavaInfo> {
    let mut out = Vec::new();
    for e in std::fs::read_dir(dirs.java())
        .into_iter()
        .flatten()
        .flatten()
    {
        let home = e.path();
        let Ok(rel) = std::fs::read_to_string(home.join(".swoop-java")) else {
            continue;
        };
        if let Ok(mut info) = inspect(&home.join(rel.trim())).await {
            info.managed = true;
            out.push(info);
        }
    }
    out.sort_by_key(|j| j.major);
    out
}

/// Remove a Swoop-managed runtime. It's downloaded again when a version needs it.
pub fn remove_managed(dirs: &Dirs, major: u32) -> Result<()> {
    let home = dirs.java().join(format!("zulu-{major}"));
    if !home.join(".swoop-java").exists() {
        bail!("Swoop hasn't installed Java {major}");
    }
    std::fs::remove_dir_all(home)?;
    Ok(())
}

/// Javas installed on this computer (not Swoop's), each checked by running it.
pub async fn detect() -> Vec<JavaInfo> {
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();
    for path in candidates() {
        let key = std::fs::canonicalize(&path).unwrap_or(path.clone());
        if !seen.insert(key) {
            continue;
        }
        if let Ok(info) = inspect(&path).await {
            out.push(info);
        }
    }
    out.sort_by(|a, b| a.major.cmp(&b.major).then(a.path.cmp(&b.path)));
    out
}

fn candidates() -> Vec<PathBuf> {
    let exe = if cfg!(windows) { "java.exe" } else { "java" };
    let mut homes: Vec<PathBuf> = Vec::new();
    if let Some(h) = std::env::var_os("JAVA_HOME") {
        homes.push(PathBuf::from(h));
    }
    let mut roots: Vec<PathBuf> = Vec::new();
    if cfg!(target_os = "macos") {
        roots.push("/Library/Java/JavaVirtualMachines".into());
        if let Some(h) = dirs::home_dir() {
            roots.push(h.join("Library/Java/JavaVirtualMachines"));
        }
        roots.push("/opt/homebrew/opt".into());
    } else if cfg!(windows) {
        for var in ["ProgramFiles", "ProgramFiles(x86)"] {
            if let Some(pf) = std::env::var_os(var) {
                let pf = PathBuf::from(pf);
                for vendor in [
                    "Java",
                    "Eclipse Adoptium",
                    "Zulu",
                    "Microsoft",
                    "BellSoft",
                    "Amazon Corretto",
                ] {
                    roots.push(pf.join(vendor));
                }
            }
        }
    } else {
        roots.extend([
            "/usr/lib/jvm".into(),
            "/usr/lib64/jvm".into(),
            "/opt/java".into(),
        ]);
        if let Some(h) = dirs::home_dir() {
            roots.push(h.join(".sdkman/candidates/java"));
        }
    }
    for root in roots {
        for e in std::fs::read_dir(&root).into_iter().flatten().flatten() {
            let p = e.path();
            homes.push(p.join("Contents/Home"));
            homes.push(p.join("libexec/openjdk.jdk/Contents/Home"));
            homes.push(p);
        }
    }
    let mut out: Vec<PathBuf> = homes
        .into_iter()
        .map(|h| h.join("bin").join(exe))
        .filter(|p| p.is_file())
        .collect();
    // macOS's /usr/bin/java is a stub that asks to install Java when none is present.
    if !cfg!(target_os = "macos") {
        out.extend(which(exe));
    }
    out
}

fn which(exe: &str) -> Option<PathBuf> {
    std::env::split_paths(&std::env::var_os("PATH")?)
        .map(|d| d.join(exe))
        .find(|p| p.is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn majors() {
        assert_eq!(major_of("1.8.0_514"), 8);
        assert_eq!(major_of("17.0.9"), 17);
        assert_eq!(major_of("21"), 21);
        assert_eq!(major_of("25.0.1+8"), 25);
        assert_eq!(major_of("nonsense"), 0);
    }

    #[test]
    fn parsing_settings_output() {
        let text = "Property settings:\n    java.vendor = Azul Systems, Inc.\n    java.version = 1.8.0_514\n    os.arch = aarch64\n\nopenjdk version \"1.8.0_514\"\n";
        let info = parse(text, Path::new("/j/bin/java")).unwrap();
        assert_eq!(info.major, 8);
        assert_eq!(info.vendor, "Azul Systems, Inc.");
        assert_eq!(info.arch, "aarch64");
        assert!(parse("bash: java: command not found", Path::new("/x")).is_err());
    }

    #[tokio::test]
    async fn validation_rejects_non_java() {
        assert!(inspect(Path::new("/definitely/not/java")).await.is_err());
        if cfg!(unix) {
            // Runs, but isn't Java.
            assert!(inspect(Path::new("/bin/echo")).await.is_err());
        }
    }
}
