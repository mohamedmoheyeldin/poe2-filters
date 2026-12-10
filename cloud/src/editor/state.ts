/** Editor state: the open filter (a recipe), the NeverSink base, the computed output, history. */
import { parse, type Block, type Node } from "../filter/parse";
import { applyRecipe, HIDDEN, itemTiers, tierLists, USER_HIDDEN_TIER, type ApplyReport, type Recipe, type TierInfo } from "../filter/recipe";
import { readStyle, type Style } from "../filter/style";
import { sectionOf } from "../filter/layout";
import { freshSheet, isPriceSheet, type PriceSheet } from "../filter/prices";
import { publicFetch } from "../shared/public-fetch";
import { mainName } from "../filter/mains";
import { DEFAULT_TEMPLATE, isOriginalLook } from "../filter/template";

export interface CatalogFilter {
  key: string;
  strictness: string;
  level: number;
  style: string;
  default_name: string;
}
export interface Catalog {
  sha: string | null;
  release?: { version: string | null; committed_at: number | null; changes: { title: string; lines: string[] }[]; source: string };
  filters: CatalogFilter[];
}
export interface Me {
  account_name: string;
  csrf?: string;
  demo?: boolean;
}
export interface Doc {
  id: string;
  name: string;
  recipe: Recipe;
  /** Set when this filter follows a shared one: share id + version we last pulled. */
  follows?: { id: string; version: string; name: string };
  /** Community filter this was forked from (credited when published). */
  forkOf?: string;
  /** Community filter id once published (new versions publish onto it). */
  publishedId?: string;
  /** An update to another player's filter (its creator lets the community update it): Publish sends it there. */
  updateOf?: { id: string; name: string; version: string };
  /** Gallery share id once published. */
  share?: string;
  /** Saved to the account (server copy) and whether it's kept on the PoE account. */
  account?: { synced: boolean };
}

/** One rule group in the filter (a NeverSink type), for the Looks tab and the tier lists. */
export interface TypeGroup {
  type: string;
  section: string; // "[[2700]] Currency - SPECIAL"
  title: string; // "Distilled Emotions (Delirium)"
  tiers: { tier: string; blocks: number[]; style: Style; action: string; sample: string }[];
}

export const S = {
  catalog: null as Catalog | null,
  me: null as Me | null,
  /** pathofexile.com sign-in and sync offered (off until GGG approves). */
  poeSync: false,
  doc: null as unknown as Doc,
  baseText: "",
  baseKey: "",
  baseNodes: [] as Node[],
  /** type -> item -> tier, in the NeverSink base (to show what moved, and to undo moves). */
  baseItemTiers: new Map<string, Map<string, string>>(),
  baseStyles: new Map<string, Style>(),
  /** Today's trade prices (via /api/prices): a poe2filters.com look sorts currency with them. */
  prices: null as PriceSheet | null,
  out: { text: "", nodes: [] as Node[], report: { skipped: [] } as ApplyReport, lists: new Map<string, TierInfo[]>(), lineOf: [] as number[] },
  groups: [] as TypeGroup[],
  history: [] as string[],
  future: [] as string[],
};

const listeners: (() => void)[] = [];
export const onChange = (f: () => void) => listeners.push(f);
const emit = () => listeners.forEach((f) => f());

export const newId = () => {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return [...b].map((x) => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"[x & 63]).join("");
};

export function blankRecipe(level = 2, style = "NORMAL"): Recipe {
  return { v: 1, base: { level, style } };
}

// ---------- server ----------

/** The publisher key and profile saved by the website (/publisher), shared through localStorage. */
export function savedPublisher(): { key: string; publisher: { id: string; displayName: string; tag: string }; backedUp?: boolean } | null {
  try {
    const v = JSON.parse(localStorage.getItem("poe2f.publisher") || "null");
    return v && /^p2fk_[A-Za-z0-9_-]{43}$/.test(v.key) ? v : null;
  } catch {
    return null;
  }
}

/** GET with patience: when the server says "too many requests" (or is briefly down), wait and try again (up to 4 times). */
export async function fetchRetry(url: string, init: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init);
    if ((res.status !== 429 && res.status !== 503) || attempt >= 3) return res;
    const wait = Math.min(15, Number(res.headers.get("retry-after")) || 2 ** (attempt + 1));
    await new Promise((ok) => setTimeout(ok, wait * 1000));
  }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const key = savedPublisher()?.key;
  if (key && path.startsWith("/api/")) headers["x-publisher-key"] = key;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.method && opts.method !== "GET" && S.me?.csrf) headers["x-csrf-token"] = S.me.csrf;
  const send = !opts.method || opts.method === "GET" ? fetchRetry : fetch;
  const res = await send(path, { method: opts.method ?? "GET", headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body), credentials: "same-origin" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message: string } };
  if (!res.ok) throw new Error(data.error?.message ?? `Request failed (${res.status})`);
  return data;
}

