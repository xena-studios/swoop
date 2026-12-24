//! Managed Java runtimes from Azul Zulu, which ships every major version
//! (8 to 25) for every OS and architecture, including Java 8 on Apple Silicon.

use crate::net::{Part, Sum};
use crate::{Dirs, Event, Net, Reporter, os};
use anyhow::{Context, Result, bail};
use serde::Deserialize;
use std::fs::File;
use std::io::{BufReader, Read};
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
    ensure_from(AZUL_API, net, dirs, major, report).await
}

async fn ensure_from(
    api: &str,
    net: &Net,
    dirs: &Dirs,
    major: u32,
    report: &Reporter,
) -> Result<PathBuf> {
    let home = dirs.java().join(format!("zulu-{major}"));
    let marker = home.join(".swoop-java");
    if let Ok(rel) = std::fs::read_to_string(&marker) {
        let bin = home.join(rel.trim());
        if bin.is_file() {
            return Ok(bin);
        }
    }

    report(Event::Stage(format!("Downloading Java {major}")));
    let pkg = find_package(api, net, major).await?;
    let details: PackageDetails = net.json(&format!("{api}/{}", pkg.package_uuid)).await?;
    // Nothing runs unchecked: a package Azul gives no hash for isn't installed.
    let want = details
        .sha256_hash
        .filter(|h| !h.trim().is_empty())
        .with_context(|| format!("Azul didn't give a checksum for {}", pkg.name))?;
    let is_zip = pkg.name.ends_with(".zip");
    // Deleted once it's unpacked, or on the way out.
    let archive = Part(crate::net::unique_sibling(
        &dirs.java().join(format!("zulu-{major}")),
        "download",
    ));
    net.fetch(&pkg.download_url, &archive.0, Some(&Sum::Sha256(want)))
        .await
        .with_context(|| format!("downloading {}", pkg.name))?;

    report(Event::Stage(format!("Installing Java {major}")));
    // Its own folder: two installs of the same Java (two versions starting) don't collide.
    let staging = crate::net::unique_sibling(&dirs.java().join(format!("zulu-{major}")), "tmp");
    let _ = std::fs::remove_dir_all(&staging);
    std::fs::create_dir_all(&staging)?;
    // In one go: an install cancelled from here on still ends with Java in place, or nothing.
    tokio::task::spawn_blocking(move || {
        let done = put_in_place(&archive.0, is_zip, &staging, &home, &marker);
        // Already moved if it worked.
        let _ = std::fs::remove_dir_all(&staging);
        done
    })
    .await?
}

fn put_in_place(
    archive: &Path,
    is_zip: bool,
    staging: &Path,
    home: &Path,
    marker: &Path,
) -> Result<PathBuf> {
    if is_zip {
        unzip(archive, staging)?;
    } else {
        untar_gz(archive, staging)?;
    }
    let bin = find_java_binary(staging).context("no java binary in the downloaded runtime")?;
    let rel = bin.strip_prefix(staging)?.to_path_buf();
    // Another install finished first: keep that one (a game may already use it).
    if let Ok(done) = std::fs::read_to_string(marker)
        && home.join(done.trim()).is_file()
    {
        return Ok(home.join(done.trim()));
    }
    let _ = std::fs::remove_dir_all(home);
    std::fs::rename(staging, home)?;
    std::fs::write(marker, rel.to_string_lossy().as_bytes())?;
    Ok(home.join(rel))
}

