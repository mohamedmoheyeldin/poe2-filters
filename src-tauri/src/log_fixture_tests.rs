//! The log-reading tests that run on sample Client.txt files (tests/fixtures/client-logs).
//!
//! A child module of the log reader, so it can use `parse`, `Seen`, `target` and `Tail` as they
//! are. How to add a sample when the game changes a log line: the README in that folder.
//!
//!   cargo test log_fixture                      run them
//!   UPDATE_GOLDEN=1 cargo test log_fixture      rewrite every *.expected.json from what the
//!                                               reader does now (then read the diff!)

use super::*;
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
    let ms = MatchSettings { mode: Mode::Switch, character: follow.to_string(), ..Default::default() };
    let mut seen = Seen::default();
    let (mut areas, mut area_names, mut level_ups) = (0, 0, 0);
    let mut decisions: Vec<Value> = Vec::new();
    let mut last = String::new();
    for (i, line) in lines.iter().enumerate() {
        let Some(e) = parse(line) else { continue };
        match e {
            Event::Area { .. } => areas += 1,
            Event::AreaName(_) => area_names += 1,
            Event::LevelUp { .. } => level_ups += 1,
        }
        seen.apply(e, follow);
        let t = target(&ms, &seen).expect("a target");
        let key = format!("{}|{}|{}", t.level, t.class, t.in_maps);
        if key != last {
            decisions.push(json!({ "line": i + 1, "strictness": t.level, "class": t.class, "in_maps": t.in_maps }));
            last = key;
        }
    }
    json!({
        "follow": follow,
        "events": { "areas": areas, "area_names": area_names, "level_ups": level_ups },
        "seen": {
            "character": seen.character, "shown_class": seen.shown_class, "class": seen.class,
            "level": seen.level, "area_level": seen.area_level, "area_id": seen.area_id,
            "area_name": seen.area_name, "names": seen.names,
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

/// Every class and ascendancy the app knows reads as a level-up and maps to its base class.
#[test]
fn log_fixture_every_class_and_ascendancy_levels_up() {
    for (shown, base) in CLASSES.iter().map(|c| (*c, *c)).chain(ASCENDANCIES.iter().copied()) {
        let line = format!("2026/12/11 10:00:00 1 3ef23348 [INFO Client 1000] : Character1 ({shown}) is now level 50\r");
        assert_eq!(parse(&line), Some(Event::LevelUp { name: "Character1".into(), class: shown.into(), level: 50 }), "{shown}");
        let mut seen = Seen::default();
        seen.apply(parse(&line).unwrap(), "");
        assert_eq!(seen.class, base, "{shown}");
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
    }
}

/// Fuzz-style: damaged versions of real lines (cut anywhere, bytes swapped, pieces glued
/// together) and pure noise never crash the reader and never give a senseless event.
#[test]
fn log_fixture_damaged_and_random_lines_never_crash() {
    let real = real_lines();
    let mut rng = Rng(0xD1B54A32D192ED03);
    let mut tried = 0u32;
    let run = |bytes: &[u8]| {
        let line = String::from_utf8_lossy(bytes).into_owned();
        let r = catch_unwind(AssertUnwindSafe(|| {
            if let Some(e) = parse(&line) {
                check_event(&e, &line);
                let mut seen = Seen::default();
                seen.apply(e, "");
                let _ = target(&MatchSettings::default(), &seen);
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
#[test]
fn log_fixture_chat_can_never_fake_a_system_line() {
    let real = real_lines();
    let system: Vec<&str> = real.iter().filter_map(|l| message(l)).filter(|m| parse(&format!("x [INFO Client 1] {m}")).is_some()).collect();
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
