import { describe, expect, it } from "vitest";
import { world, START } from "./helpers";
import { LIMITS, USAGE_CRON, checkUsage, levelFor, newAlerts, readUsage, windowAt } from "../src/ops/usage";
import { runScheduled } from "../src/sync/scheduler";
import type { Env } from "../src/types";

const ACCOUNT = "0123456789abcdef0123456789abcdef";
const limit = (id: string) => LIMITS.find((l) => l.id === id)!;

/** A fake Cloudflare GraphQL API answering each product's query from `data`. */
function analytics(data: { requests?: number; exceeded?: number; rowsRead?: number; rowsWritten?: number; queueOps?: number; fail?: string[] }) {
  const calls: string[] = [];
  const fetch = async (input: string | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    if (new URL(req.url).hostname !== "api.cloudflare.com") throw new Error(`unexpected ${req.url}`);
    expect(req.headers.get("authorization")).toBe("Bearer test-analytics-token");
    const q = ((await req.json()) as { query: string }).query;
    expect(q).toContain(`accountTag: "${ACCOUNT}"`);
    const product = q.includes("workersInvocations") ? "workers" : q.includes("d1Analytics") ? "d1" : q.includes("r2Operations") ? "r2" : "queues";
    calls.push(product);
    if (data.fail?.includes(product)) return Response.json({ data: null, errors: [{ message: "not authorized" }] });
    const acct: Record<string, unknown> = {
      workers: {
        workersInvocationsAdaptive: [
          { sum: { requests: data.requests ?? 0 }, dimensions: { status: "success" } },
          { sum: { requests: data.exceeded ?? 0 }, dimensions: { status: "exceededCpu" } },
        ],
      },
      d1: {
        d1AnalyticsAdaptiveGroups: [{ sum: { rowsRead: data.rowsRead ?? 0, rowsWritten: data.rowsWritten ?? 0 } }],
        d1StorageAdaptiveGroups: [
          { max: { databaseSizeBytes: 20e6 }, dimensions: { databaseId: "a" } },
          { max: { databaseSizeBytes: 25e6 }, dimensions: { databaseId: "a" } },
        ],
      },
      r2: {
        r2OperationsAdaptiveGroups: [
          { sum: { requests: 1000 }, dimensions: { actionType: "PutObject" } },
          { sum: { requests: 5000 }, dimensions: { actionType: "GetObject" } },
          { sum: { requests: 900 }, dimensions: { actionType: "DeleteObject" } },
        ],
        r2StorageAdaptiveGroups: [{ max: { payloadSize: 2e9, metadataSize: 1e6 }, dimensions: { bucketName: "poe2fu-filters" } }],
      },
      queues: { queueMessageOperationsAdaptiveGroups: [{ sum: { billableOperations: data.queueOps ?? 0 } }] },
    }[product] as Record<string, unknown>;
    return Response.json({ data: { viewer: { accounts: [acct] } }, errors: null });
  };
  return { fetch, calls };
}

async function alertWorld(data: Parameters<typeof analytics>[0], at = START) {
  const sent: { subject: string; text: string; to: string }[] = [];
  const email = { send: async (m: { subject: string; text: string; to: string }) => (sent.push(m), { messageId: "x" }) };
  const w = await world({
    ALERT_EMAIL: email as unknown as SendEmail,
    ALERT_EMAIL_TO: "owner@example.com",
    CF_ACCOUNT_ID: ACCOUNT,
    CF_ANALYTICS_TOKEN: "test-analytics-token",
  } as Partial<Env>);
  await w.env.DB.prepare("DELETE FROM meta WHERE k LIKE 'usage_alerts%'").run();
  const api = analytics(data);
  w.deps.fetch = api.fetch;
  w.clock.now = at;
  return { w, sent, api };
}

describe("usage numbers", () => {
  it("adds up each product and sorts R2 operations into Class A, Class B and free", () => {
    const u = readUsage({
      workers: { workersInvocationsAdaptive: [{ sum: { requests: 70 }, dimensions: { status: "success" } }, { sum: { requests: 3 }, dimensions: { status: "exceededResources" } }] },
      r2: {
        r2OperationsAdaptiveGroups: [
          { sum: { requests: 10 }, dimensions: { actionType: "PutObject" } },
          { sum: { requests: 4 }, dimensions: { actionType: "ListObjects" } },
          { sum: { requests: 50 }, dimensions: { actionType: "GetObject" } },
          { sum: { requests: 99 }, dimensions: { actionType: "DeleteObject" } },
        ],
      },
    });
    expect(u).toMatchObject({ worker_requests: 73, cpu_exceeded: 3, r2_class_a: 14, r2_class_b: 50 });
    expect(u.d1_rows_read).toBeUndefined();
  });

  it("warns on pace only once enough of the day has passed", () => {
    const req = limit("worker_requests");
    const early = windowAt(START - 12 * 3600_000 + 2 * 3600_000); // 02:00 UTC
    const six = windowAt(Date.UTC(2026, 11, 6, 6, 0, 0));
    expect(levelFor(req, 20_000, early)).toBeNull();
    expect(levelFor(req, 30_000, six)).toBe("pace"); // 30k in 6 hours -> 120k a day
    expect(levelFor(req, 20_000, six)).toBeNull();
    expect(levelFor(req, 80_000, six)).toBe("warning");
    expect(levelFor(req, 100_000, six)).toBe("limit");
  });

  it("waits for half the day before projecting limits that come in bursts", () => {
    const q = limit("queue_operations");
    const seven = windowAt(Date.UTC(2026, 11, 6, 7, 0, 0));
    const fourteen = windowAt(Date.UTC(2026, 11, 6, 14, 0, 0));
    expect(levelFor(q, 3_912, seven)).toBeNull(); // one morning rebuild, not 13,000 by midnight
    expect(levelFor(q, 6_000, fourteen)).toBe("pace");
  });

  it("sends each level once per day, and again the next day", () => {
    const state: Record<string, string> = {};
    const noon = windowAt(START);
    expect(newAlerts({ worker_requests: 85_000 }, noon, state).map((a) => a.level)).toEqual(["warning"]);
    expect(newAlerts({ worker_requests: 90_000 }, noon, state)).toEqual([]);
    expect(newAlerts({ worker_requests: 60_000 }, noon, state)).toEqual([]); // pace is lower than warning
    expect(newAlerts({ worker_requests: 100_500 }, noon, state).map((a) => a.level)).toEqual(["limit"]);
    expect(newAlerts({ worker_requests: 85_000 }, windowAt(START + 86_400_000), state).map((a) => a.level)).toEqual(["warning"]);
  });
});

