# Adaptive Filtering engine

Proprietary: see [LICENSE](LICENSE). Not covered by the repository's Apache License. Outside
contributions are not accepted here (see CONTRIBUTING.md).

A pure Rust crate (no files, no network, no clock): the log parser, per-character state, the
decision (Level Awareness + Class Awareness + Adaptive Intensity), the filter layer, Why Hidden
explanations and the data pack format. The app talks to it only through `src/lib.rs`'s exports.

- Specs: [docs/adaptive-filtering/](../../docs/adaptive-filtering/)
- Tests: `cargo test` here (real log samples, simulated playthroughs, the full matrix).
- Test fixtures `tests/fixtures/look-*.filter` are poe2filters.com filters (CC BY 4.0).
