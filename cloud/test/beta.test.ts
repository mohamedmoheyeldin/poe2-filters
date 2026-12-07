import { describe, expect, it } from "vitest";
import { handleFetch } from "../src/index";
import { codeHash } from "../src/util/beta";
import { request, world } from "./helpers";

const CODE1 = "P2F-AB12C-DE34F-GH56J-KM78N-PQ90R-ST12V";
const CODE2 = "P2F-ZZZZZ-YYYYY-XXXXX-WWWWW-VVVVV-TTTTT";
const GATE = {
  BETA_GATE: "on",
  BETA_TESTERS: `eldin:${await codeHash(CODE1)},tester2:${await codeHash(CODE2)}`,
};

async function unlockWeb(w: Awaited<ReturnType<typeof world>>, code: string) {
  return request(w, "/beta", {
    method: "POST",
    body: new URLSearchParams({ code }),
    headers: { "content-type": "application/x-www-form-urlencoded" },
  });
}

async function appPass(w: Awaited<ReturnType<typeof world>>, code: string) {
  const res = await request(w, "/api/beta", { method: "POST", body: JSON.stringify({ code }) });
  return { res, body: (await res.json()) as { pass?: string; name?: string } };
}

describe("private beta gate", () => {
  it("is on by default when BETA_GATE is missing (fails closed)", async () => {
    const w = await world({ BETA_GATE: undefined, BETA_TESTERS: GATE.BETA_TESTERS });
    expect((await request(w, "/dashboard")).status).toBe(401);
  });

  it("hides every page, the API and sign-in from non-testers; health and CSS stay open", async () => {
    const w = await world(GATE);
    for (const p of ["/dashboard", "/dashboard.js", "/nope", "/oauth/start?flow=web"]) {
      const res = await request(w, p);
      expect(res.status, p).toBe(401);
      expect(await res.text()).toContain("Private beta");
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
    }
    for (const p of ["/api/catalog", "/api/me"]) {
      const res = await request(w, p);
      expect(res.status, p).toBe(401);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe("beta");
    }
    expect((await request(w, "/api/health")).status).toBe(200);
    expect((await request(w, "/site.css")).status).toBe(200);
  });

  it("the home page, its pictures and the app downloads are public; cloud sync isn't", async () => {
    const w = await world(GATE);
    const home = await request(w, "/");
    expect(home.status).toBe(200);
    const html = await home.text();
    expect(html).toContain("/download/windows");
    expect(html).toContain('action="/beta"');
    expect((await request(w, "/img/app.png")).status).toBe(200);
    expect((await request(w, "/download/info")).status).not.toBe(401);
    expect((await request(w, "/api/me")).status).toBe(401);
  });

  it("privacy, terms and contact stay public, with the GGG notice", async () => {
    const w = await world(GATE);
    for (const p of ["/privacy", "/terms", "/contact"]) {
      const res = await request(w, p);
      expect(res.status, p).toBe(200);
      expect((await res.text()).replace(/&#39;/g, "'")).toContain("fan-made and not affiliated with Grinding Gear Games");
    }
  });

  it("a wrong code is refused; a right one sets a pass cookie (not the code) that opens the site", async () => {
    const w = await world(GATE);
    expect((await unlockWeb(w, "guess-guess-guess")).status).toBe(403);

    const ok = await unlockWeb(w, CODE1);
    expect(ok.status).toBe(303);
    const cookie = ok.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^poe2fu_beta=eldin\.[0-9a-f]{64};/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain(CODE1);

    const pass = cookie.split(";")[0];
    expect(ok.headers.get("location")).toBe("/dashboard");
    const res = await request(w, "/dashboard", { headers: { cookie: pass } });
    expect(res.status).toBe(200);
  });

  it("the desktop app swaps a code for a pass and uses it as a header", async () => {
    const w = await world(GATE);
    expect((await appPass(w, "nope-nope-nope-nope")).res.status).toBe(403);
    const { res, body } = await appPass(w, CODE2);
    expect(res.status).toBe(200);
    expect(body.name).toBe("tester2");
    const cat = await request(w, "/api/catalog", { headers: { "x-beta-pass": body.pass! } });
    expect(cat.status).toBe(200);
  });

  it("the desktop sign-in link carries the pass into the browser as a cookie", async () => {
    const w = await world(GATE);
    const { body } = await appPass(w, CODE1);
    const res = await request(w, `/oauth/start?flow=desktop&port=50000&nonce=${"n".repeat(24)}&beta=${body.pass}`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("pathofexile.com");
    expect(res.headers.get("set-cookie")).toContain(`poe2fu_beta=${body.pass}`);
  });

  it("removing a tester from the list revokes their pass at once", async () => {
    const w = await world(GATE);
    const { body } = await appPass(w, CODE2);
    w.env.BETA_TESTERS = `eldin:${await codeHash(CODE1)}`;
    expect((await request(w, "/api/catalog", { headers: { "x-beta-pass": body.pass! } })).status).toBe(401);
  });

  it("a forged or tampered pass is refused", async () => {
    const w = await world(GATE);
    const { body } = await appPass(w, CODE1);
    const forged = `tester2.${body.pass!.split(".")[1]}`;
    for (const p of [forged, "eldin.00", "eldin", ""]) {
      expect((await request(w, "/api/catalog", { headers: { "x-beta-pass": p } })).status).toBe(401);
    }
  });

  it("the secret holds only hashes: a hash entered as a code doesn't work", async () => {
    const w = await world(GATE);
    expect((await appPass(w, await codeHash(CODE1))).res.status).toBe(403);
  });

  it("codes are forgiving about spaces and case, strict about everything else", async () => {
    const w = await world(GATE);
    expect((await appPass(w, ` ${CODE1.toLowerCase()} `)).res.status).toBe(200);
    expect((await appPass(w, CODE1.slice(0, -1))).res.status).toBe(403);
    expect((await appPass(w, "short")).res.status).toBe(403);
  });

  it("code attempts are rate limited per IP", async () => {
    let n = 0;
    const w = await world({ ...GATE, BETA_LIMITER: { limit: async () => ({ success: ++n <= 5 }) } as unknown as RateLimit });
    for (let i = 0; i < 5; i++) expect((await appPass(w, "P2F-WRONG-WRONG-WRONG-WRONG")).res.status).toBe(403);
    expect((await appPass(w, CODE1)).res.status).toBe(429); // even the right code, until the minute is up
  });

  it("www and the misspelled domain redirect to poe2filters.com", async () => {
    const w = await world({ ...GATE, PUBLIC_ORIGIN: "https://poe2filters.com", ALIAS_HOSTS: "www.poe2filters.com,poe2filtes.com" });
    for (const host of ["poe2filtes.com", "www.poe2filters.com"]) {
      const res = await handleFetch(new Request(`https://${host}/dashboard?x=1`), w.env, w.deps);
      expect(res.status).toBe(301);
      expect(res.headers.get("location")).toBe("https://poe2filters.com/dashboard?x=1");
    }
    const other = await handleFetch(new Request("https://evil.example/"), w.env, w.deps);
    expect(other.status).not.toBe(301);
  });

  it("BETA_GATE=off opens everything", async () => {
    const w = await world({ BETA_GATE: "off" });
    expect((await request(w, "/")).status).toBe(200);
    expect((await request(w, "/")).headers.get("x-robots-tag")).toBeNull();
  });
});

