//! "Match my character": an opt-in helper that follows the game's own log file (Client.txt) to
//! learn the character's class, level and the level of the area it's in, and then either tells
//! the player which poe2filters.com filter fits now, or rewrites one filter file in place so the
//! name picked in game never changes.
//!
//! Off by default. While it's off nothing here runs: the log isn't opened, read or watched.
//! It never sends anything to the game: no keys, no clicks, no chat. It only reads the log and
//! writes its own filter files in the game's filter folder.
//!
//! What the log says (checked on a real PoE2 install, 2026-12):
//!   `... [DEBUG Client 25088] Generating level 65 area "HideoutVampireManor" with seed 1`
//!   `... [INFO Client 25088] [SCENE] Set Source [Bloodreaver Manor Hideout]`
//! and, as in Path of Exile 1, a level-up as a system line (not chat):
//!   `... [INFO Client 25088] : Eldin (Monk) is now level 12`
//! The class in brackets becomes the ascendancy once the character has one.

use crate::filters::{data_dir, resolve_folder, write_atomic, Settings};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Read, Seek, SeekFrom};
#[cfg(windows)]
use std::path::Path;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

/// The one file "Switch automatically" keeps rewriting. The player picks it once in game.
/// The Switch file before it was named after its filter ("Frostbound Auto"). Still removed on cleanup.
pub const AUTO_FILE: &str = "poe2filters Match My Character.filter";

/// "Frostbound Torch (Monk)" or "My Filter - Torch" (or an old name, "Strict") -> "Frostbound Auto" / "My Filter Auto":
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

/// The Switch file's name as the game lists it (without ".filter"), once it has been written.
pub fn auto_file() -> Option<String> {
    let mem = memory();
    (!mem.file.is_empty() && mem.file != AUTO_FILE && mem.written.iter().any(|w| w == &mem.file)).then(|| mem.file.trim_end_matches(".filter").to_string())
}
/// How often the log is looked at while the feature is on (a few small reads; the file is
/// opened, read from where it was left, and closed again).
const POLL: Duration = Duration::from_secs(3);
/// How much of the log's end is read when watching starts, to know the character right away.
const START_TAIL: u64 = 1024 * 1024;
/// Look for a newer version of the current filter on the site this often while playing.
const REFRESH_EVERY: u64 = 6 * 3600;

/// What the player chose.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// Nothing runs and nothing is read (default).
    #[default]
    Off,
    /// Tell the player which filter fits now (a notification), with that filter ready to pick.
    Suggest,
    /// Rewrite one filter file in place, so the name picked in game never changes.
    Switch,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct MatchSettings {
    pub mode: Mode,
    /// The filter to keep matched: a poe2filters.com look id ("frost"), "filter:<id>" for a
    /// filter listed on the site, or "code:<share code>" for the
    /// player's own filter from the editor. Any of them works: only the strictness (and, for
    /// looks, the class) changes.
    pub look: String,
    /// Strictness (0 Bonfire .. 6 Spark) in the campaign, and from `maps_from` on.
    pub campaign_level: u8,
    pub maps_level: u8,
    /// Area level where maps start.
    pub maps_from: u8,
    /// "" or "auto" = the class the log shows ("" on a player's own filter: leave its class rules
    /// alone); "all" = no class rules; or a class name to always use.
    pub class: String,
    /// The character to follow; "" = whoever leveled up last in the log.
    pub character: String,
    /// The game's Client.txt; None = find it.
    pub log_file: Option<String>,
}

impl Default for MatchSettings {
    fn default() -> Self {
        MatchSettings {
            mode: Mode::Off,
            look: "ember".into(),
            campaign_level: 1,
            maps_level: 3,
            maps_from: 65,
            class: String::new(),
            character: String::new(),
            log_file: None,
        }
    }
}

