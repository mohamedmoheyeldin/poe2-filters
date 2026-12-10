/**
 * One sync job = one user (spec §6.2). Run by the queue consumer.
 *
 * Calls GGG only when there's work: no release yet, nothing selected, auto-update off
 * (unless "Sync now") or sign-in expired all end the job before any GGG call.
 * Uploads are sequential and go through the global throttle.
 */
import { filterCap } from "../db/meta";
import { latestCatalog, type CatalogEntry } from "../shared/catalog";
import { OWN_BASE_VERSION } from "../filter/own/rules";
import { GggError } from "../ggg/client";
import { createFilter, listFilters, updateFilter, type FilterResult } from "../ggg/filters";
import { getAccessToken, markNeedsReconnect, NeedsReconnect } from "../ggg/oauth";
import { BackoffError, backoffRemaining } from "../ggg/ratelimit";
import { isFileDates, isMirror, isPriceTiers, isRebase, isReleasePart, nowSec, type Deps, type Env, type QueueMessage, type SyncMessage } from "../types";
import { mirrorPublicData } from "../publicdata";
import { log } from "../util/log";
import { plan, type SelectionRow } from "./reconcile";
import { entriesFor, isCustom } from "./custom";
import { applyRecipe } from "../filter/recipe";
import { finishRebase, rebaseFilter } from "../community/publish";
import { checkPriceTiers } from "../prices/ninja";

export type JobResult = { kind: "done"; summary: string } | { kind: "retry"; delaySeconds: number; summary: string };

const MAX_5XX_ATTEMPTS = 3;
const MAX_QUEUE_DELAY_S = 12 * 3600; // Queues' per-message delay limit

const jitter = () => 1 + Math.floor(Math.random() * 15);

interface UserRow {
  account_uuid: string;
  status: string;
  auto_update: number;
}

