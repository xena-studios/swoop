//! Bundles the cosmetics catalog and its textures (assets/cosmetics, docs/cosmetics.md) into
//! the crate. Both are optional: without the folder the launcher ships an empty catalog.

use std::fmt::Write as _;
use std::path::{Path, PathBuf};

fn main() {
    let manifest = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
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

    let dest =
        PathBuf::from(std::env::var("OUT_DIR").expect("OUT_DIR")).join("cosmetics_bundle.rs");
    std::fs::write(dest, out).expect("writing cosmetics_bundle.rs");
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
