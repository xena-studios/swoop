//! Minecraft's `options.txt` across versions: read, convert to another version's
//! format, and write. Used to carry a player's settings to another instance.
//!
//! What changes between versions:
//! - Key bindings: up to 1.12.2 they're LWJGL 2 key codes (`key_key.forward:17`, mouse
//!   buttons as `-100 + button`); from 1.13 they're names (`key.keyboard.w`, `key.mouse.left`).
//! - Value spelling: 1.19+ quotes some strings (`mainHand:"right"`), `ao` went from 0/1/2 to
//!   true/false, `fancyGraphics` became `graphicsMode`, the language code went lowercase in 1.11.
//! - Resource packs: 1.13+ lists `"vanilla"` and `"file/<name>"`, older versions just names.
//! - Options a version doesn't know are dropped, using a real options file from a nearby
//!   version (or the target's own file, when it has one) as the list of known options.

use std::collections::BTreeMap;

/// Real files written by each version (Swoop's dev builds), used as the list of options a
/// version family knows and the way it spells their values.
const REFERENCES: &[(&str, &str)] = &[
    ("1.8.9", include_str!("data/options/1.8.9.txt")),
    ("1.12.2", include_str!("data/options/1.12.2.txt")),
    ("1.20.1", include_str!("data/options/1.20.1.txt")),
    ("26.4", include_str!("data/options/26.4.txt")),
];

/// Key binding ids vanilla has had in any version Swoop knows (from the reference files and
/// the bindings vanilla removed along the way). Everything else is a mod's.
const VANILLA_BINDINGS: &[&str] = &[
    "key.attack",
    "key.use",
    "key.forward",
    "key.left",
    "key.back",
    "key.right",
    "key.jump",
    "key.sneak",
    "key.sprint",
    "key.drop",
    "key.inventory",
    "key.chat",
    "key.playerlist",
    "key.pickItem",
    "key.command",
    "key.socialInteractions",
    "key.screenshot",
    "key.togglePerspective",
    "key.smoothCamera",
    "key.fullscreen",
    "key.spectatorOutlines",
    "key.swapOffhand",
    "key.swapHands",
    "key.saveToolbarActivator",
    "key.loadToolbarActivator",
    "key.advancements",
    "key.quickActions",
    "key.toggleGui",
    "key.toggleSpectatorShaderEffects",
    "key.spectatorHotbar",
    "key.debug.overlay",
    "key.debug.modifier",
    "key.debug.crash",
    "key.debug.reloadChunk",
    "key.debug.showHitboxes",
    "key.debug.clearChat",
    "key.debug.showChunkBorders",
    "key.debug.showAdvancedTooltips",
    "key.debug.copyRecreateCommand",
    "key.debug.spectate",
    "key.debug.switchGameMode",
    "key.debug.debugOptions",
    "key.debug.focusPause",
    "key.debug.dumpDynamicTextures",
    "key.debug.reloadResourcePacks",
    "key.debug.profiling",
    "key.debug.copyLocation",
    "key.debug.dumpVersion",
    "key.debug.profilingChart",
    "key.debug.fpsCharts",
    "key.debug.networkCharts",
    "key.debug.lightmapTexture",
    "key.debug.improvedTransparency",
    "key.friends",
    "key.otherPlayers",
    "key.repeatRecipeOrTrade",
    "key.streamStartStop",
    "key.streamPauseUnpause",
    "key.streamCommercial",
    "key.streamToggleMic",
    "key.hotbar.1",
    "key.hotbar.2",
    "key.hotbar.3",
    "key.hotbar.4",
    "key.hotbar.5",
    "key.hotbar.6",
    "key.hotbar.7",
    "key.hotbar.8",
    "key.hotbar.9",
];

/// An options file as ordered key/value pairs (raw values, as written).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Options {
    pub entries: Vec<(String, String)>,
}

