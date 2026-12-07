/**
 * The filter catalog, built from the repo tree (spec §6.1): nothing about styles or
 * strictness levels is hard-coded.
 *   root `*.filter`              -> style NORMAL
 *   `(STYLE) <NAME>/*.filter`    -> style <NAME>
 *   strictness from the name     -> "NeverSink's filter 2 - 2-SEMI-STRICT (darkmode) .filter" -> "2-SEMI-STRICT"
 */
export interface CatalogEntry {
  key: string; // "<strictness>|<style>", e.g. "2-SEMI-STRICT|DARKMODE"
  strictness: string; // "2-SEMI-STRICT"
  level: number; // 2
  style: string; // "DARKMODE"
  path: string; // repo path
  blob: string; // git blob hash of the file: changes only when the content changes
  default_name: string; // name used on the PoE account unless the user renames it
  r2_key: string; // where the file is stored for a release
}

export interface Catalog {
  sha: string;
  entries: CatalogEntry[];
}

export function parseStrictness(fileName: string): { strictness: string; level: number } | null {
  const m = /\s-\s(\d+)-([A-Z0-9-]+?)(?:\s|\.filter$)/i.exec(fileName);
  if (!m) return null;
  return { strictness: `${m[1]}-${m[2].toUpperCase()}`, level: Number(m[1]) };
}

export function styleOf(path: string): string | null {
  const slash = path.lastIndexOf("/");
  if (slash < 0) return "NORMAL";
  const dir = path.slice(0, slash);
  const m = /^\(STYLE\)\s+(.+)$/.exec(dir);
  return m ? m[1].trim().toUpperCase() : null;
}

const STYLE_NAMES: Record<string, string> = { CUSTOMSOUNDS: "Custom Sounds", DARKMODE: "Dark Mode" };
const nice = (x: string) =>
  x.toLowerCase().split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").replace(/^Semi Strict$/, "Semi-Strict");

/** The old default ("NS 3-STRICT VAAL"), to recognise names the player never changed. */
export function legacyDefaultName(strictness: string, style: string): string {
  return `NS ${strictness}${style === "NORMAL" ? "" : ` ${style}`}`.slice(0, 64);
}

export function defaultName(strictness: string, style: string): string {
  // "3-STRICT", "VAAL" -> "NeverSink 3 Strict (Vaal)"; Normal has no suffix. Printable ASCII only.
  const m = /^(\d+)-(.+)$/.exec(strictness);
  const level = m ? `${m[1]} ${nice(m[2])}` : nice(strictness);
  return `NeverSink ${level}${style === "NORMAL" ? "" : ` (${STYLE_NAMES[style] ?? nice(style)})`}`.slice(0, 64);
}

/**
 * Selections still named with the old default ("NS 3-STRICT VAAL") get the clearer one. Names a
 * player chose are left alone. Runs on reads and before syncs; a no-op once done.
 */
export async function renameLegacyDefaults(db: D1Database, accountUuid: string, catalog: Catalog): Promise<void> {
  const stmts = catalog.entries.map((e) =>
    db.prepare("UPDATE selections SET display_name = ? WHERE account_uuid = ? AND filter_key = ? AND display_name = ?")
      .bind(e.default_name, accountUuid, e.key, legacyDefaultName(e.strictness, e.style)));
  if (stmts.length) await db.batch(stmts);
}

export function buildCatalog(sha: string, files: { path: string; sha: string }[]): Catalog {
  const entries: CatalogEntry[] = [];
  const seen = new Set<string>();
  for (const { path, sha: blob } of files) {
    if (!path.endsWith(".filter")) continue;
    const style = styleOf(path);
    if (!style) continue; // e.g. ADDITIONAL-FILES
    const s = parseStrictness(path.slice(path.lastIndexOf("/") + 1));
    if (!s) continue;
    const key = `${s.strictness}|${style}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      key,
      strictness: s.strictness,
      level: s.level,
      style,
      path,
      blob,
      default_name: defaultName(s.strictness, style),
      r2_key: `filters/${sha}/${key}.filter`,
    });
  }
  entries.sort((a, b) => a.level - b.level || (a.style === "NORMAL" ? -1 : b.style === "NORMAL" ? 1 : a.style.localeCompare(b.style)));
  return { sha, entries };
}

/** Version label sent to GGG: NeverSink's version from the filter header, else the short SHA. */
export function filterVersion(text: string, sha: string): string {
  const head = text.slice(0, 4000);
  const m = /VERSION[:\s]+v?(\d+\.\d+[\w.\-]*)/i.exec(head);
  return m ? m[1] : sha.slice(0, 7);
}
