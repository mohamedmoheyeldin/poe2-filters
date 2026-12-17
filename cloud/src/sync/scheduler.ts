import { importDueSources } from "../admin/sources";
/**
 * Cron work (spec §6.1, §6.3):
 *   every 30 min -> popularity, prices, item pictures, the site's own listed filters
 *   hourly       -> free-plan usage alerts (ops/usage.ts)
 *   daily        -> expiry states, purges, R2 pruning, one retry for failed selections
 * No GGG call is made here; GGG is only called from queued sync jobs.
 */
import { latestCatalog } from "../shared/catalog";
import { markNeedsReconnect } from "../ggg/oauth";
import { nowSec, type Deps, type Env, type SyncMessage, type SyncReason } from "../types";
import { log } from "../util/log";
import { customEntries } from "./custom";
import { rebuildPopularity } from "../community/popularity";
import { enqueueRebases } from "../community/publish";
import { syncListed } from "../community/listed";
import { getMeta, setMeta } from "../db/meta";
import { refreshIcons } from "../art/icons";
import { refreshPrices } from "../prices/ninja";
import { checkUnbuilt } from "../community/unbuilt";
import { USAGE_CRON, checkUsage } from "../ops/usage";

export const DAILY_CRON = "17 4 * * *";
const DAY = 24 * 3600;

export async function runScheduled(cron: string, env: Env, deps: Deps): Promise<void> {
  if (cron === USAGE_CRON) await checkUsage(env, deps).catch((e) => log("usage_failed", { error: String(e) }));
  else if (cron === DAILY_CRON) await dailyMaintenance(env, deps);
  else await releaseCheck(env, deps);
}

export async function releaseCheck(env: Env, deps: Deps, force = false): Promise<number> {
  // This week's downloads, for sorting the filter list: cheap D1 queries, every run (about every 30 minutes).
  await rebuildPopularity(env, deps).catch((e) => log("popularity_failed", { error: String(e) }));
  // Other filter sources added in the admin panel (each on its own interval).
  await importDueSources(env, deps).catch((e) => log("sources_failed", { error: String(e) }));
  // Trade prices every PRICE_UPDATE_HOURS (one small read otherwise); the site's filters are rebuilt
  // only where today's prices move an item to another tier (prices/ninja.ts).
  await refreshPrices(env, deps).catch((e) => log("prices_failed", { error: String(e) }));
  // GGG's list of item pictures for the website (once a day).
  await refreshIcons(env, deps).catch((e) => log("icons_failed", { error: String(e) }));
  // A new version of the site's own rules (a deploy): every stored filter is rebuilt on it, and
  // accounts with automatic updates get the new files.
  const catalog = latestCatalog(env);
  const changed = force || (await getMeta(env, "base_sha")) !== catalog.sha;
  if (changed) await setMeta(env, "base_sha", catalog.sha);
  // The filters the site lists itself (the starters): a no-op unless their list changed.
  // Ids it queues are remembered so a new release doesn't queue the same rebuild twice.
  const queued = new Set<string>();
  await syncListed(env, deps, false, queued).catch((e) => log("listed_failed", { error: String(e) }));
  // Filters whose rebuild never finished (a run over the CPU limit leaves no trace): queue again.
  if (!changed) await checkUnbuilt(env).catch((e) => log("unbuilt_failed", { error: String(e) }));
  if (!changed) return 0;
  await enqueueRebases(env, queued);
  return enqueueOutdated(env, "release");
}

/** Queue every user with automatic updates on and at least one out-of-date selection. */
export async function enqueueOutdated(env: Env, reason: SyncReason): Promise<number> {
  const catalog = latestCatalog(env);
  if (!catalog) return 0;
  const blobs = new Map(catalog.entries.map((e) => [e.key, e.blob]));
  const custom = await customEntries(env, catalog);
  const rows = await env.DB.prepare(
    `SELECT s.account_uuid, s.filter_key, s.uploaded_sha, s.ggg_filter_id FROM selections s
     JOIN users u ON u.account_uuid = s.account_uuid
     WHERE u.auto_update = 1 AND u.status IN ('active', 'expiring')`,
  ).all<{ account_uuid: string; filter_key: string; uploaded_sha: string | null; ggg_filter_id: string | null }>();
  const accounts = new Set<string>();
  for (const r of rows.results) {
    const blob = blobs.get(r.filter_key) ?? custom.get(r.account_uuid)?.get(r.filter_key)?.blob;
    if (!r.ggg_filter_id || (blob && blob !== r.uploaded_sha)) accounts.add(r.account_uuid);
  }
  await sendAll(env, [...accounts], reason);
  log("enqueued", { reason, users: accounts.size });
  return accounts.size;
}

