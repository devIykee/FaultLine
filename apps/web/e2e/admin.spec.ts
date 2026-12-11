import { expect, type Page, test } from '@playwright/test';

/** The admin panel (ADMIN_PASSWORD is set in playwright.config.ts) and the Street Rate switch. */
const PASSWORD = 'e2e-admin-password';

async function signIn(page: Page) {
  await page.goto('/admin/login');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function setStreetRate(page: Page, on: boolean) {
  await page.goto('/admin');
  const row = page.locator('li', { has: page.getByRole('heading', { name: /Street Rate on the site/ }) });
  const btn = row.getByRole('button', { name: on ? /Turn on/ : /Turn off/ });
  if (await btn.count()) {
    await btn.click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toContainText(
      on ? 'now on' : 'now off',
    );
  }
}

test('admin needs a password and rejects a wrong one', async ({ page, request }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('#login-error')).toHaveText('That password is wrong.');
  // The page itself never renders admin figures without a session.
  const r = await request.get('/admin', { maxRedirects: 0 });
  expect(r.status()).toBeGreaterThanOrEqual(300);
  expect(await r.text()).not.toContain('System health');
});

test('the admin page shows health, Seismograph, usage and receipts, and no secret values', async ({
  page,
}) => {
  await signIn(page);
  for (const h of [
    'Features',
    'System health',
    'Seismograph',
    'CoinGecko usage',
    'Receipts',
    'Configuration',
  ])
    await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
  await expect(page.getByText(PASSWORD)).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test('turning Street Rate off removes it from the site; turning it on brings it back', async ({
  page,
  request,
}) => {
  await signIn(page);
  try {
    await setStreetRate(page, false);

    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Sections' }).first()).not.toContainText('Street Rate');
    await expect(page.getByRole('heading', { name: 'Open rifts' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Bursts in the last 24 hours' })).toBeVisible();
    await expect(page.locator('a[href^="/street-rate"]')).toHaveCount(0);
    await expect(page.locator('h1')).not.toContainText(/rift/i);

    for (const path of ['/street-rate', '/street-rate/inr', '/api/street-rate', '/api/street-rate/inr'])
      expect((await request.get(path)).status(), path).toBe(404);

    for (const path of ['/track-record', '/about', '/watchlist', '/alerts']) {
      await page.goto(path);
      await expect(page.locator('a[href^="/street-rate"]'), path).toHaveCount(0);
    }
    await page.goto('/track-record');
    await expect(page.getByRole('heading', { name: 'Street Rate' })).toHaveCount(0);
    await page.goto('/about');
    await expect(page.getByRole('heading', { name: 'How Street Rate works' })).toHaveCount(0);
  } finally {
    await setStreetRate(page, true);
  }
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Sections' }).first()).toContainText('Street Rate');
  expect((await request.get('/street-rate')).status()).toBe(200);
});
