# Development

How the repository is laid out, how to build the website and the desktop app, and how a release is made.
Setup for a first contribution is in [CONTRIBUTING.md](../CONTRIBUTING.md#run-it).

## Where things live

| Folder | What |
|---|---|
| `cloud/` | The website's server, API and background jobs (Cloudflare Worker, TypeScript, D1, R2). [cloud/README.md](../cloud/README.md) |
| `web/` | The website's pages (React, Vite, Tailwind) |
| `cloud/src/editor/` | The filter editor (built into `cloud/public/editor.js`) |
| `src-tauri/`, `ui/` | The desktop app (Rust, Tauri 2; plain HTML/CSS/JS UI) |
| `design/` | Design tokens shared by the site and the app |
| `docs/` | Plans, decisions, setup, secrets and the [launch checklist](RELEASE.md) |

Run the website locally: see [CONTRIBUTING.md](../CONTRIBUTING.md#run-it).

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
it: [docs/SECRETS.md](SECRETS.md).**

Set the version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`, then push
a tag and create the release (the workflow's token can't create releases on this repo, only upload to them):

```sh
git tag -a v<build> -m "PoE2 Filter <build>" && git push origin v<build>
gh release create v<build> --verify-tag --title "PoE2 Filter <build>" --notes "..."
```

GitHub Actions tests and builds Windows, macOS (one universal app) and Linux, and attaches
the installers to the release. Installer files are named `PoE2-Filter_<version>_…` (no spaces).
A release is cut with `node scripts/release.mjs "<release name>" <build>`: it turns the changelog's Unreleased section (`docs/CHANGELOG.md`) into the release, and the website's /changelog, its feed, /desktop/whats-new and the app's "What's new" are all built from that one file.

The website deploys to poe2filters.com on every push to `main` that touches `cloud/` (after the tests pass).
The repository has two branches: `main` is what runs on poe2filters.com, and all new work goes to `dev` first (from `feature/<short-name>` branches), then reaches `main` through a pull request; the launch steps are in [docs/RELEASE.md](RELEASE.md).
