/** Gallery: filters and skins shared by players. Use, follow, publish your own. */
import type { Recipe } from "../../filter/recipe";
import type { Style } from "../../filter/style";
import { ago, clear, h, modal, toast } from "../dom";
import { labelEl } from "../label";
import { api, baseLabel, change, followed, newId, S, setFollowed } from "../state";
import { openDoc } from "./start";

interface Shared {
  id: string;
  kind: "filter" | "skin";
  name: string;
  description: string;
  author: string | null;
  version: number;
  imports: number;
  featured: boolean;
  updated_at: number;
  summary: { base: Recipe["base"]; styles: number; tiers: number; rules: number };
  recipe: Recipe;
}

let kind: "filter" | "skin" = "filter";
let sort = "featured";
let q = "";
let items: Shared[] | null = null;
let loading = false;

const PREVIEW = ["currency|s", "currency|a", "currency|b", "currency|c", "currency|d", "uniques|t1", "uniques|t2", "currency|e"];

/** A strip of labels: NeverSink's look with the share's look changes on top. */
function strip(recipe: Recipe): HTMLElement {
  return h("div", { class: "ground strip" }, ...PREVIEW.map((key) => {
    const base = S.baseStyles.get(key);
    if (!base) return null;
    const s: Style = { ...base, ...(recipe.styles?.[key] ?? {}), hide: false };
    const g = S.groups.find((x) => x.type === key.split("|")[0]);
    const sample = g?.tiers.find((t) => t.tier === key.split("|")[1])?.sample ?? key;
    return labelEl(sample, s, { beam: true, scale: 0.7 });
  }));
}

async function load(root: HTMLElement, embedded: boolean) {
  loading = true;
  try {
    items = (await api<{ items: Shared[] }>(`/api/gallery?kind=${kind}&sort=${sort}&q=${encodeURIComponent(q)}`)).items;
  } catch (e) {
    items = [];
    toast((e as Error).message, true);
  }
  loading = false;
  renderGallery(root, undefined, embedded);
}

export async function useShared(id: string, follow: boolean): Promise<void> {
  const s = await api<Shared>(`/api/gallery/${id}/use`, { method: "POST" });
  document.querySelectorAll(".modal-wrap").forEach((m) => m.remove());
  if (follow) {
    setFollowed([{ id: s.id, name: s.name, kind: s.kind, version: s.version }, ...followed().filter((f) => f.id !== s.id)]);
  }
  if (s.kind === "skin") {
    change((r) => { r.styles = { ...(r.styles ?? {}), ...(s.recipe.styles ?? {}) }; });
    if (follow) S.doc.follows = { id: s.id, version: s.version, name: s.name };
    toast(`Skin “${s.name}” applied to your filter`);
  } else {
    openDoc({ id: newId(), name: s.name.replace(/[^\x20-\x7E]/g, "").slice(0, 64) || "Shared filter", recipe: s.recipe, follows: follow ? { id: s.id, version: s.version, name: s.name } : undefined });
    toast(`Opened “${s.name}” as your new filter`);
  }
}

