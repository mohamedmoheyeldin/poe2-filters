// No console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod adaptive;
mod cloud;
mod deeplink;
mod filters;
mod paths;
mod site;

use filters::{Settings, State};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;
use tauri::Manager as _;
use tauri::Emitter as _;
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_deep_link::DeepLinkExt as _;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::UpdaterExt;

/// Name of the login entry (Windows Run value, macOS LaunchAgent, Linux .desktop).
/// The Windows uninstaller removes the same name (see windows/hooks.nsh).
const LOGIN_ENTRY: &str = "PoE2 Filter";
/// The login entry's name before Beta V1, when the app was called "PoE2 Filter Updater".
#[cfg(not(target_os = "macos"))]
const OLD_LOGIN_ENTRY: &str = "PoE2 Filter Updater";

/// How often the background checker wakes up to see if an update is due.
const WAKE_EVERY: Duration = Duration::from_secs(15 * 60);
/// Retry this soon after a failure (e.g. no network right after login).
const RETRY_AFTER: u64 = 10 * 60;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    // Started at login: the tray icon and the filter checker, with no window until it's opened.
    let background = args.iter().any(|a| a == "--background");
    // Started by the checker when a new version is out: the Tauri runtime with no window, just
    // long enough for the signed updater to install it.
    let self_update = args.iter().any(|a| a == "--self-update");

    // The player chose "quit completely": nothing of the app runs unless they open it.
    if background && !Settings::load().keep_running {
        return;
    }

    let mut builder = tauri::Builder::default();
    // A test build runs next to the installed app (its own settings, see filters::TEST_BUILD).
    if !self_update && !filters::TEST_BUILD {
        // One copy only. Opening the app again (Start menu, desktop icon) while it sits in the tray
        // shows the window of the running copy instead of starting a second one.
        // A poe2filters:// link opened on the site starts a second copy with the link: the
        // deep-link feature passes it on to on_open_url below, in this copy.
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if !argv.iter().any(|a| a == "--background") {
                show_window(app);
            }
        }));
    }
    let app = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::Builder::new().args(["--background"]).app_name(LOGIN_ENTRY).build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            load_view,
            apply,
            set_keep_running,
            set_start_at_login,
            install_plan,
            pick_folder,
            open_folder,
            remove_everything,
            check_app_update,
            install_app_update,
            cloud_view,
            cloud_unlock,
            cloud_connect,
            cloud_save,
            cloud_set_auto,
            cloud_sync_now,
            cloud_disconnect,
            cloud_open_dashboard,
            cloud_open_website,
            open_contact_email,
            site_browse,
            site_resolve,
            open_site_filter,
            open_link,
            adaptive_view,
            adaptive_save,
            adaptive_preview,
            adaptive_character,
            adaptive_would_show,
            adaptive_test_alert,
            adaptive_dismiss_reload,
            adaptive_looks,
            adaptive_pick_log,
            adaptive_pack_reset,
            adaptive_report,
            take_install_link
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() != "main" {
                    return;
                }
                let app = window.app_handle().clone();
                if !close_asked() {
                    // First close: ask once whether to keep running in the background.
                    api.prevent_close();
                    std::thread::spawn(move || ask_keep_running(&app));
                    return;
                }
                if !Settings::load().keep_running {
                    // Quit completely: ends this process, its tray icon and its checker.
                    app.exit(0);
                    return;
                }
                // Keep running: the window (and its web view) is closed to free memory, the tray
                // icon and the checker stay. ExitRequested below keeps the process alive.
                let _ = ensure_tray(&app);
                #[cfg(target_os = "macos")]
                let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }
        })
        .setup(move |app| {
            if self_update {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    install_update_quietly(&handle);
                    // Up to date (or the install didn't work): back to the tray, if the player wants it.
                    if Settings::load().keep_running {
                        start_background_now();
                    }
                    handle.exit(0);
                });
                return Ok(());
            }
            migrate_login_entry(app.handle());
            setup_install_links(app.handle(), background);
            // First start: save the defaults.
            if !filters::data_dir().join("settings.json").exists() {
                let _ = Settings::default().save();
            }
            // Make the login entry match the settings on every start. It can go missing (an
            // uninstall or reinstall removes it, a cleanup tool, a moved AppImage) and before this
            // nothing put it back until the next Save, so the app stayed closed after a restart.
            let _ = sync_login_entry(app.handle(), &Settings::load());
            if Settings::load().keep_running {
                // No tray on some Linux desktops (no AppIndicator support): the app still works,
                // it just can't be reopened from a tray icon.
                let _ = ensure_tray(app.handle());
            }
            if background {
                #[cfg(target_os = "macos")]
                let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            } else {
                open_window(app.handle())?;
            }
            // The filter checker lives in this process: it stops when the app quits.
            let handle = app.handle().clone();
            std::thread::spawn(move || run_checker(handle));
            // Adaptive Filtering: sleeps without reading anything unless the player turned it on
            // and confirmed how it works.
            adaptive::set_app(app.handle().clone());
            std::thread::spawn(adaptive::run);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while starting the app");

    app.run(|app, event| match event {
        // The last window was closed (not Quit): stay in the tray if the player wants that.
        tauri::RunEvent::ExitRequested { code: None, api, .. } => {
            if Settings::load().keep_running && close_asked() {
                api.prevent_exit();
            }
        }
        // macOS: clicking the Dock icon opens the window again.
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Reopen { .. } => show_window(app),
        _ => {
            let _ = app;
        }
    });
}

