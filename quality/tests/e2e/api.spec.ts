import { test, expect, expectFilterText, FILTER_ID } from './fixtures';

// The back end: the Worker's public API and file routes, asked directly (no browser), against a
// local copy of the site. What the website, the desktop app and search engines rely on.

test.describe('API: status', () => {
  test('health says ok and names the current filter rules', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.latest_sha).toMatch(/^own-\d+\.\d+\.\d+$/);
    expect(body.prices).toHaveProperty('stale');
  });

  test('features and updates answer with the shape the pages expect', async ({ request }) => {
    const features = await (await request.get('/api/features')).json();
    expect(features).toEqual({ poeSync: false, turnstileSiteKey: null });
    const updates = await request.get('/api/updates');
    expect(updates.status()).toBe(200);
    expect(Date.parse((await updates.json()).site.updatedAt)).not.toBeNaN();
  });

  test('every answer carries the security headers', async ({ request }) => {
    for (const path of ['/', '/api/health', '/filters']) {
      const h = (await request.get(path)).headers();
      expect(h['x-content-type-options'], path).toBe('nosniff');
      expect(h['referrer-policy'], path).toBe('no-referrer');
      expect(h['strict-transport-security'], path).toContain('max-age=');
      expect(h['content-security-policy'], path).toContain("default-src 'self'");
    }
  });
});

test.describe('API: filters', () => {
  test('the list has pages of the site\'s own live filters', async ({ request }) => {
    const res = await request.get('/api/filters');
    expect(res.status()).toBe(200);
    const list = await res.json();
    expect(list.items.length).toBe(24);
    expect(list.total).toBeGreaterThan(100);
    expect(list.pages).toBe(Math.ceil(list.total / 24));
    expect(list.more).toBe(true);
    for (const f of list.items) {
      expect(f.id).toMatch(/^flt_/);
      expect(f.source).toBe('poe2filters');
      expect(f.status).toBe('live');
      expect(f.name).toBeTruthy();
      expect(f.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(Array.isArray(f.classes)).toBe(true);
    }
    // The second page is other filters.
    const second = await (await request.get('/api/filters?page=1')).json();
    expect(second.page).toBe(1);
    const firstIds = new Set(list.items.map((f: { id: string }) => f.id));
    expect(second.items.some((f: { id: string }) => firstIds.has(f.id))).toBe(false);
  });

  test('the list narrows by strictness and by search words', async ({ request }) => {
    const all = await (await request.get('/api/filters')).json();
    const strict = await (await request.get('/api/filters?strictness=strict')).json();
    expect(strict.total).toBeGreaterThan(0);
    expect(strict.total).toBeLessThan(all.total);
    for (const f of strict.items) expect(f.strictness).toBe('strict');

    const found = await (await request.get('/api/filters?q=Abyssal')).json();
    expect(found.total).toBeGreaterThan(0);
    expect(found.total).toBeLessThan(all.total);
    for (const f of found.items) expect(`${f.name} ${f.description}`).toMatch(/abyssal/i);

    const none = await (await request.get('/api/filters?q=zzzz-no-such-filter')).json();
    expect(none.items).toEqual([]);
    expect(none.total).toBe(0);
  });

  test('one filter: details, text, versions and the download agree', async ({ request }) => {
    const detail = await (await request.get(`/api/filters/${FILTER_ID}`)).json();
    expect(detail.id).toBe(FILTER_ID);
    expect(detail.name).toBe('Abyssal Tide Brazier');
    expect(detail.versions.length).toBeGreaterThan(0);
    expect(detail.versions[0].version).toBe(detail.version);

    // The same filter by its slug.
    expect((await (await request.get(`/api/filters/${detail.slug}`)).json()).id).toBe(FILTER_ID);

    const text = await request.get(`/api/filters/${FILTER_ID}/text`);
    expect(text.status()).toBe(200);
    expect(text.headers()['content-type']).toContain('text/plain');
    expect(text.headers()['x-filter-version']).toBe(detail.version);
    const body = await text.text();
    expectFilterText(body);
    expect(body).toContain('ABYSSAL TIDE BRAZIER');

    const versions = await (await request.get(`/api/filters/versions?ids=${FILTER_ID},flt_no_such_filter`)).json();
    expect(versions.items).toHaveLength(1);
    expect(versions.items[0]).toMatchObject({ id: FILTER_ID, version: detail.version, status: 'live' });

    const file = await request.get(`/download/filter/${FILTER_ID}`);
    expect(file.status()).toBe(200);
    expect(file.headers()['content-disposition']).toBe('attachment; filename="Abyssal Tide Brazier.filter"');
    expect(await file.text()).toBe(body);
  });

  test('a filter that does not exist is a clear 404', async ({ request }) => {
    for (const path of ['/api/filters/no-such-filter', '/api/filters/no-such-filter/text', '/download/filter/no-such-filter']) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(404);
      expect((await res.json()).error.code, path).toBe('not_found');
    }
  });

  test('the changes feed lists filters with a version and a hash', async ({ request }) => {
    const res = await request.get('/api/changes?since=0');
    expect(res.status()).toBe(200);
    const { entries } = await res.json();
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries.slice(0, 20)) {
      expect(e.id).toMatch(/^flt_/);
      expect(e.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(e.hash).toMatch(/^sha256:[0-9a-f]{64}$/);
    }
    // Nothing has changed since the far future.
    expect((await (await request.get('/api/changes?since=99999999999')).json()).entries).toEqual([]);
  });
});

