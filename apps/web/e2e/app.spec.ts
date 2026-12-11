import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Browser, expect, type Page, test } from '@playwright/test';

const SCREENS = join(dirname(fileURLToPath(import.meta.url)), '../../../docs/screens');

/** Pages discovered from the sample data: ids change on every server start, so the tests follow links. */
type Urls = Record<'home' | 'burst' | 'market' | 'rift' | 'exchange' | 'receipt', string> & {
  others: string[];
};
let urls: Urls;

/** Collects console errors and uncaught exceptions, CSP violations included. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${new URL(page.url()).pathname}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`${new URL(page.url()).pathname}: ${String(e)}`));
  return errors;
}

/** Lets client code hydrate. The live feed keeps a connection open, so "networkidle" never comes. */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('load');
  await page.waitForTimeout(600);
}

async function hrefOf(page: Page, name: RegExp): Promise<string> {
  const href = await page.getByRole('link', { name }).first().getAttribute('href');
  if (!href) throw new Error(`No link named ${name}`);
  return new URL(href, page.url()).pathname + new URL(href, page.url()).search;
}

async function discover(browser: Browser): Promise<Urls> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('/');
  const burst = await hrefOf(page, /^See the burst$/);
  const rift = (await page
    .locator('section[aria-labelledby="rifts"] a[href^="/street-rate/"]')
    .first()
    .getAttribute('href'))!;
  await page.goto(burst);
  const market = await hrefOf(page, /^Open the .+ market$/);
  await page.goto(rift);
  const exchange = await hrefOf(page, /^See the route$/);
  const receipt = (await page.locator('a[href^="/receipts/"]').first().getAttribute('href'))!;
  await page.close();
  return {
    home: '/',
    burst,
    market,
    rift,
    exchange,
    receipt,
    others: ['/seismograph', '/street-rate', '/track-record', '/about', '/watchlist', '/alerts'],
  };
}

test.beforeAll(async ({ browser }) => {
  urls = await discover(browser);
});

/** Presses Tab until the target has focus, so a journey uses the keyboard alone. */
async function tabTo(page: Page, name: RegExp, role: 'link' | 'tab' = 'link'): Promise<void> {
  const target = page.getByRole(role, { name }).first();
  await expect(target).toBeVisible();
  for (let i = 0; i < 250; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`Tab never reached ${name}`);
}

async function walkTabs(page: Page): Promise<void> {
  await tabTo(page, /.+/, 'tab');
  const tabs = page.getByRole('tablist', { name: 'What you can do' }).getByRole('tab');
  const n = await tabs.count();
  expect(n).toBe(3);
  for (let i = 0; i < n; i++) {
    const focused = page.locator('[role="tab"]:focus');
    await expect(focused).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await page.keyboard.press('ArrowRight');
  }
}

test('every page renders with no console errors and the CoinGecko credit', async ({ page }) => {
  const errors = watchErrors(page);
  const all = [urls.home, urls.burst, urls.market, urls.rift, urls.exchange, urls.receipt, ...urls.others];
  for (const url of all) {
    const res = await page.goto(url);
    expect(res?.status(), url).toBe(200);
    await expect(page.locator('h1').first(), url).toBeVisible();
    await expect(page.getByRole('link', { name: 'Data by CoinGecko API' }), url).toBeVisible();
    await expect(page.getByText('Sample data').first(), url).toBeVisible();
    await settle(page);
  }
  expect(errors).toEqual([]);
});

test('burst journey works by keyboard alone', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await tabTo(page, /^See the burst$/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/seismograph\/[^/]+$/);
  await tabTo(page, /^Open the .+ market$/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/market\//);
  await walkTabs(page);
  expect(errors).toEqual([]);
});

test('rift journey works by keyboard alone', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/street-rate');
  await tabTo(page, /India/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/street-rate\/inr(\?.*)?$/);
  await tabTo(page, /^See the route$/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/exchange\//);
  await walkTabs(page);
  expect(errors).toEqual([]);
});

test('Today never leads with a Low confidence signal or a zero', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).not.toHaveText(/^(0|No) /);
  const hero = page.locator('section[aria-labelledby="hero"]');
  if (await hero.count()) await expect(hero.locator('.badge-low')).toHaveCount(0);
});

test('a watched market survives a reload and shows on the Watchlist', async ({ page }) => {
  await page.goto(urls.market);
  await page.getByRole('tab', { name: 'Watch' }).click();
  await page.getByRole('button', { name: /^Add .+ to your watchlist$/ }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Watch' }).click();
  await expect(page.getByRole('button', { name: 'Remove from watchlist' })).toBeVisible();
  await page.goto('/watchlist');
  await expect(page.getByRole('link', { name: / market$/ })).toHaveAttribute(
    'href',
    new RegExp(urls.market.split('?')[0]!),
  );
});

test('reduced motion shows the trace with no animation', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/seismograph');
  const trace = page.locator('.trace-in').first();
  await expect(trace).toBeVisible();
  expect(await trace.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  await ctx.close();
});

for (const width of [390, 360]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const all = [urls.home, urls.burst, urls.market, urls.rift, urls.exchange, urls.receipt, ...urls.others];
    for (const url of all) {
      await page.goto(url);
      await settle(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, url).toBeLessThanOrEqual(0);
    }
  });
}

test('screenshots at 1440 and 390, light and dark', async ({ browser }) => {
  mkdirSync(SCREENS, { recursive: true });
  const pages = {
    today: urls.home,
    'street-rate': '/street-rate',
    burst: urls.burst,
    market: urls.market,
    rift: urls.rift,
    exchange: urls.exchange,
  };
  for (const colorScheme of ['light', 'dark'] as const)
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ] as const) {
      // The globe is part of the look, so these run with motion on and wait for it.
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: 2,
        colorScheme,
      });
      const page = await ctx.newPage();
      for (const [name, url] of Object.entries(pages)) {
        await page.goto(url);
        await settle(page);
        if (name === 'street-rate' || name === 'today') await page.waitForTimeout(4000);
        await page.screenshot({ path: join(SCREENS, `${name}-${w}-${colorScheme}.png`), fullPage: true });
      }
      await ctx.close();
    }
});

test('Blink: actions.json, the burst Action and its share images answer with the CORS headers', async ({
  request,
}) => {
  const id = urls.burst.split('/').pop()!;
  const rules = await request.get('/actions.json');
  expect(rules.headers()['access-control-allow-origin']).toBe('*');
  expect((await rules.json()).rules[0]).toEqual({ pathPattern: '/burst/*', apiPath: '/api/actions/burst/*' });
  const pre = await request.fetch(`/api/actions/burst/${id}`, { method: 'OPTIONS' });
  expect(pre.headers()['access-control-allow-methods']).toBe('GET,POST,PUT,OPTIONS');
  const get = await request.get(`/api/actions/burst/${id}`);
  expect(get.headers()['x-blockchain-ids']).toMatch(/^solana:/);
  const action = await get.json();
  expect(action.type).toBe('action');
  expect(action.links.actions).toHaveLength(4);
  const bad = await request.post(`/api/actions/burst/${id}?amount=9`, { data: { account: 'x' } });
  expect(bad.status()).toBe(400);
  for (const img of [
    `/api/og/burst/${id}`,
    `/api/og/burst/${id}?square=1`,
    `/api/og${urls.rift.replace('/street-rate', '/rift')}`,
  ]) {
    const r = await request.get(img);
    expect(r.status(), img).toBe(200);
    expect(r.headers()['content-type']).toBe('image/png');
  }
});