// ---------- "Install with the app" links from poe2filters.com ----------

/// Listen for poe2filters:// links. Each one is checked (deeplink::parse) and waits for the window,
/// which asks the player before anything is installed.
fn setup_install_links(app: &tauri::AppHandle, background: bool) {
    // Windows and Linux: point the link at this copy of the app on every start. The installers
    // register it too, but an AppImage or a moved app would otherwise keep a stale path.
    #[cfg(any(windows, target_os = "linux"))]
    {
        let _ = app.deep_link().register_all();
    }
    let handle = app.clone();
    app.deep_link().on_open_url(move |event| {
        if deeplink::receive(event.urls()) {
            show_window(&handle);
            let _ = handle.emit("install-link", ());
        }
    });
    // Started by the link itself (the app wasn't running): the window reads it once it is ready.
    if deeplink::receive(app.deep_link().get_current().ok().flatten().unwrap_or_default()) && background {
        show_window(app);
    }
}

/// The link waiting for the window, if any (see deeplink.rs). Taken once.
#[tauri::command]
fn take_install_link() -> Option<deeplink::Pending> {
    deeplink::take()
}

// ---------- window, tray and the close choice ----------

const TRAY_ID: &str = "main";
const TRAY_TOOLTIP: &str = "PoE2 Filter: running in the background to keep your filters updated";

/// The window is described in tauri.conf.json ("create": false) and made here, so background
/// mode never opens one.
fn open_window(app: &tauri::AppHandle) -> tauri::Result<()> {
    if let Some(cfg) = app.config().app.windows.iter().find(|w| w.label == "main") {
        tauri::WebviewWindowBuilder::from_config(app, cfg)?.build()?;
    }
    Ok(())
}

/// Bring the window back: from the tray, the Dock, or opening the app a second time.
fn show_window(app: &tauri::AppHandle) {
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    } else {
        let _ = open_window(app);
    }
}

/// The tray icon (Windows notification area, macOS menu bar, Linux AppIndicator).
fn ensure_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    if app.tray_by_id(TRAY_ID).is_some() {
        return Ok(());
    }
    let open = MenuItem::with_id(app, "open", "Open PoE2 Filter", true, None::<&str>)?;
    let update = MenuItem::with_id(app, "update", "Update filters now", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &update, &sep, &quit])?;
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(TRAY_TOOLTIP)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_window(app),
            "update" => {
                std::thread::spawn(update_now_from_tray);
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Reload Alert, tray layer: a gold dot on the tray icon and a tooltip that says what to do,
/// until the player says they reloaded. Display only.
/// Returns false when there is no tray icon to show it on.
pub(crate) fn tray_badge(app: &tauri::AppHandle, on: bool) -> bool {
    let Some(tray) = app.tray_by_id(TRAY_ID) else { return false };
    let _ = tray.set_tooltip(Some(if on { "PoE2 Filter: your filter was updated. Reload it in game." } else { TRAY_TOOLTIP }));
    let Some(icon) = app.default_window_icon() else { return false };
    if !on {
        let _ = tray.set_icon(Some(icon.clone()));
        return true;
    }
    let (w, h) = (icon.width() as i64, icon.height() as i64);
    let mut rgba = icon.rgba().to_vec();
    // A filled dot in the top-right corner, a third of the icon wide.
    let r = (w.min(h) / 3).max(2);
    let (cx, cy) = (w - r - 1, r);
    for y in 0..h {
        for x in 0..w {
            if (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r {
                let i = ((y * w + x) * 4) as usize;
                if i + 3 < rgba.len() {
                    rgba[i..i + 4].copy_from_slice(&[0xF2, 0xB1, 0x3C, 0xFF]);
                }
            }
        }
    }
    tray.set_icon(Some(tauri::image::Image::new_owned(rgba, w as u32, h as u32))).is_ok()
}

fn remove_tray(app: &tauri::AppHandle) {
    let _ = app.remove_tray_by_id(TRAY_ID);
}

fn close_asked() -> bool {
    filters::data_dir().join("close-asked").exists()
}

/// The first time the window is closed: explain the background mode and let the player choose.
fn ask_keep_running(app: &tauri::AppHandle) {
    let keep = app
        .dialog()
        .message(
            "PoE2 Filter can keep running in the background, with an icon next to the clock (in the menu bar on a Mac), \
             so your filters stay updated automatically.\n\nYou can change this any time in Settings.",
        )
        .title("Keep your filters updated?")
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::OkCancelCustom("Keep running in the background".into(), "Quit completely".into()))
        .blocking_show();
    mark_close_asked();
    let _ = apply_keep_running(app, keep);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.destroy();
    }
    if keep {
        #[cfg(target_os = "macos")]
        let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
        let _ = notify(
            "PoE2 Filter is still running",
            "It keeps your filters updated in the background. Click the icon next to the clock to open it, or right-click it to quit.",
        );
    } else {
        app.exit(0);
    }
}

/// Save the choice and make everything match it: the tray icon and the login entry.
/// Off stops every background part of the app: no tray, nothing at login, and the checker ends
/// with this process when the window closes.
fn apply_keep_running(app: &tauri::AppHandle, on: bool) -> Result<(), String> {
    let mut settings = Settings::load();
    settings.keep_running = on;
    settings.save()?;
    sync_login_entry(app, &settings)?;
    if on {
        ensure_tray(app).map_err(|e| e.to_string())?;
    } else {
        remove_tray(app);
    }
    Ok(())
}

