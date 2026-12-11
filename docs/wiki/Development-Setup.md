# Development Setup

How to run the website and the desktop app on your own machine. This page is the quick version; the source of truth is [CONTRIBUTING.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/CONTRIBUTING.md) and [docs/DEVELOPMENT.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/DEVELOPMENT.md).

## What you need

| For | Install |
|---|---|
| Website | [Node.js](https://nodejs.org) 20 or newer |
| Desktop app | Node.js 20+, [Rust](https://rustup.rs), and on Linux the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) |

```sh
git clone https://github.com/mohamedmoheyeldin/poe2-filters.git
cd poe2-filters
git checkout dev
```

## Run the website

```sh
cd web && npm ci && npx vite build        # the React pages, into cloud/public/app
cd ../cloud && npm ci
npx wrangler d1 migrations apply DB --local   # once
npm run dev                               # local site at http://localhost:8787
```

`npm run dev` needs a git-ignored `cloud/.dev.vars` file with test values:

```
TOKEN_KEY_V1=<any 32 random bytes, base64>
SESSION_PEPPER=<any random string>
PUBLIC_ORIGIN=http://localhost:8787
BETA_GATE=off
GGG_DEMO=on
```

`GGG_DEMO=on` gives you a practice sign-in and a simulated Path of Exile API, so nothing needs a GGG account or credentials.

## Run the desktop app

```sh
npm ci
npm run dev        # opens the app with live reload
npm run build      # installers in src-tauri/target/release/bundle
```

To point the app at your local site, set `POE2FU_CLOUD_ORIGIN=http://localhost:8787` when you run it.

## Run the tests

| What | Command |
|---|---|
| Worker tests (in the Workers runtime) | `cd cloud && npm test` |
| Worker type check | `cd cloud && npm run typecheck` |
| App tests | `cd src-tauri && cargo test` |
| US English check | `node scripts/us-english.mjs` (`--fix` rewrites British spellings) |
| Changelog format | `node scripts/changelog.mjs check` |
| Accessibility, keyboard and end-to-end | See [quality/README.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/quality/README.md) |

All of these also run in CI. See [CI Pipeline](CI-Pipeline).

## Open a pull request

1. Branch from `dev` with a name like `feature/<short-name>`.
2. Keep it to one topic. Small is better.
3. Add or update tests for what you change.
4. Add your entries to `docs/CHANGELOG.md` under **Unreleased**, or check "No user-facing change" in the template.
5. Open the pull request against `dev`, and say **what** changed and **why**, with a screenshot for UI changes.

Don't bump versions or edit release files; releases are done by the maintainer. See [Release Process](Release-Process).

## What is not open to contributions

`src-tauri/adaptive/` and `data/adaptive/` are proprietary. Pull requests that touch them aren't accepted without the maintainer's written approval. Ideas and bug reports about Adaptive Filtering are very welcome as issues. See [Licensing](Licensing).

## Code style

- Small, readable functions. Comments explain *why*, not *what*.
- TypeScript: strict mode, no `any` in new code. Rust: `cargo fmt`.
- UI text: short, plain US English, no jargon, and never "we".
