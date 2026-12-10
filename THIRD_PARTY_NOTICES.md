# Third-party notices

PoE2 Filters is built with other people's work. This file lists it, with each license. The exact versions are in the lock files (`package-lock.json`, `web/package-lock.json`, `cloud/package-lock.json`, `src-tauri/Cargo.lock`); each package's own license text ships inside the package.

## Game

Path of Exile 2, its item names and its item art belong to Grinding Gear Games. Item art loads from GGG's own image server and is shown on the website only, never inside the app or a filter. Path of Exile is a trademark of Grinding Gear Games. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Fonts

| Font | License |
|---|---|
| Inter | SIL Open Font License 1.1 |
| Cinzel | SIL Open Font License 1.1 |
| Alegreya SC | SIL Open Font License 1.1 |

## Color themes some looks are based on

Only the colors are used. Each look that uses one says so in its filter file.

| Theme | Used for | License | Source |
|---|---|---|---|
| Dracula | Colors for Vampire Dark and Vampire Light | MIT | https://draculatheme.com |
| Tokyo Night by enkia | Colors for Neon Metro Dark and Neon Metro Light | MIT | https://github.com/enkia/tokyo-night-vscode-theme |
| Solarized by Ethan Schoonover | Colors for Sunfade Dark and Sunfade Light | MIT | https://ethanschoonover.com/solarized/ |
| Nord by Arctic Ice Studio | Colors for Polar Dark and Polar Light | MIT | https://www.nordtheme.com |
| Gruvbox by Pavel Pertsev | Colors for Campfire Dark and Campfire Light | MIT | https://github.com/morhetz/gruvbox |
| Catppuccin | Colors for Cocoa Dark and Cocoa Light | MIT | https://catppuccin.com |
| Atom One Dark and One Light | Colors for Atomic Dark and Atomic Light | MIT | https://github.com/atom/atom/tree/master/packages/one-dark-syntax |
| Rosé Pine | Colors for Rosewood Dark and Rosewood Dawn | MIT | https://rosepinetheme.com |
| Everforest | Colors for Evergreen Dark and Evergreen Light | MIT | https://github.com/sainnhe/everforest |
| Kanagawa | Colors for Great Wave | MIT | https://github.com/rebelot/kanagawa.nvim |
| Night Owl by Sarah Drasner | Colors for Midnight Owl | MIT | https://github.com/sdras/night-owl-vscode-theme |
| Ayu | Colors for Sweetfish Dark and Sweetfish Light | MIT | https://github.com/ayu-theme/ayu-colors |
| Shades of Purple by Ahmad Awais | Colors for Ultraviolet | MIT | https://github.com/ahmadawais/shades-of-purple-vscode |
| Cobalt2 by Wes Bos | Colors for Cobalt Deep | MIT | https://github.com/wesbos/cobalt2-vscode |
| SynthWave '84 by Robb Owen | Colors for Synthwave | MIT | https://github.com/robb0wen/synthwave-vscode |
| Okabe and Ito's color-blind-safe colors | The colors of Clear Sight and the other color-blind-safe looks | published color scheme | https://jfly.uni-koeln.de/color/ |

## Interface components