/// Start at login when the player keeps the app running and left "Start when my computer starts"
/// on. Writing it again also repairs an entry that points at an old place.
fn sync_login_entry(app: &tauri::AppHandle, settings: &Settings) -> Result<bool, String> {
    // A test build never touches the login entry: that one belongs to the installed app.
    if filters::TEST_BUILD {
        return Ok(false);
    }
    let auto = settings.keep_running && settings.start_at_login;
    let autostart = app.autolaunch();
    if auto {
        autostart.enable().map_err(|e| format!("Could not set up start at login: {e}"))?;
    } else {
        autostart.disable().map_err(|e| format!("Could not remove start at login: {e}"))?;
    }
    Ok(auto)
}

/// Remember that the player has answered the first-close question (or set the switch).
/// Plain file work, so async commands run it through `blocking`.
fn mark_close_asked() {
    let _ = std::fs::create_dir_all(filters::data_dir());
    let _ = std::fs::write(filters::data_dir().join("close-asked"), b"1");
}

/// Forget the last cloud sync status. Plain file work, so async commands run it through `blocking`.
fn remove_cloud_status() {
    let _ = std::fs::remove_file(filters::data_dir().join("cloud-status.json"));
}

/// Settings › "Keep running in the background".
#[tauri::command]
async fn set_keep_running(app: tauri::AppHandle, on: bool) -> Result<View, String> {
    // File work stays off the async threads.
    let _ = blocking(mark_close_asked).await;
    apply_keep_running(&app, on)?;
    Ok(view(&app))
}

/// Settings › "Start when my computer starts".
#[tauri::command]
async fn set_start_at_login(app: tauri::AppHandle, on: bool) -> Result<View, String> {
    let mut settings = Settings::load();
    settings.start_at_login = on;
    settings.save()?;
    sync_login_entry(&app, &settings)?;
    Ok(view(&app))
}

/// Only one filter update at a time (the checker, the tray and the window can all start one).
static UPDATING: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn update_locked(settings: &Settings, state: &mut State) -> Result<filters::Report, String> {
    let _guard = UPDATING.lock().unwrap_or_else(|e| e.into_inner());
    filters::update(settings, state)
}

/// Tray › "Update filters now".
fn update_now_from_tray() {
    let settings = Settings::load();
    let mut state = State::load();
    match update_locked(&settings, &mut state) {
        Ok(r) if !r.updated.is_empty() => notify_updated(&r),
        Ok(r) => drop(notify("Filters are up to date", &format!("Nothing new right now ({} files checked).", r.unchanged))),
        Err(e) => drop(notify("Couldn't update the filters", &e)),
    }
}

pub(crate) fn notify(summary: &str, body: &str) -> Result<(), String> {
    let mut n = notify_rust::Notification::new();
    n.summary(summary).body(body).appname("PoE2 Filter");
    // Windows shows toasts under the app's Start-menu shortcut, which the installer
    // registers with the bundle identifier.
    #[cfg(windows)]
    n.app_id("io.github.mohamedmoheyeldin.poe2filters");
    n.show().map(|_| ()).map_err(|e| e.to_string())
}

/// Before Beta V1 the login entry was called "PoE2 Filter Updater". Remove that one and, if it
/// was on, add it again under the new name, so updates at login keep working.
#[cfg(not(target_os = "macos"))]
fn migrate_login_entry(app: &tauri::AppHandle) {
    let Ok(exe) = std::env::current_exe() else { return };
    let Ok(old) = auto_launch::AutoLaunchBuilder::new()
        .set_app_name(OLD_LOGIN_ENTRY)
        .set_app_path(&exe.to_string_lossy())
        .build()
    else {
        return;
    };
    if old.is_enabled().unwrap_or(false) {
        let _ = old.disable();
        let _ = app.autolaunch().enable();
    }
}

#[cfg(target_os = "macos")]
fn migrate_login_entry(_app: &tauri::AppHandle) {}

/// The filter checker. Runs in the app's own process (tray or window), so it stops when the app
/// quits. Updates the local filters when the player's schedule says so, and, while cloud sync is
/// connected, checks the account's cloud status every few hours (to warn before the 90-day
/// sign-in ends). Looks for a new version of the app once a day while the window is closed.
fn run_checker(app: tauri::AppHandle) {
    // Only one checker at a time (an older version may still be running one).
    let _ = std::fs::create_dir_all(filters::data_dir());
    let Ok(lock) = std::fs::File::create(filters::data_dir().join("background.lock")) else { return };
    if lock.try_lock().is_err() {
        return;
    }
    let mut login_update_done = false;
    let mut first = true;
    loop {
        if !first {
            std::thread::sleep(WAKE_EVERY);
        }
        first = false;
        // "Remove everything" deleted the settings: nothing to keep updated.
        if !filters::data_dir().join("settings.json").exists() {
            continue;
        }
        let settings = Settings::load();
        let schedule = settings.schedule;
        let cloud_on = cloud::connected();
        let local_work = schedule.runs_at_login() && !(schedule.interval().is_none() && login_update_done);
        // Nothing installed yet: the first Install in the window does the first update.
        let installed = !State::load().installed.is_empty() || !settings.site.is_empty();
        if local_work && installed {
            let state = State::load();
            let now = filters::now();
            let due = match schedule.interval() {
                // "At login": until one update works.
                None => true,
                Some(every) => {
                    let failed_recently = !state.last_ok && now.saturating_sub(state.last_check) < RETRY_AFTER;
                    now.saturating_sub(state.last_success) >= every && !failed_recently
                }
            };
            if due {
                let mut state = state;
                let result = update_locked(&settings, &mut state);
                if let Ok(r) = &result {
                    if settings.notify && !r.updated.is_empty() {
                        notify_updated(r);
                    }
                }
                if schedule.interval().is_none() && result.is_ok() {
                    login_update_done = true;
                }
            }
        }
        if cloud_on {
            check_cloud_status();
        }
        // The window has its own update bar; only update quietly while it's closed.
        if app.get_webview_window("main").is_none() && check_app_update_background(&settings) {
            // The updater (a separate, windowless run) replaces this copy and starts it again.
            app.exit(0);
            return;
        }
    }
}