/// What the log has shown so far (this session of watching).
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct Seen {
    pub character: String,
    /// As the log writes it: a class or an ascendancy.
    pub shown_class: String,
    /// The base class (an ascendancy turned into its class).
    pub class: String,
    pub level: u32,
    pub area_level: u32,
    pub area_id: String,
    pub area_name: String,
    /// Every character that leveled up in the log, newest first.
    pub names: Vec<String>,
}

/// Remembered between runs, so the same change is never announced twice.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
struct Memory {
    /// The filter last written or suggested: "look|level|class".
    key: String,
    name: String,
    rev: String,
    file: String,
    at: u64,
    /// Files this feature wrote, so only those are ever replaced or removed.
    written: Vec<String>,
}

fn memory() -> Memory {
    fs::read(data_dir().join("match.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

fn save_memory(m: &Memory) {
    if let Ok(b) = serde_json::to_vec_pretty(m) {
        let _ = fs::create_dir_all(data_dir());
        let _ = write_atomic(&data_dir().join("match.json"), &b);
    }
}

// ---------- reading the log ----------

/// Ascendancy -> class (lists.ts CLASSES, with the 1.0 classes).
const ASCENDANCIES: &[(&str, &str)] = &[
    ("Titan", "Warrior"), ("Warbringer", "Warrior"), ("Smith of Kitava", "Warrior"),
    ("Witchhunter", "Mercenary"), ("Gemling Legionnaire", "Mercenary"), ("Tactician", "Mercenary"),
    ("Deadeye", "Ranger"), ("Pathfinder", "Ranger"),
    ("Amazon", "Huntress"), ("Ritualist", "Huntress"),
    ("Invoker", "Monk"), ("Acolyte of Chayula", "Monk"),
    ("Infernalist", "Witch"), ("Blood Mage", "Witch"), ("Lich", "Witch"),
    ("Stormweaver", "Sorceress"), ("Chronomancer", "Sorceress"), ("Disciple of Varashta", "Sorceress"),
    ("Oracle", "Druid"), ("Shaman", "Druid"),
    ("Knight", "Duelist"), ("Master-at-Arms", "Duelist"),
    ("Assassin", "Shadow"), ("Infiltrator", "Shadow"),
];
const CLASSES: &[&str] = &["Warrior", "Mercenary", "Ranger", "Huntress", "Monk", "Witch", "Sorceress", "Druid", "Duelist", "Shadow"];

/// The base class for what the log shows, or None if it's not a class this app knows.
pub fn base_class(shown: &str) -> Option<&'static str> {
    if let Some(c) = CLASSES.iter().find(|c| c.eq_ignore_ascii_case(shown)) {
        return Some(c);
    }
    ASCENDANCIES.iter().find(|(a, _)| a.eq_ignore_ascii_case(shown)).map(|(_, c)| *c)
}

/// One thing the log said.
#[derive(Debug, PartialEq)]
pub enum Event {
    Area { level: u32, id: String },
    AreaName(String),
    LevelUp { name: String, class: String, level: u32 },
}

/// The message part of a log line: what follows "[INFO Client 123] " (or DEBUG/WARN).
fn message(line: &str) -> Option<&str> {
    let i = line.find(" Client ")?;
    let rest = &line[i..];
    let j = rest.find("] ")?;
    Some(rest[j + 2..].trim_end_matches(['\r', '\n']))
}

pub fn parse(line: &str) -> Option<Event> {
    let msg = message(line)?;
    if let Some(rest) = msg.strip_prefix("Generating level ") {
        // Generating level 65 area "HideoutVampireManor" with seed 1
        let (lvl, rest) = rest.split_once(' ')?;
        let rest = rest.strip_prefix("area \"")?;
        let (id, _) = rest.split_once('"')?;
        return Some(Event::Area { level: lvl.parse().ok()?, id: id.to_string() });
    }
    if let Some(rest) = msg.strip_prefix("[SCENE] Set Source [") {
        let name = rest.strip_suffix(']')?;
        // "(null)", "(unknown)": between areas or a panel is open. "Act 1": the world map.
        let act = name.strip_prefix("Act ").is_some_and(|n| n.chars().all(|c| c.is_ascii_digit()));
        if name.is_empty() || name.starts_with('(') || act {
            return None;
        }
        return Some(Event::AreaName(name.to_string()));
    }
    // A system line starts with ": ". Chat starts with "#", "$", "%", "&", "@From" or a name and
    // a colon, never ": ", so nobody can fake a level-up by typing it in chat.
    if let Some(rest) = msg.strip_prefix(": ") {
        // Eldin (Monk) is now level 12
        let (who, lvl) = rest.rsplit_once(") is now level ")?;
        let (name, class) = who.split_once(" (")?;
        let level: u32 = lvl.trim().parse().ok()?;
        if name.is_empty() || name.contains(' ') || class.is_empty() || !(1..=100).contains(&level) {
            return None;
        }
        return Some(Event::LevelUp { name: name.to_string(), class: class.to_string(), level });
    }
    None
}

/// Hideouts always say 65, and towns sit above the areas around them ("G3_town" was 44 next to
/// "G3_7" at 40), so neither says where the character is in the game: keep what the last real
/// area said.
fn counts(area_id: &str) -> bool {
    let id = area_id.to_ascii_lowercase();
    !id.starts_with("hideout") && !id.ends_with("_town")
}

impl Seen {
    pub fn apply(&mut self, e: Event, follow: &str) {
        match e {
            Event::Area { level, id } => {
                if counts(&id) {
                    self.area_level = level;
                }
                self.area_id = id;
            }
            Event::AreaName(n) => self.area_name = n,
            Event::LevelUp { name, class, level } => {
                self.names.retain(|n| n != &name);
                self.names.insert(0, name.clone());
                self.names.truncate(8);
                if follow.is_empty() || follow.eq_ignore_ascii_case(&name) {
                    self.character = name;
                    self.class = base_class(&class).unwrap_or_default().to_string();
                    self.shown_class = class;
                    self.level = level;
                }
            }
        }
    }
}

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
    for lib in crate::paths::steam_libraries() {
        games.push(lib.join("steamapps/common/Path of Exile 2"));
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
pub fn find_log(ms: &MatchSettings) -> Option<PathBuf> {
    if let Some(p) = ms.log_file.as_deref().filter(|p| !p.trim().is_empty()) {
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

// ---------- deciding and acting ----------

/// The filter that fits what the log shows: (look, strictness, class).
#[derive(Debug, Clone, PartialEq)]
pub struct Target {
    pub look: String,
    pub level: u8,
    pub class: String,
    pub in_maps: bool,
}

impl Target {
    fn key(&self) -> String {
        format!("{}|{}|{}", self.look, self.level, self.class)
    }
}

/// Older versions could keep another author's filter matched; that look is gone, so those
/// settings follow the signature look until the player picks another.
const RETIRED_LOOK: &str = "neversink"; // the stored value only
pub fn own_look(look: &str) -> String {
    if look == RETIRED_LOOK || look.trim().is_empty() { "ember".into() } else { look.to_string() }
}

pub fn target(ms: &MatchSettings, seen: &Seen) -> Option<Target> {
    // Area level first; before any real area, the character's level stands in for it. Nothing
    // known yet (no play in the log): the campaign filter, so the file is there to pick once.
    let where_ = if seen.area_level > 0 { seen.area_level } else { seen.level };
    let in_maps = where_ >= ms.maps_from as u32;
    // A listed or editor filter keeps its own rules unless a class is asked for: "auto" reads it
    // from the game, a class name sets it, and "" leaves the filter's own class rules alone.
    let own = ms.look.starts_with("filter:") || ms.look.starts_with("code:");
    let class = match ms.class.as_str() {
        "all" => String::new(),
        "" if own => String::new(),
        "" | "auto" => seen.class.clone(),
        fixed => base_class(fixed).unwrap_or_default().to_string(),
    };
    let level = if in_maps { ms.maps_level } else { ms.campaign_level }.min(6);
    Some(Target { look: own_look(&ms.look), level, class, in_maps })
}

/// The finished filter from the site: (text, name, rev).
fn download(t: &Target) -> Result<(String, String, String), String> {
    crate::site::main_filter(&t.look, t.level, &t.class)
}

/// What the player sees after a change, in plain words.
/// The Switch notification: (title, text).
pub fn switch_notice(why: &str, stem: &str, file: &str) -> (String, String) {
    (
        format!("{stem} is ready: press reload in game"),
        format!("{why} Your \"{file}\" filter now holds {stem}. {RELOAD_HINT}"),
    )
}

fn announce(mode: Mode, t: &Target, name: &str, file: &str, seen: &Seen) {
    let who = match (seen.character.is_empty(), seen.class.is_empty()) {
        (false, false) => format!("{} ({})", seen.character, seen.class),
        (false, true) => seen.character.clone(),
        _ => "Your character".to_string(),
    };
    let why = if t.in_maps {
        format!("{who} reached maps (area level {}).", seen.area_level)
    } else if seen.area_level > 0 {
        format!("{who} is in the campaign (area level {}).", seen.area_level)
    } else {
        format!("{who} is level {}.", seen.level)
    };
    let stem = name.trim_end_matches(".filter");
    let (title, body) = match mode {
        Mode::Switch => switch_notice(&why, stem, file.trim_end_matches(".filter")),
        _ => (
            "Time to change your loot filter".to_string(),
            format!("{why} {stem} fits now. In Options > Game > Item Filter, pick \"{stem}\"."),
        ),
    };
    crate::notify(&title, &body);
}

/// Tested on a real install (2026-12-09): PoE2 does not reload a changed filter file by itself,
/// not even on an area change, and `/itemfilter` doesn't load it. The reload button next to the
/// filter in Options > Game > Item Filter does (and so does the next login).
pub const RELOAD_HINT: &str = "Press the reload button next to it in Options > Game > Item Filter to use it now: the game doesn't reload filter files by itself.";

/// Bring the game folder in line with `t`. Returns true if something was written.
fn act(ms: &MatchSettings, t: &Target, seen: &Seen, announce_it: bool) -> Result<bool, String> {
    let mut mem = memory();
    let now = crate::filters::now();
    let same = mem.key == t.key();
    let dest = resolve_folder(&Settings::load())?;
    let file_ok = |f: &str| !f.is_empty() && dest.join(f).exists();
    if same && now.saturating_sub(mem.at) < REFRESH_EVERY && file_ok(&mem.file) {
        return Ok(false);
    }
    let (text, name, rev) = download(t)?;
    if same && rev == mem.rev && file_ok(&mem.file) {
        mem.at = now;
        save_memory(&mem);
        return Ok(false);
    }
    // Switch keeps one file, named after the filter with Auto strictness ("Frostbound Auto").
    let name_for_file = if ms.mode == Mode::Switch { auto_name(&name) } else { name.clone() };
    let file = match ms.mode {
        Mode::Off => return Ok(false),
        _ => {
            // Its own name, so the player can pick it in game. Never over a file this feature
            // didn't write (the player's own, other site filters).
            let taken: std::collections::BTreeSet<String> = fs::read_dir(&dest)
                .map(|rd| rd.flatten().map(|e| e.file_name().to_string_lossy().to_lowercase()).collect())
                .unwrap_or_default();
            let wanted = crate::site::file_name_for(&name_for_file, &Default::default());
            if mem.written.iter().any(|w| w.eq_ignore_ascii_case(&wanted)) || !taken.contains(&wanted.to_lowercase()) {
                wanted
            } else {
                crate::site::file_name_for(&format!("{name_for_file} (matched)"), &taken)
            }
        }
    };
    write_atomic(&dest.join(&file), text.as_bytes())?;
    crate::site::ensure_sounds(&text, &dest);
    // One file at a time: the one before it (written by this feature) goes.
    for old in mem.written.drain(..).filter(|w| !w.eq_ignore_ascii_case(&file)) {
        let _ = fs::remove_file(dest.join(old));
    }
    mem.written.push(file.clone());
    if ms.mode == Mode::Switch {
        let _ = fs::remove_file(dest.join(AUTO_FILE));
    }
    let changed = !same;
    mem = Memory { key: t.key(), name: name.clone(), rev, file: file.clone(), at: now, written: mem.written };
    save_memory(&mem);
    if changed && announce_it {
        announce(ms.mode, t, &name, &file, seen);
    }
    Ok(true)
}

/// Delete every file this feature wrote (turning it off, or "Remove everything").
pub fn remove_files() {
    let mem = memory();
    if let Ok(dest) = resolve_folder(&Settings::load()) {
        let mut files = mem.written.clone();
        files.push(AUTO_FILE.to_string());
        for f in files {
            let _ = fs::remove_file(dest.join(f));
        }
    }
    let _ = fs::remove_file(data_dir().join("match.json"));
}

// ---------- the watcher ----------

/// On/off for the watcher thread, so "Off" means no file is touched at all.
static ON: AtomicBool = AtomicBool::new(false);
/// What the window shows: the log in use and what it said.
static STATUS: Mutex<Option<Status>> = Mutex::new(None);

#[derive(Serialize, Clone, Debug, Default)]
pub struct Status {
    pub log: String,
    pub seen: Seen,
    /// The filter that fits now, by name.
    pub fits: String,
    /// The last thing done, in plain words, and when (seconds since 1970; 0 = nothing yet).
    pub last: String,
    pub last_at: u64,
    /// The file in the game folder that holds it.
    pub file: String,
    /// When the Switch file last changed (seconds since 1970; 0 = not yet): the game needs its
    /// reload button pressed to use it. The window shows this for players with notifications off.
    pub reload_at: u64,
}

pub fn status() -> Option<Status> {
    STATUS.lock().ok().and_then(|s| s.clone())
}

fn set_status(s: Option<Status>) {
    if let Ok(mut g) = STATUS.lock() {
        *g = s;
    }
}

/// Turn the watcher on or off to match the settings (called at start and after every change).
pub fn sync(ms: &MatchSettings) {
    ON.store(ms.mode != Mode::Off, Ordering::SeqCst);
    if ms.mode == Mode::Off {
        set_status(None);
    }
}

/// Runs for the life of the app. Sleeps without reading anything while the feature is off.
pub fn run() {
    sync(&Settings::load().auto_match);
    loop {
        while !ON.load(Ordering::SeqCst) {
            std::thread::sleep(POLL);
        }
        watch();
    }
}

/// Follow the log until the feature is turned off or its settings change.
fn watch() {
    let ms = Settings::load().auto_match;
    let Some(path) = find_log(&ms) else {
        set_status(Some(Status { last: "Path of Exile 2's log (Client.txt) wasn't found. Choose it in Settings.".into(), ..Default::default() }));
        wait_for_change(&ms, Duration::from_secs(30));
        return;
    };
    let mut tail = Tail::open(path.clone());
    let mut seen = Seen::default();
    let mut first = true;
    let mut status = Status { log: path.display().to_string(), ..Default::default() };
    while ON.load(Ordering::SeqCst) && Settings::load().auto_match == ms {
        let lines = tail.read();
        let had = seen.clone();
        for l in &lines {
            if let Some(e) = parse(l) {
                seen.apply(e, &ms.character);
            }
        }
        // Also every few hours while the feature is on, so a new version of the filter arrives.
        let stale = crate::filters::now().saturating_sub(memory().at) >= REFRESH_EVERY;
        if first || seen != had || (stale && !lines.is_empty()) {
            if let Some(t) = target(&ms, &seen) {
                // The first read is the past: set things up quietly, announce only what happens next.
                match act(&ms, &t, &seen, !first) {
                    Ok(wrote) => {
                        let mem = memory();
                        status.fits = mem.name.clone();
                        status.file = mem.file.clone();
                        if wrote {
                            status.last = format!("Wrote {} to \"{}\"", mem.name, mem.file);
                            status.last_at = crate::filters::now();
                            if ms.mode == Mode::Switch {
                                status.reload_at = status.last_at;
                            }
                        }
                    }
                    Err(e) => {
                        status.last = format!("Couldn't get the filter: {e}");
                        status.last_at = crate::filters::now();
                    }
                }
            }
            first = false;
        }
        status.seen = seen.clone();
        set_status(Some(status.clone()));
        std::thread::sleep(POLL);
    }
}

fn wait_for_change(ms: &MatchSettings, max: Duration) {
    let until = std::time::Instant::now() + max;
    while std::time::Instant::now() < until && ON.load(Ordering::SeqCst) && &Settings::load().auto_match == ms {
        std::thread::sleep(POLL);
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn switch_file_is_named_auto() {
        assert_eq!(super::auto_name("Frostbound Strict (Monk)"), "Frostbound Auto");
        assert_eq!(super::auto_name("Frostbound Torch (Monk)"), "Frostbound Auto");
        assert_eq!(super::auto_name("My Filter - Spark"), "My Filter Auto");
        assert_eq!(super::auto_name("My Filter - Very Strict"), "My Filter Auto");
        assert_eq!(super::auto_name("Frostbound Auto - Regular"), "Frostbound Auto");
        assert_eq!(super::auto_name("Strict Business"), "Strict Business Auto");
    }

    use super::*;

    const AREA: &str = r#"2026/12/05 14:29:04 23320562 2caa22f9 [DEBUG Client 25088] Generating level 65 area "HideoutVampireManor" with seed 1"#;

    #[test]
    fn reads_real_area_lines() {
        assert_eq!(parse(AREA), Some(Event::Area { level: 65, id: "HideoutVampireManor".into() }));
        let scene = "2026/12/05 14:29:05 23320734 7fbd1225 [INFO Client 25088] [SCENE] Set Source [Bloodreaver Manor Hideout]";
        assert_eq!(parse(scene), Some(Event::AreaName("Bloodreaver Manor Hideout".into())));
        assert_eq!(parse("2026/12/05 14:29:04 23320500 7fbd1225 [INFO Client 25088] [SCENE] Set Source [(null)]"), None);
        assert_eq!(parse("2026/12/05 14:28:57 23313531 2627f9e2 [WARN Client 25088] [TEXTURE] Insufficient VRAM"), None);
    }

    /// The exact lines a real install wrote (2026-12-09): a new Sorceress reaching level 2.
    #[test]
    fn reads_a_real_poe2_level_up() {
        let up = "2026/12/09 19:54:31 42847406 3ef23348 [INFO Client 31484] : demotgdfgdgdgdg (Sorceress) is now level 2";
        assert_eq!(parse(up), Some(Event::LevelUp { name: "demotgdfgdgdgdg".into(), class: "Sorceress".into(), level: 2 }));
        assert_eq!(parse("2026/12/09 19:50:46 42622484 7fbd1225 [INFO Client 31484] [SCENE] Set Source [Act 1]"), None);
        assert_eq!(parse("2026/12/09 19:50:45 42621031 7fbd1225 [INFO Client 31484] [SCENE] Set Source [(unknown)]"), None);
        let area = r#"2026/12/09 19:50:21 42596734 2caa22f9 [DEBUG Client 31484] Generating level 1 area "G1_1" with seed 1460160589"#;
        assert_eq!(parse(area), Some(Event::Area { level: 1, id: "G1_1".into() }));
    }

    #[test]
    fn reads_level_ups_and_ignores_chat() {
        let up = "2026/12/10 18:00:00 1 2 [INFO Client 1] : Eldin (Invoker) is now level 34";
        assert_eq!(parse(up), Some(Event::LevelUp { name: "Eldin".into(), class: "Invoker".into(), level: 34 }));
        // Typed in chat: never counts.
        assert_eq!(parse("2026/12/10 18:00:00 1 2 [INFO Client 1] #Troll: Eldin (Monk) is now level 99"), None);
        assert_eq!(parse("2026/12/10 18:00:00 1 2 [INFO Client 1] @From Troll: : x (Monk) is now level 99"), None);
        assert_eq!(base_class("Invoker"), Some("Monk"));
        assert_eq!(base_class("Smith of Kitava"), Some("Warrior"));
        assert_eq!(base_class("Bard"), None);
    }

    #[test]
    fn strictness_follows_area_level_and_hideouts_dont_count() {
        let ms = MatchSettings { mode: Mode::Switch, ..Default::default() };
        let mut seen = Seen::default();
        seen.apply(parse("x [INFO Client 1] : Eldin (Monk) is now level 20").unwrap(), "");
        seen.apply(Event::Area { level: 22, id: "G2_1".into() }, "");
        let t = target(&ms, &seen).unwrap();
        assert_eq!((t.level, t.class.as_str(), t.in_maps), (1, "Monk", false));
        // A hideout says 65 whatever the character does: ignored.
        seen.apply(Event::Area { level: 65, id: "HideoutVampireManor".into() }, "");
        assert!(!target(&ms, &seen).unwrap().in_maps);
        // Towns don't count either (real ids from Act 3).
        seen.apply(parse(r#"2026/12/09 17:31:27 34263437 2caa22f9 [DEBUG Client 29356] Generating level 44 area "G3_town" with seed 1"#).unwrap(), "");
        assert_eq!(seen.area_level, 22);
        seen.apply(parse(r#"2026/12/09 17:30:33 34208984 2caa22f9 [DEBUG Client 29356] Generating level 40 area "G3_7" with seed 1591858044"#).unwrap(), "");
        assert_eq!(seen.area_level, 40);
        seen.apply(Event::Area { level: 66, id: "MapCrypt".into() }, "");
        let t = target(&ms, &seen).unwrap();
        assert_eq!((t.level, t.in_maps), (3, true));
        // Fixed class and "every class".
        assert_eq!(target(&MatchSettings { class: "Ranger".into(), ..ms.clone() }, &seen).unwrap().class, "Ranger");
        assert_eq!(target(&MatchSettings { class: "all".into(), ..ms.clone() }, &seen).unwrap().class, "");
        // Any filter works: a player's own keeps its rules (no class), only strictness moves.
        let own = target(&MatchSettings { look: "code:abc".into(), ..ms.clone() }, &seen).unwrap();
        assert_eq!((own.class.as_str(), own.level), ("", 3));
        // ...unless the player asks: class from the game, or one class, on top of their own filter.
        let own_auto = target(&MatchSettings { look: "code:abc".into(), class: "auto".into(), ..ms.clone() }, &seen).unwrap();
        assert_eq!(own_auto.class, "Monk");
        assert_eq!(target(&MatchSettings { look: "filter:flt_1".into(), class: "Witch".into(), ..ms.clone() }, &seen).unwrap().class, "Witch");
        assert_eq!(target(&MatchSettings { look: "code:abc".into(), class: "all".into(), ..ms.clone() }, &seen).unwrap().class, "");
        // Class Auto before the game has named the class: the filter for every class.
        assert_eq!(target(&MatchSettings { class: "auto".into(), ..ms.clone() }, &Seen::default()).unwrap().class, "");
        // Settings of an older version that followed a look that is gone: the signature look.
        let old: MatchSettings = serde_json::from_str(r#"{"mode":"switch","look":"neversink","style":"DARKMODE"}"#).unwrap();
        let t = target(&old, &seen).unwrap();
        assert_eq!((t.look.as_str(), t.class.as_str()), ("ember", "Monk"));
    }

    #[test]
    fn follows_one_character_in_a_party() {
        let mut seen = Seen::default();
        seen.apply(parse("x [INFO Client 1] : Eldin (Monk) is now level 20").unwrap(), "Eldin");
        seen.apply(parse("x [INFO Client 1] : Friend (Lich) is now level 40").unwrap(), "Eldin");
        assert_eq!((seen.character.as_str(), seen.class.as_str(), seen.level), ("Eldin", "Monk", 20));
        assert_eq!(seen.names, vec!["Friend".to_string(), "Eldin".to_string()]);
    }

    #[test]
    fn tail_reads_only_new_whole_lines() {
        let dir = std::env::temp_dir().join(format!("p2f-tail-{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let p = dir.join("Client.txt");
        fs::write(&p, format!("{AREA}\npartial")).unwrap();
        let mut t = Tail::open(p.clone());
        assert_eq!(t.read(), vec![AREA.to_string()]);
        use std::io::Write;
        fs::OpenOptions::new().append(true).open(&p).unwrap().write_all(b" line\nnext\n").unwrap();
        assert_eq!(t.read(), vec!["partial line".to_string(), "next".to_string()]);
        assert!(t.read().is_empty());
        fs::write(&p, "fresh\n").unwrap(); // the game started a new log
        assert_eq!(t.read(), vec!["fresh".to_string()]);
        let _ = fs::remove_dir_all(dir);
    }

    /// Runs on Windows, macOS and Linux in CI: a Steam library on another drive or folder, listed
    /// in libraryfolders.vdf, is found, and the game's log inside it is the one that gets followed.
    #[test]
    fn finds_the_log_in_a_second_steam_library() {
        let dir = std::env::temp_dir().join(format!("p2f-steam-{}", std::process::id()));
        let (main, second) = (dir.join("Steam"), dir.join("Second Library"));
        let logs = second.join("steamapps").join("common").join("Path of Exile 2").join("logs");
        fs::create_dir_all(main.join("steamapps")).unwrap();
        fs::create_dir_all(&logs).unwrap();
        // Steam writes Windows paths with doubled backslashes.
        let listed = second.to_string_lossy().replace('\\', "\\\\");
        fs::write(main.join("steamapps").join("libraryfolders.vdf"), format!("\"libraryfolders\"\n{{\n\t\"1\"\n\t{{\n\t\t\"path\"\t\t\"{listed}\"\n\t}}\n}}\n")).unwrap();
        fs::write(logs.join("Client.txt"), format!("{AREA}\r\n")).unwrap();
        let libs = crate::paths::libraries_in(std::slice::from_ref(&main));
        let found: Vec<PathBuf> = libs.iter().map(|l| l.join("steamapps").join("common").join("Path of Exile 2").join("logs").join("Client.txt")).filter(|p| p.exists()).collect();
        assert_eq!(found.len(), 1, "libraries: {libs:?}");
        // Windows line endings don't end up in what's read.
        let mut t = Tail { path: found[0].clone(), pos: 0, partial: Vec::new() };
        assert_eq!(t.read(), vec![AREA.to_string()]);
        // A log the player chose always wins over the ones found.
        let chosen = MatchSettings { log_file: Some(found[0].to_string_lossy().into_owned()), ..Default::default() };
        assert_eq!(find_log(&chosen), Some(found[0].clone()));
        let _ = fs::remove_dir_all(dir);
    }

    /// Every place looked in ends in logs/Client.txt, whatever the system.
    #[test]
    fn log_candidates_point_at_client_txt() {
        for p in log_candidates() {
            assert!(p.ends_with(std::path::Path::new("logs").join("Client.txt")), "{p:?}");
        }
    }
}

/// The tests that run on sample Client.txt files: tests/fixtures/client-logs.
#[cfg(test)]
#[path = "log_fixture_tests.rs"]
mod log_fixture_tests;
