/**
 * Free-plan usage alerts (docs/USAGE-ALERTS.md).
 *
 * Once an hour (USAGE_CRON) the Worker reads the account's usage from Cloudflare's GraphQL
 * Analytics API and emails the owner when a Workers Free plan limit is getting close:
 *   - "pace"    the day (or month) so far is on course to pass the limit before it resets
 *   - "warning" 80% used
 *   - "limit"   100% used: that part of the site is failing until the reset
 * Each limit emails at most once per level per day (per month for monthly limits and storage),
 * so a busy day sends a few emails, not one an hour.
 *
 * Cloudflare itself only emails when D1's daily limit is already hit, and its usage notifications
 * need a paid plan, so this fills the gap. It is off until all three secrets are set:
 *   CF_ACCOUNT_ID, CF_ANALYTICS_TOKEN (Account Analytics: Read), ALERT_EMAIL_TO (a verified
 *   Email Routing destination address), plus the ALERT_EMAIL send_email binding in wrangler.jsonc.
 */
import { getMeta, setMeta } from "../db/meta";
import type { Deps, Env } from "../types";
import { log } from "../util/log";

export const USAGE_CRON = "45 * * * *";
const GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";
export const SENDER = "alerts@poe2filters.com";
const STATE_KEY = "usage_alerts";
const HELLO_KEY = "usage_alerts_hello";
const BROKEN_KEY = "usage_alerts_broken";

export const WARN_AT = 0.8;
const GB = 1e9;
const MB = 1e6;

type Period = "day" | "month" | "storage";
export type Level = "pace" | "warning" | "limit";
const RANK: Record<Level, number> = { pace: 1, warning: 2, limit: 3 };

/** One Workers Free plan limit (Cloudflare docs, Dec 2026). */
export interface Limit {
  id: string;
  label: string;
  max: number;
  period: Period;
  /** What happens to the site when it's used up, in plain words. */
  effect: string;
  unit?: "bytes";
  /**
   * Used in bursts (a release or the daily price update rebuilds every filter in one go), not
   * evenly through the day: the pace check waits for half the day, so one morning burst isn't
   * multiplied by four.
   */
  bursty?: boolean;
}

export const LIMITS: Limit[] = [
  {
    id: "worker_requests",
    label: "Worker requests today",
    max: 100_000,
    period: "day",
    effect: "Pages and the API show Cloudflare error 1027 until midnight UTC. Plain files (pictures, scripts, fonts) keep working.",
  },
  {
    id: "d1_rows_read",
    label: "D1 rows read today",
    max: 5_000_000,
    period: "day",
    effect: "Database reads fail until midnight UTC: filter lists, filter pages and the editor stop loading.",
  },
  {
    id: "d1_rows_written",
    label: "D1 rows written today",
    max: 100_000,
    period: "day",
    effect: "Database writes fail until midnight UTC: filter rebuilds and download counts stop saving.",
    bursty: true,
  },
  {
    id: "queue_operations",
    label: "Queue operations today",
    max: 10_000,
    period: "day",
    effect: "Background jobs (filter rebuilds, sync) can't be queued until midnight UTC.",
    bursty: true,
  },
  {
    id: "r2_class_a",
    label: "R2 writes and lists this month (Class A)",
    max: 1_000_000,
    period: "month",
    effect: "Above the free amount R2 charges $4.50 per million, or uploads fail if there's no card on file.",
  },
  {
    id: "r2_class_b",
    label: "R2 reads this month (Class B)",
    max: 10_000_000,
    period: "month",
    effect: "Above the free amount R2 charges $0.36 per million, or reads fail if there's no card on file.",
  },
  {
    id: "r2_storage",
    label: "R2 storage",
    max: 10 * GB,
    period: "storage",
    unit: "bytes",
    effect: "Above 10 GB R2 charges $0.015 per GB a month. Old releases can be pruned sooner to free space.",
  },
  {
    id: "d1_db_size",
    label: "Largest D1 database",
    max: 500 * MB,
    period: "storage",
    unit: "bytes",
    effect: "A free D1 database can't grow past 500 MB: new rows stop saving.",
  },
  {
    id: "d1_storage",
    label: "D1 storage, all databases",
    max: 5 * GB,
    period: "storage",
    unit: "bytes",
    effect: "Past 5 GB in total, D1 stops accepting new data.",
  },
  {
    id: "cpu_exceeded",
    label: "Worker runs stopped for using too much CPU today",
    // Not a quota: each run gets 10 ms of CPU. Many stopped runs mean some page or job is too heavy.
    max: 100,
    period: "day",
    effect: "Those requests or jobs failed. A few a day (big filter rebuilds) is normal; many means a page got too heavy.",
  },
];

