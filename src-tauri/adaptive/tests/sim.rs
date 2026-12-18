// Proprietary. Copyright (c) 2026 Mohamed Moheyeldin. All rights reserved.
// Part of the Adaptive Filtering engine. See the LICENSE file in src-tauri/adaptive/.

//! The engine run as a pure module: real log samples, simulated playthroughs and the full
//! matrix of class x intensity x phase x toggles, before and after it is wired into the app.

use poe2filters_adaptive::engine::pick_character;
use poe2filters_adaptive::*;

const REAL: &str = include_str!("fixtures/real-2026-12-09.txt");
const LOOKS: [(&str, &str); 3] = [
    ("regular", include_str!("fixtures/look-regular.filter")),
    ("uber-plus", include_str!("fixtures/look-uber-plus.filter")),
    ("starfall-strict", include_str!("fixtures/look-starfall-strict.filter")),
];

struct Sim {
    pack: Pack,
    state: State,
    t: Tuning,
    now: u64,
}

impl Sim {
    fn new(intensity: u8) -> Sim {
        Sim { pack: Pack::bundled(), state: State::default(), t: Tuning { intensity, ..Default::default() }, now: 1000 }
    }
    fn ev(&mut self, e: Event) -> bool {
        self.now += 60;
        let follow = self.t.follow.clone();
        on_event(&self.pack, &mut self.state, &e, &follow, self.now)
    }
    fn session(&mut self) {
        self.ev(Event::Session);
    }
    fn area(&mut self, level: u32) {
        self.ev(Event::Area { level, id: format!("G_{level}") });
    }
    fn town(&mut self) {
        self.ev(Event::Area { level: 65, id: "HideoutVampireManor".into() });
    }
    fn up(&mut self, name: &str, class: &str, level: u32) {
        self.ev(Event::LevelUp { name: name.into(), class: class.into(), level });
    }
    fn d(&self) -> Decision {
        decide(&self.pack, &self.t, &self.state)
    }
}

#[test]
fn real_log_two_sessions() {
    let pack = Pack::bundled();
    let mut state = State::default();
    let t = Tuning::default();
    let mut seen_levels = vec![];
    for (i, line) in REAL.lines().enumerate() {
        if let Some(e) = parse_line(line) {
            on_event(&pack, &mut state, &e, "", i as u64);
            seen_levels.push(decide(&pack, &t, &state).strictness);
        }
    }
    // Session 1 ended in Act 3 (area level 40, hideout and town ignored); session 2 is a new
    // character: early campaign, and the Sorceress is known from her first level-up.
    let d = decide(&pack, &t, &state);
    assert_eq!(state.area_level, 1);
    assert_eq!(d.phase, Some(0));
    assert_eq!((d.class.as_str(), d.sure), ("Sorceress", Sure::Confirmed));
    assert_eq!(d.strictness, 0);
    // Not ascended: Class Awareness stays at Light (dim only).
    assert_eq!(d.class_strength, 1);
    assert!(d.rules.iter().all(|r| r.action == Action::Dim));
    assert!(d.status.contains("Early campaign") && d.status.contains("Level 2") && d.status.contains("Sorceress"), "{}", d.status);
}

#[test]
fn fresh_campaign_new_player_is_safe() {
    let mut s = Sim::new(1); // Relaxed: what a new player gets
    s.session();
    s.ev(Event::NewCharacter);
    s.area(1);
    let d = s.d();
    assert_eq!((d.strictness, d.class_strength, d.rules.len()), (0, 0, 0));
    assert!(d.status.contains("Character not detected yet"));
    s.up("Newbie", "Witch", 2);
    for (area, lvl) in [(3, 4), (8, 9), (15, 14), (20, 21), (30, 30), (42, 41)] {
        s.area(area);
        s.up("Newbie", "Witch", lvl);
        let d = s.d();
        // Relaxed before ascending never hides anything: it only dims.
        assert!(d.rules.iter().all(|r| r.action == Action::Dim), "area {area}");
        assert!(d.strictness <= 1);
    }
    // Gather Everything: nothing at all from the class layer, softest strictness through the campaign.
    s.t.intensity = 0;
    assert_eq!((s.d().strictness, s.d().rules.len()), (0, 0));
}

