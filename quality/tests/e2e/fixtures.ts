import { test as base, expect, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';

// Shared by the end-to-end tests (ui.spec.ts, api.spec.ts).
//
// The API allows 60 requests a minute per visitor, and on a local copy every request comes from
// the same "visitor". Each test therefore says it is a different one (the header Cloudflare sets
// in production), so tests never use up each other's allowance.
export const test = base.extend({
  extraHTTPHeaders: async ({}, use, info) => {
    const h = createHash('sha1').update(`${info.project.name}|${info.titlePath.join('|')}|${info.retry}`).digest();
    await use({ 'cf-connecting-ip': `10.${h[0]}.${h[1]}.${h[2]}` });
  },
});
export { expect };

/** One of the site's own pre-built filters (the same one quality/pages.json uses). */
export const FILTER_ID = 'flt_p2fabyssregular';

/** A real PoE2 filter: the site's header comment, and rules that show and hide things. */
export function expectFilterText(text: string) {
  expect(text.length, 'the filter is far too short to be real').toBeGreaterThan(5_000);
  expect(text).toContain('poe2filters.com');
  expect(text).toMatch(/^Show\b/m);
  expect(text).toMatch(/^\s+SetTextColor \d+ \d+ \d+/m);
}

/** The public data mirror and the analytics script: a local copy of the site can't reach them. */
export const OFFLINE_HOSTS = /^https:\/\/(data\.poe2filters\.com|([a-z0-9-]+\.)*cloudflareinsights\.com)\//;

/** Opens a page. A local copy can't reach the public data mirror or the analytics script. */
export async function open(page: Page, path: string) {
  await page.route(OFFLINE_HOSTS, (r) => r.fulfill({ status: 404, body: '' }));
  const res = await page.goto(path, { waitUntil: 'load' });
  await page.locator('h1').first().waitFor();
  return res;
}

/** Errors the page itself threw while a test used it (not failed outside requests). */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}
