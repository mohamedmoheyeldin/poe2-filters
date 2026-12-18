//! Adaptive Filtering in the app: the part that touches the outside world. It finds and follows
//! the game's own log file (Client.txt, read-only), keeps what the engine remembers, fetches the
//! chosen look from poe2filters.com, writes ONE filter file in the game's filter folder and tells
//! the player to press Reload.
//!
//! Every decision (which strictness, what to hide or dim, who is playing) is made by the engine
//! in `src-tauri/adaptive/` (crate `poe2filters_adaptive`, separately licensed). Nothing in
//! this file decides anything about loot.
//!
//! Off by default. Nothing here runs, and the log is not opened, until the player has turned
//! Adaptive Filtering on AND confirmed the "How Adaptive Filtering works" popup.
//! It never sends anything to the game: no keys, no clicks, no chat. (Renamed from matcher.rs,
//! "Match my character" / LootSync.)

use crate::filters::{data_dir, resolve_folder, write_atomic, Settings};
use poe2filters_adaptive as engine;
use poe2filters_adaptive::{Decision, Pack, Tuning, WriteNow};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io::{Read, Seek, SeekFrom};
#[cfg(windows)]
use std::path::Path;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

/// The file LootSync's first version kept rewriting. Still removed on cleanup.
pub const OLD_AUTO_FILE: &str = "poe2filters Match My Character.filter";

/// "Frostbound Strict (Monk)" or "My Filter - Strict" -> "Frostbound Auto" / "My Filter Auto":
/// the one file Switch mode keeps matched, named like the filter on the site with Auto strictness.
pub fn auto_name(name: &str) -> String {
    let mut base = name.trim().trim_end_matches(".filter").to_string();
    // Today's and the old strictness names, longest first, so "Uber Plus Strict" isn't cut at "Strict".
    let mut levels: Vec<&str> = crate::site::LEVEL_NAMES.iter().chain(crate::site::OLD_LEVEL_NAMES.iter()).copied().collect();
    levels.sort_by_key(|l| std::cmp::Reverse(l.len()));
    for l in levels {
        if let Some(at) = base.rfind(&format!(" {l}")) {
            let end = at + 1 + l.len();
            if base[end..].is_empty() || base[end..].starts_with(" (") {
                base.truncate(at);
                break;
            }
        }
    }
    let base = base.trim_end_matches(" -").trim();
    if base.ends_with(" Auto") || base == "Auto" {
        base.to_string()
    } else {
        format!("{base} Auto")
    }
}


/// How often the log is looked at while the feature is on (a few small reads; the file is
/// opened, read from where it was left, and closed again).
const POLL: Duration = Duration::from_secs(3);
/// How much of the log's end is read when watching starts, to know the character right away.
const START_TAIL: u64 = 1024 * 1024;
/// Look for a newer version of the look, and of the data pack, this often while playing.
const REFRESH_EVERY: u64 = 6 * 3600;
const BACKUPS: usize = 5;
/// Part of what a written file is remembered by: raising it writes every Adaptive file once
/// more after an update of the app. 2 = sound files are read from their own folder.
const FILE_FORMAT: u8 = 2;

// ---------- settings ----------

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct AlertSettings {
    /// The small always-on-top alert in a corner of the screen.
    pub corner_on: bool,
    /// "top-left", "top-right", "bottom-left" or "bottom-right".
    pub corner: String,
    pub seconds: u32,
    pub sound_on: bool,
    /// 0-100.
    pub volume: u32,
    pub tray_on: bool,
    pub notify_on: bool,
}

impl Default for AlertSettings {
    fn default() -> Self {
        AlertSettings { corner_on: true, corner: "top-right".into(), seconds: 8, sound_on: true, volume: 60, tray_on: true, notify_on: true }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
#[serde(default)]
pub struct AdaptiveSettings {
    pub on: bool,
    /// The player finished setup and confirmed "How Adaptive Filtering works". Nothing is read
    /// or written before this is true.
    pub confirmed: bool,
    /// The filter to adapt: a poe2filters.com look id ("frost"), "filter:<id>" for a filter
    /// listed on the site, or "code:<share code>" for the player's own filter from the editor.
    pub look: String,
    /// Adaptive Intensity, Auto/Custom, toggles, pin, follow.
    pub tuning: Tuning,
    /// The game's Client.txt; None = find it.
    pub log_file: Option<String>,
    /// "new" or "returning" (asked once); "" = not asked yet.
    pub experience: String,
    /// "Don't show again" on the How it works popup (it still shows before the first write).
    pub hide_popup: bool,
    pub alert: AlertSettings,
    /// Set when these settings came from LootSync / Match my character: the app says so once.
    pub migrated_from: String,
    /// Which set of the game's built-in sounds the filter plays ("" = the filter's own).
    pub game_sounds: String,
    /// An extra sound pack that needs .mp3 files next to the filter ("" = none: game sounds only).
    pub sound_pack: String,
    /// The size of every item label: "small", "large" or "xlarge" ("" = the filter's standard size).
    pub text_size: String,
}

impl AdaptiveSettings {
    /// Reading the log and writing the file happen only then.
    pub fn active(&self) -> bool {
        self.on && self.confirmed && !self.look.trim().is_empty()
    }

    /// The filter to ask the site for: the look plus the player's sound choices (site.rs `main_filter`).
    /// With no sound choice it is the look alone, as before.
    pub fn source_key(&self) -> String {
        self.source_for(&self.look)
    }

    /// The same for any look: a character can play with its own (the sound and text size choices are shared).
    pub fn source_for(&self, look: &str) -> String {
        let clean = |v: &str| v.chars().filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit()).take(24).collect::<String>();
        let (pack, lib) = (clean(&self.game_sounds), clean(&self.sound_pack));
        let mut parts = Vec::new();
        if !pack.is_empty() {
            parts.push(format!("pack={pack}"));
        }
        if !lib.is_empty() {
            parts.push(format!("lib={lib}"));
        }
        if matches!(self.text_size.as_str(), "small" | "large" | "xlarge") {
            parts.push(format!("size={}", self.text_size));
        }
        if parts.is_empty() { look.to_string() } else { format!("{look}?{}", parts.join("&")) }
    }

    /// One line for the file's header and for reports: how Adaptive is set.
    pub fn tuning_line(&self, pack: &Pack) -> String {
        let n = |i: u8| pack.intensity.names[i.min(4) as usize].clone();
        let t = &self.tuning;
        match t.mode {
            engine::Mode::Auto => format!("Adaptive Intensity: {} (Auto)", n(t.intensity)),
            engine::Mode::Custom => format!(
                "Custom · Level Awareness: {} · Class Awareness: {} · Always Show Valuables: {}",
                if t.level_on { n(t.level_step) } else { "off".into() },
                if t.class_on { n(t.class_step) } else { "off".into() },
                if t.valuables { "on" } else { "OFF" }
            ),
        }
    }
}

/// Older versions could keep another author's filter matched; that look is gone, so those
/// settings follow the signature look until the player picks another.
const RETIRED_LOOK: &str = "neversink"; // the stored value only
pub fn own_look(look: &str) -> String {
    if look == RETIRED_LOOK { "ember".into() } else { look.to_string() }
}

/// Settings saved by LootSync / Match my character (`auto_match`) become Adaptive settings.
/// The player's choices are kept; nothing is written until they confirm the popup once.
pub fn migrate(old: &Value) -> AdaptiveSettings {
    let s = |k: &str| old.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let n = |k: &str, d: u64| old.get(k).and_then(Value::as_u64).unwrap_or(d) as u8;
    let mode = s("mode");
    let (campaign, maps) = (n("campaign_level", 1), n("maps_level", 3));
    let mut t = Tuning::default();
    // LootSync (Auto) used Regular in the campaign and Strict in maps: that is Balanced.
    if campaign == maps {
        // One fixed strictness: a pin.
        t.pin = Some(maps.min(6));
    } else if (campaign, maps) != (1, 3) {
        // Hand-picked levels: the nearest Level Awareness step for that maps strictness.
        t.mode = engine::Mode::Custom;
        t.level_step = match maps { 0 => 0, 1 | 2 => 1, 3 => 2, 4 | 5 => 3, _ => 4 };
        t.class_step = t.level_step;
        t.intensity = t.level_step;
    }
    match s("class").as_str() {
        "all" => {
            t.mode = engine::Mode::Custom;
            t.class_on = false;
        }
        "" | "auto" => {}
        fixed => t.class_choice = fixed.to_string(),
    }
    t.follow = s("character");
    let look = own_look(&s("look"));
    AdaptiveSettings {
        on: mode == "switch" || mode == "suggest",
        confirmed: false,
        look: if look.is_empty() { "ember".into() } else { look },
        tuning: t,
        log_file: old.get("log_file").and_then(Value::as_str).map(String::from),
        migrated_from: if mode == "switch" || mode == "suggest" { "LootSync".into() } else { String::new() },
        ..Default::default()
    }
}

// ---------- memory ----------

/// Remembered between runs (adaptive.json, in the app's own folder; never uploaded).
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
struct Memory {
    /// What the engine knows: characters, phase, history.
    state: engine::State,
    /// What the file holds now: "look|decision key|data version|tuning".
    key: String,
    /// The look's name and revision in that file.
    name: String,
    rev: String,
    file: String,
    /// When the file was last written.
    at: u64,
    /// When the look was last checked for a newer version.
    checked: u64,
    /// Files this feature wrote, so only those are ever replaced or removed.
    written: Vec<String>,
    /// The look that file is made from ("" before the first write).
    look: String,
    /// The decision and tuning line that file was built with, to rebuild it when the look is updated.
    decision: Option<Decision>,
    tuning: String,
    /// A character's own look (character name -> look). Characters not listed use the main one.
    looks: BTreeMap<String, String>,
    /// The files of the other looks in use (look -> its file), kept up to date beside the current one.
    others: BTreeMap<String, FileRec>,
    /// One-time repairs done on this memory (see `heal`).
    healed: u8,
}

/// Before Beta V13 a brand-new character that leveled up while an old one was only assumed was
/// taken for a party member and never listed under "Follow a character" (PoE2 1.0 also changed the
/// name-screen line the app used to notice new characters). Once: every remembered character
/// counts as the player's again. A real party member's level-up still can't take over a confirmed
/// character, and the player can pick or forget any name.
fn read_memory(bytes: &[u8]) -> Option<Memory> {
    let mut m: Memory = serde_json::from_slice(bytes).ok()?;
    heal(&mut m);
    Some(m)
}

/// The status line for "Report a problem": it names the character, so the name goes.
fn report_status(d: &Decision) -> String {
    if d.character.is_empty() {
        d.status.clone()
    } else {
        d.status.replacen(&d.character, "<name>", 1)
    }
}

fn heal(m: &mut Memory) {
    if m.healed < 1 {
        for c in m.state.characters.values_mut() {
            c.mine = true;
        }
        m.healed = 1;
    }
    // Beta V15: the app no longer shows characters (2026-12-12), so nothing it can't show
    // may still steer the filter: a character's own intensity, pinned strictness or look goes, and
    // every character plays with the main settings.
    if m.healed < 2 {
        for c in m.state.characters.values_mut() {
            c.intensity = None;
            c.pin = None;
        }
        m.looks.clear();
        m.healed = 2;
    }
}

/// One Adaptive file that is not the current one: what it holds and how it was built.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
struct FileRec {
    key: String,
    name: String,
    rev: String,
    file: String,
    at: u64,
    checked: u64,
    decision: Option<Decision>,
    tuning: String,
}

impl Memory {
    /// The look a character plays with: its own if one was chosen, else the main one. While
    /// nobody is known, the look in use stays (as long as somebody still uses it).
    fn look_for(&self, s: &AdaptiveSettings, character: &str) -> String {
        if character.is_empty() {
            return if !self.look.is_empty() && self.wanted(s).contains(&self.look) { self.look.clone() } else { s.look.clone() };
        }
        self.looks.get(character).filter(|l| !l.is_empty()).cloned().unwrap_or_else(|| s.look.clone())
    }

