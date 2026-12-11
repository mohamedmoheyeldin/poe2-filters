import { readFileSync } from 'node:fs';
import type { Download, Page } from '@playwright/test';
import { test, expect, expectFilterText, open, watchErrors, FILTER_ID } from './fixtures';

// The front end: what a player does on the website, in a real browser, on a desktop and a phone
// screen. The tests check that things work (a page opens, a choice changes what is shown, a
// download is a real filter); they don't compare pictures, so a design change doesn't break them.

/** The loot labels of a preview on the page. */
const labels = (page: Page) => page.locator('.lp2-label');

async function downloaded(download: Download): Promise<{ name: string; text: string }> {
  return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') };
}

/** Follows a link of the main menu (on a phone the menu opens first). */
async function menu(page: Page, name: string | RegExp, openLabel: RegExp = /open menu/i) {
  const opener = page.getByRole('button', { name: openLabel });
  if (await opener.isVisible()) await opener.click();
  await page.getByRole('navigation').getByRole('link', { name }).filter({ visible: true }).first().click();
}

test.describe('Home', () => {
  test('opens, and the menu leads to the Filters page', async ({ page }) => {
    const errors = watchErrors(page);
    const res = await open(page, '/');
    expect(res?.status()).toBe(200);
    await expect(page).toHaveTitle(/PoE2 Filters/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every loot filter you can think of');
    await menu(page, 'Filters');
    await expect(page).toHaveURL(/\/filters$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Filters');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('the loot preview answers to its choices', async ({ page }) => {
    await open(page, '/');
    await expect(labels(page).first()).toBeVisible();
    // Strictness: one choice at a time, and the preview draws again.
    const spark = page.getByRole('button', { name: 'VII Spark', exact: true });
    await spark.click();
    await expect(spark).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Adaptive (Auto)', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(labels(page).first()).toBeVisible();
    // Game stage.
    const campaign = page.getByRole('button', { name: 'Campaign', exact: true });
    await campaign.click();
    await expect(campaign).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Endgame', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(labels(page).first()).toBeVisible();
    // Random loot drops other items.
    const names = () => labels(page).locator('button[aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).join('|'));
    const before = await names();
    await page.getByRole('button', { name: 'Random loot' }).click();
    await expect.poll(names).not.toBe(before);
  });
});

test.describe('Filters', () => {
  test('searching narrows the looks', async ({ page }) => {
    await open(page, '/filters');
    const cards = page.getByRole('button', { name: /Choose class and sounds/ });
    await expect(cards.first()).toBeVisible();
    const before = await cards.count();
    await page.getByPlaceholder(/Search/).fill('Frost');
    await expect(cards.filter({ hasText: 'Frostbound' })).toBeVisible();
    await expect(cards.filter({ hasText: 'Emberforge' })).toHaveCount(0);
    expect(await cards.count()).toBeLessThan(before);
    await expect(page).toHaveURL(/find=Frost/);
    // A search for nothing that exists says so and shows no cards.
    await page.getByPlaceholder(/Search/).fill('zzzz no such look');
    await expect(cards).toHaveCount(0);
  });

  test('the Look picker narrows the looks by mood', async ({ page }) => {
    await open(page, '/filters');
    const cards = page.getByRole('button', { name: /Choose class and sounds/ });
    await expect(cards.first()).toBeVisible();
    const dark = page.getByRole('button', { name: 'Dark', exact: true });
    await dark.click();
    await expect(dark).toHaveAttribute('aria-pressed', 'true');
    await expect(cards.first()).toBeVisible();
    await expect(cards.filter({ hasText: 'Arcane Night' })).toBeVisible();
    await expect(cards.filter({ hasText: 'Parchment' })).toHaveCount(0);
    // Taking the choice back brings the others back.
    await dark.click();
    await expect(dark).toHaveAttribute('aria-pressed', 'false');
    await expect(cards.filter({ hasText: 'Emberforge' }).first()).toBeVisible();
  });

  test('pick a look, preview it and download the filter', async ({ page }) => {
    await open(page, '/filters');
    await page.getByRole('button', { name: /Choose class and sounds/ }).filter({ hasText: 'Frostbound' }).first().click();
    await expect(page).toHaveURL(/main=frost/);
    await expect(labels(page).first()).toBeVisible();
    const get = page.getByRole('button', { name: /^Download / });
    await expect(get).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), get.click()]);
    const file = await downloaded(download);
    expect(file.name).toMatch(/^Frostbound.*\.filter$/);
    expectFilterText(file.text);
    expect(file.text).toContain('FROSTBOUND');
  });

  test('a link to a picked look opens it again', async ({ page }) => {
    await open(page, '/filters?main=ember');
    await expect(page.getByRole('button', { name: /^Download / })).toBeVisible();
    await expect(labels(page).first()).toBeVisible();
  });
});