test.describe('API: the desktop app', () => {
  test('the catalog has the seven strictness levels', async ({ request }) => {
    const c = await (await request.get('/api/catalog')).json();
    expect(c.sha).toBe(`own-${c.release.version}`);
    expect(c.filters.map((f: { level: number }) => f.level)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(c.filters[0].default_name).toBe('PoE2 Filters Bonfire');
  });

  test('main looks list the looks, classes and sound choices', async ({ request }) => {
    const m = await (await request.get('/api/main-looks')).json();
    expect(m.looks.length).toBeGreaterThan(20);
    expect(m.looks[0]).toMatchObject({ id: 'ember', name: 'Emberforge' });
    for (const look of m.looks) expect(look.swatch.every((c: string) => /^#[0-9a-f]{6}$/i.test(c)), look.id).toBe(true);
    expect(m.classes).toEqual(expect.arrayContaining(['Warrior', 'Witch', 'Monk', 'Ranger']));
    expect(m.gameSounds.length).toBeGreaterThan(0);
  });

  test('a main filter is built for a look, a strictness and a class', async ({ request }) => {
    const plain = await request.get('/api/main-filter?look=ember&level=3');
    expect(plain.status()).toBe(200);
    const text = await plain.text();
    expectFilterText(text);
    expect(text).toContain('EMBERFORGE TORCH');

    const witch = await (await request.get('/api/main-filter?look=ember&level=3&cls=Witch')).text();
    expectFilterText(witch);
    expect(witch).toContain('EMBERFORGE TORCH (WITCH)');
    expect(witch).not.toBe(text);

    // A stricter filter is a different filter.
    const strictest = await (await request.get('/api/main-filter?look=ember&level=6')).text();
    expectFilterText(strictest);
    expect(strictest).not.toBe(text);
  });

  test('a main filter refuses choices that do not exist', async ({ request }) => {
    const bad: [string, string][] = [
      ['look=ember&level=9', 'bad_level'],
      ['look=ember&level=x', 'bad_level'],
      ['look=ember&level=3&cls=Nobody', 'bad_class'],
      ['look=no-such-look&level=3', 'bad_look'],
      ['look=ember&level=3&size=huge', 'bad_size'],
      ['look=ember&level=3&pack=no-such-pack', 'bad_pack'],
    ];
    for (const [query, code] of bad) {
      const res = await request.get(`/api/main-filter?${query}`);
      expect(res.status(), query).toBe(400);
      expect((await res.json()).error.code, query).toBe(code);
    }
  });

  test('older apps still get an answer about style changes', async ({ request }) => {
    const res = await request.get('/api/filter-changes');
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ version: null, released_at: null, styles: {}, levels: {}, filters: {} });
  });
});

test.describe('API: what is closed', () => {
  test('account routes need a sign-in', async ({ request }) => {
    for (const path of ['/api/me', '/api/selections', '/api/custom-filters', '/api/account-filters']) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(401);
      expect((await res.json()).error.code, path).toBe('unauthorized');
    }
    const write = await request.put('/api/selections', { data: { selections: [] } });
    expect(write.status()).toBe(401);
  });

  test('the admin routes are closed to visitors', async ({ request }) => {
    const res = await request.get('/api/admin/overview');
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });

  test('retired publishing routes say they are retired', async ({ request }) => {
    for (const path of ['/api/publish', '/api/charts', '/api/my-filters']) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(410);
      expect((await res.json()).error.code, path).toBe('retired');
    }
  });

  test('sign-in with pathofexile.com is off', async ({ request }) => {
    expect((await request.get('/oauth/start')).status()).toBe(404);
  });

  test('a wrong tester code is refused', async ({ request }) => {
    const res = await request.post('/api/beta', { data: { code: 'not-a-real-code' } });
    expect(res.status()).toBe(403);
    expect((await res.json()).error.code).toBe('beta');
  });

  test('a bug report with nothing in it is refused', async ({ request }) => {
    const res = await request.post('/api/report', { data: {} });
    expect(res.status()).toBe(400);
    expect((await res.json()).error.code).toBe('bad_kind');
  });

  test('too many requests in a minute are slowed down', async ({ request }) => {
    // A visitor of its own, new on every run, so a second run within the minute starts from zero.
    const headers = { 'cf-connecting-ip': `10.250.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` };
    const statuses: number[] = [];
    for (let i = 0; i < 75; i++) statuses.push((await request.get('/api/main-looks', { headers })).status());
    expect(statuses[0]).toBe(200);
    expect(statuses).toContain(429);
    const limited = await request.get('/api/main-looks', { headers });
    expect(limited.status()).toBe(429);
    expect(limited.headers()['retry-after']).toBe('60');
    expect((await limited.json()).error.code).toBe('rate_limited');
    // Other visitors are not held back by it.
    expect((await request.get('/api/main-looks')).status()).toBe(200);
  });
});

