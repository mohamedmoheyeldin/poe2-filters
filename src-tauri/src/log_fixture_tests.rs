//! The log-reading tests that run on sample Client.txt files (tests/fixtures/client-logs).
//!
//! A child module of the app's Adaptive Filtering glue (adaptive.rs), so it can use `Tail` as it
//! is. The lines are read by the engine (`parse_line`, `on_event`, `decide`) through its public
//! interface only. How to add a sample when the game changes a log line: the README in that folder.
//!
//!   cargo test log_fixture                      run them
//!   UPDATE_GOLDEN=1 cargo test log_fixture      rewrite every *.expected.json from what the
//!                                               reader does now (then read the diff!)

use super::*;
use engine::{decide, on_event, parse_line as parse, Event, State};
use serde_json::{json, Value};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::path::{Path, PathBuf};

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/client-logs")
}

fn sessions() -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(fixtures().join("sessions"))
        .expect("the sessions folder")
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().is_some_and(|x| x == "txt"))
        .collect();
    v.sort();
    assert!(v.len() >= 10, "sample sessions are missing");
    v
}

/// Lines the way the app sees them: split on "\n", whatever the line ending was.
fn lines_of(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes).lines().map(String::from).collect()
}

/// Everything the reader concludes from one session: what it counted, what it knows at the end,
/// and each moment the filter it would pick changed.
fn replay(lines: &[String], follow: &str) -> Value {
    let pack = Pack::bundled();
    let t = Tuning { follow: follow.to_string(), ..Default::default() };
    let mut state = State::default();
    let (mut sessions, mut new_characters, mut areas, mut area_names, mut level_ups, mut quits) = (0, 0, 0, 0, 0, 0);
    let mut decisions: Vec<Value> = Vec::new();
    let mut last = String::new();
    for (i, line) in lines.iter().enumerate() {
        let Some(e) = parse(line) else { continue };
        match e {
            Event::Session => sessions += 1,
            Event::NewCharacter => new_characters += 1,
            Event::Area { .. } => areas += 1,
            Event::AreaName(_) => area_names += 1,
            Event::LevelUp { .. } => level_ups += 1,
            Event::Quit => quits += 1,
            Event::Joined(_) => {}
        }
        // The line number stands in for the clock, so a result never depends on the real time.
        on_event(&pack, &mut state, &e, follow, i as u64 + 1);
        let d = decide(&pack, &t, &state);
        let key = format!("{}|{}|{}|{:?}|{:?}", d.strictness, d.class, d.ascendancy, d.phase, d.sure);
        if key != last {
            decisions.push(json!({
                "line": i + 1, "strictness": d.strictness, "class": d.class, "ascendancy": d.ascendancy,
                "phase": d.phase, "sure": d.sure,
            }));
            last = key;
        }
    }
    let active = state.active_character().cloned();
    json!({
        "follow": follow,
        "events": {
            "sessions": sessions, "new_characters": new_characters, "areas": areas,
            "area_names": area_names, "level_ups": level_ups, "quits": quits,
        },
        "seen": {
            "character": state.active, "sure": state.sure,
            "shown_class": active.as_ref().map(|c| c.shown.clone()).unwrap_or_default(),
            "level": active.as_ref().map(|c| c.level).unwrap_or(0),
            "area_level": state.area_level, "area_id": state.area_id, "in_town": state.in_town,
            "names": state.names(),
        },
        "decisions": decisions,
    })
}

fn expected_path(session: &Path) -> PathBuf {
    session.with_extension("expected.json")
}

/// The character to follow is an input, so it is read from the expected file ("" when absent).
fn follow_of(session: &Path) -> String {
    fs::read(expected_path(session))
        .ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .and_then(|v| v["follow"].as_str().map(String::from))
        .unwrap_or_default()
}

