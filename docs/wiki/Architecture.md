# Architecture

PoE2 Filters has two products that share one repository: the **website** at poe2filters.com and the **desktop app**, PoE2 Filter. This page is the map. The details live in [`docs/`](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs) and are linked from each section.

## The big picture

```mermaid
flowchart LR
  subgraph Player
    B[Browser]
    A[Desktop app<br>Tauri 2, Rust]
    G[Game filter folder]
  end
  subgraph Cloudflare
    W[Worker<br>API, pages, cron]
    D[(D1 database)]
    R[(R2 storage)]
  end
  GH[GitHub Releases]

  B -- pages, editor, downloads --> W
  A -- newest filter versions --> W
  A -- app updates, signed --> GH
  A -- writes .filter files --> G
  W --- D
  W --- R
```

- The **Worker** serves the pages, builds filters on request, and runs the background jobs.
- The **desktop app** asks the Worker for the filters the player added and writes them into the game's filter folder. It gets its own updates from GitHub Releases.
- Neither the website nor the app needs an account.

## Where things live

| Folder | What | Stack |
|---|---|---|
| `cloud/` | The website's server: API, filter builder, background jobs. [cloud/README.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/cloud/README.md) | Cloudflare Worker, TypeScript, D1, R2 |
| `cloud/src/filter/` | How a filter is built: looks, strictness, sounds, the site's own item tiers and rules in `own/` | TypeScript |
| `cloud/src/editor/` | The filter editor, built into `cloud/public/editor.js` | TypeScript |
| `web/` | The website's pages and the six languages in `web/src/i18n/` | React, Vite, Tailwind |
| `src-tauri/` | The desktop app's backend: folder detection, updates, tray, self-update | Rust, Tauri 2 |
| `ui/` | The desktop app's screens | Plain HTML, CSS and JS, no bundler |
| `design/` | Design tokens shared by the site and the app | |
| `quality/` | Accessibility, keyboard, end-to-end and Lighthouse checks. [quality/README.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/quality/README.md) | Playwright |
| `scripts/` | Changelog, release, version and spelling tools | Node.js |
| `docs/` | Plans, decisions, setup and release docs | |
| `src-tauri/adaptive/`, `data/adaptive/` | The Adaptive Filtering engine and its data. **Proprietary, not open to contributions.** | |

## The website

One Worker does everything on poe2filters.com:

- **Pages**: the React app in `web/` is built into `cloud/public/app` and served as static assets.
- **API**: JSON routes under `/api/` for the filter list, one filter, downloads, main filters for the desktop app, the catalog and the changes feed.
- **Filter builder**: a filter is assembled from a look, a strictness, a class and options, on top of the site's own item tiers.
- **Background jobs**: scheduled jobs keep tiers and data current.
- **Security**: a strict Content Security Policy on every response, rate limits on every `/api/` call, and no third-party scripts, analytics, ads or trackers.

Path of Exile account sync (filters on a player's account for any PC and console) is built but switched off until Grinding Gear Games approves the application. Design: [CLOUD_SYNC_SPEC.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/CLOUD_SYNC_SPEC.md).

## The desktop app

| File | Job |
|---|---|
| `src-tauri/src/main.rs` | Window, tray, commands, background checker, self-update |
| `src-tauri/src/filters.rs` | The update logic: what to download, what to keep, what to remove |
| `src-tauri/src/paths.rs` | Finding the game's filter folder on each system |
| `src-tauri/src/site.rs` | Talking to poe2filters.com, sound files and the `poe2filters-sounds` folder |
| `src-tauri/src/adaptive.rs` | The app-side glue for Adaptive Filtering: settings, gated writes with a backup, Reload Alert |
| `ui/` | The three pages: Filters, Settings, About & updates |

How it behaves for a player: [DESKTOP-APP.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/DESKTOP-APP.md).

## Adaptive Filtering

The feature has an open part and a closed part:

- **Open (Apache 2.0)**: the app glue, the app screens and the website pages.
- **Closed (proprietary)**: the engine in `src-tauri/adaptive/` and the data pack in `data/adaptive/`. They are readable in the repository but not open to copying, changes or contributions.

The rules it lives by (local log only, never touches the game, nothing written before the player confirms) are in [ADAPTIVE-FILTERING.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/ADAPTIVE-FILTERING.md), with the compliance table in [compliance-checklist.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/adaptive-filtering/compliance-checklist.md).

## Rules that keep the project safe

These are checked in review and many are checked by tests:

1. The desktop app never talks to GGG's API and contains no GGG credentials.
2. No secrets in code, ever.
3. No third-party scripts, analytics, ads or trackers on the website.
4. The "not affiliated with Grinding Gear Games" notice stays visible.
5. All user-facing text is US English and never says "we": one developer runs the project.

The full list is in [CONTRIBUTING.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/CONTRIBUTING.md), and the design rules are in [DESIGN-RULES.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/DESIGN-RULES.md).

## Further reading

| Topic | Doc |
|---|---|
| Building and project layout | [DEVELOPMENT.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/DEVELOPMENT.md) |
| Decisions and why | [DECISIONS.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/DECISIONS.md) |
| What a filter can and can't draw | [FILTER-TOOLBOX.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/FILTER-TOOLBOX.md) |
| Staying on Cloudflare's free plan | [FREE-PLAN.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/FREE-PLAN.md) |
| Roadmap | [ROADMAP.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/dev/docs/ROADMAP.md) |
