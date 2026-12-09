/**
 * Builds a filter's .filter text in the browser, the same way the editor does: NeverSink's base for
 * the recipe's strictness and style, then the recipe (with an optional look in place of its own).
 * Used by /filters to preview any filter in any look, and to download it in that look.
 */
import type { Recipe } from "@filter/recipe";
import type { PriceSheet } from "@filter/prices";
import { NEVERSINK_LOOK, TEMPLATES, templateById } from "@filter/template";
import { publicFetch } from "@/lib/site-info";

const bases = new Map<string, Promise<string>>();
/** NeverSink's filter at this strictness and style (cached per page). */
export function loadBase(level: number, style: string): Promise<string> {
  const k = `${level}|${style}`;
  let p = bases.get(k);
  if (!p) {
    p = publicFetch(`/api/editor/base?level=${level}&style=${encodeURIComponent(style)}`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("Couldn't load the filter"))));
    p.catch(() => bases.delete(k));
    bases.set(k, p);
  }
  return p;
}

/** The recipe a filter is drawn with: its own look, or the look picked on the page ("" keeps its own). */
export function withLook(recipe: Recipe, source: string | undefined, look: string): Recipe {
  if (look) return { ...recipe, look: { ...(recipe.look ?? {}), id: look } };
  // NeverSink's own filters have no look in their recipe: they keep NeverSink's.
  if (!recipe.look && source === "neversink") return { ...recipe, look: { id: NEVERSINK_LOOK } };
  return recipe;
}

/** The finished .filter text. */
export async function buildFilter(recipe: Recipe, name?: string): Promise<string> {
  // Today's trade prices, so a download matches the filter the site builds (currency follows prices).
  const [base, { applyRecipe }, prices] = await Promise.all([loadBase(recipe.base.level, recipe.base.style), import("@filter/recipe"), todaysPrices()]);
  return applyRecipe(base, recipe, name, { prices }).text;
}

let pricesOnce: Promise<PriceSheet | null> | null = null;
/** /api/prices, read once per page; null when missing or too old (the tiers then stay fixed). */
function todaysPrices(): Promise<PriceSheet | null> {
  pricesOnce ??= (async () => {
    try {
      // From the public data file when there is one (no Worker request), else the API.
      const [res, { freshSheet, isPriceSheet }] = await Promise.all([publicFetch("/api/prices"), import("@filter/prices")]);
      const p: unknown = res.ok ? await res.json() : null;
      return isPriceSheet(p) ? freshSheet(p, Date.now() / 1000) : null;
    } catch {
      return null;
    }
  })();
  return pricesOnce;
}

export const lookName = (id: string | undefined) => (id === NEVERSINK_LOOK ? "NeverSink's look" : templateById(id)?.name ?? "");
export const hasLook = (id: string) => id === NEVERSINK_LOOK || TEMPLATES.some((t) => t.id === id);

/** How many changes a recipe makes on top of NeverSink's filter (the editor's count). */
export function changeCount(r: Partial<Recipe> & Record<string, unknown>): number {
  const obj = (x: unknown) => (x && typeof x === "object" ? Object.keys(x as object).length : 0);
  const tiers = Object.values((r.tiers ?? {}) as Record<string, object>).reduce((n, t) => n + obj(t), 0);
  return tiers + obj(r.styles) + obj(r.mods) + ((r.rules as unknown[] | undefined)?.length ?? 0)
    + (String(r.top ?? "").trim() ? 1 : 0) + (String(r.bottom ?? "").trim() ? 1 : 0) + obj(r.global);
}

/** Saves text as a file. */
export function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const fileName = (name: string) => `${name.replace(/[^\w .()-]/g, "_").trim() || "filter"}.filter`;

/** The editor's share code for a recipe (the same one the editor's Share link makes): opens in the editor and installs in the desktop app. */
export async function shareCode(name: string, recipe: Recipe): Promise<string> {
  const stream = new Blob([new TextEncoder().encode(JSON.stringify({ name, recipe }))]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
