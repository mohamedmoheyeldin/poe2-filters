// Proprietary. Copyright (c) 2026 Mohamed Moheyeldin. All rights reserved.
// Part of the Adaptive Filtering engine. See the LICENSE file in src-tauri/adaptive/.

//! The orchestrator: one place decides Level Awareness and Class Awareness together, so they
//! never contradict. Specs: docs/adaptive-filtering/01 to 06.

use crate::log::Event;
use crate::pack::{Pack, Profile, STRICTNESS_MAX};
use crate::state::{Character, State, Sure};
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    #[default]
    Auto,
    Custom,
}

/// The player's Adaptive choices that change decisions.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct Tuning {
    pub mode: Mode,
    /// Adaptive Intensity, 0 Gather Everything .. 4 Maximum (Auto).
    pub intensity: u8,
    /// Custom: Level Awareness on/off and its step.
    pub level_on: bool,
    pub level_step: u8,
    /// Custom: Class Awareness on/off and its step.
    pub class_on: bool,
    pub class_step: u8,
    /// "auto" = from the game, or a class name to always use.
    pub class_choice: String,
    /// Always Show Valuables.
    pub valuables: bool,
    /// A pinned strictness (0-6): Level Awareness stops moving.
    pub pin: Option<u8>,
    /// Rule ids the player asked to see again.
    pub show_again: Vec<String>,
    /// Follow only this character ("" = whoever levels up).
    pub follow: String,
    /// Hold changes that aren't urgent until the next town or hideout.
    pub hold_until_town: bool,
}

impl Default for Tuning {
    fn default() -> Self {
        Tuning { mode: Mode::Auto, intensity: 2, level_on: true, level_step: 2, class_on: true, class_step: 2, class_choice: "auto".into(), valuables: true, pin: None, show_again: vec![], follow: String::new(), hold_until_town: false }
    }
}

impl Tuning {
    /// (level step or None when Level Awareness is off, class step or None when off).
    fn steps(&self, own: Option<u8>) -> (Option<u8>, Option<u8>) {
        match self.mode {
            Mode::Auto => {
                let i = own.unwrap_or(self.intensity).min(4);
                (Some(i), Some(i))
            }
            Mode::Custom => (self.level_on.then_some(self.level_step.min(4)), self.class_on.then_some(self.class_step.min(4))),
        }
    }

    /// Combinations that are allowed but not a good idea: (strong, one line why).
    pub fn warnings(&self, pack: &Pack, phase: Option<usize>) -> Vec<(bool, String)> {
        let mut out = Vec::new();
        if !self.valuables {
            out.push((true, "Always Show Valuables is off: valuable items for other classes can be dimmed. Not recommended.".to_string()));
        }
        let (level, class) = self.steps(None);
        if self.mode == Mode::Custom {
            match (level, class) {
                (Some(l), Some(c)) if c > l + 1 => out.push((false, "Not recommended: Class Awareness would hide more than your level calls for.".to_string())),
                (None, Some(c)) if c >= 3 => out.push((false, "Not recommended: without Level Awareness the class layer doesn't know how far you are.".to_string())),
                _ => {}
            }
        }
        if level == Some(4) && phase.is_some_and(|p| p < pack.level.endgame_phase) {
            out.push((false, "Not recommended before maps: Maximum is meant for the endgame.".to_string()));
        }
        out
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Hide,
    Dim,
}

/// One thing the Adaptive layer does to the filter, with its reason.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Rule {
    pub id: String,
    pub action: Action,
    /// What the player reads: "armor without Energy Shield (normal, magic)".
    pub title: String,
    pub classes: Vec<String>,
    pub rarities: Vec<String>,
    /// Filter conditions that must be zero ("BaseEnergyShield").
    pub zero: Vec<String>,
    pub guarded: bool,
    pub layer: String,
    pub strength: String,
    pub why: String,
}

/// A row of Why Hidden.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Why {
    /// Empty for the Level Awareness row (it has no "show this again").
    pub id: String,
    pub text: String,
    /// The player turned this rule off with "Show this again".
    pub shown_again: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub struct Decision {
    /// The look's strictness to use (0 shows most .. 6 shows least).
    pub strictness: u8,
    pub phase: Option<usize>,
    pub pinned: bool,
    pub character: String,
    pub sure: Sure,
    pub class: String,
    pub ascendancy: String,
    pub class_strength: u8,
    pub rules: Vec<Rule>,
    /// "Mid campaign · Lv 38 · Witch → Blood Mage · Level: Balanced (Brazier) · Class: Medium · showing Energy Shield armor"
    pub status: String,
    /// One line for the Reload Alert.
    pub summary: String,
    pub why: Vec<Why>,
    pub warnings: Vec<(bool, String)>,
    /// Changes when the file's content would change.
    pub key: String,
}

