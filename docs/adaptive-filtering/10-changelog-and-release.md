# 10 · Changelog and release

One changelog: `docs/CHANGELOG.md`. The app's What's new page and the website's /changelog are built from it.

## Format

```
# Changelog
## Unreleased
### Added
- [App] …
### Filters & data packs
- [Data] …
## 0.8.0 (Beta V6) - 2026-12-10
### Added …
## Earlier updates   ← the existing dated sections, unchanged
```

Groups: Added / Changed / Fixed / Removed / Security / Filters & data packs. Tags: [App] [Website] [Filters] [Data].
Plain player-facing sentences; no thresholds or internals.

## Scripts

- `scripts/changelog.mjs check [--base <ref>]`: fails when files under `src-tauri/`, `ui/`, `web/`, `cloud/src`,
  `cloud/public`, `data/adaptive/` changed against the base but `## Unreleased` gained no entry, unless the PR body
  / commit says "no user-facing change" (`CHANGELOG_SKIP=1` in CI when the PR body has that phrase). Also fails when
  `data/adaptive/` changed without a "Filters & data packs" entry.
- `scripts/changelog.mjs json`: parses the file to `cloud/src/shared/changelog.generated.ts` (used by /changelog,
  the feed and What's new). CI checks it is up to date.
- `scripts/release.mjs <version> --name "Beta V6" [--dry-run]`:
  1. lists merged PRs and commits since the last `v*` tag (`git log <tag>..HEAD --merges` + squash subjects) and
     flags any PR number that no Unreleased line and no "no user-facing change" note accounts for;
  2. moves Unreleased into `## <version> (<name>) - <date>`;
  3. bumps `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `package.json`, `RELEASE_NAME` (main.rs),
     `RELEASE_NAMES` (ui/app.js), `SITE_VERSION` (cloud/src/shared/version.ts), adds the app-releases entry from the
     [App] lines; regenerates the changelog JSON; runs `check-versions.mjs`;
  4. commits "Release <version>" and creates the tag locally (`--tag`). Pushing the tag is done from the owner's PC.

## Website and app

- `/changelog`: newest first, version + date, groups, `#v0-8-0` anchors, link to the Atom feed `/changelog.xml`
  (static, generated at build), "Latest update" link on the home page.
- `/desktop/whats-new` keeps working from `app-releases.ts`, now filled by the release script from the same entries.
- App: after an update the "What's new" panel shows once (compares the stored last-seen build with the running one),
  with the release's lines and a link to /changelog.

## Release order for this task (Phase 7)

feature branch → PR into `dev` → `release/adaptive-filtering` cut from `dev` → PR into `main` → merge when all checks
pass (authorized by the owner for this task, 2026-12-10) → deploy runs on `main` → sync PR back into `dev` → tag from
The owner's PC (his OK per tag) → Release workflow builds signed installers → data pack signed and served by the deploy.
