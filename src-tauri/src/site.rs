//! Filters from poe2filters.com: the site's own looks and starters, filters players share there,
//! and a player's own filter from the editor (share link or code). No sign-in: these are the
//! site's public, read-only endpoints. Installed files are tracked, kept
//! up to date on the schedule, and only files this app wrote are ever replaced or removed.

use crate::cloud;
use crate::filters::{git_blob_sha, write_atomic, Report, Settings, State};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

/// One filter from the site the player picked.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct SiteChoice {
    /// The filter's id on the site, or "code:<first 16 chars of the share code's hash>".
    pub id: String,
    pub name: String,
    /// Who made it ("poe2filters.com", a player's name, or "You" for a share code).
    #[serde(default)]
    pub by: String,
    /// The editor share code, for a player's own filter.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub code: Option<String>,
}

/// What this app wrote for one choice.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct SiteInstalled {
    pub file: String,
    /// The site's version of what was written ("1.2.0|<updated>" or the share code's rev).
    pub rev: String,
    /// Git blob hash of the file as written (a different one on disk means the player edited it).
    pub sha: String,
    pub name: String,
}

#[cfg(test)]
thread_local! {
    static TEST_ORIGIN: std::cell::RefCell<Option<String>> = const { std::cell::RefCell::new(None) };
}

fn base() -> Result<String, String> {
    #[cfg(test)]
    if let Some(o) = TEST_ORIGIN.with(|t| t.borrow().clone()) {
        return Ok(o);
    }
    cloud::origin().ok_or_else(|| "poe2filters.com isn't set up in this version".to_string())
}

fn ua() -> String {
    format!("poe2-filter-updater/{}", env!("CARGO_PKG_VERSION"))
}

/// GET from the site. Returns (status, body, x-filter-name, x-filter-rev).
fn get(path: &str) -> Result<(u16, String, Option<String>, Option<String>), String> {
    let url = format!("{}{path}", base()?);
    let mut r = cloud::agent().get(&url).header("User-Agent", &ua());
    if let Some(p) = cloud::beta_pass() {
        r = r.header("X-Beta-Pass", &p);
    }
    let mut resp = r.call().map_err(|e| format!("Can't reach poe2filters.com ({e})"))?;
    let status = resp.status().as_u16();
    let h = |k: &str| resp.headers().get(k).and_then(|v| v.to_str().ok()).map(String::from);
    let (name, rev) = (h("x-filter-name"), h("x-filter-rev"));
    let body = resp
        .body_mut()
        .with_config()
        .limit(16 * 1024 * 1024)
        .read_to_string()
        .map_err(|e| format!("Download from poe2filters.com failed ({e})"))?;
    Ok((status, body, name, rev))
}

/// Cloudflare answers these when the site can't run right now: the free plan's daily requests are
/// used up (429, or its error page 1027) or the Worker can't be reached (502 to 504, 520 to 530).
fn site_busy(status: u16, body: &str) -> bool {
    matches!(status, 429 | 502..=504 | 520..=530) || (status >= 400 && body.contains("1027"))
}

const BUSY: &str = "poe2filters.com is very busy right now. Your filters stay as they are, and the app tries again on its next check.";

fn error_text(status: u16, body: &str) -> String {
    let v: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    if site_busy(status, body) && v["error"]["message"].is_null() {
        return BUSY.into();
    }
    if status == 401 && v["error"]["code"] == "beta" {
        return "poe2filters.com is in a private beta. Its filters show up here as soon as it opens to everyone.".into();
    }
    v["error"]["message"].as_str().map(String::from).unwrap_or_else(|| format!("poe2filters.com answered {status}"))
}

fn get_ok(path: &str) -> Result<(String, Option<String>, Option<String>), String> {
    let (status, body, name, rev) = get(path)?;
    if (200..300).contains(&status) {
        Ok((body, name, rev))
    } else {
        Err(error_text(status, &body))
    }
}

/// A plain file of the site (the Adaptive Filtering data pack), as text.
pub fn plain(path: &str) -> Result<String, String> {
    get_ok(path).map(|(body, _, _)| body)
}

fn enc(s: &str) -> String {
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

/// The quick picks above the list, as the site's own search words. Only these fixed ones.
fn pick_query(pick: &str) -> &'static str {
    match pick {
        "exclusive" => "&mood=exclusive",
        "new" => "&purpose=leveling&strictness=regular",
        "campaign" => "&purpose=leveling",
        "maps" => "&purpose=mapping&strictness=strict",
        "endgame" => "&purpose=endgame&strictness=very-strict",
        "bossing" => "&purpose=bossing",
        "quiet" => "&mood=quiet",
        "accessible" => "&mood=accessible",
        _ => "",
    }
}

