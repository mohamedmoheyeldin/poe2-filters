#!/usr/bin/env node
/**
 * The repository's labels, kept as a file: .github/labels.json. How they are used: docs/LABELS.md.
 *
 *   node scripts/labels.mjs check              the file is well formed (no GitHub access needed)
 *   node scripts/labels.mjs sync [--dry-run]   make GitHub's labels the same as the file:
 *                                              create, rename (aliases), recolor, re-describe
 *   node scripts/labels.mjs sync --prune       also delete labels on GitHub that aren't in the file
 *   node scripts/labels.mjs label-pr <number> [--dry-run]
 *                                              put the labels on a pull request that fit its
 *                                              changed files, branch and title (only ever adds)
 *
 * Talks to GitHub through the `gh` command (already on GitHub's runners), so it needs GH_TOKEN
 * there and nothing to install. The repository comes from GITHUB_REPOSITORY, or --repo owner/name.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const command = args[0];
const dryRun = args.includes("--dry-run");
const prune = args.includes("--prune");
const repoFlag = args.indexOf("--repo");
const repo = repoFlag >= 0 ? args[repoFlag + 1] : process.env.GITHUB_REPOSITORY;

const { labels } = JSON.parse(readFileSync(new URL("../.github/labels.json", import.meta.url), "utf8"));

/** Calls GitHub's REST API through gh. `body` is sent as JSON. Returns the parsed answer. */
function api(method, path, body) {
  const argv = ["api", "-X", method, path];
  if (body) argv.push("--input", "-");
  const out = execFileSync("gh", argv, {
    input: body ? JSON.stringify(body) : undefined,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });
  return out.trim() ? JSON.parse(out) : null;
}