    /// Every look that has a file to keep: the main one and those of remembered characters.
    fn wanted(&self, s: &AdaptiveSettings) -> BTreeSet<String> {
        let mut out: BTreeSet<String> = self.looks.iter().filter(|(n, l)| !l.is_empty() && self.state.characters.contains_key(*n)).map(|(_, l)| l.clone()).collect();
        out.insert(s.look.clone());
        out
    }

    /// Make `look` the current one: its file's record comes forward, the one before is set
    /// aside (its file stays in the game folder). Returns true when the look changed.
    fn turn_to(&mut self, look: &str) -> bool {
        if self.look == look {
            return false;
        }
        let rec = FileRec {
            key: std::mem::take(&mut self.key),
            name: std::mem::take(&mut self.name),
            rev: std::mem::take(&mut self.rev),
            file: std::mem::take(&mut self.file),
            at: std::mem::take(&mut self.at),
            checked: std::mem::take(&mut self.checked),
            decision: self.decision.take(),
            tuning: std::mem::take(&mut self.tuning),
        };
        if !rec.file.is_empty() {
            self.others.insert(std::mem::take(&mut self.look), rec);
        }
        let rec = self.others.remove(look).unwrap_or_default();
        (self.key, self.name, self.rev, self.file, self.at, self.checked, self.decision, self.tuning) = (rec.key, rec.name, rec.rev, rec.file, rec.at, rec.checked, rec.decision, rec.tuning);
        self.look = look.to_string();
        true
    }
}

fn memory() -> Memory {
    if let Some(m) = fs::read(data_dir().join("adaptive.json")).ok().and_then(|b| read_memory(&b)) {
        return m;
    }
    // LootSync's memory: keep the file it wrote, so it is still ours to replace or remove.
    let old: Value = fs::read(data_dir().join("match.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let list = |k: &str| old.get(k).and_then(Value::as_array).map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect()).unwrap_or_default();
    Memory { file: old.get("file").and_then(Value::as_str).unwrap_or("").to_string(), written: list("written"), healed: 2, ..Default::default() }
}

fn save_memory(m: &Memory) {
    if let Ok(b) = serde_json::to_vec_pretty(m) {
        let _ = fs::create_dir_all(data_dir());
        if write_atomic(&data_dir().join("adaptive.json"), &b).is_ok() {
            let _ = fs::remove_file(data_dir().join("match.json"));
        }
    }
}

/// The Adaptive file's name as the game lists it (without ".filter"), once it has been written.
pub fn auto_file() -> Option<String> {
    let mem = memory();
    (!mem.file.is_empty() && mem.file != OLD_AUTO_FILE && mem.written.iter().any(|w| w == &mem.file)).then(|| mem.file.trim_end_matches(".filter").to_string())
}

// ---------- the data pack ----------

static PACK: Mutex<Option<Pack>> = Mutex::new(None);
/// The app's update key (the same one that signs app updates, see tauri.conf.json).
const PACK_KEY: &str = "RWR4pHF9s8WK0C4e7LWHFxDNuwWBx9dd0MQGS2/ptAEF/g468CGrSsJ8";

/// The pack in use: the last valid downloaded one, else the one built into the app.
pub fn pack() -> Pack {
    let mut g = PACK.lock().unwrap_or_else(|e| e.into_inner());
    if g.is_none() {
        let bundled = Pack::bundled();
        let stored = fs::read_to_string(data_dir().join("pack.json")).ok().and_then(|t| Pack::from_json(&t).ok());
        *g = Some(match stored {
            Some(p) if p.newer_than(&bundled) => p,
            _ => bundled,
        });
    }
    g.clone().expect("set above")
}

fn sha256_hex(bytes: &[u8]) -> String {
    use sha2::Digest;
    sha2::Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// Is `text` the pack the site's latest.json describes, signed with the app's update key?
pub fn verify_pack(text: &str, latest: &Value, key: &str) -> Result<Pack, String> {
    let want = latest.get("sha256").and_then(Value::as_str).unwrap_or("");
    if want.is_empty() || !want.eq_ignore_ascii_case(&sha256_hex(text.as_bytes())) {
        return Err("the data pack's checksum doesn't match".into());
    }
    let sig_b64 = latest.get("signature").and_then(Value::as_str).filter(|s| !s.is_empty()).ok_or("the data pack isn't signed")?;
    use base64::Engine;
    let sig_text = base64::engine::general_purpose::STANDARD.decode(sig_b64.trim()).ok().and_then(|b| String::from_utf8(b).ok()).ok_or("the data pack's signature can't be read")?;
    let pk = minisign_verify::PublicKey::from_base64(key).map_err(|e| e.to_string())?;
    let sig = minisign_verify::Signature::decode(&sig_text).map_err(|_| "the data pack's signature can't be read".to_string())?;
    pk.verify(text.as_bytes(), &sig, false).map_err(|_| "the data pack's signature is wrong".to_string())?;
    Pack::from_json(text)
}

/// Ask poe2filters.com for a newer pack. Any failure keeps the pack in use. Returns the version in use.
pub fn refresh_pack() -> String {
    let current = pack();
    let got = (|| -> Result<Pack, String> {
        let latest: Value = serde_json::from_str(&crate::site::plain("/data/adaptive/latest.json")?).map_err(|_| "unexpected answer".to_string())?;
        if latest.get("version").and_then(Value::as_str) == Some(current.version.as_str()) {
            return Err("already current".into());
        }
        let text = crate::site::plain("/data/adaptive/pack.json")?;
        let p = verify_pack(&text, &latest, PACK_KEY)?;
        if !p.newer_than(&current) {
            return Err("not newer".into());
        }
        let dir = data_dir();
        let _ = fs::create_dir_all(&dir);
        if dir.join("pack.json").exists() {
            let _ = fs::copy(dir.join("pack.json"), dir.join("pack.prev.json"));
        }
        write_atomic(&dir.join("pack.json"), text.as_bytes())?;
        Ok(p)
    })();
    if let Ok(p) = got {
        if let Ok(mut g) = PACK.lock() {
            *g = Some(p);
        }
    }
    pack().version
}

/// Class names for the "always use this class" choice.
pub fn class_names(pack: &Pack) -> Vec<String> {
    pack.classes.keys().cloned().collect()
}

/// Item classes the "Would this show?" lookup offers: the ones Class Awareness can touch.
pub fn item_classes(pack: &Pack) -> Vec<String> {
    pack.defence_classes.iter().chain(pack.weapon_classes.iter()).cloned().collect()
}

/// Roll back: forget downloaded packs and use the one built into the app (until a newer one is published).
pub fn use_bundled_pack() -> String {
    let _ = fs::remove_file(data_dir().join("pack.json"));
    let _ = fs::remove_file(data_dir().join("pack.prev.json"));
    if let Ok(mut g) = PACK.lock() {
        *g = Some(Pack::bundled());
    }
    pack().version
}

// ---------- reading the log ----------

/// Where the game keeps Client.txt: Steam libraries and the standalone client, on every system.
pub fn log_candidates() -> Vec<PathBuf> {
    let mut games: Vec<PathBuf> = Vec::new();
    #[cfg(windows)]
    {
        let mut steam_roots: Vec<PathBuf> = Vec::new();
        for pf in ["ProgramFiles(x86)", "ProgramFiles"] {
            if let Ok(p) = std::env::var(pf) {
                steam_roots.push(PathBuf::from(&p).join("Steam"));
                games.push(PathBuf::from(&p).join("Grinding Gear Games").join("Path of Exile 2"));
            }
        }
        // Other drives: the usual names of Steam libraries.
        for d in b'C'..=b'Z' {
            let drive = format!("{}:\\", d as char);
            if !Path::new(&drive).exists() {
                continue;
            }
            for lib in ["SteamLibrary", "Steam", "Games\\Steam", "Games\\SteamLibrary"] {
                steam_roots.push(Path::new(&drive).join(lib));
            }
            games.push(Path::new(&drive).join("Games").join("Path of Exile 2"));
        }
        for lib in crate::paths::libraries_in(&steam_roots) {
            games.push(lib.join("steamapps").join("common").join("Path of Exile 2"));
        }
    }
    #[cfg(target_os = "linux")]
    {
        // Steam (native, Flatpak, Snap) runs the game through Proton inside its library.
        for lib in crate::paths::steam_libraries() {
            games.push(lib.join("steamapps/common/Path of Exile 2"));
        }
        // The standalone client under Wine, Lutris, Heroic or Bottles: the usual prefixes.
        if let Some(home) = dirs::home_dir() {
            let ggg = "drive_c/Program Files (x86)/Grinding Gear Games/Path of Exile 2";
            for prefix in [".wine", "Games/path-of-exile-2", "Games/path-of-exile-2/prefix", "Games/Heroic/Prefixes/default/Path of Exile 2", ".var/app/com.usebottles.bottles/data/bottles/bottles/Path-of-Exile-2"] {
                games.push(home.join(prefix).join(ggg));
            }
            if let Ok(p) = std::env::var("WINEPREFIX") {
                games.push(PathBuf::from(p).join(ggg));
            }
        }
    }
    #[cfg(target_os = "macos")]
    if let Some(home) = dirs::home_dir() {
        for lib in crate::paths::libraries_in(&[home.join("Library/Application Support/Steam")]) {
            games.push(lib.join("steamapps/common/Path of Exile 2"));
        }
        games.push(PathBuf::from("/Applications/Path of Exile 2.app/Contents/Resources"));
    }
    let mut out: Vec<PathBuf> = games.into_iter().map(|g| g.join("logs").join("Client.txt")).collect();
    let mut seen = std::collections::HashSet::new();
    out.retain(|p| seen.insert(p.to_string_lossy().to_lowercase()));
    out
}


/// The log to follow: the player's choice, else the newest one found.
pub fn find_log(s: &AdaptiveSettings) -> Option<PathBuf> {
    if let Some(p) = s.log_file.as_deref().filter(|p| !p.trim().is_empty()) {
        return Some(PathBuf::from(p));
    }
    log_candidates()
        .into_iter()
        .filter_map(|p| fs::metadata(&p).ok().and_then(|m| m.modified().ok()).map(|t| (t, p)))
        .max_by_key(|(t, _)| *t)
        .map(|(_, p)| p)
}

/// Follows the end of the log. Opens it only to read what's new, so the game can keep writing.
struct Tail {
    path: PathBuf,
    pos: u64,
    partial: Vec<u8>,
}

impl Tail {
    /// Start near the end: the last `START_TAIL` bytes say who's playing and where.
    fn open(path: PathBuf) -> Self {
        let len = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        let pos = len.saturating_sub(START_TAIL);
        Tail { path, pos, partial: Vec::new() }
    }

    /// The whole lines added since the last call.
    fn read(&mut self) -> Vec<String> {
        // Read-only; on Windows std opens with full sharing, so the game keeps writing freely.
        let Ok(mut f) = fs::File::open(&self.path) else { return vec![] };
        let len = f.metadata().map(|m| m.len()).unwrap_or(0);
        if len < self.pos {
            // A new log (the game cleared it): start again from the top.
            self.pos = 0;
            self.partial.clear();
        }
        if len == self.pos || f.seek(SeekFrom::Start(self.pos)).is_err() {
            return vec![];
        }
        let mut buf = Vec::new();
        // At most 4 MB per look, so a huge jump never stalls anything.
        let _ = (&mut f).take(4 * 1024 * 1024).read_to_end(&mut buf);
        self.pos += buf.len() as u64;
        let mut data = std::mem::take(&mut self.partial);
        data.extend_from_slice(&buf);
        let cut = data.iter().rposition(|b| *b == b'\n').map(|i| i + 1).unwrap_or(0);
        self.partial = data.split_off(cut);
        String::from_utf8_lossy(&data).lines().map(String::from).collect()
    }
}


// ---------- the look, cached so it works offline ----------

fn cache_path(look: &str, level: u8) -> PathBuf {
    let safe: String = look.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '_' }).take(80).collect();
    data_dir().join("adaptive-cache").join(format!("{safe}-{level}.filter"))
}

#[derive(Serialize, Deserialize, Default)]
struct CacheInfo {
    name: String,
    rev: String,
}

fn cached(look: &str, level: u8) -> Option<(String, String, String)> {
    let p = cache_path(look, level);
    let text = fs::read_to_string(&p).ok()?;
    let info: CacheInfo = fs::read(p.with_extension("json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    Some((text, info.name, info.rev))
}

/// The look at one strictness: (text, name, rev). From the site when `fresh` is asked for or
/// nothing is stored yet; from the stored copy when the site can't be reached.
fn look_at(look: &str, level: u8, fresh: bool) -> Result<(String, String, String), String> {
    if !fresh {
        if let Some(c) = cached(look, level) {
            return Ok(c);
        }
    }
    match crate::site::main_filter(look, level, "") {
        Ok((text, name, rev)) => {
            let p = cache_path(look, level);
            let _ = fs::create_dir_all(p.parent().unwrap_or(&data_dir()));
            let _ = write_atomic(&p, text.as_bytes());
            let _ = write_atomic(&p.with_extension("json"), &serde_json::to_vec(&CacheInfo { name: name.clone(), rev: rev.clone() }).unwrap_or_default());
            Ok((text, name, rev))
        }
        Err(e) => {
            // Offline: this strictness from the store, else the nearest one stored.
            if let Some(c) = cached(look, level) {
                return Ok(c);
            }
            let near = (0..=6u8).filter(|l| *l != level).filter_map(|l| cached(look, l).map(|c| (l.abs_diff(level), c))).min_by_key(|(d, _)| *d);
            near.map(|(_, c)| c).ok_or(e)
        }
    }
}

/// Store every strictness of the look, so later changes need no internet.
fn prefetch(look: &str) {
    for level in 0..=6u8 {
        if !ON.load(Ordering::SeqCst) {
            return;
        }
        if cached(look, level).is_none() {
            let _ = look_at(look, level, true);
        }
    }
}

// ---------- writing the one file ----------

fn backup(dest: &std::path::Path, file: &str) {
    let src = dest.join(file);
    if !src.exists() {
        return;
    }
    let dir = data_dir().join("adaptive-backups");
    let _ = fs::create_dir_all(&dir);
    let _ = fs::copy(&src, dir.join(format!("{}-{file}", crate::filters::now())));
    let mut old: Vec<PathBuf> = fs::read_dir(&dir).map(|rd| rd.flatten().map(|e| e.path()).collect()).unwrap_or_default();
    old.sort();
    let extra = old.len().saturating_sub(BACKUPS);
    for p in old.into_iter().take(extra) {
        let _ = fs::remove_file(p);
    }
}

/// What happened when the engine's decision was brought to the game folder.
enum Wrote {
    /// The file already holds this.
    Same,
    /// Not yet: (what the window says).
    Waiting(String),
    Yes { changed: bool },
}

fn act(s: &AdaptiveSettings, pack: &Pack, mem: &mut Memory, d: &Decision, look: &str) -> Result<Wrote, String> {
    // RULE 4: nothing is written before the player finished setup and confirmed the popup.
    if !s.active() {
        return Ok(Wrote::Waiting("Preview only. Nothing is written until you confirm how Adaptive Filtering works.".into()));
    }
    let now = crate::filters::now();
    let dest = resolve_folder(&Settings::load())?;
    let source = s.source_for(look);
    if mem.turn_to(look) {
        // Another character's look: store every strictness of it too, for offline use.
        let src = source.clone();
        std::thread::spawn(move || prefetch(&src));
    }
    let file_ok = !mem.file.is_empty() && dest.join(&mem.file).exists();
    let key = format!("{}|{}|{}|{}|{}", source, d.key, pack.version, s.tuning_line(pack), FILE_FORMAT);
    let same = mem.key == key && file_ok;
    let stale = now.saturating_sub(mem.checked) >= REFRESH_EVERY;
    if same && !stale {
        mem.state.switch_pending = false;
        return Ok(Wrote::Same);
    }
    if !same && file_ok {
        match engine::should_write(pack, &s.tuning, &mem.state, mem.at, now) {
            WriteNow::Yes => {}
            WriteNow::Cooldown(secs) => return Ok(Wrote::Waiting(format!("A change is ready and will be written in {secs} seconds (changes are batched)."))),
            WriteNow::HeldForTown => return Ok(Wrote::Waiting("A change is ready and waits for your next town or hideout.".into())),
        }
    }
    let (base, name, rev) = look_at(&source, d.strictness, stale || !same)?;
    mem.checked = now;
    if same && rev == mem.rev {
        return Ok(Wrote::Same);
    }
    let mut text = engine::build_filter(&base, d, pack, &s.tuning_line(pack));
    // Proof before writing: the layer never touches what it must not. If it ever failed, the
    // look goes out as it is, without the layer.
    if engine::check_layer(&text, pack, s.tuning.valuables).is_err() || engine::strip_layer(&text) != base {
        text = base;
    }
    // The site's sound files are read from their own folder, so the filter folder stays tidy.
    let text = crate::site::sounds_in_folder(&text);
    let wanted = crate::site::file_name_for(&auto_name(&name), &Default::default());
    let taken: std::collections::BTreeSet<String> =
        fs::read_dir(&dest).map(|rd| rd.flatten().map(|e| e.file_name().to_string_lossy().to_lowercase()).collect()).unwrap_or_default();
    // Never over a file this feature didn't write (the player's own, other site filters).
    let file = if mem.written.iter().any(|w| w.eq_ignore_ascii_case(&wanted)) || !taken.contains(&wanted.to_lowercase()) {
        wanted
    } else {
        crate::site::file_name_for(&format!("{} (adaptive)", auto_name(&name)), &taken)
    };
    backup(&dest, &file);
    write_atomic(&dest.join(&file), text.as_bytes())?;
    crate::site::ensure_sounds(&text, &dest);
    let _ = fs::remove_file(dest.join(OLD_AUTO_FILE));
    if !mem.written.iter().any(|w| w.eq_ignore_ascii_case(&file)) {
        mem.written.push(file.clone());
    }
    mem.decision = Some(d.clone());
    mem.tuning = s.tuning_line(pack);
    mem.state.switch_pending = false;
    mem.state.remember(now, d.summary.clone(), d.why.iter().map(|w| w.text.clone()).collect::<Vec<_>>().join(" | "));
    mem.key = key;
    mem.name = name;
    mem.rev = rev;
    mem.file = file;
    mem.at = now;
    prune(s, mem, &dest);
    // Sounds the file asked for before this write, if no filter in the folder uses them anymore.
    crate::site::remove_unused_sounds(&dest);
    Ok(Wrote::Yes { changed: !same })
}

/// One file per look in use: files of looks nobody uses anymore (the main filter was changed,
/// a character got another look or was forgotten) go, with the sounds only they used. Called
/// only while the current file is in place, so a filter is never taken away before its
/// replacement is written.
fn prune(s: &AdaptiveSettings, mem: &mut Memory, dest: &std::path::Path) {
    let wanted = mem.wanted(s);
    mem.others.retain(|look, _| wanted.contains(look));
    let keep: Vec<String> = mem.others.values().map(|r| r.file.to_lowercase()).chain([mem.file.to_lowercase()]).collect();
    let (stay, go): (Vec<String>, Vec<String>) = std::mem::take(&mut mem.written).into_iter().partition(|w| keep.contains(&w.to_lowercase()));
    mem.written = stay;
    for old in &go {
        let _ = fs::remove_file(dest.join(old));
    }
    // Sounds of a filter that went, if no filter in the folder uses them anymore.
    if !go.is_empty() {
        crate::site::remove_unused_sounds(dest);
    }
}

/// Keep the files of the other looks current: when poe2filters.com has a newer version of a
/// look (checked every few hours), when the sound choices changed, or when the file was taken
/// out of the folder, it is built again exactly as it was last decided for its character.
/// Quiet: the player picks that file when they switch to that character.
fn refresh_others(s: &AdaptiveSettings, pack: &Pack, mem: &mut Memory, dest: &std::path::Path, now: u64) {
    for (look, rec) in mem.others.iter_mut() {
        let source = s.source_for(look);
        let Some(d) = rec.decision.clone() else { continue };
        let key = format!("{}|{}|{}|{}|{}", source, d.key, pack.version, rec.tuning, FILE_FORMAT);
        let gone = !dest.join(&rec.file).exists();
        let stale = now.saturating_sub(rec.checked) >= REFRESH_EVERY;
        if rec.file.is_empty() || !(stale || gone || rec.key != key) {
            continue;
        }
        rec.checked = now;
        let Ok((base, name, rev)) = look_at(&source, d.strictness, true) else { continue };
        if rev == rec.rev && rec.key == key && !gone {
            continue;
        }
        let mut text = engine::build_filter(&base, &d, pack, &rec.tuning);
        if engine::check_layer(&text, pack, s.tuning.valuables).is_err() || engine::strip_layer(&text) != base {
            text = base;
        }
        let text = crate::site::sounds_in_folder(&text);
        backup(dest, &rec.file);
        if write_atomic(&dest.join(&rec.file), text.as_bytes()).is_ok() {
            crate::site::ensure_sounds(&text, dest);
            (rec.key, rec.name, rec.rev, rec.at) = (key, name, rev, now);
        }
    }
}

/// Delete every file this feature wrote (turning it off, another filter, or "Remove everything").
/// The player's other filters are never touched. Remembered characters stay unless `forget`.
/// Returns the names of the files removed from the game folder.
pub fn remove_files(forget: bool) -> Vec<String> {
    let _gate = GATE.lock();
    let mut mem = memory();
    let mut removed = Vec::new();
    if let Ok(dest) = resolve_folder(&Settings::load()) {
        for f in mem.written.iter().map(String::as_str).chain([OLD_AUTO_FILE]) {
            if dest.join(f).exists() && fs::remove_file(dest.join(f)).is_ok() {
                removed.push(f.to_string());
            }
        }
        // The sounds that filter used go with it, unless another filter in the folder uses them.
        removed.extend(crate::site::remove_unused_sounds(&dest));
    }
    let _ = fs::remove_file(data_dir().join("match.json"));
    if forget {
        let _ = fs::remove_file(data_dir().join("adaptive.json"));
        let _ = fs::remove_dir_all(data_dir().join("adaptive-cache"));
        let _ = fs::remove_dir_all(data_dir().join("adaptive-backups"));
    } else {
        mem = Memory { state: mem.state, looks: mem.looks, healed: mem.healed, ..Default::default() };
        save_memory(&mem);
    }
    removed
}

// ---------- the Reload Alert ----------

static APP: OnceLock<tauri::AppHandle> = OnceLock::new();
static ALERT_TURN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

pub fn set_app(app: tauri::AppHandle) {
    let _ = APP.set(app);
}

/// The words on every layer of the alert.
pub fn reload_title() -> &'static str {
    "Your filter was updated"
}

pub fn reload_text(pack: &Pack) -> String {
    format!("In game: {}", pack.texts.reload_path)
}

/// Why the app can't press Reload itself (also on the popup and in Help).
pub const WHY_NO_RELOAD: &str = "Grinding Gear Games doesn't allow third-party apps to control the game, and pressing Reload for you would mean sending input to it. The game doesn't reload a changed filter by itself, so that one click stays with you.";

/// What one layer of the Reload Alert did, for "Test alert".
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct LayerResult {
    pub layer: &'static str,
    pub ok: bool,
    pub text: String,
}

fn layer(layer: &'static str, ok: bool, text: impl Into<String>) -> LayerResult {
    LayerResult { layer, ok, text: text.into() }
}

/// Tell the player the file changed, on every layer they left on. Display only: nothing here
/// takes focus, touches the game's window or sends input. Says what each layer did.
/// Never call this on the app's main thread: the corner window is made there and waited for.
pub fn alert(a: &AlertSettings, pack: &Pack, line: &str) -> Vec<LayerResult> {
    let title = reload_title();
    let path = reload_text(pack);
    let mut out = Vec::new();
    let app = APP.get();
    if a.corner_on || a.sound_on {
        let made = match app {
            Some(app) => corner_alert(app, a, title, &path, line),
            None => Err("the app is still starting".to_string()),
        };
        if a.corner_on {
            out.push(match &made {
                Ok(()) => layer("corner", true, format!("Shown for {} seconds.", a.seconds.clamp(3, 60))),
                Err(e) => layer("corner", false, format!("Couldn't be shown ({e}).")),
            });
        }
        if a.sound_on {
            out.push(match &made {
                Ok(()) if a.volume == 0 => layer("sound", false, "The volume is at 0%, so nothing is heard."),
                Ok(()) => layer("sound", true, format!("Played at {}%.", a.volume.min(100))),
                Err(e) => layer("sound", false, format!("Couldn't be played ({e}).")),
            });
        }
    }
    if a.tray_on {
        out.push(match app {
            Some(app) if crate::tray_badge(app, true) => layer("tray", true, "The dot is on the tray icon."),
            _ => layer("tray", false, "There is no tray icon on this system."),
        });
    }
    if a.notify_on {
        out.push(match notifications_blocked() {
            Some(why) => layer("notify", false, why),
            None => match crate::notify(&format!("{title}: press Reload in game"), &format!("{line}\n{path}")) {
                Ok(()) => layer("notify", true, "Sent. Do Not Disturb or a Focus mode can still hold it back."),
                Err(e) => layer("notify", false, format!("The system refused it ({e}).")),
            },
        });
    }
    out
}

/// Why a system notification can't show, when the system itself says so (None: nothing known
/// against it). Reads one setting; changes nothing.
fn notifications_blocked() -> Option<String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // "Notifications" switched off in Windows Settings > System > Notifications.
        let out = std::process::Command::new("reg")
            .args(["query", r"HKCU\Software\Microsoft\Windows\CurrentVersion\PushNotifications", "/v", "ToastEnabled"])
            .creation_flags(0x0800_0000) // no console window
            .output()
            .ok()?;
        if toast_switched_off(&String::from_utf8_lossy(&out.stdout)) {
            return Some("Windows notifications are switched off (Settings > System > Notifications), so this one can't show.".into());
        }
    }
    None
}

/// The answer of `reg query ... /v ToastEnabled`: off only when the value is there and 0.
#[cfg_attr(not(windows), allow(dead_code))]
fn toast_switched_off(reg_output: &str) -> bool {
    reg_output.lines().any(|l| {
        let mut w = l.split_whitespace();
        w.next() == Some("ToastEnabled") && w.next() == Some("REG_DWORD") && w.next().is_some_and(|v| v.trim_start_matches("0x").trim_start_matches('0').is_empty())
    })
}

/// Make the corner window (hidden when only the sound is wanted) and say whether it was made.
fn corner_alert(app: &tauri::AppHandle, a: &AlertSettings, title: &str, path: &str, line: &str) -> Result<(), String> {
    use tauri::Manager;
    let payload = serde_json::json!({ "title": title, "path": path, "line": line, "seconds": a.seconds.clamp(3, 60), "sound": a.sound_on, "volume": a.volume.min(100), "show": a.corner_on });
    let hash: String = payload.to_string().bytes().map(|b| format!("%{b:02X}")).collect();
    let (corner, show) = (a.corner.clone(), a.corner_on);
    let handle = app.clone();
    let (tx, rx) = std::sync::mpsc::channel::<Result<(), String>>();
    app.run_on_main_thread(move || {
        if let Some(w) = handle.get_webview_window("alert") {
            let _ = w.destroy();
        }
        let (w, h) = (400.0, 112.0);
        // Where: a corner of the main screen, a little inside it.
        let (mut x, mut y) = (24.0, 24.0);
        if let Ok(Some(m)) = handle.primary_monitor() {
            let scale = m.scale_factor();
            let (mw, mh) = (m.size().width as f64 / scale, m.size().height as f64 / scale);
            let (ox, oy) = (m.position().x as f64 / scale, m.position().y as f64 / scale);
            x = if corner.ends_with("left") { ox + 24.0 } else { ox + mw - w - 24.0 };
            y = if corner.starts_with("top") { oy + 24.0 } else { oy + mh - h - 72.0 };
        }
        let built = tauri::WebviewWindowBuilder::new(&handle, "alert", tauri::WebviewUrl::App(format!("alert.html#{hash}").into()))
            .title("PoE2 Filter: Reload Alert")
            .inner_size(w, h)
            .position(x, y)
            .decorations(false)
            .resizable(false)
            .always_on_top(true)
            .visible_on_all_workspaces(true)
            .skip_taskbar(true)
            // Never takes the keyboard or the mouse away from the game.
            .focused(false)
            .focusable(false)
            .shadow(false)
            .visible(show)
            .build();
        let _ = tx.send(match built {
            Ok(win) => {
                // Clicks go straight through it to whatever is underneath.
                let _ = win.set_ignore_cursor_events(true);
                Ok(())
            }
            Err(e) => Err(e.to_string()),
        });
    })
    .map_err(|e| e.to_string())?;
    // The window is made on the app's main thread; wait a moment to hear how it went.
    rx.recv_timeout(Duration::from_secs(5)).map_err(|_| "the app was busy".to_string())??;
    // It dismisses itself: closed after the chosen time, unless a newer alert replaced it.
    let turn = ALERT_TURN.fetch_add(1, Ordering::SeqCst) + 1;
    let (handle, secs) = (app.clone(), a.seconds.clamp(3, 60) as u64);
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(secs));
        if ALERT_TURN.load(Ordering::SeqCst) == turn {
            let h = handle.clone();
            let _ = handle.run_on_main_thread(move || {
                use tauri::Manager;
                if let Some(w) = h.get_webview_window("alert") {
                    let _ = w.destroy();
                }
            });
        }
    });
    Ok(())
}