export type Usage = Partial<Record<string, number>>;

/** R2 operation names that are free; everything else is Class A or B (R2 pricing page). */
const R2_FREE = new Set(["DeleteObject", "DeleteBucket", "AbortMultipartUpload"]);
const R2_CLASS_B = new Set([
  "HeadBucket",
  "HeadObject",
  "GetObject",
  "UsageSummary",
  "GetBucketEncryption",
  "GetBucketLocation",
  "GetBucketCors",
  "GetBucketLifecycleConfiguration",
]);

interface Window {
  day: string; // YYYY-MM-DD (UTC)
  dayStart: string;
  monthStart: string;
  now: string;
  /** Share of the day / month that has passed, 0..1. */
  dayDone: number;
  monthDone: number;
}

export function windowAt(ms: number): Window {
  const d = new Date(ms);
  const dayStartMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const monthStartMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const nextMonthMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return {
    day: new Date(dayStartMs).toISOString().slice(0, 10),
    dayStart: new Date(dayStartMs).toISOString(),
    monthStart: new Date(monthStartMs).toISOString(),
    now: d.toISOString(),
    dayDone: (ms - dayStartMs) / 86_400_000,
    monthDone: (ms - monthStartMs) / (nextMonthMs - monthStartMs),
  };
}

/**
 * GraphQL refuses ranges wider than 30 days, and a 31-day month is wider on its last day. Losing at
 * most that day's first hours of R2 operations is harmless for an alert.
 */
export function monthQueryStart(w: Window): string {
  const max = Date.parse(w.now) - 30 * 86_400_000 + 60_000;
  return new Date(Math.max(Date.parse(w.monthStart), max)).toISOString();
}

/** The GraphQL queries, one per product so a change in one dataset can't hide the others. */
export function queries(account: string, w: Window): Record<string, string> {
  const acct = `viewer { accounts(filter: { accountTag: "${account}" }) {`;
  const today = `datetime_geq: "${w.dayStart}", datetime_leq: "${w.now}"`;
  return {
    workers: `{ ${acct}
      workersInvocationsAdaptive(limit: 1000, filter: { ${today} }) { sum { requests } dimensions { status } }
    } } }`,
    d1: `{ ${acct}
      d1AnalyticsAdaptiveGroups(limit: 1000, filter: { date: "${w.day}" }) { sum { rowsRead rowsWritten } }
      d1StorageAdaptiveGroups(limit: 1000, filter: { date: "${w.day}" }) { max { databaseSizeBytes } dimensions { databaseId } }
    } } }`,
    r2: `{ ${acct}
      r2OperationsAdaptiveGroups(limit: 1000, filter: { datetime_geq: "${monthQueryStart(w)}", datetime_leq: "${w.now}" }) { sum { requests } dimensions { actionType } }
      r2StorageAdaptiveGroups(limit: 1000, filter: { ${today} }) { max { payloadSize metadataSize } dimensions { bucketName } }
    } } }`,
    queues: `{ ${acct}
      queueMessageOperationsAdaptiveGroups(limit: 1000, filter: { ${today} }) { sum { billableOperations } }
    } } }`,
  };
}

type Row = { sum?: Record<string, number>; max?: Record<string, number>; dimensions?: Record<string, string> };
type Account = Record<string, Row[] | undefined>;

const add = (rows: Row[] | undefined, pick: (r: Row) => number | undefined) =>
  (rows ?? []).reduce((n, r) => n + (Number(pick(r)) || 0), 0);

/** Biggest value per dimension (storage is sampled over time), then summed or maxed across them. */
function perKey(rows: Row[] | undefined, key: string, pick: (r: Row) => number) {
  const best = new Map<string, number>();
  for (const r of rows ?? []) {
    const k = r.dimensions?.[key] ?? "";
    best.set(k, Math.max(best.get(k) ?? 0, Number(pick(r)) || 0));
  }
  const vals = [...best.values()];
  return { total: vals.reduce((a, b) => a + b, 0), largest: vals.length ? Math.max(...vals) : 0 };
}

