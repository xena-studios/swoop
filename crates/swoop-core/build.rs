//! Bundles into the crate:
//! - the cosmetics catalog and its textures (assets/cosmetics, docs/cosmetics.md). Both are
//!   optional: without the folder the launcher ships an empty catalog;
//! - Swoop's jars (src/compat), with what they share stored once (`bundle_jars`).

use std::collections::HashMap;
use std::fmt::Write as _;
use std::path::{Path, PathBuf};

fn main() {
    let manifest = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let out_dir = PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR"));
    bundle_jars(&manifest.join("src/compat"), &out_dir);
    let assets = manifest.join("../../assets");
    // SWOOP_COSMETICS_DIR points at another folder laid out the same way (checking a catalog
    // before it's committed, or the test fixture).
    println!("cargo:rerun-if-env-changed=SWOOP_COSMETICS_DIR");
    let root = match std::env::var_os("SWOOP_COSMETICS_DIR") {
        Some(dir) => {
            let dir = PathBuf::from(dir);
            println!("cargo:rerun-if-changed={}", dir.display());
            dir
        }
        None => assets.join("cosmetics"),
    };
    // The parent always exists, so this doesn't rerun every build while cosmetics/ is absent;
    // Cargo scans a directory's whole tree for changes.
    println!("cargo:rerun-if-changed={}", assets.display());

    let mut out = String::new();
    let catalog = root.join("catalog.json");
    if catalog.is_file() {
        writeln!(
            out,
            "pub const CATALOG: &str = include_str!({:?});",
            path(&catalog)
        )
        .unwrap();
    } else {
        out.push_str("pub const CATALOG: &str = \"\";\n");
    }

    let mut textures = Vec::new();
    collect_pngs(&root.join("textures"), &mut textures);
    textures.sort();
    out.push_str("pub static TEXTURES: &[(&str, &[u8])] = &[\n");
    for file in &textures {
        let rel = file
            .strip_prefix(&root)
            .expect("under assets/cosmetics")
            .components()
            .map(|c| c.as_os_str().to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join("/");
        writeln!(out, "    ({rel:?}, include_bytes!({:?})),", path(file)).unwrap();
    }
    out.push_str("];\n");

    std::fs::write(out_dir.join("cosmetics_bundle.rs"), out).expect("writing cosmetics_bundle.rs");
}

/// The jars for each Minecraft version and loader hold mostly the same files (fonts, shared
/// classes), 131 MB in all of which about 17 MB differs. Every jar is cut at its zip entries and
/// each distinct piece goes into `jars.bin` once; `jars.rs` has the ranges that, joined, are the
/// jar again byte for byte (`compat::Jar`), and a `jar!("<file>")` macro to name one.
fn bundle_jars(dir: &Path, out_dir: &Path) {
    println!("cargo:rerun-if-changed={}", dir.display());
    let mut files: Vec<PathBuf> = std::fs::read_dir(dir)
        .expect("src/compat")
        .map(|e| e.expect("src/compat").path())
        .filter(|p| p.extension().is_some_and(|e| e == "jar"))
        .collect();
    files.sort();

    let mut blob: Vec<u8> = Vec::new();
    let mut seen: HashMap<Vec<u8>, usize> = HashMap::new();
    let mut statics = String::new();
    let mut arms = String::new();
    for (n, file) in files.iter().enumerate() {
        let jar = std::fs::read(file).expect("reading a jar");
        let mut ranges: Vec<(usize, usize)> = Vec::new();
        let cuts = entry_offsets(&jar);
        for (i, &start) in cuts.iter().enumerate() {
            let piece = &jar[start..cuts.get(i + 1).copied().unwrap_or(jar.len())];
            let at = *seen.entry(piece.to_vec()).or_insert_with(|| {
                blob.extend_from_slice(piece);
                blob.len() - piece.len()
            });
            match ranges.last_mut() {
                Some(last) if last.1 == at => last.1 += piece.len(),
                _ => ranges.push((at, at + piece.len())),
            }
        }
        writeln!(statics, "static JAR_{n}: &[(u32, u32)] = &{ranges:?};").unwrap();
        let name = file.file_name().expect("a file").to_string_lossy();
        writeln!(arms, "    ({name:?}) => {{ Jar(JAR_{n}) }};").unwrap();
    }
    std::fs::write(out_dir.join("jars.bin"), blob).expect("writing jars.bin");
    std::fs::write(
        out_dir.join("jars.rs"),
        format!("{statics}macro_rules! jar {{\n{arms}}}\n"),
    )
    .expect("writing jars.rs");
}

/// Where to cut a jar: its start, each entry's local header and the central directory. A wrong
/// cut would only store more than needed: the pieces always add up to the whole file.
fn entry_offsets(jar: &[u8]) -> Vec<usize> {
    let u16_at = |i: usize| Some(u16::from_le_bytes(jar.get(i..i + 2)?.try_into().ok()?) as usize);
    let u32_at = |i: usize| Some(u32::from_le_bytes(jar.get(i..i + 4)?.try_into().ok()?) as usize);
    let mut cuts = vec![0];
    if let Some(end) = jar.windows(4).rposition(|w| w == b"PK\x05\x06") {
        let mut at = u32_at(end + 16).unwrap_or(jar.len());
        cuts.push(at);
        while jar.get(at..at + 4) == Some(b"PK\x01\x02") {
            let (Some(name), Some(extra), Some(comment), Some(local)) = (
                u16_at(at + 28),
                u16_at(at + 30),
                u16_at(at + 32),
                u32_at(at + 42),
            ) else {
                break;
            };
            cuts.push(local);
            at += 46 + name + extra + comment;
        }
    }
    cuts.retain(|&c| c < jar.len());
    cuts.sort_unstable();
    cuts.dedup();
    cuts
}

fn path(p: &Path) -> String {
    p.canonicalize()
        .unwrap_or_else(|_| p.to_path_buf())
        .to_string_lossy()
        .into_owned()
}

fn collect_pngs(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            collect_pngs(&p, out);
        } else if p.extension().is_some_and(|e| e.eq_ignore_ascii_case("png")) {
            out.push(p);
        }
    }
}
