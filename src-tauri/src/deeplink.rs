//! "Install with the app" on poe2filters.com: the site opens a `poe2filters://install?...` link and
//! the operating system hands it to this app. Anything can open such a link (any web page, any
//! program), so every part is checked strictly here, nothing in it is trusted as text to show, and
//! nothing is written until the player confirms in the window. The window then takes the same
//! path as a link pasted into the Filters page: the filter is checked with poe2filters.com first.
//!
//! The two forms the site makes:
//! - `poe2filters://install?filter=<id>`: one of the site's own filters (its page is /f/<id>).
//! - `poe2filters://install?f=<share code>[&auto=1&cls=<class>[&level=<0-6>]]`: a filter from the
//!   /filters options box or the editor, the same code as the editor's share link. `auto=1` asks for
//!   Adaptive Filtering, with `cls` ("" = read from the game, "all" = any class) and a fixed `level`.

use serde::Serialize;
use std::sync::Mutex;

pub const SCHEME: &str = "poe2filters";

/// Longest link taken. Windows passes it on the command line (32,767 characters at most).
pub const MAX_LINK: usize = 30_000;
/// A share code is at least this long (the editor's codes are far longer).
const MIN_CODE: usize = 16;

/// A checked install link.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct InstallLink {
    /// The same text a player could paste in the app's "Add your own filter" box: "/f/<id>", or
    /// "#f=<code>" with the Adaptive Filtering parts the site's links carry.
    pub text: String,
    /// The filter's id on the site, for a filter page link.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filter: Option<String>,
    /// Adaptive Filtering keeps this filter fitted to the character.
    pub auto: bool,
    /// With `auto`: "" = class read from the game, "all" = any class, else a class name.
    pub cls: String,
    /// With `auto`: a fixed strictness (0..=6), or none = Auto.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub level: Option<u8>,
}

fn id_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '-' || c == '_'
}

const BAD: &str = "This link isn't one the app can open. Use the Install with the app button on poe2filters.com.";

/// The parts of a link the app reads. Each may appear once.
#[derive(Default)]
struct Parts<'a> {
    filter: Option<&'a str>,
    code: Option<&'a str>,
    auto: Option<&'a str>,
    cls: Option<&'a str>,
    level: Option<&'a str>,
}

/// Check one link. Returns what to install, or why the link can't be used.
pub fn parse(url: &str) -> Result<InstallLink, String> {
    if url.len() > MAX_LINK {
        return Err("This link is too long for the app. Copy the filter's link on poe2filters.com and paste it in the app instead.".into());
    }
    let parts = read(url).ok_or(BAD)?;
    match (parts.filter, parts.code) {
        (Some(id), None) => filter_link(id, &parts),
        (None, Some(code)) => code_link(code, &parts),
        _ => None,
    }
    .ok_or_else(|| BAD.to_string())
}

/// Split `poe2filters://install?...` into its parts; None for anything else.
fn read(url: &str) -> Option<Parts<'_>> {
    if url.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return None;
    }
    let (scheme, rest) = url.split_once(':')?;
    let rest = rest.strip_prefix("//").unwrap_or(rest);
    let (action, query) = rest.split_once('?').unwrap_or((rest, ""));
    // Nothing after a '#': the site never puts one in.
    if !scheme.eq_ignore_ascii_case(SCHEME) || rest.contains('#') || !action.trim_end_matches('/').eq_ignore_ascii_case("install") {
        return None;
    }
    let mut parts = Parts::default();
    for part in query.split('&').filter(|p| !p.is_empty()) {
        let (k, v) = part.split_once('=').unwrap_or((part, ""));
        let slot = match k {
            "filter" => &mut parts.filter,
            "f" => &mut parts.code,
            "auto" => &mut parts.auto,
            "cls" => &mut parts.cls,
            "level" => &mut parts.level,
            // Parts a newer site may add are left out, never read.
            _ => continue,
        };
        if slot.replace(v).is_some() {
            return None; // the same part twice
        }
    }
    Some(parts)
}

fn filter_link(id: &str, p: &Parts) -> Option<InstallLink> {
    let ok = !id.is_empty() && id.len() <= 80 && id.chars().all(id_char) && p.auto.is_none() && p.cls.is_none() && p.level.is_none();
    ok.then(|| InstallLink { text: format!("/f/{id}"), filter: Some(id.to_string()), auto: false, cls: String::new(), level: None })
}

fn code_link(code: &str, p: &Parts) -> Option<InstallLink> {
    if code.len() < MIN_CODE || !code.chars().all(id_char) {
        return None;
    }
    let auto = match p.auto {
        None => false,
        Some("1") => true,
        Some(_) => return None,
    };
    let cls = p.cls.unwrap_or("");
    if cls.len() > 20 || !cls.chars().all(|c| c.is_ascii_alphabetic()) {
        return None;
    }
    let level = match p.level {
        None => None,
        Some(l @ ("0" | "1" | "2" | "3" | "4" | "5" | "6")) => Some(l.as_bytes()[0] - b'0'),
        Some(_) => return None,
    };
    // A class or a fixed strictness only mean something to Adaptive Filtering.
    if !auto {
        return (cls.is_empty() && level.is_none()).then(|| InstallLink { text: format!("#f={code}"), filter: None, auto, cls: String::new(), level });
    }
    let fixed = level.map(|l| format!("&level={l}")).unwrap_or_default();
    Some(InstallLink { text: format!("#f={code}&auto=1&cls={cls}{fixed}"), filter: None, auto, cls: cls.to_string(), level })
}

