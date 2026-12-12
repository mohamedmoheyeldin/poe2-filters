// Adaptive Filtering: the window's side of it.
// Every decision (strictness, what is dimmed or hidden, warnings, wording of reasons) comes from
// the app's engine. This file only shows it, collects the player's choices as a draft, previews
// the draft, and applies it when the player confirms. Nothing is written before that.

let ad = null; // the last view from the app
let draft = null; // choices on screen that are not applied yet
let draftDecision = null; // what the engine would do with the draft
let adaptiveLooks = null; // [{ id, name, ... }] from poe2filters.com
// The two sound lists from poe2filters.com: sets of the game's built-in sounds, and extra packs that need .mp3 files.
let adaptiveSounds = { game: [], extra: [] };
let adTimer = 0;
let previewRun = 0;
let touchedIntensity = false;

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
const adSettings = () => draft || (ad ? ad.settings : null);
function adaptiveOn() { const s = adSettings(); return !!s && s.on; }
function adaptiveLook() { const s = adSettings(); return s ? s.look : ""; }
const adSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const adCopy = (o) => JSON.parse(JSON.stringify(o));

function adMsg(text, cls = "") {
  $("ad-status").textContent = text;
  $("ad-status").className = `status ${cls}`;
}

/** Change the draft. The filter file is untouched until Apply. */
function adEdit(change) {
  if (!ad) return;
  if (!draft) draft = adCopy(ad.settings);
  change(draft);
  if (adSame(draft, ad.settings)) { draft = null; draftDecision = null; }
  renderAdaptive();
  void adPreview();
}

async function adPreview() {
  if (!draft) return;
  const run = ++previewRun;
  try {
    const d = await invoke("adaptive_preview", { settings: draft });
    if (run !== previewRun || !draft) return;
    draftDecision = d;
    renderAdaptive();
  } catch { /* the next change tries again */ }
}

/** Save settings as they are (no draft): things that don't change the filter, and Off. */
async function adSave(next, okText) {
  try {
    ad = await invoke("adaptive_save", { settings: next });
    draft = null;
    draftDecision = null;
    touchedIntensity = false;
    renderAdaptive();
    if (okText) adMsg(okText, "ok");
    adPoll();
    return true;
  } catch (e) {
    adMsg(String(e), "bad");
    renderAdaptive();
    return false;
  }
}

/** A setting that takes effect right away (alert layers, the log's place). It also stays in the draft. */
function adNow(change) {
  const next = adCopy(ad.settings);
  change(next);
  const keep = draft ? adCopy(draft) : null;
  return adSave(next).then((ok) => {
    if (ok && keep) { change(keep); draft = adSame(keep, ad.settings) ? null : keep; renderAdaptive(); void adPreview(); }
    return ok;
  });
}

/** Apply the draft: confirm how it works first, then the app writes the file. */
async function adApply() {
  const next = adCopy(draft || ad.settings);
  if (next.on && !next.look) {
    adMsg("Choose a filter first: press Use on one in the list above.", "bad");
    $("site-section").scrollIntoView({ behavior: "smooth", block: "start" });
    return false;
  }
  if (next.on && (!next.confirmed || !next.hide_popup)) {
    const ok = await showHow(next);
    if (!ok) return false;
  }
  const ok = await adSave(next, next.on ? "Applied. Your filter file is being brought up to date." : "Saved.");
  if (ok) renderSite();
  return ok;
}

/** After "Remove everything": forget the draft and show the settings as they are now (off, not confirmed). */
async function adReset() {
  draft = null;
  draftDecision = null;
  touchedIntensity = false;
  try { ad = await invoke("adaptive_view"); } catch { /* the next open reads it */ }
  adMsg("");
  renderAdaptive();
}

// ---------- the one action button at the bottom of the Filters page ----------

/** What Adaptive Filtering has to apply (null while it is off). */
let adBar = null;
let actionKind = "pick";

