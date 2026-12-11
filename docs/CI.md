# The pipeline: what runs, when, and in what order

Everything GitHub runs for this repository, in one place. The files are in `.github/workflows/`.

## The short version

- **One pipeline, `CI`** (`ci.yml`), checks every pull request into `dev` and every push to `dev`
  and `main`, in stages. A stage starts only when the one before it passed, so a spelling mistake
  stops the run in seconds, not after fifteen minutes of tests.
- **One row per thing checked.** A pull request shows about ten rows. `App tests`, `Cloud tests`
  and `Site quality` do their own work; there are no extra "result" rows beside them. The secret
  scan is part of `Quick checks`.
- **Every commit is checked once.** A pull request into `dev` is checked by its own run. After
  the merge, the push to `dev` checks the merged result (only the parts that changed, plus what the
  coverage numbers need) and CodeQL scans it. The release pull request (`dev` into `main`) starts
  no run of its own: it shows the rows of `dev`'s newest push, which is the same commit, so no
  row appears twice.
- **The website deploys last**, on `main` only, after the tests, the accessibility checks and the
  end-to-end tests passed.
- A part with nothing to do passes at once: an app-only pull request doesn't run the website
  tests, and the other way around. The end-to-end tests run on every pull request.

## The CI pipeline

```mermaid
flowchart LR
  A[Quick checks<br>what changed, spelling, changelog,<br>release names, tokens, secrets] --> B([Cloud tests<br>web pages, then the Worker])
  A --> C[App tests on<br>Windows, macOS, Linux]
  C --> G([App tests])
  B --> D([Site quality<br>accessibility and keyboard,<br>then end-to-end])
  B & C --> S[SonarQube Cloud scan]
  D & S --> R[Quality report<br>comment on the pull request]
  B & D --> P[[Deploy the website<br>main only]]
```

| Stage | Check | What it does | Does its work when | About |
|---|---|---|---|---|
| 1 | Quick checks | Lists the changed files and decides which parts have work to do. Then US English spelling, changelog, release names match, design tokens built and pass contrast, and the secret scan (gitleaks over the full history and the current files) | always | 40 s |
| 2 | **Cloud tests** | Type checks, generated files are current, unit tests of the React pages, then the Worker tests in the Workers runtime, both with coverage | website changed, and every push to main or dev | 3 min |
| 2 | App tests on (system) | `cargo test` on Windows, macOS and Linux; on Linux through `cargo llvm-cov`, which also measures the Rust coverage for the scan. On main also the optimized build. A push to dev runs the Linux leg only (the pull request tested all three) | app changed, and every push to main or dev | 3 to 8 min |
| 2 | **App tests** | One row that stands for the three systems: passes when all of them passed or the app didn't change | always | 5 s |
| 3 | **Site quality** | One local copy of the site and one browser, two rounds: axe (WCAG A and AA) with keyboard-only flows, then the Playwright end-to-end tests of the main flows and the Worker's public routes | accessibility: website or `quality/` changed. End-to-end: every pull request, and a push that changed the site | 5 min |
| 3 | SonarQube Cloud scan | Sends the code and the coverage from stage 2 (Worker, web pages and the app's Rust code) to sonarcloud.io | always (skipped without the token) | 1 min |
| 4 | Quality report | One comment on the pull request, updated in place: quality gate, ratings, new issues, coverage, test totals | pull requests | 30 s |
| 5 | Deploy the website | D1 migrations, `wrangler deploy` to poe2filters.com, then the after-deploy check, which rolls back on failure | push to main that changed the website, or a `cloud-v*` tag | 3 to 5 min |

GitHub lists a job that had nothing to do as "skipped", so a pull request that doesn't touch the
app shows `App tests on` once as skipped, and every pull request shows `Deploy the website` as
skipped. Those two rows can't be hidden; everything else in the list did real work.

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

**Required checks on `main`:** `App tests` and `Cloud tests` (ruleset *Main Branch*). `Site
quality` is built to be required too. All three always report, also when their tests had nothing
to do, and they report "failed" (never "skipped", which GitHub would count as passed) when the
quick checks didn't pass. On the release pull request they are the rows of `dev`'s newest push.
One case leaves the release pull request without them: when `dev`'s newest commit is the
"Merge main into dev" that *Release on main* pushes after a release (GitHub starts no run for a
push made by a workflow). The next merge into `dev` brings them back; to get them without one,
start CI by hand on `dev` (Actions > CI > Run workflow > branch `dev`), which checks everything.
Don't require `Secret scan` or `Dependency audit` by name: the first is part of `Quick checks`
now, and the second only runs when a dependency changes.

**What each part is:** the *app* is `src-tauri/`, `ui/` and the root package files. The *website*
is `cloud/`, `web/`, `design/`, `scripts/`, `data/` and the changelog. A change to `ci.yml` itself
runs everything.

## Beside the pipeline

| Workflow | File | What it does | Runs |
|---|---|---|---|
| Secret scan | `secret-scan.yml` | gitleaks over the full history and the current files. The same two steps run inside CI's `Quick checks` for every pull request and push | Mondays, or by hand |
| Dependency audit | `dependency-audit.yml` | `npm audit` for the four package folders, `cargo audit` for the app | pull requests into dev that change a package or lock file, pushes to main, Mondays |
| CodeQL | `codeql.yml` | GitHub's code scanning for JavaScript/TypeScript, Rust, Python and the workflows. Not on pull requests: the SonarQube Cloud scan covers security there | after each merge into dev, pushes to main, Tuesdays |
| Dependabot auto-merge | `dependabot-automerge.yml` | Merges Dependabot's minor/patch groups into dev once every check passed | after CI (and the Dependency audit, when it ran) finishes |
| Release on main | `release-on-main.yml` | Tags `v<build>` when a merge into main carries a new app build, runs the updater self-test and **Release**, then merges main back into dev ([RELEASE.md](RELEASE.md)) | every push to main |
| Release | `release.yml` | Builds, signs and publishes the desktop app | called by *Release on main*; a `v*` tag pushed by hand; or by hand as a test |
| Updater self-test | `updater-selftest.yml` | Proves the app's self-updater end to end with a local feed | before every app release (called by *Release on main*), pull requests into dev that change the updater's files, by hand |
| Lighthouse | `lighthouse.yml` | Speed, accessibility and SEO scores; reports only | Mondays, or by hand |
| Cloudflare usage | `cloudflare-usage.yml` | Free-plan usage report; fails at 80% of a limit | every 6 hours (and pull requests into dev that change its own files) |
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
  dev and main are never stopped halfway.
- **Names are plain and stable.** A check's name is what branch protection and the auto-merge
  look for, so renaming one means updating `dependabot-automerge.yml` and the branch rules.

## Changing the pipeline

- A new check goes into `ci.yml` as a **step** of the job it belongs to, not as a new job: every
  job is one more row on every pull request. A new job needs a reason a step can't meet (another
  system, another permission, or minutes of work that should run side by side).
- A workflow of its own is for things that don't belong on every pull request: a schedule, a
  release, or a `paths:` filter so the row only appears when it has something to say. Give its
  `pull_request` trigger `branches: [dev]`, or it runs a second time on the release pull request.
- Add it to the Quality report (`scripts/quality-report.mjs`) if its result belongs there, and to
  the tables above.
- A new secret gets a row in [SECRETS.md](SECRETS.md).
