const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);

const SCHEDULES = [
  { key: "manual", name: "Only when I click", desc: "Nothing runs in the background" },
  { key: "login",  name: "At login",          desc: "Once each time you sign in" },
  { key: "hours3", name: "Every 3 hours",     desc: "Best during a new league" },
  { key: "daily",  name: "Daily",             desc: "Recommended" },
  { key: "weekly", name: "Weekly",            desc: "Fewest checks" },
];

let view = null;
const ago = (sec) => {
  const d = Math.max(0, Math.floor((Date.now() / 1000 - sec) / 86400));
  return d === 0 ? "today" : d === 1 ? "yesterday" : d < 45 ? `${d} days ago` : new Date(sec * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};
const sel = { folder: null, schedule: "daily", notify: true, keep_edits: false, keep_running: true, start_at_login: true, site: [] };

function titleCase(s) {
  return s.toLowerCase().replace(/(^|[-\s])\w/g, (m) => m.toUpperCase()).replaceAll("-", " ");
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

function render() {
  renderSite();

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

  void renderPlan();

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
    folder: sel.folder,
    schedule: sel.schedule,
    notify: sel.notify,
    keep_edits: sel.keep_edits,
    keep_running: sel.keep_running,
    site: sel.site,
  };
}

// The Install box shows exactly what Save will leave in the game folder, asked from the app
// itself (same file names Save uses), so it follows every pick live.
let planAsk = 0;
let planEmpty = true;
let planNone = true;
// The names of the filters the install button writes, so the bar at the bottom can say which they are.
let planNames = [];
/** While Adaptive Filtering is on and nothing else is picked, the Install button has no job: say so and hide it. */
function showInstallBox() {
  const idle = syncOn() && planEmpty;
  renderAction();
  $("install-adaptive").hidden = !idle;
  // With Adaptive Filtering on and nothing else picked there is nothing to install: the whole section goes.
  $("install-section").hidden = idle;
  $("plan-empty").hidden = idle || !planNone;
}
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
      el("b", null, f.site_name || f.file),
      document.createTextNode(" "),
      el("span", null, "· poe2filters.com"),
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
  $("plan-remove-title").textContent = `Save also removes ${plan.remove.length} filter${plan.remove.length === 1 ? "" : "s"} that ${plan.remove.length === 1 ? "is" : "are"} no longer picked or offered`;
  $("plan-remove").replaceChildren(...plan.remove.map((r) => el("li", null, r)));
  const plural = (k) => `${k} Filter${k === 1 ? "" : "s"}`;
  const btn = $("install");
  btn.disabled = n === 0 && plan.remove.length === 0;
  btn.title = btn.disabled ? "Pick a filter above first" : "";
  planEmpty = btn.disabled;
  planNone = n === 0;
  planNames = plan.filters.map((f) => f.site_name || f.file);
  showInstallBox();
  btn.textContent = n === 0
    ? (plan.remove.length ? `Remove ${plural(plan.remove.length)}` : "Install Filters")
    : changed ? `Save & Install ${plural(n)}` : `Update ${plural(n)}`;
}

let statusFresh = false; // set once a Save ran in this window
function setStatus(text, cls = "") {
  for (const id of ["status", "settings-status", "action-status"]) {
    const s = $(id);
    // The bar at the bottom only repeats what an action just did, not the resting "last updated" line.
    if (id === "action-status" && !statusFresh) { s.textContent = ""; continue; }
    s.textContent = text;
    s.className = `status ${cls}`;
  }
}

function busy(on) {
  document.body.classList.toggle("busy", on);
  for (const b of document.querySelectorAll("button:not(.nav-btn):not(.tb-btn)")) b.disabled = on;
  if (!on) { void renderPlan(); renderAction(); }
}

function adopt(v) {
  view = v;
  const s = v.settings;
  sel.folder = s.folder || null;
  sel.schedule = s.schedule;
  sel.notify = s.notify;
  sel.keep_edits = s.keep_edits;
  sel.keep_running = s.keep_running !== false;
  sel.start_at_login = s.start_at_login !== false;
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
  renderStartAtLogin();
}

