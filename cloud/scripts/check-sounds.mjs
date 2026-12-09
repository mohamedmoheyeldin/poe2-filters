// Checks that every file our sound library names (src/filter/sound-library.ts) is in public/sounds,
// with a zip per pack. Run in CI; "python3 design/sounds/make-sounds.py" makes the files.
import { build } from "esbuild";
import { existsSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const out = join(tmpdir(), `p2f-sounds-${process.pid}.mjs`);
await build({ entryPoints: ["src/filter/sound-library.ts"], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "warning" });
const lib = await import(pathToFileURL(out).href);
rmSync(out, { force: true });
const missing = [];
for (const p of lib.SOUND_LIBRARY) {
  for (const f of [...lib.libraryFiles(p.id), `p2f-${p.id}-sounds.zip`]) {
    const path = join("public", "sounds", f);
    if (!existsSync(path) || statSync(path).size < 2000) missing.push(f);
  }
}
if (missing.length) { console.error(`Missing sound files: ${missing.join(", ")}\nRun: python3 design/sounds/make-sounds.py`); process.exit(1); }
console.log(`Sound library: ${lib.SOUND_LIBRARY.length} packs, all files present.`);