/// The golden test: every sample session gives exactly the expected result.
#[test]
fn log_fixture_sessions_match_their_expected_results() {
    let update = std::env::var("UPDATE_GOLDEN").is_ok();
    let mut wrong = Vec::new();
    for s in sessions() {
        let got = replay(&lines_of(&fs::read(&s).unwrap()), &follow_of(&s));
        let path = expected_path(&s);
        if update {
            fs::write(&path, serde_json::to_string_pretty(&got).unwrap() + "\n").unwrap();
            continue;
        }
        let want: Value = serde_json::from_slice(&fs::read(&path).unwrap_or_else(|_| panic!("{} is missing: run UPDATE_GOLDEN=1 cargo test log_fixture, then check the new file", path.display()))).unwrap();
        if got != want {
            wrong.push(format!("{}\n  expected: {want}\n  got:      {got}", s.file_name().unwrap().to_string_lossy()));
        }
    }
    assert!(wrong.is_empty(), "the log reader no longer gives the expected result for:\n{}", wrong.join("\n"));
}

/// the owner's report (Beta V12, PoE2 1.0): a character from days ago is remembered as the player's;
/// on login the area level fits it, so the engine assumes it still plays. Then a brand-new Shadow
/// and a brand-new Duelist level up, and both were taken for party members, so "Follow a
/// character" listed only the old one and the filter kept its class. Real 1.0 log, made anonymous.
#[test]
fn log_fixture_new_characters_are_never_taken_for_party_members() {
    let pack = Pack::bundled();
    let mut state = State::default();
    state.characters.insert("OldSorc".into(), engine::Character { shown: "Sorceress".into(), level: 2, area_level: 8, mine: true, ..Default::default() });
    state.active = "OldSorc".into();
    state.sure = engine::Sure::Confirmed;
    // What the app does when it starts: whatever the log's end says is a new session.
    on_event(&pack, &mut state, &Event::Session, "", 0);
    let s = fixtures().join("sessions/real-1-0-new-duelist-after-shadow.txt");
    let mut shadow_seen = false;
    for (i, l) in lines_of(&fs::read(s).unwrap()).iter().enumerate() {
        if let Some(e) = parse(l) {
            on_event(&pack, &mut state, &e, "", i as u64 + 1);
            if matches!(&e, Event::LevelUp { name, .. } if name == "Character1") {
                assert_eq!((state.active.as_str(), state.sure), ("Character1", engine::Sure::Confirmed), "line {}", i + 1);
                shadow_seen = true;
            }
        }
    }
    assert!(shadow_seen);
    assert_eq!(state.active, "Character2");
    assert_eq!(state.sure, engine::Sure::Confirmed);
    assert_eq!(decide(&pack, &Tuning::default(), &state).class, "Duelist");
    for n in ["Character1", "Character2", "OldSorc"] {
        assert!(state.characters[n].mine, "{n} should be one of the player's characters");
    }
}

/// Windows (CRLF), Linux/macOS (LF) and old-Mac (lone CR never happens, but must not break it)
/// endings give the same result.
#[test]
fn log_fixture_line_endings_do_not_matter() {
    for s in sessions() {
        let text = String::from_utf8_lossy(&fs::read(&s).unwrap()).replace("\r\n", "\n");
        let lf = replay(&lines_of(text.as_bytes()), "");
        let crlf = replay(&lines_of(text.replace('\n', "\r\n").as_bytes()), "");
        assert_eq!(lf, crlf, "{}", s.display());
    }
}

/// A small fixed random source, so a failure can be repeated.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    fn below(&mut self, n: usize) -> usize {
        (self.next() % n.max(1) as u64) as usize
    }
}

/// Reading the file while the game is still writing it (any chunk sizes, lines cut in half, cut
/// inside a multi-byte character) gives the same lines as reading it whole.
#[test]
fn log_fixture_following_a_growing_file_matches_reading_it_whole() {
    use std::io::Write;
    let dir = std::env::temp_dir().join(format!("p2f-logfix-{}", std::process::id()));
    fs::create_dir_all(&dir).unwrap();
    let mut rng = Rng(0x9E3779B97F4A7C15);
    for s in sessions() {
        let bytes = fs::read(&s).unwrap();
        let p = dir.join("Client.txt");
        fs::write(&p, b"").unwrap();
        let mut tail = Tail::open(p.clone());
        let mut got: Vec<String> = Vec::new();
        let mut at = 0;
        while at < bytes.len() {
            let n = (1 + rng.below(700)).min(bytes.len() - at);
            fs::OpenOptions::new().append(true).open(&p).unwrap().write_all(&bytes[at..at + n]).unwrap();
            at += n;
            got.extend(tail.read());
        }
        assert_eq!(replay(&got, ""), replay(&lines_of(&bytes), ""), "{}", s.display());
    }
    let _ = fs::remove_dir_all(dir);
}

