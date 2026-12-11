import { type BrowserContextOptions, expect, type Page, test } from '@playwright/test';

/** The Street Rate globe: 3D on capable devices, the 2D map everywhere else, linked to the table. */

async function streetRate(page: Page) {
  await page.goto('/street-rate');
  await page.waitForLoadState('load');
}
const ready = (page: Page) => page.locator('.globe-layer[data-ready] canvas');

test('the globe replaces the 2D map once idle, with a summary for screen readers', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await streetRate(page);
  const box = page.locator('.globe-box');
  const before = await box.boundingBox();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  // No layout shift: the box keeps its size when the globe arrives.
  expect(await box.boundingBox()).toEqual(before);
  await expect(page.locator('.globe-fill[role="img"]')).toHaveAttribute(
    'aria-label',
    /^Globe showing \d+ open rifts?\./,
  );
  // Every label carries its sign, never colour alone.
  for (const t of await page.locator('.globe-label').allTextContents()) expect(t).toMatch(/[+−]\d+\.\d%$/);
});

test('globe labels match the table', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await streetRate(page);
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  const rows = await page
    .locator('tbody tr')
    .evaluateAll((trs) =>
      Object.fromEntries(
        trs.map((tr) => [
          tr.querySelector('td:nth-child(2) span:nth-child(2)')?.textContent,
          tr.children[2]?.textContent,
        ]),
      ),
    );
  for (const t of await page.locator('.globe-label').allTextContents()) {
    const m = t.match(/ (.+) ([+−]\d+\.\d%)$/);
    expect(m, t).not.toBeNull();
    expect(rows[m![1]!]?.replace('-', '−'), t).toBe(m![2]);
  }
});

test('hovering the globe lights the row, and a click opens the country', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await streetRate(page);
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await page.mouse.move(2, 2);
  await page.waitForTimeout(400);
  const at = await page.evaluate(() => {
    const l = [...document.querySelectorAll<HTMLElement>('.globe-label')].find(
      (e) => e.style.opacity === '1',
    );
    if (!l) return null;
    const r = l.getBoundingClientRect();
    return { fiat: l.dataset.fiat!, x: r.left - 10, y: r.top + r.height / 2 };
  });
  expect(at).not.toBeNull();
  await page.mouse.move(at!.x, at!.y);
  await expect(page.locator('tbody tr.is-hot')).toHaveCount(1);
  await expect(page.locator('.globe-tip')).toContainText('Premium');
  await page.mouse.click(at!.x, at!.y);
  await page.waitForURL(new RegExp(`/street-rate/${at!.fiat.toLowerCase()}`));
});

test('the globe never captures page scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await streetRate(page);
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  const b = (await page.locator('.globe-box').boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test('the render loop stops offscreen and in a hidden tab', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => {
    const w = window as unknown as { __raf: number };
    w.__raf = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      w.__raf++;
      return raf(cb);
    };
  });
  const page = await ctx.newPage();
  await streetRate(page);
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  const frames = async () => {
    const a = await page.evaluate(() => (window as unknown as { __raf: number }).__raf);
    await page.waitForTimeout(1500);
    return (await page.evaluate(() => (window as unknown as { __raf: number }).__raf)) - a;
  };
  await page.mouse.move(2, 2);
  expect(await frames()).toBeGreaterThan(10);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  expect(await frames()).toBeLessThan(3);
  await page.evaluate(() => scrollTo(0, 0));
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  expect(await frames()).toBeLessThan(3);
  await ctx.close();
});

const fallbacks: [string, BrowserContextOptions, (() => void) | null][] = [
  ['reduced motion', { reducedMotion: 'reduce' }, null],
  ['the Off setting', {}, () => localStorage.setItem('faultline.globe.v1', 'off')],
  ['low memory', {}, () => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 })],
  [
    'Save-Data',
    {},
    () => Object.defineProperty(navigator, 'connection', { get: () => ({ saveData: true }) }),
  ],
];
for (const [name, opts, init] of fallbacks)
  test(`${name} gives the 2D map`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    await streetRate(page);
    await page.waitForTimeout(4000);
    await expect(page.locator('.globe-flat svg').first()).toBeVisible();
    await expect(page.locator('.globe-3d canvas')).toHaveCount(0);
    await ctx.close();
  });

test('Hide globe is remembered', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await streetRate(page);
  await page.getByRole('button', { name: 'Hide globe' }).click();
  await expect(page.locator('.globe-box')).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Show globe' })).toBeVisible();
  await expect(page.locator('.globe-box')).toBeHidden();
});

test('phones keep the globe behind the Map toggle and load nothing until it opens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await streetRate(page);
  await page.waitForTimeout(3000);
  await expect(page.locator('.globe-box')).toBeHidden();
  await expect(page.locator('.globe-3d canvas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(page.locator('.globe-box')).toBeVisible();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
});

test('Today shows the globe card on desktop and a 2D list on phones', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Where rifts are open' })).toBeVisible();
  await expect(ready(page)).toBeVisible({ timeout: 15_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForTimeout(3000);
  await expect(page.locator('section[aria-labelledby="where"] ul a').first()).toBeVisible();
  await expect(page.locator('.globe-3d canvas')).toHaveCount(0);
});
