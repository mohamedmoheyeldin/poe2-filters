// Builds the browser code before `wrangler dev` / `wrangler deploy` ("build" in wrangler.jsonc):
//   - src/editor -> public/editor.js (esbuild)
//   - ../web (React + Untitled UI) -> public/app/ (Vite), when its packages are installed
//   - the pre-built pages (scripts/prerender.mjs): plain HTML served without the Worker
import { build } from "esbuild";
import { existsSync } from "node:fs";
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

if (existsSync("../web/node_modules/.bin") && !process.env.SKIP_WEB_BUILD) {
  execSync("npx vite build --logLevel warn", { cwd: "../web", stdio: "inherit" });
} else {
  console.warn("web/ not installed (npm ci in web/): React pages not rebuilt");
}

// The Adaptive Filtering data pack the desktop app downloads (signed in the deploy job).
// Sub-scripts run with the same Node that runs this one, not whichever "node" is first on PATH.
execFileSync(process.execPath, ["../scripts/adaptive-pack.mjs", "build"], { stdio: "inherit" });

execFileSync(process.execPath, ["scripts/prerender.mjs"], { stdio: "inherit" });
