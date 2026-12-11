/**
 * Checks for the editor's filters kept in the browser (localStorage). Whatever is read back
 * goes through these first: only a plain object with a safe id, a short name and a
 * recipe object is kept, and the library only keeps entries filed under their own id. Anything
 * else (a broken entry, odd keys such as "__proto__", a value of the wrong type) is dropped.
 */

/** Ids made by the editor: letters, digits, "-" and "_", at most 64 characters. */
export const SAFE_ID = /^[\w-]{1,64}$/;

/** Names objects use for themselves; never an id. */
const RESERVED = new Set(["__proto__", "constructor", "prototype"]);

export interface StoredDoc {
  id: string;
  name: string;
  recipe: object;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The document as it may be stored, or null when it isn't one the editor made. */
export function storedDoc<T extends StoredDoc>(value: unknown): T | null {
  if (!isPlainObject(value)) return null;
  const { id, name, recipe } = value;
  if (typeof id !== "string" || !SAFE_ID.test(id) || RESERVED.has(id)) return null;
  if (typeof name !== "string" || name.length > 200) return null;
  if (!isPlainObject(recipe)) return null;
  return structuredClone(value) as T;
}

/** The library as it may be stored: only entries that pass storedDoc and sit under their own id. */
export function storedLibrary<T extends StoredDoc>(value: unknown): Record<string, T> {
  const out: Record<string, T> = Object.create(null);
  if (!isPlainObject(value)) return out;
  for (const [key, entry] of Object.entries(value)) {
    const doc = storedDoc<T>(entry);
    if (doc && doc.id === key) out[doc.id] = doc;
  }
  return out;
}
