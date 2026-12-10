#!/usr/bin/env node
// The Adaptive Filtering data pack (data/adaptive/pack.json; its own license, see data/adaptive/LICENSE).
//   check    the pack is well formed, and its version is newer than `--base <ref>`'s when its content changed
//   build    publish it for the website: cloud/public/data/adaptive/pack.json + latest.json
//            (version, sha256, size, signature). Signed when TAURI_SIGNING_PRIVATE_KEY is set
//            (the deploy job); unsigned otherwise, and the app ignores an unsigned pack.
//   bump     set the pack's version to today's (YYYY.MM.DD-N), after you edited it
// The app checks the checksum and the signature (the same key that signs app updates) before it
// uses a downloaded pack, and falls back to the one built into it. See docs/adaptive-filtering/07-data-packs.md.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const path = (p) => fileURLToPath(new URL(p, root));
const PACK = "data/adaptive/pack.json";
const OUT = "cloud/public/data/adaptive";
const VERSION = /^(\d{4})\.(\d{2})\.(\d{2})-(\d+)$/;
const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };

function problemsOf(text) {
  const out = [];
  let p;
  try { p = JSON.parse(text); } catch (e) { return [`not valid JSON: ${e.message}`]; }
  const need = ["format", "version", "game", "texts", "level", "intensity", "strictness_names", "strength_names", "defenses", "defence_classes", "weapon_classes", "never_touch", "guards", "classes", "ascendancies", "log"];
  for (const k of need) if (!(k in p)) out.push(`"${k}" is missing`);
  if (out.length) return out;
  if (p.format !== 1) out.push("format must be 1 (a new format needs a new app)");
  if (!VERSION.test(p.version)) out.push('version must look like "2026.12.10-1"');
  if (p.strictness_names.length !== 7) out.push("strictness_names needs 7 names");
  if (p.intensity.names?.length !== 5) out.push("intensity.names needs 5 names");
  if (!p.texts.reload_path) out.push("texts.reload_path is missing");
  for (const [name, a] of Object.entries(p.ascendancies)) if (!p.classes[a.class]) out.push(`ascendancy "${name}" names an unknown class "${a.class}"`);
  for (const [name, c] of Object.entries(p.classes)) {
    for (const a of c.attrs ?? []) if (!p.defenses[a]) out.push(`class "${name}" uses an unknown attribute "${a}"`);
    for (const w of c.weapons ?? []) if (!p.weapon_classes.includes(w)) out.push(`class "${name}" lists "${w}", which isn't in weapon_classes`);
  }
  // Nothing that must always show may be something the layer is allowed to touch.
  for (const n of p.never_touch) if (p.defence_classes.includes(n) || p.weapon_classes.includes(n)) out.push(`"${n}" is in never_touch and in a class list the layer may touch`);
  return out;
}

const [cmd = "check", ...args] = process.argv.slice(2);
const text = readFileSync(path(PACK), "utf8");
const problems = problemsOf(text);
if (problems.length) die(`${PACK}:\n  ${problems.join("\n  ")}`);
const pack = JSON.parse(text);

if (cmd === "check") {
  const base = args.includes("--base") ? args[args.indexOf("--base") + 1] : "";
  if (base) {
    let before = "";
    try { before = execFileSync("git", ["show", `${base}:${PACK}`], { cwd: path("."), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { /* new file */ }
    if (before && before !== text && JSON.parse(before).version === pack.version) die(`${PACK} changed but its version is still ${pack.version}: run "node scripts/adaptive-pack.mjs bump" and add a [Data] line to the changelog.`);
  }
  console.log(`Adaptive data pack OK: version ${pack.version}, ${Object.keys(pack.classes).length} classes, ${Object.keys(pack.ascendancies).length} ascendancy names.`);
} else if (cmd === "bump") {
  const today = new Date().toISOString().slice(0, 10).replaceAll("-", ".");
  const m = VERSION.exec(pack.version);
  const n = m && `${m[1]}.${m[2]}.${m[3]}` === today ? Number(m[4]) + 1 : 1;
  const next = `${today}-${n}`;
  writeFileSync(path(PACK), text.replace(`"version": "${pack.version}"`, `"version": "${next}"`));
  console.log(`Version ${pack.version} -> ${next}. Add a [Data] entry under "## Unreleased" in docs/CHANGELOG.md.`);
} else if (cmd === "build") {
  mkdirSync(path(OUT), { recursive: true });
  const file = path(`${OUT}/pack.json`);
  writeFileSync(file, text);
  let signature = "";
  if (process.env.TAURI_SIGNING_PRIVATE_KEY) {
    // The same tool and key that sign app updates. The key comes from the environment only.
    execFileSync("npx", ["--yes", "@tauri-apps/cli@2", "signer", "sign", file], { cwd: path("."), stdio: ["ignore", "ignore", "inherit"], env: process.env });
    signature = readFileSync(`${file}.sig`, "utf8").trim();
    rmSync(`${file}.sig`);
  }
  const latest = { format: pack.format, version: pack.version, sha256: createHash("sha256").update(text).digest("hex"), size: Buffer.byteLength(text), url: "/data/adaptive/pack.json", signature };
  writeFileSync(path(`${OUT}/latest.json`), `${JSON.stringify(latest, null, 2)}\n`);
  console.log(`Adaptive data pack ${pack.version} published to ${OUT} (${signature ? "signed" : "NOT signed: the app will keep its built-in pack"}).`);
} else {
  die("Usage: node scripts/adaptive-pack.mjs check [--base <ref>] | build | bump");
}
