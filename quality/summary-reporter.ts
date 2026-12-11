import { appendFileSync } from 'node:fs';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

// A short report for the GitHub run's summary page (the page the check's "Details" link opens):
// the totals, one row per group of tests, and what went wrong for every test that failed.
// Writes nothing outside GitHub Actions. The full report is the HTML one (playwright-report/).

type Row = { passed: number; failed: number; flaky: number; skipped: number; ms: number };
const row = (): Row => ({ passed: 0, failed: 0, flaky: 0, skipped: 0, ms: 0 });
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const cell = (s: string) => s.replaceAll('\\', '\\\\').replaceAll('|', '\\|').replace(/\s+/g, ' ').trim();
const plain = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');

export default class SummaryReporter implements Reporter {
  private last = new Map<TestCase, TestResult>();

  onTestEnd(test: TestCase, result: TestResult) {
    this.last.set(test, result); // a retry replaces the earlier try
  }

  onEnd(result: FullResult) {
    const file = process.env.GITHUB_STEP_SUMMARY;
    if (!file) return;
    const total = row();
    const groups = new Map<string, Row>();
    const failures: string[] = [];
    for (const [test, res] of this.last) {
      // "ui.spec.ts › Filters" on "desktop": the file, its first describe block and the screen.
      const [, project, spec, ...rest] = test.titlePath();
      const name = `${spec.replace(/^.*\//, '')}${rest.length > 1 ? ` › ${rest[0]}` : ''} (${project})`;
      const g = groups.get(name) ?? row();
      groups.set(name, g);
      const outcome = test.outcome();
      const key = outcome === 'expected' ? 'passed' : outcome === 'flaky' ? 'flaky' : outcome === 'skipped' ? 'skipped' : 'failed';
      g[key]++; total[key]++;
      g.ms += res.duration; total.ms += res.duration;
      if (key === 'failed') {
        const message = plain(res.error?.message ?? res.status).split('\n').slice(0, 12).join('\n');
        const where = test.location ? `${test.location.file.replace(/^.*\/quality\//, 'quality/')}:${test.location.line}` : '';
        failures.push(`<details><summary>❌ <b>${cell(rest.join(' › '))}</b> (${project})</summary>\n\n\`${where}\`\n\n\`\`\`\n${message}\n\`\`\`\n\n</details>`);
      }
    }
    const count = total.passed + total.failed + total.flaky + total.skipped;
    const ok = total.failed === 0 && result.status === 'passed';
    const lines = [
      `## ${ok ? '✅' : '❌'} Playwright: ${ok ? 'all tests passed' : total.failed ? `${total.failed} of ${count} tests failed` : `the run ${result.status}`}`,
      '',
      `**${total.passed}** passed · **${total.failed}** failed · **${total.flaky}** passed on a second try · **${total.skipped}** skipped · ${count} tests in ${secs(result.duration)}`,
      '',
      '| Tests | Passed | Failed | Second try | Skipped | Time |',
      '|---|--:|--:|--:|--:|--:|',
      ...[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([name, g]) =>
        `| ${g.failed ? '❌' : '✅'} ${cell(name)} | ${g.passed} | ${g.failed} | ${g.flaky} | ${g.skipped} | ${secs(g.ms)} |`),
      '',
      ...(failures.length ? ['### What failed', '', ...failures, ''] : []),
      'The full report with every step is the **playwright-report** file at the bottom of this page (download, unzip, open `index.html`).',
      '',
    ];
    appendFileSync(file, lines.join('\n'));
  }
}