// ---------- the watcher ----------

/// Held while the watcher writes and while files are removed, so turning the feature off or
/// "Remove everything" can never be followed by a write that was already on its way.
static GATE: Mutex<()> = Mutex::new(());

/// On/off for the watcher thread, so "Off" means no file is touched at all.
static ON: AtomicBool = AtomicBool::new(false);
/// What the window shows.
static STATUS: Mutex<Option<Status>> = Mutex::new(None);
/// Things the window asked for; the watcher does them on its next look.
static ASKED: Mutex<Vec<Ask>> = Mutex::new(Vec::new());

pub enum Ask {
    Pick(String),
    Forget(String),
    /// Per-character intensity and pin.
    Character { name: String, intensity: Option<u8>, pin: Option<u8> },
    /// A character's own look ("" = the main one again).
    Look { name: String, look: String },
}

pub fn ask(a: Ask) {
    if let Ok(mut q) = ASKED.lock() {
        q.push(a);
    }
}

#[derive(Serialize, Clone, Debug, Default)]
pub struct Status {
    pub log: String,
    /// The engine's decision: status line, Why Hidden rows, warnings.
    pub decision: Option<Decision>,
    /// Characters seen in the log (the player's own first), for the picker.
    pub characters: Vec<CharacterRow>,
    /// The last thing done, in plain words, and when (seconds since 1970; 0 = nothing yet).
    pub last: String,
    pub last_at: u64,
    /// A change that is ready but not written yet (batching, or waiting for town).
    pub waiting: String,
    /// The file in the game folder that holds it.
    pub file: String,
    /// When the file last changed (0 = not yet): the game needs Reload pressed to use it.
    pub reload_at: u64,
    pub history: Vec<engine::state::HistoryEntry>,
    /// Every Adaptive file in the game folder, the one for the character playing now first.
    pub files: Vec<FileRow>,
}

