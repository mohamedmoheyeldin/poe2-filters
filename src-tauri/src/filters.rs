//! Settings, state and the update itself. No Tauri in here, so the
//! windowless `--background` mode can use it without starting a webview.

use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// What the user chose. Written only by the window.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct Settings {
    /// Game filter folder; None = detect automatically.
    pub folder: Option<String>,
    /// When to update automatically.
    pub schedule: Schedule,
    /// Show a system notification when a background update changed files.
    pub notify: bool,
    /// Don't overwrite or remove filter files the user edited in the game folder.
    pub keep_edits: bool,
    /// Filters from poe2filters.com (the site's own, players' shared ones, or the player's own
    /// from a share link), kept up to date on the schedule.
    pub site: Vec<crate::site::SiteChoice>,
    /// Closing the window keeps the app in the system tray (menu bar on macOS), where it keeps the
    /// filters updated. Off: closing quits completely, nothing starts at login and no checker runs.
    pub keep_running: bool,
    /// Start with the computer (at sign-in), straight into the tray with no window. Only applies
    /// while `keep_running` is on. On by default, so the app comes back after a restart.
    pub start_at_login: bool,
    /// Adaptive Filtering (off by default): follow the game's log and keep one filter file fitted
    /// to the character's level and class.
    pub adaptive: crate::adaptive::AdaptiveSettings,
    /// The same feature's settings under its older names (LootSync, Match my character). Read
    /// once, moved into `adaptive`, never written again.
    #[serde(skip_serializing)]
    pub auto_match: Option<serde_json::Value>,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            folder: None,
            schedule: Schedule::Daily,
            notify: true,
            keep_edits: false,
            site: Vec::new(),
            keep_running: true,
            start_at_login: true,
            adaptive: Default::default(),
            auto_match: None,
        }
    }
}

/// When the filters are updated without opening the window.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Schedule {
    /// Only when the user clicks Install / Update.
    Manual,
    /// Once, each time the user logs in.
    Login,
    Hours3,
    #[default]
    Daily,
    Weekly,
}

impl Schedule {
    /// Seconds between automatic updates; None = no repeating check.
    pub fn interval(self) -> Option<u64> {
        match self {
            Schedule::Manual | Schedule::Login => None,
            Schedule::Hours3 => Some(3 * 3600),
            Schedule::Daily => Some(24 * 3600),
            Schedule::Weekly => Some(7 * 24 * 3600),
        }
    }
    pub fn runs_at_login(self) -> bool {
        self != Schedule::Manual
    }
}

/// What the last update did. Written by whoever runs an update.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct State {
    /// Files an older version of this app put in the game folder, from a source that is no
    /// longer offered. They are removed on the next update (edited ones are kept when "keep my
    /// edits" is on) and nothing is ever added here.
    pub installed: Vec<String>,
    /// Hash of each of those files as the app wrote it; a different hash on disk means the user edited it.
    pub installed_sha: BTreeMap<String, String>,
    pub folder: String,
    pub last_check: u64,
    pub last_result: String,
    pub last_ok: bool,
    /// Time of the last update that worked (the schedule counts from here).
    pub last_success: u64,
    /// Filters from poe2filters.com this app wrote, by choice id.
    pub site: BTreeMap<String, crate::site::SiteInstalled>,
}

#[derive(Serialize, Clone, Debug, Default)]
pub struct Report {
    pub updated: Vec<String>,
    pub unchanged: usize,
    pub removed: Vec<String>,
    /// Edited files left alone because "keep my edits" is on.
    pub kept: Vec<String>,
    pub folder: String,
}

// ---------- storage ----------

/// A test build (a debug build, never a released one) keeps its own settings and can run next to
/// the installed app, so trying a new version never needs the installed one to be quit.
pub const TEST_BUILD: bool = cfg!(debug_assertions);

