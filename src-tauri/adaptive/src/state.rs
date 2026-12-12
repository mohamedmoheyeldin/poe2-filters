// Proprietary. Copyright (c) 2026 Mohamed Moheyeldin. All rights reserved.
// Part of the Adaptive Filtering engine. See the LICENSE file in src-tauri/adaptive/.

//! What the engine remembers between log lines and between runs. Stays on the player's PC.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Character {
    /// As the log wrote it: a class or an ascendancy.
    pub shown: String,
    pub level: u32,
    /// The last area that counts (no towns or hideouts) this character was seen in.
    pub area_level: u32,
    pub last_seen: u64,
    /// Was the active character at some point (not just a party member seen leveling up).
    pub mine: bool,
    /// This character's own Adaptive Intensity (None = the general one).
    pub intensity: Option<u8>,
    /// This character's pinned strictness.
    pub pin: Option<u8>,
}

/// How sure the engine is about who is playing.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Sure {
    #[default]
    Unknown,
    /// Probably the same character as last time (the area fits them).
    Assumed,
    /// Named by a level-up line or picked by the player.
    Confirmed,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct HistoryEntry {
    pub at: u64,
    pub what: String,
    pub why: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct State {
    pub characters: BTreeMap<String, Character>,
    pub active: String,
    pub sure: Sure,
    /// The last counted area (0 = none yet).
    pub area_level: u32,
    pub area_id: String,
    /// In a town or hideout right now.
    pub in_town: bool,
    /// The phase after hysteresis; None until a counted area was seen.
    pub phase: Option<usize>,
    /// Counted areas in a row that sat in a lower phase.
    pub down_count: u32,
    /// A session started and no counted area has been seen since.
    pub fresh_session: bool,
    /// A new character was just named (creation screen).
    pub new_character: bool,
    /// The character changed and the filter hasn't been rewritten for it yet.
    pub switch_pending: bool,
    /// Players who joined the area this session: party members.
    pub joined: Vec<String>,
    pub history: Vec<HistoryEntry>,
}

impl State {
    pub fn active_character(&self) -> Option<&Character> {
        (self.sure != Sure::Unknown).then(|| self.characters.get(&self.active)).flatten()
    }

    pub fn remember(&mut self, at: u64, what: String, why: String) {
        if self.history.last().is_some_and(|h| h.what == what) {
            return;
        }
        self.history.push(HistoryEntry { at, what, why });
        let extra = self.history.len().saturating_sub(50);
        self.history.drain(..extra);
    }

    /// Names seen in the log for the picker: the player's own characters first, then by most recent.
    pub fn names(&self) -> Vec<String> {
        let mut v: Vec<(&String, &Character)> = self.characters.iter().collect();
        v.sort_by_key(|(_, c)| (!c.mine, std::cmp::Reverse(c.last_seen)));
        v.into_iter().map(|(n, _)| n.clone()).collect()
    }

    pub fn forget(&mut self, name: &str) {
        self.characters.remove(name);
        if self.active == name {
            self.active.clear();
            self.sure = Sure::Unknown;
            self.switch_pending = true;
        }
    }
}
