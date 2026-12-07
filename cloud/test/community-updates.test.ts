import { describe, expect, it } from "vitest";
import { latestCatalog } from "../src/github/release";
import { DIRECT_UPDATE_MIN_AGE, MAX_OPEN_SUGGESTIONS } from "../src/community/publish";
import type { Recipe } from "../src/filter/recipe";
import type { PublishFields } from "../src/shared/manifest";
import { MINI } from "./fixtures/mini-filter";
import { release, request, world, type World } from "./helpers";

const fields: PublishFields = {
  name: "Ranger Leveling Soft",
  description: "Shows every bow and quiver while levelling, louder exalts.",
  purpose: ["leveling"],
  classes: ["Ranger"],
  ascendancies: ["Deadeye"],
  buildTags: ["bow"],
  strictness: "strict",
  gameVersion: "0.5",
};
const recipe: Recipe = { v: 1, base: { level: 3, style: "NORMAL" }, tiers: { currency: { "Chaos Orb": "s" } } };
const j = async (r: Response) => (await r.json()) as any;

async function ready() {
  const w = await world({ FEATURE_POE_SYNC: "off" });
  await release(w, "a".repeat(40), "0.10.4");
  const c = await latestCatalog(w.env);
  await w.env.FILTERS.put(c!.entries.find((e) => e.key === "3-STRICT|NORMAL")!.r2_key, MINI);
  return w;
}
let ip = 1;
const make = async (w: World, displayName: string) =>
  (await j(await request(w, "/api/publishers", { method: "POST", body: JSON.stringify({ displayName }), headers: { "cf-connecting-ip": `10.0.0.${ip++}` } }))) as { key: string; publisher: { id: string } };
const as = (key: string, init: RequestInit = {}) => ({ ...init, headers: { ...(init.headers as Record<string, string>), "x-publisher-key": key } });
const post = (w: World, key: string, path: string, body: unknown, method = "POST") => request(w, path, as(key, { method, body: JSON.stringify(body) }));
const detail = async (w: World, id: string, key?: string) => j(await request(w, `/api/filters/${id}`, key ? as(key) : {}));

/** Ziggy publishes a filter with the given setting; Bob's profile is old enough to update directly. */
async function setup(updatePolicy?: string) {
  const w = await ready();
  const ziggy = await make(w, "Ziggy");
  const bob = await make(w, "Bob");
  const res = await post(w, ziggy.key, "/api/publish", { fields, recipe, updatePolicy });
  expect(res.status).toBe(200);
  const id = (await j(res)).manifest.id as string;
  w.clock.now += (DIRECT_UPDATE_MIN_AGE + 60) * 1000;
  return { w, ziggy, bob, id };
}
const update = (w: World, key: string, id: string, fontShift: number, changelog = "Bigger labels for currency") =>
  post(w, key, "/api/publish", { filterId: id, fields: { changelog }, recipe: { ...recipe, fontShift }, onVersion: "1.0.0" });

