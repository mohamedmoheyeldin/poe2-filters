// Dashboard: no framework, no third-party code. Talks only to this site's /api.
"use strict";

const $ = (id) => document.getElementById(id);
let me = null;
let catalog = { sha: null, filters: [] };
// filter_key -> display name, for the current (unsaved) choice
let chosen = new Map();
let status = new Map();

const NICE = (s) => s.toLowerCase().replace(/(^|[-\s])\w/g, (m) => m.toUpperCase()).replaceAll("-", " ");
const when = (sec) => new Date(sec * 1000).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const date = (sec) => new Date(sec * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

async function api(path, opts = {}) {
  const headers = { accept: "application/json" };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.method && opts.method !== "GET" && me && me.csrf) headers["x-csrf-token"] = me.csrf;
  const res = await fetch(path, {
    method: opts.method || "GET",
    headers,
    credentials: "same-origin",
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) {
    const err = new Error((data && data.error && data.error.message) || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of children) e.append(c);
  return e;
}

function renderAccount() {
  $("account-name").textContent = me.account_name;
  $("account-info").textContent =
    `Sign-in valid until ${date(me.signin_expires_at)}` +
    (me.last_sync_at ? ` · Last sync ${new Date(me.last_sync_at * 1000).toLocaleString()}: ${me.last_sync_result || ""}` : "");
  $("auto").checked = !!me.auto_update;
  $("demo-note").hidden = !me.demo;

  const b = $("banner");
  b.hidden = true;
  b.className = "banner";
  if (me.status === "expiring") {
    b.hidden = false;
    b.textContent = `Your Path of Exile sign-in ends on ${date(me.signin_expires_at)}. Reconnect to keep your filters updated.`;
  } else if (me.status === "needs_reconnect") {
    b.hidden = false;
    b.classList.add("bad");
    b.textContent = "Your Path of Exile sign-in has ended, so your filters aren't being updated. Reconnect to continue.";
  }
}

// Same names, text and sample label colors as the desktop app.
const STYLE_INFO = {
  NORMAL:       { name: "Normal",        desc: "The standard look",                      fg: "#ffcf4a", bg: "#2a1e05", bd: "#ffcf4a" },
  AURA:         { name: "Aura",          desc: "Alternative color theme",                       fg: "#f4e6ff", bg: "#3b1d55", bd: "#c79cff" },
  COBALT:       { name: "Cobalt",        desc: "Cool blue theme",                                fg: "#d8ecff", bg: "#0f2848", bd: "#5aa0ff" },
  CUSTOMSOUNDS: { name: "Custom Sounds", desc: "Standard look with its own drop sounds", fg: "#ffcf4a", bg: "#2a1e05", bd: "#ffcf4a" },
  DARKMODE:     { name: "Dark Mode",     desc: "Darker labels, easy on the eyes",                fg: "#e0c070", bg: "#0d0c0a", bd: "#6a5a30" },
  MYTHIC:       { name: "Mythic",        desc: "Alternative color theme",                       fg: "#fff1c9", bg: "#4a2a00", bd: "#ffb347" },
  VAAL:         { name: "Vaal",          desc: "Blood-red Vaal theme",                           fg: "#ffd9d0", bg: "#4a0d08", bd: "#e0442f" },
  ZEN:          { name: "Zen",           desc: "Calm, minimal labels",                           fg: "#e8efe6", bg: "#1e2b22", bd: "#8fb59a" },
};
const LEVEL_INFO = {
  "SOFT": "Shows nearly everything. Very early campaign.",
  "REGULAR": "The campaign. A good first pick.",
  "SEMI-STRICT": "Late campaign and first maps.",
  "STRICT": "Early and mid mapping.",
  "VERY-STRICT": "Mid to late maps.",
  "UBER-STRICT": "Late endgame: only valuable items.",
  "UBER-PLUS-STRICT": "Only the very best drops.",
};

// Picked styles and strictness levels; the account gets every combination of the two.
let pickStyles = new Set();
let pickLevels = new Set();
// filter_key -> name the player gave it (kept while the filter stays picked)
let customNames = new Map();
// When each style / strictness level (public /api/filter-changes).
let changes = { styles: {}, levels: {}, released_at: null };

const ago = (sec) => {
  const d = Math.max(0, Math.floor((Date.now() / 1000 - sec) / 86400));
  return d === 0 ? "today" : d === 1 ? "yesterday" : d < 45 ? `${d} days ago` : new Date(sec * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

/** "Updated 3 days ago" tag; highlighted when it changed in the newest version. */
function changeTag(sec) {
  if (!sec) return null;
  const fresh = changes.released_at && sec >= changes.released_at - 3600;
  return el("span", { class: `tag${fresh ? " fresh" : ""}`, title: new Date(sec * 1000).toLocaleString() },
    `${fresh ? "Updated" : "Changed"} ${ago(sec)}`);
}

const levelLabel = (strictness) => strictness.replace(/^\d+-/, "");
// The site's own strictness names, 0 (shows the most) to 6 (shows the least).
const LEVEL_NAMES = ["I Bonfire", "II Brazier", "III Lantern", "IV Torch", "V Candle", "VI Ember", "VII Spark"];
const levelName = (strictness) => LEVEL_NAMES[Number(/^(\d+)-/.exec(strictness)?.[1] ?? -1)] || NICE(levelLabel(strictness));

function tile(cls, on, onClick, children) {
  const b = el("button", { type: "button", class: `tile ${cls}${on ? " on" : ""}`, "aria-pressed": on ? "true" : "false" });
  b.addEventListener("click", onClick);
  for (const c of children) b.append(c);
  return b;
}

/** chosen = every picked style × picked level that actually exists. */
function recompute() {
  const next = new Map();
  for (const f of catalog.filters) {
    if (pickStyles.has(f.style) && pickLevels.has(f.strictness)) {
      next.set(f.key, customNames.get(f.key) ?? chosen.get(f.key) ?? f.default_name);
    }
  }
  chosen = next;
}

function toggle(set, value) {
  set.has(value) ? set.delete(value) : set.add(value);
  recompute();
  render();
}

function renderPicker() {
  const has = catalog.filters.length > 0;
  $("picker").hidden = !has;
  $("picker-empty").hidden = has;
  if (!has) return;

  const styles = [...new Set(catalog.filters.map((f) => f.style))].sort((a, b) =>
    a === "NORMAL" ? -1 : b === "NORMAL" ? 1 : a.localeCompare(b));
  const box = $("styles");
  box.replaceChildren();
  for (const s of styles) {
    const info = STYLE_INFO[s] || { name: NICE(s), desc: "Alternative color theme", fg: "#ddd", bg: "#222", bd: "#888" };
    const sample = el("span", { class: "sample" }, "Divine Orb");
    Object.assign(sample.style, { color: info.fg, background: info.bg, borderColor: info.bd });
    const tag = changeTag(changes.styles[s]);
    box.append(tile("", pickStyles.has(s), () => toggle(pickStyles, s),
      [el("span", { class: "name" }, info.name), el("span", { class: "desc" }, info.desc), ...(tag ? [tag] : []), sample]));
  }

  const levels = new Map();
  for (const f of catalog.filters) levels.set(f.strictness, f.level);
  const lbox = $("levels");
  lbox.replaceChildren();
  const sorted = [...levels].sort((a, b) => a[1] - b[1]);
  sorted.forEach(([strictness, level], i) => {
    const num = el("span", { class: "num" }, el("b", {}, (LEVEL_NAMES[level] || String(level)).split(" ")[0]));
    const label = levelLabel(strictness);
    const desc = LEVEL_INFO[label] || (i === 0 ? "Shows the most loot." : i === sorted.length - 1 ? "Shows the least loot." : "Stricter than the level above.");
    const txt = el("span", { class: "txt" }, el("span", { class: "name" }, levelName(strictness).replace(/^[IV]+ /, "")), el("span", { class: "desc" }, desc));
    const tag = changeTag(changes.levels[strictness]);
    lbox.append(tile("level", pickLevels.has(strictness), () => toggle(pickLevels, strictness), [num, txt, ...(tag ? [tag] : [])]));
  });

  const n = chosen.size;
  const over = n > me.filter_cap;
  const c = $("cap-counter");
  c.className = `counter${over ? " over" : ""}`;
  c.replaceChildren(
    el("b", {}, String(n)),
    ` filter${n === 1 ? "" : "s"} on your account` +
      (over ? `: too many. An account can keep up to ${me.filter_cap}; pick fewer styles or levels.` : ` (up to ${me.filter_cap}).`),
  );
  $("save").disabled = over;
}

function renderSelected() {
  const list = $("selected");
  list.replaceChildren();
  if (!chosen.size) {
    list.append(el("li", {}, el("span", { class: "muted" }, "Nothing selected yet.")));
    return;
  }
  const byKey = new Map(catalog.filters.map((f) => [f.key, f]));
  for (const [key, name] of chosen) {
    const f = byKey.get(key);
    const st = status.get(key);
    const input = el("input", { type: "text", value: name, maxlength: "64", "aria-label": "Name on your account" });
    input.addEventListener("input", () => {
      chosen.set(key, input.value);
      customNames.set(key, input.value);
    });
    const label = f ? `${levelName(f.strictness)} · ${(STYLE_INFO[f.style] || { name: NICE(f.style) }).name}` : key;
    let stText = "Not saved yet";
    let stClass = "pending";
    if (st) {
      stClass = st.status;
      stText =
        st.status === "up_to_date"
          ? `Up to date${st.version ? ` · ${st.version}` : ""}${st.uploaded_at ? ` · updated ${when(st.uploaded_at)}` : ""}`
          : st.status === "error"
            ? "Error"
            : st.uploaded_at
              ? `Update pending · last updated ${when(st.uploaded_at)}`
              : "Pending: not on your account yet";
    }
    const info = f ? STYLE_INFO[f.style] || { name: NICE(f.style), fg: "#ddd", bg: "#222", bd: "#888" } : null;
    const sample = el("span", { class: "sample" }, "Divine Orb");
    if (info) Object.assign(sample.style, { color: info.fg, background: info.bg, borderColor: info.bd });
    const [head, ...rest] = stText.split(" · ");
    const li = el("li", { class: "sel-card" },
      el("span", { class: "sel-style" }, info ? info.name : key),
      el("span", { class: "sel-level" }, f ? `${f.level} · ${NICE(levelLabel(f.strictness))}` : ""),
      sample,
      el("label", { class: "sel-label" }, "Name in game"),
      input,
      el("span", { class: `status ${stClass}` }, head),
      el("span", { class: "sel-meta" }, rest.join(" · ")));
    if (st && st.message) li.append(el("span", { class: "msg" }, st.message));
    list.append(li);
  }
}

function render() {
  renderAccount();
  renderPicker();
  renderSelected();
}

function renderRelease() {
  const r = catalog.release;
  if (!r) return;
  const line = $("release-line");
  line.hidden = false;
  const parts = [];
  parts.push(el("span", {}, "Filters from poe2filters.com"));
  if (r.version) parts.push(el("b", {}, `version ${r.version}`));
  if (r.committed_at) parts.push(`published ${when(r.committed_at)}`);
  if (r.checked_at) parts.push(`checked ${when(r.checked_at)}`);
  parts.push(el("a", { href: `${r.source}/blob/main/CHANGELOG.md`, rel: "noopener" }, "full changelog"));
  line.replaceChildren();
  parts.forEach((p, i) => { if (i) line.append(" · "); line.append(p); });
}

async function loadAccountFilters() {
  const list = $("account-filters");
  let data;
  try {
    data = await api("/api/account-filters");
  } catch {
    return;
  }
  list.replaceChildren();
  if (!data.filters.length) {
    list.append(el("li", { class: "muted" }, data.seen_at ? "No PoE2 filters on your account yet." : "Not synced yet. Pick filters and Save; they show up here after the first sync."));
    return;
  }
  for (const f of data.filters) {
    list.append(
      el("li", {},
        el("span", { class: "fname" }, f.name),
        el("span", { class: "fmeta" }, f.version ? `version ${f.version}` : ""),
        el("span", { class: "fmeta" }, f.updated_at ? `updated ${when(f.updated_at)}` : ""),
        el("span", { class: `ftag ${f.managed ? "managed" : "yours"}` }, f.managed ? "Kept up to date here" : "Yours, not touched"),
      ),
    );
  }
  $("account-filters-info").textContent =
    `The item filters on your account as of the last sync (${new Date(data.seen_at * 1000).toLocaleString()}). ` +
    "Each filter is uploaded once and then updated in place, never duplicated.";
}

async function loadSelections() {
  const s = await api("/api/selections");
  status = new Map(s.selections.map((x) => [x.filter_key, x]));
  chosen = new Map(s.selections.map((x) => [x.filter_key, x.display_name]));
  customNames = new Map(chosen);
  const byKey = new Map(catalog.filters.map((f) => [f.key, f]));
  pickStyles = new Set();
  pickLevels = new Set();
  for (const key of chosen.keys()) {
    const f = byKey.get(key);
    if (f) {
      pickStyles.add(f.style);
      pickLevels.add(f.strictness);
    }
  }
}

async function save() {
  const btn = $("save");
  btn.disabled = true;
  $("save-msg").textContent = "Saving…";
  $("save-msg").className = "small";
  try {
    const body = { selections: [...chosen].map(([filter_key, display_name]) => ({ filter_key, display_name: display_name.trim() })) };
    const s = await api("/api/selections", { method: "PUT", body });
    status = new Map(s.selections.map((x) => [x.filter_key, x]));
    $("save-msg").textContent = me.auto_update ? "Saved. Your account will be updated shortly." : "Saved. Use Sync now to update your account.";
    $("save-msg").className = "small ok";
    render();
  } catch (e) {
    $("save-msg").textContent = e.message;
    $("save-msg").className = "small err";
  } finally {
    btn.disabled = false;
  }
}

async function syncNow() {
  const btn = $("sync-now");
  btn.disabled = true;
  try {
    await api("/api/sync-now", { method: "POST" });
    $("sync-msg").textContent = "Queued. Your filters will be updated in a few minutes.";
    $("sync-msg").className = "small ok";
  } catch (e) {
    $("sync-msg").textContent = e.message;
    $("sync-msg").className = "small err";
  } finally {
    btn.disabled = false;
  }
}

async function setAuto(on) {
  try {
    me = { ...me, ...(await api("/api/settings", { method: "PATCH", body: { auto_update: on } })) };
    renderAccount();
  } catch (e) {
    $("auto").checked = !on;
    $("sync-msg").textContent = e.message;
    $("sync-msg").className = "small err";
  }
}

async function disconnect() {
  try {
    await api("/api/disconnect", { method: "POST" });
    location.href = "/";
  } catch (e) {
    $("sync-msg").textContent = e.message;
  }
}

async function init() {
  try {
    me = await api("/api/me");
  } catch (e) {
    if (e.status === 401) {
      $("loading").hidden = true;
      $("signed-out").hidden = false;
    } else {
      $("loading").textContent = `Couldn't load your account: ${e.message}`;
    }
    return;
  }
  catalog = await api("/api/catalog");
  await loadSelections();
  try { changes = await api("/api/filter-changes"); } catch { /* tags are a nice extra */ }
  renderRelease();
  void loadAccountFilters();
  $("loading").hidden = true;
  $("signed-in").hidden = false;
  render();

  $("save").addEventListener("click", save);
  $("sync-now").addEventListener("click", syncNow);
  $("auto").addEventListener("change", (e) => setAuto(e.target.checked));
  $("disconnect").addEventListener("click", () => {
    $("disconnect").hidden = true;
    $("disconnect-confirm").hidden = false;
  });
  $("disconnect-confirm").addEventListener("click", disconnect);
}

void init();
