import { env as baseEnv } from "cloudflare:workers";
import { vi } from "vitest";
import { handleFetch } from "../src/index";
import { runSyncJob, type JobResult } from "../src/sync/job";
import { isFileDates, isReleasePart, isSync, type Deps, type Env, type QueueMessage, type SyncMessage } from "../src/types";
import { lookUpDates } from "../src/github/changes";
import { continueRelease } from "../src/github/release";
import { enqueueOutdated } from "../src/sync/scheduler";
import { MockGgg, type Clock } from "./mocks/ggg";
import { MockGitHub, neverSinkFiles } from "./mocks/github";

export const ORIGIN = "https://poe2fu.test";
export const START = Date.UTC(2026, 11, 6, 12, 0, 0);

export class FakeQueue {
  sent: QueueMessage[] = [];
  async send(body: QueueMessage, _opts?: unknown) {
    this.sent.push(body);
  }
  async sendBatch(msgs: Iterable<{ body: QueueMessage }>) {
    for (const m of msgs) this.sent.push(m.body);
  }
  /** Sync jobs only (release parts are run by `release()` / `drain()`). */
  take(): SyncMessage[] {
    const s = this.sent.filter(isSync);
    this.sent = this.sent.filter((m) => !isSync(m));
    return s;
  }
  takeFileDates() {
    const s = this.sent.filter(isFileDates);
    this.sent = this.sent.filter((m) => !isFileDates(m));
    return s;
  }
  takeReleaseParts() {
    const s = this.sent.filter(isReleasePart);
    this.sent = this.sent.filter((m) => !isReleasePart(m));
    return s;
  }
}

export interface World {
  clock: Clock;
  ggg: MockGgg;
  gh: MockGitHub;
  queue: FakeQueue;
  env: Env;
  deps: Deps;
  logs: string[];
}

export async function resetStorage(env: Env): Promise<void> {
  await env.DB.batch(
    ["file_changes", "account_filters", "selections", "tokens", "sessions", "oauth_states", "device_codes", "releases", "meta", "users"].map((t) =>
      env.DB.prepare(`DELETE FROM ${t}`),
    ),
  );
  const list = await env.FILTERS.list();
  if (list.objects.length) await env.FILTERS.delete(list.objects.map((o) => o.key));
}

/** A fresh world: empty DB/R2, mock GGG + GitHub, a fake clock and queue. */
export async function world(overrides: Partial<Env> = {}): Promise<World> {
  const clock: Clock = { now: START };
  const ggg = new MockGgg(clock);
  const gh = new MockGitHub();
  const queue = new FakeQueue();
  const logs: string[] = [];
  const env = {
    ...(baseEnv as unknown as Env),
    SYNC_QUEUE: queue as unknown as Queue<SyncMessage>,
    API_LIMITER: { limit: async () => ({ success: true }) } as unknown as RateLimit,
    BETA_LIMITER: { limit: async () => ({ success: true }) } as unknown as RateLimit,
    GGG_MIN_GAP_MS: "1500",
    ...overrides,
  } as Env;
  await resetStorage(env);
  const deps: Deps = {
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    },
    fetch: async (input, init) => {
      const req = new Request(input, init);
      const host = new URL(req.url).hostname;
      // GGG's public trade data (item pictures, art/icons.ts): not the account API the tests count.
      if (new URL(req.url).pathname.startsWith("/api/trade2/")) return new Response("not found", { status: 404 });
      if (host.endsWith("pathofexile.com")) return ggg.handle(req);
      if (host === "api.github.com" || host === "raw.githubusercontent.com") return gh.handle(req);
      if (host === "the price source") return ninja(req);
      throw new Error(`unexpected outbound request to ${host}`);
    },
  };
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logs.push(args.map(String).join(" "));
  });
  return { clock, ggg, gh, queue, env, deps, logs };
}