describe("community updates", () => {
  it("defaults to creator-only: others are told to fork, and the page says so", async () => {
    const { w, bob, id } = await setup();
    const res = await update(w, bob.key, id, 2);
    expect(res.status).toBe(403);
    expect((await j(res)).error.code).toBe("owner_only");
    const d = await detail(w, id, bob.key);
    expect(d).toMatchObject({ updatePolicy: "owner", canUpdate: null, contributors: [], suggestions: [] });
    expect(d.versions[0]).toMatchObject({ version: "1.0.0", how: "publish", by: { displayName: "Ziggy" } });
  });

  it("open: another player publishes a version, credited in the history; the creator restores the old one", async () => {
    const { w, ziggy, bob, id } = await setup("open");
    expect((await detail(w, id, bob.key)).canUpdate).toBe("direct");
    // A contributor must say what they changed, and can't rename the filter.
    expect((await update(w, bob.key, id, 2, "")).status).toBe(400);
    const res = await post(w, bob.key, "/api/publish", { filterId: id, fields: { ...fields, name: "Bob's now", changelog: "Bigger labels" }, recipe: { ...recipe, fontShift: 2 } });
    expect(res.status).toBe(200);
    expect((await j(res)).manifest).toMatchObject({ version: "1.0.1", name: "Ranger Leveling Soft", author: { displayName: "Ziggy" } });

    let d = await detail(w, id, ziggy.key);
    expect(d.version).toBe("1.0.1");
    expect(d.latestBy).toMatchObject({ displayName: "Bob" });
    expect(d.versions[0]).toMatchObject({ version: "1.0.1", how: "community", by: { displayName: "Bob" }, changelog: "Bigger labels", restorable: false });
    expect(d.versions[0].changes.length).toBeGreaterThan(0);
    expect(d.versions[1]).toMatchObject({ version: "1.0.0", restorable: true });
    expect(d.contributors).toEqual([expect.objectContaining({ displayName: "Bob", versions: 1 })]);
    // Only the creator restores.
    expect((await post(w, bob.key, `/api/filters/${id}/restore`, { version: "1.0.0" })).status).toBe(404);
    const back = await post(w, ziggy.key, `/api/filters/${id}/restore`, { version: "1.0.0" });
    expect(back.status).toBe(200);
    expect((await j(back)).version).toBe("1.0.2");
    d = await detail(w, id, ziggy.key);
    expect(d.versions[0]).toMatchObject({ version: "1.0.2", how: "restore", restoredFrom: "1.0.0", by: { displayName: "Ziggy" } });
    const text = await (await request(w, `/api/filters/${id}/text`)).text();
    const first = await (await request(w, `/api/filters/${id}/text?version=1.0.0`)).text();
    expect(text).toBe(first);
  });

  it("review: suggestions wait for the creator, who accepts (credited to the suggester) or declines", async () => {
    const { w, ziggy, bob, id } = await setup("review");
    expect((await detail(w, id, bob.key)).canUpdate).toBe("suggest");
    const res = await update(w, bob.key, id, 2);
    expect(res.status).toBe(200);
    const sug = (await j(res)).suggestion;
    expect(sug.id).toMatch(/^sug_/);
    // Nothing changed yet; the suggestion is listed with its changes and its file can be previewed.
    let d = await detail(w, id);
    expect(d.version).toBe("1.0.0");
    expect(d.suggestions[0]).toMatchObject({ id: sug.id, status: "open", note: "Bigger labels for currency", by: { displayName: "Bob" } });
    expect((await request(w, `/api/filters/${id}/suggestions/${sug.id}/text`)).status).toBe(200);
    // Only the creator decides; the suggester may withdraw.
    expect((await post(w, bob.key, `/api/filters/${id}/suggestions/${sug.id}`, { action: "accept" })).status).toBe(403);
    const ok = await post(w, ziggy.key, `/api/filters/${id}/suggestions/${sug.id}`, { action: "accept" });
    expect(ok.status).toBe(200);
    expect(await j(ok)).toMatchObject({ status: "accepted", version: "1.0.1" });
    d = await detail(w, id);
    expect(d.versions[0]).toMatchObject({ version: "1.0.1", how: "suggestion", by: { displayName: "Bob" } });
    expect(d.suggestions[0]).toMatchObject({ status: "accepted", version: "1.0.1" });
    expect(d.contributors[0]).toMatchObject({ displayName: "Bob" });

    const two = (await j(await update(w, bob.key, id, 3, "Even bigger labels"))).suggestion;
    const no = await post(w, ziggy.key, `/api/filters/${id}/suggestions/${two.id}`, { action: "decline", reply: "Too big for me" });
    expect(await j(no)).toMatchObject({ status: "declined" });
    expect((await detail(w, id)).suggestions.find((s: any) => s.id === two.id)).toMatchObject({ status: "declined", reply: "Too big for me" });
    expect((await request(w, `/api/filters/${id}/suggestions/${two.id}/text`)).status).toBe(404);
  });

  it("spam brakes: new profiles suggest instead of publishing, open suggestions are capped, blocked players stop", async () => {
    const { w, ziggy, bob, id } = await setup("open");
    const fresh = await make(w, "Newbie");
    expect((await detail(w, id, fresh.key)).canUpdate).toBe("suggest");
    expect((await j(await update(w, fresh.key, id, 2))).suggestion).toBeTruthy();
    for (let i = 1; i < MAX_OPEN_SUGGESTIONS; i++) expect((await update(w, fresh.key, id, 2 + i)).status).toBe(200);
    expect((await j(await update(w, fresh.key, id, 9))).error.code).toBe("too_many_open");

    // Ziggy blocks Newbie: their suggestions are declined and they can't update any more.
    const newbieId = fresh.publisher.id;
    expect((await post(w, ziggy.key, `/api/filters/${id}/blocks`, { who: newbieId })).status).toBe(200);
    expect((await detail(w, id)).suggestions.filter((s: any) => s.status === "open")).toEqual([]);
    expect((await j(await update(w, fresh.key, id, 2))).error.code).toBe("blocked");
    expect((await detail(w, id, fresh.key))).toMatchObject({ canUpdate: null, blockedFromUpdating: true });
    expect((await detail(w, id, ziggy.key)).blocked).toEqual([expect.objectContaining({ displayName: "Newbie" })]);
    // Bob is unaffected.
    expect((await update(w, bob.key, id, 2)).status).toBe(200);
  });

  it("the creator changes the setting later; only the creator can", async () => {
    const { w, ziggy, bob, id } = await setup();
    expect((await post(w, bob.key, `/api/filters/${id}/settings`, { updatePolicy: "open" }, "PATCH")).status).toBe(404);
    expect((await post(w, ziggy.key, `/api/filters/${id}/settings`, { updatePolicy: "nope" }, "PATCH")).status).toBe(400);
    expect((await post(w, ziggy.key, `/api/filters/${id}/settings`, { updatePolicy: "review" }, "PATCH")).status).toBe(200);
    expect((await detail(w, id)).updatePolicy).toBe("review");
    expect((await j(await request(w, "/api/filters?source=community"))).items[0].updatePolicy).toBe("review");
    // Publishing a new version can change it too.
    await post(w, ziggy.key, "/api/publish", { filterId: id, fields, recipe: { ...recipe, fontShift: 1 }, updatePolicy: "open" });
    expect((await detail(w, id)).updatePolicy).toBe("open");
    // My filters shows waiting suggestions.
    await post(w, ziggy.key, `/api/filters/${id}/settings`, { updatePolicy: "review" }, "PATCH");
    await update(w, bob.key, id, 3);
    expect((await j(await request(w, "/api/my-filters", as(ziggy.key)))).items[0].openSuggestions).toBe(1);
  });

  it("reports can name a vandalised version", async () => {
    const { w, id } = await setup("open");
    const r = await request(w, `/api/filters/${id}/report`, { method: "POST", body: JSON.stringify({ reason: "vandalism", version: "1.0.0", note: "wiped" }) });
    expect(r.status).toBe(200);
    const row = await w.env.DB.prepare("SELECT reason, version FROM reports").first();
    expect(row).toEqual({ reason: "vandalism", version: "1.0.0" });
  });
});
