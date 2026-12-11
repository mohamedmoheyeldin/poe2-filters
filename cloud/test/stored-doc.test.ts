import { describe, expect, it } from "vitest";
import { storedDoc, storedLibrary } from "../src/editor/stored-doc";

const doc = { id: "abc-123_X", name: "My filter", recipe: { base: { level: 1 } }, updated: 5 };

describe("editor filters kept in the browser", () => {
  it("keeps a document the editor made, as a copy", () => {
    const kept = storedDoc(doc);
    expect(kept).toEqual(doc);
    expect(kept).not.toBe(doc);
  });

  it("drops anything that isn't such a document", () => {
    expect(storedDoc(null)).toBeNull();
    expect(storedDoc("text")).toBeNull();
    expect(storedDoc([doc])).toBeNull();
    expect(storedDoc({ ...doc, id: "../x" })).toBeNull();
    expect(storedDoc({ ...doc, id: "" })).toBeNull();
    expect(storedDoc({ ...doc, id: 7 })).toBeNull();
    expect(storedDoc({ ...doc, name: 7 })).toBeNull();
    expect(storedDoc({ ...doc, name: "x".repeat(201) })).toBeNull();
    expect(storedDoc({ ...doc, recipe: "x" })).toBeNull();
    expect(storedDoc({ ...doc, recipe: [] })).toBeNull();
  });

  it("keeps only library entries filed under their own id", () => {
    const other = { ...doc, id: "other" };
    const lib = storedLibrary({ [doc.id]: doc, wrong: other, broken: { id: "broken" } });
    expect(Object.keys(lib)).toEqual([doc.id]);
    expect(lib[doc.id]).toEqual(doc);
  });

  it("never lets a stored key reach the object prototype", () => {
    const lib = storedLibrary(JSON.parse(`{"__proto__": {"id": "__proto__", "name": "x", "recipe": {}}}`));
    expect(Object.keys(lib)).toEqual([]);
    expect(({} as Record<string, unknown>).name).toBeUndefined();
  });

  it("gives an empty library for anything that isn't an object", () => {
    expect(storedLibrary(null)).toEqual({});
    expect(storedLibrary([doc])).toEqual({});
  });
});