export async function runSyncJob(env: Env, deps: Deps, msg: SyncMessage, attempts = 1): Promise<JobResult> {
  const uuid = msg.account_uuid;
  const user = await env.DB.prepare("SELECT account_uuid, status, auto_update FROM users WHERE account_uuid = ?")
    .bind(uuid)
    .first<UserRow>();
  if (!user) return { kind: "done", summary: "no such user" };
  if (user.status === "needs_reconnect" || user.status === "disabled") return { kind: "done", summary: `skipped: ${user.status}` };
  if (!user.auto_update && msg.reason !== "sync_now") return { kind: "done", summary: "skipped: automatic updates are off" };

  const backoff = await backoffRemaining(env, deps);
  if (backoff > 0) return { kind: "retry", delaySeconds: backoff + jitter(), summary: "waiting for GGG backoff" };

  const catalog = await latestCatalog(env);
  const entries = await entriesFor(env, catalog, uuid);

  const selections = (
    await env.DB.prepare(
      "SELECT filter_key, display_name, ggg_filter_id, uploaded_sha FROM selections WHERE account_uuid = ? ORDER BY filter_key",
    )
      .bind(uuid)
      .all<SelectionRow>()
  ).results;
  if (selections.length === 0) return finish(env, deps, uuid, { kind: "done", summary: "nothing selected" });

  // Nothing to do if every selection is current and has an ID: no GGG call at all.
  // (A filter deleted on the website is noticed on the next real sync or "Sync now".)
  // (The account list for the dashboard is read at least once, even then.)
  const seen = await env.DB.prepare("SELECT 1 FROM account_filters WHERE account_uuid = ? LIMIT 1").bind(uuid).first();
  if (seen && msg.reason !== "sync_now" && selections.every((s) => s.ggg_filter_id && entries.get(s.filter_key)?.blob === s.uploaded_sha)) {
    return finish(env, deps, uuid, { kind: "done", summary: "already up to date" });
  }

  let token: string;
  try {
    token = await getAccessToken(env, deps, uuid);
  } catch (e) {
    if (e instanceof NeedsReconnect) return { kind: "done", summary: "sign-in expired" };
    return onError(env, deps, uuid, e, attempts, "token");
  }

  let account;
  try {
    account = await listFilters(env, deps, token);
  } catch (e) {
    return onError(env, deps, uuid, e, attempts, "list");
  }

  // Remember what's on the account (PoE2 only) for the dashboard; updated below as we upload.
  const seenAt = nowSec(deps);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM account_filters WHERE account_uuid = ?").bind(uuid),
    ...account
      .filter((f) => (f.realm ?? "poe2") === "poe2")
      .map((f) =>
        env.DB.prepare("INSERT INTO account_filters (account_uuid, id, filter_name, version, seen_at) VALUES (?, ?, ?, ?, ?)")
          .bind(uuid, f.id, f.filter_name, f.version ?? null, seenAt),
      ),
  ]);
  const remember = (id: string, name: string, version: string) =>
    env.DB.prepare(
      `INSERT INTO account_filters (account_uuid, id, filter_name, version, seen_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(account_uuid, id) DO UPDATE SET filter_name = excluded.filter_name, version = excluded.version, seen_at = excluded.seen_at`,
    ).bind(uuid, id, name, version, nowSec(deps)).run();

  const cap = await filterCap(env);
  const actions = plan(selections, account, entries, cap);
  let updated = 0;
  let created = 0;
  let errors = 0;
  let needsAnotherRun = false;

  for (const a of actions) {
    const setSel = (sql: string, ...args: unknown[]) =>
      env.DB.prepare(`UPDATE selections SET ${sql} WHERE account_uuid = ? AND filter_key = ?`).bind(...args, uuid, a.key).run();

    if (a.kind === "skip") continue;
    if (a.kind === "gone") {
      errors++;
      await setSel("last_error = ?", "This filter is no longer offered. Pick another one.");
      continue;
    }
    if (a.kind === "cap") {
      errors++;
      await setSel("last_error = ?", `Limit reached: your account can hold ${cap} filters. Remove one to add this.`);
      continue;
    }

    const entry = entries.get(a.key) as CatalogEntry;
    const custom = isCustom(entry);
    const version = OWN_BASE_VERSION;
    // A player's custom filter, or the site's own filter at this strictness in the signature look.
    const text = custom
      ? applyRecipe("", entry.recipe, entry.custom_name).text
      : applyRecipe("", { v: 1, base: { level: entry.level, style: entry.style } }, entry.default_name).text;
    const sel = selections.find((s) => s.filter_key === a.key)!;

    try {
      let result: FilterResult;
      if (a.kind === "create") {
        result = await createFilter(env, deps, token, {
          name: sel.display_name,
          text,
          version,
          description: custom
            ? `Custom filter (${entry.strictness}). Made and kept up to date with ${env.APP_NAME}.`
            : `${env.APP_NAME} filter for PoE2 (${entry.strictness}). Kept up to date by ${env.APP_NAME}.`,
        });
        created++;
      } else {
        if (a.kind === "adopt") await setSel("ggg_filter_id = ?", a.id); // remember it before the upload
        // Content already there (only the name changed): send just the new name, never the filter again.
        const renameOnly = a.kind === "update" && !!a.rename && sel.uploaded_sha === entry.blob;
        result = await updateFilter(env, deps, token, a.id, renameOnly
          ? { rename: a.rename }
          : { text, version, rename: a.kind === "update" ? a.rename : undefined });
        if (!renameOnly) updated++;
      }
      const finalId = result.id || (a.kind === "create" ? "" : a.id);
      if (finalId) await remember(finalId, sel.display_name, version);
      const warning = result.valid === false ? "Warning: GGG reports this filter as not valid for the current game version." : null;
      await setSel(
        "ggg_filter_id = ?, uploaded_sha = ?, uploaded_at = ?, uploaded_version = ?, last_error = ?",
        result.id || (a.kind === "create" ? null : a.id),
        entry.blob,
        nowSec(deps),
        version,
        warning,
      );
    } catch (e) {
      if (e instanceof BackoffError) return finish(env, deps, uuid, retry(e.delaySeconds, "throttled"));
      if (!(e instanceof GggError)) throw e;
      if (e.status === 429) {
        return finish(env, deps, uuid, retry((e.retryAfter ?? 60) + jitter(), "rate limited by GGG"));
      }
      if (e.status === 401) {
        await markNeedsReconnect(env, uuid, "rejected by GGG");
        return { kind: "done", summary: "sign-in rejected" };
      }
      if (e.status === 404 && a.kind !== "create") {
        await env.DB.prepare("DELETE FROM account_filters WHERE account_uuid = ? AND id = ?").bind(uuid, a.id).run();
        // Deleted on the website meanwhile: forget the ID, create it on the next run.
        await setSel("ggg_filter_id = NULL, last_error = ?", "This filter was removed from your account; it will be re-created.");
        needsAnotherRun = true;
        continue;
      }
      if (e.status >= 500) return onError(env, deps, uuid, e, attempts, "upload");
      errors++;
      await setSel("last_error = ?", `GGG refused the upload (${e.code}).`);
    }
  }

  const summary = `${updated} updated, ${created} created${errors ? `, ${errors} with errors` : ""}`;
  log("sync_done", { account: uuid, reason: msg.reason, updated, created, errors });
  return finish(env, deps, uuid, needsAnotherRun ? retry(60, summary) : { kind: "done", summary });
}

