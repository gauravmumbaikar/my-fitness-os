import { expect, test } from '@playwright/test';

const ROUTES = ['/', '/nutrition', '/workouts', '/body', '/habits', '/calendar', '/analytics', '/settings'];

test.describe('My Fitness OS E2E Audit', () => {
  test('all routes render with zero console errors and zero horizontal overflow', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    for (const route of ROUTES) {
      await page.goto(route);
      await expect(page).toHaveTitle(/My Fitness OS/);
      await page.waitForSelector('h1');

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth, `Horizontal overflow on ${route}`).toBeLessThanOrEqual(
        overflow.innerWidth + 1
      );
    }

    expect(errors, `Console/page errors: ${errors.join(' | ')}`).toEqual([]);
  });

  test('water quick-add persists across reload via IndexedDB', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '+250 ml' }).click();
    await expect(page.getByText('250 / 3000 ml')).toBeVisible();

    await page.reload();
    await expect(page.getByText('250 / 3000 ml')).toBeVisible();
  });

  test('custom habit category, custom habit, completion, calendar filter, and Manage App Data work end-to-end', async ({
    page,
  }) => {
    // 1. Create custom category & habit
    await page.goto('/habits');
    await page.getByRole('button', { name: /Categories/ }).click();
    await page.getByRole('button', { name: 'New Category' }).click();
    await page.getByPlaceholder('e.g. Mindfulness').fill('Mindfulness');
    await page.getByRole('button', { name: 'Create Category' }).click();
    await expect(page.getByText('Mindfulness')).toBeVisible();

    await page.getByRole('button', { name: /^Habits/ }).click();
    await page.getByRole('button', { name: 'New Habit' }).click();
    await expect(page.getByPlaceholder('e.g. 10,000 steps')).toBeInViewport();
    await page.getByPlaceholder('e.g. 10,000 steps').fill('Evening Reading');
    await page.locator('form select').first().selectOption({ label: 'Mindfulness' });
    await page.getByPlaceholder('e.g. 30 min, 3 L, 20 pages').fill('20 pages');
    await page.getByRole('button', { name: 'Create Habit' }).click();
    await expect(page.getByText('Evening Reading')).toBeVisible();

    // Mark completed for today and wait for IndexedDB write before reload
    const card = page.locator('div.card-surface', { hasText: 'Evening Reading' }).first();
    await card.getByRole('button', { name: 'Completed' }).click();
    await expect(card.getByText('1d streak')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Evening Reading')).toBeVisible();

    // 2. Verify Habit Calendar Views & Category Filter
    await page.goto('/calendar');
    await page.getByRole('button', { name: 'year', exact: true }).click();
    await expect(page.getByText(/Jan \d{4}/)).toBeVisible();
    await page.getByRole('button', { name: 'month', exact: true }).click();

    await page.getByRole('button', { name: /Filters/ }).click();
    await page.locator('select').first().selectOption({ label: 'Mindfulness' });
    await expect(page.getByText('Habit-Specific Streaks (1)')).toBeVisible();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();

    // 3. Verify Manage App Data in Settings
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Manage App Data' }).click();
    await expect(page.getByPlaceholder('Search data sections...')).toBeVisible();
    await expect(page.getByText('Evening Reading')).toBeVisible();
    await expect(page.getByText(/Refs: 1 habit log/)).toBeVisible();
  });

  test('PWA manifest, PNG icons, service worker, and offline reload work', async ({
    page,
    context,
    baseURL,
  }) => {
    const manifestRes = await page.request.get(`${baseURL}/manifest.webmanifest`);
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe('My Fitness OS');
    expect(manifest.display).toBe('standalone');

    for (const icon of ['/pwa-192x192.png', '/pwa-512x512.png', '/pwa-maskable-512x512.png']) {
      const res = await page.request.get(`${baseURL}${icon}`);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toContain('image/png');
    }

    const swRes = await page.request.get(`${baseURL}/sw.js`);
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()['content-type']).toContain('javascript');

    // Load page online so Service Worker activates and precaches assets
    await page.goto('/');
    await page.waitForSelector('h1');
    const swReady = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg.active);
    });
    expect(swReady).toBe(true);

    // Go offline and reload — app shell must still load cleanly!
    await context.setOffline(true);
    try {
      await page.reload();
      await page.waitForSelector('h1');
      await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });
});
