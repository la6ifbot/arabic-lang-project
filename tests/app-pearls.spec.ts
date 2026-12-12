import { expect, seed, test } from './accounts';

// The owner (9 Dec 2026), on My Pearls in the iPhone app: “simplify the account page. What is in the deep.
// Just make it as the saved pearls.” The app's page is only the saved pearls (SavedPearlsPage.tsx); the
// website keeps its fuller one (LibraryPage.tsx, covered by library and mastery tests).
const SAVED = [
  { slug: 'bahr', savedAt: '2026-12-01T10:00:00.000Z' },
  { slug: 'shafaq', savedAt: '2026-12-09T10:00:00.000Z' },
  { slug: 'hanin', savedAt: '2026-12-03T10:00:00.000Z' },
];
// A word swiped up (“I know it”): on the website it is “in the deep”; the app's page leaves it out.
const KNOWN = [{ slug: 'najm', box: 3, dueAt: '2027-01-01T00:00:00.000Z', lastReviewedAt: '2026-12-08T10:00:00.000Z', timesSeen: 3, lapses: 0 }];

test.describe('My Pearls in the iPhone app', () => {
  test.use({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
  });

  test('is only the saved pearls, newest first, with nothing about progress', async ({ page }) => {
    await seed(page, { signedIn: true, saved: SAVED, progress: KNOWN });
    await page.goto('/library');
    await expect(page.getByTestId('library-count')).toHaveText('3 pearls saved');
    await expect(page.getByTestId('library-list').locator('.lib-link')).toHaveCount(3);
    const slugs = await page.getByTestId('library-list').locator('.lib-link').evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')));
    expect(slugs).toEqual(['shafaq', 'hanin', 'bahr']);
    await expect(page.locator('[data-slug="najm"]')).toHaveCount(0);
    await expect(page.getByText(/in the deep|still learning|due now|returns/i)).toHaveCount(0);
    await expect(page.getByRole('group')).toHaveCount(0); // no tabs, sorting or topics
    await expect(page.getByTestId('library-reset')).toHaveCount(0);

    // Letting one go, and taking it back.
    await page.getByRole('button', { name: /Remove .* \(shafaq\)/ }).click();
    await expect(page.getByTestId('library-count')).toHaveText('2 pearls saved');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByTestId('library-count')).toHaveText('3 pearls saved');

    // A pearl opens its card.
    await page.locator('[data-slug="hanin"]').click();
    await expect(page).toHaveURL(/\/word\/hanin$/);
  });

  test('says how to save a pearl when there are none, and asks to sign in when signed out', async ({ page, browser }) => {
    await seed(page, { signedIn: true, saved: [], progress: KNOWN });
    await page.goto('/library');
    await expect(page.getByTestId('library-empty-saved')).toContainText('Tap the small pearl on a card');
    await expect(page.locator('[data-slug="najm"]')).toHaveCount(0);

    const context = await browser.newContext({ viewport: { width: 402, height: 874 } });
    const out = await context.newPage();
    await out.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true }, __DURAR_MOCK__: true }));
    await out.goto('/library');
    await expect(out.getByTestId('library-signed-out')).toContainText('Sign in to keep the words you love');
    await expect(out.getByTestId('library-signed-out').getByRole('button', { name: 'Sign in' })).toBeVisible();
    await context.close();
  });

  test('the website keeps its fuller page', async ({ page }) => {
    await page.addInitScript(() => Object.assign(window, { Capacitor: undefined }));
    await seed(page, { signedIn: true, saved: SAVED, progress: KNOWN });
    await page.goto('/library');
    await expect(page.getByTestId('library-count')).toHaveText('1 in the deep · 3 saved');
  });
});
