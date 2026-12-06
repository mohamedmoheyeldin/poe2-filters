import { describe, expect, it } from "vitest";
import { getMeta } from "../src/db/meta";
import { latestCatalog, pruneReleases } from "../src/github/release";
import { releaseCheck } from "../src/sync/scheduler";
import { release, world } from "./helpers";
import { neverSinkFiles } from "./mocks/github";

describe("release detection", () => {
  it("stores a new release in R2 once, then sets latest_sha last", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "0.10.4");
    expect(await getMeta(w.env, "latest_sha")).toBe("a".repeat(40));
    const c = (await latestCatalog(w.env))!;
    expect(c.entries).toHaveLength(6); // 3 levels × NORMAL + DARKMODE; README and ADDITIONAL-FILES ignored
    const obj = await w.env.FILTERS.get(c.entries[0].r2_key);
    expect(await obj!.text()).toContain("VERSION:  0.10.4");
    expect(w.gh.calls.every((c) => c.auth)).toBe(false); // raw downloads don't carry the token
    expect(w.gh.calls.filter((c) => c.url.includes("api.github.com")).every((c) => c.auth)).toBe(true);
  });

  it("does nothing on 304 (ETag) and costs no tree or file downloads", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "0.10.4");
    const before = w.gh.calls.length;
    expect(await releaseCheck(w.env, w.deps)).toBe(0);
    expect(w.gh.calls.slice(before).map((c) => c.status)).toEqual([304]);
  });

  it("keeps the old latest_sha when a download fails, and retries next time", async () => {
    const w = await world();
    await release(w, "a".repeat(40), "0.10.4");
    w.gh.failRaw = true;
    await w.gh.publish("b".repeat(40), neverSinkFiles("0.10.5"));
    await releaseCheck(w.env, w.deps);
    expect(await getMeta(w.env, "latest_sha")).toBe("a".repeat(40));
    w.gh.failRaw = false;
    await releaseCheck(w.env, w.deps);
    expect(await getMeta(w.env, "latest_sha")).toBe("b".repeat(40));
  });

  it("prunes R2 and D1 to the last 3 releases", async () => {
    const w = await world();
    for (const [i, ch] of ["a", "b", "c", "d"].entries()) {
      w.clock.now += 1000_000;
      await release(w, ch.repeat(40), `0.10.${i}`);
    }
    expect(await pruneReleases(w.env, 3)).toBe(1);
    const left = await w.env.FILTERS.list({ prefix: "filters/" });
    expect(left.objects.some((o) => o.key.startsWith(`filters/${"a".repeat(40)}/`))).toBe(false);
    expect(left.objects.some((o) => o.key.startsWith(`filters/${"d".repeat(40)}/`))).toBe(true);
  });
});
