// The footer line on pages outside the React app (the editor): the release name (Beta V1, in the
// HTML) and when the website and the desktop app last changed. Same as UpdatesLine in web/src/components/site-shell.tsx.
(() => {
  const box = document.getElementById("foot-updates");
  if (!box) return;
  const day = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const link = (href, text) => { const a = document.createElement("a"); a.href = href; a.textContent = text; return a; };
  // From the file written when the site is built (no Worker request); the API if it isn't there.
  const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  get("/app/data/site.json").then((s) => (s && s.updates && s.updates.app ? s.updates : get("/api/updates"))).then((u) => {
    if (!u) return;
    const parts = [];
    if (u.site) parts.push(link("https://github.com/mohamedmoheyeldin/poe2filters.com/commits/", `Website updated ${day(u.site.updatedAt)}`));
    if (u.app) { const a = link(u.app.url, u.app.publishedAt ? `Desktop app updated ${day(u.app.publishedAt)}` : "Desktop app"); a.title = `Build ${u.app.version}`; parts.push(a); }
    // The "Beta V1" badge is already in the HTML; the dates follow it.
    parts.forEach((p) => { box.append(" · "); box.append(p); });
  }).catch(() => {});
})();
