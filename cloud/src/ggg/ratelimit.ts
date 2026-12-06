/**
 * The one choke point for GGG calls (spec §6.4).
 *
 * Before a call: honor the global backoff (set after a 429 or an active restriction),
 * keep a minimum gap between calls, and wait when the last-seen rate-limit state says the
 * next call would reach `max - 1` hits in a rule's window.
 * After a call: parse X-Rate-Limit-* headers and store them per policy in `meta`.
 *
 * Waits longer than MAX_INLINE_WAIT_MS are not slept through: BackoffError tells the queue
 * consumer to re-queue the job with that delay.
 */
import { getMeta, setMeta } from "../db/meta";
import type { Deps, Env } from "../types";

export const MAX_INLINE_WAIT_MS = 20_000;

export class BackoffError extends Error {
  constructor(public readonly delaySeconds: number) {
    super(`GGG backoff for ${delaySeconds}s`);
  }
}

export interface RuleState {
  hits: number; // allowed hits per period
  period: number; // seconds
  restrict: number; // seconds of restriction when exceeded
  current: number; // hits used in the current window
  active: number; // seconds of an active restriction (0 = none)
}

export interface PolicyState {
  rules: RuleState[];
  at: number; // ms when the headers were seen
}

/** Parse `X-Rate-Limit-*` headers. Returns null when the response carries none. */
export function parseRateLimit(headers: Headers): { policy: string; rules: RuleState[] } | null {
  const policy = headers.get("x-rate-limit-policy");
  const ruleNames = headers.get("x-rate-limit-rules");
  if (!policy || !ruleNames) return null;
  const rules: RuleState[] = [];
  for (const name of ruleNames.split(",").map((s) => s.trim()).filter(Boolean)) {
    const limits = (headers.get(`x-rate-limit-${name}`) || "").split(",").filter(Boolean);
    const states = (headers.get(`x-rate-limit-${name}-state`) || "").split(",").filter(Boolean);
    limits.forEach((l, i) => {
      const [hits, period, restrict] = l.split(":").map(Number);
      const [current, , active] = (states[i] || "0:0:0").split(":").map(Number);
      if ([hits, period].every(Number.isFinite)) {
        rules.push({ hits, period, restrict: restrict || 0, current: current || 0, active: active || 0 });
      }
    });
  }
  return { policy, rules };
}

/** How long to wait (ms) before the next call, judging by a stored policy state. */
export function waitForPolicy(state: PolicyState | null, now: number): number {
  if (!state) return 0;
  let wait = 0;
  for (const r of state.rules) {
    const windowEnd = state.at + r.period * 1000;
    if (r.active > 0) wait = Math.max(wait, state.at + r.active * 1000 - now);
    else if (now < windowEnd && r.current >= r.hits - 1) wait = Math.max(wait, windowEnd - now);
  }
  return Math.max(0, wait);
}

export async function backoffUntil(env: Env): Promise<number> {
  return Number((await getMeta(env, "ggg_backoff_until")) || 0);
}

export async function setBackoff(env: Env, untilMs: number): Promise<void> {
  if (untilMs > (await backoffUntil(env))) await setMeta(env, "ggg_backoff_until", String(untilMs));
}

/** Seconds left in the global backoff (0 = none). */
export async function backoffRemaining(env: Env, deps: Deps): Promise<number> {
  return Math.max(0, Math.ceil(((await backoffUntil(env)) - deps.now()) / 1000));
}

/** Call before every GGG request. `policyKey` groups calls that share a GGG policy. */
export async function beforeCall(env: Env, deps: Deps, policyKey: string): Promise<void> {
  const now = deps.now();
  const until = await backoffUntil(env);
  let wait = Math.max(0, until - now);

  const raw = await getMeta(env, `rl:${policyKey}`);
  wait = Math.max(wait, waitForPolicy(raw ? (JSON.parse(raw) as PolicyState) : null, now));

  const gap = Number(env.GGG_MIN_GAP_MS || "1500");
  const last = Number((await getMeta(env, "ggg_last_call_at")) || 0);
  wait = Math.max(wait, last + gap - now);

  if (wait > MAX_INLINE_WAIT_MS) throw new BackoffError(Math.ceil(wait / 1000));
  if (wait > 0) await deps.sleep(wait);
  await setMeta(env, "ggg_last_call_at", String(deps.now()));
}

/** Call after every GGG response: remember the rate-limit state, and back off on 429. */
export async function afterCall(env: Env, deps: Deps, policyKey: string, res: Response): Promise<void> {
  const now = deps.now();
  const parsed = parseRateLimit(res.headers);
  if (parsed) {
    const state: PolicyState = { rules: parsed.rules, at: now };
    await setMeta(env, `rl:${policyKey}`, JSON.stringify(state));
    const active = Math.max(0, ...parsed.rules.map((r) => r.active));
    if (active > 0) await setBackoff(env, now + active * 1000);
  }
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("retry-after") || "60");
    await setBackoff(env, now + (Number.isFinite(retryAfter) ? retryAfter : 60) * 1000);
  }
}
