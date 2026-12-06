//! Filter catalog, settings and the update itself. No Tauri in here, so the
//! windowless `--background` mode can use it without starting a webview.

use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::collections::BTreeSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// The repo the filters come from: NeverSink's own, so updates arrive as soon as they are published.
pub const REPO: &str = "NeverSinkDev/NeverSink-Filter-for-PoE2";
pub const BRANCH: &str = "main";
const USER_AGENT: &str = "poe2-filter-updater";

/// What the user chose. Written only by the window.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct Settings {
    /// Repo folders: "" = the normal filters, otherwise e.g. "(STYLE) DARKMODE".
    pub styles: Vec<String>,
    /// Strictness levels 0..=6.
    pub levels: Vec<u8>,
    /// Game filter folder; None = detect automatically.
    pub folder: Option<String>,
    /// When to update automatically.
    pub schedule: Schedule,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { styles: vec![String::new()], levels: vec![1, 3], folder: None, schedule: Schedule::Daily }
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

/// One file of the repo at a commit: path and git blob hash.
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Entry {
    pub path: String,
    pub sha: String,
}

/// What the last update did. Written by whoever runs an update.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct State {
    pub commit: String,
    /// The .filter and .mp3 files of the repo at `commit`.
    pub entries: Vec<Entry>,
    /// File names this app put in the game folder (only these are ever removed).
    pub installed: Vec<String>,
    pub folder: String,
    pub last_check: u64,
    pub last_result: String,
    pub last_ok: bool,
    /// Time of the last update that worked (the schedule counts from here).
    pub last_success: u64,
}

#[derive(Serialize, Clone, Debug, Default)]
pub struct Report {
    pub updated: Vec<String>,
    pub unchanged: usize,
    pub removed: Vec<String>,
    pub folder: String,
    pub commit: String,
}

// ---------- storage ----------

pub fn data_dir() -> PathBuf {
    dirs::config_dir().unwrap_or_else(std::env::temp_dir).join("poe2-filter-updater")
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
    pub fn load() -> Self { read_json("settings.json") }
    pub fn save(&self) -> Result<(), String> { write_json("settings.json", self) }
}

impl State {
    pub fn load() -> Self { read_json("state.json") }
    pub fn save(&self) -> Result<(), String> { write_json("state.json", self) }
}

fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension("part");
    let mut f = fs::File::create(&tmp).map_err(|e| format!("{}: {e}", tmp.display()))?;
    f.write_all(bytes).and_then(|_| f.sync_all()).map_err(|e| e.to_string())?;
    drop(f);
    fs::rename(&tmp, path).map_err(|e| format!("{}: {e}", path.display()))
}

pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

// ---------- GitHub ----------

fn get(url: &str, accept: &str) -> Result<Vec<u8>, String> {
    let mut resp = ureq::get(url)
        .header("User-Agent", USER_AGENT)
        .header("Accept", accept)
        .call()
        .map_err(|e| match e {
            ureq::Error::StatusCode(403) | ureq::Error::StatusCode(429) => {
                "GitHub is limiting requests right now; try again in an hour".to_string()
            }
            other => format!("Could not reach GitHub ({other})"),
        })?;
    resp.body_mut()
        .with_config()
        .limit(64 * 1024 * 1024)
        .read_to_vec()
        .map_err(|e| format!("Download failed ({e})"))
}

/// Latest commit id of the branch (one tiny request).
fn fetch_head() -> Result<String, String> {
    let url = format!("https://api.github.com/repos/{REPO}/commits/{BRANCH}");
    let body = get(&url, "application/vnd.github.sha")?;
    let sha = String::from_utf8_lossy(&body).trim().to_string();
    if sha.len() == 40 && sha.chars().all(|c| c.is_ascii_hexdigit()) {
        Ok(sha)
    } else {
        Err("GitHub sent an unexpected answer".into())
    }
}

