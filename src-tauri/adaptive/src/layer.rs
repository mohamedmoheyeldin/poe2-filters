// Proprietary. Copyright (c) 2026 Mohamed Moheyeldin. All rights reserved.
// Part of the Adaptive Filtering engine. See the LICENSE file in src-tauri/adaptive/.

//! Putting the Adaptive layer on top of a look without changing the look.
//! Hide rules are new guarded blocks before the look's first rule. Dim rules never add
//! visibility: each one is a narrowed copy of a rule the look already shows, in the look's own
//! colors, fainter and smaller, placed right before that rule.

use crate::engine::{Action, Decision, Rule};
use crate::pack::Pack;

pub const OPEN: &str = "#>>> Adaptive Filtering";
pub const CLOSE: &str = "#<<< Adaptive Filtering";
const RARITIES: [&str; 4] = ["Normal", "Magic", "Rare", "Unique"];

fn is_block_start(line: &str) -> bool {
    ["Show", "Hide", "Minimal"].iter().any(|k| line.strip_prefix(k).is_some_and(|rest| rest.is_empty() || rest.starts_with([' ', '\t', '#'])))
}

/// (keyword, the rest) of a rule line.
fn split(line: &str) -> (&str, &str) {
    let t = line.trim();
    let t = t.split('#').next().unwrap_or("").trim();
    match t.split_once(char::is_whitespace) {
        Some((k, rest)) => (k, rest.trim()),
        None => (t, ""),
    }
}

fn quoted(rest: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut it = rest.split('"');
    it.next();
    while let Some(v) = it.next() {
        out.push(v.to_string());
        it.next();
    }
    if out.is_empty() {
        out = rest.split_whitespace().filter(|w| !matches!(*w, "==" | "=" | "!" | "!=")).map(String::from).collect();
    }
    out
}

/// The rarities a "Rarity ..." line allows.
fn rarity_set(rest: &str) -> Vec<&'static str> {
    let mut words = rest.split_whitespace().peekable();
    let op = match words.peek() {
        Some(&w) if matches!(w, "==" | "=" | "<=" | ">=" | "<" | ">") => {
            words.next();
            w
        }
        _ => "=",
    };
    let named: Vec<usize> = words.filter_map(|w| RARITIES.iter().position(|r| r.eq_ignore_ascii_case(w.trim_matches('"')))).collect();
    let Some(&first) = named.first() else { return RARITIES.to_vec() };
    (0..4)
        .filter(|i| match op {
            "<=" => *i <= first,
            ">=" => *i >= first,
            "<" => *i < first,
            ">" => *i > first,
            _ => named.contains(i),
        })
        .map(|i| RARITIES[i])
        .collect()
}

fn number_after(rest: &str, ops: &[&str]) -> Option<i64> {
    let mut w = rest.split_whitespace();
    let op = w.next()?;
    ops.contains(&op).then(|| w.next()?.parse().ok()).flatten()
}

fn q(names: &[String]) -> String {
    names.iter().map(|n| format!("\"{n}\"")).collect::<Vec<_>>().join(" ")
}

fn conditions(r: &Rule, pack: &Pack) -> Vec<String> {
    let mut c = vec![format!("Class == {}", q(&r.classes)), format!("Rarity {}", r.rarities.join(" "))];
    c.extend(r.zero.iter().map(|z| format!("{z} == 0")));
    if r.guarded {
        c.extend(pack.guards.iter().cloned());
    }
    c
}

fn comment(r: &Rule, d: &Decision, pack: &Pack) -> Vec<String> {
    let guard = if r.guarded { " Never touches rare or unique items, or corrupted, mirrored, enchanted, 20-quality, 3-socket or item level 82+ pieces." } else { " Always Show Valuables is OFF for this filter." };
    let _ = (d, pack);
    vec![
        format!("# Layer: {} · rule: {} · strength: {} · {}", r.layer, r.id, r.strength, if r.action == Action::Hide { "hides" } else { "dims" }),
        format!("# What: {}", r.title),
        format!("# Why: {}.{guard}", r.why),
    ]
}