describe("hourly usage check", () => {
  it("does nothing until the secrets are set", async () => {
    const w = await world();
    expect(await checkUsage(w.env, w.deps)).toBeNull();
  });

  it("says which secret is empty, once a day, when only some are set", async () => {
    const { w, sent, api } = await alertWorld({ requests: 1 });
    (w.env as Env).CF_ANALYTICS_TOKEN = "";
    expect(await checkUsage(w.env, w.deps)).toBeNull();
    expect(await checkUsage(w.env, w.deps)).toBeNull();
    expect(api.calls).toEqual([]);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toMatch(/can't start/);
    expect(sent[0].text).toContain("empty, so the hourly usage check can't run: CF_ANALYTICS_TOKEN");
  });

  it("emails once when alerts start working, then only when a limit gets close", async () => {
    const { w, sent, api } = await alertWorld({ requests: 1200, rowsRead: 40_000 });
    await runScheduled(USAGE_CRON, w.env, w.deps);
    expect(api.calls.sort()).toEqual(["d1", "queues", "r2", "workers"]);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("owner@example.com");
    expect(sent[0].subject).toContain("usage alerts are on");
    expect(sent[0].text).toContain("Worker requests today: 1,200 of 100,000 (1%)");
    expect(sent[0].text).toContain("R2 storage: 2.00 GB of 10.00 GB");
    expect(sent[0].text).toContain("Largest D1 database: 25.0 MB of 500.0 MB");

    await runScheduled(USAGE_CRON, w.env, w.deps);
    expect(sent).toHaveLength(1);
  });

  it("warns at 80% and again when the limit is reached, without repeating each hour", async () => {
    const { w, sent } = await alertWorld({ requests: 82_000, rowsWritten: 10 });
    await checkUsage(w.env, w.deps); // hello + warning
    const warn = sent.find((m) => m.subject.includes("82%"))!;
    expect(warn.subject).toBe("poe2filters.com is at 82% of a Cloudflare limit: Worker requests today");
    expect(warn.text).toContain("error 1027");
    w.clock.now += 3600_000;
    await checkUsage(w.env, w.deps);
    expect(sent).toHaveLength(2);

    w.deps.fetch = analytics({ requests: 100_000 }).fetch;
    w.clock.now += 3600_000;
    await checkUsage(w.env, w.deps);
    expect(sent).toHaveLength(3);
    expect(sent[2].subject).toBe("poe2filters.com hit a Cloudflare limit: Worker requests today");
  });

  it("says so once a day when it can't read any usage, and keeps the other products when one fails", async () => {
    const broken = await alertWorld({ fail: ["workers", "d1", "r2", "queues"] });
    await checkUsage(broken.w.env, broken.w.deps);
    await checkUsage(broken.w.env, broken.w.deps);
    expect(broken.sent.map((m) => m.subject)).toEqual(["poe2filters.com: usage alerts can't read Cloudflare's numbers"]);
    expect(broken.sent[0].text).toContain("not authorized");

    const partly = await alertWorld({ fail: ["r2"], queueOps: 9_500 });
    const res = await checkUsage(partly.w.env, partly.w.deps);
    expect(res?.failed).toEqual(["r2"]);
    expect(res?.alerts.map((a) => `${a.limit.id}:${a.level}`)).toEqual(["queue_operations:warning"]);
  });

  it("tries again next hour if the email couldn't be sent", async () => {
    const { w } = await alertWorld({ requests: 90_000 });
    let tries = 0;
    w.env.ALERT_EMAIL = { send: async () => (tries++, Promise.reject(new Error("not verified"))) } as unknown as SendEmail;
    await checkUsage(w.env, w.deps);
    await checkUsage(w.env, w.deps);
    expect(tries).toBe(4); // hello + warning, twice
  });
});

describe("pasted secret values", () => {
  it("finds the account ID and the email address inside quotes, spaces or extra text", async () => {
    const { accountId, recipient } = await import("../src/ops/usage");
    expect(accountId(` "${ACCOUNT.toUpperCase()}"\r\n`)).toBe(ACCOUNT);
    expect(accountId(`https://dash.cloudflare.com/${ACCOUNT}/workers`)).toBe(ACCOUNT);
    expect(accountId("not an id")).toBeNull();
    expect(accountId(`${ACCOUNT}0`)).toBeNull();
    expect(recipient(' "me@example.com"\r\n')).toBe("me@example.com");
    expect(recipient("Me <me@example.com>")).toBe("me@example.com");
    expect(recipient("nobody")).toBeNull();
  });
});
