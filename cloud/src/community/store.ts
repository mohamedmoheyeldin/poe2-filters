/**
 * R2 layout for community filters (spec "Filter data model"):
 *   filters/{id}/versions/{version}/filter.filter
 *   filters/{id}/versions/{version}/manifest.json
 *   filters/{id}/suggestions/{sug_id}.filter  -> a community suggestion (community/updates.ts)
 *   filters/{id}/latest.json                 -> { version, contentHash, updatedAt }
 *   index/changes/{YYYYMMDDHH}.json          -> small feed the desktop app polls
 */
import type { Manifest } from "../shared/manifest";
import type { Env } from "../types";

export const filterKey = (id: string, version: string) => `filters/${id}/versions/${version}/filter.filter`;
export const manifestKey = (id: string, version: string) => `filters/${id}/versions/${version}/manifest.json`;
/** A suggested version waiting for the filter's creator. */
export const suggestionKey = (id: string, suggestionId: string) => `filters/${id}/suggestions/${suggestionId}.filter`;
export const latestKey = (id: string) => `filters/${id}/latest.json`;
export const hourOf = (ms: number) => new Date(ms).toISOString().slice(0, 13).replace(/\D/g, ""); // YYYYMMDDHH
export const changesKey = (hour: string) => `index/changes/${hour}.json`;

export interface ChangeEntry {
  id: string;
  version: string;
  hash: string;
  at: number; // unix s
  kind?: "published" | "updated" | "removed";
}

export async function writeVersion(env: Env, m: Manifest, text: string): Promise<void> {
  await env.FILTERS.put(filterKey(m.id, m.version), text, { httpMetadata: { contentType: "text/plain; charset=utf-8" } });
  await env.FILTERS.put(manifestKey(m.id, m.version), JSON.stringify(m, null, 2), { httpMetadata: { contentType: "application/json" } });
  await env.FILTERS.put(latestKey(m.id), JSON.stringify({ version: m.version, contentHash: m.contentHash, updatedAt: m.updatedAt }), {
    httpMetadata: { contentType: "application/json" },
  });
}

/** Append to this hour's changes file (small, so read-modify-write is fine at our write rate). */
export async function addChange(env: Env, nowMs: number, e: ChangeEntry): Promise<void> {
  const key = changesKey(hourOf(nowMs));
  const cur = await env.FILTERS.get(key);
  const list = cur ? ((await cur.json()) as ChangeEntry[]) : [];
  list.push(e);
  await env.FILTERS.put(key, JSON.stringify(list), { httpMetadata: { contentType: "application/json" } });
}

/** Feed entries newer than `since` (unix s), reading at most the last 48 hourly files. */
export async function changesSince(env: Env, nowMs: number, since: number): Promise<{ entries: ChangeEntry[]; until: number }> {
  const out: ChangeEntry[] = [];
  const startMs = Math.max(since * 1000, nowMs - 48 * 3600_000);
  for (let t = startMs - (startMs % 3600_000); t <= nowMs; t += 3600_000) {
    const obj = await env.FILTERS.get(changesKey(hourOf(t)));
    if (!obj) continue;
    for (const e of (await obj.json()) as ChangeEntry[]) if (e.at > since) out.push(e);
  }
  return { entries: out, until: Math.floor(nowMs / 1000) };
}
