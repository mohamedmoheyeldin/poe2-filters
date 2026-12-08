# Contributing to PoE2 Filters

Thanks for helping! PoE2 Filters is a free fan project: a desktop app that installs and updates
[NeverSink's PoE2 loot filters](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2), and
a website (poe2filters.com) that keeps them updated on a player's Path of Exile account.

**Questions about the filters themselves** (what they show, colors, tiers) belong on
[NeverSink's repository](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2), not here.

## Ways to help

- **Report a bug** or **suggest an idea**: open an [issue](../../issues/new/choose).
- **Fix something**: pick an issue (comment that you're on it), then open a pull request.
- **Test**: try the app on Windows, Linux or macOS and tell us what breaks.

## Project layout

| Folder | What |
|---|---|
| `src-tauri/` | Desktop app (Rust, Tauri 2) |
| `ui/` | Desktop app UI (plain HTML/CSS/JS) |
| `cloud/` | Website + API + background sync (Cloudflare Worker, TypeScript) |
| `docs/` | Design spec, GGG notes, setup and secrets docs |

## Run it

**Desktop app** (needs Rust and Node 20+):

```sh
npm ci
npm run dev        # opens the app with live reload
cd src-tauri && cargo test
```

**Website / cloud service** (needs Node 20+):

```sh
cd cloud
npm ci
npm test           # 110+ tests in the Workers runtime, with a mock GGG and GitHub
npm run typecheck
npm run dev        # local site at http://localhost:8787
```

For `npm run dev`, create `cloud/.dev.vars` (git-ignored) with test values, for example:

```
TOKEN_KEY_V1=<any 32 random bytes, base64>
SESSION_PEPPER=<any random string>
PUBLIC_ORIGIN=http://localhost:8787
BETA_GATE=off
GGG_DEMO=on
```

`GGG_DEMO=on` gives you the practice sign-in and a simulated Path of Exile API, so you can try the
whole flow without a GGG account or credentials. Run `npx wrangler d1 migrations apply DB --local` once.

To point the app at your local site: `POE2FU_CLOUD_ORIGIN=http://localhost:8787`.

## Rules that keep the project safe (please read)

These come from Grinding Gear Games' developer rules and the project spec (`docs/CLOUD_SYNC_SPEC.md` §2, §11):

1. **The desktop app never talks to GGG's API** and contains no GGG credentials. Only the cloud
   service does. A test checks this.
2. **No secrets in code**, ever. Secrets live in Cloudflare (`wrangler secret put`) or GitHub secrets.
3. **Filters are never made public**, never deleted, and updated by ID, never duplicated.
4. **Every GGG call goes through the one throttle** (`cloud/src/ggg/ratelimit.ts`) and follows the
   rate-limit headers. No polling GGG.
5. **No third-party scripts, analytics, ads or trackers** on the website.
6. Keep the notice *"This site is fan-made and not affiliated with Grinding Gear Games in any way."* visible.

## Pull requests

- Branch from `dev` with a name like `feature/<short-name>` (for example `feature/editor-undo`),
  and open the pull request against `dev`. `main` is what runs on poe2filters.com;
  the maintainer promotes `dev` to `main` for each release.
- One topic per pull request; small is better.
- Add or update tests for what you change. `npm test` (cloud) and `cargo test` (app) must pass;
  CI runs them on every pull request.
- Explain **what** changed and **why** in the description, with a screenshot for UI changes.
- Don't bump versions or edit release files; the maintainer does releases.
- By contributing you agree your work is published under the [MIT License](LICENSE).

## Code style

- Small, readable functions; comments explain *why*, not *what*.
- TypeScript: strict mode, no `any` in new code. Rust: `cargo fmt`.
- UI text: short, plain US English (color, center, license, customize, leveling), no jargon.
  CI runs `node scripts/us-english.mjs`; `--fix` rewrites British spellings. Game terms spelled
  a fixed way (Body Armours, BaseArmour, the color keyword Grey) are left alone.
