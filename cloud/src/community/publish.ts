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
import { customizedLine } from "../filter/header";
import { freshSheet, type PriceSheet } from "../filter/prices";
import { latestPrices } from "../prices/ninja";
import { detectLook } from "../filter/layout";
import { summaryFromRecipe, summaryFromText } from "../filter/summary";
import { validate, type Problem } from "../filter/validate";
import type { Catalog, CatalogEntry } from "../github/catalog";
import { buildStamp, OWN_BASE_VERSION } from "../filter/own/rules";
import { latestCatalog } from "../github/release";
import { bumpVersion, checkFields, makeSlug, SCHEMA_VERSION, type DiffLine, type FieldProblem, type Manifest, type PublishFields } from "../shared/manifest";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";
import { addChange, filterKey, suggestionKey, writeVersion } from "./store";

export const MAX_BYTES = 1_500_000;
export const MAX_RULES = 4000;
export const NEAR_BLOCKS = 2; // differing in at most this many rules (both ways) = "near duplicate"
export const MAX_PUBLISHES_PER_DAY = 30;
/** Community updates (on other players' filters), per player per day: new versions plus suggestions. */
export const MAX_COMMUNITY_PER_DAY = 10;
/** Open suggestions one player may have waiting on one filter. */
export const MAX_OPEN_SUGGESTIONS = 3;
/** Direct community versions one filter takes per day, from everyone together. */
export const MAX_COMMUNITY_VERSIONS_PER_FILTER_DAY = 10;
/** Publisher profiles younger than this suggest instead of publishing directly (vandal brake). */
export const DIRECT_UPDATE_MIN_AGE = 86400;
export const UPDATE_POLICIES = ["owner", "review", "open"] as const;
export type UpdatePolicy = (typeof UPDATE_POLICIES)[number];
export const isPolicy = (p: unknown): p is UpdatePolicy => (UPDATE_POLICIES as readonly unknown[]).includes(p);

export interface PublishInput {
  filterId?: string; // set to publish a new version of your filter
  /** filter: a whole filter. skin: only looks. module: a reusable set of changes others add to their filter. */
  kind?: "filter" | "skin" | "module";
  fields: PublishFields;
  recipe?: Recipe; // editor filters
  text?: string; // uploaded .filter (when there's no recipe)
  forkOf?: string;
  confirmNear?: boolean; // "yes, it's intentionally close to that filter"
  /** Who may publish new versions: only the creator, the community after review, or the community directly. */
  updatePolicy?: UpdatePolicy;
  /** Community updates: the version the player started from (so the creator sees what it was made on). */
  onVersion?: string;
}

/** How a version came to be (filter_versions.how). */
export type VersionHow = "publish" | "community" | "suggestion" | "restore" | "rebase";

/** What publish() does on top of the pipeline: who acts, who's credited, and where the result goes. */
interface Job {
  actor: string; // who's asking (rate limits)
  author: string; // who's credited with the version
  how: VersionHow;
  /** Keep it as a suggestion for the creator instead of a new version. */
  suggest?: boolean;
  restoredFrom?: string;
  /** Fields come from the filter (contributors can't rename or re-describe someone's filter). */
  keepFields?: boolean;
}

export interface Suggestion {
  id: string;
  filterId: string;
  onVersion: string;
  changes: DiffLine[];
}

export type PublishResult =
  | { ok: true; manifest: Manifest; suggestion?: undefined }
  | { ok: true; suggestion: Suggestion; manifest?: undefined }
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

const randomPart = () => {
  const b = new Uint8Array(10);
  crypto.getRandomValues(b);
  return [...b].map((x) => "abcdefghijklmnopqrstuvwxyz0123456789"[x % 36]).join("");
};
export const newFilterId = () => `flt_${randomPart()}`;
export const newSuggestionId = () => `sug_${randomPart()}`;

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

export interface FilterRow {
  id: string;
  owner_uuid: string;
  update_policy: string;
  name: string;
  description: string;
  purpose: string;
  classes: string;
  ascendancies: string;
  build_tags: string;
  strictness: string;
  game_version: string;
  diff_json: string;
  recipe_json: string | null;
  version: string;
  content_hash: string;
  created_at: number;
  downloads: number;
  rating_sum: number;
  rating_count: number;
  kind: string;
  fork_of: string | null;
}

