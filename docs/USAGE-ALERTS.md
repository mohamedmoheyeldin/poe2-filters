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
- **At 80%.**
- **When a limit is reached.**

Each level emails at most once per day (once per month for monthly limits and storage), so a busy
day sends two or three emails, not one an hour. The first time it works you get a "usage alerts are
on" email with today's numbers. If it can't read Cloudflare's numbers at all (expired token), it
emails you once a day about that too, so silence always means "fine".

The emails come from `alerts@poe2filters.com` through Email Routing. Sending to a verified
destination address is free on the free plan.

## One-time setup (Eldin, Cloudflare dashboard, about 5 minutes)

Alerts stay off until these three secrets exist. Nothing else in the code needs changing.

1. **Check the email address is verified.** Compute > Email Service > Email Routing > Destination
   addresses. The inbox `contact@poe2filters.com` forwards to should say **Verified**. That's the
   address the alerts go to.
2. **Make a read-only analytics token.** Manage Account > Account API Tokens > Create Token >
   Custom token. Name: `poe2filters usage alerts`. Permissions: **Account > Account Analytics > Read**
   (nothing else). Create it and copy the token.
3. **Add three secrets to the Worker.** Workers & Pages > `poe2-filter-updater-cloud` > Settings >
   Variables and Secrets > Add, type **Secret** for each:
   - `CF_ACCOUNT_ID`: the 32-character ID from your dashboard address bar
     (`dash.cloudflare.com/<this part>/...`) or Account home > Account details.
   - `CF_ANALYTICS_TOKEN`: the token from step 2.
   - `ALERT_EMAIL_TO`: the verified address from step 1.

   Select **Deploy** after adding them.

Or from `cloud/` on your PC: `npx wrangler secret put CF_ACCOUNT_ID`, then the same for
`CF_ANALYTICS_TOKEN` and `ALERT_EMAIL_TO`.

The alerts run on the live site once this code is on `main`. Within an hour of both (code live and
secrets set), the "usage alerts are on" email arrives. If it doesn't, Workers & Pages >
`poe2-filter-updater-cloud` > Observability, search for `usage_`: `usage_checked` shows the numbers
it read, `usage_email_failed` shows why an email didn't go out.

## If you get an alert

- **Worker requests**: the site's own share is cut in `cloud/wrangler.jsonc` (`run_worker_first`
  sends plain files straight from the asset store). If this keeps happening, Workers Paid ($5 a month,
  Workers & Pages > Plans) lifts every daily limit to 10 million requests a month.
- **D1 rows read**: usually one query scanning a whole table. Storage & databases > D1 >
  `poe2fu-db` > Metrics > Queries lists the most expensive ones.
- **R2 storage**: lower how many old releases are kept (`pruneReleases`).
