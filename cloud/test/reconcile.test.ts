import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "../src/github/catalog";
import { plan, type SelectionRow } from "../src/sync/reconcile";

const entry = (key: string, blob = "new"): CatalogEntry => ({
  key, strictness: key.split("|")[0], level: 1, style: key.split("|")[1], path: key, blob, default_name: key, r2_key: key,
});
const catalog = new Map(["1|N", "2|N", "3|N"].map((k) => [k, entry(k)]));
const sel = (key: string, o: Partial<SelectionRow> = {}): SelectionRow => ({ filter_key: key, display_name: `NS ${key}`, ggg_filter_id: null, uploaded_sha: null, ...o });

describe("reconcile", () => {
  it("updates a filter by its stored ID when the content changed", () => {
    expect(plan([sel("1|N", { ggg_filter_id: "a", uploaded_sha: "old" })], [{ id: "a", filter_name: "NS 1|N" }], catalog, 10)).toEqual([
      { kind: "update", key: "1|N", id: "a", rename: undefined },
    ]);
  });

  it("skips a filter that is current", () => {
    expect(plan([sel("1|N", { ggg_filter_id: "a", uploaded_sha: "new" })], [{ id: "a", filter_name: "NS 1|N" }], catalog, 10)).toEqual([
      { kind: "skip", key: "1|N" },
    ]);
  });

  it("sends the name only when it was renamed", () => {
    expect(plan([sel("1|N", { ggg_filter_id: "a", uploaded_sha: "new", display_name: "Mine" })], [{ id: "a", filter_name: "NS 1|N" }], catalog, 10)).toEqual([
      { kind: "update", key: "1|N", id: "a", rename: "Mine" },
    ]);
  });

  it("re-creates a filter whose stored ID is gone from the account", () => {
    expect(plan([sel("1|N", { ggg_filter_id: "gone", uploaded_sha: "new" })], [], catalog, 10)).toEqual([
      { kind: "create", key: "1|N", recreate: true },
    ]);
  });

  it("adopts a same-name filter before creating", () => {
    expect(plan([sel("1|N")], [{ id: "x", filter_name: "NS 1|N" }], catalog, 10)).toEqual([{ kind: "adopt", key: "1|N", id: "x" }]);
  });

  it("never adopts a filter another selection already owns", () => {
    const sels = [sel("1|N", { ggg_filter_id: "x", display_name: "Same" }), sel("2|N", { display_name: "Same" })];
    const actions = plan(sels, [{ id: "x", filter_name: "Same" }], catalog, 10);
    expect(actions[1]).toEqual({ kind: "create", key: "2|N", recreate: false });
  });

  it("creates otherwise", () => {
    expect(plan([sel("1|N")], [{ id: "x", filter_name: "something else" }], catalog, 10)).toEqual([{ kind: "create", key: "1|N", recreate: false }]);
  });

  it("stops at the account's filter cap instead of calling GGG", () => {
    const account = [{ id: "u1", filter_name: "user's own" }];
    expect(plan([sel("1|N"), sel("2|N"), sel("3|N")], account, catalog, 3).map((a) => a.kind)).toEqual(["create", "create", "cap"]);
  });

  it("reports filters that left NeverSink's repo", () => {
    expect(plan([sel("9|GONE")], [], catalog, 10)).toEqual([{ kind: "gone", key: "9|GONE" }]);
  });
});
