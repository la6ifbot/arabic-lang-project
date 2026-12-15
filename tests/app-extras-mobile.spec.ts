import { expect, test, type Page } from '@playwright/test';
import { waitForScene } from './helpers';

// The iPhone app's letters window, below the letters (src/ui/WordExtras.tsx; the owner, 12 Dec 2026): the word
// in calligraphy styles, "build the word", and its story as the game's reward. Runs in the mobile project.
test.use({ viewport: { width: 402, height: 874 } });

const asApp = (page: Page) => page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));

async function openLetters(page: Page, slug: string) {
  await page.goto(`/word/${slug}`);
  await waitForScene(page);
  await page.locator('.save-anchor[data-visible="true"]').waitFor({ state: 'attached', timeout: 15000 });
  // The card's Letters button, not a tap on the word: on CI the card can still be gliding into place, and a
  // tap where the word was misses it (#159's run, 12 Dec 2026).
  await page.locator('.save-anchor').getByTestId('anatomy-button').click();
  await expect(page.getByTestId('word-extras')).toBeVisible({ timeout: 15000 });
}

/** Builds the word: for each letter in order, taps a pearl with its shape and marks. */
async function build(page: Page) {
  const want = await page.locator('.anat-letter .anat-alone').allTextContents();
  const pearls = page.getByTestId('word-pearl');
  for (const letter of want) {
    const n = await pearls.count();
    for (let i = 0; i < n; i++) {
      const p = pearls.nth(i);
      if (!(await p.isDisabled()) && (await p.textContent()) === letter) {
        await p.click();
        break;
      }
    }
  }
  return want.join('');
}

test('the word in five calligraphy styles; a dot changes the style', async ({ page }) => {
  await asApp(page);
  await openLetters(page, 'hikmah');
  const cal = page.getByTestId('word-calligraphy');
  await expect(cal.locator('.wx-cal-word')).toHaveCount(5);
  await cal.locator('.wx-dots button').nth(3).click();
  await expect(cal.locator('.wx-cal-name')).toContainText('Kufi');
  await expect(cal.locator('.wx-cal-word[data-on]')).toHaveText('حِكْمَة');
});

test('build the word: a wrong pearl doesn’t count; in order, the shell opens on its story', async ({ page }) => {
  await asApp(page);
  await openLetters(page, 'ud');
  await page.getByTestId('word-build-open').click();
  const pearls = page.getByTestId('word-pearl');
  await expect(pearls).toHaveCount(3);
  // A pearl that isn't the first letter: nothing is built.
  const first = (await page.locator('.anat-letter .anat-alone').allTextContents())[0];
  for (let i = 0; i < 3; i++) {
    if ((await pearls.nth(i).textContent()) !== first) {
      await pearls.nth(i).click();
      break;
    }
  }
  await expect(page.getByTestId('word-built')).toHaveText(' ');
  const word = await build(page);
  await expect(page.getByTestId('word-built')).toHaveText(word);
  await expect(page.getByTestId('word-story')).toContainText('Where it comes from');
});

test('a word without a story opens on its root', async ({ page }) => {
  await asApp(page);
  await openLetters(page, 'bahr');
  await page.getByTestId('word-build-open').click();
  await build(page);
  await expect(page.getByTestId('word-root')).toContainText('Its root');
});

test('the website’s letters window has none of it', async ({ page }) => {
  await page.goto('/word/hikmah');
  await waitForScene(page);
  await page.locator('.save-anchor[data-visible="true"]').waitFor({ state: 'attached', timeout: 15000 });
  await page.locator('.save-anchor').getByTestId('anatomy-button').click();
  await expect(page.getByTestId('anatomy-letters')).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('word-extras')).toHaveCount(0);
});

test('the hint to tap a letter sits with the letters, not over the calligraphy', async ({ page }) => {
  // The owner, 12 Dec 2026: the hint above the calligraphy "mixes and confuses the user".
  await asApp(page);
  await openLetters(page, 'usturah');
  const letters = (await page.getByTestId('anatomy-letters').boundingBox())!;
  const hint = (await page.getByTestId('anatomy-hint').boundingBox())!;
  const head = (await page.locator('.wx-head').boundingBox())!;
  expect(hint.y).toBeGreaterThan(letters.y);
  expect(head.y).toBeGreaterThan(hint.y + hint.height);
  await expect(page.locator('.wx-head')).toHaveText('In calligraphy');
});

