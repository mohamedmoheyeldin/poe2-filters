# Future: pathofexile.com integration (parked)

Nothing here is in the product until GGG approves API access and the owner says go (plan section 0.6).

## Code that exists and is switched off

Switch: `FEATURE_POE_SYNC` in `cloud/wrangler.jsonc` (`"off"`). Tests run with it on (`cloud/vitest.config.ts`), so the code stays working.

| Piece | Where | Off means |
|---|---|---|
| GGG OAuth sign-in (web and desktop flows, PKCE, sessions, CSRF) | `cloud/src/routes/oauth.ts`, `cloud/src/db/sessions.ts` | `/oauth/*` returns 404 |
| Practice sign-in and simulated GGG API (demo mode) | `cloud/src/demo/`, `GGG_DEMO` var | `/demo/*` returns 404 |
| Account filter sync: selections, upload to the account's item filters, queue jobs, retries, cap per account | `cloud/src/sync/`, `cloud/src/ggg/`, `cloud/src/routes/api.ts` | Nobody can sign in, so nothing is queued |
| Custom filter sync (editor filters kept on the account) | `custom_filters` table, `/api/custom-filters` | Hidden in the editor |
| Dashboard page | `cloud/public/dashboard.html` | No links to it |
| Editor: "Log in on pathofexile.com", "Log in to sync", Sync dialog, Account settings, sign-in texts | `cloud/src/editor/main.ts`, `selector.ts`, `views/settings.ts`, `views/start.ts` | Hidden (`S.poeSync`) |
| Website: header "Sign in", publish and rating sign-in prompts | `web/src/components/site-shell.tsx`, `web/src/pages/publish.tsx`, `filter.tsx` | Hidden (`getFeatures()`) |
| Desktop app sign-in token storage | `src-tauri` (keyring) | Not offered |
| Notes for GGG | `docs/GGG_COMMUNICATION.md`, `docs/GGG_EMAIL.md`, `docs/CLOUD_SYNC_SPEC.md` | Reference |

## Planned for the GGG phase (Phase 6)

- Sign-in with Path of Exile on the website and in the app (Authorization Code + PKCE, local redirect for the app).
- Account sync of chosen filters, updating the same filter IDs in place; console support through it.
- Claiming a publisher key with a GGG account: verified badge, key recovery.
- Character import (`account:characters`, PoE2 realm) for build-based filters.
- Official validation through the item filter endpoint's validate option.
- Currency exchange API for prices (if allowed).
- Stash-aware filtering.

## Seams to keep now

Stable filter IDs and version rows (exist). Columns that can stay empty, e.g. `poe_account_id NULL` on publishers (Phase 4). A `SyncTarget` interface with only local-folder and download targets.