Untitled UI React free components are copied into `web/src/components` (MIT, https://github.com/untitleduico/react).

## Website and Worker packages

| Package | Used in | Kind | License |
|---|---|---|---|
| @tauri-apps/cli | desktop app tooling | dev | Apache-2.0 OR MIT |
| @tailwindcss/typography | website | runtime | MIT |
| @untitledui/icons | website | runtime | MIT |
| react | website | runtime | MIT |
| react-aria | website | runtime | Apache-2.0 |
| react-aria-components | website | runtime | Apache-2.0 |
| react-dom | website | runtime | MIT |
| tailwind-merge | website | runtime | MIT |
| tailwindcss-animate | website | runtime | MIT |
| tailwindcss-react-aria-components | website | runtime | Apache-2.0 |
| @tailwindcss/vite | website | dev | MIT |
| @testing-library/react | website | dev | MIT |
| @testing-library/user-event | website | dev | MIT |
| @types/react | website | dev | MIT |
| @types/react-dom | website | dev | MIT |
| @vitejs/plugin-react | website | dev | MIT |
| jsdom | website | dev | MIT |
| tailwindcss | website | dev | MIT |
| typescript | website | dev | Apache-2.0 |
| vite | website | dev | MIT |
| vitest | website | dev | MIT |
| @cloudflare/vitest-plugin | Worker | dev | MIT |
| @cloudflare/workers-types | Worker | dev | MIT OR Apache-2.0 |
| typescript | Worker | dev | Apache-2.0 |
| vitest | Worker | dev | MIT |
| wrangler | Worker | dev | MIT OR Apache-2.0 |

## Desktop app (Rust) packages

Direct dependencies:

| Crate | Version | License |
|---|---|---|
| auto-launch | 0.6.1 | MIT |
| base64 | 0.23.1 | MIT OR Apache-2.0 |
| dirs | 7.0.0 | MIT OR Apache-2.0 |
| getrandom | 0.4.3 | MIT OR Apache-2.0 |
| keyring | 4.2.0 | MIT OR Apache-2.0 |
| minisign-verify | 0.3.0 | MIT |
| notify-rust | 4.19.0 | MIT OR Apache-2.0 |
| serde | 1.0.229 | MIT OR Apache-2.0 |
| serde_json | 1.0.154 | MIT OR Apache-2.0 |
| sha1 | 0.11.0 | MIT OR Apache-2.0 |
| sha2 | 0.11.3 | MIT OR Apache-2.0 |
| tauri | 2.13.0 | Apache-2.0 OR MIT |
| tauri-build | 2.8.0 | Apache-2.0 OR MIT |
| tauri-plugin-autostart | 2.7.0 | Apache-2.0 OR MIT |
| tauri-plugin-dialog | 2.9.0 | Apache-2.0 OR MIT |
| tauri-plugin-single-instance | 2.5.5 | Apache-2.0 OR MIT |
| tauri-plugin-updater | 2.14.1 | Apache-2.0 OR MIT |
| ureq | 3.6.0 | MIT OR Apache-2.0 |

The full dependency tree has 541 crates (all platforms). Their licenses, by count:

| Crates | License |
|---|---|
| 246 | MIT OR Apache-2.0 |
| 120 | MIT |
| 57 | Apache-2.0 OR MIT |
| 21 | Zlib OR Apache-2.0 OR MIT |
| 18 | Unicode-3.0 |
| 14 | Unlicense OR MIT |
| 13 | MIT/Apache-2.0 |
| 5 | MPL-2.0 |
| 5 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT |
| 3 | BSD-3-Clause |
| 3 | Apache-2.0/MIT |
| 3 | Apache-2.0 OR ISC OR MIT |
| 3 | ISC |
| 3 | Apache-2.0 |
| 2 | CC0-1.0 OR MIT-0 OR Apache-2.0 |
| 2 | Zlib |
| 2 | MIT OR Zlib OR Apache-2.0 |
| 2 | BSD-3-Clause OR MIT OR Apache-2.0 |
| 2 | MIT OR Apache-2.0 OR LGPL-2.1-or-later |
| 2 | MIT OR Apache-2.0 OR Zlib |
| 2 | Unlicense/MIT |
| 2 | CDLA-Permissive-2.0 |
| 1 | 0BSD OR MIT OR Apache-2.0 |
| 1 | ISC AND (Apache-2.0 OR ISC) |
| 1 | ISC AND (Apache-2.0 OR ISC) AND Apache-2.0 AND MIT AND BSD-3-Clause AND (Apache-2.0 OR ISC OR MIT) AND (Apache-2.0 OR ISC OR MIT-0) |
| 1 | BSD-3-Clause AND MIT |
| 1 | BSD-3-Clause/MIT |
| 1 | Apache-2.0 AND MIT |
| 1 | Apache-2.0 / MIT |
| 1 | proprietary: this project's own Adaptive Filtering engine (`src-tauri/adaptive/LICENSE`) |
| 1 | Apache-2.0 AND ISC |
| 1 | Apache-2.0 WITH LLVM-exception |
| 1 | (MIT OR Apache-2.0) AND Unicode-3.0 |

All of these are permissive licenses. The MPL-2.0 crates are used unmodified. To list every crate with its license: `cd src-tauri && cargo metadata --format-version 1`.

## Services

Cloudflare hosts the website and the filters. the price source provides the trade prices used once a day to sort valuable items in the site's own filters.