test('a tap ripple shows the letters can be tapped, until one has been; a second tap goes back', async ({ page }) => {
  // The owner, 15 Dec 2026: "the user should know that they can press these letters. There's already glow but
  // it's not enough".
  test.slow(); // two words' scenes: on a busy machine it runs past the usual 45 s
  await asApp(page);
  await openLetters(page, 'fakhr');
  const ripple = page.getByTestId('anatomy-tap');
  await expect(ripple).toHaveCount(1);
  await expect(page.getByTestId('anatomy-letter').first().getByTestId('anatomy-tap')).toHaveCount(1);
  await page.getByTestId('anatomy-letter').nth(1).tap();
  await expect(ripple).toHaveCount(0);
  await expect(page.getByTestId('anatomy-detail')).toBeVisible();
  await expect(page.getByTestId('anatomy-hint')).toHaveText('Tap it again to go back.');
  // The same letter again: back to the calligraphy.
  await page.getByTestId('anatomy-letter').nth(1).tap();
  await expect(page.getByTestId('anatomy-detail')).toBeHidden();
  await expect(page.getByTestId('word-extras')).toBeVisible();
  await expect(page.getByTestId('anatomy-hint')).toHaveText('Tap a letter to see its four shapes.');
  // Learnt: no ripple on the next word either.
  await openLetters(page, 'hikmah');
  await expect(page.getByTestId('anatomy-letters')).toBeVisible();
  await expect(ripple).toHaveCount(0);
});

test('the letters window is simple: the switch on top, one line between, and nothing moves', async ({ page }) => {
  // The owner, 15 Dec 2026: "I don't like this double line … make it simple to understand for the user".
  await asApp(page);
  await openLetters(page, 'usturah');
  const steps = (await page.locator('.anat-steps').boundingBox())!;
  const letters = (await page.getByTestId('anatomy-letters').boundingBox())!;
  expect(steps.y + steps.height).toBeLessThanOrEqual(letters.y);
  await expect(page.getByRole('dialog')).toHaveAccessibleName('أُسْطُورَة');
  // No empty details box drawing a second line above the calligraphy.
  await expect(page.getByTestId('anatomy-detail')).toBeHidden();
  await expect(page.getByTestId('anatomy-count')).toHaveText("6 letters. The gaps show where they don't join.");
  const head = (await page.locator('.wx-head').boundingBox())!.y;

  await page.getByTestId('anatomy-syllables-step').click();
  // Each syllable's sound sits under its bead and isn't repeated below.
  await expect(page.getByTestId('anatomy-count')).toHaveText('3 syllables');
  expect((await page.locator('.wx-head').boundingBox())!.y).toBeCloseTo(head, 0);

  await page.getByTestId('anatomy-letters-step').click();
  await page.getByTestId('anatomy-letter').nth(1).click();
  await expect(page.getByTestId('anatomy-detail')).toBeVisible();
  await expect(page.getByTestId('word-extras')).toBeHidden();
});

test('search results: a centred list across the screen, under the search box and above everything', async ({ page }) => {
  // The owner, 12 Dec 2026: "Optimize it and center it and make the content inside smaller like a list view".
  await asApp(page);
  await page.goto('/');
  await waitForScene(page);
  const input = page.getByRole('combobox');
  await input.tap();
  await input.fill('g');
  const list = page.locator('.search-list');
  await expect(list.locator('.search-option').first()).toBeVisible();
  const b = (await list.boundingBox())!;
  const box = (await input.boundingBox())!;
  expect(Math.abs(b.x + b.width / 2 - 402 / 2)).toBeLessThan(2);
  expect(b.width).toBeGreaterThan(360);
  expect(b.y).toBeGreaterThanOrEqual(box.y + box.height);
  // The topics are small words, not chips; the meaning isn't cut to one line.
  await expect(list.locator('.search-chip').first()).toHaveCSS('border-top-width', '0px');
  await expect(list.locator('.search-en').first()).toHaveCSS('white-space', 'normal');
});
