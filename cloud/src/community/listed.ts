/**
 * Filters the site lists by itself on /filters, so players have plenty to start from:
 *   - every filter in NeverSink's PoE2 repository, unchanged ("From NeverSink"), one row per
 *     catalog entry, refreshed on each release (the text is the release copy in R2);
 *   - starter filters made by poe2filters.com ("Made by PoE2 Filters"): a recipe per class and
 *     purpose, built on NeverSink's filter and re-applied to every release like any editor filter.
 * syncListed is idempotent and cheap when nothing changed: run after each release and from the cron.
 */
import { getMeta, setMeta } from "../db/meta";
import { applyClassRule, applyEndgameRules } from "../filter/presets";
import type { CustomRule, Recipe } from "../filter/recipe";
import type { RGBA } from "../filter/style";
import { filterVersion, type CatalogEntry } from "../github/catalog";
import { latestCatalog } from "../github/release";
import { CLASS_NAMES, CLASS_WEAPONS, STRICTNESS, STRICTNESS_NAMES } from "../shared/lists";
import { makeSlug, type PublishFields } from "../shared/manifest";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";

export const NEVERSINK_OWNER = "src_neversink";
export const SITE_OWNER = "src_poe2filters";
/** Same default as the publish form. */
const GAME_VERSION = "0.5";

const list = (a: string[]) => `,${a.join(",")},`;
const idPart = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const neverSinkId = (key: string) => `flt_ns${idPart(key)}`;

const STYLE_WORDS: Record<string, string> = { NORMAL: "", DARKMODE: "Dark Mode", CUSTOMSOUNDS: "Custom Sounds" };
const styleWord = (s: string) => STYLE_WORDS[s] ?? s.charAt(0) + s.slice(1).toLowerCase();
/** What each strictness is good for (NeverSink's own advice, in short). */
const PURPOSE_BY_LEVEL = [["leveling"], ["leveling", "mapping"], ["mapping"], ["mapping", "endgame"], ["endgame"], ["endgame", "farming"], ["endgame", "farming"]];

function neverSinkRow(e: CatalogEntry) {
  const strictness = STRICTNESS[e.level] ?? "strict";
  const style = styleWord(e.style);
  const description = `NeverSink's ${STRICTNESS_NAMES[strictness]} filter${style ? ` in the ${style} style` : ""}, exactly as NeverSink publishes it. Updated here automatically whenever NeverSink releases a new version.`;
  return { id: neverSinkId(e.key), name: e.default_name, description, strictness, purpose: PURPOSE_BY_LEVEL[e.level] ?? ["mapping"] };
}

// ---------------------------------------------------------------------------------------------
// Starter filters. Every description says plainly what the filter changes; nothing is invented.

export interface Starter {
  id: string;
  fields: Omit<PublishFields, "ascendancies" | "buildTags" | "gameVersion" | "changelog"> & { buildTags?: string[] };
  recipe: Recipe;
}

const GOLD: RGBA = [232, 194, 122, 255];
const WHITE: RGBA = [255, 255, 255, 255];
const rule = (id: string, name: string, action: "Show" | "Hide", conds: string[], style: CustomRule["style"] = {}): CustomRule => ({ id, on: true, name, action, conds, style, cont: false });
const recipeWith = (level: number, style: string, edit: (r: Recipe) => void = () => {}): Recipe => {
  const r: Recipe = { v: 1, base: { level, style } };
  edit(r);
  return r;
};
const ARMOUR = ["Body Armours", "Helmets", "Gloves", "Boots"];
const JEWELLERY = ["Rings", "Amulets", "Belts"];
const q = (xs: string[]) => xs.map((x) => `"${x}"`).join(" ");