// ---------- events ----------

fn fits(c: &Character, area_level: u32) -> bool {
    // You can't be far below the monsters, and nobody farms areas far under them for long.
    area_level <= c.level + 6 && area_level + 20 >= c.level.min(65)
}

/// Take in one log event. Returns true when anything the decision depends on changed.
pub fn on_event(pack: &Pack, state: &mut State, ev: &Event, follow: &str, now: u64) -> bool {
    let before = (state.active.clone(), state.sure, state.phase, state.area_level, state.in_town, state.active_character().cloned());
    match ev {
        Event::Session => {
            if state.sure == Sure::Confirmed {
                state.sure = Sure::Assumed;
            }
            state.fresh_session = true;
            state.new_character = false;
            state.down_count = 0;
        }
        Event::NewCharacter => state.new_character = true,
        Event::Quit | Event::AreaName(_) => {}
        Event::Area { level, id } => {
            state.area_id = id.clone();
            if !pack.counts(id) {
                state.in_town = true;
            } else {
                state.in_town = false;
                let first = state.fresh_session || state.phase.is_none();
                if state.fresh_session {
                    state.fresh_session = false;
                    settle_character(state, *level, follow);
                }
                state.new_character = false;
                let target = pack.phase_of(*level);
                let current = state.phase.unwrap_or(target);
                if first || target > current {
                    state.phase = Some(target);
                    state.down_count = 0;
                } else if target < current {
                    // Down only after a few areas in a row, clearly below the line.
                    let line = pack.level.phases[current].from;
                    if *level + pack.level.hysteresis <= line {
                        state.down_count += 1;
                        if state.down_count >= pack.level.down_areas {
                            state.phase = Some(target);
                            state.down_count = 0;
                        }
                    }
                } else {
                    state.down_count = 0;
                }
                state.area_level = *level;
                if state.sure != Sure::Unknown {
                    if let Some(c) = state.characters.get_mut(&state.active) {
                        c.area_level = *level;
                        c.last_seen = now;
                    }
                }
            }
        }
        Event::LevelUp { name, class, level } => {
            let known = state.characters.get(name).cloned();
            // An old name on a new character (deleted and remade, or another league): start over.
            let remade = known.as_ref().is_some_and(|c| *level < c.level || pack.profile(&c.shown).map(|p| p.class) != pack.profile(class).map(|p| p.class));
            let mut c = if remade { Character::default() } else { known.unwrap_or_default() };
            c.shown = class.clone();
            c.level = *level;
            c.last_seen = now;
            let other = name != &state.active;
            // Someone else leveling up in the same session is a party member, unless it is a
            // character of this player's that the engine only assumed wasn't playing.
            let mine = c.mine;
            let party_member = other && !state.fresh_session && (state.sure == Sure::Confirmed || (state.sure == Sure::Assumed && !mine));
            let followed = follow.is_empty() || follow.eq_ignore_ascii_case(name);
            if followed && !party_member {
                if state.area_level > 0 && !state.in_town {
                    c.area_level = state.area_level;
                }
                if other || state.sure == Sure::Unknown {
                    state.switch_pending = true;
                }
                state.active = name.clone();
                state.sure = Sure::Confirmed;
                c.mine = true;
            }
            state.characters.insert(name.clone(), c);
        }
    }
    let after = (state.active.clone(), state.sure, state.phase, state.area_level, state.in_town, state.active_character().cloned());
    before != after
}

/// After a new session, the first real area says whether the last character is still the one playing.
fn settle_character(state: &mut State, area_level: u32, follow: &str) {
    if !follow.is_empty() {
        if let Some((name, _)) = state.characters.iter().find(|(n, _)| n.eq_ignore_ascii_case(follow)) {
            let name = name.clone();
            if state.active != name {
                state.switch_pending = true;
            }
            state.active = name;
            state.sure = Sure::Assumed;
            return;
        }
    }
    if state.new_character {
        state.switch_pending |= state.sure != Sure::Unknown;
        state.sure = Sure::Unknown;
        state.active.clear();
        return;
    }
    if state.sure != Sure::Unknown && state.characters.get(&state.active).is_some_and(|c| fits(c, area_level)) {
        return;
    }
    let fitting: Vec<String> = state.characters.iter().filter(|(_, c)| c.mine && fits(c, area_level)).map(|(n, _)| n.clone()).collect();
    let had = (state.active.clone(), state.sure);
    if fitting.len() == 1 {
        state.active = fitting[0].clone();
        state.sure = Sure::Assumed;
    } else {
        state.active.clear();
        state.sure = Sure::Unknown;
    }
    if had != (state.active.clone(), state.sure) {
        state.switch_pending = true;
    }
}

