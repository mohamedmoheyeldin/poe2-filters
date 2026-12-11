# Contributing to PoE2 Filters

Thanks for helping! PoE2 Filters is a free fan project: a website (poe2filters.com) with its own
Path of Exile 2 loot filters and an editor, and a desktop app that installs those filters and
keeps them up to date.

**Questions about the filters themselves** (what they show, colors, tiers) are welcome here too:
the item tiers and rules are in `cloud/src/filter/own/`.

## Ways to help

- **Ask a question**, **talk through an idea** or **show a filter you made**: use [Discussions](../../discussions).
- **Report a bug** or **request a feature**: open an [issue](../../issues/new/choose).
- **Fix something**: pick an issue (comment that you're on it), then open a pull request.
- **Test**: try the app on Windows, Linux or macOS and tell us what breaks.

## Project layout

| Folder | What |
|---|---|
| `src-tauri/` | Desktop app (Rust, Tauri 2) |
| `ui/` | Desktop app UI (plain HTML/CSS/JS) |
| `cloud/` | Website + API + background sync (Cloudflare Worker, TypeScript) |
| `web/` | Website pages (React) |
| `src-tauri/adaptive/`, `data/adaptive/` | Adaptive Filtering engine and its data: proprietary, not open to contributions |
| `filters/` | The filters' license (CC BY 4.0) |
| `docs/` | Design spec, GGG notes, setup and secrets docs |

## Run it

**Desktop app** (needs Rust and Node 20+):

```sh
npm ci
npm run dev        # opens the app with live reload
cd src-tauri && cargo test
```

**Website / cloud service** (needs Node 20+):

```sh
cd cloud
npm ci
npm test           # 110+ tests in the Workers runtime, with a mock GGG and GitHub
npm run typecheck
npm run dev        # local site at http://localhost:8787
```

For `npm run dev`, create `cloud/.dev.vars` (git-ignored) with test values, for example:

```
TOKEN_KEY_V1=<any 32 random bytes, base64>
SESSION_PEPPER=<any random string>
PUBLIC_ORIGIN=http://localhost:8787
BETA_GATE=off
GGG_DEMO=on
```

`GGG_DEMO=on` gives you the practice sign-in and a simulated Path of Exile API, so you can try the
whole flow without a GGG account or credentials. Run `npx wrangler d1 migrations apply DB --local` once.

To point the app at your local site: `POE2FU_CLOUD_ORIGIN=http://localhost:8787`.

## Rules that keep the project safe (please read)

These come from Grinding Gear Games' developer rules and the project spec (`docs/CLOUD_SYNC_SPEC.md` §2, §11):

1. **The desktop app never talks to GGG's API** and contains no GGG credentials. Only the cloud
   service does. A test checks this.
2. **No secrets in code**, ever. Secrets live in Cloudflare (`wrangler secret put`) or GitHub secrets.
3. **Filters are never made public**, never deleted, and updated by ID, never duplicated.
4. **Every GGG call goes through the one throttle** (`cloud/src/ggg/ratelimit.ts`) and follows the
   rate-limit headers. No polling GGG.
5. **No third-party scripts, analytics, ads or trackers** on the website.
6. Keep the notice *"This site is fan-made and not affiliated with Grinding Gear Games in any way."* visible.

## Pull requests

- Branch from `dev` with a name like `feature/<short-name>` (for example `feature/editor-undo`),
  and open the pull request against `dev`. `main` is what runs on poe2filters.com;
  the maintainer promotes `dev` to `main` for each release.
- One topic per pull request; small is better.
- Add or update tests for what you change. `npm test` (cloud) and `cargo test` (app) must pass;
  CI runs them on every pull request.
- Explain **what** changed and **why** in the description, with a screenshot for UI changes.
- Don't bump versions or edit release files; the maintainer does releases.
- Labels are added to your pull request by themselves from the files it changes. If it ends up
  without a `type:` label, pick one (bug, feature, chore…). How labels work: [docs/LABELS.md](docs/LABELS.md).
- Every pull request adds its entries to `docs/CHANGELOG.md` under "Unreleased" (or ticks "No
  user-facing change" in the template). `node scripts/changelog.mjs check` verifies the format.
- **Keep the wiki current.** The [wiki](../../wiki)'s pages are the files in `docs/wiki/`. When a change alters what a
  player sees or does (install steps, settings, filters, Adaptive Filtering, sounds, console), or how the project is
  set up, tested or released, update the matching page in the same pull request. Merging into `dev` publishes it.
  See [docs/wiki/README.md](docs/wiki/README.md).
- By contributing you agree your work is published under the [Apache License 2.0](LICENSE): what
  comes in goes out under the same license.
- **The Adaptive Filtering engine is not open to contributions.** `src-tauri/adaptive/` and
  `data/adaptive/` are proprietary (see their LICENSE files). Pull requests that touch those folders
  are not accepted without Mohamed Moheyeldin's approval and a written assignment or license for
  the contributed work. Ideas and bug reports about Adaptive Filtering are welcome as issues.
- Filters (the files the site and app produce) are under CC BY 4.0. See [LICENSING.md](LICENSING.md).

## Code style

- Small, readable functions; comments explain *why*, not *what*.
- TypeScript: strict mode, no `any` in new code. Rust: `cargo fmt`.
- UI text: short, plain US English (color, center, license, customize, leveling), no jargon.
  CI runs `node scripts/us-english.mjs`; `--fix` rewrites British spellings. Game terms spelled
  a fixed way (Body Armours, BaseArmour, the color keyword Grey) are left alone.
