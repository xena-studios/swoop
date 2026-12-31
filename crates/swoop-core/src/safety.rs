//! Crash safety net. When the game exits abnormally, read what it left behind (a crash
//! report, a JVM crash log, or the end of `latest.log`), and if a Swoop module is clearly to
//! blame, turn just that module off so the next launch works. When the evidence points at Swoop
//! but not at one module, nothing is turned off; the player gets the report instead.
//!
//! The mod writes `<game>/swoop/session.json` at startup (enabled modules) and marks it
//! `"stopped"` on a clean exit. Turned-off modules are recorded in `config/swoop.json` under
//! `safety.disabledAfterCrash`, so the app can offer to turn them back on.

use anyhow::{Context, Result};
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// What happened, for the app to show.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CrashInfo {
    /// One line: the crash description and its exception.
    pub summary: String,
    pub exit_code: Option<i32>,
    /// Swoop code appears in the crash.
    pub swoop_involved: bool,
    /// Modules that might be to blame.
    pub suspects: Vec<String>,
    /// Modules Swoop turned off because of this crash.
    pub disabled: Vec<String>,
    /// The file the crash was read from.
    pub report: Option<PathBuf>,
}

/// Taken just before the game starts.
#[derive(Debug, Clone)]
pub struct Watch {
    game_dir: PathBuf,
    started: SystemTime,
    reports_before: HashSet<PathBuf>,
}

/// File times come from a coarser clock than `SystemTime::now()`, so a file written just after
/// `now()` can look a few milliseconds older than it.
const CLOCK_LAG: Duration = Duration::from_millis(20);

pub fn watch(game_dir: &Path) -> Watch {
    Watch {
        game_dir: game_dir.to_path_buf(),
        started: SystemTime::now() - CLOCK_LAG,
        reports_before: crash_files(game_dir),
    }
}

impl Watch {
    /// After the game exits. `stopped_by_player` is true when the player pressed Stop (the
    /// process was killed on purpose). Returns `None` for a clean exit.
    pub fn finish(
        &self,
        exit_code: Option<i32>,
        stopped_by_player: bool,
    ) -> Result<Option<CrashInfo>> {
        if stopped_by_player {
            return Ok(None);
        }
        let new_report = newest_new(&self.game_dir, &self.reports_before, self.started);
        let session = read_json(&self.game_dir.join("swoop/session.json"));
        let unclean_session = session.as_ref().is_some_and(|s| {
            s["state"] == "running" && s["started"].as_u64().is_some_and(|t| t >= ms(self.started))
        });
        if exit_code == Some(0) && new_report.is_none() && !unclean_session {
            // 26.x exits normally when it can't start its graphics and can't show its box.
            return Ok(self
                .graphics_failure_in_log()
                .map(|why| self.startup_failure(&why, exit_code)));
        }
        // Ended by a signal from outside (force quit, `kill`) with no crash report or JVM
        // error file: the player or the OS stopped it; that isn't a crash.
        if exit_code.is_none() && new_report.is_none() {
            return Ok(None);
        }

        let (text, report) = match &new_report {
            Some(p) => (
                std::fs::read_to_string(p).unwrap_or_default(),
                Some(p.clone()),
            ),
            None => {
                let log = self.game_dir.join("logs/latest.log");
                (
                    tail(&std::fs::read_to_string(&log).unwrap_or_default(), 400),
                    log.exists().then_some(log),
                )
            }
        };
        let config_path = self.game_dir.join("config/swoop.json");
        let enabled = enabled_modules(read_json(&config_path).as_ref(), session.as_ref());
        let analysis = analyse(&text, &enabled);

        let mut disabled = Vec::new();
        if let Some(module) = &analysis.culprit {
            // A settings file Swoop can't read is left alone (and the crash still shown).
            match disable(&config_path, module, &analysis.summary) {
                Ok(()) => disabled.push(module.clone()),
                Err(e) => eprintln!("safety: couldn't turn off {module}: {e:#}"),
            }
        }
        Ok(Some(CrashInfo {
            summary: analysis.summary,
            exit_code,
            swoop_involved: analysis.swoop_involved,
            suspects: analysis.suspects,
            disabled,
            report,
        }))
    }
}

