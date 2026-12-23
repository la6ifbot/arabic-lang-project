import { expect, test, type Page } from '@playwright/test';
import { waitForScene } from './helpers';

// A first visit in the iPhone app (the owner, 23 Dec 2026). Users: "the intro page has a bit of shaking"; and
// "make the users aware that they can press the letter to open up the card. It's not known for new users, or
// also it's not in ?". Runs in the mobile project, with nothing remembered on the phone.
test.use({ viewport: { width: 402, height: 874 }, storageState: { cookies: [], origins: [] } });

const asApp = (page: Page, ar = false) =>
  page.addInitScript((ar) => {
    Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
    if (ar) localStorage.setItem('durar-ui-lang', 'ar');
  }, ar);

/** Where the bubble is, every 100 ms for `ms`. */
async function track(page: Page, ms: number) {
  const seen: { x: number; y: number }[] = [];
  for (let t = 0; t < ms; t += 100) {
    const b = (await page.locator('.tour-bubble').boundingBox())!;
    seen.push({ x: b.x, y: b.y });
    await page.waitForTimeout(100);
  }
  const spread = (k: 'x' | 'y') => Math.max(...seen.map((p) => p[k])) - Math.min(...seen.map((p) => p[k]));
  return Math.max(spread('x'), spread('y'));
}

test('the walk-through holds still while the card bobs on the water', async ({ page }) => {
  await asApp(page);
  await page.goto('/');
  await expect(page.getByTestId('tour')).toBeVisible({ timeout: 20000 });
  await waitForScene(page);
  // The card's step, then the word's: past the bubble's rise, it doesn't move.
  await page.waitForTimeout(1500);
  expect(await track(page, 3000)).toBeLessThan(2);
  await page.getByTestId('tour').getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('tour')).toHaveAttribute('data-step', 'word');
  await page.waitForTimeout(1500);
  expect(await track(page, 3000)).toBeLessThan(2);
});

test('a ripple on the word until it is tapped, and the "?" box starts with it', async ({ page }) => {
  await asApp(page);
  // A shared word: no walk-through over it.
  await page.goto('/word/mawrid');
  await waitForScene(page);
  const tap = page.getByTestId('word-tap');
  await expect(tap).toHaveAttribute('data-visible', 'true', { timeout: 15000 });
  const ring = page.locator('.word-tap-ring');
  expect(await ring.evaluate((el) => getComputedStyle(el).animationName)).toBe('word-tap-ring');
  const [hx, hy] = (await page.locator('.save-anchor').getAttribute('data-head'))!.split(',').map(Number);
  const box = (await ring.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - hx)).toBeLessThan(30);
  expect(Math.abs(box.y + box.height / 2 - hy)).toBeLessThan(30);

  await page.getByTestId('help-button').click();
  const items = page.getByTestId('help-box').locator('.help-list > li');
  const tops = await items.evaluateAll((els) => els.map((el) => ({ top: el.getBoundingClientRect().top, text: el.textContent ?? '' })));
  const first = tops.reduce((a, b) => (b.top < a.top ? b : a));
  expect(first.text).toContain('Tap the Arabic word');
});

test('in Arabic, the "?" box starts with the word too', async ({ page }) => {
  await asApp(page, true);
  await page.goto('/word/mawrid');
  await waitForScene(page);
  await page.getByTestId('help-button').click();
  await expect(page.getByTestId('help-box').locator('.help-list > li').first()).toContainText('اضغط على الكلمة العربية الكبيرة');
});
