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

test('the row under the card: Letters, Words to learn and Share, no speakers and no pearl', async ({ page }) => {
  await page.goto('/word/najm');
  await waitForScene(page);
  const row = page.locator('.save-anchor .card-actions');
  await expect(row.getByTestId('save-button')).toHaveCount(0);
  await expect(row.getByTestId('anatomy-button')).toBeVisible();
  await expect(row.getByTestId('speak-word')).toHaveCount(0);
  await expect(row.getByTestId('speak-sentence')).toHaveCount(0);
  await expect(row.getByTestId('words-button')).toBeVisible();
  await expect(row.getByTestId('share-button')).toBeVisible();
  // No wider than the card.
  const [left, , right] = (await page.locator('.save-anchor').getAttribute('data-card'))!.split(',').map(Number);
  expect((await row.boundingBox())!.width).toBeLessThanOrEqual(right - left);
});

test('a speaker beside the word and one beside its sentence, on the card', async ({ page }) => {
  // The owner, 28 Dec 2026: "i want the button to hear the word and the sentence to be placed next to each one of them".
  await page.route('https://img.durar.space/audio/**', (route) => route.abort());
  await page.goto('/word/najm');
  await waitForScene(page);
  const anchor = page.locator('.save-anchor');
  await expect(anchor).toHaveAttribute('data-words', /ar0\./, { timeout: 15000 });
  const [word, sentence] = ['speak-word', 'speak-sentence'].map((id) => page.locator('.speak-anchor').getByTestId(id));
  await expect(word).toBeVisible();
  await expect(sentence).toBeVisible();
  const middle = async (l: typeof word) => {
    const b = (await l.boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const [w, s] = [await middle(word), await middle(sentence)];
  const [left, top, right, bottom] = (await anchor.getAttribute('data-card'))!.split(',').map(Number);
  const [headX] = (await anchor.getAttribute('data-head'))!.split(',').map(Number);
  const [bandTop, bandBottom] = (await anchor.getAttribute('data-head-band'))!.split(',').map(Number);
  // Right of the word, level with it, inside the card.
  expect(w.x).toBeGreaterThan(headX + 40);
  expect(w.x).toBeLessThan(right - 14);
  expect(w.y).toBeGreaterThan(bandTop);
  expect(w.y).toBeLessThan(bandBottom);
  // Right of the sentence's first word, level with it.
  const first = (await anchor.getAttribute('data-words'))!.match(/ar0\.0@([\d.]+),([\d.]+)/)!.slice(1).map(Number);
  expect(s.x).toBeGreaterThan(left + first[0] * (right - left) + 10);
  expect(s.x).toBeLessThan(right - 14);
  expect(Math.abs(s.y - (top + first[1] * (bottom - top)))).toBeLessThan(16);
});