export async function sendAll(env: Env, accounts: string[], reason: SyncReason): Promise<void> {
  for (let i = 0; i < accounts.length; i += 100) {
    const chunk = accounts.slice(i, i + 100).map((account_uuid) => ({ body: { account_uuid, reason } satisfies SyncMessage }));
    await env.SYNC_QUEUE.sendBatch(chunk);
  }
}

export async function dailyMaintenance(env: Env, deps: Deps): Promise<void> {
  const now = nowSec(deps);

  // Admin panel import history: keep 90 days.
  await env.DB.prepare("DELETE FROM source_imports WHERE at < ?").bind(now - 90 * DAY).run().catch(() => {});

  // Sign-in expiry (90 days, not extendable): warn a week ahead, then require reconnect.
  await env.DB.prepare(
    "UPDATE users SET status = 'expiring' WHERE status = 'active' AND signin_expires_at <= ? AND signin_expires_at > ?",
  )
    .bind(now + 7 * DAY, now)
    .run();
  const expired = await env.DB.prepare(
    "SELECT account_uuid FROM users WHERE signin_expires_at <= ? AND status IN ('active', 'expiring')",
  )
    .bind(now)
    .all<{ account_uuid: string }>();
  for (const u of expired.results) await markNeedsReconnect(env, u.account_uuid, "90-day sign-in ended");

  // Data of accounts that never reconnected is deleted 30 days after expiry.
  const stale = await env.DB.prepare("SELECT account_uuid FROM users WHERE status = 'needs_reconnect' AND signin_expires_at <= ?")
    .bind(now - 30 * DAY)
    .all<{ account_uuid: string }>();
  for (const u of stale.results) await deleteAccount(env, u.account_uuid);

  await env.DB.batch([
    env.DB.prepare("DELETE FROM oauth_states WHERE created_at <= ?").bind(now - 600),
    env.DB.prepare("DELETE FROM device_codes WHERE created_at <= ?").bind(now - 60),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
  ]);
  const pruned = await purgeOldReleases(env);

  // One retry a day for selections that failed (not for "limit reached": that needs the user).
  const failed = await env.DB.prepare(
    `SELECT DISTINCT s.account_uuid FROM selections s JOIN users u ON u.account_uuid = s.account_uuid
     WHERE s.last_error IS NOT NULL AND s.last_error NOT LIKE 'Limit reached%' AND s.last_error NOT LIKE 'Warning:%'
       AND u.auto_update = 1 AND u.status IN ('active', 'expiring')`,
  ).all<{ account_uuid: string }>();
  await sendAll(env, failed.results.map((r) => r.account_uuid), "retry");

  log("maintenance_done", { expired: expired.results.length, deleted: stale.results.length, pruned, retried: failed.results.length });
}

/**
 * Older versions kept copies of another author's filter files (one folder per release). Nothing
 * reads them any more: delete the copies and their rows. A no-op once they are gone.
 */
export async function purgeOldReleases(env: Env): Promise<number> {
  const old = await env.DB.prepare("SELECT sha FROM releases").all<{ sha: string }>().catch(() => ({ results: [] as { sha: string }[] }));
  for (const { sha } of old.results) {
    if (!/^[0-9a-f]{40}$/.test(sha)) continue;
    let cursor: string | undefined;
    do {
      const list = await env.FILTERS.list({ prefix: `filters/${sha}/`, cursor });
      if (list.objects.length) await env.FILTERS.delete(list.objects.map((o) => o.key));
      cursor = list.truncated ? list.cursor : undefined;
    } while (cursor);
    await env.DB.prepare("DELETE FROM releases WHERE sha = ?").bind(sha).run();
  }
  await env.DB.prepare("DELETE FROM file_changes").run().catch(() => {});
  return old.results.length;
}

/** Everything stored for an account (disconnect, or 30 days after expiry). */
export async function deleteAccount(env: Env, accountUuid: string): Promise<void> {
  await env.DB.batch([
    // Their community filters go too (with the ratings and versions on them).
    env.DB.prepare("DELETE FROM ratings WHERE filter_id IN (SELECT id FROM filters WHERE owner_uuid = ?)").bind(accountUuid),
    env.DB.prepare("DELETE FROM filter_versions WHERE filter_id IN (SELECT id FROM filters WHERE owner_uuid = ?)").bind(accountUuid),
    env.DB.prepare("DELETE FROM filters WHERE owner_uuid = ?").bind(accountUuid),
    env.DB.prepare("DELETE FROM ratings WHERE rater = ?").bind(accountUuid),
    ...["selections", "custom_filters", "account_filters", "sessions", "tokens", "device_codes", "users"].map((t) =>
      env.DB.prepare(`DELETE FROM ${t} WHERE account_uuid = ?`).bind(accountUuid),
    ),
  ]);
}