/** Settings › "When your computer starts". Needs the background mode: it starts with no window. */
function renderStartAtLogin() {
  const box = $("start-at-login");
  box.disabled = !sel.keep_running;
  box.checked = sel.keep_running && sel.start_at_login;
  $("start-at-login-label").classList.toggle("off", !sel.keep_running);
  $("start-at-login-hint").textContent = !sel.keep_running
    ? "Turn on Keep running in the background above to use this."
    : sel.start_at_login
      ? "After you sign in, the app starts quietly in the background with no window. Open it from its icon next to the clock (in the menu bar on a Mac)."
      : "The app stays closed after a restart until you open it, so your filters only update once you do.";
}

/**
 * A Settings switch that is applied right away: run `command`, then show under it what was saved,
 * or the error. Returns whether it worked.
 */
async function saveSwitch(e, command, statusId, saved) {
  const on = e.target.checked;
  const st = $(statusId);
  e.target.disabled = true;
  try {
    await invoke(command, { on });
    st.textContent = saved(on);
    st.className = "status ok";
    return true;
  } catch (err) {
    e.target.checked = !on;
    st.textContent = String(err);
    st.className = "status bad";
    return false;
  } finally {
    e.target.disabled = false;
  }
}

/** The start-at-login entry is added or removed. */
async function setStartAtLogin(e) {
  const on = e.target.checked;
  const ok = await saveSwitch(e, "set_start_at_login", "start-at-login-status", (v) =>
    v ? "Saved. The app will start with your computer." : "Saved. The app will no longer start with your computer.");
  if (ok) sel.start_at_login = on;
  renderStartAtLogin();
}

/** The tray icon and the start-at-login entry follow the choice. */
async function setKeepRunning(e) {
  const on = e.target.checked;
  const ok = await saveSwitch(e, "set_keep_running", "keep-running-status", (v) =>
    v ? "Saved. The app will stay in the background when you close it." : "Saved. Closing the window now quits the app and stops everything it runs.");
  if (!ok) return;
  sel.keep_running = on;
  $("start-at-login-status").textContent = "";
  renderKeepRunning();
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
    return r;
  } catch (e) {
    setStatus(String(e), "bad");
    throw e;
  } finally {
    busy(false);
  }
}