impl Watch {
    /// The notice for a game the startup watchdog stopped (`startup.rs`): it hung before its
    /// first frame. Nothing is turned off; it isn't a module's fault.
    pub fn startup_failure(&self, why: &str, exit_code: Option<i32>) -> CrashInfo {
        let log = self.game_dir.join("logs/latest.log");
        CrashInfo {
            summary: why.to_string(),
            exit_code,
            swoop_involved: false,
            suspects: Vec::new(),
            disabled: Vec::new(),
            report: log.exists().then_some(log),
        }
    }

    fn graphics_failure_in_log(&self) -> Option<String> {
        let log = self.game_dir.join("logs/latest.log");
        let modified = std::fs::metadata(&log).and_then(|m| m.modified()).ok()?;
        if modified < self.started {
            return None;
        }
        crate::startup::graphics_failure(&tail(&std::fs::read_to_string(&log).ok()?, 400))
    }
}

/// Turn a module back on and drop it from the crash record.
pub fn reenable(game_dir: &Path, module: &str) -> Result<()> {
    let path = game_dir.join("config/swoop.json");
    let mut root = read_for_update(&path)?;
    if !root["modules"].is_object() {
        root["modules"] = json!({});
    }
    if !root["modules"][module].is_object() {
        root["modules"][module] = json!({});
    }
    root["modules"][module]["enabled"] = json!(true);
    if let Some(list) = root["safety"]["disabledAfterCrash"].as_array_mut() {
        list.retain(|e| e["module"] != module);
    }
    write_json(&path, &root)
}

/// Modules turned off after crashes, oldest first: (module, unix seconds, reason).
pub fn disabled_after_crash(game_dir: &Path) -> Vec<(String, u64, String)> {
    let Some(root) = read_json(&game_dir.join("config/swoop.json")) else {
        return Vec::new();
    };
    root["safety"]["disabledAfterCrash"]
        .as_array()
        .map(|list| {
            list.iter()
                .filter_map(|e| {
                    Some((
                        e["module"].as_str()?.to_string(),
                        e["at"].as_u64().unwrap_or(0),
                        e["reason"].as_str().unwrap_or("").to_string(),
                    ))
                })
                .collect()
        })
        .unwrap_or_default()
}

// ---------- analysis ----------

#[derive(Debug, Default, PartialEq, Eq)]
struct Analysis {
    summary: String,
    swoop_involved: bool,
    suspects: Vec<String>,
    /// The one module that's clearly to blame and was on.
    culprit: Option<String>,
}

/// HUD modules, PvP/visual tweaks: ids per package, for blame that only names a package.
const HUD: &[&str] = &[
    "fps",
    "cps",
    "keystrokes",
    "armor",
    "potions",
    "coords",
    "ping",
    "clock",
    "combo",
    "reach",
    "compass",
    "lowfps",
    "frametime",
    "tps",
    "memory",
    "session",
    "stopwatch",
    "server",
    "online",
    "worldtime",
    "day",
    "light",
    "speed",
    "rotation",
    "nethercoords",
    "saturation",
    "xp",
    "arrows",
    "helditems",
    "totems",
    "freeslots",
];
const TWEAKS: &[&str] = &[
    "togglesprint",
    "zoom",
    "crosshair",
    "oldanimations",
    "hitcolor",
    "lowfire",
    "particles",
    "clearwater",
    "nofog",
    "fullbright",
    "hitboxes",
    "itemmodel",
];

/// Who a piece of Swoop code belongs to.
#[derive(Debug, PartialEq, Eq)]
enum Owner {
    Module(String),
    /// One of these modules, depending on which are on.
    AnyOf(Vec<String>),
    /// Swoop's own core (settings, menus, server API): no module to turn off.
    Core,
}

/// `package` is relative to `com.swoopclient.mc` ("perf.mixin"), `class` the simple name.
fn owner(package: &str, class: &str) -> Owner {
    let top = package.split('.').next().unwrap_or("");
    let class = class.split('$').next().unwrap_or(class);
    match top {
        "perf" => match class {
            "EntityCulling"
            | "EntityCullableMixin"
            | "BlockEntityCullableMixin"
            | "EntityRenderDispatcherMixin"
            | "BlockEntityRenderDispatcherMixin" => Owner::Module("perf.entityculling".into()),
            "ChunkTweaks" | "ChunkBuilderMixin" | "WorldRendererChunksMixin" => {
                Owner::Module("perf.chunks".into())
            }
            // The benchmark is development-only.
            "Bench" => Owner::Core,
            _ => Owner::AnyOf(vec!["perf.*".into()]),
        },
        "tweaks" => match class {
            "Crosshair" => Owner::Module("crosshair".into()),
            "Hitboxes" => Owner::Module("hitboxes".into()),
            "Particles" => Owner::Module("particles".into()),
            _ => Owner::AnyOf(TWEAKS.iter().map(|s| s.to_string()).collect()),
        },
        "hud" if package == "hud.modules" => match class.strip_suffix("Module") {
            Some(name) if !name.is_empty() => Owner::Module(name.to_ascii_lowercase()),
            _ => Owner::AnyOf(HUD.iter().map(|s| s.to_string()).collect()),
        },
        "hud" => Owner::AnyOf(HUD.iter().map(|s| s.to_string()).collect()),
        "waypoints" => Owner::Module("waypoints".into()),
        _ => Owner::Core,
    }
}

