POE2 Filters — Master Plan and Handoff for Claude Code

> **Note (December 10, 2026):** publishing, publisher profiles, ratings, reports and top lists were retired. Mentions of them below are history. See [RETIRED-PUBLISHING.md](RETIRED-PUBLISHING.md).

Project: POE2 Filters (website: poe2filters.com) plus the local desktop app in C:\Projects\poe2-filter. Document version: 2026-12-07 (v3). v2 added the current-state snapshot (section 0.5), made the preview overhaul the top priority (section 7), and recorded the open decisions. v3 moves everything tied to pathofexile.com (account sync, GGG sign-in, character import, official validation) to the future (section 0.6): nothing in the product asks users to do anything with their PoE account now.

0. Read this first (instructions for Claude Code)
Do not stop or undo current work. Finish or checkpoint whatever task is in progress first. This plan is layered on top of the existing code. It does not replace it.
Inventory before building. Before starting anything new in this plan, read the repo and write down what already exists: app stack, website stack, folder layout, what works, what's half done. Put it in docs/STATUS.md (section 13 below). Where this plan conflicts with working code, keep the working code and note the conflict in docs/DECISIONS.md for the owner to decide.
Branch rules (unchanged): work on a separate branch, keep it synced locally and on the remote, never push to main. Run tests locally. GitHub Actions workflows stay prepared but switched off until the owner says the site is ready.
Keep the docs alive. Section 13 lists the living documents. Update them as you work, not at the end, so any interrupted session can resume from them.
Cost is a top-level requirement. Everything runs on Cloudflare and must stay cheap. When in doubt, do the work in the user's browser or app, not on the server.
UI: website and app UI use Untitled UI's free React components plus custom PoE-specific components, themed to PoE2 colors but clean and professional.
Work in phases (section 12). Don't start a later phase while an earlier one is broken.
pathofexile.com is future only. Read section 0.6 before touching anything related to PoE accounts, sync, or GGG's API.
0.5 Current state (snapshot, 2026-12-07, branch website-v2)

Reported done by the last Claude Code session. Verify it against the code during Phase 0 and copy it into docs/STATUS.md.

Editor (website)
Version history (Changelog tab): the editor saves a restorable copy whenever the user downloads, saves to a file, or publishes. A "Save this version now" button saves on demand. It keeps 30 copies per filter, in this browser only. Restoring saves the current version first.
First visit: three quick questions (where you are in the game, your class, a look), then the Preview opens. It's shown once, and skipped when opening a saved or forked filter.
What moved (Changelog tab): lists items the base filter moved between tiers in its newest release, grouped by item type. Items the user placed themselves are marked "yours". Locally the list is empty because only one rule updates is stored, so it fills in after the next release.
"Undo all changes" now also resets mod lists and font size.
Admin panel (/admin)
Access: open /beta?next=/admin and enter a tester code. Admins are listed in ADMIN_TESTERS in cloud/wrangler.jsonc (currently eldin). The tester code is still required, so a name alone grants nothing. /beta works even when the beta gate is off.
Sources: pause/resume, "Check now", import history, add or delete a source that is a filter file at a web address. Pausing the base filter stops the release check from picking up new releases.
Reports: dismiss a report, or take the filter down.
Numbers: community filters, downloads today, ratings, accounts, and more.
Known limit: filters added by web address are downloaded and tracked, but the editor can't use them as a base yet.
Verified only the locked state ("Enter tester code" box) with a headless screenshot. The signed-in admin view has not been checked yet. The owner needs to check it with his tester code.
Plan note: tester codes are fine for the beta. Before public launch, put /admin behind Cloudflare Access as well (section 2). Log this in docs/DECISIONS.md.
Website workflow (.github/workflows/website.yml)
Manual start only. It runs all checks and builds and keeps the built site as a download for 14 days. It deploys nothing and uses no secrets.
GitHub only shows "Run workflow" once the file is on main, so it can't be used until website-v2 is merged (which needs the owner's approval).
Still open (in this order unless the owner says otherwise)
Preview overhaul (section 7). This is the top priority: the owner reports the "This is how your loot will look" preview hasn't visibly improved and doesn't look like the game yet.
Desktop app: community filters, the changes feed, handling local edits, and the update prompt (in progress).
Builder: simple and raw modes, plus compare mode.
Playwright end-to-end tests: waiting for the owner's OK to install browsers.
Price data: the owner must choose a source (see docs/DECISIONS.md). Options to present: poe.ninja's PoE2 economy data (check its API terms and credit it), or, in the future GGG phase only, GGG's official currency exchange API (section 0.6). Until then, keep tiering from the rules change.
Identity reconciliation

