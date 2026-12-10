import { describe, expect, it } from "vitest";
import { rebaseFilter } from "../src/community/publish";
import { rebuildPopularity, score } from "../src/community/popularity";
import { syncListed } from "../src/community/listed";
import { buildListed, release, request, world } from "./helpers";

const j = async (r: Response) => (await r.json()) as any;

/** The site's own filters, a few of them built (players can't publish any more). */
async function ready() {
  const w = await world();
  await release(w, "a".repeat(40), "0.10.4");
  await syncListed(w.env, w.deps);
  const ids = await buildListed(w, 3);
  return { w, id: ids[0] };
}

describe("filter list", () => {
  it("browse, detail with its versions, and downloads (once a day)", async () => {
    const { w, id } = await ready();
    const list = await j(await request(w, "/api/filters"));
    expect(list.items.length).toBeGreaterThan(0);
    for (const f of list.items) {
      expect(f.source).toBe("poe2filters");
      expect(f).not.toHaveProperty("rating");
    }
    const d = await j(await request(w, `/api/filters/${id}`));
    expect(d).toMatchObject({ id, version: "1.0.0", source: "poe2filters" });
    expect(d.versions[0]).toMatchObject({ version: "1.0.0" });
    expect(d).not.toHaveProperty("myRating");

    const d1 = await request(w, `/download/filter/${id}`);
    expect(d1.headers.get("content-disposition")).toContain(".filter");
    await request(w, `/download/filter/${id}`);
    expect((await j(await request(w, `/api/filters/${id}`))).downloads).toBe(1);
    // The website's preview reads the text without counting; the desktop app's installs count.
    await request(w, `/api/filters/${id}/text`, { headers: { "cf-connecting-ip": "203.0.113.7" } });
    expect((await j(await request(w, `/api/filters/${id}`))).downloads).toBe(1);
    const app = { "cf-connecting-ip": "203.0.113.8", "user-agent": "poe2-filter-updater/0.3.0" };
    await request(w, `/api/filters/${id}/text`, { headers: app });
    expect((await j(await request(w, `/api/filters/${id}`))).downloads).toBe(2);

    // This week's downloads feed the list's order.
    await rebuildPopularity(w.env, w.deps);
    const row = await w.env.DB.prepare("SELECT downloads_week, score FROM filters WHERE id = ?").bind(id).first<{ downloads_week: number; score: number }>();
    expect(row!.downloads_week).toBe(2);
    expect(row!.score).toBe(score(2));
    expect(score(10)).toBeGreaterThan(score(1));
  });

  it("never lists a player's filter left from before publishing was retired", async () => {
    const { w } = await ready();
    const now = Math.floor(w.deps.now() / 1000);
    await w.env.DB.prepare("INSERT INTO users (account_uuid, account_name, auto_update, status, signin_expires_at, created_at) VALUES ('pub_aaaaaaaaaa', 'Ziggy', 0, 'publisher', 0, 0)").run();
    await w.env.DB.prepare(
      `INSERT INTO filters (id, slug, kind, owner_uuid, name, description, purpose, classes, ascendancies, build_tags, strictness, game_version,
         base_key, version, content_hash, block_hashes, diff_json, source, status, created_at, updated_at)
       VALUES ('flt_playerone', 'player-one', 'filter', 'pub_aaaaaaaaaa', 'Player One', 'x', ',mapping,', ',Any,', ',,', ',,', 'strict', '0.5',
         '3|NORMAL', '1.0.0', 'h', '[]', '[]', 'community', 'live', ?, ?)`,
    ).bind(now, now).run();
    const list = await j(await request(w, "/api/filters?q=Player"));
    expect(list.items).toEqual([]);
  });

  it("answers the retired publishing, rating, report and top-list routes with 410", async () => {
    const { w, id } = await ready();
    for (const [path, method] of [
      ["/api/publish", "POST"], ["/api/publishers", "POST"], ["/api/publishers/me", "GET"], ["/api/publishers/pub_aaaaaaaaaa", "GET"],
      ["/api/my-filters", "GET"], ["/api/charts", "GET"], [`/api/filters/${id}/rate`, "POST"], [`/api/filters/${id}/report`, "POST"],
      [`/api/filters/${id}`, "DELETE"],
    ] as const) {
      const r = await request(w, path, { method, ...(method === "GET" ? {} : { body: "{}" }) });
      expect(r.status, `${method} ${path}`).toBe(410);
      expect((await j(r)).error.code).toBe("retired");
    }
  });

  it("sends the old publishing and top-list pages to /filters", async () => {
    const { w } = await ready();
    for (const path of ["/publish", "/publisher", "/charts", "/p/pub_aaaaaaaaaa"]) {
      const r = await request(w, path);
      expect(r.status, path).toBe(301);
      expect(new URL(r.headers.get("location")!).pathname).toBe("/filters");
    }
  });

  it("checks every filter again when the site's rules change, and keeps its version when nothing changed", async () => {
    const { w, id } = await ready();
    await release(w, "b".repeat(40));
    expect(await rebaseFilter(w.env, w.deps, id)).toBe("unchanged");
    expect(await rebaseFilter(w.env, w.deps, id)).toBe("skipped: already on this release");
  });
});