/** The button's words follow what there is to do: turn on, apply a change, install, or nothing. */
function renderAction() {
  const main = $("action-main");
  if (!main) return;
  const inst = $("install");
  let title = "", note = "", text = "", off = false, discard = false;
  if (adBar && !adBar.look) {
    actionKind = "pick";
    title = "Choose your filter";
    note = "Press Use on a filter in the list. Then this button turns Adaptive Filtering on.";
    text = "Show me the filters";
    discard = adBar.draft;
  } else if (adBar && adBar.needsFirst) {
    actionKind = "apply";
    title = `${adBar.look} · Adaptive Filtering`;
    note = "Nothing is written until you press the button and confirm how it works.";
    text = "Apply and turn on";
    discard = adBar.draft;
  } else if (adBar && adBar.draft) {
    actionKind = "apply";
    title = `${adBar.look} · changes not applied yet`;
    note = "Your filter file changes when you press Apply.";
    text = "Apply changes";
    discard = true;
  } else if (inst && !inst.disabled) {
    actionKind = "install";
    title = inst.textContent;
    note = "Writes the filters you picked to your game folder.";
    // With Adaptive Filtering on, say that this button is about the OTHER filters, by name.
    const names = typeof planNames !== "undefined" ? planNames : [];
    if (adBar && adBar.look && names.length) {
      note = `Updates your other filter${names.length === 1 ? "" : "s"}: ${names.join(", ")}. ${adBar.look} Auto (Adaptive Filtering) is already applied.`;
    }
    text = inst.textContent;
  } else if (adBar) {
    actionKind = "none";
    title = `${adBar.look} Auto is on`;
    note = "Everything is applied. Change a setting or the filter and this button applies it.";
    text = "Applied ✓";
    off = true;
  } else {
    actionKind = "pick";
    title = "Nothing picked yet";
    note = "Turn Adaptive Filtering on at the top, or add a filter from the list.";
    text = "Show me the filters";
  }
  $("action-title").textContent = title;
  $("action-note").textContent = note;
  main.textContent = text;
  main.disabled = off;
  main.classList.toggle("done", off);
  $("ad-discard").hidden = !discard;
}

function runAction() {
  if (actionKind === "apply") return adApply();
  if (actionKind === "install") return install().catch(() => null);
  if (actionKind === "pick") $("site-section").scrollIntoView({ behavior: "smooth", block: "start" });
  return null;
}

/** Use on a card in the list below. */
function adaptiveUse(value, name) {
  adEdit((s) => { s.look = value; });
  adMsg(""); // "Choose a filter first" is answered now
  renderSite();
  return true;
}

