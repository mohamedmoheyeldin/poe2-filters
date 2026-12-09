/** Start: pick the NeverSink base (strictness + style), manage my filters, import and export. */
import { ago, clear, h, modal, toast } from "../dom";
import { exportBackup, exportFilterSettings, isBackup, pickBackup, restoreBackup } from "../backup";
import { detectBase, diffToRecipe } from "../../filter/diff";
import { isOriginalLook } from "../../filter/template";
import { api, baseLabel, blankRecipe, change, changeCount, commit, decodeRecipe, followed, library, newId, removeLocal, S, setFollowed, type Doc } from "../state";

const LEVEL_NOTES: Record<number, string> = {
  0: "Shows almost everything. For the campaign and new characters.",
  1: "Hides the clutter. A good start for most players.",
  2: "Early maps: hides more low-value items.",
  3: "Mid endgame: only items worth picking up.",
  4: "Late endgame: valuable items only.",
  5: "Very late endgame: just the best drops.",
  6: "Only the very best: for juiced maps and farming.",
};
const STYLE_NOTES: Record<string, string> = {
  NORMAL: "NeverSink's classic look",
  DARKMODE: "Dark labels, easy on the eyes",
  VAAL: "Blood red and gold",
  AURA: "Glowing, soft colors",
  COBALT: "Cool blue tones",
  CUSTOMSOUNDS: "Classic look with custom sounds",
  MYTHIC: "Rich, saturated colors",
  ZEN: "Calm and minimal",
};

export interface AccountFilter {
  id: string;
  name: string;
  recipe: Doc["recipe"];
  updated_at: number;
  synced: boolean;
}
export let accountFilters: AccountFilter[] | null = null;
export async function loadAccountFilters(): Promise<void> {
  if (!S.me) return;
  try {
    accountFilters = (await api<{ filters: AccountFilter[] }>("/api/custom-filters")).filters;
  } catch {
    accountFilters = null;
  }
}

export function openDoc(doc: Doc): void {
  S.doc = JSON.parse(JSON.stringify(doc));
  S.history = [];
  S.future = [];
  commit(true).then(() => (location.hash = "#tiers"));
}

