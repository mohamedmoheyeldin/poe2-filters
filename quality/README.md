# Site quality checks and end-to-end tests

Speed, accessibility, keyboard and end-to-end (UI and API) checks for poe2filters.com, run against
a local copy of the site. Nothing here deploys, needs a secret, or sends data anywhere.

| Check | What it does | File |
|---|---|---|
| Accessibility | axe (WCAG 2.0, 2.1 and 2.2, levels A and AA) on every page in `pages.json`, on a desktop and a phone screen. Also: the right `lang`, one `h1`, a title, alt text on every image, no errors in the console, hreflang for all six languages, no `keywords` meta tag. | `tests/a11y.spec.ts` |
| Keyboard | The main flows with the keyboard only: skip link, pick a filter, preview it, download it, and the editor's Simple mode (look, strictness and class, save). Every stop must show where the focus is. | `tests/keyboard.spec.ts` |
| End-to-end: UI | What a player does, in a real browser, on a desktop and a phone screen: home and its loot preview, Filters (search, Look picker, pick a look, download), a filter page, the editor (first visit's questions, preview, Simple mode download), the Desktop app page, German and the language picker, page not found. Checks that things work, not how they look: no picture comparisons. | `tests/e2e/ui.spec.ts` |
| End-to-end: API | The Worker's public routes, asked directly: health, the filter list (pages, strictness, search), one filter (details, text, versions, download), main filters for the desktop app, the catalog, the changes feed, closed routes (account, admin, retired publishing), the rate limit, robots.txt, the sitemap, the changelog feed, old addresses, security headers, real 404s. | `tests/e2e/api.spec.ts` |
| Lighthouse | Performance, accessibility, best practices and SEO for the same pages, with phone and desktop settings. In CI it runs weekly and on demand and only reports (workflow "Lighthouse"); it never blocks a pull request. On your PC a score under its budget fails. | `lighthouse.mjs`, `budgets.json` |

On GitHub both are part of the one pipeline (`.github/workflows/ci.yml`, described in
[docs/CI.md](../docs/CI.md)). After the website tests, the check **Site quality** starts one
local site and one browser and runs two rounds:

- **Accessibility and keyboard**, on every pull request that touches the website.
- **End-to-end tests (UI and API)**, the two end-to-end files, on every pull request, whatever
  it changes.

Both show a short table of the results on the run's summary page (the check's "Details" link, then
"Summary"; written by `summary-reporter.ts`): totals, one row per group of tests, and the error of
every test that failed. The full report with every step is the `playwright-report` file at the
bottom of that page (download, unzip, open `index.html`), kept for 14 days.

## Run it on your PC

```
cd cloud   && npm ci && node scripts/build-editor.mjs     # build the site
cd ../quality && npm ci && npx playwright install chromium
node local-site.mjs                                       # terminal 1: the local site, http://localhost:8788
npm test                                                  # terminal 2: everything (accessibility, keyboard, end-to-end)
npm run test:e2e                                          # terminal 2: only the end-to-end tests (test:ui, test:api for one half)
npm run test:quality                                      # terminal 2: only accessibility + keyboard
node lighthouse.mjs                                       # terminal 2: Lighthouse against the budgets
```

`node lighthouse.mjs --only home,filters --device mobile` runs a part. Full reports land in
`quality/reports/` (open the `.html` files).

## Pages

`pages.json` lists them: home, filters, one filter page, editor, desktop app, what's new (the
app's changelog), guide, Adaptive Filtering and about in English, plus home, desktop, guide and Adaptive Filtering
in German and home in Korean. Add a page there and the accessibility and Lighthouse checks pick it up; then run
`node lighthouse.mjs --only "<name>" --update` to give it a budget.

## Budgets

`budgets.json` holds one row per page and device. Each number is the score the page had when the
budget was last set, minus 8 points for performance (it moves a little between runs) and minus
nothing for the other three.

- A page got better: `node lighthouse.mjs --update`, commit `budgets.json`. Budgets only go up.
- A page must get worse for a good reason: lower that one number by hand and write why in
  `docs/DECISIONS.md`.

Scores from a local copy are a little different from the live site (no Cloudflare compression,
HTTP/2 or caching in front). They are for catching a change that makes a page worse, not for
bragging.

## Writing an end-to-end test

- Import `test` and `expect` from `tests/e2e/fixtures.ts`, not from Playwright: every test then
  counts as its own visitor, so the API's limit of 60 requests a minute never mixes tests up.
- Find things the way a player does (a button's name, a heading), and check what happened (the
  address, a pressed button, the downloaded file's text). No picture comparisons and no fixed
  waits.
- The editor asks a first-time visitor three questions; `openEditor` in `ui.spec.ts` skips them.

## What is left out on purpose

- The loot labels in the preview (`.lp2-label`) are not checked by axe: they copy the game's own
  colors and label sizes.
- Failed requests to `/api/icons` and `/api/prices`, the data mirror and Cloudflare Web Analytics
  are ignored: a local copy doesn't have that outside data.
