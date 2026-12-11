import { expect, test, type Page } from '@playwright/test';
import { focused, focusedSlug, today, waitForScene } from './helpers';

// The iPhone app (faked: what Capacitor's bridge adds, src/lib/nativeApp.ts), on a phone. Runs in the
// mobile project (playwright.config.ts).
const asApp = (page: Page) => page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));

test.describe('fresh cards at every start of the app', () => {
  // Lativ, 10 Dec 2026: "Make also the cards shiffle on every start of the app. So its always fresh words".
  test('the day’s first start opens on today’s pearl; a later start opens on a fresh card', async ({ page }) => {
    const pearl = today().slug;
    await asApp(page);
    await page.goto('/');
    await waitForScene(page);
    await expect(focused(page)).toHaveAttribute('data-slug', pearl);
    // Two more starts the same day (an app always starts at its home address, not the last word's):
    // each a new shuffle (both landing on today's pearl: 1 in ~250,000).
    const firsts: string[] = [];
    for (let i = 0; i < 2; i++) {
      await page.goto('/');
      await waitForScene(page);
      firsts.push(await focusedSlug(page));
    }
    expect(firsts.some((s) => s !== pearl)).toBe(true);
  });

  test('the website keeps today’s pearl first, every visit', async ({ page }) => {
    const pearl = today().slug;
    await page.goto('/');
    await waitForScene(page);
    await page.goto('/');
    await waitForScene(page);
    await expect(focused(page)).toHaveAttribute('data-slug', pearl);
  });
});

test.describe('“What is Durar?” in the app', () => {
  // Lativ, 10 Dec 2026: explain the sea (pearls are in the sea, and the design shows it), more
  // professional, with the site's icon.
  test('in English: the sea explained, under the app’s icon', async ({ page }) => {
    await asApp(page);
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    await page.getByTestId('about-open').tap();
    const dialog = page.getByRole('dialog', { name: 'What is Durar?' });
    await expect(dialog.locator('img.about-icon')).toBeVisible();
    await expect(dialog).toContainText('Pearls are found in the sea, so Durar is a sea');
  });

  test.describe('on an Arabic phone', () => {
    test.use({ locale: 'ar' });
    test('in Arabic too', async ({ page }) => {
      await asApp(page);
      await page.goto('/');
      await waitForScene(page);
      await page.getByTestId('help-button').tap();
      await page.getByTestId('about-open').tap();
      const dialog = page.getByRole('dialog', { name: 'ما هي دُرَر؟' });
      await expect(dialog).toContainText('واللؤلؤ يولد في البحر');
      await expect(dialog.locator('img.about-icon')).toBeVisible();
    });
  });

  test('the website keeps its text and its glowing pearl', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    await page.getByTestId('about-open').tap();
    const dialog = page.getByRole('dialog', { name: 'What is Durar?' });
    await expect(dialog).toContainText('Durar is a quiet place to meet beautiful Arabic words');
    await expect(dialog.locator('img.about-icon')).toHaveCount(0);
  });
});

test.describe('Words to learn follows the menus’ language', () => {
  // Lativ, 10 Dec 2026: "the switch of the language should switch the 'words to learn'".
  test.use({ locale: 'ar' });
  test('in Arabic: its button, title and back button; the meanings stay in English', async ({ page }) => {
    await asApp(page);
    await page.goto('/word/ghaws');
    await waitForScene(page);
    const button = page.getByTestId('words-button');
    await expect(button).toContainText('كلمات لتتعلّمها');
    await button.tap();
    const dialog = page.getByRole('dialog', { name: 'كلمات لتتعلّمها' });
    await expect(dialog.getByRole('button', { name: 'العودة إلى البطاقة' })).toBeVisible();
    await expect(dialog.locator('.learn-meaning').first()).toHaveText('family; people (of a place)');
  });
});

test.describe('the search box in the app’s Arabic', () => {
  // Lativ, 11 Dec 2026: "this should go to the right when the user switch it to arabic".
  test.use({ locale: 'ar', viewport: { width: 402, height: 874 } });
  test('reads right to left: the magnifier on the right, the words from the right', async ({ page }) => {
    await asApp(page);
    await page.goto('/');
    await waitForScene(page);
    const input = page.getByRole('combobox');
    await expect(input).toHaveAttribute('dir', 'rtl');
    await expect(input).toHaveAttribute('placeholder', 'ابحث');
    const icon = (await page.locator('.search-icon').boundingBox())!;
    const box = (await input.boundingBox())!;
    expect(icon.x).toBeGreaterThan(box.x + box.width / 2);
    // Back in English it reads left to right again.
    await page.getByTestId('lang-button').tap();
    await expect(input).toHaveAttribute('dir', 'auto');
    const left = (await page.locator('.search-icon').boundingBox())!;
    expect(left.x).toBeLessThan(box.x + box.width / 2);
  });
});