/// The .filter and .mp3 files of the repo at `commit`.
fn fetch_entries(commit: &str) -> Result<Vec<Entry>, String> {
    #[derive(Deserialize)]
    struct Tree { tree: Vec<Item> }
    #[derive(Deserialize)]
    struct Item { path: String, #[serde(rename = "type")] kind: String, sha: String }

    let url = format!("https://api.github.com/repos/{REPO}/git/trees/{commit}?recursive=1");
    let tree: Tree = serde_json::from_slice(&get(&url, "application/vnd.github+json")?)
        .map_err(|e| format!("GitHub sent an unexpected answer ({e})"))?;
    let entries: Vec<Entry> = tree
        .tree
        .into_iter()
        .filter(|i| i.kind == "blob")
        .filter(|i| folder_of(&i.path).is_empty() || folder_of(&i.path).starts_with("(STYLE)"))
        .filter(|i| i.path.ends_with(".filter") || i.path.ends_with(".mp3"))
        .map(|i| Entry { path: i.path, sha: i.sha })
        .collect();
    if !entries.iter().any(|e| e.path.ends_with(".filter")) {
        return Err("No filters found in the repo".into());
    }
    Ok(entries)
}

fn raw_url(commit: &str, path: &str) -> String {
    let encoded: Vec<String> = path.split('/').map(percent_encode).collect();
    format!("https://raw.githubusercontent.com/{REPO}/{commit}/{}", encoded.join("/"))
}

fn percent_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || b"-._~".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// Git's blob hash, so a local file can be compared with the repo without downloading it.
fn git_blob_sha(bytes: &[u8]) -> String {
    let mut h = Sha1::new();
    h.update(format!("blob {}\0", bytes.len()).as_bytes());
    h.update(bytes);
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

// ---------- catalog ----------

fn folder_of(path: &str) -> &str {
    path.rsplit_once('/').map(|(d, _)| d).unwrap_or("")
}

fn file_name(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

/// "NeverSink's filter 2 - 3-STRICT (darkmode) .filter" -> (3, "STRICT")
fn parse_level(name: &str) -> Option<(u8, String)> {
    let rest = name.rsplit_once(" - ")?.1;
    let (num, tail) = rest.split_once('-')?;
    let level: u8 = num.trim().parse().ok()?;
    let label: String = tail.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '-').collect();
    Some((level, label))
}

#[derive(Serialize, Clone, Debug)]
pub struct StyleInfo { pub key: String, pub name: String }

#[derive(Serialize, Clone, Debug)]
pub struct LevelInfo { pub level: u8, pub name: String }

#[derive(Serialize, Clone, Debug, Default)]
pub struct Catalog { pub styles: Vec<StyleInfo>, pub levels: Vec<LevelInfo> }

pub fn catalog(entries: &[Entry]) -> Catalog {
    let mut styles: BTreeSet<String> = BTreeSet::new();
    let mut levels: std::collections::BTreeMap<u8, String> = Default::default();
    for e in entries.iter().filter(|e| e.path.ends_with(".filter")) {
        styles.insert(folder_of(&e.path).to_string());
        if let Some((n, label)) = parse_level(file_name(&e.path)) {
            levels.entry(n).or_insert(label);
        }
    }
    Catalog {
        styles: styles
            .into_iter()
            .map(|key| {
                let name = if key.is_empty() {
                    "Normal".to_string()
                } else {
                    let raw = key.trim_start_matches("(STYLE)").trim();
                    let mut c = raw.to_lowercase().chars().collect::<Vec<_>>();
                    if let Some(f) = c.first_mut() { *f = f.to_ascii_uppercase(); }
                    c.into_iter().collect()
                };
                StyleInfo { key, name }
            })
            .collect(),
        levels: levels.into_iter().map(|(level, name)| LevelInfo { level, name }).collect(),
    }
}

/// Repo files needed for the chosen styles and levels (filters plus a style's sounds).
fn wanted<'a>(entries: &'a [Entry], s: &Settings) -> Vec<&'a Entry> {
    let mut out = Vec::new();
    for style in &s.styles {
        let in_style: Vec<&Entry> = entries.iter().filter(|e| folder_of(&e.path) == style).collect();
        let mut any = false;
        for e in &in_style {
            if e.path.ends_with(".filter") {
                if let Some((n, _)) = parse_level(file_name(&e.path)) {
                    if s.levels.contains(&n) { out.push(*e); any = true; }
                }
            }
        }
        // Custom-sound styles refer to their .mp3 files by name, next to the filter.
        if any && !style.is_empty() {
            out.extend(in_style.iter().filter(|e| e.path.ends_with(".mp3")).copied());
        }
    }
    out
}

// ---------- the update ----------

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

