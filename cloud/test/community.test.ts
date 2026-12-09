import { describe, expect, it } from "vitest";
import { latestCatalog } from "../src/github/release";
import { rebaseFilter } from "../src/community/publish";
import { rebuildCharts, score } from "../src/community/charts";
import type { Recipe } from "../src/filter/recipe";
import type { PublishFields } from "../src/shared/manifest";
import { MINI } from "./fixtures/mini-filter";
import { release, request, signInWeb, world, type World } from "./helpers";

const fields: PublishFields = {
  name: "Ranger Leveling Soft",
  description: "Shows every bow and quiver while leveling, louder exalts.",
  purpose: ["leveling"],
  classes: ["Ranger"],
  ascendancies: ["Deadeye"],
  buildTags: ["bow"],
  strictness: "strict",
  gameVersion: "0.5",
};
const recipe: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, tiers: { currency: { "Chaos Orb": "s" } } };

async function ready() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
  // Put the NeverSink-format fixture where the 3-STRICT base is stored.
  const c = await latestCatalog(w.env);
  const entry = c!.entries.find((e) => e.key === "3-STRICT|NORMAL")!;
  await w.env.FILTERS.put(entry.r2_key, MINI);
  const a = await signInWeb(w, "uuid-a", "Alice#1");
  const b = await signInWeb(w, "uuid-b", "Bob#2");
  return { w, a, b };
}
const pub = (w: World, who: { sid: string; csrf: string }, body: unknown) =>
  request(w, "/api/publish", { method: "POST", cookie: who.sid, csrf: who.csrf, body: JSON.stringify(body) });
const j = async (r: Response) => (await r.json()) as any;

describe("publish pipeline", () => {
  it("checks required fields and refuses an unchanged copy of the base", async () => {
    const { w, a } = await ready();
    const bad = await pub(w, a, { fields: { ...fields, description: "short", purpose: [] }, recipe });
    expect(bad.status).toBe(400);
    expect((await j(bad)).fields.map((f: any) => f.field).sort()).toEqual(["description", "purpose"]);
    const same = await pub(w, a, { fields, recipe: { v: 1, base: recipe.base } });
    expect(same.status).toBe(409);
    expect((await j(same)).error.code).toBe("no_changes");
  });

  it("publishes: manifest, R2 files, latest.json and the changes feed", async () => {
    const { w, a } = await ready();
    const res = await pub(w, a, { fields, recipe });
    expect(res.status).toBe(200);
    const m = (await j(res)).manifest;
    expect(m).toMatchObject({ schemaVersion: 1, slug: "deadeye-bow-leveling-strict", version: "1.0.0", author: { displayName: "Alice#1" } });
    expect(m.diffSummary[0]).toMatchObject({ area: "Look", change: expect.stringContaining("Emberforge") });
    expect(m.diffSummary.map((l: any) => l.change).join("\n")).toContain("Chaos Orb moved from A tier to S tier");
    expect(m.contentHash).toMatch(/^sha256:/);
    expect(await w.env.FILTERS.get(`filters/${m.id}/versions/1.0.0/filter.filter`)).not.toBeNull();
    expect(await (await w.env.FILTERS.get(`filters/${m.id}/latest.json`))!.json()).toMatchObject({ version: "1.0.0" });
    const feed = await j(await request(w, "/api/changes?since=0"));
    expect(feed.entries).toContainEqual(expect.objectContaining({ id: m.id, version: "1.0.0", kind: "published" }));
    // A new version of the same filter.
    const v2 = await pub(w, a, { filterId: m.id, fields: { ...fields, changelog: "Divines hidden" }, recipe: { ...recipe, tiers: { currency: { "Chaos Orb": "s", "Exalted Orb": "a" } } } });
    expect((await j(v2)).manifest.version).toBe("1.0.1");
  });

  it("refuses exact duplicates, warns about near duplicates, and protects names", async () => {
    const { w, a, b } = await ready();
    const first = (await j(await pub(w, a, { fields, recipe }))).manifest;
    const dup = await pub(w, b, { fields: { ...fields, name: "Copy" }, recipe });
    expect(dup.status).toBe(409);
    expect((await j(dup)).existing.id).toBe(first.id);
    const near = { ...recipe, styles: { "currency|a": { size: 30 } } };
    const n1 = await pub(w, b, { fields: { ...fields, name: "Almost the same" }, recipe: near });
    expect((await j(n1)).error.code).toBe("near_duplicate");
    const n2 = await pub(w, b, { fields: { ...fields, name: "Almost the same" }, recipe: near, confirmNear: true });
    expect(n2.status).toBe(200);
    const taken = await pub(w, b, { fields, recipe: { ...recipe, fontShift: 3 }, confirmNear: true });
    expect((await j(taken)).error.code).toBe("name_taken");
  });

  it("explains syntax errors in uploaded text with line numbers", async () => {
    const { w, a } = await ready();
    const res = await pub(w, a, { fields, text: 'Show\n\tSetFontSize 99\n\tBaseType == "Divine Orb"\n' });
    expect(res.status).toBe(400);
    const body = await j(res);
    expect(body.error.code).toBe("syntax");
    expect(body.problems[0]).toMatchObject({ line: 2, level: "error" });
  });
});

