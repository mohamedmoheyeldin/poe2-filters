# Cloud service (Cloudflare Worker)

One Worker serves the website (`public/`), the JSON API and OAuth (`src/routes/`), the 30-minute
version of the rules check and the daily maintenance (cron), and the per-user sync jobs (queue
consumer). It's the only part of the project that talks to GGG.

Design and rules: [../docs/CLOUD_SYNC_SPEC.md](../docs/CLOUD_SYNC_SPEC.md). Secrets: [../docs/SECRETS.md](../docs/SECRETS.md).

## Layout

| Path | What |
|---|---|
| `wrangler.jsonc` | Worker config: assets, D1, R2, queue + DLQ, crons, rate limiters |
| `migrations/` | D1 schema |
| `public/` | Website: landing, dashboard, privacy, terms (plain HTML/CSS/JS, no build step) |
| `src/index.ts` | fetch / scheduled / queue entry points, security headers |
| `src/routes/` | `oauth.ts` (web + desktop loopback sign-in), `api.ts` (JSON API, device exchange) |
| `src/ggg/` | GGG client (User-Agent, errors), `ratelimit.ts` (the one throttle), OAuth + token refresh, item filters |
| `src/github/` | version of the rules detection, catalog built from the repo tree |
| `src/sync/` | `reconcile.ts` (what to do per filter), `job.ts` (one user's sync), `scheduler.ts` (crons) |
| `src/crypto/` | AES-GCM token sealing (key versions), token hashing, PKCE |
| `test/` | Vitest in the Workers runtime, with a mock GGG and a mock GitHub |

## Develop and test

```sh
cd cloud
npm ci
npm test            # 81 tests, incl. the spec §13 acceptance criteria
npm run typecheck
npm run dev         # local Worker at http://localhost:8787 (local D1/R2/queue)
```

For `npm run dev`, apply the schema to the local database once: `npx wrangler d1 migrations apply DB --local`.
Local secrets go in `cloud/.dev.vars` (git-ignored), e.g. `TOKEN_KEY_V1=...`, `SESSION_PEPPER=...`.

The test setup uses `@cloudflare/vitest-plugin` (the successor of `@cloudflare/vitest-pool-workers`).
All outbound HTTP goes through `deps.fetch`, so tests run against the mocks with a fake clock.

## Deploy

Everything lives on one site, **https://poe2filters.com** (Cloudflare account "GamzoTop"):
D1 `poe2fu-db`, R2 `poe2fu-filters`, queues `poe2fu-sync` + `poe2fu-sync-dlq`.

- **Automatic:** every push to `main` that touches `cloud/` runs the tests and, if they pass,
  applies the D1 migrations and deploys (the last stage of `.github/workflows/ci.yml`).
- **By hand:** `npm run deploy` (migrations, then deploy). Needs `npx wrangler login`.
- Check `https://poe2filters.com/api/health` → `{ ok, latest_sha }`.

**Demo mode** (`GGG_DEMO = "on"` in `wrangler.jsonc`, the setting until GGG approves the app):
"Connect Path of Exile" goes to a clearly labeled practice sign-in, and all GGG calls go to a
simulated GGG API inside the Worker (`src/demo/ggg.ts`). Everything else is the real code. When
GGG approves: set `GGG_DEMO` to `"off"`, put the client ID in `GGG_CLIENT_ID`, run
`npx wrangler secret put GGG_CLIENT_SECRET`, and push.

## Domains

`poe2filters.com` is the public address. `www.poe2filters.com` is attached too and
redirects to it (`ALIAS_HOSTS`). Both are `custom_domain` routes in `wrangler.jsonc`, so Cloudflare creates the DNS records and
certificates on deploy. Register `https://poe2filters.com/oauth/callback` with GGG.
The desktop app has `https://poe2filters.com` built in.

## CI

`.github/workflows/ci.yml` (see `docs/CI.md`): tests on every pull request that touches `cloud/`; on `main` (or a
`cloud-v*` tag) it then deploys to poe2filters.com. Deploys need the repo secrets
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Operating

- **Throughput:** the queue consumer runs one job at a time (`max_concurrency: 1`), with at least
  `GGG_MIN_GAP_MS` (1.5 s) between GGG calls. Raise these only after GGG confirms higher limits.
- **Filter cap:** `ACCOUNT_FILTER_CAP_DEFAULT` (10), or `meta.account_filter_cap` in D1 once measured.
- **Dead-letter queue** `poe2fu-sync-dlq`: users whose sync kept failing.
- **Logs:** one structured line per event (Workers Observability); tokens and codes are redacted.
- **Health:** `GET /api/health` → `{ ok, latest_sha }` for an uptime check.