/// One page of the site's filter list (the /filters page's API).
pub fn browse(q: &str, source: &str, sort: &str, page: u32, pick: &str) -> Result<Value, String> {
    let mut path = format!("/api/filters?page={page}&sort={}", enc(if sort.is_empty() { "top" } else { sort }));
    // "Our own sounds" is a search word on the site, so it joins whatever the player typed.
    let q = if pick == "sounds" { format!("{} sounds", q.trim()) } else { q.trim().to_string() };
    if !q.trim().is_empty() {
        path += &format!("&q={}", enc(q.trim()));
    }
    path += pick_query(pick);
    if source == "poe2filters" {
        path += &format!("&source={source}");
    }
    let (body, _, _) = get_ok(&path)?;
    serde_json::from_str(&body).map_err(|_| "poe2filters.com sent an unexpected answer".to_string())
}

/// Download one sound file from the site (at most 2 MB).
fn get_sound(name: &str) -> Result<Vec<u8>, String> {
    let url = format!("{}/sounds/{name}", base()?);
    let mut r = cloud::agent().get(&url).header("User-Agent", &ua());
    if let Some(p) = cloud::beta_pass() {
        r = r.header("X-Beta-Pass", &p);
    }
    let mut resp = r.call().map_err(|e| format!("Can't reach poe2filters.com ({e})"))?;
    if !(200..300).contains(&resp.status().as_u16()) {
        return Err(format!("poe2filters.com answered {}", resp.status().as_u16()));
    }
    let bytes = resp.body_mut().with_config().limit(2 * 1024 * 1024).read_to_vec().map_err(|e| format!("Download from poe2filters.com failed ({e})"))?;
    // An MP3 starts with an ID3 tag or a frame sync; anything else (an error page) is not written.
    if bytes.len() < 256 || !(bytes.starts_with(b"ID3") || (bytes[0] == 0xFF && bytes[1] & 0xE0 == 0xE0)) {
        return Err("poe2filters.com sent something that isn't a sound".into());
    }
    Ok(bytes)
}

/// The folder inside the game's filter folder that holds the site's sound files, so the filter
/// folder itself stays tidy. The game plays a custom sound from a subfolder when the filter
/// names it with that folder in front (checked in the game on 2026-12-10, "/" and "\\" both work).
pub const SOUND_DIR: &str = "poe2filters-sounds";

/// The same filter with its site sounds read from `SOUND_DIR`: only the sound lines change
/// ("p2f-x.mp3" becomes "poe2filters-sounds/p2f-x.mp3"). A player's own sound files and lines
/// that already name the folder stay as they are.
pub fn sounds_in_folder(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 256);
    for line in text.split_inclusive('\n') {
        if line.trim_start().starts_with("CustomAlertSound") && line.contains("p2f-") {
            out.push_str(&line.replace("\"p2f-", &format!("\"{SOUND_DIR}/p2f-")).replace(";p2f-", &format!(";{SOUND_DIR}/p2f-")));
        } else {
            out.push_str(line);
        }
    }
    out
}

/// The site sounds a filter asks for, by where it expects them: (next to the filter, in `SOUND_DIR`).
pub fn sound_refs(text: &str) -> (BTreeSet<String>, BTreeSet<String>) {
    let (mut flat, mut sub) = (BTreeSet::new(), BTreeSet::new());
    let mut at = 0;
    while let Some(i) = text[at..].find("p2f-") {
        let start = at + i;
        let tail = &text[start..];
        let n = tail.bytes().take_while(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'-').count();
        if n > 4 && n <= 60 && tail[n..].starts_with(".mp3") {
            let before = &text[..start];
            let in_dir = before.strip_suffix('/').or_else(|| before.strip_suffix('\\')).is_some_and(|b| b.ends_with(SOUND_DIR));
            if in_dir { &mut sub } else { &mut flat }.insert(format!("{}.mp3", &tail[..n]));
        }
        at = start + 4;
    }
    (flat, sub)
}

/// Put one site sound where a filter expects it. A copy already in the other place (from
/// before the folder existed) is used before anything is downloaded.
fn place_sound(dest: &Path, name: &str, in_dir: bool) -> Result<(), String> {
    let (here, there) = if in_dir { (dest.join(SOUND_DIR).join(name), dest.join(name)) } else { (dest.join(name), dest.join(SOUND_DIR).join(name)) };
    if here.exists() {
        return Ok(());
    }
    if let Some(dir) = here.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    if there.is_file() && fs::copy(&there, &here).is_ok() {
        return Ok(());
    }
    get_sound(name).and_then(|b| write_atomic(&here, &b))
}