/// How often the background checker asks the cloud service for the account status.
const CLOUD_CHECK_EVERY: u64 = 6 * 3600;

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct CloudCheck {
    last_check: u64,
    notified_day: u64,
}

/// One native notification per day at most, when the cloud sign-in is ending or has ended.
fn check_cloud_status() {
    let path = filters::data_dir().join("cloud-status.json");
    let mut c: CloudCheck = std::fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let now = filters::now();
    if now.saturating_sub(c.last_check) < CLOUD_CHECK_EVERY {
        return;
    }
    c.last_check = now;
    if let Ok(me) = cloud::me() {
        let status = me["status"].as_str().unwrap_or("");
        let today = now / 86400;
        if (status == "expiring" || status == "needs_reconnect") && c.notified_day != today {
            c.notified_day = today;
            let body = if status == "expiring" {
                "Your Path of Exile sign-in for cloud sync ends soon. Open PoE2 Filter and click Reconnect."
            } else {
                "Cloud sync stopped: your Path of Exile sign-in ended. Open PoE2 Filter and click Reconnect. Local filters keep updating."
            };
            let mut n = notify_rust::Notification::new();
            n.summary("Reconnect cloud sync").body(body).appname("PoE2 Filter");
            #[cfg(windows)]
            n.app_id("io.github.mohamedmoheyeldin.poe2filters");
            let _ = n.show();
        }
    }
    let _ = std::fs::write(&path, serde_json::to_vec(&c).unwrap_or_default());
}

/// System notification after a background update changed files.
/// How often the windowless checker looks for a new version of this app.
const APP_UPDATE_EVERY: u64 = 24 * 3600;
/// The app's GitHub repository.
const REPO_URL: &str = "https://github.com/mohamedmoheyeldin/poe2filters.com";
const LATEST_JSON: &str = "https://github.com/mohamedmoheyeldin/poe2filters.com/releases/latest/download/latest.json";

#[derive(Serialize, Deserialize, Default)]
struct AppUpdateCheck {
    last_check: u64,
    notified_version: String,
}

/// "1.2.10" > "1.2.9": compare dot-separated numbers.
fn newer(candidate: &str, current: &str) -> bool {
    let parse = |v: &str| v.trim_start_matches('v').split(['.', '-']).map(|p| p.parse::<u64>().unwrap_or(0)).collect::<Vec<_>>();
    parse(candidate) > parse(current)
}

/// Once a day, without the window: is there a newer app on GitHub? If this copy can replace
/// itself, start `--self-update` (the signed updater, no window) and return true so this checker
/// steps aside; it is started again when the update is done. Players never download the app again.
/// Settings and the filters in the game folder are never touched. Where the app can't replace
/// itself (a .deb or .rpm install), one notification per version points to the download.
fn check_app_update_background(settings: &Settings) -> bool {
    if filters::TEST_BUILD {
        return false;
    }
    let path = filters::data_dir().join("app-update.json");
    let mut c: AppUpdateCheck = std::fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let now = filters::now();
    if now.saturating_sub(c.last_check) < APP_UPDATE_EVERY {
        return false;
    }
    c.last_check = now;
    let latest = ureq::get(LATEST_JSON)
        .header("User-Agent", &format!("poe2-filter-updater/{}", env!("CARGO_PKG_VERSION")))
        .call()
        .ok()
        .and_then(|mut r| r.body_mut().read_to_string().ok())
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| v["version"].as_str().map(String::from));
    let mut handed_over = false;
    if let Some(v) = latest.filter(|v| newer(v, env!("CARGO_PKG_VERSION"))) {
        if self_updates() {
            handed_over = spawn_self(&["--self-update"]);
        } else if c.notified_version != v && settings.notify {
            let mut n = notify_rust::Notification::new();
            n.summary("PoE2 Filter update available")
                .body("A new version is ready on poe2filters.com/desktop. Your filters and settings stay as they are.")
                .appname("PoE2 Filter");
            let _ = n.show();
            c.notified_version = v;
        }
    }
    let _ = std::fs::write(&path, serde_json::to_vec(&c).unwrap_or_default());
    handed_over
}

