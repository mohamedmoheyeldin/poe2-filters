//! Cloud sync client. The app talks only to our own cloud service (never to GGG) and
//! holds no GGG credentials: just the service address and a device token, which lives in
//! the OS keychain (Windows Credential Manager / macOS Keychain / Secret Service), with a
//! 0600 file as a fallback when no keychain is available.
//!
//! Connecting: a loopback listener on 127.0.0.1:<free port> receives a one-time code from
//! the cloud's OAuth callback, checks the nonce, and swaps the code for a device token.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};

const KEYCHAIN_SERVICE: &str = "io.github.mohamedmoheyeldin.poe2filters";
const KEYCHAIN_USER: &str = "cloud-device-token";
/// Private beta: the tester pass the cloud service gave for a tester code (not the code).
const BETA_USER: &str = "cloud-beta-pass";
/// The publisher key made on poe2filters.com (lets you update your published filters).
const PUBLISHER_USER: &str = "publisher-key";
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5 * 60);

/// The public cloud service.
const DEFAULT_ORIGIN: &str = "https://poe2filters.com";

/// The cloud service address: `POE2FU_CLOUD_ORIGIN` at run time (for testing staging or a
/// local server), else one set at build time, else poe2filters.com.
pub fn origin() -> Option<String> {
    let v = std::env::var("POE2FU_CLOUD_ORIGIN")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| option_env!("POE2FU_CLOUD_ORIGIN").filter(|v| !v.trim().is_empty()).map(String::from))
        .unwrap_or_else(|| DEFAULT_ORIGIN.to_string());
    let v = v.trim().trim_end_matches('/').to_string();
    let ok = v.starts_with("https://") || v.starts_with("http://127.0.0.1:") || v.starts_with("http://localhost:");
    (ok && !v.contains('<')).then_some(v)
}

// ---------- token storage ----------

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Storage {
    Keychain,
    File,
}

fn secret_file(user: &str) -> std::path::PathBuf {
    crate::filters::data_dir().join(match user {
        KEYCHAIN_USER => "cloud-token",
        PUBLISHER_USER => "publisher-key",
        _ => "cloud-beta",
    })
}

fn keychain(user: &str) -> Option<keyring::Entry> {
    keyring::Entry::new(KEYCHAIN_SERVICE, user).ok()
}

fn load_secret(user: &str) -> Option<(String, Storage)> {
    if let Some(t) = keychain(user).and_then(|e| e.get_password().ok()) {
        return Some((t, Storage::Keychain));
    }
    std::fs::read_to_string(secret_file(user)).ok().map(|t| (t.trim().to_string(), Storage::File)).filter(|(t, _)| !t.is_empty())
}

fn store_secret(user: &str, value: &str) -> Result<Storage, String> {
    if let Some(e) = keychain(user) {
        if e.set_password(value).is_ok() && e.get_password().ok().as_deref() == Some(value) {
            let _ = std::fs::remove_file(secret_file(user));
            return Ok(Storage::Keychain);
        }
    }
    // No usable keychain (e.g. Linux without a Secret Service): a file only this user can read.
    let path = secret_file(user);
    std::fs::create_dir_all(crate::filters::data_dir()).map_err(|e| e.to_string())?;
    write_private(&path, value)?;
    Ok(Storage::File)
}

fn clear_secret(user: &str) {
    if let Some(e) = keychain(user) {
        let _ = e.delete_credential();
    }
    let _ = std::fs::remove_file(secret_file(user));
}

pub fn load_token() -> Option<(String, Storage)> {
    load_secret(KEYCHAIN_USER)
}

pub fn store_token(token: &str) -> Result<Storage, String> {
    store_secret(KEYCHAIN_USER, token)
}

pub fn clear_token() {
    clear_secret(KEYCHAIN_USER)
}

/// Private beta: the cloud panel only shows once a tester code was accepted.
pub fn beta_pass() -> Option<String> {
    load_secret(BETA_USER).map(|(p, _)| p)
}

pub fn clear_beta() {
    clear_secret(BETA_USER)
}

/// Swap a tester code for a pass at the cloud service and keep the pass. Returns the tester name.
pub fn unlock_beta(code: &str) -> Result<String, String> {
    let resp = call("POST", "/api/beta", Some(json!({ "code": code.trim() })), false).map_err(|e| e.message)?;
    let pass = resp["pass"].as_str().filter(|p| !p.is_empty()).ok_or("The cloud service sent no pass")?;
    store_secret(BETA_USER, pass)?;
    Ok(resp["name"].as_str().unwrap_or("tester").to_string())
}

