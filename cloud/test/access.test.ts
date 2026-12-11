import { beforeEach, describe, expect, it } from "vitest";
import { accessEmail, resetAccessCache } from "../src/admin/access";
import type { Env } from "../src/types";
import { request, world } from "./helpers";

const TEAM = "https://poe2team.cloudflareaccess.com";
const AUD = "aud-tag-123";
const enc = (o: unknown) => btoa(JSON.stringify(o)).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_");
const b64u = (b: ArrayBuffer) => btoa(String.fromCodePoint(...new Uint8Array(b))).replaceAll("=", "").replaceAll("+", "-").replaceAll("/", "_");

async function keyPair() {
  const k = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey("jwk", k.publicKey)) as JsonWebKey;
  return { priv: k.privateKey, jwk: { ...jwk, kid: "k1" } };
}
async function sign(priv: CryptoKey, claims: Record<string, unknown>, kid = "k1") {
  const head = enc({ alg: "RS256", kid, typ: "JWT" });
  const body = enc(claims);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", priv, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64u(sig)}`;
}

const env = (extra: Partial<Env> = {}) => ({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ...extra }) as Env;
const req = (token?: string) => new Request("https://poe2filters.com/api/admin/overview", { headers: token ? { "cf-access-jwt-assertion": token } : {} });

describe("Cloudflare Access for admin", () => {
  beforeEach(() => resetAccessCache());

  it("accepts a valid token and refuses wrong audience, issuer, expiry, email or signature", async () => {
    const { priv, jwk } = await keyPair();
    const other = await keyPair();
    const fetcher = (async (url: string) => {
      expect(url).toBe(`${TEAM}/cdn-cgi/access/certs`);
      return Response.json({ keys: [jwk] });
    }) as unknown as typeof fetch;
    const now = Date.now();
    const good = { iss: TEAM, aud: [AUD], exp: now / 1000 + 300, email: "Owner@Example.com" };
    expect(await accessEmail(req(await sign(priv, good)), env(), fetcher, now)).toBe("owner@example.com");
    expect(await accessEmail(req(), env(), fetcher, now)).toBeNull();
    expect(await accessEmail(req(await sign(priv, { ...good, aud: ["other"] })), env(), fetcher, now)).toBeNull();
    expect(await accessEmail(req(await sign(priv, { ...good, iss: "https://evil.cloudflareaccess.com" })), env(), fetcher, now)).toBeNull();
    expect(await accessEmail(req(await sign(priv, { ...good, exp: now / 1000 - 600 })), env(), fetcher, now)).toBeNull();
    expect(await accessEmail(req(await sign(other.priv, good)), env(), fetcher, now)).toBeNull(); // forged
    expect(await accessEmail(req(await sign(priv, good)), env({ ACCESS_ADMINS: "someone@else.com" }), fetcher, now)).toBeNull();
    expect(await accessEmail(req(await sign(priv, good)), env({ ACCESS_ADMINS: "owner@example.com" }), fetcher, now)).toBe("owner@example.com");
  });

  it("once Access is set up, a tester pass alone no longer opens the admin API", async () => {
    const w = await world({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD });
    const res = await request(w, "/api/admin/overview");
    expect(res.status).toBe(403);
  });
});
