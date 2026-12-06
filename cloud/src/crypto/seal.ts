/**
 * AES-GCM sealing of GGG tokens at rest (spec §11). Stored as iv(12) || ciphertext.
 * The key comes from a Worker secret TOKEN_KEY_V<n>; TOKEN_KEY_CURRENT picks the one used
 * for new seals, older versions still open (key rotation).
 */
import type { Env } from "../types";
import { b64Decode, toBytes } from "./encoding";

const keyCache = new Map<string, CryptoKey>();

async function key(env: Env, version: number): Promise<CryptoKey> {
  const secret = (env as unknown as Record<string, string | undefined>)[`TOKEN_KEY_V${version}`];
  if (!secret) throw new Error(`token key v${version} is not configured`);
  const cacheKey = `${version}:${secret.length}:${secret.slice(0, 4)}`;
  let k = keyCache.get(cacheKey);
  if (!k) {
    const raw = b64Decode(secret);
    if (raw.length !== 32) throw new Error(`token key v${version} must be 32 bytes`);
    k = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
    keyCache.set(cacheKey, k);
  }
  return k;
}

export function currentKeyVersion(env: Env): number {
  return Number(env.TOKEN_KEY_CURRENT || "1");
}

export async function seal(env: Env, plaintext: string, version = currentKeyVersion(env)): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(env, version), new TextEncoder().encode(plaintext));
  const out = new Uint8Array(12 + ct.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(ct), 12);
  return out;
}

export async function open(env: Env, sealed: unknown, version: number): Promise<string> {
  const bytes = toBytes(sealed);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, 12) },
    await key(env, version),
    bytes.slice(12),
  );
  return new TextDecoder().decode(pt);
}
