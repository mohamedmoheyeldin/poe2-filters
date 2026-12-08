// No console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod cloud;
mod filters;
mod paths;
mod site;

use filters::{Settings, State};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;
use tauri_plugin_autostart::ManagerExt as _;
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
    // Started at login: a plain loop with no window and no Tauri runtime, so it stays tiny.
    if std::env::args().any(|a| a == "--background") {
        run_background();
        return;
    }
    // Started by the background checker when a new version is out: the Tauri runtime with no
    // window, just long enough for the signed updater to install it.
    let self_update = std::env::args().any(|a| a == "--self-update");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::Builder::new().args(["--background"]).app_name(LOGIN_ENTRY).build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            load_view,
            refresh,
            apply,
            pick_folder,
            open_folder,
            remove_everything,
            check_app_update,
            install_app_update,
            cloud_view,
            filter_changes,
            cloud_unlock,
            publisher_view,
            publisher_import,
            publisher_forget,
            cloud_connect,
            cloud_save,
            cloud_set_auto,
            cloud_sync_now,
            cloud_disconnect,
            cloud_open_dashboard,
            cloud_open_website,
            open_filter_source,
            open_contact_email,
            site_browse,
            site_resolve,
            open_site_filter,
            open_link
        ])
        .setup(move |app| {
            if self_update {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    install_update_quietly(&handle);
                    // Up to date (or the install didn't work): go back to checking filters.
                    start_background_now();
                    handle.exit(0);
                });
                return Ok(());
            }
            migrate_login_entry(app.handle());
            // First start: save the defaults (nothing runs automatically until the
            // user clicks Install, which also sets up the chosen schedule).
            if !filters::data_dir().join("settings.json").exists() {
                let _ = Settings::default().save();
            }
            // The window is described in tauri.conf.json ("create": false) and made here, so
            // background mode never opens one.
            if let Some(cfg) = app.config().app.windows.iter().find(|w| w.label == "main") {
                tauri::WebviewWindowBuilder::from_config(app.handle(), cfg)?.build()?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the app");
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

/// Windowless mode started at login. Updates the local filters when the user's schedule
/// says so, and, while cloud sync is connected, checks the account's cloud status every few
/// hours (to warn before the 90-day sign-in ends). Quits when there's nothing left to do.
/// Uses no webview, so it stays at ~1-2 MB of memory.
fn run_background() {
    // Only one checker at a time.
    let _ = std::fs::create_dir_all(filters::data_dir());
    let Ok(lock) = std::fs::File::create(filters::data_dir().join("background.lock")) else { return };
    if lock.try_lock().is_err() {
        return;
    }
    let mut login_update_done = false;
    loop {
        // "Remove everything" deleted the settings: stop for good.
        if !filters::data_dir().join("settings.json").exists() {
            return;
        }
        let settings = Settings::load();
        let schedule = settings.schedule;
        let cloud_on = cloud::connected();
        let local_work = schedule.runs_at_login() && !(schedule.interval().is_none() && login_update_done);
        if !local_work && !cloud_on {
            return;
        }
        if local_work {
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
                let result = filters::update(&settings, &mut state);
                if let Ok(r) = &result {
                    if settings.notify && !r.updated.is_empty() {
                        notify_updated(r, &state);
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
        if check_app_update_background(&settings) {
            return; // the updater takes over and starts this checker again afterwards
        }
        std::thread::sleep(WAKE_EVERY);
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
const LATEST_JSON: &str = "https://github.com/mohamedmoheyeldin/poe2-filters/releases/latest/download/latest.json";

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
                .body(&format!("Version {v} is ready on poe2filters.com/desktop. Your filters and settings stay as they are."))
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
    let version = update.version.clone();
    if tauri::async_runtime::block_on(update.download_and_install(|_, _| {}, || {})).is_err() {
        return;
    }
    if Settings::load().notify {
        let mut n = notify_rust::Notification::new();
        n.summary("PoE2 Filter updated")
            .body(&format!("PoE2 Filter is now version {version}. Nothing to do: your filters and settings stay as they are."))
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

fn notify_updated(r: &filters::Report, state: &State) {
    let version = state.changes.first().map(|c| c.title.as_str()).unwrap_or("new version");
    let filters = r.updated.iter().filter(|f| f.ends_with(".filter")).count();
    let body = format!(
        "{filters} filter(s) updated to NeverSink's {version}.
If Path of Exile 2 is open, select the filter again in Options to load it."
    );
    let mut n = notify_rust::Notification::new();
    n.summary("Loot filters updated").body(&body).appname("PoE2 Filter");
    // Windows shows toasts under the app's Start-menu shortcut, which the installer
    // registers with the bundle identifier.
    #[cfg(windows)]
    n.app_id("io.github.mohamedmoheyeldin.poe2filters");
    let _ = n.show();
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

#[derive(Serialize)]
struct View {
    version: String,
    repo: String,
    settings: Settings,
    catalog: filters::Catalog,
    state: State,
    folders: Vec<paths::Candidate>,
    autostart: bool,
}

fn view(app: &tauri::AppHandle) -> View {
    let mut state = State::load();
    let catalog = filters::catalog(&state.entries);
    state.entries.clear(); // the window does not need the file list
    View {
        version: app.package_info().version.to_string(),
        repo: filters::REPO.to_string(),
        settings: Settings::load(),
        catalog,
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

/// Fetch the latest list of styles and levels from GitHub.
#[tauri::command]
async fn refresh(app: tauri::AppHandle) -> Result<View, String> {
    blocking(move || {
        let mut state = State::load();
        filters::refresh_catalog(&mut state)?;
        state.save()?;
        Ok(view(&app))
    })
    .await?
}

#[derive(Serialize)]
struct ApplyResult {
    report: filters::Report,
    view: View,
}

/// Save the choice, install/update the filters, and set up (or stop) automatic updates.
#[tauri::command]
async fn apply(app: tauri::AppHandle, settings: Settings) -> Result<ApplyResult, String> {
    settings.save()?;
    let autostart = app.autolaunch();
    // Also kept while cloud sync is connected: the checker warns before the sign-in ends.
    let auto = settings.schedule.runs_at_login() || cloud::connected();
    if auto {
        autostart.enable().map_err(|e| format!("Could not set up start at login: {e}"))?;
    } else {
        autostart.disable().map_err(|e| format!("Could not remove start at login: {e}"))?;
    }
    let settings_has_interval = settings.schedule.interval().is_some();
    blocking(move || {
        let mut state = State::load();
        let report = filters::update(&settings, &mut state)?;
        // Repeating schedules start counting now; no need to wait for the next login.
        if auto && settings_has_interval {
            start_background_now();
        }
        Ok(ApplyResult { report, view: view(&app) })
    })
    .await?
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
    let n = State::load().installed.len();
    let app2 = app.clone();
    let yes = blocking(move || {
        app2.dialog()
            .message(format!(
                "This removes the {n} filter file(s) this app installed from the game folder, stops automatic updates, signs this computer out of cloud sync and deletes the app's settings.\n\nYour own filters, and filters on your Path of Exile account, are not touched."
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
    let _ = std::fs::remove_file(filters::data_dir().join("cloud-status.json"));
    let report = blocking(filters::remove_everything).await?;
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
    let update = match app.updater().map_err(|e| e.to_string())?.check().await {
        Ok(update) => update,
        // The update file isn't there (404): no signed release has been published yet, so there
        // is nothing newer than this copy. Only a real network error is shown as an error.
        Err(tauri_plugin_updater::Error::ReleaseNotFound) => None,
        Err(e) => return Err(e.to_string()),
    };
    Ok(update.map(|u| AppUpdate { version: u.version.clone(), notes: u.body.clone(), can_install: self_updates() }))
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

/// "Updated" tags for the style and strictness tiles. A nice extra: errors just mean no tags.
#[tauri::command]
async fn filter_changes() -> Result<Value, String> {
    blocking(|| cloud::filter_changes().map_err(|e| e.message)).await?
}

#[tauri::command]
async fn cloud_view() -> Result<CloudView, String> {
    blocking(cloud_view_now).await
}

/// The publisher key made on poe2filters.com: the saved profile (null when none is saved).
#[tauri::command]
async fn publisher_view() -> Result<Option<Value>, String> {
    blocking(cloud::publisher_saved).await?
}

/// Paste a publisher key (or the whole backup file): checked with the website, then kept in the keychain.
#[tauri::command]
async fn publisher_import(text: String) -> Result<Value, String> {
    blocking(move || cloud::publisher_import(&text)).await?
}

#[tauri::command]
async fn publisher_forget() -> Result<(), String> {
    blocking(cloud::publisher_forget).await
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
    let _ = app.autolaunch().enable();
    start_background_now();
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
    if !Settings::load().schedule.runs_at_login() {
        let _ = app.autolaunch().disable();
    }
    blocking(cloud_view_now).await
}

/// Write to contact@poe2filters.com with the system's mail app.
#[tauri::command]
fn open_contact_email() -> Result<(), String> {
    open_url("mailto:contact@poe2filters.com?subject=PoE2%20Filters")
}

/// Open NeverSink's filter repository (where today's filters come from) in the browser.
#[tauri::command]
fn open_filter_source() -> Result<(), String> {
    open_url("https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2")
}

#[tauri::command]
fn cloud_open_website(page: Option<String>) -> Result<(), String> {
    let base = cloud::origin().ok_or("Cloud sync isn't available in this version yet")?;
    // Only known pages of our own site.
    let path = match page.as_deref() {
        Some("publisher") => "/publisher",
        _ => "/",
    };
    open_url(&format!("{base}{path}"))
}

#[tauri::command]
fn cloud_open_dashboard() -> Result<(), String> {
    let base = cloud::origin().ok_or("Cloud sync isn't available in this version yet")?;
    open_url(&format!("{base}/dashboard"))
}


// ---------- filters from poe2filters.com (public, no sign-in) ----------

/// One page of the site's filters (its own looks and starters, and players' shared filters).
#[tauri::command]
async fn site_browse(q: String, source: String, sort: String, page: u32) -> Result<Value, String> {
    blocking(move || site::browse(&q, &source, &sort, page)).await?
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
    let url = match which.as_str() {
        "github" => "https://github.com/mohamedmoheyeldin/poe2-filters".to_string(),
        "neversink" => "https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2".to_string(),
        "releases" => "https://github.com/mohamedmoheyeldin/poe2-filters/releases".to_string(),
        "/" | "/guide" | "/about#credits" | "/privacy" | "/desktop" | "/desktop/whats-new" | "/publisher" | "/filters?source=neversink" => format!("{site}{which}"),
        _ => return Err("Unknown link".into()),
    };
    open_url(&url)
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
