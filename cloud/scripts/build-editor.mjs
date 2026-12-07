// Bundles the browser editor (src/editor) into public/editor.js. Run by wrangler before
// `wrangler dev` and `wrangler deploy` (see "build" in wrangler.jsonc).
import { build } from "esbuild";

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
