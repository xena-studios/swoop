//! The macOS menu bar (Swoop, File, Edit, View, Game, Window, Help), the Dock menu (recent
//! instances; Game → Play Recent lists the same) and the About panel.
//!
//! Items that need no screen (Quit, folders, web pages) are handled here; the rest go to the
//! web view as an `swoop:menu` event (web/apps/app/src/lib/menu.ts). If the launcher window
//! is closed (it closes while a game runs), it's reopened and the command waits in
//! `PENDING` until the new page asks for it with `menu_pending`.
//!
//! Windows and Linux draw their own title bar without a native menu bar, so this is
//! macOS only. Settings → Help has the same Help items and About on every platform
//! (web/apps/app/src/lib/help.ts, over `diagnostics`, `show_logs_folder` and `about`).

use crate::AppState;
use std::sync::Mutex;
use tauri::image::Image;
use tauri::menu::{
    AboutMetadata, Menu, MenuBuilder, MenuEvent, MenuItem, PredefinedMenuItem, SubmenuBuilder,
};
use tauri::{AppHandle, Manager, Wry};
use tauri_plugin_opener::OpenerExt;

const WINDOW: &str = "main";
const HELP: &str = "https://swoopclient.com/docs/";
const LEGAL: &str = "https://swoopclient.com/legal/";
const SOURCE: &str = "https://github.com/xena-studios/swoop";
const WEBSITE: &str = "https://swoopclient.com";
const COPYRIGHT: &str = "© 2026 Xena Studios · AGPL-3.0";

/// How many recent instances Game → Play Recent and the Dock menu list.
const RECENT: usize = 5;

/// A command for a launcher window that wasn't open yet.
static PENDING: Mutex<Option<String>> = Mutex::new(None);

/// Start an instance from Play Recent or the Dock menu. The game starts whether or not the
/// launcher window is open; if it's already running, the launcher comes forward instead.
pub(crate) fn launch_recent(app: &AppHandle, name: &str) {
    let app = app.clone();
    let name = name.to_string();
    tauri::async_runtime::spawn(async move {
        let state = app.state::<AppState>();
        if state.running.lock().unwrap().contains_key(&name) {
            crate::runtime::show_launcher(&app);
            return;
        }
        if let Err(e) = crate::play(app.clone(), state, name.clone(), None).await {
            eprintln!("couldn't start {name} from the menu: {e}");
            crate::runtime::show_launcher(&app);
        }
    });
}

