// Writes the pre-built pages and the files that go with them (see src/prerender.ts for the why):
//   public/app/pages/*.html, public/app/data/site.json, public/_redirects, public/_headers
// Run by scripts/build-editor.mjs after the React build ("build" in wrangler.jsonc), so every
// `wrangler dev` and `wrangler deploy` has them. `--check` only verifies that the committed
// _redirects and _headers and wrangler.jsonc's run_worker_first are up to date (CI).
import { build } from "esbuild";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const check = process.argv.includes("--check");
const out = join(tmpdir(), `p2f-prerender-${process.pid}.mjs`);
await build({ entryPoints: ["src/prerender.ts"], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "warning" });
// Pages are made as if PoE2 1.0 were out, so the new classes' filter pages exist ahead of launch (shared/lists.ts).
globalThis.P2F_FORCE_1_0 = true;
const plan = await import(pathToFileURL(out).href);
rmSync(out, { force: true });

// wrangler.jsonc is JSON with comments: strip them (no string in it holds "//" except URLs, which follow a quote and colon).
const wranglerText = readFileSync("wrangler.jsonc", "utf8");
const withoutComment = (line) => {
  if (line.trimStart().startsWith("//")) return "";
  // A comment at the end of a line: "//" after a comma, bracket or space, with no quote after it.
  for (let at = line.indexOf("//", 1); at > 0; at = line.indexOf("//", at + 1)) {
    if (/[,{[\s]/.test(line[at - 1]) && !line.includes('"', at)) return line.slice(0, at);
  }
  return line;
};
const wrangler = JSON.parse(wranglerText.split("\n").map(withoutComment).join("\n").replace(/,(\s*[}\]])/g, "$1"));
const vars = wrangler.vars ?? {};

const problems = [];
const listed = new Set(wrangler.assets?.run_worker_first ?? []);
for (const p of plan.workerFirst()) if (!listed.has(p)) problems.push(`wrangler.jsonc: add "${p}" to assets.run_worker_first`);
const files = { "public/_redirects": plan.redirectsFile(), "public/_headers": plan.headersFile(vars) };
for (const [path, text] of Object.entries(files)) {
  if (check) { if (!existsSync(path) || readFileSync(path, "utf8") !== text) problems.push(`${path} is out of date: run "node scripts/prerender.mjs" in cloud/ and commit it`); }
  else writeFileSync(path, text);
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
if (check) { console.log("Pre-built page settings are up to date."); process.exit(0); }

const shells = { app: "public/app/index.html", editor: "public/editor.html" };
if (!existsSync(shells.app)) {
  // Without the React build there's nothing to pre-build: take the rewrites out so the Worker answers.
  writeFileSync("public/_redirects", "# The React pages aren't built (npm ci in web/): no pre-built pages.\n");
  console.warn("public/app/index.html is missing: pages not pre-built");
  process.exit(0);
}
rmSync("public/app/pages", { recursive: true, force: true });
mkdirSync("public/app/pages/f", { recursive: true });
mkdirSync("public/app/data", { recursive: true });
const pages = [...plan.prebuiltPages(), ...plan.filterPages()];
const preloads = pagePreloads();
for (const page of pages) {
  let html = plan.renderPage(readFileSync(shells[page.shell], "utf8"), page, vars);
  const links = page.shell === "app" ? preloads(page.route) : "";
  if (links) html = html.replace("</head>", `${links}\n  </head>`);
  writeFileSync(`public/app/pages/${page.name}.html`, html);
}

/**
 * The React app loads each page's code only after its main script has run (lazy routes in
 * web/src/main.tsx), so the page's text waited on two downloads in a row. A pre-built page knows
 * which page it is: it names that page's own files up front, and the browser fetches them in
 * parallel with the main script. Reads Vite's manifest; without one, pages get no extra links.
 */
function pagePreloads() {
  const file = "public/app/.vite/manifest.json";
  if (!existsSync(file)) return () => "";
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const entry = Object.values(manifest).find((c) => c.isEntry);
  // Already loaded or preloaded by the shell itself.
  const have = new Set();
  const walk = (key, into) => {
    const c = manifest[key];
    if (!c || into.has(c.file)) return;
    into.add(c.file);
    for (const k of c.imports ?? []) walk(k, into);
  };
  if (entry) walk(Object.keys(manifest).find((k) => manifest[k] === entry), have);
  return (route) => {
    // "/de/desktop" -> desktop, "/f/<id>" -> filter, "/" -> home (the router in web/src/main.tsx).
    const base = route.replace(/^\/(?:pt|es|de|ru|ko)(?=\/|$)/, "") || "/";
    let name = base.slice(1).replaceAll("/", "-");
    if (base === "/") name = "home";
    else if (base.startsWith("/f/")) name = "filter";
    const key = `src/pages/${name}.tsx`;
    if (!manifest[key]) return "";
    const need = new Set();
    walk(key, need);
    return [...need].filter((f) => !have.has(f)).map((f) => `  <link rel="modulepreload" crossorigin href="/app/${f}">`).join("\n");
  };
}

// The newest desktop app release, for the download buttons and the footer. If GitHub can't be
// reached the file says so (download: null) and the pages ask the API as before.
const repo = "mohamedmoheyeldin/poe2filters.com";
let release = null;
if (!process.env.PRERENDER_OFFLINE) {
  const ask = (token) => fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "poe2filters-build", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(8000),
  });
  try {
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    let res = await ask(token);
    // The repository is public: a token GitHub doesn't accept shouldn't stop the lookup.
    if (res.status === 401 && token) res = await ask(null);
    if (res.ok) release = await res.json();
    else console.warn(`GitHub answered ${res.status}: app release left out of site.json`);
  } catch (e) {
    console.warn(`GitHub not reached (${e.message}): app release left out of site.json`);
  }
}
writeFileSync("public/app/data/filter-pages.json", JSON.stringify(plan.filterIndex()));
writeFileSync("public/app/data/site.json", JSON.stringify(plan.siteInfo(vars, new Date().toISOString(), release, repo)));
console.log(`Pre-built ${pages.length} pages (${plan.filterPages().length} of them filter pages).`);