/// The game starts a new, shorter log (rotation) or cuts the file: reading starts again from the
/// top and never repeats or invents a line.
#[test]
fn log_fixture_rotation_and_truncation() {
    use std::io::Write;
    let dir = std::env::temp_dir().join(format!("p2f-logrot-{}", std::process::id()));
    fs::create_dir_all(&dir).unwrap();
    let p = dir.join("Client.txt");
    let all = sessions();
    let first = fs::read(&all[0]).unwrap();
    let second = fs::read(all.iter().find(|s| s.to_string_lossy().contains("real-new-sorceress")).unwrap()).unwrap();
    fs::write(&p, &first).unwrap();
    let mut tail = Tail::open(p.clone());
    assert_eq!(tail.read(), lines_of(&first));
    // Rotation: a new file with other content, shorter than what was read.
    let short = &second[..second.len().min(first.len() - 1)];
    let cut = short.iter().rposition(|b| *b == b'\n').unwrap() + 1;
    fs::write(&p, &short[..cut]).unwrap();
    assert_eq!(tail.read(), lines_of(&short[..cut]));
    assert!(tail.read().is_empty());
    // Truncated to nothing, then written again.
    fs::write(&p, b"").unwrap();
    assert!(tail.read().is_empty());
    fs::OpenOptions::new().append(true).open(&p).unwrap().write_all(b"after\r\n").unwrap();
    assert_eq!(tail.read(), vec!["after".to_string()]);
    // The file disappears (game reinstall, drive unplugged): nothing, and no crash.
    fs::remove_file(&p).unwrap();
    assert!(tail.read().is_empty());
    let _ = fs::remove_dir_all(dir);
}

/// lines/must-ignore.txt: real and made-up lines that must never be read as anything.
#[test]
fn log_fixture_must_ignore_lines() {
    let text = fs::read_to_string(fixtures().join("lines/must-ignore.txt")).unwrap();
    let mut n = 0;
    for line in text.lines().filter(|l| !l.starts_with("//") && !l.trim().is_empty()) {
        assert_eq!(parse(line), None, "this line must be ignored: {line}");
        n += 1;
    }
    assert!(n >= 30, "must-ignore.txt lost its lines");
}

/// Every class and ascendancy in the data pack reads as a level-up and is decided as its base class.
#[test]
fn log_fixture_every_class_and_ascendancy_levels_up() {
    let pack = Pack::bundled();
    let all: Vec<(String, String)> = pack.classes.keys().map(|c| (c.clone(), c.clone())).chain(pack.ascendancies.iter().map(|(a, v)| (a.clone(), v.class.clone()))).collect();
    assert!(all.len() >= 8, "the pack lost its classes");
    for (shown, base) in all {
        let line = format!("2026/12/11 10:00:00 1 3ef23348 [INFO Client 1000] : Character1 ({shown}) is now level 50\r");
        let e = parse(&line);
        assert_eq!(e, Some(Event::LevelUp { name: "Character1".into(), class: shown.clone(), level: 50 }), "{shown}");
        let mut state = State::default();
        on_event(&pack, &mut state, &e.unwrap(), "", 1);
        assert_eq!(decide(&pack, &Tuning::default(), &state).class, base, "{shown}");
    }
}

fn real_lines() -> Vec<String> {
    sessions().iter().flat_map(|s| lines_of(&fs::read(s).unwrap())).collect()
}

/// Whatever comes out of `parse` must be sane: levels in range, names without spaces.
fn check_event(e: &Event, line: &str) {
    match e {
        Event::Area { level: _, id } => assert!(!id.contains('"'), "{line}"),
        Event::AreaName(n) => assert!(!n.is_empty() && !n.starts_with('('), "{line}"),
        Event::LevelUp { name, class, level } => {
            assert!((1..=100).contains(level) && !name.is_empty() && !name.contains(' ') && !class.is_empty(), "{line}");
        }
        Event::Joined(name) => assert!(!name.is_empty() && !name.contains(' '), "{line}"),
        Event::Session | Event::NewCharacter | Event::Quit => {}
    }
}