export function renderStart(root: HTMLElement): void {
  const r = S.doc.recipe;
  const levels = [...new Map((S.catalog?.filters ?? []).map((f) => [f.level, f.strictness])).entries()].sort((a, b) => a[0] - b[0]);
  const styles = [...new Set((S.catalog?.filters ?? []).map((f) => f.style))].sort((a, b) => (a === "NORMAL" ? -1 : b === "NORMAL" ? 1 : a.localeCompare(b)));
  const nice = (s: string) => s.replace(/^\d+-/, "").toLowerCase().replace(/(^|-)(\w)/g, (_m, d, c) => `${d ? "-" : ""}${c.toUpperCase()}`);
  const styleName = (s: string) => (s === "CUSTOMSOUNDS" ? "Custom Sounds" : s === "DARKMODE" ? "Dark Mode" : s.charAt(0) + s.slice(1).toLowerCase());
  const lib = Object.values(library()).sort((a, b) => b.updated - a.updated);
  const follows = followed();

  const myFilter = h("section", { class: "panel" },
    h("h2", { text: "Your filter" }),
    h("label", { class: "field" }, h("span", { text: "Name (as it appears in game)" }),
      h("input", { value: S.doc.name, maxLength: 64, onchange: (e: Event) => { S.doc.name = (e.target as HTMLInputElement).value.replace(/[^\x20-\x7E]/g, "").slice(0, 64) || "My filter"; commit(); } })),
    h("p", { class: "muted small", text: `Based on ${baseLabel(r)} · ${changeCount(r)} change(s) of yours${S.doc.follows ? ` · follows “${S.doc.follows.name}”` : ""}` }),
    h("h3", { text: "1. How strict?" }),
    h("div", { class: "levels" }, ...levels.map(([lv, name]) =>
      h("button", { class: `level${lv === r.base.level ? " on" : ""}`, onclick: () => change((x) => { x.base = { ...x.base, level: lv }; }) },
        h("b", { text: `${lv} · ${nice(name)}` }), h("span", { text: LEVEL_NOTES[lv] ?? "" })))),
    h("h3", { text: "2. Which style?" }),
    h("div", { class: "style-tiles" }, ...styles.map((st) =>
      h("button", { class: `style-tile st-${st.toLowerCase()}${st === r.base.style ? " on" : ""}`, onclick: () => change((x) => { x.base = { ...x.base, style: st }; }) },
        h("b", { text: styleName(st) }), h("span", { text: STYLE_NOTES[st] ?? "" })))),
    h("p", { class: "muted small", text: "Changing strictness or style keeps all your changes: they're applied on top." }),
    h("div", { class: "row" },
      h("a", { class: "btn primary", href: "#tiers", text: "3. Customize →" }),
      h("button", { text: "New filter", onclick: () => openDoc({ id: newId(), name: "My filter", recipe: blankRecipe(r.base.level, r.base.style) }) }),
      h("button", { text: "Duplicate", onclick: () => openDoc({ ...S.doc, id: newId(), name: `${S.doc.name} copy`.slice(0, 64), follows: undefined, account: undefined }) })),
  );

  const mine = h("section", { class: "panel" },
    h("h2", { text: "My filters" }),
    h("p", { class: "muted small", text: "Saved in this browser automatically." + (!S.poeSync ? " Download them or save them straight into your game folder." : S.me ? " Save to your account to use them anywhere and keep them on your Path of Exile account." : " Sign in to save them to your account.") }),
    h("table", { class: "list" }, ...lib.map((d) =>
      h("tr", { class: d.id === S.doc.id ? "on" : "" },
        h("td", {}, h("b", { text: d.name }), h("div", { class: "muted small", text: `${baseLabel(d.recipe)} · ${changeCount(d.recipe)} changes · ${ago(d.updated)}` })),
        h("td", {}, d.id === S.doc.id ? h("span", { class: "muted", text: "open" }) : h("button", { text: "Open", onclick: () => openDoc(d) })),
        h("td", {}, h("button", { class: "danger", text: "Delete", disabled: d.id === S.doc.id, onclick: () => { if (confirm(`Delete “${d.name}” from this browser?`)) { removeLocal(d.id); renderStart(root); } } }))))),
    accountFilters?.length
      ? h("div", {}, h("h3", { text: "On your account" }),
          h("table", { class: "list" }, ...accountFilters.map((f) =>
            h("tr", {},
              h("td", {}, h("b", { text: f.name }), h("div", { class: "muted small", text: `${baseLabel(f.recipe)} · saved ${ago(f.updated_at)}${f.synced ? " · kept on your PoE account" : ""}` })),
              h("td", {}, h("button", { text: "Open", onclick: () => openDoc({ id: f.id, name: f.name, recipe: f.recipe, account: { synced: f.synced } }) })),
              h("td", {}, h("button", { class: "danger", text: "Delete", onclick: async () => {
                if (!confirm(`Delete “${f.name}” from your account? A copy already on your Path of Exile account stays there.`)) return;
                accountFilters = (await api<{ filters: AccountFilter[] }>(`/api/custom-filters/${f.id}`, { method: "DELETE" })).filters;
                renderStart(root);
              } }))))))
      : null,
  );

  const follow = h("section", { class: "panel" },
    h("h2", { text: `Followed filters (${follows.length})` }),
    h("p", { class: "muted small", text: "Filters and skins shared by other players that you follow. When the author updates them, you're offered the update here and when you open them." }),
    follows.length
      ? h("table", { class: "list" }, ...follows.map((f) =>
          h("tr", {},
            h("td", {}, h("b", { text: f.name }), h("span", { class: "muted small", text: ` ${f.kind} · version ${f.version}` })),
            h("td", {}, h("a", { class: "btn", href: `#gallery/${f.id}`, text: "Open" })),
            h("td", {}, h("button", { text: "Unfollow", onclick: () => { setFollowed(followed().filter((x) => x.id !== f.id)); renderStart(root); } })))))
      : h("p", { class: "muted", text: "You don't follow any filters yet. Find some in the Gallery." }),
    h("a", { class: "btn", href: "#gallery", text: "Open the Gallery" }));

  const io = h("section", { class: "panel" },
    h("h2", { text: "Import and export" }),
    h("div", { class: "row" },
      h("button", { text: "Import a filter", onclick: () => importDialog() }),
      h("button", { text: "Export settings (.json)", onclick: exportFilterSettings }),
      h("button", { text: "Back up everything", onclick: exportBackup }),
      h("button", { text: "Restore a backup", onclick: pickBackup })));

  const rel = S.catalog?.release;
  const notes = rel?.changes?.length && !isOriginalLook(S.doc.recipe.look)
    ? h("section", { class: "panel" }, h("h2", { text: `What's new from NeverSink${rel.version ? ` (${rel.version})` : ""}` }),
        h("p", { class: "muted small", text: rel.committed_at ? `Released ${ago(rel.committed_at)}. Your changes are already applied to it.` : "" }),
        ...rel.changes.slice(0, 3).map((c) => h("div", {}, h("h3", { text: c.title }), h("ul", {}, ...c.lines.slice(0, 8).map((l) => h("li", { text: l }))))))
    : null;

  clear(root, h("div", { class: "start" }, h("div", { class: "col" }, myFilter, io), h("div", { class: "col" }, mine, follow, notes)));
}

