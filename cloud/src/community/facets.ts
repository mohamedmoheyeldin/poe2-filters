/**
 * Search facets for /api/filters beyond class, purpose and strictness: the look and its mood, how
 * loud the filter is, its sound pack, its economy and price rules, and popularity. Most of these
 * live in the filter's recipe (recipe_json), read with SQLite's json_extract.
 */
import { FAMILIES, libraryOf, NEVERSINK_LOOK, SOUND_PACKS, TEMPLATES } from "../filter/template";

/** The filter's look: a template id, "neversink" for NeverSink's own look, or NULL (a hand-written filter). */
export const LOOK_SQL = `(CASE WHEN f.source = 'neversink' THEN '${NEVERSINK_LOOK}' WHEN f.recipe_json IS NULL THEN NULL
  ELSE COALESCE(json_extract(f.recipe_json, '$.look.id'), 'ember') END)`;

const QUIET_PACKS = ["soft", "stream", "bigonly"];
const LOUD_PACKS = ["everything"];
const ids = (xs: string[]) => xs.map((x) => `'${x.replace(/[^a-z0-9-]/g, "")}'`).join(",") || "''";
const familyIds = (fam: string) => TEMPLATES.filter((t) => t.family === fam).map((t) => t.id);

/** How loud: off (no sounds), quiet, loud or normal. NULL for filters without a recipe. */
export const LOUDNESS_SQL = `(CASE
  WHEN f.recipe_json IS NULL THEN (CASE WHEN f.source = 'neversink' THEN 'normal' ELSE NULL END)
  WHEN json_extract(f.recipe_json, '$.global.noSounds') = 1 THEN 'off'
  WHEN json_extract(f.recipe_json, '$.look.sounds') = 'quiet' OR json_extract(f.recipe_json, '$.look.pack') IN (${ids(QUIET_PACKS)})
    OR (json_extract(f.recipe_json, '$.look.pack') IS NULL AND ${LOOK_SQL} IN (${ids(familyIds("quiet"))})) THEN 'quiet'
  WHEN json_extract(f.recipe_json, '$.look.sounds') = 'loud' OR json_extract(f.recipe_json, '$.look.pack') IN (${ids(LOUD_PACKS)})
    OR (json_extract(f.recipe_json, '$.look.pack') IS NULL AND ${LOOK_SQL} IN (${ids(familyIds("loud"))})) THEN 'loud'
  ELSE 'normal' END)`;

/** Moods players search by: every look family, plus the looks' own tags. */
export function moodLooks(mood: string): string[] {
  const m = mood.toLowerCase();
  return TEMPLATES.filter((t) => t.family === m || t.tags.includes(m)).map((t) => t.id);
}
export const MOODS: string[] = [...new Set([...FAMILIES.map((f) => f.id), ...TEMPLATES.flatMap((t) => t.tags)])];

/** Adds the facet conditions in `p` to `where` and `args`. */
export function facetWhere(p: URLSearchParams, where: string[], args: unknown[], now: number) {
  const look = p.get("look");
  if (look && /^[a-z0-9-]{2,30}$/.test(look)) { where.push(`${LOOK_SQL} = ?`); args.push(look); }
  const mood = p.get("mood");
  if (mood && MOODS.includes(mood)) {
    const looks = moodLooks(mood);
    // NeverSink's dark styles count as dark too.
    const ns = mood === "dark" ? " OR (f.source = 'neversink' AND f.base_key LIKE '%|DARK%')" : "";
    where.push(`(${LOOK_SQL} IN (${ids(looks)})${ns})`);
  }
  const loud = p.get("loudness");
  if (loud && ["off", "quiet", "normal", "loud"].includes(loud)) { where.push(`${LOUDNESS_SQL} = ?`); args.push(loud); }
  const pack = p.get("pack");
  if (pack && SOUND_PACKS.some((s) => s.id === pack)) { where.push("json_extract(f.recipe_json, '$.look.pack') = ?"); args.push(pack); }
  const economy = p.get("economy");
  if (economy === "live" || economy === "hardcore" || economy === "neversink") {
    // Trade prices are on by default: no economy means the league's live prices.
    where.push("f.recipe_json IS NOT NULL AND COALESCE(json_extract(f.recipe_json, '$.economy'), 'live') = ?");
    args.push(economy);
  }
  if (p.get("priceRules") === "1") where.push("json_extract(f.recipe_json, '$.priceRules') IS NOT NULL");
  const num = (k: string) => { const v = Number(p.get(k)); return p.get(k) && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null; };
  const minDl = num("minDownloads"), maxDl = num("maxDownloads");
  if (minDl !== null) { where.push("f.downloads >= ?"); args.push(minDl); }
  if (maxDl !== null) { where.push("f.downloads <= ?"); args.push(maxDl); }
  const minRating = Number(p.get("minRating"));
  if (minRating > 0 && minRating <= 5) { where.push("f.rating_count > 0 AND f.rating_sum * 1.0 / f.rating_count >= ?"); args.push(minRating); }
  const days = num("updatedWithin");
  if (days) { where.push("f.updated_at >= ?"); args.push(now - days * 86400); }
}

/** Look and loudness for a filter card. `swatch` (background, currency, map, unique colors) lets the
 *  desktop app draw the look's sample labels without its own copy of the templates. */
export function cardFacets(r: Record<string, unknown>): { look: string | null; loudness: string | null; pack: string | null; priceRules: boolean; swatch: string[] | null; library?: string | null; build?: string[] } {
  let rec: { look?: { id?: string; sounds?: string; pack?: string; library?: string }; global?: { noSounds?: boolean }; priceRules?: unknown; rules?: { id?: string; on?: boolean; name?: string }[] } | null = null;
  try { rec = r.recipe_json ? JSON.parse(String(r.recipe_json)) : null; } catch { rec = null; }
  if (r.source === "neversink") return { look: NEVERSINK_LOOK, loudness: "normal", pack: null, priceRules: false, swatch: null };
  if (!rec) return { look: null, loudness: null, pack: null, priceRules: false, swatch: null };
  const look = rec.look?.id ?? "ember";
  const tpl = TEMPLATES.find((t) => t.id === look);
  const fam = tpl?.family;
  const pack = rec.look?.pack ?? null;
  const loudness = rec.global?.noSounds ? "off"
    : rec.look?.sounds === "quiet" || (pack && QUIET_PACKS.includes(pack)) || (!pack && fam === "quiet") ? "quiet"
    : rec.look?.sounds === "loud" || (pack && LOUD_PACKS.includes(pack)) || (!pack && fam === "loud") ? "loud" : "normal";
  // Our own sound pack the filter plays when the player has its files (null: the game's alerts only).
  const library = !tpl || rec.global?.noSounds ? null : libraryOf(tpl, { library: rec.look?.library });
  // What the filter's class, armor and ascendancy presets do, in their own words.
  const build = (rec.rules ?? []).filter((x) => x.on !== false && typeof x.id === "string" && x.id.startsWith("preset-") && typeof x.name === "string").map((x) => String(x.name)).slice(0, 6);
  return { look, loudness, pack, priceRules: !!rec.priceRules, swatch: tpl?.swatch ?? null, library, build };
}