#[test]
fn speed_racer_moves_up_and_never_flip_flops() {
    let mut s = Sim::new(2);
    s.session();
    s.area(1);
    s.up("Racer", "Ranger", 2);
    let mut last = 0;
    for a in [2, 6, 10, 15, 18, 22, 28, 35, 44, 48, 55, 64, 65, 70, 73, 79, 82] {
        s.area(a);
        s.town();
        let st = s.d().strictness;
        assert!(st >= last, "strictness went down on the way up at area {a}");
        last = st;
    }
    assert_eq!(s.d().phase, Some(5));
    // One trip to a low map and back: nothing changes.
    let before = s.d().key;
    s.area(66);
    assert_eq!(s.d().phase, Some(5));
    s.area(82);
    assert_eq!(s.d().key, before);
    // Staying low does move it down.
    s.area(66);
    s.area(67);
    assert_eq!(s.d().phase, Some(3));
}

#[test]
fn over_leveled_and_under_leveled() {
    let mut s = Sim::new(2);
    s.session();
    s.area(40);
    s.up("Tank", "Warrior", 41);
    let normal = s.d().strictness;
    // Back in Act 2 for a quest, twice, well above the zone: the phase follows after two areas, one notch stricter than that phase.
    s.area(18);
    assert_eq!(s.d().phase, Some(1), "one visit doesn't move the phase");
    s.area(19);
    let d = s.d();
    assert_eq!(d.phase, Some(0));
    assert_eq!(d.strictness, s.pack.level.table[2][0] + 1);
    assert!(d.why[0].text.contains("one notch stricter"), "{}", d.why[0].text);
    // Under-leveled: one notch looser, never below 0.
    s.area(46);
    s.up("Tank", "Warrior", 42);
    let d = s.d();
    assert_eq!(d.strictness, s.pack.level.table[2][2] - 1);
    assert!(normal <= 6);
    // Gather Everything never tightens for an over-leveled character.
    s.t.intensity = 0;
    s.area(10);
    s.area(10);
    assert_eq!(s.d().strictness, 0);
}

#[test]
fn ascending_raises_the_class_cap() {
    let mut s = Sim::new(3); // Focused
    s.session();
    s.area(25);
    s.up("Archer", "Ranger", 24);
    let d = s.d();
    assert_eq!(d.class_strength, 1, "before ascending: Light whatever the intensity");
    s.up("Archer", "Deadeye", 25);
    let d = s.d();
    assert_eq!((d.class_strength, d.ascendancy.as_str()), (2, "Deadeye"));
    assert!(d.rules.iter().any(|r| r.id == "armor-off-attribute" && r.action == Action::Hide));
    assert!(d.rules.iter().any(|r| r.id == "weapons-unusual" && r.action == Action::Dim));
    s.area(66);
    assert_eq!(s.d().class_strength, 3, "endgame + ascended: High");
    // Gemling Legionnaire uses everything: capped at Light.
    s.session();
    s.area(66);
    s.up("Gem", "Gemling Legionnaire", 70);
    assert_eq!(s.d().class_strength, 1);
}

