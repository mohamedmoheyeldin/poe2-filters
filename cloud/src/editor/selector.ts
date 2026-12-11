/**
 * "Your filters" dialog (Active filter card › Change): the player's saved filters.
 */
import { ago, clear, h, modal } from "./dom";
import { api, baseLabel, blankRecipe, changeCount, library, newId, removeLocal, S } from "./state";
import { accountFilters, openDoc, type AccountFilter } from "./views/start";
import { importDialog } from "./views/start";

export type SelectorTab = "mine";
let current: { close: () => void; el: HTMLElement } | null = null;

export function openSelector(_tab: SelectorTab = "mine"): void {
  current?.close();
  const body = h("div", { class: "selector" });
  const content = h("div", { class: "sel-body" });
  body.append(content);
  const show = () => mine(content, show);
  show();
  current = modal("Your filters", body);
  current.el.querySelector(".modal")?.classList.add("wide", "sel-modal");
}

export function closeSelector(): void {
  current?.close();
  current = null;
}

/** Where a saved filter lives, in words a player understands. */
function whereSaved(inBrowser: boolean, acct?: AccountFilter): string {
  if (!acct) return "Saved in this browser";
  const where = acct.synced ? "your Path of Exile account" : "your poe2filters account";
  return inBrowser ? `Saved in this browser and on ${where}` : `On ${where} only`;
}

function mine(root: HTMLElement, again: () => void) {
  const lib = Object.values(library()).sort((a, b) => b.updated - a.updated);
  const onAccount = new Map((accountFilters() ?? []).map((f) => [f.id, f]));
  const row = (d: { id: string; name: string; recipe: typeof S.doc.recipe; updated: number }, inBrowser: boolean, acct?: AccountFilter) => {
    const active = d.id === S.doc.id;
    const n = changeCount(d.recipe);
    return h("div", { class: `sel-row${active ? " on" : ""}` },
      h("div", { class: "sel-name" },
        h("b", { text: d.name }),
        active ? h("span", { class: "sel-badge", text: "Open now" }) : null),
      h("div", { class: "sel-meta" },
        h("span", { text: `Starts from ${baseLabel(d.recipe)}` }),
        h("span", { text: `${n ? `${n} change${n === 1 ? "" : "s"} of yours` : "No changes yet"} · edited ${ago(d.updated)}` }),
        h("span", { class: "sel-where", text: whereSaved(inBrowser, acct) })),
      h("div", { class: "sel-acts" },
        active ? null : h("button", { class: "primary", text: "Open", title: "Edit this filter instead", onclick: () => { openDoc({ id: d.id, name: d.name, recipe: d.recipe }); closeSelector(); } }),
        h("button", { text: "Duplicate", title: "Make a copy to try things without touching this one", onclick: () => { openDoc({ id: newId(), name: `${d.name} copy`.slice(0, 64), recipe: JSON.parse(JSON.stringify(d.recipe)) }); closeSelector(); } }),
        active
          ? h("span", { class: "sel-note", text: "Open another filter to delete this one" })
          : h("button", { class: "danger", text: "Delete", onclick: async () => {
            if (!confirm(`Delete “${d.name}”?${acct ? " It's also removed from your account here; a copy already on your Path of Exile account stays there." : ""}`)) return;
            removeLocal(d.id);
            if (acct) await api(`/api/custom-filters/${d.id}`, { method: "DELETE" }).catch(() => {});
            again();
          } })));
  };
  const local = lib.map((d) => row(d, true, onAccount.get(d.id)));
  const remoteOnly = (accountFilters() ?? []).filter((f) => !lib.some((d) => d.id === f.id)).map((f) => row({ id: f.id, name: f.name, recipe: f.recipe, updated: f.updated_at }, false, f));
  clear(root,
    h("p", { class: "sel-intro", text: "Every filter you make is kept here, in this browser. The one marked “Open now” is the one you're editing and the one that gets saved to your game. Open another to switch, or duplicate one to try ideas safely." }),
    ...local,
    remoteOnly.length ? h("h3", { class: "sel-sub", text: "On your account, not in this browser yet" }) : null,
    ...remoteOnly,
    h("div", { class: "sel-new" },
      h("div", { class: "sel-new-item" },
        h("button", { class: "primary", text: "New filter", onclick: () => { openDoc({ id: newId(), name: "My filter", recipe: blankRecipe(S.doc.recipe.base.level, S.doc.recipe.base.style) }); closeSelector(); } }),
        h("span", { text: "Starts from the site's filter at your strictness. Change anything." })),
      h("div", { class: "sel-new-item" },
        h("button", { text: "New skin", onclick: () => { openDoc({ id: newId(), name: "My skin", recipe: blankRecipe(S.doc.recipe.base.level, S.doc.recipe.base.style) }); closeSelector(); location.hash = "#cosmetic"; } }),
        h("span", { text: "Looks only: colors, sizes, sounds and icons. Share it so others can put it on their filter." })),
      h("div", { class: "sel-new-item" },
        h("button", { text: "Import…", onclick: () => { closeSelector(); importDialog(); } }),
        h("span", { text: "Bring in a .filter file, a share link or a backup." }))),
    S.me || !S.poeSync ? null : h("p", { class: "muted" }, h("a", { href: "/oauth/start?flow=web", text: "Log in" }), " with your Path of Exile account to keep your filters online and on your account."));
}