/// Mixin config file names and the package their classes live in.
fn mixin_package(config: &str) -> &str {
    match config {
        "swoop-perf" => "perf.mixin",
        "swoop-tweaks" => "tweaks.mixin",
        "swoop-waypoints" => "waypoints.mixin",
        "swoop-serverapi" => "serverapi.mixin",
        _ => "mixin",
    }
}

fn analyse(text: &str, enabled: &HashSet<String>) -> Analysis {
    let summary = summarize(text);
    // Swoop classes in order of appearance: the first one is the deepest Swoop frame of the
    // crash (crash reports and logs list the throwing frame first).
    let mut owners = Vec::new();
    for line in text.lines() {
        let line = line.trim();
        if let Some(rest) = find_after(line, "com.swoopclient.mc.") {
            if let Some((package, class)) = split_class(rest) {
                owners.push(owner(&package, &class));
            }
        } else if line.starts_with("at ") && line.contains("$swoop$") {
            // A mixin handler Swoop injected into a game class: Swoop's code, but the frame
            // doesn't say which mixin, so no module can be blamed from it.
            owners.push(Owner::Core);
        }
        // "swoop-perf.mixins.json:EntityCullableMixin" in mixin failures.
        if let Some(i) = line.find(".mixins.json:") {
            let config = line[..i]
                .rsplit(|c: char| !(c.is_ascii_alphanumeric() || c == '-'))
                .next()
                .unwrap_or("");
            // Hooks that only change how things look aren't required: when one doesn't fit, Mixin
            // logs its name and the game goes on, so its name alone says nothing about a crash.
            let optional = ["swoop-cosmetics", "swoop-skins", "swoop-social"]
                .iter()
                .any(|c| config.starts_with(c));
            if config.starts_with("swoop") && !optional {
                let class: String = line[i + ".mixins.json:".len()..]
                    .chars()
                    .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
                    .collect();
                owners.push(owner(mixin_package(config), &class));
            }
        }
    }
    let swoop_involved = !owners.is_empty();

    // Expand "any of" against what was actually on.
    let resolve = |o: &Owner| -> Vec<String> {
        match o {
            Owner::Module(m) => vec![m.clone()],
            Owner::AnyOf(list) if list.iter().any(|m| m == "perf.*") => {
                let mut on: Vec<String> = enabled
                    .iter()
                    .filter(|m| m.starts_with("perf."))
                    .cloned()
                    .collect();
                on.sort();
                on
            }
            Owner::AnyOf(list) => list
                .iter()
                .filter(|m| enabled.contains(*m))
                .cloned()
                .collect(),
            Owner::Core => Vec::new(),
        }
    };
    let mut suspects: Vec<String> = Vec::new();
    for o in &owners {
        for m in resolve(o) {
            if !suspects.contains(&m) {
                suspects.push(m);
            }
        }
    }
    // Only blame the deepest Swoop frame, and only when it names exactly one module that was on.
    let culprit = owners.first().and_then(|o| {
        let candidates: Vec<String> = resolve(o)
            .into_iter()
            .filter(|m| enabled.contains(m))
            .collect();
        (candidates.len() == 1).then(|| candidates[0].clone())
    });
    Analysis {
        summary,
        swoop_involved,
        suspects,
        culprit,
    }
}

fn find_after<'a>(line: &'a str, needle: &str) -> Option<&'a str> {
    line.find(needle).map(|i| &line[i + needle.len()..])
}

