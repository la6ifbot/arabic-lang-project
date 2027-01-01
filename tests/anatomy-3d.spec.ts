import { expect, test, type Page } from '@playwright/test';
import { waitForSea } from './accounts';

// The anatomy of a word over the 3D card (the text-only view is in tests/anatomy.spec.ts).

const layer = (page: Page) => page.getByTestId('anatomy');

test.describe('over the 3D card', () => {
  test('a tap on the headword unthreads it, also when the card is pinched up; the button and L work too', async ({ page }) => {
    await page.goto('/word/hilal');
    await waitForSea(page);
    const anchor = page.locator('.save-anchor');

    const tapHeadword = async () => {
      // Let the card finish settling, so the tap lands where the headword is now: its place unchanged for
      // half a second (a fixed wait raced the last move when the speakers loaded sooner, 18 Dec 2026).
      let last = '';
      let since = Date.now();
      await expect
        .poll(
          async () => {
            const now = (await anchor.getAttribute('data-head')) ?? '';
            if (now !== last) [last, since] = [now, Date.now()];
            return Date.now() - since >= 500;
          },
          { timeout: 10_000, intervals: [100] },
        )
        .toBe(true);
      const [x, y] = last.split(',').map(Number);
      await page.mouse.click(x, y);
    };

    await tapHeadword();
    await expect(layer(page)).toBeVisible();
    await expect(page.getByTestId('anatomy-count')).toHaveText('4 letters');
    await page.keyboard.press('Escape');
    await expect(layer(page)).toHaveCount(0);

    // A tap elsewhere on the focused card does nothing.
    const [x, y] = (await anchor.getAttribute('data-head'))!.split(',').map(Number);
    await page.mouse.click(x, y + 260);
    await page.waitForTimeout(300);
    await expect(layer(page)).toHaveCount(0);

    // Pinched up (trackpad pinch = Ctrl + wheel): the headword moves, and a tap on it still opens.
    await page.mouse.move(x, y + 100);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -40);
    await page.keyboard.up('Control');
    await expect(page.getByTestId('scene')).toHaveAttribute('data-zoom', /.+/);
    await page.waitForTimeout(2500);
    await expect(anchor).toHaveAttribute('data-visible', 'true');
    await tapHeadword();
    await expect(layer(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(layer(page)).toHaveCount(0);

    await anchor.getByTestId('anatomy-button').click();
    await expect(layer(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(layer(page)).toHaveCount(0);

    await page.keyboard.press('L');
    await expect(layer(page)).toBeVisible();
  });
});

// Showing that the word can be tapped (src/ui/WordTapHint.tsx): a breathing glow until the first tap,
// and a short hint the first time.
test.describe('“tap the word” glow and hint', () => {
  test.use({
    storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'durar-help-seen', value: '1' }] }] },
  });

  test('the hint shows once and fades, the glow breathes until the word is tapped, then both stop for good', async ({ page }) => {
    await page.goto('/word/hilal');
    await waitForSea(page);
    const tap = page.getByTestId('word-tap');
    const hint = page.getByTestId('word-tap-hint');
    await expect(tap).toHaveAttribute('data-visible', 'true');
    await expect(hint).toHaveAttribute('data-on', 'true');
    await expect(hint).toHaveText('Click the word to see its letters');
    await expect(tap).toHaveAttribute('aria-hidden', 'true');
    expect(await page.locator('.word-tap-glow').evaluate((el) => getComputedStyle(el).animationName)).toBe('word-breathe');
    // It sits over the headword.
    const [hx, hy] = (await page.locator('.save-anchor').getAttribute('data-head'))!.split(',').map(Number);
    const box = (await page.locator('.word-tap-glow').boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - hx)).toBeLessThan(30);
    expect(Math.abs(box.y + box.height / 2 - hy)).toBeLessThan(30);
    // The hint fades after a few seconds, and doesn't come back on the next visit; the glow does.
    await expect(hint).not.toHaveAttribute('data-on', /.*/, { timeout: 9000 });
    await page.reload();
    await waitForSea(page);
    await expect(tap).toHaveAttribute('data-visible', 'true');
    await page.waitForTimeout(1500);
    await expect(hint).not.toHaveAttribute('data-on', /.*/);

    // The first tap on the word: both stop, also on the next visit.
    await page.waitForTimeout(800);
    const [x, y] = (await page.locator('.save-anchor').getAttribute('data-head'))!.split(',').map(Number);
    await page.mouse.click(x, y);
    await expect(layer(page)).toBeVisible();
    await expect(tap).toHaveCount(0);
    await page.reload();
    await waitForSea(page);
    await page.waitForTimeout(1000);
    await expect(tap).toHaveCount(0);
  });

  test('waits for the walk-through on a first visit; with reduced motion, the hint but no glow', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce', storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto('/');
    await waitForSea(page);
    await expect(page.getByTestId('tour')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('word-tap-hint')).not.toHaveAttribute('data-on', /.*/);
    // Skipped before its step on the word: the hint says it instead.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tour')).toHaveCount(0);
    await expect(page.getByTestId('word-tap-hint')).toHaveAttribute('data-on', 'true');
    await expect(page.locator('.word-tap-glow')).toBeHidden();
    await context.close();
  });

  test('the walk-through’s step on the word stands in for the hint; the glow stays', async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto('/');
    await waitForSea(page);
    await page.getByTestId('tour-next').click();
    await expect(page.getByTestId('tour')).toHaveAttribute('data-step', 'word');
    await page.getByTestId('tour-skip').click();
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('word-tap-hint')).not.toHaveAttribute('data-on', /.*/);
    await expect(page.getByTestId('word-tap')).toHaveCount(1);
    await context.close();
  });

});