/** Every page of a list endpoint. */
function all(path) {
  const items = [];
  for (let page = 1; ; page++) {
    const batch = api("GET", `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

const enc = encodeURIComponent;
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

function check() {
  const problems = [];
  const seen = new Set();
  for (const label of labels) {
    const names = [label.name, ...(label.aliases ?? [])];
    for (const n of names) {
      if (seen.has(n.toLowerCase())) problems.push(`"${n}" is used twice`);
      seen.add(n.toLowerCase());
    }
    if (!/^[0-9a-f]{6}$/.test(label.color ?? "")) problems.push(`${label.name}: color must be six lowercase hex digits`);
    if (!label.description) problems.push(`${label.name}: no description`);
    if ((label.description ?? "").length > 100) problems.push(`${label.name}: description is over 100 characters`);
    if (label.name.length > 50) problems.push(`${label.name}: name is over 50 characters`);
    for (const key of ["branch", "base", "title"]) {
      try {
        if (label[key]) new RegExp(label[key], "i");
      } catch {
        problems.push(`${label.name}: "${key}" is not a valid pattern`);
      }
    }
  }
  if (problems.length) {
    for (const p of problems) console.error(`✗ ${p}`);
    process.exit(1);
  }
  console.log(`Labels file OK: ${labels.length} labels.`);
}

function sync() {
  const live = all(`repos/${repo}/labels`);
  const find = (name) => live.find((l) => same(l.name, name));
  const act = (text, run) => {
    console.log(`${dryRun ? "would " : ""}${text}`);
    if (!dryRun) run();
  };

  for (const want of labels) {
    let have = find(want.name);
    for (const alias of want.aliases ?? []) {
      const old = find(alias);
      if (!old) continue;
      if (!have) {
        // Renaming keeps the label on every issue and pull request that has it.
        act(`rename "${old.name}" to "${want.name}"`, () =>
          api("PATCH", `repos/${repo}/labels/${enc(old.name)}`, { new_name: want.name, color: want.color, description: want.description }));
        old.name = want.name;
        old.color = want.color;
        old.description = want.description;
        have = old;
      } else {
        // Both exist: move everything from the old one, then remove it.
        const tagged = all(`repos/${repo}/issues?state=all&labels=${enc(old.name)}`);
        act(`move ${tagged.length} issue(s) from "${old.name}" to "${want.name}" and delete "${old.name}"`, () => {
          for (const issue of tagged) api("POST", `repos/${repo}/issues/${issue.number}/labels`, { labels: [want.name] });
          api("DELETE", `repos/${repo}/labels/${enc(old.name)}`);
        });
        live.splice(live.indexOf(old), 1);
      }
    }
    if (!have) {
      act(`create "${want.name}"`, () =>
        api("POST", `repos/${repo}/labels`, { name: want.name, color: want.color, description: want.description }));
    } else if (have.name !== want.name || have.color !== want.color || (have.description ?? "") !== want.description) {
      act(`update "${want.name}"`, () =>
        api("PATCH", `repos/${repo}/labels/${enc(have.name)}`, { new_name: want.name, color: want.color, description: want.description }));
    }
  }

  const extra = live.filter((l) => !labels.some((w) => same(w.name, l.name)));
  for (const label of extra) {
    if (prune) act(`delete "${label.name}" (not in the file)`, () => api("DELETE", `repos/${repo}/labels/${enc(label.name)}`));
    else console.log(`::warning::The label "${label.name}" is on GitHub but not in .github/labels.json. Add it to the file, or run sync --prune to delete it.`);
  }
  console.log("Labels are in sync.");
}

// Path patterns: two stars cross folders, one star stays inside a folder.
function globToRegExp(glob) {
  const source = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\/|\*\*|\*/g, (m) => (m === "**/" ? "(?:.*/)?" : m === "**" ? ".*" : "[^/]*"));
  return new RegExp(`^${source}$`);
}

/** The labels a pull request should get. */
function labelsFor({ files, branch, base, title, current }) {
  const add = [];
  const hasType = current.some((n) => n.startsWith("type: "));
  let typeFound = hasType;
  for (const label of labels) {
    const globs = label.paths ?? [];
    const skip = globs.filter((g) => g.startsWith("!")).map((g) => globToRegExp(g.slice(1)));
    const match = globs.filter((g) => !g.startsWith("!")).map(globToRegExp);
    const byPath = files.some((f) => match.some((re) => re.test(f)) && !skip.some((re) => re.test(f)));
    const byBranch = label.branch && new RegExp(label.branch, "i").test(branch);
    const byBase = label.base && new RegExp(label.base, "i").test(base);
    const byTitle = label.title && new RegExp(label.title, "i").test(title);
    if (!(byPath || byBranch || byBase || byTitle)) continue;
    if (label.name.startsWith("type: ")) {
      // One type per pull request: the first in the file that fits, and never over a hand-picked one.
      if (typeFound) continue;
      typeFound = true;
    }
    if (!current.some((n) => same(n, label.name))) add.push(label.name);
  }
  return add;
}

function labelPr() {
  const number = Number(args[1]);
  if (!Number.isInteger(number)) throw new Error("label-pr needs a pull request number");
  const pr = api("GET", `repos/${repo}/pulls/${number}`);
  const files = all(`repos/${repo}/pulls/${number}/files`).flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));
  const add = labelsFor({
    files,
    branch: pr.head.ref,
    base: pr.base.ref,
    title: pr.title,
    current: pr.labels.map((l) => l.name),
  });
  if (!add.length) return console.log(`#${number}: nothing to add.`);
  console.log(`#${number}: ${dryRun ? "would add" : "adding"} ${add.join(", ")}`);
  if (!dryRun) api("POST", `repos/${repo}/issues/${number}/labels`, { labels: add });
}

const commands = { check, sync, "label-pr": labelPr };
if (!commands[command]) {
  console.error("Usage: node scripts/labels.mjs check | sync [--dry-run] [--prune] | label-pr <number> [--dry-run]");
  process.exit(2);
}
if (command !== "check" && !repo) {
  console.error("Set GITHUB_REPOSITORY or pass --repo owner/name.");
  process.exit(2);
}
check();
if (command !== "check") commands[command]();
