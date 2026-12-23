import { expect, test, type Page } from '@playwright/test';
import { waitForScene } from './helpers';

// The iPhone app's report flag (src/ui/ReportButton.tsx; the owner, 23 Dec 2026: "a little report button for the
// card or a flag so they report something is not correct so we can fix it"). Runs in the mobile project.
// The preview server sends the website's Content-Security-Policy, which (rightly) lets the website reach only
// itself; the app has no such header and asks durar.space directly, as here.
test.use({ viewport: { width: 402, height: 874 }, bypassCSP: true });

const asApp = (page: Page) => page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true }, __DURAR_MOCK__: true }));

/** Answers the app's POST to durar.space/api/report, and keeps what it sent. */
async function fakeServer(page: Page, status = 200) {
  const sent: Record<string, unknown>[] = [];
  await page.route('https://durar.space/api/report', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
    sent.push(route.request().postDataJSON());
    await route.fulfill({
      status,
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType: 'application/json',
      body: JSON.stringify(status === 200 ? { ok: true } : { error: 'rate_limited' }),
    });
  });
  return sent;
}

async function openCard(page: Page, slug: string) {
  await page.goto(`/word/${slug}`);
  await waitForScene(page);
  await expect(page.locator('.report-anchor')).toHaveAttribute('data-visible', 'true', { timeout: 15000 });
  // Its code loads after the first paint.
  await expect(page.locator('.report-anchor').getByTestId('report-button')).toBeVisible();
}

test('the flag sits in the card’s top-left corner, facing the save pearl', async ({ page }) => {
  await asApp(page);
  await openCard(page, 'hikmah');
  // Both pinned to the drifting card: compare them in one frame.
  const [flag, pearl] = await page.evaluate(() =>
    ['.report-anchor [data-testid=report-button]', '.corner-anchor [data-testid=save-button]'].map((s) => {
      const b = document.querySelector(s)!.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }),
  );
  expect(Math.abs(flag.y - pearl.y)).toBeLessThan(4);
  expect(flag.x).toBeLessThan(402 / 2);
  expect(pearl.x).toBeGreaterThan(402 / 2);
});

test('a report: what kind, a note, Send; it reaches durar.space and says thank you', async ({ page }) => {
  await asApp(page);
  const sent = await fakeServer(page);
  await openCard(page, 'hikmah');
  await page.locator('.report-anchor').getByTestId('report-button').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Something not right?');
  await expect(dialog).toContainText('حِكْمَة');
  const send = dialog.getByTestId('report-send');
  await expect(send).toBeDisabled();
  await dialog.getByText('The voice').click();
  await dialog.getByTestId('report-note').fill('  The ك sounds odd  ');
  await send.click();
  await expect(dialog.getByTestId('report-sent')).toBeVisible();
  expect(sent).toEqual([{ slug: 'hikmah', kind: 'voice', note: 'The ك sounds odd', lang: 'en', source: 'app' }]);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('in Arabic: right to left, in Arabic, and a refusal is explained', async ({ page }) => {
  await asApp(page);
  await page.addInitScript(() => localStorage.setItem('durar-ui-lang', 'ar'));
  const sent = await fakeServer(page, 429);
  await openCard(page, 'hikmah');
  await page.locator('.report-anchor').getByTestId('report-button').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAttribute('dir', 'rtl');
  await expect(dialog.getByRole('heading')).toHaveText('هل في البطاقة خطأ؟');
  await dialog.getByText('الكتابة أو التشكيل').click();
  await dialog.getByTestId('report-send').click();
  await expect(dialog.getByTestId('report-error')).toHaveText('أرسلت بلاغات كثيرة الآن. حاول مرة أخرى لاحقًا.');
  expect(sent).toEqual([{ slug: 'hikmah', kind: 'spelling', lang: 'ar', source: 'app' }]);
});

test('the text-only card has the flag too, in its top-left corner', async ({ page }) => {
  await asApp(page);
  await page.goto('/word/matrah');
  await waitForScene(page);
  await page.getByTestId('help-button').tap();
  await page.getByTestId('menu-text-view').tap();
  await page.keyboard.press('Escape');
  const card = page.getByTestId('html-card');
  const flag = card.getByTestId('report-button');
  await expect(flag).toBeVisible();
  const f = (await flag.boundingBox())!;
  const box = (await card.boundingBox())!;
  expect(f.x - box.x).toBeLessThan(20);
  expect(f.y - box.y).toBeLessThan(20);
});

test('the website has no flag', async ({ page }) => {
  await page.goto('/word/hikmah');
  await waitForScene(page);
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('report-button')).toHaveCount(0);
});
