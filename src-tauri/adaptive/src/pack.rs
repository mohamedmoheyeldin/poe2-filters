// Proprietary. Copyright (c) 2026 Mohamed Moheyeldin. All rights reserved.
// Part of the Adaptive Filtering engine. See the LICENSE file in src-tauri/adaptive/.

//! The data pack: every number, name and list the engine uses (data/adaptive/pack.json).

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const SUPPORTED_FORMAT: u32 = 1;
pub const STEPS: usize = 5;
pub const STRICTNESS_MAX: u8 = 6;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Phase {
    pub key: String,
    pub name: String,
    pub from: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Level {
    pub phases: Vec<Phase>,
    pub endgame_phase: usize,
    pub table: Vec<Vec<u8>>,
    pub over: u32,
    pub under: u32,
    pub hysteresis: u32,
    pub down_areas: u32,
    pub cooldown_secs: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Intensity {
    pub names: Vec<String>,
    pub class_target: Vec<u8>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Defense {
    pub condition: String,
    pub name: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ClassProfile {
    pub attrs: Vec<String>,
    /// None = the usual weapons aren't known well enough: no weapon rule.
    pub weapons: Option<Vec<String>>,
    pub confidence: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Ascendancy {
    pub class: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attrs: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weapons: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub confidence: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Texts {
    pub reload_path: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct LogRules {
    pub town_suffix: String,
    pub hideout_prefix: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Pack {
    pub format: u32,
    pub version: String,
    pub game: String,
    #[serde(default)]
    pub kill_switch: bool,
    pub texts: Texts,
    pub level: Level,
    pub intensity: Intensity,
    pub strictness_names: Vec<String>,
    pub strength_names: Vec<String>,
    #[serde(alias = "defences")] // us-english-ok: the first packs spelled it this way
    pub defenses: BTreeMap<String, Defense>,
    pub defence_classes: Vec<String>,
    pub weapon_classes: Vec<String>,
    pub never_touch: Vec<String>,
    pub guards: Vec<String>,
    pub classes: BTreeMap<String, ClassProfile>,
    pub ascendancies: BTreeMap<String, Ascendancy>,
    pub log: LogRules,
}

/// What a class or ascendancy name from the log means.
#[derive(Clone, Debug, PartialEq)]
pub struct Profile {
    pub class: String,
    pub ascendancy: Option<String>,
    pub attrs: Vec<String>,
    pub weapons: Option<Vec<String>>,
    pub low_confidence: bool,
}

impl Pack {
    pub fn from_json(text: &str) -> Result<Pack, String> {
        let p: Pack = serde_json::from_str(text).map_err(|e| format!("The data pack can't be read: {e}"))?;
        p.validate()?;
        Ok(p)
    }

    pub fn bundled() -> Pack {
        Pack::from_json(crate::BUNDLED_PACK).expect("the bundled data pack is valid")
    }

    pub fn validate(&self) -> Result<(), String> {
        let bad = |m: &str| Err(format!("Data pack {}: {m}", self.version));
        if self.format != SUPPORTED_FORMAT {
            return bad("this app version can't read its format");
        }
        let l = &self.level;
        if l.phases.len() < 2 || l.phases[0].from != 1 || l.phases.windows(2).any(|w| w[0].from >= w[1].from) {
            return bad("phases must start at 1 and rise");
        }
        if l.endgame_phase == 0 || l.endgame_phase >= l.phases.len() {
            return bad("endgame_phase is out of range");
        }
        if l.table.len() != STEPS || l.table.iter().any(|r| r.len() != l.phases.len() || r.iter().any(|v| *v > STRICTNESS_MAX)) {
            return bad("the level table must be 5 rows of one value (0-6) per phase");
        }
        // More intensity or a later phase never means a softer filter.
        if l.table.iter().any(|r| r.windows(2).any(|w| w[0] > w[1])) || l.table.windows(2).any(|w| w[0].iter().zip(&w[1]).any(|(a, b)| a > b)) {
            return bad("the level table must never get softer with intensity or phase");
        }
        if self.intensity.names.len() != STEPS || self.intensity.class_target.len() != STEPS || self.intensity.class_target.iter().any(|v| *v > 3) || self.intensity.class_target[0] != 0 {
            return bad("intensity needs 5 names and 5 class targets (0-3), the first one 0");
        }
        if self.strictness_names.len() != STRICTNESS_MAX as usize + 1 || self.strength_names.len() != 4 {
            return bad("strictness or strength names are missing");
        }
        if self.defenses.len() != 3 || ["str", "dex", "int"].iter().any(|a| !self.defenses.contains_key(*a)) {
            return bad("defenses must cover str, dex and int");
        }
        let gear: Vec<&String> = self.defence_classes.iter().chain(&self.weapon_classes).collect();
        if gear.is_empty() || gear.iter().any(|g| self.never_touch.iter().any(|n| n.eq_ignore_ascii_case(g))) {
            return bad("a never-touch class is listed as gear");
        }
        let safe = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == ' ' || c == '-' || c == '\'');
        if gear.iter().any(|g| !safe(g)) || self.guards.iter().any(|g| !g.chars().all(|c| c.is_ascii_alphanumeric() || " <=>".contains(c))) {
            return bad("a class name or guard has characters a filter can't hold");
        }
        if self.guards.is_empty() {
            return bad("guards are missing");
        }
        for (name, c) in &self.classes {
            if c.attrs.is_empty() || c.attrs.iter().any(|a| !self.defenses.contains_key(a)) {
                return bad(&format!("class {name} has unknown attributes"));
            }
            if c.weapons.iter().flatten().any(|w| !self.weapon_classes.contains(w)) {
                return bad(&format!("class {name} lists a weapon that isn't in weapon_classes"));
            }
        }
        for (name, a) in &self.ascendancies {
            if !self.classes.contains_key(&a.class) {
                return bad(&format!("ascendancy {name} points at an unknown class"));
            }
            if a.attrs.iter().flatten().any(|x| !self.defenses.contains_key(x)) || a.weapons.iter().flatten().any(|w| !self.weapon_classes.contains(w)) {
                return bad(&format!("ascendancy {name} has unknown attributes or weapons"));
            }
        }
        Ok(())
    }

    /// The class behind what a level-up line shows (a class or an ascendancy), if known.
    pub fn profile(&self, shown: &str) -> Option<Profile> {
        if let Some((name, c)) = self.classes.iter().find(|(n, _)| n.eq_ignore_ascii_case(shown)) {
            return Some(Profile { class: name.clone(), ascendancy: None, attrs: c.attrs.clone(), weapons: c.weapons.clone(), low_confidence: c.confidence == "low" });
        }
        let (name, a) = self.ascendancies.iter().find(|(n, _)| n.eq_ignore_ascii_case(shown))?;
        let c = self.classes.get(&a.class)?;
        Some(Profile {
            class: a.class.clone(),
            ascendancy: Some(name.clone()),
            attrs: a.attrs.clone().unwrap_or_else(|| c.attrs.clone()),
            weapons: a.weapons.clone().or_else(|| c.weapons.clone()),
            low_confidence: a.confidence.as_deref().unwrap_or(&c.confidence) == "low",
        })
    }

    /// Which phase an area level belongs to (index into level.phases).
    pub fn phase_of(&self, area_level: u32) -> usize {
        self.level.phases.iter().rposition(|p| area_level >= p.from).unwrap_or(0)
    }

    /// Towns and hideouts say nothing about progress (a hideout is always 65).
    pub fn counts(&self, area_id: &str) -> bool {
        let id = area_id.to_ascii_lowercase();
        !id.starts_with(&self.log.hideout_prefix) && !id.ends_with(&self.log.town_suffix)
    }

    /// Newer than `other`? Versions are "YYYY.MM.DD-N".
    pub fn newer_than(&self, other: &Pack) -> bool {
        let key = |v: &str| -> Vec<u64> { v.split(['.', '-']).map(|p| p.parse().unwrap_or(0)).collect() };
        key(&self.version) > key(&other.version)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_pack_is_valid_and_covers_every_class() {
        let p = Pack::bundled();
        for c in ["Warrior", "Mercenary", "Ranger", "Huntress", "Monk", "Witch", "Sorceress", "Druid", "Duelist", "Shadow"] {
            assert_eq!(p.profile(c).unwrap().class, c);
        }
        assert_eq!(p.profile("Blood Mage").unwrap().class, "Witch");
        assert_eq!(p.profile("smith of kitava").unwrap().class, "Warrior");
        assert!(p.profile("Gemling Legionnaire").unwrap().low_confidence);
        assert!(p.profile("Bard").is_none());
        assert_eq!(p.ascendancies.len(), 28);
    }

    #[test]
    fn phases_and_areas() {
        let p = Pack::bundled();
        assert_eq!((p.phase_of(1), p.phase_of(21), p.phase_of(22), p.phase_of(64), p.phase_of(65), p.phase_of(82)), (0, 0, 1, 2, 3, 5));
        assert!(p.counts("G3_7") && !p.counts("G3_town") && !p.counts("HideoutVampireManor"));
    }

    #[test]
    fn bad_packs_are_refused() {
        let mut v: serde_json::Value = serde_json::from_str(crate::BUNDLED_PACK).unwrap();
        v["level"]["table"][4][0] = 0.into(); // softer than the row above? no: row 3 col 0 is 1 > 0
        assert!(Pack::from_json(&v.to_string()).is_err());
        let mut v: serde_json::Value = serde_json::from_str(crate::BUNDLED_PACK).unwrap();
        v["weapon_classes"][0] = "Rings".into();
        assert!(Pack::from_json(&v.to_string()).is_err());
        let mut v: serde_json::Value = serde_json::from_str(crate::BUNDLED_PACK).unwrap();
        v["format"] = 2.into();
        assert!(Pack::from_json(&v.to_string()).is_err());
        let mut v: serde_json::Value = serde_json::from_str(crate::BUNDLED_PACK).unwrap();
        v["guards"][0] = "Mirrored False\nShow".into();
        assert!(Pack::from_json(&v.to_string()).is_err());
        let newer: Pack = { let mut v: serde_json::Value = serde_json::from_str(crate::BUNDLED_PACK).unwrap(); v["version"] = "2026.12.11-1".into(); Pack::from_json(&v.to_string()).unwrap() };
        assert!(newer.newer_than(&Pack::bundled()) && !Pack::bundled().newer_than(&newer));
    }
}