The admin numbers mention "accounts". During Phase 0, document exactly what an "account" is in the current code and reconcile it with section 2 (publisher keys now; GGG sign-in is future only, per section 0.6). If any of it links to pathofexile.com, hide it behind the off-by-default flag. Don't remove working features. Note any mismatch in docs/DECISIONS.md.

0.6 pathofexile.com integration is FUTURE ONLY (hard rule)

GGG has not approved API access yet. Until the owner says so, nothing related to pathofexile.com is built into the user-facing product.

Not in the product now:

No "Sync to your PoE account" buttons, no "Sign in with Path of Exile", no OAuth flows, no account linking.
No character import from a PoE account.
No stash-aware features.
No calls to GGG's API (including the filter validate option and the currency exchange API).
No UI text, onboarding step, FAQ, or settings screen that asks users to log in to pathofexile.com, link anything, or do anything on their PoE account.
No "coming soon" sync promises in the UI unless the owner asks for them.

How users get filters now (the only paths):

Download the .filter file from the website.
Local desktop app: auto-installs and auto-updates followed filters in the game's filter folder.
Copy to clipboard (optional).

Console note: console players can't use these paths yet, because console needs account sync. Leave console support to the future GGG phase. Don't build workarounds.

What Claude Code may prepare now (invisible to users):

Keep code seams that will make sync easy later: stable filter IDs, version rows, a SyncTarget interface with only a LocalFolderTarget and DownloadTarget implemented, and data model columns that can stay empty (e.g. poe_account_id NULL).
Notes and designs for the future GGG phase live in docs/FUTURE-GGG.md, not in the live roadmap.
Any existing sync/OAuth code from earlier sessions: don't delete it. Put it behind a feature flag that is off by default (e.g. FEATURE_POE_SYNC=false), remove its entry points from the UI, and record it in docs/DECISIONS.md and docs/FUTURE-GGG.md.

Accounts and identity now: publisher keys only (section 2, Phase A). Admin access stays on tester codes for the beta, then Cloudflare Access.

1. Product vision

A free, community-driven home for Path of Exile 2 loot filters, with a website and a local app that stay in sync.

Core (most important): a library of ready-made filter templates, made by the owner (with Claude) and by trusted creators. They cover every class plus general filters, across strictness levels and visual styles, and follow the base's proven structure. Users can use them as they are or customize them.

Deeper layers (optional, for people who want more): filters tuned to a class, a specific build, a leveling phase (Acts 1–6), endgame, a tier, or a mix of these.

Differentiators:

(Future, section 0.6) Free account sync for multiple filters, updating the same filters in place rather than creating duplicates.
Class- and build-aware templates.
A community library with ratings, downloads, forking, and exact duplicate detection.
A local app that auto-installs and auto-updates chosen filters. This is the main delivery path now.
The same live in-game-style preview on the website, in the editor, and in the app.
2. Identity and accounts — decision

Goal: no self-hosted authentication (no passwords, no email accounts, no password resets).