impl Options {
    pub fn parse(text: &str) -> Self {
        let entries = text
            .lines()
            .filter_map(|l| {
                let l = l.trim_end_matches('\r');
                let (k, v) = l.split_once(':')?;
                (!k.is_empty()).then(|| (k.to_string(), v.to_string()))
            })
            .collect();
        Self { entries }
    }

    pub fn get(&self, key: &str) -> Option<&str> {
        self.entries
            .iter()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.as_str())
    }

    pub fn set(&mut self, key: &str, value: String) {
        match self.entries.iter_mut().find(|(k, _)| k == key) {
            Some(e) => e.1 = value,
            None => self.entries.push((key.to_string(), value)),
        }
    }

    pub fn remove(&mut self, key: &str) {
        self.entries.retain(|(k, _)| k != key);
    }

    pub fn write(&self) -> String {
        let mut out = String::new();
        for (k, v) in &self.entries {
            out.push_str(k);
            out.push(':');
            out.push_str(v);
            out.push('\n');
        }
        out
    }
}

/// What a conversion did, for the plan screen.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Converted {
    pub options: Options,
    /// Settings the target version doesn't have.
    pub dropped: Vec<String>,
    /// Key bindings carried (converted or as-is).
    pub keys: usize,
}

/// Which version family's reference file describes `game`.
pub fn reference_for(game: &str) -> &'static str {
    if is_lwjgl2(game) {
        if crate::loader::compare_versions(game, "1.9") == std::cmp::Ordering::Less {
            "1.8.9"
        } else {
            "1.12.2"
        }
    } else if crate::loader::compare_versions(game, "1.21") == std::cmp::Ordering::Less {
        "1.20.1"
    } else {
        "26.4"
    }
}

fn reference_text(game: &str) -> &'static str {
    let name = reference_for(game);
    REFERENCES
        .iter()
        .find(|(n, _)| *n == name)
        .map(|(_, t)| *t)
        .unwrap_or_default()
}

/// Up to 1.12.2 key bindings are LWJGL 2 key codes.
pub fn is_lwjgl2(game: &str) -> bool {
    crate::loader::compare_versions(game, "1.13") == std::cmp::Ordering::Less
}

/// Convert `source` (written by `from_game`) for `to_game`. `schema` is the target's own
/// options file when it has one (most accurate); otherwise the reference for its family.
/// `resource_packs` is the target's pack list (file names, in priority order).
pub fn convert(
    source: &Options,
    from_game: &str,
    to_game: &str,
    schema: Option<&Options>,
    resource_packs: &[String],
    data_version: Option<u32>,
) -> Converted {
    let reference = Options::parse(reference_text(to_game));
    let schema = schema.unwrap_or(&reference);
    let known: BTreeMap<&str, &str> = schema
        .entries
        .iter()
        .map(|(k, v)| (k.as_str(), v.as_str()))
        .collect();
    let from_old = is_lwjgl2(from_game);
    let to_old = is_lwjgl2(to_game);

    let mut out = Options::default();
    let mut dropped = Vec::new();
    let mut keys = 0;

    // The target's data version (Minecraft's data fixers read it). It comes from the
    // target's game jar; without it, only a schema written by that exact version knows it.
    let schema_is_exact = schema_given(schema, &reference) || to_game == reference_for(to_game);
    match (data_version, known.get("version")) {
        (Some(v), _) => out.set("version", v.to_string()),
        (None, Some(v)) if schema_is_exact => out.set("version", v.to_string()),
        _ => {}
    }

    for (key, value) in &source.entries {
        match key.as_str() {
            "version" | "resourcePacks" | "incompatibleResourcePacks" | "lastServer" => continue,
            _ => {}
        }
        // Graphics quality changed shape twice; map between the two shapes we know.
        if key == "fancyGraphics" || key == "graphicsMode" {
            if let Some((k, v)) = graphics(key, value, &known) {
                out.set(k, v);
            } else {
                dropped.push(key.clone());
            }
            continue;
        }
        // Key bindings move across even when vanilla doesn't list them: mods add their own
        // (`key_key.zoomify.zoom`), and they apply wherever that mod is installed. Vanilla
        // bindings a version doesn't have are dropped.
        if let Some(binding) = key.strip_prefix("key_") {
            let vanilla_here = known.contains_key(key.as_str());
            let is_vanilla = VANILLA_BINDINGS.contains(&binding);
            if is_vanilla && !vanilla_here {
                dropped.push(key.clone());
                continue;
            }
            let converted = match (from_old, to_old) {
                (true, false) => code_to_name(value),
                (false, true) => name_to_code(value),
                _ => Some(value.clone()),
            };
            match converted {
                Some(v) => {
                    out.set(&format!("key_{binding}"), v);
                    keys += 1;
                }
                None => dropped.push(key.clone()),
            }
            continue;
        }
        let Some(target_sample) = known.get(key.as_str()) else {
            dropped.push(key.clone());
            continue;
        };
        if key == "lang" {
            out.set(key, lang(value, to_game));
            continue;
        }
        match respell(value, target_sample) {
            Some(v) => out.set(key, v),
            None => dropped.push(key.clone()),
        }
    }

    out.set("resourcePacks", pack_list(resource_packs, to_old));
    if known.contains_key("incompatibleResourcePacks") {
        out.set("incompatibleResourcePacks", "[]".into());
    }
    // New instances skip the 1.19+ accessibility screen, like the launcher's own default.
    if known.contains_key("onboardAccessibility") {
        out.set("onboardAccessibility", "false".into());
    }
    Converted {
        options: out,
        dropped,
        keys,
    }
}