/// Fuzz-style: damaged versions of real lines (cut anywhere, bytes swapped, pieces glued
/// together) and pure noise never crash the reader and never give a senseless event.
#[test]
fn log_fixture_damaged_and_random_lines_never_crash() {
    let real = real_lines();
    let mut rng = Rng(0xD1B54A32D192ED03);
    let mut tried = 0u32;
    let pack = Pack::bundled();
    let run = |bytes: &[u8]| {
        let line = String::from_utf8_lossy(bytes).into_owned();
        let r = catch_unwind(AssertUnwindSafe(|| {
            if let Some(e) = parse(&line) {
                check_event(&e, &line);
                let mut state = State::default();
                on_event(&pack, &mut state, &e, "", 1);
                let _ = decide(&pack, &Tuning::default(), &state);
            }
        }));
        assert!(r.is_ok(), "the reader crashed on: {line:?}");
    };
    // Every real line cut at every byte (also inside multi-byte characters).
    for line in real.iter().filter(|l| l.contains("is now level") || l.contains("Generating level") || l.contains("Set Source") || l.contains("한국어")) {
        let b = line.as_bytes();
        for i in 0..=b.len() {
            run(&b[..i]);
            run(&b[i..]);
            tried += 2;
        }
    }
    for _ in 0..40_000 {
        let mut b = real[rng.below(real.len())].clone().into_bytes();
        match rng.below(6) {
            0 => { let i = rng.below(b.len()); b[i] = rng.next() as u8; }
            1 => { let i = rng.below(b.len()); b.insert(i, rng.next() as u8); }
            2 => { let i = rng.below(b.len()); b.remove(i); }
            3 => { let other = real[rng.below(real.len())].as_bytes().to_vec(); let i = rng.below(b.len()); b.truncate(i); b.extend(other); }
            4 => { let i = rng.below(b.len()); let j = rng.below(b.len()); b.swap(i, j); }
            _ => { b = (0..rng.below(300)).map(|_| rng.next() as u8).collect(); }
        }
        if b.is_empty() { continue; }
        run(&b);
        tried += 1;
    }
    // Huge numbers and huge lines.
    run(format!("x [INFO Client 1] Generating level {} area \"A\" with seed 1", "9".repeat(400)).as_bytes());
    run(format!("x [INFO Client 1] : A (Monk) is now level {}", "9".repeat(400)).as_bytes());
    run(format!("x [INFO Client 1] : {} (Monk) is now level 5", "A".repeat(2_000_000)).as_bytes());
    assert!(tried > 40_000);
}

/// Property: whatever a player types in chat (any channel, any text, even a copy of a real
/// system line), it is never read as a level-up, an area or an area name.
/// (Lines that carry no player data, such as the login connection, are left out.)
#[test]
fn log_fixture_chat_can_never_fake_a_system_line() {
    let real = real_lines();
    let system: Vec<&str> = real.iter().filter_map(|l| message(l)).filter(|m| !m.starts_with("Async connecting") && *m != "Closing game gracefully" && !m.starts_with("Core::OpenVirtualKeyboard")).filter(|m| parse(&format!("x [INFO Client 1] {m}")).is_some()).collect();
    assert!(system.len() > 20);
    let prefixes = ["#", "$", "%", "&", "@From ", "@To ", "#<TAG> ", "$<TAG> ", "@From <TAG> ", ""];
    let glue = ["", " ", "] ", ": ", "] : ", " [INFO Client 1] ", "\t", "\u{200b}", "\" ", "[SCENE] "];
    let mut rng = Rng(0xA0761D6478BD642F);
    for _ in 0..30_000 {
        let name = ["Player1", "Character1", "A", "Doryani", "x_y", "Ünï"][rng.below(6)];
        let payload = system[rng.below(system.len())];
        let line = format!(
            "2026/12/11 10:00:00 1 3ef23348 [INFO Client 1000] {}{}: {}{}",
            prefixes[rng.below(prefixes.len())], name, glue[rng.below(glue.len())], payload
        );
        assert_eq!(parse(&line), None, "chat was read as a system line: {line}");
    }
}

/// The message part of a line: what follows "[INFO Client 123] ".
fn message(line: &str) -> Option<&str> {
    let i = line.find(" Client ")?;
    let rest = &line[i..];
    let j = rest.find("] ")?;
    Some(rest[j + 2..].trim_end_matches(['\r', '\n']))
}
