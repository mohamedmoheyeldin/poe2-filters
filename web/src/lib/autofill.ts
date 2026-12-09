/**
 * Publish page: suggestions for every field, worked out from the filter open in the editor (its
 * choices on the Presets steps, the filter details set where it is saved, its changes) and, for a new version, the
 * version already published. Each suggestion says where it came from; the player can change all of it.
 */
import type { Recipe } from "@filter/recipe";
import { isOriginalLook, templateById } from "@filter/template";
import { BUILD_TAG_RE, CLASS_WEAPONS, MAX_BUILD_TAGS, STRICTNESS, STRICTNESS_NAMES, type Strictness } from "@shared/lists";
import { DESCRIPTION_MAX, DESCRIPTION_MIN, type DiffLine, type PublishFields } from "@shared/manifest";

/** The editor's game stages (Presets step 1), by index: name and what they're for. */
const STAGES: [name: string, purpose: string][] = [
  ["the campaign", "leveling"], ["the interludes", "leveling"], ["early maps", "mapping"],
  ["early endgame", "endgame"], ["late endgame", "endgame"], ["very late endgame", "endgame"],
];
const STYLE_NAMES: Record<string, string> = { NORMAL: "Normal", DARKMODE: "Dark Mode", CUSTOMSOUNDS: "Custom Sounds" };

/** A published filter, as /api/filters/<id> returns it (the parts used here). */
export interface Published {
  name?: string;
  description?: string;
  purpose?: string[];
  classes?: string[];
  ascendancies?: string[];
  buildTags?: string[];
  gameVersion?: string;
}

export type Field = keyof PublishFields;
export interface Suggestion {
  fields: Partial<PublishFields>;
  /** Where each suggestion came from, in a few words ("your filter's description"). */
  from: Partial<Record<Field, string>>;
}

const cap = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);

export function lookName(r: Recipe): string {
  if (isOriginalLook(r.look)) return templateById(r.look?.id)?.name ?? "poe2filters.com";
  const st = r.base.style;
  return `NeverSink's ${STYLE_NAMES[st] ?? st.charAt(0) + st.slice(1).toLowerCase()}`;
}

/** The stage index chosen on Presets, else the one that matches the strictness. */
function stageOf(r: Recipe): number | null {
  const p = r.prefs?.stage;
  if (typeof p === "number" && STAGES[p]) return p;
  const lv = r.base.level - (r.prefs?.ssf ? 0 : 1);
  return STAGES[lv] ? lv : null;
}

export function buildTagsOf(r: Recipe): string[] {
  return String(r.prefs?.endgame ?? "")
    .split(",")
    .map((w) => w.trim().toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/\s+/g, " "))
    .filter((t) => BUILD_TAG_RE.test(t))
    .slice(0, MAX_BUILD_TAGS);
}

/** A description in plain words: the look, how strict, who it's for, and what's changed. */
export function draftDescription(r: Recipe, summary: DiffLine[]): string {
  const stage = stageOf(r);
  const cls = typeof r.prefs?.cls === "string" && CLASS_WEAPONS[r.prefs.cls] ? r.prefs.cls : null;
  const strict = STRICTNESS_NAMES[STRICTNESS[r.base.level] as Strictness] ?? "Regular";
  const who = [stage !== null ? STAGES[stage][0] : "", cls ? `${cls} players` : ""].filter(Boolean).join(", for ");
  let text = `${lookName(r)} look, ${strict} strictness${who ? `, for ${who}` : ""}${r.prefs?.ssf ? ", Solo Self-Found" : ""}.`;
  const changes = summary.filter((l) => l.area !== "Look").slice(0, 3).map((l) => `${l.area}: ${l.change}`);
  if (changes.length) text += ` Changes: ${changes.join("; ")}.`;
  if (text.length < DESCRIPTION_MIN) text += isOriginalLook(r.look) ? " Made with poe2filters.com." : " Built on NeverSink's filter.";
  return cap(text, DESCRIPTION_MAX);
}

/** "What's new": the change lines this version has that the published one didn't, and the ones it dropped. */
export function draftChangelog(now: DiffLine[], before: DiffLine[]): string {
  const key = (l: DiffLine) => `${l.area}|${l.change}`;
  const had = new Set(before.map(key));
  const has = new Set(now.map(key));
  const added = now.filter((l) => !had.has(key(l))).map((l) => `${l.area}: ${l.change}`);
  const removed = before.filter((l) => !has.has(key(l))).map((l) => `No longer: ${l.area}, ${l.change}`);
  return cap([...added, ...removed].slice(0, 6).join("\n"), 500);
}

export function suggest(r: Recipe, name: string, summary: DiffLine[], published?: Published | null, before?: DiffLine[] | null): Suggestion {
  const fields: Partial<PublishFields> = {};
  const from: Partial<Record<Field, string>> = {};
  const set = <K extends Field>(k: K, v: PublishFields[K] | undefined, src: string) => {
    if (v === undefined || (Array.isArray(v) && !v.length) || v === "") return;
    fields[k] = v;
    from[k] = src;
  };

  set("name", published?.name || name, published?.name ? "your published version" : "your filter's name");

  const own = (r.meta?.description ?? "").trim();
  if (own.length >= DESCRIPTION_MIN) set("description", cap(own, DESCRIPTION_MAX), "your filter details");
  else if (published?.description) set("description", published.description, "your published version");
  else if (summary.length) set("description", draftDescription(r, summary), "your stage, look and changes");

  const stage = stageOf(r);
  const purpose = published?.purpose?.length ? published.purpose : [...(stage !== null ? [STAGES[stage][1]] : []), ...(r.prefs?.ssf ? ["ssf"] : [])];
  set("purpose", purpose, published?.purpose?.length ? "your published version" : "your game stage");

  const cls = typeof r.prefs?.cls === "string" && CLASS_WEAPONS[r.prefs.cls] ? r.prefs.cls : null;
  if (cls) set("classes", [cls], "your campaign class");
  else if (published?.classes?.length) set("classes", published.classes, "your published version");
  if (published?.ascendancies?.length && (!cls || published.classes?.[0] === cls)) set("ascendancies", published.ascendancies, "your published version");

  const tags = buildTagsOf(r);
  if (tags.length) set("buildTags", tags, "your endgame weapons");
  else if (published?.buildTags?.length) set("buildTags", published.buildTags, "your published version");

  set("strictness", STRICTNESS[r.base.level] as Strictness, "your strictness");
  if (published?.gameVersion) set("gameVersion", published.gameVersion, "your published version");
  if (before) set("changelog", draftChangelog(summary, before), "what changed since your published version");
  return { fields, from };
}