/// Build the menu bar again, so Play Recent lists what was just played. macOS only.
pub(crate) fn refresh(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    {
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || match build(&handle) {
            Ok(menu) => {
                let _ = handle.set_menu(menu);
            }
            Err(e) => eprintln!("couldn't rebuild the menu: {e}"),
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = app;
}

/// The Dock icon's menu (right-click or hold): the recent instances, like Play Recent.
/// Tauri has no Dock menu, so this answers AppKit's `applicationDockMenu:` on the app
/// delegate Tauri (tao) installs, building the menu fresh each time it opens.
#[cfg(target_os = "macos")]
pub(crate) mod dock {
    use super::RECENT;
    use crate::AppState;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
    use objc2::{MainThreadMarker, MainThreadOnly, define_class, msg_send, sel};
    use objc2_app_kit::{NSApplication, NSMenu, NSMenuItem};
    use objc2_foundation::{NSObject, NSString};
    use std::sync::OnceLock;
    use tauri::{AppHandle, Manager};

    static APP: OnceLock<AppHandle> = OnceLock::new();

    thread_local! {
        /// Menu items hold their target weakly; this keeps it alive (main thread only).
        static TARGET: Retained<Target> = {
            let mtm = MainThreadMarker::new().expect("the Dock menu lives on the main thread");
            // SAFETY: NSObject's init on a freshly allocated object of a subclass with no ivars.
            unsafe { msg_send![Target::alloc(mtm), init] }
        };
    }

    define_class!(
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[name = "SwoopDockTarget"]
        struct Target;

        impl Target {
            #[unsafe(method(launchRecent:))]
            fn launch_recent(&self, item: &NSMenuItem) {
                if let Some(app) = APP.get() {
                    super::launch_recent(app, &item.title().to_string());
                }
            }
        }
    );

    unsafe extern "C-unwind" fn dock_menu(
        _this: *mut AnyObject,
        _cmd: Sel,
        _sender: *mut AnyObject,
    ) -> *mut NSMenu {
        let (Some(app), Some(mtm)) = (APP.get(), MainThreadMarker::new()) else {
            return std::ptr::null_mut();
        };
        let recent = swoop_core::profile::recent(&app.state::<AppState>().dirs, RECENT);
        if recent.is_empty() {
            return std::ptr::null_mut();
        }
        let menu = NSMenu::new(mtm);
        TARGET.with(|target| {
            for inst in &recent {
                // SAFETY: a fresh item, with a selector Target implements.
                let item = unsafe {
                    NSMenuItem::initWithTitle_action_keyEquivalent(
                        NSMenuItem::alloc(mtm),
                        &NSString::from_str(&inst.name),
                        Some(sel!(launchRecent:)),
                        &NSString::from_str(""),
                    )
                };
                // SAFETY: TARGET lives for the whole main thread, so the weak target never dangles.
                unsafe { item.setTarget(Some(target)) };
                menu.addItem(&item);
            }
        });
        Retained::autorelease_return(menu)
    }

    /// Add `applicationDockMenu:` to the app delegate. Call once, after the app has started.
    pub(crate) fn install(app: &AppHandle) {
        if APP.set(app.clone()).is_err() {
            return;
        }
        let Some(class) = AnyClass::get(c"TaoAppDelegateParent") else {
            eprintln!("no app delegate to add the Dock menu to");
            return;
        };
        // SAFETY: the runtime calls an IMP with the signature it was registered with below.
        let imp: Imp = unsafe {
            std::mem::transmute::<
                unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> *mut NSMenu,
                Imp,
            >(dock_menu)
        };
        // SAFETY: the class exists, and "@@:@" (returns an object; takes self, _cmd and the
        // application) matches dock_menu. Adding a method AppKit looks up lazily is allowed
        // after the class is in use.
        let added = unsafe {
            objc2::ffi::class_addMethod(
                class as *const AnyClass as *mut AnyClass,
                sel!(applicationDockMenu:),
                imp,
                c"@@:@".as_ptr(),
            )
        };
        if !added.as_bool() {
            eprintln!("the app delegate already has a Dock menu");
            return;
        }
        // AppKit may have noted what the delegate answers when it was set: set it again.
        if let Some(mtm) = MainThreadMarker::new() {
            let ns_app = NSApplication::sharedApplication(mtm);
            if let Some(delegate) = ns_app.delegate() {
                ns_app.setDelegate(None);
                ns_app.setDelegate(Some(&delegate));
            }
        }
    }
}

pub(crate) fn build(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let item = |id: &str, text: &str, accel: Option<&str>| {
        MenuItem::with_id(app, format!("menu:{id}"), text, true, accel)
    };

    let swoop = SubmenuBuilder::new(app, "Swoop")
        .item(&PredefinedMenuItem::about(
            app,
            Some("About Swoop"),
            Some(about_panel()),
        )?)
        .item(&item("updates", "Check for Updates…", None)?)
        .separator()
        .item(&item("settings", "Settings…", Some("CmdOrCtrl+,"))?)
        .separator()
        .item(&PredefinedMenuItem::services(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::hide(app, Some("Hide Swoop"))?)
        .item(&PredefinedMenuItem::hide_others(app, None)?)
        .item(&PredefinedMenuItem::show_all(app, None)?)
        .separator()
        .item(&item("quit", "Quit Swoop", Some("CmdOrCtrl+Q"))?)
        .build()?;

    let file = SubmenuBuilder::new(app, "File")
        .item(&item("new", "New Instance", Some("CmdOrCtrl+N"))?)
        .item(&item("import", "Import Modpack…", Some("CmdOrCtrl+O"))?)
        .item(&item("join", "Join Server…", Some("CmdOrCtrl+J"))?)
        .separator()
        .item(&item("instances-folder", "Show Instances Folder", None)?)
        .separator()
        .item(&PredefinedMenuItem::close_window(app, None)?)
        .build()?;

    let edit = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;

    let view = SubmenuBuilder::new(app, "View")
        .item(&item("home", "Play", Some("CmdOrCtrl+1"))?)
        .item(&item("instances", "Library", Some("CmdOrCtrl+2"))?)
        .item(&item("mods", "Discover", Some("CmdOrCtrl+3"))?)
        .item(&item("wardrobe", "Wardrobe", Some("CmdOrCtrl+4"))?)
        .item(&item("store", "Store", Some("CmdOrCtrl+5"))?)
        .item(&item("host", "Host", Some("CmdOrCtrl+6"))?);
    #[cfg(debug_assertions)]
    let view = view
        .separator()
        .item(&item("reload", "Reload", Some("CmdOrCtrl+R"))?);
    let view = view
        .separator()
        .item(&PredefinedMenuItem::fullscreen(
            app,
            Some("Enter Full Screen"),
        )?)
        .build()?;

    // Instances played last, newest first; choosing one starts it.
    let recent = swoop_core::profile::recent(&app.state::<AppState>().dirs, RECENT);
    let mut recent_menu = SubmenuBuilder::new(app, "Play Recent");
    for inst in &recent {
        recent_menu = recent_menu.item(&MenuItem::with_id(
            app,
            format!("menu:recent:{}", inst.name),
            &inst.name,
            true,
            None::<&str>,
        )?);
    }
    if recent.is_empty() {
        recent_menu = recent_menu.item(&MenuItem::with_id(
            app,
            "menu:recent-none",
            "Nothing Played Yet",
            false,
            None::<&str>,
        )?);
    }
    let recent_menu = recent_menu.build()?;

    let game = SubmenuBuilder::new(app, "Game")
        .item(&item(
            "play",
            "Play Selected Instance",
            Some("CmdOrCtrl+Enter"),
        )?)
        .item(&recent_menu)
        .item(&item("stop", "Stop Game", Some("CmdOrCtrl+."))?)
        .separator()
        .item(&item("game-folder", "Show Game Folder", None)?)
        .item(&item("console", "Show Console", Some("CmdOrCtrl+L"))?)
        .build()?;

    let window = SubmenuBuilder::new(app, "Window")
        .minimize()
        .maximize()
        .separator()
        .item(&PredefinedMenuItem::bring_all_to_front(app, None)?)
        .build()?;

    let help = SubmenuBuilder::new(app, "Help")
        .item(&item("help", "Swoop Help", None)?)
        .item(&item("report", "Report a Problem…", None)?)
        .item(&item("logs", "Show Logs Folder", None)?)
        .separator()
        .item(&item("legal", "Legal and Licences", None)?)
        .item(&item("source", "Source Code", None)?)
        .build()?;

    let menu = MenuBuilder::new(app)
        .items(&[&swoop, &file, &edit, &view, &game, &window, &help])
        .build()?;
    // macOS adds the window list to Window and a search field to Help.
    #[cfg(target_os = "macos")]
    {
        window.set_as_windows_menu_for_nsapp()?;
        help.set_as_help_menu_for_nsapp()?;
    }
    Ok(menu)
}

/// The About panel: icon, name, version (with the build's commit), copyright and credits.
fn about_panel() -> AboutMetadata<'static> {
    AboutMetadata {
        name: Some("Swoop".into()),
        version: Some(env!("CARGO_PKG_VERSION").into()),
        // Shown in brackets after the version; without it macOS repeats the version.
        short_version: option_env!("SWOOP_COMMIT").map(Into::into),
        copyright: Some(COPYRIGHT.into()),
        credits: Some(CREDITS.into()),
        website: Some(WEBSITE.into()),
        icon: Image::from_bytes(include_bytes!("../../../assets/brand/icons/128x128@2x.png")).ok(),
        ..Default::default()
    }
}

const CREDITS: &str = "\
Swoop is open source: the launcher and mod under AGPL-3.0, the server plugin under MPL-2.0 \
and the protocol under MIT.

Built with Tauri, React, TanStack, Fabric, Legacy Fabric, Forge, NeoForge, Mixin and Azul Zulu. Mods and \
packs come from Modrinth. Fonts: Epilogue, DM Sans, DM Mono and Pixelify Sans (OFL).

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft. \
Minecraft is a trademark of Mojang Synergies AB. Update notes © Mojang Studios, \
loaded from Mojang's servers.";

pub(crate) fn on_event(app: &AppHandle, event: &MenuEvent) {
    let Some(id) = event.id().as_ref().strip_prefix("menu:") else {
        return;
    };
    if let Some(name) = id.strip_prefix("recent:") {
        return launch_recent(app, name);
    }
    let dirs = &app.state::<AppState>().dirs;
    match id {
        "quit" => app.exit(0),
        "instances-folder" => open_folder(app, &dirs.root.join("instances")),
        "logs" => open_logs(app),
        "help" => open_url(app, HELP),
        "legal" => open_url(app, LEGAL),
        "source" => open_url(app, SOURCE),
        #[cfg(debug_assertions)]
        "reload" => {
            if let Some(w) = app.get_webview_window(WINDOW) {
                let _ = w.eval("location.reload()");
            }
        }
        // Everything else is a screen's job.
        other => send_to_screen(app, other),
    }
}

fn send_to_screen(app: &AppHandle, command: &str) {
    match app.get_webview_window(WINDOW) {
        Some(window) => {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
            let detail = serde_json::to_string(command).unwrap_or_default();
            let _ = window.eval(format!(
                "window.dispatchEvent(new CustomEvent('swoop:menu', {{ detail: {detail} }}))"
            ));
        }
        None => {
            *PENDING.lock().unwrap() = Some(command.to_string());
            crate::runtime::show_launcher(app);
        }
    }
}

/// The launcher's logs folder, with a fresh `diagnostics.txt` in it for a report.
fn open_logs(app: &AppHandle) {
    let logs = app.state::<AppState>().dirs.root.join("logs");
    if let Err(e) = std::fs::create_dir_all(&logs)
        .and_then(|_| std::fs::write(logs.join("diagnostics.txt"), diagnostics_text(app)))
    {
        eprintln!("couldn't write diagnostics: {e}");
    }
    open_folder(app, &logs);
}

fn open_folder(app: &AppHandle, path: &std::path::Path) {
    let _ = std::fs::create_dir_all(path);
    if let Err(e) = app.opener().open_path(path.to_string_lossy(), None::<&str>) {
        eprintln!("couldn't open {}: {e}", path.display());
    }
}

fn open_url(app: &AppHandle, url: &str) {
    if let Err(e) = app.opener().open_url(url, None::<&str>) {
        eprintln!("couldn't open {url}: {e}");
    }
}

/// The command a just-reopened launcher window should carry out, once.
#[tauri::command]
pub(crate) fn menu_pending() -> Option<String> {
    PENDING.lock().unwrap().take()
}

/// Settings → Help → Show logs folder (Help → Show Logs Folder on macOS).
#[tauri::command]
pub(crate) fn show_logs_folder(app: AppHandle) {
    open_logs(&app);
}

/// What the macOS About panel shows, for Settings → Help → About on every platform.
#[derive(serde::Serialize)]
pub(crate) struct About {
    version: &'static str,
    /// The build's commit, when the build recorded one.
    commit: Option<&'static str>,
    copyright: &'static str,
    credits: &'static str,
    website: &'static str,
}

#[tauri::command]
pub(crate) fn about() -> About {
    About {
        version: env!("CARGO_PKG_VERSION"),
        commit: option_env!("SWOOP_COMMIT"),
        copyright: COPYRIGHT,
        credits: CREDITS,
        website: WEBSITE,
    }
}

/// What a problem report needs: versions, platform, Java runtimes and instances. Paths are
/// shown relative to the home folder, so the report carries no user name.
#[tauri::command]
pub(crate) fn diagnostics(app: AppHandle) -> String {
    diagnostics_text(&app)
}

fn diagnostics_text(app: &AppHandle) -> String {
    let state = app.state::<AppState>();
    let dirs = &state.dirs;
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_default();
    let tidy = |p: &std::path::Path| {
        let s = p.to_string_lossy().into_owned();
        if !home.is_empty() && s.starts_with(&home) {
            format!("~{}", &s[home.len()..])
        } else {
            s
        }
    };
    let mut out = String::new();
    out.push_str(&format!("Swoop {}", env!("CARGO_PKG_VERSION")));
    if let Some(commit) = option_env!("SWOOP_COMMIT") {
        out.push_str(&format!(" ({commit})"));
    }
    out.push_str(&format!(
        "\nOS: {} {}\n",
        std::env::consts::OS,
        std::env::consts::ARCH
    ));
    out.push_str(&format!("Data folder: {}\n", tidy(&dirs.root)));
    let java: Vec<String> = std::fs::read_dir(dirs.java())
        .map(|d| {
            d.flatten()
                .filter(|e| e.path().is_dir())
                .map(|e| e.file_name().to_string_lossy().into_owned())
                .collect()
        })
        .unwrap_or_default();
    out.push_str(&format!(
        "Java: {}\n",
        if java.is_empty() {
            "none yet".into()
        } else {
            java.join(", ")
        }
    ));
    let running: Vec<String> = state.running.lock().unwrap().keys().cloned().collect();
    out.push_str("Instances:\n");
    for inst in swoop_core::instance::list(dirs).unwrap_or_default() {
        let live = if running.contains(&inst.name) {
            " (running)"
        } else {
            ""
        };
        out.push_str(&format!(
            "  {} · {} · {}{live}\n",
            inst.name, inst.game_version, inst.loader
        ));
    }
    out
}
