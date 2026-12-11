// Builds the browser code before `wrangler dev` / `wrangler deploy` ("build" in wrangler.jsonc):
//   - src/editor -> public/editor.js (esbuild), and the tab bar + filter card into public/editor.html
//   - ../web (React + Untitled UI) -> public/app/ (Vite), when its packages are installed
//   - the pre-built pages (scripts/prerender.mjs): plain HTML served without the Worker
import { build } from "esbuild";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync, execSync } from "node:child_process";

await build({
  entryPoints: ["src/editor/main.ts"],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  outfile: "public/editor.js",
  legalComments: "none",
  logLevel: "warning",
});

// The tab bar and filter card, written into the page so it has its final height on the first paint.
await build({ entryPoints: ["src/editor/shell-html.ts"], bundle: true, format: "esm", platform: "node", outfile: "node_modules/.cache/shell-html.mjs", logLevel: "warning" });
const { fillShell } = await import(pathToFileURL(resolve("node_modules/.cache/shell-html.mjs")).href + `?t=${Date.now()}`);
const editorHtml = readFileSync("public/editor.html", "utf8");
const filled = fillShell(editorHtml);
if (filled !== editorHtml) writeFileSync("public/editor.html", filled);

if (existsSync("../web/node_modules/.bin") && !process.env.SKIP_WEB_BUILD) {
  execSync("npx vite build --logLevel warn", { cwd: "../web", stdio: "inherit" });
} else {
  console.warn("web/ not installed (npm ci in web/): React pages not rebuilt");
}

// The Adaptive Filtering data pack the desktop app downloads (signed in the deploy job).
// Sub-scripts run with the same Node that runs this one, not whichever "node" is first on PATH.
execFileSync(process.execPath, ["../scripts/adaptive-pack.mjs", "build"], { stdio: "inherit" });

execFileSync(process.execPath, ["scripts/prerender.mjs"], { stdio: "inherit" });