// ---------- publisher key (no account: made on poe2filters.com, imported here) ----------

/// Finds a key in pasted text (the whole backup file works too): `p2fk_` + 43 URL-safe characters.
pub fn key_from_text(text: &str) -> Option<String> {
    let i = text.find("p2fk_")?;
    let key: String = text[i..].chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-').collect();
    (key.len() == 48).then_some(key)
}

/// The profile for a key, asked from poe2filters.com.
fn publisher_for(key: &str) -> Result<Value, CloudError> {
    let base = origin().ok_or(CloudError { status: 0, message: "This version has no website address".into() })?;
    let mut r = agent()
        .get(&format!("{base}/api/publishers/me"))
        .header("User-Agent", &format!("poe2-filter-updater/{}", env!("CARGO_PKG_VERSION")))
        .header("Accept", "application/json")
        .header("X-Publisher-Key", key);
    if let Some(b) = beta_pass() {
        r = r.header("X-Beta-Pass", &b);
    }
    let mut resp = r.call().map_err(|e| CloudError { status: 0, message: format!("Can't reach poe2filters.com ({e})") })?;
    let status = resp.status().as_u16();
    let value: Value = serde_json::from_str(&resp.body_mut().read_to_string().unwrap_or_default()).unwrap_or(Value::Null);
    match status {
        200..=299 => Ok(value["publisher"].clone()),
        401 => Err(CloudError { status, message: "That key doesn't work. It may have been replaced with a new one.".into() }),
        _ => Err(CloudError { status, message: value["error"]["message"].as_str().unwrap_or("poe2filters.com didn't answer").to_string() }),
    }
}

/// Check a pasted key with the website, then keep it in the keychain.
pub fn publisher_import(text: &str) -> Result<Value, String> {
    let key = key_from_text(text).ok_or("That doesn't look like a publisher key. It starts with p2fk_.")?;
    let p = publisher_for(&key).map_err(|e| e.message)?;
    store_secret(PUBLISHER_USER, &key)?;
    Ok(p)
}

/// The saved publisher (checked online), Ok(None) when no key is saved.
pub fn publisher_saved() -> Result<Option<Value>, String> {
    let Some((key, _)) = load_secret(PUBLISHER_USER) else { return Ok(None) };
    publisher_for(&key).map(Some).map_err(|e| e.message)
}

pub fn publisher_forget() {
    clear_secret(PUBLISHER_USER)
}

