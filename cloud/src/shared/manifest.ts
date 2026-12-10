/**
 * The filter manifest (manifest.json beside every published filter.filter). One schema for the
 * website, the API, the editor and the desktop app. Bump SCHEMA_VERSION on breaking changes.
 */
import { ASCENDANCIES, BUILD_TAG_RE, CLASSES, CLASS_NAMES, MAX_BUILD_TAGS, PURPOSES, slugPart, STRICTNESS, type Strictness } from "./lists";

export const SCHEMA_VERSION = 1;

export interface BasedOn {
  type: "template" | "community" | "scratch";
  source?: string; // "poe2filters.com"
  filterId?: string; // "tpl_own_3-STRICT|NORMAL" or a community filter id
  version?: string;
}

export interface DiffLine {
  area: string;
  change: string;
}

export interface Manifest {
  schemaVersion: number;
  id: string;
  slug: string;
  name: string;
  author: { userId: string; displayName: string };
  description: string;
  purpose: string[];
  classes: string[];
  ascendancies: string[];
  buildTags: string[];
  strictness: Strictness;
  gameVersion: string;
  basedOn: BasedOn;
  version: string;
  changelog: string;
  diffSummary: DiffLine[];
  contentHash: string;
  blockHashes: string[];
  customSounds: string[];
  license: string;
  createdAt: string;
  updatedAt: string;
  stats: { downloads: number; ratingAvg: number; ratingCount: number };
}

/** What a player fills in before publishing. */
export interface PublishFields {
  name: string;
  description: string;
  purpose: string[];
  classes: string[];
  ascendancies: string[];
  buildTags: string[];
  strictness: Strictness;
  gameVersion: string;
  changelog?: string;
}

export const DESCRIPTION_MIN = 20;
export const DESCRIPTION_MAX = 600;
export const NAME_RE = /^[\x20-\x7E]{3,64}$/;
export const GAME_VERSION_RE = /^\d+\.\d+(\.\d+)?[a-z]?$/;

export interface FieldProblem {
  field: keyof PublishFields;
  message: string;
}

/** Plain-language problems with the publish form; empty = ready. Shared by the form and the API. */
export function checkFields(f: Partial<PublishFields>): FieldProblem[] {
  const out: FieldProblem[] = [];
  const name = (f.name ?? "").trim();
  if (!NAME_RE.test(name)) out.push({ field: "name", message: "Give it a name: 3 to 64 letters, numbers or symbols" });
  const d = (f.description ?? "").trim();
  if (d.length < DESCRIPTION_MIN) out.push({ field: "description", message: `Describe it in at least ${DESCRIPTION_MIN} characters (what's it for, what's special)` });
  if (d.length > DESCRIPTION_MAX) out.push({ field: "description", message: `Keep the description under ${DESCRIPTION_MAX} characters` });
  if (!f.purpose?.length) out.push({ field: "purpose", message: "Pick at least one purpose (leveling, mapping…)" });
  else if (f.purpose.some((p) => !(p in PURPOSES))) out.push({ field: "purpose", message: "Unknown purpose" });
  if (!f.classes?.length) out.push({ field: "classes", message: "Pick a class (or All classes)" });
  else if (f.classes.some((c) => c !== "Any" && !CLASS_NAMES.includes(c))) out.push({ field: "classes", message: "Unknown class" });
  if (f.ascendancies?.some((a) => !ASCENDANCIES.includes(a))) out.push({ field: "ascendancies", message: "Unknown ascendancy" });
  else if (f.ascendancies?.length && f.classes?.length) {
    const ok = f.ascendancies.every((a) => f.classes!.some((c) => CLASSES[c]?.includes(a)));
    if (!ok) out.push({ field: "ascendancies", message: "Each ascendancy must belong to one of the picked classes" });
  }
  if ((f.buildTags?.length ?? 0) > MAX_BUILD_TAGS) out.push({ field: "buildTags", message: `At most ${MAX_BUILD_TAGS} build tags` });
  else if (f.buildTags?.some((t) => !BUILD_TAG_RE.test(t))) out.push({ field: "buildTags", message: "Build tags: short, lowercase words (e.g. bow, lightning)" });
  if (!f.strictness || !STRICTNESS.includes(f.strictness)) out.push({ field: "strictness", message: "Pick a strictness" });
  if (!f.gameVersion || !GAME_VERSION_RE.test(f.gameVersion)) out.push({ field: "gameVersion", message: "Game version looks like 0.5 or 0.5.2" });
  return out;
}

/** class-build-purpose-strictness, generated (players never type slugs). */
export function makeSlug(f: Pick<PublishFields, "classes" | "ascendancies" | "buildTags" | "purpose" | "strictness">): string {
  const cls = f.ascendancies[0] ?? (f.classes.length === 1 && f.classes[0] !== "Any" ? f.classes[0] : "all-classes");
  const build = f.buildTags[0] ?? "";
  return [cls, build, f.purpose[0] ?? "general", f.strictness].filter(Boolean).map(slugPart).join("-");
}

/** Checks a manifest read from storage or the network. */
export function manifestProblem(m: unknown): string | null {
  if (!m || typeof m !== "object") return "Manifest must be an object";
  const x = m as Manifest;
  if (x.schemaVersion !== SCHEMA_VERSION) return `Unsupported manifest version ${String(x.schemaVersion)}`;
  for (const k of ["id", "slug", "name", "version", "contentHash"] as const) if (typeof x[k] !== "string" || !x[k]) return `Manifest needs ${k}`;
  if (!Array.isArray(x.blockHashes) || !Array.isArray(x.diffSummary)) return "Manifest needs blockHashes and diffSummary";
  const p = checkFields(x);
  return p.length ? p[0].message : null;
}

/** 1.2.3 -> 1.2.4 (minor bump when the base changed underneath). */
export function bumpVersion(v: string, part: "major" | "minor" | "patch" = "patch"): string {
  const [a, b, c] = v.split(".").map((n) => Number(n) || 0);
  if (part === "major") return `${a + 1}.0.0`;
  if (part === "minor") return `${a}.${b + 1}.0`;
  return `${a}.${b}.${c + 1}`;
}
