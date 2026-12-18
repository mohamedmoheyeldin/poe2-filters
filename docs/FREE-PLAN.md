# Staying on Cloudflare's free plan

> **Note (December 10, 2026):** publishing, publisher profiles, ratings, reports and top lists were retired. Mentions of them below are history. See [RETIRED-PUBLISHING.md](RETIRED-PUBLISHING.md).

The Workers Free plan allows **100,000 Worker requests a day** (it resets at midnight UTC). Requests
that Cloudflare answers from static files or from its cache, without running the Worker, are free
and unlimited. So the site is built to run the Worker only when it has to.

## What runs the Worker, and what doesn't

| A visitor does this | Worker requests |
|---|---|
| Opens the home page, /filters, /guide, /desktop, /console, /charts, /about, the editor | 0 |
| Loads scripts, styles, fonts, pictures | 0 |
| Sees the top lists, the default filter list, item pictures, the loot preview | 0 (once the data address is connected, below) |
| Searches or narrows the filter list | 1 per change |
| Opens a filter or creator page | 1 for the page, 1 or 2 for its data |
| Downloads a filter, or saves it to the game folder | 1 |
| Publishes, rates, reports, shares an editor link | 1 each |
| Desktop app checks its filters for updates | 1 per check, plus 1 per changed filter |

Before this work a home page visit cost 30 to 40 Worker requests.

## How

1. **Plain files skip the Worker.** `run_worker_first` in `cloud/wrangler.jsonc` lists what is
   served straight from the asset store with a `!`. Headers for those come from `cloud/public/_headers`.
2. **Pre-built pages.** `cloud/src/prerender.ts` plans and `cloud/scripts/prerender.mjs` writes one
   HTML file per page at build time, with the title, description and share cards the Worker would
   have written. `cloud/public/_redirects` answers each address with its file. The same script writes
   `/app/data/site.json` (features, update dates, app downloads). `node scripts/prerender.mjs --check`
   runs in CI and fails when `wrangler.jsonc`, `_redirects` or `_headers` are out of step.
3. **Public data as files.** A few API answers are the same for everyone: the top lists, the default
   filter list, the item pictures, the base's catalog and his base filters. After every scheduled run
   the queue copies them into the public bucket `poe2fu-public` (`cloud/src/publicdata.ts`). Pages read
   the file first (`cloud/src/shared/public-fetch.ts`) and ask the API only if that fails.
   `cloud/src/shared/mirror.ts` says which API paths have a file.

To add a page to the pre-built ones: give it an entry in `STATIC_PAGES` (`cloud/src/seo.ts`), add
`"!/your-page"` to `run_worker_first`, run `node scripts/prerender.mjs` in `cloud/` and commit.

## One-time setup of the data address

The public bucket only holds what the site already shows everyone. Nothing private goes in it.

1. **R2 > Create bucket** named `poe2fu-public` (it must exist before the Worker is deployed with
   the `PUBLIC_DATA` binding).
2. **R2 > poe2fu-public > Settings > Custom Domains > Add**: `data.poe2filters.com`.
3. **Same page > CORS Policy > Add**:
   ```json
   [{ "AllowedOrigins": ["https://poe2filters.com"], "AllowedMethods": ["GET", "HEAD"], "MaxAgeSeconds": 86400 }]
   ```
4. **poe2filters.com > Caching > Cache Rules > Create rule**: when Hostname equals
   `data.poe2filters.com`, "Eligible for cache", Edge TTL "Use cache-control header if present".
   Without it Cloudflare doesn't cache `.json` files, and every read would count as an R2 read
   (10 million a month are free).
5. Set `"DATA_ORIGIN": "https://data.poe2filters.com"` in `cloud/wrangler.jsonc`, run
   `node scripts/prerender.mjs` in `cloud/` (it adds the address to the pages' CSP), commit, deploy.

Check: `curl -sI -H "Origin: https://poe2filters.com" https://data.poe2filters.com/v1/charts.json`
shows `access-control-allow-origin` and, on the second try, `cf-cache-status: HIT`.

Until step 5 the pages use the API exactly as before, so the order is safe.

## If the limit is ever reached

Requests that need the Worker get an error from Cloudflare (429, or its page "error 1027") until
midnight UTC. Everything below keeps working, because none of it runs the Worker:

| What | Why it still works |
|---|---|
| Home page, /filters, /editor, /guide, /desktop, the translated pages | pre-built pages (`run_worker_first` "!" list) |
| The site's own filter pages (`/f/flt_p2f...`) | pre-built too |
| The default filter list, item pictures, catalog, base files | public data files on `data.poe2filters.com` |
| Filter downloads | `web/src/lib/downloads.ts` asks the Worker first (that counts the download) and falls back to the copy on the data address (`v1/text/<id>.filter`, written by the scheduled job) |
| Building your own filter on the home page or in the editor | done in the browser from the base files on the data address |
| Desktop app downloads and app updates | straight from GitHub releases |
| Filters already installed by the desktop app | the app keeps them as they are and tries again on its next check |

What stops until midnight UTC: search and narrowing on /filters, other filter pages, share links,
the desktop app's filter updates and Adaptive Filtering's new strictness files, and the scheduled
jobs (Cloudflare counts those too).

**What players see.** The first API answer that says "busy" (429, 502 to 504, 520 to 530, or a
Cloudflare HTML error page on an API address) shows one calm note at the top of every page
(`web/src/lib/busy.ts`, `BusyNote` in `web/src/components/site-shell.tsx`): the site is very busy,
downloads and filter pages still work, search is back in a little while. The desktop app says the
same in its status line and changes nothing on disk (`site_busy` in `src-tauri/src/site.rs`).

The Workers Paid plan ($5 a month, 10 million requests included) removes the daily limit within
minutes of switching, with no code change. Not switched on: the owner decides that.
Watch the count: Cloudflare dashboard > Workers & Pages > poe2-filter-updater-cloud > Metrics > Requests.

## Queue operations (10,000 a day)

Every queue message costs 3 operations (write, read, delete), and each retry one more. What sends them:

| Job | Messages |
| --- | --- |
| Public data copy (`cloud/src/publicdata.ts`) | 1 per half-hourly run (`api`), `bases` only until the current rules' base files are all copied, `texts` only when a listed filter changed and once a day. About 50 a day, roughly 150 operations. |
| New rules (`OWN_BASE_VERSION` bump, a release) | 2 per site filter (build, then finish): about 500 messages, 1,500 operations, queued once. |
| Daily price update | 7 tier checks, then 2 per filter whose tiers moved at that strictness. |
| Filters stuck behind (`checkUnbuilt`) | 1 per filter still behind after an hour. |

A rebuild queued twice is cheap: the build step sees a fresh staged copy (same rules, recipe and
prices, under 30 minutes old) and stops without queuing another finish. A typical day stays under
3,000 operations; a release day with a rules bump under 5,000.