test.describe('Filter page', () => {
  test('shows the filter, its preview and downloads it', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, `/f/${FILTER_ID}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Abyssal Tide Brazier');
    await expect(labels(page).first()).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download', exact: true }).click()]);
    const file = await downloaded(download);
    expect(file.name).toBe('Abyssal Tide Brazier.filter');
    expectFilterText(file.text);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('a filter that does not exist says so', async ({ page }) => {
    await page.route(/data\.poe2filters\.com|cloudflareinsights\.com/, (r) => r.fulfill({ status: 404, body: '' }));
    const res = await page.goto('/f/no-such-filter');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('link', { name: /all filters/i }).first()).toBeVisible();
  });
});

test.describe('Editor', () => {
  /** The editor as a returning visitor sees it: without the first visit's three questions. */
  async function openEditor(page: Page) {
    await page.addInitScript(() => localStorage.setItem('poe2f.editor.onboarded', '1'));
    await open(page, '/editor');
  }
  const lookCard = (page: Page, name: string) => page.locator('button', { hasText: name }).filter({ hasText: 'Divine Orb' }).first();
  const step = (page: Page, name: RegExp) => page.locator('button.step', { hasText: name });

  test('a first visit asks three questions, once, and opens the filter', async ({ page }) => {
    await open(page, '/editor');
    const dialog = page.locator('.ob');
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Get your filter' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Starfall', exact: true }).click();
    await page.getByRole('button', { name: 'Show me my filter' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#preview/);
    // The answers are kept and the questions don't come back.
    await page.goto('/editor#presets');
    await page.reload();
    await page.locator('h1').first().waitFor();
    await expect(page.locator('header', { hasText: 'Active filter' })).toContainText('Starfall');
    await expect(dialog).toHaveCount(0);
  });

  test('the preview shows loot and follows the look', async ({ page }) => {
    const errors = watchErrors(page);
    await openEditor(page);
    const preview = page.frameLocator('iframe[src*="/embed/preview"]');
    await expect(preview.locator('.lp2-label').first()).toBeVisible();
    const colors = () => preview.locator('.lp2-label').evaluateAll((els) => [...new Set(els.map((e) => { const f = e.querySelector('.lp2-face') ?? e; return getComputedStyle(f).backgroundColor + getComputedStyle(f).color; }))].sort().join());
    const before = await colors();
    expect(before).not.toBe('');
    // Another look paints the same loot differently.
    await lookCard(page, 'Monochrome').click();
    await expect(step(page, /Pick a look/)).toContainText('Monochrome');
    await expect.poll(colors).not.toBe(before);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('Simple mode: look, strictness, then a filter to download', async ({ page }) => {
    await openEditor(page);
    await lookCard(page, 'Frostbound').click();
    await expect(step(page, /Pick a look/)).toContainText('Frostbound');
    await step(page, /Strictness and class/).click();
    await expect(page).toHaveURL(/#presets\/stage/);
    await page.getByRole('button', { name: /Torch/ }).first().click();
    await expect(step(page, /Strictness and class/)).toContainText('Torch');
    await step(page, /Save to your game/).click();
    await expect(page).toHaveURL(/#presets\/save/);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Download \.filter/ }).click()]);
    const file = await downloaded(download);
    expect(file.name).toMatch(/\.filter$/);
    expectFilterText(file.text);
    expect(file.text).toMatch(/FROSTBOUND/i);
  });
});

test.describe('Desktop app page', () => {
  test('explains the app and offers every download', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, '/desktop');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your loot filter, always up to date');
    const section = page.locator('#download');
    await expect(section.getByRole('heading', { name: 'Download' })).toBeVisible();
    // Windows, Linux (AppImage and .deb) and Mac, each from the project's GitHub releases.
    for (const name of [/\.exe/, /AppImage/, /\.deb/, /\.dmg/]) {
      await expect(section.getByRole('link', { name })).toHaveAttribute('href', /^https:\/\/github\.com\/mohamedmoheyeldin\/poe2-filters\/releases\//);
    }
    await page.getByRole('link', { name: "What's new" }).first().click();
    await expect(page).toHaveURL(/\/desktop\/whats-new$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('Other languages', () => {
  test('the German home page is in German and its menu stays in German', async ({ page }) => {
    await open(page, '/de');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jeder Lootfilter, den du dir vorstellen kannst');
    await expect(page).toHaveTitle(/Kostenlose Lootfilter/);
    await menu(page, 'Desktop-App', /menü öffnen/i);
    await expect(page).toHaveURL(/\/de\/desktop$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.locator('#download')).toBeVisible();
  });

  test('the language picker switches the page', async ({ page }) => {
    await open(page, '/');
    await page.locator('footer select').selectOption({ label: 'Deutsch' });
    await expect(page).toHaveURL(/\/de\/?$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await page.locator('footer select').selectOption({ label: 'English' });
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('Page not found', () => {
  test('an unknown address shows the site\'s own page with a way home', async ({ page }) => {
    await page.route(/data\.poe2filters\.com|cloudflareinsights\.com/, (r) => r.fulfill({ status: 404, body: '' }));
    const res = await page.goto('/no-such-page');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
    await page.getByRole('link', { name: 'Go to the home page' }).click();
    await expect(page).toHaveURL(/localhost:\d+\/$/);
  });
});
