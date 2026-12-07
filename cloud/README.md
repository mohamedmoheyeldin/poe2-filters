# Cloud service (Cloudflare Worker)

One Worker serves the website (`public/`), the JSON API and OAuth (`src/routes/`), the 30-minute
NeverSink release check and the daily maintenance (cron), and the per-user sync jobs (queue
consumer). It's the only part of the project that talks to GGG.

Design and rules: [../docs/CLOUD_SYNC_SPEC.md](../docs/CLOUD_SYNC_SPEC.md). Secrets: [../docs/SECRETS.md](../docs/SECRETS.md).

## Layout

| Path | What |
|---|---|
| `wrangler.jsonc` | Worker config: assets, D1, R2, queue + DLQ, crons, rate limiter, `staging` env |
| `migrations/` | D1 schema |
| `public/` | Website: landing, dashboard, privacy, terms (plain HTML/CSS/JS, no build step) |
| `src/index.ts` | fetch / scheduled / queue entry points, security headers |
| `src/routes/` | `oauth.ts` (web + desktop loopback sign-in), `api.ts` (JSON API, device exchange) |
| `src/ggg/` | GGG client (User-Agent, errors), `ratelimit.ts` (the one throttle), OAuth + token refresh, item filters |
| `src/github/` | NeverSink release detection, catalog built from the repo tree |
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

## First deploy (staging)

Needs a Cloudflare account and `npx wrangler login` (once, on your PC).

1. Create the resources:
   ```sh
   cd cloud
   npx wrangler d1 create poe2fu-db-staging
   npx wrangler r2 bucket create poe2fu-filters-staging
   npx wrangler queues create poe2fu-sync-staging
   npx wrangler queues create poe2fu-sync-staging-dlq
   ```
2. Put the `database_id` printed by `d1 create` into `wrangler.jsonc` → `env.staging.d1_databases[0].database_id`.
3. Set the secrets (`TOKEN_KEY_V1`, `SESSION_PEPPER`, `GITHUB_TOKEN`, and `BETA_TESTERS` for the private beta), see [docs/SECRETS.md](../docs/SECRETS.md) §2.
4. Deploy: `npm run deploy:staging` (applies the migrations, then deploys).
5. Check `https://staging.poe2filters.com/api/health`.
   Within 30 minutes the release cron stores NeverSink's current filters and `latest_sha` shows up there.

Sign-in stays closed ("Cloud sync isn't open yet") until `GGG_CLIENT_ID` (in `vars`) and the
`GGG_CLIENT_SECRET` secret are set, after GGG approves the application.

Production is the same without `--env staging`, with the `poe2fu-db`, `poe2fu-filters` and `poe2fu-sync` names.

## Domains

`poe2filters.com` is the public address (`staging.poe2filters.com` for staging). `www.poe2filters.com`,
`poe2filtes.com` and `www.poe2filtes.com` are attached too and redirect to it (`ALIAS_HOSTS`).
All are `custom_domain` routes in `wrangler.jsonc`, so Cloudflare creates the DNS records and
certificates on deploy. Register `https://poe2filters.com/oauth/callback` (and the staging one) with GGG.
The desktop app has `https://poe2filters.com` built in.

## CI

`.github/workflows/cloud.yml`: tests on every push that touches `cloud/`. A push to `main` deploys
to staging, and a `cloud-v*` tag deploys to production. Deploys are skipped until the repo secrets
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` exist.

## Operating

- **Throughput:** the queue consumer runs one job at a time (`max_concurrency: 1`), with at least
  `GGG_MIN_GAP_MS` (1.5 s) between GGG calls. Raise these only after GGG confirms higher limits.
- **Filter cap:** `ACCOUNT_FILTER_CAP_DEFAULT` (10), or `meta.account_filter_cap` in D1 once measured.
- **Dead-letter queue** `poe2fu-sync-dlq`: users whose sync kept failing.
- **Logs:** one structured line per event (Workers Observability); tokens and codes are redacted.
- **Health:** `GET /api/health` → `{ ok, latest_sha }` for an uptime check.
