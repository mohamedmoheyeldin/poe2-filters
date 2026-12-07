const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);

// Friendly names, a line of text and a sample label colour for each known style.
const STYLE_INFO = {
  "":                      { name: "Normal",        desc: "NeverSink's standard look",          fg: "#ffcf4a", bg: "#2a1e05", bd: "#ffcf4a" },
  "(STYLE) DARKMODE":      { name: "Dark Mode",     desc: "Darker labels, easy on the eyes",    fg: "#e0c070", bg: "#0d0c0a", bd: "#6a5a30" },
  "(STYLE) AURA":          { name: "Aura",          desc: "Alternative colour theme",           fg: "#f4e6ff", bg: "#3b1d55", bd: "#c79cff" },
  "(STYLE) COBALT":        { name: "Cobalt",        desc: "Cool blue theme",                    fg: "#d8ecff", bg: "#0f2848", bd: "#5aa0ff" },
  "(STYLE) CUSTOMSOUNDS":  { name: "Custom Sounds", desc: "Standard look with NeverSink's own drop sounds", fg: "#ffcf4a", bg: "#2a1e05", bd: "#ffcf4a" },
  "(STYLE) MYTHIC":        { name: "Mythic",        desc: "Alternative colour theme",           fg: "#fff1c9", bg: "#4a2a00", bd: "#ffb347" },
  "(STYLE) VAAL":          { name: "Vaal",          desc: "Blood-red Vaal theme",               fg: "#ffd9d0", bg: "#4a0d08", bd: "#e0442f" },
  "(STYLE) ZEN":           { name: "Zen",           desc: "Calm, minimal labels",               fg: "#e8efe6", bg: "#1e2b22", bd: "#8fb59a" },
};

// The list of strictness levels comes from NeverSink's file names, so levels added or
// removed there show up here by themselves. These are only the descriptions of the ones we know,
// by name (not number), in case they're ever renumbered.
const LEVEL_INFO = {
  "SOFT": "Shows nearly everything. Very early campaign.",
  "REGULAR": "The campaign. A good first pick.",
  "SEMI-STRICT": "Late campaign and first maps.",
  "STRICT": "Early and mid mapping.",
  "VERY-STRICT": "Mid to late maps.",
  "UBER-STRICT": "Late endgame: only valuable items.",
  "UBER-PLUS-STRICT": "Only the very best drops.",
};

function levelDesc(l, all) {
  const known = LEVEL_INFO[l.name.toUpperCase()];
  if (known) return known;
  const i = all.indexOf(l);
  if (i === 0) return "Shows the most loot.";
  if (i === all.length - 1) return "Shows the least loot.";
  return "Stricter than the level above.";
}

const SCHEDULES = [
  { key: "manual", name: "Only when I click", desc: "Nothing runs in the background" },
  { key: "login",  name: "At login",          desc: "Once each time you sign in" },
  { key: "hours3", name: "Every 3 hours",     desc: "Best during a new league" },
  { key: "daily",  name: "Daily",             desc: "Recommended" },
  { key: "weekly", name: "Weekly",            desc: "Fewest checks" },
];

let view = null;
// When NeverSink last changed each style / strictness level (from poe2filters.com, read from NeverSink's repo).
let changes = { styles: {}, levels: {}, released_at: null };