/// True when the caller passed the target's own file rather than the family reference.
fn schema_given(schema: &Options, reference: &Options) -> bool {
    !std::ptr::eq(schema, reference)
}

/// `fancyGraphics` (≤1.15: true/false) ↔ `graphicsMode` (1.16+: 0 fast, 1 fancy, 2 fabulous).
fn graphics(
    key: &str,
    value: &str,
    known: &BTreeMap<&str, &str>,
) -> Option<(&'static str, String)> {
    let fancy = match key {
        "fancyGraphics" => value == "true",
        _ => value.trim_matches('"') != "0",
    };
    if known.contains_key("graphicsMode") {
        let v = if key == "graphicsMode" {
            value.to_string()
        } else if fancy {
            "1".into()
        } else {
            "0".into()
        };
        Some(("graphicsMode", v))
    } else if known.contains_key("fancyGraphics") {
        Some(("fancyGraphics", fancy.to_string()))
    } else {
        None
    }
}

/// Spell `value` the way the target spells the same option (quotes, bools, numbers).
fn respell(value: &str, sample: &str) -> Option<String> {
    let bare = value.trim_matches('"');
    let quoted = sample.starts_with('"') && sample.ends_with('"') && sample.len() >= 2;
    let is_bool = |s: &str| s == "true" || s == "false";
    if quoted {
        return Some(format!("\"{bare}\""));
    }
    if is_bool(sample) {
        if is_bool(bare) {
            return Some(bare.to_string());
        }
        // ao: 0 off, 1 minimum, 2 maximum.
        return match bare.parse::<f64>() {
            Ok(n) => Some((n > 0.0).to_string()),
            Err(_) => None,
        };
    }
    if sample.parse::<f64>().is_ok() {
        if bare.parse::<f64>().is_ok() {
            return Some(bare.to_string());
        }
        return match bare {
            "true" => Some(if sample.contains('.') { "1.0" } else { "2" }.into()),
            "false" => Some(if sample.contains('.') { "0.0" } else { "0" }.into()),
            _ => None,
        };
    }
    Some(bare.to_string())
}

/// Language codes: `en_US` up to 1.10, `en_us` from 1.11.
fn lang(value: &str, game: &str) -> String {
    let bare = value.trim_matches('"').to_ascii_lowercase();
    if crate::loader::compare_versions(game, "1.11") == std::cmp::Ordering::Less
        && let Some((l, c)) = bare.split_once('_')
    {
        return format!("{l}_{}", c.to_ascii_uppercase());
    }
    bare
}

