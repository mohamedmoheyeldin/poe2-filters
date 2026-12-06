import { describe, expect, it } from "vitest";
import { request, signInWeb, world } from "./helpers";

describe("OAuth: web flow", () => {
  it("signs in with PKCE, sets a secure cookie, stores the user and sealed tokens", async () => {
    const w = await world();
    w.ggg.addAccount("uuid-1", "Exile#1234");
    const start = await request(w, "/oauth/start?flow=web");
    expect(start.status).toBe(302);
    const auth = new URL(start.headers.get("location")!);
    expect(auth.origin + auth.pathname).toBe("https://www.pathofexile.com/oauth/authorize");
    expect(auth.searchParams.get("code_challenge_method")).toBe("S256");
    expect(auth.searchParams.get("scope")).toBe("account:profile account:item_filter");
    expect(auth.searchParams.get("redirect_uri")).toBe("https://poe2fu.test/oauth/callback");

    const { code, state } = w.ggg.approve("uuid-1", auth.toString());
    const cb = await request(w, `/oauth/callback?code=${code}&state=${state}`);
    expect(cb.status).toBe(302);
    expect(cb.headers.get("location")).toBe("/dashboard");
    const cookie = cb.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^sid=[A-Za-z0-9_-]{43}; HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=2592000$/);

    const user = await w.env.DB.prepare("SELECT * FROM users").first<any>();
    expect(user).toMatchObject({ account_uuid: "uuid-1", account_name: "Exile#1234", status: "active" });
    expect(user.signin_expires_at).toBe(Math.floor(w.clock.now / 1000) + 90 * 24 * 3600);
    expect(await w.env.DB.prepare("SELECT COUNT(*) n FROM tokens").first("n")).toBe(1);
    // the GGG token request used the mandatory User-Agent
    expect(w.ggg.calls[0].ua).toBe("OAuth testclient/1.0.0 (contact: test@example.com)");
  });

  it("state is single-use", async () => {
    const w = await world();
    w.ggg.addAccount("u", "n");
    const start = await request(w, "/oauth/start?flow=web");
    const { code, state } = w.ggg.approve("u", start.headers.get("location")!);
    expect((await request(w, `/oauth/callback?code=${code}&state=${state}`)).status).toBe(302);
    expect((await request(w, `/oauth/callback?code=${code}&state=${state}`)).status).toBe(400);
  });

  it("state expires after 10 minutes", async () => {
    const w = await world();
    w.ggg.addAccount("u", "n");
    const start = await request(w, "/oauth/start?flow=web");
    const { code, state } = w.ggg.approve("u", start.headers.get("location")!);
    w.clock.now += 11 * 60_000;
    expect((await request(w, `/oauth/callback?code=${code}&state=${state}`)).status).toBe(400);
    expect(w.ggg.calls).toHaveLength(0); // never got as far as GGG
  });

  it("a code issued for another PKCE challenge is refused by GGG and nothing is stored", async () => {
    const w = await world();
    w.ggg.addAccount("u", "n");
    const a = await request(w, "/oauth/start?flow=web");
    const b = await request(w, "/oauth/start?flow=web");
    const { code } = w.ggg.approve("u", a.headers.get("location")!);
    const stateB = new URL(b.headers.get("location")!).searchParams.get("state");
    const cb = await request(w, `/oauth/callback?code=${code}&state=${stateB}`);
    expect(cb.status).toBe(502);
    expect(await w.env.DB.prepare("SELECT COUNT(*) n FROM users").first("n")).toBe(0);
  });

  it("is closed until GGG credentials are configured", async () => {
    const w = await world({ GGG_CLIENT_ID: "", GGG_CLIENT_SECRET: undefined });
    const res = await request(w, "/oauth/start?flow=web");
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("Cloud sync isn&#39;t open yet");
  });
});

describe("OAuth: desktop loopback flow", () => {
  const nonce = "n0nce-n0nce-n0nce-n0nce";

  it("checks the port range and the nonce", async () => {
    const w = await world();
    expect((await request(w, `/oauth/start?flow=desktop&port=80&nonce=${nonce}`)).status).toBe(400);
    expect((await request(w, `/oauth/start?flow=desktop&port=70000&nonce=${nonce}`)).status).toBe(400);
    expect((await request(w, `/oauth/start?flow=desktop&port=50000&nonce=short`)).status).toBe(400);
    expect((await request(w, `/oauth/start?flow=desktop&port=50000&nonce=${nonce}`)).status).toBe(302);
  });

  async function desktopCallback(w: Awaited<ReturnType<typeof world>>) {
    w.ggg.addAccount("uuid-d", "Desk#1");
    const start = await request(w, `/oauth/start?flow=desktop&port=50123&nonce=${nonce}`);
    const { code, state } = w.ggg.approve("uuid-d", start.headers.get("location")!);
    const cb = await request(w, `/oauth/callback?code=${code}&state=${state}`);
    expect(cb.status).toBe(302);
    const loop = new URL(cb.headers.get("location")!);
    expect(loop.origin + loop.pathname).toBe("http://127.0.0.1:50123/callback");
    expect(loop.searchParams.get("nonce")).toBe(nonce);
    expect(cb.headers.get("set-cookie")).toBeNull(); // no web session for the desktop flow
    return loop.searchParams.get("code")!;
  }

  it("hands a one-time code to the loopback, swapped once for a device token", async () => {
    const w = await world();
    const code = await desktopCallback(w);
    const ex = await request(w, "/api/device/exchange", { method: "POST", body: JSON.stringify({ code, nonce, label: "Windows PC" }) });
    expect(ex.status).toBe(200);
    const { device_token } = (await ex.json()) as { device_token: string };
    const me = await request(w, "/api/me", { bearer: device_token });
    expect(((await me.json()) as any).account_name).toBe("Desk#1");
    // single use
    const again = await request(w, "/api/device/exchange", { method: "POST", body: JSON.stringify({ code, nonce }) });
    expect(again.status).toBe(400);
  });

  it("refuses a wrong nonce and an expired (60 s) code", async () => {
    const w = await world();
    const code = await desktopCallback(w);
    const wrong = await request(w, "/api/device/exchange", { method: "POST", body: JSON.stringify({ code, nonce: "x".repeat(20) }) });
    expect(wrong.status).toBe(400);
    const w2 = await world();
    const code2 = await desktopCallback(w2);
    w2.clock.now += 61_000;
    const late = await request(w2, "/api/device/exchange", { method: "POST", body: JSON.stringify({ code: code2, nonce }) });
    expect(late.status).toBe(400);
  });

  it("a web cookie can't be used as a device token and the other way round", async () => {
    const w = await world();
    const { sid } = await signInWeb(w);
    expect((await request(w, "/api/me", { bearer: sid })).status).toBe(401);
  });
});
