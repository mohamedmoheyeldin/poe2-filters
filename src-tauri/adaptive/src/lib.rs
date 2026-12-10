// Proprietary. Copyright (c) 2026 Mohamed Moheyeldin. All rights reserved.
// Part of the Adaptive Filtering engine. See the LICENSE file in src-tauri/adaptive/.

//! The Adaptive Filtering engine of PoE2 Filters: what the game's log says, who is playing,
//! what the filter should hold now, and why. Pure logic: no files, no network, no clock.
//! The app (src-tauri/src/adaptive.rs) feeds it log lines and writes what it returns.

pub mod engine;
pub mod layer;
pub mod log;
pub mod pack;
pub mod state;

pub use engine::{decide, on_event, should_write, would_show, Action, Decision, Mode, Query, Rule, Tuning, Verdict, Why, WriteNow};
pub use layer::{build_filter, check_layer, strip_layer};
pub use log::{parse_line, Event};
pub use pack::Pack;
pub use state::{Character, State, Sure};

/// The pack shipped inside the app: always there, always valid (tested).
pub const BUNDLED_PACK: &str = include_str!("../../../data/adaptive/pack.json");
