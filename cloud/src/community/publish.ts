/**
 * Rebuilding the site's own filters when its item tiers or prices change ("rebase"): re-apply each
 * filter's recipe, fingerprint it, and store a new version (R2 + D1 + changes feed).
 * (Players' publishing, which used to live here too, was retired on 2026-12-10:
 * docs/RETIRED-PUBLISHING.md.)
 */
import { fingerprint } from "../filter/fingerprint";
import { applyRecipe, type Recipe } from "../filter/recipe";
import { lookId, templateById } from "../filter/template";
import { freshSheet } from "../filter/prices";
import { latestPrices } from "../prices/store";
import { summaryFromRecipe } from "../filter/summary";
import type { Catalog, CatalogEntry } from "../shared/catalog";
import { buildStamp, OWN_BASE_VERSION, ownBase } from "../filter/own/rules";
import { entryFor, latestCatalog } from "../shared/catalog";
import { bumpVersion, SCHEMA_VERSION, type Manifest } from "../shared/manifest";
import { nowSec, type Deps, type Env } from "../types";
import { addChange, writeVersion } from "./store";

const unlist = (s: string) => s.split(",").filter(Boolean);

export function baseEntry(catalog: Catalog, base: { level: number; style: string }): CatalogEntry | undefined {
  return entryFor(catalog, base.level);
}

/** The site's own rules at the entry's strictness (generated, nothing is stored). */
function baseText(entry: CatalogEntry | undefined): string | null {
  return entry ? ownBase(entry.level) : null;
}

/** What a filter's credit says. */
export function licenseLine(recipe: Recipe | undefined): string {
  if (!recipe) return "Shared on poe2filters.com.";
  return `Made with poe2filters.com (${templateById(lookId(recipe.look))!.name} look, poe2filters.com's own item tiers). License: CC BY 4.0. Keep the notice in the file and credit poe2filters.com by Mohamed Moheyeldin.`;
}

/** Where the queue keeps a rebuilt filter between its "build" and "finish" steps. */
export const stagedKey = (id: string) => `staging/rebase/${id}.filter`;

/** Short non-cryptographic hash (FNV-1a): ties a staged build to the recipe it was made from. */
export function quickHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ (s.codePointAt(i) ?? 0), 0x01000193);
  return (h >>> 0).toString(36);
}

type FilterDbRow = Record<string, string | number | null>;

/**
 * After the item tiers change: re-apply one filter's recipe to the new base and publish a new version.
 * With `split` (the queue), only the recipe is applied here: the text is staged in R2 and a
 * "finish" message does the rest (finishRebase), so no single run comes near the CPU limit.
 */
export async function rebaseFilter(env: Env, deps: Deps, id: string, opts: { split?: boolean } = {}): Promise<string> {
  const row = await env.DB.prepare("SELECT * FROM filters WHERE id = ? AND status != 'removed'").bind(id).first<FilterDbRow>();
  if (!row || !row.recipe_json) return "skipped: no recipe";
  const catalog = latestCatalog(env);
  if (row.base_version === buildStamp(catalog.sha)) return "skipped: already on this release";
  // Today's trade prices (older than a day and a half aren't trusted: the tiers stay fixed).
  const prices = freshSheet(await latestPrices(env), nowSec(deps));
  // Queued twice (a release and the half-hourly check overlapping): a fresh build of the same
  // recipe on the same rules and prices is already staged and its "finish" step is queued, so
  // this copy does nothing. Each queue message costs 3 of the free plan's 10,000 operations a day.
  if (opts.split && (await freshStage(env, id, catalog.sha, String(row.recipe_json), prices?.at, nowSec(deps)))) return "skipped: already built, finishing";
  const recipe = JSON.parse(String(row.recipe_json)) as Recipe;
  const entry = baseEntry(catalog, recipe.base);
  const bt = baseText(entry);
  if (!entry || bt === null) {
    await env.DB.prepare("UPDATE filters SET status = 'attention', attention = ? WHERE id = ?").bind("Its strictness is no longer available. Pick another one.", id).run();
    return "attention: base gone";
  }
  const applied = applyRecipe(bt, recipe, String(row.name), { prices });
  if (applied.report.skipped.length) {
    await env.DB.prepare("UPDATE filters SET status = 'attention', attention = ? WHERE id = ?")
      .bind(`An item tier update changed rules you edited: ${applied.report.skipped.slice(0, 5).join("; ")}`, id)
      .run();
    return "attention: changes don't fit";
  }
  if (opts.split) {
    await env.FILTERS.put(stagedKey(id), applied.text, {
      httpMetadata: { contentType: "text/plain; charset=utf-8" },
      customMetadata: { sha: catalog.sha, recipe: quickHash(String(row.recipe_json)), prices: String(prices?.at ?? ""), at: String(nowSec(deps)) },
    });
    await env.SYNC_QUEUE.send({ kind: "rebase", filter_id: id, step: "finish" });
    return "built: finishing";
  }
  return publishRebuilt(env, deps, row, recipe, catalog, entry, bt, applied.text);
}