/// "perf.mixin.EntityCullableMixin.method(...)" -> ("perf.mixin", "EntityCullableMixin").
fn split_class(rest: &str) -> Option<(String, String)> {
    let ident: String = rest
        .chars()
        .take_while(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '_' || *c == '$')
        .collect();
    let parts: Vec<&str> = ident.split('.').collect();
    let class_at = parts
        .iter()
        .position(|p| p.chars().next().is_some_and(|c| c.is_ascii_uppercase()))?;
    Some((parts[..class_at].join("."), parts[class_at].to_string()))
}

/// The crash's description and first exception, as one short line.
fn summarize(text: &str) -> String {
    let description = text
        .lines()
        .find_map(|l| l.strip_prefix("Description: "))
        .map(str::trim);
    let exception = text.lines().map(str::trim).find(|l| {
        let head = l.split(':').next().unwrap_or("");
        !l.starts_with("at ")
            && (head.ends_with("Exception") || head.ends_with("Error"))
            && head.contains('.')
            && !head.contains(' ')
    });
    let native = text
        .lines()
        .skip_while(|l| !l.starts_with("# Problematic frame:"))
        .nth(1)
        .map(|l| l.trim_start_matches('#').trim());
    let parts: Vec<&str> = [description, exception, native]
        .into_iter()
        .flatten()
        .collect();
    let line = if parts.is_empty() {
        "The game closed unexpectedly".to_string()
    } else {
        parts.join(": ")
    };
    line.chars().take(300).collect()
}

