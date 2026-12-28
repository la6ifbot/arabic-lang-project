import { expect, test, type Page } from '@playwright/test';
import { focused, focusedSlug, today, waitForScene } from './helpers';

// The iPhone app (faked: what Capacitor's bridge adds, src/lib/nativeApp.ts), on a phone. Runs in the
// mobile project (playwright.config.ts).
const asApp = (page: Page) => page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));

test.describe('fresh cards at every start of the app', () => {
  // The owner, 10 Dec 2026: "Make also the cards shiffle on every start of the app. So its always fresh words".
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
  // The owner, 10 Dec 2026: explain the sea (pearls are in the sea, and the design shows it), more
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
  // The owner, 10 Dec 2026: "the switch of the language should switch the 'words to learn'".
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
  // The owner, 11 Dec 2026: "this should go to the right when the user switch it to arabic".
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

test.describe('the daily reminder in the app’s “?” menu', () => {
  // The owner, 11 Dec 2026: "send a notification daily from the time that user choose ... about the word of
  // the day". The notifications themselves only the iPhone can show (src/lib/dailyReminder.ts).
  test('off at first; on, it offers a time, and both are remembered', async ({ page }) => {
    await asApp(page);
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    const toggle = page.getByTestId('menu-reminder');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('menu-reminder-time')).toHaveCount(0);
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const time = page.getByTestId('menu-reminder-time');
    await expect(time).toHaveValue('08:00');
    await time.fill('21:30');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('durar-reminder'))).toBe('{"on":true,"time":"21:30"}');
    await page.reload();
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    await expect(page.getByTestId('menu-reminder')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('menu-reminder-time')).toHaveValue('21:30');
  });

  test('not on the website', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    await expect(page.getByTestId('menu-reminder')).toHaveCount(0);
  });
});

test.describe('a held speaker plays slowly in the app', () => {
  // The owner, 11 Dec 2026: Slow voice's place in the "?" menu "doesnt make any sense"; press and hold instead.
  test('a tap plays at normal speed, a hold at three quarters; no Slow voice in the menu', async ({ page }) => {
    await asApp(page);
    // Records the speed of each play, without loading any sound.
    await page.addInitScript(() => {
      const w = window as unknown as { __rates: number[] };
      w.__rates = [];
      HTMLMediaElement.prototype.play = function () {
        w.__rates.push(this.playbackRate);
        return Promise.resolve();
      };
    });
    await page.goto('/word/durrah');
    await waitForScene(page);
    const speaker = page.locator('.speak-anchor').getByTestId('speak-word');
    await speaker.tap();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __rates: number[] }).__rates)).toEqual([1]);
    await speaker.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true, button: 0 });
    await page.waitForTimeout(700);
    await speaker.dispatchEvent('pointerup', { pointerType: 'touch', isPrimary: true, button: 0 });
    await speaker.dispatchEvent('click');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __rates: number[] }).__rates)).toEqual([1, 0.75]);
    await page.getByTestId('help-button').tap();
    await expect(page.getByTestId('menu-slow-voice')).toHaveCount(0);
    await expect(page.getByTestId('help-box')).toContainText('Hold a speaker');
  });

  test('a quiet line under the row always says a hold plays it slowly', async ({ page }) => {
    // The owner, 18 Dec 2026, on the bubble of 15 Dec: "I want it somehow always be there for users"; chose "a
    // small line, always there".
    await asApp(page);
    await page.goto('/word/durrah');
    await waitForScene(page);
    const row = page.locator('.save-anchor .card-actions');
    const line = page.getByTestId('slow-line');
    await expect(line).toHaveText('Hold a speaker for a slower voice');
    await expect(line).toBeVisible();
    // Under the row, centred on it, on one line, and clear of the Previous / I know it / Next buttons.
    const r = (await row.boundingBox())!;
    const l = (await line.boundingBox())!;
    const controls = (await page.getByTestId('swipe-controls').boundingBox())!;
    expect(l.y).toBeGreaterThanOrEqual(r.y + r.height);
    expect(Math.abs(l.x + l.width / 2 - (r.x + r.width / 2))).toBeLessThan(2);
    expect(l.height).toBeLessThan(24);
    expect(l.y + l.height).toBeLessThanOrEqual(controls.y);
    expect(l.x).toBeGreaterThanOrEqual(0);
    expect(l.x + l.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    // In Arabic menus, in Arabic.
    await page.getByTestId('lang-button').tap();
    await expect(line).toHaveText('اضغط مطوّلًا على السمّاعة لصوت أبطأ');
  });
});