/// The player picked a character by hand.
pub fn pick_character(state: &mut State, name: &str) {
    if state.characters.contains_key(name) {
        if state.active != name || state.sure == Sure::Unknown {
            state.switch_pending = true;
        }
        state.active = name.to_string();
        state.sure = Sure::Confirmed;
        if let Some(c) = state.characters.get_mut(name) {
            c.mine = true;
        }
    }
}

// ---------- the decision ----------

fn join(names: &[String]) -> String {
    match names.len() {
        0 => String::new(),
        1 => names[0].clone(),
        n => format!("{} and {}", names[..n - 1].join(", "), names[n - 1]),
    }
}

pub fn decide(pack: &Pack, t: &Tuning, state: &State) -> Decision {
    let ch = state.active_character();
    let fixed = !t.class_choice.is_empty() && t.class_choice != "auto";
    let profile: Option<Profile> = if fixed { pack.profile(&t.class_choice) } else { ch.and_then(|c| pack.profile(&c.shown)) };
    let (level_step, class_step) = t.steps(ch.and_then(|c| c.intensity));
    let phase = state.phase;
    let p = phase.unwrap_or(0);
    let names = &pack.intensity.names;

    // ----- Level Awareness
    let pin = ch.and_then(|c| c.pin).or(t.pin).map(|v| v.min(STRICTNESS_MAX));
    let mut offset = 0i8;
    let base = level_step.map(|s| pack.level.table[s as usize][p]);
    let strictness = if let Some(pin) = pin {
        pin
    } else if let (Some(step), Some(base)) = (level_step, base) {
        if let (Some(c), true) = (ch, phase.is_some() && state.area_level > 0) {
            if c.level >= state.area_level + pack.level.over && step > 0 {
                offset = 1;
            } else if c.level + pack.level.under <= state.area_level {
                offset = -1;
            }
        }
        (base as i8 + offset).clamp(0, STRICTNESS_MAX as i8) as u8
    } else {
        // Level Awareness off (Custom): the look's softest step; the look itself still follows AreaLevel.
        0
    };

    // ----- Class Awareness, capped by progress
    let endgame = p >= pack.level.endgame_phase;
    let cap = match &profile {
        None => 0,
        Some(pr) if pr.low_confidence => 1,
        Some(pr) if pr.ascendancy.is_none() && !fixed => 1,
        Some(pr) if pr.ascendancy.is_none() => 2, // a class the player fixed by hand
        Some(_) if endgame => 3,
        Some(_) => 2,
    };
    let target = class_step.map(|s| pack.intensity.class_target[s as usize]).unwrap_or(0);
    let strength = target.min(cap);
    let strength_name = pack.strength_names[strength as usize].clone();

    let mut rules: Vec<Rule> = Vec::new();
    let mut keeps = String::new();
    if let (Some(pr), true) = (&profile, strength > 0) {
        let who = match &pr.ascendancy {
            Some(a) => format!("{} → {a}", pr.class),
            None => pr.class.clone(),
        };
        let mine: Vec<String> = ["str", "dex", "int"].iter().filter(|a| pr.attrs.iter().any(|x| x == *a)).map(|a| pack.defenses[*a].name.clone()).collect();
        keeps = join(&mine);
        let mk = |id: &str, action: Action, title: String, classes: Vec<String>, rarities: &[&str], zero: Vec<String>, why: String| Rule {
            id: id.to_string(),
            action,
            title,
            classes,
            rarities: rarities.iter().map(|r| r.to_string()).collect(),
            zero,
            guarded: t.valuables,
            layer: "Class Awareness".into(),
            strength: strength_name.clone(),
            why,
        };
        if pr.attrs.len() < 3 {
            let zero: Vec<String> = ["str", "dex", "int"].iter().filter(|a| pr.attrs.iter().any(|x| x == *a)).map(|a| pack.defenses[*a].condition.clone()).collect();
            let why = format!("{who} uses {keeps}");
            let act = if strength >= 2 { Action::Hide } else { Action::Dim };
            rules.push(mk("armor-off-attribute", act, format!("armor and offhands without {keeps} (normal, magic)"), pack.defence_classes.clone(), &["Normal", "Magic"], zero.clone(), why.clone()));
            if strength >= 3 && !t.valuables {
                rules.push(mk("armor-off-attribute-rare", Action::Dim, format!("rare armor and offhands without {keeps}"), pack.defence_classes.clone(), &["Rare"], zero, why));
            }
        }
        if let (Some(usual), true) = (&pr.weapons, strength >= 2) {
            let unusual: Vec<String> = pack.weapon_classes.iter().filter(|w| !usual.contains(w)).cloned().collect();
            if !unusual.is_empty() {
                let why = format!("{who} usually uses {}; any class can use any weapon, so this stays gentle", join(usual));
                if strength >= 3 {
                    rules.push(mk("weapons-unusual-normal", Action::Hide, "weapons this class rarely uses (normal)".into(), unusual.clone(), &["Normal"], vec![], why.clone()));
                    rules.push(mk("weapons-unusual-magic", Action::Dim, "weapons this class rarely uses (magic)".into(), unusual, &["Magic"], vec![], why));
                } else {
                    rules.push(mk("weapons-unusual", Action::Dim, "weapons this class rarely uses (normal, magic)".into(), unusual, &["Normal", "Magic"], vec![], why));
                }
            }
        }
    }

    // ----- Why Hidden
    let strict_name = &pack.strictness_names[strictness as usize];
    let phase_name = phase.map(|i| pack.level.phases[i].name.clone());
    let mut why: Vec<Why> = Vec::new();
    let level_text = if pin.is_some() {
        format!("Strictness: {strict_name} — pinned by you. Level Awareness isn't moving it.")
    } else if let Some(step) = level_step {
        let because = match (&phase_name, offset) {
            (None, _) => "no area has been seen yet, so it stays relaxed".to_string(),
            (Some(n), 1) => format!("{} and your character is well above this area's level (one notch stricter)", n.to_lowercase()),
            (Some(n), -1) => format!("{} and your character is below this area's level (one notch looser)", n.to_lowercase()),
            (Some(n), _) => n.to_lowercase(),
        };
        format!("Strictness: {strict_name} — Level Awareness, {}, because {because}", names[step as usize])
    } else {
        format!("Strictness: {strict_name} — Level Awareness is off. Your look still follows the area level by itself.")
    };
    why.push(Why { id: String::new(), text: level_text, shown_again: false });
    for r in &rules {
        let verb = if r.action == Action::Hide { "Hidden" } else { "Dimmed" };
        why.push(Why { id: r.id.clone(), text: format!("{verb}: {} — {}, {}, because {}", r.title, r.layer, r.strength, r.why), shown_again: t.show_again.contains(&r.id) });
    }
    if rules.is_empty() {
        let text = match (&profile, class_step) {
            (_, None) => "Class Awareness is off.".to_string(),
            (None, _) if state.sure == Sure::Unknown => "Class Awareness: waiting. Character not detected yet (it shows after the next level-up).".to_string(),
            (None, _) => "Class Awareness: this class isn't known yet, so nothing is hidden for it.".to_string(),
            (Some(_), _) if target == 0 => "Class Awareness: nothing hidden or dimmed at this intensity.".to_string(),
            (Some(pr), _) if pr.low_confidence => "Class Awareness: this ascendancy uses every kind of gear, so nothing is hidden for it.".to_string(),
            _ => "Class Awareness: nothing hidden or dimmed right now.".to_string(),
        };
        why.push(Why { id: "class".into(), text, shown_again: false });
    }
    rules.retain(|r| !t.show_again.contains(&r.id));

    // ----- Status line
    let mut parts: Vec<String> = vec![phase_name.clone().unwrap_or_else(|| "No area yet".into())];
    match (state.sure, ch) {
        (Sure::Unknown, _) | (_, None) => parts.push("Character not detected yet".into()),
        (sure, Some(c)) => {
            parts.push(format!("Lv {}", c.level));
            let class = match pack.profile(&c.shown) {
                Some(Profile { class, ascendancy: Some(a), .. }) => format!("{class} → {a}"),
                Some(pr) => pr.class,
                None => c.shown.clone(),
            };
            parts.push(if sure == Sure::Assumed { format!("{class} (assumed)") } else { class });
        }
    }
    parts.push(match (pin, level_step) {
        (Some(_), _) => format!("Level: pinned ({strict_name})"),
        (None, Some(s)) => format!("Level: {} ({strict_name})", names[s as usize]),
        (None, None) => "Level: off".into(),
    });
    parts.push(format!("Class: {}", if class_step.is_none() { "off".to_string() } else { strength_name.clone() }));
    if !rules.is_empty() && !keeps.is_empty() {
        parts.push(format!("showing {keeps} armor"));
    }
    let status = parts.join(" · ");

    let mut summary = format!("Now {strict_name}{}", phase_name.as_ref().map(|n| format!(" for {}", n.to_lowercase())).unwrap_or_default());
    if let (Some(pr), false) = (&profile, rules.is_empty()) {
        summary.push_str(&format!(" · {}", pr.ascendancy.as_ref().map(|a| format!("{} → {a}", pr.class)).unwrap_or_else(|| pr.class.clone())));
    }

    let rule_key: Vec<String> = rules.iter().map(|r| format!("{}:{:?}:{}:{}:{}", r.id, r.action, r.classes.join(","), r.zero.join(","), r.guarded)).collect();
    Decision {
        strictness,
        phase,
        pinned: pin.is_some(),
        character: if state.sure == Sure::Unknown { String::new() } else { state.active.clone() },
        sure: state.sure,
        class: profile.as_ref().map(|p| p.class.clone()).unwrap_or_default(),
        ascendancy: profile.as_ref().and_then(|p| p.ascendancy.clone()).unwrap_or_default(),
        class_strength: strength,
        key: format!("{strictness}|{}", rule_key.join(";")),
        rules,
        status,
        summary,
        why,
        warnings: t.warnings(pack, phase),
    }
}