/// `["vanilla","file/A.zip"]` for 1.13+, `["A.zip"]` before.
fn pack_list(packs: &[String], old: bool) -> String {
    let mut items: Vec<String> = Vec::new();
    if !old {
        items.push("\"vanilla\"".into());
    }
    for p in packs {
        let p = p.replace('\\', "\\\\").replace('"', "\\\"");
        items.push(if old {
            format!("\"{p}\"")
        } else {
            format!("\"file/{p}\"")
        });
    }
    format!("[{}]", items.join(","))
}

/// Resource pack file names from an options file (either format), highest priority last.
pub fn packs_in(options: &Options) -> Vec<String> {
    let Some(raw) = options.get("resourcePacks") else {
        return Vec::new();
    };
    let list: Vec<String> = serde_json::from_str(raw).unwrap_or_default();
    list.into_iter()
        .filter(|p| p != "vanilla" && p != "fabric" && !p.starts_with("mod_resources"))
        .map(|p| p.strip_prefix("file/").unwrap_or(&p).to_string())
        .collect()
}

// ---------- key codes ----------

/// LWJGL 2 key code ↔ modern key name (without the `key.keyboard.` prefix).
const KEYS: &[(i32, &str)] = &[
    (0, "unknown"),
    (1, "escape"),
    (2, "1"),
    (3, "2"),
    (4, "3"),
    (5, "4"),
    (6, "5"),
    (7, "6"),
    (8, "7"),
    (9, "8"),
    (10, "9"),
    (11, "0"),
    (12, "minus"),
    (13, "equal"),
    (14, "backspace"),
    (15, "tab"),
    (16, "q"),
    (17, "w"),
    (18, "e"),
    (19, "r"),
    (20, "t"),
    (21, "y"),
    (22, "u"),
    (23, "i"),
    (24, "o"),
    (25, "p"),
    (26, "left.bracket"),
    (27, "right.bracket"),
    (28, "enter"),
    (29, "left.control"),
    (30, "a"),
    (31, "s"),
    (32, "d"),
    (33, "f"),
    (34, "g"),
    (35, "h"),
    (36, "j"),
    (37, "k"),
    (38, "l"),
    (39, "semicolon"),
    (40, "apostrophe"),
    (41, "grave.accent"),
    (42, "left.shift"),
    (43, "backslash"),
    (44, "z"),
    (45, "x"),
    (46, "c"),
    (47, "v"),
    (48, "b"),
    (49, "n"),
    (50, "m"),
    (51, "comma"),
    (52, "period"),
    (53, "slash"),
    (54, "right.shift"),
    (55, "keypad.multiply"),
    (56, "left.alt"),
    (57, "space"),
    (58, "caps.lock"),
    (59, "f1"),
    (60, "f2"),
    (61, "f3"),
    (62, "f4"),
    (63, "f5"),
    (64, "f6"),
    (65, "f7"),
    (66, "f8"),
    (67, "f9"),
    (68, "f10"),
    (69, "num.lock"),
    (70, "scroll.lock"),
    (71, "keypad.7"),
    (72, "keypad.8"),
    (73, "keypad.9"),
    (74, "keypad.subtract"),
    (75, "keypad.4"),
    (76, "keypad.5"),
    (77, "keypad.6"),
    (78, "keypad.add"),
    (79, "keypad.1"),
    (80, "keypad.2"),
    (81, "keypad.3"),
    (82, "keypad.0"),
    (83, "keypad.decimal"),
    (87, "f11"),
    (88, "f12"),
    (100, "f13"),
    (101, "f14"),
    (102, "f15"),
    (141, "keypad.equal"),
    (156, "keypad.enter"),
    (157, "right.control"),
    (181, "keypad.divide"),
    (183, "print.screen"),
    (184, "right.alt"),
    (197, "pause"),
    (199, "home"),
    (200, "up"),
    (201, "page.up"),
    (203, "left"),
    (205, "right"),
    (207, "end"),
    (208, "down"),
    (209, "page.down"),
    (210, "insert"),
    (211, "delete"),
    (219, "left.win"),
    (220, "right.win"),
];