const baseCache = new Map<string, string>();
export async function loadBase(level: number, style: string): Promise<void> {
  const key = `${level}|${style}`;
  let text = baseCache.get(key);
  if (text === undefined) {
    const res = await publicFetch(`/api/editor/base?level=${level}&style=${encodeURIComponent(style)}`, (p) => fetchRetry(p, { credentials: "same-origin" }));
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: { message: string } }).error?.message ?? "Couldn't load the base filter");
    text = await res.text();
    baseCache.set(key, text);
  }
  S.baseText = text;
  S.baseKey = key;
  lookedKey = "";
  if (!pricesTried) {
    pricesTried = true;
    // From the public data file when there is one (no Worker request), else the API.
    const res = await publicFetch("/api/prices", (path) => fetchRetry(path, { credentials: "same-origin" })).catch(() => null);
    const p = res?.ok ? await res.json().catch(() => null) : null;
    // Prices too old aren't used: the tiers stay fixed instead of following wrong ones.
    S.prices = isPriceSheet(p) ? freshSheet(p, Date.now() / 1000) : null;
  }
  refreshLookedBase();
}

let lookedKey = "";
let pricesTried = false;
/**
 * The base as the player sees it before their own changes: NeverSink's rules drawn with the
 * filter's look (a poe2filters.com template, or NeverSink's own). "What changed" is measured
 * against this, so picking a look doesn't count as changing every rule.
 */
function refreshLookedBase(): void {
  const look = S.doc?.recipe?.look;
  const economy = S.doc?.recipe?.economy;
  const key = `${S.baseKey}|${JSON.stringify(look ?? null)}|${economy ?? ""}|${S.prices?.at ?? 0}`;
  if (key === lookedKey) return;
  lookedKey = key;
  S.baseNodes = parse(S.baseText && S.doc?.recipe ? applyRecipe(S.baseText, { v: 1, base: S.doc.recipe.base, look, economy }, undefined, { prices: S.prices }).text : S.baseText);
  // Tiers as the player starts from them (NeverSink's tiers and the look), to show what they moved.
  S.baseItemTiers = new Map([...tierLists(S.baseNodes)].map(([t, tiers]) => [t, itemTiers(tiers)]));
  S.baseStyles = new Map();
  for (const n of S.baseNodes) if (n.kind === "block" && n.type && n.tier && !S.baseStyles.has(`${n.type}|${n.tier}`)) S.baseStyles.set(`${n.type}|${n.tier}`, readStyle(n));
}

// ---------- computing ----------

export function recompute(): void {
  refreshLookedBase();
  const { text, report } = applyRecipe(S.baseText, S.doc.recipe, S.doc.name, { prices: S.prices });
  S.out.text = text;
  S.out.report = report;
  S.out.nodes = parse(text);
  S.out.lists = tierLists(S.out.nodes);
  // 1-based line number of each node in the output.
  let line = 1;
  S.out.lineOf = S.out.nodes.map((n) => {
    const at = line;
    line += n.kind === "raw" ? 1 : 1 + n.lines.length;
    return at;
  });
  S.groups = groupsOf(S.out.nodes);
}


export function groupsOf(nodes: Node[]): TypeGroup[] {
  const byType = new Map<string, TypeGroup>();
  let section = "Start";
  let sub = "";
  nodes.forEach((n, i) => {
    if (n.kind === "raw") {
      const m = sectionOf(n.text);
      if (m?.level === 1) {
        section = m.title;
        sub = "";
      } else if (m) sub = m.title;
      return;
    }
    if (!n.type || !n.tier || n.type === "custom" || n.disabled) return;
    let g = byType.get(n.type);
    if (!g) byType.set(n.type, (g = { type: n.type, section, title: sub || section, tiers: [] }));
    let t = g.tiers.find((x) => x.tier === n.tier);
    if (!t) g.tiers.push((t = { tier: n.tier, blocks: [], style: readStyle(n), action: n.action, sample: sampleOf(n) }));
    t.blocks.push(i);
  });
  return [...byType.values()];
}