test.describe('Pages and files the Worker answers itself', () => {
  test('robots.txt, the sitemap and the changelog feed', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Sitemap: https://poe2filters.com/sitemap.xml');

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.headers()['content-type']).toContain('xml');
    const xml = await sitemap.text();
    expect(xml).toContain('<loc>https://poe2filters.com/filters</loc>');
    expect(xml).toContain(`<loc>https://poe2filters.com/f/`);
    expect(xml.match(/<url>/g)!.length).toBeGreaterThan(50);

    const feed = await request.get('/changelog.xml');
    expect(feed.headers()['content-type']).toContain('application/atom+xml');
    expect(await feed.text()).toMatch(/<feed[^>]*>[\s\S]*<entry>/);
  });

  test('old addresses lead to the new pages', async ({ request }) => {
    const moved: [string, string][] = [
      ['/lootsync', '/adaptive'],
      ['/auto-strictness', '/adaptive'],
      ['/de/lootsync', '/de/adaptive'],
      ['/publish', '/filters'],
      ['/charts', '/filters'],
    ];
    for (const [from, to] of moved) {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status(), from).toBe(301);
      expect(new URL(res.headers()['location']).pathname, from).toBe(to);
    }
  });

  test('pages carry their own title and share card', async ({ request }) => {
    const home = await (await request.get('/')).text();
    expect(home).toMatch(/<title>[^<]*PoE2 Filters[^<]*<\/title>/);
    expect(home).toMatch(/<meta property="og:title" content="[^"]+"/);
    expect(home).toContain('<link rel="canonical" href="https://poe2filters.com/"');

    const filter = await (await request.get(`/f/${FILTER_ID}`)).text();
    expect(filter).toMatch(/<title>Abyssal Tide Brazier[^<]*<\/title>/);
  });

  test('unknown pages and filters are real 404s', async ({ request }) => {
    for (const path of ['/no-such-page', '/f/no-such-filter', '/dashboard']) {
      const res = await request.get(path, { headers: { accept: 'text/html' } });
      expect(res.status(), path).toBe(404);
      expect(res.headers()['content-type'], path).toContain('text/html');
    }
  });
});
