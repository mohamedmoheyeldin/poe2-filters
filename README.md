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
- **Share and publish**: a share link, or publish to the community with a publisher profile (no account).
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

| LootSync keeps your filter matched to your character | Install site and community filters |
|---|---|
| ![The desktop app's LootSync screen](cloud/public/img/app/app-top.webp) | ![The desktop app's filter list](cloud/public/img/app/app-site.webp) |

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

- **Any filter from poe2filters.com**: the site's own filters, community filters, and share links from the
  editor. Every filter you install is kept up to date for you.
- **LootSync**: the app keeps one filter at the strictness and class that fit your character.

Settings:

1. **Game filter folder**3. **Game filter folder**: found automatically
2. **Updates**: only when you click, at login, every 3 hours, daily or weekly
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
| Windows | `PoE2-Filter_0.3.0_x64-setup.exe` (or `.msi`) |
| macOS (Apple Silicon and Intel) | `PoE2-Filter_0.3.0_universal.dmg` |
| Linux | `PoE2-Filter_0.3.0_amd64.AppImage`, `.deb` or `.rpm` |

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
git tag -a v0.7.0 -m "PoE2 Filter 0.7.0" && git push origin v0.7.0
gh release create v0.7.0 --verify-tag --title "PoE2 Filter 0.7.0" --notes "..."
```

GitHub Actions tests and builds Windows, macOS (one universal app) and Linux, and attaches
the installers to the release. Installer files are named `PoE2-Filter_<version>_…` (no spaces).
Add each new version at the top of `cloud/src/shared/app-releases.ts` (shown on /desktop/whats-new)
and to `RELEASE_NAMES` in `ui/app.js`.

The website deploys to poe2filters.com on every push to `main` that touches `cloud/` (after the tests pass).
The repository has two branches: `main` is what runs on poe2filters.com, and all new work goes to `dev` first (from `feature/<short-name>` branches), then reaches `main` through a pull request; the launch steps are in [docs/RELEASE.md](docs/RELEASE.md).

## Contributing

Help is welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) (setup, the rules that keep the project safe, pull requests),
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md) (report security problems privately).

## License

PoE2 Filters is open source under the [MIT License](LICENSE): free to use, copy, change and share.
Filters made on the site carry that license notice in their credits.
