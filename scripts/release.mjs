#!/usr/bin/env node
// Cut a release from the changelog's "## Unreleased" section.
//   node scripts/release.mjs "Beta V6" 0.8.0 [--date 2026-12-10] [--site-only] [--dry-run]
// It
//   1. moves everything under "## Unreleased" into "## <name> - <date>" (with the app build),
//   2. sets the same name and build everywhere they are written (the app, its config, the website),
//   3. rebuilds the files made from the changelog,
//   4. lists every pull request merged since the last release tag and flags the ones that neither
//      touched the changelog nor said "no user-facing change",
//   5. says what happens next. It never commits, tags or pushes by itself (a merge into main
//      tags and publishes the app: .github/workflows/release-on-main.yml).
// --site-only: a website/filters/data release with no new app build (the app's version stays).
// --dry-run: change nothing, show what would happen.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FILE, outputs, parse } from "./changelog.mjs";

const root = new URL("../", import.meta.url);
const path = (p) => fileURLToPath(new URL(p, root));
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--date");
const [name, build] = positional;
const dry = flag("--dry-run");
const siteOnly = flag("--site-only");
const date = opt("--date") ?? new Date().toISOString().slice(0, 10);
const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };
const git = (...a) => execFileSync("git", a, { cwd: path("."), encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }).trim();

if (!name || (!siteOnly && !/^\d+\.\d+\.\d+$/.test(build ?? ""))) die('Usage: node scripts/release.mjs "<release name>" <build x.y.z> [--date YYYY-MM-DD] [--site-only] [--dry-run]');
if (/\d\.\d+\.\d/.test(name)) die("The release name is what players see (like \"Beta V6\"), not a build number.");
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) die("--date must be YYYY-MM-DD");

// ---- 1. the changelog ----
const text = readFileSync(path(FILE), "utf8");
const before = parse(text);
if (before.problems.length) die(`Fix ${FILE} first:\n  ${before.problems.join("\n  ")}`);
const unreleased = before.releases[0];
const count = unreleased.groups.reduce((n, g) => n + g.items.length, 0);
if (!count) die('Nothing is under "## Unreleased": there is nothing to release.');
if (!unreleased.summary) die('Write one summary line right under "## Unreleased" first: it becomes the release\'s headline.');
if (before.releases.some((r) => r.name === name)) die(`A release named "${name}" already exists.`);
const start = text.search(/^## Unreleased$/m); // the heading itself, not a mention of it in the comment above
const afterHead = start + "## Unreleased".length;
const next = text.indexOf("\n## ", afterHead);
const body = text.slice(afterHead, next).trim();
const released = `## Unreleased\n\n## ${name} - ${date}\n${siteOnly ? "" : `<!-- build: ${build} -->\n`}\n${body}\n`;
const newText = text.slice(0, start) + released + text.slice(next);
const after = parse(newText);
if (after.problems.length) die(`The new changelog would not parse:\n  ${after.problems.join("\n  ")}`);

// ---- 2. versions ----
const edits = [];
const edit = (file, re, to, what) => {
  const s = readFileSync(path(file), "utf8");
  if (!re.test(s)) die(`${file}: couldn't find ${what}`);
  edits.push([file, s.replace(re, to), what]);
};
edit("cloud/src/shared/version.ts", /export const SITE_VERSION = "[^"]+";/, `export const SITE_VERSION = "${name}";`, "SITE_VERSION");
if (!siteOnly) {
  edit("src-tauri/src/main.rs", /const RELEASE_NAME: &str = "[^"]+";/, `const RELEASE_NAME: &str = "${name}";`, "RELEASE_NAME");
  edit("src-tauri/tauri.conf.json", /"version": "\d+\.\d+\.\d+"/, `"version": "${build}"`, "the version");
  edit("src-tauri/Cargo.toml", /^version = "\d+\.\d+\.\d+"/m, `version = "${build}"`, "the package version");
  edit("src-tauri/Cargo.lock", /(name = "poe2-filter-updater"\nversion = ")\d+\.\d+\.\d+"/, `$1${build}"`, "the app's own entry");
}

// ---- 4. merged pull requests since the last release ----
let lastTag = "";
try { lastTag = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*"); } catch { /* no tag yet */ }
// Without tags in this clone, count from the day of the last release in the changelog.
const lastDate = before.releases.find((r) => r.date)?.date;
const since = lastTag ? [`${lastTag}..HEAD`] : lastDate ? [`--since=${lastDate}T00:00:00Z`, "HEAD"] : ["HEAD"];
const commits = git("log", "--first-parent", "--format=%H%x09%s", ...since).split("\n").filter(Boolean);
const prs = [];
for (const line of commits) {
  const [sha, subject] = line.split("\t");
  const m = /\(#(\d+)\)\s*$/.exec(subject) ?? /^Merge pull request #(\d+)/.exec(subject);
  if (!m) continue;
  let touched = false;
  try { touched = git("diff", "--name-only", `${sha}^1`, sha).split("\n").includes(FILE); } catch { /* first commit */ }
  const message = git("log", "-1", "--format=%B", sha);
  const exempt = /no user-facing change/i.test(message) || /^(Sync|Merge) .*main/i.test(subject) || /dependabot|^Bump /i.test(subject);
  prs.push({ pr: m[1], subject, ok: touched || exempt });
}
const missing = prs.filter((p) => !p.ok);

// ---- report ----
console.log(`${dry ? "Dry run: would release" : "Releasing"} "${name}"${siteOnly ? " (website only)" : ` (app build ${build})`} dated ${date}: ${count} changelog entries.`);
console.log(`Since ${lastTag || (lastDate ? `${lastDate} (no release tag in this clone)` : "the beginning")}: ${prs.length} merged pull requests.`);
for (const p of prs) console.log(`  ${p.ok ? "✓" : "✗"} #${p.pr} ${p.subject}`);
if (missing.length) console.log(`\n${missing.length} merged pull request(s) changed neither ${FILE} nor said "no user-facing change". Check that the changelog covers them before tagging:\n${missing.map((p) => `  #${p.pr} ${p.subject}`).join("\n")}`);
console.log(`\nFiles ${dry ? "that would change" : "changed"}: ${[FILE, ...edits.map((e) => e[0]), ...Object.keys(outputs(after))].join(", ")}`);

if (!dry) {
  writeFileSync(path(FILE), newText);
  for (const [file, s] of edits) writeFileSync(path(file), s);
  for (const [p, t] of Object.entries(outputs(after))) writeFileSync(path(p), t);
  console.log("\nNext: run `node scripts/check-versions.mjs` and `node scripts/changelog.mjs check`, commit, merge into dev, then merge dev into main.");
}
if (!siteOnly) console.log(`No tag to push: the merge into main makes "Release on main" tag v${build}, build and publish the app, and merge main back into dev.`);