test.describe('the walk-through’s box on the word', () => {
  // The light box and the band the transliteration and headword cover, both in page pixels.
  type OnTheWord = { light: { x: number; y: number; width: number; height: number }; bandTop: number; bandBottom: number; cardHeight: number };

  /**
   * The walk-through's box on its word step, measured once `arrived` says it has reached the word. The
   * box glides there from the whole card, then follows the card every frame; with several 3D pages
   * drawing at once (CI) the page updates seldom and it gets there late, so a fixed wait measured the
   * box still round the whole card. If it never arrives, the checks below fail on the last reading.
   */
  async function onTheWord(app: boolean, browser: import('@playwright/test').Browser, arrived: (m: OnTheWord) => boolean, phone = false) {
    // phone: the size of the iPhone 17 Pro it was seen on.
    const size = phone ? { viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {};
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, ...size });
    try {
      // What Capacitor's bridge adds inside the iPhone app (src/lib/nativeApp.ts).
      if (app) await context.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
      const page = await context.newPage();
      await page.goto('/');
      await waitForSea(page);
      // The app starts with the aim (src/journey/Welcome.tsx), then the walk-through.
      if (app) await page.getByTestId('welcome-begin').click({ timeout: 20000 });
      await page.getByTestId('tour-next').click();
      await expect(page.getByTestId('tour')).toHaveAttribute('data-step', 'word');
      const measure = async (): Promise<OnTheWord> => {
        const light = (await page.locator('.tour-light').boundingBox())!;
        const [bandTop, bandBottom] = (await page.locator('.save-anchor').getAttribute('data-head-band'))!.split(',').map(Number);
        const [, cardTop, , cardBottom] = (await page.locator('.save-anchor').getAttribute('data-card'))!.split(',').map(Number);
        return { light, bandTop, bandBottom, cardHeight: cardBottom - cardTop };
      };
      let m = await measure();
      for (const end = Date.now() + 20000; !arrived(m) && Date.now() < end; m = await measure()) await page.waitForTimeout(250);
      return m;
    } finally {
      await context.close();
    }
  }

  const framesWord = ({ light, bandTop, bandBottom }: OnTheWord) =>
    light.y <= bandTop && light.y + light.height >= bandBottom && light.height < bandBottom - bandTop + 30;
  const fifthOfCard = ({ light, cardHeight }: OnTheWord) => Math.abs(light.height - (cardHeight * 0.2 + 16)) < 3;

  for (const phone of [false, true]) {
    test(`in the iPhone app it frames the whole word${phone ? ' (iPhone size)' : ''}`, async ({ browser }) => {
      const { light, bandTop, bandBottom } = await onTheWord(true, browser, framesWord, phone);
      expect(light.y).toBeLessThanOrEqual(bandTop);
      expect(light.y + light.height).toBeGreaterThanOrEqual(bandBottom);
      expect(light.height).toBeLessThan(bandBottom - bandTop + 30);
    });
  }

  test('on the website it keeps its box (a fifth of the card high)', async ({ browser }) => {
    const { light, cardHeight } = await onTheWord(false, browser, fifthOfCard);
    expect(Math.abs(light.height - (cardHeight * 0.2 + 16))).toBeLessThan(3);
  });
});

test.describe('the letters panel’s sides on a phone', () => {
  // The panel's gaps to the screen's left and right edges, at the size of the iPhone 17 Pro.
  async function gaps(app: boolean, browser: import('@playwright/test').Browser, slug = 'hilal') {
    const context = await browser.newContext({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
    // What Capacitor's bridge adds inside the iPhone app (src/lib/nativeApp.ts).
    if (app) await context.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
    const page = await context.newPage();
    await page.goto(`/word/${slug}`);
    await waitForSea(page);
    await page.waitForTimeout(800);
    await page.keyboard.press('l');
    await expect(page.getByTestId('anatomy')).toBeVisible();
    await page.waitForTimeout(3000); // the letters have spread apart
    const box = (await page.getByTestId('anatomy').boundingBox())!;
    const letters = await page.getByTestId('anatomy-letter').evaluateAll((els) => {
      const r = els.map((e) => e.getBoundingClientRect());
      return { left: Math.min(...r.map((b) => b.left)), right: Math.max(...r.map((b) => b.right)) };
    });
    await context.close();
    return { left: box.x, right: 402 - (box.x + box.width), box, letters };
  }

  test('in the iPhone app the longest word’s letters still fit inside it', async ({ browser }) => {
    const { box, letters } = await gaps(true, browser, 'shaqaiq'); // شَقَائِق النُّعْمَان, 12 letters
    expect(letters.left).toBeGreaterThanOrEqual(box.x);
    expect(letters.right).toBeLessThanOrEqual(box.x + box.width);
  });

  test('in the iPhone app it stays clear of the screen’s sides', async ({ browser }) => {
    const { left, right } = await gaps(true, browser);
    expect(left).toBeGreaterThanOrEqual(15);
    expect(right).toBeGreaterThanOrEqual(15);
  });

  test('on the website it still reaches the sides, as before', async ({ browser }) => {
    const { left, right } = await gaps(false, browser);
    expect(left).toBeLessThan(1);
    expect(right).toBeLessThan(1);
  });
});
