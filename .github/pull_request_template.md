## What and why

<!-- What does this change, and why? Link the issue: "Fixes #123" -->

## How it was tested

- [ ] `cd cloud && npm test` passes (if `cloud/` changed)
- [ ] `cd src-tauri && cargo test` passes (if the app changed)
- [ ] Screenshot added for UI changes

## Changelog

- [ ] I added what changed for players under `## Unreleased` in `docs/CHANGELOG.md`, and ran `node scripts/changelog.mjs build`
- [ ] No user-facing change (nothing a player would notice)

## Wiki

- [ ] I updated the matching pages in `docs/wiki/` (anything a player does differently, or a change to setup, CI or releases)
- [ ] Nothing in the wiki needs to change

## Checklist

- [ ] This pull request targets `dev` (only release pull requests go from `dev` to `main`)
- [ ] No secrets, tokens or tester codes in the code or the description
- [ ] The desktop app still never calls GGG's API
- [ ] No third-party scripts, analytics or trackers added to the website
- [ ] Nothing in `src-tauri/adaptive/` or `data/adaptive/` is changed by anyone but the owner (those folders are not open to outside contributions, see CONTRIBUTING.md)
