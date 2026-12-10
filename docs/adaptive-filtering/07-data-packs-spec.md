# 07 · Data packs

## Content (`data/adaptive/pack.json`, proprietary, see data/adaptive/LICENSE)

`format` (1), `version` (date-based, `2026.12.10-1`), `game` ("1.0.0"), `kill_switch` (false),
`texts.reload_path`, `level` (phases, table, over/under, hysteresis, cooldown), `intensity` (names, class targets),
`classes`, `ascendancies` (name → class, optional overrides, confidence), `armour_classes`, `weapon_classes`,
`offhand_classes`, `never_touch`, `guards`, `log` (town/hideout patterns).

## Build and publish (`scripts/adaptive-pack.mjs`)

- `validate`: schema + invariants (every ascendancy maps to a class; no `never_touch` class in a gear list; table
  shape 5×6 with values 0–6, non-decreasing along both axes; guards present).
- `build`: writes `cloud/public/data/adaptive/pack.json` and `latest.json` `{format, version, sha256, size, url, signature?}`.
- `sign` (CI, deploy job): `tauri signer sign` with the app's existing update key (`TAURI_SIGNING_PRIVATE_KEY`),
  result stored as `latest.json.signature`. Same key and same minisign check as app updates.
- A pack release gets a line under "Filters & data packs" in the changelog (the check script enforces it when
  `data/adaptive/` changes).

## In the app

- Bundled pack compiled in (`include_str!`), always valid.
- On start and every 6 h while Adaptive is on: fetch `https://poe2filters.com/data/adaptive/latest.json`, then the
  pack; accept only if size + SHA-256 match, the minisign signature verifies against the app's update public key,
  the format is supported, it validates, and its version is newer. Stored as `pack.json`; the previous one is kept as
  `pack.prev.json`.
- Any failure → keep the current pack (offline mode works forever on bundled/last valid).
- Settings shows "Data version" and "Use the built-in data" (rollback); the next successful check can update again.
- `kill_switch: true` turns Adaptive off cleanly (files stay as last written; a notice explains).
- Static hosting cost: two small files served from the Worker's assets; no Worker invocation.