#[derive(Serialize, Clone, Debug, Default)]
pub struct FileRow {
    pub look: String,
    /// As the game lists it (without ".filter").
    pub file: String,
    pub at: u64,
    pub current: bool,
}

#[derive(Serialize, Clone, Debug, Default)]
pub struct CharacterRow {
    pub name: String,
    pub class: String,
    pub level: u32,
    pub mine: bool,
    pub intensity: Option<u8>,
    pub pin: Option<u8>,
    /// This character's own look ("" = the main one).
    pub look: String,
}

pub fn status() -> Option<Status> {
    STATUS.lock().ok().and_then(|s| s.clone())
}

fn set_status(s: Option<Status>) {
    if let Ok(mut g) = STATUS.lock() {
        *g = s;
    }
}

/// "I reloaded": the banner and the tray badge go.
pub fn dismiss_reload() {
    if let Ok(mut g) = STATUS.lock() {
        if let Some(s) = g.as_mut() {
            s.reload_at = 0;
        }
    }
    if let Some(app) = APP.get() {
        crate::tray_badge(app, false);
    }
}

/// Turn the watcher on or off to match the settings (called at start and after every change).
pub fn sync(s: &AdaptiveSettings) {
    ON.store(s.active(), Ordering::SeqCst);
    if !s.active() {
        set_status(None);
        dismiss_reload();
    }
}