/// A fainter color line: same color, lower alpha.
fn faded(line: &str, pct: u32) -> String {
    let indent: String = line.chars().take_while(|c| c.is_whitespace()).collect();
    let (kw, rest) = split(line);
    let n: Vec<u32> = rest.split_whitespace().filter_map(|v| v.parse().ok()).collect();
    if n.len() < 3 {
        return line.to_string();
    }
    let a = n.get(3).copied().unwrap_or(255).min(255) * pct / 100;
    format!("{indent}{kw} {} {} {} {}", n[0], n[1], n[2], a.max(40))
}

/// The narrowed, fainter copy of one Show rule of the look for one dim rule; None if they can't overlap.
fn dim_copy(block: &[&str], r: &Rule, pack: &Pack) -> Option<Vec<String>> {
    let mut classes: Option<Vec<String>> = None;
    let mut rarities: Vec<&str> = RARITIES.to_vec();
    let mut has_base = false;
    for l in &block[1..] {
        let (kw, rest) = split(l);
        match kw {
            "Continue" => return None,
            "Class" => {
                let exact = rest.starts_with("==");
                let vals = quoted(rest);
                let hit: Vec<String> = r.classes.iter().filter(|c| vals.iter().any(|v| if exact { v == *c } else { c.contains(v.as_str()) })).cloned().collect();
                classes = Some(match classes {
                    Some(prev) => prev.into_iter().filter(|c| hit.contains(c)).collect(),
                    None => hit,
                });
            }
            "Rarity" => rarities.retain(|x| rarity_set(rest).contains(x)),
            "BaseType" => has_base = true,
            // Rules for the valuable states keep their full look when the guards are on.
            "Mirrored" | "Corrupted" | "TwiceCorrupted" | "AnyEnchantment" if r.guarded && rest.eq_ignore_ascii_case("True") => return None,
            "Quality" if r.guarded && number_after(rest, &[">=", ">", "==", "="]).is_some_and(|n| n >= 20) => return None,
            "Sockets" if r.guarded && number_after(rest, &[">=", ">", "==", "="]).is_some_and(|n| n >= 3) => return None,
            "ItemLevel" if r.guarded && number_after(rest, &[">=", ">", "==", "="]).is_some_and(|n| n >= 82) => return None,
            _ => {}
        }
    }
    let classes = match classes {
        Some(c) if c.is_empty() => return None,
        Some(c) => c,
        // A rule for named bases (currency, chase bases) is never dimmed.
        None if has_base => return None,
        None => r.classes.clone(),
    };
    let rar: Vec<String> = r.rarities.iter().filter(|x| rarities.contains(&x.as_str())).cloned().collect();
    if rar.is_empty() {
        return None;
    }
    let mut out = vec![format!("Show # Adaptive Filtering: dimmed ({})", r.id)];
    let narrowed = Rule { classes, rarities: rar, ..r.clone() };
    let mut placed = false;
    let mut font = false;
    for l in &block[1..] {
        let (kw, rest) = split(l);
        match kw {
            "Class" | "Rarity" => {
                if !placed {
                    out.extend(conditions(&narrowed, pack).into_iter().map(|c| format!("\t{c}")));
                    placed = true;
                }
            }
            "SetTextColor" => out.push(faded(l, 60)),
            "SetBorderColor" | "SetBackgroundColor" => out.push(faded(l, 45)),
            "SetFontSize" => {
                let n: u32 = rest.split_whitespace().next().and_then(|v| v.parse().ok()).unwrap_or(32);
                out.push(format!("\tSetFontSize {}", n.saturating_sub(10).clamp(18, 45)));
                font = true;
            }
            "PlayAlertSound" | "PlayAlertSoundPositional" | "CustomAlertSound" | "CustomAlertSoundOptional" | "PlayEffect" | "MinimapIcon" => {}
            "" => {}
            _ => out.push(l.trim_end().to_string()),
        }
    }
    if !placed {
        let conds: Vec<String> = conditions(&narrowed, pack).into_iter().map(|c| format!("\t{c}")).collect();
        out.splice(1..1, conds);
    }
    if !font {
        out.push("\tSetFontSize 22".into());
    }
    Some(out)
}