function retry(delaySeconds: number, summary: string): JobResult {
  return { kind: "retry", delaySeconds: Math.min(MAX_QUEUE_DELAY_S, Math.max(1, Math.ceil(delaySeconds))), summary };
}

async function onError(env: Env, deps: Deps, uuid: string, e: unknown, attempts: number, stage: string): Promise<JobResult> {
  if (e instanceof BackoffError) return finish(env, deps, uuid, retry(e.delaySeconds, "throttled"));
  if (e instanceof GggError) {
    if (e.status === 429) return finish(env, deps, uuid, retry((e.retryAfter ?? 60) + jitter(), "rate limited by GGG"));
    if (e.status === 401) {
      await markNeedsReconnect(env, uuid, "rejected by GGG");
      return { kind: "done", summary: "sign-in rejected" };
    }
    if (e.status >= 500) {
      if (attempts < MAX_5XX_ATTEMPTS) return finish(env, deps, uuid, retry(30 * 2 ** attempts, `GGG unavailable (${e.status})`));
      return finish(env, deps, uuid, { kind: "done", summary: `GGG unavailable (${e.status}); will retry tomorrow` });
    }
    log("sync_error", { account: uuid, stage, status: e.status, code: e.code });
    return finish(env, deps, uuid, { kind: "done", summary: `GGG refused the request (${e.code})` });
  }
  throw e;
}

async function finish(env: Env, deps: Deps, uuid: string, r: JobResult): Promise<JobResult> {
  await env.DB.prepare("UPDATE users SET last_sync_at = ?, last_sync_result = ? WHERE account_uuid = ?")
    .bind(nowSec(deps), r.summary, uuid)
    .run();
  return r;
}

/** Queue consumer: one message per user, max_batch_size 1 (spec §6.4). */
/** Queue: per-user sync jobs, rebuilds of stored filters, price checks and public-data copies. */
export async function runQueueBatch(
  batch: MessageBatch<QueueMessage>, env: Env, deps: Deps,
  /** The Worker's own request handler, for copying public API answers into the public data bucket. */
  handle?: (req: Request, env: Env, deps: Deps) => Promise<Response>,
): Promise<void> {
  for (const msg of batch.messages) {
    const body = msg.body;
    if (isMirror(body)) {
      // Best effort: the next scheduled run queues it again, so a failure isn't retried.
      if (handle) await mirrorPublicData(env, deps, handle, body.part).catch((e) => log("mirror_failed", { part: body.part, error: String(e) }));
      msg.ack();
      continue;
    }
    if (isFileDates(body) || isReleasePart(body)) {
      // Left over from older versions (nothing is fetched from other authors any more): drop it.
      msg.ack();
      continue;
    }
    if (isPriceTiers(body)) {
      try {
        await checkPriceTiers(env, deps, body.level);
        msg.ack();
      } catch (e) {
        log("price_tiers_failed", { level: body.level, error: String(e) });
        msg.retry({ delaySeconds: 300 });
      }
      continue;
    }
    if (isRebase(body)) {
      try {
        const result = body.step === "finish" ? await finishRebase(env, deps, body.filter_id) : await rebaseFilter(env, deps, body.filter_id, { split: true });
        log("rebase", { id: body.filter_id, step: body.step ?? "build", attempt: msg.attempts, result });
        msg.ack();
      } catch (e) {
        log("rebase_failed", { id: body.filter_id, error: String(e) });
        msg.retry({ delaySeconds: 300 });
      }
      continue;
    }
    try {
      const r = await runSyncJob(env, deps, body, msg.attempts);
      if (r.kind === "retry") msg.retry({ delaySeconds: r.delaySeconds });
      else msg.ack();
    } catch (e) {
      log("sync_crashed", { account: body.account_uuid, error: String(e) });
      msg.retry({ delaySeconds: Math.min(MAX_QUEUE_DELAY_S, 60 * 2 ** msg.attempts) });
    }
  }
}