#[test]
fn returning_veteran_switches_characters() {
    let mut s = Sim::new(2);
    s.session();
    s.area(80);
    s.up("Vet", "Titan", 81);
    assert_eq!((s.d().phase, s.d().class.as_str()), (Some(5), "Warrior"));
    s.state.switch_pending = false;
    // Logs out, makes a Druid.
    s.session();
    s.ev(Event::NewCharacter);
    s.area(1);
    let d = s.d();
    assert_eq!((d.phase, d.sure, d.class_strength), (Some(0), Sure::Unknown, 0));
    assert_eq!(d.strictness, 0);
    assert!(s.state.switch_pending, "a switch writes at once");
    assert_eq!(should_write(&s.pack, &s.t, &s.state, s.now, s.now), WriteNow::Yes);
    s.up("Leaf", "Druid", 2);
    let d = s.d();
    assert_eq!((d.character.as_str(), d.class.as_str(), d.class_strength), ("Leaf", "Druid", 1));
    // Back to the veteran without a level-up: the app never guesses who plays (the owner,
    // 2026-12-12). The area level still sets the strictness; class rules wait.
    s.session();
    s.area(79);
    let d = s.d();
    assert_eq!((d.character.as_str(), d.sure, d.phase, d.class_strength), ("", Sure::Unknown, Some(5), 0));
    // The player picks the veteran: known at once.
    pick_character(&mut s.state, "Vet");
    assert_eq!((s.d().character.as_str(), s.d().sure, s.d().class.as_str()), ("Vet", Sure::Confirmed, "Warrior"));
    // Or follows one character: known from the login on.
    s.t.follow = "Leaf".into();
    s.session();
    assert_eq!((s.d().character.as_str(), s.d().sure), ("Leaf", Sure::Confirmed));
    s.area(3);
    assert_eq!((s.d().character.as_str(), s.d().phase), ("Leaf", Some(0)));
    s.t.follow.clear();
}

#[test]
fn frequent_switching_with_similar_characters_asks_instead_of_guessing() {
    let mut s = Sim::new(2);
    s.session();
    s.area(70);
    s.up("A", "Witch", 72);
    // Every login starts unknown, even when the area fits the last character: no guessing.
    s.session();
    s.area(70);
    assert_eq!((s.d().character.as_str(), s.d().sure, s.d().class_strength), ("", Sure::Unknown, 0));
    // A name never seen before that levels up is the player's (the owner's new Duelist, 2026-12-12,
    // was taken for a party member).
    s.up("B", "Monk", 72);
    assert_eq!((s.d().character.as_str(), s.d().sure, s.d().class.as_str()), ("B", Sure::Confirmed, "Monk"));
    assert!(s.state.characters["B"].mine);
    // Unknown again after the next login; the picker lists both, most recent first.
    s.session();
    s.area(30);
    let d = s.d();
    assert_eq!((d.sure, d.class_strength), (Sure::Unknown, 0));
    assert_eq!(s.state.names(), vec!["B".to_string(), "A".to_string()]);
    pick_character(&mut s.state, "A");
    assert_eq!((s.d().character.as_str(), s.d().sure, s.d().class.as_str()), ("A", Sure::Confirmed, "Witch"));
}

#[test]
fn party_members_and_remade_characters() {
    let mut s = Sim::new(2);
    s.session();
    s.area(30);
    s.up("Me", "Monk", 30);
    s.up("Friend", "Warrior", 31);
    assert_eq!(s.d().character, "Me", "a party member's level-up is not a switch");
    // Next session, nobody known yet: a player who joined the area is a party member, so their
    // level-up doesn't say who plays.
    s.session();
    s.area(31);
    s.ev(Event::Joined("Friend".into()));
    s.up("Friend", "Warrior", 32);
    assert_eq!((s.d().character.as_str(), s.d().sure), ("", Sure::Unknown));
    s.up("Me", "Monk", 31);
    assert_eq!((s.d().character.as_str(), s.d().sure), ("Me", Sure::Confirmed));
    assert!(!s.state.characters["Friend"].mine);
    // Follow one character: only that name counts.
    s.t.follow = "Me".into();
    s.session();
    s.area(32);
    s.up("Other", "Witch", 33);
    assert_eq!(s.d().character, "Me");
    s.t.follow.clear();
    // Same name, deleted and remade as another class: the record starts over.
    s.session();
    s.ev(Event::NewCharacter);
    s.area(1);
    s.up("Me", "Witch", 2);
    let c = &s.state.characters["Me"];
    assert_eq!((c.level, c.shown.as_str()), (2, "Witch"));
    assert_eq!(s.d().class, "Witch");
}

