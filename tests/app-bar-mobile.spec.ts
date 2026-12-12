import { expect, test } from '@playwright/test';
import { focused, waitForScene } from './helpers';

// The owner, 10 Dec 2026, of the row under the card in the iPhone app: "Optimize this bar. Move the saving
// peral inside the card on the top right." Runs in the mobile project (playwright.config.ts).
test.use({ viewport: { width: 402, height: 874 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { Capacitor: { isNativePlatform: () => true }, __DURAR_MOCK__: true });
    localStorage.setItem(
      'durar-mock-db',
      JSON.stringify({
        users: [{ id: 'u', email: 'phone@example.com', password: 'x', verified: true, provider: 'email' }],
        sessionUserId: 'u',
        saved: {},
        outbox: [],
      }),
    );
  });
});

test('the save pearl sits inside the card’s top-right corner, and saves', async ({ page }) => {
  await page.goto('/word/najm');
  await waitForScene(page);
  const pearl = page.locator('.corner-anchor').getByTestId('save-button');
  await expect(page.locator('.corner-anchor')).toHaveAttribute('data-visible', 'true', { timeout: 15000 });
  const [left, top, right] = (await page.locator('.save-anchor').getAttribute('data-card'))!.split(',').map(Number);
  const box = (await pearl.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  // Inside the card, in its top-right corner (within about a sixth of its width and height).
  expect(cx).toBeLessThan(right);
  expect(cx).toBeGreaterThan(right - (right - left) / 6);
  expect(cy).toBeGreaterThan(top);
  expect(cy).toBeLessThan(top + (right - left) / 6);
  await pearl.tap();
  await expect(pearl).toHaveAttribute('aria-pressed', 'true');
  await expect(focused(page)).toHaveAttribute('data-slug', 'najm');
});

test('the row under the card: both speakers, Letters, Words to learn and Share, no pearl', async ({ page }) => {
  await page.goto('/word/najm');
  await waitForScene(page);
  const row = page.locator('.save-anchor .card-actions');
  await expect(row.getByTestId('save-button')).toHaveCount(0);
  await expect(row.getByTestId('speak-word')).toBeVisible();
  await expect(row.getByTestId('speak-sentence')).toBeVisible();
  await expect(row.getByTestId('words-button')).toBeVisible();
  await expect(row.getByTestId('share-button')).toBeVisible();
  // No wider than the card.
  const [left, , right] = (await page.locator('.save-anchor').getAttribute('data-card'))!.split(',').map(Number);
  expect((await row.boundingBox())!.width).toBeLessThanOrEqual(right - left);
});
