/**
 * The save pipeline (spec "Validation, duplicate detection and diffs"), run once per publish:
 *   1 required fields  2 syntax  3 safety limits  4-5 normalize + fingerprint
 *   6 duplicates (exact, versus base, near)  7 diff summary  8 write R2 + D1 + changes feed
 * Also: re-applying recipes to a new NeverSink release ("rebase").
 */
import { detectBase } from "../filter/diff";
import { blockDistance, fingerprint, newBlocks } from "../filter/fingerprint";
import { parse } from "../filter/parse";
import { applyRecipe, recipeProblem, type Recipe } from "../filter/recipe";
import { isOriginalLook, NEVERSINK_LOOK, templateById } from "../filter/template";
import { latestPrices } from "../prices/ninja";
import type { PriceSheet } from "../filter/prices";
import { detectLook } from "../filter/layout";
import { summaryFromRecipe, summaryFromText } from "../filter/summary";
import { validate, type Problem } from "../filter/validate";
import type { Catalog, CatalogEntry } from "../github/catalog";
import { latestCatalog } from "../github/release";
import { bumpVersion, checkFields, makeSlug, SCHEMA_VERSION, type FieldProblem, type Manifest, type PublishFields } from "../shared/manifest";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";
import { addChange, writeVersion } from "./store";

export const MAX_BYTES = 1_500_000;
export const MAX_RULES = 4000;
export const NEAR_BLOCKS = 2; // differing in at most this many rules (both ways) = "near duplicate"
export const MAX_PUBLISHES_PER_DAY = 30;

export interface PublishInput {
  filterId?: string; // set to publish a new version of your filter
  /** filter: a whole filter. skin: only looks. module: a reusable set of changes others add to their filter. */
  kind?: "filter" | "skin" | "module";
  fields: PublishFields;
  recipe?: Recipe; // editor filters
  text?: string; // uploaded .filter (when there's no recipe)
  forkOf?: string;
  confirmNear?: boolean; // "yes, it's intentionally close to that filter"
}

export type PublishResult =
  | { ok: true; manifest: Manifest }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
      fields?: FieldProblem[];
      problems?: Problem[];
      similar?: { id: string; slug: string; name: string; author: string }[];
      existing?: { id: string; slug: string; name: string };
    };

const fail = (status: number, code: string, message: string, extra: Partial<Extract<PublishResult, { ok: false }>> = {}): PublishResult => ({ ok: false, status, code, message, ...extra });

export const newFilterId = () => {
  const b = new Uint8Array(10);
  crypto.getRandomValues(b);
  return `flt_${[...b].map((x) => "abcdefghijklmnopqrstuvwxyz0123456789"[x % 36]).join("")}`;
};

const list = (a: string[]) => `,${a.join(",")},`;
const unlist = (s: string) => s.split(",").filter(Boolean);

export function baseEntry(catalog: Catalog, base: { level: number; style: string }): CatalogEntry | undefined {
  return catalog.entries.find((e) => e.level === base.level && e.style === base.style);
}

async function baseText(env: Env, entry: CatalogEntry | undefined): Promise<string | null> {
  if (!entry) return null;
  const obj = await env.FILTERS.get(entry.r2_key);
  return obj ? obj.text() : null;
}

interface FilterRow {
  id: string;
  owner_uuid: string;
  version: string;
  content_hash: string;
  created_at: number;
  downloads: number;
  rating_sum: number;
  rating_count: number;
  kind: string;
  fork_of: string | null;
}

