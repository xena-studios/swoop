//! The table as it was written by hand, to check the generated one against. Goes in the next
//! commit.

use super::{Kind, MODS, Part, When};
use crate::Loader;

struct Old {
    file: &'static str,
    jar: &'static str,
    when: When,
    kind: Kind,
    part: Part,
}

type Row = (String, Vec<u8>, String, Vec<&'static str>, String, String);

fn row(file: &str, jar: Vec<u8>, when: &When, kind: Kind, part: Part) -> Row {
    let (lib, mut games) = match when {
        When::Replaced(lib) => (lib.to_string(), Vec::new()),
        When::Games(g) => (String::new(), g.to_vec()),
    };
    games.sort();
    let kind = match kind {
        Kind::FabricMod => "fabric".to_string(),
        Kind::ModsFolder(l) => format!("mods {l:?}"),
        Kind::Agent => "agent".to_string(),
    };
    (file.into(), jar, lib, games, kind, format!("{part:?}"))
}

#[test]
fn generated_table_is_the_same() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/compat");
    let mut old: Vec<Row> = OLD
        .iter()
        .map(|m| {
            row(
                m.file,
                std::fs::read(dir.join(m.jar)).unwrap(),
                &m.when,
                m.kind,
                m.part,
            )
        })
        .collect();
    let mut new: Vec<Row> = MODS
        .iter()
        .map(|m| row(m.file, m.jar.bytes(), &m.when, m.kind, m.part))
        .collect();
    old.sort();
    new.sort();
    assert_eq!(old.len(), new.len());
    for (o, n) in old.iter().zip(&new) {
        assert!(
            o == n,
            "{} {:?} {} {} / {} {:?} {} {}",
            o.0,
            o.3,
            o.4,
            o.5,
            n.0,
            n.3,
            n.4,
            n.5
        );
    }
}

/// The 1.8.x releases the 1.8.9 Legacy Fabric jars run on.
const LEGACY_18: &[&str] = &[
    "1.8.2", "1.8.3", "1.8.4", "1.8.5", "1.8.6", "1.8.7", "1.8.8", "1.8.9",
];

/// 1.8 and 1.8.1, which share their names: the 1.8 jars (mods/swoop-1.8) run on both.
const LEGACY_180: &[&str] = &["1.8", "1.8.1"];

/// The Forge releases each legacy Forge build runs on: Forge's builds of a version's earlier
/// releases have the same SRG names (`forge_minecraft` in the build's gradle.properties). Forge
/// 1.9 isn't covered: it moves render sections by `BlockPos`, which the renderer's 1.9.4 hook
/// doesn't find there.
const FORGE_112: &[&str] = &["1.12", "1.12.1", "1.12.2"];
const FORGE_111: &[&str] = &["1.11", "1.11.2"];
const FORGE_110: &[&str] = &["1.10", "1.10.2"];

/// The Forge releases the 1.14.4 Forge jars run on (walked on each; docs/modern-status.md).
const FORGE_114: &[&str] = &["1.14.2", "1.14.3", "1.14.4"];