/// Only refresh the list of styles and levels (no files written).
pub fn refresh_catalog(state: &mut State) -> Result<(), String> {
    let head = fetch_head()?;
    if head != state.commit || state.entries.is_empty() {
        state.entries = fetch_entries(&head)?;
        state.commit = head;
    }
    Ok(())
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
                format!("Up to date ({} filter files)", r.unchanged)
            } else {
                format!("{} updated, {} removed", r.updated.len(), r.removed.len())
            };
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
    refresh_catalog(state)?;
    let dest = resolve_folder(settings)?;
    fs::create_dir_all(&dest).map_err(|e| format!("Cannot use {}: {e}", dest.display()))?;

    let want = wanted(&state.entries, settings);
    let mut report = Report { folder: dest.display().to_string(), commit: state.commit.clone(), ..Default::default() };

    for e in &want {
        let target = dest.join(file_name(&e.path));
        let same = fs::read(&target).map(|b| git_blob_sha(&b) == e.sha).unwrap_or(false);
        if same {
            report.unchanged += 1;
            continue;
        }
        let bytes = get(&raw_url(&state.commit, &e.path), "*/*")?;
        if git_blob_sha(&bytes) != e.sha {
            return Err(format!("Download of {} was damaged; try again", file_name(&e.path)));
        }
        write_atomic(&target, &bytes)?;
        report.updated.push(file_name(&e.path).to_string());
    }

    // Remove files this app installed earlier that are no longer chosen.
    let keep: BTreeSet<&str> = want.iter().map(|e| file_name(&e.path)).collect();
    for old in &state.installed {
        if !keep.contains(old.as_str()) {
            let p = dest.join(old);
            if p.exists() && fs::remove_file(&p).is_ok() {
                report.removed.push(old.clone());
            }
        }
    }
    state.installed = keep.into_iter().map(String::from).collect();
    state.folder = report.folder.clone();
    Ok(report)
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
    fn levels_are_parsed() {
        assert_eq!(parse_level("NeverSink's filter 2 - 3-STRICT (darkmode) .filter"), Some((3, "STRICT".into())));
        assert_eq!(parse_level("NeverSink's filter 2 - 6-UBER-PLUS-STRICT.filter"), Some((6, "UBER-PLUS-STRICT".into())));
    }

    #[test]
    fn raw_urls_are_encoded() {
        assert!(raw_url("abc", "(STYLE) AURA/NeverSink's filter 2 - 0-SOFT (aura) .filter")
            .ends_with("/abc/%28STYLE%29%20AURA/NeverSink%27s%20filter%202%20-%200-SOFT%20%28aura%29%20.filter"));
    }

    /// Real install into a temp folder: `cargo test -- --ignored`
    #[test]
    #[ignore]
    fn installs_from_github() {
        let dir = std::env::temp_dir().join("poe2-filter-updater-test");
        let _ = fs::remove_dir_all(&dir);
        let s = Settings {
            styles: vec![String::new(), "(STYLE) CUSTOMSOUNDS".into()],
            levels: vec![3],
            folder: Some(dir.display().to_string()),
            schedule: Schedule::Manual,
        };
        let mut st = State::default();
        let r = run_update(&s, &mut st).unwrap();
        assert!(r.updated.len() >= 3, "{r:?}");
        // second run: nothing to download
        let r2 = run_update(&s, &mut st).unwrap();
        assert!(r2.updated.is_empty() && r2.unchanged == r.updated.len());
        // edited file gets restored
        let f = dir.join(&r.updated[0]);
        fs::write(&f, b"x").unwrap();
        assert_eq!(run_update(&s, &mut st).unwrap().updated.len(), 1);
        // dropping a style removes only its files
        let s2 = Settings { styles: vec![String::new()], ..s };
        let r3 = run_update(&s2, &mut st).unwrap();
        assert!(!r3.removed.is_empty());
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn sounds_come_with_their_style() {
        let e = |p: &str| Entry { path: p.into(), sha: String::new() };
        let entries = vec![
            e("NeverSink's filter 2 - 1-REGULAR.filter"),
            e("(STYLE) CUSTOMSOUNDS/NeverSink's filter 2 - 1-REGULAR (customsounds) .filter"),
            e("(STYLE) CUSTOMSOUNDS/2currency.mp3"),
        ];
        let s = Settings { styles: vec!["(STYLE) CUSTOMSOUNDS".into()], levels: vec![1], ..Default::default() };
        let w: Vec<&str> = wanted(&entries, &s).iter().map(|e| e.path.as_str()).collect();
        assert_eq!(w.len(), 2);
        assert!(w.iter().any(|p| p.ends_with(".mp3")));
        assert_eq!(catalog(&entries).styles[1].name, "Customsounds");
    }
}