export function starters(): Starter[] {
  const out: Starter[] = [];
  for (const c of CLASS_NAMES) {
    const weapons = CLASS_WEAPONS[c] ?? [];
    out.push({
      id: `flt_p2f${idPart(c)}campaign`,
      fields: {
        name: `${c} Campaign Starter`,
        description: `NeverSink's Regular filter for levelling a ${c}. Until area level 65, normal and magic weapons a ${c} can't use (anything but ${weapons.join(", ")}) are hidden, so the ground stays readable.`,
        purpose: ["leveling"], classes: [c], strictness: "regular",
      },
      recipe: recipeWith(1, "NORMAL", (r) => { applyClassRule(r, c); r.prefs = { cls: c }; }),
    });
    out.push({
      id: `flt_p2f${idPart(c)}maps`,
      fields: {
        name: `${c} Mapping Starter`,
        description: `NeverSink's Strict filter for a ${c} in maps. From area level 65, rare ${weapons.join(", ")} always show with a gold border, and normal and magic weapons a ${c} doesn't use are hidden.`,
        purpose: ["mapping", "endgame"], classes: [c], strictness: "strict",
      },
      recipe: recipeWith(3, "NORMAL", (r) => { applyEndgameRules(r, weapons, true); r.prefs = { endgame: weapons.join(","), endgameHide: true }; }),
    });
  }
  out.push(
    {
      id: "flt_p2fssfjewellery",
      fields: {
        name: "Solo Self-Found Starter",
        description: "NeverSink's Semi-Strict filter for solo self-found play: one step softer than Strict, and every rare ring, amulet and belt shows with a gold border, so you can check them for upgrades.",
        purpose: ["ssf", "leveling", "mapping"], classes: ["Any"], strictness: "semi-strict",
      },
      recipe: recipeWith(2, "NORMAL", (r) => { r.rules = [rule("p2f-ssf-jewellery", "Show every rare ring, amulet and belt", "Show", ["Rarity == Rare", `Class == ${q(JEWELLERY)}`], { border: GOLD, size: 38 })]; }),
    },
    {
      id: "flt_p2fracing",
      fields: {
        name: "Campaign Racing Starter",
        description: "NeverSink's Semi-Strict filter for racing through the campaign: until area level 65, normal and magic weapons and armour are hidden, so only rares, uniques, currency and gems catch your eye.",
        purpose: ["racing", "leveling"], classes: ["Any"], strictness: "semi-strict",
      },
      recipe: recipeWith(2, "NORMAL", (r) => {
        const gear = [...new Set([...Object.values(CLASS_WEAPONS).flat(), ...ARMOUR])];
        r.rules = [rule("p2f-race-hide", "Racing: hide normal and magic weapons and armour", "Hide", ["AreaLevel < 65", "Rarity <= Magic", `Class == ${q(gear)}`])];
      }),
    },
    {
      id: "flt_p2fcrafting",
      fields: {
        name: "Crafting Bases Starter",
        description: "NeverSink's Semi-Strict filter for crafters: every normal ring, amulet and belt shows with a white border at every area level, so you always have bases to craft on.",
        purpose: ["crafting", "mapping"], classes: ["Any"], strictness: "semi-strict",
      },
      recipe: recipeWith(2, "NORMAL", (r) => { r.rules = [rule("p2f-craft-bases", "Show every normal ring, amulet and belt", "Show", ["Rarity == Normal", `Class == ${q(JEWELLERY)}`], { border: WHITE, size: 36 })]; }),
    },
    {
      id: "flt_p2flargelabels",
      fields: {
        name: "Large Labels Strict",
        description: "NeverSink's Strict filter with bigger labels: every label is at least size 30, keeping NeverSink's order from small to large. Easier to read on big or far-away screens.",
        purpose: ["mapping", "endgame"], classes: ["Any"], strictness: "strict",
      },
      recipe: recipeWith(3, "NORMAL", (r) => { r.global = { sizeMin: 30 }; }),
    },
    {
      id: "flt_p2fdarkendgame",
      fields: {
        name: "Dark Endgame Very Strict",
        description: "NeverSink's Very Strict filter in the Dark Mode style, with every label two sizes larger. For late maps, when only valuable drops should show.",
        purpose: ["endgame", "farming"], classes: ["Any"], strictness: "very-strict",
      },
      recipe: recipeWith(4, "DARKMODE", (r) => { r.fontShift = 2; }),
    },
    {
      id: "flt_p2fbossing",
      fields: {
        name: "Bossing Uber Strict",
        description: "NeverSink's Uber Strict filter with every shown label at the largest size, so the few drops worth picking up stand out in a busy boss fight.",
        purpose: ["bossing", "endgame"], classes: ["Any"], strictness: "uber-strict",
      },
      recipe: recipeWith(5, "NORMAL", (r) => { r.global = { maxSize: true }; }),
    },
  );
  return out;
}