/// What the engine would decide with these (not yet saved) settings, from what is known now.
/// Used for the preview while the player changes settings: nothing is read or written.
pub fn preview(s: &AdaptiveSettings) -> Decision {
    let state = status().map(|_| memory().state).unwrap_or_default();
    engine::decide(&pack(), &s.tuning, &state)
}

/// Runs for the life of the app. Sleeps without reading anything while the feature is off.
pub fn run() {
    let s = Settings::load();
    if s.adaptive.on && !s.adaptive.confirmed && !s.adaptive.migrated_from.is_empty() {
        // Came from LootSync: say once that it needs one look before it continues.
        let marker = data_dir().join("adaptive-migrated-told");
        if !marker.exists() {
            let _ = fs::write(&marker, b"1");
            let _ = crate::notify("LootSync is now Adaptive Filtering (Beta)", "Open PoE2 Filter and confirm once to keep your filter adapting. Until then your filter stays as it is.");
        }
    }
    sync(&s.adaptive);
    loop {
        while !ON.load(Ordering::SeqCst) {
            std::thread::sleep(POLL);
        }
        watch();
    }
}

fn rows(mem: &Memory, pack: &Pack) -> Vec<CharacterRow> {
    let state = &mem.state;
    state
        .names()
        .into_iter()
        .take(12)
        .filter_map(|n| {
            let c = state.characters.get(&n)?;
            Some(CharacterRow { class: pack.profile(&c.shown).map(|p| p.ascendancy.unwrap_or(p.class)).unwrap_or_else(|| c.shown.clone()), level: c.level, mine: c.mine, intensity: c.intensity, pin: c.pin, look: mem.looks.get(&n).cloned().unwrap_or_default(), name: n })
        })
        .collect()
}

