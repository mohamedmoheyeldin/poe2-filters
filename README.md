<p align="center">
  <img src="cloud/public/img/logo-256.png" alt="PoE2 Filters logo" width="200">
</p>

# PoE2 Filters

Free loot filters for **Path of Exile 2**, at [poe2filters.com](https://poe2filters.com) and in a small
desktop app for Windows, macOS and Linux. Pick a filter, see how it looks in game before you use it, change any
rule you like, and keep it up to date. No account, no ads, no paid features.

> **Beta V5 is out:** the website is open to everyone, and the desktop app, **PoE2 Filter**,
> is on [Releases](../../releases/latest).

## What you can do

- **Find a filter** ([/filters](https://poe2filters.com/filters)): hundreds of
  ready-made filters for every class, stage and strictness, and filters shared by players.
- **Preview it** like in game: the loot labels, beams and map icons on a drawn PoE2-style scene, before you download.
- **Customize it** in the [editor](https://poe2filters.com/editor): presets for your class and stage, tier lists,
  colors, sounds, beams and a live preview. Simple mode for new players, Advanced mode for every rule.
- **Share**: pass your filter on with a share link (no account).
  Creators choose whether other players may suggest or make updates.
- **Install it** on any platform: the [guide](https://poe2filters.com/guide) covers Windows, Mac, Linux,
  Steam Deck, PlayStation and Xbox. The [desktop app](https://poe2filters.com/desktop) installs any filter
  from the site and keeps it updated in the background.
- **Campaign checklist** ([/campaign](https://poe2filters.com/campaign)): every permanent campaign reward, act by act.

## Screenshots

**Website**

![The poe2filters.com home page](docs/img/readme/site-home.webp)

| Pick a look | See it on real loot before you use it |
|---|---|
| ![Filter looks on /filters](docs/img/readme/site-filters.webp) | ![The editor's in-game loot preview](docs/img/readme/site-preview.webp) |

**Desktop app**

| Adaptive Filtering keeps your filter fitted to your character | Install any filter from the site |
|---|---|
| ![The desktop app's Adaptive Filtering section](cloud/public/img/app/app-top.webp) | ![The desktop app's filter list](cloud/public/img/app/app-site.webp) |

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

- **Every filter** on the site is made by poe2filters.com (its own rules and item tiers, in `cloud/src/filter/own/`)
  or shared by players.
- **Item pictures** are Grinding Gear Games' art, shown on the website only (never in a `.filter` file), with thanks.
  Everything else (labels, map icons, backgrounds, logo) is our own.
- Some looks use colors from open-source color themes; the full list is on [/about](https://poe2filters.com/about#credits).
- Path of Exile is a trademark of Grinding Gear Games. PoE2 Filters is fan-made and isn't affiliated with or
  endorsed by Grinding Gear Games.

## Desktop app: PoE2 Filter

A small app for **Windows, macOS and Linux** that installs loot filters into the game
folder and keeps them up to date. It looks like the website and has three pages: **Filters**, **Settings**
and **About & updates**. What changed in each version: [/desktop/whats-new](https://poe2filters.com/desktop/whats-new).

- **Any filter from poe2filters.com**: the site's own filters and share links from the
  editor. Every filter you install is kept up to date for you.
- **Adaptive Filtering (Beta)**: pick a filter once and the app keeps it fitted to your level and your class as you play (Level Awareness, Class Awareness, Adaptive Intensity, Always Show Valuables, Why Hidden, Reload Alert). It only reads the game's log and writes its own filter file; you press Reload in the game. [How it works](https://poe2filters.com/adaptive).

Settings:

1. **Game filter folder**: found automatically
2. **When you close the window**: keep running in the background (recommended) or quit completely
3. **When your computer starts**: start by itself after a restart, in the background (on by default)
4. **Updates**: only when you click, at login, every 3 hours, daily or weekly
   - **Notify me**: a system notification when a background update changed filters
   - **Keep my edits**: never overwrite or remove a filter file you changed in the game folder

Then click **Install**. The app lists the exact names to pick in game
(*Options → Game → Item Filter*). Click a name to copy it.

A **Remove everything**
button deletes the installed filters, stops automatic updates and clears the app's settings.
The app **updates itself**: it checks GitHub Releases when it starts and every 24 hours, and offers
*Update & restart*. It only installs an update whose signature matches the key built into the app.
Your settings and the filters in your game folder stay exactly as they are.

**Path of Exile account sync** (filters on your account for any PC, Xbox and PlayStation) is built but
switched off until Grinding Gear Games approves the application. Design: [docs/CLOUD_SYNC_SPEC.md](docs/CLOUD_SYNC_SPEC.md).

### Download

Get it from [poe2filters.com/desktop](https://poe2filters.com/desktop) or the latest
[release](../../releases/latest):

| System | File |
|---|---|
| Windows | `PoE2-Filter_<version>_x64-setup.exe` |
| macOS (Apple Silicon and Intel) | `PoE2-Filter_<version>_universal.dmg` |
| Linux | `PoE2-Filter_<version>_amd64.AppImage` or `.deb` |

Coming from the first version (0.1.0, called "PoE2 Filter Updater")? Download Beta V1 once by hand: the
Windows installer removes the old copy for you, and your settings and filters stay. After that, updates
install by themselves.

**[Code signing policy](docs/CODE_SIGNING.md)**: free code signing provided by [SignPath.io](https://about.signpath.io),
certificate by [SignPath Foundation](https://signpath.org) (Windows), and an Apple Developer ID (macOS).
Until the first signed release is out:

- **Windows** SmartScreen: *More info → Run anyway*.
- **macOS**: the first time, open *System Settings → Privacy & Security* and click *Open Anyway*.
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

- The app asks poe2filters.com for the newest version of each filter you added (one tiny request each)
  and **downloads only what changed**.
  A filter that was deleted or edited in the game folder gets restored.
- It only ever removes files **it installed itself** (for example after you take a filter off your list).
  Your own filters are never touched.
- With **Keep my edits** on, the app remembers the exact version of each file it wrote. If the
  file in the game folder is different, you edited it, so it's left alone (and listed as kept).
  A deleted file is still restored.
- The app **starts with your computer** (Settings › *When your computer starts*, on by default), straight
  into the background with no window: an icon next to the clock, a few MB of memory. It wakes every
  15 minutes and updates only when your schedule says it's due.
  On Windows this is a `Run` registry entry, on macOS a LaunchAgent, on Linux an autostart `.desktop` file.
  The app checks the entry every time it starts and puts it back if it went missing. Turning off
  *Start when my computer starts* or *Keep running in the background* removes it.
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
git tag -a v0.7.0 -m "PoE2 Filter 0.7.0" && git push origin v0.7.0
gh release create v0.7.0 --verify-tag --title "PoE2 Filter 0.7.0" --notes "..."
```

GitHub Actions tests and builds Windows, macOS (one universal app) and Linux, and attaches
the installers to the release. Installer files are named `PoE2-Filter_<version>_…` (no spaces).
A release is cut with `node scripts/release.mjs "<release name>" <build>`: it turns the changelog's Unreleased section (`docs/CHANGELOG.md`) into the release, and the website's /changelog, its feed, /desktop/whats-new and the app's "What's new" are all built from that one file.

The website deploys to poe2filters.com on every push to `main` that touches `cloud/` (after the tests pass).
The repository has two branches: `main` is what runs on poe2filters.com, and all new work goes to `dev` first (from `feature/<short-name>` branches), then reaches `main` through a pull request; the launch steps are in [docs/RELEASE.md](docs/RELEASE.md).

## Contributing

Help is welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) (setup, the rules that keep the project safe, pull requests),
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md) (report security problems privately).

## License & credit

PoE2 Filters is created by Mohamed Moheyeldin ([poe2filters.com](https://poe2filters.com)). It has three parts, each with its own license:

| Part | License | In plain English |
|---|---|---|
| Code (app shell and UI, website, Worker, editor, scripts, docs) | [Apache 2.0](LICENSE) + [NOTICE](NOTICE) | Free to use, change and ship. Keep the license and NOTICE, and credit Mohamed Moheyeldin and poe2filters.com. |
| Adaptive Filtering engine and data packs (`src-tauri/adaptive/`, `data/adaptive/`) | Proprietary, all rights reserved | Read it here, run it in the official app. No copying, changing or reuse without written permission. |
| Filters | [CC BY 4.0](filters/LICENSE) | Free to use, share and change. Keep the notice in the file and give credit. |

Credit line, ready to copy:

> Built on PoE2 Filters by Mohamed Moheyeldin (https://poe2filters.com), Apache License 2.0.

For a filter: `Filter by poe2filters.com by Mohamed Moheyeldin (https://poe2filters.com), CC BY 4.0.`

Versions released up to Beta V5 stay under the MIT License. Details: [LICENSING.md](LICENSING.md). Other people's work: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Path of Exile is a trademark of Grinding Gear Games. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
