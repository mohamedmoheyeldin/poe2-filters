/**
 * Filter selector (top right: "Active filter … (Change)"): My Filters, Followed Filters,
 * Skin Gallery and Filter Gallery in one dialog.
 */
import { ago, clear, h, modal, toast } from "./dom";
import { api, baseLabel, blankRecipe, changeCount, followed, library, newId, removeLocal, S, setFollowed } from "./state";
import { accountFilters, openDoc, type AccountFilter } from "./views/start";
import { renderGalleryInto, setGalleryKind } from "./views/gallery";
import { importDialog } from "./views/start";

export type SelectorTab = "mine" | "followed" | "skins" | "filters";
let current: { close: () => void; el: HTMLElement } | null = null;

export function openSelector(tab: SelectorTab = "mine", openId?: string): void {
  current?.close();
  const body = h("div", { class: "selector" });
  const tabs = h("div", { class: "sel-tabs" });
  const content = h("div", { class: "sel-body" });
  body.append(tabs, content);
  const show = (t: SelectorTab) => {
    clear(tabs, ...([["mine", "My Filters"], ["followed", `Followed Filters (${followed().length}/5)`], ["skins", "Skin Gallery"], ["filters", "Filter Gallery"]] as [SelectorTab, string][]).map(([k, label]) =>
      h("button", { class: k === t ? "on" : "", text: label, onclick: () => show(k) })));
    if (t === "mine") mine(content, () => show("mine"));
    else if (t === "followed") follows(content, () => show("followed"));
    else {
      setGalleryKind(t === "skins" ? "skin" : "filter");
      renderGalleryInto(content, openId);
      openId = undefined;
    }
  };
  show(tab);
  current = modal("Filters", body);
  current.el.querySelector(".modal")?.classList.add("wide");
}

export function closeSelector(): void {
  current?.close();
  current = null;
}

function mine(root: HTMLElement, again: () => void) {
  const lib = Object.values(library()).sort((a, b) => b.updated - a.updated);
  const onAccount = new Map((accountFilters ?? []).map((f) => [f.id, f]));
  const row = (d: { id: string; name: string; recipe: typeof S.doc.recipe; updated: number }, acct?: AccountFilter) =>
    h("div", { class: `sel-row${d.id === S.doc.id ? " on" : ""}` },
      h("div", { class: "sel-name" }, h("b", { text: d.name }), d.id === S.doc.id ? h("span", { class: "tag", text: "Active" }) : null),
      h("div", { class: "sel-meta" },
        h("span", { text: `Based on: ${baseLabel(d.recipe)}` }),
        h("span", { text: `Changes: ${changeCount(d.recipe)} · Updated: ${ago(d.updated)}` }),
        h("span", { text: `Account: ${acct ? (acct.synced ? "Yes, kept on your PoE account" : "Saved") : "No"}` })),
      h("div", { class: "sel-acts" },
        d.id === S.doc.id ? null : h("button", { text: "Open", onclick: () => { openDoc({ id: d.id, name: d.name, recipe: d.recipe }); closeSelector(); } }),
        h("button", { text: "Duplicate", onclick: () => { openDoc({ id: newId(), name: `${d.name} copy`.slice(0, 64), recipe: JSON.parse(JSON.stringify(d.recipe)) }); closeSelector(); } }),
        h("button", { class: "danger", text: "Delete", disabled: d.id === S.doc.id, onclick: async () => {
          if (!confirm(`Delete “${d.name}”?${acct ? " It's also removed from your account here; a copy already on your Path of Exile account stays there." : ""}`)) return;
          removeLocal(d.id);
          if (acct) await api(`/api/custom-filters/${d.id}`, { method: "DELETE" }).catch(() => {});
          again();
        } })));
  const local = lib.map((d) => row(d, onAccount.get(d.id)));
  const remoteOnly = (accountFilters ?? []).filter((f) => !lib.some((d) => d.id === f.id)).map((f) => row({ id: f.id, name: f.name, recipe: f.recipe, updated: f.updated_at }, f));
  clear(root,
    h("h3", { text: "My filters" }),
    ...local,
    remoteOnly.length ? h("h3", { text: "On your account (not in this browser yet)" }) : null,
    ...remoteOnly,
    h("div", { class: "row" },
      h("button", { class: "primary", text: "Create new filter", onclick: () => { openDoc({ id: newId(), name: "My filter", recipe: blankRecipe(S.doc.recipe.base.level, S.doc.recipe.base.style) }); closeSelector(); } }),
      h("button", { text: "Create new skin", title: "A filter where you only change looks; share it as a skin", onclick: () => { openDoc({ id: newId(), name: "My skin", recipe: blankRecipe(S.doc.recipe.base.level, S.doc.recipe.base.style) }); closeSelector(); location.hash = "#cosmetic"; } }),
      h("button", { text: "Import…", onclick: () => { closeSelector(); importDialog(); } })),
    S.me || !S.poeSync ? null : h("p", { class: "muted" }, h("a", { href: "/oauth/start?flow=web", text: "Log in" }), " with your Path of Exile account to keep your filters online and on your account."));
}

function follows(root: HTMLElement, again: () => void) {
  const list = followed();
  clear(root,
    h("h3", { text: "Followed filters" }),
    h("p", { class: "muted", text: "Filters and skins shared by others that you follow (up to 5). When the author updates one, you're offered the update." }),
    list.length ? null : h("p", { class: "muted", text: "You don't follow any filters yet. Follow one from the galleries." }),
    ...list.map((f) =>
      h("div", { class: "sel-row" },
        h("div", { class: "sel-name" }, h("b", { text: f.name }), h("span", { class: "tag", text: f.kind })),
        h("div", { class: "sel-meta" }, h("span", { text: `Version ${f.version}` })),
        h("div", { class: "sel-acts" },
          h("button", { text: "Open", onclick: () => { closeSelector(); location.hash = `#gallery/${f.id}`; } }),
          h("button", { text: "Unfollow", onclick: () => { setFollowed(followed().filter((x) => x.id !== f.id)); toast("Unfollowed"); again(); } })))));
}
