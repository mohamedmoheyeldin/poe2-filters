#!/usr/bin/env bash
# End-to-end test of the app's self-updater, on Linux, with a LOCAL test feed.
# Nothing is published and the real signing key is never used.
#
# What it proves, with the same updater code that ships:
#   1. an older build finds a newer version, checks its signature and installs it;
#   2. settings and installed filters are still there afterwards;
#   3. an update with a signature from another key is refused;
#   4. an update whose file was changed after signing is refused;
#   5. an update with no signature is refused.
#
# How: builds the app twice as an AppImage (version "old" and "new") with a throwaway signing key
# and the update address pointed at http://127.0.0.1, serves a latest.json from a temp folder,
# and runs the old build with --self-update (the windowless mode the app itself uses).
#
#   bash scripts/updater-selftest.sh            (needs the Tauri Linux libraries and xvfb)
#   .github/workflows/updater-selftest.yml      runs the same thing on GitHub ("Run workflow")
#
# The Windows and macOS hand check before a release is in docs/RELEASE.md.
set -euo pipefail
shopt -s inherit_errexit

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
PORT="${PORT:-48731}"
OLD_VERSION="0.0.1"
NEW_VERSION="99.0.0"
# Rust and npm keep their own files under the real home folder: tell them where before HOME changes.
export CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}" RUSTUP_HOME="${RUSTUP_HOME:-$HOME/.rustup}" npm_config_cache="${npm_config_cache:-$HOME/.npm}"
export HOME="$WORK/home"                      # the app's settings live under $HOME/.config
export XDG_CONFIG_HOME="$HOME/.config" XDG_DATA_HOME="$HOME/.local/share"
mkdir -p "$HOME" "$WORK/feed" "$WORK/keys"
cleanup() { [[ -n "${SERVER_PID:-}" ]] && kill "$SERVER_PID" 2>/dev/null || true; }
trap cleanup EXIT
say() { printf '\n== %s\n' "$*"; }
fail() { printf '\nFAILED: %s\n' "$*" >&2; exit 1; }
sha() { sha256sum "$1" | cut -d' ' -f1; }

cd "$ROOT"
[[ -d node_modules ]] || npm ci --no-audit --no-fund --ignore-scripts

say "Throwaway signing keys (the real key is not involved)"
npx tauri signer generate --ci -p "" -w "$WORK/keys/good.key" > /dev/null
npx tauri signer generate --ci -p "" -w "$WORK/keys/other.key" > /dev/null
PUBKEY="$(cat "$WORK/keys/good.key.pub")"