/// Modules on: from the config (`enabled` flags), falling back to the session list.
fn enabled_modules(config: Option<&Value>, session: Option<&Value>) -> HashSet<String> {
    let mut on: HashSet<String> = session
        .and_then(|s| s["modules"].as_array())
        .map(|a| {
            a.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    if let Some(modules) = config.and_then(|c| c["modules"].as_object()) {
        for (id, entry) in modules {
            match entry["enabled"].as_bool() {
                Some(true) => {
                    on.insert(id.clone());
                }
                Some(false) => {
                    on.remove(id);
                }
                None => {}
            }
        }
    }
    on
}

fn disable(config: &Path, module: &str, reason: &str) -> Result<()> {
    let mut root = read_for_update(config)?;
    if !root["modules"].is_object() {
        root["modules"] = json!({});
    }
    if !root["modules"][module].is_object() {
        root["modules"][module] = json!({});
    }
    root["modules"][module]["enabled"] = json!(false);
    if !root["safety"].is_object() {
        root["safety"] = json!({});
    }
    if !root["safety"]["disabledAfterCrash"].is_array() {
        root["safety"]["disabledAfterCrash"] = json!([]);
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    let list = root["safety"]["disabledAfterCrash"]
        .as_array_mut()
        .context("safety record")?;
    list.retain(|e| e["module"] != module);
    list.push(json!({ "module": module, "at": now, "reason": reason }));
    write_json(config, &root)
}

// ---------- reading a report for the crash viewer ----------

/// What Swoop makes of a crash report, for showing it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct CrashReading {
    /// One line: the crash description and its exception.
    pub summary: String,
    /// The likely cause in plain words, when it's a kind Swoop recognises.
    pub hint: Option<String>,
    /// Lines (from 0) worth looking at first: the description, the exception and its
    /// causes, the first frame, suspected mods, the native frame.
    pub highlight: Vec<usize>,
    /// Mods the game or loader named as suspects ("Suspected Mods: …").
    pub suspected_mods: Vec<String>,
    /// Swoop code appears in the crash.
    pub swoop_involved: bool,
    /// Swoop modules it might be (whether or not they're on).
    pub suspects: Vec<String>,
}

/// Read a crash report, JVM crash log or game log for the crash viewer. Nothing is changed.
pub fn read_report(text: &str) -> CrashReading {
    // Every module counts as "on": this is for reading, not for turning anything off.
    let everything: HashSet<String> = HUD
        .iter()
        .chain(TWEAKS)
        .map(|s| s.to_string())
        .chain(
            [
                "perf.entityculling",
                "perf.chunks",
                "crosshair",
                "hitboxes",
                "particles",
                "waypoints",
            ]
            .map(String::from),
        )
        .collect();
    let analysis = analyse(text, &everything);

    let lines: Vec<&str> = text.lines().collect();
    let mut highlight = Vec::new();
    let mut suspected_mods = Vec::new();
    let mut seen_exception = false;
    let mut take_frame = false;
    for (i, raw) in lines.iter().enumerate() {
        let l = raw.trim();
        let head = l.split(':').next().unwrap_or("");
        let is_exception = !l.starts_with("at ")
            && (head.ends_with("Exception") || head.ends_with("Error"))
            && head.contains('.')
            && !head.contains(' ');
        if take_frame && l.starts_with("at ") {
            highlight.push(i);
            take_frame = false;
        }
        if l.starts_with("Description: ") {
            highlight.push(i);
        } else if (is_exception && !seen_exception) || l.starts_with("Caused by: ") {
            seen_exception = true;
            highlight.push(i);
            take_frame = true;
        } else if l.starts_with("# Problematic frame:") {
            highlight.push(i);
            if lines.get(i + 1).is_some_and(|n| n.starts_with('#')) {
                highlight.push(i + 1);
            }
        } else if let Some(rest) = l
            .strip_prefix("Suspected Mods: ")
            .or_else(|| l.strip_prefix("Suspected Mod: "))
        {
            highlight.push(i);
            let rest = rest.trim();
            if !matches!(rest.to_ascii_lowercase().as_str(), "none" | "unknown" | "") {
                for m in rest.split("), ") {
                    let m = m.trim();
                    let m = if m.contains('(') && !m.ends_with(')') {
                        format!("{m})")
                    } else {
                        m.to_string()
                    };
                    if !suspected_mods.contains(&m) {
                        suspected_mods.push(m);
                    }
                }
            }
        }
    }
    highlight.dedup();
    CrashReading {
        summary: analysis.summary,
        hint: hint(text),
        highlight,
        suspected_mods,
        swoop_involved: analysis.swoop_involved,
        suspects: analysis.suspects,
    }
}

/// Common crashes, in plain words. The first that matches wins.
fn hint(text: &str) -> Option<String> {
    let has = |s: &str| text.contains(s);
    let lower = text.to_ascii_lowercase();
    let hint = if has("java.lang.OutOfMemoryError") || has("Out of memory") {
        "The game ran out of memory. Give the instance more memory in its settings, or use fewer \
         mods or a smaller resource pack."
    } else if has("UnsupportedClassVersionError") {
        "A mod was built for a newer Java than this instance uses. Choose a newer Java in the \
         instance's advanced settings, or use a version of the mod for this game version."
    } else if has("DuplicateModsFoundException")
        || has("Found duplicate mods")
        || has("Duplicate mods")
    {
        "The same mod is installed twice. Remove one of the copies from Mods."
    } else if has("Incompatible mods found")
        || has("Mod resolution failed")
        || has("ModResolutionException")
        || has("Missing or unsupported mandatory dependencies")
        || has("requires any version of")
        || has("Could not find required mod")
    {
        "Some mods need other mods, or other versions of them. The report lists which; add or \
         update those mods."
    } else if has("MixinApplyError")
        || has("InvalidInjectionException")
        || has("Mixin apply failed")
        || has("MixinTransformerError")
    {
        "A mod couldn't change the game's code. It's usually a mod made for a different game \
         version, or two mods that don't work together."
    } else if has("NoClassDefFoundError") || has("ClassNotFoundException") {
        "A mod is missing a library or another mod it needs, or it's made for a different game \
         version or loader."
    } else if lower.contains("pixel format not accelerated")
        || has("GLFW error 65542")
        || has("GLFW error 65543")
        || has("No OpenGL context")
        || has("WGL: The driver does not appear to support OpenGL")
    {
        "The game couldn't start its graphics. Updating your graphics driver usually fixes this."
    } else if (has("EXCEPTION_ACCESS_VIOLATION") || has("SIGSEGV") || has("SIGBUS"))
        && [
            "atio6axx", "ig9icd", "ig7icd", "ig75icd", "nvoglv", "amdvlk", "lwjgl", "opengl",
        ]
        .iter()
        .any(|d| lower.contains(d))
    {
        "Java crashed inside the graphics driver or the game's graphics library. Updating your \
         graphics driver usually helps; shader packs and some performance mods can also cause it."
    } else if has("EXCEPTION_ACCESS_VIOLATION") || has("SIGSEGV") || has("SIGBUS") {
        "Java itself crashed (in native code, outside the game). Updating your graphics driver \
         or trying another Java version can help."
    } else if has("ConcurrentModificationException") {
        "Two parts of the game changed the same thing at once, which is usually a mod bug. The \
         first lines of the report name the mod's code."
    } else {
        return None;
    };
    Some(hint.split_whitespace().collect::<Vec<_>>().join(" "))
}

// ---------- files ----------

/// Crash reports and JVM crash logs the game may leave.
fn crash_files(game_dir: &Path) -> HashSet<PathBuf> {
    let mut out = HashSet::new();
    for dir in [game_dir.join("crash-reports"), game_dir.to_path_buf()] {
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for e in entries.flatten() {
                let name = e.file_name().to_string_lossy().into_owned();
                let is_report = dir.ends_with("crash-reports")
                    && name.starts_with("crash-")
                    && name.ends_with(".txt");
                let is_native = name.starts_with("hs_err_pid") && name.ends_with(".log");
                if is_report || is_native {
                    out.insert(e.path());
                }
            }
        }
    }
    out
}

/// The newest crash file written since `started` that wasn't there before. Crash reports
/// are preferred over JVM logs: they name the Java code.
fn newest_new(game_dir: &Path, before: &HashSet<PathBuf>, started: SystemTime) -> Option<PathBuf> {
    let mut fresh: Vec<(bool, SystemTime, PathBuf)> = crash_files(game_dir)
        .into_iter()
        .filter(|p| !before.contains(p))
        .filter_map(|p| {
            let modified = std::fs::metadata(&p).and_then(|m| m.modified()).ok()?;
            (modified >= started).then(|| (p.extension().is_some_and(|e| e == "txt"), modified, p))
        })
        .collect();
    fresh.sort();
    fresh.pop().map(|(_, _, p)| p)
}

fn tail(text: &str, lines: usize) -> String {
    let all: Vec<&str> = text.lines().collect();
    all[all.len().saturating_sub(lines)..].join("\n")
}

fn ms(t: SystemTime) -> u64 {
    // The mod records whole milliseconds; allow for clock granularity.
    t.duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64)
        .saturating_sub(2000)
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_slice(&std::fs::read(path).ok()?).ok()
}

