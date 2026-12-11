import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

// axe (WCAG 2.0/2.1/2.2 A and AA) on every key page, on a desktop and a phone screen, plus the
// basics a checker can't guess: the page's language, one h1, a title, no errors in the console.
const { pages } = JSON.parse(readFileSync(new URL('../pages.json', import.meta.url), 'utf8')) as { pages: { name: string; path: string }[] };
const LANGS: Record<string, string> = { pt: 'pt-BR', es: 'es', de: 'de', ru: 'ru', ko: 'ko' };

for (const page of pages) {
  test(`${page.name} (${page.path}) is accessible`, async ({ page: p }) => {
    const errors: string[] = [];
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('pageerror', (e) => errors.push(String(e)));
    // The local copy can't reach the public data mirror or the analytics script: answer "not there".
    await p.route(/data\.poe2filters\.com|cloudflareinsights\.com/, (r) => r.fulfill({ status: 404, body: '' }));
    p.on('response', (r) => { if (r.status() >= 400 && !/data\.poe2filters|cloudflareinsights/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    await p.goto(page.path, { waitUntil: 'load' });
    await p.locator('h1').first().waitFor();
    await p.waitForTimeout(1500); // late content (lists, the preview) has arrived

    const prefix = page.path.split('/')[1];
    await expect(p.locator('html')).toHaveAttribute('lang', LANGS[prefix] ?? 'en');
    await expect(p).toHaveTitle(/.{10,}/);
    await expect(p.locator('h1')).toHaveCount(1);
    await expect(p.locator('img:not([alt])')).toHaveCount(0);

    const results = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      // The loot labels in the previews copy the game: its colors and its label sizes, on purpose.
      .exclude('.lp2-label')
      .exclude('iframe') // the editor's preview frame is the same preview page, checked on its own pages
      .analyze();
    const found = results.violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n${v.nodes.slice(0, 5).map((n) => `    ${n.target.join(' ')}  ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`).join('\n')}`);
    expect(found, found.join('\n')).toEqual([]);
    // The local copy has no Cloudflare Web Analytics script and no data mirror; ignore only those.
    const real = errors.filter((e) => !/cloudflareinsights|data\.poe2filters\.com|Failed to load resource|\/api\/(icons|prices)|\/download\/info/.test(e)); // those need data from outside services that a local copy has not fetched (/download/info asks GitHub for the newest app release, which shared CI runners are often refused)
    expect(real, real.join('\n')).toEqual([]);
  });
}

test('every language of the home page names all six languages (hreflang)', async ({ request }) => {
  for (const path of ['/', '/pt', '/es', '/de', '/ru', '/ko']) {
    const html = await (await request.get(path)).text();
    for (const lang of ['en', 'pt-BR', 'es', 'de', 'ru', 'ko', 'x-default']) {
      expect(html, `${path} is missing hreflang ${lang}`).toContain(`hreflang="${lang}"`);
    }
    expect(html).not.toMatch(/<meta[^>]+name=["']keywords["']/i);
  }
});
