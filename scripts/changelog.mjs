#!/usr/bin/env node
// One changelog for everything: docs/CHANGELOG.md. This script reads it and
//   build   writes the files made from it:
//             cloud/src/shared/changelog-data.ts  (the /changelog page, its feed, /desktop/whats-new)
//             ui/whats-new.js                     (the app's "What's new" panel)
//   check   verifies the file's format and that those files are up to date. With --base <ref>
//           (CI does this on pull requests) it also verifies that the pull request added something
//           under "## Unreleased", unless it says "no user-facing change".
//   json    prints the parsed changelog.
// Usage: node scripts/changelog.mjs build | check [--base origin/dev] | json
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const path = (p) => fileURLToPath(new URL(p, root));
export const FILE = "docs/CHANGELOG.md";
export const GROUPS = ["Added", "Changed", "Fixed", "Removed", "Security", "Filters & data packs"];
export const TAGS = ["App", "Website", "Filters", "Data"];
const LEGACY = "History before versioned releases";

/** "Beta V6" -> "beta-v6": the release's anchor on /changelog. */
export const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * The file as data: { releases: [{ name, id, date, build, summary, note, groups: [{ name, items: [{ tags, text }] }] }],
 * history: [{ title, items }], problems: [] }. "Unreleased" is the first release, with date "".
 */
export function parse(text) {
  const problems = [];
  const releases = [];
  const history = [];
  // Drop HTML comments (not the <!-- build: --> markers), repeated until none are left.
  let body = text;
  for (let prev = ""; prev !== body; ) {
    prev = body;
    body = body.replace(/<!--(?! build:)[\s\S]*?-->/g, "");
  }
  const parts = body.split(/^## /m).slice(1);
  for (const part of parts) {
    const [head, ...rest] = part.split("\n");
    const title = head.trim();
    if (title === LEGACY) {
      for (const sec of rest.join("\n").split(/^### /m).slice(1)) {
        const [h, ...lines] = sec.split("\n");
        history.push({ title: h.trim(), items: lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2).trim()) });
      }
      continue;
    }
    const m = /^(.+?) - (\d{4}-\d{2}-\d{2})$/.exec(title);
    if (!m && title !== "Unreleased") {
      problems.push(`"## ${title}": a release heading is "## <name> - YYYY-MM-DD" (or "## Unreleased")`);
      continue;
    }
    const rel = { name: m ? m[1] : "Unreleased", id: slug(m ? m[1] : "Unreleased"), date: m ? m[2] : "", build: "", summary: "", note: "", groups: [] };
    let group = null;
    for (const raw of rest) {
      const line = raw.trim();
      if (!line) continue;
      const build = /^<!-- build: ([\d.]+) -->$/.exec(line);
      if (build) { rel.build = build[1]; continue; }
      if (line.startsWith("### ")) {
        const name = line.slice(4).trim();
        if (!GROUPS.includes(name)) problems.push(`${rel.name}: "### ${name}" isn't one of ${GROUPS.join(", ")}`);
        group = { name, items: [] };
        rel.groups.push(group);
        continue;
      }
      if (line.startsWith("- ")) {
        if (!group) { problems.push(`${rel.name}: an entry comes before any "### " group: ${line.slice(0, 60)}`); continue; }
        const tags = [];
        let textLeft = line.slice(2).trim();
        for (let t; (t = /^\[([A-Za-z]+)\]\s*/.exec(textLeft)); textLeft = textLeft.slice(t[0].length)) tags.push(t[1]);
        if (!tags.length) problems.push(`${rel.name}: an entry has no [App] / [Website] / [Filters] / [Data] tag: ${textLeft.slice(0, 60)}`);
        for (const t of tags) if (!TAGS.includes(t)) problems.push(`${rel.name}: unknown tag [${t}]`);
        if (!textLeft) problems.push(`${rel.name}: an empty entry`);
        group.items.push({ tags, text: textLeft });
        continue;
      }
      if (line.startsWith("Note: ")) { rel.note = line.slice(6).trim(); continue; }
      if (!group) { rel.summary = rel.summary ? `${rel.summary} ${line}` : line; continue; }
      problems.push(`${rel.name}: a line that is neither an entry nor a heading: ${line.slice(0, 60)}`);
    }
    rel.groups = rel.groups.filter((g) => g.items.length);
    if (rel.name !== "Unreleased" && !rel.groups.length) problems.push(`${rel.name}: no entries`);
    if (rel.name !== "Unreleased" && !rel.summary) problems.push(`${rel.name}: no summary line under the heading`);
    releases.push(rel);
  }
  if (!releases.length || releases[0].name !== "Unreleased") problems.push(`The first section must be "## Unreleased" (it may be empty)`);
  const dated = releases.filter((r) => r.date);
  for (let i = 1; i < dated.length; i++) if (dated[i].date > dated[i - 1].date) problems.push(`${dated[i].name}: releases must be newest first`);
  const ids = new Set();
  for (const r of releases) { if (ids.has(r.id)) problems.push(`Two releases are named "${r.name}"`); ids.add(r.id); }
  return { releases, history, problems };
}

