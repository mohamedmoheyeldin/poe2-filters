# 08 · Engine design

## Boundary (licensing)

- `src-tauri/adaptive/` — crate `poe2filters-adaptive` (proprietary): log parser, state, decisions, layer generator,
  explanations, pack format, validator. Pure Rust (serde, serde_json), no I/O, no clock: callers pass time in.
- `src-tauri/src/adaptive.rs` — app glue (Apache 2.0): finds and tails the log, loads/saves state and settings,
  fetches the look from the site, calls the engine, writes the file, raises alerts. Renamed from `matcher.rs`.
- `data/adaptive/` — the pack (proprietary).

Interface the app uses:

```
parse_line(&str) -> Option<Event>
Engine::new(pack, state) ; engine.on_event(ev, follow, now) -> Changed ; engine.tick(now)
engine.decide(&Settings, now) -> Decision { strictness, phase, class, ascendancy, class_strength, rules[], status, why[], summary, hold }
build_filter(base_text, &Decision, &Pack) -> String
would_show(&Decision, &Query) -> Verdict ; check_layer(&str, &Pack) -> Result<(), String>
Pack::from_json(&str) -> Result<Pack, String> ; migrate_settings(old json) -> Settings
```

## Event flow

Log tail (3 s poll, reads only new bytes; nothing runs while Adaptive is off) → `parse_line` → `on_event` updates
state → if the state changed, `decide` → if the decision key (`look|strictness|class rules hash`) differs from the
last written one and gating/cooldown/hold allow → fetch or reuse the cached look at that strictness → `build_filter`
→ atomic write → Reload Alert. No event → no work.

## Layering on any look

1. The look at the decided strictness comes from the site (`/api/main-filter`, `cls=all`), cached on disk per
   `look|strictness` with its revision, so offline keeps working. All seven steps are fetched in the background after
   setup. Listed filters and share codes work the same way; uploaded files have no recipe and are refused (as today).
2. **Hide rules** are new blocks placed before the look's first rule, each with the guards.
3. **Dim rules** never add visibility. For every `Show` rule of the look that can match the target (its `Class` and
   `Rarity` lines intersect the rule's; rules with `Continue`, uniques-only or no gear class are skipped), a narrowed
   copy is inserted directly before it: same conditions plus the rule's, same colors with lower alpha, smaller
   text, no sound/beam/icon. Items the look hides stay hidden; items it shows in that rule show dimmed in the
   look's own colors.
4. Everything is wrapped in comment markers; `strip_layer` removes it (used by tests to prove the look is untouched).

## Files

Settings `settings.json` → `adaptive` (alias `auto_match`); state `adaptive.json` (migrated from `match.json`);
look cache `adaptive-cache/`; backups `adaptive-backups/`; packs `pack.json`, `pack.prev.json`.

## Migration

See 03 (settings) and 00 (names). Migrated users get `confirmed = false`: nothing new is written until they
confirm the popup once; their existing `<Look> Auto` file stays as it is until then.

## Automated checks

- `cargo test -p poe2filters-adaptive`: parser on real samples, switching cases, level table, caps, hysteresis,
  simulated playthroughs (fresh campaign, racer, over-leveled, veteran, switcher), layer on sample looks.
- Matrix test: every class/ascendancy × intensity × phase × pre/post ascendancy × Always Show Valuables on/off →
  `check_layer` (syntax, order, guards, never-touch) and `strip_layer(build) == base`.
- `cloud/test/adaptive-layer.test.ts`: runs the same generator output (fixtures written by the Rust test) through the
  site's `validate.ts` for a sample of real looks × strictness.