/** Turn the GraphQL answers into one number per limit id. Missing products stay undefined. */
export function readUsage(parts: Partial<Record<string, Account>>): Usage {
  const u: Usage = {};
  const w = parts.workers;
  if (w) {
    const rows = w.workersInvocationsAdaptive;
    u.worker_requests = add(rows, (r) => r.sum?.requests);
    u.cpu_exceeded = add(rows, (r) => (/^exceeded/i.test(r.dimensions?.status ?? "") ? r.sum?.requests : 0));
  }
  const d = parts.d1;
  if (d) {
    u.d1_rows_read = add(d.d1AnalyticsAdaptiveGroups, (r) => r.sum?.rowsRead);
    u.d1_rows_written = add(d.d1AnalyticsAdaptiveGroups, (r) => r.sum?.rowsWritten);
    const size = perKey(d.d1StorageAdaptiveGroups, "databaseId", (r) => r.max?.databaseSizeBytes ?? 0);
    u.d1_storage = size.total;
    u.d1_db_size = size.largest;
  }
  const r2 = parts.r2;
  if (r2) {
    let a = 0;
    let b = 0;
    for (const r of r2.r2OperationsAdaptiveGroups ?? []) {
      const op = r.dimensions?.actionType ?? "";
      const n = Number(r.sum?.requests) || 0;
      if (R2_FREE.has(op)) continue;
      if (R2_CLASS_B.has(op)) b += n;
      else a += n;
    }
    u.r2_class_a = a;
    u.r2_class_b = b;
    u.r2_storage = perKey(r2.r2StorageAdaptiveGroups, "bucketName", (r) => (r.max?.payloadSize ?? 0) + (r.max?.metadataSize ?? 0)).total;
  }
  const q = parts.queues;
  if (q) u.queue_operations = add(q.queueMessageOperationsAdaptiveGroups, (r) => r.sum?.billableOperations);
  return u;
}

/** Projection to the end of the day or month needs enough of it behind us to mean anything. */
const MIN_DONE: Record<Period, number> = { day: 0.25, month: 0.2, storage: 2 };
/** The same for limits used in bursts (Limit.bursty). */
const MIN_DONE_BURSTY = 0.5;

export function levelFor(limit: Limit, used: number, w: Window): Level | null {
  if (used >= limit.max) return "limit";
  if (used >= limit.max * WARN_AT) return "warning";
  const done = limit.period === "day" ? w.dayDone : limit.period === "month" ? w.monthDone : 0;
  const minDone = limit.bursty && limit.period === "day" ? MIN_DONE_BURSTY : MIN_DONE[limit.period];
  if (limit.id !== "cpu_exceeded" && done >= minDone && used / done >= limit.max) return "pace";
  return null;
}

const periodKey = (limit: Limit, w: Window) => (limit.period === "day" ? w.day : w.monthStart.slice(0, 7));

export interface Alert {
  limit: Limit;
  used: number;
  level: Level;
  projected?: number;
}

/** Alerts that haven't been sent at this level (or higher) in this period. Updates `state`. */
export function newAlerts(usage: Usage, w: Window, state: Record<string, string>): Alert[] {
  const out: Alert[] = [];
  for (const limit of LIMITS) {
    const used = usage[limit.id];
    if (used === undefined) continue;
    const level = levelFor(limit, used, w);
    if (!level) continue;
    const period = periodKey(limit, w);
    const [prevPeriod, prevLevel] = (state[limit.id] ?? "").split("|");
    if (prevPeriod === period && RANK[prevLevel as Level] >= RANK[level]) continue;
    state[limit.id] = `${period}|${level}`;
    const done = limit.period === "day" ? w.dayDone : w.monthDone;
    out.push({ limit, used, level, projected: level === "pace" ? Math.round(used / done) : undefined });
  }
  return out;
}

const num = (n: number) => Math.round(n).toLocaleString("en-US");
export function fmt(limit: Limit, n: number): string {
  if (limit.unit !== "bytes") return num(n);
  return n >= GB ? `${(n / GB).toFixed(2)} GB` : `${(n / MB).toFixed(1)} MB`;
}
const pct = (used: number, max: number) => `${Math.round((used / max) * 100)}%`;

export function describe(a: Alert): string {
  const { limit, used } = a;
  const head =
    a.level === "limit"
      ? `LIMIT REACHED: ${limit.label}: ${fmt(limit, used)} of ${fmt(limit, limit.max)}.`
      : a.level === "warning"
        ? `${pct(used, limit.max)} used: ${limit.label}: ${fmt(limit, used)} of ${fmt(limit, limit.max)}.`
        : `On pace to run out: ${limit.label}: ${fmt(limit, used)} so far, about ${fmt(limit, a.projected ?? 0)} by the ${limit.period === "day" ? "end of the day (midnight UTC)" : "end of the month"} if the rest goes the same way, limit ${fmt(limit, limit.max)}.${limit.bursty ? " This one comes in bursts (a release or the daily price update rebuilds the filters at once), so the guess can run high." : ""}`;
  return `${head}\n  If it runs out: ${limit.effect}`;
}

