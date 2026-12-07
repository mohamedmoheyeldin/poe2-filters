/**
 * Builds a filter's .filter text in the browser, the same way the editor does: NeverSink's base for
 * the recipe's strictness and style, then the recipe (with an optional look in place of its own).
 * Used by /filters to preview any filter in any look, and to download it in that look.
 */
import type { Recipe } from "@filter/recipe";
import { NEVERSINK_LOOK, TEMPLATES, templateById } from "@filter/template";
import { isPriceSheet, type PriceSheet } from "@filter/prices";

const bases = new Map<string, Promise<string>>();
/** NeverSink's filter at this strictness and style (cached per page). */
export function loadBase(level: number, style: string): Promise<string> {
  const k = `${level}|${style}`;
  let p = bases.get(k);
  if (!p) {
    p = fetch(`/api/editor/base?level=${level}&style=${encodeURIComponent(style)}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("Couldn't load NeverSink's filter"))));
    p.catch(() => bases.delete(k));
    bases.set(k, p);
  }
  return p;
}

let prices: Promise<PriceSheet | null> | null = null;
const loadPrices = () => (prices ??= fetch("/api/prices", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).then((j) => (isPriceSheet(j) ? j : null)).catch(() => null));

/** The recipe a filter is drawn with: its own look, or the look picked on the page ("" keeps its own). */
export function withLook(recipe: Recipe, source: string | undefined, look: string): Recipe {
  if (look) return { ...recipe, look: { ...(recipe.look ?? {}), id: look } };
  // NeverSink's own filters have no look in their recipe: they keep NeverSink's.
  if (!recipe.look && source === "neversink") return { ...recipe, look: { id: NEVERSINK_LOOK } };
  return recipe;
}

/** The finished .filter text. */
export async function buildFilter(recipe: Recipe, name?: string): Promise<string> {
  const wants = recipe.economy === "live" || recipe.economy === "hardcore" || !!(recipe.priceRules && Object.keys(recipe.priceRules).length);
  const [base, sheet, { applyRecipe }] = await Promise.all([loadBase(recipe.base.level, recipe.base.style), wants ? loadPrices() : null, import("@filter/recipe")]);
  return applyRecipe(base, recipe, name, { prices: sheet }).text;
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
