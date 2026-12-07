/**
 * Renders the desktop app's screenshots for /desktop (cloud/public/img/app/*.webp) from the real
 * ui/ files, with the Tauri backend mocked by sample data. Run: node design/app-screenshots.cjs
 * (needs Playwright; then convert the PNGs in /tmp/app-shots to 1600px-wide webp).
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const OUT = '/tmp/app-shots';
fs.mkdirSync(OUT, { recursive: true });
const styles = ["", "(STYLE) DARKMODE", "(STYLE) AURA", "(STYLE) COBALT", "(STYLE) CUSTOMSOUNDS", "(STYLE) MYTHIC", "(STYLE) VAAL", "(STYLE) ZEN"].map(k => ({ key: k, name: k }));
const names = ["SOFT","REGULAR","SEMI-STRICT","STRICT","VERY-STRICT","UBER-STRICT","UBER-PLUS-STRICT"];
const now = Math.floor(Date.now()/1000);
const view = {
  version: "0.2.0", repo: "NeverSinkDev/NeverSink-Filter-for-PoE2",
  catalog: { styles, levels: names.map((n,i)=>({level:i,name:n})) },
  folders: [{ path: "C:\\Users\\Exile\\Documents\\My Games\\Path of Exile 2", exists: true }],
  settings: { styles: ["(STYLE) DARKMODE"], levels: [1,3], folder: null, schedule: "daily", notify: true, keep_edits: true },
  state: { installed: ["NeverSink's filter 2 - 1-REGULAR (darkmode).filter","NeverSink's filter 2 - 3-STRICT (darkmode).filter"], last_check: now-600, last_result: "2 filters up to date", last_ok: true, commit: "a1b2c3d4e5", changes: [{ title: "0.10.4a · Oct 15, 2026", lines: ["New uniques from the latest patch are tiered.", "Fixed: some quest items were hidden on Strict.", "Exalted Orbs now play the louder drop sound."] }] },
};
const day = (d)=>({ kind: "updated", at: now - d*86400 });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 720 }, deviceScaleFactor: 2 });
  await p.addInitScript(([view]) => {
    const res = { load_view: view, refresh: view, filter_changes: { styles: {}, levels: {} },  publisher_view: { displayName: "Ziggy", tag: "4f2a" }, cloud_view: null };
    window.__TAURI__ = { core: { invoke: async (c) => { if (c in res) return res[c]; throw new Error("x"); } }, event: { listen: async () => () => {} }, window: { getCurrentWindow: () => ({ minimize(){}, toggleMaximize(){}, close(){}, startDragging(){}, onResized: async()=>()=>{}, isMaximized: async()=>false }) } };
  }, [view]);
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'ui', 'index.html'));
  await p.waitForTimeout(800);
  // No version numbers in the pictures: they'd go stale next to the real download version.
  await p.addStyleTag({ content: '#footer { visibility: hidden; }' });
  await p.screenshot({ path: path.join(OUT, 'app-top.png') });
  for (const [sel, name] of [['#schedule', 'updates'], ['#publisher-panel', 'publisher']]) {
    await p.evaluate((s) => { const e = document.querySelector(s).closest('section'); e.scrollIntoView({ block: 'start' }); }, sel);
    await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(OUT, `app-${name}.png`) });
  }
  await b.close();
})();