test.describe('the whole sea, shuffled, in the app’s sea menu', () => {
  // The owner, 11 Dec 2026: "make the whole sea a random. Indicate that to the user. Also somehow write topic
  // so the user knows that the sea is topics".
  test('the menu says Topics; the whole sea is marked shuffled and deals a new order each time', async ({ page }) => {
    // Six changes of sea: on a busy machine it runs past the usual 45 s.
    test.slow();
    await asApp(page);
    await page.goto('/sea/water');
    await waitForScene(page);
    const picker = page.getByTestId('topic-picker');
    const openMenu = () => picker.getByRole('button', { name: /Part of the sea/ }).tap();
    await openMenu();
    await expect(page.locator('.topics-head')).toContainText('Topics');
    const whole = page.getByRole('menuitemradio', { name: /The whole sea/ });
    await expect(whole).toContainText('shuffled');
    const firsts: string[] = [];
    for (let i = 0; i < 3; i++) {
      if (i) {
        // Back to a topic, then the whole sea again.
        await openMenu();
        await page.getByRole('menuitemradio', { name: /Sky & stars/ }).tap();
        await expect(focused(page)).not.toHaveAttribute('data-slug', firsts[i - 1]);
        await openMenu();
        await page.getByRole('menuitemradio', { name: /The whole sea/ }).tap();
      } else await whole.tap();
      await expect(picker.locator('.topics-button .topics-shuffle')).toBeVisible();
      await page.waitForTimeout(1500);
      firsts.push(await focusedSlug(page));
    }
    // Three picks of 351 words: all the same only by a near-impossible chance.
    expect(new Set(firsts).size).toBeGreaterThan(1);
  });
});

test.describe('the widget tip at the foot of the app’s “?” menu', () => {
  // The owner, 11 Dec 2026: "tell the users that they can add the widget ... and show them a little preview".
  test('a preview with today’s word, opening to the three steps; not on the website', async ({ page }) => {
    await asApp(page);
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    const tip = page.getByTestId('widget-tip');
    await expect(tip.locator('.widget-mini-ar')).toHaveText(today().ar);
    await expect(tip.locator('.widget-tip-steps li')).toHaveCount(3);
    await expect(tip.locator('.widget-tip-steps')).toBeHidden();
    await tip.locator('summary').tap();
    await expect(tip.locator('.widget-tip-steps')).toBeVisible();
    await expect(tip).toContainText('Add Widget');

  });

  test('the website has no widget tip', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    await expect(page.getByTestId('help-box')).toBeVisible();
    await expect(page.getByTestId('widget-tip')).toHaveCount(0);
  });
});

test.describe('the app’s text-only card', () => {
  // The owner, 15 Dec 2026: the buttons at the top of the text-only card "are not optimized and it's getting mixed
  // with the words under".
  test('its buttons sit in a row under the words, the save pearl alone in the corner', async ({ page }) => {
    await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true }, __DURAR_MOCK__: true }));
    await page.goto('/word/matrah');
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    await page.getByTestId('menu-text-view').tap();
    await page.keyboard.press('Escape');
    const card = page.getByTestId('html-card');
    await expect(card).toBeVisible();
    const row = (await card.locator('.card-actions-app').boundingBox())!;
    const lastLine = (await card.locator('.wd-ex-en').last().boundingBox())!;
    // The transliteration's text itself (its line is as wide as the card).
    const translit = await card.locator('.wd-tr').evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const b = r.getBoundingClientRect();
      return { x: b.x, width: b.width };
    });
    const save = (await card.locator('.card-actions-app .save').boundingBox())!;
    const box = (await card.boundingBox())!;
    expect(row.y).toBeGreaterThanOrEqual(lastLine.y + lastLine.height);
    // The row is centred on the card.
    expect(Math.abs(row.x + row.width / 2 - (box.x + box.width / 2))).toBeLessThan(4);
    // The pearl: in the top-right corner, clear of the transliteration.
    expect(save.x + save.width).toBeGreaterThan(box.x + box.width - 20);
    expect(save.y).toBeLessThan(box.y + 20);
    expect(save.x).toBeGreaterThan(translit.x + translit.width);
  });
});

test.describe('the bottom row follows the menus’ language', () => {
  // The owner, 23 Dec 2026: Previous / I know it / Next in Arabic too, when the app is in Arabic.
  test.use({ locale: 'ar' });
  test('in Arabic: السابق، أعرفها، التالي; then the note and Undo in Arabic', async ({ page }) => {
    await asApp(page);
    await page.goto('/word/ghaws');
    await waitForScene(page);
    await expect(page.getByTestId('btn-previous')).toContainText('السابق');
    await expect(page.getByTestId('btn-next')).toContainText('التالي');
    const know = page.getByTestId('btn-know');
    await expect(know).toContainText('أعرفها');
    await expect(page.getByTestId('progress-note')).toHaveAttribute('data-progress', 'ready', { timeout: 15000 });
    await know.tap();
    await expect(page.getByTestId('progress-status')).toHaveText('معروفة · تعود بعد 3 أيام');
    await expect(page.getByTestId('btn-undo')).toHaveText('تراجع');
  });

  test('the website stays in English', async ({ page }) => {
    await page.goto('/word/ghaws');
    await waitForScene(page);
    await expect(page.getByTestId('btn-next')).toContainText('Next');
    await expect(page.getByTestId('btn-know')).toContainText('I know it');
  });
});
