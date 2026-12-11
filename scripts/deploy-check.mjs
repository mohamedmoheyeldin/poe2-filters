#!/usr/bin/env node
/**
 * After-deploy check for https://poe2filters.com (CI deploy job, main only; docs/CI.md).
 *
 *   node scripts/deploy-check.mjs live-version < deployments.json
 *       Prints the version id that gets 100% of traffic, from `wrangler deployments status --json`.
 *   node scripts/deploy-check.mjs check [--base https://poe2filters.com] [--expect-version <id>]
 *       Opens the pages and API answers players need most and checks each one.
 *
 * Exit codes of "check": 0 everything answered, 1 something is broken (the deploy job then rolls
 * back to the version that was live before), 2 Cloudflare said the Workers Free plan's daily
 * requests are used up (429 or error 1027). That isn't the new version's fault and rolling back
 * wouldn't help, so the job only warns.
 *
 * The new version takes a little while to reach every Cloudflare location, so the Worker check
 * waits (up to about 2 minutes) until /api/health names the expected version.
 */
import { appendFileSync, readFileSync } from "node:fs";

const args = process.argv.slice(2);
const mode = args[0];
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i > 0 && args[i + 1] ? args[i + 1] : fallback;
};

if (mode === "live-version") {
  let deployment;
  try {
    deployment = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    process.exit(0); // no deployment yet (first deploy): nothing to roll back to
  }
  const versions = Array.isArray(deployment?.versions) ? deployment.versions : [];
  const top = [...versions].sort((a, b) => (b.percentage ?? 0) - (a.percentage ?? 0))[0];
  if (top?.version_id) process.stdout.write(top.version_id);
  process.exit(0);
}

if (mode !== "check") {
  console.error("Usage: deploy-check.mjs check [--base URL] [--expect-version ID] | live-version < deployments.json");
  process.exit(64);
}

const BASE = opt("base", "https://poe2filters.com").replace(/\/$/, "");
const EXPECT = opt("expect-version", "");
const UA = "poe2filters-deploy-check";

/**
 * What players need most. "static" pages are served without the Worker, so they show whether the
 * new version's files arrived; the rest run the Worker.
 * type: the content type the answer must have. has: text that must be in the body.
 */
const CHECKS = [
  { path: "/", type: "text/html", has: "PoE2 Filters", kind: "static" },
  { path: "/filters", type: "text/html", has: "PoE2 Filters", kind: "static" },
  { path: "/desktop", type: "text/html", has: "PoE2 Filters", kind: "static" },
  { path: "/editor", type: "text/html", has: "PoE2 Filters", kind: "static" },
  { path: "/app/data/site.json", type: "json", kind: "static" },
  { path: "/site.css", type: "text/css", kind: "static" },
  { path: "/api/health", type: "json", has: '"ok":true', kind: "worker" },
  { path: "/api/catalog", type: "json", kind: "worker" },
  { path: "/api/filters?kind=filter&sort=new", type: "json", has: '"items"', kind: "worker" },
  { path: "/api/main-looks", type: "json", has: '"looks"', kind: "worker" },
  { path: "/robots.txt", type: "text/plain", kind: "worker" },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One request: "ok", "quota" (daily limit used up) or "broken", with a note for the summary. */
async function probe(c) {
  let res;
  let body = "";
  try {
    res = await fetch(BASE + c.path, { headers: { "user-agent": UA, "cache-control": "no-cache" }, redirect: "manual", signal: AbortSignal.timeout(20_000) });
    body = await res.text();
  } catch (e) {
    return { state: "broken", note: `no answer (${e?.message ?? e})` };
  }
  const type = res.headers.get("content-type") ?? "";
  if (res.status === 429 || /error code:?\s*1027/i.test(body)) return { state: "quota", note: `${res.status}, daily request limit` };
  if (res.status !== 200) return { state: "broken", note: `answered ${res.status}` };
  if (!type.includes(c.type)) return { state: "broken", note: `content type "${type}", expected ${c.type}` };
  if (c.has && !body.replace(/\s+/g, "").includes(c.has.replace(/\s+/g, ""))) return { state: "broken", note: `missing "${c.has}"` };
  if (c.path === "/api/health" && EXPECT) {
    let version = null;
    try { version = JSON.parse(body).version ?? null; } catch { /* checked above */ }
    if (version !== EXPECT) return { state: "old", note: `version ${version ?? "unknown"} still answering` };
  }
  return { state: "ok", note: `${res.status}, ${body.length} bytes` };
}

/** Tries a check a few times: a new version can take a minute to reach every location. */
async function run(c, attempt = 1) {
  const r = await probe(c);
  if (r.state === "ok" || r.state === "quota") return { ...c, ...r, attempt };
  if (attempt >= 8) return { ...c, ...r, state: r.state === "old" ? "broken" : r.state };
  await sleep(attempt * 3_000);
  return run(c, attempt + 1);
}

// All at once: 11 requests, well under the API's 60 a minute.
const results = await Promise.all(CHECKS.map((c) => run(c)));

const icon = { ok: "✅", quota: "⚠️", broken: "❌" };
const lines = [
  `### After-deploy check: ${BASE}`,
  EXPECT ? `Expected Worker version: \`${EXPECT}\`` : "",
  "",
  "| | Address | Served by | Result |",
  "|---|---|---|---|",
  ...results.map((r) => `| ${icon[r.state]} | \`${r.path}\` | ${r.kind === "static" ? "files (no Worker)" : "Worker"} | ${r.note} |`),
];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");

const broken = results.filter((r) => r.state === "broken");
const quota = results.filter((r) => r.state === "quota");
if (broken.length) {
  console.log(`::error::${broken.length} of ${results.length} checks failed: ${broken.map((r) => r.path).join(", ")}`);
  process.exit(1);
}
if (quota.length) {
  console.log("::warning::The Workers Free plan's daily requests are used up, so the Worker couldn't be checked. Not rolling back: the files-only pages still work.");
  process.exit(2);
}
console.log("::notice::Every after-deploy check passed.");