const OLD: &[Old] = &[
    // 1.8.9 (mods/swoop-1.8.9, Legacy Fabric) ships as the same two mods as modern versions:
    // Swoop Core (swoop_core: settings, Server API, the performance modules and the renderer;
    // safe in any modpack) and Swoop (swoop: HUD, menus, tweaks, pack), which needs Core.
    // Legacy Fabric's intermediary names for 1.8.2-1.8.8 match 1.8.9's for everything Swoop uses,
    // so the same jars run there (docs/legacy-versions.md).
    Old {
        file: "swoop-core-1.8.9-0.1.0.jar",
        jar: "swoop-core-1.8.9.jar",
        when: When::Games(LEGACY_18),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.8.9-0.1.0.jar",
        jar: "swoop-1.8.9.jar",
        when: When::Games(LEGACY_18),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    // 1.8 and 1.8.1: their own build (mods/swoop-1.8), the same three mods.
    Old {
        file: "swoop-core-1.8-0.1.0.jar",
        jar: "swoop-core-1.8.jar",
        when: When::Games(LEGACY_180),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.8-0.1.0.jar",
        jar: "swoop-1.8.jar",
        when: When::Games(LEGACY_180),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    // Other Legacy Fabric versions: the same three mods, built from the same sources for that
    // version (mods/swoop-<version>; docs/legacy-versions.md).
    Old {
        file: "swoop-core-1.12.2-0.1.0.jar",
        jar: "swoop-core-1.12.2.jar",
        when: When::Games(&["1.12.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.12.2-0.1.0.jar",
        jar: "swoop-1.12.2.jar",
        when: When::Games(&["1.12.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.11.2-0.1.0.jar",
        jar: "swoop-core-1.11.2.jar",
        when: When::Games(&["1.11.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.11.2-0.1.0.jar",
        jar: "swoop-1.11.2.jar",
        when: When::Games(&["1.11.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.10.2-0.1.0.jar",
        jar: "swoop-core-1.10.2.jar",
        when: When::Games(&["1.10.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.10.2-0.1.0.jar",
        jar: "swoop-1.10.2.jar",
        when: When::Games(&["1.10.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.9.4-0.1.0.jar",
        jar: "swoop-core-1.9.4.jar",
        when: When::Games(&["1.9.4"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.9.4-0.1.0.jar",
        jar: "swoop-1.9.4.jar",
        when: When::Games(&["1.9.4"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    // 1.7.10: its own build of both.
    Old {
        file: "swoop-core-1.7.10-0.1.0.jar",
        jar: "swoop-core-1.7.10.jar",
        when: When::Games(&["1.7.10"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.7.10-0.1.0.jar",
        jar: "swoop-1.7.10.jar",
        when: When::Games(&["1.7.10"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    // The Forge 1.8.9 build of the same two mods (mods/swoop-1.8.9/forge.gradle), copied into
    // `mods/`. Mixin is shaded in; each jar is a FML coremod-style tweaker that also loads as a mod.
    // The legacy Forge jars' names start with `zz-`: FML loads `mods/` in name order and the first
    // jar with Mixin's classes decides which Mixin runs, so another mod's Mixin (MixinBooter's,
    // UniMixins', GTNH Mixins') goes first, and Swoop's tweakers register with whichever runs
    // (docs/legacy-versions.md, "The bundled Mixin").
    Old {
        file: "zz-swoop-core-1.8.9-forge-0.1.0.jar",
        jar: "swoop-core-1.8.9-forge.jar",
        when: When::Games(&["1.8.9"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "zz-swoop-1.8.9-forge-0.1.0.jar",
        jar: "swoop-1.8.9-forge.jar",
        when: When::Games(&["1.8.9"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    // Forge 1.8 (11.14.4; Forge has no 1.8.1 build).
    Old {
        file: "zz-swoop-core-1.8-forge-0.1.0.jar",
        jar: "swoop-core-1.8-forge.jar",
        when: When::Games(&["1.8"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "zz-swoop-1.8-forge-0.1.0.jar",
        jar: "swoop-1.8-forge.jar",
        when: When::Games(&["1.8"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    // Forge builds of the other legacy versions (mods/swoop-<version>, same forge.gradle).
    // 1.12.2 shades Mixin 0.8.5, the others Mixin 0.7.11.
    Old {
        file: "zz-swoop-core-1.12.2-forge-0.1.0.jar",
        jar: "swoop-core-1.12.2-forge.jar",
        when: When::Games(FORGE_112),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "zz-swoop-1.12.2-forge-0.1.0.jar",
        jar: "swoop-1.12.2-forge.jar",
        when: When::Games(FORGE_112),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "zz-swoop-core-1.11.2-forge-0.1.0.jar",
        jar: "swoop-core-1.11.2-forge.jar",
        when: When::Games(FORGE_111),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "zz-swoop-1.11.2-forge-0.1.0.jar",
        jar: "swoop-1.11.2-forge.jar",
        when: When::Games(FORGE_111),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "zz-swoop-core-1.10.2-forge-0.1.0.jar",
        jar: "swoop-core-1.10.2-forge.jar",
        when: When::Games(FORGE_110),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "zz-swoop-1.10.2-forge-0.1.0.jar",
        jar: "swoop-1.10.2-forge.jar",
        when: When::Games(FORGE_110),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "zz-swoop-core-1.9.4-forge-0.1.0.jar",
        jar: "swoop-core-1.9.4-forge.jar",
        when: When::Games(&["1.9.4"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "zz-swoop-1.9.4-forge-0.1.0.jar",
        jar: "swoop-1.9.4-forge.jar",
        when: When::Games(&["1.9.4"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    // 1.7.10: Core comes without the performance modules here: Angelica and ArchaicFix in the
    // Swoop pack do their job better on Forge 1.7.10.
    Old {
        file: "zz-swoop-core-1.7.10-forge-0.1.0.jar",
        jar: "swoop-core-1.7.10-forge.jar",
        when: When::Games(&["1.7.10"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "zz-swoop-1.7.10-forge-0.1.0.jar",
        jar: "swoop-1.7.10-forge.jar",
        when: When::Games(&["1.7.10"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    // Modern versions (mods/modern, one Stonecutter build per version) ship as two mods:
    // Swoop Core (swoop_core: settings, Server API, cosmetics and the offline skin; safe in any
    // modpack) and Swoop (swoop: HUD, menus, tweaks, waypoints, Better F3, pack), which needs Core.
    Old {
        file: "swoop-core-26.4.1-0.1.0.jar",
        jar: "swoop-core-26.4.1.jar",
        when: When::Games(&["26.4", "26.4.1"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-26.4.1-0.1.0.jar",
        jar: "swoop-26.4.1.jar",
        when: When::Games(&["26.4", "26.4.1"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-26.3-0.1.0.jar",
        jar: "swoop-core-26.3.jar",
        when: When::Games(&["26.3"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-26.3-0.1.0.jar",
        jar: "swoop-26.3.jar",
        when: When::Games(&["26.3"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-26.2-0.1.0.jar",
        jar: "swoop-core-26.2.jar",
        when: When::Games(&["26.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-26.2-0.1.0.jar",
        jar: "swoop-26.2.jar",
        when: When::Games(&["26.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-26.1.2-0.1.0.jar",
        jar: "swoop-core-26.1.2.jar",
        when: When::Games(&["26.1", "26.1.1", "26.1.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-26.1.2-0.1.0.jar",
        jar: "swoop-26.1.2.jar",
        when: When::Games(&["26.1", "26.1.1", "26.1.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.11-0.1.0.jar",
        jar: "swoop-core-1.21.11.jar",
        when: When::Games(&["1.21.11"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.11-0.1.0.jar",
        jar: "swoop-1.21.11.jar",
        when: When::Games(&["1.21.11"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.10-0.1.0.jar",
        jar: "swoop-core-1.21.10.jar",
        when: When::Games(&["1.21.9", "1.21.10"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.10-0.1.0.jar",
        jar: "swoop-1.21.10.jar",
        when: When::Games(&["1.21.9", "1.21.10"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.8-0.1.0.jar",
        jar: "swoop-core-1.21.8.jar",
        when: When::Games(&["1.21.6", "1.21.7", "1.21.8"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.8-0.1.0.jar",
        jar: "swoop-1.21.8.jar",
        when: When::Games(&["1.21.6", "1.21.7", "1.21.8"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.5-0.1.0.jar",
        jar: "swoop-core-1.21.5.jar",
        when: When::Games(&["1.21.5"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.5-0.1.0.jar",
        jar: "swoop-1.21.5.jar",
        when: When::Games(&["1.21.5"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.4-0.1.0.jar",
        jar: "swoop-core-1.21.4.jar",
        when: When::Games(&["1.21.4"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.4-0.1.0.jar",
        jar: "swoop-1.21.4.jar",
        when: When::Games(&["1.21.4"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.3-0.1.0.jar",
        jar: "swoop-core-1.21.3.jar",
        when: When::Games(&["1.21.2", "1.21.3"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.3-0.1.0.jar",
        jar: "swoop-1.21.3.jar",
        when: When::Games(&["1.21.2", "1.21.3"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.1-0.1.0.jar",
        jar: "swoop-core-1.21.1.jar",
        when: When::Games(&["1.21", "1.21.1"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.1-0.1.0.jar",
        jar: "swoop-1.21.1.jar",
        when: When::Games(&["1.21", "1.21.1"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.6-0.1.0.jar",
        jar: "swoop-core-1.20.6.jar",
        when: When::Games(&["1.20.5", "1.20.6"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.6-0.1.0.jar",
        jar: "swoop-1.20.6.jar",
        when: When::Games(&["1.20.5", "1.20.6"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.4-0.1.0.jar",
        jar: "swoop-core-1.20.4.jar",
        when: When::Games(&["1.20.3", "1.20.4"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.4-0.1.0.jar",
        jar: "swoop-1.20.4.jar",
        when: When::Games(&["1.20.3", "1.20.4"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.2-0.1.0.jar",
        jar: "swoop-core-1.20.2.jar",
        when: When::Games(&["1.20.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.2-0.1.0.jar",
        jar: "swoop-1.20.2.jar",
        when: When::Games(&["1.20.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.1-0.1.0.jar",
        jar: "swoop-core-1.20.1.jar",
        when: When::Games(&["1.20", "1.20.1"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.1-0.1.0.jar",
        jar: "swoop-1.20.1.jar",
        when: When::Games(&["1.20", "1.20.1"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    // Older Fabric versions (mods/modern nodes below 1.20; docs/modern-status.md lists what
    // each covers and what it leaves out).
    Old {
        file: "swoop-core-1.19.4-0.1.0.jar",
        jar: "swoop-core-1.19.4.jar",
        when: When::Games(&["1.19.4"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.19.4-0.1.0.jar",
        jar: "swoop-1.19.4.jar",
        when: When::Games(&["1.19.4"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.19.3-0.1.0.jar",
        jar: "swoop-core-1.19.3.jar",
        when: When::Games(&["1.19.3"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.19.3-0.1.0.jar",
        jar: "swoop-1.19.3.jar",
        when: When::Games(&["1.19.3"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.19.2-0.1.0.jar",
        jar: "swoop-core-1.19.2.jar",
        when: When::Games(&["1.19", "1.19.1", "1.19.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.19.2-0.1.0.jar",
        jar: "swoop-1.19.2.jar",
        when: When::Games(&["1.19", "1.19.1", "1.19.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.18.2-0.1.0.jar",
        jar: "swoop-core-1.18.2.jar",
        when: When::Games(&["1.18", "1.18.1", "1.18.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.18.2-0.1.0.jar",
        jar: "swoop-1.18.2.jar",
        when: When::Games(&["1.18", "1.18.1", "1.18.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.17.1-0.1.0.jar",
        jar: "swoop-core-1.17.1.jar",
        when: When::Games(&["1.17", "1.17.1"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.17.1-0.1.0.jar",
        jar: "swoop-1.17.1.jar",
        when: When::Games(&["1.17", "1.17.1"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.16.5-0.1.0.jar",
        jar: "swoop-core-1.16.5.jar",
        when: When::Games(&["1.16", "1.16.1", "1.16.2", "1.16.3", "1.16.4", "1.16.5"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.16.5-0.1.0.jar",
        jar: "swoop-1.16.5.jar",
        when: When::Games(&["1.16", "1.16.1", "1.16.2", "1.16.3", "1.16.4", "1.16.5"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.15.2-0.1.0.jar",
        jar: "swoop-core-1.15.2.jar",
        when: When::Games(&["1.15", "1.15.1", "1.15.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.15.2-0.1.0.jar",
        jar: "swoop-1.15.2.jar",
        when: When::Games(&["1.15", "1.15.1", "1.15.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.14.4-0.1.0.jar",
        jar: "swoop-core-1.14.4.jar",
        when: When::Games(&["1.14", "1.14.1", "1.14.2", "1.14.3", "1.14.4"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.14.4-0.1.0.jar",
        jar: "swoop-1.14.4.jar",
        when: When::Games(&["1.14", "1.14.1", "1.14.2", "1.14.3", "1.14.4"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    // Legacy Fabric 1.13.2: the same node layout on Mojang-style names (docs/modern-status.md,
    // "Minecraft 1.13.2").
    Old {
        file: "swoop-core-1.13.2-0.1.0.jar",
        jar: "swoop-core-1.13.2.jar",
        when: When::Games(&["1.13.2"]),
        kind: Kind::FabricMod,
        part: Part::Core,
    },
    Old {
        file: "swoop-1.13.2-0.1.0.jar",
        jar: "swoop-1.13.2.jar",
        when: When::Games(&["1.13.2"]),
        kind: Kind::FabricMod,
        part: Part::Full,
    },
    // NeoForge and Forge builds of the same two mods (mods/modern), copied into `mods/`.
    Old {
        file: "swoop-core-26.4-neoforge-0.1.0.jar",
        jar: "swoop-core-26.4-neoforge.jar",
        when: When::Games(&["26.4", "26.4.1"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-26.4-neoforge-0.1.0.jar",
        jar: "swoop-26.4-neoforge.jar",
        when: When::Games(&["26.4", "26.4.1"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    // NeoForge 1.20.2-26.3: one build per NeoForge line, covering the versions it was walked on.
    Old {
        file: "swoop-core-26.3-neoforge-0.1.0.jar",
        jar: "swoop-core-26.3-neoforge.jar",
        when: When::Games(&["26.3"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-26.3-neoforge-0.1.0.jar",
        jar: "swoop-26.3-neoforge.jar",
        when: When::Games(&["26.3"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-26.2-neoforge-0.1.0.jar",
        jar: "swoop-core-26.2-neoforge.jar",
        when: When::Games(&["26.2"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-26.2-neoforge-0.1.0.jar",
        jar: "swoop-26.2-neoforge.jar",
        when: When::Games(&["26.2"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-26.1.2-neoforge-0.1.0.jar",
        jar: "swoop-core-26.1.2-neoforge.jar",
        when: When::Games(&["26.1.2"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-26.1.2-neoforge-0.1.0.jar",
        jar: "swoop-26.1.2-neoforge.jar",
        when: When::Games(&["26.1.2"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.11-neoforge-0.1.0.jar",
        jar: "swoop-core-1.21.11-neoforge.jar",
        when: When::Games(&["1.21.11"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.11-neoforge-0.1.0.jar",
        jar: "swoop-1.21.11-neoforge.jar",
        when: When::Games(&["1.21.11"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.10-neoforge-0.1.0.jar",
        jar: "swoop-core-1.21.10-neoforge.jar",
        when: When::Games(&["1.21.9", "1.21.10"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.10-neoforge-0.1.0.jar",
        jar: "swoop-1.21.10-neoforge.jar",
        when: When::Games(&["1.21.9", "1.21.10"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.8-neoforge-0.1.0.jar",
        jar: "swoop-core-1.21.8-neoforge.jar",
        when: When::Games(&["1.21.7", "1.21.8"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.8-neoforge-0.1.0.jar",
        jar: "swoop-1.21.8-neoforge.jar",
        when: When::Games(&["1.21.7", "1.21.8"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.5-neoforge-0.1.0.jar",
        jar: "swoop-core-1.21.5-neoforge.jar",
        when: When::Games(&["1.21.5"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.5-neoforge-0.1.0.jar",
        jar: "swoop-1.21.5-neoforge.jar",
        when: When::Games(&["1.21.5"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.4-neoforge-0.1.0.jar",
        jar: "swoop-core-1.21.4-neoforge.jar",
        when: When::Games(&["1.21.4"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.4-neoforge-0.1.0.jar",
        jar: "swoop-1.21.4-neoforge.jar",
        when: When::Games(&["1.21.4"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.3-neoforge-0.1.0.jar",
        jar: "swoop-core-1.21.3-neoforge.jar",
        when: When::Games(&["1.21.2", "1.21.3"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.3-neoforge-0.1.0.jar",
        jar: "swoop-1.21.3-neoforge.jar",
        when: When::Games(&["1.21.2", "1.21.3"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.1-neoforge-0.1.0.jar",
        jar: "swoop-core-1.21.1-neoforge.jar",
        when: When::Games(&["1.21", "1.21.1"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.1-neoforge-0.1.0.jar",
        jar: "swoop-1.21.1-neoforge.jar",
        when: When::Games(&["1.21", "1.21.1"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.6-neoforge-0.1.0.jar",
        jar: "swoop-core-1.20.6-neoforge.jar",
        when: When::Games(&["1.20.5", "1.20.6"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.6-neoforge-0.1.0.jar",
        jar: "swoop-1.20.6-neoforge.jar",
        when: When::Games(&["1.20.5", "1.20.6"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.4-neoforge-0.1.0.jar",
        jar: "swoop-core-1.20.4-neoforge.jar",
        when: When::Games(&["1.20.4"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.4-neoforge-0.1.0.jar",
        jar: "swoop-1.20.4-neoforge.jar",
        when: When::Games(&["1.20.4"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.2-neoforge-0.1.0.jar",
        jar: "swoop-core-1.20.2-neoforge.jar",
        when: When::Games(&["1.20.2"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.2-neoforge-0.1.0.jar",
        jar: "swoop-1.20.2-neoforge.jar",
        when: When::Games(&["1.20.2"]),
        kind: Kind::ModsFolder(Loader::NeoForge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.1-forge-0.1.0.jar",
        jar: "swoop-core-1.20.1-forge.jar",
        when: When::Games(&["1.20", "1.20.1"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.1-forge-0.1.0.jar",
        jar: "swoop-1.20.1-forge.jar",
        when: When::Games(&["1.20", "1.20.1"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    // Forge builds for other versions (mods/modern, docs/modern-status.md "Forge versions by node"),
    // copied into `mods/` like 1.20.1's.
    Old {
        file: "swoop-core-26.4.1-forge-0.1.0.jar",
        jar: "swoop-core-26.4.1-forge.jar",
        when: When::Games(&["26.4", "26.4.1"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-26.4.1-forge-0.1.0.jar",
        jar: "swoop-26.4.1-forge.jar",
        when: When::Games(&["26.4", "26.4.1"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-26.3-forge-0.1.0.jar",
        jar: "swoop-core-26.3-forge.jar",
        when: When::Games(&["26.3"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-26.3-forge-0.1.0.jar",
        jar: "swoop-26.3-forge.jar",
        when: When::Games(&["26.3"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-26.2-forge-0.1.0.jar",
        jar: "swoop-core-26.2-forge.jar",
        when: When::Games(&["26.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-26.2-forge-0.1.0.jar",
        jar: "swoop-26.2-forge.jar",
        when: When::Games(&["26.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-26.1.2-forge-0.1.0.jar",
        jar: "swoop-core-26.1.2-forge.jar",
        when: When::Games(&["26.1", "26.1.1", "26.1.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-26.1.2-forge-0.1.0.jar",
        jar: "swoop-26.1.2-forge.jar",
        when: When::Games(&["26.1", "26.1.1", "26.1.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.11-forge-0.1.0.jar",
        jar: "swoop-core-1.21.11-forge.jar",
        when: When::Games(&["1.21.11"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.11-forge-0.1.0.jar",
        jar: "swoop-1.21.11-forge.jar",
        when: When::Games(&["1.21.11"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.10-forge-0.1.0.jar",
        jar: "swoop-core-1.21.10-forge.jar",
        when: When::Games(&["1.21.9", "1.21.10"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.10-forge-0.1.0.jar",
        jar: "swoop-1.21.10-forge.jar",
        when: When::Games(&["1.21.9", "1.21.10"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.8-forge-0.1.0.jar",
        jar: "swoop-core-1.21.8-forge.jar",
        when: When::Games(&["1.21.6", "1.21.7", "1.21.8"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.8-forge-0.1.0.jar",
        jar: "swoop-1.21.8-forge.jar",
        when: When::Games(&["1.21.6", "1.21.7", "1.21.8"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.5-forge-0.1.0.jar",
        jar: "swoop-core-1.21.5-forge.jar",
        when: When::Games(&["1.21.5"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.5-forge-0.1.0.jar",
        jar: "swoop-1.21.5-forge.jar",
        when: When::Games(&["1.21.5"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.4-forge-0.1.0.jar",
        jar: "swoop-core-1.21.4-forge.jar",
        when: When::Games(&["1.21.4"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.4-forge-0.1.0.jar",
        jar: "swoop-1.21.4-forge.jar",
        when: When::Games(&["1.21.4"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.3-forge-0.1.0.jar",
        jar: "swoop-core-1.21.3-forge.jar",
        when: When::Games(&["1.21.3"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.3-forge-0.1.0.jar",
        jar: "swoop-1.21.3-forge.jar",
        when: When::Games(&["1.21.3"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.21.1-forge-0.1.0.jar",
        jar: "swoop-core-1.21.1-forge.jar",
        when: When::Games(&["1.21", "1.21.1"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.21.1-forge-0.1.0.jar",
        jar: "swoop-1.21.1-forge.jar",
        when: When::Games(&["1.21", "1.21.1"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.6-forge-0.1.0.jar",
        jar: "swoop-core-1.20.6-forge.jar",
        when: When::Games(&["1.20.6"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.6-forge-0.1.0.jar",
        jar: "swoop-1.20.6-forge.jar",
        when: When::Games(&["1.20.6"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.4-forge-0.1.0.jar",
        jar: "swoop-core-1.20.4-forge.jar",
        when: When::Games(&["1.20.3", "1.20.4"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.4-forge-0.1.0.jar",
        jar: "swoop-1.20.4-forge.jar",
        when: When::Games(&["1.20.3", "1.20.4"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.20.2-forge-0.1.0.jar",
        jar: "swoop-core-1.20.2-forge.jar",
        when: When::Games(&["1.20.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.20.2-forge-0.1.0.jar",
        jar: "swoop-1.20.2-forge.jar",
        when: When::Games(&["1.20.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.19.4-forge-0.1.0.jar",
        jar: "swoop-core-1.19.4-forge.jar",
        when: When::Games(&["1.19.4"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.19.4-forge-0.1.0.jar",
        jar: "swoop-1.19.4-forge.jar",
        when: When::Games(&["1.19.4"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.19.3-forge-0.1.0.jar",
        jar: "swoop-core-1.19.3-forge.jar",
        when: When::Games(&["1.19.3"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.19.3-forge-0.1.0.jar",
        jar: "swoop-1.19.3-forge.jar",
        when: When::Games(&["1.19.3"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.19.2-forge-0.1.0.jar",
        jar: "swoop-core-1.19.2-forge.jar",
        when: When::Games(&["1.19", "1.19.1", "1.19.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.19.2-forge-0.1.0.jar",
        jar: "swoop-1.19.2-forge.jar",
        when: When::Games(&["1.19", "1.19.1", "1.19.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.18.2-forge-0.1.0.jar",
        jar: "swoop-core-1.18.2-forge.jar",
        when: When::Games(&["1.18", "1.18.1", "1.18.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.18.2-forge-0.1.0.jar",
        jar: "swoop-1.18.2-forge.jar",
        when: When::Games(&["1.18", "1.18.1", "1.18.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.17.1-forge-0.1.0.jar",
        jar: "swoop-core-1.17.1-forge.jar",
        when: When::Games(&["1.17.1"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.17.1-forge-0.1.0.jar",
        jar: "swoop-1.17.1-forge.jar",
        when: When::Games(&["1.17.1"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.16.5-forge-0.1.0.jar",
        jar: "swoop-core-1.16.5-forge.jar",
        when: When::Games(&["1.16.1", "1.16.2", "1.16.5"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.16.5-forge-0.1.0.jar",
        jar: "swoop-1.16.5-forge.jar",
        when: When::Games(&["1.16.1", "1.16.2", "1.16.5"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-core-1.15.2-forge-0.1.0.jar",
        jar: "swoop-core-1.15.2-forge.jar",
        when: When::Games(&["1.15.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.15.2-forge-0.1.0.jar",
        jar: "swoop-1.15.2-forge.jar",
        when: When::Games(&["1.15.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    // Forge 1.13.2 to 1.14.4 ship no Mixin: Swoop's Mixin loader goes in with the mods.
    Old {
        file: "swoop-core-1.14.4-forge-0.1.0.jar",
        jar: "swoop-core-1.14.4-forge.jar",
        when: When::Games(FORGE_114),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.14.4-forge-0.1.0.jar",
        jar: "swoop-1.14.4-forge.jar",
        when: When::Games(FORGE_114),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-mixin-1.14.4-forge-0.1.0.jar",
        jar: "swoop-mixin-1.14.4-forge.jar",
        when: When::Games(FORGE_114),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::MixinLoader,
    },
    Old {
        file: "swoop-core-1.13.2-forge-0.1.0.jar",
        jar: "swoop-core-1.13.2-forge.jar",
        when: When::Games(&["1.13.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Core,
    },
    Old {
        file: "swoop-1.13.2-forge-0.1.0.jar",
        jar: "swoop-1.13.2-forge.jar",
        when: When::Games(&["1.13.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::Full,
    },
    Old {
        file: "swoop-mixin-1.13.2-forge-0.1.0.jar",
        jar: "swoop-mixin-1.13.2-forge.jar",
        when: When::Games(&["1.13.2"]),
        kind: Kind::ModsFolder(Loader::Forge),
        part: Part::MixinLoader,
    },
    // end of Forge builds
    Old {
        // Skips glfwSetWindowIcon on macOS: 1.13–1.16 crash on it with the arm64 LWJGL 3.3.x
        // that replaces their LWJGL 3.1/3.2. An agent, so Forge gets the fix too.
        file: "swoop-agent-0.1.0.jar",
        jar: "swoop-agent.jar",
        when: When::Replaced("org.lwjgl:lwjgl-glfw"),
        kind: Kind::Agent,
        part: Part::Core,
    },
];
