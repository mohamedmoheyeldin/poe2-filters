# Site quality checks

Speed, accessibility and keyboard checks for poe2filters.com, run against a local copy of the
site. Nothing here deploys, needs a secret, or sends data anywhere.

| Check | What it does | File |
|---|---|---|
| Accessibility | axe (WCAG 2.0, 2.1 and 2.2, levels A and AA) on every page in `pages.json`, on a desktop and a phone screen. Also: the right `lang`, one `h1`, a title, alt text on every image, no errors in the console, hreflang for all six languages, no `keywords` meta tag. | `tests/a11y.spec.ts` |
| Keyboard | The main flows with the keyboard only: skip link, pick a filter, preview it, download it, and the editor's Simple mode (look, strictness and class, save). Every stop must show where the focus is. | `tests/keyboard.spec.ts` |
| Lighthouse | Performance, accessibility, best practices and SEO for the same pages, with phone and desktop settings. In CI it runs weekly and on demand and only reports (workflow "Lighthouse"); it never blocks a pull request. On your PC a score under its budget fails. | `lighthouse.mjs`, `budgets.json` |

On GitHub this is the **Site quality** check (`.github/workflows/site-quality.yml`). It runs on
every pull request that touches the website.

## Run it on your PC

```
cd cloud   && npm ci && node scripts/build-editor.mjs     # build the site
cd ../quality && npm ci && npx playwright install chromium
node local-site.mjs                                       # terminal 1: the local site, http://localhost:8788
npm test                                                  # terminal 2: accessibility + keyboard
node lighthouse.mjs                                       # terminal 2: Lighthouse against the budgets
```

`node lighthouse.mjs --only home,filters --device mobile` runs a part. Full reports land in
`quality/reports/` (open the `.html` files).

## Pages

`pages.json` lists them: home, filters, one filter page, editor, desktop app, what's new (the
app's changelog), guide, Adaptive Filtering and about in English, plus home, desktop, guide and Adaptive Filtering
in German and home in Korean. Add a page there and all three checks pick it up; then run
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

## What is left out on purpose

- The loot labels in the preview (`.lp2-label`) are not checked by axe: they copy the game's own
  colors and label sizes.
- Failed requests to `/api/icons` and `/api/prices`, the data mirror and Cloudflare Web Analytics
  are ignored: a local copy doesn't have that outside data.
