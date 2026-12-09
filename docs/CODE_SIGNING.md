# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by
[SignPath Foundation](https://signpath.org).

This page covers the **PoE2 Filter** desktop app built from this repository
([mohamedmoheyeldin/poe2-filters](https://github.com/mohamedmoheyeldin/poe2-filters)).

## What is signed

- **Windows**: the installers attached to each [release](https://github.com/mohamedmoheyeldin/poe2-filters/releases)
  (`PoE2-Filter_<version>_x64-setup.exe` and `PoE2-Filter_<version>_x64_en-US.msi`) are signed
  through SignPath with a certificate issued to SignPath Foundation.
- **macOS**: the app is signed with the project's own Apple Developer ID and notarized by Apple.
- **App updates** on every system also carry a separate update signature. The app checks it
  before it installs anything (the public key is in `src-tauri/tauri.conf.json`).

Only files built from this repository's own source code are signed. Nothing built elsewhere,
and no third-party program, is signed with this certificate.

## How a release is built and signed

1. A version tag (`v*`) starts the [release workflow](../.github/workflows/release.yml) on
   GitHub-hosted runners. Every build step runs from the public source at that tag.
2. The workflow sends the unsigned Windows installers to SignPath. SignPath checks that they come
   from this repository's GitHub Actions build and that their product name and version match.
3. The approver reviews the signing request on signpath.io and approves it by hand. No release is
   signed without that manual approval.
4. The signed installers are attached to the GitHub release.

## Team roles

PoE2 Filters is built and run by one developer.

| Role | Who |
|---|---|
| Authors (trusted committers) | [Mohamed Moheyeldin (@mohamedmoheyeldin)](https://github.com/mohamedmoheyeldin) |
| Reviewers (review every change from anyone else) | [Mohamed Moheyeldin (@mohamedmoheyeldin)](https://github.com/mohamedmoheyeldin) |
| Approvers (approve every signing request) | [Mohamed Moheyeldin (@mohamedmoheyeldin)](https://github.com/mohamedmoheyeldin) |

Pull requests from other contributors, and changes prepared with AI coding tools, are reviewed
and merged by the maintainer. Releases are built only from the protected `main` branch.
The maintainer uses multi-factor authentication on GitHub and SignPath.

## Privacy

The app connects to only two places: GitHub (NeverSink's filters and the app's own updates) and
poe2filters.com (filters made on the website). It checks them for new versions when it opens and
on the schedule you pick in the app ("Only when I click" runs nothing in the background). It
sends no personal data, has no ads, no trackers and no analytics, and never talks to Grinding
Gear Games. The full privacy policy is at [poe2filters.com/privacy](https://poe2filters.com/privacy).

## Report a problem

If a file signed for this project looks wrong to you, or you think the certificate was misused,
email contact@poe2filters.com or report it privately as described in [SECURITY.md](../SECURITY.md).