/// The look with the Adaptive layer on top. `base` is never changed outside the marked parts.
pub fn build_filter(base: &str, d: &Decision, pack: &Pack, tuning_line: &str) -> String {
    let lines: Vec<&str> = base.lines().collect();
    let first = lines.iter().position(|l| is_block_start(l)).unwrap_or(lines.len());
    // Keep the comment lines right above the first rule (its section title) with that rule.
    let mut head_end = first;
    while head_end > 0 && lines[head_end - 1].trim().is_empty() {
        head_end -= 1;
    }
    while head_end > 0 && lines[head_end - 1].starts_with('#') && head_end + 12 > first {
        head_end -= 1;
    }
    let mut out: Vec<String> = lines[..head_end].iter().map(|s| s.to_string()).collect();

    out.push(OPEN.to_string());
    out.push("#===============================================================================".into());
    out.push("# Adaptive Filtering (Beta) · poe2filters.com · this part is rewritten by the PoE2 Filter app.".into());
    out.push(format!("# {}", d.status));
    out.push(format!("# {tuning_line} · data {}", pack.version));
    for w in d.why.iter().filter(|w| w.id.is_empty()) {
        out.push(format!("# Layer: Level Awareness · {}", w.text));
    }
    out.push(format!("# After a change, reload in game: {}", pack.texts.reload_path));
    out.push("#===============================================================================".into());
    out.push(String::new());
    for r in d.rules.iter().filter(|r| r.action == Action::Hide) {
        out.extend(comment(r, d, pack));
        out.push(format!("Hide # Adaptive Filtering: hidden ({})", r.id));
        out.extend(conditions(r, pack).into_iter().map(|c| format!("\t{c}")));
        out.push(String::new());
    }
    out.push(CLOSE.to_string());

    let dims: Vec<&Rule> = d.rules.iter().filter(|r| r.action == Action::Dim).collect();
    // Split the rest into rules; each rule keeps the lines up to the next rule start.
    let mut i = head_end;
    while i < lines.len() {
        if !is_block_start(lines[i]) {
            out.push(lines[i].to_string());
            i += 1;
            continue;
        }
        let mut j = i + 1;
        while j < lines.len() && !is_block_start(lines[j]) && !lines[j].starts_with('#') {
            j += 1;
        }
        let block = &lines[i..j];
        if lines[i].starts_with("Show") && !dims.is_empty() {
            let copies: Vec<Vec<String>> = dims.iter().filter_map(|r| dim_copy(block, r, pack).map(|mut c| { c.insert(0, format!("# Layer: {} · rule: {} · strength: {} · dims: {}. Why: {}.", r.layer, r.id, r.strength, r.title, r.why)); c })).collect();
            if !copies.is_empty() {
                out.push(OPEN.to_string());
                for c in copies {
                    out.extend(c);
                    out.push(String::new());
                }
                out.push(CLOSE.to_string());
            }
        }
        out.extend(block.iter().map(|s| s.to_string()));
        i = j;
    }
    let mut text = out.join("\n");
    if base.ends_with('\n') {
        text.push('\n');
    }
    text
}

/// The look as it was, with every Adaptive part removed.
pub fn strip_layer(text: &str) -> String {
    let mut out: Vec<&str> = Vec::new();
    let mut inside = false;
    for l in text.lines() {
        if l == OPEN {
            inside = true;
        } else if l == CLOSE {
            inside = false;
        } else if !inside {
            out.push(l);
        }
    }
    let mut s = out.join("\n");
    if text.ends_with('\n') {
        s.push('\n');
    }
    s
}

