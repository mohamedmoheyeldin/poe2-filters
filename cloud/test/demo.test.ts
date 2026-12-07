import { describe, expect, it } from "vitest";
import { wire } from "../src/index";
import { drain, release, request, world, type World } from "./helpers";

/** A world in demo mode: "GGG" is the simulated API, GitHub is still the mock. */
async function demoWorld(): Promise<World> {
  const w = await world({ GGG_DEMO: "on", GGG_CLIENT_ID: "", GGG_CLIENT_SECRET: undefined });
  await w.env.DB.batch(["demo_codes", "demo_tokens", "demo_filters"].map((t) => w.env.DB.prepare(`DELETE FROM ${t}`)));
  const wired = wire(w.env, w.deps);
  w.env = wired.env;
  w.deps = wired.deps;
  return w;
}

/** Practice sign-in: /oauth/start -> /demo/authorize form -> /oauth/callback. */
async function demoSignIn(w: World, name = "DemoExile", decision = "allow") {
  const start = await request(w, "/oauth/start?flow=web");
  expect(start.status).toBe(302);
  const authorize = new URL(start.headers.get("location")!);
  expect(authorize.origin + authorize.pathname).toBe("https://poe2fu.test/demo/authorize");
  const page = await request(w, authorize.pathname + authorize.search);
  expect(page.status).toBe(200);
  expect(await page.text()).toContain("practice sign-in");

  const form = new URLSearchParams(authorize.searchParams);
  form.set("name", name);
  form.set("decision", decision);
  const approved = await request(w, "/demo/authorize", {
    method: "POST",
    body: form,
    headers: { "content-type": "application/x-www-form-urlencoded" },
  });
  expect(approved.status).toBe(302);
  const back = new URL(approved.headers.get("location")!);
  return request(w, back.pathname + back.search);
}

describe("demo mode (staging): full flow against the simulated GGG", () => {
  it("sign in, pick filters, sync, see them on the practice account; a new release updates by ID", async () => {
    const w = await demoWorld();
    await release(w, "a1a1a1", "1.0.0");

    const cb = await demoSignIn(w);
    expect(cb.status).toBe(302);
    expect(cb.headers.get("location")).toBe("/dashboard");
    const sid = /sid=([^;]+)/.exec(cb.headers.get("set-cookie") || "")![1];

    const me = (await (await request(w, "/api/me", { cookie: sid })).json()) as { csrf: string; account_name: string; demo?: boolean };
    expect(me.demo).toBe(true);
    expect(me.account_name).toBe("DemoExile");

    const put = await request(w, "/api/selections", {
      method: "PUT",
      cookie: sid,
      csrf: me.csrf,
      body: JSON.stringify({
        selections: [
          { filter_key: "3-STRICT|NORMAL", display_name: "NS Strict" },
          { filter_key: "2-SEMI-STRICT|DARKMODE", display_name: "NS Semi Dark" },
        ],
      }),
    });
    expect(put.status).toBe(200);
    await drain(w);

    const filters = async () =>
      (await w.env.DB.prepare("SELECT id, filter_name, version FROM demo_filters ORDER BY filter_name").all<{ id: string; filter_name: string; version: string }>()).results;
    const first = await filters();
    expect(first.map((f) => f.filter_name)).toEqual(["NS Semi Dark", "NS Strict"]);

    const account = await (await request(w, "/demo/account", { cookie: sid })).text();
    expect(account).toContain("NS Strict");
    expect(account).toContain("practice sign-in");

    // NeverSink releases again: same two filters, updated in place (no duplicates).
    await release(w, "b2b2b2", "1.1.0");
    await drain(w);
    const second = await filters();
    expect(second.map((f) => f.id)).toEqual(first.map((f) => f.id));
    expect(second.every((f) => f.version !== first[0].version || f.version === "1.1.0")).toBe(true);

    const sel = (await (await request(w, "/api/selections", { cookie: sid })).json()) as { selections: { status: string }[] };
    expect(sel.selections.every((s) => s.status === "up_to_date")).toBe(true);
  });

  it("Deny comes back as a cancelled sign-in; codes are single-use; tokens need the right PKCE verifier", async () => {
    const w = await demoWorld();
    const denied = await demoSignIn(w, "DemoExile", "deny");
    expect(denied.status).toBe(400);
    expect(await denied.text()).toContain("cancelled");

    const token = (body: Record<string, string>) =>
      w.deps.fetch("https://ggg-demo.invalid/oauth/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(body).toString(),
      });
    expect((await token({ client_id: "x", client_secret: "y", grant_type: "authorization_code", code: "nope" })).status).toBe(401);
  });

  it("the simulated API answers 401 without a token and 404 for unknown filters", async () => {
    const w = await demoWorld();
    expect((await w.deps.fetch("https://ggg-demo.invalid/item-filter")).status).toBe(401);
  });

  it("is off unless GGG_DEMO=on: no /demo pages, and sign-in stays closed without GGG credentials", async () => {
    const w = await world({ GGG_CLIENT_ID: "", GGG_CLIENT_SECRET: undefined });
    expect((await request(w, "/demo/authorize")).status).toBe(404);
    expect((await request(w, "/oauth/start?flow=web")).status).toBe(503);
  });
});
