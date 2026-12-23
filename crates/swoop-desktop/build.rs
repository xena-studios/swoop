use std::path::{Path, PathBuf};
use std::process::Command;

fn main() {
    // The target triple, for finding the dev copy of the `raptr` sidecar
    // (binaries/raptr-<triple>, as Tauri names sidecars).
    println!(
        "cargo:rustc-env=SWOOP_TARGET={}",
        std::env::var("TARGET").unwrap_or_default()
    );
    // The commit this build is from, shown in About and in problem reports (menu.rs reads it
    // with option_env!, so a build where it can't be found simply has none).
    if let Some(commit) = commit() {
        println!("cargo:rustc-env=SWOOP_COMMIT={commit}");
    }
    tauri_build::build()
}

/// SWOOP_COMMIT if it's set already, else `git rev-parse --short=10 HEAD`, else the first
/// characters of GITHUB_SHA (a CI build from a source archive).
fn commit() -> Option<String> {
    println!("cargo:rerun-if-env-changed=SWOOP_COMMIT");
    println!("cargo:rerun-if-env-changed=GITHUB_SHA");
    if let Some(c) = std::env::var("SWOOP_COMMIT")
        .ok()
        .filter(|c| !c.trim().is_empty())
    {
        return Some(c.trim().to_owned());
    }
    let dir = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").ok()?);
    if let Some(short) = git(&dir, &["rev-parse", "--short=10", "HEAD"]) {
        // Rebuild when HEAD moves: HEAD itself (a checkout), the branch it points at (a
        // commit) and packed-refs. --git-path finds them in worktrees too.
        let mut watched = vec!["HEAD".to_owned(), "packed-refs".to_owned()];
        if let Some(branch) = git(&dir, &["symbolic-ref", "-q", "HEAD"]) {
            watched.push(branch);
        }
        for name in watched {
            if let Some(path) = git(&dir, &["rev-parse", "--git-path", &name]) {
                let path = Path::new(&path);
                let path = if path.is_absolute() {
                    path.to_path_buf()
                } else {
                    dir.join(path)
                };
                if path.exists() {
                    println!("cargo:rerun-if-changed={}", path.display());
                }
            }
        }
        return Some(short);
    }
    std::env::var("GITHUB_SHA")
        .ok()
        .filter(|sha| sha.len() >= 10 && sha.bytes().all(|b| b.is_ascii_hexdigit()))
        .map(|sha| sha[..10].to_owned())
}

/// A git command's trimmed output, or None if git is missing or the command fails.
fn git(dir: &Path, args: &[&str]) -> Option<String> {
    let out = Command::new("git")
        .args(args)
        .current_dir(dir)
        .output()
        .ok()?;
    let text = String::from_utf8(out.stdout).ok()?.trim().to_owned();
    (out.status.success() && !text.is_empty()).then_some(text)
}