/**
 * POST /api/publish. A new filter, a new version of your own, or (when the creator allows it) an
 * update to another player's filter: published straight away, or kept as a suggestion.
 */
export async function publish(env: Env, deps: Deps, actor: string, input: PublishInput): Promise<PublishResult> {
  if (input.updatePolicy !== undefined && !isPolicy(input.updatePolicy)) return fail(400, "bad_policy", "Pick who can update the filter: only you, the community with your review, or the community directly");
  if (!input.filterId) return runPublish(env, deps, input, null, { actor, author: actor, how: "publish" });
  const existing = await env.DB.prepare("SELECT * FROM filters WHERE id = ? AND status != 'removed'").bind(input.filterId).first<FilterRow>();
  if (!existing) return fail(404, "not_found", "That filter doesn't exist or was removed");
  if (existing.owner_uuid === actor) return runPublish(env, deps, input, existing, { actor, author: actor, how: "publish" });

  // Someone else's filter: only when its creator lets the community update it.
  if (existing.update_policy !== "review" && existing.update_policy !== "open") return fail(403, "owner_only", "Only its creator can update this filter. Fork it to make your own version.");
  const blocked = await env.DB.prepare("SELECT 1 FROM filter_blocks WHERE filter_id = ? AND who = ?").bind(existing.id, actor).first();
  if (blocked) return fail(403, "blocked", "The creator of this filter has stopped you from updating it. You can still fork it.");
  if (existing.recipe_json && !input.recipe) return fail(400, "needs_editor", "Open this filter in the editor to update it, so its settings stay editable for everyone.");
  const note = String(input.fields?.changelog ?? "").trim();
  if (note.length < 5) return fail(400, "fields", "Say what you changed, so the creator and players know", { fields: [{ field: "changelog", message: "Say what you changed (at least 5 characters)" }] });
  const now = nowSec(deps);
  const mineToday = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM filter_versions v JOIN filters f ON f.id = v.filter_id WHERE v.author_uuid = ?1 AND f.owner_uuid != ?1 AND v.created_at > ?2)
          + (SELECT COUNT(*) FROM filter_suggestions WHERE author_uuid = ?1 AND created_at > ?2) AS n`,
  ).bind(actor, now - 86400).first<{ n: number }>();
  if ((mineToday?.n ?? 0) >= MAX_COMMUNITY_PER_DAY) return fail(429, "too_many", `You can update other players' filters ${MAX_COMMUNITY_PER_DAY} times a day. Try again tomorrow.`);

  let suggest = existing.update_policy === "review";
  if (!suggest) {
    const pubRow = await env.DB.prepare("SELECT created_at FROM publishers WHERE id = ?").bind(actor).first<{ created_at: number }>();
    if (pubRow && now - pubRow.created_at < DIRECT_UPDATE_MIN_AGE) suggest = true;
    const filterToday = await env.DB.prepare("SELECT COUNT(*) AS n FROM filter_versions WHERE filter_id = ? AND how = 'community' AND created_at > ?").bind(existing.id, now - 86400).first<{ n: number }>();
    if ((filterToday?.n ?? 0) >= MAX_COMMUNITY_VERSIONS_PER_FILTER_DAY) suggest = true;
  }
  if (suggest) {
    const open = await env.DB.prepare("SELECT COUNT(*) AS n FROM filter_suggestions WHERE filter_id = ? AND author_uuid = ? AND status = 'open'").bind(existing.id, actor).first<{ n: number }>();
    if ((open?.n ?? 0) >= MAX_OPEN_SUGGESTIONS) return fail(429, "too_many_open", `You already have ${MAX_OPEN_SUGGESTIONS} suggestions waiting on this filter. Wait for the creator to look at them, or withdraw one.`);
  }
  return runPublish(env, deps, { ...input, updatePolicy: undefined }, existing, { actor, author: actor, how: "community", suggest, keepFields: true });
}

/** The fields a filter already has (contributors' updates keep them). */
export function rowFields(r: FilterRow, changelog: string): PublishFields {
  return {
    name: r.name, description: r.description, purpose: unlist(r.purpose), classes: unlist(r.classes), ascendancies: unlist(r.ascendancies),
    buildTags: unlist(r.build_tags), strictness: r.strictness as PublishFields["strictness"], gameVersion: r.game_version, changelog,
  };
}