/// `--self-update`: install a newer version with the signed updater, quietly. On success the
/// new version is started with the same arguments (`--self-update` again, which then finds
/// nothing to do and hands back to the background checker).
fn install_update_quietly(app: &tauri::AppHandle) {
    let found = tauri::async_runtime::block_on(async { app.updater().ok()?.check().await.ok()? });
    let Some(update) = found else { return };
    if tauri::async_runtime::block_on(update.download_and_install(|_, _| {}, || {})).is_err() {
        return;
    }
    if Settings::load().notify {
        let mut n = notify_rust::Notification::new();
        n.summary("PoE2 Filter updated")
            .body("PoE2 Filter was updated to the newest version. Nothing to do: your filters and settings stay as they are.")
            .appname("PoE2 Filter");
        #[cfg(windows)]
        n.app_id("io.github.mohamedmoheyeldin.poe2filters");
        let _ = n.show();
    }
    // Windows: the installer has already ended this process and starts the new version itself.
    app.restart();
}

/// Can this copy replace itself? Windows installs and the AppImage can; a .deb or .rpm install is
/// owned by the system's package manager.
fn self_updates() -> bool {
    cfg!(windows) || cfg!(target_os = "macos") || std::env::var_os("APPIMAGE").is_some()
}

fn notify_updated(r: &filters::Report) {
    let filters = r.updated.iter().filter(|f| f.ends_with(".filter")).count();
    let body = format!(
        "{filters} filter{} updated to the newest version.
If Path of Exile 2 is open, press the reload button next to the filter in Options > Game > Item Filter to load it.",
        if filters == 1 { "" } else { "s" }
    );
    let _ = notify("Loot filters updated", &body);
}

fn start_background_now() {
    spawn_self(&["--background"]);
}

/// Start this app again with `args`. In an AppImage the running file is a temporary mount, so
/// start the AppImage itself.
fn spawn_self(args: &[&str]) -> bool {
    let exe = std::env::var_os("APPIMAGE")
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::current_exe().ok());
    exe.is_some_and(|exe| std::process::Command::new(exe).args(args).spawn().is_ok())
}

/// The release name players see in the app ("Beta V1"). Never show the build number (Cargo.toml /
/// tauri.conf.json), which only the updater compares. Change this with each named release and add
/// it at the top of cloud/src/shared/app-releases.ts (scripts/check-versions.mjs checks they match).
pub(crate) const RELEASE_NAME: &str = "Beta V15";

#[derive(Serialize)]
struct View {
    version: String,
    release: &'static str,
    /// A local test build: the window says so, and it never updates itself.
    test_build: bool,
    settings: Settings,
    state: State,
    folders: Vec<paths::Candidate>,
    autostart: bool,
}

fn view(app: &tauri::AppHandle) -> View {
    let state = State::load();
    View {
        version: app.package_info().version.to_string(),
        release: RELEASE_NAME,
        test_build: filters::TEST_BUILD,
        settings: Settings::load(),
        state,
        folders: paths::detect(),
        autostart: app.autolaunch().is_enabled().unwrap_or(false),
    }
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())
}

#[tauri::command]
fn load_view(app: tauri::AppHandle) -> View {
    view(&app)
}

#[derive(Serialize)]
struct ApplyResult {
    report: filters::Report,
    view: View,
}

/// Save the choice, install/update the filters, and set up (or stop) automatic updates.
#[tauri::command]
async fn apply(app: tauri::AppHandle, settings: Settings) -> Result<ApplyResult, String> {
    // Adaptive Filtering has its own Apply (adaptive_save); this one leaves it as it is.
    let mut settings = settings;
    let saved = Settings::load();
    settings.adaptive = saved.adaptive;
    // "Start when my computer starts" is saved by its own switch (set_start_at_login).
    settings.start_at_login = saved.start_at_login;
    settings.auto_match = None;
    settings.save()?;
    sync_login_entry(&app, &settings)?;
    blocking(move || {
        let mut state = State::load();
        // The checker in this process picks up the new schedule by itself.
        let report = update_locked(&settings, &mut state)?;
        Ok(ApplyResult { report, view: view(&app) })
    })
    .await?
}

/// What Save would put in the game folder and remove from it, for the picks on screen right now.
#[tauri::command]
async fn install_plan(settings: Settings) -> Result<filters::Plan, String> {
    blocking(move || filters::plan(&settings)).await
}

#[tauri::command]
async fn pick_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    blocking(move || {
        app.dialog()
            .file()
            .set_title("Choose the Path of Exile 2 filter folder")
            .blocking_pick_folder()
            .and_then(|p| p.into_path().ok())
            .map(|p| p.display().to_string())
    })
    .await
}