fn file_rows(mem: &Memory) -> Vec<FileRow> {
    let shown = |f: &str| f.trim_end_matches(".filter").to_string();
    let mut out = Vec::new();
    if !mem.file.is_empty() {
        out.push(FileRow { look: mem.look.clone(), file: shown(&mem.file), at: mem.at, current: true });
    }
    out.extend(mem.others.iter().filter(|(_, r)| !r.file.is_empty()).map(|(l, r)| FileRow { look: l.clone(), file: shown(&r.file), at: r.at, current: false }));
    out
}

/// Follow the log until the feature is turned off or its settings change.
fn watch() {
    let s = Settings::load().adaptive;
    let mut pk = pack();
    if pk.kill_switch {
        set_status(Some(Status { last: "Adaptive Filtering is paused by a data update while something is checked. Your filter stays as it is.".into(), ..Default::default() }));
        wait_for_change(&s, Duration::from_secs(600));
        refresh_pack();
        return;
    }
    let Some(path) = find_log(&s) else {
        set_status(Some(Status { last: "Path of Exile 2's log (Client.txt) wasn't found. Choose it below.".into(), ..Default::default() }));
        wait_for_change(&s, Duration::from_secs(30));
        return;
    };
    let mut tail = Tail::open(path.clone());
    let mut mem = memory();
    if mem.look.is_empty() {
        // A file from before characters could have their own look: it is the main look's.
        mem.look = s.look.clone();
    }
    // What the log's end says happened before now is the past: a session boundary first, so
    // nobody is taken for the active character without proof.
    engine::on_event(&pk, &mut mem.state, &engine::Event::Session, FOLLOW_ANYONE, crate::filters::now());
    let mut first = true;
    let mut status = Status { log: path.display().to_string(), file: mem.file.clone(), ..Default::default() };
    let mut pack_checked = 0u64;
    let look = s.source_key();
    std::thread::spawn(move || prefetch(&look));
    let dest = resolve_folder(&Settings::load()).ok();
    while ON.load(Ordering::SeqCst) && Settings::load().adaptive == s {
        let now = crate::filters::now();
        if now.saturating_sub(pack_checked) >= REFRESH_EVERY {
            pack_checked = now;
            refresh_pack();
            pk = pack();
        }
        let lines = tail.read();
        // The file was deleted or moved away while the feature is on: write it again.
        let mut changed = first || file_is_gone(dest.as_deref(), &mem.file);
        for l in &lines {
            if let Some(e) = engine::parse_line(l) {
                changed |= engine::on_event(&pk, &mut mem.state, &e, FOLLOW_ANYONE, now);
            }
        }
        for a in ASKED.lock().map(|mut q| std::mem::take(&mut *q)).unwrap_or_default() {
            changed = true;
            match a {
                Ask::Pick(name) => engine::engine::pick_character(&mut mem.state, &name),
                Ask::Forget(name) => {
                    mem.state.forget(&name);
                    mem.looks.remove(&name);
                }
                Ask::Look { name, look } => {
                    if look.is_empty() || look == s.look {
                        mem.looks.remove(&name);
                    } else if mem.state.characters.contains_key(&name) {
                        mem.looks.insert(name, look);
                    }
                }
                Ask::Character { name, intensity, pin } => {
                    if let Some(c) = mem.state.characters.get_mut(&name) {
                        c.intensity = intensity;
                        c.pin = pin;
                    }
                }
            }
        }
        // Also when a held change may now be written, and every few hours for a newer look.
        let due = !status.waiting.is_empty() || now.saturating_sub(mem.checked) >= REFRESH_EVERY || mem.others.values().any(|r| now.saturating_sub(r.checked) >= REFRESH_EVERY);
        if changed || due {
            let _gate = GATE.lock();
            // Switched off while this look at the log was running: write nothing more.
            if !ON.load(Ordering::SeqCst) {
                break;
            }
            let d = engine::decide(&pk, &s.tuning, &mem.state);
            let look = mem.look_for(&s, &d.character);
            let before = mem.file.clone();
            // "<Look> Auto" for the character now playing, when it is another file than before.
            let pick = |mem: &Memory| (!first && !before.is_empty() && !mem.file.is_empty() && mem.file != before).then(|| pick_line(&mem.file));
            match act(&s, &pk, &mut mem, &d, &look) {
                Ok(Wrote::Same) => {
                    status.waiting.clear();
                    if let Some(dest) = dest.as_deref() {
                        prune(&s, &mut mem, dest);
                    }
                    if let Some(line) = pick(&mem) {
                        status.last = line;
                        status.last_at = now;
                        status.reload_at = now;
                        alert(&s.alert, &pk, &status.last);
                    }
                }
                Ok(Wrote::Waiting(why)) => status.waiting = why,
                Ok(Wrote::Yes { changed: new_content }) => {
                    status.waiting.clear();
                    status.file = mem.file.clone();
                    status.last = if new_content { d.summary.clone() } else { "Your look was updated on poe2filters.com.".into() };
                    if let Some(line) = pick(&mem) {
                        status.last = format!("{} {line}", status.last);
                    }
                    status.last_at = now;
                    status.reload_at = now;
                    // The first look at the log is the past: set up quietly, announce what happens next.
                    if !first {
                        alert(&s.alert, &pk, &status.last);
                    } else if let (true, Some(app)) = (s.alert.tray_on, APP.get()) {
                        crate::tray_badge(app, true);
                    }
                }
                Err(e) => {
                    status.last = format!("Couldn't get the filter: {e}");
                    status.last_at = now;
                }
            }
            if let Some(dest) = dest.as_deref() {
                refresh_others(&s, &pk, &mut mem, dest, now);
            }
            status.file = mem.file.clone();
            status.files = file_rows(&mem);
            status.decision = Some(d);
            status.characters = rows(&mem, &pk);
            status.history = mem.state.history.iter().rev().take(50).cloned().collect();
            save_memory(&mem);
            first = false;
        }
        // Keep what "I reloaded" cleared.
        if let Some(cur) = STATUS.lock().ok().and_then(|g| g.clone()) {
            if cur.reload_at == 0 && cur.last_at == status.last_at {
                status.reload_at = 0;
            }
        }
        set_status(Some(status.clone()));
        std::thread::sleep(POLL);
    }
}