export function summary(usage: Usage): string {
  return LIMITS.filter((l) => usage[l.id] !== undefined)
    .map((l) => `  ${l.label}: ${fmt(l, usage[l.id]!)} of ${fmt(l, l.max)} (${pct(usage[l.id]!, l.max)})`)
    .join("\n");
}

const FOOTER = [
  "",
  "Daily limits reset at midnight UTC (4 PM Pacific, 7 PM Eastern). R2 limits reset each month.",
  "Live numbers: Cloudflare dashboard > Workers & Pages > poe2-filter-updater-cloud > Metrics, and Storage & databases > D1 / R2.",
  "To lift every daily limit, Workers Paid is $5 a month: Workers & Pages > Plans.",
  "How these alerts work: docs/USAGE-ALERTS.md in the poe2filters.com repository.",
].join("\n");

/** The account ID inside a secret, even with quotes, spaces or a pasted URL around it. */
export function accountId(value: string | undefined): string | null {
  return value?.match(/(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])/i)?.[0].toLowerCase() ?? null;
}

/** The one email address inside a secret, without quotes, spaces or a display name around it. */
export function recipient(value: string | undefined): string | null {
  // Word by word, without one big pattern: an "@" after the first letter, then a "." with text on both sides.
  const isEmail = (word: string) => {
    const at = word.indexOf("@", 1);
    return at > 0 && word.lastIndexOf(".", word.length - 2) >= at + 2;
  };
  return value?.split(/[\s<>"',;]+/).find(isEmail) ?? null;
}

async function sendEmail(env: Env, subject: string, text: string): Promise<boolean> {
  const to = recipient(env.ALERT_EMAIL_TO);
  if (!env.ALERT_EMAIL || !to) return false;
  try {
    await env.ALERT_EMAIL.send({ from: { email: SENDER, name: "poe2filters.com alerts" }, to, subject, text });
    return true;
  } catch (e) {
    log("usage_email_failed", { error: String(e) });
    return false;
  }
}

/** A pasted token with the test command or a second line in it can't go in a header: say so plainly. */
export const BAD_TOKEN = "the token has spaces or line breaks in it, so more than the token itself was copied (store just the one-line token)";

async function ask(env: Env, deps: Deps, query: string): Promise<Account> {
  if (/\s/.test(env.CF_ANALYTICS_TOKEN?.trim() ?? "")) throw new Error(BAD_TOKEN);
  const res = await deps.fetch(GRAPHQL, {
    method: "POST",
    headers: { authorization: `Bearer ${env.CF_ANALYTICS_TOKEN?.trim()}`, "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const body = (await res.json().catch(() => null)) as {
    data?: { viewer?: { accounts?: Account[] } };
    errors?: { message?: string }[] | null;
  } | null;
  if (!res.ok || !body || body.errors?.length) {
    throw new Error(`GraphQL ${res.status}: ${body?.errors?.map((e) => e.message).join("; ") || "no answer"}`);
  }
  const acct = body.data?.viewer?.accounts?.[0];
  if (!acct) throw new Error("GraphQL: account not found (check CF_ACCOUNT_ID and the token's account)");
  return acct;
}

export function usageAlertsOn(env: Env): boolean {
  return Boolean(env.CF_ACCOUNT_ID?.trim() && env.CF_ANALYTICS_TOKEN?.trim() && env.ALERT_EMAIL_TO?.trim() && env.ALERT_EMAIL);
}

/** The hourly check. Never throws: a broken check must not break the rest of the cron. */
export async function checkUsage(env: Env, deps: Deps): Promise<{ usage: Usage; alerts: Alert[]; failed: string[] } | null> {
  if (!usageAlertsOn(env)) {
    // Some set but not all (an empty paste into `wrangler secret put`): say which, instead of silence.
    const missing = (["CF_ACCOUNT_ID", "CF_ANALYTICS_TOKEN", "ALERT_EMAIL_TO"] as const).filter((k) => !env[k]?.trim());
    if (missing.length < 3) {
      log("usage_not_configured", { missing: missing.join(", ") || "ALERT_EMAIL binding" });
      const day = windowAt(deps.now()).day;
      if (!missing.includes("ALERT_EMAIL_TO") && (await getMeta(env, BROKEN_KEY).catch(() => null)) !== day) {
        const sent = await sendEmail(
          env,
          "poe2filters.com: usage alerts can't start",
          `These Worker secrets are empty, so the hourly usage check can't run: ${missing.join(", ")}.\n\nSet each one again inside cloud/, e.g. npx wrangler secret put ${missing[0] ?? "CF_ANALYTICS_TOKEN"}, and paste the value when it asks.\n${FOOTER}`,
        );
        if (sent) await setMeta(env, BROKEN_KEY, day).catch(() => {});
      }
    }
    return null;
  }
  const w = windowAt(deps.now());
  // Pasted secrets can carry quotes, spaces or extra text: take the 32-character ID out of them.
  const account = accountId(env.CF_ACCOUNT_ID);
  if (!account) {
    log("usage_bad_account_id", {});
    if ((await getMeta(env, BROKEN_KEY).catch(() => null)) !== w.day) {
      const sent = await sendEmail(
        env,
        "poe2filters.com: usage alerts can't start",
        `The CF_ACCOUNT_ID secret doesn't contain a Cloudflare account ID (32 letters and numbers, from the dashboard address dash.cloudflare.com/<account ID>/...), so the hourly usage check can't run.\n\nSet it again inside cloud/: npx wrangler secret put CF_ACCOUNT_ID\n${FOOTER}`,
      );
      if (sent) await setMeta(env, BROKEN_KEY, w.day).catch(() => {});
    }
    return null;
  }
  const parts: Partial<Record<string, Account>> = {};
  const failed: string[] = [];
  const errors: string[] = [];
  await Promise.all(
    Object.entries(queries(account, w)).map(async ([name, q]) => {
      try {
        parts[name] = await ask(env, deps, q);
      } catch (e) {
        failed.push(name);
        errors.push(`${name}: ${String(e)}`);
      }
    }),
  );
  const usage = readUsage(parts);
  log("usage_checked", { usage, failed });

  const state = JSON.parse((await getMeta(env, STATE_KEY).catch(() => null)) ?? "{}") as Record<string, string>;
  const alerts = newAlerts(usage, w, state);

  // Every product failed (bad token, API change): say so once a day, or the silence looks like "all fine".
  if (failed.length === Object.keys(queries(account, w)).length) {
    if ((await getMeta(env, BROKEN_KEY).catch(() => null)) !== w.day) {
      const sent = await sendEmail(
        env,
        "poe2filters.com: usage alerts can't read Cloudflare's numbers",
        `The hourly usage check couldn't read any usage from Cloudflare, so it can't warn you about limits.\n\n${errors.join("\n")}\n\nUsually the CF_ANALYTICS_TOKEN secret expired or lost its "Account Analytics: Read" permission, or CF_ACCOUNT_ID is wrong.\n${FOOTER}`,
      );
      if (sent) await setMeta(env, BROKEN_KEY, w.day).catch(() => {});
    }
    return { usage, alerts: [], failed };
  }
  if (failed.length) log("usage_partly_failed", { errors });

  // First good run: one email so the owner knows alerts work, with today's numbers.
  if (!(await getMeta(env, HELLO_KEY).catch(() => null))) {
    const sent = await sendEmail(
      env,
      "poe2filters.com: usage alerts are on",
      `Usage alerts are working. You'll get an email when the site is on pace to pass a Cloudflare free-plan limit, at 80%, and if a limit is reached.\n\nUsage right now:\n${summary(usage)}${failed.length ? `\n\nNot readable right now: ${failed.join(", ")}.` : ""}\n${FOOTER}`,
    );
    if (sent) await setMeta(env, HELLO_KEY, w.now).catch(() => {});
  }

  if (alerts.length) {
    const worst = alerts.reduce((a, b) => (RANK[b.level] > RANK[a.level] ? b : a), alerts[0]);
    const subject =
      worst.level === "limit"
        ? `poe2filters.com hit a Cloudflare limit: ${worst.limit.label}`
        : worst.level === "warning"
          ? `poe2filters.com is at ${pct(worst.used, worst.limit.max)} of a Cloudflare limit: ${worst.limit.label}`
          : `poe2filters.com is on pace to pass a Cloudflare limit: ${worst.limit.label}`;
    const text = `${alerts.map(describe).join("\n\n")}\n\nAll usage right now:\n${summary(usage)}\n${FOOTER}`;
    // Only remember what was emailed: if sending failed, try again next hour.
    if (await sendEmail(env, subject, text)) await setMeta(env, STATE_KEY, JSON.stringify(state)).catch(() => {});
    log("usage_alert", { alerts: alerts.map((a) => `${a.limit.id}:${a.level}`) });
  }
  return { usage, alerts, failed };
}
