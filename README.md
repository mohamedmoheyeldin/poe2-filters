# PoE2 Filters

Free loot filters for **Path of Exile 2**, at [poe2filters.com](https://poe2filters.com) and in a small
desktop app for Windows and Linux. Pick a filter, see how it looks in game before you use it, change any
rule you like, and keep it up to date. No account, no ads, no paid features.

> **Status:** the website is in a private beta (testers only) until launch. The desktop app is
> available from [Releases](../../releases/latest).

## What you can do

- **Find a filter** ([/filters](https://poe2filters.com/filters)): all of NeverSink's filters, hundreds of
  ready-made filters for every class, stage and strictness, and filters shared by players.
- **Preview it** like in game: the loot labels, beams and map icons on a drawn PoE2-style scene, before you download.
- **Customize it** in the [editor](https://poe2filters.com/editor): presets for your class and stage, tier lists,
  colors, sounds, beams and a live preview. Simple mode for new players, Advanced mode for every rule.
- **Share and publish**: a share link, or publish to the community with a publisher profile (no account).
  Creators choose whether other players may suggest or make updates.
- **Install it** on any platform: the [guide](https://poe2filters.com/guide) covers Windows, Mac, Linux,
  Steam Deck, PlayStation and Xbox. The [desktop app](https://poe2filters.com/desktop) installs NeverSink's
  filters and keeps them updated in the background.
- **Campaign checklist** ([/campaign](https://poe2filters.com/campaign)): every permanent campaign reward, act by act.

## Where things live

| Folder | What |
|---|---|
| `cloud/` | The website's server, API and background jobs (Cloudflare Worker, TypeScript, D1, R2). [cloud/README.md](cloud/README.md) |
| `web/` | The website's pages (React, Vite, Tailwind) |
| `cloud/src/editor/` | The filter editor (built into `cloud/public/editor.js`) |
| `src-tauri/`, `ui/` | The desktop app (Rust, Tauri 2; plain HTML/CSS/JS UI) |
| `design/` | Design tokens shared by the site and the app |
| `docs/` | Plans, decisions, setup, secrets and the [launch checklist](docs/RELEASE.md) |

Run the website locally: see [CONTRIBUTING.md](CONTRIBUTING.md#run-it).

## Credits

- **NeverSink's filters** are made by [NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) and used
  as-is under the MIT license. The site's own filters use his item tiers (which items show), and every file credits him.
  Questions about what his filters show belong on his repository. PoE2 Filters isn't made or endorsed by NeverSink.
- **Item pictures** are Grinding Gear Games' art, shown on the website only (never in a `.filter` file), with thanks.
  Everything else (labels, map icons, backgrounds, logo) is our own.
- Some looks use colors from open-source color themes; the full list is on [/about](https://poe2filters.com/about#credits).
- Path of Exile is a trademark of Grinding Gear Games. PoE2 Filters is fan-made and isn't affiliated with or
  endorsed by Grinding Gear Games.

## Desktop app

A small app for **Windows and Linux** (macOS builds are paused) that installs
[NeverSink's loot filters](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) into the game folder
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
The app **updates itself**: it checks GitHub Releases when it starts and every 24 hours, and offers
*Update & restart*. It only installs an update whose signature matches the key built into the app.
Your settings and the filters in your game folder stay exactly as they are.

**Path of Exile account sync** (filters on your account for any PC, Xbox and PlayStation) is built but
switched off until Grinding Gear Games approves the application. Design: [docs/CLOUD_SYNC_SPEC.md](docs/CLOUD_SYNC_SPEC.md).

### Download

Get the latest version from [Releases](../../releases/latest):

| System | File |
|---|---|
| Windows | `…-setup.exe` (or `.msi`) |
| Linux | `.AppImage`, `.deb` or `.rpm` |

The builds are not code-signed yet:

- **Windows** SmartScreen: *More info → Run anyway*.
- **Linux AppImage**: `chmod +x` the file first. It needs WebKitGTK 4.1, which is preinstalled on most desktops.

### Where the filters go

| System | Folder |
|---|---|
| Windows | `Documents\My Games\Path of Exile 2` (follows OneDrive-redirected Documents) |
| Linux (Steam / Proton) | `<Steam library>/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2` (all Steam libraries, including Flatpak and Snap Steam) |
| Linux (native) and macOS | `~/Documents/My Games/Path of Exile 2`, on macOS also `~/Library/Application Support/Path of Exile 2` |

If it isn't found, start the game once, or use **Choose…**. The folder button in
*Options → Game → Item Filter* shows the folder the game really uses.

### How updating works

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

**Website** (Node.js 20+):

```sh
cd web && npm ci && npx vite build        # the React pages, into cloud/public/app
cd ../cloud && npm ci && npm test         # Worker tests in the Workers runtime
npm run dev                               # local site (see CONTRIBUTING.md for cloud/.dev.vars)
```

**Desktop app**: needs [Rust](https://rustup.rs), Node.js, and on Linux the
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
the installers to the release.

The website deploys to poe2filters.com on every push to `main` that touches `cloud/` (after the tests pass).
Work happens on `website-v2`; the launch steps are in [docs/RELEASE.md](docs/RELEASE.md).

## Contributing

Help is welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) (setup, the rules that keep the project safe, pull requests),
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md) (report security problems privately).

## License

PoE2 Filters is open source under the [MIT License](LICENSE): free to use, copy, change and share.
NeverSink's loot filters are made by [NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2)
under his own MIT license; PoE2 Filters downloads them from his repository. Filters made on the site keep his
license notice in their credits.
