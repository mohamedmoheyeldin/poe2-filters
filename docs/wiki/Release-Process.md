Releases are done by the maintainer. This page explains how they work so a contributor knows where a merged change goes next. The full checklists are in [docs/RELEASE.md](https://github.com/mohamedmoheyeldin/poe2filters.com/blob/dev/docs/RELEASE.md) and [docs/DEVELOPMENT.md](https://github.com/mohamedmoheyeldin/poe2filters.com/blob/dev/docs/DEVELOPMENT.md#releasing).

## Branches

```mermaid
flowchart LR
  F[feature/short-name] -- pull request --> D[dev]
  D -- release pull request --> M[main]
  M -- deploys --> S[poe2filters.com]
  M -- new build: tag + build --> R[App release on GitHub]
  M -- merged back --> D
```

| Branch | What it is |
|---|---|
| `main` | What runs on poe2filters.com. Only the maintainer merges into it. |
| `dev` | All new work lands here first. |
| `feature/<short-name>` | One topic, branched from `dev`, deleted once merged. |

## Release names

Players only ever see a **release name**, such as **Beta V9**. Build numbers stay inside the repository and the installer file names, and never appear in the app's screens or on the website.

The app and the website each have their own release name, and a script in CI checks that the names and the build files agree.

## The changelog drives everything

[`docs/CHANGELOG.md`](https://github.com/mohamedmoheyeldin/poe2filters.com/blob/dev/docs/CHANGELOG.md) is the single source for what changed:

- Every pull request adds its entries under **Unreleased**, tagged `[App]`, `[Website]`, `[Filters]` or `[Data]`.
- Entries say what changed for players, in plain words.
- At release time, one script turns Unreleased into the release.
- The website's [/changelog](https://poe2filters.com/changelog), its feed, [/desktop/whats-new](https://poe2filters.com/desktop/whats-new) and the app's "What's new" are all built from that one file.

## A website release

1. A pull request from `dev` to `main` is opened and the checks run.
2. The maintainer merges it.
3. The **Cloud** workflow runs the tests, applies the database migrations and deploys to poe2filters.com. Nothing deploys if a test fails.

## An app release

An app release needs nothing but a merge. No one has to push a tag from their own computer.

1. The release is cut with the release script on a branch from `dev`: it writes the changelog entry and sets the release name and build number in the app's files. That pull request is merged into `dev`.
2. A pull request from `dev` into `main` is merged.
3. The **Release on main** workflow sees a build number that has no tag yet. It checks the release name matches everywhere, tags the commit, runs the **Updater self-test** to prove the self-updater still works end to end, then runs **Release**: it tests the app, builds Windows, macOS (one universal app) and Linux installers, and publishes the GitHub release, named after the release name, with the installers and the updater's `latest.json`. The release stays a draft until every installer is attached and `latest.json` lists Windows, macOS and Linux, so players' apps never see a half-finished release.
4. The same workflow merges `main` back into `dev`, so the next release starts from what shipped.
5. Installed apps find the new version on their next check and offer **Update & restart**.

A merge into `main` that doesn't change the build number (website, filters or docs only) deploys the website and releases no app.

## Signing

- **App updates** are signed. The app only installs an update whose signature matches the public key built into it. The private key lives outside the repository, in repository secrets.
- **The Windows installer is not code signed yet**, so SmartScreen warns on first install. Players are told how to handle that in [Install the Desktop App](Install-the-Desktop-App#why-windows-shows-that-warning).
- Details: [CODE_SIGNING.md](https://github.com/mohamedmoheyeldin/poe2filters.com/blob/dev/docs/CODE_SIGNING.md) and [SECRETS.md](https://github.com/mohamedmoheyeldin/poe2filters.com/blob/dev/docs/SECRETS.md).

## What contributors should not do

- Don't bump versions or edit release files in a pull request.
- Don't open pull requests against `main`.
- Do add your changelog entry under Unreleased. That is how your change reaches the release notes.