/// What the player is told when the character now playing uses another Adaptive file: the
/// game only uses the filter picked in its list, and the app never picks it for them.
/// The app follows whoever is playing, as the log confirms it; a character picked in an older
/// version (Settings tuning.follow) no longer narrows that, since the app shows no characters.
const FOLLOW_ANYONE: &str = "";

/// Never names the character: the app shows no characters.
fn pick_line(file: &str) -> String {
    format!("Your character plays with \"{}\". Choose it in the game: Options, Game, Item Filter.", file.trim_end_matches(".filter"))
}

/// Was the file this feature wrote taken out of the game folder since?
fn file_is_gone(dest: Option<&std::path::Path>, file: &str) -> bool {
    !file.is_empty() && dest.is_some_and(|d| d.is_dir() && !d.join(file).exists())
}

fn wait_for_change(s: &AdaptiveSettings, max: Duration) {
    let until = std::time::Instant::now() + max;
    while std::time::Instant::now() < until && ON.load(Ordering::SeqCst) && &Settings::load().adaptive == s {
        std::thread::sleep(POLL);
    }
}

/// What "Report a problem" fills in. The player reviews it in the browser before anything is sent.
pub fn diagnostics(with_log: bool) -> Value {
    let s = Settings::load().adaptive;
    let pk = pack();
    let st = status();
    let d = st.as_ref().and_then(|s| s.decision.clone());
    let snippet = if with_log {
        find_log(&s)
            .map(|p| {
                let mut t = Tail::open(p);
                t.pos = t.pos.max(fs::metadata(&t.path).map(|m| m.len()).unwrap_or(0).saturating_sub(64 * 1024));
                engine::log::redact(&t.read(), 20).join("\n")
            })
            .unwrap_or_default()
    } else {
        String::new()
    };
    serde_json::json!({
        "app": crate::RELEASE_NAME,
        "data": pk.version,
        "os": std::env::consts::OS,
        "look": s.look,
        "settings": if s.on { s.tuning_line(&pk) } else { "Adaptive Filtering off".to_string() },
        "class": d.as_ref().map(|d| if d.ascendancy.is_empty() { d.class.clone() } else { format!("{} → {}", d.class, d.ascendancy) }).unwrap_or_default(),
        "status": d.as_ref().map(report_status).unwrap_or_default(),
        "log": snippet,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_notifications_off_is_read_from_the_setting() {
        let off = "\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications\r\n    ToastEnabled    REG_DWORD    0x0\r\n\r\n";
        assert!(toast_switched_off(off));
        assert!(!toast_switched_off(&off.replace("0x0", "0x1")));
        // No such value (the default) or no answer at all: nothing is known against notifications.
        assert!(!toast_switched_off("ERROR: The system was unable to find the specified registry key or value."));
        assert!(!toast_switched_off(""));
    }

    #[test]
    fn a_test_alert_says_what_every_chosen_layer_did() {
        // No app window in a test: the corner and the sound say why, the layers left off say nothing.
        let a = AlertSettings { corner_on: true, sound_on: true, tray_on: true, notify_on: false, ..Default::default() };
        let got = alert(&a, &Pack::bundled(), "Test");
        assert_eq!(got.iter().map(|l| l.layer).collect::<Vec<_>>(), ["corner", "sound", "tray"]);
        assert!(got.iter().all(|l| !l.ok && !l.text.is_empty()));
        let none = AlertSettings { corner_on: false, sound_on: false, tray_on: false, notify_on: false, ..Default::default() };
        assert!(alert(&none, &Pack::bundled(), "Test").is_empty());
    }

    #[test]
    fn a_deleted_adaptive_file_is_noticed() {
        let dir = std::env::temp_dir().join(format!("p2f-gone-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        // Nothing written yet, or no folder known: nothing to restore.
        assert!(!file_is_gone(Some(&dir), ""));
        assert!(!file_is_gone(None, "Emberforge Auto.filter"));
        assert!(file_is_gone(Some(&dir), "Emberforge Auto.filter"));
        fs::write(dir.join("Emberforge Auto.filter"), "Show").unwrap();
        assert!(!file_is_gone(Some(&dir), "Emberforge Auto.filter"));
        let _ = fs::remove_dir_all(&dir);
        // A folder that isn't there (a drive unplugged): don't loop on it.
        assert!(!file_is_gone(Some(&dir), "Emberforge Auto.filter"));
    }

    #[test]
    fn settings_for_one_character_are_dropped_once_characters_are_no_longer_shown() {
        let m = read_memory(br#"{"healed": 1, "looks": {"Steelgrudge": "frost"}, "state": {"characters": {"Steelgrudge": {"shown": "Duelist", "level": 10, "mine": true, "intensity": 4, "pin": 2}}}}"#).unwrap();
        let c = &m.state.characters["Steelgrudge"];
        assert_eq!((c.intensity, c.pin, c.level, m.looks.len(), m.healed), (None, None, 10, 0, 2));
        assert_eq!(m.look_for(&AdaptiveSettings { look: "ember".into(), ..Default::default() }, "Steelgrudge"), "ember");
    }

    #[test]
    fn characters_once_taken_for_party_members_are_repaired_once() {
        let mut m = read_memory(br#"{"state": {"characters": {"Steelgrudge": {"shown": "Duelist", "level": 10, "mine": false}}}}"#).unwrap();
        assert!(read_memory(b"not json").is_none());
        assert!(m.state.characters["Steelgrudge"].mine);
        assert_eq!(m.healed, 2);
        // Later party members stay party members: the repair runs only once.
        m.state.characters.insert("Friend".into(), engine::Character { shown: "Monk".into(), level: 30, ..Default::default() });
        heal(&mut m);
        assert!(!m.state.characters["Friend"].mine);
    }

    #[test]
    fn a_report_never_names_the_character() {
        let d = Decision { character: "Steelgrudge".into(), status: "Steelgrudge · Duelist · Level 10".into(), ..Default::default() };
        assert_eq!(report_status(&d), "<name> · Duelist · Level 10");
        let d = Decision { status: "No character yet".into(), ..Default::default() };
        assert_eq!(report_status(&d), "No character yet");
    }

    #[test]
    fn adaptive_file_is_named_auto() {
        assert_eq!(auto_name("Frostbound Strict (Monk)"), "Frostbound Auto");
        assert_eq!(auto_name("Frostbound Torch (Monk)"), "Frostbound Auto");
        assert_eq!(auto_name("My Filter - Spark"), "My Filter Auto");
        assert_eq!(auto_name("My Filter - Very Strict"), "My Filter Auto");
        assert_eq!(auto_name("Frostbound Auto - Regular"), "Frostbound Auto");
        assert_eq!(auto_name("Strict Business"), "Strict Business Auto");
    }

    #[test]
    fn lootsync_settings_become_adaptive_and_wait_for_confirmation() {
        // LootSync (Auto): Balanced, on, not confirmed: nothing is written until the popup is confirmed.
        let old: Value = serde_json::from_str(r#"{"mode":"switch","look":"frost","campaign_level":1,"maps_level":3,"maps_from":65,"class":"","character":""}"#).unwrap();
        let s = migrate(&old);
        assert!(s.on && !s.confirmed && !s.active());
        assert_eq!((s.look.as_str(), s.tuning.mode, s.tuning.intensity, s.migrated_from.as_str()), ("frost", engine::Mode::Auto, 2, "LootSync"));
        // "Only tell me" is folded in the same way.
        let old: Value = serde_json::from_str(r#"{"mode":"suggest","look":"ember","class":"Monk","character":"the owner","campaign_level":2,"maps_level":5}"#).unwrap();
        let s = migrate(&old);
        assert!(s.on && !s.confirmed);
        assert_eq!((s.tuning.mode, s.tuning.level_step, s.tuning.class_choice.as_str(), s.tuning.follow.as_str()), (engine::Mode::Custom, 3, "Monk", "the owner"));
        // One fixed strictness becomes a pin; Any class turns Class Awareness off.
        let old: Value = serde_json::from_str(r#"{"mode":"switch","look":"ember","class":"all","campaign_level":4,"maps_level":4}"#).unwrap();
        let s = migrate(&old);
        assert_eq!((s.tuning.pin, s.tuning.class_on), (Some(4), false));
        // Off stays off; a retired look becomes the signature look.
        let old: Value = serde_json::from_str(r#"{"mode":"off","look":"neversink","style":"DARKMODE"}"#).unwrap();
        let s = migrate(&old);
        assert!(!s.on && s.migrated_from.is_empty());
        assert_eq!(s.look, "ember");
    }

    #[test]
    fn every_character_can_have_its_own_filter_file() {
        let s = AdaptiveSettings { on: true, confirmed: true, look: "ember".into(), ..Default::default() };
        let mut mem = Memory { look: "ember".into(), file: "Emberforge Auto.filter".into(), key: "k1".into(), written: vec!["Emberforge Auto.filter".into()], ..Default::default() };
        for n in ["Witchy", "Monky", "Rangy"] {
            mem.state.characters.insert(n.into(), Default::default());
        }
        mem.looks.insert("Monky".into(), "frost".into());
        mem.looks.insert("Gone".into(), "neon".into()); // not remembered anymore
        assert_eq!(mem.look_for(&s, "Witchy"), "ember");
        assert_eq!(mem.look_for(&s, "Monky"), "frost");
        // Nobody known yet: the look in use stays.
        assert_eq!(mem.look_for(&s, ""), "ember");
        assert_eq!(mem.wanted(&s).into_iter().collect::<Vec<_>>(), ["ember", "frost"]);

        // The Monk logs in: the main look's file is set aside, not forgotten.
        assert!(mem.turn_to("frost"));
        assert!(mem.file.is_empty() && mem.key.is_empty());
        assert_eq!(mem.others["ember"].file, "Emberforge Auto.filter");
        (mem.file, mem.key) = ("Frostbite Auto.filter".into(), "k2".into());
        mem.written.push(mem.file.clone());
        assert_eq!(mem.look_for(&s, ""), "frost");
        // Back to the Witch: her file comes forward as it was, the Monk's is kept.
        assert!(mem.turn_to("ember") && !mem.turn_to("ember"));
        assert_eq!((mem.file.as_str(), mem.key.as_str()), ("Emberforge Auto.filter", "k1"));
        assert_eq!(mem.others["frost"].key, "k2");
        assert_eq!(file_rows(&mem).iter().map(|f| (f.file.as_str(), f.current)).collect::<Vec<_>>(), [("Emberforge Auto", true), ("Frostbite Auto", false)]);

        // Both files stay in the folder while both looks are in use.
        let dir = std::env::temp_dir().join(format!("p2f-chars-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        for f in ["Emberforge Auto.filter", "Frostbite Auto.filter", "My own.filter"] {
            fs::write(dir.join(f), "Show").unwrap();
        }
        prune(&s, &mut mem, &dir);
        assert!(dir.join("Emberforge Auto.filter").exists() && dir.join("Frostbite Auto.filter").exists());
        // The Monk is forgotten: only his file goes, never the player's own.
        mem.state.forget("Monky");
        mem.looks.remove("Monky");
        prune(&s, &mut mem, &dir);
        assert!(dir.join("Emberforge Auto.filter").exists() && !dir.join("Frostbite Auto.filter").exists() && dir.join("My own.filter").exists());
        assert!(mem.others.is_empty());
        assert_eq!(mem.written, ["Emberforge Auto.filter"]);
        let _ = fs::remove_dir_all(&dir);
        assert!(pick_line("Frostbite Auto.filter").starts_with("Your character plays with \"Frostbite Auto\". Choose it in the game"));
        // The sound choices are shared by every look.
        let loud = AdaptiveSettings { look: "ember".into(), sound_pack: "drums".into(), ..Default::default() };
        assert_eq!(loud.source_for("frost"), "frost?lib=drums");
    }

    #[test]
    fn nothing_is_written_before_setup_is_confirmed() {
        let pk = Pack::bundled();
        let mut mem = Memory::default();
        let d = engine::decide(&pk, &Tuning::default(), &mem.state);
        let s = AdaptiveSettings { on: true, confirmed: false, look: "ember".into(), ..Default::default() };
        assert!(matches!(act(&s, &pk, &mut mem, &d, &s.look), Ok(Wrote::Waiting(_))));
        assert!(mem.written.is_empty() && mem.file.is_empty());
        let s = AdaptiveSettings { on: false, confirmed: true, look: "ember".into(), ..Default::default() };
        assert!(matches!(act(&s, &pk, &mut mem, &d, &s.look), Ok(Wrote::Waiting(_))));
    }

    #[test]
    fn unsigned_or_changed_packs_are_refused() {
        let text = engine::BUNDLED_PACK;
        let good = serde_json::json!({ "version": "x", "sha256": sha256_hex(text.as_bytes()) });
        assert_eq!(verify_pack(text, &good, PACK_KEY).unwrap_err(), "the data pack isn't signed");
        let bad = serde_json::json!({ "version": "x", "sha256": "00", "signature": "abc" });
        assert_eq!(verify_pack(text, &bad, PACK_KEY).unwrap_err(), "the data pack's checksum doesn't match");
        let forged = serde_json::json!({ "version": "x", "sha256": sha256_hex(text.as_bytes()), "signature": "bm90IGEgc2lnbmF0dXJl" });
        assert!(verify_pack(text, &forged, PACK_KEY).is_err());
    }

    #[test]
    fn the_pack_in_use_is_valid() {
        assert!(!pack().version.is_empty());
        assert!(reload_text(&pack()).contains("Options"));
    }

    #[test]
    fn a_signed_pack_is_accepted_and_anything_else_is_refused() {
        // Signed by the same tool that signs app updates, with a throwaway key (see the fixture's README).
        let text = include_str!("../adaptive/tests/fixtures/signed/pack.json");
        let latest: Value = serde_json::from_str(include_str!("../adaptive/tests/fixtures/signed/latest.json")).unwrap();
        let key = include_str!("../adaptive/tests/fixtures/signed/test-key.txt").trim();
        assert!(verify_pack(text, &latest, key).is_ok());
        // One changed character: the checksum catches it.
        let changed = text.replacen("\"format\": 1", "\"format\": 1 ", 1);
        assert!(verify_pack(&changed, &latest, key).unwrap_err().contains("checksum"));
        // A matching checksum but no signature, or a signature by another key: refused.
        let mut unsigned = latest.clone();
        unsigned["signature"] = Value::String(String::new());
        assert!(verify_pack(text, &unsigned, key).unwrap_err().contains("isn't signed"));
        assert!(verify_pack(text, &latest, PACK_KEY).unwrap_err().contains("signature is wrong"));
        // A changed pack with its checksum recomputed by an attacker still fails on the signature.
        let mut forged = latest.clone();
        forged["sha256"] = Value::String(sha256_hex(changed.as_bytes()));
        assert!(verify_pack(&changed, &forged, key).unwrap_err().contains("signature is wrong"));
    }

    #[test]
    fn sounds_are_part_of_what_is_asked_for_only_when_chosen() {
        let mut s = AdaptiveSettings { look: "frost".into(), ..Default::default() };
        // Game sounds by default: the same request (and stored copies) as before.
        assert_eq!(s.source_key(), "frost");
        s.sound_pack = "drums".into();
        assert_eq!(s.source_key(), "frost?lib=drums");
        s.game_sounds = "quiet".into();
        s.look = "code:AbC-_9".into();
        assert_eq!(s.source_key(), "code:AbC-_9?pack=quiet&lib=drums");
        // Nothing but a plain id ever reaches the address.
        s.sound_pack = "x&level=6 ".into();
        assert_eq!(s.source_key(), "code:AbC-_9?pack=quiet&lib=xlevel6");
        // Text size: standard asks for nothing; only the three known sizes are ever sent.
        let mut s = AdaptiveSettings { look: "frost".into(), text_size: "large".into(), ..Default::default() };
        assert_eq!(s.source_key(), "frost?size=large");
        s.text_size = "huge&x=1".into();
        assert_eq!(s.source_key(), "frost");
    }
}

// Sample Client.txt sessions run through the engine: tests/fixtures/client-logs.
#[cfg(test)]
#[path = "log_fixture_tests.rs"]
mod log_fixture_tests;
