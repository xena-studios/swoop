//! Bundles into the crate:
//! - the cosmetics catalog and its textures (assets/cosmetics, docs/cosmetics.md). Both are
//!   optional: without the folder the launcher ships an empty catalog;
//! - Swoop's jars (src/compat), with what they share stored once, and the table of which game
//!   versions and loader each is for (`bundle_jars`).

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

/// The game versions a jar runs on, where that's more than the version it's named after. A jar
/// that isn't here covers its own version only. Keyed by the jar's name without `swoop-core-`,
/// `swoop-` or `swoop-mixin-`: `<version>` (Fabric, Legacy Fabric and Quilt), `<version>-forge`
/// or `<version>-neoforge`. docs/legacy-versions.md and docs/modern-status.md say what each was
/// checked on.
const COVERS: &[(&str, &[&str])] = &[
    // Legacy Fabric's intermediary names for 1.8.2-1.8.8 match 1.8.9's for everything Swoop
    // uses. 1.8 and 1.8.1 share their own names, so they have their own build.
    (
        "1.8.9",
        &[
            "1.8.2", "1.8.3", "1.8.4", "1.8.5", "1.8.6", "1.8.7", "1.8.8", "1.8.9",
        ],
    ),
    ("1.8", &["1.8", "1.8.1"]),
    // Fabric.
    ("1.14.4", &["1.14", "1.14.1", "1.14.2", "1.14.3", "1.14.4"]),
    ("1.15.2", &["1.15", "1.15.1", "1.15.2"]),
    (
        "1.16.5",
        &["1.16", "1.16.1", "1.16.2", "1.16.3", "1.16.4", "1.16.5"],
    ),
    ("1.17.1", &["1.17", "1.17.1"]),
    ("1.18.2", &["1.18", "1.18.1", "1.18.2"]),
    ("1.19.2", &["1.19", "1.19.1", "1.19.2"]),
    ("1.20.1", &["1.20", "1.20.1"]),
    ("1.20.4", &["1.20.3", "1.20.4"]),
    ("1.20.6", &["1.20.5", "1.20.6"]),
    ("1.21.1", &["1.21", "1.21.1"]),
    ("1.21.3", &["1.21.2", "1.21.3"]),
    ("1.21.8", &["1.21.6", "1.21.7", "1.21.8"]),
    ("1.21.10", &["1.21.9", "1.21.10"]),
    ("26.1.2", &["26.1", "26.1.1", "26.1.2"]),
    ("26.4.1", &["26.4", "26.4.1"]),
    // Forge. Its builds of a legacy version's earlier releases have the same SRG names
    // (`forge_minecraft` in the build's gradle.properties). Forge 1.9 isn't covered: it moves
    // render sections by `BlockPos`, which the renderer's 1.9.4 hook doesn't find there.
    ("1.8.9-forge", &["1.8.8", "1.8.9"]),
    ("1.10.2-forge", &["1.10", "1.10.2"]),
    ("1.11.2-forge", &["1.11", "1.11.2"]),
    ("1.12.2-forge", &["1.12", "1.12.1", "1.12.2"]),
    ("1.14.4-forge", &["1.14.2", "1.14.3", "1.14.4"]),
    // Forge for 1.16.3 and 1.16.4 doesn't start on today's Java 8.
    ("1.16.5-forge", &["1.16.1", "1.16.2", "1.16.5"]),
    ("1.18.2-forge", &["1.18", "1.18.1", "1.18.2"]),
    ("1.19.2-forge", &["1.19", "1.19.1", "1.19.2"]),
    ("1.20.1-forge", &["1.20", "1.20.1"]),
    ("1.20.4-forge", &["1.20.3", "1.20.4"]),
    ("1.21.1-forge", &["1.21", "1.21.1"]),
    ("1.21.8-forge", &["1.21.6", "1.21.7", "1.21.8"]),
    ("1.21.10-forge", &["1.21.9", "1.21.10"]),
    ("26.1.2-forge", &["26.1", "26.1.1", "26.1.2"]),
    ("26.4.1-forge", &["26.4", "26.4.1"]),
    // NeoForge. 26.1, 26.1.1, 1.21.6 and 1.20.3 have only betas the jars don't run on.
    ("1.20.6-neoforge", &["1.20.5", "1.20.6"]),
    ("1.21.1-neoforge", &["1.21", "1.21.1"]),
    ("1.21.3-neoforge", &["1.21.2", "1.21.3"]),
    ("1.21.8-neoforge", &["1.21.7", "1.21.8"]),
    ("1.21.10-neoforge", &["1.21.9", "1.21.10"]),
    ("26.4-neoforge", &["26.4", "26.4.1"]),
];