#[test]
fn custom_mode_pins_and_warnings() {
    let mut s = Sim::new(2);
    s.session();
    s.area(70);
    s.up("C", "Blood Mage", 71);
    s.t.mode = Mode::Custom;
    s.t.level_on = false;
    s.t.class_step = 4;
    let d = s.d();
    assert_eq!(d.strictness, 0);
    assert!(d.warnings.iter().any(|(_, w)| w.contains("Not recommended")));
    s.t.level_on = true;
    s.t.level_step = 1;
    assert!(s.d().warnings.iter().any(|(strong, _)| !strong));
    s.t.valuables = false;
    let d = s.d();
    assert!(d.warnings.iter().any(|(strong, _)| *strong));
    assert!(d.rules.iter().any(|r| r.id == "armor-off-attribute-rare" && r.action == Action::Dim && !r.guarded));
    s.t.valuables = true;
    // A fixed class works without any level-up.
    let mut f = Sim::new(3);
    f.t.class_choice = "Monk".into();
    f.session();
    f.area(30);
    assert_eq!((f.d().class.as_str(), f.d().class_strength), ("Monk", 2));
    // Pin: Level Awareness stops, Class Awareness continues.
    s.t.pin = Some(5);
    let d = s.d();
    assert_eq!((d.strictness, d.pinned), (5, true));
    assert!(!d.rules.is_empty());
    // Show this again removes one rule and keeps its row.
    s.t.show_again = vec!["armor-off-attribute".into()];
    let d = s.d();
    assert!(d.rules.iter().all(|r| r.id != "armor-off-attribute"));
    assert!(d.why.iter().any(|w| w.id == "armor-off-attribute" && w.shown_again));
}

#[test]
fn cooldown_and_hold_until_town() {
    let mut s = Sim::new(2);
    s.session();
    s.area(30);
    s.up("X", "Witch", 30);
    s.state.switch_pending = false;
    let wrote = s.now;
    assert_eq!(should_write(&s.pack, &s.t, &s.state, wrote, wrote + 10), WriteNow::Cooldown(80));
    assert_eq!(should_write(&s.pack, &s.t, &s.state, wrote, wrote + 91), WriteNow::Yes);
    s.t.hold_until_town = true;
    assert_eq!(should_write(&s.pack, &s.t, &s.state, wrote, wrote + 91), WriteNow::HeldForTown);
    s.town();
    assert_eq!(should_write(&s.pack, &s.t, &s.state, wrote, wrote + 500), WriteNow::Yes);
}

#[test]
fn would_this_show() {
    let mut s = Sim::new(2);
    s.session();
    s.area(30);
    s.up("W", "Blood Mage", 30);
    let d = s.d();
    let q = |class: &str, rarity: &str, def: &[&str]| would_show(&s.pack, &d, &Query { class: class.into(), rarity: rarity.into(), defenses: def.iter().map(|x| x.to_string()).collect() });
    assert_eq!(q("Body Armours", "Magic", &["str"]).result, "hidden");
    assert_eq!(q("Body Armours", "Magic", &["str", "int"]).result, "untouched");
    assert_eq!(q("Body Armours", "Rare", &["str"]).result, "untouched");
    assert_eq!(q("Body Armours", "Unique", &["str"]).result, "untouched");
    assert_eq!(q("Bows", "Normal", &[]).result, "dimmed");
    assert_eq!(q("Wands", "Normal", &[]).result, "untouched");
    assert_eq!(q("Rings", "Normal", &[]).result, "untouched");
    assert!(q("Body Armours", "Magic", &["str"]).why.contains("Blood Mage"));
}