/// `17` → `key.keyboard.w`, `-100` → `key.mouse.left`.
pub fn code_to_name(value: &str) -> Option<String> {
    let code: i32 = value.trim().parse().ok()?;
    if code < 0 {
        let button = code + 100;
        return Some(match button {
            0 => "key.mouse.left".into(),
            1 => "key.mouse.right".into(),
            2 => "key.mouse.middle".into(),
            b if (3..=15).contains(&b) => format!("key.mouse.{}", b + 1),
            _ => return None,
        });
    }
    KEYS.iter()
        .find(|(c, _)| *c == code)
        .map(|(_, n)| format!("key.keyboard.{n}"))
}

/// `key.keyboard.w` → `17`, `key.mouse.left` → `-100`. `None` for keys LWJGL 2 can't name.
pub fn name_to_code(value: &str) -> Option<String> {
    let v = value.trim().trim_matches('"');
    if let Some(button) = v.strip_prefix("key.mouse.") {
        let b = match button {
            "left" => 0,
            "right" => 1,
            "middle" => 2,
            n => n.parse::<i32>().ok()? - 1,
        };
        return (0..=15).contains(&b).then(|| (b - 100).to_string());
    }
    let name = v.strip_prefix("key.keyboard.")?;
    KEYS.iter()
        .find(|(_, n)| *n == name)
        .map(|(c, _)| c.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture(v: &str) -> Options {
        Options::parse(
            REFERENCES
                .iter()
                .find(|(n, _)| *n == v)
                .map(|(_, t)| *t)
                .unwrap(),
        )
    }

    #[test]
    fn key_codes_round_trip() {
        for (code, name) in KEYS {
            let full = format!("key.keyboard.{name}");
            assert_eq!(
                code_to_name(&code.to_string()).as_deref(),
                Some(full.as_str())
            );
            assert_eq!(
                name_to_code(&full).as_deref(),
                Some(code.to_string().as_str())
            );
        }
        assert_eq!(code_to_name("-100").as_deref(), Some("key.mouse.left"));
        assert_eq!(code_to_name("-99").as_deref(), Some("key.mouse.right"));
        assert_eq!(code_to_name("-98").as_deref(), Some("key.mouse.middle"));
        assert_eq!(code_to_name("-97").as_deref(), Some("key.mouse.4"));
        assert_eq!(name_to_code("key.mouse.4").as_deref(), Some("-97"));
        assert_eq!(name_to_code("key.mouse.middle").as_deref(), Some("-98"));
        // Keys LWJGL 2 never had are dropped rather than guessed.
        assert_eq!(name_to_code("key.keyboard.world.1"), None);
    }

    #[test]
    fn real_files_parse() {
        for (v, _) in REFERENCES {
            let o = fixture(v);
            assert!(o.entries.len() > 100, "{v}: {}", o.entries.len());
            assert!(o.get("key_key.forward").is_some(), "{v}");
        }
        assert_eq!(fixture("1.12.2").get("key_key.forward"), Some("17"));
        assert_eq!(
            fixture("26.4").get("key_key.forward"),
            Some("key.keyboard.w")
        );
    }

    #[test]
    fn modern_to_1_12_2() {
        let mut src = fixture("26.4");
        src.set("key_key.forward", "key.keyboard.up".into());
        src.set("key_key.attack", "key.mouse.right".into());
        src.set("key_key.sprint", "key.keyboard.left.shift".into());
        src.set("fov", "0.5".into());
        src.set("renderDistance", "8".into());
        src.set("ao", "false".into());
        src.set("mainHand", "\"left\"".into());
        let c = convert(&src, "26.4", "1.12.2", None, &["Faithful.zip".into()], None);
        let o = &c.options;
        assert_eq!(o.get("key_key.forward"), Some("200"));
        assert_eq!(o.get("key_key.attack"), Some("-99"));
        assert_eq!(o.get("key_key.sprint"), Some("42"));
        assert_eq!(o.get("fov"), Some("0.5"));
        assert_eq!(o.get("renderDistance"), Some("8"));
        assert_eq!(o.get("ao"), Some("0"));
        assert_eq!(o.get("mainHand"), Some("left"));
        assert_eq!(o.get("lang"), Some("en_us"));
        assert_eq!(o.get("resourcePacks"), Some("[\"Faithful.zip\"]"));
        assert_eq!(o.get("version"), Some("1343"));
        // 26.4-only settings don't reach 1.12.2.
        assert!(o.get("toggleAttack").is_none());
        assert!(c.dropped.iter().any(|k| k == "toggleAttack"));
        assert!(c.keys > 20);
    }

    #[test]
    fn old_to_modern() {
        let mut src = fixture("1.8.9");
        src.set("key_key.forward", "200".into());
        src.set("key_key.drop", "-98".into());
        src.set("fancyGraphics", "false".into());
        src.set("ao", "2".into());
        let c = convert(
            &src,
            "1.8.9",
            "1.20.1",
            None,
            &["Faithful.zip".into()],
            Some(3465),
        );
        let o = &c.options;
        assert_eq!(o.get("key_key.forward"), Some("key.keyboard.up"));
        assert_eq!(o.get("key_key.drop"), Some("key.mouse.middle"));
        assert_eq!(o.get("graphicsMode"), Some("0"));
        assert_eq!(o.get("ao"), Some("true"));
        assert_eq!(o.get("lang"), Some("en_us"));
        assert_eq!(o.get("renderClouds"), Some("\"true\""));
        assert_eq!(
            o.get("resourcePacks"),
            Some("[\"vanilla\",\"file/Faithful.zip\"]")
        );
        assert_eq!(o.get("version"), Some("3465"));
        assert_eq!(o.get("onboardAccessibility"), Some("false"));
        // Mods' own bindings travel; 1.8.9's streaming keys are gone in 1.20.1.
        assert!(c.dropped.iter().any(|k| k.starts_with("key_key.stream")));
    }

    #[test]
    fn modern_to_1_8_9_language_case() {
        let src = fixture("1.20.1");
        let c = convert(&src, "1.20.1", "1.8.9", None, &[], None);
        assert_eq!(c.options.get("lang"), Some("en_US"));
        assert_eq!(c.options.get("fancyGraphics"), Some("true"));
        assert!(c.options.get("version").is_none());
        assert_eq!(c.options.get("resourcePacks"), Some("[]"));
    }

    #[test]
    fn mod_bindings_travel() {
        let mut src = fixture("26.4");
        src.set("key_key.zoomify.zoom", "key.keyboard.c".into());
        let c = convert(&src, "26.4", "1.12.2", None, &[], None);
        assert_eq!(c.options.get("key_key.zoomify.zoom"), Some("46"));
        assert!(c.dropped.iter().all(|k| k != "key_key.zoomify.zoom"));
    }

    #[test]
    fn same_family_keeps_values() {
        let mut src = fixture("1.20.1");
        src.set("key_key.jump", "key.keyboard.j".into());
        let c = convert(&src, "1.20.1", "1.20.1", None, &[], Some(3465));
        assert_eq!(c.options.get("key_key.jump"), Some("key.keyboard.j"));
        assert_eq!(c.options.get("graphicsMode"), Some("1"));
    }

    #[test]
    fn pack_lists() {
        let o = Options::parse("resourcePacks:[\"vanilla\",\"file/A.zip\",\"fabric\"]\n");
        assert_eq!(packs_in(&o), vec!["A.zip".to_string()]);
        let o = Options::parse("resourcePacks:[\"B.zip\"]\n");
        assert_eq!(packs_in(&o), vec!["B.zip".to_string()]);
    }
}
