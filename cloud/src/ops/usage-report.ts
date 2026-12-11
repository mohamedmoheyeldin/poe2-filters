/**
 * The Cloudflare usage report behind the "Cloudflare usage" GitHub Action
 * (.github/workflows/cloudflare-usage.yml, docs/USAGE-ALERTS.md).
 *
 * It asks Cloudflare's GraphQL Analytics API for the same free-plan numbers as the Worker's hourly
 * alert check (it reuses `queries` and `readUsage` from ./usage, so a green run also proves the alert
 * check can read them), plus visitors from Web Analytics and the Worker's errors and CPU time.
 * It only reads: the token needs "Account > Account Analytics > Read" and nothing else.
 *
 * Plain functions, no Worker bindings: scripts/usage-report.mjs runs it in Node on GitHub's runners.
 */
import { BAD_TOKEN, LIMITS, fmt, levelFor, queries, readUsage, windowAt, type Level, type Usage } from "./usage";
import { byText } from "../filter/order";

const GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Row = {
  count?: number;
  sum?: Record<string, number>;
  max?: Record<string, number>;
  quantiles?: Record<string, number>;
  dimensions?: Record<string, string>;
};
type Account = Record<string, Row[] | undefined>;

export async function gql(fetch: Fetch, token: string, query: string): Promise<Account> {
  if (/\s/.test(token.trim())) throw new Error(BAD_TOKEN);
  const res = await fetch(GRAPHQL, {
    method: "POST",
    headers: { authorization: `Bearer ${token.trim()}`, "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const body = (await res.json().catch(() => null)) as {
    data?: { viewer?: { accounts?: Account[] } } | null;
    errors?: { message?: string }[] | null;
  } | null;
  if (!res.ok || !body || body.errors?.length) {
    throw new Error(`HTTP ${res.status}: ${body?.errors?.map((e) => e.message).join("; ") || "no answer"}`);
  }
  const acct = body.data?.viewer?.accounts?.[0];
  if (!acct) throw new Error("account not found (check the account ID and that the token is for this account)");
  return acct;
}

/** Extra sections, each its own request so one changed dataset can't hide the rest. Last 24 hours. */
export function extraQueries(account: string, nowMs: number): Record<string, string> {
  const acct = `viewer { accounts(filter: { accountTag: "${account}" }) {`;
  const end = new Date(nowMs).toISOString();
  const day = `datetime_geq: "${new Date(nowMs - 86_400_000).toISOString()}", datetime_leq: "${end}"`;
  const week = `datetime_geq: "${new Date(nowMs - 7 * 86_400_000).toISOString()}", datetime_leq: "${end}"`;
  const rum = (filter: string, dim: string, order: string, limit: number) =>
    `{ ${acct} rumPageloadEventsAdaptiveGroups(limit: ${limit}, filter: { ${filter} }, orderBy: [${order}]) { count sum { visits } dimensions { ${dim} } } } } }`;
  return {
    visitorsByDay: rum(week, "date", "date_ASC", 10),
    topPages: rum(day, "requestPath", "count_DESC", 10),
    topReferrers: rum(day, "refererHost", "count_DESC", 8),
    topCountries: rum(day, "countryName", "count_DESC", 8),
    workerHealth: `{ ${acct}
      workersInvocationsAdaptive(limit: 50, filter: { ${day} }) {
        sum { requests errors subrequests }
        quantiles { cpuTimeP50 cpuTimeP99 }
        dimensions { scriptName }
      }
    } } }`,
    workerStatus: `{ ${acct}
      workersInvocationsAdaptive(limit: 50, filter: { ${day} }) { sum { requests } dimensions { scriptName status } }
    } } }`,
  };
}

export interface Report {
  markdown: string;
  /** Reasons the GitHub Action should fail (red run, email from GitHub). */
  failures: string[];
  /** Worth a look, but not failing: shown as yellow annotations. */
  warnings: string[];
  /** One line with the headline numbers, shown on the run itself (and readable through the API). */
  headline: string;
  usage: Usage;
}

const n = (x: number | undefined) => Math.round(Number(x) || 0).toLocaleString("en-US");
const pct = (used: number, max: number) => `${((used / max) * 100).toFixed(used / max < 0.1 ? 1 : 0)}%`;
const STATUS: Record<Level | "ok", string> = {
  ok: "OK",
  pace: "On pace to run out",
  warning: "Over 80%",
  limit: "**LIMIT REACHED**",
};
/** Worker error rate (last 24 h) that earns a warning, once there's enough traffic to judge. */
export const ERROR_RATE_WARN = 0.02;
const ERROR_MIN_REQUESTS = 200;

/** Everything the report needs from Cloudflare. Never throws: failures become part of the report. */
export async function collect(fetch: Fetch, token: string, account: string, nowMs: number) {
  const w = windowAt(nowMs);
  const run = async (qs: Record<string, string>) => {
    const ok: Record<string, Account> = {};
    const failed: Record<string, string> = {};
    await Promise.all(
      Object.entries(qs).map(async ([name, q]) => {
        try {
          ok[name] = await gql(fetch, token, q);
        } catch (e) {
          failed[name] = e instanceof Error ? e.message : String(e);
        }
      }),
    );
    return { ok, failed };
  };
  const [core, extra] = await Promise.all([run(queries(account, w)), run(extraQueries(account, nowMs))]);
  return { nowMs, core, extra };
}

export function buildReport(data: Awaited<ReturnType<typeof collect>>): Report {
  const { nowMs, core, extra } = data;
  const w = windowAt(nowMs);
  const usage = readUsage(core.ok);
  const failures: string[] = [];
  const warnings: string[] = [];
  const out: string[] = [];

  out.push(`# Cloudflare usage for poe2filters.com`, "");
  out.push(`Read ${new Date(nowMs).toISOString().replace("T", " ").slice(0, 16)} UTC. Daily limits reset at midnight UTC (${Math.round(w.dayDone * 100)}% of today has passed).`, "");

  // 1. Free-plan limits: the same numbers the Worker's hourly alert email uses.
  out.push(`## Workers Free plan limits`, "");
  if (!Object.keys(core.ok).length) {
    failures.push(`Couldn't read any usage from Cloudflare: ${Object.values(core.failed)[0]}. Check the CF_ANALYTICS_TOKEN secret (Account Analytics: Read) and CLOUDFLARE_ACCOUNT_ID.`);
    out.push(`Couldn't read any usage. The token is probably wrong, expired, or missing "Account Analytics: Read".`, "");
  } else {
    out.push(`| Limit | Used | Free amount | Share | Status |`, `| --- | ---: | ---: | ---: | --- |`);
    for (const limit of LIMITS) {
      const used = usage[limit.id];
      if (used === undefined) {
        out.push(`| ${limit.label} | not readable | ${fmt(limit, limit.max)} | | |`);
        continue;
      }
      const level = levelFor(limit, used, w);
      out.push(`| ${limit.label} | ${fmt(limit, used)} | ${fmt(limit, limit.max)} | ${pct(used, limit.max)} | ${STATUS[level ?? "ok"]} |`);
      if (level === "limit" || level === "warning") {
        failures.push(`${limit.label}: ${fmt(limit, used)} of ${fmt(limit, limit.max)} (${pct(used, limit.max)}). If it runs out: ${limit.effect}`);
      } else if (level === "pace") {
        warnings.push(`${limit.label} is on pace to pass the free amount (${fmt(limit, used)} of ${fmt(limit, limit.max)} so far).`);
      }
    }
    out.push("");
    for (const [name, err] of Object.entries(core.failed)) {
      // The Worker's hourly alerts use these exact queries: if one breaks, its alerts go quiet.
      failures.push(`Couldn't read ${name} usage (the hourly alert email can't see it either): ${err}`);
    }
  }

  // 2. Visitors from Web Analytics.
  out.push(`## Visitors (Web Analytics)`, "");
  const rows = (name: string) => extra.ok[name]?.rumPageloadEventsAdaptiveGroups ?? [];
  if (extra.ok.visitorsByDay) {
    const byDay = rows("visitorsByDay");
    if (!byDay.length) out.push(`No visits recorded in the last 7 days.`, "");
    else {
      out.push(`| Day (UTC) | Visits | Page views |`, `| --- | ---: | ---: |`);
      for (const r of byDay) out.push(`| ${r.dimensions?.date ?? "?"} | ${n(r.sum?.visits)} | ${n(r.count)} |`);
      out.push("");
    }
  } else out.push(`Not readable: ${extra.failed.visitorsByDay}`, "");
  const top = (name: string, title: string, dim: string, blank: string) => {
    if (!extra.ok[name]) {
      out.push(`**${title}**: not readable (${extra.failed[name]})`, "");
      return;
    }
    const list = rows(name);
    if (!list.length) return;
    out.push(`**${title}** (last 24 hours)`, "", `| | Visits | Page views |`, `| --- | ---: | ---: |`);
    for (const r of list) out.push(`| ${(r.dimensions?.[dim] || blank).replaceAll("|", "\\|")} | ${n(r.sum?.visits)} | ${n(r.count)} |`);
    out.push("");
  };
  top("topPages", "Top pages", "requestPath", "(unknown)");
  top("topReferrers", "Where visitors came from", "refererHost", "(direct or hidden)");
  top("topCountries", "Countries", "countryName", "(unknown)");

  // 3. Worker health: errors and CPU per Worker.
  out.push(`## Worker health (last 24 hours)`, "");
  if (extra.ok.workerHealth) {
    const list = (extra.ok.workerHealth.workersInvocationsAdaptive ?? []).sort((a, b) => (b.sum?.requests ?? 0) - (a.sum?.requests ?? 0));
    if (!list.length) out.push(`No Worker requests in the last 24 hours.`, "");
    else {
      out.push(`| Worker | Requests | Errors | Error rate | CPU p50 | CPU p99 |`, `| --- | ---: | ---: | ---: | ---: | ---: |`);
      for (const r of list) {
        const req = r.sum?.requests ?? 0;
        const err = r.sum?.errors ?? 0;
        const rate = req ? err / req : 0;
        const ms = (us: number | undefined) => (us === undefined ? "" : `${(us / 1000).toFixed(1)} ms`);
        out.push(`| ${r.dimensions?.scriptName ?? "?"} | ${n(req)} | ${n(err)} | ${pct(err, Math.max(req, 1))} | ${ms(r.quantiles?.cpuTimeP50)} | ${ms(r.quantiles?.cpuTimeP99)} |`);
        if (req >= ERROR_MIN_REQUESTS && rate >= ERROR_RATE_WARN) {
          warnings.push(`${r.dimensions?.scriptName}: ${pct(err, req)} of requests failed in the last 24 hours (${n(err)} of ${n(req)}). Workers & Pages > ${r.dimensions?.scriptName} > Observability shows which.`);
        }
      }
      out.push("");
    }
  } else out.push(`Not readable: ${extra.failed.workerHealth}`, "");
  if (extra.ok.workerStatus) {
    const bad = (extra.ok.workerStatus.workersInvocationsAdaptive ?? []).filter((r) => r.dimensions?.status && r.dimensions.status !== "success");
    if (bad.length) {
      out.push(`**Runs that didn't succeed**`, "", `| Worker | Outcome | Count |`, `| --- | --- | ---: |`);
      for (const r of bad.sort((a, b) => (b.sum?.requests ?? 0) - (a.sum?.requests ?? 0))) out.push(`| ${r.dimensions?.scriptName} | ${r.dimensions?.status} | ${n(r.sum?.requests)} |`);
      out.push("");
    }
  }

  const visits = (extra.ok.visitorsByDay?.rumPageloadEventsAdaptiveGroups ?? []).at(-1);
  const unreadable = [...Object.keys(core.failed), ...Object.keys(extra.failed)];
  const headline = [
    usage.worker_requests !== undefined ? `Worker requests today: ${n(usage.worker_requests)} of 100,000` : "Worker requests: not readable",
    usage.d1_rows_read !== undefined ? `D1 rows read today: ${n(usage.d1_rows_read)}` : "",
    visits ? `visits ${visits.dimensions?.date}: ${n(visits.sum?.visits)} (${n(visits.count)} page views)` : extra.ok.visitorsByDay ? "no visits recorded" : "",
    unreadable.length ? `not readable: ${unreadable.sort(byText).join(", ")}` : "every section read",
  ]
    .filter(Boolean)
    .join("; ");

  out.push(`---`, `Live dashboards: Cloudflare > Workers & Pages > poe2-filter-updater-cloud > Metrics, and Observability > Analytics > Web analytics. How this works: docs/USAGE-ALERTS.md.`);
  if (failures.length) out.splice(2, 0, `> [!CAUTION]`, ...failures.map((f) => `> - ${f}`), "");
  else if (warnings.length) out.splice(2, 0, `> [!WARNING]`, ...warnings.map((f) => `> - ${f}`), "");
  return { markdown: out.join("\n"), failures, warnings, usage, headline };
}