export async function publish(env: Env, deps: Deps, ownerUuid: string, input: PublishInput): Promise<PublishResult> {
  // 1. Required fields.
  const fieldProblems = checkFields(input.fields ?? {});
  if (fieldProblems.length) return fail(400, "fields", "Some details are missing", { fields: fieldProblems });
  const f = input.fields;
  const kind = input.kind === "skin" || input.kind === "module" ? input.kind : "filter";
  const now = nowSec(deps);

  const owner = await env.DB.prepare("SELECT account_name FROM users WHERE account_uuid = ?").bind(ownerUuid).first<{ account_name: string }>();
  if (!owner) return fail(401, "unauthorized", "Make a publisher profile to publish");
  const today = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM filter_versions v JOIN filters f ON f.id = v.filter_id WHERE f.owner_uuid = ? AND v.created_at > ?",
  ).bind(ownerUuid, now - 86400).first<{ n: number }>();
  if ((today?.n ?? 0) >= MAX_PUBLISHES_PER_DAY) return fail(429, "too_many", `You can publish ${MAX_PUBLISHES_PER_DAY} times a day. Try again tomorrow.`);

  let existing: FilterRow | null = null;
  if (input.filterId) {
    existing = await env.DB.prepare("SELECT * FROM filters WHERE id = ? AND status != 'removed'").bind(input.filterId).first<FilterRow>();
    if (!existing || existing.owner_uuid !== ownerUuid) return fail(404, "not_found", "That filter isn't yours or doesn't exist");
  }
  const clash = await env.DB.prepare("SELECT owner_uuid FROM filters WHERE lower(name) = lower(?) AND id != ? AND status != 'removed'")
    .bind(f.name.trim(), input.filterId ?? "")
    .first<{ owner_uuid: string }>();
  if (clash) {
    return fail(409, "name_taken", clash.owner_uuid === ownerUuid ? "You already have a filter with this name. Publish a new version of it instead." : "Another author already uses this name. Pick another one.");
  }

  // Build the filter text.
  const catalog = await latestCatalog(env);
  if (!catalog) return fail(409, "no_catalog", "NeverSink's filters aren't loaded yet. Try again in a minute.");
  let recipe: Recipe | undefined;
  let prices: PriceSheet | null = null;
  let text: string;
  let base: { level: number; style: string } | null;
  if (input.recipe) {
    const p = recipeProblem(input.recipe);
    if (p) return fail(400, "bad_recipe", p);
    const ir = input.recipe;
    recipe = kind === "skin" ? { v: 1, base: ir.base, styles: ir.styles, fontShift: ir.fontShift }
      : kind === "module" ? { v: 1, base: ir.base, tiers: ir.tiers, styles: ir.styles, mods: ir.mods, rules: ir.rules, global: ir.global }
      : ir;
    base = recipe.base;
    const bt = await baseText(env, baseEntry(catalog, base));
    if (bt === null) return fail(400, "unknown_base", "That NeverSink filter isn't available");
    prices = await latestPrices(env);
    text = applyRecipe(bt, recipe, f.name, { prices }).text;
  } else if (typeof input.text === "string") {
    text = input.text.replace(/\r\n?/g, "\n");
    base = detectBase(text);
  } else {
    return fail(400, "no_filter", "Nothing to publish");
  }
  const entry = base ? baseEntry(catalog, base) : undefined;
  const bt = recipe || !entry ? null : await baseText(env, entry);

  // 2-3. Syntax and safety.
  if (new TextEncoder().encode(text).length > MAX_BYTES) return fail(413, "too_big", `The filter is too big (max ${MAX_BYTES / 1_000_000} MB)`);
  const rules = parse(text).filter((n) => n.kind === "block" && !n.disabled).length;
  if (rules === 0) return fail(400, "empty", "The filter has no rules");
  if (rules > MAX_RULES) return fail(413, "too_many_rules", `The filter has too many rules (max ${MAX_RULES})`);
  if (/^\s*CustomAlertSound/m.test(text)) return fail(400, "custom_sound", "Custom sound files aren't supported yet. Use the game's alert sounds (1-16).");
  const errors = validate(text).filter((p) => p.level === "error");
  if (errors.length) return fail(400, "syntax", `The filter has ${errors.length} problem(s) the game would refuse`, { problems: errors.slice(0, 50) });

  // 4-5. Fingerprint.
  const fp = await fingerprint(text);

  // 6. Duplicates.
  const baseForCompare = recipe ? await baseText(env, entry) : bt;
  if (baseForCompare !== null && baseForCompare !== undefined) {
    // Unchanged = NeverSink's rules in the same look (ours or his) with nothing else changed.
    const plain = recipe ? applyRecipe(baseForCompare, { v: 1, base: recipe.base, look: recipe.look, economy: recipe.economy }, undefined, { prices }).text : baseForCompare;
    const baseFp = await fingerprint(plain);
    if (baseFp.contentHash === fp.contentHash) {
      return fail(409, "no_changes", isOriginalLook(recipe?.look)
        ? "This is the same as the site's own filter for that strictness and look. Change at least one rule before publishing; that one is already listed."
        : "This is the same as NeverSink's filter. Change at least one rule before publishing; the original is already listed.");
    }
  }
  if (existing && existing.content_hash === fp.contentHash) return fail(409, "unchanged", `Nothing changed since version ${existing.version}`);
  const dup = await env.DB.prepare("SELECT h.filter_id, f.slug, f.name FROM content_hashes h JOIN filters f ON f.id = h.filter_id WHERE h.hash = ? AND f.status != 'removed'")
    .bind(fp.contentHash)
    .first<{ filter_id: string; slug: string; name: string }>();
  if (dup && dup.filter_id !== existing?.id) {
    return fail(409, "duplicate", `An identical filter is already published: “${dup.name}”`, { existing: { id: dup.filter_id, slug: dup.slug, name: dup.name } });
  }
  if (!input.confirmNear) {
    const rows = await env.DB.prepare(
      `SELECT f.id, f.slug, f.name, f.block_hashes, u.account_name || COALESCE(' #' || p.tag, '') AS author
       FROM filters f JOIN users u ON u.account_uuid = f.owner_uuid LEFT JOIN publishers p ON p.id = f.owner_uuid
       WHERE f.base_key = ? AND f.status = 'live' AND f.source != 'neversink' AND f.id != ? ORDER BY f.score DESC LIMIT 300`,
    ).bind(entry?.key ?? "scratch", existing?.id ?? "").all<{ id: string; slug: string; name: string; block_hashes: string; author: string }>();
    const similar = rows.results
      .filter((r) => {
        const theirs = JSON.parse(r.block_hashes) as string[];
        return newBlocks(theirs, fp.blockHashes) <= NEAR_BLOCKS && newBlocks(fp.blockHashes, theirs) <= NEAR_BLOCKS && blockDistance(theirs, fp.blockHashes) <= NEAR_BLOCKS * 2;
      })
      .slice(0, 5)
      .map(({ id, slug, name, author }) => ({ id, slug, name, author }));
    if (similar.length) {
      return fail(409, "near_duplicate", "Very similar filters already exist. Rate or fork one of them, or confirm that your differences are intentional.", { similar });
    }
  }

  // 7. Diff summary.
  const diffSummary = recipe && baseForCompare ? summaryFromRecipe(baseForCompare, recipe, prices) : baseForCompare ? summaryFromText(baseForCompare, text) : [{ area: "Filter", change: "Made from scratch" }];

  // 8. Write.
  const id = existing?.id ?? newFilterId();
  const version = existing ? bumpVersion(existing.version) : "1.0.0";
  const iso = new Date(now * 1000).toISOString();
  const manifest: Manifest = {
    schemaVersion: SCHEMA_VERSION,
    id,
    slug: makeSlug(f),
    name: f.name.trim(),
    author: { userId: ownerUuid, displayName: owner.account_name },
    description: f.description.trim(),
    purpose: f.purpose,
    classes: f.classes,
    ascendancies: f.ascendancies ?? [],
    buildTags: f.buildTags ?? [],
    strictness: f.strictness,
    gameVersion: f.gameVersion,
    basedOn: entry
      ? { type: input.forkOf ? "community" : "template", source: "NeverSink", filterId: input.forkOf ?? `tpl_neversink_${entry.key}`, version: catalog.sha.slice(0, 7) }
      : { type: "scratch" },
    version,
    changelog: (f.changelog ?? (existing ? "" : "First version")).slice(0, 400),
    diffSummary,
    contentHash: fp.contentHash,
    blockHashes: fp.blockHashes,
    customSounds: [],
    license: licenseLine(entry ? recipe ?? (base ? { v: 1, base, look: detectLook(text) ?? { id: NEVERSINK_LOOK } } : undefined) : undefined),
    createdAt: existing ? new Date(existing.created_at * 1000).toISOString() : iso,
    updatedAt: iso,
    stats: { downloads: existing?.downloads ?? 0, ratingAvg: existing?.rating_count ? existing.rating_sum / existing.rating_count : 0, ratingCount: existing?.rating_count ?? 0 },
  };
  await writeVersion(env, manifest, text);

  const cols = [
    manifest.slug, kind, manifest.name, manifest.description, list(f.purpose), list(f.classes), list(manifest.ascendancies), list(manifest.buildTags),
    f.strictness, f.gameVersion, entry?.key ?? "scratch", manifest.basedOn.version ?? null, input.forkOf ?? existing?.fork_of ?? null, version,
    fp.contentHash, JSON.stringify(fp.blockHashes), JSON.stringify(diffSummary), recipe ? JSON.stringify(recipe) : null,
  ];
  const stmts: D1PreparedStatement[] = [
    existing
      ? env.DB.prepare(
          `UPDATE filters SET slug = ?, kind = ?, name = ?, description = ?, purpose = ?, classes = ?, ascendancies = ?, build_tags = ?, strictness = ?,
             game_version = ?, base_key = ?, base_version = ?, fork_of = ?, version = ?, content_hash = ?, block_hashes = ?, diff_json = ?, recipe_json = ?,
             status = 'live', attention = NULL, updated_at = ? WHERE id = ?`,
        ).bind(...cols, now, id)
      : env.DB.prepare(
          `INSERT INTO filters (slug, kind, name, description, purpose, classes, ascendancies, build_tags, strictness, game_version, base_key, base_version,
             fork_of, version, content_hash, block_hashes, diff_json, recipe_json, id, owner_uuid, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(...cols, id, ownerUuid, now, now),
    env.DB.prepare("INSERT INTO filter_versions (filter_id, version, content_hash, changelog, base_version, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(
      id, version, fp.contentHash, manifest.changelog, manifest.basedOn.version ?? null, now,
    ),
    env.DB.prepare("INSERT OR REPLACE INTO content_hashes (hash, filter_id) VALUES (?, ?)").bind(fp.contentHash, id),
  ];
  await env.DB.batch(stmts);
  await addChange(env, deps.now(), { id, version, hash: fp.contentHash, at: now, kind: existing ? "updated" : "published" });
  log("filter_published", { id, version, kind });
  return { ok: true, manifest };
}

export const rowLists = { list, unlist };

/** What a filter's credit says: honest about what is ours and what is NeverSink's. */
export function licenseLine(recipe: Recipe | undefined): string {
  if (!recipe) return "Shared on poe2filters.com.";
  if (!isOriginalLook(recipe.look)) return "Based on NeverSink's filter (credit NeverSink). Shared on poe2filters.com.";
  return `Look by poe2filters.com (${templateById(recipe.look?.id)!.name}). Item tiers from NeverSink's filter (MIT licence).`;
}

/** After a NeverSink release: re-apply one filter's recipe to the new base and publish a new version. */
export async function rebaseFilter(env: Env, deps: Deps, id: string): Promise<string> {
  const row = await env.DB.prepare("SELECT * FROM filters WHERE id = ? AND status != 'removed'").bind(id).first<Record<string, string | number | null>>();
  if (!row || !row.recipe_json) return "skipped: no recipe";
  const catalog = await latestCatalog(env);
  if (!catalog) return "skipped: no catalog";
  if (row.base_version === catalog.sha.slice(0, 7)) return "skipped: already on this release";
  const recipe = JSON.parse(String(row.recipe_json)) as Recipe;
  const entry = baseEntry(catalog, recipe.base);
  const bt = await baseText(env, entry);
  if (!entry || bt === null) {
    await env.DB.prepare("UPDATE filters SET status = 'attention', attention = ? WHERE id = ?").bind("Its NeverSink base filter is no longer available. Pick another strictness or style.", id).run();
    return "attention: base gone";
  }
  const prices = await latestPrices(env);
  const applied = applyRecipe(bt, recipe, String(row.name), { prices });
  if (applied.report.skipped.length) {
    await env.DB.prepare("UPDATE filters SET status = 'attention', attention = ? WHERE id = ?")
      .bind(`NeverSink's update changed rules you edited: ${applied.report.skipped.slice(0, 5).join("; ")}`, id)
      .run();
    return "attention: changes don't fit";
  }
  const fp = await fingerprint(applied.text);
  const now = nowSec(deps);
  // A starter filter the site lists itself is built for the first time here (see listed.ts).
  const first = row.version === "0.0.0";
  // The daily price refresh (prices/ninja.ts): a patch version, and none when nothing moved.
  const priceRefresh = row.base_version === "prices";
  if (priceRefresh && fp.contentHash === row.content_hash) {
    await env.DB.prepare("UPDATE filters SET base_version = ?, status = 'live', attention = NULL WHERE id = ?").bind(catalog.sha.slice(0, 7), id).run();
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
    basedOn: { type: row.fork_of ? "community" : "template", source: "NeverSink", filterId: row.fork_of ? String(row.fork_of) : `tpl_neversink_${entry.key}`, version: catalog.sha.slice(0, 7) },
    version,
    changelog: first ? "First version" : priceRefresh ? "Currency tiers updated to today's trade prices." : "Updated to NeverSink's newest release; your changes were applied again.",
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
      .bind(version, fp.contentHash, JSON.stringify(fp.blockHashes), JSON.stringify(diffSummary), entry.key, catalog.sha.slice(0, 7), now, id),
    env.DB.prepare("INSERT OR IGNORE INTO filter_versions (filter_id, version, content_hash, changelog, base_version, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, version, fp.contentHash, manifest.changelog, catalog.sha.slice(0, 7), now),
    env.DB.prepare("INSERT OR REPLACE INTO content_hashes (hash, filter_id) VALUES (?, ?)").bind(fp.contentHash, id),
  ]);
  await addChange(env, deps.now(), { id, version, hash: fp.contentHash, at: now, kind: "updated" });
  return `rebased to ${version}`;
}


/** Queue a rebase for every live filter that keeps a recipe (one message each, to stay within limits). */
export async function enqueueRebases(env: Env): Promise<number> {
  const rows = await env.DB.prepare("SELECT id FROM filters WHERE status != 'removed' AND recipe_json IS NOT NULL").all<{ id: string }>();
  for (let i = 0; i < rows.results.length; i += 100) {
    await env.SYNC_QUEUE.sendBatch(rows.results.slice(i, i + 100).map((r) => ({ body: { kind: "rebase" as const, filter_id: r.id } })));
  }
  return rows.results.length;
}
