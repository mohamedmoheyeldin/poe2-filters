// Dashboard: no framework, no third-party code. Talks only to this site's /api.
"use strict";

const $ = (id) => document.getElementById(id);
let me = null;
let catalog = { sha: null, filters: [] };
// filter_key -> display name, for the current (unsaved) choice
let chosen = new Map();
let status = new Map();

const NICE = (s) => s.toLowerCase().replace(/(^|[-\s])\w/g, (m) => m.toUpperCase()).replace(/-/g, " ");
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

function renderPicker() {
  const box = $("picker");
  box.replaceChildren();
  if (!catalog.filters.length) {
    box.append(el("p", { class: "muted" }, "The filter list isn't available yet. Try again in a few minutes."));
    return;
  }
  const levels = new Map();
  for (const f of catalog.filters) {
    if (!levels.has(f.strictness)) levels.set(f.strictness, []);
    levels.get(f.strictness).push(f);
  }
  const full = chosen.size >= me.filter_cap;
  for (const [strictness, filters] of levels) {
    const chips = el("div", { class: "chips" });
    for (const f of filters) {
      const on = chosen.has(f.key);
      const disabled = !on && full;
      const input = el("input", { type: "checkbox", checked: on, disabled });
      input.addEventListener("change", () => {
        if (input.checked) chosen.set(f.key, f.default_name);
        else chosen.delete(f.key);
        render();
      });
      chips.append(el("label", { class: `chip${on ? " on" : ""}${disabled ? " disabled" : ""}` }, input, NICE(f.style)));
    }
    box.append(el("div", { class: "level" }, el("h3", {}, NICE(strictness)), chips));
  }
  $("cap-counter").textContent = `(${chosen.size} of ${me.filter_cap})`;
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
    input.addEventListener("input", () => chosen.set(key, input.value));
    const label = f ? `${NICE(f.strictness)} · ${NICE(f.style)}` : key;
    let stText = "Not saved yet";
    let stClass = "pending";
    if (st) {
      stClass = st.status;
      stText = st.status === "up_to_date" ? `Up to date ${st.version || ""}` : st.status === "error" ? "Error" : "Pending";
    }
    const li = el("li", {}, el("div", {}, el("label", {}, label), input), el("span", { class: `status ${stClass}` }, stText));
    if (st && st.message) li.append(el("span", { class: "msg" }, st.message));
    list.append(li);
  }
}

function render() {
  renderAccount();
  renderPicker();
  renderSelected();
}

async function loadSelections() {
  const s = await api("/api/selections");
  status = new Map(s.selections.map((x) => [x.filter_key, x]));
  chosen = new Map(s.selections.map((x) => [x.filter_key, x.display_name]));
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

init();
