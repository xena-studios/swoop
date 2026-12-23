//! Managed Java runtimes from Azul Zulu, which ships every major version
//! (8 to 25) for every OS and architecture, including Java 8 on Apple Silicon.

use crate::{Dirs, Event, Net, Reporter, os};
use anyhow::{Context, Result, bail};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::io::Read;
use std::path::{Path, PathBuf};

const AZUL_API: &str = "https://api.azul.com/metadata/v1/zulu/packages";

#[derive(Deserialize)]
struct Package {
    package_uuid: String,
    download_url: String,
    name: String,
}

#[derive(Deserialize)]
struct PackageDetails {
    sha256_hash: Option<String>,
}

/// Path to a `java` binary for `major`, installing it if needed.
pub async fn ensure(net: &Net, dirs: &Dirs, major: u32, report: &Reporter) -> Result<PathBuf> {
    let home = dirs.java().join(format!("zulu-{major}"));
    let marker = home.join(".swoop-java");
    if let Ok(rel) = std::fs::read_to_string(&marker) {
        let bin = home.join(rel.trim());
        if bin.is_file() {
            return Ok(bin);
        }
    }

    report(Event::Stage(format!("Downloading Java {major}")));
    let pkg = find_package(net, major).await?;
    let details: PackageDetails = net
        .json(&format!("{AZUL_API}/{}", pkg.package_uuid))
        .await?;
    // Nothing runs unchecked: a package Azul gives no hash for isn't installed.
    let want = details
        .sha256_hash
        .filter(|h| !h.trim().is_empty())
        .with_context(|| format!("Azul didn't give a checksum for {}", pkg.name))?;
    let bytes = net.bytes(&pkg.download_url).await?;
    let got = hex::encode(Sha256::digest(&bytes));
    if !got.eq_ignore_ascii_case(want.trim()) {
        bail!("Java download hash mismatch for {}", pkg.name);
    }

    report(Event::Stage(format!("Installing Java {major}")));
    // Its own folder: two installs of the same Java (two versions starting) don't collide.
    let staging = crate::net::unique_sibling(&dirs.java().join(format!("zulu-{major}")), "tmp");
    let _ = std::fs::remove_dir_all(&staging);
    std::fs::create_dir_all(&staging)?;
    let is_zip = pkg.name.ends_with(".zip");
    let dest = staging.clone();
    tokio::task::spawn_blocking(move || {
        if is_zip {
            unzip(&bytes, &dest)
        } else {
            untar_gz(&bytes, &dest)
        }
    })
    .await??;

    let bin = find_java_binary(&staging).context("no java binary in the downloaded runtime")?;
    let rel = bin.strip_prefix(&staging)?.to_path_buf();
    // Another install finished first: keep that one (a game may already use it).
    if let Ok(done) = std::fs::read_to_string(&marker)
        && home.join(done.trim()).is_file()
    {
        let _ = std::fs::remove_dir_all(&staging);
        return Ok(home.join(done.trim()));
    }
    let _ = std::fs::remove_dir_all(&home);
    std::fs::rename(&staging, &home)?;
    std::fs::write(&marker, rel.to_string_lossy().as_bytes())?;
    Ok(home.join(rel))
}

async fn find_package(net: &Net, major: u32) -> Result<Package> {
    let os = match os::current() {
        os::Os::Windows => "windows",
        os::Os::Mac => "macos",
        os::Os::Linux => "linux",
    };
    let arch = if os::is_arm64() { "aarch64" } else { "x64" };
    // Prefer a small JRE zip; fall back to a JDK or tarball where that's all there is.
    for (kind, archive) in [
        ("jre", "zip"),
        ("jre", "tar.gz"),
        ("jdk", "zip"),
        ("jdk", "tar.gz"),
    ] {
        let url = package_query(major, os, arch, kind, archive);
        let mut found: Vec<Package> = net.json(&url).await?;
        if !found.is_empty() {
            return Ok(found.remove(0));
        }
    }
    bail!("no Java {major} runtime available for {os}/{arch}")
}

/// Azul's package search. Plain builds only: without the filters, Linux answers with a
/// CRaC build (aarch64) or a musl one (x64 tarballs), and a musl Java doesn't start on
/// glibc distributions.
fn package_query(major: u32, os: &str, arch: &str, kind: &str, archive: &str) -> String {
    let libc = if os == "linux" {
        "&lib_c_type=glibc"
    } else {
        ""
    };
    format!(
        "{AZUL_API}/?java_version={major}&os={os}&arch={arch}&archive_type={archive}\
         &java_package_type={kind}&javafx_bundled=false&crac_supported=false{libc}\
         &latest=true&release_status=ga&availability_types=CA&page_size=1"
    )
}

fn find_java_binary(dir: &Path) -> Option<PathBuf> {
    let name = if os::current() == os::Os::Windows {
        "java.exe"
    } else {
        "java"
    };
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for entry in std::fs::read_dir(&d).ok()?.flatten() {
            let path = entry.path();
            let ft = entry.file_type().ok()?;
            if ft.is_dir() {
                stack.push(path);
            } else if ft.is_file()
                && path.file_name().is_some_and(|n| n == name)
                && path
                    .parent()
                    .and_then(|p| p.file_name())
                    .is_some_and(|n| n == "bin")
            {
                return Some(path);
            }
        }
    }
    None
}

fn unzip(bytes: &[u8], dest: &Path) -> Result<()> {
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(bytes))?;
    for i in 0..archive.len() {
        let mut file = archive.by_index(i)?;
        let Some(rel) = file.enclosed_name() else {
            continue;
        };
        let out = dest.join(rel);
        if file.is_dir() {
            std::fs::create_dir_all(&out)?;
            continue;
        }
        if let Some(parent) = out.parent() {
            std::fs::create_dir_all(parent)?;
        }
        #[cfg(unix)]
        if file.is_symlink() {
            let mut target = String::new();
            file.read_to_string(&mut target)?;
            let _ = std::fs::remove_file(&out);
            std::os::unix::fs::symlink(target, &out)?;
            continue;
        }
        let mut buf = Vec::with_capacity(file.size() as usize);
        file.read_to_end(&mut buf)?;
        std::fs::write(&out, &buf)?;
        #[cfg(unix)]
        if let Some(mode) = file.unix_mode() {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&out, std::fs::Permissions::from_mode(mode & 0o777))?;
        }
    }
    Ok(())
}

fn untar_gz(bytes: &[u8], dest: &Path) -> Result<()> {
    let gz = flate2::read::GzDecoder::new(bytes);
    tar::Archive::new(gz).unpack(dest)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn package_query_asks_for_plain_glibc_builds_on_linux() {
        let q = package_query(25, "linux", "aarch64", "jre", "tar.gz");
        assert!(q.contains("&crac_supported=false"), "{q}");
        assert!(q.contains("&lib_c_type=glibc"), "{q}");
        assert!(q.contains("java_version=25&os=linux&arch=aarch64&archive_type=tar.gz"));
        let q = package_query(8, "macos", "x64", "jre", "zip");
        assert!(
            q.contains("&crac_supported=false") && !q.contains("lib_c_type"),
            "{q}"
        );
    }
}