#[cfg(test)]
mod publisher_tests {
    use super::key_from_text;
    #[test]
    fn finds_the_key_in_a_backup_file() {
        let k = format!("p2fk_{}", "A".repeat(43));
        assert_eq!(key_from_text(&format!("Publisher: Ziggy #4f2a
Key: {k}
Keep it")), Some(k.clone()));
        assert_eq!(key_from_text(&k[..20]), None);
        assert_eq!(key_from_text("nothing here"), None);
    }
}

#[cfg(unix)]
fn write_private(path: &std::path::Path, text: &str) -> Result<(), String> {
    use std::os::unix::fs::OpenOptionsExt;
    let mut f = std::fs::OpenOptions::new().write(true).create(true).truncate(true).mode(0o600).open(path).map_err(|e| e.to_string())?;
    f.write_all(text.as_bytes()).map_err(|e| e.to_string())
}

#[cfg(not(unix))]
fn write_private(path: &std::path::Path, text: &str) -> Result<(), String> {
    // %APPDATA% is already private to the user on Windows.
    std::fs::write(path, text).map_err(|e| e.to_string())
}

pub fn connected() -> bool {
    origin().is_some() && beta_pass().is_some() && load_token().is_some()
}

// ---------- API ----------

#[derive(Debug)]
pub struct CloudError {
    pub status: u16,
    pub message: String,
}

impl std::fmt::Display for CloudError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

pub(crate) fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(Duration::from_secs(20)))
        .build()
        .into()
}

fn call(method: &str, path: &str, body: Option<Value>, auth: bool) -> Result<Value, CloudError> {
    let base = origin().ok_or(CloudError { status: 0, message: "Cloud sync isn't available in this version yet".into() })?;
    let url = format!("{base}{path}");
    let token = if auth {
        Some(load_token().ok_or(CloudError { status: 401, message: "Not connected".into() })?.0)
    } else {
        None
    };
    let beta = beta_pass();
    let a = agent();
    let ua = format!("poe2-filter-updater/{}", env!("CARGO_PKG_VERSION"));
    let mut resp = match (method, body) {
        ("GET", _) => {
            let mut r = a.get(&url).header("User-Agent", &ua).header("Accept", "application/json");
            if let Some(t) = &token {
                r = r.header("Authorization", &format!("Bearer {t}"));
            }
            if let Some(b) = &beta {
                r = r.header("X-Beta-Pass", b);
            }
            r.call()
        }
        (m, b) => {
            let mut r = match m {
                "PUT" => a.put(&url),
                "PATCH" => a.patch(&url),
                _ => a.post(&url),
            }
            .header("User-Agent", &ua)
            .header("Accept", "application/json");
            if let Some(t) = &token {
                r = r.header("Authorization", &format!("Bearer {t}"));
            }
            if let Some(b) = &beta {
                r = r.header("X-Beta-Pass", b);
            }
            r.content_type("application/json").send(b.unwrap_or(json!({})).to_string())
        }
    }
    .map_err(|e| CloudError { status: 0, message: format!("Can't reach the cloud service ({e})") })?;

    let status = resp.status().as_u16();
    let text = resp.body_mut().read_to_string().unwrap_or_default();
    let value: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
    if (200..300).contains(&status) {
        return Ok(value);
    }
    if status == 401 && value["error"]["code"] == "beta" {
        clear_beta(); // no longer a tester: hide cloud sync again
    } else if status == 401 && auth {
        clear_token(); // revoked or expired device token: forget it
    }
    let message = value["error"]["message"].as_str().map(String::from).unwrap_or_else(|| format!("Cloud service error ({status})"));
    Err(CloudError { status, message })
}

pub fn me() -> Result<Value, CloudError> {
    call("GET", "/api/me", None, true)
}
/// When NeverSink last changed each style and strictness level (public, no sign-in).
pub fn filter_changes() -> Result<Value, CloudError> {
    call("GET", "/api/filter-changes", None, false)
}
pub fn catalog() -> Result<Value, CloudError> {
    call("GET", "/api/catalog", None, false)
}
pub fn selections() -> Result<Value, CloudError> {
    call("GET", "/api/selections", None, true)
}
pub fn put_selections(list: &[CloudSelection]) -> Result<Value, CloudError> {
    call("PUT", "/api/selections", Some(json!({ "selections": list })), true)
}
pub fn set_auto_update(on: bool) -> Result<Value, CloudError> {
    call("PATCH", "/api/settings", Some(json!({ "auto_update": on })), true)
}
pub fn sync_now() -> Result<Value, CloudError> {
    call("POST", "/api/sync-now", None, true)
}
pub fn disconnect() -> Result<(), String> {
    let r = call("POST", "/api/disconnect", None, true);
    clear_token();
    r.map(|_| ()).or_else(|e| if e.status == 401 { Ok(()) } else { Err(e.message) })
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct CloudSelection {
    pub filter_key: String,
    pub display_name: String,
}

// ---------- connect (loopback) ----------

fn random_nonce() -> Result<String, String> {
    let mut b = [0u8; 24];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}

fn constant_eq(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn query_param(query: &str, key: &str) -> Option<String> {
    query.split('&').find_map(|kv| {
        let (k, v) = kv.split_once('=')?;
        (k == key).then(|| percent_decode(v))
    })
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                    out.push(v);
                    i += 3;
                    continue;
                }
                out.push(b'%');
            }
            b'+' => out.push(b' '),
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

const DONE_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Connected</title>\
<body style=\"background:#0a0908;color:#ddd3c1;font:18px Georgia,serif;text-align:center;padding-top:15vh\">\
<h1 style=\"color:#f0d79a\">Connected</h1><p>You can close this tab and go back to PoE2 Filters.</p></body>";
const FAIL_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Not connected</title>\
<body style=\"background:#0a0908;color:#ddd3c1;font:18px Georgia,serif;text-align:center;padding-top:15vh\">\
<h1 style=\"color:#d0574a\">Not connected</h1><p>Something didn't match. Go back to the app and try again.</p></body>";

/// Run the whole connect flow. `open_url` opens the browser.
pub fn connect(label: &str, open_url: impl Fn(&str) -> Result<(), String>) -> Result<Storage, String> {
    let base = origin().ok_or("Cloud sync isn't available in this version yet")?;
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| format!("Can't open a local port: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let nonce = random_nonce()?;
    // The pass is "<name>.<hex>", already URL-safe.
    let beta = beta_pass().map(|b| format!("&beta={b}")).unwrap_or_default();
    open_url(&format!("{base}/oauth/start?flow=desktop&port={port}&nonce={nonce}{beta}"))?;

    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let deadline = Instant::now() + CONNECT_TIMEOUT;
    loop {
        if Instant::now() > deadline {
            return Err("Timed out waiting for the browser. Try again.".into());
        }
        let (mut stream, _) = match listener.accept() {
            Ok(s) => s,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(200));
                continue;
            }
            Err(e) => return Err(e.to_string()),
        };
        let _ = stream.set_nonblocking(false);
        let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
        let mut line = String::new();
        let _ = BufReader::new(&stream).read_line(&mut line);
        // "GET /callback?code=...&nonce=... HTTP/1.1"
        let target = line.split_whitespace().nth(1).unwrap_or("");
        let Some(query) = target.strip_prefix("/callback?") else {
            let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            continue; // e.g. a favicon request: keep waiting
        };
        let code = query_param(query, "code").unwrap_or_default();
        let got_nonce = query_param(query, "nonce").unwrap_or_default();
        let ok = !code.is_empty() && constant_eq(&got_nonce, &nonce);
        let page = if ok { DONE_PAGE } else { FAIL_PAGE };
        let _ = stream.write_all(
            format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}", page.len())
                .as_bytes(),
        );
        if !ok {
            return Err("The sign-in reply didn't match this app. Try again.".into());
        }
        let resp = call("POST", "/api/device/exchange", Some(json!({ "code": code, "nonce": nonce, "label": label })), false)
            .map_err(|e| e.message)?;
        let token = resp["device_token"].as_str().ok_or("The cloud service sent no token")?;
        return store_token(token);
    }
}

