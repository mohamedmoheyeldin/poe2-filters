// Proprietary. Copyright (c) 2026 Mohamed Moheyeldin. All rights reserved.
// Part of the Adaptive Filtering engine. See the LICENSE file in src-tauri/adaptive/.

//! Reading Path of Exile 2's Client.txt. Formats checked on a real install (2026-12-10),
//! see docs/adaptive-filtering/research/log-file.md.

/// One thing the log said.
#[derive(Debug, Clone, PartialEq)]
pub enum Event {
    /// The game started, or connected to the login server (character select): who plays next is open.
    Session,
    /// The player typed a name for a new character.
    NewCharacter,
    Area { level: u32, id: String },
    AreaName(String),
    LevelUp { name: String, class: String, level: u32 },
    /// Another player came into the area: a party member, never the player.
    Joined(String),
    Quit,
}

/// The message part of a line: what follows "[INFO Client 123] ".
fn message(line: &str) -> Option<&str> {
    let i = line.find(" Client ")?;
    let rest = &line[i..];
    let j = rest.find("] ")?;
    Some(rest[j + 2..].trim_end_matches(['\r', '\n']))
}

pub fn parse_line(line: &str) -> Option<Event> {
    if line.contains("***** LOG FILE OPENING *****") && !line.contains(" Client ") {
        return Some(Event::Session);
    }
    let msg = message(line)?;
    if let Some(rest) = msg.strip_prefix("Generating level ") {
        let (lvl, rest) = rest.split_once(' ')?;
        let rest = rest.strip_prefix("area \"")?;
        let (id, _) = rest.split_once('"')?;
        return Some(Event::Area { level: lvl.parse().ok()?, id: id.to_string() });
    }
    if let Some(rest) = msg.strip_prefix("Async connecting to ") {
        // Only the login server: instance servers are plain addresses ("Connecting to instance server at").
        return rest.contains("login.").then_some(Event::Session);
    }
    if msg == "Closing game gracefully" {
        return Some(Event::Quit);
    }
    // Before 1.0: "... default text '' and title 'Name'". Since 1.0 (2026-12-11): "... default text '',
    // title 'Name' and description 'Type your character name here...'". Other boxes have other titles.
    if msg.starts_with("Core::OpenVirtualKeyboard called") {
        if let Some((_, after)) = msg.split_once("title 'Name'") {
            if after.is_empty() || after.starts_with(" and description ") {
                return Some(Event::NewCharacter);
            }
        }
    }
    if let Some(rest) = msg.strip_prefix("[SCENE] Set Source [") {
        let name = rest.strip_suffix(']')?;
        let act = name.strip_prefix("Act ").is_some_and(|n| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()));
        if name.is_empty() || name.starts_with('(') || act {
            return None;
        }
        return Some(Event::AreaName(name.to_string()));
    }
    // A system line starts with ": ". Chat starts with "#", "$", "%", "&", "@From" or a name and
    // a colon, never ": ", so nobody can fake a level-up by typing it in chat.
    if let Some(rest) = msg.strip_prefix(": ") {
        if let Some(name) = rest.strip_suffix(" has joined the area.") {
            return (!name.is_empty() && !name.contains(' ')).then(|| Event::Joined(name.to_string()));
        }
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

/// A short piece of log with every character name replaced, for "Report a problem".
/// Keeps only the lines the engine reads; chat and everything else is dropped.
pub fn redact(lines: &[String], max: usize) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for l in lines.iter().rev() {
        let kept = match parse_line(l) {
            Some(Event::LevelUp { name, .. }) => Some(l.replace(&format!(": {name} ("), ": <name> (")),
            Some(Event::AreaName(_) | Event::Joined(_)) | None => None,
            Some(_) => Some(l.clone()),
        };
        if let Some(k) = kept {
            // No server addresses.
            out.push(if k.contains("connecting to") { k.split(" Async").next().unwrap_or("").to_string() + " Async connecting to <login server>" } else { k });
            if out.len() >= max {
                break;
            }
        }
    }
    out.reverse();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn real_lines() {
        assert_eq!(parse_line("2026/12/09 19:49:08 ***** LOG FILE OPENING *****"), Some(Event::Session));
        assert_eq!(
            parse_line(r#"2026/12/09 17:30:33 34208984 2caa22f9 [DEBUG Client 29356] Generating level 40 area "G3_7" with seed 1591858044"#),
            Some(Event::Area { level: 40, id: "G3_7".into() })
        );
        assert_eq!(
            parse_line("2026/12/09 19:54:31 42847406 3ef23348 [INFO Client 31484] : demo (Sorceress) is now level 2"),
            Some(Event::LevelUp { name: "demo".into(), class: "Sorceress".into(), level: 2 })
        );
        assert_eq!(parse_line("2026/12/09 19:49:31 1 2 [INFO Client 31484] Async connecting to wdc.login.pathofexile2.com:21268"), Some(Event::Session));
        assert_eq!(parse_line("2026/12/09 19:50:21 1 2 [INFO Client 31484] Connecting to instance server at 1.2.3.4:21360"), None);
        assert_eq!(parse_line("2026/12/09 20:05:30 43505781 a1e41499 [INFO Client 31484] Closing game gracefully"), Some(Event::Quit));
        assert_eq!(
            parse_line("2026/12/09 19:49:44 1 2 [DEBUG Client 31484] Core::OpenVirtualKeyboard called with mode '0', default text '' and title 'Name'"),
            Some(Event::NewCharacter)
        );
        // Since PoE2 1.0 (seen 2026-12-11): a description follows the title.
        assert_eq!(
            parse_line("2026/12/12 00:55:04 9899218 fb9ab983 [DEBUG Client 20228] Core::OpenVirtualKeyboard called with mode '0', default text '', title 'Name' and description 'Type your character name here...'"),
            Some(Event::NewCharacter)
        );
        assert_eq!(parse_line("2026/12/12 00:55:04 1 2 [DEBUG Client 1] Core::OpenVirtualKeyboard called with mode '0', default text '', title 'Quick Search Stats' and description 'x'"), None);
        assert_eq!(parse_line("2026/12/12 00:55:04 1 2 [DEBUG Client 1] Core::OpenVirtualKeyboard called with mode '0', default text '', title 'Name of the thing'"), None);
        assert_eq!(parse_line("2026/12/09 19:50:46 42622484 7fbd1225 [INFO Client 31484] [SCENE] Set Source [Act 1]"), None);
        assert_eq!(parse_line("2026/12/09 19:50:21 1 2 [INFO Client 31484] [SCENE] Set Source [The Riverbank]"), Some(Event::AreaName("The Riverbank".into())));
    }

    #[test]
    fn chat_cannot_fake_a_level_up() {
        for l in [
            "2026/12/10 18:00:00 1 2 [INFO Client 1] #Troll: the owner (Monk) is now level 99",
            "2026/12/10 18:00:00 1 2 [INFO Client 1] @From Troll: : x (Monk) is now level 99",
            "2026/12/10 18:00:00 1 2 [INFO Client 1] Troll: : x (Monk) is now level 99",
            "2026/12/10 18:00:00 1 2 [INFO Client 1] : x (Monk) is now level 999",
            "2026/12/10 18:00:00 1 2 [INFO Client 1] : Your Stash Tab with the Gem Affinity does not have enough space for this item.",
        ] {
            assert_eq!(parse_line(l), None, "{l}");
        }
    }

    #[test]
    fn redaction_hides_names_and_chat() {
        let lines: Vec<String> = [
            "2026/12/09 19:49:31 1 2 [INFO Client 1] Async connecting to wdc.login.pathofexile2.com:21268",
            "2026/12/09 19:54:00 1 2 [INFO Client 1] #Someone: secret chat",
            "2026/12/09 19:54:31 1 2 [INFO Client 1] : MyHero (Witch) is now level 2",
        ]
        .iter()
        .map(|s| s.to_string())
        .collect();
        let out = redact(&lines, 20).join("\n");
        assert!(out.contains(": <name> (Witch) is now level 2"));
        assert!(!out.contains("MyHero") && !out.contains("secret") && !out.contains("wdc."));
    }
}