/// Put the sound files the installed site filters use where they expect them. Files already there stay.
/// A failure is only a note: the filter still works with the game's own alerts.
fn fetch_sounds(state: &State, dest: &Path, report: &mut Report) -> Option<String> {
    let mut failed = 0;
    for s in state.site.values() {
        if let Ok(text) = fs::read_to_string(dest.join(&s.file)) {
            let (flat, sub) = sound_refs(&text);
            for (name, in_dir) in flat.iter().map(|n| (n, false)).chain(sub.iter().map(|n| (n, true))) {
                let had = if in_dir { dest.join(SOUND_DIR).join(name) } else { dest.join(name) }.exists();
                match place_sound(dest, name, in_dir) {
                    Ok(()) if !had => report.updated.push(name.clone()),
                    Ok(()) => {}
                    Err(_) => failed += 1,
                }
            }
        }
    }
    (failed > 0).then(|| format!("{failed} sound file{} couldn't be downloaded; the game's own alerts play instead", if failed == 1 { "" } else { "s" }))
}

/// Is this file name one of the site's own sounds ("p2f-<pack>-<slot>.mp3")? Only those are ever
/// removed; a player's own sound files have other names.
fn is_site_sound(name: &str) -> bool {
    name.strip_prefix("p2f-").and_then(|r| r.strip_suffix(".mp3")).is_some_and(|mid| {
        !mid.is_empty() && mid.len() <= 56 && mid.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    })
}

/// Remove the site's sound files that no filter file left in `dest` asks for (after a filter
/// was removed or swapped for another): loose ones next to the filters and those in
/// `SOUND_DIR`, each judged by where the filters expect it. Returns the names removed. A sound
/// a remaining filter uses, the player's own filters included, always stays. If a filter file
/// can't be read, nothing is removed: better a leftover than a missing sound.
pub fn remove_unused_sounds(dest: &Path) -> Vec<String> {
    let Ok(rd) = fs::read_dir(dest) else { return Vec::new() };
    let (mut sounds, mut used_flat, mut used_sub) = (Vec::new(), BTreeSet::new(), BTreeSet::new());
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if !e.file_type().is_ok_and(|t| t.is_file()) {
            continue;
        }
        if is_site_sound(&name) {
            sounds.push(name);
        } else if name.to_lowercase().ends_with(".filter") {
            match fs::read(e.path()) {
                Ok(b) => {
                    let (flat, sub) = sound_refs(&String::from_utf8_lossy(&b));
                    used_flat.extend(flat);
                    used_sub.extend(sub);
                }
                Err(_) => return Vec::new(),
            }
        }
    }
    sounds.sort();
    let mut removed: Vec<String> = sounds.into_iter().filter(|n| !used_flat.contains(n) && fs::remove_file(dest.join(n)).is_ok()).collect();
    let dir = dest.join(SOUND_DIR);
    let mut inside: Vec<String> = fs::read_dir(&dir)
        .map(|rd| rd.flatten().filter(|e| e.file_type().is_ok_and(|t| t.is_file())).map(|e| e.file_name().to_string_lossy().to_string()).filter(|n| is_site_sound(n)).collect())
        .unwrap_or_default();
    inside.sort();
    removed.extend(inside.into_iter().filter(|n| !used_sub.contains(n) && fs::remove_file(dir.join(n)).is_ok()).map(|n| format!("{SOUND_DIR}/{n}")));
    // The folder goes once it is empty (this fails, as it should, while anything is in it).
    let _ = fs::remove_dir(&dir);
    removed
}

/// Put the site's sound files that `text` asks for where it expects them (files already there stay).
/// Returns how many couldn't be downloaded; the game plays its own alerts for those.
pub fn ensure_sounds(text: &str, dest: &Path) -> usize {
    let (flat, sub) = sound_refs(text);
    flat.iter().map(|n| (n, false)).chain(sub.iter().map(|n| (n, true))).filter(|(n, in_dir)| place_sound(dest, n, *in_dir).is_err()).count()
}

/// Strictness names, 0..=6 (shows the most to shows the least), as the site writes them.
pub const LEVEL_NAMES: [&str; 7] = ["Bonfire", "Brazier", "Lantern", "Torch", "Candle", "Ember", "Spark"];
/// The names before 2026-12-10, still found in older filter names and files.
pub const OLD_LEVEL_NAMES: [&str; 7] = ["Soft", "Regular", "Semi-Strict", "Strict", "Very Strict", "Uber Strict", "Uber Plus Strict"];

