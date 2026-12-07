// The footer line on pages outside the React app (the editor): when the website and the desktop
// app last changed. Same as UpdatesLine in web/src/components/site-shell.tsx.
(() => {
  const box = document.getElementById("foot-updates");
  if (!box) return;
  const day = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const link = (href, text) => { const a = document.createElement("a"); a.href = href; a.textContent = text; return a; };
  fetch("/api/updates").then((r) => (r.ok ? r.json() : null)).then((u) => {
    if (!u) return;
    const parts = [];
    if (u.site) parts.push(link("https://github.com/mohamedmoheyeldin/poe2-filters/commits/", `Website updated ${day(u.site.updatedAt)}`));
    if (u.app) parts.push(link(u.app.url, `Desktop app v${u.app.version}${u.app.publishedAt ? `, ${day(u.app.publishedAt)}` : ""}`));
    parts.forEach((p, i) => { if (i) box.append(" · "); box.append(p); });
  }).catch(() => {});
})();
