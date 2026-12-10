#!/usr/bin/env node
// Runs Lighthouse on the key pages (pages.json), with phone and desktop settings, against a
// running local site, and fails when a score is under its budget (budgets.json).
//
//   node lighthouse.mjs [--base http://localhost:8788] [--only home,filters] [--device mobile|desktop] [--update]
//
// --update rewrites budgets.json from this run (each budget = the score now, minus a small
// margin for run-to-run noise). Raise budgets that way as pages improve; never lower one
// without writing why in docs/DECISIONS.md.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import lighthouse, { desktopConfig } from 'lighthouse';
import { chromium } from '@playwright/test';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const base = arg('--base', process.env.SITE ?? 'http://localhost:8788');
const only = arg('--only', '')?.split(',').filter(Boolean);
const update = process.argv.includes('--update');
const devices = arg('--device', 'mobile,desktop').split(',');
const here = new URL('.', import.meta.url);
const { pages } = JSON.parse(readFileSync(new URL('pages.json', here)));
const budgetsFile = new URL('budgets.json', here);
const budgets = JSON.parse(readFileSync(budgetsFile));
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];
// Noise allowance when budgets are written: performance moves a few points between runs.
const MARGIN = { performance: 8, accessibility: 0, 'best-practices': 0, seo: 0 };

const chromePath = process.env.CHROME_PATH || chromium.executablePath();
const port = 9300 + Math.floor(Math.random() * 600);
// A fresh profile each time: a second Chrome on a profile that is in use just exits.
const profile = mkdtempSync(join(tmpdir(), 'lighthouse-'));
const chrome = spawn(chromePath, ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const up = async () => { try { return (await fetch(`http://127.0.0.1:${port}/json/version`)).ok; } catch { return false; } };
for (let i = 0; i < 50 && !(await up()); i++) await new Promise((r) => setTimeout(r, 200));
if (!(await up())) { chrome.kill(); throw new Error('Chrome did not start'); }

const rows = [];
const failures = [];
mkdirSync(new URL('reports/', here), { recursive: true });
try {
  for (const page of pages) {
    if (only?.length && !only.includes(page.name)) continue;
    for (const device of devices) {
      const url = base + page.path;
      const key = `${page.name} | ${device}`;
      const budget = budgets.pages[key] ?? budgets.default;
      // Shared CI machines are noisy (a busy neighbor adds blocking time). A page that comes in
      // under its budget is measured again, up to three times in all, and its best run counts.
      let result, lhr, scores;
      for (let attempt = 1; attempt <= 3; attempt++) {
        const r = await lighthouse(url, { port, output: 'html', logLevel: 'error', onlyCategories: CATEGORIES }, device === 'desktop' ? desktopConfig : undefined);
        // Lighthouse sometimes fails to record a page load at all (for example NO_NAVSTART on the
        // first page after Chrome starts). That is a failed measurement, not a slow page: try again.
        if (r.lhr.runtimeError) {
          if (attempt === 3 && !scores) throw new Error(`${url}: ${r.lhr.runtimeError.message}`);
          console.log(`  ${key}: Lighthouse could not record run ${attempt} (${r.lhr.runtimeError.code}), measuring again`);
          continue;
        }
        const s = Object.fromEntries(CATEGORIES.map((c) => [c, Math.round((r.lhr.categories[c].score ?? 0) * 100)]));
        if (!scores || s.performance > scores.performance) { result = r; lhr = r.lhr; scores = s; }
        if (update || CATEGORIES.every((c) => scores[c] >= budget[c])) break;
        if (attempt < 3) console.log(`  ${key}: under budget on run ${attempt}, measuring again`);
      }
      writeFileSync(new URL(`reports/${key.replace(/[^a-z0-9]+/gi, '-')}.html`, here), result.report);
      const metrics = { lcp: lhr.audits['largest-contentful-paint']?.displayValue, cls: lhr.audits['cumulative-layout-shift']?.displayValue, tbt: lhr.audits['total-blocking-time']?.displayValue };
      const failing = Object.values(lhr.audits).filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== 'informative' && a.scoreDisplayMode !== 'notApplicable' && a.scoreDisplayMode !== 'manual').map((a) => a.id);
      rows.push({ key, scores, metrics, failing });
      for (const c of CATEGORIES) {
        if (!update && scores[c] < budget[c]) failures.push(`${key}: ${c} is ${scores[c]}, the budget is ${budget[c]}`);
      }
      console.log(key.padEnd(40), CATEGORIES.map((c) => `${c.slice(0, 4)} ${String(scores[c]).padStart(3)}`).join('  '), ` LCP ${metrics.lcp}  CLS ${metrics.cls}  TBT ${metrics.tbt}`);
    }
  }
} finally {
  chrome.kill();
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold a file */ }
}

if (update) {
  for (const r of rows) budgets.pages[r.key] = Object.fromEntries(CATEGORIES.map((c) => [c, Math.max(0, r.scores[c] - MARGIN[c])]));
  writeFileSync(budgetsFile, JSON.stringify(budgets, null, 2) + '\n');
  console.log('budgets.json updated.');
}
writeFileSync(new URL('reports/scores.json', here), JSON.stringify(rows, null, 2));
const md = ['| Page | Device | Performance | Accessibility | Best practices | SEO | LCP | CLS |', '|---|---|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.key.replace(' | ', ' | ')} | ${CATEGORIES.map((c) => r.scores[c]).join(' | ')} | ${r.metrics.lcp} | ${r.metrics.cls} |`)].join('\n');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Lighthouse\n\n${md}\n\n${failures.length ? '**Under budget:**\n' + failures.map((f) => `- ${f}`).join('\n') : 'Every page is inside its budget.'}\n`);
if (failures.length) {
  console.error('\nUnder budget:\n' + failures.map((f) => '  ' + f).join('\n'));
  process.exit(1);
}
