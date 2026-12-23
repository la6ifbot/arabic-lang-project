import { expect, test } from '@playwright/test';

// durar.space/app: the link to share for the iPhone app, with its own preview picture (the owner, 23 Dec 2026).
test('the page to share: its own picture for WhatsApp, and the App Store button', async ({ page, request }) => {
  const blocked: string[] = [];
  page.on('console', (m) => m.type() === 'error' && blocked.push(m.text()));
  await page.goto('/app');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Durar');
  await expect(page.getByRole('link', { name: 'Get it on the App Store' })).toHaveAttribute('href', 'https://apps.apple.com/app/id6844095030');
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toMatch(/^https:\/\/.+\/app-preview\.jpg$/);
  await expect(page.locator('meta[property="og:image:type"]')).toHaveAttribute('content', 'image/jpeg');
  const picture = await request.get(new URL(image!).pathname);
  expect(picture.headers()['content-type']).toBe('image/jpeg');
  // WhatsApp skips heavy pictures.
  expect((await picture.body()).length).toBeLessThan(300_000);
  expect(blocked).toEqual([]);
  await page.getByRole('link', { name: 'open Durar in your browser' }).click();
  await expect(page.getByTestId('scene')).toBeVisible();
});
