import type { Env } from "../types";

export async function getMeta(env: Env, k: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k = ?").bind(k).first<{ v: string }>();
  return row?.v ?? null;
}

export async function setMeta(env: Env, k: string, v: string): Promise<void> {
  await env.DB.prepare("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")
    .bind(k, v)
    .run();
}

export async function filterCap(env: Env): Promise<number> {
  const v = await getMeta(env, "account_filter_cap");
  const n = Number(v ?? env.ACCOUNT_FILTER_CAP_DEFAULT);
  return Number.isFinite(n) && n > 0 ? n : 10;
}