/// Proof that a built filter's Adaptive parts are safe: only gear classes, never a never-touch
/// class, never unique items, rare only when Always Show Valuables is off, guards present,
/// every part closed, and only keywords the layer is allowed to write.
pub fn check_layer(text: &str, pack: &Pack, valuables: bool) -> Result<usize, String> {
    const ALLOWED: [&str; 20] = [
        "Class", "Rarity", "BaseArmour", "BaseEvasion", "BaseEnergyShield", "Mirrored", "Corrupted", "AnyEnchantment", "Quality", "Sockets",
        "ItemLevel", "SetFontSize", "SetTextColor", "SetBorderColor", "SetBackgroundColor", "AreaLevel", "DropLevel", "Height", "UnidentifiedItemTier", "Width",
    ];
    let gear: Vec<&String> = pack.defence_classes.iter().chain(&pack.weapon_classes).collect();
    let mut inside = false;
    let mut blocks = 0usize;
    let mut cur: Option<(bool, Vec<String>)> = None; // (is hide, lines)
    let finish = |cur: &mut Option<(bool, Vec<String>)>| -> Result<(), String> {
        let Some((hide, lines)) = cur.take() else { return Ok(()) };
        let mut class_ok = false;
        let mut rarity_ok = false;
        let mut kws: Vec<String> = Vec::new();
        for l in &lines {
            let (kw, rest) = split(l);
            if kw.is_empty() {
                continue;
            }
            kws.push(format!("{kw} {rest}"));
            match kw {
                "Class" => {
                    let vals = quoted(rest);
                    if !rest.starts_with("==") || vals.is_empty() || vals.iter().any(|v| !gear.iter().any(|g| *g == v)) || vals.iter().any(|v| pack.never_touch.iter().any(|n| n.eq_ignore_ascii_case(v))) {
                        return Err(format!("An Adaptive rule names a class it must never touch: {l}"));
                    }
                    class_ok = true;
                }
                "Rarity" => {
                    let set = rarity_set(rest);
                    if set.contains(&"Unique") || (valuables && set.contains(&"Rare")) || (hide && set.contains(&"Rare")) {
                        return Err(format!("An Adaptive rule reaches rare or unique items: {l}"));
                    }
                    rarity_ok = true;
                }
                k if hide && !ALLOWED[..11].contains(&k) => return Err(format!("An Adaptive hide rule has a line it shouldn't: {l}")),
                k if !hide && !ALLOWED.contains(&k) && !matches!(k, "StackSize" | "WaystoneTier" | "GemLevel" | "TwiceCorrupted" | "DisableDropSound" | "EnableDropSound" | "DisableDropSoundIfAlertSound" | "EnableDropSoundIfAlertSound" | "BaseType" | "BaseWard" | "HasVaalUniqueMod" | "IsVaalUnique") => return Err(format!("An Adaptive dim rule has a line it shouldn't: {l}")),
                _ => {}
            }
        }
        if !class_ok || !rarity_ok {
            return Err("An Adaptive rule has no Class or Rarity line".into());
        }
        if valuables && pack.guards.iter().any(|g| !kws.iter().any(|k| k == g)) {
            return Err("An Adaptive rule is missing an Always Show Valuables guard".into());
        }
        Ok(())
    };
    for l in text.lines() {
        if l == OPEN {
            if inside {
                return Err("An Adaptive part opens twice".into());
            }
            inside = true;
            continue;
        }
        if l == CLOSE {
            if !inside {
                return Err("An Adaptive part closes without opening".into());
            }
            finish(&mut cur)?;
            inside = false;
            continue;
        }
        if !inside {
            continue;
        }
        if is_block_start(l) {
            finish(&mut cur)?;
            if l.starts_with("Minimal") {
                return Err("Minimal isn't used by Adaptive Filtering".into());
            }
            cur = Some((l.starts_with("Hide"), Vec::new()));
            blocks += 1;
        } else if l.starts_with('#') || l.trim().is_empty() {
        } else if let Some((_, lines)) = cur.as_mut() {
            lines.push(l.to_string());
        } else {
            return Err(format!("A line outside any rule in an Adaptive part: {l}"));
        }
    }
    if inside {
        return Err("An Adaptive part is never closed".into());
    }
    Ok(blocks)
}
