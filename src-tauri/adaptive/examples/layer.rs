// Proprietary. Copyright (c) 2026 Mohamed Moheyeldin. All rights reserved.
// Part of the Adaptive Filtering engine. See the LICENSE file in src-tauri/adaptive/.

//! Maintainer tool: `cargo run --example layer -- <look.filter> <Class or Ascendancy> <char level> <area level> <intensity 0-4>`
//! prints the look with the Adaptive layer, to load in game or run through the site's validator.

use poe2filters_adaptive::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    if a.len() < 6 {
        eprintln!("usage: layer <look.filter> <class> <char level> <area level> <intensity 0-4>");
        std::process::exit(2);
    }
    let base = std::fs::read_to_string(&a[1]).expect("read the look");
    let pack = Pack::bundled();
    let mut state = State::default();
    let t = Tuning { intensity: a[5].parse().unwrap_or(2), ..Default::default() };
    on_event(&pack, &mut state, &Event::Session, "", 1);
    on_event(&pack, &mut state, &Event::Area { level: a[4].parse().unwrap_or(1), id: "G_x".into() }, "", 2);
    on_event(&pack, &mut state, &Event::LevelUp { name: "Example".into(), class: a[2].clone(), level: a[3].parse().unwrap_or(1) }, "", 3);
    let d = decide(&pack, &t, &state);
    eprintln!("{}", d.status);
    for w in &d.why {
        eprintln!("  {}", w.text);
    }
    print!("{}", build_filter(&base, &d, &pack, &format!("Adaptive Intensity: {} (Auto)", pack.intensity.names[t.intensity.min(4) as usize])));
}
