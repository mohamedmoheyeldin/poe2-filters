# PoE2 Filter Updater

> **Beta.** Installing and updating filters on your computer works fully.
> **Cloud sync** (filters on your Path of Exile account) is still being tested: it's a private
> beta for testers only, and it's hidden in the app and on the website for everyone else.

A small desktop app for **Windows, macOS and Linux** that installs
[NeverSink's loot filters for Path of Exile 2](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2)
and keeps them up to date. It's styled after the PoE2 menus.

1. **Filter style**: Normal, Dark Mode, Aura, Cobalt, Custom Sounds, Mythic, Vaal, Zen (pick one or more)
2. **Strictness**: 0 Soft … 6 Uber Plus Strict (pick the ones you switch between). The list is read
   from NeverSink's files, so levels added or removed there appear or disappear by themselves.
3. **Game filter folder**: found automatically
4. **Updates**: only when you click, at login, every 3 hours, daily or weekly
   - **Notify me**: a system notification when a background update changed filters
   - **Keep my edits**: never overwrite or remove a filter file you changed in the game folder

Then click **Install**. The app lists the exact names to pick in game
(*Options → Game → Item Filter*). Click a name to copy it.

It also shows **what's new** in the filters (from NeverSink's changelog). A **Remove everything**
button deletes the installed filters, stops automatic updates and clears the app's settings.
The app **updates itself**. It checks GitHub Releases when it starts and every 24 hours after that
(also in the background at login, with one notification per new version). A bar at the top offers
*Update & restart*: it downloads the new version, checks its signature, installs it and restarts.
Your settings and the filters in your game folder stay exactly as they are. Works on Windows (installer)
and Linux (AppImage); `.deb`/`.rpm` installs update through the package manager or a new download from
poe2filters.com.

## Cloud sync (private beta, testers only)

Not open to the public yet. The website ([poe2filters.com](https://poe2filters.com)), the cloud
service and the app's **Cloud Sync** panel all ask for a **tester code** first; without one,
nothing of cloud sync can be used. Testers: enter your code in the app's Cloud Sync panel (or on
the website), then *Connect Path of Exile*.

- Codes are 150-bit random strings (`P2F-XXXXX-…`), so they can't be guessed, and wrong tries are
  limited to a few per minute.
- The cloud service checks the code and stores only its hash; nothing in the app or the pages
  unlocks anything by itself. The app keeps the resulting pass in the system keychain.
- Removing a tester from the list locks them out at once.

Making codes and adding testers: [docs/SECRETS.md](docs/SECRETS.md).

Optionally, the app (or the website, for console players) can keep the filters you pick on your
**Path of Exile account**, so they work on any PC, Xbox and PlayStation, and stay updated even when
your computer is off. Free, like another tool's sync.

- **Connect:** *Cloud Sync → Connect Path of Exile*. Your browser opens pathofexile.com's own sign-in.
  The app never sees your password and never talks to GGG itself; it only talks to our cloud service.
  The sign-in it gets back is kept in your system keychain (Windows Credential Manager, macOS Keychain,
  or the Secret Service on Linux; a private file if there's none).
- **Pick filters:** strictness × style, up to 10 per account. Rename them if you like.
  The cloud updates exactly those filters, by ID, whenever NeverSink releases a new version.
  It never creates duplicates, never deletes anything and never makes filters public.
- **Reconnect every 90 days:** Path of Exile limits app sign-ins to 90 days, and they can't be
  extended. A week before yours ends, the app shows a notification (at most once a day) and the
  panel shows **Reconnect**, which takes about two clicks.
- **Disconnect** deletes your data from the cloud service. Filters already on your account stay there.
- Local updates never depend on the cloud.

Cloud sync waits for Grinding Gear Games to approve the application (registration is paused as of
December 2026). Until then the panel says *Coming soon*. The service lives in [`cloud/`](cloud/README.md);
the design is in [docs/CLOUD_SYNC_SPEC.md](docs/CLOUD_SYNC_SPEC.md).

## Credits

The filters are made by [NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2)
(MIT license) and come straight from that repository. This app only downloads and places them,
and isn't made or endorsed by NeverSink.

This app is fan-made and not affiliated with Grinding Gear Games in any way.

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
the per-system folder detection is in `src-tauri/src/paths.rs`, and the cloud sync client is in
`src-tauri/src/cloud.rs`.

**Cloud service address:** `https://poe2filters.com` is built in. To point a build at another
service, set `POE2FU_CLOUD_ORIGIN` when building (or as a repo variable for the release workflow).
Setting it when *running* the app works too, e.g. `http://localhost:8787` for a local `npm run dev`.
The app contains no GGG client ID or secret; a test and the release workflow check that.

## Releasing

App updates are signed. The app only installs an update whose signature matches the public
key in `src-tauri/tauri.conf.json`. The private key and its password live outside the repo, and
the release workflow reads them from repo secrets. **Every secret, where it lives and how to set
it: [docs/SECRETS.md](docs/SECRETS.md).**

Set the version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`, then push
a tag and create the release (the workflow's token can't create releases on this repo, only upload to them):

```sh
git tag -a v0.2.0 -m "PoE2 Filters 0.2.0" && git push origin v0.2.0
gh release create v0.2.0 --verify-tag --title "PoE2 Filters 0.2.0" --notes "..."
```

GitHub Actions tests and builds Windows and Linux (macOS is paused in the workflow), and attaches
the installers to the release. The cloud service deploys separately (`cloud-v*` tags, see
[cloud/README.md](cloud/README.md)).

## Contributing

Help is welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) (setup, the rules that keep the project safe, pull requests),
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md) (report security problems privately).

## License

PoE2 Filters is open source under the [MIT License](LICENSE): free to use, copy, change and share.
The loot filters themselves are made by [NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2)
and come with their own license; PoE2 Filters downloads them from NeverSink's repository and doesn't include them.