/** A share link copied with Auto strictness: set Adaptive Filtering up for that filter, as a draft. */
async function adaptiveFromLink(look, name, cls, pin) {
  if (!ad) ad = await invoke("adaptive_view");
  adEdit((s) => {
    s.on = true;
    s.look = look;
    if (cls === "all") { s.tuning.mode = "custom"; s.tuning.class_on = false; }
    else if (cls && cls !== "auto") s.tuning.class_choice = cls;
    if (pin !== null && pin !== undefined) s.tuning.pin = pin;
  });
  renderSite();
  $("adaptive-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

/** Under "Test alert": what each layer that is switched on did, and what is blocked. */
const ALERT_LAYERS = { corner: "Corner alert", sound: "Sound", tray: "Tray dot", notify: "System notification" };
function showAlertResult(list) {
  const box = $("al-result");
  if (!list || !list.length) {
    box.replaceChildren(el("li", "bad", "Every layer is switched off, so there is nothing to show. Turn at least one on."));
    return;
  }
  box.replaceChildren(...list.map((l) => el("li", l.ok ? "ok" : "bad", `${l.ok ? "✓" : "✕"} ${ALERT_LAYERS[l.layer] || l.layer}: ${l.text}`)));
}

// ---------- "How Adaptive Filtering works" ----------

/** Shows the popup. With `next`, it asks for confirmation and resolves true or false. */
function showHow(next) {
  const dlg = $("how-dialog");
  const confirm = !!next;
  $("how-path").textContent = ad.reload_path;
  $("how-why").textContent = ad.why_no_reload;
  $("how-ok").hidden = !confirm;
  $("how-cancel").textContent = confirm ? "Not now" : "Close";
  $("how-hide-box").hidden = !confirm;
  $("how-hide").checked = confirm && !!next.hide_popup;
  const ask = confirm && !next.experience;
  $("how-first").hidden = !ask;
  let exp = confirm ? next.experience : "";
  const paint = () => {
    for (const b of document.querySelectorAll("#how-exp .seg-btn")) {
      b.classList.toggle("on", b.dataset.exp === exp);
      b.setAttribute("aria-checked", b.dataset.exp === exp ? "true" : "false");
    }
    $("how-ok").disabled = ask && !exp;
    $("how-ok").title = ask && !exp ? "Answer the question above first" : "";
    $("how-need").hidden = !(ask && !exp);
    $("how-exp-hint").textContent = !exp ? "" : exp === "new"
      ? `Starts on ${ad.intensity_names[1]}: you see more while you learn what matters. Change it any time.`
      : `Starts on ${ad.intensity_names[2]}. Change it any time.`;
  };
  for (const b of document.querySelectorAll("#how-exp .seg-btn")) b.onclick = () => { exp = b.dataset.exp; paint(); };
  paint();
  const look = adLookName(confirm ? next.look : ad.settings.look);
  $("how-file").textContent = confirm
    ? `After this, the app writes one filter file${look ? `, "${look} Auto"` : ""}. Pick it once in the game's filter list. From then on it's only Reload.`
    : "";
  return new Promise((resolve) => {
    const done = (ok) => {
      $("how-ok").onclick = null;
      $("how-cancel").onclick = null;
      dlg.oncancel = null;
      if (dlg.open) dlg.close();
      resolve(ok);
    };
    $("how-ok").onclick = () => {
      next.confirmed = true;
      next.hide_popup = $("how-hide").checked;
      if (ask) {
        next.experience = exp;
        // A safe start for new players, unless they already moved the slider themselves.
        if (!touchedIntensity && next.tuning.mode === "auto") next.tuning.intensity = exp === "new" ? 1 : 2;
      }
      done(true);
    };
    $("how-cancel").onclick = () => done(false);
    dlg.oncancel = () => done(false);
    dlg.showModal();
  });
}

// ---------- drawing ----------

function adLookName(value) {
  if (!value) return "";
  const picked = (view && view.settings.site || []).find((c) => (c.code ? `code:${c.code}` : `filter:${c.id}`) === value);
  if (picked) return picked.name;
  const look = (adaptiveLooks || []).find((l) => l.id === value);
  if (look) return look.name;
  if (/^(filter|code):/.test(value)) return (ad && ad.file ? ad.file.replace(/ Auto$/, "") : "") || "Your filter from a link";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function adDecision() {
  if (draft) return draftDecision || ad.decision;
  return (ad.status && ad.status.decision) || ad.decision;
}

/**
 * The one Sounds list: the game's built-in sets first, then the custom .mp3 packs, each in its own group.
 * A value is "game:<id>" or "pack:<id>"; "" is the filter's own game sounds.
 */
function soundOptions(select, s) {
  const opt = (v, label) => { const o = el("option", null, label); o.value = v; return o; };
  const group = (label, list) => { const g = document.createElement("optgroup"); g.label = label; g.append(...list); return g; };
  const known = (list, id) => list.some((p) => p.id === id);
  const game = [opt("", "The filter's own"), ...adaptiveSounds.game.map((p) => opt(`game:${p.id}`, p.name))];
  if (s.game_sounds && !known(adaptiveSounds.game, s.game_sounds)) game.push(opt(`game:${s.game_sounds}`, s.game_sounds));
  const packs = adaptiveSounds.extra.map((p) => opt(`pack:${p.id}`, p.name));
  if (s.sound_pack && !known(adaptiveSounds.extra, s.sound_pack)) packs.push(opt(`pack:${s.sound_pack}`, s.sound_pack));
  select.replaceChildren(group("Built into the game (PC and console)", game), ...(packs.length ? [group("Custom sound packs (.mp3 files, PC only)", packs)] : []));
  select.value = soundValue(s);
  if (select.value !== soundValue(s)) select.value = "";
}

/** The list's value for the settings: a custom pack wins, since it is what the player hears. */
function soundValue(s) {
  if (s.sound_pack) return `pack:${s.sound_pack}`;
  return s.game_sounds ? `game:${s.game_sounds}` : "";
}

/** What one pick in the Sounds list sets: one of the two, never both. */
function soundChoice(value) {
  if (value.startsWith("pack:")) return { game_sounds: "", sound_pack: value.slice(5) };
  return { game_sounds: value.startsWith("game:") ? value.slice(5) : "", sound_pack: "" };
}

function renderAdaptive() {
  if (!ad) return;
  const s = adSettings();
  const t = s.tuning;
  const d = adDecision();
  const names = ad.intensity_names;
  const live = ad.settings.on && ad.settings.confirmed;

  $("ad-migrated").hidden = !ad.settings.migrated_from;
  const onoff = $("ad-onoff");
  onoff.replaceChildren();
  for (const o of [
    { on: false, name: "Off", desc: "Nothing is read or written" },
    { on: true, name: "On", desc: "Your filter adapts as you play" },
  ]) {
    const tl = tile("opt", s.on === o.on, () => {
      if (s.on === o.on) return;
      if (!o.on) {
        // Off is immediate and clean: the log is no longer read and the file it wrote is removed.
        void adSave({ ...adCopy(ad.settings), on: false }, "Off. The game's log isn't read, and the filter file this wrote was removed. Your other filters weren't touched.").then(() => renderSite());
      } else {
        adEdit((x) => { x.on = true; });
        renderSite();
      }
    }, [el("span", "name", o.name), el("span", "desc", o.desc)]);
    tl.setAttribute("role", "radio");
    tl.setAttribute("aria-checked", s.on === o.on ? "true" : "false");
    onoff.append(tl);
  }
  $("ad-body").hidden = !s.on;
  $("ad-details").hidden = !s.on;
  if (!s.on) { adBar = null; $("ad-howto").textContent = ""; renderAction(); }
  // The list below is this panel's filter picker while it is on.
  const sig = `${s.on}|${s.look}|${(adaptiveLooks || []).length}`;
  if (sig !== renderAdaptive.sig) { renderAdaptive.sig = sig; renderSite(); }
  if (!s.on) { adReloadNote(); return; }

  $("ad-look-name").textContent = adLookName(s.look) || "Choose one below";

  // Status line and the character picker.
  const line = $("ad-statusline");
  line.textContent = d.status || "";
  const picker = $("ad-picker");
  const chars = (ad.status && ad.status.characters) || [];
  // Only shown when no character is known yet. A guessed character isn't announced here; a wrong guess
  // is fixed with "This is my character" in the Characters list, or by the next level-up.
  const unsure = live && !draft && d.sure === "unknown";
  picker.hidden = !unsure;
  if (unsure) {
    $("ad-picker-text").textContent = "Character not detected yet. Your filter stays relaxed until your character levels up once, or you pick it here.";
    const box = $("ad-picker-names");
    box.replaceChildren();
    for (const c of chars.slice(0, 6)) {
      const b = el("button", "btn small", `${c.name} (${c.class}, level ${c.level})`);
      b.type = "button";
      b.addEventListener("click", () => adCharacter("pick", c.name));
      box.append(b);
    }
  }

  // Auto / Custom.
  for (const b of document.querySelectorAll("#ad-mode .seg-btn")) {
    const on = b.dataset.mode === t.mode;
    b.classList.toggle("on", on);
    b.setAttribute("aria-checked", on ? "true" : "false");
  }
  $("ad-auto").hidden = t.mode !== "auto";
  $("ad-custom").hidden = t.mode !== "custom";
  $("ad-class-choice-box").hidden = t.mode !== "custom";
  $("ad-intensity").value = t.intensity;
  $("ad-intensity").setAttribute("aria-valuetext", names[t.intensity]);
  $("ad-intensity-name").textContent = names[t.intensity];
  $("ad-intensity-ticks").replaceChildren(...names.map((n, i) => el("span", i === t.intensity ? "on" : "", n)));
  $("ad-level-on").checked = t.level_on;
  $("ad-level-step").value = t.level_step;
  $("ad-level-step").disabled = !t.level_on;
  $("ad-level-name").textContent = t.level_on ? names[t.level_step] : "Off";
  $("ad-class-on").checked = t.class_on;
  $("ad-class-step").value = t.class_step;
  $("ad-class-step").disabled = !t.class_on;
  $("ad-class-name").textContent = t.class_on ? names[t.class_step] : "Off";
  $("ad-valuables").checked = t.valuables;
  options($("ad-class-choice"), [["auto", "From the game (Auto)"], ...ad.classes.map((c) => [c, `Always ${c}`])], t.class_choice || "auto");
  options($("ad-pin"), [["", "Not pinned: follows your progress"], ...ad.strictness_names.map((n, i) => [i, `Always ${ROMAN[i] || ""} ${n}`])], t.pin === null || t.pin === undefined ? "" : t.pin);
  // Every character seen in the log (own ones first, as sent), so a missed one can still be picked.
  const followNames = [...new Set([t.follow, ...chars.map((c) => c.name)].filter(Boolean))];
  options($("ad-follow"), [["", "Whoever levels up"], ...followNames.map((n) => [n, n])], t.follow);
  $("ad-hold").value = t.hold_until_town ? "1" : "0";
  // Sounds: ONE choice, in two groups. The game's own sounds are the default; a custom pack is a
  // choice, because it puts .mp3 files in the game folder (PC only).
  soundOptions($("ad-sounds"), s);
  $("ad-text-size").value = s.text_size || "";
  const packNow = adaptiveSounds.extra.find((p) => p.id === s.sound_pack);
  const gameNow = adaptiveSounds.game.find((p) => p.id === s.game_sounds);
  $("ad-sounds-hint").textContent = s.sound_pack
    ? `Sounds: the ${packNow ? packNow.name : s.sound_pack} custom pack. The app keeps its .mp3 files in one folder named poe2filters-sounds inside your filter folder and removes them when you pick other sounds. PC only: consoles can't play sound files.`
    : `Sounds: ${gameNow ? `${gameNow.name}, built into the game` : "the filter's own, built into the game"}. Nothing extra goes in your game folder. Custom sound packs (.mp3 files, PC only) are at the bottom of the same list.`;

  // Warnings come from the engine: allowed, but marked.
  const warn = $("ad-warnings");
  warn.replaceChildren(...(d.warnings || []).map(([strong, text]) => el("li", strong ? "strong" : "", text)));

  // The draft bar.
  const needsFirst = !ad.settings.on || !ad.settings.confirmed;
  adBar = { draft: !!draft, needsFirst, look: adLookName(s.look) };
  renderAction();

  const file = ad.file ? `"${ad.file}"` : adLookName(s.look) ? `"${adLookName(s.look)} Auto"` : "the filter whose name ends in Auto";
  $("ad-howto").textContent = live
    ? `Pick ${file} once in the game's filter list. After each alert: ${ad.reload_path}.`
    : "";
  const st = ad.status;
  if (live && st && !draft) {
    if (st.waiting) adMsg(st.waiting);
    else if (st.last && $("ad-status").dataset.last !== String(st.last_at)) { $("ad-status").dataset.last = String(st.last_at); adMsg(st.last, st.last.startsWith("Couldn't") ? "bad" : "ok"); }
  }

  // Why Hidden.
  const why = $("ad-why-list");
  why.replaceChildren();
  for (const w of d.why || []) {
    const li = el("li", w.shown_again ? "off" : "");
    li.append(el("span", null, w.text));
    if (w.id) {
      const b = el("button", "btn small", w.shown_again ? "Let Adaptive handle it again" : "Show this again");
      b.type = "button";
      b.addEventListener("click", () => adEdit((x) => {
        const list = new Set(x.tuning.show_again || []);
        if (list.has(w.id)) list.delete(w.id); else list.add(w.id);
        x.tuning.show_again = [...list].sort((a, b) => a.localeCompare(b));
      }));
      li.append(b);
    }
    why.append(li);
  }
  if (!why.children.length) why.append(el("li", null, "Nothing is dimmed or hidden by Adaptive Filtering right now."));
  if (!$("ad-q-class").options.length) options($("ad-q-class"), ad.item_classes.map((c) => [c, c]), ad.item_classes[0]);
  void adLookup();
  const hist = $("ad-history");
  const rows = (st && st.history) || [];
  hist.replaceChildren(...rows.slice(0, 20).map((h) => {
    const li = el("li");
    li.append(el("time", null, new Date(h.at * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })), document.createTextNode(` ${h.what}`));
    li.title = h.why;
    return li;
  }));
  if (!rows.length) hist.append(el("li", null, "No changes yet."));

  // Reload Alert.
  const a = s.alert;
  $("al-corner-on").checked = a.corner_on;
  $("al-sound-on").checked = a.sound_on;
  $("al-tray-on").checked = a.tray_on;
  $("al-notify-on").checked = a.notify_on;
  $("al-corner").value = a.corner;
  if (document.activeElement !== $("al-seconds")) $("al-seconds").value = a.seconds;
  $("al-volume").value = a.volume;
  $("al-volume").disabled = !a.sound_on;
  $("al-volume-name").textContent = a.sound_on ? `${a.volume}%` : "Off";

  // Characters.
  const cl = $("ad-chars-list");
  cl.replaceChildren();
  for (const c of chars) {
    const li = el("li");
    li.append(el("b", null, c.name), document.createTextNode(` ${c.class}, level ${c.level}${c.mine ? "" : " (seen in a party)"} `));
    const own = el("select");
    own.setAttribute("aria-label", `Adaptive Intensity for ${c.name}`);
    options(own, [["", "Same intensity as above"], ...names.map((n, i) => [i, n])], c.intensity === null || c.intensity === undefined ? "" : c.intensity);
    own.addEventListener("change", () => adCharacter("tune", c.name, own.value === "" ? null : Number(own.value), c.pin));
    // This character's own filter: its own "<Filter> Auto" file, kept up to date beside the others.
    const lookSel = el("select");
    lookSel.setAttribute("aria-label", `Filter for ${c.name}`);
    const mainName = adLookName(view.settings.adaptive.look);
    const lookRows = (adaptiveLooks || []).map((l) => [l.id, l.name]);
    if (c.look && !lookRows.some(([id]) => id === c.look)) lookRows.unshift([c.look, adLookName(c.look)]);
    options(lookSel, [["", mainName ? `Main filter (${mainName})` : "Main filter"], ...lookRows], c.look || "");
    lookSel.addEventListener("change", () => adCharacter("look", c.name, c.intensity, c.pin, lookSel.value));
    const mine = el("button", "btn small", "This is my character");
    mine.type = "button";
    mine.addEventListener("click", () => adCharacter("pick", c.name));
    const forget = el("button", "btn link", "Forget");
    forget.type = "button";
    forget.addEventListener("click", () => adCharacter("forget", c.name));
    li.append(lookSel, own, mine, forget);
    cl.append(li);
  }
  if (!chars.length) cl.append(el("li", null, live ? "None yet. Level up once in the game and your character appears here." : "Shown once Adaptive Filtering is on."));

  // Every Adaptive file in the game folder (more than one when characters have their own filter).
  const files = (st && st.files) || [];
  const fl = $("ad-files-list");
  fl.replaceChildren();
  for (const f of files) {
    const li = el("li");
    li.append(el("b", null, f.file), document.createTextNode(f.current ? " (for the character you are playing now)" : " (kept up to date for your other character)"));
    fl.append(li);
  }
  $("ad-files").hidden = files.length < 2;

  // Log and data.
  const log = st && st.log ? st.log : ad.log;
  $("ad-log").textContent = log || "Not found";
  const ls = $("ad-log-status");
  if (s.log_file) { ls.textContent = "chosen"; ls.className = "tag ok"; }
  else if (log) { ls.textContent = "found"; ls.className = "tag ok"; }
  else { ls.textContent = "not found: start the game once, or choose it"; ls.className = "tag bad"; }
  if (!log) $("ad-more").open = true;
  $("ad-data").textContent = ad.data_version;
  adReloadNote();
}

/** The same message as the alert, in the window, until the player says it's done. */
function adReloadNote() {
  const st = ad && ad.settings.on && ad.settings.confirmed ? ad.status : null;
  const show = !!st && !!st.reload_at;
  $("reload-note").hidden = !show;
  if (show) $("reload-note-text").textContent = `Your filter was updated${st.file ? ` ("${st.file.replace(/\.filter$/, "")}")` : ""}. In game: ${ad.reload_path}.`;
}

async function adLookup() {
  const s = adSettings();
  if (!s || !s.on || !$("ad-why").open) return;
  const defs = $("ad-q-def").value;
  try {
    const v = await invoke("adaptive_would_show", { settings: s, query: { class: $("ad-q-class").value, rarity: $("ad-q-rarity").value, defenses: defs ? defs.split(",") : [] } });
    const word = { untouched: "Shows as your look decides.", dimmed: "Dimmed.", hidden: "Hidden." }[v.result] || "";
    $("ad-verdict").textContent = `${word} ${v.why}`;
    $("ad-verdict").className = `ad-verdict ${v.result}`;
  } catch { $("ad-verdict").textContent = ""; }
}

async function adCharacter(action, name, intensity = null, pin = null, look = null) {
  try {
    await invoke("adaptive_character", { action, name, intensity, pin, look });
    adMsg(action === "forget" ? `Forgot ${name}.` : action === "pick" ? `Now following ${name}.` : `Saved for ${name}.`, "ok");
    setTimeout(adRefresh, 3500); // the watcher picks it up on its next look
  } catch (e) { adMsg(String(e), "bad"); }
}

async function adRefresh() {
  try {
    const v = await invoke("adaptive_view");
    ad = v;
    const busy = document.activeElement && document.activeElement.closest("#adaptive-panel select, #adaptive-panel input");
    if (!busy) renderAdaptive(); else adReloadNote();
  } catch { /* shown on the next try */ }
}

/** While it's on and the window is open, show what the log says every few seconds. */
function adPoll() {
  clearInterval(adTimer);
  if (!ad || !ad.settings.on) return;
  adTimer = setInterval(() => { if (!document.hidden) void adRefresh(); }, 3000);
}

// ---------- Report a problem ----------

async function adReportText() {
  const r = await invoke("adaptive_report", { withLog: $("report-log").checked });
  const lines = [
    `App: PoE2 Filter ${r.app}`, `Adaptive data: ${r.data}`, `System: ${r.os}`, `Filter: ${adLookName(r.look) || r.look || "none"}`,
    `Settings: ${r.settings}`, r.class ? `Class: ${r.class}` : "", r.status ? `Status: ${r.status}` : "",
    "", "What I expected:", "", "What happened:", "", "Steps:", "",
  ].filter((l, i, all) => l !== "" || all[i - 1] !== "");
  if (r.log) lines.push("Game log (names replaced):", r.log);
  $("report-text").value = lines.join("\n");
}

// ---------- What's new (once after each update) ----------

// NEWS comes from whats-new.js, which is generated from docs/CHANGELOG.md.

function showNews() {
  const rel = view && view.release;
  if (!rel) return;
  const seen = localStorage.getItem("p2f.newsSeen");
  localStorage.setItem("p2f.newsSeen", rel);
  if (seen === rel || !NEWS[rel]) return;
  // A fresh install has nothing "new": only after an update, or when settings were carried over.
  if (seen === null && !(ad && ad.settings.migrated_from)) return;
  $("news-title").textContent = `What's new in ${rel}`;
  $("news-list").replaceChildren(...NEWS[rel].map((t) => el("li", null, t)));
  $("news-ok").onclick = () => $("news-dialog").close();
  $("news-all").onclick = () => invoke("open_link", { which: "/changelog" }).catch(() => {});
  $("news-dialog").showModal();
}

// ---------- setup ----------

async function setupAdaptive() {
  try {
    ad = await invoke("adaptive_view");
  } catch (e) {
    adMsg(String(e), "bad");
    return;
  }
  renderAdaptive();
  adPoll();
  invoke("adaptive_looks").then((v) => { adaptiveLooks = v.looks || []; adaptiveSounds = { game: v.gameSounds || [], extra: v.soundPacks || [] }; renderAdaptive(); }).catch(() => {});

  for (const b of document.querySelectorAll("#ad-mode .seg-btn")) {
    b.addEventListener("click", () => adEdit((s) => {
      if (s.tuning.mode === b.dataset.mode) return;
      s.tuning.mode = b.dataset.mode;
      // Custom starts where Auto was, so switching changes nothing by itself.
      if (b.dataset.mode === "custom") { s.tuning.level_step = s.tuning.intensity; s.tuning.class_step = s.tuning.intensity; }
    }));
  }
  const num = (e) => Number(e.target.value);
  $("ad-intensity").addEventListener("input", (e) => { touchedIntensity = true; adEdit((s) => { s.tuning.intensity = num(e); }); });
  $("ad-level-on").addEventListener("change", (e) => adEdit((s) => { s.tuning.level_on = e.target.checked; }));
  $("ad-level-step").addEventListener("input", (e) => adEdit((s) => { s.tuning.level_step = num(e); }));
  $("ad-class-on").addEventListener("change", (e) => adEdit((s) => { s.tuning.class_on = e.target.checked; }));
  $("ad-class-step").addEventListener("input", (e) => adEdit((s) => { s.tuning.class_step = num(e); }));
  $("ad-valuables").addEventListener("change", (e) => adEdit((s) => { s.tuning.valuables = e.target.checked; }));
  $("ad-class-choice").addEventListener("change", (e) => adEdit((s) => { s.tuning.class_choice = e.target.value; }));
  $("ad-pin").addEventListener("change", (e) => adEdit((s) => { s.tuning.pin = e.target.value === "" ? null : Number(e.target.value); }));
  $("ad-follow").addEventListener("change", (e) => adEdit((s) => { s.tuning.follow = e.target.value; }));
  $("ad-hold").addEventListener("change", (e) => adEdit((s) => { s.tuning.hold_until_town = e.target.value === "1"; }));
  $("ad-sounds").addEventListener("change", (e) => adEdit((s) => { Object.assign(s, soundChoice(e.target.value)); }));
  $("ad-text-size").addEventListener("change", (e) => adEdit((s) => { s.text_size = e.target.value; }));
  $("ad-back-auto").addEventListener("click", () => adEdit((s) => {
    // One click back to the recommended setup: Auto, everything on, nothing forced.
    const keep = s.tuning;
    s.tuning = { ...keep, mode: "auto", level_on: true, class_on: true, valuables: true, class_choice: "auto", pin: null, show_again: [] };
  }));
  $("action-main").addEventListener("click", runAction);
  $("ad-discard").addEventListener("click", () => { draft = null; draftDecision = null; touchedIntensity = false; renderAdaptive(); renderSite(); });
  $("ad-look-change").addEventListener("click", () => $("site-section").scrollIntoView({ behavior: "smooth", block: "start" }));
  // Apply sits at the bottom now; the settings it applies are above.
  $("ad-how").addEventListener("click", () => showHow(null));
  $("ad-why").addEventListener("toggle", adLookup);
  for (const id of ["ad-q-class", "ad-q-rarity", "ad-q-def"]) $(id).addEventListener("change", adLookup);

  // Reload Alert: its settings don't change the filter, so they take effect right away.
  const al = (id, key, read) => $(id).addEventListener("change", (e) => adNow((s) => { s.alert[key] = read(e.target); }));
  al("al-corner-on", "corner_on", (x) => x.checked);
  al("al-sound-on", "sound_on", (x) => x.checked);
  al("al-tray-on", "tray_on", (x) => x.checked);
  al("al-notify-on", "notify_on", (x) => x.checked);
  al("al-corner", "corner", (x) => x.value);
  al("al-seconds", "seconds", (x) => Math.min(60, Math.max(3, Math.round(Number(x.value)) || 8)));
  al("al-volume", "volume", (x) => Number(x.value));
  $("al-test").addEventListener("click", async () => {
    const box = $("al-result");
    const button = $("al-test");
    button.disabled = true;
    box.replaceChildren(el("li", "", "Testing…"));
    try {
      showAlertResult(await invoke("adaptive_test_alert", { alert: adSettings().alert }));
    } catch (e) {
      box.replaceChildren(el("li", "bad", String(e)));
    }
    button.disabled = false;
  });

  $("ad-choose-log").addEventListener("click", async () => {
    const p = await invoke("adaptive_pick_log").catch(() => null);
    if (p) void adNow((s) => { s.log_file = p; });
  });
  $("ad-find-log").addEventListener("click", () => adNow((s) => { s.log_file = null; }));
  $("ad-data-reset").addEventListener("click", async () => {
    try {
      const v = await invoke("adaptive_pack_reset");
      adMsg(`Using the data built into the app (${v}). A newer version is picked up by itself when one is published.`, "ok");
      void adRefresh();
    } catch (e) { adMsg(String(e), "bad"); }
  });

  $("reload-note-done").addEventListener("click", () => {
    invoke("adaptive_dismiss_reload").catch(() => {});
    if (ad && ad.status) ad.status.reload_at = 0;
    adReloadNote();
  });

  $("ad-report").addEventListener("click", async () => {
    $("report-log").checked = false;
    $("report-status").textContent = "";
    await adReportText().catch(() => { $("report-text").value = ""; });
    $("report-dialog").showModal();
  });
  $("report-log").addEventListener("change", () => adReportText().catch(() => {}));
  $("report-close").addEventListener("click", () => $("report-dialog").close());
  $("report-copy").addEventListener("click", async () => {
    const box = $("report-text");
    try {
      await navigator.clipboard.writeText(box.value);
    } catch {
      box.select();
      document.execCommand("copy");
    }
    $("report-status").textContent = "Copied. Paste it into the form on the page that just opened.";
    invoke("open_link", { which: "/report" }).catch(() => {});
  });

  showNews();
}
