/**
 * Advanced: for experienced players and filter authors (most players won't need it).
 *  - My modules: save parts of your changes (tier moves, looks, rules, global edits) under a name,
 *    and add them to any other filter. Kept in this browser.
 *  - Filter structure: NeverSink's sections and sub-sections, with how many rules show and hide.
 *  - Test a .filter file: syntax check, which NeverSink filter it's built on and what it changes.
 */
import { sectionOf } from "../../filter/layout";
import { parse, type Block } from "../../filter/parse";
import { mergeModule, type Recipe } from "../../filter/recipe";
import { detectBase } from "../../filter/diff";
import { summaryFromText } from "../../filter/summary";
import { validate } from "../../filter/validate";
import { clear, h, toast } from "../dom";
import { api, change, S } from "../state";
import { sectionTitle } from "../ui";
import { showLine } from "./output";

const LS = "poe2f.modules";
type Part = "tiers" | "styles" | "mods" | "rules" | "global";
const PARTS: [Part, string][] = [["tiers", "Tier moves"], ["styles", "Label looks"], ["mods", "Mod lists"], ["rules", "Custom rules"], ["global", "Global edits"]];
export interface Module { id: string; name: string; at: number; recipe: Partial<Recipe> }

export const modules = (): Module[] => { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch { return []; } };
const saveModules = (list: Module[]) => localStorage.setItem(LS, JSON.stringify(list));


let picked: Record<Part, boolean> = { tiers: true, styles: true, mods: true, rules: true, global: true };
let tested: { name: string; problems: ReturnType<typeof validate>; rules: number; base: { level: number; style: string } | null; summary: { area: string; change: string }[] | null } | null = null;

function modulesPanel(root: HTMLElement): HTMLElement {
  const r = S.doc.recipe;
  const has = (p: Part) => (p === "rules" ? !!r.rules?.length : p === "global" ? !!r.global : !!(r[p] && Object.keys(r[p]!).length));
  const name = h("input", { class: "wide-input", placeholder: "e.g. My currency looks", maxLength: 40 }) as HTMLInputElement;
  const list = modules();
  return h("div", { class: "panel adv-modules" },
    h("p", { class: "muted", text: "A module is a set of changes you can add to any filter: keep the same currency looks or rules across all your filters. Saved in this browser." }),
    h("div", { class: "chk-row" }, ...PARTS.map(([p, label]) => h("label", { class: "chk" + (has(p) ? "" : " dim") },
      h("input", { type: "checkbox", checked: picked[p] && has(p), disabled: !has(p), onchange: (e: Event) => { picked = { ...picked, [p]: (e.target as HTMLInputElement).checked }; } }), h("span", { text: label })))),
    h("div", { class: "row" }, name,
      h("button", { class: "primary", text: "Save as a module", onclick: () => {
        const n = name.value.replace(/[^\x20-\x7E]/g, "").trim();
        if (!n) { toast("Give the module a name", true); return; }
        const rec: Partial<Recipe> = {};
        for (const [p] of PARTS) if (picked[p] && has(p)) (rec as Record<string, unknown>)[p] = JSON.parse(JSON.stringify(r[p]));
        if (!Object.keys(rec).length) { toast("This filter has no changes to save yet", true); return; }
        saveModules([{ id: Math.random().toString(36).slice(2, 10), name: n, at: Math.floor(Date.now() / 1000), recipe: rec }, ...list].slice(0, 50));
        toast(`Saved module “${n}”`);
        renderAdvanced(root);
      } })),
    list.length
      ? h("table", { class: "list" }, ...list.map((m) => h("tr", {},
          h("td", {}, h("b", { text: m.name }), h("div", { class: "muted small", text: PARTS.filter(([p]) => m.recipe[p]).map(([, l]) => l).join(", ") })),
          h("td", { class: "muted small", text: new Date(m.at * 1000).toLocaleDateString() }),
          h("td", {},
            h("button", { text: "Add to this filter", onclick: () => { change((x) => mergeModule(x, m.recipe)); toast(`Added “${m.name}”`); } }),
            h("button", { text: "Publish", title: "Share it with everyone (needs your publisher profile)", onclick: () => {
              localStorage.setItem("poe2f.publish.module", JSON.stringify({ id: m.id, name: m.name, recipe: { v: 1, base: S.doc.recipe.base, ...m.recipe } }));
              location.href = "/publish?module=1";
            } }),
            h("button", { class: "danger", text: "Delete", onclick: () => { if (confirm(`Delete the module “${m.name}”?`)) { saveModules(list.filter((x) => x.id !== m.id)); renderAdvanced(root); } } })))))
      : h("p", { class: "muted", text: "No modules yet." }));
}

let community: { id: string; name: string; author: string; authorTag: string | null; description: string; downloads: number; diffSummary: { area: string; change: string }[] }[] | "loading" | "error" | null = null;

