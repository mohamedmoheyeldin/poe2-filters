# PoE2 Filter Updater

A small desktop app for **Windows, macOS and Linux** that installs
[NeverSink's loot filters for Path of Exile 2](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2)
and keeps them up to date. It's styled after the PoE2 menus.

1. **Filter style**: Normal, Dark Mode, Aura, Cobalt, Custom Sounds, Mythic, Vaal, Zen (pick one or more)
2. **Strictness**: 0 Soft … 6 Uber Plus Strict (pick the ones you switch between)
3. **Game filter folder**: found automatically
4. **Updates**: only when you click, at login, every 3 hours, daily or weekly
   - **Notify me**: a system notification when a background update changed filters
   - **Keep my edits**: never overwrite or remove a filter file you changed in the game folder

Then click **Install**. The app lists the exact names to pick in game
(*Options → Game → Item Filter*). Click a name to copy it.

It also shows **what's new** in the filters (from NeverSink's changelog). A **Remove everything**
button deletes the installed filters, stops automatic updates and clears the app's settings.
The app **updates itself**: when a new version is on GitHub Releases, a bar at the top offers
*Update & restart*.

The filters come straight from NeverSink's GitHub repository. This app only downloads and
places them. All credit for the filters goes to NeverSink.
This app is not made or endorsed by NeverSink or Grinding Gear Games.

## Download

Get the latest version from [Releases](../../releases/latest):

| System | File |
|---|---|
| Windows | `…-setup.exe` (or `.msi`) |
| macOS (Apple Silicon and Intel) | `.dmg` |
| Linux | `.AppImage`, `.deb` or `.rpm` |

The builds are not code-signed yet:

- **Windows** SmartScreen: *More info → Run anyway*.
- **macOS**: right-click the app → *Open*, or run `xattr -dr com.apple.quarantine "/Applications/PoE2 Filter Updater.app"`.
- **Linux AppImage**: `chmod +x` the file first. It needs WebKitGTK 4.1, which is preinstalled on most desktops.

## Where the filters go

| System | Folder |
|---|---|
| Windows | `Documents\My Games\Path of Exile 2` (follows OneDrive-redirected Documents) |
| Linux (Steam / Proton) | `<Steam library>/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2` (all Steam libraries, including Flatpak and Snap Steam) |
| Linux (native) and macOS | `~/Documents/My Games/Path of Exile 2`, on macOS also `~/Library/Application Support/Path of Exile 2` |

If it isn't found, start the game once, or use **Choose…**. The folder button in
*Options → Game → Item Filter* shows the folder the game really uses.

## How updating works

- The app asks GitHub for the latest commit of NeverSink's `main` branch (one tiny request).
- It compares every chosen filter with the local file by its git hash, and **downloads only what changed**.
  A filter that was deleted or edited in the game folder gets restored.
- It only ever removes files **it installed itself** (for example after you drop a style).
  Your own filters are never touched.
- With **Keep my edits** on, the app remembers the exact version of each file it wrote. If the
  file in the game folder is different, you edited it, so it's left alone (and listed as kept).
  A deleted file is still restored.
- Automatic updates run in a **windowless mode** started at login (~1–2 MB of memory). It wakes every
  15 minutes, updates only when your schedule says it's due, and quits on *Only when I click* / *At login*.
  On Windows this is a `Run` registry entry, on macOS a LaunchAgent, on Linux an autostart `.desktop` file.
  Choosing *Only when I click* removes it.
- If an update lands while the game is open, re-select the filter in the options to load it.

Settings and state are stored in the user's config folder under `poe2-filter-updater`
(`%APPDATA%`, `~/Library/Application Support`, `~/.config`).

## Building

Needs [Rust](https://rustup.rs), Node.js, and on Linux the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run dev        # run with live UI
npm run build      # installers in src-tauri/target/release/bundle
cd src-tauri && cargo test --release -- --include-ignored   # tests, incl. a real install
```

The UI is plain HTML/CSS/JS in `ui/` (no bundler). The update logic is in `src-tauri/src/filters.rs`,
and the per-system folder detection is in `src-tauri/src/paths.rs`.

## Releasing

App updates are signed. The app only installs an update whose signature matches the public
key in `src-tauri/tauri.conf.json`. The private key and its password live outside the repo
(`~/.tauri/poe2-filter-updater.key` and `poe2-filter-updater.password.txt`). Keep a backup:
without it, installed apps can't be updated any more. The release workflow reads them from the
repo secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

Set the version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`, then push a tag:

```sh
git tag v0.1.0 && git push origin v0.1.0
```

GitHub Actions tests and builds Windows, macOS and Linux, and publishes the release.
