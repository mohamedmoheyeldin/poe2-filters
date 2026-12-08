import { describe, expect, it } from "vitest";
import { codeHash } from "../src/util/beta";
import { release, request, world } from "./helpers";

const ADMIN = "P2F-AB12C-DE34F-GH56J-KM78N-PQ90R-ST12V";
const OTHER = "P2F-ZZZZZ-YYYYY-XXXXX-WWWWW-VVVVV-TTTTT";

async function setup() {
  const w = await world({
    BETA_GATE: "off",
    BETA_TESTERS: `owner:${await codeHash(ADMIN)},friend:${await codeHash(OTHER)}`,
    ADMIN_TESTERS: "owner",
  });
  const pass = async (code: string) => {
    const res = await request(w, "/beta", { method: "POST", body: new URLSearchParams({ code, next: "/admin" }), headers: { "content-type": "application/x-www-form-urlencoded" } });
    expect(res.headers.get("location")).toBe("/admin");
    return res.headers.get("set-cookie")!.split(";")[0];
  };
  return { w, admin: await pass(ADMIN), friend: await pass(OTHER) };
}
const j = async (r: Response) => (await r.json()) as any;

describe("admin panel API", () => {
  it("is for admin testers only, and /beta works with the gate off", async () => {
    const { w, admin, friend } = await setup();
    expect((await request(w, "/api/admin/overview")).status).toBe(403);
    expect((await request(w, "/api/admin/overview", { headers: { cookie: friend } })).status).toBe(403);
    const ok = await request(w, "/api/admin/overview", { headers: { cookie: admin } });
    expect(ok.status).toBe(200);
    const body = await j(ok);
    expect(body.admin).toBe("owner");
    expect(body.sources.map((s: any) => s.id)).toEqual(["neversink"]);
  });

  it("refuses changes from another site", async () => {
    const { w, admin } = await setup();
    const res = await request(w, "/api/admin/sources/neversink", { method: "PATCH", headers: { cookie: admin, origin: "https://evil.example" }, body: JSON.stringify({ status: "paused" }) });
    expect(res.status).toBe(403);
  });

  it("logs NeverSink imports and respects pause", async () => {
    const { w, admin } = await setup();
    await release(w, "a".repeat(40), "0.10.4");
    const hist = await j(await request(w, "/api/admin/sources/neversink/imports", { headers: { cookie: admin } }));
    expect(hist.imports[0]).toMatchObject({ result: "updated", version: "a".repeat(10) });
    expect((await request(w, "/api/admin/sources/neversink", { method: "PATCH", headers: { cookie: admin }, body: JSON.stringify({ status: "paused" }) })).status).toBe(200);
    await release(w, "b".repeat(40), "0.10.5");
    const after = await j(await request(w, "/api/admin/sources/neversink/imports", { headers: { cookie: admin } }));
    expect(after.imports).toHaveLength(1); // paused: the new release wasn't picked up
  });

  it("adds a URL source, validates it, and deletes it", async () => {
    const { w, admin } = await setup();
    const bad = await request(w, "/api/admin/sources", { method: "POST", headers: { cookie: admin }, body: JSON.stringify({ name: "X", author: "Y", location: "http://plain.example/f.filter", credit: "c", permission: "p" }) });
    expect(bad.status).toBe(400);
    const res = await request(w, "/api/admin/sources", { method: "POST", headers: { cookie: admin }, body: JSON.stringify({ name: "Cool filter", author: "Someone", location: "https://example.com/f.filter", credit: "By Someone", permission: "MIT" }) });
    expect(res.status).toBe(201);
    const { id } = await j(res);
    // The test world refuses outbound requests to unknown hosts: the import is logged as failed.
    expect((await j(await request(w, `/api/admin/sources/${id}/run`, { method: "POST", headers: { cookie: admin } }))).result).toBe("failed");
    const hist = await j(await request(w, `/api/admin/sources/${id}/imports`, { headers: { cookie: admin } }));
    expect(hist.imports[0].result).toBe("failed");
    expect((await request(w, `/api/admin/sources/${id}`, { method: "DELETE", headers: { cookie: admin } })).status).toBe(200);
    expect((await request(w, "/api/admin/sources/neversink", { method: "DELETE", headers: { cookie: admin } })).status).toBe(400);
  });
});