/** The save pipeline itself (see the top of this file). */
export async function runPublish(env: Env, deps: Deps, input: PublishInput, existing: FilterRow | null, job: Job): Promise<PublishResult> {
  if (existing && job.keepFields) input = { ...input, forkOf: undefined, fields: rowFields(existing, String(input.fields?.changelog ?? "")) };
  const ownerUuid = existing?.owner_uuid ?? job.actor;
  // 1. Required fields.
  const fieldProblems = checkFields(input.fields ?? {});
  if (fieldProblems.length) return fail(400, "fields", "Some details are missing", { fields: fieldProblems });
  const f = input.fields;
  const kind = existing && job.keepFields ? (existing.kind as "filter" | "skin" | "module") : input.kind === "skin" || input.kind === "module" ? input.kind : "filter";
  const now = nowSec(deps);

  const owner = await env.DB.prepare("SELECT account_name FROM users WHERE account_uuid = ?").bind(ownerUuid).first<{ account_name: string }>();
  if (!owner) return fail(401, "unauthorized", "Make a publisher profile to publish");
  if (job.how === "publish") {
    const today = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM filter_versions v JOIN filters f ON f.id = v.filter_id WHERE f.owner_uuid = ?1 AND (v.author_uuid = ?1 OR v.author_uuid IS NULL) AND v.how != 'rebase' AND v.created_at > ?2",
    ).bind(ownerUuid, now - 86400).first<{ n: number }>();
    if ((today?.n ?? 0) >= MAX_PUBLISHES_PER_DAY) return fail(429, "too_many", `You can publish ${MAX_PUBLISHES_PER_DAY} times a day. Try again tomorrow.`);
  }

  const clash = await env.DB.prepare("SELECT owner_uuid FROM filters WHERE lower(name) = lower(?) AND id != ? AND status != 'removed'")
    .bind(f.name.trim(), existing?.id ?? "")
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
    // Today's trade prices (older than a day and a half aren't trusted: the tiers stay fixed).
    prices = freshSheet(await latestPrices(env), nowSec(deps));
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
  // Shared filters may play our own sound library (optional files, with the game's alert under them); a
  // player's own sound files stay on their computer, so a filter that needs them can't be shared.
  const ownFile = text.split("\n").some((l) => /^\s*CustomAlertSound/.test(l) && !/^\s*CustomAlertSoundOptional\s+"p2f-[a-z]+-[a-z]+(-\d)?\.mp3(;p2f-[a-z]+-[a-z]+(-\d)?\.mp3)*"\s+\d+\s*$/.test(l));
  if (ownFile) return fail(400, "custom_sound", "Shared filters can't use your own sound files, because other players don't have them. Use the game's alerts (1-16) or a sound from the site's sound library.");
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

  // What changed since the filter's current version (the version history shows it).
  const changes = existing ? await changesSince(env, existing, diffSummary, text) : [];

  // A suggestion waits for the creator: its text goes to R2, nothing else changes yet.
  if (existing && job.suggest) {
    const sid = newSuggestionId();
    await env.FILTERS.put(suggestionKey(existing.id, sid), text, { httpMetadata: { contentType: "text/plain; charset=utf-8" } });
    await env.DB.prepare(
      `INSERT INTO filter_suggestions (id, filter_id, author_uuid, on_version, recipe_json, content_hash, changes_json, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(sid, existing.id, job.author, /^\d+\.\d+\.\d+$/.test(input.onVersion ?? "") ? input.onVersion : existing.version, recipe ? JSON.stringify(recipe) : null,
      fp.contentHash, JSON.stringify(changes), (f.changelog ?? "").slice(0, 400), now).run();
    log("filter_suggested", { id: existing.id, suggestion: sid });
    return { ok: true, suggestion: { id: sid, filterId: existing.id, onVersion: existing.version, changes } };
  }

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
      ? { type: input.forkOf ? "community" : "template", source: isOriginalLook(recipe?.look) ? "poe2filters.com" : "NeverSink", filterId: input.forkOf ?? `tpl_neversink_${entry.key}`, version: isOriginalLook(recipe?.look) ? OWN_BASE_VERSION : catalog.sha.slice(0, 7) }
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
    f.strictness, f.gameVersion, entry?.key ?? "scratch", entry ? buildStamp(catalog.sha) : null, input.forkOf ?? existing?.fork_of ?? null, version,
    fp.contentHash, JSON.stringify(fp.blockHashes), JSON.stringify(diffSummary), recipe ? JSON.stringify(recipe) : null,
  ];
  const stmts: D1PreparedStatement[] = [
    existing
      ? env.DB.prepare(
          `UPDATE filters SET slug = ?, kind = ?, name = ?, description = ?, purpose = ?, classes = ?, ascendancies = ?, build_tags = ?, strictness = ?,
             game_version = ?, base_key = ?, base_version = ?, fork_of = ?, version = ?, content_hash = ?, block_hashes = ?, diff_json = ?, recipe_json = ?,
             update_policy = COALESCE(?, update_policy), status = 'live', attention = NULL, updated_at = ? WHERE id = ?`,
        ).bind(...cols, input.updatePolicy ?? null, now, id)
      : env.DB.prepare(
          `INSERT INTO filters (slug, kind, name, description, purpose, classes, ascendancies, build_tags, strictness, game_version, base_key, base_version,
             fork_of, version, content_hash, block_hashes, diff_json, recipe_json, id, owner_uuid, update_policy, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(...cols, id, ownerUuid, input.updatePolicy ?? "owner", now, now),
    env.DB.prepare(
      `INSERT INTO filter_versions (filter_id, version, content_hash, changelog, base_version, created_at, author_uuid, how, recipe_json, changes_json, restored_from)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, version, fp.contentHash, manifest.changelog, manifest.basedOn.version ?? null, now, job.author, job.how, recipe ? JSON.stringify(recipe) : null,
      JSON.stringify(changes), job.restoredFrom ?? null),
    env.DB.prepare("INSERT OR REPLACE INTO content_hashes (hash, filter_id) VALUES (?, ?)").bind(fp.contentHash, id),
  ];
  await env.DB.batch(stmts);
  await addChange(env, deps.now(), { id, version, hash: fp.contentHash, at: now, kind: existing ? "updated" : "published" });
  log("filter_published", { id, version, kind, how: job.how });
  return { ok: true, manifest };
}

/**
 * What a new version changes compared with the filter's current one. Editor filters: the lines
 * of the "what it changes" list that are new, and the ones that went away. Uploaded files: rule
 * counts against the current file.
 */
async function changesSince(env: Env, existing: FilterRow, next: DiffLine[], text: string): Promise<DiffLine[]> {
  if (existing.recipe_json) {
    const prev = JSON.parse(existing.diff_json || "[]") as DiffLine[];
    const k = (l: DiffLine) => `${l.area}\u0000${l.change}`;
    const had = new Set(prev.map(k));
    const has = new Set(next.map(k));
    const out = next.filter((l) => !had.has(k(l)));
    for (const l of prev) if (!has.has(k(l))) out.push({ area: l.area, change: `No longer: ${l.change.charAt(0).toLowerCase()}${l.change.slice(1)}` });
    return out.length ? out.slice(0, 40) : [{ area: "Filter", change: "Small changes inside rules" }];
  }
  const obj = await env.FILTERS.get(filterKey(existing.id, existing.version));
  return obj ? summaryFromText(await obj.text(), text).slice(0, 40) : [];
}

export const rowLists = { list, unlist };

/** What a filter's credit says: honest about what is ours and what is NeverSink's. */
export function licenseLine(recipe: Recipe | undefined): string {
  if (!recipe) return "Shared on poe2filters.com.";
  if (!isOriginalLook(recipe.look)) return `${customizedLine(recipe.meta?.coauthor)}.`;
  return `Made with poe2filters.com (${templateById(recipe.look?.id)!.name} look, poe2filters.com's own item tiers). MIT license: keep the poe2filters.com notice in the file.`;
}

/** Where the queue keeps a rebuilt filter between its "build" and "finish" steps. */
export const stagedKey = (id: string) => `staging/rebase/${id}.filter`;

/** Short non-cryptographic hash (FNV-1a): ties a staged build to the recipe it was made from. */
export function quickHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

type FilterDbRow = Record<string, string | number | null>;

/**
 * After a NeverSink release: re-apply one filter's recipe to the new base and publish a new version.
 * With `split` (the queue), only the recipe is applied here: the text is staged in R2 and a
 * "finish" message does the rest (finishRebase), so no single run comes near the CPU limit.
 */
export async function rebaseFilter(env: Env, deps: Deps, id: string, opts: { split?: boolean } = {}): Promise<string> {
  const row = await env.DB.prepare("SELECT * FROM filters WHERE id = ? AND status != 'removed'").bind(id).first<FilterDbRow>();
  if (!row || !row.recipe_json) return "skipped: no recipe";
  const catalog = await latestCatalog(env);
  if (!catalog) return "skipped: no catalog";
  if (row.base_version === buildStamp(catalog.sha)) return "skipped: already on this release";
  const recipe = JSON.parse(String(row.recipe_json)) as Recipe;
  const entry = baseEntry(catalog, recipe.base);
  const bt = await baseText(env, entry);
  if (!entry || bt === null) {
    await env.DB.prepare("UPDATE filters SET status = 'attention', attention = ? WHERE id = ?").bind("Its NeverSink base filter is no longer available. Pick another strictness or style.", id).run();
    return "attention: base gone";
  }
  // Today's trade prices (older than a day and a half aren't trusted: the tiers stay fixed).
  const prices = freshSheet(await latestPrices(env), nowSec(deps));
  const applied = applyRecipe(bt, recipe, String(row.name), { prices });
  if (applied.report.skipped.length) {
    await env.DB.prepare("UPDATE filters SET status = 'attention', attention = ? WHERE id = ?")
      .bind(`${isOriginalLook(recipe.look) ? "An item tier update" : "NeverSink's update"} changed rules you edited: ${applied.report.skipped.slice(0, 5).join("; ")}`, id)
      .run();
    return "attention: changes don't fit";
  }
  if (opts.split) {
    await env.FILTERS.put(stagedKey(id), applied.text, {
      httpMetadata: { contentType: "text/plain; charset=utf-8" },
      customMetadata: { sha: catalog.sha, recipe: quickHash(String(row.recipe_json)) },
    });
    await env.SYNC_QUEUE.send({ kind: "rebase", filter_id: id, step: "finish" });
    return "built: finishing";
  }
  return publishRebuilt(env, deps, row, recipe, catalog, entry, bt, applied.text);
}

/** The queue's second step: fingerprint the staged build and publish it (see rebaseFilter). */
export async function finishRebase(env: Env, deps: Deps, id: string): Promise<string> {
  const row = await env.DB.prepare("SELECT * FROM filters WHERE id = ? AND status != 'removed'").bind(id).first<FilterDbRow>();
  if (!row || !row.recipe_json) return "skipped: no recipe";
  const catalog = await latestCatalog(env);
  if (!catalog) return "skipped: no catalog";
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
  const bt = await baseText(env, entry);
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
  // A rebuild queued by the daily price refresh (prices/ninja.ts): a patch version, and none when nothing moved.
  const priceRefresh = row.base_version === "prices";
  // Nothing changed (a NeverSink release doesn't touch a poe2filters.com look, and the other way round): no new version.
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
    basedOn: { type: row.fork_of ? "community" : "template", source: isOriginalLook(recipe.look) ? "poe2filters.com" : "NeverSink", filterId: row.fork_of ? String(row.fork_of) : `tpl_neversink_${entry.key}`, version: isOriginalLook(recipe.look) ? OWN_BASE_VERSION : catalog.sha.slice(0, 7) },
    version,
    changelog: first ? "First version" : priceRefresh ? "Currency tiers updated to today's trade prices." : isOriginalLook(recipe.look) ? "Item tiers updated; your changes were applied again." : "Updated to NeverSink's newest release; your changes were applied again.",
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


/** Queue a rebase for every live filter that keeps a recipe (one message each, to stay within limits). */
export async function enqueueRebases(env: Env): Promise<number> {
  const rows = await env.DB.prepare("SELECT id FROM filters WHERE status != 'removed' AND recipe_json IS NOT NULL").all<{ id: string }>();
  for (let i = 0; i < rows.results.length; i += 100) {
    await env.SYNC_QUEUE.sendBatch(rows.results.slice(i, i + 100).map((r) => ({ body: { kind: "rebase" as const, filter_id: r.id } })));
  }
  return rows.results.length;
}
