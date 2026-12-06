import { env as baseEnv } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { open, seal } from "../src/crypto/seal";
import { hashToken, pkceChallenge, randomToken, safeEqual } from "../src/crypto/tokens";
import type { Env } from "../src/types";

const env = baseEnv as unknown as Env;

describe("token sealing (AES-GCM)", () => {
  it("round-trips, with a fresh 12-byte IV each time", async () => {
    const a = await seal(env, "secret-access-token");
    const b = await seal(env, "secret-access-token");
    expect(await open(env, a, 1)).toBe("secret-access-token");
    expect(a.slice(0, 12)).not.toEqual(b.slice(0, 12));
    expect(new TextDecoder().decode(a)).not.toContain("secret-access-token");
  });

  it("supports key rotation: v1 rows still open after switching to v2", async () => {
    const v1 = await seal(env, "old", 1);
    const v2 = await seal({ ...env, TOKEN_KEY_CURRENT: "2" }, "new");
    expect(await open(env, v1, 1)).toBe("old");
    expect(await open(env, v2, 2)).toBe("new");
    await expect(open(env, v1, 2)).rejects.toThrow();
  });

  it("refuses a tampered ciphertext", async () => {
    const s = await seal(env, "x");
    s[s.length - 1] ^= 1;
    await expect(open(env, s, 1)).rejects.toThrow();
  });

  it("opens BLOBs read back from D1 in either shape", async () => {
    const s = await seal(env, "y");
    expect(await open(env, Array.from(s), 1)).toBe("y");
    expect(await open(env, s.buffer, 1)).toBe("y");
  });
});

describe("tokens and PKCE", () => {
  it("PKCE S256 matches RFC 7636's example", async () => {
    expect(await pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("hashes tokens with the pepper; random tokens are unique and URL-safe", async () => {
    const t = randomToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(t);
    expect(await hashToken(env, t)).toBe(await hashToken(env, t));
    expect(await hashToken({ ...env, SESSION_PEPPER: "other" }, t)).not.toBe(await hashToken(env, t));
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
  });
});
