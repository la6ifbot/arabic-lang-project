import { expect, test, type Page } from '@playwright/test';
import { waitForScene } from './helpers';

// The owner, 11 Dec 2026, of the "?" menu, the account menu and the letters window in the iPhone app: "Center
// it. Remove the spaces from it" and "Bring all these opened windows in the middle. Make it also one
// size". Runs in the mobile project (playwright.config.ts).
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

const middleOf = async (page: Page, selector: string) => {
  // Once its opening rise (8 px, 0.45 s) has finished: a slow machine can measure it mid-way.
  const el = page.locator(selector).first();
  await el.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
  const b = (await el.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, height: b.height };
};
const expectCentred = (m: { x: number; y: number }) => {
  expect(Math.abs(m.x - 402 / 2)).toBeLessThan(3);
  expect(Math.abs(m.y - 874 / 2)).toBeLessThan(3);
};

test('the “?” menu and the account menu open in the middle of the screen', async ({ page }) => {
  await page.goto('/word/hikmah');
  await waitForScene(page);
  await page.getByTestId('help-button').tap();
  await expect(page.getByTestId('help-box')).toBeVisible();
  expectCentred(await middleOf(page, '.help-box'));
  await page.getByTestId('help-button').tap();
  await page.getByTestId('account-button').tap();
  await expect(page.locator('.acct-menu')).toBeVisible();
  expectCentred(await middleOf(page, '.acct-menu'));
});

test('the letters window opens in the middle, and keeps its size from letter to letter', async ({ page }) => {
  await page.goto('/word/hikmah');
  await waitForScene(page);
  const [x, y] = (await page.locator('.save-anchor').getAttribute('data-head'))!.split(',').map(Number);
  await page.mouse.click(x, y);
  const panel = page.locator('.anat-panel');
  await expect(panel).toBeVisible();
  await page.waitForTimeout(800);
  const first = await middleOf(page, '.anat-panel');
  expectCentred(first);
  const letters = page.locator('.anat-row button');
  for (const i of [1, 3]) {
    await letters.nth(i).click();
    await page.waitForTimeout(300);
    const now = await middleOf(page, '.anat-panel');
    expect(now.height).toBe(first.height);
    expectCentred(now);
  }
});
