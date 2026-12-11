// "Install with the app" on poe2filters.com opens a poe2filters://install link. The app checks the
// link (src-tauri/src/deeplink.rs) and keeps it for this window, which asks the player first, then
// takes the same path as a link pasted in "Add your own filter": checked with poe2filters.com, then
// installed (or, for an Adaptive Filtering link, set up and applied after its own confirmation).
// Every name shown here comes from poe2filters.com and is set as text, never as HTML.

let linkBusy = false;

function linkStatus(text, cls = "") {
  $("link-status").textContent = text;
  $("link-status").className = `hint ${cls}`;
}

/** Shows the popup in one of its states. Buttons: [label, handler] or null to hide. */
function linkDialog({ title, what = "", by = "", detail = "", ok = null, cancel = "Not now" }) {
  const dlg = $("link-dialog");
  $("link-title").textContent = title;
  const w = $("link-what");
  w.replaceChildren();
  if (what) {
    w.append(document.createTextNode(what));
    if (by) w.append(el("small", null, by));
  }
  w.hidden = !what;
  $("link-detail").textContent = detail;
  $("link-detail").hidden = !detail;
  $("link-log").replaceChildren();
  $("link-log").hidden = true;
  linkStatus("");
  const okBtn = $("link-ok");
  okBtn.hidden = !ok;
  okBtn.disabled = false;
  okBtn.onclick = null;
  if (ok) { okBtn.textContent = ok[0]; okBtn.onclick = ok[1]; }
  $("link-cancel").textContent = cancel;
  $("link-cancel").disabled = false;
  $("link-cancel").onclick = () => dlg.close();
  if (!dlg.open) dlg.showModal();
}

const LEVEL_WORDS = ["Bonfire", "Brazier", "Lantern", "Torch", "Candle", "Ember", "Spark"];

/** One line on what Adaptive Filtering will do with this link. */
function linkAdaptiveWords(link) {
  const strict = link.level === undefined || link.level === null ? "Strictness follows how far your character is" : `Strictness stays ${LEVEL_WORDS[link.level]}`;
  let cls = "class is read from the game";
  if (link.cls === "all") cls = "any class";
  else if (link.cls) cls = `stays ${link.cls}`;
  return `Adaptive Filtering keeps this filter fitted to your character. ${strict}; ${cls}. You confirm how it works next, then the app writes one filter file.`;
}

/** Show the link that came in: check it with poe2filters.com, then ask. */
async function openInstallLink(p) {
  if (!p) return;
  showPage("filters");
  if (p.error || !p.link) {
    linkDialog({ title: "This link can't be used", detail: p.error || "This link isn't one the app can open.", cancel: "Close" });
    return;
  }
  if (linkBusy) return; // one at a time: the newest waits until this one is done
  const link = p.link;
  linkDialog({ title: "Install this filter?", detail: "Checking with poe2filters.com…", cancel: "Cancel" });
  let choice;
  try {
    choice = await invoke("site_resolve", { text: link.text });
  } catch (e) {
    linkDialog({ title: "Couldn't get this filter", detail: String(e), cancel: "Close" });
    return;
  }
  const BY = { You: "Your filter from poe2filters.com", "poe2filters.com": "Made by poe2filters.com" };
  const by = BY[choice.by] || `By ${choice.by}`;
  if (link.auto && choice.code) {
    linkDialog({
      title: "Set up this filter?",
      what: choice.name,
      by,
      detail: linkAdaptiveWords(link),
      ok: ["Set it up", async () => {
        $("link-dialog").close();
        await adaptiveFromLink(`code:${choice.code}`, choice.name, link.cls, link.level ?? null);
        await adApply();
      }],
    });
    return;
  }
  const folder = $("folder").textContent;
  const where = folder && folder !== "Not found" ? `in ${folder}` : "in your game's filter folder";
  linkDialog({
    title: "Install this filter?",
    what: choice.name,
    by,
    detail: `The app saves it ${where} and keeps it up to date${sel.schedule === "manual" ? " each time you press Update" : " automatically"}.`,
    ok: ["Install", () => void linkInstall(choice)],
  });
}

async function linkInstall(choice) {
  linkBusy = true;
  $("link-ok").disabled = true;
  $("link-cancel").disabled = true;
  linkStatus("Installing…");
  if (!isChosen(choice.id)) sel.site.push(choice);
  render();
  try {
    const r = await install();
    const file = r.updated.find((f) => /\.filter$/i.test(f)) || r.updated[0];
    const name = file ? String(file).split(/[\\/]/).pop().replace(/\.filter$/i, "") : choice.name;
    $("link-title").textContent = "Installed";
    const where = r.folder ? ` in ${r.folder}` : "";
    $("link-detail").textContent = `Saved${where}. The app keeps it up to date from now on.`;
    linkStatus(`In the game, type /itemfilter ${name} in chat, or pick it in Options › Game › Item Filter and press Reload.`, "ok");
    $("link-ok").hidden = true;
    $("link-cancel").textContent = "Done";
  } catch (e) {
    linkStatus(String(e), "bad");
    $("link-ok").disabled = false;
    $("link-ok").textContent = "Try again";
  } finally {
    linkBusy = false;
    $("link-cancel").disabled = false;
  }
}

async function takeInstallLink() {
  try { await openInstallLink(await invoke("take_install_link")); } catch { /* nothing waiting */ }
}

async function setupInstallLinks() {
  // Listen first, then look: a link that came in while the window was loading isn't missed.
  try { await window.__TAURI__.event.listen("install-link", () => void takeInstallLink()); } catch { /* no events: the start check below still works */ }
  await takeInstallLink();
}