Phase A (now): no accounts, "publisher keys"
When someone publishes their first filter, they pick a public display name and an avatar.
Avatars come from a preset set (PoE-themed icons) or are generated (identicon style). No photo uploads in Phase A, because uploads cost storage and need moderation.
The site generates a random publisher key: a long secret token. Only a hash of it is stored server-side.
The key lives in the user's browser storage and in the local app, and both should show it clearly with a "back up your key" export (a download or copy button).
The key is what lets someone edit, update, or delete their own filters. Lose the key and you lose edit rights. The UI must state this plainly.
Users can import their key on another device or into the app.
Display names are not unique-locked in Phase A. Each publisher gets a short public ID shown next to the name (e.g. Ziggy #4f2a) to reduce impersonation.
Abuse controls: Cloudflare Turnstile on publish, rate limits per IP and per key, a report button, a moderation queue, and an admin hide/unhide control (protected by Cloudflare Access, so the owner's admin login is handled by Cloudflare, not custom auth).
Phase B (FUTURE ONLY, see section 0.6): optional "Sign in with Path of Exile"
Use GGG's official OAuth when the app registration is approved. Credentials are handled by GGG, so this is still not self-hosted auth.
Signing in lets a user claim their publisher key, which gives them a verified badge and recovery if the key is lost. Signing in stays optional for browsing and downloading.
The same sign-in powers account filter sync and character import (section 6).
Why this split

Fully anonymous names with no key would let anyone edit or delete anything, and users couldn't update their own filters. Publisher keys keep it simple and free without running auth. GGG sign-in adds trust later at no extra auth burden.

3. Architecture overview
Website (static, Cloudflare)  <--->  Cloudflare Worker API  <--->  D1 (metadata) + R2 (filter files)
        ^                                    ^
        |  shared packages                   |  small JSON + version manifests (ETag)
        v                                    v
Local app (Windows/Linux/Mac) ----------- polls manifest, downloads only changed filters
Shared code (monorepo packages, if the current structure allows it)
@poe2filters/filter-core: parser, canonicalizer, hasher, matcher (item -> rule), validator, differ.
@poe2filters/preview: the preview renderer (React), used by the website, the editor, and the app.
@poe2filters/build-import: build importers (PoB code/link/file, .build file, official API) -> one internal build format.
@poe2filters/generator: template + build summary -> filter text.
@poe2filters/game-data: versioned base item, item class, and gem data (from a RePoE PoE2 fork), shipped as static JSON.

App stack check: find out what the local app is built with. If it uses web tech (Electron, Tauri, or similar), import these packages directly. If not, embed a webview for the preview and the filter browser so the website and app share one implementation. Record the decision in docs/DECISIONS.md.

Cloudflare services (keep it minimal)
Static site on Pages / Workers static assets.
One Worker for the API.
D1 for metadata: filters, versions, publishers, ratings, reports.
R2 for filter files, stored content-addressed by hash (section 5), so identical files are stored once.
Cache API / CDN caching for public filter files and manifests.
Turnstile for publish and report forms. Rate limiting rules on write endpoints.
No Durable Objects, queues, or other paid add-ons unless a phase truly needs them. Note any proposal in docs/DECISIONS.md first.
Set Cloudflare billing and usage alerts.
4. Filter publishing rules

Every published filter must have:

Public display name + publisher ID (from the publisher key).
Title, short description, tags.
Targets: class(es) or "general", strictness level, style/theme, phase coverage (leveling / endgame / both), game version or patch.
Base / fork-of reference, if it was derived from another filter on the site or from the base filter. Credit the base filter clearly on derived filters.
A changelog note for every new version.

Validation pipeline on publish (in this order):

Size limit (start around 1–2 MB for raw text; tune after measuring real filters).
Must parse with filter-core, with no unknown keywords.
Custom sounds: in Phase A, only allow built-in game sounds and sounds from site-curated sound packs. No arbitrary file paths or uploads.
Canonicalize + hash + duplicate check (section 5).
(Future, section 0.6) Once GGG access exists, also run it through the official item filter endpoint with its validate option. For now, rely on our own parser and tests.
Turnstile + rate limit check.
5. Exact duplicate detection and versioning

Requirement: even one different sound or color makes a filter distinct. Only truly identical filters count as duplicates.

Canonical form (inside filter-core)
Parse into blocks (Show / Hide / Minimal) with conditions and actions.
Remove comments and blank lines, normalize whitespace and line endings, and normalize keyword casing.
Do not reorder blocks. Filter order changes behavior because the first match wins.
Within a single condition's value list where order doesn't matter (e.g. a BaseType list), sort values. Keep every action value exactly as written (colors, sizes, sounds, volumes, icons, beams).
Serialize the canonical form deterministically and take its SHA-256 = canonical_hash.
Also store raw_hash (SHA-256 of the exact bytes) so the exact file can be served.
Write unit tests showing that a change in any single action value (one sound, one color channel, one font size) changes the hash, and that cosmetic changes (comments, spacing) don't.
On publish
canonical_hash already exists -> tell the user "this filter already exists" and link to it. Offer to favorite or follow it. Don't publish a copy.
New hash -> publish. Compute a block-level diff against its fork-of parent (or the closest match by shared block hashes) and show it, e.g. "Same as X except: 1 sound changed in Divine Orb rule."
Storage
R2 object key = filters/{raw_hash}.filter (content-addressed, stored once).
D1 filter_versions row points to the hashes. Updating a filter creates a new version row. The filter's stable ID stays the same, so the app (and, in the future, account sync) update in place.
6. Build-based filters
Input options (user chooses; support several at once)
Path of Building code (pasted).
PoB links and other PoB pastes, from sources with a documented raw endpoint. Requests must send a User-Agent identifying the app.
PoB XML / file upload, multiple files allowed (e.g. one per phase).
In-game Build Planner .build files (JSON). The local app can scan Documents/My Games/Path of Exile 2/BuildPlanner. These may lack items, so they're mainly useful for class and skills.
(Future, section 0.6) Official character import: GGG OAuth account:characters, PoE2 realm. Not built now.
Fallback: pick class + weapon type + strictness manually.
Reliability rule

Only integrate sources that are official or open formats: the PoB code format, documented raw paste endpoints, and .build files (GGG's API later, per section 0.6). Do not scrape sites without a public API. Accept the PoB code those sites export instead. Each importer is its own module with tests and saved sample fixtures, so a breaking change is caught by tests and isolated.

Processing (privacy + cost)
All decoding happens client-side, in a Web Worker so the UI never freezes:
PoB code: URL-safe base64 -> zlib inflate -> XML. Root tag PathOfBuilding2 = PoE2.
Inflate with the browser's native DecompressionStream('deflate'). Fall back to fflate, or pako if benchmarks on real codes favor it.
Parse the XML with the native DOMParser in the browser, or fast-xml-parser in Node/app.
Uploaded files are never stored and never sent to the server.
Safety: cap input size before and after decompression (zip-bomb guard), and reject unexpected root tags.
Only a small build summary JSON is produced (and sent to the server only if server-side generation is needed): class/ascendancy, phases, per-phase weapon/armour base types and item classes, key uniques, gems.
The only server fetch is allowlisted PoB paste links. Do it through the Worker with a strict domain allowlist (no open proxy), a size cap, a timeout, and edge caching so popular builds are fetched once.
Phases
Map PoB item sets / skill sets to phases (Act 1–2, Act 3–4, Act 5–6, endgame) by name heuristics plus a manual mapping UI if the names are unclear.
One filter covers all phases using AreaLevel conditions, so users never switch filters while leveling (and, in the future, it will work on console via sync).
7. Preview (website, editor, local app — one component) — TOP PRIORITY
7.1 Why it needs an overhaul

The current "This is how your loot will look" preview doesn't look like the game. Labels must look like they belong in PoE2: default-style labels kept close to the game's own look, beams only in a few self-explanatory tier colors, highlighted items also shown on the minimap, and a paste-an-item check that tells you which rule matched.

7.2 Target look (must match the in-game feel)
Ground scene: items lie on a dark, textured ground backdrop (original art or a CSS/canvas texture we own), not on a flat UI card. Offer two or three backdrops (e.g. stone, grass, snow) to check readability.
Labels exactly like the game: rectangular label boxes with the filter's background color and alpha, border color, text color, and font size mapped to the in-game size range. Use the PoE-style serif font family (Fontin; confirm its license and record it in docs/DEPENDENCIES.md). Use proper text shadow, padding, and spacing so labels look crisp, not like HTML buttons.
Placement: labels are scattered and stacked the way the game stacks overlapping labels, not laid out in a grid.
Beams: vertical light columns in the filter's beam color, with a soft glow and a subtle animation. Temporary vs. permanent beams look different.
Minimap panel: a small minimap in a corner showing each item's icon shape, color, and size.
Hidden items: off by default. A toggle shows them dimmed with a "hidden by rule X" tag.
Item names and rarity: normal/magic/rare/unique name colors as in game when the filter doesn't override them, and real base names from the game-data package.
Responsive and fast: a smooth 60 fps on a mid-range laptop, with no layout jumps when switching strictness or style.
7.3 Behavior
@poe2filters/preview renders item labels as they look in game: font size, text, border, and background colors with alpha, beam color, minimap icon shape/color/size, and drop sound.
Sample loot sets per phase and strictness (currency, uniques, bases, gems, waystones, etc.). The matcher runs the filter against them, so the user sees what shows, what hides, and how it looks.
Controls: strictness switch, style switch, phase switch, "show hidden items" toggle.
Hover an item: plays its sound and shows the rule that matched it (line number + why). This doubles as the rule explainer.
Rule explainer: the user pastes item text copied from the game, and the preview shows which rule catches it.
The local app shows the same preview as soon as a filter is selected in its list, before installing.
Sounds: don't ship ripped game audio unless the rights are clear. Use original or licensed sounds for curated packs and a neutral placeholder for built-in game sound IDs. Record the decision in docs/DECISIONS.md.
7.4 Done means
Side-by-side screenshots (desktop + phone width) of our preview vs. an in-game screenshot for the same filter, saved under docs/preview/. The owner signs off.
Visual regression snapshots once Playwright is approved.
The same component is used in the editor, on filter pages, and in the desktop app, with no forked copies.
8. Local app

Existing: downloads the latest base filters on Windows, Linux, and Mac and copies them to the game's filter folder. Keep this working.

Add:

A filter browser (same catalog as the website) with search, filters, and the shared preview.
A "My filters" list: filters the user chose to follow. Only followed filters sync locally. The full catalog is browsed online with pagination, so the app never pulls thousands of filters.
Auto-update: poll a small per-user manifest (or per-filter manifests) with ETag / If-None-Match. Download only filters whose version changed. Write atomically (temp file + rename) and keep the previous version for rollback.
Show a "what changed" diff for every update.
Offline mode: last known filters keep working, and queued actions run when back online.
Build Planner folder scan (section 6).
Publisher key import/export.
(Future, section 0.6) GGG sign-in using Authorization Code + PKCE with a local redirect URI, then account sync of chosen filters, updating the same filter IDs in place. Not built now.
Optional later: tie-in with the ExileXP overlay (C:\Projects\ExileXP), e.g. show the active filter or notify about updates.
9. Website
Home: templates first (by class, strictness, style), then community picks.
Template and filter pages: preview, download, follow-in-app, fork, rate, report, changelog, diff vs. parent.
Editor: CodeMirror 6 with filter syntax highlighting and the live preview beside it.
Build tool: import box accepting all inputs from section 6. Multiple files allowed.
Community: ratings, download counts, tier list / leaderboards, creator pages (publisher name + avatar + their filters).
Creator-claimed build pages: a guide author links their PoB build to an official filter page.
Per-league presets that switch at league start; patch-day update banners.
Accessibility: colorblind-safe style options.
SSF and party modes as template variants.
Buy Me a Coffee link for supporters.
10. API sketch (Worker)
GET /api/filters?query&class&strictness&style&sort&cursor — paginated catalog.
GET /api/filters/:id — metadata + latest version.
GET /api/filters/:id/versions/:v/file — filter file (served from R2, cached).
GET /api/manifest?ids=... — versions for followed filters (ETag).
POST /api/publish — Turnstile + publisher key header; runs section 4 validation.
POST /api/filters/:id/versions — new version (publisher key required).
POST /api/check-duplicate — canonical hash lookup (the client can also hash locally first).
POST /api/ratings, POST /api/reports.
GET /api/pob/fetch?url= — allowlisted PoB paste fetch, cached.
Admin routes behind Cloudflare Access. All write routes are rate-limited. All responses have explicit cache headers.
11. Data model (D1, starting point)
publishers(id, display_name, avatar, key_hash, poe_account_id NULL, verified, created_at)
filters(id, publisher_id, title, description, tags, classes, strictness, style, phases, fork_of NULL, status, created_at)
filter_versions(id, filter_id, version, canonical_hash, raw_hash, game_version, changelog, created_at) with an index on canonical_hash
ratings(filter_id, rater_fingerprint, value, created_at)
reports(id, filter_id, reason, created_at, resolved)
downloads(filter_id, day, count) — aggregated daily, not per event, to keep writes low.
12. Phased roadmap

Phase 0 — Inventory and docs (do first, small). Create the docs in section 13 from the current state and section 0.5. No behavior changes.

Phase 1 — Preview overhaul (moved up). Meet section 7 and its "done means" checklist. Reuse whatever parser/matcher already exists. Extract it into filter-core only as far as the preview needs.

Phase 2 — Foundations. Finish filter-core (parse, canonicalize, hash, match, diff) with thorough tests. Add the game-data package (pinned version). In parallel, finish the desktop app items already in progress (section 0.5).

Phase 3 — Catalog + templates. D1 + R2 + Worker API. Template library pages. App filter browser and "follow" + ETag auto-update.

Phase 4 — Community publishing (Phase A identity). Publisher keys, publish flow, duplicate detection, ratings, reports, moderation.

Phase 5 — Build-based filters. Client-side importers (PoB code/link/file, .build), phase mapping, AreaLevel generator.

Phase 6 — GGG integration (FUTURE, only when GGG approves access and the owner says go). OAuth on website and app, account sync of chosen filters, console support, character import, official validation, verified publishers. Not part of the current roadmap. Designs live in docs/FUTURE-GGG.md.

Phase 7 — Extras. Rule explainer polish, sound/beam packs, SSF/party modes, colorblind styles, ExileXP tie-in, creator build pages.

13. Living documents (Claude Code must maintain these)

Create in docs/ if missing and update continuously:

docs/STATUS.md — what works, what's in progress, what's broken. Current branch and last commit. Updated at the end of every task and before any long operation.
docs/HANDOFF.md — "If you are a new session, start here": current task, exact next step, files touched, commands to run tests, open questions for the owner.
docs/ROADMAP.md — this plan's phases with checkboxes and status.
docs/DECISIONS.md — dated decisions and conflicts needing the owner's input (never decide irreversible things alone).
docs/DEPENDENCIES.md — every library/repo/data source used, its version, its license, and why.
docs/CHANGELOG.md — user-facing changes.
docs/FUTURE-GGG.md — everything parked for the future pathofexile.com phase: account sync, sign-in, console support, character import, stash-aware filtering, official validation, currency exchange API, and any existing code behind the off flag.

Keep this master plan as docs/MASTER-PLAN.md. When the plan changes, update it and bump its version line instead of creating new copies.

Resume protocol: a new or interrupted session reads HANDOFF.md, then STATUS.md, then the current phase in ROADMAP.md, runs the tests, and continues from the recorded next step.

14. Non-goals for now
No pathofexile.com account sync, sign-in, character import, or GGG API calls (section 0.6).
No self-hosted email/password accounts.
No photo or sound uploads.
No scraping of sites without public APIs.
No paid tiers. Everything is free, supported by donations.
Don't merge to main and don't enable CI until the owner approves.