/// Every class and ascendancy x intensity x phase x ascended or not x Always Show Valuables,
/// on three real looks: the layer is valid, guarded, never touches what it must not, and
/// taking it out gives back the look exactly.
#[test]
fn full_matrix_is_safe_on_every_look() {
    let pack = Pack::bundled();
    let mut names: Vec<String> = pack.classes.keys().cloned().collect();
    names.extend(pack.ascendancies.keys().cloned());
    let mut built = 0;
    let mut with_rules = 0;
    for shown in &names {
        for intensity in 0..5u8 {
            for (pi, phase) in pack.level.phases.iter().enumerate() {
                for valuables in [true, false] {
                    for custom in [false, true] {
                        let mut state = State::default();
                        let mut t = Tuning { intensity, valuables, ..Default::default() };
                        if custom {
                            t.mode = Mode::Custom;
                            t.level_step = 4 - intensity;
                            t.class_step = intensity;
                        }
                        on_event(&pack, &mut state, &Event::Session, "", 1);
                        on_event(&pack, &mut state, &Event::Area { level: phase.from, id: "G_x".into() }, "", 2);
                        on_event(&pack, &mut state, &Event::LevelUp { name: "T".into(), class: shown.clone(), level: phase.from.max(2) }, "", 3);
                        let d = decide(&pack, &t, &state);
                        assert!(d.strictness <= 6 && d.class_strength <= 3);
                        assert_eq!(d.phase, Some(pi));
                        if intensity == 0 && !custom {
                            assert!(d.rules.is_empty(), "Gather Everything has no class rules");
                        }
                        for r in &d.rules {
                            assert!(r.rarities.iter().all(|x| x != "Unique"));
                            assert!(valuables == r.guarded);
                            if valuables {
                                assert!(r.rarities.iter().all(|x| x != "Rare"), "{shown}: rare touched with Always Show Valuables on");
                            }
                            if r.action == Action::Hide {
                                assert!(r.rarities.iter().all(|x| x != "Rare"), "rare items are never hidden");
                            }
                            assert!(r.classes.iter().all(|c| !pack.never_touch.contains(c)));
                        }
                        with_rules += usize::from(!d.rules.is_empty());
                        // Looks: one per combination, rotating, to keep the test quick.
                        let (look_name, look) = LOOKS[built % LOOKS.len()];
                        let text = build_filter(look, &d, &pack, "Adaptive Intensity: test");
                        check_layer(&text, &pack, valuables).unwrap_or_else(|e| panic!("{shown} i{intensity} p{pi} {look_name}: {e}"));
                        assert_eq!(strip_layer(&text), look, "{shown} i{intensity} p{pi} {look_name}: the look changed");
                        built += 1;
                    }
                }
            }
        }
    }
    assert_eq!(built, names.len() * 5 * 6 * 2 * 2);
    assert!(with_rules > built / 4);
}

#[test]
fn layer_on_a_real_look_reads_right() {
    let pack = Pack::bundled();
    let mut s = Sim::new(2);
    s.session();
    s.area(30);
    s.up("W", "Blood Mage", 30);
    let d = s.d();
    let look = LOOKS[0].1;
    let text = build_filter(look, &d, &pack, "Adaptive Intensity: Balanced (Auto)");
    assert!(text.contains("Hide # Adaptive Filtering: hidden (armor-off-attribute)"));
    assert!(text.contains("\tBaseEnergyShield == 0"));
    assert!(text.contains("# Layer: Class Awareness · rule: armor-off-attribute · strength: Medium"));
    assert!(text.contains("# Layer: Level Awareness · Strictness: Brazier"));
    assert!(text.contains("Show # Adaptive Filtering: dimmed (weapons-unusual)"));
    // The header of the look stays first, and the hide rules come before the look's first rule.
    assert!(text.starts_with(look.lines().next().unwrap()));
    let first_rule = text.find("\nShow # [gold").unwrap();
    assert!(text.find("Hide # Adaptive Filtering").unwrap() < first_rule);
    // A dimmed copy never has a sound, a beam or a map icon, and sits right before its rule.
    let at = text.find("Show # Adaptive Filtering: dimmed").unwrap();
    let copy = &text[at..at + text[at..].find("\n\n").unwrap()];
    assert!(!copy.contains("PlayAlertSound") && !copy.contains("PlayEffect") && !copy.contains("MinimapIcon"), "{copy}");
    assert!(copy.contains("SetFontSize") && copy.contains("Rarity"));
    // Currency, uniques, jewels, rings and the rest are named nowhere in the layer.
    let layer: String = text.split(layer::OPEN).skip(1).map(|p| p.split(layer::CLOSE).next().unwrap()).collect();
    for never in ["Rings", "Amulets", "Belts", "Jewels", "Currency", "Waystones", "Flasks", "Charms", "Gems", "Unique"] {
        assert!(!layer.lines().filter(|l| !l.starts_with('#')).any(|l| l.contains(never)), "{never} is in the layer");
    }
    // A broken layer is caught.
    let bad = text.replace("Rarity Normal Magic\n\tBaseEnergyShield == 0", "Rarity Normal Magic Rare Unique\n\tBaseEnergyShield == 0");
    assert!(check_layer(&bad, &pack, true).is_err());
    let bad = text.replacen("\tMirrored False\n", "", 1);
    assert!(check_layer(&bad, &pack, true).is_err());
}

