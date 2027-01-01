import { expect, test, type Page } from '@playwright/test';
import words from '../src/data/words.json' with { type: 'json' };
import { waitForScene } from './helpers';

// The iPhone app's journey (the owner, 1 Jan 2027: users "don't know exactly what's the aim or what to gain"):
// the start screen, today's pearls, the journey page and the milestones. Runs in the mobile project.
test.use({ viewport: { width: 402, height: 874 } });

test.slow();

const DAY = 86_400_000;
/** `n` learned words, `today` of them today and the others yesterday; they come back in 3 days. */
const learned = (slugs: string[], today: number) => ({
  v: 1,
  seed: 'x',
  items: slugs.map((slug, i) => ({
    slug,
    box: 2,
    lastReviewedAt: new Date(Date.now() - (i < today ? 0 : DAY)).toISOString(),
    dueAt: new Date(Date.now() + 3 * DAY).toISOString(),
    timesSeen: 1,
    lapses: 0,
  })),
});
const first = (n: number) => words.slice(0, n).map((w) => w.slug);

/** The app, with this on the phone (`null` removes a key) the first time the page opens. */
const asApp = (page: Page, store: Record<string, unknown> = {}) =>
  page.addInitScript((store) => {
    Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(store)) {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
  }, store);

const pearls = (page: Page) => page.getByTestId('today-pearls');
const know = (page: Page) => page.locator('.controls button').nth(1).click();

test('a first visit starts with the aim, then the walk-through', async ({ page }) => {
  await asApp(page, { 'durar-help-seen': null, 'durar-journey': null });
  await page.goto('/');
  await expect(page.getByTestId('welcome')).toContainText('collect all 495 pearls', { timeout: 20000 });
  await page.getByTestId('goal-3').click();
  await page.getByTestId('welcome-begin').click();
  await expect(page.getByTestId('tour')).toHaveAttribute('data-step', 'card');
  await expect(pearls(page).locator('i')).toHaveCount(3);
  for (let i = 0; i < 3; i++) await page.getByTestId('tour-next').click();
  await expect(page.getByTestId('tour')).toHaveAttribute('data-step', 'today');
  await page.getByTestId('tour-skip').click();
  await page.reload();
  await waitForScene(page);
  await expect(pearls(page).locator('i')).toHaveCount(3);
  await expect(page.getByTestId('welcome')).toHaveCount(0);
});

test('someone who had the app before meets the aim once, without the walk-through', async ({ page }) => {
  await asApp(page, { 'durar-journey': null, 'durar-progress': learned(first(60), 0) });
  await page.goto('/');
  await expect(page.getByTestId('welcome')).toBeVisible({ timeout: 20000 });
  await page.getByTestId('welcome-begin').click();
  await expect(page.getByTestId('welcome')).toHaveCount(0);
  await expect(page.getByTestId('tour')).toHaveCount(0);
  // What they had already passes quietly.
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('milestone')).toHaveCount(0);
});

test('a learned word fills a pearl, Undo empties it, and the last one says the day is done', async ({ page }) => {
  await asApp(page, { 'durar-progress': learned(first(8), 4) });
  await page.goto('/');
  await waitForScene(page);
  await expect(pearls(page)).toHaveAttribute('data-count', '4', { timeout: 15000 });
  await know(page);
  await expect(pearls(page)).toHaveAttribute('data-count', '5');
  await expect(page.getByTestId('today-done')).toHaveText('Today’s pearls are done. See you tomorrow!');
  // Sent straight to the button: Undo stays only a few seconds, and a slow machine can spend them waiting for it to hold still.
  await page.getByTestId('btn-undo').dispatchEvent('click');
  await expect(pearls(page)).toHaveAttribute('data-count', '4');
});

test('the journey shows the whole sea, today, the days in a row and each sea, and keeps a new pace', async ({ page }) => {
  await asApp(page, { 'durar-progress': learned(first(9), 2) });
  await page.goto('/');
  await waitForScene(page);
  await expect(pearls(page)).toHaveAttribute('data-count', '2', { timeout: 15000 });
  await pearls(page).click();
  const journey = page.getByTestId('journey');
  await expect(journey.getByTestId('journey-total')).toHaveText('9 of 495 pearls');
  await expect(journey.getByTestId('journey-today')).toHaveText('2/5');
  await expect(journey.getByTestId('journey-streak')).toHaveText('2');
  await expect(journey.getByTestId('journey-back')).toHaveText('0');
  await journey.getByTestId('goal-10').click();
  await expect(journey.getByTestId('journey-today')).toHaveText('2/10');
  const sea = journey.getByTestId('journey-sea-sky');
  await expect(sea).toContainText('Sky & stars');
  await sea.click();
  await expect(journey).toHaveCount(0);
  await expect(page).toHaveURL(/\/sea\/sky$/);
  await expect(pearls(page).locator('i')).toHaveCount(10);
});

test('the tenth pearl is a milestone, once, with a picture to share', async ({ page }) => {
  await asApp(page, { 'durar-progress': learned(first(9), 0) });
  await page.goto('/');
  await waitForScene(page);
  await expect(pearls(page)).toBeVisible();
  await expect(page.getByTestId('progress-note')).toHaveAttribute('data-progress', 'ready', { timeout: 15000 });
  await know(page);
  const m = page.getByTestId('milestone');
  await expect(m).toContainText('You now know 10 Arabic words.', { timeout: 15000 });
  await expect(m.getByTestId('milestone-share')).toBeEnabled();
  await m.getByTestId('milestone-close').click();
  await expect(m).toHaveCount(0);
  await know(page);
  await page.waitForTimeout(1500);
  await expect(m).toHaveCount(0);
});

test('finishing a sea is a milestone too, in Arabic', async ({ page }) => {
  const sky = words.filter((w) => w.topics.includes('sky')).map((w) => w.slug);
  await asApp(page, { 'durar-ui-lang': 'ar', 'durar-topic': 'sky', 'durar-progress': learned(sky.slice(1), 0) });
  await page.goto('/sea/sky');
  await waitForScene(page);
  await expect(page.getByTestId('progress-note')).toHaveAttribute('data-progress', 'ready', { timeout: 15000 });
  // The one word left is the sea's only new one.
  await expect(page.getByTestId('focused-word')).toHaveAttribute('data-slug', /./);
  for (let i = 0; i < 4 && (await page.getByTestId('milestone').count()) === 0; i++) {
    await know(page);
    await page.waitForTimeout(1600);
  }
  await expect(page.getByTestId('milestone')).toHaveAttribute('data-milestone', 'sea:sky');
  await expect(page.getByTestId('milestone')).toContainText('السماء والنجوم');
  // “Nothing new or due” then sits above the round buttons, not over them.
  await page.getByTestId('milestone-close').click();
  const met = page.getByTestId('met-all');
  await expect(met).toBeVisible({ timeout: 10000 });
  const [note, controls] = [(await met.boundingBox())!, (await page.locator('.controls button').first().boundingBox())!];
  expect(note.y + note.height).toBeLessThanOrEqual(controls.y + 2);
});

test('the website has none of it', async ({ page }) => {
  await page.goto('/');
  await waitForScene(page);
  await page.waitForTimeout(1500);
  await expect(pearls(page)).toHaveCount(0);
});
