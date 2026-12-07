/**
 * Custom filters made in the editor. Each is a recipe on top of a NeverSink filter; it's synced
 * like a NeverSink filter under the selection key "custom:<id>". Its content marker is
 * "<NeverSink blob>:<recipe hash>", so it's uploaded again when either NeverSink or the
 * player's changes move on.
 */
import type { Catalog, CatalogEntry } from "../github/catalog";
import type { Recipe } from "../filter/recipe";
import type { Env } from "../types";

export const CUSTOM_PREFIX = "custom:";
export const MAX_CUSTOM_FILTERS = 20;

export interface CustomEntry extends CatalogEntry {
  recipe: Recipe;
  custom_name: string;
}

interface Row {
  account_uuid: string;
  id: string;
  name: string;
  recipe_json: string;
  recipe_hash: string;
}

export function baseOf(catalog: Catalog, recipe: Recipe): CatalogEntry | undefined {
  return catalog.entries.find((e) => e.level === recipe.base.level && e.style === recipe.base.style);
}

function toEntry(catalog: Catalog, r: Row): CustomEntry | null {
  let recipe: Recipe;
  try {
    recipe = JSON.parse(r.recipe_json) as Recipe;
  } catch {
    return null;
  }
  const base = baseOf(catalog, recipe);
  if (!base) return null;
  return {
    ...base,
    key: CUSTOM_PREFIX + r.id,
    blob: `${base.blob}:${r.recipe_hash}`,
    default_name: r.name,
    recipe,
    custom_name: r.name,
  };
}

/** Custom filters as catalog entries, per account (all accounts when none given). */
export async function customEntries(env: Env, catalog: Catalog, accountUuid?: string): Promise<Map<string, Map<string, CustomEntry>>> {
  const rows = accountUuid
    ? await env.DB.prepare("SELECT account_uuid, id, name, recipe_json, recipe_hash FROM custom_filters WHERE account_uuid = ?").bind(accountUuid).all<Row>()
    : await env.DB.prepare(
        `SELECT c.account_uuid, c.id, c.name, c.recipe_json, c.recipe_hash FROM custom_filters c
         JOIN selections s ON s.account_uuid = c.account_uuid AND s.filter_key = '${CUSTOM_PREFIX}' || c.id`,
      ).all<Row>();
  const out = new Map<string, Map<string, CustomEntry>>();
  for (const r of rows.results) {
    const e = toEntry(catalog, r);
    if (!e) continue;
    let m = out.get(r.account_uuid);
    if (!m) out.set(r.account_uuid, (m = new Map()));
    m.set(e.key, e);
  }
  return out;
}

/** Catalog entries plus this account's custom filters. */
export async function entriesFor(env: Env, catalog: Catalog, accountUuid: string): Promise<Map<string, CatalogEntry>> {
  const all = new Map<string, CatalogEntry>(catalog.entries.map((e) => [e.key, e]));
  const custom = (await customEntries(env, catalog, accountUuid)).get(accountUuid);
  for (const [k, e] of custom ?? []) all.set(k, e);
  return all;
}

export const isCustom = (e: CatalogEntry): e is CustomEntry => e.key.startsWith(CUSTOM_PREFIX);