// ---------- when to write ----------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WriteNow {
    Yes,
    /// Inside the cooldown: try again after this many seconds.
    Cooldown(u64),
    /// Waiting for the next town or hideout.
    HeldForTown,
}

/// The file would change: is now the moment? A character switch always writes at once.
pub fn should_write(pack: &Pack, t: &Tuning, state: &State, last_write_at: u64, now: u64) -> WriteNow {
    if state.switch_pending || last_write_at == 0 {
        return WriteNow::Yes;
    }
    let since = now.saturating_sub(last_write_at);
    if since < pack.level.cooldown_secs {
        return WriteNow::Cooldown(pack.level.cooldown_secs - since);
    }
    if t.hold_until_town && !state.in_town {
        return WriteNow::HeldForTown;
    }
    WriteNow::Yes
}

// ---------- "Would this show?" ----------

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct Query {
    /// The item class, as the game names it ("Body Armours").
    pub class: String,
    /// "Normal", "Magic", "Rare" or "Unique".
    pub rarity: String,
    /// The defenses the base has: "str", "dex", "int".
    pub defenses: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Verdict {
    /// "untouched", "dimmed" or "hidden".
    pub result: String,
    pub why: String,
}

pub fn would_show(pack: &Pack, d: &Decision, q: &Query) -> Verdict {
    let strict = &pack.strictness_names[d.strictness as usize];
    let look = format!("Adaptive Filtering doesn't touch this. Your look decides, at {strict} strictness.");
    if q.rarity == "Unique" {
        return Verdict { result: "untouched".into(), why: format!("Unique items are never hidden or dimmed by Adaptive Filtering. Your look decides, at {strict} strictness.") };
    }
    for r in &d.rules {
        if !r.classes.iter().any(|c| c == &q.class) || !r.rarities.iter().any(|x| x == &q.rarity) {
            continue;
        }
        // A zero condition fails when the base has that defense.
        let has = |cond: &str| pack.defenses.iter().any(|(attr, def)| def.condition == cond && q.defenses.contains(attr));
        if r.zero.iter().any(|z| has(z)) {
            continue;
        }
        let verb = if r.action == Action::Hide { "hidden" } else { "dimmed" };
        let guard = if r.guarded { " Corrupted, mirrored, enchanted, 20-quality, 3-socket and item level 82+ pieces keep your look's own rule." } else { "" };
        return Verdict { result: verb.into(), why: format!("{} by {}, {}: {}.{guard}", if verb == "hidden" { "Hidden" } else { "Dimmed" }, r.layer, r.strength, r.why) };
    }
    Verdict { result: "untouched".into(), why: look }
}
