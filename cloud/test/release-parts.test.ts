import { describe, expect, it } from "vitest";
import { continueRelease, latestCatalog } from "../src/github/release";
import { releaseCheck } from "../src/sync/scheduler";
import { neverSinkFiles } from "./mocks/github";
import { world } from "./helpers";

describe("release download in parts (free plan: max 50 subrequests per invocation)", () => {
  it("stores a release over several invocations, never using a half-stored one", async () => {
    const w = await world({ RELEASE_FILES_PER_RUN: "5" });
    await w.gh.publish("d4d4d4", neverSinkFiles("3.0.0", [0, 1, 2, 3, 4, 5, 6])); // 14 filter files

    let calls = w.gh.calls.length;
    await releaseCheck(w.env, w.deps);
    expect(w.gh.calls.length - calls).toBe(2 + 5); // commit + tree + 5 files
    expect(await latestCatalog(w.env)).toBeNull(); // not usable yet

    const parts: number[] = [];
    for (let p = w.queue.takeReleaseParts(); p.length; p = w.queue.takeReleaseParts()) {
      calls = w.gh.calls.length;
      await continueRelease(w.env, w.deps, p[0].sha);
      parts.push(w.gh.calls.length - calls);
    }
    expect(parts).toEqual([5, 5]); // 5 + 5 + 4 = 14 files (+ CHANGELOG.md in the last run), each run within the limit
    const c = await latestCatalog(w.env);
    expect(c?.sha).toBe("d4d4d4");
    expect(c?.entries).toHaveLength(14);
  });

  it("a cron during a pending download just continues it (no second tree read)", async () => {
    const w = await world({ RELEASE_FILES_PER_RUN: "5" });
    await w.gh.publish("e5e5e5", neverSinkFiles("3.1.0", [0, 1, 2, 3, 4, 5, 6]));
    await releaseCheck(w.env, w.deps);
    w.queue.takeReleaseParts(); // the queued part is lost/slow; the cron picks it up
    const before = w.gh.calls.filter((c) => c.url.includes("/git/trees/")).length;
    await releaseCheck(w.env, w.deps);
    expect(w.gh.calls.filter((c) => c.url.includes("/git/trees/")).length).toBe(before);
    expect(await latestCatalog(w.env)).toBeNull();
    await releaseCheck(w.env, w.deps);
    expect((await latestCatalog(w.env))?.sha).toBe("e5e5e5");
  });
});
