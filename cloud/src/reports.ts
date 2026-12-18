/**
 * POST /api/report: "Report a bug" and "Feedback & suggestions" from /report (web/src/pages/report.tsx).
 *
 * Cheap by design: one small table write per report, and at most one outgoing request.
 *  1. Checks: size limits, a hidden field bots fill in, Cloudflare Turnstile when it is set up,
 *     and daily limits per connection and for the whole site.
 *  2. The report is stored in D1 first (table `site_reports`), so it is never lost.
 *  3. Then it becomes a GitHub issue when REPORTS_GITHUB_TOKEN is set (a token that can only
 *     write issues in this repository), or an email when the alert email is set up, or it just
 *     stays stored. The optional contact address is never put in the public issue.
 * Screenshots aren't uploaded here (no file storage to pay for or moderate): the answer links the
 * issue, where one can be added.
 */
import { hashToken } from "./crypto/tokens";
import { recipient, SENDER } from "./ops/usage";
import { nowSec, type Deps, type Env } from "./types";
import { apiError, clientIp, json } from "./util/http";

export const REPORT_KINDS = ["bug", "filter", "feedback"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export const REPORTS_PER_IP_DAY = 5;
export const REPORTS_PER_DAY = 200;
const REPO = "mohamedmoheyeldin/poe2filters.com";
const LABELS: Record<ReportKind, string[]> = { bug: ["bug", "from-website"], filter: ["filter", "from-website"], feedback: ["enhancement", "from-website"] };

/** Short answers on the form. Each is optional and cut to a sane length. */
const FIELDS: [key: string, label: string, max: number][] = [
  ["where", "Where", 40], ["app", "App version", 40], ["data", "Adaptive data version", 40], ["os", "System", 60], ["game", "Game version", 40],
  ["look", "Filter", 120], ["settings", "Adaptive settings", 300], ["cls", "Class / ascendancy", 60], ["level", "Level", 20],
];
const TEXTS: [key: string, label: string, max: number][] = [
  ["expected", "What I expected", 2000], ["happened", "What happened", 4000], ["steps", "Steps", 3000], ["details", "Details from the app", 6000],
];

const clean = (v: unknown, max: number): string => (typeof v === "string" ? v.replaceAll("\r", "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max) : "");
/** One line, with nothing that could ping people or open a link preview in the issue. */
const oneLine = (v: unknown, max: number) => clean(v, max).replace(/\s+/g, " ").replaceAll("@", "@​");
const block = (v: string) => v.replaceAll("@", "@​").replaceAll("```", "'''");

async function turnstileOk(env: Env, deps: Deps, req: Request, token: unknown): Promise<boolean> {
  if (!env.TURNSTILE_SECRET) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const r = await deps.fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: clientIp(req) }),
      signal: AbortSignal.timeout(10_000),
    });
    return !!((await r.json()) as { success?: boolean }).success;
  } catch {
    return false;
  }
}

