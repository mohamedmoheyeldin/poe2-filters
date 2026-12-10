const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);

// Friendly names, a line of text and a sample label color for each known style.
const STYLE_INFO = {
  "":                      { name: "Normal",        desc: "NeverSink's standard look",          fg: "#ffcf4a", bg: "#2a1e05", bd: "#ffcf4a" },
  "(STYLE) DARKMODE":      { name: "Dark Mode",     desc: "Darker labels, easy on the eyes",    fg: "#e0c070", bg: "#0d0c0a", bd: "#6a5a30" },
  "(STYLE) AURA":          { name: "Aura",          desc: "Alternative color theme",           fg: "#f4e6ff", bg: "#3b1d55", bd: "#c79cff" },
  "(STYLE) COBALT":        { name: "Cobalt",        desc: "Cool blue theme",                    fg: "#d8ecff", bg: "#0f2848", bd: "#5aa0ff" },
  "(STYLE) CUSTOMSOUNDS":  { name: "Custom Sounds", desc: "Standard look with NeverSink's own drop sounds", fg: "#ffcf4a", bg: "#2a1e05", bd: "#ffcf4a" },
  "(STYLE) MYTHIC":        { name: "Mythic",        desc: "Alternative color theme",           fg: "#fff1c9", bg: "#4a2a00", bd: "#ffb347" },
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
const sel = { styles: new Set(), levels: new Set(), folder: null, schedule: "daily", notify: true, keep_edits: false, keep_running: true, site: [] };

function titleCase(s) {
  return s.toLowerCase().replace(/(^|[-\s])\w/g, (m) => m.toUpperCase()).replace(/-/g, " ");
}

/** The "Divine Orb" label in a style's colors: the same everywhere it's shown. */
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

// The sample label for each style, reused (copied) in the in-game tiles.
const sampleByStyle = new Map();

function render() {
  if (view.catalog.styles.length) $("styles").replaceChildren();
  sampleByStyle.clear();
  for (const s of view.catalog.styles) sampleByStyle.set(s.key, sampleLabel(styleInfo(s)));
  renderSite();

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
  renderKeepRunning();

  $("levels-section").hidden = sel.styles.size === 0;
  renderChanges();
  renderPlan();

  const st = view.state;
  // After a Save this session the status shows its result; otherwise only when the filters were
  // last brought up to date (or what went wrong last time).
  if (!statusFresh && st.last_check) {
    if (st.last_ok) setStatus(`Your filters were last updated ${ago(st.last_success || st.last_check)}.`);
    else setStatus(`The last update didn't work: ${st.last_result}`, "bad");
  }
  $("footer").textContent = view.release;
  renderSiteChosen();
}

/** The settings as picked on screen right now (what Save sends). */
function currentSettings() {
  return {
    styles: [...sel.styles],
    levels: [...sel.levels].sort(),
    folder: sel.folder,
    schedule: sel.schedule,
    notify: sel.notify,
    keep_edits: sel.keep_edits,
    keep_running: sel.keep_running,
    site: sel.site,
  };
}

/** NeverSink's "NeverSink's filter 2 - 3-STRICT (darkmode)" as "Dark Mode · 3 Strict". */
function neverSinkLabel(n) {
  const m = / - (\d+)-([A-Z-]+)(?:\s*\(([^)]+)\))?\s*$/.exec(n);
  if (!m) return n;
  const styleKey = m[3] ? `(STYLE) ${m[3].toUpperCase().replace(/\s+/g, "")}` : "";
  const style = (STYLE_INFO[styleKey] || { name: m[3] ? titleCase(m[3]) : "Normal" }).name;
  return `${style} · ${m[1]} ${titleCase(m[2])}`;
}

// The Install box shows exactly what Save will leave in the game folder, asked from the app
// itself (same file names Save uses), so it follows every pick live.
let planAsk = 0;
async function renderPlan() {
  const ask = ++planAsk;
  let plan;
  try {
    plan = await invoke("install_plan", { settings: currentSettings() });
  } catch {
    return;
  }
  if (ask !== planAsk) return; // a newer pick is already being shown
  const list = $("plan");
  list.replaceChildren();
  for (const f of plan.filters) {
    const li = el("li");
    const what = el("span", "what");
    what.append(
      el("b", null, f.site_name || neverSinkLabel(f.file)),
      document.createTextNode(" "),
      el("span", null, f.site_name ? "· poe2filters.com" : "· NeverSink"),
    );
    const exact = el("code", "exact", f.file);
    exact.title = "The name to pick in game";
    what.append(el("br"), exact);
    li.append(what);
    if (!f.installed) li.append(el("span", "tag fresh", "New"));
    const copy = el("button", "btn link", "Copy");
    copy.type = "button";
    copy.title = "Copy the name to pick in game";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(f.file);
        copy.textContent = "Copied";
        setTimeout(() => { copy.textContent = "Copy"; }, 1200);
      } catch { /* copying is only a convenience */ }
    });
    li.append(copy);
    list.append(li);
  }
  const n = plan.filters.length;
  const changed = plan.remove.length > 0 || plan.filters.some((f) => !f.installed);
  $("plan").hidden = n === 0;
  $("plan-empty").hidden = n !== 0;
  $("plan-hint").hidden = n === 0;
  $("plan-remove-box").hidden = plan.remove.length === 0;
  $("plan-remove-title").textContent = `Save also removes ${plan.remove.length} filter${plan.remove.length === 1 ? "" : "s"} you no longer picked`;
  $("plan-remove").replaceChildren(...plan.remove.map((r) => el("li", null, r)));
  const plural = (k) => `${k} Filter${k === 1 ? "" : "s"}`;
  const btn = $("install");
  btn.disabled = n === 0 && plan.remove.length === 0;
  btn.textContent = n === 0
    ? (plan.remove.length ? `Remove ${plural(plan.remove.length)}` : "Install Filters")
    : changed ? `Save & Install ${plural(n)}` : `Update ${plural(n)}`;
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