pub fn data_dir() -> PathBuf {
    dirs::config_dir().unwrap_or_else(std::env::temp_dir).join(if TEST_BUILD { "poe2-filter-updater-test" } else { "poe2-filter-updater" })
}

fn read_json<T: for<'a> Deserialize<'a> + Default>(name: &str) -> T {
    fs::read(data_dir().join(name))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

fn write_json<T: Serialize>(name: &str, value: &T) -> Result<(), String> {
    let dir = data_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let bytes = serde_json::to_vec_pretty(value).map_err(|e| e.to_string())?;
    write_atomic(&dir.join(name), &bytes)
}

impl Settings {
    pub fn load() -> Self {
        let mut s: Settings = read_json("settings.json");
        s.migrate();
        s
    }
    pub fn save(&self) -> Result<(), String> { write_json("settings.json", self) }

    /// Settings of older versions: the feature's old block becomes the Adaptive one (once), and a
    /// look that is no longer offered becomes the signature look.
    pub fn migrate(&mut self) {
        if let Some(old) = self.auto_match.take() {
            if self.adaptive.migrated_from.is_empty() && !self.adaptive.on {
                self.adaptive = crate::adaptive::migrate(&old);
            }
        }
        self.adaptive.look = crate::adaptive::own_look(&self.adaptive.look);
    }
}

impl State {
    pub fn load() -> Self { read_json("state.json") }
    pub fn save(&self) -> Result<(), String> { write_json("state.json", self) }
}

pub(crate) fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension("part");
    let mut f = fs::File::create(&tmp).map_err(|e| format!("{}: {e}", tmp.display()))?;
    f.write_all(bytes).and_then(|_| f.sync_all()).map_err(|e| e.to_string())?;
    drop(f);
    fs::rename(&tmp, path).map_err(|e| format!("{}: {e}", path.display()))
}

pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// Git's blob hash: how the app tells whether a file on disk is still what it wrote.
pub(crate) fn git_blob_sha(bytes: &[u8]) -> String {
    let mut h = Sha1::new();
    h.update(format!("blob {}\0", bytes.len()).as_bytes());
    h.update(bytes);
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

// ---------- the plan ----------

/// One filter that will be in the game folder after saving these settings.
#[derive(Serialize, Clone, Debug)]
pub struct PlanItem {
    /// The name the game lists (the file name without ".filter").
    pub file: String,
    /// Its name on the site.
    pub site_name: Option<String>,
    /// Already in the game folder (false: Save puts it there).
    pub installed: bool,
}

/// What Save would leave in the game folder, and which of this app's files it would remove.
#[derive(Serialize, Clone, Debug, Default)]
pub struct Plan {
    pub filters: Vec<PlanItem>,
    /// In-game names of filters this app installed that are no longer picked.
    pub remove: Vec<String>,
}

/// "Emberforge Soft.filter" -> "Emberforge Soft", the name the game shows.
fn stem(f: &str) -> String {
    f.strip_suffix(".filter").unwrap_or(f).trim().to_string()
}

/// Exactly what Save would do with `s`, without touching anything: shown live in the Install box.
pub fn plan(s: &Settings) -> Plan {
    let state = State::load();
    let mut plan = Plan::default();
    // Site filters keep the file they already have; new ones get the name Save would give them.
    let mut taken: BTreeSet<String> = state.installed.iter().map(|n| n.to_lowercase()).collect();
    for h in state.site.values() {
        taken.insert(h.file.to_lowercase());
    }
    for c in &s.site {
        let (file, installed) = match state.site.get(&c.id) {
            Some(h) => (h.file.clone(), true),
            None => {
                let f = crate::site::file_name_for(&c.name, &taken);
                taken.insert(f.to_lowercase());
                (f, false)
            }
        };
        plan.filters.push(PlanItem { file: stem(&file), site_name: Some(c.name.clone()), installed });
    }
    for n in state.installed.iter().filter(|n| n.ends_with(".filter")) {
        plan.remove.push(stem(n));
    }
    let chosen: BTreeSet<&str> = s.site.iter().map(|c| c.id.as_str()).collect();
    for (id, h) in &state.site {
        if !chosen.contains(id.as_str()) {
            plan.remove.push(stem(&h.file));
        }
    }
    plan.remove.sort();
    plan
}

// ---------- the update ----------

/// True if the file on disk is not what this app last wrote (the user changed it).
/// A missing file is not an edit: it gets restored.
fn is_edited(state: &State, name: &str, local_sha: Option<&str>) -> bool {
    match (local_sha, state.installed_sha.get(name)) {
        (Some(local), Some(ours)) => local != ours,
        _ => false,
    }
}

/// "Remove everything": delete the files this app installed (edited ones are kept when
/// "keep my edits" is on) and its settings. The background checker quits on its next
/// wake-up because the settings are gone.
pub fn remove_everything() -> Report {
    let settings = Settings::load();
    let state = State::load();
    let mut report = Report { folder: state.folder.clone(), ..Default::default() };
    if !state.folder.is_empty() {
        let dest = PathBuf::from(&state.folder);
        for name in &state.installed {
            let p = dest.join(name);
            let local = fs::read(&p).ok().map(|b| git_blob_sha(&b));
            if settings.keep_edits && is_edited(&state, name, local.as_deref()) {
                report.kept.push(name.clone());
            } else if p.exists() && fs::remove_file(&p).is_ok() {
                report.removed.push(name.clone());
            }
        }
        crate::site::remove_all(&settings, &state, &dest, &mut report);
    }
    // The site's sounds that no filter left in the game folder uses (also when only Adaptive
    // Filtering wrote there, so no folder was stored).
    if let Ok(dest) = resolve_folder(&settings) {
        if report.folder.is_empty() {
            report.folder = dest.to_string_lossy().to_string();
        }
        for name in crate::site::remove_unused_sounds(&dest) {
            if !report.removed.contains(&name) {
                report.removed.push(name);
            }
        }
    }
    for f in ["settings.json", "state.json", "settings.part", "state.part"] {
        let _ = fs::remove_file(data_dir().join(f));
    }
    report
}

pub fn resolve_folder(s: &Settings) -> Result<PathBuf, String> {
    if let Some(f) = s.folder.as_ref().filter(|f| !f.trim().is_empty()) {
        return Ok(PathBuf::from(f));
    }
    crate::paths::detect()
        .into_iter()
        .find(|c| c.exists)
        .map(|c| PathBuf::from(c.path))
        .ok_or_else(|| "Could not find the Path of Exile 2 filter folder. Start the game once, or choose the folder.".into())
}

/// Bring the game folder in line with the settings and the latest filters.
pub fn update(settings: &Settings, state: &mut State) -> Result<Report, String> {
    let result = run_update(settings, state);
    state.last_check = now();
    match &result {
        Ok(r) => {
            state.last_ok = true;
            state.last_success = state.last_check;
            state.last_result = if r.updated.is_empty() && r.removed.is_empty() {
                format!("Up to date ({} files)", r.unchanged)
            } else {
                format!("{} updated, {} removed", r.updated.len(), r.removed.len())
            };
            if !r.kept.is_empty() {
                state.last_result += &format!(", {} edited file(s) kept", r.kept.len());
            }
        }
        Err(e) => {
            state.last_ok = false;
            state.last_result = e.clone();
        }
    }
    state.save()?;
    result
}

fn run_update(settings: &Settings, state: &mut State) -> Result<Report, String> {
    let dest = resolve_folder(settings)?;
    fs::create_dir_all(&dest).map_err(|e| format!("Cannot use {}: {e}", dest.display()))?;
    let mut report = Report { folder: dest.display().to_string(), ..Default::default() };
    remove_retired(settings, state, &dest, &mut report);
    let site = if settings.site.is_empty() && state.site.is_empty() {
        Ok(())
    } else {
        crate::site::update(settings, state, &dest, &mut report)
    };
    state.folder = report.folder.clone();
    site.map(|_| report)
}

/// Remove the files an older version installed from a source that is no longer offered. A file
/// the player edited stays (and stays tracked) when "keep my edits" is on.
fn remove_retired(settings: &Settings, state: &mut State, dest: &Path, report: &mut Report) {
    let mut kept = Vec::new();
    for old in &state.installed {
        let p = dest.join(old);
        let local = fs::read(&p).ok().map(|b| git_blob_sha(&b));
        if settings.keep_edits && is_edited(state, old, local.as_deref()) {
            report.kept.push(old.clone());
            kept.push(old.clone());
        } else if p.exists() && fs::remove_file(&p).is_ok() {
            report.removed.push(old.clone());
        }
    }
    state.installed = kept;
    state.installed_sha.retain(|k, _| state.installed.contains(k));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blob_hash_matches_git() {
        // `printf 'hello\n' | git hash-object --stdin`
        assert_eq!(git_blob_sha(b"hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a");
    }

    #[test]
    fn a_new_install_picks_nothing() {
        let s = Settings::default();
        assert!(s.site.is_empty());
    }

    #[test]
    fn settings_of_older_versions_still_load() {
        // Older versions kept picks of a source that is no longer offered: they are ignored.
        let old = r#"{"styles":["(STYLE) DARKMODE"],"levels":[0,1,2,3],"keep_edits":true,"auto_match":{"mode":"switch","look":"ember"}}"#;
        let s: Settings = serde_json::from_str(old).unwrap();
        let mut s = s;
        s.migrate();
        assert!(s.keep_edits && s.site.is_empty());
        // The old feature was on: Adaptive Filtering is on with the same look, but writes nothing
        // until the player confirms how it works.
        assert!(s.adaptive.on && !s.adaptive.confirmed && !s.adaptive.active());
        assert_eq!(s.adaptive.look, "ember");
        assert!(!serde_json::to_string(&s).unwrap().contains("auto_match"));
        let old = r#"{"commit":"abc","entries":[{"path":"a.filter","sha":"1"}],"installed":["a.filter"],"installed_sha":{"a.filter":"1"},"changes":[]}"#;
        let st: State = serde_json::from_str(old).unwrap();
        assert_eq!(st.installed, vec!["a.filter".to_string()]);
    }

    #[test]
    fn files_of_a_retired_source_are_removed_once() {
        let dir = std::env::temp_dir().join(format!("p2f-retired-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("old one.filter"), b"Show\n").unwrap();
        fs::write(dir.join("old two.filter"), b"my edit").unwrap();
        fs::write(dir.join("mine.filter"), b"Hide\n").unwrap();
        let mut st = State::default();
        st.installed = vec!["old one.filter".into(), "old two.filter".into(), "gone.filter".into()];
        st.installed_sha.insert("old one.filter".into(), git_blob_sha(b"Show\n"));
        st.installed_sha.insert("old two.filter".into(), git_blob_sha(b"Show\n"));
        let s = Settings { keep_edits: true, ..Default::default() };
        let mut r = Report::default();
        remove_retired(&s, &mut st, &dir, &mut r);
        // The untouched file goes, the edited one stays and stays tracked, other files are never touched.
        assert_eq!(r.removed, vec!["old one.filter".to_string()]);
        assert_eq!(r.kept, vec!["old two.filter".to_string()]);
        assert_eq!(st.installed, vec!["old two.filter".to_string()]);
        assert!(dir.join("mine.filter").exists() && dir.join("old two.filter").exists());
        // Without "keep my edits" the edited one goes too.
        let mut r = Report::default();
        remove_retired(&Settings::default(), &mut st, &dir, &mut r);
        assert!(st.installed.is_empty() && !dir.join("old two.filter").exists());
        let _ = fs::remove_dir_all(&dir);
    }
}