const ago = (sec) => {
  const d = Math.max(0, Math.floor((Date.now() / 1000 - sec) / 86400));
  return d === 0 ? "today" : d === 1 ? "yesterday" : d < 45 ? `${d} days ago` : new Date(sec * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};
function changeTag(sec) {
  if (!sec) return null;
  const fresh = changes.released_at && sec >= changes.released_at - 3600;
  const t = el("span", `tag${fresh ? " fresh" : ""}`, `${fresh ? "Updated" : "Changed"} ${ago(sec)}`);
  t.title = new Date(sec * 1000).toLocaleString();
  return t;
}
// App style keys are folder names ("" = Normal, "(STYLE) DARKMODE"); the website uses "NORMAL", "DARKMODE".
const styleId = (key) => (key ? key.replace("(STYLE)", "").trim() : "NORMAL");
const sel = { styles: new Set(), levels: new Set(), folder: null, schedule: "daily", notify: true, keep_edits: false };

function titleCase(s) {
  return s.toLowerCase().replace(/(^|[-\s])\w/g, (m) => m.toUpperCase()).replace(/-/g, " ");
}

/** The "Divine Orb" label in a style's colours: the same everywhere it's shown. */
function sampleLabel(info) {
  const s = el("span", "sample", "Divine Orb");
  Object.assign(s.style, { color: info.fg, background: info.bg, borderColor: info.bd });
  return s;
}

function tile(cls, on, onClick, children) {
  const b = document.createElement("button");
  b.className = `tile ${cls}${on ? " on" : ""}`;
  b.setAttribute("aria-pressed", on ? "true" : "false");
  b.addEventListener("click", onClick);
  for (const c of children) b.append(c);
  return b;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function toggle(set, value) {
  set.has(value) ? set.delete(value) : set.add(value);
  render();
}

// The Filter Style sample label for each style, reused (copied) in the in-game tiles.
const sampleByStyle = new Map();

function render() {
  const styles = $("styles");
  styles.replaceChildren();
  sampleByStyle.clear();
  for (const s of view.catalog.styles) {
    const info = STYLE_INFO[s.key] || { name: s.name, desc: "Alternative colour theme", fg: "#ddd", bg: "#222", bd: "#888" };
    const sample = sampleLabel(info);
    sampleByStyle.set(s.key, sample);
    const tag = changeTag(changes.styles[styleId(s.key)]);
    styles.append(tile("", sel.styles.has(s.key), () => toggle(sel.styles, s.key),
      [el("span", "name", info.name), el("span", "desc", info.desc), ...(tag ? [tag] : []), sample]));
  }

  const levels = $("levels");
  levels.replaceChildren();
  for (const l of view.catalog.levels) {
    const num = el("span", "num"); num.append(el("b", null, String(l.level)));
    const txt = el("span", "txt");
    txt.append(el("span", "name", titleCase(l.name)), el("span", "desc", levelDesc(l, view.catalog.levels)));
    const tag = changeTag(changes.levels[`${l.level}-${l.name}`]);
    levels.append(tile("level", sel.levels.has(l.level), () => toggle(sel.levels, l.level), [num, txt, ...(tag ? [tag] : [])]));
  }

  // folder
  const detected = view.folders.find((f) => f.exists);
  const folder = sel.folder || (detected && detected.path) || (view.folders[0] && view.folders[0].path) || "";
  $("folder").textContent = folder || "Not found";
  const status = $("folder-status");
  if (sel.folder) {
    status.textContent = "chosen"; status.className = "tag ok";
  } else if (detected) {
    status.textContent = "found"; status.className = "tag ok";
  } else {
    status.textContent = "not found: start the game once, or choose it"; status.className = "tag bad";
  }

  const schedule = $("schedule");
  schedule.replaceChildren();
  for (const s of SCHEDULES) {
    const t = tile("opt", sel.schedule === s.key, () => { sel.schedule = s.key; render(); },
      [el("span", "name", s.name), el("span", "desc", s.desc)]);
    t.setAttribute("role", "radio");
    t.setAttribute("aria-checked", sel.schedule === s.key ? "true" : "false");
    schedule.append(t);
  }

  $("notify").checked = sel.notify;
  $("keep-edits").checked = sel.keep_edits;

  renderInGameNames();
  renderChanges();

  const count = sel.styles.size * sel.levels.size;
  const installedBefore = view.state.installed.length > 0;
  $("install").textContent = count === 0
    ? "Remove Installed Filters"
    : installedBefore ? `Save & Update ${count} Filter${count === 1 ? "" : "s"}` : `Install ${count} Filter${count === 1 ? "" : "s"}`;

  const st = view.state;
  if (st.last_check) {
    const when = new Date(st.last_check * 1000).toLocaleString();
    setStatus(`Last check ${when}: ${st.last_result}`, st.last_ok ? "" : "bad");
  }
  $("footer").textContent = `v${view.version} · filters by NeverSink · source: github.com/${view.repo}` +
    (st.commit ? ` @ ${st.commit.slice(0, 7)}` : "");
}

// The game lists filters by file name without ".filter".
function renderInGameNames() {
  const names = view.state.installed
    .filter((f) => f.endsWith(".filter"))
    .map((f) => f.slice(0, -".filter".length).trim())
    .sort();
  $("ingame").hidden = names.length === 0;
  const list = $("ingame-list");
  list.replaceChildren();
  for (const n of names) {
    // "NeverSink's filter 2 - 3-STRICT (darkmode)" -> level 3 "Strict", style "Dark Mode"
    const m = / - (\d+)-([A-Z-]+)(?:\s*\(([^)]+)\))?\s*$/.exec(n);
    const styleKey = m && m[3] ? `(STYLE) ${m[3].toUpperCase().replace(/\s+/g, "")}` : "";
    const info = STYLE_INFO[styleKey] || { name: m && m[3] ? titleCase(m[3]) : "Normal", fg: "#ddd", bg: "#222", bd: "#888" };
    // An exact copy of this style's label from Filter Style above.
    const sample = sampleByStyle.has(styleKey) ? sampleByStyle.get(styleKey).cloneNode(true) : sampleLabel(info);
    const exact = el("span", "exact", n);
    const hint = el("span", "copy-hint", "click to copy");
    // Installed = picked: same gold "selected" frame as the chosen Filter Style box.
    const t = tile("", true, async () => {
      try {
        await navigator.clipboard.writeText(n);
        t.classList.add("copied");
        hint.textContent = "copied";
        setTimeout(() => { t.classList.remove("copied"); hint.textContent = "click to copy"; }, 1200);
      } catch { /* copying is only a convenience */ }
    }, [
      el("span", "name", info.name),
      el("span", "desc", m ? `${m[1]} · ${titleCase(m[2])}` : ""),
      sample,
      exact,
      hint,
    ]);
    t.title = "Copy the name to pick in game";
    list.append(t);
  }
}

function renderChanges() {
  const changes = view.state.changes || [];
  $("changes-panel").hidden = changes.length === 0;
  const box = $("changes");
  box.replaceChildren();
  changes.forEach((c, i) => {
    const d = el("details", "change");
    d.open = i === 0;
    d.append(el("summary", null, c.title));
    const ul = el("ul");
    for (const line of c.lines) ul.append(el("li", line.endsWith(":") ? "sub" : null, line));
    d.append(ul);
    box.append(d);
  });
}

function setStatus(text, cls = "") {
  const s = $("status");
  s.textContent = text;
  s.className = `status ${cls}`;
}

function busy(on) {
  for (const b of document.querySelectorAll("button")) b.disabled = on;
}

function adopt(v) {
  view = v;
  const s = v.settings;
  // Forget styles or levels NeverSink no longer has (once the list is known).
  const haveStyles = new Set(v.catalog.styles.map((x) => x.key));
  const haveLevels = new Set(v.catalog.levels.map((x) => x.level));
  sel.styles = new Set(s.styles.filter((k) => !haveStyles.size || haveStyles.has(k)));
  sel.levels = new Set(s.levels.filter((n) => !haveLevels.size || haveLevels.has(n)));
  sel.folder = s.folder || null;
  sel.schedule = s.schedule;
  sel.notify = s.notify;
  sel.keep_edits = s.keep_edits;
}

async function install() {
  busy(true);
  setStatus("Working…");
  $("log").replaceChildren();
  try {
    const res = await invoke("apply", {
      settings: {
        styles: [...sel.styles],
        levels: [...sel.levels].sort(),
        folder: sel.folder,
        schedule: sel.schedule,
        notify: sel.notify,
        keep_edits: sel.keep_edits,
      },
    });
    adopt(res.view);
    render();
    const r = res.report;
    const lines = [
      ...r.updated.map((f) => `Installed ${f}`),
      ...r.removed.map((f) => `Removed ${f}`),
      ...r.kept.map((f) => `Kept your edited ${f}`),
    ];
    for (const l of lines) $("log").append(el("li", null, l));
    // The game only reads a filter file when it's picked or reloaded: say how, with the exact chat command.
    if (r.updated.length) {
      const name = String(r.updated[0]).split(/[\\/]/).pop().replace(/\.filter$/i, "");
      $("log").append(el("li", null, `In the game, type /itemfilter ${name} in chat (or press reload in Options › Game › Item Filter) to load it now.`));
    }
    const summary = r.updated.length || r.removed.length
      ? `Done: ${r.updated.length} installed or updated, ${r.removed.length} removed, ${r.unchanged} already current.`
      : `Everything is already up to date (${r.unchanged} files).`;
    setStatus(summary + (r.kept.length ? ` Kept ${r.kept.length} edited file(s).` : ""), "ok");
  } catch (e) {
    setStatus(String(e), "bad");
  } finally {
    busy(false);
  }
}

async function init() {
  adopt(await invoke("load_view"));
  if (view.catalog.styles.length) render();
  else setStatus("Loading the filter list from GitHub…");
  try {
    adopt(await invoke("refresh"));
    render();
  } catch (e) {
    if (!view.catalog.styles.length) setStatus(String(e), "bad");
  }

  $("install").addEventListener("click", install);
  $("notify").addEventListener("change", (e) => { sel.notify = e.target.checked; });
  $("keep-edits").addEventListener("change", (e) => { sel.keep_edits = e.target.checked; });
  $("remove-all").addEventListener("click", removeEverything);
  $("appupdate-btn").addEventListener("click", installAppUpdate);
  checkAppUpdate();
  // Keep looking while the app stays open: once a day, and when it comes back to the front
  // after a day or more.
  let lastAppCheck = Date.now();
  const DAY = 24 * 3600 * 1000;
  setInterval(() => { lastAppCheck = Date.now(); checkAppUpdate(); }, DAY);
  window.addEventListener("focus", () => {
    if (Date.now() - lastAppCheck >= DAY) { lastAppCheck = Date.now(); checkAppUpdate(); }
  });
  setupCloud();
  invoke("filter_changes").then((c) => { changes = c; render(); }).catch(() => { /* offline: no tags */ });
  $("choose").addEventListener("click", async () => {
    const p = await invoke("pick_folder");
    if (p) { sel.folder = p; render(); }
  });
  $("detect").addEventListener("click", () => { sel.folder = null; render(); });
  $("open").addEventListener("click", () => {
    const p = $("folder").textContent;
    if (p && p !== "Not found") invoke("open_folder", { path: p }).catch((e) => setStatus(String(e), "bad"));
  });
}

async function removeEverything() {
  busy(true);
  try {
    const r = await invoke("remove_everything");
    if (!r) return; // cancelled
    $("log").replaceChildren();
    for (const f of r.removed) $("log").append(el("li", null, `Removed ${f}`));
    for (const f of r.kept) $("log").append(el("li", null, `Kept your edited ${f}`));
    adopt(await invoke("load_view"));
    render();
    setStatus(`Removed ${r.removed.length} file(s), stopped automatic updates and cleared the settings.` +
      (r.kept.length ? ` Kept ${r.kept.length} edited file(s).` : ""), "ok");
  } catch (e) {
    setStatus(String(e), "bad");
  } finally {
    busy(false);
  }
}

// New version of this app on GitHub Releases: show a bar at the top.
async function checkAppUpdate() {
  try {
    const u = await invoke("check_app_update");
    if (!u) return;
    $("appupdate-text").textContent = `A new version of this app is available: v${u.version}`;
    $("appupdate").hidden = false;
  } catch { /* offline or no release yet: say nothing */ }
}

async function installAppUpdate() {
  busy(true);
  $("appupdate-text").textContent = "Downloading the new version… the app restarts when it's done.";
  try {
    await invoke("install_app_update");
  } catch (e) {
    $("appupdate-text").textContent = `Update failed: ${e}`;
    busy(false);
  }
}

// ---------- Publisher key (made on poe2filters.com; kept in the system keychain) ----------

function showPublisher(p, msg = "", cls = "") {
  $("publisher-none").hidden = !!p;
  $("publisher-saved").hidden = !p;
  if (p) $("publisher-name").textContent = `${p.displayName} #${p.tag}`;
  $("publisher-status").textContent = msg;
  $("publisher-status").className = `status ${cls}`;
}

function setupPublisher() {
  invoke("publisher_view")
    .then((p) => showPublisher(p))
    .catch((e) => showPublisher(null, `Your saved key couldn't be checked: ${e}`, "bad"));
  $("publisher-import").addEventListener("click", async () => {
    const text = $("publisher-input").value;
    if (!text.trim()) return;
    showPublisher(null, "Checking the key…");
    try {
      const p = await invoke("publisher_import", { text });
      $("publisher-input").value = "";
      showPublisher(p, "Key saved in your system keychain.", "ok");
    } catch (e) {
      showPublisher(null, String(e), "bad");
    }
  });
  $("publisher-forget").addEventListener("click", async () => {
    if (!confirm("Remove the publisher key from this computer? Keep your backup file: without the key you can't update your filters.")) return;
    await invoke("publisher_forget");
    showPublisher(null, "Removed from this computer.");
  });
  $("publisher-web").addEventListener("click", (e) => { e.preventDefault(); invoke("cloud_open_website", { page: "publisher" }).catch(() => {}); });
}

// ---------- Cloud sync (talks only to our cloud service) ----------

// Private beta: the tester code is checked by the cloud service, which hands back a pass
// (kept in the system keychain). Nothing in the app unlocks cloud sync by itself.
function setupBetaUnlock() {
  $("beta-website").addEventListener("click", () => invoke("cloud_open_website").catch(() => {}));
}

let cloud = null; // last CloudView from Rust
let cloudChosen = new Map(); // filter_key -> name on the account (unsaved edits included)

const NICE = (x) => x.toLowerCase().replace(/(^|[-\s])\w/g, (m) => m.toUpperCase()).replace(/-/g, " ");

function cloudMsg(text, cls = "") {
  $("cloud-status").textContent = text;
  $("cloud-status").className = `status ${cls}`;
}

function adoptCloud(v) {
  cloud = v;
  const sel = (v.selections && v.selections.selections) || [];
  cloudChosen = new Map(sel.map((x) => [x.filter_key, x.display_name]));
}

function renderCloud() {
  const v = cloud;
  $("cloud-panel").hidden = !v.available;
  $("beta-unlock").hidden = !!v.beta;
  $("cloud-signed-out").hidden = !v.beta || v.connected;
  $("cloud-signed-in").hidden = !v.beta || !v.connected;
  if (!v.beta || !v.connected) return;

  const me = v.me || {};
  $("cloud-name").textContent = me.account_name || "Connected";
  $("cloud-expiry").textContent = me.signin_expires_at
    ? `sign-in valid until ${new Date(me.signin_expires_at * 1000).toLocaleDateString()}`
    : "";
  $("cloud-storage-warning").hidden = v.storage !== "file";
  $("cloud-auto").checked = !!me.auto_update;

  const banner = $("cloud-banner");
  banner.hidden = !(me.status === "expiring" || me.status === "needs_reconnect");
  banner.className = `cloud-banner${me.status === "needs_reconnect" ? " bad" : ""}`;
  banner.textContent = me.status === "expiring"
    ? "Your Path of Exile sign-in ends soon. Click Reconnect to keep your account's filters updated."
    : "Your Path of Exile sign-in ended, so your account's filters aren't updated any more. Click Reconnect.";
  if (v.error) cloudMsg(v.error, "bad");

  // Picker: one row per strictness, one checkbox per style (built from the cloud's catalog).
  const cap = me.filter_cap || 10;
  const filters = (v.catalog && v.catalog.filters) || [];
  $("cloud-cap").textContent = `(${cloudChosen.size} of ${cap})`;
  const grid = $("cloud-grid");
  grid.replaceChildren();
  const levels = new Map();
  for (const f of filters) {
    if (!levels.has(f.strictness)) levels.set(f.strictness, []);
    levels.get(f.strictness).push(f);
  }
  for (const [strictness, list] of levels) {
    const row = el("div", "cloud-level");
    row.append(el("span", "lv", NICE(strictness)));
    for (const f of list) {
      const on = cloudChosen.has(f.key);
      const full = !on && cloudChosen.size >= cap;
      const label = el("label", `chip${on ? " on" : ""}${full ? " off" : ""}`);
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = on;
      box.disabled = full;
      box.addEventListener("change", () => {
        if (box.checked) cloudChosen.set(f.key, f.default_name);
        else cloudChosen.delete(f.key);
        renderCloud();
      });
      label.append(box, document.createTextNode(NICE(f.style)));
      row.append(label);
    }
    grid.append(row);
  }
  if (!filters.length) grid.append(el("p", "hint", "The filter list isn't available yet."));

  // Selected: name on the account + status per filter.
  const status = new Map(((v.selections && v.selections.selections) || []).map((x) => [x.filter_key, x]));
  const byKey = new Map(filters.map((f) => [f.key, f]));
  const list = $("cloud-selected");
  list.replaceChildren();
  for (const [key, name] of cloudChosen) {
    const f = byKey.get(key);
    const st = status.get(key);
    const li = el("li");
    const input = document.createElement("input");
    input.value = name;
    input.maxLength = 64;
    input.setAttribute("aria-label", "Name on your account");
    input.addEventListener("input", () => cloudChosen.set(key, input.value));
    const stText = !st ? "Not saved" : st.status === "up_to_date" ? `Up to date ${st.version || ""}` : st.status === "error" ? "Error" : "Pending";
    li.append(
      el("span", "what", f ? `${NICE(f.strictness)} · ${NICE(f.style)}` : key),
      input,
      el("span", `st ${st ? st.status : "pending"}`, stText),
    );
    if (st && st.message) li.append(el("span", "msg", st.message));
    list.append(li);
  }
}

async function cloudAction(button, fn, okText) {
  const prev = button.disabled;
  button.disabled = true;
  try {
    const v = await fn();
    if (v) adoptCloud(v);
    renderCloud();
    if (okText) cloudMsg(okText, "ok");
  } catch (e) {
    cloudMsg(String(e), "bad");
  } finally {
    button.disabled = prev;
  }
}

function connectCloud(button) {
  cloudMsg("Finish signing in in your browser…");
  return cloudAction(button, () => invoke("cloud_connect"), "Connected. Pick the filters to keep on your account, then Save.");
}

async function setupCloud() {
  try {
    adoptCloud(await invoke("cloud_view"));
    renderCloud();
  } catch (e) {
    cloudMsg(String(e), "bad");
  }
  setupBetaUnlock();
  setupPublisher();
  $("cloud-connect").addEventListener("click", (e) => connectCloud(e.currentTarget));
  $("cloud-reconnect").addEventListener("click", (e) => connectCloud(e.currentTarget));
  $("cloud-save").addEventListener("click", (e) =>
    cloudAction(e.currentTarget, () => invoke("cloud_save", {
      selections: [...cloudChosen].map(([filter_key, display_name]) => ({ filter_key, display_name: display_name.trim() })),
    }), "Saved. Your account will be updated shortly."));
  $("cloud-auto").addEventListener("change", (e) => {
    const box = e.currentTarget;
    const on = box.checked;
    cloudAction(box, () => invoke("cloud_set_auto", { on }));
  });
  $("cloud-sync").addEventListener("click", (e) =>
    cloudAction(e.currentTarget, async () => { await invoke("cloud_sync_now"); return null; },
      "Queued. Your account's filters will be updated in a few minutes."));
  $("cloud-web").addEventListener("click", () => invoke("cloud_open_dashboard").catch((e) => cloudMsg(String(e), "bad")));
  $("cloud-disconnect").addEventListener("click", () => {
    $("cloud-disconnect").hidden = true;
    $("cloud-disconnect-confirm").hidden = false;
    cloudMsg("Disconnecting deletes your cloud settings. Filters already on your account stay there.");
  });
  $("cloud-disconnect-confirm").addEventListener("click", (e) => {
    $("cloud-disconnect").hidden = false;
    $("cloud-disconnect-confirm").hidden = true;
    cloudAction(e.currentTarget, () => invoke("cloud_disconnect"), "Disconnected.");
  });
}

// Title bar: minimize / maximize / close for our own frame. Dragging and
// double-click-to-maximize come from data-tauri-drag-region on the bar.
// Set up apart from init() so the window can always be closed.
function setupTitlebar() {
  const win = window.__TAURI__.window.getCurrentWindow();
  $("tb-min").addEventListener("click", () => win.minimize());
  $("tb-max").addEventListener("click", () => win.toggleMaximize());
  $("tb-close").addEventListener("click", () => win.close());

  // Maximized windows lose the frame border and show the "restore" icon.
  const syncMaximized = async () => {
    const max = await win.isMaximized();
    document.documentElement.classList.toggle("maximized", max);
    $("tb-max").title = max ? "Restore" : "Maximize";
    $("tb-max").setAttribute("aria-label", $("tb-max").title);
  };
  win.onResized(syncMaximized);
  syncMaximized();
}

setupTitlebar();
$("contact-link").addEventListener("click", (e) => {
  e.preventDefault(); // open the mail app, not a page inside the app window
  invoke("open_contact_email").catch(() => {});
});
$("site-link").addEventListener("click", (e) => {
  e.preventDefault();
  invoke("cloud_open_website").catch(() => {});
});
$("source-link").addEventListener("click", (e) => {
  e.preventDefault(); // open in the browser, not inside the app window
  invoke("open_filter_source").catch(() => {});
});
init();
