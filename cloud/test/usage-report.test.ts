import { describe, expect, it } from "vitest";
import { buildReport, collect } from "../src/ops/usage-report";

const ACCOUNT = "0123456789abcdef0123456789abcdef";
// 18:00 UTC: three quarters of the day has passed.
const NOW = Date.UTC(2026, 11, 9, 18, 0, 0);

/** A fake Cloudflare GraphQL API. `fail` lists datasets that answer with an error. */
function cloudflare(opts: { requests?: number; errors?: number; fail?: string[] } = {}) {
  return async (_url: string, init: RequestInit) => {
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer t");
    const q = (JSON.parse(String(init.body)) as { query: string }).query;
    expect(q).toContain(`accountTag: "${ACCOUNT}"`);
    const dataset = q.match(/(\w+)\(limit/)?.[1] ?? "";
    if (opts.fail?.some((f) => q.includes(f))) return Response.json({ data: null, errors: [{ message: `no access to ${dataset}` }] });
    const requests = opts.requests ?? 1000;
    const acct: Record<string, unknown[]> = {
      workersInvocationsAdaptive: q.includes("status")
        ? q.includes("quantiles")
          ? [{ sum: { requests, errors: opts.errors ?? 0, subrequests: 0 }, quantiles: { cpuTimeP50: 1200, cpuTimeP99: 8000 }, dimensions: { scriptName: "poe2-filter-updater-cloud" } }]
          : [
              { sum: { requests }, dimensions: { scriptName: "poe2-filter-updater-cloud", status: "success" } },
              { sum: { requests: 3 }, dimensions: { scriptName: "poe2-filter-updater-cloud", status: "exceededCpu" } },
            ]
        : [{ sum: { requests, errors: opts.errors ?? 0, subrequests: 0 }, quantiles: { cpuTimeP50: 1200, cpuTimeP99: 8000 }, dimensions: { scriptName: "poe2-filter-updater-cloud" } }],
      d1AnalyticsAdaptiveGroups: [{ sum: { rowsRead: 1000, rowsWritten: 10 } }],
      d1StorageAdaptiveGroups: [{ max: { databaseSizeBytes: 5e6 }, dimensions: { databaseId: "db" } }],
      r2OperationsAdaptiveGroups: [{ sum: { requests: 50 }, dimensions: { actionType: "GetObject" } }],
      r2StorageAdaptiveGroups: [{ max: { payloadSize: 1e8, metadataSize: 0 }, dimensions: { bucketName: "b" } }],
      queueMessageOperationsAdaptiveGroups: [{ sum: { billableOperations: 20 } }],
      rumPageloadEventsAdaptiveGroups: [
        { count: 300, sum: { visits: 120 }, dimensions: { date: "2026-12-09", requestPath: "/filters", refererHost: "reddit.com", countryName: "US" } },
      ],
    };
    return Response.json({ data: { viewer: { accounts: [acct] } }, errors: null });
  };
}

describe("Cloudflare usage report (GitHub Action)", () => {
  it("passes and shows limits, visitors and Worker health on a normal day", async () => {
    const r = buildReport(await collect(cloudflare(), "t", ACCOUNT, NOW));
    expect(r.failures).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.usage.worker_requests).toBe(1003);
    expect(r.markdown).toContain("| Worker requests today | 1,003 | 100,000 | 1.0% | OK |");
    expect(r.markdown).toContain("| 2026-12-09 | 120 | 300 |");
    expect(r.markdown).toContain("| /filters | 120 | 300 |");
    expect(r.markdown).toContain("| reddit.com |");
    expect(r.markdown).toContain("exceededCpu");
    expect(r.markdown).toContain("1.2 ms");
    expect(r.headline).toBe("Worker requests today: 1,003 of 100,000; D1 rows read today: 1,000; visits 2026-12-09: 120 (300 page views); every section read");
  });

  it("fails at 80% of a limit and warns when a Worker's error rate is high", async () => {
    const r = buildReport(await collect(cloudflare({ requests: 85_000, errors: 5_000 }), "t", ACCOUNT, NOW));
    expect(r.failures.join()).toMatch(/Worker requests today: 85,003 of 100,000 \(85%\)/);
    expect(r.markdown).toContain("Over 80%");
    expect(r.markdown).toContain("[!CAUTION]");
    expect(r.warnings.join()).toMatch(/poe2-filter-updater-cloud: 5.9% of requests failed/);
  });

  it("warns, without failing, when today is on pace to pass a limit", async () => {
    const r = buildReport(await collect(cloudflare({ requests: 79_000 }), "t", ACCOUNT, NOW));
    expect(r.failures).toEqual([]);
    expect(r.warnings.join()).toMatch(/Worker requests today is on pace/);
  });

  it("fails when the alert check's own queries break, but keeps the rest of the report", async () => {
    const r = buildReport(await collect(cloudflare({ fail: ["d1Analytics", "rumPageload"] }), "t", ACCOUNT, NOW));
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0]).toMatch(/Couldn't read d1 usage .*no access/);
    expect(r.markdown).toContain("| D1 rows read today | not readable |");
    expect(r.markdown).toContain("| Worker requests today | 1,003 |");
    expect(r.markdown).toContain("Not readable: HTTP 200: no access");
    expect(r.headline).toContain("not readable: d1, topCountries, topPages, topReferrers, visitorsByDay");
  });

  it("fails with a clear reason when the token can't read anything", async () => {
    const r = buildReport(await collect(async () => Response.json({ errors: [{ message: "Authentication error" }] }, { status: 403 }), "t", ACCOUNT, NOW));
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0]).toMatch(/Couldn't read any usage.*Authentication error.*CF_ANALYTICS_TOKEN/);
  });
});

describe("pasted token check", () => {
  it("explains a token with a line break or the test command in it, without calling Cloudflare", async () => {
    const r = buildReport(await collect(async () => { throw new Error("should not be called"); }, "abc\ncurl -H x", ACCOUNT, NOW));
    expect(r.failures[0]).toMatch(/spaces or line breaks/);
  });
});

describe("R2 month query range", () => {
  it("stays within GraphQL's 30-day limit on the last day of a 31-day month", async () => {
    const { monthQueryStart, windowAt } = await import("../src/ops/usage");
    expect(monthQueryStart(windowAt(Date.UTC(2026, 11, 9, 12)))).toBe("2026-12-01T00:00:00.000Z");
    const late = windowAt(Date.UTC(2026, 11, 31, 23));
    expect(Date.parse(late.now) - Date.parse(monthQueryStart(late))).toBeLessThan(30 * 86_400_000);
  });
});
