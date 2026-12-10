/** GGG item-filter endpoints (spec §3). There is no delete, and filters are never made public. */
import { consoleFilter } from "../filter/console";
import type { Deps, Env } from "../types";
import { gggApi } from "./client";

export interface AccountFilter {
  id: string;
  filter_name: string;
  realm?: string;
  version?: string | null;
}

export interface FilterResult {
  id: string;
  /** 202: accepted, processing pending (treated as success, checked on the next run). */
  pending: boolean;
  valid: boolean | null;
}

interface FilterBody {
  filter?: { id: string; filter_name?: string; validation?: { valid?: boolean } };
  id?: string;
  validation?: { valid?: boolean };
}

function toResult(status: number, b: FilterBody, fallbackId?: string): FilterResult {
  const f = b.filter ?? b;
  const id = String(f.id ?? fallbackId ?? "");
  const valid = f.validation?.valid ?? null;
  return { id, pending: status === 202, valid };
}

export async function listFilters(env: Env, deps: Deps, token: string): Promise<AccountFilter[]> {
  const r = await gggApi<{ filters?: AccountFilter[] }>(env, deps, {
    method: "GET",
    path: "/item-filter",
    token,
    policyKey: "item-filter",
  });
  return (r.body.filters ?? []).map((f) => ({ id: String(f.id), filter_name: f.filter_name, realm: f.realm, version: f.version ?? null }));
}

export async function createFilter(
  env: Env,
  deps: Deps,
  token: string,
  f: { name: string; text: string; version: string; description: string },
): Promise<FilterResult> {
  const r = await gggApi<FilterBody>(env, deps, {
    method: "POST",
    path: "/item-filter?validate=true",
    token,
    policyKey: "item-filter",
    body: {
      filter_name: f.name,
      realm: "poe2",
      description: f.description,
      version: f.version,
      type: "Normal",
      public: false, // never public: it can't be undone (spec §2.3)
      // An account filter is what consoles load, and they can't use sound files: built-in sounds only.
      filter: consoleFilter(f.text),
    },
  });
  return toResult(r.status, r.body);
}

/** Partial update: content + version when they changed, plus the name when it was renamed. */
export async function updateFilter(
  env: Env,
  deps: Deps,
  token: string,
  id: string,
  f: { text?: string; version?: string; rename?: string },
): Promise<FilterResult> {
  // Partial update: only what changed. A rename alone sends just the new name.
  const body: Record<string, unknown> = {};
  if (f.text !== undefined) body.filter = consoleFilter(f.text);
  if (f.version !== undefined) body.version = f.version;
  if (f.rename) body.filter_name = f.rename;
  const r = await gggApi<FilterBody>(env, deps, {
    method: "POST",
    path: `/item-filter/${encodeURIComponent(id)}?validate=true`,
    token,
    policyKey: "item-filter",
    body,
  });
  return toResult(r.status, r.body, id);
}
