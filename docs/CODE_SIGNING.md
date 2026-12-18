# Code signing policy

This page covers the **PoE2 Filter** desktop app built from this repository
([mohamedmoheyeldin/poe2filters.com](https://github.com/mohamedmoheyeldin/poe2filters.com)).

## What is signed

- **Windows**: the installers attached to each [release](https://github.com/mohamedmoheyeldin/poe2filters.com/releases)
  (`PoE2-Filter_<version>_x64-setup.exe` and `PoE2-Filter_<version>_x64_en-US.msi`) are **not code
  signed yet**. Windows SmartScreen may show "Windows protected your PC" the first time: choose
  *More info*, then *Run anyway*. A code signing certificate for Windows is planned.
- **macOS**: the app is signed with the project's own Apple Developer ID and notarized by Apple.
- **App updates** on every system carry a separate update signature. The app checks it
  before it installs anything (the public key is in `src-tauri/tauri.conf.json`), so an update
  that wasn't built by this project's release workflow is never installed.

Only files built from this repository's own source code are signed. Nothing built elsewhere,
and no third-party program, is signed with the project's keys.

## How a release is built and signed

1. A version tag (`v*`) starts the [release workflow](../.github/workflows/release.yml) on
   GitHub-hosted runners. Every build step runs from the public source at that tag.
2. The workflow signs the macOS app and has Apple notarize it, and signs every installer and
   update file with the app's update key.
3. The files are attached to the GitHub release.

## Team roles

PoE2 Filters is built and run by one developer.

| Role | Who |
|---|---|
| Authors (trusted committers) | [Mohamed Moheyeldin (@mohamedmoheyeldin)](https://github.com/mohamedmoheyeldin) |
| Reviewers (review every change from anyone else) | [Mohamed Moheyeldin (@mohamedmoheyeldin)](https://github.com/mohamedmoheyeldin) |
| Approvers (approve every release) | [Mohamed Moheyeldin (@mohamedmoheyeldin)](https://github.com/mohamedmoheyeldin) |

Pull requests from other contributors, and changes prepared with AI coding tools, are reviewed
and merged by the maintainer. Releases are built only from the protected `main` branch.
The maintainer uses multi-factor authentication on GitHub.

## Privacy

The app connects to only two places: GitHub (the base filter and the app's own updates) and
poe2filters.com (filters made on the website). It checks them for new versions when it opens and
on the schedule you pick in the app ("Only when I click" runs nothing in the background). It
sends no personal data, has no ads, no trackers and no analytics, and never talks to Grinding
Gear Games. The full privacy policy is at [poe2filters.com/privacy](https://poe2filters.com/privacy).

## Report a problem

If a file signed for this project looks wrong to you, or you think the certificate was misused,
email contact@poe2filters.com or report it privately as described in [SECURITY.md](../SECURITY.md).
