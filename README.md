<div align="center">

<img src="cloud/public/img/logo-256.png" alt="PoE2 Filters logo" width="180">

# PoE2 Filters

**Free loot filters for Path of Exile 2.**<br>
Pick a filter, see it on real loot before you use it, change any rule, and keep it up to date.<br>
No account, no ads, no paid features.

[![Latest release](https://img.shields.io/github/release-date/mohamedmoheyeldin/poe2-filters?label=latest%20release&color=c8a24a)](../../releases/latest)
[![App tests](https://img.shields.io/github/actions/workflow/status/mohamedmoheyeldin/poe2-filters/app.yml?branch=main&label=app%20tests)](../../actions/workflows/app.yml)
[![Website tests](https://img.shields.io/github/actions/workflow/status/mohamedmoheyeldin/poe2-filters/cloud.yml?branch=main&label=website%20tests)](../../actions/workflows/cloud.yml)
[![Quality gate](https://img.shields.io/sonar/quality_gate/mohamedmoheyeldin_poe2-filters?server=https%3A%2F%2Fsonarcloud.io&label=quality%20gate)](https://sonarcloud.io/summary/new_code?id=mohamedmoheyeldin_poe2-filters)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue)](#license-and-credit)

**[Website](https://poe2filters.com)** ·
**[Browse filters](https://poe2filters.com/filters)** ·
**[Editor](https://poe2filters.com/editor)** ·
**[Desktop app](https://poe2filters.com/desktop)** ·
**[Install guide](https://poe2filters.com/guide)** ·
**[What's new](https://poe2filters.com/changelog)**

<br>

<img src="docs/img/readme/site-home.webp" alt="The poe2filters.com home page" width="860">

</div>

## Download

The website works in any browser at **[poe2filters.com](https://poe2filters.com)**. The desktop app,
**PoE2 Filter**, installs any filter from the site into the game folder and keeps it up to date.

<div align="center">

[![Download for Windows](https://img.shields.io/badge/Download-Windows-c8a24a?style=for-the-badge)](../../releases/latest)
[![Download for macOS](https://img.shields.io/badge/Download-macOS-c8a24a?style=for-the-badge)](../../releases/latest)
[![Download for Linux](https://img.shields.io/badge/Download-Linux-c8a24a?style=for-the-badge)](../../releases/latest)

</div>

| System | File on the [latest release](../../releases/latest) |
|---|---|
| Windows 10 and 11 | `PoE2-Filter_…_x64-setup.exe` |
| macOS (Apple Silicon and Intel) | `PoE2-Filter_…_universal.dmg` |
| Linux | `PoE2-Filter_…_amd64.AppImage` or `.deb` |

Playing on PlayStation, Xbox or Steam Deck? The [install guide](https://poe2filters.com/guide) covers every platform.

<details>
<summary><b>First start on each system</b></summary>

<br>

- **Windows**: if SmartScreen shows a warning, choose *More info → Run anyway*.
- **macOS**: if the app is blocked the first time, open *System Settings → Privacy & Security* and click *Open Anyway*.
- **Linux AppImage**: run `chmod +x` on the file first. It needs WebKitGTK 4.1, which is preinstalled on most desktops.

The app updates itself after that, and only installs an update whose signature matches the key built into it.
How builds are signed: [code signing policy](docs/CODE_SIGNING.md).

</details>

## Features

**On the website**

- **Find a filter**: ready-made filters for every class, every stage of the game and every strictness.
- **Preview it like in game**: loot labels, beams and map icons on a PoE2-style scene, before you download.
- **Customize it**: the editor has presets, tier lists, colors, sounds, beams and a live preview. Simple mode for new players, Advanced mode for every rule.
- **Share it**: pass your filter on with a share link. No account needed.
- **Campaign checklist**: every permanent campaign reward, act by act.
- **Six languages**: English, Portuguese, Spanish, German, Russian and Korean.

**In the desktop app**

- **One-click install** of any filter from the site, straight into the game's filter folder.
- **Automatic updates** in the background, on the schedule you pick. Filters you edited yourself are left alone.
- **Adaptive Filtering (Beta)**: pick a filter once and the app keeps it fitted to your level and class as you play. It only reads the game's log and writes its own filter file. [How it works](https://poe2filters.com/adaptive).
- **Private by design**: no account, no ads, no trackers, and it never talks to Grinding Gear Games' servers.

## Screenshots

<div align="center">

<img src="docs/img/readme/site-filters.webp" alt="Filter looks on the Filters page" width="49%"> <img src="docs/img/readme/site-preview.webp" alt="The editor with its live in-game loot preview" width="49%">

<sub>Pick a look, then see it on real loot before you use it.</sub>

<br><br>

<img src="cloud/public/img/app/app-top.webp" alt="Adaptive Filtering in the desktop app" width="49%"> <img src="cloud/public/img/app/app-site.webp" alt="The desktop app's filter list" width="49%">

<sub>The desktop app: Adaptive Filtering, and any filter from the site installed for you.</sub>

</div>

## Documentation

| For | Read |
|---|---|
| Players | [Wiki](../../wiki) · [Install guide](https://poe2filters.com/guide) · [Adaptive Filtering](https://poe2filters.com/adaptive) · [How the desktop app works](docs/DESKTOP-APP.md) |
| Developers | [Building, project layout and releasing](docs/DEVELOPMENT.md) · [Changelog](docs/CHANGELOG.md) |
| Contributors | [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) |

Found a bug or have an idea? [Open an issue](../../issues/new/choose). Security problems are reported privately, as
described in [SECURITY.md](SECURITY.md).

## Credits

- **Every filter** on the site is made by poe2filters.com, with its own rules and item tiers.
- **Item pictures** are Grinding Gear Games' art, shown on the website only (never in a `.filter` file), with thanks.
  Everything else (labels, map icons, backgrounds, logo) is made for this project.
- Some looks use colors from open-source color themes. The full list is on [/about](https://poe2filters.com/about#credits).

## License and credit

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
