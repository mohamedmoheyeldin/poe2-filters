/**
 * Renders the desktop app's screenshots for /desktop (cloud/public/img/app/*.webp) from the real
 * ui/ files, with the Tauri backend mocked by sample data. Run: node design/app-screenshots.cjs
 * (needs Playwright and Python with Pillow, which turns the PNGs into 1600px-wide webp).
 */
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const OUT = '/tmp/app-shots';
const DEST = path.join(__dirname, '..', 'cloud', 'public', 'img', 'app');
fs.mkdirSync(OUT, { recursive: true });
const styles = ["", "(STYLE) DARKMODE", "(STYLE) AURA", "(STYLE) COBALT", "(STYLE) CUSTOMSOUNDS", "(STYLE) MYTHIC", "(STYLE) VAAL", "(STYLE) ZEN"].map(k => ({ key: k, name: k }));
const names = ["SOFT","REGULAR","SEMI-STRICT","STRICT","VERY-STRICT","UBER-STRICT","UBER-PLUS-STRICT"];
const now = Math.floor(Date.now()/1000);
const view = {
  version: "0.6.0", release: "Beta V4", repo: "NeverSinkDev/NeverSink-Filter-for-PoE2",
  catalog: { styles, levels: names.map((n,i)=>({level:i,name:n})) },
  folders: [{ path: "C:\\Users\\Exile\\Documents\\My Games\\Path of Exile 2", exists: true }],
  settings: { styles: ["(STYLE) DARKMODE"], levels: [1,3], folder: null, schedule: "daily", notify: true, keep_edits: true, keep_running: true,
    site: [{ id: "flt_1", name: "Emberforge Strict", by: "poe2filters.com" }, { id: "code:1", name: "My Witch Leveling", by: "You", code: "x" }] },
  state: { installed: ["NeverSink's filter 2 - 1-REGULAR (darkmode).filter","NeverSink's filter 2 - 3-STRICT (darkmode).filter"],
    site: { flt_1: { file: "Emberforge Strict.filter", name: "Emberforge Strict", rev: "", sha: "" } },
    last_check: now-600, last_result: "3 filters up to date", last_ok: true, commit: "a1b2c3d4e5",
    changes: [{ title: "VERSION 0.10.4a", lines: ["New uniques from the latest patch are tiered.", "Fixed: some quest items were hidden on Strict.", "Exalted Orbs now play the louder drop sound."] }] },
};
const site = { items: [
  { id: "flt_1", slug: "emberforge-strict", source: "poe2filters", name: "Emberforge Strict", description: "Warm forge colors, loud drops for currency and uniques.", strictness: "strict", classes: ["Any"], swatch: ["#1a0f0a", "#ff962c", "#f6ce60", "#ec603a"] },
  { id: "flt_2", slug: "deadeye-bow-leveling", source: "community", author: "Ziggy", name: "Deadeye Bow Leveling", description: "Shows every bow and quiver while leveling.", strictness: "regular", classes: ["Ranger"], swatch: ["#0c1410", "#9be37a", "#e8e2c8", "#f08a3c"] },
  { id: "flt_3", slug: "neon-rift-very-strict", source: "poe2filters", name: "Neon Rift Very Strict", description: "Bright neon labels for late maps.", strictness: "very-strict", classes: ["Any"], swatch: ["#0e0a20", "#ba84ff", "#46e6c8", "#ff925c"] },
], more: true };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 720 }, deviceScaleFactor: 2 });
  await p.addInitScript(([view, site]) => {
    const res = { load_view: view, refresh: view, filter_changes: { styles: {}, levels: {} }, publisher_view: { displayName: "Ziggy", tag: "4f2a" }, cloud_view: null, site_browse: site, check_app_update: null, set_keep_running: view,
      match_looks: { looks: [{ id: "ember", name: "Emberforge", description: "Warm charcoal labels with ember and gold accents. The poe2filters.com signature look.", swatch: ["#1a0f0a", "#ff962c", "#f6ce60", "#ec603a"] }, { id: "frost", name: "Frostbound", description: "Cold steel blues with ice-white text; warm amber only for the best drops.", swatch: ["#0a141e", "#8cdeff", "#ecf6ff", "#ffaa5a"] }, { id: "neon", name: "Neon Rift", description: "Violet and teal on deep indigo, bright and easy to read.", swatch: ["#0e0a20", "#ba84ff", "#46e6c8", "#ff925c"] }], classes: ["Warrior", "Mercenary", "Ranger", "Huntress", "Monk", "Witch", "Sorceress", "Druid"] },
      match_view: { settings: { mode: "switch", look: "frost", style: "", campaign_level: 1, maps_level: 3, maps_from: 65, class: "", character: "", log_file: null },
        log: "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt", auto_file: "Frostbound Auto",
        reload_hint: "Press the reload button next to it in Options > Game > Item Filter to use it now: the game doesn't reload filter files by itself.",
        status: { log: "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt", fits: "Frostbound Strict (Monk)", file: "Frostbound Auto.filter",
          last: 'Wrote Frostbound Strict (Monk) to "Frostbound Auto.filter"', last_at: Math.floor(Date.now() / 1000) - 240, reload_at: Math.floor(Date.now() / 1000) - 240,
          seen: { character: "Exile", shown_class: "Invoker", class: "Monk", level: 66, area_level: 66, area_id: "MapCrypt", area_name: "Crypt", names: ["Exile"] } } },
      install_plan: { filters: [
        { file: "Emberforge Strict", site_name: "Emberforge Strict", installed: true },
        { file: "My Witch Leveling", site_name: "My Witch Leveling", installed: false },
        { file: "NeverSink's filter 2 - 1-REGULAR (darkmode)", site_name: null, installed: true },
        { file: "NeverSink's filter 2 - 3-STRICT (darkmode)", site_name: null, installed: true }], remove: [] } };
    window.__TAURI__ = { core: { invoke: async (c, a) => { if (c === "site_browse") return { items: site.items.filter((f) => f.source === a.source), more: a.source === "poe2filters" }; if (c in res) return res[c]; throw new Error("x"); } }, event: { listen: async () => () => {} }, window: { getCurrentWindow: () => ({ minimize(){}, toggleMaximize(){}, close(){}, startDragging(){}, onResized: async()=>()=>{}, isMaximized: async()=>false }) } };
  }, [view, site]);
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'ui', 'index.html'));
  await p.waitForTimeout(800);
  // No version numbers or moving embers in the pictures.
  await p.addStyleTag({ content: '#footer { visibility: hidden; } .embers { display: none; }' });
  await p.screenshot({ path: path.join(OUT, 'app-top.png') });
  for (const [sel, name, page] of [['#keep-running', 'updates', 'settings'], ['#match-mode', 'match', 'filters'], ['#site-grid', 'site', 'filters']]) {
    await p.click(`.nav-btn[data-go=${page}]`);
    await p.evaluate((s) => { const e = document.querySelector(s).closest('section'); e.scrollIntoView({ block: 'start' }); const g = document.getElementById('site-grid'); if (g) g.scrollTop = 0; }, sel);
    await p.waitForTimeout(400);
    await p.evaluate(() => { const g = document.getElementById('site-grid'); if (g) g.scrollTop = 0; });
    await p.waitForTimeout(100);
    await p.screenshot({ path: path.join(OUT, `app-${name}.png`) });
  }
  await b.close();
  for (const n of ['top', 'updates', 'match', 'site']) {
    execFileSync('python3', ['-c', `from PIL import Image\nim = Image.open("${OUT}/app-${n}.png").convert("RGB")\nim = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)\nim.save("${DEST}/app-${n}.webp", "WEBP", quality=86)`]);
  }
})();
