/** The filter editor at /editor: boot, tabs (hash routes), the action bar. */
import { $, clear, download, h, modal, toast } from "./dom";
import { api, blankRecipe, changeCount, commit, currentLocal, decodeRecipe, encodeRecipe, newId, onChange, redo, S, undo, type Catalog, type Me } from "./state";
import { renderChanges } from "./views/changes";
import { checkFollowUpdate, publishDialog, renderGallery } from "./views/gallery";
import { openLooks, renderLooks } from "./views/looks";
import { renderOutput } from "./views/output";
import { renderPreview } from "./views/preview";
import { renderRules } from "./views/rules";
import { accountFilters, loadAccountFilters, renderStart } from "./views/start";
import { openTier, renderTiers } from "./views/tiers";

const TABS: [string, string][] = [
  ["start", "Start"],
  ["tiers", "Tier lists"],
  ["looks", "Looks & rules"],
  ["rules", "Custom rules"],
  ["preview", "Preview & test"],
  ["changes", "My changes"],
  ["output", "Filter output"],
  ["gallery", "Gallery"],
];

function route(): { tab: string; arg: string } {
  const [tab, ...rest] = location.hash.replace(/^#/, "").split("/");
  return { tab: TABS.some(([t]) => t === tab) ? tab : "start", arg: decodeURIComponent(rest.join("/")) };
}

function render(): void {
  const { tab, arg } = route();
  for (const a of document.querySelectorAll<HTMLAnchorElement>("#tabs a")) a.classList.toggle("on", a.dataset.tab === tab);
  const root = $("#view");
  switch (tab) {
    case "start": return renderStart(root);
    case "tiers": if (arg) openTier(arg); return renderTiers(root);
    case "looks": if (arg) openLooks(arg); return renderLooks(root);
    case "rules": return renderRules(root);
    case "preview": return renderPreview(root);
    case "changes": return renderChanges(root);
    case "output": return renderOutput(root, Number(arg) || 0);
    case "gallery": return renderGallery(root, arg || undefined);
  }
}

function status(): void {
  const n = changeCount(S.doc.recipe);
  const acct = accountFilters?.find((f) => f.id === S.doc.id);
  $("#doc-name").textContent = S.doc.name;
  $("#doc-info").textContent = `${n} change(s) · saved in this browser${acct ? " · on your account" : ""}`;
  ($("#undo") as HTMLButtonElement).disabled = !S.history.length;
  ($("#redo") as HTMLButtonElement).disabled = !S.future.length;
}

const fileName = () => `${S.doc.name.replace(/[^\w .()-]/g, "_").trim() || "filter"}.filter`;

async function shareLink(): Promise<void> {
  const code = await encodeRecipe({ name: S.doc.name, recipe: S.doc.recipe });
  const url = `${location.origin}/editor#f=${code}`;
  const box = h("div", {},
    h("p", { text: "Anyone with this link opens a copy of your filter (your changes on top of NeverSink's newest version)." }),
    h("textarea", { rows: 3, readOnly: true, value: url, onfocus: (e: Event) => (e.target as HTMLTextAreaElement).select() }));
  modal("Share link", box, [h("button", { class: "primary", text: "Copy link", onclick: () => navigator.clipboard?.writeText(url).then(() => toast("Link copied")) })]);
}

function saveDialog(): void {
  if (!S.me) {
    const box = h("div", {},
      h("p", { text: "Sign in with your Path of Exile account to save filters to your account, use them on any device, and keep them on your Path of Exile account (PC, Xbox and PlayStation)." }),
      h("p", { class: "muted small", text: "Your filter is already saved in this browser, and you can download it any time." }));
    modal("Save to your account", box, [h("a", { class: "btn primary", href: "/oauth/start?flow=web", text: "Sign in" })]);
    return;
  }
  const acct = accountFilters?.find((f) => f.id === S.doc.id);
  const sync = h("input", { type: "checkbox", checked: acct?.synced ?? true });
  const box = h("div", {},
    h("p", { text: `Save “${S.doc.name}” to your account.` }),
    h("label", { class: "tiny" }, sync, " Keep it on my Path of Exile account, updated automatically when NeverSink or I change it"),
    h("p", { class: "muted small", text: "In game: Options → Game → Item filter, then pick it by its name." }));
  const m = modal("Save to your account", box, [h("button", { class: "primary", text: "Save", onclick: async () => {
    try {
      await api(`/api/custom-filters/${S.doc.id}`, { method: "PUT", body: { name: S.doc.name, recipe: S.doc.recipe, sync: (sync as HTMLInputElement).checked } });
      await loadAccountFilters();
      status();
      m.close();
      toast((sync as HTMLInputElement).checked ? "Saved. It's on its way to your Path of Exile account." : "Saved to your account.");
    } catch (e) {
      toast((e as Error).message, true);
    }
  } })]);
}

function shell(): void {
  const tabs = $("#tabs");
  clear(tabs, ...TABS.map(([t, label]) => h("a", { href: `#${t}`, data: { tab: t }, text: label })));
  const bar = $("#actionbar");
  clear(bar,
    h("div", { class: "doc" }, h("b", { id: "doc-name" }), h("span", { id: "doc-info", class: "muted small" })),
    h("div", { class: "acts" },
      h("button", { id: "undo", text: "↶", title: "Undo (Ctrl+Z)", onclick: undo }),
      h("button", { id: "redo", text: "↷", title: "Redo (Ctrl+Y)", onclick: redo }),
      h("button", { text: "Copy", title: "Copy the filter text", onclick: () => navigator.clipboard?.writeText(S.out.text).then(() => toast("Filter copied")) }),
      h("button", { text: "Share link", onclick: () => shareLink() }),
      h("button", { text: "Publish", title: "Share it in the Gallery", onclick: publishDialog }),
      h("button", { class: "save", text: S.me ? "Save to account" : "Save / sync", onclick: saveDialog }),
      h("button", { class: "primary", text: "Download .filter", onclick: () => { download(fileName(), S.out.text); toast("Put it in Documents/My Games/Path of Exile 2, then pick it in game"); } })));
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches("input, textarea")) return;
    if (e.key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
    if (e.key === "y" || (e.key === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
  });
}

async function boot(): Promise<void> {
  const view = $("#view");
  try {
    const [catalog, me] = await Promise.all([
      api<Catalog>("/api/catalog"),
      api<Me>("/api/me").catch(() => null),
    ]);
    S.catalog = catalog;
    S.me = me;
    if (!catalog.filters.length) throw new Error("NeverSink's filters are still loading on the server. Try again in a minute.");
    const f = /[#&]f=([\w-]+)/.exec(location.hash)?.[1];
    if (f) {
      const shared = await decodeRecipe(f);
      S.doc = { id: newId(), name: String(shared.name || "Shared filter").slice(0, 64), recipe: shared.recipe };
      history.replaceState(null, "", "#tiers");
      toast("Opened the shared filter as your own copy");
    } else {
      S.doc = currentLocal() ?? { id: newId(), name: "My filter", recipe: blankRecipe(2, "NORMAL") };
    }
    shell();
    await commit(true);
    await loadAccountFilters();
    status();
    onChange(() => { status(); render(); });
    window.addEventListener("hashchange", render);
    render();
    checkFollowUpdate();
  } catch (e) {
    clear(view, h("div", { class: "panel" }, h("h2", { text: "The editor couldn't start" }), h("p", { text: (e as Error).message })));
  }
}

boot();
