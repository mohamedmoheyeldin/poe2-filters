Every pull request runs one staged pipeline, [`ci.yml`](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/.github/workflows/ci.yml). It first looks at what the pull request changes, so a website change doesn't wait for three desktop builds and an app change doesn't run the site tests. Cheap checks run first and the slow ones start only when those pass. The full description, with a diagram, is in [`docs/CI.md`](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/CI.md).

## On every pull request

| Check | Workflow | What it protects |
|---|---|---|
| **Quick checks** | `ci.yml` | US English spelling, the changelog, matching version numbers and the design tokens. Done in about a minute. |
| **Cloud tests** | `ci.yml` | Worker tests, web page tests and type checks when the website changed. |
| **App tests** | `ci.yml` | Builds and tests the desktop app on Windows, macOS and Linux. Does the real work only when the app changed, and reports a pass otherwise. |
| **End-to-end tests (UI and API)** | `ci.yml` | Playwright in a real browser on a desktop and a phone screen, plus the Worker's public API routes. |
| **Site quality** | `ci.yml` | axe accessibility checks (WCAG A and AA) and the main flows with the keyboard only, when the website changed. |
| **SonarQube Cloud scan** | `ci.yml` | Code quality and test coverage of the changed code, with a quality gate. |
| **Quality report** | `ci.yml` | One comment on the pull request that sums up the quality gate, ratings, coverage and test totals, and updates itself with every push. |
| **CodeQL** | `codeql.yml` | GitHub's security scan of the JavaScript, TypeScript, Rust, Python and workflow code. |
| **Secret scan** | `secret-scan.yml` | Looks through every commit for passwords, tokens and keys, because the repository is public. |
| **Dependency audit** | `dependency-audit.yml` | `npm audit` and `cargo audit` against the public advisory lists. A known vulnerability fails the check. |

**App tests** and **Cloud tests** are the required checks on `main`. A newer push to the same pull request stops the older run.

## On a schedule or on demand

| Workflow | When | What it does |
|---|---|---|
| `lighthouse.yml` | Weekly and on demand | Speed, accessibility, best-practice and SEO scores for the key pages. It only reports and never blocks a pull request. |
| `updater-selftest.yml` | Before each app release (run by itself), and when the updater changes | Proves the self-updater end to end with throwaway keys: an older build finds, verifies and installs a newer one, and refuses an update that is unsigned or changed after signing. |
| `cloudflare-usage.yml` | Every 6 hours | A read-only report of the site's Cloudflare usage, and a failed run when a free-plan limit gets close. |
| `website.yml` | By hand | Checks and builds the whole website from any branch without deploying, to look at it. |
| `dependabot-automerge.yml` | After checks finish | Merges Dependabot's grouped minor and patch updates into `dev`, only after every check passed. Major versions wait for the maintainer. |

## Deploy and release

| Workflow | Trigger | Result |
|---|---|---|
| `ci.yml` (deploy job) | A push to `main` that touches the website | Tests, then database migrations, then the deploy to poe2filters.com, then an after-deploy check of the live site. Nothing deploys if a test fails, and a failed after-deploy check rolls the site back to the version before by itself. |
| `release-on-main.yml` | Every merge into `main` | When the app's build number is new: tags it, runs the updater self-test and `release.yml`. Then merges `main` back into `dev`. |
| `release.yml` | Called by `release-on-main.yml`, or a version tag pushed by hand | Tests, builds the app for Windows, macOS and Linux, and publishes the GitHub release with the installers. |

See [Release Process](Release-Process).

## Run the checks locally

| Check | Command |
|---|---|
| Cloud tests | `cd cloud && npm test && npm run typecheck` |
| App tests | `cd src-tauri && cargo test` |
| Spelling | `node scripts/us-english.mjs` |
| Changelog | `node scripts/changelog.mjs check` |
| Playwright and site quality | [quality/README.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/quality/README.md) |

## Safe for forks

The pull request checks use no secrets, so they run the same way on a pull request from a fork. Secrets are only used by the deploy and release jobs. Where each one lives: [SECRETS.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/SECRETS.md). How dependencies are kept current: [DEPENDENCIES.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/DEPENDENCIES.md).
