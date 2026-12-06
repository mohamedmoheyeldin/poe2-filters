// No console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod filters;
mod paths;

use filters::{Settings, State};
use serde::Serialize;
use std::time::Duration;
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_dialog::DialogExt;

/// How often the background checker wakes up to see if an update is due.
const WAKE_EVERY: Duration = Duration::from_secs(15 * 60);
/// Retry this soon after a failure (e.g. no network right after login).
const RETRY_AFTER: u64 = 10 * 60;

fn main() {
    if std::env::args().any(|a| a == "--background") {
        run_background();
        return;
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::Builder::new().args(["--background"]).build())
        .invoke_handler(tauri::generate_handler![load_view, refresh, apply, pick_folder, open_folder])
        .setup(|_app| {
            // First start: save the defaults (nothing runs automatically until the
            // user clicks Install, which also sets up the chosen schedule).
            if !filters::data_dir().join("settings.json").exists() {
                let _ = Settings::default().save();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the app");
}

/// Windowless mode started at login. Updates when the user's schedule says so,
/// and quits when the schedule is "manual" or "at login" (after that one update).
/// Uses no webview, so it stays at ~1-2 MB of memory.
fn run_background() {
    // Only one checker at a time.
    let _ = std::fs::create_dir_all(filters::data_dir());
    let Ok(lock) = std::fs::File::create(filters::data_dir().join("background.lock")) else { return };
    if lock.try_lock().is_err() {
        return;
    }
    loop {
        let settings = Settings::load();
        let schedule = settings.schedule;
        if !schedule.runs_at_login() {
            return;
        }
        let state = State::load();
        let now = filters::now();
        let due = match schedule.interval() {
            // "At login": until one update works, then quit.
            None => true,
            Some(every) => {
                let failed_recently = !state.last_ok && now.saturating_sub(state.last_check) < RETRY_AFTER;
                now.saturating_sub(state.last_success) >= every && !failed_recently
            }
        };
        if due {
            let mut state = state;
            let ok = filters::update(&settings, &mut state).is_ok();
            if schedule.interval().is_none() && ok {
                return; // "at login" done
            }
        }
        std::thread::sleep(WAKE_EVERY);
    }
}

fn start_background_now() {
    // In an AppImage the running file is a temporary mount; start the AppImage itself.
    let exe = std::env::var_os("APPIMAGE")
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::current_exe().ok());
    if let Some(exe) = exe {
        let _ = std::process::Command::new(exe).arg("--background").spawn();
    }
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
    let auto = settings.schedule.runs_at_login();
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
