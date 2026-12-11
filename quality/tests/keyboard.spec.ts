import { test, expect, type Page } from '@playwright/test';
import { isOffline } from './offline';

// The main flows with the keyboard only (Tab, Shift+Tab, Enter, Space, arrows): no mouse, no
// element.click(). Each stop must show where the focus is.

/** What a screen reader would call the focused element (roughly), plus whether focus is visible. */
async function focused(page: Page): Promise<{ name: string; tag: string; ring: boolean }> {
  // A page that redraws itself right after a key press can drop the first try.
  for (let i = 0; i < 3; i++) {
    try { return await focusedOnce(page); } catch { await page.waitForTimeout(500); }
  }
  return focusedOnce(page);
}

async function focusedOnce(page: Page) {
  return page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null;
    if (!e || e === document.body) return { name: '', tag: '', ring: false };
    // The ring may be drawn by the element or by the box around it (a search field's frame).
    let ring = false;
    for (let n: HTMLElement | null = e, i = 0; n && i < 3 && !ring; n = n.parentElement, i++) {
      const s = getComputedStyle(n);
      ring = (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
    }
    const name = (e.getAttribute('aria-label') || e.textContent || (e as HTMLInputElement).placeholder || '').replace(/\s+/g, ' ').trim();
    return { name, tag: e.tagName, ring };
  });
}

/** Press Tab until the focused element's name matches; every stop on the way must show focus. */
async function tabTo(page: Page, name: RegExp, max = 150) {
  const trail: string[] = [];
  let lost = 0;
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const f = await focused(page);
    trail.push(`${f.tag}:${f.name.slice(0, 24)}`);
    // Focus on nothing: the page redrew the part that had it. Allowed twice, never as a habit.
    if (!f.tag && ++lost <= 2) continue;
    expect(f.ring, `no visible focus on ${f.tag} "${f.name.slice(0, 40)}" (after ${trail.slice(-4).join(' > ')})`).toBe(true);
    if (name.test(f.name)) return f;
  }
  throw new Error(`Tab never reached ${name}`);
}

async function open(page: Page, path: string) {
  await page.route(isOffline, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(path, { waitUntil: 'load' });
  await page.locator('h1').first().waitFor();
  await page.waitForTimeout(2500); // late parts (update line, lists, preview) are in
}

test('skip link is the first stop and jumps to the content', async ({ page }) => {
  await open(page, '/');
  await page.keyboard.press('Tab');
  expect((await focused(page)).name).toMatch(/skip to content/i);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#/);
});

test('pick a filter, preview it and download it', async ({ page }) => {
  await open(page, '/filters');
  // Pick: the first look in the list.
  const card = await tabTo(page, /Emberforge/);
  expect(card.tag).toBe('BUTTON');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/main=/);
  // Preview: its options are reachable and change the scene.
  await tabTo(page, /^Early maps$/);
  await page.keyboard.press('Enter');
  await expect(page.locator('button', { hasText: /^Early maps$/ })).toHaveAttribute('aria-pressed', 'true');
  // Download: a fixed strictness first (Auto is for the desktop app), then the file.
  await page.keyboard.press('Shift+Tab');
  const download = page.waitForEvent('download');
  for (let i = 0; i < 40; i++) {
    const f = await focused(page);
    if (/^Download /.test(f.name)) break;
    await page.keyboard.press('Shift+Tab');
  }
  expect((await focused(page)).name).toMatch(/^Download /);
  await page.keyboard.press('Enter');
  expect((await download).suggestedFilename()).toMatch(/\.filter$/);
});

test('editor, Simple mode: look, strictness and class, save', async ({ page }) => {
  await open(page, '/editor');
  // Step 1: choose a look from the list.
  await tabTo(page, /Pick a look/);
  await tabTo(page, /Frostbound|Starfall/, 400);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  // Step 2: strictness (the editor redraws after each choice, so Tab starts from the top again).
  await tabTo(page, /Strictness and class/);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#presets\/stage/);
  await tabTo(page, /Torch/);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  // Step 3: save.
  await tabTo(page, /Save to your game/);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#presets\/save/);
  const download = page.waitForEvent('download');
  await tabTo(page, /^Download \.filter/);
  await page.keyboard.press('Enter');
  expect((await download).suggestedFilename()).toMatch(/\.filter$/);
});