/** A name to put on a sample label for a rule. */
export function sampleOf(b: Block): string {
  for (const l of b.lines) {
    const m = /^BaseType\b[^"]*"([^"]+)"/.exec(l);
    if (m) return m[1];
  }
  for (const l of b.lines) {
    const m = /^Class\b[^"]*"([^"]+)"/.exec(l);
    if (m) return m[1];
  }
  return b.tier ? niceTier(b.tier) : "Item";
}

export function niceTier(t: string): string {
  if (t === USER_HIDDEN_TIER || t === HIDDEN) return "Hidden by you";
  if (/^[a-z]$/.test(t)) return `${t.toUpperCase()} tier`;
  if (/^t\d+$/.test(t)) return `Tier ${t.slice(1)}`;
  if (t === "exhide") return "Hidden (fallback)";
  if (t === "restex") return "Unknown items";
  return t.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function niceType(g: TypeGroup): string {
  return g.title.replace(/^\[\d+\]\s*/, "");
}

// ---------- changes ----------

export function change(fn: (r: Recipe) => void): void {
  S.history.push(JSON.stringify(S.doc.recipe));
  if (S.history.length > 200) S.history.shift();
  S.future = [];
  const before = autoName(S.doc.recipe);
  fn(S.doc.recipe);
  tidy(S.doc.recipe);
  followName(before);
  commit();
}

/** The name a filter gets from its look, strictness and class: "Emberforge Auto", "Emberforge Strict (Monk)". */
export function autoName(r: Recipe): string {
  const cls = typeof r.prefs?.cls === "string" ? r.prefs.cls : undefined;
  return mainName({ look: r.look?.id ?? DEFAULT_TEMPLATE, level: r.base.level, cls, auto: r.prefs?.auto === true });
}

/**
 * Keeps the name in step with the choices: while the filter still has the name its choices gave
 * it (or the starting "My filter"), a new look, strictness or class renames it. A name the player
 * typed is never touched.
 */
function followName(before: string): void {
  const after = autoName(S.doc.recipe);
  if (after !== before && (S.doc.name === before || S.doc.name === "My filter")) S.doc.name = after;
}

/** Drop empty containers so recipes (and their hashes) stay minimal. */
function tidy(r: Recipe): void {
  if (r.tiers) {
    for (const [t, m] of Object.entries(r.tiers)) if (!Object.keys(m).length) delete r.tiers[t];
    if (!Object.keys(r.tiers).length) delete r.tiers;
  }
  if (r.styles) {
    for (const [k, s] of Object.entries(r.styles)) if (!Object.keys(s).length) delete r.styles[k];
    if (!Object.keys(r.styles).length) delete r.styles;
  }
  if (r.rules && !r.rules.length) delete r.rules;
  if (r.mods && !Object.keys(r.mods).length) delete r.mods;
  if (r.top !== undefined && !r.top.trim()) delete r.top;
  if (r.bottom !== undefined && !r.bottom.trim()) delete r.bottom;
}

export async function commit(rebase = false): Promise<void> {
  if (rebase || S.baseKey !== `${S.doc.recipe.base.level}|${S.doc.recipe.base.style}`) await loadBase(S.doc.recipe.base.level, S.doc.recipe.base.style);
  recompute();
  saveLocal();
  emit();
}

export function undo(): void {
  const prev = S.history.pop();
  if (!prev) return;
  S.future.push(JSON.stringify(S.doc.recipe));
  const before = autoName(S.doc.recipe);
  S.doc.recipe = JSON.parse(prev);
  followName(before);
  commit();
}
export function redo(): void {
  const next = S.future.pop();
  if (!next) return;
  S.history.push(JSON.stringify(S.doc.recipe));
  const before = autoName(S.doc.recipe);
  S.doc.recipe = JSON.parse(next);
  followName(before);
  commit();
}

/** Move an item in a tier list (back to its NeverSink tier = no change). */
export function moveItem(type: string, item: string, tier: string): void {
  change((r) => {
    const base = S.baseItemTiers.get(type)?.get(item);
    const target = tier === USER_HIDDEN_TIER ? HIDDEN : tier;
    r.tiers ??= {};
    r.tiers[type] ??= {};
    if (base === target) delete r.tiers[type][item];
    else r.tiers[type][item] = target;
  });
}

export function setStyle(key: string, patch: Style): void {
  change((r) => {
    r.styles ??= {};
    const cur = { ...(r.styles[key] ?? {}), ...patch };
    const base = S.baseStyles.get(key) ?? {};
    // Values equal to NeverSink's are no change.
    for (const k of Object.keys(cur) as (keyof Style)[]) {
      if (JSON.stringify(cur[k]) === JSON.stringify(base[k] ?? (k === "hide" ? false : null))) delete cur[k];
    }
    r.styles[key] = cur;
  });
}

export function resetStyle(key: string): void {
  change((r) => {
    if (r.styles) delete r.styles[key];
  });
}

// ---------- persistence ----------

const LS_CURRENT = "poe2f.editor.current";
const LS_LIBRARY = "poe2f.editor.library";
const LS_FOLLOWED = "poe2f.editor.followed";

export function saveLocal(): void {
  try {
    localStorage.setItem(LS_CURRENT, JSON.stringify(S.doc));
    const lib = library();
    lib[S.doc.id] = { ...S.doc, updated: Math.floor(Date.now() / 1000) };
    localStorage.setItem(LS_LIBRARY, JSON.stringify(lib));
  } catch {
    /* storage full or blocked: the editor still works */
  }
}

export function library(): Record<string, Doc & { updated: number }> {
  try {
    return JSON.parse(localStorage.getItem(LS_LIBRARY) || "{}");
  } catch {
    return {};
  }
}
export function removeLocal(id: string): void {
  const lib = library();
  delete lib[id];
  localStorage.setItem(LS_LIBRARY, JSON.stringify(lib));
}
export function currentLocal(): Doc | null {
  try {
    return JSON.parse(localStorage.getItem(LS_CURRENT) || "null");
  } catch {
    return null;
  }
}

export interface Followed {
  id: string;
  name: string;
  kind: string;
  version: string;
}
export function followed(): Followed[] {
  try {
    return JSON.parse(localStorage.getItem(LS_FOLLOWED) || "[]");
  } catch {
    return [];
  }
}
export function setFollowed(list: Followed[]): void {
  localStorage.setItem(LS_FOLLOWED, JSON.stringify(list.slice(0, 10)));
}

// ---------- share codes ----------

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeRecipe(doc: { name: string; recipe: Recipe }): Promise<string> {
  const z = await pipe(new TextEncoder().encode(JSON.stringify(doc)), new CompressionStream("deflate-raw"));
  let s = "";
  z.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function decodeRecipe(code: string): Promise<{ name: string; recipe: Recipe }> {
  const b = atob(code.trim().replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(b, (c) => c.charCodeAt(0));
  const json = new TextDecoder().decode(await pipe(bytes, new DecompressionStream("deflate-raw")));
  return JSON.parse(json);
}

export function baseLabel(r: Recipe): string {
  if (isOriginalLook(r.look)) return autoName(r);
  const f = S.catalog?.filters.find((x) => x.level === r.base.level && x.style === r.base.style);
  return f ? f.default_name : `NeverSink ${r.base.level} (${r.base.style})`;
}

export function changeCount(r: Recipe): number {
  return (
    Object.values(r.tiers ?? {}).reduce((n, m) => n + Object.keys(m).length, 0) +
    Object.keys(r.styles ?? {}).length +
    Object.keys(r.mods ?? {}).length +
    (r.rules ?? []).length +
    (r.top?.trim() ? 1 : 0) +
    (r.bottom?.trim() ? 1 : 0) +
    Object.keys(r.global ?? {}).length
  );
}

/** One look change for many rules at once (Cosmetic drop tier rows, presets). */
export function setStyles(keys: string[], patch: Style): void {
  change((r) => {
    r.styles ??= {};
    for (const key of keys) {
      const cur = { ...(r.styles[key] ?? {}), ...patch };
      const base = S.baseStyles.get(key) ?? {};
      for (const k of Object.keys(cur) as (keyof Style)[]) {
        if (JSON.stringify(cur[k]) === JSON.stringify(base[k] ?? (k === "hide" ? false : null))) delete cur[k];
      }
      r.styles[key] = cur;
    }
  });
}

export function setPref(key: string, value: string | number | boolean | undefined, fn?: (r: Recipe) => void): void {
  change((r) => {
    r.prefs ??= {};
    if (value === undefined) delete r.prefs[key];
    else r.prefs[key] = value;
    if (!Object.keys(r.prefs).length) delete r.prefs;
    fn?.(r);
  });
}

// ---------- version history (kept in this browser, per filter) ----------

export interface Snapshot {
  at: number;
  label: string;
  name: string;
  recipe: Recipe;
}
const vkey = (id: string) => `poe2f.editor.versions.${id}`;

export function versions(id = S.doc.id): Snapshot[] {
  try {
    return JSON.parse(localStorage.getItem(vkey(id)) || "[]");
  } catch {
    return [];
  }
}

/** Save a restorable copy of the filter as it is now (skipped if nothing changed since the last one). */
export function snapshot(label: string): void {
  const list = versions();
  const recipe = JSON.parse(JSON.stringify(S.doc.recipe)) as Recipe;
  if (list[0] && JSON.stringify(list[0].recipe) === JSON.stringify(recipe)) return;
  list.unshift({ at: Math.floor(Date.now() / 1000), label, name: S.doc.name, recipe });
  try {
    localStorage.setItem(vkey(S.doc.id), JSON.stringify(list.slice(0, 30)));
  } catch {
    /* storage full: history is a convenience */
  }
}

export function restoreSnapshot(s: Snapshot): void {
  snapshot("Before restoring an older version");
  change((r) => {
    for (const k of Object.keys(r) as (keyof Recipe)[]) delete r[k];
    Object.assign(r, JSON.parse(JSON.stringify(s.recipe)));
  });
}
