# Cloudflare Setup — Structure, Resources, Deploy

Everything cloud runs in **one Cloudflare Worker** that serves the website, the API and the background sync. Claude Code writes the code and config. You only create the account, connect the domain, and paste the secrets.

## 1. Architecture

```
            Browser / phone                   Desktop app (Win/Mac/Linux)
                  │                                   │  (device token, HTTPS)
                  ▼                                   ▼
        ┌─────────────────────────── https://<DOMAIN> ───────────────────────────┐
        │  Cloudflare Worker "<app>-cloud"                                       │
        │   • Static assets  → website (/, /dashboard, /privacy, /terms)          │
        │   • fetch handler  → /oauth/*, /api/*                                   │
        │   • cron triggers  → */30 min release check · daily maintenance         │
        │   • queue consumer → per-user sync jobs (throttled)                     │
        │                                                                         │
        │  Bindings:  D1 "<app>-db"   R2 "<app>-filters"   Queue "<app>-sync"     │
        │             Rate-limit binding · Secrets (client secret, keys)          │
        └──────────────┬──────────────────────────────┬──────────────────────────┘
                       │                              │
            api.github.com / raw.githubusercontent.com    pathofexile.com OAuth + api.pathofexile.com
               (NeverSink releases)                         (only place GGG is called)
```

Why Cloudflare (not GitHub Pages): the OAuth callback must land on the server that holds the client secret, and the sync must run while users' PCs are off. GitHub Pages is static-only. Putting the site in the same Worker keeps one domain, one deploy, and no CORS.

## 2. What you need (one-time)

1. **Cloudflare account** (free) at dash.cloudflare.com.
2. **A domain on Cloudflare DNS.** Pick one:
   - A subdomain of a domain already on Cloudflare, e.g. `filters.mohamedmoheyeldin.com` (only works if that domain's DNS is managed by Cloudflare), **or**
   - A new dedicated domain for the product (buy it through Cloudflare Registrar, roughly $10/yr). This looks more trustworthy to players and to GGG.
   The GGG redirect URI will be `https://<DOMAIN>/oauth/callback`. **Decide the domain before emailing GGG**, because the URI is part of the registration.
3. **GitHub fine-grained token** (read-only, public repos) for a higher GitHub API limit.
4. Node.js LTS + `npx wrangler login` on your PC (Claude Code runs the commands).

## 3. Resources (Claude Code creates these with wrangler)

```bash
cd cloud
npx wrangler d1 create <app>-db
npx wrangler r2 bucket create <app>-filters
npx wrangler queues create <app>-sync
npx wrangler queues create <app>-sync-dlq      # dead-letter queue
npx wrangler d1 migrations apply <app>-db --remote
```
Create a `staging` set too (`<app>-db-staging`, etc.) and use it until launch.

## 4. `wrangler.jsonc` template

```jsonc
{
  "name": "<app>-cloud",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": { "directory": "./public", "binding": "ASSETS", "not_found_handling": "single-page-application", "run_worker_first": ["/api/*", "/oauth/*"] },
  "routes": [{ "pattern": "<DOMAIN>", "custom_domain": true }],
  "observability": { "enabled": true },

  "d1_databases": [{ "binding": "DB", "database_name": "<app>-db", "database_id": "<from d1 create>", "migrations_dir": "migrations" }],
  "r2_buckets":   [{ "binding": "FILTERS", "bucket_name": "<app>-filters" }],
  "queues": {
    "producers": [{ "binding": "SYNC_QUEUE", "queue": "<app>-sync" }],
    "consumers": [{ "queue": "<app>-sync", "max_batch_size": 1, "max_concurrency": 1, "max_retries": 5, "dead_letter_queue": "<app>-sync-dlq" }]
  },
  "triggers": { "crons": ["*/30 * * * *", "17 4 * * *"] },
  "ratelimits": [{ "name": "API_LIMITER", "namespace_id": "1001", "simple": { "limit": 60, "period": 60 } }],

  "vars": {
    "APP_NAME": "<AppName>",
    "APP_VERSION": "1.0.0",
    "PUBLIC_ORIGIN": "https://<DOMAIN>",
    "GGG_CLIENT_ID": "<from GGG>",
    "GGG_CONTACT": "<your email>",
    "NEVERSINK_REPO": "NeverSinkDev/NeverSink-Filter-for-PoE2",
    "GGG_MIN_GAP_MS": "1500",
    "ACCOUNT_FILTER_CAP_DEFAULT": "10",
    "TOKEN_KEY_CURRENT": "1"
  },
  "env": { "staging": { /* same shape, staging resource names, staging domain */ } }
}
```
Claude Code should check every key above against the current Cloudflare docs when building. Wrangler options change over time.

## 5. Secrets (you paste these; never commit them)

```bash
npx wrangler secret put GGG_CLIENT_SECRET     # from GGG, after approval
npx wrangler secret put TOKEN_KEY_V1          # 32 random bytes, base64:  openssl rand -base64 32
npx wrangler secret put SESSION_PEPPER        # 32 random bytes, base64
npx wrangler secret put GITHUB_TOKEN          # fine-grained, read-only
```
Key rotation: add `TOKEN_KEY_V2` and set `TOKEN_KEY_CURRENT=2`. Old rows still decrypt with V1 and are re-sealed with V2 on their next refresh.

## 6. Deploy & CI

- `npm run build` (website → `public/`), then `npx wrangler deploy` (prod) or `npx wrangler deploy --env staging`.
- GitHub Actions: on push to `main` → tests → deploy staging; on a tag `cloud-v*` → deploy prod. Repo secrets: `CLOUDFLARE_API_TOKEN` (scoped to Workers, D1, R2, Queues on this account) and `CLOUDFLARE_ACCOUNT_ID`.
- Run D1 migrations in CI before deploy.

## 7. Monitoring

- Workers Observability (logs + metrics) is on in config. Log one structured line per sync job, with no tokens.
- Watch the DLQ: messages there mean a user's sync failed repeatedly.
- `/api/health` returns ok + latest SHA, for an uptime check (Cloudflare Health Checks or any free pinger).
- Alerts (optional): a daily summary of users synced, failures, 429s and backoff time.

## 8. Cost expectations (check current pricing before launch)

- **Small scale (hundreds to low thousands of users):** likely fits the Workers Free plan, but check the free limits on Queues, D1 and cron at build time.
- **Larger scale:** Workers Paid (about $5/month base) plus usage. Requests, D1 rows, R2 storage (filters are tiny and stored once per version, not per user) and queue operations all scale cheaply. Expect single to low double digits of dollars per month even at large user counts, because work only happens when NeverSink releases.
- **The real ceiling isn't Cloudflare.** It's GGG's rate limits on item-filter updates. At large scale you need GGG to raise your client's limits (see GGG_COMMUNICATION.md).

## 9. Environments & domains

| Env | Domain | GGG redirect URI |
|---|---|---|
| staging | `staging.<DOMAIN>` (or a `*.workers.dev` URL for mock-only work) | `https://staging.<DOMAIN>/oauth/callback` (ask GGG to register both URIs) |
| prod | `<DOMAIN>` | `https://<DOMAIN>/oauth/callback` |
