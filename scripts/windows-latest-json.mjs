#!/usr/bin/env node
// Adds the Windows installers to the release's latest.json (the file the app's updater reads).
// The release workflow runs this after the installers are code-signed and signed again for the
// updater, because code signing changes the files and so their updater signatures.
//
//   node scripts/windows-latest-json.mjs <latest.json> <assets.json> <installers dir>
//
// assets.json maps each release file name to its download URL.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [latestPath, assetsPath, dir] = process.argv.slice(2);
if (!latestPath || !assetsPath || !dir) {
  console.error("usage: windows-latest-json.mjs <latest.json> <assets.json> <installers dir>");
  process.exit(2);
}

const latest = JSON.parse(readFileSync(latestPath, "utf8"));
const assets = JSON.parse(readFileSync(assetsPath, "utf8"));
const files = readdirSync(dir);

function entry(suffix) {
  const name = files.find((f) => f.endsWith(suffix));
  if (!name) throw new Error(`No Windows installer ending in ${suffix} in ${dir}`);
  if (!files.includes(`${name}.sig`)) throw new Error(`No updater signature for ${name}`);
  const url = assets[name];
  if (!url) throw new Error(`${name} isn't attached to the release`);
  return { signature: readFileSync(join(dir, `${name}.sig`), "utf8").trim(), url };
}

const nsis = entry("-setup.exe");
const msi = entry(".msi");
latest.platforms ??= {};
// The plain key is what the app asks for; the release workflow prefers the NSIS installer.
latest.platforms["windows-x86_64"] = nsis;
latest.platforms["windows-x86_64-nsis"] = nsis;
latest.platforms["windows-x86_64-msi"] = msi;

writeFileSync(latestPath, JSON.stringify(latest, null, 2) + "\n");
console.log(`latest.json: Windows entries set for version ${latest.version}`);
