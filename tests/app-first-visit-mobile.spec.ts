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
    if (location.pathname !== '/') localStorage.setItem('durar-journey', '{"goal":5}');
  }, ar);

/**
 * How many times in `ms` the walk-through moves its bubble: its own `translate`, read every frame (not the
 * glide in between). Shaking was a move each time the bobbing card shifted a pixel; now it stays put, and
 * moves (once, gliding) only if its target really moves, as when a slow machine finishes drawing late.
 */
function moves(page: Page, ms: number) {
  return page.evaluate(
    (ms) =>
      new Promise<number>((done) => {
        const at = () => document.querySelector<HTMLElement>('.tour-bubble')?.style.translate ?? '';
        let last = at();
        let n = 0;
        const start = performance.now();
        const frame = () => {
          const now = at();
          if (now !== last) {
            n++;
            last = now;
          }
          if (performance.now() - start < ms) requestAnimationFrame(frame);
          else done(n);
        };
        requestAnimationFrame(frame);
      }),
    ms,
  );
}

test('the walk-through holds still while the card bobs on the water', async ({ page }) => {
  await asApp(page);
  await page.goto('/');
  // The aim comes first (tests/app-journey-mobile.spec.ts).
  await page.getByTestId('welcome-begin').click({ timeout: 20000 });
  await expect(page.getByTestId('tour')).toBeVisible({ timeout: 20000 });
  await waitForScene(page);
  // The card's step, then the word's: past the bubble's rise, it holds still.
  await page.waitForTimeout(1500);
  expect(await moves(page, 3000)).toBeLessThanOrEqual(1);
  await page.getByTestId('tour').getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('tour')).toHaveAttribute('data-step', 'word');
  await page.waitForTimeout(1500);
  expect(await moves(page, 3000)).toBeLessThanOrEqual(1);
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