export async function submitReport(req: Request, env: Env, deps: Deps): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > 40_000) return apiError(413, "too_large", "That report is too long. Shorten it a little.");
  let input: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 40_000) return apiError(413, "too_large", "That report is too long. Shorten it a little.");
    input = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return apiError(400, "bad_request", "The report couldn't be read. Try again.");
  }
  if (!input || typeof input !== "object") return apiError(400, "bad_request", "The report couldn't be read. Try again.");
  // A field people never see. Whatever fills it in is told "thanks" and nothing is kept.
  if (clean(input.website, 200)) return json({ ok: true });

  const kind = REPORT_KINDS.find((k) => k === input.kind);
  if (!kind) return apiError(400, "bad_kind", "Choose what this is about.");
  const title = oneLine(input.title, 120);
  if (title.length < 8) return apiError(400, "short_title", "Write a short summary (at least 8 characters).");
  const texts = TEXTS.map(([k, label, max]) => [label, clean(input[k], max)] as const).filter(([, v]) => v);
  if (!texts.some(([label]) => label !== "Details from the app")) return apiError(400, "empty", "Say what happened, or what you'd like changed.");
  const contact = oneLine(input.contact, 120).replaceAll("​", "");
  if (!(await turnstileOk(env, deps, req, input.turnstile))) return apiError(403, "turnstile", "The robot check didn't pass. Try it again.");

  const now = nowSec(deps);
  const ip = (await hashToken(env, `report:${clientIp(req)}`)).slice(0, 24);
  const [mine, all] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n FROM site_reports WHERE ip = ? AND created_at > ?").bind(ip, now - 86400).first<{ n: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM site_reports WHERE created_at > ?").bind(now - 86400).first<{ n: number }>(),
  ]);
  if ((mine?.n ?? 0) >= REPORTS_PER_IP_DAY) return apiError(429, "too_many", `You can send ${REPORTS_PER_IP_DAY} reports a day from one connection. Thank you for the ones you sent.`);
  if ((all?.n ?? 0) >= REPORTS_PER_DAY) return apiError(429, "busy", "A lot of reports came in today. Please try again tomorrow, or open an issue on GitHub.");

  const facts = FIELDS.map(([k, label, max]) => [label, oneLine(input[k], max)] as const).filter(([, v]) => v);
  const body = [
    `_Sent from poe2filters.com/report (${kind})._`,
    facts.length ? facts.map(([l, v]) => `- **${l}:** ${v}`).join("\n") : "",
    ...texts.map(([l, v]) => `### ${l}\n\n${l === "Details from the app" ? `\`\`\`\n${block(v)}\n\`\`\`` : block(v)}`),
  ].filter(Boolean).join("\n\n");
  // The hash is only for the daily limit: older reports lose it (the privacy page says 8 days).
  await env.DB.prepare("UPDATE site_reports SET ip = '' WHERE ip != '' AND created_at < ?").bind(now - 8 * 86400).run();
  const id = `rpt_${randomId(12)}`;
  await env.DB.prepare("INSERT INTO site_reports (id, created_at, ip, kind, title, body, contact) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, now, ip, kind, title, body, contact).run();

  let delivered = "stored";
  let issueUrl = "";
  if (env.REPORTS_GITHUB_TOKEN) {
    try {
      const r = await deps.fetch(`${env.GITHUB_API_BASE || "https://api.github.com"}/repos/${REPO}/issues`, {
        method: "POST",
        headers: { authorization: `Bearer ${env.REPORTS_GITHUB_TOKEN}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "poe2filters-reports", "x-github-api-version": "2022-11-28" },
        body: JSON.stringify({ title: `[${kind === "feedback" ? "Feedback" : kind === "filter" ? "Filter" : "Bug"}] ${title}`, body: `${body}\n\n_Report ${id}${contact ? ". The sender left a contact address (kept private)." : ""}_`, labels: LABELS[kind] }),
        signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) {
        issueUrl = ((await r.json()) as { html_url?: string }).html_url ?? "";
        delivered = "github";
      }
    } catch { /* stays stored */ }
  }
  const to = recipient(env.ALERT_EMAIL_TO);
  if (delivered === "stored" && env.ALERT_EMAIL && to) {
    try {
      await env.ALERT_EMAIL.send({ from: { email: SENDER, name: "poe2filters.com reports" }, to, subject: `[${kind}] ${title}`, text: `${body}\n\n${contact ? `Contact: ${contact}` : "No contact left."}\nReport ${id}` });
      delivered = "email";
    } catch { /* stays stored */ }
  }
  if (delivered !== "stored") await env.DB.prepare("UPDATE site_reports SET delivered = ?, issue_url = ? WHERE id = ?").bind(delivered, issueUrl, id).run();
  return json({ ok: true, id, issue: issueUrl || null });
}

/** n random characters from a-z0-9, without modulo bias: bytes of 252 and up (7 × 36) are skipped. */
function randomId(n: number): string {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  while (out.length < n) {
    for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) {
      if (b < 252 && out.length < n) out += abc[b % 36];
    }
  }
  return out;
}