/// "Windows PC", "macOS", "Linux": shown in the account's device list.
pub fn device_label() -> String {
    match std::env::consts::OS {
        "windows" => "Windows PC".into(),
        "macos" => "Mac".into(),
        other => format!("{} PC", other[..1].to_uppercase() + &other[1..]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn query_params_are_decoded() {
        let q = "code=ab%2Dc_d&nonce=1234&x=a+b";
        assert_eq!(query_param(q, "code").as_deref(), Some("ab-c_d"));
        assert_eq!(query_param(q, "nonce").as_deref(), Some("1234"));
        assert_eq!(query_param(q, "x").as_deref(), Some("a b"));
        assert_eq!(query_param(q, "missing"), None);
    }

    #[test]
    fn nonce_compare() {
        assert!(constant_eq("abc", "abc"));
        assert!(!constant_eq("abc", "abd"));
        assert!(!constant_eq("abc", "ab"));
        assert_eq!(random_nonce().unwrap().len(), 48);
    }

    #[test]
    fn origin_rules() {
        std::env::set_var("POE2FU_CLOUD_ORIGIN", "https://filters.example.com/");
        assert_eq!(origin().as_deref(), Some("https://filters.example.com"));
        std::env::set_var("POE2FU_CLOUD_ORIGIN", "http://evil.example.com");
        assert_eq!(origin(), None);
        std::env::remove_var("POE2FU_CLOUD_ORIGIN");
        if option_env!("POE2FU_CLOUD_ORIGIN").is_none() {
            assert_eq!(origin().as_deref(), Some("https://poe2filters.com"));
        }
    }

    /// Spec §13: the desktop app contains no GGG credentials and never calls GGG.
    #[test]
    fn no_ggg_credentials_or_endpoints_in_the_app() {
        let src = concat!(include_str!("main.rs"), include_str!("filters.rs"), include_str!("paths.rs"));
        let cloud_src = include_str!("cloud.rs");
        let cloud_code = cloud_src.split("#[cfg(test)]").next().unwrap();
        for text in [src, cloud_code] {
            for bad in ["pathofexile.com", "client_secret", "GGG_CLIENT", "item-filter"] {
                assert!(!text.contains(bad), "desktop code mentions {bad}");
            }
        }
    }
}
