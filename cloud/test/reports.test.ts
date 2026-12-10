import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { REPORTS_PER_IP_DAY } from "../src/reports";
import { request, world } from "./helpers";

/** POST /api/report: reports and feedback from /report. */
const good = { kind: "bug", title: "Reload Alert shows in the wrong corner", happened: "It shows top left, I chose bottom right.", expected: "Bottom right.", app: "Beta V6", contact: "me@example.com" };
const send = (w: Awaited<ReturnType<typeof world>>, body: unknown, ip = "203.0.113.7") =>
  request(w, "/api/report", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify(body) });

describe("reports", () => {
  beforeEach(async () => { await (env as { DB: D1Database }).DB.prepare("DELETE FROM site_reports").run(); });

  it("stores a report and answers with its id", async () => {
    const w = await world();
    const res = await send(w, good);
    expect(res.status).toBe(200);
    const out = (await res.json()) as { ok: boolean; id: string; issue: string | null };
    expect(out.ok).toBe(true);
    expect(out.id).toMatch(/^rpt_[a-z0-9]{12}$/);
    expect(out.issue).toBeNull();
    const row = await w.env.DB.prepare("SELECT kind, title, body, contact, ip FROM site_reports WHERE id = ?").bind(out.id).first<Record<string, string>>();
    expect(row?.kind).toBe("bug");
    expect(row?.body).toContain("It shows top left");
    expect(row?.body).toContain("**App version:** Beta V6");
    // The contact address is kept apart from the text that can become a public issue.
    expect(row?.contact).toBe("me@example.com");
    expect(row?.body).not.toContain("me@example.com");
    // Never the address itself.
    expect(row?.ip).not.toContain("203.0.113.7");
  });

  it("refuses what isn't a real report", async () => {
    const w = await world();
    expect((await send(w, { ...good, kind: "spam" })).status).toBe(400);
    expect((await send(w, { ...good, title: "hi" })).status).toBe(400);
    expect((await send(w, { kind: "bug", title: "A long enough title", details: "only app details" })).status).toBe(400);
    expect((await send(w, { ...good, happened: "x".repeat(50_000) })).status).toBe(413);
    expect((await request(w, "/api/report", { method: "POST", body: "not json" })).status).toBe(400);
    const n = await w.env.DB.prepare("SELECT COUNT(*) AS n FROM site_reports").first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it("drops what fills in the hidden field, without saying so", async () => {
    const w = await world();
    const res = await send(w, { ...good, website: "https://spam.example" });
    expect(res.status).toBe(200);
    const n = await w.env.DB.prepare("SELECT COUNT(*) AS n FROM site_reports").first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it("limits reports per connection per day", async () => {
    const w = await world();
    for (let i = 0; i < REPORTS_PER_IP_DAY; i++) expect((await send(w, good)).status).toBe(200);
    expect((await send(w, good)).status).toBe(429);
    // Another connection is not affected.
    expect((await send(w, good, "203.0.113.8")).status).toBe(200);
  });

  it("can't ping people or break out of the details block in an issue", async () => {
    const w = await world();
    const res = await send(w, { ...good, title: "Hello @someone please look", details: "```\n@admin\n```" });
    const { id } = (await res.json()) as { id: string };
    const row = await w.env.DB.prepare("SELECT title, body FROM site_reports WHERE id = ?").bind(id).first<Record<string, string>>();
    expect(row?.title).not.toMatch(/@someone/);
    expect(row?.body).not.toMatch(/@admin/);
    expect(row?.body.match(/```/g)?.length).toBe(2);
  });
});
