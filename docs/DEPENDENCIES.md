# Dependencies

Every library, data source and asset in use, with its license and why. Versions are the ranges in the package files; the lock files pin exact versions.

## Data and assets

| What | License | Why |
|---|---|---|
| NeverSink's PoE2 filters (`NeverSinkDev/NeverSink-Filter-for-PoE2`) | See the repository's LICENSE | The base for every filter. Credited on every derived filter and in the footer. |
| Fonts: Inter, Cinzel, Alegreya SC (self-hosted, `cloud/public/fonts`) | SIL Open Font License 1.1 | UI text, headings, loot labels. |
| Untitled UI free React components (copied into `web/src/components`) | MIT | Website UI. |
| Logo and app icons | Mohamed's own | Branding. |
| Preview grounds and sounds | Our own (canvas drawing, WebAudio synthesis) | No game art or audio is shipped. |
| Cloudflare Turnstile (service, free) | Cloudflare terms | Robot check when making a publisher profile and when publishing. Off until `TURNSTILE_SITE_KEY` and the `TURNSTILE_SECRET` secret are set. Its script loads only on those pages. |

## Website (`web/package.json`)

| Package | License | Why |
|---|---|---|
| react, react-dom ^19 | MIT | UI |
| react-aria, react-aria-components, @react-aria/utils, @react-stately/utils, @internationalized/date | Apache-2.0 | Accessible components (Untitled UI's base) |
| tailwindcss ^4, @tailwindcss/vite, @tailwindcss/typography, tailwindcss-animate, tailwindcss-react-aria-components, tailwind-merge | MIT | Styling |
| @untitledui/icons, @untitledui/file-icons | MIT | Icons |
| motion | MIT | Untitled UI animations |
| recharts | MIT | Charts (Untitled UI) |
| embla-carousel-react, input-otp, react-hook-form | MIT | Pulled in by Untitled UI components |
| vite, @vitejs/plugin-react, typescript, vitest, jsdom, @testing-library/* (dev) | MIT / Apache-2.0 | Build and tests |

## Worker (`cloud/package.json`, dev only; the Worker has no runtime dependencies)

| Package | License | Why |
|---|---|---|
| wrangler, @cloudflare/workers-types, @cloudflare/vitest-plugin | MIT / Apache-2.0 | Build, local dev, tests in the Workers runtime |
| typescript, vitest | Apache-2.0 / MIT | Types and tests |
| esbuild (through wrangler) | MIT | Editor bundle |

## Desktop app (`src-tauri/Cargo.toml`, root `package.json`)

| Crate / package | License | Why |
|---|---|---|
| tauri 2, tauri-plugin-autostart, -dialog, -updater, @tauri-apps/cli | MIT / Apache-2.0 | App shell, start with Windows, file dialogs, self-update |
| notify-rust | MIT / Apache-2.0 | Desktop notifications |
| serde, serde_json | MIT / Apache-2.0 | JSON |
| ureq | MIT / Apache-2.0 | HTTP |
| sha1 | MIT / Apache-2.0 | Git blob hashes (matches GitHub's) |
| dirs | MIT / Apache-2.0 | Documents folder |
| keyring | MIT / Apache-2.0 | Stores the sign-in token in the OS keychain (parked feature) |
| getrandom | MIT / Apache-2.0 | Random values |

## Under consideration (not used yet)

| What | License | Status |
|---|---|---|
| Fontin (exljbris) | Free font license, terms to check | Plan wants it for labels; see DECISIONS |
| RePoE PoE2 fork | Check per fork | game-data package (Phase 2) |
| GGG public trade data (`/api/trade2/data/static`) | GGG public endpoint | Item picture paths for the website (display only) |
| Playwright | Apache-2.0 | End-to-end tests, waiting for approval |
