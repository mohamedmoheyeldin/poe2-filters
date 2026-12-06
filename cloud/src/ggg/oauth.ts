/**
 * GGG OAuth as a confidential client (Authorization Code + PKCE), token storage and refresh.
 *
 * - Codes expire in 30 s, so the exchange happens straight in the callback.
 * - Refresh returns a NEW refresh token; the old one dies at once, and the new one keeps the
 *   original expiry. So the new pair is stored (one D1 batch) before it's used.
 * - A token known to be expired is never sent to GGG (spec §2.5).
 */
import { currentKeyVersion, open, seal } from "../crypto/seal";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";
import { GggError, gggApi, gggOAuthBase, gggTokenRequest } from "./client";

export const SCOPES = "account:profile account:item_filter";
export const REFRESH_LIFETIME_S = 90 * 24 * 3600;
const REFRESH_MARGIN_S = 3600; // refresh when the access token expires within 1 hour

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  token_type?: string;
  scope?: string;
}

export function authorizeUrl(env: Env, opts: { state: string; challenge: string; redirectUri: string }): string {
  const q = new URLSearchParams({
    client_id: env.GGG_CLIENT_ID,
    response_type: "code",
    scope: SCOPES,
    state: opts.state,
    redirect_uri: opts.redirectUri,
    code_challenge: opts.challenge,
    code_challenge_method: "S256",
  });
  return `${gggOAuthBase(env)}/authorize?${q}`;
}

export async function exchangeCode(
  env: Env,
  deps: Deps,
  code: string,
  verifier: string,
  redirectUri: string,
): Promise<TokenResponse> {
  if (!env.GGG_CLIENT_SECRET) throw new Error("GGG_CLIENT_SECRET is not configured");
  return gggTokenRequest<TokenResponse>(env, deps, {
    client_id: env.GGG_CLIENT_ID,
    client_secret: env.GGG_CLIENT_SECRET,
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    scope: SCOPES,
    code_verifier: verifier,
  });
}

export async function getProfile(env: Env, deps: Deps, accessToken: string): Promise<{ uuid: string; name: string }> {
  const r = await gggApi<{ uuid: string; name: string }>(env, deps, {
    method: "GET",
    path: "/profile",
    token: accessToken,
    policyKey: "profile",
  });
  return { uuid: r.body.uuid, name: r.body.name };
}

/** Store a token pair sealed. `refreshExpiresAt` is kept from the first grant (never extended). */
export function storeTokensStatements(
  env: Env,
  deps: Deps,
  accountUuid: string,
  sealed: { access: Uint8Array; refresh: Uint8Array; version: number },
  accessExpiresAt: number,
  refreshExpiresAt: number,
): D1PreparedStatement {
  return env.DB.prepare(
    `INSERT INTO tokens (account_uuid, access_sealed, access_expires_at, refresh_sealed, refresh_expires_at, key_version, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(account_uuid) DO UPDATE SET access_sealed = excluded.access_sealed, access_expires_at = excluded.access_expires_at,
       refresh_sealed = excluded.refresh_sealed, refresh_expires_at = excluded.refresh_expires_at,
       key_version = excluded.key_version, updated_at = excluded.updated_at`,
  ).bind(accountUuid, sealed.access, accessExpiresAt, sealed.refresh, refreshExpiresAt, sealed.version, nowSec(deps));
}

export async function sealPair(env: Env, access: string, refresh: string) {
  const version = currentKeyVersion(env);
  return { access: await seal(env, access, version), refresh: await seal(env, refresh, version), version };
}

export class NeedsReconnect extends Error {
  constructor(reason: string) {
    super(`needs reconnect: ${reason}`);
  }
}

/** Mark a user as needing to sign in again, and drop their (useless) tokens. */
export async function markNeedsReconnect(env: Env, accountUuid: string, reason: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET status = 'needs_reconnect', last_sync_result = ? WHERE account_uuid = ?").bind(
      `Sign-in expired (${reason}). Reconnect to keep syncing.`,
      accountUuid,
    ),
    env.DB.prepare("DELETE FROM tokens WHERE account_uuid = ?").bind(accountUuid),
  ]);
  log("needs_reconnect", { account: accountUuid, reason });
}

interface TokenRow {
  access_sealed: unknown;
  access_expires_at: number;
  refresh_sealed: unknown;
  refresh_expires_at: number;
  key_version: number;
}

/**
 * A usable access token for the user, refreshing it first if it expires within an hour.
 * Throws NeedsReconnect (after marking the user) when that's impossible.
 */
export async function getAccessToken(env: Env, deps: Deps, accountUuid: string): Promise<string> {
  const now = nowSec(deps);
  const row = await env.DB.prepare(
    "SELECT access_sealed, access_expires_at, refresh_sealed, refresh_expires_at, key_version FROM tokens WHERE account_uuid = ?",
  )
    .bind(accountUuid)
    .first<TokenRow>();
  if (!row) {
    await markNeedsReconnect(env, accountUuid, "no tokens");
    throw new NeedsReconnect("no tokens");
  }
  if (row.access_expires_at - REFRESH_MARGIN_S > now) {
    return open(env, row.access_sealed, row.key_version);
  }
  if (row.refresh_expires_at <= now) {
    await markNeedsReconnect(env, accountUuid, "refresh token expired");
    throw new NeedsReconnect("refresh token expired");
  }

  const refreshToken = await open(env, row.refresh_sealed, row.key_version);
  let t: TokenResponse;
  try {
    t = await gggTokenRequest<TokenResponse>(env, deps, {
      client_id: env.GGG_CLIENT_ID,
      client_secret: env.GGG_CLIENT_SECRET || "",
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    });
  } catch (e) {
    if (e instanceof GggError && (e.code === "invalid_grant" || e.status === 400 || e.status === 401)) {
      await markNeedsReconnect(env, accountUuid, e.code);
      throw new NeedsReconnect(e.code);
    }
    throw e;
  }
  // The old refresh token is dead now: store the new pair before anything else.
  // Re-sealing also moves the row to the current key version (key rotation).
  const sealed = await sealPair(env, t.access_token, t.refresh_token);
  await env.DB.batch([
    storeTokensStatements(env, deps, accountUuid, sealed, now + t.expires_in, row.refresh_expires_at),
  ]);
  return t.access_token;
}
