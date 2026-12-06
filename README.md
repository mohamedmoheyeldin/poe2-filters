# PoE2 Filter Updater

A small desktop app for **Windows, macOS and Linux** that installs
[NeverSink's loot filters for Path of Exile 2](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2)
and keeps them up to date. It's styled after the PoE2 menus.

1. **Filter style**: Normal, Dark Mode, Aura, Cobalt, Custom Sounds, Mythic, Vaal, Zen (pick one or more)
2. **Strictness**: 0 Soft … 6 Uber Plus Strict (pick the ones you switch between)
3. **Game filter folder**: found automatically
4. **Updates**: only when you click, at login, every 3 hours, daily or weekly

Then click **Install**. In game: *Options → Game → Item Filter* and pick `NeverSink's filter 2 - …`.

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
  Your own filters are never touched. To keep an edited NeverSink filter, save it under another name.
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

Set the version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`, then push a tag:

```sh
git tag v0.1.0 && git push origin v0.1.0
```

GitHub Actions tests and builds Windows, macOS and Linux, and publishes the release.