/** Modules other players published: add one to this filter in a click. */
function communityPanel(root: HTMLElement): HTMLElement {
  if (community === null) {
    community = "loading";
    api<{ items: typeof community }>("/api/filters?kind=module&sort=top")
      .then((r) => { community = r.items as never; })
      .catch(() => { community = "error"; })
      .finally(() => { if (root.isConnected) renderAdvanced(root); });
  }
  if (community === "loading") return h("p", { class: "muted", text: "Loading shared modules…" });
  if (community === "error") return h("p", { class: "muted", text: "Couldn't load shared modules. Try again later." });
  if (!community.length) return h("p", { class: "muted", text: "No shared modules yet. Publish one of yours above to be the first." });
  return h("div", { class: "panel" }, h("table", { class: "list" }, ...community.map((m) => h("tr", {},
    h("td", {}, h("a", { href: `/f/${m.id}`, text: m.name }), h("div", { class: "muted small", text: `by ${m.author}${m.authorTag ? ` #${m.authorTag}` : ""} · ${m.downloads} downloads` }),
      h("div", { class: "muted small", text: m.diffSummary.slice(0, 2).map((d) => `${d.area}: ${d.change}`).join(" · ") })),
    h("td", {}, h("button", { class: "primary", text: "Add to this filter", onclick: async () => {
      try {
        const d = await api<{ recipe: Partial<Recipe> | null }>(`/api/filters/${m.id}`);
        if (!d.recipe) throw new Error("This module has no changes to add");
        const { v: _v, base: _b, ...parts } = d.recipe as Recipe;
        change((x) => mergeModule(x, parts));
        toast(`Added “${m.name}”`);
      } catch (e) { toast((e as Error).message, true); }
    } }))))));
}

function structurePanel(): HTMLElement {
  const rows: { title: string; level: 1 | 2; at: number; shown: number; hidden: number }[] = [];
  S.out.nodes.forEach((n, i) => {
    if (n.kind === "raw") {
      const m = sectionOf(n.text);
      // NeverSink's table of contents lists the same titles: only count real section starts
      // (his sit between bars; ours have their own markers and appear once).
      const ours = /^#::|^#\s+-- /.test(n.text);
      if (m && (ours || (S.out.nodes[i + 1]?.kind === "raw" && /^#[=-]{5,}/.test((S.out.nodes[i + 1] as { text: string }).text)))) {
        rows.push({ title: m.title, level: m.level, at: i, shown: 0, hidden: 0 });
      }
      return;
    }
    const cur = rows[rows.length - 1];
    if (cur && !(n as Block).disabled) (n as Block).action === "Hide" ? cur.hidden++ : cur.shown++;
  });
  if (!rows.length) return h("p", { class: "muted", text: "Loading the filter…" });
  return h("div", { class: "panel adv-structure" },
    h("table", { class: "list" }, ...rows.map((r) => h("tr", { class: r.level === 1 ? "lvl1" : "lvl2" },
      h("td", {}, h("button", { class: "link", text: r.title, onclick: () => showLine(S.out.lineOf[r.at]) })),
      h("td", { class: "muted small", text: `${r.shown} shown · ${r.hidden} hidden` })))));
}

function testPanel(root: HTMLElement): HTMLElement {
  const file = h("input", { type: "file", class: "hidden-file", accept: ".filter,text/plain", onchange: async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    if (f.size > 3_000_000) { toast("That file is too big for a filter (3 MB max)", true); return; }
    const text = await f.text();
    const base = detectBase(text);
    const sameBase = base && base.level === S.doc.recipe.base.level && base.style === S.doc.recipe.base.style;
    tested = {
      name: f.name,
      problems: validate(text),
      rules: parse(text).filter((n) => n.kind === "block").length,
      base,
      summary: sameBase ? summaryFromText(S.baseText, text) : null,
    };
    renderAdvanced(root);
  } });
  const t = tested;
  const errors = t?.problems.filter((p) => p.level === "error") ?? [];
  return h("div", { class: "panel adv-test" },
    h("p", { class: "muted", text: "Pick a .filter file from your computer (for example from Documents › My Games › Path of Exile 2). It's checked here in your browser; nothing is uploaded." }),
    file,
    h("div", { class: "row" }, h("button", { class: "primary", text: t ? "Test another file" : "Choose a .filter file", onclick: () => file.click() })),
    t ? h("div", {},
      h("h3", { text: t.name }),
      h("p", { class: errors.length ? "bad" : "ok", text: errors.length ? `${errors.length} problem(s): the game may refuse this filter.` : `✓ No syntax problems · ${t.rules} rules` }),
      errors.length ? h("ul", {}, ...errors.slice(0, 20).map((p) => h("li", { text: `Line ${p.line}: ${p.message}` }))) : null,
      h("p", { text: t.base ? `Strictness ${t.base.level}${t.base.style !== "NORMAL" ? `, style ${t.base.style}` : ""}.` : "No strictness found in its header (or the header was removed)." }),
      t.summary
        ? t.summary.length
          ? h("div", {}, h("p", { class: "muted", text: "Compared with the filter this editor starts from:" }), h("ul", {}, ...t.summary.slice(0, 30).map((d) => h("li", { text: `${d.area}: ${d.change}` }))))
          : h("p", { class: "muted", text: "Same rules as the filter this editor starts from." })
        : t.base ? h("p", { class: "muted", text: "To see what it changes, set the same strictness and style on the Setup tab, then test it again." }) : null)
    : null);
}

export function renderAdvanced(root: HTMLElement): void {
  clear(root, h("div", { class: "advanced" },
    h("div", { class: "banner", text: "For experienced players and filter authors. Most players never need this tab." }),
    sectionTitle("My modules", "Reusable sets of your changes."),
    modulesPanel(root),
    sectionTitle("Community modules", "Modules other players shared. Adding one puts its changes on top of yours."),
    communityPanel(root),
    sectionTitle("Test a .filter file", "Check any filter file: syntax, what it's built on, and what it changes."),
    testPanel(root),
    sectionTitle("Filter structure", "Every section of your filter, with how many rules show and hide items. Click one to see it in the Filter Output."),
    structurePanel(),
  ));
}