/// Any filter Adaptive Filtering can use, at one strictness: (text, name, rev).
/// `source` is a look id ("frost"), "filter:<id>" for a listed filter (players' or a starter),
/// or "code:<share code>" for the player's own editor filter. `class`: "" = every class.
/// A source may end in "?pack=<id>&lib=<id>&size=<name>" (adaptive.rs `source_for`): the player's sound and text size choices.
pub fn main_filter(source: &str, level: u8, class: &str) -> Result<(String, String, String), String> {
    let (source, sounds) = source.split_once('?').unwrap_or((source, ""));
    let mut path = format!("/api/main-filter?level={level}");
    for part in sounds.split('&') {
        if let Some((k, v)) = part.split_once('=') {
            if (k == "pack" || k == "lib" || k == "size") && !v.is_empty() && v.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit()) {
                path += &format!("&{k}={v}");
            }
        }
    }
    let own_name = if let Some(id) = source.strip_prefix("filter:") {
        path += &format!("&filter={}", enc(id));
        if !class.is_empty() {
            path += &format!("&cls={}", enc(class));
        }
        true
    } else if let Some(code) = source.strip_prefix("code:") {
        path += &format!("&f={}", enc(code));
        if !class.is_empty() {
            path += &format!("&cls={}", enc(class));
        }
        true
    } else {
        path += &format!("&look={}", enc(source));
        if !class.is_empty() {
            path += &format!("&cls={}", enc(class));
        }
        false
    };
    let (status, text, name, rev) = get(&path)?;
    if status == 409 {
        return Err("this filter was uploaded as a file, so it has one strictness only. Pick a poe2filters.com look or a filter made in the editor".into());
    }
    if !(200..300).contains(&status) {
        return Err(error_text(status, &text));
    }
    if !text.contains("Show") && !text.contains("Hide") {
        return Err("poe2filters.com sent something that isn't a filter".into());
    }
    let mut name = name.map(|n| decode_uri(&n)).filter(|n| !n.trim().is_empty()).unwrap_or_else(|| "poe2filters".into());
    if own_name {
        // A player's filter keeps its name at every strictness: say which one this is.
        name = format!("{name} - {}", LEVEL_NAMES[level.min(6) as usize]);
    }
    Ok((text, name, rev.unwrap_or_default()))
}

/// The looks and classes Adaptive Filtering can use, from the site.
pub fn main_looks() -> Result<Value, String> {
    let (body, _, _) = get_ok("/api/main-looks")?;
    serde_json::from_str(&body).map_err(|_| "poe2filters.com sent an unexpected answer".to_string())
}

/// The share code inside an editor link ("…/editor#f=<code>"), or the code itself.
pub fn share_code(text: &str) -> Option<String> {
    let t = text.trim();
    let code = t.rsplit_once("f=").map(|(_, c)| c).unwrap_or(t);
    let code: String = code.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').collect();
    (code.len() >= 16 && code.len() <= 60_000).then_some(code)
}

/// A link to a filter's page on the site ("…/f/<slug-or-id>").
pub fn listed_link(text: &str) -> Option<String> {
    let t = text.trim();
    let rest = t.split_once("/f/")?.1;
    let id: String = rest.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').collect();
    (!id.is_empty() && id.len() <= 80).then_some(id)
}

fn code_id(code: &str) -> String {
    format!("code:{}", &git_blob_sha(code.as_bytes())[..16])
}

/// Turn a pasted share link, code or filter page link into a choice (checked with the site).
pub fn resolve(text: &str) -> Result<SiteChoice, String> {
    if let Some(id) = listed_link(text) {
        let (body, _, _) = get_ok(&format!("/api/filters/{}", enc(&id)))?;
        let v: Value = serde_json::from_str(&body).map_err(|_| "poe2filters.com sent an unexpected answer".to_string())?;
        return Ok(SiteChoice {
            id: v["id"].as_str().unwrap_or(&id).to_string(),
            name: v["name"].as_str().unwrap_or("Filter").to_string(),
            by: by_of(&v),
            code: None,
        });
    }
    let code = share_code(text).ok_or("Paste a share link or code from the poe2filters.com editor, or a link to a filter's page.")?;
    let (_, name, _) = get_ok(&format!("/api/recipe-filter?f={code}"))?;
    let name = name.map(|n| decode_uri(&n)).unwrap_or_else(|| "My filter".into());
    Ok(SiteChoice { id: code_id(&code), name, by: "You".into(), code: Some(code) })
}

pub fn by_of(card: &Value) -> String {
    if card["source"] == "poe2filters" {
        "poe2filters.com".into()
    } else {
        card["author"].as_str().unwrap_or("A player").to_string()
    }
}

