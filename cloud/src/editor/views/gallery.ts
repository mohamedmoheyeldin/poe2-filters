/**
 * Galleries inside the editor (Filter selector → Skin Gallery / Filter Gallery): community filters
 * and skins from /api/filters. Use one, follow one, or publish yours (the /publish page).
 */
import { mergeModule, type Recipe } from "../../filter/recipe";
import { ago, clear, h, modal, toast } from "../dom";
import { api, change, followed, newId, S, setFollowed, snapshot } from "../state";
import { openDoc } from "./start";

interface Card {
  id: string;
  kind: "filter" | "skin" | "module";
  name: string;
  description: string;
  author: string;
  version: string;
  downloads: number;
  rating: number | null;
  ratingCount: number;
  updatedAt: number;
  diffSummary: { area: string; change: string }[];
}
interface Detail extends Card {
  recipe: Recipe | null;
  /** Published with the publisher key saved in this browser. */
  owned?: boolean;
}

let kind: "filter" | "skin" = "filter";
let sort = "top";
let q = "";
let items: Card[] | null = null;
let loading = false;

/** "1.10.0" > "1.9.3" */
export function newerVersion(a: string, b: string): boolean {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

async function load(root: HTMLElement, embedded: boolean) {
  loading = true;
  try {
    items = (await api<{ items: Card[] }>(`/api/filters?kind=${kind}&sort=${sort}&q=${encodeURIComponent(q)}`)).items;
  } catch (e) {
    items = [];
    toast((e as Error).message, true);
  }
  loading = false;
  renderGallery(root, undefined, embedded);
}

export async function useShared(id: string, follow: boolean): Promise<void> {
  const s = await api<Detail>(`/api/filters/${id}`);
  document.querySelectorAll(".modal-wrap").forEach((m) => m.remove());
  if (!s.recipe) {
    toast("This filter was uploaded as a file, so it can be downloaded but not customized here.", true);
    return;
  }
  if (follow) setFollowed([{ id: s.id, name: s.name, kind: s.kind, version: s.version }, ...followed().filter((f) => f.id !== s.id)]);
  if (s.kind === "module") {
    const { v: _v, base: _b, ...parts } = s.recipe;
    change((r) => mergeModule(r, parts));
    toast(`Module “${s.name}” added to your filter`);
    return;
  }
  if (s.kind === "skin") {
    change((r) => { r.styles = { ...(r.styles ?? {}), ...(s.recipe!.styles ?? {}) }; });
    if (follow) S.doc.follows = { id: s.id, version: s.version, name: s.name };
    toast(`Skin “${s.name}” applied to your filter`);
  } else if (s.owned && !follow) {
    // Your own filter: editing it and pressing Publish makes a new version of it.
    openDoc({ id: newId(), name: `${s.name}`.replace(/[^\x20-\x7E]/g, "").slice(0, 64) || "My filter", recipe: s.recipe, publishedId: s.id });
    toast(`Opened your filter “${s.name}”. Publish to release a new version.`);
  } else {
    openDoc({ id: newId(), name: `${s.name}`.replace(/[^\x20-\x7E]/g, "").slice(0, 64) || "Shared filter", recipe: s.recipe, follows: follow ? { id: s.id, version: s.version, name: s.name } : undefined, forkOf: s.id });
    toast(`Opened “${s.name}” as your own copy`);
  }
}

/** Editor opened with #fork=<id> (from a filter page): a copy of that filter to customize. */
export async function openFork(id: string): Promise<boolean> {
  try {
    await useShared(id, false);
    return true;
  } catch (e) {
    toast((e as Error).message, true);
    return false;
  }
}

/**
 * Editor opened with #update=<id> (from a filter page whose creator lets the community update it):
 * that filter, ready to change. Publish sends the update to it instead of making a new filter.
 */
export async function openUpdate(id: string): Promise<boolean> {
  try {
    const s = await api<Detail & { canUpdate?: string | null }>(`/api/filters/${id}`);
    if (!s.recipe) throw new Error("This filter was uploaded as a file, so it can't be updated in the editor.");
    if (s.owned) {
      await useShared(id, false);
      return true;
    }
    if (s.canUpdate !== "direct" && s.canUpdate !== "suggest") throw new Error("Only this filter's creator can update it. Opened nothing; use Fork to make your own copy.");
    const name = `${s.name}`.replace(/[^\x20-\x7E]/g, "").slice(0, 64) || "Shared filter";
    openDoc({ id: newId(), name, recipe: s.recipe, updateOf: { id: s.id, name, version: s.version } });
    toast(`Updating “${s.name}” (version ${s.version}). Change what you like, then press Publish to ${s.canUpdate === "direct" ? "publish your update" : "send it to the creator"}.`);
    return true;
  } catch (e) {
    toast((e as Error).message, true);
    return false;
  }
}

/** On open: offer updates of a followed filter. */
export async function checkFollowUpdate(): Promise<void> {
  const f = S.doc.follows;
  if (!f) return;
  try {
    const s = await api<Detail>(`/api/filters/${f.id}`);
    if (!s.recipe || !newerVersion(s.version, String(f.version))) return;
    const body = h("p", { text: `“${s.name}” was updated by its author (version ${s.version}). Get the update? ${s.kind === "skin" ? "Your looks will be replaced by the skin's." : "Your filter will be replaced by the new version."}` });
    const m = modal("Update available", body, [h("button", { class: "primary", text: "Update", onclick: () => {
      change((r) => {
        if (s.kind === "skin") r.styles = { ...(r.styles ?? {}), ...(s.recipe!.styles ?? {}) };
        else Object.assign(r, s.recipe);
      });
      S.doc.follows = { ...f, version: s.version };
      setFollowed(followed().map((x) => (x.id === s.id ? { ...x, version: s.version } : x)));
      m.close();
    } })]);
  } catch {
    /* removed by its author: keep the filter as it is */
  }
}

/** Publishing (fields, checks, duplicates) happens on the /publish page, which reads this draft. */
export function publishDialog(): void {
  snapshot("Published");
  location.href = "/publish";
}

export function renderGallery(root: HTMLElement, openId?: string, embedded = false): void {
  if (openId) {
    location.href = `/f/${encodeURIComponent(openId)}`;
    return;
  }
  if (items === null && !loading) {
    load(root, embedded);
    clear(root, h("p", { class: "muted", text: "Loading the gallery…" }));
    return;
  }
  const following = new Set(followed().map((f) => f.id));
  const sortBtn = (s: string, label: string) => h("button", { class: `chip${sort === s ? " on" : ""}`, text: label, onclick: () => { sort = s; items = null; renderGallery(root, undefined, embedded); } });

  clear(root, h("div", { class: "gallery" },
    h("div", { class: "row" },
      h("h3", { text: kind === "skin" ? "Skin gallery" : "Filter gallery" }),
      h("span", { class: "grow" }),
      h("button", { class: "primary", text: "Publish my filter", onclick: publishDialog })),
    h("p", { class: "explain", text: kind === "skin"
      ? "Skins only change how labels look. Use one on your filter, or follow it to get the author's updates."
      : "Filters shared by players. Use one as your own copy, or follow it to keep getting the author's updates." }),
    h("div", { class: "row" },
      h("input", { type: "search", placeholder: "Search names, authors or items…", value: q, onchange: (e: Event) => { q = (e.target as HTMLInputElement).value; items = null; renderGallery(root, undefined, embedded); } }),
      sortBtn("top", "Top"), sortBtn("new", "New"), sortBtn("trending", "Trending"), sortBtn("downloads", "Most downloaded")),
    items && !items.length ? h("p", { class: "muted", text: "Nothing shared here yet. Be the first: Publish my filter." }) : null,
    ...(items ?? []).map((s) =>
      h("article", { class: "share" },
        h("div", { class: "share-info" },
          h("div", {},
            h("h3", {}, h("a", { href: `/f/${s.id}`, text: s.name })),
            h("div", { class: "muted small", text: `by ${s.author} · ${s.rating ? `★ ${s.rating} (${s.ratingCount})` : "no ratings"} · ${s.downloads} downloads · updated ${ago(s.updatedAt)} · version ${s.version}` }),
            s.description ? h("p", { text: s.description }) : null,
            h("ul", { class: "muted small" }, ...s.diffSummary.slice(0, 3).map((d) => h("li", { text: `${d.area}: ${d.change}` })))),
          h("div", { class: "share-actions" },
            h("button", { text: following.has(s.id) ? "Following" : "Follow", disabled: following.has(s.id), onclick: () => useShared(s.id, true).catch((e) => toast((e as Error).message, true)) }),
            h("button", { class: "primary", text: s.kind === "skin" ? "Use on my filter" : "Use", onclick: () => useShared(s.id, false).catch((e) => toast((e as Error).message, true)) })))),
    ),
  ));
}

export function resetGallery(): void {
  items = null;
}

export function setGalleryKind(k: "filter" | "skin"): void {
  if (kind !== k) {
    kind = k;
    items = null;
  }
}

export function renderGalleryInto(root: HTMLElement, openId?: string): void {
  renderGallery(root, openId, true);
}
