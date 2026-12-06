import { describe, expect, it } from "vitest";
import { request, world } from "./helpers";

const GATE = { BETA_GATE: "on", BETA_TESTERS: "eldin:correct-horse-battery,tester2:another-long-code" };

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
    expect((await request(w, "/")).status).toBe(401);
  });

  it("hides every page, the API and sign-in from non-testers; health and CSS stay open", async () => {
    const w = await world(GATE);
    for (const p of ["/", "/dashboard", "/privacy", "/nope", "/oauth/start?flow=web"]) {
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

  it("a wrong code is refused; a right one sets a pass cookie (not the code) that opens the site", async () => {
    const w = await world(GATE);
    expect((await unlockWeb(w, "guess-guess-guess")).status).toBe(403);

    const ok = await unlockWeb(w, "correct-horse-battery");
    expect(ok.status).toBe(303);
    const cookie = ok.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^poe2fu_beta=eldin\.[0-9a-f]{64};/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain("correct-horse-battery");

    const pass = cookie.split(";")[0];
    const res = await request(w, "/", { headers: { cookie: pass } });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("NeverSink");
  });

  it("the desktop app swaps a code for a pass and uses it as a header", async () => {
    const w = await world(GATE);
    expect((await appPass(w, "nope-nope-nope-nope")).res.status).toBe(403);
    const { res, body } = await appPass(w, "another-long-code");
    expect(res.status).toBe(200);
    expect(body.name).toBe("tester2");
    const cat = await request(w, "/api/catalog", { headers: { "x-beta-pass": body.pass! } });
    expect(cat.status).toBe(200);
  });

  it("the desktop sign-in link carries the pass into the browser as a cookie", async () => {
    const w = await world(GATE);
    const { body } = await appPass(w, "correct-horse-battery");
    const res = await request(w, `/oauth/start?flow=desktop&port=50000&nonce=${"n".repeat(24)}&beta=${body.pass}`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("pathofexile.com");
    expect(res.headers.get("set-cookie")).toContain(`poe2fu_beta=${body.pass}`);
  });

  it("removing a tester from the list revokes their pass at once", async () => {
    const w = await world(GATE);
    const { body } = await appPass(w, "another-long-code");
    w.env.BETA_TESTERS = "eldin:correct-horse-battery";
    expect((await request(w, "/api/catalog", { headers: { "x-beta-pass": body.pass! } })).status).toBe(401);
  });

  it("a forged or tampered pass is refused", async () => {
    const w = await world(GATE);
    const { body } = await appPass(w, "correct-horse-battery");
    const forged = `tester2.${body.pass!.split(".")[1]}`;
    for (const p of [forged, "eldin.00", "eldin", ""]) {
      expect((await request(w, "/api/catalog", { headers: { "x-beta-pass": p } })).status).toBe(401);
    }
  });

  it("BETA_GATE=off opens everything", async () => {
    const w = await world({ BETA_GATE: "off" });
    expect((await request(w, "/")).status).toBe(200);
    expect((await request(w, "/")).headers.get("x-robots-tag")).toBeNull();
  });
});

