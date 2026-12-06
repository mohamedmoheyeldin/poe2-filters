# Cloud Sync — Product & Technical Spec (v3, server model)

Product: **<AppName>**, NeverSink PoE2 filter updater with free cloud sync
Existing app: `C:\Projects\poe2-filter-updater` (Windows) · `/home/eldin/Projects/poe2-filter-updater` (Linux) · runs on Windows, macOS and Linux
Cloud: one Cloudflare Worker (website + API + background sync) at `https://<DOMAIN>`

---

## 1. What we're building

The desktop app already downloads the original NeverSink PoE2 filters (`NeverSinkDev/NeverSink-Filter-for-PoE2`) whenever they update and copies them to the local game folder. We're adding **cloud sync**: users connect their Path of Exile account once, pick which filters they want, and a Cloudflare service keeps those filters updated **on their PoE account** whenever NeverSink releases a new version. That makes the filters work on PC, Xbox and PlayStation, even when the user's computer is off. This is the same model another tool uses, but free.

Three parts:
| Part | Who uses it | Talks to GGG? |
|---|---|---|
| **Desktop app** (existing; extended) | PC players | **No.** Talks only to our cloud API |
| **Website** (new; served by the Worker) | Everyone, including console players with no PC app | No (the browser only goes through GGG's login page) |
| **Cloud service** (new; same Worker + cron + queue) | Runs by itself | **Yes, the only component that calls GGG** |

Why everything goes through the cloud:
- GGG only gives long logins (28-day access / 90-day refresh tokens) to **confidential clients**, which need a server to hold the secret.
- GGG's guidelines: **one product per registered application**, no credentials in code or in distributed binaries, and desktop executables must use public clients. Routing everything through our server means a single registration, no secret ever ships, and one place controls rate limits.
- GGG states websites are the safest and preferred kind of application.

## 2. Hard rules (apply to every component)

1. **Official OAuth only.** Never handle PoE passwords, never use `POESESSID`, and only use documented endpoints.
2. **One account filter per selected filter, forever.** Store its ID and update that ID. Adopt a same-name filter before creating a new one. The API has **no delete**.
3. **Never set `public: true`.** It can't be undone.
4. **Call GGG only when there's work:** a new NeverSink version, a missing filter, a changed selection, or a user's "Sync now" (rate-limited). No periodic polling of GGG.
5. **Avoid 4xx responses.** GGG restricts apps that make too many invalid requests, and 401 and 429 count. Check token expiry *before* calling, never retry blindly, and honor `Retry-After`.
6. **Tokens:** encrypted at rest (AES-GCM, key in a Worker secret), never logged, and never sent to the browser or desktop app.
7. **Mandatory User-Agent** on every GGG request: `OAuth <clientId>/<version> (contact: <email>)`.
8. **Third-party notice**, visible on the website footer, the app's About screen and the README:
   `This product isn't affiliated with or endorsed by Grinding Gear Games in any way.`
9. **Free.** No paywall, and no commercial use of GGG's IP.
10. **Local sync never depends on the cloud.**

## 3. GGG API reference (verified Dec 2026)

Docs: https://www.pathofexile.com/developer/docs · API base `https://api.pathofexile.com` · OAuth base `https://www.pathofexile.com/oauth/`

**OAuth (confidential client, Authorization Code + PKCE):**
- Authorize: `GET https://www.pathofexile.com/oauth/authorize?client_id&response_type=code&scope=account:profile account:item_filter&state&redirect_uri=https://<DOMAIN>/oauth/callback&code_challenge&code_challenge_method=S256`
- Token: `POST https://www.pathofexile.com/oauth/token` (form-encoded), with `client_id`, `client_secret`, `grant_type=authorization_code`, `code`, `redirect_uri`, `scope`, `code_verifier`. **Codes expire in 30 s.**
- Refresh: `grant_type=refresh_token&refresh_token=…`. It returns a **new** refresh token, and **the old one dies immediately**. The new one **inherits the original expiry** (never extended).
- Lifetimes: access **28 days**, refresh **90 days** → every user must re-connect at most every 90 days. Unavoidable; design for it (§7).
- The redirect must be HTTPS on a domain we control (no localhost/IP).

**Endpoints:**
| | Call | Notes |
|---|---|---|
| Profile | `GET /profile` | `uuid` (stable account key), `name` |
| List filters | `GET /item-filter` | metadata only |
| Get filter | `GET /item-filter/<id>` | text + `validation {valid, version, validated}` |
| Create | `POST /item-filter?validate=true` | `{filter_name, realm:"poe2", description, version, type:"Normal", public:false, filter}` |
| Update | `POST /item-filter/<id>?validate=true` | **partial**; normal sync sends `{filter, version}`, plus `filter_name` only on rename |
| Delete | — | **none** |

**Responses:** `202` = accepted but processing pending (treat as success-pending, verify next run) · `401` expired/revoked · `403` scope · `404` gone · `429` + `Retry-After` · `5xx` back off. Error bodies are `{error:{code,message}}`; branch on `code`, never on `message`.

**Rate limits:** dynamic, unpublished. Parse `X-Rate-Limit-Policy`, `X-Rate-Limit-Rules`, `X-Rate-Limit-<rule>` (`hits:period:restrict`, comma-separated) and `X-Rate-Limit-<rule>-State` (`current:period:activeRestrict`) on **every** response, and throttle globally (§6.4). Frequent violations can get the app revoked.

## 4. Repository layout (monorepo)

Keep the existing app where it is. Add:
```
poe2-filter-updater/
├─ <existing desktop app files>
├─ cloud/                       # Cloudflare Worker: website + API + sync
│  ├─ wrangler.jsonc
│  ├─ package.json, tsconfig.json
│  ├─ migrations/               # D1 SQL migrations (0001_init.sql …)
│  ├─ public/                   # static website (built assets)
│  ├─ web/                      # website source (lightweight: Vite + TS, no heavy framework)
│  ├─ src/
│  │  ├─ index.ts               # fetch / scheduled / queue handlers, router
│  │  ├─ routes/                # oauth.ts, api.ts, device.ts
│  │  ├─ ggg/                   # client.ts (UA, errors), ratelimit.ts, filters.ts, oauth.ts
│  │  ├─ github/                # release detection + catalog build
│  │  ├─ sync/                  # reconcile.ts, job.ts, scheduler.ts
│  │  ├─ db/                    # queries, types
│  │  ├─ crypto/                # AES-GCM token sealing, session signing
│  │  └─ util/
│  ├─ test/                     # vitest + @cloudflare/vitest-pool-workers; mock GGG + mock GitHub
│  └─ README.md                 # deploy steps (see CLOUDFLARE_SETUP.md)
└─ docs/
   ├─ CLOUD_SYNC_SPEC.md (this)
   ├─ CLOUDFLARE_SETUP.md
   ├─ GGG_COMMUNICATION.md
   └─ api-notes.md              # filled in during real-account testing
```

## 5. Data model (Cloudflare D1)

```sql
-- migrations/0001_init.sql
CREATE TABLE users (
  account_uuid      TEXT PRIMARY KEY,           -- from GET /profile
  account_name      TEXT NOT NULL,
  auto_update       INTEGER NOT NULL DEFAULT 1, -- "Keep my account updated"
  status            TEXT NOT NULL DEFAULT 'active', -- active | expiring | needs_reconnect | disabled
  signin_expires_at INTEGER NOT NULL,           -- refresh-token expiry (unix s)
  created_at        INTEGER NOT NULL,
  last_seen_at      INTEGER,
  last_sync_at      INTEGER,
  last_sync_result  TEXT
);
CREATE TABLE tokens (
  account_uuid       TEXT PRIMARY KEY REFERENCES users(account_uuid) ON DELETE CASCADE,
  access_sealed      BLOB NOT NULL,             -- AES-GCM(iv||ciphertext)
  access_expires_at  INTEGER NOT NULL,
  refresh_sealed     BLOB NOT NULL,
  refresh_expires_at INTEGER NOT NULL,
  key_version        INTEGER NOT NULL,          -- for key rotation
  updated_at         INTEGER NOT NULL
);
CREATE TABLE selections (
  account_uuid   TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  filter_key     TEXT NOT NULL,                 -- e.g. '2-SEMI-STRICT|DARKMODE'
  display_name   TEXT NOT NULL,                 -- e.g. 'NS 2-SEMI-STRICT DARK'
  ggg_filter_id  TEXT,                          -- null until created/adopted
  uploaded_sha   TEXT,
  uploaded_at    INTEGER,
  last_error     TEXT,
  PRIMARY KEY (account_uuid, filter_key)
);
CREATE TABLE sessions (                          -- web cookies + desktop device tokens
  id_hash      TEXT PRIMARY KEY,                -- SHA-256 of the random token; raw token never stored
  account_uuid TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  kind         TEXT NOT NULL,                   -- web | desktop
  label        TEXT,                            -- e.g. 'Windows PC'
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,
  last_used_at INTEGER
);
CREATE TABLE oauth_states (
  state         TEXT PRIMARY KEY,
  verifier      TEXT NOT NULL,                  -- PKCE verifier (short-lived)
  flow          TEXT NOT NULL,                  -- web | desktop
  desktop_port  INTEGER,                        -- loopback port for desktop flow
  desktop_nonce TEXT,
  created_at    INTEGER NOT NULL                -- purge after 10 min
);
CREATE TABLE device_codes (                      -- one-time codes handed to the desktop loopback
  code_hash    TEXT PRIMARY KEY,
  account_uuid TEXT NOT NULL,
  nonce        TEXT NOT NULL,
  created_at   INTEGER NOT NULL                 -- valid 60 s, single use
);
CREATE TABLE releases (
  sha          TEXT PRIMARY KEY,
  detected_at  INTEGER NOT NULL,
  catalog_json TEXT NOT NULL                    -- list of filter_keys + R2 object keys
);
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);  -- latest_sha, github_etag, ggg_backoff_until, account_filter_cap
CREATE INDEX idx_sel_pending ON selections(uploaded_sha);
CREATE INDEX idx_users_expiry ON users(signin_expires_at);
```

**R2 bucket** `filters`: `filters/<sha>/<filter_key>.filter`. Each version's files are fetched from GitHub **once** and reused for every user. Keep the last 3 versions.

## 6. Cloud service behavior

### 6.1 Release detection (cron, every 30 min)
1. `GET https://api.github.com/repos/NeverSinkDev/NeverSink-Filter-for-PoE2/commits/main` with `If-None-Match: <github_etag>`, plus the `GITHUB_TOKEN` header for a higher limit. `304` → done.
2. New SHA → `GET /git/trees/<sha>?recursive=1`. Collect every `*.filter`: root files = style `NORMAL`; files under `(STYLE) <NAME>/` = style `<NAME>`. Parse strictness from the filename (`0-SOFT` … `6-UBER-PLUS-STRICT`). **The catalog is built dynamically. Never hard-code styles or strictness levels.**
3. Download each file from `raw.githubusercontent.com/<repo>/<sha>/<path>` into R2. Write the `releases` row, then update `meta.latest_sha` **last** (only after every file is stored).
4. Enqueue one queue message per user with `auto_update=1`, `status in (active, expiring)` and at least one selection where `uploaded_sha != latest_sha`. Enqueue in batches.

### 6.2 Sync job (queue consumer, one message = one user)
1. Load the user. Skip if `needs_reconnect`/`disabled`, or if a global GGG backoff is active (re-queue with that delay).
2. `getAccessToken(user)`: if the access token expires within 1 hour, refresh it (store the new pair atomically, in one D1 batch, **before** using it). If the refresh token has expired, or the refresh returns `invalid_grant`, set `needs_reconnect` and stop. **Never call GGG with a token known to be expired.**
3. `GET /item-filter` once. Reconcile each selection:
   - stored ID exists on the account → **update** (`{filter, version}`, plus `filter_name` if renamed)
   - stored ID missing (user deleted it) → **create**, store the ID
   - no stored ID, but a same `filter_name` exists → **adopt**, then **update**
   - else → **create**
   - Before any create, check the account's total count against `account_filter_cap` (§10). If at the cap, record an error on that selection instead of calling.
4. Upload **sequentially** through the global throttle. On success, set `uploaded_sha`/`uploaded_at` and clear `last_error`. If `validation.valid` is false, record a warning.
5. `429` → set `meta.ggg_backoff_until = now + Retry-After`, then `message.retry({delaySeconds: Retry-After + jitter})`. `5xx` → retry with exponential delay (max 3). `401` after a fresh token → `needs_reconnect`. `404` on update → clear the ID and create on the next attempt.
6. Write `last_sync_at`/`last_sync_result`.

### 6.3 Daily maintenance (cron, daily)
- `signin_expires_at` within 7 days → `status='expiring'` (the website and desktop app show a "Reconnect" prompt).
- Past expiry → `needs_reconnect`; delete the token rows.
- Purge expired `oauth_states`, `device_codes`, `sessions`, and R2 versions older than the last 3.
- Re-queue users with failed selections (at most once a day).

### 6.4 Global GGG throttle
- One choke point, `ggg/ratelimit.ts`. Before each call: honor `meta.ggg_backoff_until`, and keep a sliding window derived from the last-seen `X-Rate-Limit-*` headers (store them in `meta` per policy). Wait if the next call would hit `max-1`.
- Queue consumer settings: `max_batch_size: 1`, `max_concurrency` configurable (start at **1**, raise only after GGG confirms higher limits), plus a minimum gap between GGG calls (config, start ~1–2 s).
- Throughput target: when a release lands, the backlog drains steadily over hours. It doesn't need to be instant.

### 6.5 Sign-in expiry (90 days)
Not extendable. Make reconnecting effortless:
- Website banner + desktop notification when `expiring`, and on `needs_reconnect`.
- Reconnect = the same "Connect Path of Exile" button. If the user is signed in on pathofexile.com, it's about two clicks.
- Optional later: email reminders, only if the user opts in with an email (not in v1).

## 7. Website (served as Worker static assets)

Pages:
- `/` Landing: what it does, "Connect Path of Exile", how it works, FAQ (90-day reconnect; deleting filters on pathofexile.com), third-party notice, NeverSink credit + link.
- `/dashboard` (logged in): account name + sign-in expiry, **filter picker** (catalog grouped by strictness × style, checkbox per filter, rename field), cap counter, **"Keep my account updated automatically"** toggle, **Sync now** (rate-limited: once per 10 min per user), per-filter status (`Up to date abc1234`, `Pending`, `Error: …`), Reconnect, **Disconnect** (deletes tokens + selections, and explains that filters stay on the account, with a link to `https://www.pathofexile.com/item-filter`).
- `/privacy`, `/terms`: plain-language. We store account uuid/name, encrypted tokens, selections and sync status; we never see the password; data is deleted on disconnect or after expiry + 30 days.
- Simple, accessible, dark theme, mobile friendly (console players will use phones).

Web session: after OAuth, set a cookie `sid` (random 32 bytes; the DB stores only its SHA-256), `HttpOnly; Secure; SameSite=Lax; Path=/`, valid 30 days. All state-changing API calls require same-origin + a CSRF token header.

## 8. Cloud API (JSON, same Worker)

Auth: web cookie **or** `Authorization: Bearer <device_token>` (desktop).
| Method | Path | Purpose |
|---|---|---|
| GET | `/oauth/start?flow=web` | creates state + PKCE, redirects to GGG |
| GET | `/oauth/start?flow=desktop&port=<p>&nonce=<n>` | same, desktop flow (port 1024–65535 only) |
| GET | `/oauth/callback` | validates state, exchanges code (with secret), `GET /profile`, upserts user + sealed tokens. Web → set cookie, redirect `/dashboard`. Desktop → create a one-time `device_code`, redirect to `http://127.0.0.1:<port>/callback?code=<c>&nonce=<n>` |
| POST | `/api/device/exchange` | `{code, nonce, label}` → `{device_token}` (long-lived, revocable; stored in the OS keychain by the app) |
| GET | `/api/me` | account name, status, signin_expires_at, auto_update, last sync |
| GET | `/api/catalog` | latest SHA + available filters |
| GET | `/api/selections` | user's selections + per-filter status |
| PUT | `/api/selections` | replace selections (validate keys against catalog; enforce cap); enqueues a sync job |
| PATCH | `/api/settings` | `{auto_update}` |
| POST | `/api/sync-now` | enqueues a job; 429 if called within 10 min |
| POST | `/api/disconnect` | deletes user data, tokens, sessions |
| GET | `/api/health` | ok + latest SHA (no secrets) |

Per-IP and per-account rate limits on all `/api` and `/oauth` routes (Workers rate-limiting binding).

## 9. Desktop app changes

Keep the language, style and current local-copy logic. Add:
1. **Filter picker** built dynamically from the downloaded repo. Each filter has **Local** and **Cloud** checkboxes. Local choices stay in the local config. Cloud choices are sent to `PUT /api/selections`.
2. **Connect cloud:** start a loopback listener on a free port, open the browser to `https://<DOMAIN>/oauth/start?flow=desktop&port=<p>&nonce=<random>`, receive `code` + `nonce` on the callback, verify the nonce, call `/api/device/exchange`, and store `device_token` in the **OS keychain** (Windows Credential Manager / macOS Keychain / libsecret; fallback `0600` file with a warning).
3. **Settings:** account name + expiry, "Keep my account updated automatically" (→ `PATCH /api/settings`), Sync now, per-filter cloud status, Reconnect, Disconnect, and a link to the website dashboard.
4. **Notifications:** when `/api/me` shows `expiring` or `needs_reconnect`, show one native notification per day, max (click → reconnect).
5. The app **never calls GGG directly**, and contains **no GGG client ID or secret**. Only `<DOMAIN>` is in its config.
6. The app polls our API lightly (at most every few hours, plus on open) only to show status. The cloud does the actual syncing.
7. Third-party notice on the About screen.

## 10. Unknowns (test once GGG approves; record in `docs/api-notes.md`)
- **Max filters per account** (undocumented; followed-filter cap reported around 20). Store as `meta.account_filter_cap` (default **10** until measured) and enforce it in the UI + API.
- Max filter size; `filter_name` max length/allowed chars.
- Real `202` behavior; actual rate-limit rules for item-filter endpoints on a confidential client.

## 11. Security checklist
- [ ] Secrets only in Worker secrets: `GGG_CLIENT_SECRET`, `TOKEN_KEY_V1`, `SESSION_PEPPER`, `GITHUB_TOKEN`
- [ ] AES-GCM token sealing with a random 12-byte IV per seal; `key_version` supports rotation
- [ ] Raw session/device tokens never stored (hash only)
- [ ] OAuth `state` single-use, 10-min TTL; PKCE S256 on every flow
- [ ] Desktop loopback: port range check, nonce check, single-use 60-s code
- [ ] No tokens, codes or secrets in logs (redact helper; use structured logging)
- [ ] Strict CSP, HSTS, no third-party scripts on the website
- [ ] Input validation (filter keys from catalog only; names ≤ 64 chars, printable)
- [ ] Disconnect deletes everything for that account

## 12. Phases
1. **Cloud skeleton:** Worker, router, D1 migration, R2, queue, cron, health route, CI deploy to a `staging` env.
2. **Mock GGG + mock GitHub** test harness (200/202/400/401/403/404/429/5xx, same-name adoption, missing ID, cap reached).
3. **Release detection + catalog + R2.**
4. **OAuth (web flow), sessions, token sealing, refresh logic.**
5. **Sync engine:** reconcile, throttle, queue consumer, daily maintenance.
6. **Website:** landing, dashboard, privacy, terms.
7. **Desktop integration:** picker (Local/Cloud), connect flow, keychain, settings, notifications — on all three OSes.
8. **Real-GGG testing** (after approval): unknowns in §10, then tune throttle and cap.

## 13. Acceptance criteria (against mocks first)
- No new NeverSink SHA → zero GGG calls across 24 h of crons.
- New SHA → each subscribed user gets exactly one update per selected filter; **the account's filter count doesn't change**.
- A filter deleted on the website → re-created once. A same-name filter → adopted, not duplicated.
- `auto_update=0` → no uploads until Sync now.
- Expired sign-in → `needs_reconnect`, no GGG calls, reconnect prompt in the web UI + app; local sync keeps working.
- A 429 sets the global backoff; no GGG call happens before it ends.
- No token/secret in D1 plaintext, logs, browser or desktop app (grep tests).
- The desktop binary contains no GGG credentials.