/** Brings the listed filters in line with the latest NeverSink release. Returns how many rows changed. */
export async function syncListed(env: Env, deps: Deps, force = false): Promise<number> {
  const catalog = await latestCatalog(env);
  if (!catalog) return 0;
  // NeverSink's version: from the changelog when it's been read, else from a filter's header.
  let relVersion = (await env.DB.prepare("SELECT version FROM releases WHERE sha = ?").bind(catalog.sha).first<{ version: string | null }>().catch(() => null))?.version ?? null;
  if (!relVersion && catalog.entries[0]) {
    const head = await env.FILTERS.get(catalog.entries[0].r2_key, { range: { offset: 0, length: 4000 } });
    const v = head ? filterVersion(await head.text(), catalog.sha) : null;
    if (v && v !== catalog.sha.slice(0, 7)) relVersion = v;
  }
  const listed = await getMeta(env, "listed_sha");
  const done = `${catalog.sha}|${relVersion ?? ""}`;
  if (!force && listed === done) return 0;
  const now = nowSec(deps);
  const sha7 = catalog.sha.slice(0, 7);
  const version = relVersion || sha7;
  // The owners (also made by migration 0011; repeated so a wiped database still works).
  const stmts: D1PreparedStatement[] = [
    env.DB.prepare("INSERT OR IGNORE INTO users (account_uuid, account_name, auto_update, status, signin_expires_at, created_at) VALUES (?, 'NeverSink', 0, 'listed', 0, 0), (?, 'PoE2 Filters', 0, 'listed', 0, 0)")
      .bind(NEVERSINK_OWNER, SITE_OWNER),
  ];

  // NeverSink's own filters: upsert every catalog entry, retire the ones that are gone.
  const keep: string[] = [];
  for (const e of catalog.entries) {
    const r = neverSinkRow(e);
    keep.push(r.id);
    stmts.push(env.DB.prepare(
      `INSERT INTO filters (id, slug, kind, owner_uuid, name, description, purpose, classes, ascendancies, build_tags, strictness, game_version,
         base_key, base_version, version, content_hash, block_hashes, diff_json, source, text_key, status, created_at, updated_at)
       VALUES (?, ?, 'filter', ?, ?, ?, ?, ',Any,', ',,', ',neversink,', ?, ?, ?, ?, ?, ?, '[]', '[]', 'neversink', ?, 'live', ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, purpose = excluded.purpose, strictness = excluded.strictness,
         base_version = excluded.base_version, content_hash = excluded.content_hash, text_key = excluded.text_key, status = 'live',
         updated_at = CASE WHEN filters.version = excluded.version THEN filters.updated_at ELSE excluded.updated_at END, version = excluded.version`,
    ).bind(
      r.id, `neversink-${makeSlug({ classes: ["Any"], ascendancies: [], buildTags: [], purpose: r.purpose, strictness: r.strictness })}-${idPart(e.style)}`, NEVERSINK_OWNER,
      r.name, r.description, list(r.purpose), r.strictness, GAME_VERSION, e.key, sha7, version, `blob:${e.blob}`, e.r2_key, now, now,
    ));
  }
  if (version !== sha7) stmts.push(env.DB.prepare("DELETE FROM filter_versions WHERE version = ? AND filter_id IN (SELECT id FROM filters WHERE source = 'neversink')").bind(sha7));
  for (const id of keep) {
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO filter_versions (filter_id, version, content_hash, changelog, base_version, created_at) VALUES (?, ?, '', ?, ?, ?)")
      .bind(id, version, "NeverSink's release, unchanged.", sha7, now));
  }
  stmts.push(env.DB.prepare(`UPDATE filters SET status = 'removed' WHERE source = 'neversink' AND status = 'live' AND id NOT IN (${keep.map(() => "?").join(",") || "''"})`).bind(...keep));

  // Starter filters: added once (status 'pending' until the first rebase builds them), then
  // rebuilt on every release by the usual rebase of recipe filters.
  for (const s of starters()) {
    const f = s.fields;
    stmts.push(env.DB.prepare(
      `INSERT OR IGNORE INTO filters (id, slug, kind, owner_uuid, name, description, purpose, classes, ascendancies, build_tags, strictness, game_version,
         base_key, version, content_hash, block_hashes, diff_json, recipe_json, source, status, created_at, updated_at)
       VALUES (?, ?, 'filter', ?, ?, ?, ?, ?, ',,', ?, ?, ?, 'pending', '0.0.0', '', '[]', '[]', ?, 'poe2filters', 'pending', ?, ?)`,
    ).bind(
      s.id, makeSlug({ ...f, ascendancies: [], buildTags: f.buildTags ?? [] }), SITE_OWNER, f.name, f.description, list(f.purpose), list(f.classes),
      list(f.buildTags ?? []), f.strictness, GAME_VERSION, JSON.stringify(s.recipe), now, now,
    ));
  }
  const res = await env.DB.batch(stmts);
  const changed = res.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
  // New starters are built right away (queued: applying a recipe is real work).
  const pending = await env.DB.prepare("SELECT id FROM filters WHERE source = 'poe2filters' AND status = 'pending'").all<{ id: string }>();
  if (pending.results.length) await env.SYNC_QUEUE.sendBatch(pending.results.map((r) => ({ body: { kind: "rebase" as const, filter_id: r.id } })));
  await setMeta(env, "listed_sha", done);
  log("listed_synced", { sha: sha7, neversink: catalog.entries.length, pending: pending.results.length });
  return changed;
}