/// What the window shows next: a link to confirm, or why one couldn't be used.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Pending {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub link: Option<InstallLink>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// The newest link the window hasn't taken yet. Only one: a second click replaces the first.
static PENDING: Mutex<Option<Pending>> = Mutex::new(None);

/// Keep the last of `urls` that is ours for the window. Returns true when there was one.
pub fn receive<U: std::fmt::Display>(urls: impl IntoIterator<Item = U>) -> bool {
    let Some(url) = urls.into_iter().map(|u| u.to_string()).filter(|u| u.len() > SCHEME.len() && u.is_char_boundary(SCHEME.len()) && u[..SCHEME.len()].eq_ignore_ascii_case(SCHEME)).last() else {
        return false;
    };
    let url = url.as_str();
    let next = match parse(url) {
        Ok(link) => Pending { link: Some(link), error: None },
        Err(e) => Pending { link: None, error: Some(e) },
    };
    if let Ok(mut p) = PENDING.lock() {
        *p = Some(next);
    }
    true
}

/// Hand the waiting link to the window (once).
pub fn take() -> Option<Pending> {
    PENDING.lock().ok().and_then(|mut p| p.take())
}

#[cfg(test)]
mod tests {
    use super::*;

    const CODE: &str = "y0xNTU0BAA-_abcdefghijklmnop";

    #[test]
    fn filter_page_links() {
        let l = parse("poe2filters://install?filter=emberforge-strict").unwrap();
        assert_eq!(l.text, "/f/emberforge-strict");
        assert_eq!(l.filter.as_deref(), Some("emberforge-strict"));
        assert!(!l.auto);
        // Case of the scheme and action, a trailing slash, and parts a newer site adds are fine.
        assert!(parse("POE2FILTERS://Install/?filter=abc&v=2").is_ok());
    }

    #[test]
    fn share_code_links() {
        let l = parse(&format!("poe2filters://install?f={CODE}")).unwrap();
        assert_eq!(l.text, format!("#f={CODE}"));
        assert!(!l.auto && l.cls.is_empty() && l.level.is_none());

        let l = parse(&format!("poe2filters://install?f={CODE}&auto=1&cls=")).unwrap();
        assert_eq!(l.text, format!("#f={CODE}&auto=1&cls="));
        assert!(l.auto);

        let l = parse(&format!("poe2filters://install?f={CODE}&auto=1&cls=Witch&level=3")).unwrap();
        assert_eq!((l.cls.as_str(), l.level), ("Witch", Some(3)));
        assert_eq!(l.text, format!("#f={CODE}&auto=1&cls=Witch&level=3"));

        let l = parse(&format!("poe2filters://install?f={CODE}&auto=1&cls=all")).unwrap();
        assert_eq!(l.cls, "all");
    }

    #[test]
    fn anything_else_is_refused() {
        let bad = [
            "".to_string(),
            "https://poe2filters.com/f/abc".into(),
            "poe2filters://uninstall?filter=abc".into(),
            "poe2filters://install".into(),
            "poe2filters://install?filter=".into(),
            "poe2filters://install?filter=../../etc".into(),
            "poe2filters://install?filter=a%2Fb".into(),
            "poe2filters://install?filter=a b".into(),
            "poe2filters://install?filter=abc&filter=def".into(),
            format!("poe2filters://install?filter=abc&f={CODE}"),
            format!("poe2filters://install?filter={}", "a".repeat(81)),
            "poe2filters://install?filter=abc&auto=1".into(),
            "poe2filters://install?f=short".into(),
            format!("poe2filters://install?f={CODE}%22"),
            format!("poe2filters://install?f={CODE}&auto=yes"),
            format!("poe2filters://install?f={CODE}&cls=Witch"),
            format!("poe2filters://install?f={CODE}&level=3"),
            format!("poe2filters://install?f={CODE}&auto=1&level=7"),
            format!("poe2filters://install?f={CODE}&auto=1&level=33"),
            format!("poe2filters://install?f={CODE}&auto=1&cls=Witch%26x"),
            format!("poe2filters://install?f={CODE}&auto=1&cls=Witch1"),
            format!("poe2filters://install?f={CODE}&auto=1&cls={}", "A".repeat(21)),
            format!("poe2filters://install?f={CODE}#x"),
            format!("poe2filters://install?f={CODE}\n"),
            format!("poe2filters://install?f={}", "a".repeat(MAX_LINK)),
        ];
        for url in bad {
            assert!(parse(&url).is_err(), "should refuse {url:?}");
        }
    }

    #[test]
    fn the_window_gets_the_newest_link_once() {
        assert!(!receive(["--background", "https://example.com", "é"]));
        assert!(!receive(Vec::<String>::new()));
        assert!(receive(["poe2filters://install?filter=one", "poe2filters://install?filter=two"]));
        let p = take().unwrap();
        assert_eq!(p.link.unwrap().filter.as_deref(), Some("two"));
        assert!(take().is_none());
        assert!(receive(["poe2filters://nope"]));
        assert!(take().unwrap().error.is_some());
    }
}