async function init() {
  adopt(await invoke("load_view"));
  render();
  // "Install with the app" links from poe2filters.com (link.js), as early as the view is ready.
  void setupInstallLinks();

  $("install").addEventListener("click", () => install().catch(() => {}));
  $("notify").addEventListener("change", (e) => { sel.notify = e.target.checked; });
  $("keep-edits").addEventListener("change", (e) => { sel.keep_edits = e.target.checked; });
  $("keep-running").addEventListener("change", setKeepRunning);
  $("start-at-login").addEventListener("change", setStartAtLogin);
  $("remove-all").addEventListener("click", removeEverything);
  $("appupdate-btn").addEventListener("click", installAppUpdate);
  setupAbout();
  void setupAdaptive();
  void checkAppUpdate(true);
  // Keep looking while the app stays open: once a day, and when it comes back to the front
  // after a day or more.
  let lastAppCheck = Date.now();
  const DAY = 24 * 3600 * 1000;
  setInterval(() => { lastAppCheck = Date.now(); void checkAppUpdate(); }, DAY);
  window.addEventListener("focus", () => {
    if (Date.now() - lastAppCheck >= DAY) { lastAppCheck = Date.now(); void checkAppUpdate(); }
  });
  void setupCloud();
  setupSite();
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
    await adReset();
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
    tb.textContent = view ? `${view.release}${view.test_build ? " · Test build" : ""}` : "";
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
    // The check failed, so don't keep saying "Up to date". The raw error only goes to the log.
    $("about-state").textContent = "";
    console.warn("update check failed:", e);
    aboutStatus("Couldn't check for updates. Check your internet connection and try again.", "bad");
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

// ---------- Cloud sync (talks only to our cloud service) ----------

// Private beta: the tester code is checked by the cloud service, which hands back a pass
// (kept in the system keychain). Nothing in the app unlocks cloud sync by itself.
function setupBetaUnlock() {
  $("beta-website").addEventListener("click", () => invoke("cloud_open_website").catch(() => {}));
}

let cloud = null; // last CloudView from Rust
let cloudChosen = new Map(); // filter_key -> name on the account (unsaved edits included)

// Strictness, 0 (shows the most) to 6 (shows the least), as the site names them (2026-12-10).
const LEVEL_NAMES = ["Bonfire", "Brazier", "Lantern", "Torch", "Candle", "Ember", "Spark"];
const LEVEL_LABELS = LEVEL_NAMES.map((n, i) => `${["I", "II", "III", "IV", "V", "VI", "VII"][i]} ${n}`);
const LEVEL_IDS = ["soft", "regular", "semi-strict", "strict", "very-strict", "uber-strict", "uber-plus-strict"];
// "3-STRICT" (catalog key), "strict" (id) -> "IV Torch".
const LEVEL_LABEL = (x) => { const m = /^(\d+)-/.exec(String(x)); const i = m ? Number(m[1]) : LEVEL_IDS.indexOf(String(x).toLowerCase()); return LEVEL_LABELS[i] || NICE(String(x)); };
const NICE = (x) => x.toLowerCase().replace(/(^|[-\s])\w/g, (m) => m.toUpperCase()).replaceAll("-", " ");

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
    row.append(el("span", "lv", LEVEL_LABEL(strictness)));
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
      el("span", "what", f ? `${LEVEL_LABEL(f.strictness)} · ${NICE(f.style)}` : key),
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
  $("cloud-connect").addEventListener("click", (e) => connectCloud(e.currentTarget));
  $("cloud-reconnect").addEventListener("click", (e) => connectCloud(e.currentTarget));
  $("cloud-save").addEventListener("click", (e) =>
    cloudAction(e.currentTarget, () => invoke("cloud_save", {
      selections: [...cloudChosen].map(([filter_key, display_name]) => ({ filter_key, display_name: display_name.trim() })),
    }), "Saved. Your account will be updated shortly."));
  $("cloud-auto").addEventListener("change", (e) => {
    const box = e.currentTarget;
    const on = box.checked;
    void cloudAction(box, () => invoke("cloud_set_auto", { on }));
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
    void cloudAction(e.currentTarget, () => invoke("cloud_disconnect"), "Disconnected.");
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
  void syncMaximized();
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

const site = { q: "", source: "", pick: "", loading: false, groups: { poe2filters: { page: 0, items: [], more: false } } };
const isChosen = (id) => sel.site.some((c) => c.id === id);
const STRICT_NAMES = Object.fromEntries(LEVEL_IDS.map((id, i) => [id, LEVEL_LABELS[i]]));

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

// ---------- The Filters list while Adaptive Filtering is on: one place to choose its filter ----------
// Adaptive Filtering keeps ONE filter, so the list becomes its picker: one card per look (strictness
// and class rules are its job, set above), and the player's own. See adaptive.js.

const USE = ["Use", "✓ In use"];
const syncOn = () => adaptiveOn();
let syncShown = 30;

/** A short confirmation at the bottom of the window, so a choice made far down a list is seen where it was made. */
let toastTimer = 0;
function toast(text, cls = "ok") {
  const t = $("toast");
  t.textContent = text;
  t.className = `toast ${cls} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = "toast"; }, 3500);
}

/** Choose Adaptive Filtering's filter from the list: the page stays where it is and the card shows "In use". */
function useLook(value, name) {
  if (adaptiveLook() === value) return;
  const scroller = $("scroll");
  const top = scroller.scrollTop;
  const ok = adaptiveUse(value, name);
  scroller.scrollTop = top;
  if (ok === false) toast($("ad-status").textContent || "That didn't work. Try again.", "bad");
}

function syncCard({ value, name, by, desc, swatch, meta, details }) {
  const sw = Array.isArray(swatch) && swatch.length >= 4 ? swatch : ["#15120e", "#e9c77b", "#d8d0c0", "#c56a3d"];
  return lookRow({
    on: adaptiveLook() === value,
    swatch: swatchBox(sw[0], [["Divine Orb", sw[1]], ["Exalted Orb", sw[2]], ["Unique Belt", sw[3]]]),
    name, by, desc, meta, details, pick: USE,
    onToggle: () => useLook(value, name),
  });
}

function renderSyncList() {
  const grid = $("site-grid");
  const q = site.q.trim().toLowerCase();
  const shown = (k) => !site.source || site.source === k;
  const hit = (...words) => !q || words.join(" ").toLowerCase().includes(q);
  const out = [];
  // The filter in use comes first, under its own heading, so it is never confused with the others.
  const using = adaptiveLook();
  const mineCard = (c) => ({ value: c.code ? `code:${c.code}` : `filter:${c.id}`, name: c.name, by: el("span", "by", c.code ? "Your filter, from a share link" : `By ${c.by || "a player"}`), desc: "Keeps its own rules. Adaptive Filtering changes its strictness and adds its layer." });
  const lookCard = (l) => ({ value: l.id, name: l.name, by: el("span", "by", "Made by poe2filters.com"), desc: l.description, swatch: l.swatch });
  const allMine = (view && view.settings.site || []).map(mineCard);
  const allLooks = (adaptiveLooks || []).map(lookCard);
  const current = using ? [...allMine, ...allLooks].find((c) => c.value === using) : null;
  if (current && !q) {
    out.push(el("h3", "look-group", "In use now"));
    out.push(syncCard(current));
  }
  const notCurrent = (c) => !current || q || c.value !== current.value;
  const mine = allMine.filter((c) => notCurrent(c) && hit(c.name));
  if (!site.source && mine.length) {
    out.push(el("h3", "look-group", current ? "Your other filters in this app" : "Your filters in this app"));
    for (const c of mine) out.push(syncCard(c));
  }
  if (shown("poe2filters")) {
    const looks = allLooks.filter((c) => notCurrent(c) && hit(c.name, c.desc || ""));
    if (looks.length) out.push(el("h3", "look-group", "Made by poe2filters.com"));
    for (const c of looks.slice(0, syncShown)) out.push(syncCard(c));
    if (looks.length > syncShown) {
      const b = el("button", "btn small look-more", "Show more");
      b.type = "button";
      b.addEventListener("click", () => { syncShown += 30; renderSite(); });
      out.push(b);
    }
  }
  grid.replaceChildren(...out);
  if (!out.length && !site.loading) grid.append(el("p", "site-empty", site.q ? "No filters match that search." : "Loading filters from poe2filters.com…"));
}

function renderSite() {
  const sync = syncOn();
  $("site-sync-lead").hidden = !sync;
  $("step-3").hidden = !sync;
  $("site-title").textContent = sync ? "Choose your filter" : "Filters";
  showInstallBox();
  $("site-picks").hidden = sync;
  if (sync) return renderSyncList();
  const grid = $("site-grid");
  const shown = (k) => !site.source || site.source === k;
  const ours = shown("poe2filters") ? site.groups.poe2filters : { items: [], more: false };
  const more = (key) => {
    const b = el("button", "btn small look-more", "Show more");
    b.type = "button";
    b.addEventListener("click", () => { if (site.loading) return; site.groups[key].page += 1; void loadSite(false, key); });
    return b;
  };
  const group = (title, g, make, key) => g.items.length
    ? [el("h3", "look-group", title), ...g.items.map(make), ...(g.more ? [more(key)] : [])] : [];
  grid.replaceChildren(...group("Made by poe2filters.com", ours, siteCard, "poe2filters"));
  if (!ours.items.length && !site.loading && !$("site-status").textContent) {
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
    t = setTimeout(() => { site.q = e.target.value; void loadSite(true); }, 300);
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
      void loadSite(true);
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
        // A link copied with Auto strictness: the player asked for the app to keep this filter
        // fitted to their character. That sets Adaptive Filtering up for it; nothing is written
        // until they confirm how it works (adaptive.js).
        const cls = /[#&?]cls=([A-Za-z]{0,20})(?:&|$)/.exec(text);
        const lvl = /[#&?]level=([0-6])(?:&|$)/.exec(text);
        await adaptiveFromLink(`code:${c.code}`, c.name, cls ? cls[1] : "", lvl ? Number(lvl[1]) : null);
        siteMsg("own-status", `“${c.name}” is ready for Adaptive Filtering, which reads the game's log file to see your level and class. Check it at the top of this page.`, "ok");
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
  $("own-input").addEventListener("keydown", (e) => { if (e.key === "Enter") void addOwn(); });
  void loadSite(true);
}
void init();

function options(select, list, value) {
  select.replaceChildren(...list.map(([v, label]) => {
    const o = el("option", null, label);
    o.value = String(v);
    return o;
  }));
  select.value = String(value);
  if (select.value !== String(value) && list.length) select.value = String(list[0][0]);
}