async fn find_package(api: &str, net: &Net, major: u32) -> Result<Package> {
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
        let url = package_query(api, major, os, arch, kind, archive);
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
fn package_query(api: &str, major: u32, os: &str, arch: &str, kind: &str, archive: &str) -> String {
    let libc = if os == "linux" {
        "&lib_c_type=glibc"
    } else {
        ""
    };
    format!(
        "{api}/?java_version={major}&os={os}&arch={arch}&archive_type={archive}\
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

fn unzip(from: &Path, dest: &Path) -> Result<()> {
    let mut archive = zip::ZipArchive::new(BufReader::new(File::open(from)?))?;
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

fn untar_gz(from: &Path, dest: &Path) -> Result<()> {
    let gz = flate2::read::GzDecoder::new(BufReader::new(File::open(from)?));
    tar::Archive::new(gz).unpack(dest)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn package_query_asks_for_plain_glibc_builds_on_linux() {
        let q = package_query(AZUL_API, 25, "linux", "aarch64", "jre", "tar.gz");
        assert!(q.contains("&crac_supported=false"), "{q}");
        assert!(q.contains("&lib_c_type=glibc"), "{q}");
        assert!(q.contains("java_version=25&os=linux&arch=aarch64&archive_type=tar.gz"));
        let q = package_query(AZUL_API, 8, "macos", "x64", "jre", "zip");
        assert!(
            q.contains("&crac_supported=false") && !q.contains("lib_c_type"),
            "{q}"
        );
    }

    fn java_name() -> &'static str {
        if os::current() == os::Os::Windows {
            "java.exe"
        } else {
            "java"
        }
    }

    fn zip_of(files: &[(&str, &str)]) -> Vec<u8> {
        use std::io::Write;
        let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        for (name, text) in files {
            let opts = zip::write::SimpleFileOptions::default().unix_permissions(0o755);
            zip.start_file(*name, opts).unwrap();
            zip.write_all(text.as_bytes()).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    /// The whole way: ask Azul, download, check, unpack, and not again the next time.
    #[tokio::test]
    async fn installs_once_and_checks_the_hash() {
        use crate::net::tests::{Reply, serve, temp};
        use sha2::{Digest, Sha256};
        let root = temp("java-install");
        let dirs = Dirs { root: root.clone() };
        let bin = format!("zulu/bin/{}", java_name());
        let zip = zip_of(&[("zulu/lib/x", "x"), (&bin, "#!java"), ("../out", "no")]);
        let hash = hex::encode(Sha256::digest(&zip));
        let base = std::sync::Arc::new(std::sync::OnceLock::<String>::new());
        let at = base.clone();
        let (url, seen) = serve(move |path, _| match path {
            // Java 9's file isn't what Azul's hash says, and Java 10 has no hash.
            "/8" => Reply::new(200, format!(r#"{{"sha256_hash":"{hash}"}}"#)),
            "/9" => Reply::new(200, format!(r#"{{"sha256_hash":"{}"}}"#, "0".repeat(64))),
            "/10" => Reply::new(200, r#"{"sha256_hash":null}"#),
            "/file.zip" => Reply::new(200, zip.clone()),
            q => {
                let major = q.split("java_version=").nth(1).unwrap();
                let major = major.split('&').next().unwrap();
                let base = at.get().unwrap();
                Reply::new(
                    200,
                    format!(
                        r#"[{{"package_uuid":"{major}","download_url":"{base}/file.zip","name":"z.zip"}}]"#
                    ),
                )
            }
        })
        .await;
        base.set(url.clone()).unwrap();
        let net = Net::new().unwrap();
        let report: Reporter = std::sync::Arc::new(|_| {});

        let java = ensure_from(&url, &net, &dirs, 8, &report).await.unwrap();
        assert_eq!(std::fs::read(&java).unwrap(), b"#!java");
        assert!(java.starts_with(dirs.java().join("zulu-8")));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(&java).unwrap().permissions().mode();
            assert_eq!(mode & 0o111, 0o111, "runnable");
        }
        assert!(!dirs.java().join("out").exists() && !root.join("out").exists());
        let asked = seen.lock().unwrap().len();
        assert_eq!(
            ensure_from(&url, &net, &dirs, 8, &report).await.unwrap(),
            java
        );
        assert_eq!(seen.lock().unwrap().len(), asked, "already installed");

        for major in [9, 10] {
            let r = ensure_from(&url, &net, &dirs, major, &report).await;
            assert!(r.is_err(), "Java {major}");
        }
        // Only Java 8: no downloads or half-unpacked folders.
        let left: Vec<_> = std::fs::read_dir(dirs.java())
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(left, ["zulu-8"]);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn unpacks_tarballs() {
        let dir = crate::net::tests::temp("java-tar");
        let from = dir.join("j.tar.gz");
        let gz = flate2::write::GzEncoder::new(File::create(&from).unwrap(), Default::default());
        let mut tar = tar::Builder::new(gz);
        let mut head = tar::Header::new_gnu();
        head.set_size(4);
        head.set_mode(0o755);
        let name = format!("zulu/bin/{}", java_name());
        tar.append_data(&mut head, &name, &b"java"[..]).unwrap();
        tar.into_inner().unwrap().finish().unwrap();
        let out = dir.join("out");
        untar_gz(&from, &out).unwrap();
        assert_eq!(find_java_binary(&out), Some(out.join(name)));
        // A `java` outside `bin` isn't it.
        std::fs::remove_dir_all(out.join("zulu/bin")).unwrap();
        std::fs::write(out.join("zulu").join(java_name()), "x").unwrap();
        assert_eq!(find_java_binary(&out), None);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
