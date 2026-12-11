# Dependencies

Every library, data source and asset in use, with its license and why. Versions are the ranges in the package files; the lock files pin exact versions.

## Data and assets

| What | License | Why |
|---|---|---|
| the base filter the earlier filter source | See the repository's LICENSE | The base for every filter. Credited on every derived filter and in the footer. |
| Fonts: Inter, Cinzel, Alegreya SC (self-hosted, `cloud/public/fonts`) | SIL Open Font License 1.1 | UI text, headings, loot labels. |
| Untitled UI free React components (copied into `web/src/components`) | MIT | Website UI. |
| Logo and app icons | Mohamed's own | Branding. |
| Preview grounds and sounds | Our own (canvas drawing, WebAudio synthesis) | No game art or audio is shipped. |
| Cloudflare Turnstile (service, free) | Cloudflare terms | Robot check when making a publisher profile and when publishing. Off until `TURNSTILE_SITE_KEY` and the `TURNSTILE_SECRET` secret are set. Its script loads only on those pages. |

## Website (`web/package.json`)

| Package | License | Why |
|---|---|---|
| react, react-dom ^19 | MIT | UI |
| react-aria, react-aria-components | Apache-2.0 | Accessible components (Untitled UI's base) |
| tailwindcss ^4, @tailwindcss/vite, @tailwindcss/typography, tailwindcss-animate, tailwindcss-react-aria-components, tailwind-merge | MIT | Styling |
| @untitledui/icons | MIT | Icons |
| vite ^8, @vitejs/plugin-react, typescript ^7, vitest ^5, jsdom, @testing-library/react (dev) | MIT / Apache-2.0 | Build and tests |

## Worker (`cloud/package.json`, dev only; the Worker has no runtime dependencies)

| Package | License | Why |
|---|---|---|
| wrangler ^4, @cloudflare/workers-types, @cloudflare/vitest-plugin | MIT / Apache-2.0 | Build, local dev, tests in the Workers runtime |
| typescript, vitest | Apache-2.0 / MIT | Types and tests |
| esbuild (through wrangler) | MIT | Editor bundle |

## Site quality checks (`quality/package.json`, dev only, never shipped)

| Package | License | Why |
|---|---|---|
| @playwright/test | Apache-2.0 | Drives a real browser for the accessibility and keyboard checks |
| @axe-core/playwright | MPL-2.0 | The accessibility rules (WCAG A and AA) |
| lighthouse | Apache-2.0 | Speed, accessibility, best-practice and SEO scores against budgets |

## Desktop app (`src-tauri/Cargo.toml`, root `package.json`)

| Crate / package | License | Why |
|---|---|---|
| tauri 2 (tray-icon), tauri-plugin-autostart, -dialog, -single-instance, -updater, @tauri-apps/cli | MIT / Apache-2.0 | App shell, tray, start at login, file dialogs, one running copy, self-update |
| auto-launch | MIT | Only to remove the login entry under the app's old name |
| notify-rust | MIT / Apache-2.0 | Desktop notifications |
| serde, serde_json | MIT / Apache-2.0 | JSON |
| ureq | MIT / Apache-2.0 | HTTP |
| sha1 | MIT / Apache-2.0 | Git blob hashes (matches GitHub's) |
| dirs | MIT / Apache-2.0 | Documents folder |
| keyring | MIT / Apache-2.0 | Stores the publisher key in the OS keychain |
| getrandom | MIT / Apache-2.0 | Random values |

## How dependencies are kept current

Everything is automatic except new major versions.

1. **Dependabot** (`.github/dependabot.yml`) looks every Monday at npm (`cloud`, `web`, `quality`,
   the root Tauri CLI), Cargo (`src-tauri`) and the GitHub Actions versions. It opens, against `dev`:
   - one pull request per area with **all minor and patch updates together**;
   - a separate pull request for **each new major version**;
   - security fixes as soon as an advisory is published (the repository setting *Dependabot
     security updates*, see `YOUR_STEPS.md`).
2. Every such pull request runs the full pipeline ([CI.md](CI.md)): quick checks, App tests
   (Windows, macOS, Linux), Cloud tests, Site quality (with the end-to-end tests), and beside
   it the Dependency audit. CodeQL scans `dev` after the merge.
3. **Auto-merge** (`.github/workflows/dependabot-automerge.yml`): a minor/patch group whose checks
   all passed is squash-merged into `dev` by itself. It never merges a major update, anything
   that isn't Dependabot's own commit, or anything aimed at another branch. It starts working
   once that file is on `main`.
4. **Majors wait for the maintainer.** Read the release notes, let the checks run, try the site
   or app locally, then merge by hand.
5. **Dependency audit** (`.github/workflows/dependency-audit.yml`): `npm audit` on the four lock
   files and `cargo audit` on `Cargo.lock`, on every pull request that changes a package or lock file, on
   pushes to `main` and every Monday. A known vulnerability fails it. "Unmaintained" notices are listed in the
   run's summary and don't fail it.
6. Nothing reaches players until `dev` is released to `main` (website) or a version tag is
   pushed (app), as in `RELEASE.md`.

By hand, when needed: `npm outdated` / `npm update` in a package folder, `cargo update` in
`src-tauri/`, then the tests. Lock files are always committed; CI installs with `npm ci` and
`cargo --locked`.

Known notices (December 10, 2026): `cargo audit` reports no vulnerability and four "unmaintained"
notices for crates that Tauri and the notification library pull in (chrono, zbus_names, zvariant,
zvariant_derive). There is no replacement to move to yet; they go away with a future Tauri release.

## Under consideration (not used yet)

| What | License | Status |
|---|---|---|
| Fontin (exljbris) | Free font license, terms to check | Plan wants it for labels; see DECISIONS |
| RePoE PoE2 fork | Check per fork | game-data package (Phase 2) |
| GGG public trade data (`/api/trade2/data/static`) | GGG public endpoint | Item picture paths for the website (display only) |
