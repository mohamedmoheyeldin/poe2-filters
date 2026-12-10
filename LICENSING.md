# Licensing

PoE2 Filters has three parts, and each has its own license. A lawyer has not reviewed these terms
yet; that review is planned, especially for the proprietary license.

| Part | Where | License | In plain English |
|---|---|---|---|
| Code: the desktop app's shell and UI, the website, the Worker, the editor, scripts and docs | everything not listed below | [Apache License 2.0](LICENSE) + [NOTICE](NOTICE) | Use it, change it, ship it, also commercially. Keep the license and the NOTICE, say what you changed, and credit Mohamed Moheyeldin and poe2filters.com. |
| Adaptive Filtering engine and its data packs | [`src-tauri/adaptive/`](src-tauri/adaptive/LICENSE), [`data/adaptive/`](data/adaptive/LICENSE) | Proprietary, all rights reserved | You may read it here and run it inside the official app. You may not copy, change, reuse or redistribute it, or use the data anywhere else, without written permission. |
| Filters: every filter file the site and app produce | [`filters/`](filters/LICENSE), and the notice inside each file | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Use, share and change them freely. Keep the notice in the file and credit "poe2filters.com by Mohamed Moheyeldin". |

## Credit line, ready to copy

For anything built on the code:

> Built on PoE2 Filters by Mohamed Moheyeldin (https://poe2filters.com), Apache License 2.0.

For a filter or something made from one:

> Filter by poe2filters.com by Mohamed Moheyeldin (https://poe2filters.com), CC BY 4.0.

The project's own line, as the app's About and the website's footer show it:

> PoE2 Filters by Mohamed Moheyeldin · poe2filters.com · Code: Apache 2.0 · Adaptive engine: all rights reserved · Filters: CC BY 4.0

## What the engine boundary is

The engine is its own Rust crate (`src-tauri/adaptive/`, package `poe2filters-adaptive`) and the
data it reads is in `data/adaptive/`. Each folder has its own LICENSE, and every engine file starts
with a header that says so. The rest of the app talks to it through a small interface
(`src-tauri/src/adaptive.rs`, Apache 2.0): events from the game's log go in, a decision and the
text to write come out. Nothing outside those two folders contains the detection or decision logic.

## Earlier versions stay under MIT

Everything released up to Beta V5 (the website and the desktop app, including the earlier "Match my
character" and "LootSync" code) was published under the MIT License. Those versions stay under MIT
for everyone who has them: [docs/licenses/MIT-earlier-releases.txt](docs/licenses/MIT-earlier-releases.txt).
The licenses above apply from the release that introduced Adaptive Filtering. Filter files made
before that release carry the MIT notice and stay under it.

## Contributions

Contributions to the code are accepted under Apache 2.0 (what comes in goes out under the same
license). The engine folders take no outside contributions without Mohamed Moheyeldin's approval
and a written assignment or license. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Other people's work

Libraries, fonts and the color themes some looks are based on are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Path of Exile is a trademark of Grinding Gear
Games; this product isn't affiliated with or endorsed by Grinding Gear Games in any way.
