import { describe, expect, it } from "vitest";
import { neverSinkFiles } from "./mocks/github";
import { request, world } from "./helpers";

describe("catalog on a fresh deploy", () => {
  it("fetches NeverSink's release right away when none is stored, at most every 2 minutes", async () => {
    const w = await world();
    await w.gh.publish("c3c3c3", neverSinkFiles("2.0.0"));
    const pending: Promise<unknown>[] = [];
    w.deps = { ...w.deps, waitUntil: (p) => pending.push(p) };

    const first = (await (await request(w, "/api/catalog")).json()) as { sha: string | null };
    expect(first.sha).toBeNull();
    expect(pending).toHaveLength(1);
    await Promise.all(pending);

    const second = (await (await request(w, "/api/catalog")).json()) as { sha: string; filters: unknown[] };
    expect(second.sha).toBe("c3c3c3");
    expect(second.filters.length).toBeGreaterThan(0);
  });

  it("doesn't hammer GitHub: one kick per 2 minutes while it keeps failing", async () => {
    const w = await world(); // nothing published: GitHub answers 404
    const pending: Promise<unknown>[] = [];
    w.deps = { ...w.deps, waitUntil: (p) => pending.push(p) };
    await request(w, "/api/catalog");
    await request(w, "/api/catalog");
    expect(pending).toHaveLength(1);
    await Promise.all(pending);
    w.clock.now += 121_000;
    await request(w, "/api/catalog");
    expect(pending).toHaveLength(2);
  });
});