export function request(w: World, path: string, init: RequestInit & { cookie?: string; bearer?: string; csrf?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", `sid=${init.cookie}`);
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  if (init.csrf) headers.set("x-csrf-token", init.csrf);
  if (init.method && init.method !== "GET") headers.set("origin", headers.get("origin") ?? ORIGIN);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  return handleFetch(new Request(ORIGIN + path, { ...init, headers }), w.env, w.deps);
}

/** Publish a NeverSink release on the mock and run the release cron. */
export async function release(w: World, sha: string, version: string, levels?: number[]) {
  await w.gh.publish(sha, neverSinkFiles(version, levels));
  const { releaseCheck } = await import("../src/sync/scheduler");
  let queued = await releaseCheck(w.env, w.deps);
  // Like the queue consumer: finish a release that's downloaded in parts.
  for (let parts = w.queue.takeReleaseParts(); parts.length; parts = w.queue.takeReleaseParts()) {
    for (const p of parts) if (await continueRelease(w.env, w.deps, p.sha)) queued += await enqueueOutdated(w.env, "release");
  }
  for (let d = w.queue.takeFileDates(), i = 0; d.length && i < 20; d = w.queue.takeFileDates(), i++) {
    if (await lookUpDates(w.env, w.deps)) await w.queue.send({ kind: "file_dates" });
  }
  return queued;
}

/** Full web sign-in through /oauth/start -> mock GGG approval -> /oauth/callback. */
export async function signInWeb(w: World, uuid = "uuid-1", name = "Exile#1234"): Promise<{ sid: string; csrf: string }> {
  if (!w.ggg.accounts.has(uuid)) w.ggg.addAccount(uuid, name);
  const start = await request(w, "/oauth/start?flow=web");
  const { code, state } = w.ggg.approve(uuid, start.headers.get("location")!);
  const cb = await request(w, `/oauth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
  const sid = /sid=([^;]+)/.exec(cb.headers.get("set-cookie") || "")?.[1];
  if (!sid) throw new Error(`sign-in failed: ${cb.status} ${await cb.text()}`);
  const me = (await (await request(w, "/api/me", { cookie: sid })).json()) as { csrf: string };
  return { sid, csrf: me.csrf };
}

/** Run queued jobs like the consumer would, retries included (up to `maxRounds`). */
export async function drain(w: World, maxRounds = 10): Promise<JobResult[]> {
  const results: JobResult[] = [];
  let pending = w.queue.take().map((m) => ({ m, attempts: 1 }));
  for (let round = 0; round < maxRounds && pending.length; round++) {
    const next: typeof pending = [];
    for (const p of pending) {
      const r = await runSyncJob(w.env, w.deps, p.m, p.attempts);
      results.push(r);
      if (r.kind === "retry") {
        w.clock.now += r.delaySeconds * 1000;
        next.push({ m: p.m, attempts: p.attempts + 1 });
      }
    }
    pending = [...next, ...w.queue.take().map((m) => ({ m, attempts: 1 }))];
  }
  return results;
}

/** the price source's PoE2 economy API, as the tests see it (prices in Divine Orbs). */
export const NINJA_PRICES: Record<string, number> = {
  "Divine Orb": 1, "Mirror of Kalandra": 900, "Chaos Orb": 0.08, "Exalted Orb": 0.0025, "Orb of Alchemy": 0.013, "Orb of Annulment": 0.2,
  "Orb of Transmutation": 0.001, "Regal Orb": 0.004, "Vaal Orb": 0.02, "Gemcutter's Prism": 0.05, "Glassblower's Bauble": 0.002,
};
async function ninja(req: Request): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === "/poe2/api/economy/leagues") return Response.json([{ id: "Test League", name: "Test League" }, { id: "HC Test League", name: "HC Test League" }, { id: "Standard", name: "Standard" }]);
  if (url.pathname === "/poe2/api/economy/exchange/current/overview") {
    if (url.searchParams.get("type") !== "Currency") return Response.json({ core: { primary: "divine", rates: {} }, lines: [], items: [] });
    const names = Object.keys(NINJA_PRICES);
    return Response.json({
      core: { primary: "divine", rates: { exalted: 400, chaos: 12 } },
      lines: names.map((n, i) => ({ id: `c${i}`, primaryValue: NINJA_PRICES[n], volumePrimaryValue: 50 })),
      items: names.map((n, i) => ({ id: `c${i}`, name: n })),
    });
  }
  return new Response("not found", { status: 404 });
}