/** On open: offer updates of followed shares. */
export async function checkFollowUpdate(): Promise<void> {
  const f = S.doc.follows;
  if (!f) return;
  try {
    const s = await api<Shared>(`/api/gallery/${f.id}`);
    if (s.version <= f.version) return;
    const body = h("p", { text: `“${s.name}” was updated by its author (version ${s.version}). Get the update? ${s.kind === "skin" ? "Your looks will be replaced by the skin's." : "Your filter will be replaced by the new version."}` });
    const m = modal("Update available", body, [h("button", { class: "primary", text: "Update", onclick: () => {
      change((r) => {
        if (s.kind === "skin") r.styles = { ...(r.styles ?? {}), ...(s.recipe.styles ?? {}) };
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

export function publishDialog(): void {
  if (!S.me) {
    toast("Sign in to share your filter", true);
    return;
  }
  const shareId = S.doc.share ?? newId();
  const name = h("input", { value: S.doc.name, maxLength: 64 });
  const desc = h("textarea", { rows: 3, maxLength: 400, placeholder: "What makes it special? (optional)" });
  const kindSel = h("select", {}, h("option", { value: "filter", text: "Whole filter (tiers, looks, rules)" }), h("option", { value: "skin", text: "Skin only (looks)" }));
  const author = h("input", { type: "checkbox" });
  const body = h("div", { class: "fields" },
    h("label", { class: "field" }, h("span", { text: "Share as" }), kindSel),
    h("label", { class: "field" }, h("span", { text: "Name" }), name),
    h("label", { class: "field" }, h("span", { text: "Description" }), desc),
    h("label", { class: "tiny" }, author, `Show my account name (${S.me.account_name})`),
    h("p", { class: "muted small", text: "Anyone on this site can see and use it. Publishing again updates it for everyone who follows it. You can remove it at any time." }));
  const m = modal("Share in the Gallery", body, [h("button", { class: "primary", text: "Publish", onclick: async () => {
    try {
      await api(`/api/shares/${shareId}`, { method: "PUT", body: { kind: (kindSel as HTMLSelectElement).value, name: (name as HTMLInputElement).value, description: (desc as HTMLTextAreaElement).value, recipe: S.doc.recipe, show_author: (author as HTMLInputElement).checked } });
      S.doc.share = shareId;
      change(() => {});
      m.close();
      toast("Published. Link copied.");
      navigator.clipboard?.writeText(`${location.origin}/editor#gallery/${shareId}`).catch(() => {});
    } catch (e) {
      toast((e as Error).message, true);
    }
  } })]);
}

export function renderGallery(root: HTMLElement, openId?: string, embedded = false): void {
  if (openId) {
    api<Shared>(`/api/gallery/${openId}`).then((s) => {
      items = [s];
      kind = s.kind;
      renderGallery(root, undefined, embedded);
    }).catch((e) => toast((e as Error).message, true));
    clear(root, h("p", { class: "muted", text: "Loading…" }));
    return;
  }
  if (items === null && !loading) {
    load(root, embedded);
    clear(root, h("p", { class: "muted", text: "Loading the gallery…" }));
    return;
  }
  const following = new Set(followed().map((f) => f.id));
  const tab = (k: "filter" | "skin", label: string) => h("button", { class: `tab${kind === k ? " on" : ""}`, text: label, onclick: () => { kind = k; items = null; renderGallery(root, undefined, embedded); } });
  const sortBtn = (s: string, label: string) => h("button", { class: `chip${sort === s ? " on" : ""}`, text: label, onclick: () => { sort = s; items = null; renderGallery(root, undefined, embedded); } });

  clear(root, h("div", { class: "gallery" },
    h("div", { class: "row" }, embedded ? h("h3", { text: kind === "skin" ? "Skin gallery" : "Filter gallery" }) : tab("filter", "Filter gallery"), embedded ? null : tab("skin", "Skin gallery"),
      h("span", { class: "grow" }),
      h("button", { class: "primary", text: "Share my filter", onclick: publishDialog })),
    h("p", { class: "explain", text: kind === "skin"
      ? "Skins only change how labels look. Use one on your filter, or follow it to get the author's updates."
      : "Whole filters shared by players. Use one as your own new filter, or follow it to keep getting the author's updates." }),
    h("div", { class: "row" },
      h("input", { type: "search", placeholder: "Search names, descriptions or players…", value: q, onchange: (e: Event) => { q = (e.target as HTMLInputElement).value; items = null; renderGallery(root, undefined, embedded); } }),
      sortBtn("featured", "★ Featured"), sortBtn("recent", "Recent"), sortBtn("trending", "Trending"), sortBtn("popular", "Popular")),
    items && !items.length ? h("p", { class: "muted", text: "Nothing shared here yet. Be the first: Share my filter." }) : null,
    ...(items ?? []).map((s) =>
      h("article", { class: "share" },
        strip(s.recipe),
        h("div", { class: "share-info" },
          h("div", {},
            h("h3", { text: s.name }),
            h("div", { class: "muted small", text: `${s.author ? `by ${s.author} · ` : ""}${s.imports} use(s) · updated ${ago(s.updated_at)} · version ${s.version}` }),
            h("div", { class: "muted small", text: `${baseLabel(s.recipe)} · ${s.summary.styles} look changes${s.kind === "filter" ? ` · ${s.summary.tiers} tier moves · ${s.summary.rules} custom rules` : ""}` }),
            s.description ? h("p", { text: s.description }) : null,
            h("div", {}, s.featured ? h("span", { class: "tag", text: "Featured" }) : null, Date.now() / 1000 - s.updated_at < 7 * 86400 ? h("span", { class: "tag", text: "New" }) : null)),
          h("div", { class: "share-actions" },
            h("button", { title: "Copy link", text: "Link", onclick: () => { navigator.clipboard?.writeText(`${location.origin}/editor#gallery/${s.id}`); toast("Link copied"); } }),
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