/// What the app does now that it shows no characters (2026-12-12): it follows whoever plays,
/// in the background, and only a level-up says who that is. One evening the way it really goes:
/// an old character, a brand-new one, back to the old one, a party, and a character whose level-ups
/// are all older than the log. No status line ever names anyone.
#[test]
fn follows_whoever_plays_in_the_background_without_naming_anyone() {
    let mut s = Sim::new(2);
    let names = ["Shade", "Steel", "Pal", "Oracle"];
    let check = |s: &Sim, what: &str| {
        let d = s.d();
        for n in names {
            assert!(!d.status.contains(n), "{what}: status names {n}: {}", d.status);
        }
        d
    };

    // Playing a Shadow: known from its level-up.
    s.session();
    s.area(30);
    s.up("Shade", "Shadow", 11);
    let d = check(&s, "shadow");
    assert_eq!((d.sure, d.class.as_str()), (Sure::Confirmed, "Shadow"));
    assert!(d.status.contains("Shadow") && d.status.contains("Level 11"), "{}", d.status);

    // Log out, make a Duelist. Before its first level-up nobody is known: area level only, no class.
    s.session();
    s.ev(Event::NewCharacter);
    s.area(1);
    let d = check(&s, "new, not leveled");
    assert_eq!((d.sure, d.class_strength, d.rules.len(), d.strictness), (Sure::Unknown, 0, 0, 0));
    assert!(d.status.starts_with("Character not detected yet"), "{}", d.status);
    // Its first level-up: the new character is the player's, never taken for a party member.
    s.up("Steel", "Duelist", 2);
    let d = check(&s, "duelist");
    assert_eq!((d.sure, d.class.as_str()), (Sure::Confirmed, "Duelist"));
    assert!(s.state.characters["Steel"].mine);

    // Back to the Shadow: unknown until it levels up, then the Shadow again (not the Duelist).
    s.session();
    s.area(30);
    let d = check(&s, "back, not leveled");
    assert_eq!((d.sure, d.rules.len()), (Sure::Unknown, 0));
    s.up("Shade", "Shadow", 12);
    let d = check(&s, "back to shadow");
    assert_eq!((d.sure, d.class.as_str()), (Sure::Confirmed, "Shadow"));
    assert!(d.status.contains("Level 12"), "{}", d.status);

    // A friend joins and levels up: still the Shadow.
    s.ev(Event::Joined("Pal".into()));
    s.up("Pal", "Monk", 40);
    let d = check(&s, "party");
    assert_eq!(d.class.as_str(), "Shadow");
    assert!(!s.state.characters["Pal"].mine);

    // A level 90 character whose level-ups are older than the log: unknown, strictness from the
    // area level alone, nothing hidden for any class, until its next level-up.
    s.session();
    s.area(79);
    let d = check(&s, "old high level");
    assert_eq!((d.sure, d.rules.len()), (Sure::Unknown, 0));
    assert!(d.strictness > 0, "maps are stricter than the campaign");
    s.up("Oracle", "Druid", 91);
    let d = check(&s, "oracle");
    assert_eq!((d.sure, d.class.as_str()), (Sure::Confirmed, "Druid"));
    assert!(s.state.characters["Oracle"].mine);
}
