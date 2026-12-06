import { describe, expect, it } from "vitest";
import { getMeta } from "../src/db/meta";
import { afterCall, BackoffError, beforeCall, parseRateLimit, waitForPolicy } from "../src/ggg/ratelimit";
import { world } from "./helpers";

const headers = (h: Record<string, string>) => new Headers(h);

describe("GGG rate-limit headers", () => {
  it("parses policy, rules, limits and state", () => {
    const p = parseRateLimit(
      headers({
        "x-rate-limit-policy": "item-filter",
        "x-rate-limit-rules": "client,account",
        "x-rate-limit-client": "10:5:60,30:60:300",
        "x-rate-limit-client-state": "3:5:0,8:60:0",
        "x-rate-limit-account": "5:10:60",
        "x-rate-limit-account-state": "5:10:42",
      }),
    );
    expect(p?.policy).toBe("item-filter");
    expect(p?.rules).toEqual([
      { hits: 10, period: 5, restrict: 60, current: 3, active: 0 },
      { hits: 30, period: 60, restrict: 300, current: 8, active: 0 },
      { hits: 5, period: 10, restrict: 60, current: 5, active: 42 },
    ]);
    expect(parseRateLimit(headers({}))).toBeNull();
  });

  it("waits when the next call would reach max-1, or while restricted", () => {
    const at = 1_000_000;
    expect(waitForPolicy({ at, rules: [{ hits: 10, period: 5, restrict: 60, current: 8, active: 0 }] }, at + 1000)).toBe(0);
    expect(waitForPolicy({ at, rules: [{ hits: 10, period: 5, restrict: 60, current: 9, active: 0 }] }, at + 1000)).toBe(4000);
    expect(waitForPolicy({ at, rules: [{ hits: 10, period: 5, restrict: 60, current: 9, active: 0 }] }, at + 6000)).toBe(0);
    expect(waitForPolicy({ at, rules: [{ hits: 10, period: 5, restrict: 60, current: 0, active: 30 }] }, at)).toBe(30000);
  });
});

describe("throttle", () => {
  it("keeps the minimum gap between calls", async () => {
    const w = await world();
    await beforeCall(w.env, w.deps, "item-filter");
    const t0 = w.clock.now;
    await beforeCall(w.env, w.deps, "item-filter");
    expect(w.clock.now - t0).toBe(1500);
  });

  it("a 429 sets the global backoff from Retry-After; a long wait is handed back to the queue", async () => {
    const w = await world();
    await afterCall(w.env, w.deps, "item-filter", new Response(null, { status: 429, headers: { "retry-after": "120" } }));
    expect(Number(await getMeta(w.env, "ggg_backoff_until"))).toBe(w.clock.now + 120_000);
    await expect(beforeCall(w.env, w.deps, "item-filter")).rejects.toBeInstanceOf(BackoffError);
    w.clock.now += 121_000;
    await expect(beforeCall(w.env, w.deps, "item-filter")).resolves.toBeUndefined();
  });

  it("an active restriction in the headers also sets the backoff", async () => {
    const w = await world();
    const res = new Response(null, {
      headers: { "x-rate-limit-policy": "p", "x-rate-limit-rules": "client", "x-rate-limit-client": "5:10:60", "x-rate-limit-client-state": "6:10:60" },
    });
    await afterCall(w.env, w.deps, "item-filter", res);
    expect(Number(await getMeta(w.env, "ggg_backoff_until"))).toBe(w.clock.now + 60_000);
  });
});