/** No list of NeverSink's styles yet (first start, offline): say so in their boxes. */
function emptyCatalog(text, bad = false) {
  for (const id of ["styles", "levels"]) {
    const p = el("p", `status${bad ? " bad" : ""}`, id === "styles" ? text.replace("filter list", "filters") : text);
    p.style.margin = "0 auto";
    p.style.gridColumn = "1 / -1";
    p.style.flexBasis = "100%";
    $(id).replaceChildren(p);
  }
  if (bad) {
    const retry = el("button", "btn small", "Try again");
    retry.type = "button";
    retry.addEventListener("click", async () => {
      emptyCatalog("Loading NeverSink's filter list from GitHub…");
      try { adopt(await invoke("refresh")); render(); } catch (e) { emptyCatalog(`Couldn't load NeverSink's filter list: ${e}`, true); }
    });
    retry.style.gridColumn = "2 / 4";
    $("styles").append(retry);
  }
}

let statusFresh = false; // set once a Save ran in this window
function setStatus(text, cls = "") {
  for (const id of ["status", "settings-status"]) {
    const s = $(id);
    s.textContent = text;
    s.className = `status ${cls}`;
  }
}

function busy(on) {
  for (const b of document.querySelectorAll("button:not(.nav-btn):not(.tb-btn)")) b.disabled = on;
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
  sel.keep_running = s.keep_running !== false;
  sel.site = (s.site || []).map((c) => ({ ...c }));
}

/** Settings › "When you close the window": what closing does, in plain words. */
function renderKeepRunning() {
  $("keep-running").checked = sel.keep_running;
  $("keep-running-hint").textContent = sel.keep_running
    ? "Closing the window keeps the app in the background. Open it again from its icon, or right-click the icon and pick Quit."
    : sel.schedule === "manual"
      ? "Closing the window quits the app completely. Nothing runs in the background or starts when you sign in."
      : "Closing the window quits the app completely: nothing runs in the background or starts when you sign in, so your filters only update while the app is open.";
}

/** Applied right away: the tray icon and the start-at-login entry follow the choice. */
async function setKeepRunning(e) {
  const on = e.target.checked;
  e.target.disabled = true;
  try {
    await invoke("set_keep_running", { on });
    sel.keep_running = on;
    renderKeepRunning();
    const st = $("keep-running-status");
    st.textContent = on ? "Saved. The app will stay in the background when you close it." : "Saved. Closing the window now quits the app and stops everything it runs.";
    st.className = "status ok";
  } catch (err) {
    e.target.checked = !on;
    $("keep-running-status").textContent = String(err);
    $("keep-running-status").className = "status bad";
  } finally {
    e.target.disabled = false;
  }
}

