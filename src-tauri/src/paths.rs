//! Where Path of Exile 2 reads loot filters on each system.
//!
//! - Windows: Documents\My Games\Path of Exile 2 (Documents may be redirected to OneDrive;
//!   `dirs::document_dir` asks Windows for the real location).
//! - Linux (Steam + Proton): the same folder inside the game's Proton prefix,
//!   steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2,
//!   in every Steam library; plus ~/Documents/My Games/Path of Exile 2 for a native client.
//! - macOS: ~/Documents/My Games/Path of Exile 2, then ~/Library/Application Support/Path of Exile 2.
//!
//! The in-game folder button (Options > Game > Item Filter) shows the real folder if none is found.

use serde::Serialize;
use std::path::PathBuf;

#[derive(Serialize, Clone, Debug)]
pub struct Candidate {
    pub path: String,
    pub exists: bool,
}

const GAME_DIR: &str = "Path of Exile 2";

fn my_games() -> Option<PathBuf> {
    let docs = dirs::document_dir().or_else(|| dirs::home_dir().map(|h| h.join("Documents")))?;
    Some(docs.join("My Games").join(GAME_DIR))
}

/// Steam libraries listed by these Steam folders (each root itself, plus the other drives or
/// folders in its steamapps/libraryfolders.vdf, as "path" "...").
pub fn libraries_in(roots: &[PathBuf]) -> Vec<PathBuf> {
    let mut libs: Vec<PathBuf> = Vec::new();
    for root in roots.iter().filter(|r| r.exists()) {
        libs.push(root.clone());
        if let Ok(vdf) = std::fs::read_to_string(root.join("steamapps/libraryfolders.vdf")) {
            for line in vdf.lines() {
                let parts: Vec<&str> = line.split('"').collect();
                if parts.len() >= 4 && parts[1] == "path" {
                    libs.push(PathBuf::from(parts[3].replace("\\\\", "\\")));
                }
            }
        }
    }
    let mut seen = std::collections::HashSet::new();
    libs.retain(|p| seen.insert(std::fs::canonicalize(p).unwrap_or_else(|_| p.clone())));
    libs
}

#[cfg(target_os = "linux")]
pub fn steam_libraries() -> Vec<PathBuf> {
    let Some(home) = dirs::home_dir() else { return vec![] };
    libraries_in(&[
        home.join(".steam/steam"),
        home.join(".local/share/Steam"),
        home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"),
        home.join("snap/steam/common/.local/share/Steam"),
    ])
}

pub fn candidates() -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();

    #[cfg(target_os = "linux")]
    for lib in steam_libraries() {
        out.push(
            lib.join("steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games")
                .join(GAME_DIR),
        );
    }

    if let Some(p) = my_games() {
        out.push(p);
    }

    #[cfg(target_os = "macos")]
    if let Some(home) = dirs::home_dir() {
        out.push(home.join("Library/Application Support").join(GAME_DIR));
    }

    out
}

/// Known filter folders, existing ones first.
pub fn detect() -> Vec<Candidate> {
    let mut list: Vec<Candidate> = candidates()
        .into_iter()
        .map(|p| Candidate { exists: p.is_dir(), path: p.display().to_string() })
        .collect();
    list.sort_by_key(|c| !c.exists);
    list
}