/// The jars for each Minecraft version and loader hold mostly the same files (fonts, shared
/// classes), 131 MB in all of which about 17 MB differs. Every jar is cut at its zip entries and
/// each distinct piece goes into `jars.bin` once; `jars.rs` has the ranges that, joined, are the
/// jar again byte for byte (`compat::Jar`), and the table of what each jar is for
/// (`compat::MODS`), worked out from its name.
fn bundle_jars(dir: &Path, out_dir: &Path) {
    println!("cargo:rerun-if-changed={}", dir.display());
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .expect("src/compat")
        .map(|e| e.expect("src/compat").file_name())
        .filter_map(|n| n.to_str()?.strip_suffix(".jar").map(String::from))
        .collect();
    names.sort_by_key(|n| (node(n).to_string(), part(n)));
    for (covered, _) in COVERS {
        assert!(
            names.iter().any(|n| node(n) == *covered),
            "COVERS lists {covered}, which has no jar in src/compat"
        );
    }

    let mut blob: Vec<u8> = Vec::new();
    let mut seen: HashMap<Vec<u8>, usize> = HashMap::new();
    let mut statics = String::new();
    let mut rows = String::new();
    for (n, name) in names.iter().enumerate() {
        let jar = std::fs::read(dir.join(format!("{name}.jar"))).expect("reading a jar");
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
        rows.push_str(&row(name, n));
    }
    std::fs::write(out_dir.join("jars.bin"), blob).expect("writing jars.bin");
    std::fs::write(
        out_dir.join("jars.rs"),
        format!("{statics}static MODS: &[CompatMod] = &[\n{rows}];\n"),
    )
    .expect("writing jars.rs");
}

/// `swoop-core-1.20.1-forge` -> `1.20.1-forge`: the version and loader a jar was built for.
fn node(name: &str) -> &str {
    ["swoop-core-", "swoop-mixin-", "swoop-"]
        .iter()
        .find_map(|p| name.strip_prefix(p))
        .unwrap_or_else(|| panic!("src/compat/{name}.jar isn't named like one of Swoop's jars"))
}

/// The `compat::Part` a jar is. In load order: Core, Swoop, then the Mixin loader.
fn part(name: &str) -> (u8, &'static str) {
    if name.starts_with("swoop-core-") || name == "swoop-agent" {
        (0, "Core")
    } else if name.starts_with("swoop-mixin-") {
        (2, "MixinLoader")
    } else {
        (1, "Full")
    }
}

/// One `CompatMod` for `compat::MODS`. Its `file`, the name on the player's disk, ends in
/// Swoop's version.
fn row(name: &str, n: usize) -> String {
    let version = std::env::var("CARGO_PKG_VERSION").expect("CARGO_PKG_VERSION");
    let part = part(name).1;
    let node = node(name);
    let (when, kind) = if node == "agent" {
        // On macOS, for the versions whose LWJGL is swapped for an arm64 one. 1.13-1.16: skips
        // glfwSetWindowIcon, which crashes them. Up to 1.5.2: a window of their own instead of
        // a Java one, where red and blue come out swapped. An agent, so Forge gets it too.
        (
            "When::Replaced(&[\"org.lwjgl:lwjgl-glfw\", \"org.lwjgl.lwjgl:lwjgl\"])".to_string(),
            "Kind::Agent",
        )
    } else {
        let (game, kind) = if let Some(game) = node.strip_suffix("-neoforge") {
            (game, "Kind::ModsFolder(Loader::NeoForge)")
        } else if let Some(game) = node.strip_suffix("-forge") {
            (game, "Kind::ModsFolder(Loader::Forge)")
        } else {
            (node, "Kind::FabricMod")
        };
        assert!(
            game.split('.').all(|p| p.parse::<u32>().is_ok()),
            "src/compat/{name}.jar isn't named after a game version"
        );
        let own = [game];
        let games = COVERS
            .iter()
            .find(|(covered, _)| *covered == node)
            .map_or(&own[..], |(_, games)| *games);
        (format!("When::Games(&{games:?})"), kind)
    };
    // The legacy Forge jars' names start with `zz-`: FML loads `mods/` in name order and the
    // first jar with Mixin's classes decides which Mixin runs, so another mod's Mixin
    // (MixinBooter's, UniMixins', GTNH Mixins') goes first, and Swoop's tweakers register with
    // whichever runs (docs/legacy-versions.md, "The bundled Mixin").
    let legacy_forge = node.strip_suffix("-forge").is_some_and(|game| {
        let mut parts = game.split('.').map(|p| p.parse::<u32>().unwrap_or(0));
        parts.next() == Some(1) && parts.next().is_some_and(|minor| minor <= 12)
    });
    let zz = if legacy_forge { "zz-" } else { "" };
    format!(
        "    CompatMod {{ file: \"{zz}{name}-{version}.jar\", jar: Jar(JAR_{n}), when: {when}, \
         kind: {kind}, part: Part::{part} }},\n"
    )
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