async function install() {
  busy(true);
  setStatus("Working…");
  $("log").replaceChildren();
  try {
    statusFresh = true;
    const res = await invoke("apply", { settings: currentSettings() });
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
  else emptyCatalog("Loading NeverSink's filter list from GitHub…");
  try {
    adopt(await invoke("refresh"));
    render();
  } catch (e) {
    if (!view.catalog.styles.length) {
      render();
      emptyCatalog(`Couldn't load NeverSink's filter list: ${e}`, true);
    }
  }

  $("install").addEventListener("click", install);
  $("notify").addEventListener("change", (e) => { sel.notify = e.target.checked; });
  $("keep-edits").addEventListener("change", (e) => { sel.keep_edits = e.target.checked; });
  $("keep-running").addEventListener("change", setKeepRunning);
  $("remove-all").addEventListener("click", removeEverything);
  $("appupdate-btn").addEventListener("click", installAppUpdate);
  setupAbout();
  setupMatch();
  checkAppUpdate(true);
  // Keep looking while the app stays open: once a day, and when it comes back to the front
  // after a day or more.
  let lastAppCheck = Date.now();
  const DAY = 24 * 3600 * 1000;
  setInterval(() => { lastAppCheck = Date.now(); checkAppUpdate(); }, DAY);
  window.addEventListener("focus", () => {
    if (Date.now() - lastAppCheck >= DAY) { lastAppCheck = Date.now(); checkAppUpdate(); }
  });
  setupCloud();
  setupSite();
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
    if (!r) return; // canceled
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

// New version of this app: it updates itself. Right after the window opens it installs the new
// version straight away (a few seconds, then it opens again); later while it's open, a bar offers
// it so nothing restarts under your hands. Where the app can't replace itself (a .deb or .rpm
// install), the bar points to the download page instead.
let appUpdate = null;
// Players only ever see the release name (view.release, "Beta V1"), never the build number the
// updater compares. The name is set in src-tauri/src/main.rs (RELEASE_NAME).
const LAST_APP_CHECK = "poe2f.app.lastCheck";

function aboutStatus(text, cls = "") {
  $("about-status").textContent = text;
  $("about-status").className = `status ${cls}`;
}

function showLastCheck() {
  const t = Number(localStorage.getItem(LAST_APP_CHECK)) || 0;
  $("about-last").textContent = t ? `Last checked ${new Date(t).toLocaleString()}.` : "";
}

/** The version pill in the title bar and the "About this app" state. */
function showAppState() {
  const tb = $("tb-version");
  const state = $("about-state");
  if (appUpdate) {
    tb.textContent = "Update ready";
    tb.classList.add("new");
    $("nav-dot").hidden = false;
    state.textContent = "A new version is available";
    $("about-install").hidden = false;
    $("about-install").textContent = appUpdate.can_install ? "Update now" : "Open the download page";
    state.className = "tag fresh";
  } else {
    tb.textContent = view ? view.release : "";
    $("about-install").hidden = true;
    tb.classList.remove("new");
    $("nav-dot").hidden = true;
    state.textContent = localStorage.getItem(LAST_APP_CHECK) ? "Up to date" : "";
    state.className = "tag ok";
  }
}

/** Ask GitHub for a newer version. Returns it, or null when this is the newest. Throws when offline. */
async function findAppUpdate() {
  const u = await invoke("check_app_update");
  localStorage.setItem(LAST_APP_CHECK, String(Date.now()));
  appUpdate = u || null;
  showLastCheck();
  showAppState();
  return appUpdate;
}

async function checkAppUpdate(atStart = false) {
  try {
    const u = await findAppUpdate();
    if (!u) return;
    $("appupdate").hidden = false;
    if (!u.can_install) {
      $("appupdate-text").textContent = `A new version of PoE2 Filter is out. Get it from poe2filters.com/desktop: your filters and settings stay as they are.`;
      $("appupdate-btn").textContent = "Open the download page";
      return;
    }
    if (atStart) return installAppUpdate();
    $("appupdate-text").textContent = `A new version of PoE2 Filter is ready. Your filters and settings stay as they are.`;
    $("appupdate-btn").textContent = "Update now";
  } catch { /* offline or no release yet: say nothing */ }
}

/** "Check for updates" in About this app: always says what happened. */
async function checkNow() {
  const b = $("about-check");
  b.disabled = true;
  aboutStatus("Checking for a new version…");
  try {
    const u = await findAppUpdate();
    if (!u) {
      aboutStatus(`You have the newest version (${view.release}).`, "ok");
    } else if (!u.can_install) {
      aboutStatus(`A new version is out. This copy was installed with a .deb or .rpm, so get the new one from poe2filters.com/desktop.`, "");
      $("appupdate").hidden = false;
      $("appupdate-text").textContent = "A new version of PoE2 Filter is out.";
      $("appupdate-btn").textContent = "Open the download page";
    } else {
      aboutStatus(`A new version was found. Installing it now: the app closes and opens again in a few seconds.`, "ok");
      return installAppUpdate();
    }
  } catch (e) {
    aboutStatus(`Couldn't check right now (${e}). Check your internet connection and try again.`, "bad");
  } finally {
    b.disabled = false;
  }
}

async function installAppUpdate() {
  if (appUpdate && !appUpdate.can_install) {
    invoke("open_link", { which: "/desktop" }).catch(() => {});
    return;
  }
  busy(true);
  $("appupdate").hidden = false;
  $("appupdate-btn").hidden = true;
  $("appupdate-text").textContent = `Updating PoE2 Filter… it opens again in a few seconds.`;
  try {
    await invoke("install_app_update");
  } catch (e) {
    $("appupdate-text").textContent = `The update didn't work this time (${e}). The app tries again later.`;
    aboutStatus(`The update didn't work this time (${e}). Try again, or get the newest version from poe2filters.com/desktop.`, "bad");
    $("appupdate-btn").hidden = false;
    $("appupdate-btn").textContent = "Try again";
    busy(false);
  }
}

// ---------- pages: Filters, Settings, About & updates ----------
function showPage(name) {
  for (const e of document.querySelectorAll("[data-page]")) e.classList.toggle("off", e.dataset.page !== name);
  for (const b of document.querySelectorAll(".nav-btn")) {
    const on = b.dataset.go === name;
    b.classList.toggle("on", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  }
  $("scroll").scrollTop = 0;
}
for (const b of document.querySelectorAll(".nav-btn")) b.addEventListener("click", () => showPage(b.dataset.go));
showPage("filters");

function setupAbout() {
  $("about-version").textContent = view ? view.release : "";
  showLastCheck();
  showAppState();
  $("about-check").addEventListener("click", checkNow);
  $("about-notes").addEventListener("click", () => invoke("open_link", { which: "/desktop/whats-new" }).catch(() => {}));
  $("tb-version").addEventListener("click", () => showPage("about"));
  $("save-settings").addEventListener("click", install);
  $("about-install").addEventListener("click", installAppUpdate);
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
  // Asked in the window itself (no system dialog): a second button confirms.
  $("publisher-forget").addEventListener("click", () => {
    $("publisher-forget").hidden = true;
    $("publisher-forget-confirm").hidden = false;
    showPublisher({ displayName: $("publisher-name").textContent.split(" #")[0], tag: $("publisher-name").textContent.split(" #")[1] || "" },
      "Keep your backup file: without the key you can't update your filters.");
  });
  $("publisher-forget-confirm").addEventListener("click", async () => {
    $("publisher-forget").hidden = false;
    $("publisher-forget-confirm").hidden = true;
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
// Links open in the browser, never inside the app window.
for (const a of document.querySelectorAll("a[data-link]")) {
  a.addEventListener("click", (e) => {
    e.preventDefault();
    invoke("open_link", { which: a.dataset.link }).catch(() => {});
  });
}

// ---------- Filters from poe2filters.com ----------

// The site's own filters and the players' ones are paged apart, so "All" shows the start of each
// group (with NeverSink's styles between them) instead of a long run of one kind.
const site = { q: "", source: "", pick: "", loading: false, groups: { poe2filters: { page: 0, items: [], more: false }, community: { page: 0, items: [], more: false } } };
const isChosen = (id) => sel.site.some((c) => c.id === id);
const STRICT_NAMES = { soft: "Soft", regular: "Regular", "semi-strict": "Semi-strict", strict: "Strict", "very-strict": "Very strict", "uber-strict": "Uber strict", "uber-plus-strict": "Uber plus strict" };

function siteMsg(id, text, cls = "") {
  $(id).textContent = text;
  $(id).className = `status ${cls}`;
}

async function loadGroup(key) {
  const g = site.groups[key];
  const r = await invoke("site_browse", { q: site.q, source: key, sort: "top", page: g.page, pick: site.pick });
  g.items = g.items.concat(r.items || []);
  g.more = !!r.more;
}

/** Load the first page of each group shown (reset), or the next page of one group. */
async function loadSite(reset, only) {
  if (site.loading) return;
  site.loading = true;
  const keys = only ? [only] : Object.keys(site.groups).filter((k) => !site.source || site.source === k);
  if (reset) for (const g of Object.values(site.groups)) { g.page = 0; g.items = []; g.more = false; }
  siteMsg("site-status", reset && keys.length ? "Loading filters from poe2filters.com…" : "");
  try {
    await Promise.all(keys.map(loadGroup));
    siteMsg("site-status", "");
  } catch (e) {
    siteMsg("site-status", String(e), "bad");
  } finally {
    site.loading = false;
    renderSite();
  }
}

const styleInfo = (s) => STYLE_INFO[s.key] || { name: s.name, desc: "Alternative color theme", fg: "#ddd", bg: "#222", bd: "#888" };

/** NeverSink's name as a tag of its own, like on the website. Opens his filters on poe2filters.com. */
function neverSinkTag() {
  const a = el("button", "ns-tag", "NeverSink");
  a.type = "button";
  a.title = "Made by NeverSink. Show all of NeverSink's filters on poe2filters.com";
  a.addEventListener("click", (e) => { e.stopPropagation(); invoke("open_link", { which: "/filters?source=neversink" }).catch(() => {}); });
  return a;
}

/** The little preview on the left of a row: three sample labels in the look's colors. */
function swatchBox(bg, rows) {
  const box = el("span", "look-swatch");
  box.setAttribute("aria-hidden", "true");
  box.style.background = bg;
  for (const [text, color, fill, border] of rows) {
    const l = el("span", "look-label", text);
    l.style.color = color;
    l.style.borderColor = border || color;
    if (fill) l.style.background = fill;
    box.append(l);
  }
  return box;
}

/** One row of the Filters list, like the editor's Filter style list. */
function lookRow({ on, swatch, name, by, desc, meta = [], onToggle, details, pick = ["Add", "✓ Added"] }) {
  const row = el("div", `look-row${on ? " on" : ""}`);
  row.tabIndex = 0;
  row.setAttribute("role", "checkbox");
  row.setAttribute("aria-checked", on ? "true" : "false");
  row.addEventListener("click", onToggle);
  row.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggle(); } });
  const text = el("span", "look-text");
  const head = el("span", "look-head");
  head.append(el("span", "name", name), by);
  text.append(head);
  if (desc) text.append(el("span", "desc", desc));
  const foot = el("span", "look-meta");
  for (const m of meta) foot.append(m);
  if (details) {
    const d = el("button", "btn link small", "Details");
    d.type = "button";
    d.title = "Open this filter's page on poe2filters.com";
    d.addEventListener("click", (e) => { e.stopPropagation(); details(); });
    foot.append(d);
  }
  if (foot.childElementCount) text.append(foot);
  row.append(swatch, text, el("span", `pick${on ? " on" : ""}`, on ? pick[1] : pick[0]));
  return row;
}

/** One of NeverSink's color styles, as a row with his NEVERSINK tag. */
function neverSinkCard(s) {
  const info = styleInfo(s);
  const tag = changeTag(changes.styles[styleId(s.key)]);
  return lookRow({
    on: sel.styles.has(s.key),
    swatch: swatchBox("#0d0b09", ["Divine Orb", "Exalted Orb", "Unique Belt"].map((t) => [t, info.fg, info.bg, info.bd])),
    name: info.name,
    by: neverSinkTag(),
    desc: info.desc,
    meta: tag ? [tag] : [],
    onToggle: () => toggle(sel.styles, s.key),
  });
}

/** NeverSink's styles that fit the chosen source and the search. */
function neverSinkMatches() {
  if (site.source && site.source !== "neversink") return [];
  const q = site.q.trim().toLowerCase();
  return view.catalog.styles.filter((s) => {
    if (!q) return true;
    const i = styleInfo(s);
    return `${i.name} ${i.desc} neversink`.toLowerCase().includes(q);
  });
}

/** "today", "3 days ago", "2 months ago" for a time in milliseconds or an ISO date. */
function agoWords(t) {
  const ms = typeof t === "number" ? (t < 1e12 ? t * 1000 : t) : Date.parse(t || "");
  if (!ms || Number.isNaN(ms)) return "";
  const d = Math.floor((Date.now() - ms) / 86400000);
  if (d < 1) return "today";
  if (d < 30) return `${d} day${d === 1 ? "" : "s"} ago`;
  const m = Math.floor(d / 30);
  return m < 12 ? `${m} month${m === 1 ? "" : "s"} ago` : "over a year ago";
}

function siteCard(f) {
  const on = isChosen(f.id);
  const by = f.source === "poe2filters" ? "poe2filters.com" : (f.author || "A player");
  const sw = Array.isArray(f.swatch) && f.swatch.length >= 4 ? f.swatch : ["#15120e", "#e9c77b", "#d8d0c0", "#c56a3d"];
  const meta = [];
  if (f.strictness) meta.push(el("span", "tag", STRICT_NAMES[f.strictness] || titleCase(f.strictness)));
  if (f.rating) meta.push(el("span", "tag", `★ ${f.rating}`));
  if (f.classes && f.classes.length && !f.classes.includes("Any")) meta.push(el("span", "tag", f.classes.slice(0, 2).join(", ")));
  if (f.library) meta.push(el("span", "tag", "Own sounds"));
  const ago = agoWords(f.updatedAt);
  if (ago) meta.push(el("span", "tag quiet", `Updated ${ago}`));
  return lookRow({
    on,
    swatch: swatchBox(sw[0], [["Divine Orb", sw[1]], ["Exalted Orb", sw[2]], ["Unique Belt", sw[3]]]),
    name: f.name,
    by: el("span", "by", f.source === "poe2filters" ? "Made by poe2filters.com" : `By ${by}`),
    desc: f.description,
    meta,
    onToggle: () => {
      if (isChosen(f.id)) sel.site = sel.site.filter((c) => c.id !== f.id);
      else sel.site.push({ id: f.id, name: f.name, by });
      render();
    },
    details: () => invoke("open_site_filter", { id: f.slug || f.id }).catch(() => {}),
  });
}

// ---------- The Filters list while LootSync is on: one place to choose its filter ----------
// LootSync keeps ONE filter, so the list becomes its picker: one card per look (strictness and
// class are LootSync's choices, set above), NeverSink's filter, players' filters, and the player's own.

const USE = ["Use", "✓ In use"];
const syncOn = () => !!match && match.settings.mode !== "off";
let syncShown = 30;

function useLook(value) {
  if (match.settings.look === value) return;
  saveMatch({ look: value }).then(() => $("match-panel").scrollIntoView({ behavior: "smooth", block: "start" }));
}

function syncCard({ value, name, by, desc, swatch, meta, details }) {
  const sw = Array.isArray(swatch) && swatch.length >= 4 ? swatch : ["#15120e", "#e9c77b", "#d8d0c0", "#c56a3d"];
  return lookRow({
    on: match.settings.look === value,
    swatch: swatchBox(sw[0], [["Divine Orb", sw[1]], ["Exalted Orb", sw[2]], ["Unique Belt", sw[3]]]),
    name, by, desc, meta, details, pick: USE,
    onToggle: () => useLook(value),
  });
}

function renderSyncList() {
  const grid = $("site-grid");
  const q = site.q.trim().toLowerCase();
  const shown = (k) => !site.source || site.source === k;
  const hit = (...words) => !q || words.join(" ").toLowerCase().includes(q);
  const out = [];
  const mine = (view && view.settings.site || []).filter((c) => hit(c.name));
  if (!site.source && mine.length) {
    out.push(el("h3", "look-group", "Your filters in this app"));
    for (const c of mine) out.push(syncCard({ value: c.code ? `code:${c.code}` : `filter:${c.id}`, name: c.name, by: el("span", "by", c.code ? "Your filter, from a share link" : `By ${c.by || "a player"}`), desc: "Keeps its own rules. LootSync changes its strictness." }));
  }
  if (shown("poe2filters")) {
    const looks = (matchLooks || []).filter((l) => hit(l.name, l.description || ""));
    if (looks.length) out.push(el("h3", "look-group", "Made by poe2filters.com"));
    for (const l of looks.slice(0, syncShown)) out.push(syncCard({ value: l.id, name: l.name, by: el("span", "by", "Made by poe2filters.com"), desc: l.description, swatch: l.swatch }));
    if (looks.length > syncShown) {
      const b = el("button", "btn small look-more", "Show more");
      b.type = "button";
      b.addEventListener("click", () => { syncShown += 30; renderSite(); });
      out.push(b);
    }
  }
  if (shown("neversink") && hit("NeverSink's filter neversink")) {
    out.push(el("h3", "look-group", "By NeverSink"));
    out.push(syncCard({ value: "neversink", name: "NeverSink's filter", by: neverSinkTag(), desc: "NeverSink's own filter, exactly as he makes it. LootSync changes its strictness; pick its color style above.", swatch: ["#0d0b09", "#ffffff", "#e0c080", "#af6025"] }));
  }
  if (shown("community") && site.groups.community.items.length) {
    out.push(el("h3", "look-group", "Shared by players"));
    for (const f of site.groups.community.items) out.push(syncCard({ value: `filter:${f.id}`, name: f.name, by: el("span", "by", `By ${f.author || "a player"}`), desc: f.description, swatch: f.swatch, details: () => invoke("open_site_filter", { id: f.slug || f.id }).catch(() => {}) }));
  }
  grid.replaceChildren(...out);
  if (!out.length && !site.loading) grid.append(el("p", "site-empty", site.q ? "No filters match that search." : "Loading filters from poe2filters.com…"));
}

function renderSite() {
  const sync = syncOn();
  $("site-sync-lead").hidden = !sync;
  $("site-picks").hidden = sync;
  $("styles").hidden = sync;
  if (sync) return renderSyncList();
  const grid = $("site-grid");
  // The site's own filters first, then NeverSink's, then the ones players share.
  const shown = (k) => !site.source || site.source === k;
  const ours = shown("poe2filters") ? site.groups.poe2filters : { items: [], more: false };
  const players = shown("community") ? site.groups.community : { items: [], more: false };
  const ns = neverSinkMatches();
  const more = (key) => {
    const b = el("button", "btn small look-more", "Show more");
    b.type = "button";
    b.addEventListener("click", () => { if (site.loading) return; site.groups[key].page += 1; loadSite(false, key); });
    return b;
  };
  const group = (title, g, make, key) => g.items.length
    ? [el("h3", "look-group", title), ...g.items.map(make), ...(g.more ? [more(key)] : [])] : [];
  grid.replaceChildren(
    ...group("Made by poe2filters.com", ours, siteCard, "poe2filters"),
    ...group("NeverSink's styles", { items: ns }, neverSinkCard),
    ...group("Shared by players", players, siteCard, "community"));
  if (!ours.items.length && !players.items.length && !ns.length && !site.loading && !$("site-status").textContent) {
    grid.append(el("p", "site-empty", site.q ? "No filters match that search." : "No filters here yet."));
  }
}

function renderSiteChosen() {
  const box = $("site-chosen-box");
  box.hidden = sel.site.length === 0;
  $("site-count").textContent = `(${sel.site.length})`;
  const list = $("site-chosen");
  list.replaceChildren();
  for (const c of sel.site) {
    const li = el("li");
    const what = el("span", "what");
    what.append(el("b", null, c.name), document.createTextNode(" "), el("span", null, c.code ? "· your filter, from a share link" : `· ${c.by === "poe2filters.com" ? "made by poe2filters.com" : `by ${c.by || "a player"}`}`));
    const x = el("button", "btn link", "Remove");
    x.type = "button";
    x.addEventListener("click", () => { sel.site = sel.site.filter((y) => y.id !== c.id); render(); renderSite(); });
    li.append(what, x);
    list.append(li);
  }
}

function setupSite() {
  let t = null;
  $("site-q").addEventListener("input", (e) => {
    clearTimeout(t);
    t = setTimeout(() => { site.q = e.target.value; loadSite(true); }, 300);
  });
  for (const b of document.querySelectorAll("#site-picks .pick-btn")) {
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      site.pick = site.pick === b.dataset.pick ? "" : b.dataset.pick;
      for (const o of document.querySelectorAll("#site-picks .pick-btn")) {
        const on = o.dataset.pick === site.pick;
        o.classList.toggle("on", on);
        o.setAttribute("aria-pressed", String(on));
      }
      loadSite(true);
    });
  }
  for (const b of document.querySelectorAll("#site-source .seg-btn")) {
    b.addEventListener("click", () => {
      for (const o of document.querySelectorAll("#site-source .seg-btn")) {
        o.classList.toggle("on", o === b);
        o.setAttribute("aria-checked", o === b ? "true" : "false");
      }
      site.source = b.dataset.source;
      loadSite(true);
    });
  }
  const addOwn = async () => {
    const text = $("own-input").value.trim();
    if (!text) return;
    $("own-add").disabled = true;
    siteMsg("own-status", "Checking with poe2filters.com…");
    try {
      const c = await invoke("site_resolve", { text });
      $("own-input").value = "";
      if (c.code && /[#&?]auto=1\b/.test(text)) {
        // A link copied with Auto strictness: the player asked for the app to keep its strictness
        // matched, so this turns LootSync on for it (and says so).
        if (!match) match = await invoke("match_view");
        const mode = match.settings.mode === "off" ? "switch" : match.settings.mode;
        // The simple view holds both cases: Strictness on LootSync (Auto), or one fixed strictness.
        localStorage.setItem("p2f.matchManual", mode === "suggest" ? "1" : "0");
        // "cls": "" = the class from the game, "all" = Any class, or one class. "level": a fixed
        // strictness (class Auto only), used in the campaign and in maps alike.
        const cls = /[#&?]cls=([A-Za-z]{0,20})(?:&|$)/.exec(text);
        const lvl = /[#&?]level=([0-6])(?:&|$)/.exec(text);
        const patch = { mode, look: `code:${c.code}`, class: cls ? (cls[1] || "auto") : "" };
        if (mode === "switch") Object.assign(patch, MATCH_AUTO);
        if (lvl) Object.assign(patch, { campaign_level: Number(lvl[1]), maps_level: Number(lvl[1]) });
        await saveMatch(patch);
        siteMsg("own-status", `“${c.name}” now follows your character${lvl ? "" : ": its strictness changes as you level"}${patch.class === "auto" ? (lvl ? ": it is built for the class you play" : ", and it is built for the class you play") : ""}. This turned on LootSync, which reads the game's log file to see your level. Change it or turn it off under LootSync, at the top of this page.`, "ok");
        return;
      }
      if (!isChosen(c.id)) sel.site.push(c);
      siteMsg("own-status", `Added “${c.name}”. Click Install below to put it in your game folder.`, "ok");
      render();
      renderSite();
    } catch (e) {
      siteMsg("own-status", String(e), "bad");
    } finally {
      $("own-add").disabled = false;
    }
  };
  $("own-add").addEventListener("click", addOwn);
  $("own-input").addEventListener("keydown", (e) => { if (e.key === "Enter") addOwn(); });
  loadSite(true);
}
init();

// ---------- Settings › LootSync ----------
// Off by default. The app reads the game's log only while this is on (src-tauri/src/matcher.rs).

// What the player picks: Off, LootSync (Auto) with everything but the filter and class set for
// them, or Manual with every setting open. Auto and Manual are both the app's "switch" mode
// (Manual can also be "suggest"); which one shows is the player's choice, kept in this window.
const MATCH_MODES = [
  { key: "off", name: "Off", desc: "Nothing is read" },
  { key: "auto", name: "LootSync (Auto)", desc: "Pick a filter, the rest is automatic" },
  { key: "manual", name: "Manual", desc: "Set every option yourself" },
];
const MATCH_AUTO = { campaign_level: 1, maps_level: 3, maps_from: 65, character: "" };
const isManual = () => localStorage.getItem("p2f.matchManual") === "1";
const matchChoice = (ms) => (ms.mode === "off" ? "off" : ms.mode === "suggest" || isManual() ? "manual" : "auto");
function pickMatchMode(key) {
  if (key === matchChoice(match.settings)) return undefined;
  if (key === "off") return saveMatch({ mode: "off" });
  localStorage.setItem("p2f.matchManual", key === "manual" ? "1" : "0");
  // Auto means Auto: the settings Manual may have changed go back to what LootSync uses.
  return saveMatch(key === "auto" ? { mode: "switch", ...MATCH_AUTO } : { mode: match.settings.mode === "off" ? "switch" : match.settings.mode });
}
const MATCH_LEVELS = ["Soft", "Regular", "Semi-Strict", "Strict", "Very Strict", "Uber Strict", "Uber Plus Strict"];
const MATCH_CLASSES = ["Warrior", "Mercenary", "Ranger", "Huntress", "Monk", "Witch", "Sorceress", "Druid", "Duelist", "Shadow"];
let match = null; // the last view from the app
let matchLooks = null; // [{ id, name }] from poe2filters.com
let matchTimer = 0;

function options(select, list, value) {
  select.replaceChildren(...list.map(([v, label]) => {
    const o = el("option", null, label);
    o.value = String(v);
    return o;
  }));
  select.value = String(value);
  if (select.value !== String(value) && list.length) select.value = String(list[0][0]);
}

function matchMsg(text, cls = "") {
  $("match-status").textContent = text;
  $("match-status").className = `status ${cls}`;
}

/** The same message as the notification, in the window, until the player says it's done. */
function renderReloadNote() {
  const st = match && match.settings.mode === "switch" ? match.status : null;
  const at = st ? st.reload_at : 0;
  const show = !!at && localStorage.getItem("p2f.reloadDone") !== String(at);
  $("reload-note").hidden = !show;
  if (show) $("reload-note-text").textContent = `${st.fits || "Your filter"} is ready in "${(st.file || "").replace(/\.filter$/, "")}". In the game, press the reload button next to it in Options > Game > Item Filter.`;
}

function renderMatch() {
  if (!match) return;
  renderReloadNote();
  const ms = match.settings;
  const choice = matchChoice(ms);
  // The list below is this panel's filter picker while LootSync is on.
  const sig = `${ms.mode !== "off"}|${ms.look}|${(matchLooks || []).length}`;
  if (sig !== renderMatch.sig) { renderMatch.sig = sig; renderSite(); }
  const modes = $("match-mode");
  modes.replaceChildren();
  for (const m of MATCH_MODES) {
    const t = tile("opt", choice === m.key, () => pickMatchMode(m.key), [el("span", "name", m.name), el("span", "desc", m.desc)]);
    t.setAttribute("role", "radio");
    t.setAttribute("aria-checked", choice === m.key ? "true" : "false");
    modes.append(t);
  }
  $("match-options").hidden = choice === "off";
  $("match-manual").hidden = choice !== "manual";
  $("match-auto-note").hidden = choice !== "auto";
  options($("match-how"), [["switch", "Switch the filter for me"], ["suggest", "Only tell me"]], ms.mode === "suggest" ? "suggest" : "switch");
  // Any filter: the player's own and picked ones from this app, every poe2filters.com look, NeverSink's.
  const look = $("match-look");
  look.replaceChildren();
  const group = (label, list) => {
    if (!list.length) return;
    const g = el("optgroup");
    g.label = label;
    for (const [v, t] of list) { const o = el("option", null, t); o.value = v; g.append(o); }
    look.append(g);
  };
  const picked = (view && view.settings.site || []).map((c) => [c.code ? `code:${c.code}` : `filter:${c.id}`, c.name]);
  const looks = (matchLooks || []).map((l) => [l.id, l.name]);
  if (!picked.some(([v]) => v === ms.look) && !looks.some(([v]) => v === ms.look) && ms.look !== "neversink") {
    if (/^(filter|code):/.test(ms.look)) picked.unshift([ms.look, match.auto_file || "Your filter from a link"]);
    else looks.unshift([ms.look, ms.look]);
  }
  group("Your filters in this app", picked);
  group("poe2filters.com looks", looks);
  group("By NeverSink", [["neversink", "NeverSink's filter"]]);
  look.value = ms.look;
  $("match-look-name").textContent = look.selectedOptions[0] ? look.selectedOptions[0].textContent : "Choose one below";
  const ns = ms.look === "neversink";
  const own = /^(filter|code):/.test(ms.look);
  $("match-style-box").hidden = !ns;
  if (ns) {
    const styles = (view && view.catalog.styles.length ? view.catalog.styles.map((s) => s.key) : [""])
      .map((k) => [k.replace(/^\(STYLE\) /, ""), (STYLE_INFO[k] || { name: titleCase(k.replace(/^\(STYLE\) /, "")) }).name]);
    options($("match-style"), styles, ms.style || "");
  }
  // NeverSink's own filter has no class rules to add.
  $("match-class-box").hidden = ns;
  const seen = match.status && match.status.seen;
  const auto = "LootSync (Auto)"; // never names the class it sees: Auto is Auto
  const classes = (matchLooks && matchLooks.classes) || MATCH_CLASSES;
  // A player's own filter can also keep the class rules it was made with.
  options($("match-class"), own
    ? [["", "As the filter was made"], ["auto", auto], ["all", "Any class"], ...classes.map((c) => [c, c])]
    : [["", auto], ["all", "Any class"], ...classes.map((c) => [c, c])], !own && ms.class === "auto" ? "" : ms.class);
  $("match-class-hint").textContent = ns ? ""
    : (ms.class === "" && !own) || ms.class === "auto"
      ? "Class on LootSync (Auto): the filter follows the class you play. A new character is picked up after its first level-up; until then the filter is for any class."
      : ms.class === "all" ? "No class rules: the same filter for every class."
        : ms.class ? `Always built for a ${ms.class}, whoever you play.` : "The filter keeps the class rules it was made with.";
  // Auto view: one Strictness box, LootSync (Auto) or one strictness for the whole game.
  $("match-strict-box").hidden = choice !== "auto";
  const oneLevel = ms.campaign_level === ms.maps_level;
  options($("match-strict"), [["auto", "LootSync (Auto)"], ...MATCH_LEVELS.map((n, i) => [i, n])], oneLevel ? ms.campaign_level : "auto");
  const levels = MATCH_LEVELS.map((n, i) => [i, `${i} ${n}`]);
  options($("match-campaign"), levels, ms.campaign_level);
  options($("match-maps"), levels, ms.maps_level);
  $("match-from").value = ms.maps_from;
  const names = (seen && seen.names) || [];
  const chars = [["", seen && seen.character ? `Whoever levels up (${seen.character} now)` : "Whoever levels up"]];
  for (const n of new Set([ms.character, ...names].filter(Boolean))) chars.push([n, n]);
  options($("match-character"), chars, ms.character);

  const lookName = look.selectedOptions[0] ? look.selectedOptions[0].textContent : "";
  const file = match.auto_file ? `"${match.auto_file}"` : !ns && !own && lookName ? `"${lookName} Auto"` : "the filter whose name ends in Auto";
  const keeps = own ? (ms.class ? " It keeps the filter's own rules and changes its strictness and class rules." : " It keeps the filter's own rules and only changes its strictness.") : "";
  $("match-howto").textContent = ms.mode === "switch"
    ? `Pick ${file} once in Options > Game > Item Filter. The app keeps that file matched to your character.${keeps} ${match.reload_hint}`
    : ms.mode === "suggest"
      ? `When another strictness fits, you get a notification with the filter's name. It's already in your filter folder: pick it in Options > Game > Item Filter.${keeps}`
      : "";

  const log = match.status && match.status.log ? match.status.log : match.log;
  $("match-log").textContent = log || "Not found";
  const ls = $("match-log-status");
  if (ms.log_file) { ls.textContent = "chosen"; ls.className = "tag ok"; }
  else if (log) { ls.textContent = "found"; ls.className = "tag ok"; }
  else { ls.textContent = "not found: start the game once, or choose it"; ls.className = "tag bad"; }

  // The log's place matters only when it's missing, or to a player who set things by hand.
  $("match-log-box").hidden = !!log && choice !== "manual";
  // One plain sentence, no character names or area levels: those are the app's business.
  const st = match.status;
  const now = $("match-live");
  now.textContent = choice === "off" || !st ? ""
    : !log ? "The game's log wasn't found yet. Start Path of Exile 2 once, or choose the log below."
      : st.fits ? (ms.mode === "switch" ? "LootSync is on and your filter is up to date." : `LootSync is on. ${st.fits} fits right now.`)
        : "LootSync is on. It starts when you enter an area in the game.";
}

async function saveMatch(patch) {
  const next = { ...match.settings, ...patch };
  try {
    match = await invoke("match_save", { settings: next });
    renderMatch();
    matchMsg(next.mode === "off" ? "Off. The game's log isn't read, and the filter files this wrote were removed." : "Saved.", "ok");
    pollMatch();
  } catch (e) {
    matchMsg(String(e), "bad");
    renderMatch();
  }
}

/** While it's on and the window is open, show what the log says every few seconds. */
function pollMatch() {
  clearInterval(matchTimer);
  if (!match || match.settings.mode === "off") return;
  matchTimer = setInterval(async () => {
    if (document.hidden) return;
    try {
      match = await invoke("match_view");
      // Don't rebuild the boxes under the player's pointer while they pick something.
      if (!document.activeElement || !document.activeElement.closest("#match-panel select, #match-panel input")) renderMatch();
      else renderReloadNote();
    } catch { /* shown on the next try */ }
  }, 3000);
}

async function setupMatch() {
  try {
    match = await invoke("match_view");
  } catch (e) {
    matchMsg(String(e), "bad");
    return;
  }
  renderMatch();
  pollMatch();
  invoke("match_looks").then((v) => { matchLooks = Object.assign(v.looks || [], { classes: v.classes }); renderMatch(); }).catch(() => {});
  const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  $("match-look").addEventListener("change", (e) => saveMatch({ look: e.target.value }));
  $("match-style").addEventListener("change", (e) => saveMatch({ style: e.target.value }));
  $("match-class").addEventListener("change", (e) => saveMatch({ class: e.target.value }));
  $("match-campaign").addEventListener("change", (e) => saveMatch({ campaign_level: Number(e.target.value) }));
  $("match-maps").addEventListener("change", (e) => saveMatch({ maps_level: Number(e.target.value) }));
  $("match-from").addEventListener("change", (e) => saveMatch({ maps_from: num(e.target.value, 1, 100, 65) }));
  $("match-character").addEventListener("change", (e) => saveMatch({ character: e.target.value }));
  $("match-choose-log").addEventListener("click", async () => {
    const p = await invoke("match_pick_log").catch(() => null);
    if (p) saveMatch({ log_file: p });
  });
  $("match-find-log").addEventListener("click", () => saveMatch({ log_file: null }));
  $("match-how").addEventListener("change", (e) => saveMatch({ mode: e.target.value }));
  $("match-look-change").addEventListener("click", () => $("site-section").scrollIntoView({ behavior: "smooth", block: "start" }));
  $("match-strict").addEventListener("change", (e) => {
    const v = e.target.value;
    saveMatch(v === "auto" ? { campaign_level: MATCH_AUTO.campaign_level, maps_level: MATCH_AUTO.maps_level } : { campaign_level: Number(v), maps_level: Number(v) });
  });
  // Settings from before this choice existed: LootSync (Auto) is the default, so they go back to
  // Auto's own values once. Only "tell me" stays as it was, under Manual.
  if (localStorage.getItem("p2f.matchManual") === null && match.settings.mode !== "off") {
    const ms = match.settings;
    localStorage.setItem("p2f.matchManual", ms.mode === "suggest" ? "1" : "0");
    // One strictness for the whole game is a choice the simple view shows: it stays.
    const keep = ms.campaign_level === ms.maps_level ? { campaign_level: ms.campaign_level, maps_level: ms.maps_level } : {};
    const want = { ...MATCH_AUTO, ...keep };
    if (ms.mode === "switch" && Object.keys(want).some((k) => ms[k] !== want[k])) saveMatch(want);
    else renderMatch();
  }
  $("reload-note-done").addEventListener("click", () => {
    if (match && match.status) localStorage.setItem("p2f.reloadDone", String(match.status.reload_at));
    renderReloadNote();
  });
  $("match-test-notice").addEventListener("click", () => {
    invoke("match_test_notice").then(() => matchMsg("Sent. Look for it where your notifications show.", "ok")).catch((e) => matchMsg(String(e), "bad"));
  });
}
