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
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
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
  const rift = await hrefOf(page, /^See the rift$/);
  const receipt = await hrefOf(page, /^Recorded on Solana/);
  await page.goto(burst);
  const market = await hrefOf(page, /^Open the .+ market$/);
  await page.goto(rift);
  const exchange = await hrefOf(page, /^Open the .+ market$/);
  await page.close();
  return {
    home: '/',
    burst,
    market,
    rift,
    exchange,
    receipt,
    others: ['/seismograph', '/street-rate', '/track-record', '/about'],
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

async function journeySteps(page: Page): Promise<string[]> {
  return page
    .locator('nav[aria-label="Your journey"] li[aria-current="step"]')
    .evaluateAll((els) =>
      els.map((e) => (e.textContent ?? '').replace(/:.*$/, '').replace(/^\d/, '').trim()),
    );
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
  expect(await journeySteps(page)).toEqual(['Discover']);
  await tabTo(page, /^See the burst$/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/seismograph\/[^/]+$/);
  expect(await journeySteps(page)).toEqual(['Investigate', 'Connect']);
  await tabTo(page, /^Open the .+ market$/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/market\//);
  expect(await journeySteps(page)).toEqual(['Evaluate', 'Act']);
  await walkTabs(page);
  expect(errors).toEqual([]);
});

test('rift journey works by keyboard alone', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await tabTo(page, /^See the rift$/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/street-rate\/[^/]+(\?.*)?$/);
  expect(await journeySteps(page)).toEqual(['Investigate', 'Connect']);
  await tabTo(page, /^Open the .+ market$/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/exchange\//);
  expect(await journeySteps(page)).toEqual(['Evaluate', 'Act']);
  await walkTabs(page);
  expect(errors).toEqual([]);
});

test('home cards have no trade button', async ({ page }) => {
  await page.goto('/');
  const cards = page.getByTestId('worth-card');
  expect(await cards.count()).toBeGreaterThan(0);
  await expect(cards.getByRole('button', { name: /trade|swap|buy|sell/i })).toHaveCount(0);
  await expect(cards.getByRole('link', { name: /trade|swap|buy|sell/i })).toHaveCount(0);
});

test('"Add to watchlist" survives a reload and the watched item shows first in Worth a look', async ({
  page,
}) => {
  await page.goto(urls.market);
  await page.getByRole('tab', { name: 'Watch' }).click();
  await page.getByRole('button', { name: 'Add to watchlist' }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Watch' }).click();
  await expect(page.getByRole('button', { name: 'Remove from watchlist' })).toBeVisible();
  // The market belongs to the burst at urls.burst, so that burst's card is pinned first.
  await page.goto('/');
  const first = page.getByTestId('worth-card').first();
  await expect(first.getByRole('link', { name: /^See the burst$/ })).toHaveAttribute('href', urls.burst);
  await expect(first).toContainText('Watching');
});

test('reduced motion shows the trace with no animation', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/');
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

test('screenshots at 1440 and 390', async ({ browser }) => {
  mkdirSync(SCREENS, { recursive: true });
  const pages = {
    home: urls.home,
    burst: urls.burst,
    market: urls.market,
    rift: urls.rift,
    exchange: urls.exchange,
  };
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    });
    const page = await ctx.newPage();
    for (const [name, url] of Object.entries(pages)) {
      await page.goto(url);
      await settle(page);
      await page.screenshot({ path: join(SCREENS, `${name}-${w}.png`), fullPage: true });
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