/** A staged build younger than this is trusted to have its "finish" message still on the way. */
const STAGE_FRESH_S = 30 * 60;

async function freshStage(env: Env, id: string, sha: string, recipeJson: string, pricesAt: number | undefined, now: number): Promise<boolean> {
  const head = await env.FILTERS.head(stagedKey(id));
  if (!head) return false;
  const m = head.customMetadata ?? {};
  return m.sha === sha && m.recipe === quickHash(recipeJson) && m.prices === String(pricesAt ?? "") && now - Number(m.at) < STAGE_FRESH_S;
}

/** The queue's second step: fingerprint the staged build and publish it (see rebaseFilter). */
export async function finishRebase(env: Env, deps: Deps, id: string): Promise<string> {
  const row = await env.DB.prepare("SELECT * FROM filters WHERE id = ? AND status != 'removed'").bind(id).first<FilterDbRow>();
  if (!row || !row.recipe_json) return "skipped: no recipe";
  const catalog = latestCatalog(env);
  if (row.base_version === buildStamp(catalog.sha)) {
    await env.FILTERS.delete(stagedKey(id));
    return "skipped: already on this release";
  }
  const staged = await env.FILTERS.get(stagedKey(id));
  // Missing, from an older release, or from a recipe that has changed since: build it again.
  if (!staged || staged.customMetadata?.sha !== catalog.sha || staged.customMetadata?.recipe !== quickHash(String(row.recipe_json))) {
    if (staged) await staged.text();
    return rebaseFilter(env, deps, id, { split: true });
  }
  const text = await staged.text();
  const recipe = JSON.parse(String(row.recipe_json)) as Recipe;
  const entry = baseEntry(catalog, recipe.base);
  const bt = baseText(entry);
  if (!entry || bt === null) return rebaseFilter(env, deps, id, { split: true });
  const result = await publishRebuilt(env, deps, row, recipe, catalog, entry, bt, text);
  await env.FILTERS.delete(stagedKey(id));
  return result;
}