build() { # version -> prints the AppImage path
  local version="$1" out="$WORK/build-$1"
  cat > "$WORK/override-$version.json" <<JSON
{ "version": "$version",
  "plugins": { "updater": { "pubkey": "$PUBKEY",
    "endpoints": ["http://127.0.0.1:$PORT/latest.json"],
    "dangerousInsecureTransportProtocol": true } } }
JSON
  TAURI_SIGNING_PRIVATE_KEY="$(cat "$WORK/keys/good.key")" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="" \
    npx tauri build --bundles appimage --config "$WORK/override-$version.json" >&2
  mkdir -p "$out"
  cp src-tauri/target/release/bundle/appimage/*_"$version"_*.AppImage "$out/app.AppImage"
  cp src-tauri/target/release/bundle/appimage/*_"$version"_*.AppImage.sig "$out/app.AppImage.sig"
  echo "$out/app.AppImage"
}

say "Building the old version ($OLD_VERSION)"
OLD="$(build "$OLD_VERSION")"
say "Building the new version ($NEW_VERSION)"
NEW="$(build "$NEW_VERSION")"
NEW_SHA="$(sha "$NEW")"
[[ "$(sha "$OLD")" != "$NEW_SHA" ]] || fail "the two builds are the same file"

say "Local update feed on http://127.0.0.1:$PORT"
(cd "$WORK/feed" && python3 -m http.server "$PORT" --bind 127.0.0.1 > "$WORK/server.log" 2>&1) &
SERVER_PID=$!
sleep 1

feed() { # payload-file signature-text
  cp "$1" "$WORK/feed/update.AppImage"
  cat > "$WORK/feed/latest.json" <<JSON
{ "version": "$NEW_VERSION", "notes": "updater self-test", "pub_date": "2026-01-01T00:00:00Z",
  "platforms": { "linux-x86_64": { "signature": "$2", "url": "http://127.0.0.1:$PORT/update.AppImage" } } }
JSON
}

# The player's data: settings (keep_running off so the app exits after the update check) and a filter.
CONFIG="$XDG_CONFIG_HOME/poe2-filter-updater"
seed_data() {
  rm -rf "$CONFIG"; mkdir -p "$CONFIG"
  printf '{"keep_running":false,"notify":false,"schedule":"manual"}' > "$CONFIG/settings.json"
  printf '# a file the player keeps next to the settings\nShow\n' > "$CONFIG/My Test.filter"
  DATA_BEFORE="$(sha "$CONFIG/My Test.filter")"
}
# The app may rewrite settings.json in its own layout, so check what it says, not its bytes.
data_kept() {
  [[ "$(sha "$CONFIG/My Test.filter")" = "$DATA_BEFORE" ]] && grep -Eq '"keep_running": ?false' "$CONFIG/settings.json"
}

run_update() { # runs a fresh copy of the old build with --self-update; prints the sha of the app file afterwards
  local app="$WORK/installed/PoE2-Filter.AppImage"
  rm -rf "$WORK/installed"; mkdir -p "$WORK/installed"; cp "$OLD" "$app"; chmod +x "$app"
  # No FUSE on CI runners: the AppImage unpacks itself. APPIMAGE still names the file to replace.
  APPIMAGE_EXTRACT_AND_RUN=1 timeout 120 xvfb-run -a "$app" --self-update > "$WORK/run.log" 2>&1 || true
  sha "$app"
}

say "1+2. A properly signed update is found, verified and installed; data is kept"
seed_data
feed "$NEW" "$(cat "$NEW.sig")"
got="$(run_update)"
[[ "$got" = "$NEW_SHA" ]] || { tail -20 "$WORK/run.log" >&2; fail "the signed update was not installed"; }
data_kept || fail "settings or filters changed during the update"
grep -q '"GET /latest.json' "$WORK/server.log" || fail "the app never asked the feed"
echo "ok: installed file is the new version, settings.json and the filter are untouched"

OLD_SHA="$(sha "$OLD")"
say "3. Signed with another key: refused"
npx tauri signer sign -f "$WORK/keys/other.key" -p "" "$NEW" > /dev/null   # overwrites $NEW.sig
WRONG_SIG="$(cat "$NEW.sig")"
seed_data; feed "$NEW" "$WRONG_SIG"
[[ "$(run_update)" = "$OLD_SHA" ]] || fail "an update signed with the wrong key was installed"
data_kept || fail "data changed"; echo "ok: not installed"

say "4. File changed after signing (tampered): refused"
npx tauri signer sign -f "$WORK/keys/good.key" -p "" "$NEW" > /dev/null
GOOD_SIG="$(cat "$NEW.sig")"
cp "$NEW" "$WORK/tampered.AppImage"; printf 'X' >> "$WORK/tampered.AppImage"
seed_data; feed "$WORK/tampered.AppImage" "$GOOD_SIG"
[[ "$(run_update)" = "$OLD_SHA" ]] || fail "a tampered update was installed"
data_kept || fail "data changed"; echo "ok: not installed"

say "5. No signature: refused"
seed_data; feed "$NEW" ""
[[ "$(run_update)" = "$OLD_SHA" ]] || fail "an unsigned update was installed"
data_kept || fail "data changed"; echo "ok: not installed"

say "Updater self-test passed: 5 of 5"
