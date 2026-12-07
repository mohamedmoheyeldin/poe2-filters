import { describe, expect, it } from "vitest";
import { neverSinkFiles } from "./mocks/github";
import { release, request, world } from "./helpers";

describe("'Updated' tags: when NeverSink last changed each filter", () => {
  it("first release: dates from the repo history; next release: only changed files get its date", async () => {
    const w = await world();
    w.gh.date = "2026-09-01T00:00:00Z";
    await w.gh.publish("a1a1a1", neverSinkFiles("1.0.0", [0, 2]));
    w.gh.date = "2026-10-01T00:00:00Z";
    await release(w, "b2b2b2", "1.0.1", [0, 2]); // every file changed (version line)

    const get = async () =>
      (await (await request(w, "/api/filter-changes")).json()) as {
        styles: Record<string, number>; levels: Record<string, number>; filters: Record<string, { changed_at: number; version: string | null }>;
      };
    const oct1 = Date.parse("2026-10-01T00:00:00Z") / 1000;
    let c = await get();
    expect(c.levels["0-SOFT"]).toBe(oct1);
    expect(c.styles.DARKMODE).toBe(oct1);

    // Next release changes only the 2-SEMI-STRICT dark filter.
    const files = neverSinkFiles("1.0.1", [0, 2]).map((f) =>
      f.path.includes("2-SEMI-STRICT (darkmode)") ? { ...f, text: f.text + "# tweak\n" } : f);
    w.gh.date = "2026-11-15T00:00:00Z";
    await w.gh.publish("c3c3c3", files, "2026-11-15T00:00:00Z");
    const { releaseCheck } = await import("../src/sync/scheduler");
    await releaseCheck(w.env, w.deps);
    const nov15 = Date.parse("2026-11-15T00:00:00Z") / 1000;
    c = await get();
    expect(c.filters["2-SEMI-STRICT|DARKMODE"].changed_at).toBe(nov15);
    expect(c.filters["0-SOFT|DARKMODE"].changed_at).toBe(oct1);
    expect(c.styles.DARKMODE).toBe(nov15);
    expect(c.styles.NORMAL).toBe(oct1);
    expect(c.levels["2-SEMI-STRICT"]).toBe(nov15);
    expect(c.levels["0-SOFT"]).toBe(oct1);
  });

  it("is public: no tester code or sign-in needed (the desktop app reads it)", async () => {
    const w = await world({ BETA_GATE: "on" });
    expect((await request(w, "/api/filter-changes")).status).toBe(200);
  });
});
