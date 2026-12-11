# The pipeline: what runs, when, and in what order

Everything GitHub runs for this repository, in one place. The files are in `.github/workflows/`.

## The short version

- **One pipeline, `CI`** (`ci.yml`), checks every pull request and every push to `main`, in
  stages. A stage starts only when the one before it passed, so a spelling mistake stops the run
  in seconds, not after fifteen minutes of tests.
- **Three security checks run beside it**, because they don't depend on anything else:
  Secret scan, Dependency audit and CodeQL.
- **The website deploys last**, on `main` only, after the tests, the accessibility checks and the
  end-to-end tests passed.
- A part with nothing to do is skipped: an app-only pull request doesn't run the website tests,
  and the other way around. The end-to-end tests run on every pull request.
- Every check runs **once** per commit. Everything reaches `dev` through a pull request that was
  already checked, so a push to `dev` runs only what keeps the dashboards current: CodeQL (it needs
  `dev`'s results to compare pull requests with), and the website tests plus the SonarQube Cloud
  scan, so SonarQube Cloud shows `dev`'s overall ratings and coverage between releases. The app
  tests, browser checks and the deploy never run for a push to `dev`.

## The CI pipeline

```mermaid
flowchart LR
  A[What changed?] --> B[Quick checks]
  B --> C1[Web page tests]
  B --> C2[Website tests]
  B --> C3[App tests on<br>Windows, macOS, Linux]
  C1 & C2 --> D1[Accessibility and keyboard]
  C1 & C2 --> D2[End-to-end tests<br>UI and API]
  C1 & C2 --> D3[SonarQube Cloud scan]
  C3 --> G1([App tests])
  C1 & C2 --> G2([Cloud tests])
  D1 --> G3([Site quality])
  D1 & D2 & D3 & C3 --> R[Quality report<br>comment on the pull request]
  G2 & G3 & D2 --> P[[Deploy the website<br>main only]]
```

| Stage | Check | What it does | Runs when | About |
|---|---|---|---|---|
| 1 | What changed? | Lists the changed files and decides which parts have work to do | always | 5 s |
| 2 | Quick checks | US English spelling, changelog, release names match, design tokens built and pass contrast | always | 20 s |
| 3 | Web page tests | Type check and unit tests of the React pages, with coverage | website changed, and every push to main | 1 min |
| 3 | Website tests | Type check, generated files are current, Worker tests in the Workers runtime, with coverage | website changed, and every push to main | 2 min |
| 3 | App tests on (system) | `cargo test` on Windows, macOS and Linux; on Linux through `cargo llvm-cov`, which also measures the Rust coverage for the scan. On main also the optimized build. A push to dev runs the Linux leg only (coverage for the dev analysis) | app changed, and every push to main or dev | 3 to 8 min |
| 4 | Accessibility and keyboard | axe (WCAG A and AA) and keyboard-only flows on a local copy of the site | website or `quality/` changed | 3 min |
| 4 | End-to-end tests (UI and API) | Playwright: the main flows in a browser and the Worker's public routes | always | 3 min |
| 4 | SonarQube Cloud scan | Sends the code and the coverage from stage 3 (Worker, web pages and the app's Rust code) to sonarcloud.io | always (skipped without the token) | 1 min |
| 5 | **App tests**, **Cloud tests**, **Site quality** | The results main requires. Each passes when its part passed or had nothing to do | always | 5 s |
| 5 | Quality report | One comment on the pull request, updated in place: quality gate, ratings, new issues, coverage, test totals | pull requests | 30 s |
| 6 | Deploy the website | D1 migrations, `wrangler deploy` to poe2filters.com, then the after-deploy check, which rolls back on failure | push to main that changed the website, or a `cloud-v*` tag | 3 to 5 min |

**After-deploy check and automatic rollback.** Before the deploy, the job notes the Worker
version that is live (`wrangler deployments status`). After it, `scripts/deploy-check.mjs check`
opens the pages and API answers players need most: the pre-built pages (served without the
Worker, so they show the new files arrived), `/app/data/site.json`, and the Worker's `/api/health`,
`/api/catalog`, `/api/filters`, `/api/main-looks` and `/robots.txt`. It waits up to about two
minutes for `/api/health` to name the new version, since a deploy takes a moment to reach every
Cloudflare location. Results go in the run's summary as a table.

- Something broken: the job runs `wrangler rollback <version before>`, checks the old version
  answers, and fails, so the run shows red and says which addresses failed.
- Cloudflare says the free plan's daily requests are used up (429 or error 1027): that isn't the
  new version's fault and rolling back wouldn't help, so the job only warns.
- D1 migrations are not rolled back. Every migration must keep working with the version before
  it (add columns and tables; never rename or drop in the same release that stops using them).

Run it by hand against any copy of the site: `node scripts/deploy-check.mjs check --base http://localhost:8787`.

**Required checks on `main`:** `App tests` and `Cloud tests` (branch protection). `Site quality`
is built to be required too. They are the stage 5 results, so they are present on every pull
request, also when their tests had nothing to do.

**What each part is:** the *app* is `src-tauri/`, `ui/` and the root package files. The *website*
is `cloud/`, `web/`, `design/`, `scripts/`, `data/` and the changelog. A change to `ci.yml` itself
runs everything.

## Beside the pipeline

| Workflow | File | What it does | Runs |
|---|---|---|---|
| Secret scan | `secret-scan.yml` | gitleaks over the full history and the current files | pull requests, pushes to main, Mondays |
| Dependency audit | `dependency-audit.yml` | `npm audit` for the four package folders, `cargo audit` for the app | pull requests, pushes to main, Mondays |
| CodeQL | `codeql.yml` | GitHub's code scanning for JavaScript/TypeScript, Rust, Python and the workflows | pull requests into dev, pushes to dev and main, Tuesdays |
| Dependabot auto-merge | `dependabot-automerge.yml` | Merges Dependabot's minor/patch groups into dev once every check passed | after CI and the security checks finish |
| Release on main | `release-on-main.yml` | Tags `v<build>` when a merge into main carries a new app build, runs the updater self-test and **Release**, then merges main back into dev ([RELEASE.md](RELEASE.md)) | every push to main |
| Release | `release.yml` | Builds, signs and publishes the desktop app | called by *Release on main*; a `v*` tag pushed by hand; or by hand as a test |
| Updater self-test | `updater-selftest.yml` | Proves the app's self-updater end to end with a local feed | before every app release (called by *Release on main*), when the updater's files change, by hand |
| Lighthouse | `lighthouse.yml` | Speed, accessibility and SEO scores; reports only | Mondays, or by hand |
| Cloudflare usage | `cloudflare-usage.yml` | Free-plan usage report; fails at 80% of a limit | every 6 hours |
| Labels | `labels.yml` | Keeps GitHub's labels the same as `.github/labels.json` and labels each pull request ([LABELS.md](LABELS.md)) | every pull request, and when the label file changes on dev |
| Wiki | `wiki.yml` | Copies `docs/wiki/` to the project wiki | pushes to dev that change `docs/wiki/` |
| Website | `website.yml` | Builds the site from any branch and keeps it as a download; deploys nothing | by hand |

## Where to see the results

- **On the pull request:** the checks list, and the **Quality report** comment (SonarQube Cloud's
  quality gate, the security / reliability / maintainability ratings, new issues, coverage and
  duplication on the changed code, and the totals of every test stage).
- **On the run's summary page** ("Details" on any CI check, then "Summary"): the same report, the
  Playwright tables, and the downloadable reports (`playwright-report`, `site-quality-report`).
- **SonarQube Cloud:** <https://sonarcloud.io/project/overview?id=mohamedmoheyeldin_poe2-filters>.
  Settings are in `sonar-project.properties`. Automatic Analysis must stay **off** there, because
  the scan runs here.
- **Security tab on GitHub:** CodeQL's and SonarQube Cloud's code scanning alerts.

## Rules every workflow follows

- **Actions are pinned to a full commit SHA**, with the version in a comment. Dependabot keeps
  them current.
- **Least permissions:** every workflow starts read-only; a job that must write (the release, the
  report comment, the auto-merge, code scanning uploads) asks for exactly that, at job level.
- **Secrets stay in one step.** Only the scan, the deploy, the release and the usage report read
  any, and never in a step that installs packages or runs tests.
- **Packages are installed exactly as locked** (`npm ci`, `cargo --locked`) and **without their
  install scripts** (`--ignore-scripts`). Tools run straight from `node_modules`, never through
  `npx`, so nothing is fetched at run time.
- **Every job has a time limit**, and a newer push to a pull request stops the older run. Runs on
  main that deploy are never stopped halfway.
- **Names are plain and stable.** A check's name is what branch protection and the auto-merge
  look for, so renaming one means updating `dependabot-automerge.yml` and the branch rules.

## Changing the pipeline

- A new check that depends on the tests goes into `ci.yml`, in the stage it belongs to, with
  `needs:` on the stage before it. A check that depends on nothing can be its own workflow.
- Add it to the Quality report (`scripts/quality-report.mjs`) if its result belongs there, and to
  the tables above.
- A new secret gets a row in [SECRETS.md](SECRETS.md).