#[tauri::command]
fn open_folder(path: String) -> Result<(), String> {
    let opener = if cfg!(windows) {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    std::process::Command::new(opener).arg(&path).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Delete the installed filters, the login entry and the settings, after asking.
#[tauri::command]
async fn remove_everything(app: tauri::AppHandle) -> Result<Option<filters::Report>, String> {
    let app2 = app.clone();
    let yes = blocking(move || {
        app2.dialog()
            .message(String::from(
                "This removes every filter file this app wrote to the game folder and the poe2filters.com sound files no other filter there uses, stops automatic updates, signs this computer out of cloud sync and deletes the app's settings.\n\nYour own filters, and filters on your Path of Exile account, are not touched."
            ))
            .title("Remove everything?")
            .kind(MessageDialogKind::Warning)
            .buttons(MessageDialogButtons::OkCancelCustom("Remove".into(), "Cancel".into()))
            .blocking_show()
    })
    .await?;
    if !yes {
        return Ok(None);
    }
    let _ = app.autolaunch().disable();
    // Sign this computer out of cloud sync (only the device token here; the cloud account
    // and the filters on the Path of Exile account are left as they are).
    cloud::clear_token();
    cloud::clear_beta();
    let _ = blocking(remove_cloud_status).await;
    adaptive::sync(&Default::default());
    let adaptive_removed = blocking(|| adaptive::remove_files(true)).await?;
    let mut report = blocking(filters::remove_everything).await?;
    report.removed.splice(0..0, adaptive_removed);
    Ok(Some(report))
}

#[derive(Serialize)]
struct AppUpdate {
    version: String,
    notes: Option<String>,
    /// This copy can replace itself (false for a .deb or .rpm install: the bar links the download).
    can_install: bool,
}

/// Is a newer version of this app on GitHub Releases?
#[tauri::command]
async fn check_app_update(app: tauri::AppHandle) -> Result<Option<AppUpdate>, String> {
    if filters::TEST_BUILD {
        return Ok(None);
    }
    let update = match app.updater().map_err(|e| e.to_string())?.check().await {
        Ok(update) => update,
        // The update file isn't there (404): no signed release has been published yet, so there
        // is nothing newer than this copy. Only a real network error is shown as an error.
        Err(e) if nothing_ready_for_this_system(&e) => None,
        Err(e) => return Err(e.to_string()),
    };
    Ok(update.map(|u| AppUpdate { version: u.version.clone(), notes: u.body.clone(), can_install: self_updates() }))
}

/// Update check answers that mean "nothing newer for this copy" rather than a failure:
/// no update file yet (404), or a file with no entry for this system yet (a new version is still
/// being published). Only real failures, such as no network, are shown as errors.
fn nothing_ready_for_this_system(e: &tauri_plugin_updater::Error) -> bool {
    use tauri_plugin_updater::Error;
    matches!(e, Error::ReleaseNotFound | Error::TargetNotFound(_) | Error::TargetsNotFound(_))
}

/// Download, verify (signature) and install the new version, then restart.
#[tauri::command]
async fn install_app_update(app: tauri::AppHandle) -> Result<(), String> {
    let update = app
        .updater()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?
        .ok_or("No update available")?;
    update.download_and_install(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
    // Windows: the installer has already closed the app and restarts it itself.
    app.restart();
}

// ---------- cloud sync (talks only to our cloud service, never to GGG) ----------

#[derive(Serialize, Default)]
struct CloudView {
    /// This version has a cloud service address built in.
    available: bool,
    /// Private beta: a tester code was accepted on this computer. Without it the panel stays hidden.
    beta: bool,
    connected: bool,
    /// Where the device token is kept: "keychain" or "file" (no keychain on this system).
    storage: Option<cloud::Storage>,
    me: Option<Value>,
    catalog: Option<Value>,
    selections: Option<Value>,
    error: Option<String>,
}

fn cloud_view_now() -> CloudView {
    let mut v = CloudView { available: cloud::origin().is_some(), beta: cloud::beta_pass().is_some(), ..Default::default() };
    if !v.available || !v.beta {
        return v;
    }
    let Some((_, storage)) = cloud::load_token() else { return v };
    match cloud::me() {
        Ok(me) => {
            v.connected = true;
            v.storage = Some(storage);
            v.me = Some(me);
            v.catalog = cloud::catalog().ok();
            match cloud::selections() {
                Ok(s) => v.selections = Some(s),
                Err(e) => v.error = Some(e.message),
            }
        }
        Err(e) if e.status == 401 => v.beta = cloud::beta_pass().is_some(), // token or tester pass gone
        Err(e) => {
            // Offline or the service is down: still connected, just no fresh status.
            v.connected = true;
            v.storage = Some(storage);
            v.error = Some(e.message);
        }
    }
    v
}

fn open_url(url: &str) -> Result<(), String> {
    let opener = if cfg!(windows) {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    std::process::Command::new(opener).arg(url).spawn().map(|_| ()).map_err(|e| format!("Couldn't open the browser: {e}"))
}

#[tauri::command]
async fn cloud_view() -> Result<CloudView, String> {
    blocking(cloud_view_now).await
}

/// Private beta: swap a tester code for a pass, then show the cloud panel.
#[tauri::command]
async fn cloud_unlock(code: String) -> Result<CloudView, String> {
    blocking(move || cloud::unlock_beta(&code)).await??;
    blocking(cloud_view_now).await
}

/// Sign in through the browser (loopback flow), then keep the checker running at login.
#[tauri::command]
async fn cloud_connect(app: tauri::AppHandle) -> Result<CloudView, String> {
    blocking(|| cloud::connect(&cloud::device_label(), open_url)).await??;
    let _ = sync_login_entry(&app, &Settings::load());
    blocking(cloud_view_now).await
}

#[tauri::command]
async fn cloud_save(selections: Vec<cloud::CloudSelection>) -> Result<CloudView, String> {
    blocking(move || cloud::put_selections(&selections).map_err(|e| e.message)).await??;
    blocking(cloud_view_now).await
}

#[tauri::command]
async fn cloud_set_auto(on: bool) -> Result<CloudView, String> {
    blocking(move || cloud::set_auto_update(on).map_err(|e| e.message)).await??;
    blocking(cloud_view_now).await
}

#[tauri::command]
async fn cloud_sync_now() -> Result<(), String> {
    blocking(|| cloud::sync_now().map(|_| ()).map_err(|e| e.message)).await?
}

/// Delete this account's data on the cloud service and forget the device token.
/// Filters already on the Path of Exile account stay there.
#[tauri::command]
async fn cloud_disconnect(app: tauri::AppHandle) -> Result<CloudView, String> {
    blocking(cloud::disconnect).await??;
    let _ = sync_login_entry(&app, &Settings::load());
    blocking(cloud_view_now).await
}

/// Write to contact@poe2filters.com with the system's mail app.
#[tauri::command]
fn open_contact_email() -> Result<(), String> {
    open_url("mailto:contact@poe2filters.com?subject=PoE2%20Filters")
}

#[tauri::command]
fn cloud_open_website() -> Result<(), String> {
    let base = cloud::origin().ok_or("Cloud sync isn't available in this version yet")?;
    open_url(&format!("{base}/"))
}

#[tauri::command]
fn cloud_open_dashboard() -> Result<(), String> {
    let base = cloud::origin().ok_or("Cloud sync isn't available in this version yet")?;
    open_url(&format!("{base}/dashboard"))
}


// ---------- filters from poe2filters.com (public, no sign-in) ----------

/// One page of the site's filters (its own looks and starters, and players' shared filters).
#[tauri::command]
async fn site_browse(q: String, source: String, sort: String, page: u32, pick: Option<String>) -> Result<Value, String> {
    blocking(move || site::browse(&q, &source, &sort, page, pick.as_deref().unwrap_or(""))).await?
}

/// A pasted share link, code or filter page link: checked with the site, returned as a choice.
#[tauri::command]
async fn site_resolve(text: String) -> Result<site::SiteChoice, String> {
    blocking(move || site::resolve(&text)).await?
}

/// The footer's links, in the browser. Only these known places.
#[tauri::command]
fn open_link(which: String) -> Result<(), String> {
    let site = cloud::origin().unwrap_or_else(|| "https://poe2filters.com".into());
    let url = link_url(&which, &site).ok_or("Unknown link")?;
    open_url(&url)
}

/// The address behind one of the footer's known links, or None for anything else.
fn link_url(which: &str, site: &str) -> Option<String> {
    match which {
        "github" => Some(REPO_URL.to_string()),
        "releases" => Some(format!("{REPO_URL}/releases")),
        "/" | "/guide" | "/about#credits" | "/privacy" | "/desktop" | "/desktop/whats-new" | "/adaptive" | "/adaptive#reload" | "/report" | "/changelog" | "/licensing" => Some(format!("{site}{which}")),
        _ => None,
    }
}

/// Open a filter's page on poe2filters.com in the browser.
#[tauri::command]
fn open_site_filter(id: String) -> Result<(), String> {
    let base = cloud::origin().ok_or("poe2filters.com isn't set up in this version")?;
    let id: String = id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(80).collect();
    if id.is_empty() {
        return Err("Unknown filter".into());
    }
    open_url(&format!("{base}/f/{id}"))
}

#[cfg(test)]
mod tests {
    #[test]
    fn update_check_treats_missing_entries_as_up_to_date() {
        use tauri_plugin_updater::Error;
        assert!(super::nothing_ready_for_this_system(&Error::ReleaseNotFound));
        assert!(super::nothing_ready_for_this_system(&Error::TargetNotFound("windows-x86_64".into())));
        assert!(super::nothing_ready_for_this_system(&Error::TargetsNotFound(vec!["windows-x86_64-nsis".into()])));
        assert!(!super::nothing_ready_for_this_system(&Error::Network("offline".into())));
    }

    #[test]
    fn links_point_at_the_repo() {
        let site = "https://poe2filters.com";
        assert_eq!(super::link_url("github", site).as_deref(), Some(super::REPO_URL));
        assert_eq!(super::link_url("releases", site), Some(format!("{}/releases", super::REPO_URL)));
        assert_eq!(super::link_url("/guide", site).as_deref(), Some("https://poe2filters.com/guide"));
        assert_eq!(super::link_url("https://example.invalid", site), None);
        assert!(super::LATEST_JSON.starts_with(super::REPO_URL));
    }

    use super::newer;

    #[test]
    fn version_compare() {
        assert!(newer("0.2.1", "0.2.0"));
        assert!(newer("0.10.0", "0.9.9"));
        assert!(newer("v1.0.0", "0.99.0"));
        assert!(!newer("0.2.0", "0.2.0"));
        assert!(!newer("0.1.9", "0.2.0"));
    }
}

// ---------- Adaptive Filtering ----------
// The open app's side of the feature. Every decision comes from the engine crate
// (src-tauri/adaptive, its own license); nothing here decides what to show or hide.

#[derive(Serialize)]
struct AdaptiveView {
    settings: adaptive::AdaptiveSettings,
    /// What the log said, while the feature is on and confirmed.
    status: Option<adaptive::Status>,
    /// What the engine decides with the saved settings, from what is known now.
    decision: poe2filters_adaptive::Decision,
    /// The log that would be used (found by itself or chosen), even while off. Only its path:
    /// nothing is opened while the feature is off.
    log: Option<String>,
    /// The Adaptive file's name in the game's list, once written ("Frostbound Auto").
    file: Option<String>,
    /// The data pack in use and what the screen needs from it (names only, no thresholds).
    data_version: String,
    intensity_names: Vec<String>,
    strictness_names: Vec<String>,
    classes: Vec<String>,
    item_classes: Vec<String>,
    reload_path: String,
    why_no_reload: &'static str,
}

fn adaptive_view_now() -> AdaptiveView {
    let settings = Settings::load().adaptive;
    let pack = adaptive::pack();
    AdaptiveView {
        log: adaptive::find_log(&settings).map(|p| p.display().to_string()),
        status: adaptive::status(),
        decision: adaptive::preview(&settings),
        file: adaptive::auto_file(),
        data_version: pack.version.clone(),
        intensity_names: pack.intensity.names.clone(),
        strictness_names: pack.strictness_names.clone(),
        classes: adaptive::class_names(&pack),
        item_classes: adaptive::item_classes(&pack),
        reload_path: pack.texts.reload_path.clone(),
        why_no_reload: adaptive::WHY_NO_RELOAD,
        settings,
    }
}

#[tauri::command]
async fn adaptive_view() -> Result<AdaptiveView, String> {
    blocking(adaptive_view_now).await
}

/// What these settings (not saved yet) would do, so the player sees a change before applying it.
#[tauri::command]
async fn adaptive_preview(settings: adaptive::AdaptiveSettings) -> Result<poe2filters_adaptive::Decision, String> {
    blocking(move || adaptive::preview(&settings)).await
}

/// Apply: save Adaptive Filtering's settings and start or stop the watcher right away. Turning it
/// off removes the files it wrote and nothing else.
#[tauri::command]
async fn adaptive_save(settings: adaptive::AdaptiveSettings) -> Result<AdaptiveView, String> {
    blocking(move || {
        let mut all = Settings::load();
        let was_on = all.adaptive.on;
        let mut settings = settings;
        // The one-time "this used to be LootSync" note is done once the player applies anything.
        settings.migrated_from.clear();
        all.adaptive = settings.clone();
        all.auto_match = None;
        all.save()?;
        adaptive::sync(&settings);
        if was_on && !settings.on {
            let _ = adaptive::remove_files(false);
        }
        Ok(adaptive_view_now())
    })
    .await?
}

/// The character picker: "this is my character", "forget this one", or its own intensity / pin.
#[tauri::command]
fn adaptive_character(action: String, name: String, intensity: Option<u8>, pin: Option<u8>, look: Option<String>) -> Result<(), String> {
    let name: String = name.chars().take(64).collect();
    adaptive::ask(match action.as_str() {
        "pick" => adaptive::Ask::Pick(name),
        "forget" => adaptive::Ask::Forget(name),
        // A character's own filter: a look id, "filter:<id>" or "code:<share code>"; "" = the main one.
        "look" => adaptive::Ask::Look { name, look: look.unwrap_or_default().chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, ':' | '-' | '_')).take(80).collect() },
        "tune" => adaptive::Ask::Character { name, intensity: intensity.map(|i| i.min(4)), pin: pin.map(|p| p.min(6)) },
        _ => return Err("Unknown action".into()),
    });
    Ok(())
}

/// "Would this show?": an item class, rarity and its defenses, against the settings on screen.
#[tauri::command]
async fn adaptive_would_show(settings: adaptive::AdaptiveSettings, query: poe2filters_adaptive::Query) -> Result<poe2filters_adaptive::Verdict, String> {
    blocking(move || poe2filters_adaptive::would_show(&adaptive::pack(), &adaptive::preview(&settings), &query)).await
}

/// "Test alert": every Reload Alert layer that is switched on, once, with an example line.
/// Runs off the main thread: the corner window is made on the main thread, and making a window
/// from inside a command that itself runs there hangs the app on Windows. Answers what each layer did.
#[tauri::command]
async fn adaptive_test_alert(alert: adaptive::AlertSettings) -> Result<Vec<adaptive::LayerResult>, String> {
    blocking(move || adaptive::alert(&alert, &adaptive::pack(), "Test alert: this is what a filter change looks like.")).await
}

/// "I reloaded": the banner and the tray dot go.
#[tauri::command]
fn adaptive_dismiss_reload() {
    adaptive::dismiss_reload();
}

#[tauri::command]
async fn adaptive_looks() -> Result<Value, String> {
    blocking(site::main_looks).await?
}

/// Roll back to the data built into this version of the app.
#[tauri::command]
async fn adaptive_pack_reset() -> Result<String, String> {
    blocking(adaptive::use_bundled_pack).await
}

/// "Report a problem": the text the player reviews before sending anything themselves.
#[tauri::command]
async fn adaptive_report(with_log: bool) -> Result<Value, String> {
    blocking(move || adaptive::diagnostics(with_log)).await
}

#[tauri::command]
async fn adaptive_pick_log(app: tauri::AppHandle) -> Result<Option<String>, String> {
    blocking(move || {
        app.dialog()
            .file()
            .set_title("Choose Path of Exile 2's Client.txt (in the game's logs folder)")
            .add_filter("Game log", &["txt"])
            .blocking_pick_file()
            .and_then(|p| p.into_path().ok())
            .map(|p| p.display().to_string())
    })
    .await
}