fn decode_uri(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(x) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(x);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// A file name the game shows nicely, kept to safe characters.
pub fn file_name_for(name: &str, taken: &BTreeSet<String>) -> String {
    let clean: String = name
        .chars()
        .map(|c| if c.is_alphanumeric() || " -_()'.,&+!".contains(c) { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let clean = clean.trim_matches('.').trim();
    let clean: String = clean.chars().take(60).collect();
    let stem = if clean.is_empty() { "poe2filters".to_string() } else { clean };
    let mut name = format!("{stem}.filter");
    let mut n = 2;
    while taken.contains(&name.to_lowercase()) {
        name = format!("{stem} ({n}).filter");
        n += 1;
    }
    name
}

/// Current revision of each listed choice, in one request.
fn listed_revs(ids: &[&str]) -> Result<std::collections::HashMap<String, (String, String)>, String> {
    let mut out = std::collections::HashMap::new();
    if ids.is_empty() {
        return Ok(out);
    }
    let (body, _, _) = get_ok(&format!("/api/filters/versions?ids={}", ids.join(",")))?;
    let v: Value = serde_json::from_str(&body).map_err(|_| "poe2filters.com sent an unexpected answer".to_string())?;
    for f in v["items"].as_array().cloned().unwrap_or_default() {
        let id = f["id"].as_str().unwrap_or_default().to_string();
        let rev = format!("{}|{}", f["version"].as_str().unwrap_or_default(), f["updatedAt"]);
        let status = f["status"].as_str().unwrap_or("live").to_string();
        out.insert(id, (rev, status));
    }
    Ok(out)
}

/// Bring the site filters in the game folder in line with the choices. Adds to `report`.
pub fn update(settings: &Settings, state: &mut State, dest: &Path, report: &mut Report) -> Result<(), String> {
    let mut errors: Vec<String> = Vec::new();
    // Files that aren't ours to take: anything else already in the folder.
    let mut taken: BTreeSet<String> = state.installed.iter().map(|n| n.to_lowercase()).collect();
    if let Ok(rd) = fs::read_dir(dest) {
        for e in rd.flatten() {
            taken.insert(e.file_name().to_string_lossy().to_lowercase());
        }
    }
    for s in state.site.values() {
        taken.remove(&s.file.to_lowercase());
    }

    let listed: Vec<&str> = settings.site.iter().filter(|c| c.code.is_none()).map(|c| c.id.as_str()).collect();
    let revs = if listed.is_empty() {
        Default::default()
    } else {
        match listed_revs(&listed) {
            Ok(r) => r,
            Err(e) => return Err(e), // offline or the site is down: leave everything as it is
        }
    };

    for c in &settings.site {
        let had = state.site.get(&c.id).cloned();
        let file = match &had {
            Some(h) => h.file.clone(),
            None => {
                let f = file_name_for(&c.name, &taken);
                taken.insert(f.to_lowercase());
                f
            }
        };
        let target = dest.join(&file);
        let local = fs::read(&target).ok().map(|b| git_blob_sha(&b));
        let edited = matches!((&local, &had), (Some(l), Some(h)) if *l != h.sha);

        // Listed filter: compare versions first (one request for all of them).
        let (path, known_rev) = match &c.code {
            None => match revs.get(&c.id) {
                Some((rev, status)) if status == "live" => (format!("/api/filters/{}/text", enc(&c.id)), Some(rev.clone())),
                Some(_) | None => {
                    // Removed from the site: keep the last file, stop updating it.
                    if had.is_some() {
                        report.unchanged += 1;
                    } else {
                        errors.push(format!("“{}” is no longer on poe2filters.com", c.name));
                    }
                    continue;
                }
            },
            Some(code) => (format!("/api/recipe-filter?f={code}"), None),
        };
        if let (Some(h), Some(rev), Some(l)) = (&had, &known_rev, &local) {
            if &h.rev == rev && *l == h.sha {
                report.unchanged += 1;
                continue;
            }
        }
        if edited && settings.keep_edits {
            report.kept.push(file.clone());
            continue;
        }
        let (text, _, rev) = match get_ok(&path) {
            Ok(x) => x,
            Err(e) => {
                errors.push(format!("{}: {e}", c.name));
                continue;
            }
        };
        let rev = known_rev.or(rev).unwrap_or_default();
        if !text.contains("Show") && !text.contains("Hide") {
            errors.push(format!("{}: poe2filters.com sent something that isn't a filter", c.name));
            continue;
        }
        let bytes = sounds_in_folder(&text).into_bytes();
        let sha = git_blob_sha(&bytes);
        if local.as_deref() == Some(sha.as_str()) {
            report.unchanged += 1;
        } else {
            write_atomic(&target, &bytes)?;
            report.updated.push(file.clone());
        }
        state.site.insert(c.id.clone(), SiteInstalled { file, rev, sha, name: c.name.clone() });
    }

    // Choices the player dropped: remove the files this app wrote for them.
    let chosen: BTreeSet<&str> = settings.site.iter().map(|c| c.id.as_str()).collect();
    let dropped: Vec<String> = state.site.keys().filter(|k| !chosen.contains(k.as_str())).cloned().collect();
    for id in dropped {
        let h = state.site[&id].clone();
        let p = dest.join(&h.file);
        let local = fs::read(&p).ok().map(|b| git_blob_sha(&b));
        if settings.keep_edits && local.as_deref().is_some_and(|l| l != h.sha) {
            report.kept.push(h.file.clone());
            continue; // stays tracked
        }
        if p.exists() && fs::remove_file(&p).is_ok() {
            report.removed.push(h.file.clone());
        }
        state.site.remove(&id);
    }

    if let Some(note) = fetch_sounds(state, dest, report) {
        errors.push(note);
    }
    // Sounds of filters that were just removed go with them.
    report.removed.extend(remove_unused_sounds(dest));

    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join(" · "))
    }
}

/// "Remove everything": the site files this app wrote (edited ones stay with "keep my edits").
pub fn remove_all(settings: &Settings, state: &State, dest: &Path, report: &mut Report) {
    for h in state.site.values() {
        let p = dest.join(&h.file);
        let local = fs::read(&p).ok().map(|b| git_blob_sha(&b));
        if settings.keep_edits && local.as_deref().is_some_and(|l| l != h.sha) {
            report.kept.push(h.file.clone());
        } else if p.exists() && fs::remove_file(&p).is_ok() {
            report.removed.push(h.file.clone());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn busy_site_gets_a_calm_message() {
        assert_eq!(error_text(429, "error code: 1027"), BUSY);
        assert_eq!(error_text(503, "<html>"), BUSY);
        assert_eq!(error_text(500, "<html>error code: 1027</html>"), BUSY);
        assert_eq!(error_text(404, r#"{"error":{"message":"Filter not found"}}"#), "Filter not found");
        assert_eq!(error_text(500, "oops"), "poe2filters.com answered 500");
    }

    #[test]
    fn unused_site_sounds_are_removed_and_everything_else_stays() {
        let dir = std::env::temp_dir().join(format!("p2f-sounds-{}-{}", std::process::id(), line!()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("p2f-folder.mp3")).unwrap();
        for f in ["p2f-crystal-gem.mp3", "p2f-crystal-map.mp3", "p2f-forge-jackpot.mp3", "mine.mp3", "p2f-notes.txt", "P2F-Upper.mp3"] {
            fs::write(dir.join(f), b"x").unwrap();
        }
        // The player's own filter still uses one of the site's sounds.
        fs::write(dir.join("My own.filter"), "CustomAlertSoundOptional \"p2f-forge-jackpot.mp3\" 300\nCustomAlertSound \"mine.mp3\" 100").unwrap();
        assert_eq!(remove_unused_sounds(&dir), ["p2f-crystal-gem.mp3", "p2f-crystal-map.mp3"]);
        let mut left: Vec<String> = fs::read_dir(&dir).unwrap().flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
        left.sort();
        assert_eq!(left, ["My own.filter", "P2F-Upper.mp3", "mine.mp3", "p2f-folder.mp3", "p2f-forge-jackpot.mp3", "p2f-notes.txt"]);
        // With no filter left, the last site sound goes too; the player's own sound never does.
        fs::remove_file(dir.join("My own.filter")).unwrap();
        assert_eq!(remove_unused_sounds(&dir), ["p2f-forge-jackpot.mp3"]);
        assert!(dir.join("mine.mp3").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn finds_the_sites_sound_files_and_nothing_else() {
        let text = "PlayAlertSound 6 300\nCustomAlertSoundOptional \"p2f-forge-jackpot.mp3\" 300\nCustomAlertSoundOptional \"p2f-resonance-great-1.mp3;p2f-resonance-great-2.mp3\" 250\nCustomAlertSound \"mine.mp3\" 100\n# p2f-x.txt p2f-../../evil.mp3";
        let got: Vec<String> = sound_refs(text).0.into_iter().collect();
        assert_eq!(got, ["p2f-forge-jackpot.mp3", "p2f-resonance-great-1.mp3", "p2f-resonance-great-2.mp3"]);
        assert_eq!(pick_query("exclusive"), "&mood=exclusive");
        assert_eq!(pick_query("&source=x"), "");
    }

    #[test]
    fn site_sounds_live_in_their_own_folder() {
        let text = "# Put the p2f-forge-*.mp3 files next to this filter\nShow\n    CustomAlertSoundOptional \"p2f-forge-jackpot.mp3\" 300\n    CustomAlertSoundOptional \"p2f-forge-a.mp3;p2f-forge-a-2.mp3\" 250\n    CustomAlertSound \"mine.mp3\" 100\n";
        let moved = sounds_in_folder(text);
        assert!(moved.contains("\"poe2filters-sounds/p2f-forge-jackpot.mp3\" 300"));
        assert!(moved.contains("\"poe2filters-sounds/p2f-forge-a.mp3;poe2filters-sounds/p2f-forge-a-2.mp3\""));
        assert!(moved.contains("\"mine.mp3\"") && moved.starts_with("# Put the p2f-forge-*.mp3 files next"));
        // Doing it twice changes nothing more.
        assert_eq!(sounds_in_folder(&moved), moved);
        let (flat, sub) = sound_refs(&moved);
        assert!(flat.is_empty());
        assert_eq!(sub.into_iter().collect::<Vec<_>>(), ["p2f-forge-a-2.mp3", "p2f-forge-a.mp3", "p2f-forge-jackpot.mp3"]);
        assert_eq!(sound_refs("\"poe2filters-sounds\\p2f-x-y.mp3\" \"p2f-x-z.mp3\"").0.into_iter().collect::<Vec<_>>(), ["p2f-x-z.mp3"]);

        let dir = std::env::temp_dir().join(format!("p2f-sound-dir-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join(SOUND_DIR)).unwrap();
        // Loose files from before the folder existed are copied in, not downloaded again.
        for f in ["p2f-forge-jackpot.mp3", "p2f-forge-a.mp3", "p2f-forge-a-2.mp3", "p2f-old-thing.mp3"] {
            fs::write(dir.join(f), b"ID3").unwrap();
        }
        fs::write(dir.join(SOUND_DIR).join("p2f-gone-one.mp3"), b"ID3").unwrap();
        fs::write(dir.join(SOUND_DIR).join("my-own.mp3"), b"ID3").unwrap();
        fs::write(dir.join("Emberforge Auto.filter"), &moved).unwrap();
        assert_eq!(ensure_sounds(&moved, &dir), 0);
        assert!(dir.join(SOUND_DIR).join("p2f-forge-jackpot.mp3").exists());
        // The loose copies and whatever no filter uses go; a player's own file in the folder stays.
        assert_eq!(remove_unused_sounds(&dir), ["p2f-forge-a-2.mp3", "p2f-forge-a.mp3", "p2f-forge-jackpot.mp3", "p2f-old-thing.mp3", "poe2filters-sounds/p2f-gone-one.mp3"]);
        assert!(dir.join(SOUND_DIR).join("p2f-forge-a.mp3").exists() && dir.join(SOUND_DIR).join("my-own.mp3").exists());
        // A filter from an older version (or the installed app beside a test build) still reads
        // its sounds from next to it: those stay while a newer file uses the folder.
        let old = "#   Put the p2f-herald-*.mp3 files next to this filter\nShow\n    CustomAlertSoundOptional \"p2f-herald-great.mp3\" 240\n";
        fs::write(dir.join("Other Auto.filter"), old).unwrap();
        fs::write(dir.join("p2f-herald-great.mp3"), b"ID3").unwrap();
        assert!(remove_unused_sounds(&dir).is_empty());
        assert!(dir.join("p2f-herald-great.mp3").exists());
        fs::remove_file(dir.join("Other Auto.filter")).unwrap();
        assert_eq!(remove_unused_sounds(&dir), ["p2f-herald-great.mp3"]);
        // No filter left: the site's sounds go, and the folder too once nothing else is in it.
        fs::remove_file(dir.join("Emberforge Auto.filter")).unwrap();
        assert_eq!(remove_unused_sounds(&dir).len(), 3);
        assert!(dir.join(SOUND_DIR).exists());
        fs::remove_file(dir.join(SOUND_DIR).join("my-own.mp3")).unwrap();
        remove_unused_sounds(&dir);
        assert!(!dir.join(SOUND_DIR).exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn share_codes_and_links() {
        let code = "y0vNSy1OSU1RslIqzsgvylHSUQpKLS4pKlayAgA";
        assert_eq!(share_code(&format!("https://poe2filters.com/editor#f={code}")).as_deref(), Some(code));
        assert_eq!(share_code(code).as_deref(), Some(code));
        assert_eq!(share_code("hello"), None);
        assert_eq!(listed_link("https://poe2filters.com/f/deadeye-bow-leveling-strict?x=1").as_deref(), Some("deadeye-bow-leveling-strict"));
        assert_eq!(listed_link("nothing here"), None);
        assert!(code_id(code).starts_with("code:"));
    }

    #[test]
    fn file_names_are_safe_and_unique() {
        let mut taken = BTreeSet::new();
        assert_eq!(file_name_for("Emberforge Strict", &taken), "Emberforge Strict.filter");
        taken.insert("emberforge strict.filter".into());
        assert_eq!(file_name_for("Emberforge Strict", &taken), "Emberforge Strict (2).filter");
        assert_eq!(file_name_for("a/b\\c:d*?", &taken), "a b c d.filter");
        assert_eq!(file_name_for("..", &taken), "poe2filters.filter");
    }

    /// A tiny stand-in for poe2filters.com: /api/filters/versions, /api/filters/<id>/text and
    /// /api/recipe-filter, answering from `site` (id -> (version, text)).
    fn fake_site(site: std::sync::Arc<std::sync::Mutex<std::collections::HashMap<String, (String, String)>>>) -> String {
        use std::io::{BufRead, BufReader, Write};
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = format!("http://{}", l.local_addr().unwrap());
        std::thread::spawn(move || {
            for s in l.incoming().flatten() {
                let mut r = BufReader::new(s.try_clone().unwrap());
                let mut line = String::new();
                r.read_line(&mut line).unwrap();
                loop {
                    let mut h = String::new();
                    if r.read_line(&mut h).unwrap() == 0 || h == "\r\n" { break; }
                }
                let path = line.split(' ').nth(1).unwrap_or("/").to_string();
                let map = site.lock().unwrap().clone();
                let (status, body, extra) = if path.starts_with("/api/filters/versions") {
                    let items: Vec<Value> = map.iter().filter(|(k, _)| !k.starts_with("code")).map(|(k, (v, _))| serde_json::json!({"id": k, "version": v, "status": "live", "updatedAt": 1})).collect();
                    (200, serde_json::json!({ "items": items }).to_string(), String::new())
                } else if let Some(id) = path.strip_prefix("/api/filters/").and_then(|p| p.strip_suffix("/text")) {
                    match map.get(id) { Some((_, t)) => (200, t.clone(), String::new()), None => (404, "{}".into(), String::new()) }
                } else if path.starts_with("/api/recipe-filter") {
                    let (v, t) = map.get("code").cloned().unwrap();
                    (200, t, format!("x-filter-name: My%20Filter\r\nx-filter-rev: {v}\r\n"))
                } else {
                    (404, "{}".into(), String::new())
                };
                let mut s = s;
                let _ = write!(s, "HTTP/1.1 {status} X\r\ncontent-length: {}\r\nconnection: close\r\n{extra}\r\n{body}", body.len());
            }
        });
        addr
    }

    #[test]
    fn installs_updates_keeps_edits_and_removes_site_filters() {
        let site = std::sync::Arc::new(std::sync::Mutex::new(std::collections::HashMap::new()));
        site.lock().unwrap().insert("flt_a".to_string(), ("1.0.0".to_string(), "Show # a v1\n".to_string()));
        site.lock().unwrap().insert("code".to_string(), ("r1".to_string(), "Show # mine\n".to_string()));
        let origin = fake_site(site.clone());
        TEST_ORIGIN.with(|t| *t.borrow_mut() = Some(origin));

        let dir = std::env::temp_dir().join(format!("poe2fu-site-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("Ember.filter"), b"the player's own file").unwrap();

        let mut s = Settings {
            site: vec![
                SiteChoice { id: "flt_a".into(), name: "Ember".into(), by: "poe2filters.com".into(), code: None },
                SiteChoice { id: "code:1".into(), name: "My Filter".into(), by: "You".into(), code: Some("abcdefghijklmnopqrstuvwxyz".into()) },
            ],
            ..Default::default()
        };
        let mut st = State::default();
        let run = |s: &Settings, st: &mut State| {
            let mut r = Report::default();
            update(s, st, &dir, &mut r).unwrap();
            r
        };

        // First install: a player's file with the same name is never touched.
        let r = run(&s, &mut st);
        assert_eq!(r.updated, vec!["Ember (2).filter", "My Filter.filter"]);
        assert_eq!(fs::read(dir.join("Ember.filter")).unwrap(), b"the player's own file");
        assert_eq!(fs::read_to_string(dir.join("Ember (2).filter")).unwrap(), "Show # a v1\n");

        // Nothing new on the site: nothing downloaded.
        let r = run(&s, &mut st);
        assert!(r.updated.iter().all(|f| f == "My Filter.filter"), "{r:?}"); // share codes are always re-checked
        assert_eq!(fs::read_to_string(dir.join("Ember (2).filter")).unwrap(), "Show # a v1\n");

        // A new version on the site is installed.
        site.lock().unwrap().insert("flt_a".to_string(), ("1.1.0".to_string(), "Show # a v2\n".to_string()));
        let r = run(&s, &mut st);
        assert_eq!(r.updated, vec!["Ember (2).filter"]);
        assert_eq!(fs::read_to_string(dir.join("Ember (2).filter")).unwrap(), "Show # a v2\n");

        // Keep my edits: an edited file is left alone.
        fs::write(dir.join("Ember (2).filter"), b"Show # edited").unwrap();
        site.lock().unwrap().insert("flt_a".to_string(), ("1.2.0".to_string(), "Show # a v3\n".to_string()));
        s.keep_edits = true;
        let r = run(&s, &mut st);
        assert_eq!(r.kept, vec!["Ember (2).filter"]);
        assert_eq!(fs::read(dir.join("Ember (2).filter")).unwrap(), b"Show # edited");

        // Without it, the edit is replaced by the site's newest version.
        s.keep_edits = false;
        run(&s, &mut st);
        assert_eq!(fs::read_to_string(dir.join("Ember (2).filter")).unwrap(), "Show # a v3\n");

        // Dropping a choice removes only its file.
        s.site.truncate(1);
        let r = run(&s, &mut st);
        assert_eq!(r.removed, vec!["My Filter.filter"]);
        assert!(dir.join("Ember (2).filter").exists() && dir.join("Ember.filter").exists());
        assert_eq!(st.site.len(), 1);

        TEST_ORIGIN.with(|t| *t.borrow_mut() = None);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn uri_names() {
        assert_eq!(decode_uri("My%20Ranger%20%E2%9C%93"), "My Ranger ✓");
        assert_eq!(decode_uri("plain%"), "plain%");
    }
}