async function publishRebuilt(env: Env, deps: Deps, row: FilterDbRow, recipe: Recipe, catalog: Catalog, entry: CatalogEntry, bt: string, text: string): Promise<string> {
  const id = String(row.id);
  // The prices the text was built with (for the change summary).
  const prices = freshSheet(await latestPrices(env), nowSec(deps));
  const applied = { text };
  const fp = await fingerprint(applied.text);
  const now = nowSec(deps);
  // A starter filter the site lists itself is built for the first time here (see listed.ts).
  const first = row.version === "0.0.0";
  // A rebuild queued by the daily price refresh (prices/store.ts): a patch version, and none when nothing moved.
  const priceRefresh = row.base_version === "prices";
  // Nothing changed: no new version.
  if (!first && fp.contentHash === row.content_hash) {
    await env.DB.prepare("UPDATE filters SET base_version = ?, status = 'live', attention = NULL WHERE id = ?").bind(buildStamp(catalog.sha), id).run();
    return "unchanged";
  }
  const version = first ? "1.0.0" : bumpVersion(String(row.version), priceRefresh ? "patch" : "minor");
  const diffSummary = summaryFromRecipe(bt, recipe, prices);
  const owner = await env.DB.prepare("SELECT account_name FROM users WHERE account_uuid = ?").bind(row.owner_uuid).first<{ account_name: string }>();
  const manifest: Manifest = {
    schemaVersion: SCHEMA_VERSION,
    id,
    slug: String(row.slug),
    name: String(row.name),
    author: { userId: String(row.owner_uuid), displayName: owner?.account_name ?? "" },
    description: String(row.description),
    purpose: unlist(String(row.purpose)),
    classes: unlist(String(row.classes)),
    ascendancies: unlist(String(row.ascendancies)),
    buildTags: unlist(String(row.build_tags)),
    strictness: String(row.strictness) as Manifest["strictness"],
    gameVersion: String(row.game_version),
    basedOn: { type: row.fork_of ? "community" : "template", source: "poe2filters.com", filterId: row.fork_of ? String(row.fork_of) : `tpl_own_${entry.key}`, version: OWN_BASE_VERSION },
    version,
    changelog: first ? "First version" : priceRefresh ? "Currency tiers updated to today's trade prices." : "Item tiers updated; your changes were applied again.",
    diffSummary,
    contentHash: fp.contentHash,
    blockHashes: fp.blockHashes,
    customSounds: [],
    license: licenseLine(recipe),
    createdAt: new Date(Number(row.created_at) * 1000).toISOString(),
    updatedAt: new Date(now * 1000).toISOString(),
    stats: { downloads: Number(row.downloads), ratingAvg: Number(row.rating_count) ? Number(row.rating_sum) / Number(row.rating_count) : 0, ratingCount: Number(row.rating_count) },
  };
  await writeVersion(env, manifest, applied.text);
  await env.DB.batch([
    env.DB.prepare("UPDATE filters SET version = ?, content_hash = ?, block_hashes = ?, diff_json = ?, base_key = ?, base_version = ?, status = 'live', attention = NULL, updated_at = ? WHERE id = ?")
      .bind(version, fp.contentHash, JSON.stringify(fp.blockHashes), JSON.stringify(diffSummary), entry.key, buildStamp(catalog.sha), now, id),
    env.DB.prepare("INSERT OR IGNORE INTO filter_versions (filter_id, version, content_hash, changelog, base_version, created_at, how, recipe_json) VALUES (?, ?, ?, ?, ?, ?, 'rebase', ?)")
      .bind(id, version, fp.contentHash, manifest.changelog, catalog.sha.slice(0, 7), now, String(row.recipe_json)),
    env.DB.prepare("INSERT OR REPLACE INTO content_hashes (hash, filter_id) VALUES (?, ?)").bind(fp.contentHash, id),
  ]);
  await addChange(env, deps.now(), { id, version, hash: fp.contentHash, at: now, kind: "updated" });
  return `rebased to ${version}`;
}


/**
 * Queue a rebase for every one of the site's own filters that keeps a recipe (one message each, to
 * stay within limits). `skip`: ids already queued in this run (syncListed), so none is queued twice.
 */
export async function enqueueRebases(env: Env, skip: ReadonlySet<string> = new Set()): Promise<number> {
  const rows = await env.DB.prepare("SELECT id FROM filters WHERE status != 'removed' AND source = 'poe2filters' AND recipe_json IS NOT NULL").all<{ id: string }>();
  const ids = rows.results.map((r) => r.id).filter((id) => !skip.has(id));
  for (let i = 0; i < ids.length; i += 100) {
    await env.SYNC_QUEUE.sendBatch(ids.slice(i, i + 100).map((filter_id) => ({ body: { kind: "rebase" as const, filter_id } })));
  }
  return ids.length;
}
