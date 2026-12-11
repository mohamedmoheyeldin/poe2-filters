/**
 * Filter details: the name (the file and the filter in game) plus the header's version, co-author
 * and description. Shown where players save and export: the "Save to your game" step, the Export
 * and import box, and a dialog from the Active filter card and the Export menu.
 */
import { h, modal } from "../dom";
import { DEFAULT_FILTER_VERSION, type FilterMeta } from "../../filter/header";
import { change, commit, S } from "../state";

const clean = (raw: string, max: number) => raw.replace(/[^\x20-\x7E]/g, "").trim().slice(0, max);

function setName(raw: string): string {
  const v = clean(raw, 64) || "My filter";
  if (v !== S.doc.name) { S.doc.name = v; void commit(); }
  return v;
}

/** One header detail (printable text only); empty removes it. */
function setMeta(key: keyof FilterMeta, raw: string, max: number): string {
  const v = clean(raw, max);
  if (v === (S.doc.recipe.meta?.[key] ?? "")) return v;
  if (key === "version" && !S.doc.recipe.meta?.version && v === DEFAULT_FILTER_VERSION) return v;
  change((r) => {
    const m = { ...(r.meta ?? {}) };
    if (v) m[key] = v;
    else delete m[key];
    if (Object.keys(m).length) r.meta = m;
    else delete r.meta;
  });
  return v;
}

let scopes = 0;
/** Kept open across re-renders once the player opens it. */
let moreOpen = false;

/**
 * The fields. `compact` shows the name first and folds the rest under "More details".
 * Saving re-renders the page, so the field the player moved to gets its focus back.
 */
export function filterDetails(compact = false): HTMLElement {
  const scope = `fd${++scopes}`;
  const field = (key: string, label: string, value: string, max: number, placeholder: string, save: (v: string) => string, hint?: string) => {
    const input = h("input", { class: "wide-input", value, maxLength: max, placeholder, attrs: { "data-detail": key },
      onblur: (e: FocusEvent) => {
        const next = (e.relatedTarget as HTMLElement | null)?.getAttribute?.("data-detail");
        const inScope = !!(e.relatedTarget as HTMLElement | null)?.closest?.(`[data-details="${scope}"]`);
        input.value = save(input.value);
        if (next && inScope && !input.isConnected) queueMicrotask(() => refocus(next));
      },
      onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter") input.blur(); } });
    return h("label", { class: "field" }, h("span", { text: label }), input, hint ? h("small", { class: "muted", text: hint }) : null);
  };
  const meta = S.doc.recipe.meta;
  const name = field("name", "Filter name", S.doc.name, 64, "My filter", setName, "The name of the file, and the name you pick in game.");
  const rest = [
    field("coauthor", "Your name (optional)", meta?.coauthor ?? "", 40, "Your player name", (v) => setMeta("coauthor", v, 40), "Written in the file as co-author."),
    field("version", "Version", meta?.version ?? DEFAULT_FILTER_VERSION, 20, DEFAULT_FILTER_VERSION, (v) => setMeta("version", v, 20) || DEFAULT_FILTER_VERSION, "Change it whenever you like."),
    field("description", "Description (optional)", meta?.description ?? "", 200, "What this filter is for", (v) => setMeta("description", v, 200)),
  ];
  const box = h("div", { class: `details-form${compact ? " compact" : ""}`, attrs: { "data-details": scope } });
  if (compact) {
    const more = h("details", { class: "details-more", open: moreOpen, ontoggle: () => { moreOpen = more.open; } },
      h("summary", { text: "More details: your name, version, description" }),
      h("div", { class: "details-grid" }, ...rest));
    box.append(name, more);
  } else {
    box.append(h("div", { class: "details-grid" }, name, ...rest));
  }
  return box;
}

/** After a re-render the form is new: focus the same field in the first form on the page. */
function refocus(key: string): void {
  const el = document.querySelector<HTMLInputElement>(`#view [data-detail="${key}"]`);
  if (!el) return;
  const more = el.closest("details");
  if (more) more.open = true;
  el.focus();
  el.select();
}

/** The same fields in a dialog (Active filter card › Rename, Export › Name and details). */
export function detailsDialog(): void {
  const body = h("div", { class: "stack" },
    h("p", { class: "muted", text: "Shown at the top of your filter file. PoE2 Filters is the author and you're the co-author." }),
    filterDetails());
  const m = modal("Name and details", body);
  m.el.querySelector<HTMLInputElement>('[data-detail="name"]')?.select();
}