/// A settings file to change and write back: `{}` when there's none yet. One that exists
/// but isn't a JSON object (half-written in a crash, edited by hand) is never replaced:
/// it's copied to `<name>.bak` and the change is refused, so the player's settings survive.
fn read_for_update(path: &Path) -> Result<Value> {
    let bytes = match std::fs::read(path) {
        Ok(b) => b,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(json!({})),
        Err(e) => return Err(e).with_context(|| format!("reading {}", path.display())),
    };
    match serde_json::from_slice::<Value>(&bytes) {
        Ok(v) if v.is_object() => Ok(v),
        _ => {
            let mut bak = path.as_os_str().to_owned();
            bak.push(".bak");
            let _ = std::fs::write(&bak, &bytes);
            anyhow::bail!(
                "{} isn't valid JSON, so Swoop left it as it is (a copy is in {})",
                path.display(),
                Path::new(&bak).display()
            )
        }
    }
}

fn write_json(path: &Path, value: &Value) -> Result<()> {
    crate::net::write_atomic(path, &serde_json::to_vec_pretty(value)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn on(ids: &[&str]) -> HashSet<String> {
        ids.iter().map(|s| s.to_string()).collect()
    }

    /// A real 1.8.9 crash report, from forcing a crash in a test instance with
    /// SWOOP_SAFETY_CRASH=perf.entityculling (see mods/swoop-1.8.9/.../mc/dev/SafetyDevCrash.java).
    const REPORT: &str = include_str!("safety/testdata/crash-entityculling.txt");
    /// The same, with nothing pointing at a module (SWOOP_SAFETY_CRASH=core).
    const REPORT_CORE: &str = include_str!("safety/testdata/crash-core.txt");

    #[test]
    fn blames_the_module_in_a_real_crash_report() {
        let a = analyse(REPORT, &on(&["perf.entityculling", "perf.chunks", "fps"]));
        assert!(a.swoop_involved);
        assert_eq!(a.culprit.as_deref(), Some("perf.entityculling"));
        assert!(a.summary.contains("Swoop test crash"), "{}", a.summary);
    }

    #[test]
    fn reads_a_report_for_the_viewer() {
        let r = read_report(REPORT);
        assert!(r.swoop_involved);
        assert_eq!(r.suspects, ["perf.entityculling"]);
        let lines: Vec<&str> = REPORT.lines().collect();
        let marked: Vec<&str> = r.highlight.iter().map(|i| lines[*i].trim()).collect();
        assert!(marked[0].starts_with("Description: "), "{marked:?}");
        assert!(marked[1].starts_with("java.lang.RuntimeException"));
        assert!(marked[2].starts_with("at com.swoopclient.mc.perf.EntityCulling"));
        assert_eq!(r.hint, None);

        let oom = "Description: Ticking\n\njava.lang.OutOfMemoryError: Java heap space\n\tat a.B.c(B.java:1)\nCaused by: x.Y: z\n\tat d.E.f(E.java:2)\n-- Head --\nSuspected Mods: Sodium (sodium), Iris (iris)\n";
        let r = read_report(oom);
        assert!(r.hint.unwrap().contains("ran out of memory"));
        assert_eq!(r.highlight, [0, 2, 3, 4, 5, 7]);
        assert_eq!(r.suspected_mods, ["Sodium (sodium)", "Iris (iris)"]);
        assert!(!r.swoop_involved);

        let native = "# A fatal error has been detected by the Java Runtime Environment:\n#\n#  SIGSEGV (0xb) at pc=0x1\n# Problematic frame:\n# C  [libnvoglv.so+0x1]\n";
        let r = read_report(native);
        assert_eq!(r.highlight, [3, 4]);
        assert!(r.hint.unwrap().contains("graphics driver"));
        assert!(
            read_report("Suspected Mods: NONE")
                .suspected_mods
                .is_empty()
        );
    }

    #[test]
    fn module_that_was_off_is_not_blamed() {
        let a = analyse(REPORT, &on(&["perf.chunks"]));
        assert_eq!(a.culprit, None);
    }

    #[test]
    fn core_crashes_turn_nothing_off() {
        let a = analyse(REPORT_CORE, &on(&["perf.entityculling", "fps"]));
        assert!(a.swoop_involved);
        assert_eq!(a.culprit, None);
        assert!(a.suspects.is_empty());
    }

    #[test]
    fn mixin_failures_name_the_mixin() {
        let log = "[main/ERROR]: Mixin apply for mod swoop failed swoop-perf.mixins.json:ChunkBuilderMixin from mod swoop -> net.minecraft.client.render.chunk.ChunkBuilder: org.spongepowered.asm.mixin.injection.throwables.InvalidInjectionException: Critical injection failure";
        let a = analyse(log, &on(&["perf.chunks", "perf.entityculling"]));
        assert_eq!(a.culprit.as_deref(), Some("perf.chunks"));
    }

    #[test]
    fn a_skipped_cosmetic_hook_is_not_blamed_for_a_crash() {
        let log = "[main/WARN]: Mixin apply for mod swoop_core failed swoop-cosmetics.mixins.json:CosmeticsRendererMixin from mod swoop_core -> net.minecraft.class_1: InvalidInjectionException\njava.lang.NullPointerException: boom\n\tat com.example.other.Mod.tick(Mod.java:3)\n";
        assert!(!analyse(log, &on(&["fps"])).swoop_involved);
    }

    #[test]
    fn package_only_blame_needs_exactly_one_module_on() {
        let trace = "java.lang.IllegalStateException: boom\n\tat com.swoopclient.mc.tweaks.mixin.TweaksGameRendererMixin.handler(TweaksGameRendererMixin.java:40)\n";
        assert_eq!(
            analyse(trace, &on(&["zoom"])).culprit.as_deref(),
            Some("zoom")
        );
        let both = analyse(trace, &on(&["zoom", "nofog"]));
        assert_eq!(both.culprit, None);
        assert_eq!(both.suspects.len(), 2);
    }

    #[test]
    fn handler_frames_count_as_swoop_but_blame_nothing() {
        let trace = "java.lang.NullPointerException\n\tat net.minecraft.class_1600.handler$zca000$swoop$onTick(class_1600.java:5838)\n\tat com.swoopclient.mc.perf.EntityCulling.render(EntityCulling.java:1)\n";
        let a = analyse(trace, &on(&["perf.entityculling"]));
        assert!(a.swoop_involved);
        assert_eq!(
            a.culprit, None,
            "the deepest Swoop frame doesn't name a module"
        );
        assert_eq!(a.suspects, ["perf.entityculling"]);
    }

    #[test]
    fn hud_module_classes_map_by_name() {
        let trace = "java.lang.NullPointerException\n\tat com.swoopclient.mc.hud.modules.KeystrokesModule.render(KeystrokesModule.java:12)\n";
        assert_eq!(
            analyse(trace, &on(&["keystrokes"])).culprit.as_deref(),
            Some("keystrokes")
        );
    }

    #[test]
    fn vanilla_crashes_leave_swoop_alone() {
        let trace = "Description: Unexpected error\n\njava.lang.OutOfMemoryError: Java heap space\n\tat net.minecraft.client.MinecraftClient.tick(MinecraftClient.java:1)\n";
        let a = analyse(trace, &on(&["fps"]));
        assert!(!a.swoop_involved);
        assert_eq!(a.culprit, None);
        assert_eq!(
            a.summary,
            "Unexpected error: java.lang.OutOfMemoryError: Java heap space"
        );
    }

    #[test]
    fn native_crash_summary() {
        let hs = "#\n# A fatal error has been detected by the Java Runtime Environment:\n#\n# Problematic frame:\n# C  [liblwjgl.dylib+0x1234]  Java_org_lwjgl_opengl_GL11_nglDrawArrays\n";
        assert!(summarize(hs).contains("liblwjgl.dylib"));
    }

    #[test]
    fn end_to_end_on_disk() {
        let dir = std::env::temp_dir().join(format!("swoop-safety-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("config")).unwrap();
        std::fs::write(dir.join("config/swoop.json"), r#"{"ui":{"theme":"swoop"},"modules":{"perf.entityculling":{"enabled":true,"settings":{"x":1}}}}"#).unwrap();
        let w = watch(&dir);
        // Clean exit: nothing.
        assert_eq!(w.finish(Some(0), false).unwrap(), None);
        // Stop button: nothing.
        assert_eq!(w.finish(None, true).unwrap(), None);
        // Killed from outside (a signal), no crash report: not a crash.
        assert_eq!(w.finish(None, false).unwrap(), None);
        // A clean exit after the graphics couldn't start (26.x): a crash notice.
        std::fs::create_dir_all(dir.join("logs")).unwrap();
        std::fs::write(
            dir.join("logs/latest.log"),
            "[x] [Render thread/WARN]: Failed to create window: \ncom.mojang.blaze3d.platform.Window$WindowInitFailed: No supported graphics backend was found.\n",
        )
        .unwrap();
        let info = w.finish(Some(0), false).unwrap().unwrap();
        assert!(info.summary.starts_with(crate::startup::GRAPHICS_FAILED));
        assert!(info.disabled.is_empty());
        std::fs::remove_dir_all(dir.join("logs")).unwrap();
        // A crash report appears.
        std::fs::create_dir_all(dir.join("crash-reports")).unwrap();
        std::fs::write(
            dir.join("crash-reports/crash-2026-12-17_10.00.00-client.txt"),
            REPORT,
        )
        .unwrap();
        let info = w.finish(Some(255), false).unwrap().unwrap();
        assert_eq!(info.disabled, ["perf.entityculling"]);
        let cfg = read_json(&dir.join("config/swoop.json")).unwrap();
        assert_eq!(cfg["modules"]["perf.entityculling"]["enabled"], false);
        assert_eq!(
            cfg["modules"]["perf.entityculling"]["settings"]["x"], 1,
            "settings are kept"
        );
        assert_eq!(cfg["ui"]["theme"], "swoop", "other keys are kept");
        assert_eq!(disabled_after_crash(&dir).len(), 1);
        reenable(&dir, "perf.entityculling").unwrap();
        assert!(disabled_after_crash(&dir).is_empty());
        assert_eq!(
            read_json(&dir.join("config/swoop.json")).unwrap()["modules"]["perf.entityculling"]["enabled"],
            true
        );

        // A settings file cut short in a crash is never replaced with `{}`.
        let broken = br#"{"ui":{"theme":"swoop"},"modules":{"#;
        std::fs::write(dir.join("config/swoop.json"), broken).unwrap();
        assert!(reenable(&dir, "perf.entityculling").is_err());
        assert_eq!(
            std::fs::read(dir.join("config/swoop.json")).unwrap(),
            broken
        );
        assert_eq!(
            std::fs::read(dir.join("config/swoop.json.bak")).unwrap(),
            broken
        );
        let info = w.finish(Some(255), false).unwrap().unwrap();
        assert!(info.disabled.is_empty());
        assert_eq!(
            std::fs::read(dir.join("config/swoop.json")).unwrap(),
            broken
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