export const read = () => readFileSync(path(FILE), "utf8");

/** The generated files, as { path: text }. */
export function outputs(data) {
  const released = data.releases.filter((r) => r.date);
  const ts = `// Generated by scripts/changelog.mjs from docs/CHANGELOG.md. Don't edit by hand:
// change the changelog and run \`node scripts/changelog.mjs build\`.

export type ChangeTag = ${TAGS.map((t) => JSON.stringify(t)).join(" | ")};
export interface ChangeItem { tags: ChangeTag[]; text: string }
export interface ChangeGroup { name: string; items: ChangeItem[] }
export interface ChangelogRelease {
  /** The release's name as players see it ("Beta V6"). */
  name: string;
  /** Its anchor on /changelog. */
  id: string;
  /** YYYY-MM-DD. */
  date: string;
  /** The desktop app's build in this release ("" when it shipped no app build). */
  build: string;
  summary: string;
  note: string;
  groups: ChangeGroup[];
}
export interface ChangelogHistory { title: string; items: string[] }

/** Released versions, newest first. */
export const CHANGELOG: ChangelogRelease[] = ${JSON.stringify(released, null, 2)};

/** Notes from before releases had names. */
export const CHANGELOG_HISTORY: ChangelogHistory[] = ${JSON.stringify(data.history, null, 2)};
`;
  const news = {};
  for (const r of released.filter((x) => x.build).slice(0, 3)) {
    news[r.name] = r.groups.flatMap((g) => g.items).filter((i) => i.tags.includes("App")).map((i) => i.text).slice(0, 7);
  }
  const js = `// Generated by scripts/changelog.mjs from docs/CHANGELOG.md. Don't edit by hand.
// What the app's "What's new" panel shows once after an update, by release name.
const NEWS = ${JSON.stringify(news, null, 2)};
`;
  return { "cloud/src/shared/changelog-data.ts": ts, "ui/whats-new.js": js };
}

function git(...args) {
  return execFileSync("git", args, { cwd: path("."), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/** Did this branch add any entry to the changelog, compared with `base`? (A release moves entries; that still counts once.) */
function unreleasedChanged(base, now) {
  let before = "";
  try { before = git("show", `${base}:${FILE}`); } catch { return true; /* no changelog there yet */ }
  const entries = (t) => parse(t).releases.flatMap((r) => r.groups).flatMap((g) => g.items.map((i) => i.text));
  const had = new Set(entries(before));
  if (!had.size) return true; // the base is from before this format
  return entries(now).some((e) => !had.has(e));
}

/** A pull request may say it changes nothing for players (the template's checkbox, or the words). */
function saysNoUserFacingChange() {
  if (process.env.NO_CHANGELOG === "1") return true;
  // PR_BODY is the description as it is now (the pipeline reads it from GitHub); the event file
  // has it as it was when the run started, so it is only the fallback.
  let body = process.env.PR_BODY ?? "";
  if (!body) {
    try {
      body = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")).pull_request?.body ?? "";
    } catch { /* not in a pull request run */ }
  }
  return /\[x\]\s*no user-facing change/i.test(body);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd = "check", ...args] = process.argv.slice(2);
  const text = read();
  const data = parse(text);
  if (cmd === "json") {
    console.log(JSON.stringify(data, null, 2));
  } else if (cmd === "build") {
    if (data.problems.length) { for (const p of data.problems) console.error(`✗ ${p}`); process.exit(1); }
    for (const [p, t] of Object.entries(outputs(data))) writeFileSync(path(p), t);
    console.log(`Changelog: ${data.releases.filter((r) => r.date).length} releases written.`);
  } else if (cmd === "check") {
    const problems = [...data.problems];
    if (!problems.length) {
      for (const [p, t] of Object.entries(outputs(data))) {
        let have = "";
        try { have = readFileSync(path(p), "utf8"); } catch { /* missing */ }
        if (have !== t) problems.push(`${p} is out of date: run "node scripts/changelog.mjs build"`);
      }
    }
    const base = args[args.indexOf("--base") + 1];
    if (args.includes("--base") && base && !saysNoUserFacingChange() && !unreleasedChanged(base, text)) {
      problems.push(`Nothing was added under "## Unreleased" in ${FILE}. Add what changed for players, or tick "No user-facing change" in the pull request (locally: NO_CHANGELOG=1).`);
    }
    if (problems.length) { for (const p of problems) console.error(`✗ ${p}`); process.exit(1); }
    console.log(`Changelog OK: ${data.releases.length - 1} releases, ${data.releases[0].groups.reduce((n, g) => n + g.items.length, 0)} unreleased entries.`);
  } else {
    console.error("Usage: node scripts/changelog.mjs build | check [--base <ref>] | json");
    process.exit(2);
  }
}