describe("community", () => {
  it("browse, detail, downloads (once a day), ratings, reports and removal", async () => {
    const { w, a, b } = await ready();
    const m = (await j(await pub(w, a, { fields, recipe }))).manifest;
    const list = await j(await request(w, "/api/filters?source=community&class=Ranger&purpose=leveling"));
    expect(list.items.map((x: any) => x.id)).toEqual([m.id]);
    expect((await j(await request(w, "/api/filters?source=community&class=Witch"))).items).toEqual([]);
    expect((await j(await request(w, "/api/filters?source=community&q=Chaos"))).items).toHaveLength(1);

    const d1 = await request(w, `/download/filter/${m.id}`);
    expect(d1.headers.get("content-disposition")).toContain("Ranger Leveling Soft.filter");
    expect(await d1.text()).toContain('"Chaos Orb"');
    await request(w, `/download/filter/${m.id}`);
    expect((await j(await request(w, `/api/filters/${m.id}`))).downloads).toBe(1);
    // The website's preview reads the text without counting; the desktop app's installs count.
    await request(w, `/api/filters/${m.id}/text`, { headers: { "cf-connecting-ip": "203.0.113.7" } });
    expect((await j(await request(w, `/api/filters/${m.id}`))).downloads).toBe(1);
    const app = { "cf-connecting-ip": "203.0.113.8", "user-agent": "poe2-filter-updater/0.3.0" };
    expect(await (await request(w, `/api/filters/${m.id}/text`, { headers: app })).text()).toContain('"Chaos Orb"');
    await request(w, `/api/filters/${m.id}/text`, { headers: app });
    expect((await j(await request(w, `/api/filters/${m.id}`))).downloads).toBe(2);

    const own = await request(w, `/api/filters/${m.id}/rate`, { method: "POST", cookie: a.sid, csrf: a.csrf, body: JSON.stringify({ stars: 5 }) });
    expect(own.status).toBe(400);
    const r = await j(await request(w, `/api/filters/${m.id}/rate`, { method: "POST", cookie: b.sid, csrf: b.csrf, body: JSON.stringify({ stars: 4 }) }));
    expect(r).toMatchObject({ rating: 4, ratingCount: 1, myRating: 4 });
    const again = await j(await request(w, `/api/filters/${m.id}/rate`, { method: "POST", cookie: b.sid, csrf: b.csrf, body: JSON.stringify({ stars: 2 }) }));
    expect(again).toMatchObject({ rating: 2, ratingCount: 1 });

    const rep = await request(w, `/api/filters/${m.id}/report`, { method: "POST", cookie: b.sid, csrf: b.csrf, body: JSON.stringify({ reason: "copied", note: "same as X" }) });
    expect(rep.status).toBe(200);

    const del = await request(w, `/api/filters/${m.id}`, { method: "DELETE", cookie: b.sid, csrf: b.csrf });
    expect(del.status).toBe(404); // not Bob's
    expect((await request(w, `/api/filters/${m.id}`, { method: "DELETE", cookie: a.sid, csrf: a.csrf })).status).toBe(200);
    expect((await request(w, `/api/filters/${m.id}`)).status).toBe(404);
  });

  it("charts need a few ratings before ratings count", async () => {
    expect(score(10, 5, 1)).toBe(score(10, 0, 0)); // one vote: ignored
    expect(score(10, 15, 3)).toBeGreaterThan(score(10, 0, 0));
    const { w, a } = await ready();
    await pub(w, a, { fields, recipe });
    await rebuildCharts(w.env, w.deps);
    const c = await j(await request(w, "/api/charts"));
    expect(c.charts.top).toHaveLength(1);
    expect(c.charts["class:Ranger"]).toHaveLength(1);
    expect(c.charts["purpose:mapping"]).toHaveLength(0);
  });

  it("rebases on a new NeverSink release, or flags the filter when changes don't fit", async () => {
    const { w, a, b } = await ready();
    // Only filters in NeverSink's own look follow his releases; the site's own looks run on the site's rules.
    const ns = { ...recipe, look: { id: "neversink" } };
    const m = (await j(await pub(w, a, { fields, recipe: ns }))).manifest;
    const m2 = (await j(await pub(w, b, { fields: { ...fields, name: "Other" }, recipe: { ...ns, tiers: { currency: { "Exalted Orb": "s" } } }, confirmNear: true }))).manifest;
    await release(w, "b".repeat(40), "0.10.5");
    const c = await latestCatalog(w.env);
    const entry = c!.entries.find((e) => e.key === "3-STRICT|NORMAL")!;
    // The new release drops the A tier: Alice's move still fits (to S), Bob's too; then Alice's C tier vanishes.
    await w.env.FILTERS.put(entry.r2_key, MINI.replace("Mirror of Kalandra", "Mirror of Kalandra\" \"Hinekora's Lock"));
    expect(await rebaseFilter(w.env, w.deps, m.id)).toBe("rebased to 1.1.0");
    await w.env.FILTERS.put(entry.r2_key, MINI.replace(/\$tier->s /, "$tier->top "));
    expect(await rebaseFilter(w.env, w.deps, m2.id)).toBe("attention: changes don't fit");
    const mineB = await j(await request(w, "/api/my-filters", { cookie: b.sid }));
    expect(mineB.items[0].attention).toContain("Exalted Orb");
  });
});
