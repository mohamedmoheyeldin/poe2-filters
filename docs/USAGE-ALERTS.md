# Cloudflare free-plan usage alerts

poe2filters.com runs on Cloudflare's **Workers Free** plan. Every limit below resets on its own, but
while one is used up part of the site stops working. This page covers what warns you, and the
one-time setup.

## What Cloudflare warns you about by itself

| Limit | Built-in warning on the free plan |
| --- | --- |
| D1 rows read / written per day | An email **once the limit is already reached** (since 1 Sep 2026). No early warning. |
| Everything else (Worker requests, CPU, Queues, R2, storage) | None. Cloudflare's "Billable usage" notifications and budget alerts only exist for paid / pay-as-you-go accounts. |

So the site checks its own usage.

## What the site does (`cloud/src/ops/usage.ts`)

Every hour at :45 the Worker reads the whole account's usage from Cloudflare's GraphQL Analytics API
and emails you when a limit gets close:

| Limit (Workers Free) | Resets | What breaks when it's used up |
| --- | --- | --- |
| Worker requests: 100,000 / day | midnight UTC | Pages and the API show error 1027. Plain files (pictures, scripts, fonts) keep working. |
| D1 rows read: 5,000,000 / day | midnight UTC | Database reads fail. |
| D1 rows written: 100,000 / day | midnight UTC | Publishing, ratings and download counts stop saving. |
| Queue operations: 10,000 / day | midnight UTC | Background jobs can't be queued. |
| R2 Class A (writes, lists): 1,000,000 / month | monthly | Charged above this, or failing without a card. |
| R2 Class B (reads): 10,000,000 / month | monthly | Same. |
| R2 storage: 10 GB | | Charged above this. |
| D1 database size: 500 MB each, 5 GB total | | New rows stop saving. |
| Worker runs stopped for too much CPU (10 ms each) | | Not a quota: 100+ in a day means something got too heavy. |

You get an email:

- **On pace**: after a quarter of the day (a fifth of the month), if usage so far would pass the limit by the reset.
  Queue operations and D1 rows written come in bursts (a release or the daily price update rebuilds
  the filters at once), so for those two it waits for half the day: one morning burst times four
  is not a real forecast.
- **At 80%.**
- **When a limit is reached.**

Each level emails at most once per day (once per month for monthly limits and storage), so a busy
day sends two or three emails, not one an hour. The first time it works you get a "usage alerts are
on" email with today's numbers. If it can't read Cloudflare's numbers at all (expired token), it
emails you once a day about that too, so silence always means "fine".

The emails come from `alerts@poe2filters.com` through Email Routing. Sending to a verified
destination address is free on the free plan.

## One-time setup (the owner, about 5 minutes)

Both the alert email and the GitHub report stay off until the secrets below exist. Nothing in the
code needs changing.

1. **Check the email address is verified.** Compute > Email Service > Email Routing > Destination
   addresses. The inbox `contact@poe2filters.com` forwards to should say **Verified**. That's the
   address the alerts go to.
2. **Make one read-only token.** Manage Account > Account API Tokens > Create Token > Custom token.
   Name: `poe2filters usage read-only`. Permissions: **Account > Account Analytics > Read**
   (nothing else). Create it and select **Copy**. It is separate from the deploy token on purpose:
   the Worker keeps a copy, and a token stored in the live site should only be able to read.
3. **Store it, and the two other values.** PowerShell, inside `cloud/`, with the token still copied:

   ```powershell
   Get-Clipboard | gh secret set CF_ANALYTICS_TOKEN --repo mohamedmoheyeldin/poe2filters.com
   Get-Clipboard | npx wrangler secret put CF_ANALYTICS_TOKEN
   npx wrangler secret put CF_ACCOUNT_ID    # the 32-character account ID (same as the GitHub secret)
   npx wrangler secret put ALERT_EMAIL_TO   # the verified address from step 1
   ```

   Or by hand: GitHub > Settings > Secrets and variables > Actions > New repository secret
   (`CF_ANALYTICS_TOKEN`), and Workers & Pages > `poe2-filter-updater-cloud` > Settings > Variables
   and Secrets > Add, type **Secret** (`CF_ACCOUNT_ID`, `CF_ANALYTICS_TOKEN`, `ALERT_EMAIL_TO`), then
   **Deploy**. The GitHub report reuses the existing `CLOUDFLARE_ACCOUNT_ID` repository secret.

The alerts run on the live site once this code is on `main`. Within an hour of both (code live and
secrets set), the "usage alerts are on" email arrives. If it doesn't, Workers & Pages >
`poe2-filter-updater-cloud` > Observability, search for `usage_`: `usage_checked` shows the numbers
it read, `usage_email_failed` shows why an email didn't go out.

## The GitHub report (`.github/workflows/cloudflare-usage.yml`)

Every 6 hours GitHub reads the same numbers with the same token and writes a report on the run's
page (Actions > Cloudflare usage > a run > **Summary**):

- every free-plan limit above, used and share, with the same "on pace / 80% / reached" levels;
- visitors from Web Analytics: visits and page views per day for a week, and for the last 24 hours
  the top pages, where visitors came from, and countries;
- each Worker's requests, errors, error rate and CPU time (p50 and p99), and runs that didn't succeed.

The run **fails, and GitHub emails you**, when a limit is at 80% or more, or when one of the usage
queries the hourly alert email depends on stops working (expired token, Cloudflare API change), so
the alerts can never go quiet without you hearing about it. "On pace" and a Worker error rate over
2% show as yellow warnings without failing. It also runs once whenever the report's code changes on
`dev` or `main`, and any time from Actions > Cloudflare usage > **Run workflow**.

Run it on your PC: `$env:CF_ANALYTICS_TOKEN = Get-Clipboard; $env:CF_ACCOUNT_ID = "<id>"; node scripts/usage-report.mjs` inside `cloud/`.

## If you get an alert

- **Worker requests**: the site's own share is cut in `cloud/wrangler.jsonc` (`run_worker_first`
  sends plain files straight from the asset store). If this keeps happening, Workers Paid ($5 a month,
  Workers & Pages > Plans) lifts every daily limit to 10 million requests a month.
- **D1 rows read**: usually one query scanning a whole table. Storage & databases > D1 >
  `poe2fu-db` > Metrics > Queries lists the most expensive ones.
- **R2 storage**: lower how many old releases are kept (`pruneReleases`).
