import { describe, expect, it } from "vitest";
import { changelogFeed } from "../src/changelog-feed";
import { CHANGELOG } from "../src/shared/changelog-data";
import { APP_RELEASES } from "../src/shared/app-releases";

describe("the changelog feed", () => {
  it("lists every release once, newest first, with a link to its place on /changelog", async () => {
    const res = changelogFeed({ PUBLIC_ORIGIN: "https://poe2filters.com" }, "http://localhost");
    expect(res.headers.get("content-type")).toContain("application/atom+xml");
    const xml = await res.text();
    expect(xml.match(/<entry>/g)?.length).toBe(Math.min(CHANGELOG.length, 20));
    const first = CHANGELOG[0]!;
    expect(xml.indexOf(`<title>${first.name}</title>`)).toBeGreaterThan(0);
    expect(xml).toContain(`https://poe2filters.com/changelog#${first.id}`);
    // Text is escaped twice inside <content type="html">: no raw tag may break the XML.
    expect(xml).not.toMatch(/<content type="html">[^<]*<(?!\/content>)/);
  });

  it("feeds the app's What's new page from the same changelog", () => {
    expect(APP_RELEASES.length).toBeGreaterThan(0);
    for (const r of APP_RELEASES) expect(CHANGELOG.some((c) => c.name === r.name && c.build === r.build)).toBe(true);
  });
});

import { request, world } from "./helpers";

describe("addresses around Adaptive Filtering", () => {
  it("sends the feature's earlier addresses to /adaptive, in every language", async () => {
    const w = await world();
    for (const [from, to] of [["/lootsync", "/adaptive"], ["/auto-strictness", "/adaptive"], ["/de/lootsync", "/de/adaptive"], ["/ko/auto-strictness/", "/ko/adaptive"]] as const) {
      const res = await request(w, from, { redirect: "manual" });
      expect(res.status, from).toBe(301);
      expect(new URL(res.headers.get("location")!).pathname, from).toBe(to);
    }
  });

  it("serves the feed and sends /licensing to the licenses", async () => {
    const w = await world();
    const feed = await request(w, "/changelog.xml");
    expect(feed.status).toBe(200);
    expect(await feed.text()).toContain("<feed xmlns=\"http://www.w3.org/2005/Atom\">");
    const lic = await request(w, "/licensing", { redirect: "manual" });
    expect(lic.status).toBe(302);
    expect(lic.headers.get("location")).toContain("LICENSING.md");
  });
});
