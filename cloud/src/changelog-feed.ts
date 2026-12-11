/**
 * /changelog.xml: the changelog as an Atom feed, one entry per release, newest first. Built from
 * the same data as the /changelog page (docs/CHANGELOG.md through scripts/changelog.mjs), so
 * there is one changelog and nothing to keep in step by hand.
 */
import { CHANGELOG } from "./shared/changelog-data";
import type { Env } from "./types";

const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** How many releases the feed carries. */
export const FEED_RELEASES = 20;

export function changelogFeed(env: Pick<Env, "PUBLIC_ORIGIN">, reqOrigin: string): Response {
  const origin = (env.PUBLIC_ORIGIN || reqOrigin).replace(/\/$/, "");
  const page = `${origin}/changelog`;
  const releases = CHANGELOG.slice(0, FEED_RELEASES);
  const stamp = (date: string) => `${date}T12:00:00Z`;
  const entries = releases.map((r) => {
    const body = [
      `<p>${esc(r.summary)}</p>`,
      ...r.groups.map((g) => `<h3>${esc(g.name)}</h3><ul>${g.items.map((i) => `<li>${esc(`${i.tags.length ? `[${i.tags.join(", ")}] ` : ""}${i.text}`)}</li>`).join("")}</ul>`),
      r.note ? `<p>${esc(r.note)}</p>` : "",
    ].join("");
    return [
      "  <entry>",
      `    <title>${esc(r.name)}</title>`,
      `    <id>${esc(`${page}#${r.id}`)}</id>`,
      `    <link rel="alternate" type="text/html" href="${esc(`${page}#${r.id}`)}"/>`,
      `    <updated>${stamp(r.date)}</updated>`,
      `    <summary>${esc(r.summary)}</summary>`,
      `    <content type="html">${esc(body)}</content>`,
      "  </entry>",
    ].join("\n");
  });
  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<feed xmlns="http://www.w3.org/2005/Atom">`,
    `  <title>PoE2 Filters: what's new</title>`,
    `  <subtitle>Every release of the website, the desktop app, the filters and the Adaptive Filtering data.</subtitle>`,
    `  <id>${esc(page)}</id>`,
    `  <link rel="self" type="application/atom+xml" href="${esc(`${origin}/changelog.xml`)}"/>`,
    `  <link rel="alternate" type="text/html" href="${esc(page)}"/>`,
    `  <updated>${stamp(releases[0]?.date ?? "2026-12-10")}</updated>`,
    `  <author><name>Mohamed Moheyeldin</name><uri>${esc(origin)}</uri></author>`,
    ...entries,
    `</feed>`,
    "",
  ].join("\n");
  return new Response(xml, { headers: { "content-type": "application/atom+xml; charset=utf-8", "cache-control": "public, max-age=900" } });
}
