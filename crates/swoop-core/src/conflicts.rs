//! Mods that do the same job and break each other when both are installed, which Modrinth
//! metadata doesn't always say (OptiFine isn't on Modrinth at all). Adding one next to
//! another in its family warns first (docs/instances.md, "Changing a managed instance").

use crate::content::{self, Kind, Target};
use std::path::Path;

/// Each family: names (lowercased, matched against titles and file names) of mods that
/// replace the same part of the game.
const FAMILIES: &[(&str, &[&str])] = &[
    (
        "renderer",
        &[
            "sodium",
            "embeddium",
            "rubidium",
            "optifine",
            "optifabric",
            "magnesium",
        ],
    ),
    ("lighting", &["starlight", "phosphor", "scalablelux"]),
    ("shaders", &["iris", "oculus", "optifine", "optifabric"]),
];

fn names_in(text: &str) -> Vec<&'static str> {
    let t = text.to_ascii_lowercase();
    // Word-start match, so "Sodium Extra" or "Reese's Sodium Options" (add-ons) don't count.
    let starts = |name: &str| {
        t == name
            || t.starts_with(&format!("{name} "))
            || t.starts_with(&format!("{name}-"))
            || t.starts_with(&format!("{name}_"))
            || t.starts_with(&format!("{name}."))
    };
    FAMILIES
        .iter()
        .flat_map(|(_, names)| names.iter().copied())
        .filter(|n| starts(n))
        .filter(|n| {
            // Add-ons named after the mod they extend aren't the mod itself.
            !["extra", "options", "extras", "dynamic", "fabric api"]
                .iter()
                .any(|addon| {
                    t.contains(addon)
                        && !t.starts_with(&format!("{n}-fabric"))
                        && !t.starts_with(&format!("{n}-neoforge"))
                })
        })
        .collect()
}

/// What already in the instance conflicts with adding `title` (the project's name).
pub fn known(dir: &Path, target: &Target, title: &str) -> Vec<String> {
    let new = names_in(title);
    if new.is_empty() {
        return Vec::new();
    }
    let mut out = Vec::new();
    for item in content::list(dir, target) {
        if item.kind != Kind::Mod || !item.enabled {
            continue;
        }
        let have: Vec<_> = names_in(&item.title)
            .into_iter()
            .chain(names_in(&item.file))
            .collect();
        let clash = new.iter().any(|n| {
            FAMILIES
                .iter()
                .any(|(_, fam)| fam.contains(n) && have.iter().any(|h| fam.contains(h) && h != n))
        });
        if clash && !out.contains(&item.title) {
            out.push(item.title.clone());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn family_names() {
        assert_eq!(names_in("Sodium"), ["sodium"]);
        assert_eq!(names_in("sodium-fabric-0.6.0+mc1.21.jar"), ["sodium"]);
        assert!(names_in("Sodium Extra").is_empty());
        assert!(names_in("Reese's Sodium Options").is_empty());
        assert_eq!(
            names_in("OptiFine_1.20.1_HD_U_I6.jar"),
            ["optifine", "optifine"]
        );
        assert!(names_in("Lithium").is_empty());
    }

    #[test]
    fn warns_about_a_second_renderer() {
        let dir = std::env::temp_dir().join(format!("swoop-conflicts-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("mods")).unwrap();
        std::fs::write(dir.join("mods/sodium-fabric-0.6.0.jar"), b"x").unwrap();
        std::fs::write(dir.join("mods/sodium-extra-0.6.0.jar"), b"x").unwrap();
        let target = Target {
            game: "1.20.1".into(),
            loader: "fabric".into(),
        };
        assert_eq!(known(&dir, &target, "Embeddium").len(), 1);
        assert!(known(&dir, &target, "Sodium Extra").is_empty());
        assert!(known(&dir, &target, "Lithium").is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