export function importDialog(prefill = ""): void {
  const input = h("textarea", { rows: 5, value: prefill, placeholder: "Paste a share link or code, a whole .filter file, or a .json export here" });
  const file = h("input", { type: "file", accept: ".filter,.json,application/json,text/plain", class: "hidden-file" });
  const go = async (text: string) => {
    try {
      if (/^(Show|Hide|Minimal)\b/m.test(text)) return await importFilterText(text);
      const code = /[#&]f=([\w-]+)/.exec(text)?.[1] ?? text.trim();
      const data = code.startsWith("{") ? JSON.parse(code) : await decodeRecipe(code);
      if (isBackup(data)) {
        document.querySelector(".modal-wrap")?.remove();
        return restoreBackup(data);
      }
      if (!data?.recipe?.base) throw new Error("bad");
      openDoc({ id: newId(), name: String(data.name || "Imported filter").slice(0, 64), recipe: data.recipe });
      document.querySelector(".modal-wrap")?.remove();
      toast("Imported as a new filter");
    } catch {
      toast("That isn't a share code, a .filter file or a PoE2 Filters export", true);
    }
  };
  file.addEventListener("change", async () => file.files?.[0] && go(await file.files[0].text()));
  const drop = h("button", { class: "io-drop", onclick: () => file.click() },
    h("b", { text: "Choose a file" }),
    h("span", { text: "or drop it here: a .filter file, or a .json you exported" }));
  for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", async (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    const f = (e as DragEvent).dataTransfer?.files?.[0];
    if (f) go(await f.text());
  });
  const box = h("div", { class: "stack" },
    h("p", { class: "muted", text: "It opens as a new filter, so the one you have open stays as it is. Works with .filter files made here, files made from NeverSink's filter (also from another tool or another site), share links, and exports from this editor, including a full backup." }),
    drop, file,
    h("label", { class: "field" }, h("span", { text: "Or paste it" }), input));
  modal("Import a filter", box, [h("button", { class: "primary", text: "Import", onclick: () => go((input as HTMLTextAreaElement).value) })]);
}

/** A .filter built on NeverSink -> a new editable filter (tier moves, looks, extra rules). */
async function importFilterText(text: string): Promise<void> {
  const base = detectBase(text);
  if (!base) throw new Error("This file's header doesn't say which filter it started from, so it can't be compared");
  const res = await fetch(`/api/editor/base?level=${base.level}&style=${base.style}`, { credentials: "same-origin" });
  if (!res.ok) throw new Error("Couldn't load the filter it's based on");
  const { recipe, notes } = diffToRecipe(await res.text(), text, base);
  openDoc({ id: newId(), name: "Imported filter", recipe });
  document.querySelector(".modal-wrap")?.remove();
  toast(`Imported: ${changeCount(recipe)} change(s) found. ${notes.join(" ")}`);
}
